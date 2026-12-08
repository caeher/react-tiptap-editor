import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Editor as TiptapEditor } from '@tiptap/core';
import { undoDepth } from '@tiptap/pm/history';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createEditorExtensions, createEditorExtensionSet } from '../src/components/editor/extensions';
import { ContentEditorPreview } from '../src/components/editor/ContentEditorPreview';
import { Editor } from '../src/components/editor/Editor';
import { DEFAULT_EDITOR_CONFIG } from '../src/components/editor/EditorConfig';
import * as Root from '../src/index';
import { citationsPlugin, createCitationLibraryStore } from '../src/plugin-entries/citations';
import { crossReferencesPlugin } from '../src/plugin-entries/cross-references';
import { mathPlugin } from '../src/plugin-entries/math';
import { tocPlugin, buildTableOfContentsSnapshot, DEFAULT_TABLE_OF_CONTENTS_OPTIONS } from '../src/plugin-entries/toc';
import { crossReferenceTargetDomId } from '../src/plugins/target-anchors';
import { inspectPluginMarkdown } from '../src/plugins/markdown-inspection';
import type { EditorPlugin } from '../src/plugins/types';

Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { configurable: true, value: true });
if (!Element.prototype.getClientRects) {
  Object.defineProperty(Element.prototype, 'getClientRects', { configurable: true, value: () => [] as unknown as DOMRectList });
}
if (!Range.prototype.getClientRects) {
  Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: () => [] as unknown as DOMRectList });
}
if (!Range.prototype.getBoundingClientRect) {
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', { configurable: true, value: () => new DOMRect() });
}

const noCodeConfig = {
  ...DEFAULT_EDITOR_CONFIG,
  features: { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false },
};

function pluginSet(extra: readonly EditorPlugin[] = []) {
  return [crossReferencesPlugin(), ...extra, tocPlugin()];
}

function makeEditor(source: string, extra: readonly EditorPlugin[] = [], config = noCodeConfig) {
  const plugins = pluginSet(extra);
  const extensionSet = createEditorExtensionSet({ plugins, config, unknownPluginSyntax: 'preserve' });
  const editor = new TiptapEditor({ extensions: extensionSet.extensions, content: source });
  return { editor, composition: extensionSet.composition, plugins };
}

function markdown(editor: TiptapEditor): string {
  return (editor.storage as { markdown: { getMarkdown: () => string } }).markdown.getMarkdown();
}

function nodes(editor: TiptapEditor, name: string): Array<{ node: ProseMirrorNode; position: number }> {
  const result: Array<{ node: ProseMirrorNode; position: number }> = [];
  editor.state.doc.descendants((node, position) => { if (node.type.name === name) result.push({ node, position }); });
  return result;
}

async function mount(element: ReactNode) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => { root.render(element); });
  return {
    container,
    async unmount() { await act(async () => { root.unmount(); }); container.remove(); },
  };
}

async function flush(ms = 30) {
  await act(async () => { await new Promise((resolve) => window.setTimeout(resolve, ms)); });
}

async function waitFor<T extends Element>(selector: string, root: ParentNode = document.body): Promise<T> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const found = root.querySelector<T>(selector);
    if (found) return found;
    await flush();
  }
  throw new Error(`Timed out waiting for ${selector}`);
}

