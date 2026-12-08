import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Editor as TiptapEditor } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { expect, test, vi } from 'vitest';
import { ContentEditorPreview } from '../src/components/editor/ContentEditorPreview';
import { Editor } from '../src/components/editor/Editor';
import { DEFAULT_EDITOR_CONFIG } from '../src/components/editor/EditorConfig';
import { createEditorExtensionSet } from '../src/components/editor/extensions';
import { citationsPlugin, createCitationLibraryStore } from '../src/plugin-entries/citations';
import { crossReferencesPlugin } from '../src/plugin-entries/cross-references';
import { figuresPlugin } from '../src/plugin-entries/figures';
import { mathPlugin } from '../src/plugin-entries/math';
import { inspectPluginMarkdown } from '../src/plugins/markdown-inspection';
import type { EditorPlugin, PluginTarget } from '../src/plugins/types';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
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

function makeEditor(source: string, plugins: readonly EditorPlugin[] = [crossReferencesPlugin()], onUpdate?: () => void) {
  const composition = createEditorExtensionSet({
    plugins,
    config: noCodeConfig,
    unknownPluginSyntax: 'preserve',
  });
  const editor = new TiptapEditor({ extensions: composition.extensions, content: source, ...(onUpdate ? { onUpdate } : {}) });
  return { editor, targets: composition.composition.targetRegistry };
}

function markdown(editor: TiptapEditor): string {
  return (editor.storage as { markdown: { getMarkdown: () => string } }).markdown.getMarkdown();
}

function findNodes(editor: TiptapEditor, type: string): Array<{ node: ProseMirrorNode; position: number }> {
  const result: Array<{ node: ProseMirrorNode; position: number }> = [];
  editor.state.doc.descendants((node, position) => { if (node.type.name === type) result.push({ node, position }); });
  return result;
}

async function mount(element: React.ReactNode) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => { root.render(element); });
  return {
    container,
    async unmount() { await act(async () => { root.unmount(); }); container.remove(); },
  };
}

async function flush(ms = 25) {
  await act(async () => { await new Promise((resolve) => window.setTimeout(resolve, ms)); });
}

async function waitFor<T extends Element>(selector: string, root: ParentNode = document.body): Promise<T> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const found = root.querySelector<T>(selector);
    if (found) return found;
    await flush();
  }
  throw new Error(`Timed out waiting for ${selector}`);
}

async function click(element: Element) {
  await act(async () => { (element as HTMLElement).click(); });
}

