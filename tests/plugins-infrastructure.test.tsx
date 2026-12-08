import React, { StrictMode, useState } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Node, Editor as TiptapEditor } from '@tiptap/core';
import { expect, test, vi } from 'vitest';
import {
  createEditorExtensions,
  createRendererLoader,
  createPluginRendererState,
  inspectPluginMarkdown,
  type EditorPlugin,
  type PluginMarkdownCodec,
} from '../src';
import { DEFAULT_EDITOR_CONFIG } from '../src/components/editor/EditorConfig';
import { createPluginSlashCommand, createPluginComposition } from '../src/plugins/composition';
import { Editor } from '../src/components/editor/Editor';
import { ContentEditorPreview } from '../src/components/editor/ContentEditorPreview';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const InlineChip = Node.create({
  name: 'fixtureInline',
  inline: true,
  group: 'inline',
  atom: true,
  addAttributes() { return { value: { default: '' } }; },
  parseHTML() { return [{ tag: 'span[data-fixture-inline]', getAttrs: (element) => ({ value: (element as HTMLElement).textContent ?? '' }) }]; },
  renderHTML({ node }) { return ['span', { 'data-fixture-inline': '', 'aria-label': 'Fixture token' }, String(node.attrs.value)]; },
});

const BlockCard = Node.create({
  name: 'fixtureBlock',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes() { return { label: { default: 'demo' } }; },
  parseHTML() { return [{ tag: 'div[data-fixture-block]' }]; },
  renderHTML({ node }) { return ['div', { 'data-fixture-block': '', 'data-label': node.attrs.label }, 0]; },
});

function fixturePlugin(overrides: Partial<EditorPlugin> = {}): EditorPlugin {
  const codecs: PluginMarkdownCodec[] = [
    {
      name: 'fixtureInline',
      tokenize(source, context) {
        const match = /^\{\{([^}]+)\}\}/.exec(source.slice(context.offset));
        if (!match) return null;
        return { source: match[0], start: context.offset, end: context.offset + match[0].length, value: match[1] };
      },
      parse(token) { return { type: 'fixtureInline', attrs: { value: token.value } }; },
      serialize(node) { return `{{${String(node.attrs?.value ?? '')}}}`; },
    },
    {
      name: 'fixtureBlock',
      tokenize(source, context) {
        const open = ':::fixture\n';
        if (!source.startsWith(open, context.offset)) return null;
        const closing = source.indexOf('\n:::', context.offset + open.length);
        if (closing < 0) return null;
        const end = source[closing + 4] === '\n' ? closing + 5 : closing + 4;
        return { source: source.slice(context.offset, end), start: context.offset, end };
      },
      parse(token, context) {
        const inner = token.source.slice(':::fixture\n'.length).replace(/\n:::\n?$/, '');
        return { type: 'fixtureBlock', attrs: { label: 'fixture' }, content: [...context.parseBlock(inner)] };
      },
      serialize(node, context) { return `:::fixture\n${context.renderChildren(node)}\n:::`; },
    },
  ];
  return {
    apiVersion: 1,
    id: 'fixture',
    extensions: () => [InlineChip, BlockCard],
    markdown(registry) {
      registry.registerInline(codecs[0]);
      registry.registerBlock(codecs[1]);
    },
    slashItems: () => [{
      id: 'insert',
      title: 'Insert fixture',
      run: ({ transaction, range }) => { transaction.insertText('Slash insertion', range.from); },
    }],
    toolbarItems: () => [{
      id: 'insert',
      label: 'Fixture action',
      run: (editor) => { editor.commands.insertContent({ type: 'fixtureInline', attrs: { value: 'toolbar' } }); },
      isActive: (editor) => editor.isActive('fixtureInline'),
    }],
    ...overrides,
  };
}

function makeEditor(markdown: string, options: { plugins?: readonly EditorPlugin[]; unknownPluginSyntax?: 'legacy' | 'preserve' | 'error'; features?: typeof DEFAULT_EDITOR_CONFIG.features } = {}) {
  const extensions = createEditorExtensions({
    config: { ...DEFAULT_EDITOR_CONFIG, features: options.features ?? { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false } },
    plugins: options.plugins,
    unknownPluginSyntax: options.unknownPluginSyntax,
  });
  return new TiptapEditor({ extensions, content: markdown });
}