test('TOC Markdown codec applies defaults, round-trips options, and preserves invalid source with a diagnostic', () => {
  const invalidSource = '```toc\n{"minLevel":4,"maxLevel":2,"title":"Broken"}\n```';
  const unknownSource = '```toc\n{"maxLevel":2,"side":true}\n```';
  const source = [
    '# Introduction {#sec:introduction}',
    '',
    '```toc',
    '```',
    '',
    '```toc',
    '{"minLevel":2,"maxLevel":3,"title":"Details"}',
    '```',
    '',
    invalidSource,
    '',
    unknownSource,
  ].join('\n');
  const { editor } = makeEditor(source);
  try {
    const tocNodes = nodes(editor, 'scientificTableOfContents');
    expect(tocNodes).toHaveLength(4);
    expect(tocNodes[0].node.attrs).toMatchObject(DEFAULT_TABLE_OF_CONTENTS_OPTIONS);
    expect(tocNodes[1].node.attrs).toMatchObject({ minLevel: 2, maxLevel: 3, title: 'Details', diagnostic: null });
    expect(tocNodes[2].node.attrs.diagnostic).toContain('minLevel must be less than or equal to maxLevel');
    expect(tocNodes[3].node.attrs.diagnostic).toContain('Unknown option: side');

    const output = markdown(editor);
    expect(output).toContain('```toc\n```');
    expect(output).toContain('{"minLevel":2,"maxLevel":3,"title":"Details"}');
    expect(output).toContain(invalidSource);
    expect(output).toContain(unknownSource);
    const reopened = makeEditor(output);
    try {
      expect(nodes(reopened.editor, 'scientificTableOfContents').map(({ node }) => node.attrs)).toEqual(tocNodes.map(({ node }) => node.attrs));
    } finally { reopened.editor.destroy(); }
  } finally { editor.destroy(); }
});

test('invalid options stay visible and announce an accessible diagnostic', async () => {
  const source = '```toc\n{"minLevel":0,"title":"Broken"}\n```';
  const mounted = await mount(<Editor content={source} plugins={pluginSet()} config={noCodeConfig} />);
  try {
    const diagnostic = await waitFor('[data-te-table-of-contents="invalid"] [role="status"]', mounted.container);
    expect(diagnostic.textContent).toContain('minLevel must be an integer from 1 to 4');
    expect(mounted.container.querySelector('[data-te-table-of-contents="invalid"] pre code')?.textContent).toContain(source);
  } finally { await mounted.unmount(); }
});

test('snapshot uses shared section anchors, skips empty headings, and gives repeated titles distinct ephemeral anchors', () => {
  const { editor } = makeEditor([
    '# Repeated {#sec:stable}',
    '',
    '### Repeated',
    '',
    '#### Repeated',
    '',
    '## Other',
  ].join('\n'));
  try {
    const emptyHeading = editor.schema.nodes.heading.create({ level: 4 });
    editor.view.dispatch(editor.state.tr.insert(editor.state.doc.content.size - 1, emptyHeading));
    const namespace = 'snapshot-test';
    const snapshot = buildTableOfContentsSnapshot(editor.state.doc, DEFAULT_TABLE_OF_CONTENTS_OPTIONS, namespace);
    expect(snapshot.entries.map((entry) => entry.title)).toEqual(['Repeated', 'Repeated', 'Repeated', 'Other']);
    expect(snapshot.entries[0].targetId).toBe('sec:stable');
    expect(snapshot.entries[0].anchorId).toBe(crossReferenceTargetDomId(namespace, 'sec:stable'));
    expect(snapshot.entries[1].anchorId).not.toBe(snapshot.entries[2].anchorId);
    expect(snapshot.entries[1].anchorId).toContain('repeated');
    expect(snapshot.entries[1].depth).toBe(1);
    expect(snapshot.entries[2].depth).toBe(2);
    expect(markdown(editor)).not.toContain('{#sec:repeated');
  } finally { editor.destroy(); }
});

test('math and citation titles use source text with their plugins and literal Markdown without them', () => {
  const source = '# Study\n\n## Model $x_i^2$ and [@doe2024]';
  const withoutPlugins = makeEditor(source);
  try {
    const snapshot = buildTableOfContentsSnapshot(withoutPlugins.editor.state.doc);
    expect(snapshot.entries[1].title).toBe('Model $x_i^2$ and [@doe2024]');
  } finally { withoutPlugins.editor.destroy(); }

  const citations = citationsPlugin({
    source: 'external',
    references: createCitationLibraryStore({ revision: 0, format: 'csl-json', source: '[]', entries: [{ id: 'doe2024' }] }),
  });
  const withPlugins = makeEditor(source, [mathPlugin(), citations]);
  try {
    const snapshot = buildTableOfContentsSnapshot(withPlugins.editor.state.doc);
    expect(nodes(withPlugins.editor, 'scientificMathInline')).toHaveLength(1);
    expect(nodes(withPlugins.editor, 'scientificCitation')).toHaveLength(1);
    expect(snapshot.entries[1].title).toBe('Model x_i^2 and [@doe2024]');
  } finally { withPlugins.editor.destroy(); }
});

