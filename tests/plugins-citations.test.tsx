import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { Editor as TiptapEditor } from '@tiptap/core';
import { expect, test, vi } from 'vitest';
import { createEditorExtensions } from '../src/components/editor/extensions';
import { ContentEditorPreview } from '../src/components/editor/ContentEditorPreview';
import { Editor } from '../src/components/editor/Editor';
import { DEFAULT_EDITOR_CONFIG } from '../src/components/editor/EditorConfig';
import {
  citationsPlugin,
  createCitationLibraryStore,
  createCitationSettingsStore,
  importBibTeX,
  importCSLJSON,
  parseCitationCluster,
  serializeCitationCluster,
  type CitationPluginOptions,
} from '../src/plugin-entries/citations';
import { formatCitationDocument, loadCitationRuntime } from '../src/plugins/citations-runtime';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
// ProseMirror scrolls to the new selection after a committed command. jsdom
// does not implement this layout API, so return an empty client rect list.
if (!Element.prototype.getClientRects) {
  Object.defineProperty(Element.prototype, 'getClientRects', {
    configurable: true,
    value: () => [] as unknown as DOMRectList,
  });
}
if (!Range.prototype.getClientRects) {
  Object.defineProperty(Range.prototype, 'getClientRects', {
    configurable: true,
    value: () => [] as unknown as DOMRectList,
  });
}
if (!Range.prototype.getBoundingClientRect) {
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
    configurable: true,
    value: () => new DOMRect(),
  });
}

const bibliography = String.raw`@string{journal = {Journal of Tests}}

@article{doe2024,
  title = {An {Nested} Study of Café Data},
  author = {Doe, Jane},
  year = {2024},
  journal = journal
}

@article{doe2024b,
  title = {A Second Study},
  author = {Doe, Jane},
  year = {2024},
  journal = {Journal of Tests}
}

@article{roe2023,
  title = {A Useful Result},
  author = {Roe, Alex},
  year = {2023},
  journal = {Journal of Tests}
}`;

const noCodeConfig = {
  features: { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false },
};

function getMarkdown(editor: TiptapEditor): string {
  return (editor.storage as { markdown: { getMarkdown: () => string } }).markdown.getMarkdown();
}

function makeEditor(markdown: string, plugin: ReturnType<typeof citationsPlugin>) {
  return new TiptapEditor({
    extensions: createEditorExtensions({ plugins: [plugin], config: { ...DEFAULT_EDITOR_CONFIG, ...noCodeConfig } }),
    content: markdown,
  });
}

async function mount(element: React.ReactNode) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => { root.render(element); });
  return {
    container,
    async unmount() {
      await act(async () => { root.unmount(); });
      container.remove();
    },
  };
}

async function flush(ms = 50) {
  await act(async () => { await new Promise((resolve) => window.setTimeout(resolve, ms)); });
}

async function waitFor<T extends Element>(selector: string, root: ParentNode = document.body): Promise<T> {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const found = root.querySelector<T>(selector);
    if (found) return found;
    await flush(20);
  }
  throw new Error(`Timed out waiting for ${selector}`);
}

async function click(element: Element) {
  await act(async () => { (element as HTMLElement).click(); });
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

test('citation cluster grammar round-trips locators, suppression, and escaped separators', () => {
  const items = [
    { key: 'doe2024', locator: '12; 14, 20', label: 'pp.', prefix: 'see; also, ', suffix: ' (“quoted”)', suppressAuthor: true },
    { key: 'roe2023', locator: 'section 3', prefix: 'compare ' },
  ] as const;
  const markdown = serializeCitationCluster(items);
  expect(markdown).toContain('-@doe2024');
  expect(parseCitationCluster(markdown)).toEqual(items);
  expect(parseCitationCluster('[@doe2024, p. 12; -@roe2023]')).toEqual([
    { key: 'doe2024', label: 'p.', locator: '12' },
    { key: 'roe2023', suppressAuthor: true },
  ]);
  expect(parseCitationCluster('[@eq:energy]')).toBeNull();
  expect(parseCitationCluster('[@doe2024, prefix="unfinished]')).toBeNull();
});

test('BibTeX import keeps original Unicode and macro source, and rejects reserved or duplicate keys', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch');
  const imported = await importBibTeX(bibliography);
  expect(fetchSpy).not.toHaveBeenCalled();
  fetchSpy.mockRestore();
  expect(imported.originalBibTeX).toBe(bibliography);
  expect(imported.source).toBe(bibliography);
  expect(imported.entries.map((entry) => String(entry.id))).toEqual(['doe2024', 'doe2024b', 'roe2023']);
  expect(imported.entries[0].title).toContain('Café');
  await expect(importBibTeX('@article{eq:energy, title={Reserved}}')).rejects.toThrow('reserved prefix');
  await expect(importBibTeX('@article{same, title={A}}\n@article{same, title={B}}')).rejects.toThrow('Duplicate reference key');
  await expect(importBibTeX('not BibTeX')).rejects.toThrow('no reference entries');
});