async function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  await act(async () => {
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function targetsById(targets: readonly PluginTarget[]) {
  return targets.map((target) => [target.id, target.number]);
}

test('cross-reference codec preserves only valid namespaced calls, escapes, code spans, and citations', async () => {
  const source = [
    '# Methods {#sec:methods}',
    '',
    'See [@sec:methods], but keep `[@sec:methods]`, \\[@sec:methods], [@doe2024], [@sec:bad.id], [@Sec:bad], and [@sec:bad id] literal.',
  ].join('\n');
  const { editor } = makeEditor(source);
  try {
    expect(findNodes(editor, 'scientificCrossReference')).toHaveLength(1);
    const heading = findNodes(editor, 'heading')[0].node;
    expect(heading.attrs.scientificLabel).toBe('methods');
    expect(heading.textContent).toBe('Methods');
    const output = markdown(editor);
    expect(output).toContain('# Methods {#sec:methods}');
    expect(output).toContain('[@sec:methods]');
    expect(output).toContain('`[@sec:methods]`');
    expect(output).toContain('[@doe2024]');
    expect(output).toContain('[@sec:bad.id]');
    expect(output).toContain('[@Sec:bad]');
    expect(output).toContain('[@sec:bad id]');
    const reopened = makeEditor(output);
    try {
      expect(reopened.editor.getJSON()).toEqual(editor.getJSON());
      expect(findNodes(reopened.editor, 'scientificCrossReference')).toHaveLength(1);
    } finally { reopened.editor.destroy(); }

    const citations = citationsPlugin({
      source: 'external',
      references: createCitationLibraryStore({ revision: 0, format: 'csl-json', source: '[]', entries: [{ id: 'doe2024' }] }),
    });
    const withCitations = makeEditor('[@doe2024] and [@sec:methods]', [citations, crossReferencesPlugin()]);
    try {
      expect(findNodes(withCitations.editor, 'scientificCitation')).toHaveLength(1);
      expect(findNodes(withCitations.editor, 'scientificCrossReference')).toHaveLength(1);
      expect(markdown(withCitations.editor)).toContain('[@doe2024] and [@sec:methods]');
    } finally { withCitations.editor.destroy(); }
  } finally { editor.destroy(); }
});

test('preserve mode keeps section labels and reference calls when their plugin is absent', () => {
  const source = '# Methods {#sec:methods}\n\nSee [@sec:methods].';
  const { editor } = makeEditor(source, []);
  try {
    expect(markdown(editor)).toContain('# Methods {#sec:methods}');
    expect(markdown(editor)).toContain('[@sec:methods]');
    expect(findNodes(editor, 'pluginOpaqueInline')).toHaveLength(2);
  } finally { editor.destroy(); }
});

test('section labels on H1–H4 retain Unicode titles and number skipped levels as 1, 1.1, 1.2', async () => {
  const source = [
    '# Resultados {#sec:resultados}',
    '',
    '### Métodos científicos — Δ {#sec:metodos}',
    '',
    '#### Subnivel omitido {#sec:subnivel}',
    '',
    '#### Segunda rama {#sec:rama}',
    '',
    '## Discusión {#sec:discusion}',
    '',
    'Final paragraph.',
  ].join('\n');
  const { editor, targets } = makeEditor(source);
  try {
    await flush();
    const sections = targets.getAll().filter((target) => target.kind === 'section');
    expect(targetsById(sections)).toEqual([
      ['sec:resultados', '1'],
      ['sec:metodos', '1.1'],
      ['sec:subnivel', '1.1.1'],
      ['sec:rama', '1.1.2'],
      ['sec:discusion', '1.2'],
    ]);
    expect(findNodes(editor, 'heading').map(({ node }) => node.attrs.level)).toEqual([1, 3, 4, 4, 2]);
    expect(findNodes(editor, 'heading')[1].node.textContent).toBe('Métodos científicos — Δ');
    const output = markdown(editor);
    expect(output).toContain('### Métodos científicos — Δ {#sec:metodos}');
    const reopened = makeEditor(output);
    try { expect(reopened.editor.getJSON()).toEqual(editor.getJSON()); } finally { reopened.editor.destroy(); }
  } finally { editor.destroy(); }
});

test('H1, H3, H3 section numbering collapses the skipped level to 1, 1.1, 1.2', async () => {
  const source = '# Root {#sec:root}\n\n### First child {#sec:first}\n\n### Second child {#sec:second}';
  const { editor, targets } = makeEditor(source);
  try {
    await flush();
    expect(targets.getAll().map(({ id, number }) => [id, number])).toEqual([
      ['sec:root', '1'], ['sec:first', '1.1'], ['sec:second', '1.2'],
    ]);
  } finally { editor.destroy(); }
});

test('missing and duplicate labels stay visible and never resolve to a first-match target', async () => {
  const source = [
    '# First {#sec:repeat}',
    '',
    '# Second {#sec:repeat}',
    '',
    ':::figure {#fig:repeat}',
    '![First](first.png)',
    '',
    'caption: First figure.',
    ':::',
    '',
    ':::figure {#fig:repeat}',
    '![Second](second.png)',
    '',
    'caption: Second figure.',
    ':::',
    '',
    '[@sec:repeat], [@fig:repeat], and [@sec:missing].',
  ].join('\n');
  const mounted = await mount(<Editor content={source} plugins={[figuresPlugin(), crossReferencesPlugin()]} unknownPluginSyntax="preserve" config={noCodeConfig} />);
  try {
    const ambiguous = await waitForAll<HTMLElement>('.te-cross-reference[data-status="ambiguous"]', mounted.container, 2);
    const missing = await waitFor<HTMLElement>('.te-cross-reference[data-status="missing"]', mounted.container);
    expect(ambiguous.every((reference) => reference.querySelector('a') === null)).toBe(true);
    expect(ambiguous.every((reference) => reference.textContent?.toLowerCase().includes('ambiguous'))).toBe(true);
    expect(missing.querySelector('a')).toBeNull();
    expect(missing.textContent).toContain('Unresolved target sec:missing');
    expect(mounted.container.querySelectorAll('.te-cross-reference-target')).toHaveLength(0);
    expect(mounted.container.textContent).toContain('Duplicate section label sec:repeat');
    expect(mounted.container.textContent).toContain('Duplicate figure label repeat');
  } finally { await mounted.unmount(); }
});

test('deleting a labeled target makes its call pending and undo restores the same resolution', async () => {
  const plugin = crossReferencesPlugin();
  let live: TiptapEditor | null = null;
  const mounted = await mount(<Editor
    content={'# Methods {#sec:methods}\n\nRead [@sec:methods].'}
    plugins={[plugin]}
    config={noCodeConfig}
    onEditorReady={(editor) => { if (editor) live = editor; }}
  />);
  try {
    await waitFor('a[aria-label="Cross-reference to Section 1"]', mounted.container);
    const heading = findNodes(live!, 'heading')[0];
    await act(async () => { live!.view.dispatch(live!.state.tr.delete(heading.position, heading.position + heading.node.nodeSize)); });
    await waitFor('.te-cross-reference[data-status="missing"]', mounted.container);
    await act(async () => { expect(live!.commands.undo()).toBe(true); });
    await waitFor('a[aria-label="Cross-reference to Section 1"]', mounted.container);
    expect(markdown(live!)).toContain('[@sec:methods]');
  } finally { await mounted.unmount(); live?.destroy(); }
});

test('pasted heading and equation labels get deterministic suffixes without changing imported duplicates', () => {
  const source = '# First {#sec:methods}\n\n# Existing suffix {#sec:methods-1}\n\n# Copy {#sec:methods}';
  const { editor } = makeEditor(source, [mathPlugin(), crossReferencesPlugin()]);
  try {
    expect(findNodes(editor, 'heading').map(({ node }) => node.attrs.scientificLabel)).toEqual(['methods', 'methods-1', 'methods']);
    const copy = findNodes(editor, 'heading')[2];
    editor.view.dispatch(editor.state.tr.insert(editor.state.doc.content.size, copy.node.copy(copy.node.content)));
    expect(findNodes(editor, 'heading').map(({ node }) => node.attrs.scientificLabel)).toEqual(['methods', 'methods-1', 'methods', 'methods-2']);
    expect(editor.commands.undo()).toBe(true);
    expect(findNodes(editor, 'heading')).toHaveLength(3);
    expect(editor.commands.redo()).toBe(true);
    expect(findNodes(editor, 'heading').at(-1)?.node.attrs.scientificLabel).toBe('methods-2');

    const equations = '$$ {#eq:energy}\nx^2\n$$\n\n$$ {#eq:energy-1}\ny^2\n$$';
    const withEquations = makeEditor(`${source}\n\n${equations}`, [mathPlugin(), crossReferencesPlugin()]);
    try {
      const equation = findNodes(withEquations.editor, 'scientificMathBlock')[0];
      withEquations.editor.view.dispatch(withEquations.editor.state.tr.insert(withEquations.editor.state.doc.content.size, equation.node.copy(equation.node.content)));
      expect(findNodes(withEquations.editor, 'scientificMathBlock').map(({ node }) => node.attrs.label)).toEqual(['eq:energy', 'eq:energy-1', 'eq:energy-2']);
    } finally { withEquations.editor.destroy(); }
  } finally { editor.destroy(); }
});

test('math and figures providers share current numbering, and reordering does not rewrite call Markdown', async () => {
  const source = [
    '# Results {#sec:results}',
    '',
    'Calls: [@eq:energy], [@fig:first], [@fig:second], and [@tbl:values].',
    '',
    '$$ {#eq:energy}',
    'E=mc^2',
    '$$',
    '',
    ':::figure {#fig:first}',
    '![First](first.png)',
    '',
    'caption: First figure.',
    ':::',
    '',
    ':::figure {#fig:second}',
    '![Second](second.png)',
    '',
    'caption: Second figure.',
    ':::',
    '',
    ':::table {#tbl:values}',
    '| Value |',
    '| --- |',
    '| 3 |',
    '',
    'caption: Values.',
    ':::',
  ].join('\n');
  const onUpdate = vi.fn();
  const { editor, targets } = makeEditor(source, [mathPlugin(), figuresPlugin(), crossReferencesPlugin()], onUpdate);
  try {
    await flush();
    onUpdate.mockClear();
    expect(targetsById(targets.getAll())).toEqual([
      ['sec:results', '1'], ['eq:energy', 1], ['fig:first', 1], ['fig:second', 2], ['tbl:values', 1],
    ]);
    const originalCalls = markdown(editor).match(/\[@(?:eq|fig|tbl):[A-Za-z0-9_-]+\]/g);
    const figures = findNodes(editor, 'scientificFigure');
    const first = figures[0];
    const second = figures[1];
    const transaction = editor.state.tr.delete(first.position, first.position + first.node.nodeSize);
    transaction.insert(transaction.mapping.map(second.position + second.node.nodeSize), first.node);
    let transactionCount = 0;
    editor.on('transaction', () => { transactionCount += 1; });
    editor.view.dispatch(transaction);
    await flush();
    expect(targets.getAll().find((target) => target.id === 'fig:first')?.number).toBe(2);
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(markdown(editor).match(/\[@(?:eq|fig|tbl):[A-Za-z0-9_-]+\]/g)).toEqual(originalCalls);
    await flush(75);
    const stableTransactionCount = transactionCount;
    await flush(75);
    expect(transactionCount).toBe(stableTransactionCount);
    expect(transactionCount).toBeLessThan(4);
    expect(editor.commands.undo()).toBe(true);
    await flush();
    expect(targets.getAll().find((target) => target.id === 'fig:first')?.number).toBe(1);
  } finally { editor.destroy(); }
});

test('read-only preview links navigate with editor-prefixed DOM IDs and separate instances do not collide', async () => {
  const source = '# Results {#sec:results}\n\nSee [@sec:results].';
  const plugins = [crossReferencesPlugin()];
  const mounted = await mount(<>
    <Editor content={source} plugins={plugins} unknownPluginSyntax="preserve" config={noCodeConfig} />
    <ContentEditorPreview content={source} plugins={plugins} unknownPluginSyntax="preserve" config={noCodeConfig} />
    <ContentEditorPreview content={source} plugins={plugins} unknownPluginSyntax="preserve" config={noCodeConfig} />
  </>);
  try {
    const links = await waitForAll('a[aria-label="Cross-reference to Section 1"]', mounted.container, 3);
    const ids = [...mounted.container.querySelectorAll<HTMLElement>('[data-te-cross-reference-target="sec:results"]')].map((element) => element.id);
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
    expect(links.map((link) => decodeURIComponent(link.getAttribute('href') ?? ''))).toEqual(ids.map((id) => `#${id}`));
    const scroll = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scroll });
    await click(links[1]);
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(mounted.container.querySelectorAll('[data-te-cross-reference-picker-root]')).toHaveLength(0);
  } finally { await mounted.unmount(); }
});