test('two TOCs render independent ranges in editor and preview without adding derived links to Markdown', async () => {
  const source = [
    '```toc',
    '{"minLevel":1,"maxLevel":2,"title":"Overview"}',
    '```',
    '',
    '# Results {#sec:results}',
    '',
    '## Methods {#sec:methods}',
    '',
    '### Sample collection',
    '',
    '```toc',
    '{"minLevel":2,"maxLevel":4,"title":"Details"}',
    '```',
    '',
    '## Findings {#sec:findings}',
  ].join('\n');
  const plugins = pluginSet();
  const onChange = vi.fn();
  let live: TiptapEditor | null = null;
  const mounted = await mount(<>
    <Editor content={source} plugins={plugins} onChange={onChange} onEditorReady={(editor) => { if (editor) live = editor; }} config={noCodeConfig} />
    <ContentEditorPreview content={source} plugins={plugins} config={noCodeConfig} />
  </>);
  try {
    await waitFor('.tiptap-root h1[id^="te-cross-reference-"]', mounted.container);
    await waitFor('.tiptap-root [id^="te-toc-"]', mounted.container);
    const navs = mounted.container.querySelectorAll('.te-table-of-contents nav');
    expect(navs).toHaveLength(4);
    expect(navs[0].getAttribute('aria-label')).toBe('Overview');
    expect(navs[1].getAttribute('aria-label')).toBe('Details');
    expect(navs[0].textContent).toContain('Results');
    expect(navs[0].textContent).toContain('Methods');
    expect(navs[0].textContent).not.toContain('Sample collection');
    expect(navs[1].textContent).not.toContain('Results');
    expect(navs[1].textContent).toContain('Sample collection');
    const links = [...mounted.container.querySelectorAll<HTMLAnchorElement>('.te-table-of-contents a')];
    expect(links).toHaveLength(12);
    expect(links.every((link) => document.getElementById(decodeURIComponent(link.hash.slice(1))))).toBe(true);

    const before = markdown(live!);
    const undoBeforeNavigation = undoDepth(live!.state);
    const resultsLink = links.find((link) => link.textContent === 'Results')!;
    const resultsHeading = nodes(live!, 'heading').find(({ node }) => node.attrs.scientificLabel === 'results')!;
    const stableAnchor = resultsLink.getAttribute('href');
    onChange.mockClear();
    await act(async () => { resultsLink.click(); });
    expect(markdown(live!)).toBe(before);
    expect(onChange).not.toHaveBeenCalled();
    expect(undoDepth(live!.state)).toBe(undoBeforeNavigation);
    expect(live!.state.selection.$from.parent.type.name).toBe('heading');
    expect(resultsHeading.node.attrs.scientificLabel).toBe('results');

    const heading = nodes(live!, 'heading').find(({ node }) => node.attrs.scientificLabel === 'methods');
    expect(heading).toBeTruthy();
    const historyBeforeHeadingEdit = undoDepth(live!.state);
    live!.view.dispatch(live!.state.tr.insertText(' revised', heading!.position + heading!.node.nodeSize - 1));
    await flush();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(mounted.container.querySelectorAll('.te-table-of-contents a')[1].textContent).toBe('Methods revised');
    expect(mounted.container.querySelector('.te-table-of-contents a[href^="#te-cross-reference-"]')?.getAttribute('href')).toBe(stableAnchor);
    expect(undoDepth(live!.state)).toBe(historyBeforeHeadingEdit + 1);
  } finally {
    await mounted.unmount();
    live?.destroy();
  }
});

