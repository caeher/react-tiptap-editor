import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Editor as TiptapEditor, Node } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import { closeHistory } from '@tiptap/pm/history';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { expect, test, vi } from 'vitest';
import { ContentEditorPreview } from '../src/components/editor/ContentEditorPreview';
import { Editor } from '../src/components/editor/Editor';
import { DEFAULT_EDITOR_CONFIG } from '../src/components/editor/EditorConfig';
import { createEditorExtensionSet, createEditorExtensions } from '../src/components/editor/extensions';
import { calloutsPlugin, convertScientificCallout, editScientificCallout, getScientificCalloutNumber, getScientificCalloutTargets, insertScientificCallout, unwrapScientificCallout } from '../src/plugin-entries/callouts';
import { citationsPlugin } from '../src/plugin-entries/citations';
import { crossReferencesPlugin } from '../src/plugin-entries/cross-references';
import { footnotesPlugin } from '../src/plugin-entries/footnotes';
import { mathPlugin } from '../src/plugin-entries/math';
import { createPluginSlashCommand } from '../src/plugins/composition';
import { inspectPluginMarkdown } from '../src/plugins/markdown-inspection';
import { STREAMING_COMPATIBILITY_MATRIX } from '../src/streaming/compatibility';
import { inspectStreamingMarkdown } from '../src/streaming/useStreamingHandoff';
import type { EditorPlugin } from '../src/plugins/types';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const allInlinePlugins = [
  calloutsPlugin(),
  mathPlugin(),
  footnotesPlugin(),
  citationsPlugin({ source: 'embedded', loadRuntime: async () => { throw new Error('renderer is not needed by the codec test'); } }),
] satisfies readonly EditorPlugin[];

const PlainCodeBlock = Node.create({
  name: 'codeBlock',
  group: 'block',
  content: 'text*',
  marks: '',
  code: true,
  defining: true,
  addAttributes() {
    return { language: { default: null, parseHTML: (element: HTMLElement) => element.getAttribute('data-language') } };
  },
  parseHTML() {
    return [{
      tag: 'pre',
      preserveWhitespace: 'full' as const,
      contentElement: (element: HTMLElement) => element.querySelector('code') ?? element,
      getAttrs: (element: HTMLElement) => ({ language: element.getAttribute('data-language') ?? element.querySelector('code')?.className.replace(/^language-/, '') ?? null }),
    }];
  },
  renderHTML({ node }) {
    return ['pre', { 'data-test-code-block': '', 'data-language': node.attrs.language ?? undefined }, ['code', {}, 0]];
  },
  addStorage() {
    return { markdown: { serialize(state: { write: (value: string) => void; closeBlock?: (node: unknown) => void }, node: { attrs: { language: string | null }; textContent: string }) {
      const fence = '```';
      state.write(`${fence}${node.attrs.language ?? ''}\n${node.textContent.replace(/\n$/, '')}\n${fence}`);
      state.closeBlock?.(node);
    } } };
  },
});

function makeEditor(markdown: string, options: {
  plugins?: readonly EditorPlugin[];
  unknownPluginSyntax?: 'legacy' | 'preserve' | 'error';
  maxDepth?: number;
  codeBlock?: boolean;
  onUpdate?: () => void;
} = {}) {
  const features = { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false };
  const extensions = createEditorExtensions({
    plugins: options.plugins ?? [calloutsPlugin({ maxDepth: options.maxDepth })],
    unknownPluginSyntax: options.unknownPluginSyntax ?? 'preserve',
    config: { ...DEFAULT_EDITOR_CONFIG, features },
  });
  if (options.codeBlock) extensions.push(PlainCodeBlock);
  return new TiptapEditor(options.onUpdate ? { extensions, content: markdown, onUpdate: options.onUpdate } : { extensions, content: markdown });
}

function markdown(editor: TiptapEditor): string {
  return (editor.storage as { markdown: { getMarkdown: () => string } }).markdown.getMarkdown();
}