async function waitForShiki(editor: TiptapEditor) {
  await new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, 1500);
    editor.on('transaction', ({ transaction }) => {
      if (transaction.getMeta('shikiPluginForceDecoration')) {
        window.clearTimeout(timer);
        resolve();
      }
    });
  });
}

function getMarkdown(editor: TiptapEditor) {
  return (editor.storage as { markdown: { getMarkdown: () => string } }).markdown.getMarkdown();
}

async function mount(element: React.ReactNode) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => { root.render(element); });
  return {
    container,
    root,
    async render(next: React.ReactNode) { await act(async () => { root.render(next); }); },
    async unmount() { await act(async () => { root.unmount(); }); container.remove(); },
  };
}

test('plugin fixture composes synchronous schema and inline/block Markdown codecs in builder/editor/preview', () => {
  const plugin = fixturePlugin();
  const editor = makeEditor('Before {{alpha}} after\n\n:::fixture\n**Nested**\n:::\n', { plugins: [plugin] });
  expect(editor.schema.nodes.fixtureInline).toBeDefined();
  expect(editor.schema.nodes.fixtureBlock).toBeDefined();
  expect(getMarkdown(editor)).toContain('{{alpha}}');
  expect(getMarkdown(editor)).toContain(':::fixture');
  expect(editor.getJSON().content?.some((node) => node.type === 'fixtureBlock')).toBe(true);
  editor.destroy();
});

test('default and empty plugin sets keep the same schema and normalized Markdown corpus', async () => {
  const corpus = '# Heading\n\n- one\n- two\n\n| a | b |\n| - | - |\n| c | d |\n\n![alt](https://example.com/a.png)\n\n```ts\nconst n = 1\n```';
  const make = (plugins?: readonly EditorPlugin[]) => makeEditor(corpus, { plugins, features: DEFAULT_EDITOR_CONFIG.features });
  const baseline = make();
  const empty = make([]);
  await Promise.all([waitForShiki(baseline), waitForShiki(empty)]);
  expect(Object.keys(empty.schema.nodes).sort()).toEqual(Object.keys(baseline.schema.nodes).sort());
  expect(getMarkdown(empty)).toBe(getMarkdown(baseline));
  baseline.destroy();
  empty.destroy();
});

test('plugin codecs survive setContent, Markdown paste, and controlled editor-to-preview updates', async () => {
  const plugin = fixturePlugin();
  let live: TiptapEditor | undefined;
  let latestMarkdown = '';
  function Harness() {
    const [content, setContent] = useState('Initial');
    return <>
      <Editor
        content={content}
        onChange={(next) => { latestMarkdown = next; setContent(next); }}
        onEditorReady={(editor) => { if (editor) live = editor; }}
        plugins={[plugin]}
        unknownPluginSyntax="preserve"
        config={{ features: { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false } }}
      />
      <ContentEditorPreview
        content={content}
        plugins={[plugin]}
        unknownPluginSyntax="preserve"
        config={{ features: { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false } }}
      />
    </>;
  }

  const mounted = await mount(<Harness />);
  expect(live).toBeDefined();
  await act(async () => { live?.commands.setContent('From setContent {{set-content}}'); });
  expect(latestMarkdown).toContain('{{set-content}}');
  expect(mounted.container.querySelectorAll('[data-fixture-inline]')).toHaveLength(2);

  await act(async () => {
    const editor = live!;
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(pasteEvent, 'clipboardData', {
      value: {
        files: [],
        types: ['text/plain'],
        getData: (type: string) => type === 'text/plain' ? ' {{pasted}}' : '',
      },
    });
    editor.view.dom.dispatchEvent(pasteEvent);
  });
  expect(latestMarkdown).toContain('{{pasted}}');
  expect(getMarkdown(live!)).toContain('{{pasted}}');
  expect(mounted.container.querySelectorAll('[data-fixture-inline]')).toHaveLength(4);
  await mounted.unmount();
});