test('CSL-JSON validation rejects malformed sources and duplicate IDs without replacing the current library', async () => {
  const original = await importBibTeX('@article{old2020, title={Old}, author={Old, Alex}, year={2020}}');
  const store = createCitationLibraryStore(original);
  const before = store.getSnapshot();
  await expect(importCSLJSON('{bad json')).rejects.toThrow('Could not parse CSL-JSON');
  await expect(importCSLJSON('[{"id":"same","type":"article"},{"id":"same","type":"article"}]')).rejects.toThrow('Duplicate reference key');
  expect(store.getSnapshot()).toBe(before);
  expect(store.getSnapshot().entries[0].id).toBe('old2020');
  const cslSource = '[{"id":"new2025","type":"article","title":"New"}]';
  const csl = await importCSLJSON(cslSource);
  expect(csl.source).toBe(cslSource);
  expect(csl.entries[0].id).toBe('new2025');
});

test('embedded bibliography and citation codecs preserve clusters through edit, save, and reopen', async () => {
  const cluster = serializeCitationCluster([
    { key: 'doe2024', label: 'p.', locator: '12' },
    { key: 'roe2023', suppressAuthor: true, suffix: '; see also, "above"' },
  ]);
  const source = [
    `A result ${cluster} and literal \`[@ignored]\`.`,
    '',
    '~~~ bibliography bibtex',
    bibliography,
    '~~~',
    '',
    ':::references',
    ':::',
  ].join('\n');
  const plugin = citationsPlugin({ source: 'embedded' });
  const editor = makeEditor(source, plugin);
  try {
    expect(getMarkdown(editor)).toBe(source);
    const citationNodes: Array<{ id: string; items: unknown }> = [];
    editor.state.doc.descendants((node) => {
      if (node.type.name === 'scientificCitation') citationNodes.push({ id: String(node.attrs.clusterId), items: node.attrs.items });
    });
    expect(citationNodes).toHaveLength(1);
    expect(citationNodes[0].id).not.toBe('doe2024');
    expect(citationNodes[0].items).toEqual([
      { key: 'doe2024', label: 'p.', locator: '12' },
      { key: 'roe2023', suppressAuthor: true, suffix: '; see also, "above"' },
    ]);
    editor.commands.insertContentAt(1, ' edited');
    const edited = getMarkdown(editor);
    expect(edited).toContain(cluster);
    editor.commands.setContent(edited);
    expect(getMarkdown(editor)).toContain(cluster);
    expect(getMarkdown(editor)).toContain('~~~ bibliography bibtex');
  } finally {
    editor.destroy();
  }
});