test('heading edits, moves, and deletion update the rendered TOC without an extra persisted update', async () => {
  const source = '```toc\n```\n\n# Alpha\n\n## Beta\n\n### Gamma';
  const onChange = vi.fn();
  let live: TiptapEditor | null = null;
  const mounted = await mount(<Editor content={source} plugins={pluginSet()} onChange={onChange} onEditorReady={(editor) => { if (editor) live = editor; }} config={noCodeConfig} />);
  try {
    await waitFor('.te-table-of-contents a', mounted.container);
    const editor = live!;
    const beta = nodes(editor, 'heading').find(({ node }) => node.textContent === 'Beta')!;
    editor.view.dispatch(editor.state.tr.insertText(' changed', beta.position + beta.node.nodeSize - 1));
    await flush();
    expect(mounted.container.querySelector('.te-table-of-contents')?.textContent).toContain('Beta changed');
    const changesAfterEdit = onChange.mock.calls.length;
    await flush();
    expect(onChange).toHaveBeenCalledTimes(changesAfterEdit);

    const headings = nodes(editor, 'heading');
    const betaNow = headings.find(({ node }) => node.textContent === 'Beta changed')!;
    const gamma = headings.find(({ node }) => node.textContent === 'Gamma')!;
    const transaction = editor.state.tr.delete(betaNow.position, betaNow.position + betaNow.node.nodeSize);
    const destination = transaction.mapping.map(gamma.position + gamma.node.nodeSize);
    transaction.insert(destination, betaNow.node);
    editor.view.dispatch(transaction);
    await flush();
    const linksAfterMove = [...mounted.container.querySelectorAll('.te-table-of-contents a')].map((link) => link.textContent);
    expect(linksAfterMove.indexOf('Gamma')).toBeLessThan(linksAfterMove.indexOf('Beta changed'));

    const gammaNow = nodes(editor, 'heading').find(({ node }) => node.textContent === 'Gamma')!;
    editor.view.dispatch(editor.state.tr.delete(gammaNow.position, gammaNow.position + gammaNow.node.nodeSize));
    await flush();
    expect(mounted.container.querySelector('.te-table-of-contents')?.textContent).not.toContain('Gamma');
    expect(markdown(editor)).not.toContain('### Gamma');
  } finally {
    await mounted.unmount();
    live?.destroy();
  }
});

test('links share labeled anchors, ephemeral duplicate anchors, keyboard focus, readonly navigation, and reduced motion', async () => {
  const source = '```toc\n```\n\n# Stable {#sec:stable}\n\n## Repeat\n\n### Repeat';
  const onChange = vi.fn();
  let live: TiptapEditor | null = null;
  const previousScrollIntoView = HTMLElement.prototype.scrollIntoView;
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion'), media: query, addListener: vi.fn(), removeListener: vi.fn() }));
  const scroll = vi.fn();
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scroll });
  const mounted = await mount(<Editor editable={false} content={source} plugins={pluginSet()} onChange={onChange} onEditorReady={(editor) => { if (editor) live = editor; }} config={noCodeConfig} />);
  try {
    await waitFor('.tiptap-root h1[id^="te-cross-reference-"]', mounted.container);
    const links = mounted.container.querySelectorAll<HTMLAnchorElement>('.te-table-of-contents a');
    const headings = mounted.container.querySelectorAll<HTMLElement>('.tiptap-root h1, .tiptap-root h2:not(.te-table-of-contents__title), .tiptap-root h3');
    expect(links).toHaveLength(3);
    expect(links[0].getAttribute('href')).toBe(`#${headings[0].id}`);
    expect(headings[0].id).toContain('te-cross-reference-');
    expect(headings[1].id).not.toBe(headings[2].id);
    expect(headings[1].id).toContain('te-toc-');
    expect(markdown(live!)).not.toContain('{#sec:repeat');

    links[1].focus();
    onChange.mockClear();
    await act(async () => { links[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    expect(document.activeElement).toBe(headings[1]);
    expect(scroll).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });
    expect(live!.isEditable).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
  } finally {
    await mounted.unmount();
    live?.destroy();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (previousScrollIntoView) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: previousScrollIntoView });
    else delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
  }
});