test('renaming a target updates title-formatted calls while keeping its label and DOM link stable', async () => {
  let live: TiptapEditor | null = null;
  const mounted = await mount(<Editor
    content={'# Métodos {#sec:methods}\n\nSee [@sec:methods].'}
    plugins={[crossReferencesPlugin()]}
    config={noCodeConfig}
    onEditorReady={(editor) => { if (editor) live = editor; }}
  />);
  try {
    const automatic = await waitFor<HTMLAnchorElement>('a[aria-label="Cross-reference to Section 1"]', mounted.container);
    const href = automatic.getAttribute('href');
    const reference = findNodes(live!, 'scientificCrossReference')[0];
    await act(async () => {
      live!.view.dispatch(live!.state.tr.setNodeMarkup(reference.position, undefined, { ...reference.node.attrs, format: 'title' }));
    });
    expect(mounted.container.querySelector('.te-cross-reference a')?.textContent).toBe('Métodos');
    const heading = findNodes(live!, 'heading')[0];
    await act(async () => {
      live!.view.dispatch(live!.state.tr.insertText('Resultados', heading.position + 1, heading.position + 1 + heading.node.textContent.length));
    });
    await waitFor('a[aria-label="Cross-reference to Resultados"]', mounted.container);
    expect(mounted.container.querySelector('.te-cross-reference a')?.getAttribute('href')).toBe(href);
    expect(markdown(live!)).toContain('{#sec:methods}');
    expect(markdown(live!)).toContain('[@sec:methods]');
  } finally { await mounted.unmount(); live?.destroy(); }
});