function findNodes(editor: TiptapEditor, type: string) {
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
    async unmount() {
      await act(async () => { root.unmount(); });
      container.remove();
    },
  };
}

const sixKinds = [
  ':::callout note "Field note"',
  'A note with **emphasis** and a `code span`.',
  ':::',
  '',
  ':::callout warning "Sampling \\"limits\\""',
  'The warning is expressed in text as well as its visual treatment.',
  ':::',
  '',
  ':::definition "Domain"',
  '- First condition',
  '- Second condition',
  ':::',
  '',
  '::::theorem "Convergence \\"result\\"" {#thm:convergence}',
  'For $a_n=1/n$, the limit is zero [@doe2024] and[^sampling].',
  '',
  '~~~text',
  ':::proof',
  ':::',
  '~~~',
  '',
  ':::proof "By the definition"',
  'Choose $N > 1/ε$ and use the bound.',
  ':::',
  '::::',
  '',
  ':::lemma {#thm:bound}',
  'The error is bounded.',
  ':::',
  '',
  ':::proof',
  'A separate proof remains editable.',
  ':::',
  '',
  '[^sampling]: Measurements were normalized before analysis.',
].join('\n');

test('the six kinds round-trip with JSON titles, labels, list/math/citation/note/code children, and nested proofs', async () => {
  const editor = makeEditor(sixKinds, { plugins: allInlinePlugins, codeBlock: true });
  try {
    expect(findNodes(editor, 'scientificCallout').map(({ node }) => node.attrs.kind)).toEqual([
      'note', 'warning', 'definition', 'theorem', 'proof', 'lemma', 'proof',
    ]);
    expect(findNodes(editor, 'scientificMathInline')).toHaveLength(2);
    expect(findNodes(editor, 'scientificCitation')).toHaveLength(1);
    expect(findNodes(editor, 'scientificFootnoteReference')).toHaveLength(1);
    expect(findNodes(editor, 'codeBlock')).toHaveLength(1);
    const serialized = markdown(editor);
    expect(serialized).toContain('::::theorem "Convergence \\"result\\"" {#thm:convergence}');
    expect(serialized).toContain(':::callout warning "Sampling \\"limits\\""');
    expect(serialized).toContain(':::proof "By the definition"');
    expect(findNodes(editor, 'codeBlock')[0].node.textContent).toBe(':::proof\n:::');
    expect(serialized).toContain('[@doe2024]');
    expect(serialized).toContain('[^sampling]');
    const reopened = makeEditor(serialized, { plugins: allInlinePlugins, codeBlock: true });
    try {
      expect(reopened.getJSON()).toEqual(editor.getJSON());
      expect(getScientificCalloutNumber(editor, findNodes(editor, 'scientificCallout')[3].position)).toBe(1);
      expect(getScientificCalloutNumber(editor, findNodes(editor, 'scientificCallout')[5].position)).toBe(2);
      expect(getScientificCalloutTargets(editor).map(({ id, number }) => [id, number])).toEqual([['thm:convergence', 1], ['thm:bound', 2]]);
    } finally { reopened.destroy(); }
  } finally { editor.destroy(); }
});

test('moving a theorem or lemma recalculates the shared order, and undo restores it', () => {
  const editor = makeEditor(':::theorem "First" {#thm:first}\nA.\n:::\n\n:::lemma "Second" {#thm:second}\nB.\n:::');
  try {
    expect(getScientificCalloutTargets(editor).map(({ id, number }) => [id, number])).toEqual([
      ['thm:first', 1], ['thm:second', 2],
    ]);
    const [first, second] = findNodes(editor, 'scientificCallout');
    if (!first || !second) throw new Error('Expected two numbered callouts');
    const moved = second.node;
    editor.view.dispatch(editor.state.tr.delete(second.position, second.position + moved.nodeSize).insert(first.position, moved));
    expect(getScientificCalloutTargets(editor).map(({ id, number }) => [id, number])).toEqual([
      ['thm:second', 1], ['thm:first', 2],
    ]);
    expect(markdown(editor)).not.toContain('Theorem 1');
    expect(editor.commands.undo()).toBe(true);
    expect(getScientificCalloutTargets(editor).map(({ id, number }) => [id, number])).toEqual([
      ['thm:first', 1], ['thm:second', 2],
    ]);
  } finally { editor.destroy(); }
});