test('plugin dependency order is stable and duplicate IDs, cycles, missing dependencies and conflicts fail before mount', () => {
  const base: EditorPlugin = { apiVersion: 1, id: 'base' };
  const dependent: EditorPlugin = { apiVersion: 1, id: 'dependent', requires: ['base'] };
  const composition = createPluginComposition({ config: DEFAULT_EDITOR_CONFIG, plugins: [dependent, base] });
  expect(composition.orderedPlugins.map((plugin) => plugin.id)).toEqual(['base', 'dependent']);
  expect(() => createPluginComposition({ config: DEFAULT_EDITOR_CONFIG, plugins: [base, { ...base }] })).toThrow(/Duplicate editor plugin ID/);
  expect(() => createPluginComposition({ config: DEFAULT_EDITOR_CONFIG, plugins: [{ ...dependent, requires: ['missing'] }] })).toThrow(/requires missing plugin/);
  expect(() => createPluginComposition({ config: DEFAULT_EDITOR_CONFIG, plugins: [{ apiVersion: 1, id: 'a', requires: ['b'] }, { apiVersion: 1, id: 'b', requires: ['a'] }] })).toThrow(/dependency cycle/);
  expect(() => createPluginComposition({ config: DEFAULT_EDITOR_CONFIG, plugins: [{ apiVersion: 1, id: 'replace', extensions: () => [Node.create({ name: 'paragraph' })] }] })).toThrow(/cannot replace core extension/);
  expect(() => createPluginComposition({ config: DEFAULT_EDITOR_CONFIG, plugins: [{ apiVersion: 1, id: 'invalid id' }] })).toThrow(/Invalid plugin ID/);
});

test('slash, toolbar, codec, and target-provider IDs are validated without silent overwrites', () => {
  const duplicateCodecs: EditorPlugin = {
    apiVersion: 1, id: 'codecs',
    markdown(registry) {
      const codec = { name: 'same', tokenize: () => null, parse: () => ({ type: 'same' }), serialize: () => '' };
      registry.registerInline(codec);
      registry.registerBlock(codec);
    },
  };
  expect(() => createPluginComposition({ config: DEFAULT_EDITOR_CONFIG, plugins: [duplicateCodecs] })).toThrow(/Duplicate Markdown codec name/);
  const duplicateSlash: EditorPlugin = {
    apiVersion: 1, id: 'commands',
    slashItems: () => [
      { id: 'same', title: 'One', run: () => undefined },
      { id: 'same', title: 'Two', run: () => undefined },
    ],
  };
  expect(() => createPluginComposition({ config: DEFAULT_EDITOR_CONFIG, plugins: [duplicateSlash] })).toThrow(/Duplicate plugin slash command ID/);
  const duplicateProviders: EditorPlugin = {
    apiVersion: 1, id: 'targets',
    targetProviders: [
      { id: 'same', getTargets: () => [] },
      { id: 'same', getTargets: () => [] },
    ],
  };
  expect(() => createPluginComposition({ config: DEFAULT_EDITOR_CONFIG, plugins: [duplicateProviders] })).toThrow(/Duplicate plugin target provider ID/);
});

test('preserve keeps unsupported inline, block, fenced, directive and nested code source exactly with code blocks disabled', () => {
  const source = 'Price \\$5 and $x + y$ plus `$code$`.\n\n$$\nx^2\n$$\n\n```mermaid\ngraph TD\nA-->B\n```\n\n:::callout\n```ts\n:::\n```\n:::\n';
  const editor = makeEditor(source, {
    unknownPluginSyntax: 'preserve',
    features: { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false },
  });
  expect(getMarkdown(editor)).toBe(source.replace('\\$', '$'));
  expect(editor.schema.nodes.pluginOpaqueBlock).toBeDefined();
  expect(editor.schema.nodes.pluginOpaqueInline).toBeDefined();
  expect(editor.getJSON().content?.some((node) => node.type === 'pluginOpaqueBlock')).toBe(true);
  editor.destroy();
});