test('real CSL processing uses document order, author/year suffixes, locators, and cited-only bibliography', async () => {
  const library = await importBibTeX(bibliography);
  const authorDate = await formatCitationDocument([
    { id: 'one', items: [{ key: 'doe2024', locator: '12', label: 'p.' }] },
    { id: 'two', items: [{ key: 'doe2024b' }] },
  ], library.entries, { style: { id: 'apa' }, locale: { id: 'en-US' } });
  expect([...authorDate.citations]).toEqual([
    ['one', '(Doe, 2024b, p. 12)'],
    ['two', '(Doe, 2024a)'],
  ]);
  expect(authorDate.bibliography).toEqual([
    'Doe, J. (2024a). A Second Study. Journal of Tests.',
    'Doe, J. (2024b). An Nested Study of Café Data. Journal of Tests.',
  ]);
  expect(authorDate.bibliography).toHaveLength(2);
  expect(authorDate.bibliography.join('\n')).not.toContain('A Useful Result');

  const runtime = await loadCitationRuntime();
  const defaultLocale = runtime.csl.locales.get('en-US') ?? '';
  const localizedLocale = defaultLocale.replace(
    /(<term[^>]*name="page"[^>]*form="short"[^>]*>)[\s\S]*?(<\/term>)/i,
    '$1PAGE$2',
  );
  expect(localizedLocale).not.toBe(defaultLocale);
  const localized = await formatCitationDocument([
    { id: 'localized', items: [{ key: 'doe2024', locator: '12', label: 'p.' }] },
  ], library.entries, {
    style: { id: 'apa' },
    locale: { id: 'en-US', definition: localizedLocale },
  });
  expect(localized.citations.get('localized')).toContain('PAGE 12');

  const numeric = await formatCitationDocument([
    { id: 'first', items: [{ key: 'roe2023' }] },
    { id: 'second', items: [{ key: 'doe2024' }] },
  ], library.entries, { style: { id: 'vancouver' }, locale: { id: 'en-US' } });
  expect([...numeric.citations]).toEqual([
    ['first', '(1)'],
    ['second', '(2)'],
  ]);
  expect(numeric.bibliography.every((entry) => !/<[^>]+>/.test(entry))).toBe(true);
  expect(numeric.bibliography).toHaveLength(2);

  const moved = await formatCitationDocument([
    { id: 'second', items: [{ key: 'doe2024' }] },
  ], library.entries, { style: { id: 'vancouver' }, locale: { id: 'en-US' } });
  expect(moved.citations.get('second')).toBe('(1)');
  expect(moved.bibliography).toHaveLength(1);
  expect(moved.bibliography.join(' ')).toContain('Nested Study');
});

test('a missing key stays visible and does not stop known clusters or create a bibliography orphan', async () => {
  const library = await importBibTeX(bibliography);
  const result = await formatCitationDocument([
    { id: 'known', items: [{ key: 'doe2024' }] },
    { id: 'missing', items: [{ key: 'not-in-library' }] },
  ], library.entries, { style: { id: 'apa' }, locale: { id: 'en-US' } });
  expect(result.citations.has('known')).toBe(true);
  expect(result.missingKeys.get('missing')).toEqual(['not-in-library']);
  expect(result.bibliography).toHaveLength(1);
});