test('the shared directive scanner balances long delimiters, nested directives, and fences without closing on code text', async () => {
  const source = [
    ':::::theorem "Outer"',
    'Before a nested callout.',
    ':::callout note "Nested"',
    'Inside.',
    ':::',
    '',
    '```text',
    '::::',
    ':::proof',
    '```',
    '',
    ':::proof',
    'Nested proof.',
    ':::',
    ':::::',
  ].join('\n');
  const editor = makeEditor(source, { codeBlock: true });
  try {
    expect(findNodes(editor, 'scientificCallout').map(({ node }) => node.attrs.kind)).toEqual(['theorem', 'note', 'proof']);
    const output = markdown(editor);
    expect(output).toContain('::::theorem "Outer"');
    expect(output).toContain(':::callout note "Nested"');
    expect(output).toContain('::::');
    expect(output).toContain(':::proof');
    const reopened = makeEditor(output, { codeBlock: true });
    try {
      expect(reopened.getJSON()).toEqual(editor.getJSON());
    } finally { reopened.destroy(); }
  } finally { editor.destroy(); }
});

test('unknown kinds, unknown attributes, incomplete closers, and excessive depth remain source in opaque blocks', () => {
  const unknown = ':::callout emergency "Invalid kind"\nKeep every word.\n:::\n';
  const attributes = ':::proof {#thm:forbidden}\nA proof cannot carry a theorem label.\n:::\n';
  const unclosed = '::::theorem "Never closed"\nThis tail stays opaque.\n:::\n';
  const tooDeep = [
    '::::::theorem "Deep"',
    ':::::proof',
    '::::callout note',
    'Inside.',
    '::::',
    ':::::',
    '::::::',
  ].join('\n');
  const editor = makeEditor(`${unknown}\n${attributes}\n${unclosed}`, { maxDepth: 2 });
  const deepEditor = makeEditor(tooDeep, { maxDepth: 2 });
  try {
    expect(findNodes(editor, 'scientificCalloutOpaque')).toHaveLength(3);
    expect(markdown(editor)).toContain(unknown.trimEnd());
    expect(markdown(editor)).toContain(attributes.trimEnd());
    expect(markdown(editor)).toContain(unclosed);
    expect(findNodes(deepEditor, 'scientificCalloutOpaque')).toHaveLength(1);
    expect(markdown(deepEditor)).toContain(tooDeep);
  } finally {
    editor.destroy();
    deepEditor.destroy();
  }
});

test('streaming diagnostics preserve all six directive kinds and recognize titled theorem targets', () => {
  const source = [
    '::::theorem "A titled result" {#thm:titled}',
    'A result.',
    '::::',
    '',
    ':::lemma {#thm:bound}',
    'A bound.',
    ':::',
    '',
    ':::definition "An assumption"',
    'An assumption.',
    ':::',
    '',
    ':::callout note',
    'A note.',
    ':::',
    '',
    ':::callout warning',
    'A warning.',
    ':::',
    '',
    ':::proof',
    'A proof.',
    ':::',
    '',
    'See [@thm:titled].',
  ].join('\n');
  const missing = inspectPluginMarkdown(source);
  expect(missing.filter(({ requiredPlugin }) => requiredPlugin === 'callouts')).toHaveLength(6);
  expect(inspectStreamingMarkdown(source).filter(({ requiredPlugin }) => requiredPlugin === 'callouts')).toHaveLength(6);
  expect(inspectPluginMarkdown(source, [{ id: 'cross-references' }, calloutsPlugin()])).toEqual([]);
  expect(STREAMING_COMPATIBILITY_MATRIX.find(({ editorPlugin }) => editorPlugin === 'callouts')?.notes).toContain('preserves the directive source');
});