test('labeling the selected heading creates a deterministic ASCII label in one undoable keyboard-accessible action', async () => {
  let live: TiptapEditor | null = null;
  const onChange = vi.fn();
  const mounted = await mount(<Editor
    content={'# Café Data {#sec:cafe-data}\n\n# Café Data\n\nSee [@sec:cafe-data-1].'}
    onChange={onChange}
    plugins={[crossReferencesPlugin()]}
    config={noCodeConfig}
    onEditorReady={(editor) => { if (editor) live = editor; }}
  />);
  try {
    const labelButton = await waitFor<HTMLButtonElement>('button[aria-label="Label selected section"]', mounted.container);
    expect(labelButton.tabIndex).toBe(0);
    const paragraph = findNodes(live!, 'paragraph')[0];
    await act(async () => { live!.commands.setTextSelection(paragraph.position + 1); });
    expect(labelButton.disabled).toBe(true);
    const heading = findNodes(live!, 'heading')[1];
    await act(async () => { live!.commands.setTextSelection(heading.position + 1); });
    expect(labelButton.disabled).toBe(false);
    const changesBeforeLabel = onChange.mock.calls.length;
    await click(labelButton);
    expect(onChange).toHaveBeenCalledTimes(changesBeforeLabel + 1);
    expect(markdown(live!)).toContain('# Café Data {#sec:cafe-data-1}');
    await waitFor('a[aria-label="Cross-reference to Section 2"]', mounted.container);
    await act(async () => { expect(live!.commands.undo()).toBe(true); });
    expect(markdown(live!)).not.toContain('{#sec:cafe-data-1}');
    await waitFor('.te-cross-reference[data-status="missing"]', mounted.container);
  } finally { await mounted.unmount(); live?.destroy(); }
});