test('embedded sources are exclusive and citation fields render as safe text', async () => {
  const duplicateSources = [
    '[@unsafe]',
    '',
    '```bibliography csl-json',
    '[{"id":"unsafe","type":"article","title":"<img src=x onerror=alert(1)>","author":[{"family":"Doe"}],"issued":{"date-parts":[[2024]]}}]',
    '```',
    '',
    '~~~bibliography bibtex',
    '@article{second, title={Second}}',
    '~~~',
    '',
    ':::references',
    ':::',
  ].join('\n');
  const errors = vi.fn();
  const editor = makeEditor(duplicateSources, citationsPlugin({ source: 'embedded', onError: errors }));
  try {
    await flush(100);
    const snapshot = (editor.storage as unknown as { citations: { getSnapshot: () => { status: string; message?: string } } }).citations.getSnapshot();
    expect(snapshot.status).toBe('error');
    expect(snapshot.message).toContain('Only one embedded bibliography source');
    expect(errors).toHaveBeenCalledTimes(1);
  } finally {
    editor.destroy();
  }

  const unsafeMarkdown = [
    '[@unsafe]',
    '',
    '```bibliography csl-json',
    '[{"id":"unsafe","type":"article","title":"<img src=x onerror=alert(1)>","author":[{"family":"Doe"}],"issued":{"date-parts":[[2024]]}}]',
    '```',
    '',
    ':::references',
    ':::',
  ].join('\n');
  const plugin = citationsPlugin({ source: 'embedded' });
  const mounted = await mount(<ContentEditorPreview content={unsafeMarkdown} plugins={[plugin]} config={noCodeConfig} />);
  try {
    const bibliographyItem = await waitFor('.te-citations-bibliography ol li', mounted.container);
    expect(bibliographyItem.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(bibliographyItem.querySelector('img')).toBeNull();
    expect(bibliographyItem.querySelector('[onerror]')).toBeNull();
    expect(bibliographyItem.innerHTML).not.toMatch(/<\/?(?:div|i)\b/i);
  } finally {
    await mounted.unmount();
  }
});

test('an external source rejects an embedded bibliography instead of merging it', async () => {
  const library = createCitationLibraryStore(await importBibTeX('@article{known, title={External}}'));
  const plugin = citationsPlugin({ source: 'external', references: library });
  const editor = makeEditor('[@known]\n\n```bibliography bibtex\n@article{embedded, title={Embedded}}\n```', plugin);
  try {
    await flush(100);
    const snapshot = (editor.storage as unknown as { citations: { getSnapshot: () => { status: string; message?: string } } }).citations.getSnapshot();
    expect(snapshot.status).toBe('error');
    expect(snapshot.message).toContain('uses external references');
  } finally {
    editor.destroy();
  }
});

test('two editors have isolated sources and settings; changing style only updates views, not Markdown or history', async () => {
  const firstLibrary = createCitationLibraryStore(await importBibTeX('@article{same, title={First Source}, author={Doe, Jane}, year={2024}}'));
  const secondLibrary = createCitationLibraryStore(await importBibTeX('@article{same, title={Second Source}, author={Roe, Alex}, year={2023}}'));
  const firstSettings = createCitationSettingsStore({ style: 'apa', locale: 'en-US' });
  const secondSettings = createCitationSettingsStore({ style: 'vancouver', locale: 'en-US' });
  const firstPlugin = citationsPlugin({ source: 'external', references: firstLibrary, settings: firstSettings });
  const secondPlugin = citationsPlugin({ source: 'external', references: secondLibrary, settings: secondSettings });
  const first = makeEditor('[@same]\n\n:::references\n:::', firstPlugin);
  const second = makeEditor('[@same]\n\n:::references\n:::', secondPlugin);
  try {
    await flush(120);
    const firstRender = (first.storage as unknown as { citations: { getSnapshot: () => { status: string; message?: string } } }).citations.getSnapshot();
    const secondRender = (second.storage as unknown as { citations: { getSnapshot: () => { status: string; message?: string } } }).citations.getSnapshot();
    expect(firstRender.status, firstRender.message).toBe('ready');
    expect(secondRender.status, secondRender.message).toBe('ready');
    expect([...firstRender.citations.values()].join(' ')).toContain('Doe');
    expect([...secondRender.citations.values()].join(' ')).toContain('1');
    expect(firstRender.bibliography.join(' ')).toContain('First Source');
    expect(secondRender.bibliography.join(' ')).toContain('Second Source');
    const original = getMarkdown(first);
    first.commands.insertContent(' note');
    const edited = getMarkdown(first);
    firstSettings.update({ style: 'vancouver', locale: 'es-ES' });
    await flush(100);
    expect(getMarkdown(first)).toBe(edited);
    expect(getMarkdown(first)).not.toBe(original);
    expect(first.commands.undo()).toBe(true);
    expect(getMarkdown(first)).toBe(original);
    expect(secondRender.bibliography.join(' ')).toContain('Second Source');
  } finally {
    first.destroy();
    second.destroy();
  }
});

test('an obsolete reference revision cannot overwrite the newer rendered document state', async () => {
  const initial = await importCSLJSON([{ id: 'key', type: 'article', title: 'Old Title', author: [{ family: 'Doe', given: 'Jane' }], issued: { 'date-parts': [[2020]] } }]);
  const replacement = await importCSLJSON([{ id: 'key', type: 'article', title: 'New Title', author: [{ family: 'Doe', given: 'Jane' }], issued: { 'date-parts': [[2025]] } }]);
  const store = createCitationLibraryStore(initial);
  let release: ((runtime: Awaited<ReturnType<typeof loadCitationRuntime>>) => void) | undefined;
  let calls = 0;
  const delayedLoader = () => {
    calls += 1;
    if (calls === 1) return new Promise<Awaited<ReturnType<typeof loadCitationRuntime>>>((resolve) => { release = resolve; });
    return loadCitationRuntime();
  };
  const plugin = citationsPlugin({ source: 'external', references: store, loadRuntime: delayedLoader });
  const editor = makeEditor('[@key]\n\n:::references\n:::', plugin);
  try {
    await flush(30);
    expect(calls).toBe(1);
    store.replace(replacement);
    await flush(120);
    const rendered = (editor.storage as unknown as { citations: { getSnapshot: () => { status: string; message?: string } } }).citations.getSnapshot();
    expect(rendered.status, rendered.message).toBe('ready');
    expect(rendered.bibliography.join(' ')).toContain('New Title');
    release?.(await loadCitationRuntime());
    await flush(80);
    const finalSnapshot = (editor.storage as unknown as { citations: { getSnapshot: () => { bibliography: readonly string[] } } }).citations.getSnapshot();
    expect(finalSnapshot.bibliography.join(' ')).toContain('New Title');
    expect(finalSnapshot.bibliography.join(' ')).not.toContain('Old Title');
  } finally {
    editor.destroy();
  }
});

test('accessible insert/edit dialog cancels without edits and saves as one undo step', async () => {
  const snapshot = await importBibTeX(bibliography);
  const library = createCitationLibraryStore(snapshot);
  const plugin = citationsPlugin({ source: 'external', references: library });
  let live: TiptapEditor | null = null;
  const mounted = await mount(<Editor content="Start here." plugins={[plugin]} config={noCodeConfig} onEditorReady={(editor) => { if (editor) live = editor; }} />);
  try {
    const original = getMarkdown(live!);
    await click(await waitFor('button[aria-label="Insert citation"]', mounted.container));
    const dialog = await waitFor('[role="dialog"][aria-modal="true"]', document.body);
    const search = await waitFor<HTMLInputElement>('input[aria-label="Search references"]', dialog);
    expect(dialog.textContent).toContain('Insert citation');
    await click(await waitFor('button', dialog));
    await click(await waitFor('button[aria-label="Cancel"]', dialog));
    expect(getMarkdown(live!)).toBe(original);

    await click(await waitFor('button[aria-label="Insert citation"]', mounted.container));
    const insertDialog = await waitFor('[role="dialog"]', document.body);
    const input = insertDialog.querySelector<HTMLInputElement>('input[aria-label="Search references"]')!;
    setInputValue(input, 'Nested Study');
    const resultButton = await waitFor<HTMLButtonElement>('.te-citation-dialog-results button', insertDialog);
    await click(resultButton);
    const saveButton = await waitFor<HTMLButtonElement>('button[aria-label="Insert citation"]', insertDialog);
    expect(saveButton.disabled).toBe(false);
    await click(saveButton);
    expect(getMarkdown(live!)).toContain('[@doe2024]');
    const inserted = getMarkdown(live!);
    // Keep the insertion and the subsequent metadata edit in separate history groups.
    await flush(600);

    await click(await waitFor('.te-citation-edit', mounted.container));
    const editDialog = await waitFor('[role="dialog"]', document.body);
    expect(editDialog.textContent).toContain('Edit citation');
    await click(await waitFor('button[aria-label="Cancel"]', editDialog));
    expect(getMarkdown(live!)).toBe(inserted);

    await click(await waitFor('.te-citation-edit', mounted.container));
    const secondEdit = await waitFor('[role="dialog"]', document.body);
    const locator = await waitFor<HTMLInputElement>('input[aria-label="Locator for doe2024"]', secondEdit);
    setInputValue(locator, '18');
    await click(await waitFor('button[aria-label="Save citation"]', secondEdit));
    expect(getMarkdown(live!)).toContain('locator="18"');
    let undone = false;
    await act(async () => { undone = live!.commands.undo(); });
    expect(undone).toBe(true);
    expect(getMarkdown(live!)).toBe(inserted);
    expect(search).toBeTruthy();
  } finally {
    document.querySelector('[data-te-citation-dialog]')?.remove();
    await mounted.unmount();
    live?.destroy();
  }
});

test('preview is read-only and server rendering does not load the citation engine', async () => {
  const importRuntime = vi.spyOn(await import('../src/plugins/citations-runtime'), 'loadCitationRuntime');
  const plugin = citationsPlugin({ source: 'embedded' });
  const html = renderToString(<ContentEditorPreview content="[ @ignored ] [@unknown]" plugins={[plugin]} config={noCodeConfig} />);
  expect(html).not.toContain('te-citation-edit');
  expect(importRuntime).not.toHaveBeenCalled();
  const mounted = await mount(<ContentEditorPreview content="[@unknown]" plugins={[plugin]} config={noCodeConfig} />);
  try {
    await flush(80);
    expect(mounted.container.querySelector('.te-citation-edit')).toBeNull();
    expect(mounted.container.textContent).toContain('[@unknown]');
  } finally {
    await mounted.unmount();
    importRuntime.mockRestore();
  }
});

test('style and locale updates rerender editor and preview without changing citation Markdown', async () => {
  const settings = createCitationSettingsStore({ style: 'apa', locale: 'en-US' });
  const plugin = citationsPlugin({ source: 'embedded', settings });
  const content = [
    'A result [@doe2024, p. 12].',
    '',
    '```bibliography bibtex',
    '@article{doe2024, title={Portable Result}, author={Doe, Jane}, year={2024}}',
    '```',
    '',
    ':::references',
    ':::',
  ].join('\n');
  const onChange = vi.fn();
  let live: TiptapEditor | null = null;
  const mounted = await mount(<>
    <Editor content={content} onChange={onChange} plugins={[plugin]} config={noCodeConfig} onEditorReady={(editor) => { if (editor) live = editor; }} />
    <ContentEditorPreview content={content} plugins={[plugin]} config={noCodeConfig} />
  </>);
  try {
    const outputs = await waitForAll('.te-citation-output', mounted.container, 2);
    await waitForAll('.te-citations-bibliography ol li', mounted.container, 2);
    expect(outputs.every((output) => output.textContent?.includes('Doe'))).toBe(true);
    const savedMarkdown = getMarkdown(live!);
    onChange.mockClear();

    const runtime = await loadCitationRuntime();
    const baseLocale = runtime.csl.locales.get('en-US') ?? '';
    const customLocale = baseLocale.replace(
      /(<term[^>]*name="page"[^>]*form="short"[^>]*>)[\s\S]*?(<\/term>)/i,
      '$1PAGE$2',
    );
    await act(async () => { settings.update({ locale: { id: 'en-US', definition: customLocale } }); });
    await flush(120);
    const localizedOutputs = [...mounted.container.querySelectorAll<HTMLElement>('.te-citation-output')];
    expect(localizedOutputs).toHaveLength(2);
    expect(localizedOutputs.every((output) => output.textContent?.includes('PAGE 12'))).toBe(true);

    await act(async () => { settings.update({ style: 'vancouver', locale: 'es-ES' }); });
    await flush(120);

    const updatedOutputs = [...mounted.container.querySelectorAll<HTMLElement>('.te-citation-output')];
    expect(updatedOutputs).toHaveLength(2);
    expect(updatedOutputs.every((output) => output.textContent?.includes('1'))).toBe(true);
    expect(mounted.container.querySelectorAll('.te-citations-bibliography ol li')).toHaveLength(2);
    expect(getMarkdown(live!)).toBe(savedMarkdown);
    expect(onChange).not.toHaveBeenCalled();
    expect(live!.commands.undo()).toBe(false);
  } finally {
    await mounted.unmount();
    live?.destroy();
  }
});

async function waitForAll<T extends Element>(selector: string, root: ParentNode, count: number): Promise<T[]> {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const found = [...root.querySelectorAll<T>(selector)];
    if (found.length >= count) return found;
    await flush(20);
  }
  throw new Error(`Timed out waiting for ${count} ${selector} elements`);
}