test('wrapping, changing type/title, unwrapping, selection, and undo/redo preserve child content', () => {
  const editor = makeEditor('Selected paragraph with **content**.');
  try {
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 4)));
    expect(convertScientificCallout(editor, 'note')).toBe(true);
    expect(findNodes(editor, 'scientificCallout')[0].node.attrs.kind).toBe('note');
    expect(editor.state.selection.from).toBeGreaterThan(findNodes(editor, 'scientificCallout')[0].position);

    editor.view.dispatch(closeHistory(editor.state.tr));
    expect(convertScientificCallout(editor, 'theorem')).toBe(true);
    editor.view.dispatch(closeHistory(editor.state.tr));
    expect(editScientificCallout(editor, 'Edited title')).toBe(true);
    expect(findNodes(editor, 'scientificCallout')[0].node.attrs).toMatchObject({ kind: 'theorem', title: 'Edited title' });
    expect(markdown(editor)).toContain(':::theorem "Edited title"');

    editor.view.dispatch(closeHistory(editor.state.tr));
    expect(unwrapScientificCallout(editor)).toBe(true);
    expect(findNodes(editor, 'scientificCallout')).toHaveLength(0);
    expect(markdown(editor)).toContain('Selected paragraph with **content**.');
    expect(editor.commands.undo()).toBe(true);
    expect(findNodes(editor, 'scientificCallout')).toHaveLength(1);
    expect(editor.commands.redo()).toBe(true);
    expect(findNodes(editor, 'scientificCallout')).toHaveLength(0);
  } finally { editor.destroy(); }
});

test('toolbar helpers insert one undoable wrapper and all six slash commands insert their requested kind', () => {
  const editor = makeEditor('Existing text.');
  try {
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 4)));
    expect(insertScientificCallout(editor, 'warning', 'Keep this title')).toBe(true);
    expect(findNodes(editor, 'scientificCallout')[0].node.attrs).toMatchObject({ kind: 'warning', title: 'Keep this title' });
    expect(editor.commands.undo()).toBe(true);
    expect(findNodes(editor, 'scientificCallout')).toHaveLength(0);
    expect(editor.commands.redo()).toBe(true);
    expect(findNodes(editor, 'scientificCallout')).toHaveLength(1);
  } finally { editor.destroy(); }

  const composition = createEditorExtensionSet({ plugins: [calloutsPlugin()], config: DEFAULT_EDITOR_CONFIG });
  const slashEditor = new TiptapEditor({ extensions: composition.extensions, content: '/' });
  try {
    const items = composition.composition.slashItems.filter((item) => item.id.startsWith('callouts:insert-'));
    expect(items).toHaveLength(6);
    for (const item of items) {
      const before = findNodes(slashEditor, 'scientificCallout').length;
      createPluginSlashCommand(item).command({ editor: slashEditor, range: { from: 1, to: 2 } });
      expect(findNodes(slashEditor, 'scientificCallout')).toHaveLength(before + 1);
      expect(slashEditor.commands.undo()).toBe(true);
      expect(findNodes(slashEditor, 'scientificCallout')).toHaveLength(before);
    }
  } finally { slashEditor.destroy(); }
});

test('insert, convert, and unwrap reject readonly editors and keep ordinary blockquotes intact', () => {
  const editor = makeEditor('> Existing quotation.\n\nPlain paragraph.');
  try {
    expect(findNodes(editor, 'blockquote')).toHaveLength(1);
    editor.setEditable(false);
    expect(insertScientificCallout(editor, 'warning')).toBe(false);
    expect(convertScientificCallout(editor, 'warning')).toBe(false);
    expect(unwrapScientificCallout(editor)).toBe(false);
    expect(findNodes(editor, 'blockquote')).toHaveLength(1);
    expect(markdown(editor)).toContain('> Existing quotation.');
  } finally { editor.destroy(); }
});