test('headings disabled produces an empty explanation; preview derives the same heading links read-only', async () => {
  const source = '```toc\n```\n\n# Visible heading';
  const disabled = makeEditor(source, [], {
    ...noCodeConfig,
    features: { ...noCodeConfig.features, headings: false },
  });
  try {
    const snapshot = buildTableOfContentsSnapshot(disabled.editor.state.doc, DEFAULT_TABLE_OF_CONTENTS_OPTIONS, 'disabled', false);
    expect(snapshot.entries).toEqual([]);
    expect(snapshot.message).toContain('Headings are disabled');
  } finally { disabled.editor.destroy(); }

  const disabledPreview = await mount(<ContentEditorPreview
    content={source}
    plugins={pluginSet()}
    config={{ ...noCodeConfig, features: { ...noCodeConfig.features, headings: false } }}
  />);
  try {
    const explanation = await waitFor('[data-te-table-of-contents] [role="status"]', disabledPreview.container);
    expect(explanation.textContent).toContain('Headings are disabled');
    expect(disabledPreview.container.querySelector('.te-table-of-contents a')).toBeNull();
  } finally { await disabledPreview.unmount(); }

  const mounted = await mount(<ContentEditorPreview content={source} plugins={pluginSet()} config={noCodeConfig} />);
  try {
    expect(await waitFor('.te-table-of-contents a', mounted.container)).toBeTruthy();
    const heading = mounted.container.querySelector<HTMLElement>('.tiptap-root h1')!;
    const link = mounted.container.querySelector<HTMLAnchorElement>('.te-table-of-contents a')!;
    expect(link.href.endsWith(`#${heading.id}`)).toBe(true);
    await act(async () => { link.click(); });
    expect(document.activeElement).toBe(heading);
  } finally { await mounted.unmount(); }
});

test('TOC index listeners clean up, editor instances get independent DOM IDs, and missing-plugin handoff is diagnosed', async () => {
  const source = '```toc\n```\n\n# Section';
  const plugins = pluginSet();
  let first: TiptapEditor | null = null;
  let second: TiptapEditor | null = null;
  const mounted = await mount(<>
    <Editor content={source} plugins={plugins} onEditorReady={(editor) => { if (editor && !first) first = editor; }} config={noCodeConfig} />
    <Editor content={source} plugins={plugins} onEditorReady={(editor) => { if (editor && editor !== first) second = editor; }} config={noCodeConfig} />
  </>);
  const off = vi.spyOn(first!, 'off');
  try {
    const headings = mounted.container.querySelectorAll<HTMLElement>('.tiptap-root h1');
    expect(headings).toHaveLength(2);
    expect(headings[0].id).not.toBe(headings[1].id);
    expect(mounted.container.querySelectorAll('.te-table-of-contents a')).toHaveLength(2);

    await mounted.unmount();
    expect(off).toHaveBeenCalledWith('transaction', expect.any(Function));
    first?.destroy();
    second?.destroy();

    const missing = inspectPluginMarkdown(source, []);
    expect(missing).toHaveLength(1);
    expect(missing[0]).toMatchObject({ kind: 'toc', requiredPlugin: 'toc', source: '```toc\n```\n' });
    expect(inspectPluginMarkdown(source, plugins)).toEqual([]);
  } finally {
    if (mounted.container.isConnected) await mounted.unmount();
    first?.destroy();
    second?.destroy();
  }
});

test('root editor stays free of the opt-in TOC schema and its route has no heavy renderer imports', () => {
  expect(Root).not.toHaveProperty('tocPlugin');
  const extensions = createEditorExtensions({ config: noCodeConfig });
  expect(extensions.some((extension) => /toc/i.test(extension.name))).toBe(false);
  expect(extensions.some((extension) => extension.name === 'pluginLifecycle')).toBe(false);
  const editor = new TiptapEditor({ extensions, content: '# Ordinary heading' });
  try { expect(editor.schema.nodes.scientificTableOfContents).toBeUndefined(); }
  finally { editor.destroy(); }

  const source = readFileSync('src/plugins/toc.tsx', 'utf8');
  expect(source).not.toMatch(/from\s+['"](?:katex|smiles-drawer|mermaid|dompurify|@citation-js\/|citeproc)/);
});