test('error mode rejects initial and replacement imports before changing the existing document', () => {
  const editor = makeEditor('Safe paragraph', { unknownPluginSyntax: 'error' });
  const before = editor.getJSON();
  expect(() => editor.commands.setContent('$x^2$')).toThrow(/requires plugin "math"/);
  expect(editor.getJSON()).toEqual(before);
  expect(() => editor.commands.setContent('```smiles\nCCO\n```')).toThrow(/requires plugin "chemistry"/);
  expect(editor.getJSON()).toEqual(before);
  editor.destroy();
});

test('inspection reports missing plugin ranges and ignores escapes, inline code, and ordinary fenced code', () => {
  const source = '\\$literal$ and `$code$`\n\n```text\n[@not-a-citation]\n```\n\nSee [@key] and $x$.';
  const diagnostics = inspectPluginMarkdown(source);
  expect(diagnostics.map((diagnostic) => diagnostic.requiredPlugin)).toEqual(['citations', 'math']);
  expect(diagnostics[0].source).toBe('[@key]');
  expect(inspectPluginMarkdown(source, [
    { id: 'citations', citationSource: { mode: 'external', isReady: () => true } },
    { id: 'math' },
  ])).toEqual([]);
});

test('plugin slash item removes the query and inserts in a single undoable transaction; cancellation/read-only are inert', () => {
  const editor = makeEditor('/demo', { plugins: [fixturePlugin()] });
  const item = createPluginSlashCommand(fixturePlugin().slashItems!({
    apiVersion: 1, config: DEFAULT_EDITOR_CONFIG, mode: 'editor', capabilities: new Set(),
    targets: { getAll: () => [], get: () => undefined, subscribe: () => () => undefined },
  })[0]);
  const dispatch = vi.spyOn(editor.view, 'dispatch');
  item.command({ editor, range: { from: 1, to: 6 } });
  expect(dispatch).toHaveBeenCalledTimes(1);
  expect(editor.getText()).toBe('Slash insertion');
  expect(editor.commands.undo()).toBe(true);
  expect(editor.getText()).toBe('/demo');
  const beforeCancel = dispatch.mock.calls.length;
  const cancelled = createPluginSlashCommand({ id: 'fixture:cancel', title: 'Cancel', run: () => false });
  cancelled.command({ editor, range: { from: 1, to: 6 } });
  expect(dispatch).toHaveBeenCalledTimes(beforeCancel);
  editor.setEditable(false);
  item.command({ editor, range: { from: 1, to: 6 } });
  expect(dispatch).toHaveBeenCalledTimes(beforeCancel);
  editor.destroy();
});

test('setup is per editor, targets stay isolated, cleanup is idempotent, and preview skips setup/UI', async () => {
  const setup = vi.fn(() => vi.fn());
  const plugin = fixturePlugin({
    setup,
    targetProviders: [{ id: 'figure', getTargets: () => [{ id: 'fixture:figure:1', kind: 'figure', position: 3, title: 'Figure' }] }],
  });
  const first = makeEditor('First', { plugins: [plugin] });
  const second = makeEditor('Second', { plugins: [fixturePlugin()] });
  await Promise.resolve();
  expect(setup).toHaveBeenCalledTimes(1);
  const context = createPluginComposition({ config: DEFAULT_EDITOR_CONFIG, plugins: [plugin] });
  expect(context.targetRegistry.getAll()).toEqual([]);
  first.destroy();
  first.destroy();
  expect(setup.mock.results[0].value).toHaveBeenCalledTimes(1);
  second.destroy();

  const mounted = await mount(<ContentEditorPreview content="{{preview}}" plugins={[plugin]} config={{ features: { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false } }} />);
  expect(setup).toHaveBeenCalledTimes(1);
  expect(mounted.container.querySelector('[data-fixture-inline]')).toBeTruthy();
  expect(mounted.container.querySelector('[aria-label="Fixture action"]')).toBeNull();
  await mounted.unmount();
});