test('missing theorem references restore when the labeled target is inserted, without persisting derived numbers', async () => {
  const changes = vi.fn();
  let live: TiptapEditor | null = null;
  const plugins: readonly EditorPlugin[] = [crossReferencesPlugin(), calloutsPlugin()];
  const mounted = await mount(<Editor content="See [@thm:restored]." onChange={changes} onEditorReady={editor => { live = editor; }} plugins={plugins} unknownPluginSyntax="preserve" />);
  try {
    const reference = mounted.container.querySelector<HTMLElement>('.te-cross-reference');
    expect(reference?.dataset.status).toBe('missing');
    if (!live) throw new Error('Editor was not ready');
    const editor = live as TiptapEditor;
    const target = editor.schema.nodes.scientificCallout.createAndFill({ kind: 'theorem', title: 'Restored', label: 'restored' });
    expect(target).not.toBeNull();
    await act(async () => { editor.view.dispatch(editor.state.tr.insert(editor.state.doc.content.size - 1, target!)); });
    expect(mounted.container.querySelector('.te-cross-reference')?.getAttribute('data-status')).toBe('resolved');
    expect(mounted.container.querySelector('.te-cross-reference')?.textContent).toContain('Theorem 1');
    expect(markdown(editor)).toContain('[@thm:restored]');
    expect(markdown(editor)).not.toContain('Theorem 1');
    expect(changes).toHaveBeenCalled();
  } finally { await mounted.unmount(); }
});

test('readonly preview exposes semantic accessible callouts, no alert roles or editing controls, and numbering recalculation does not emit changes', async () => {
  const changes = vi.fn();
  const plugin = calloutsPlugin();
  let live: TiptapEditor | null = null;
  const markdownSource = ':::callout note "A note"\nText.\n:::\n\n:::callout warning\nText.\n:::\n\n:::theorem "One" {#thm:one}\nA.\n:::\n\n:::lemma "Two" {#thm:two}\nB.\n:::';
  const mounted = await mount(<>
    <Editor content={markdownSource} onChange={changes} onEditorReady={editor => { live = editor; }} plugins={[plugin]} config={{ theme: 'light', unstyled: true, features: { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false } }} />
    <ContentEditorPreview content={markdownSource} plugins={[plugin]} config={{ theme: 'dark', unstyled: true, features: { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false } }} />
  </>);
  try {
    const callouts = [...mounted.container.querySelectorAll<HTMLElement>('[data-te-scientific-callout]')];
    expect(callouts.length).toBeGreaterThanOrEqual(8);
    const warning = callouts.find((node) => node.dataset.calloutKind === 'warning');
    expect(warning?.tagName).toBe('ASIDE');
    expect(warning?.getAttribute('aria-labelledby')).toBeTruthy();
    expect(warning?.querySelector('[role="alert"]')).toBeNull();
    const theorem = callouts.find((node) => node.dataset.calloutKind === 'theorem');
    expect(theorem?.textContent).toContain('Theorem 1');
    const lemma = callouts.find((node) => node.dataset.calloutKind === 'lemma');
    expect(lemma?.textContent).toContain('Lemma 2');
    const preview = mounted.container.querySelector('.te-preview');
    expect(preview?.querySelector('.te-callout button')).toBeNull();
    expect(preview?.querySelector('[data-callout-kind="theorem"]')?.textContent).toContain(theorem?.textContent);
    expect(preview?.querySelector('[data-callout-kind="lemma"]')?.textContent).toContain(lemma?.textContent);
    if (!live) throw new Error('Editor was not ready');
    const editor = live as TiptapEditor;
    changes.mockClear();
    for (const { position } of findNodes(editor, 'scientificCallout')) getScientificCalloutNumber(editor, position);
    getScientificCalloutTargets(editor);
    expect(changes).not.toHaveBeenCalled();
  } finally { await mounted.unmount(); }
});