async function waitForAll<T extends Element>(selector: string, root: ParentNode, count: number): Promise<T[]> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const found = [...root.querySelectorAll<T>(selector)];
    if (found.length >= count) return found;
    await flush();
  }
  throw new Error(`Timed out waiting for ${count} matches of ${selector}`);
}

test('accessible picker preserves a cancelled slash trigger and inserts with one undoable change', async () => {
  const plugin = crossReferencesPlugin();
  let live: TiptapEditor | null = null;
  const onChange = vi.fn();
  const plugins = [plugin];
  function ControlledHarness() {
    const [content, setContent] = useState('# Methods {#sec:methods}\n\nSee /cross-reference');
    return <>
      <Editor
        content={content}
        onChange={(markdownSource) => { onChange(markdownSource); setContent(markdownSource); }}
        plugins={plugins}
        config={noCodeConfig}
        onEditorReady={(editor) => { if (editor) live = editor; }}
      />
      <ContentEditorPreview content={content} plugins={plugins} unknownPluginSyntax="preserve" config={noCodeConfig} />
    </>;
  }
  const mounted = await mount(<ControlledHarness />);
  try {
    const toolbar = await waitFor<HTMLButtonElement>('button[aria-label="Insert cross-reference"]', mounted.container);
    const changeCountBeforeCancel = onChange.mock.calls.length;
    await click(toolbar);
    const dialog = await waitFor<HTMLElement>('[role="dialog"][aria-modal="true"]');
    const search = await waitFor<HTMLInputElement>('input[aria-label="Search cross-reference targets"]', dialog);
    expect(document.activeElement).toBe(search);
    await act(async () => { search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    await flush();
    expect(document.querySelector('[role="dialog"][aria-modal="true"]')).toBeNull();
    expect(markdown(live!)).toContain('/cross-reference');
    expect(onChange).toHaveBeenCalledTimes(changeCountBeforeCancel);
    expect(document.activeElement).toBe(live!.view.dom);

    let triggerPosition = 0;
    live!.state.doc.descendants((node, position) => {
      if (node.isText && node.text?.includes('/cross-reference')) triggerPosition = position + node.text.indexOf('/cross-reference');
    });
    await act(async () => { live!.commands.setTextSelection({ from: triggerPosition, to: triggerPosition + '/cross-reference'.length }); });
    await click(toolbar);
    const insertDialog = await waitFor<HTMLElement>('[role="dialog"][aria-modal="true"]');
    const input = insertDialog.querySelector<HTMLInputElement>('input[aria-label="Search cross-reference targets"]')!;
    await setInputValue(input, 'methods');
    await flush();
    const result = await waitFor<HTMLButtonElement>('[role="option"]', insertDialog);
    await click(result);
    expect(markdown(live!)).toContain('[@sec:methods]');
    expect(onChange).toHaveBeenCalledTimes(changeCountBeforeCancel + 1);
    await waitFor('.te-preview a[aria-label="Cross-reference to Section 1"]', mounted.container);
    const inserted = markdown(live!);
    await act(async () => { expect(live!.commands.undo()).toBe(true); });
    expect(markdown(live!)).not.toContain('[@sec:methods]');
    expect(markdown(live!)).toBe(inserted.replace('[@sec:methods]', '/cross-reference'));
  } finally {
    document.querySelector('[data-te-cross-reference-picker-root]')?.remove();
    await mounted.unmount();
    live?.destroy();
  }
});

test('streaming reports unavailable target providers and missing labels without confusing citations or code', () => {
  const source = [
    '# Methods {#sec:methods}',
    '',
    '[@sec:missing] [@eq:energy] [@doe2024] `[@fig:code]`',
  ].join('\n');
  const diagnostics = inspectPluginMarkdown(source, [
    { id: 'cross-references' },
    { id: 'citations', citationSource: { mode: 'external', isReady: () => true } },
  ]);
  expect(diagnostics.map(({ requiredPlugin, kind, source: text }) => [requiredPlugin, kind, text])).toEqual([
    ['cross-references', 'cross-reference', '[@sec:missing]'],
    ['math', 'cross-reference', '[@eq:energy]'],
  ]);

  const labels = inspectPluginMarkdown([
    '# Methods {#sec:methods}',
    '',
    '$$ {#eq:energy}',
    'x^2',
    '$$',
  ].join('\n'), [{ id: 'math' }]);
  expect(labels.map(({ requiredPlugin, kind }) => [requiredPlugin, kind])).toEqual([
    ['cross-references', 'target-label'],
  ]);

  const nestedFigure = [
    'See [@fig:deep].',
    '',
    '::::figure {#fig:deep}',
    '![Deep](deep.png)',
    '',
    'caption: Nested figure.',
    '::::',
  ].join('\n');
  expect(inspectPluginMarkdown(nestedFigure, [
    { id: 'cross-references' },
    { id: 'figures' },
  ])).toEqual([]);
});