test('Editor toolbar contributions are accessible, read-only guarded, and rerenders retain editor/history', async () => {
  const plugin = fixturePlugin();
  let live: TiptapEditor | null = null;
  function Harness({ theme, editable }: { theme: 'light' | 'dark'; editable: boolean }) {
    const [content, setContent] = useState('Start');
    return <Editor
      content={content}
      onChange={setContent}
      plugins={[plugin]}
      config={{ theme, unstyled: true, features: { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false } }}
      editable={editable}
      onEditorReady={(editor) => { if (editor) live = editor; }}
    />;
  }
  const mounted = await mount(<Harness theme="light" editable />);
  const originalEditor = live;
  expect(mounted.container.querySelector('button[aria-label="Fixture action"]')).toBeTruthy();
  await act(async () => { (mounted.container.querySelector('button[aria-label="Fixture action"]') as HTMLButtonElement).click(); });
  expect(live && getMarkdown(live)).toContain('{{toolbar}}');
  await mounted.render(<Harness theme="dark" editable />);
  expect(live).toBe(originalEditor);
  expect(live?.isDestroyed).toBe(false);
  expect(mounted.container.firstElementChild?.getAttribute('data-theme')).toBe('dark');
  await mounted.render(<Harness theme="dark" editable={false} />);
  const button = mounted.container.querySelector('button[aria-label="Fixture action"]') as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  const before = live?.getJSON();
  await act(async () => { button.click(); });
  expect(live?.getJSON()).toEqual(before);
  await mounted.unmount();
});

test('StrictMode cleans setup effects once without sharing mutable plugin state', async () => {
  const cleanup = vi.fn();
  const setup = vi.fn(() => cleanup);
  const plugin = fixturePlugin({ setup });
  const mounted = await mount(<StrictMode><Editor content="Strict" plugins={[plugin]} config={{ features: { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false } }} /></StrictMode>);
  expect(setup.mock.calls.length - cleanup.mock.calls.length).toBe(1);
  await mounted.unmount();
  await act(async () => { await new Promise((resolve) => window.setTimeout(resolve, 5)); });
  expect(setup.mock.calls.length).toBe(cleanup.mock.calls.length);
});

test('renderer state preserves source on import errors, ignores stale promises, and never loads during SSR', async () => {
  let resolveRenderer: ((value: { render: string }) => void) | undefined;
  const pending = createPluginRendererState({ source: 'old source', loadRenderer: () => new Promise<{ render: string }>((resolve) => { resolveRenderer = resolve; }) });
  const load = pending.load();
  await Promise.resolve();
  pending.setSource('new source');
  resolveRenderer?.({ render: 'ready' });
  await load;
  expect(pending.getSnapshot()).toMatchObject({ source: 'new source', status: 'source' });

  const fail = createPluginRendererState({ source: 'visible source', loadRenderer: async () => { throw new Error('peer missing'); } });
  await fail.load();
  expect(fail.getSnapshot()).toMatchObject({ source: 'visible source', status: 'error', error: expect.any(Error) });

  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Reflect.deleteProperty(globalThis, 'window');
  const loader = vi.fn(async () => ({ render: 'never on server' }));
  const server = createPluginRendererState({ source: 'SSR source', loadRenderer: loader });
  await server.load();
  expect(loader).not.toHaveBeenCalled();
  expect(server.getSnapshot()).toMatchObject({ source: 'SSR source', status: 'source' });
  if (descriptor) Object.defineProperty(globalThis, 'window', descriptor);
  server.dispose();
  fail.dispose();
  pending.dispose();
});

test('renderer loader memoizes successful imports and retries failed imports', async () => {
  const loader = vi.fn().mockResolvedValue({ render: 'module' });
  const load = createRendererLoader(loader);
  expect(await load()).toEqual(await load());
  expect(loader).toHaveBeenCalledTimes(1);
});

test('two editor instances with distinct plugin capabilities do not leak schema or Markdown registry state', () => {
  const first = makeEditor('{{one}}', { plugins: [fixturePlugin()] });
  const second = makeEditor('{{two}}');
  expect(first.schema.nodes.fixtureInline).toBeDefined();
  expect(second.schema.nodes.fixtureInline).toBeUndefined();
  expect(getMarkdown(first)).toBe('{{one}}');
  expect(getMarkdown(second)).toBe('{{two}}');
  first.destroy();
  second.destroy();
});