test('read-only editors disable citation insertion controls', async () => {
  const snapshot = await importBibTeX(bibliography);
  const plugin = citationsPlugin({ source: 'external', references: createCitationLibraryStore(snapshot) });
  document.querySelector('[data-te-citation-dialog]')?.remove();
  const mounted = await mount(<Editor content="[@doe2024]" plugins={[plugin]} editable={false} config={noCodeConfig} />);
  try {
    const insert = await waitFor<HTMLButtonElement>('button[aria-label="Insert citation"]', mounted.container);
    expect(insert.disabled).toBe(true);
    expect(mounted.container.querySelector('.te-citation-edit')).toBeNull();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  } finally {
    await mounted.unmount();
  }
});

test('streaming diagnostics require both the citations plugin and a usable reference source', async () => {
  const { inspectPluginMarkdown } = await import('../src/plugins/markdown-inspection');
  const inline = 'See [@doe2024].';
  expect(inspectPluginMarkdown(inline).map((entry) => entry.kind)).toEqual(['citation']);
  expect(inspectPluginMarkdown(inline, [{ id: 'citations' }])).toHaveLength(1);
  const snapshot = await importBibTeX(bibliography);
  const external = citationsPlugin({ source: 'external', references: createCitationLibraryStore(snapshot) });
  expect(inspectPluginMarkdown(inline, [external])).toHaveLength(0);
  const embedded = citationsPlugin({ source: 'embedded' });
  expect(inspectPluginMarkdown(inline, [embedded])).toHaveLength(1);
  const embeddedMarkdown = [inline, '', '```bibliography bibtex', bibliography, '```'].join('\n');
  expect(inspectPluginMarkdown(embeddedMarkdown, [embedded])).toHaveLength(0);
});

test('citation plugin types retain the explicit source policy', () => {
  const embedded: CitationPluginOptions = { source: 'embedded' };
  expect(citationsPlugin(embedded).id).toBe('citations');
});
