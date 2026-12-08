import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Editor as TiptapEditor } from '@tiptap/core';
import { Node } from '@tiptap/core';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { closeHistory } from '@tiptap/pm/history';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { expect, test } from 'vitest';
import { ContentEditorPreview } from '../src/components/editor/ContentEditorPreview';
import { Editor } from '../src/components/editor/Editor';
import { DEFAULT_EDITOR_CONFIG, uploadImage } from '../src/components/editor/EditorConfig';
import { createEditorExtensions } from '../src/components/editor/extensions';
import { citationsPlugin } from '../src/plugin-entries/citations';
import { figuresPlugin, addFigureCaption, addTableCaption, getScientificNumber, getScientificTargets, removeScientificCaption } from '../src/plugin-entries/figures';
import { mathPlugin } from '../src/plugin-entries/math';
import type { EditorPlugin } from '../src/plugins/types';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const figuresAndTable = [
  ':::figure {#fig:micrograph}',
  '![Cells at 40x](./images/cells.png)',
  '',
  'caption: Micrograph with **bold context** and `inline code`.',
  ':::',
  '',
  ':::table {#tbl:results}',
  '| Group | Mean |',
  '| --- | --- |',
  '| A | 3.2 |',
  '',
  'caption: Means of three replicates.',
  ':::',
].join('\n');

function makeEditor(markdown: string, options: {
  plugins?: readonly EditorPlugin[];
  unknownPluginSyntax?: 'legacy' | 'preserve' | 'error';
  features?: Partial<typeof DEFAULT_EDITOR_CONFIG.features>;
} = {}) {
  const config = {
    ...DEFAULT_EDITOR_CONFIG,
    features: { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false, ...options.features },
  };
  return new TiptapEditor({
    extensions: createEditorExtensions({
      plugins: options.plugins ?? [figuresPlugin()],
      unknownPluginSyntax: options.unknownPluginSyntax ?? 'preserve',
      config,
    }),
    content: markdown,
  });
}

function markdown(editor: TiptapEditor): string {
  return (editor.storage as { markdown: { getMarkdown: () => string } }).markdown.getMarkdown();
}

function nodes(editor: TiptapEditor, type: string): Array<{ node: ProseMirrorNode; position: number }> {
  const found: Array<{ node: ProseMirrorNode; position: number }> = [];
  editor.state.doc.descendants((node, position) => {
    if (node.type.name === type) found.push({ node, position });
  });
  return found;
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

test('figure/table wrappers round-trip captions, inline marks, empty captions, labels, and ordinary core Markdown', () => {
  const editor = makeEditor(`${figuresAndTable}\n\n![Ordinary image](./plain.png)\n\nAn ordinary paragraph keeps the existing blocks apart.\n\n| X | Y |\n| --- | --- |\n| 1 | 2 |`);
  try {
    expect(nodes(editor, 'scientificFigure')).toHaveLength(1);
    expect(nodes(editor, 'scientificTable')).toHaveLength(1);
    expect(nodes(editor, 'image')).toHaveLength(2);
    expect(nodes(editor, 'table')).toHaveLength(2);
    const figure = nodes(editor, 'scientificFigure')[0].node;
    expect(figure.child(0).attrs).toMatchObject({ src: './images/cells.png', alt: 'Cells at 40x' });
    expect(figure.child(1).content.content.some((node) => node.marks.some((mark) => mark.type.name === 'bold'))).toBe(true);

    const emptyCaption = [
      ':::figure',
      '![A second image](/samples/two.png)',
      '',
      'caption:',
      ':::',
    ].join('\n');
    const emptyEditor = makeEditor(emptyCaption);
    try {
      expect(nodes(emptyEditor, 'scientificCaption')[0].node.childCount).toBe(0);
      expect(markdown(emptyEditor)).toContain('caption:');
      const reopened = makeEditor(markdown(emptyEditor));
      try { expect(reopened.getJSON()).toEqual(emptyEditor.getJSON()); } finally { reopened.destroy(); }
    } finally { emptyEditor.destroy(); }

    const canonical = markdown(editor);
    expect(canonical).toContain(':::figure {#fig:micrograph}');
    expect(canonical).toContain('caption: Micrograph with **bold context** and `inline code`.');
    expect(canonical).toContain(':::table {#tbl:results}');
    expect(canonical).toContain('![Ordinary image](./plain.png)');
    expect(canonical).toContain('| 1 | 2 |');
    const reopened = makeEditor(canonical);
    try { expect(reopened.getJSON()).toEqual(editor.getJSON()); } finally { reopened.destroy(); }
  } finally { editor.destroy(); }
});

test('block directives balance nested directives and ignore caption/closing text in fences', () => {
  const source = [
    ':::figure {#fig:fenced}',
    '```text',
    'caption: this line is part of the body',
    ':::',
    '```',
    '',
    'caption: The real caption contains the word caption: literally.',
    ':::',
    '',
    '::::figure {#fig:nested}',
    ':::callout',
    'nested block source',
    ':::',
    '',
    'caption: Nested directives are retained.',
    '::::',
  ].join('\n');
  const editor = makeEditor(source);
  try {
    expect(nodes(editor, 'scientificFigure')).toHaveLength(2);
    expect(nodes(editor, 'scientificFigure')[0].node.child(0).attrs.source).toContain('caption: this line is part of the body');
    const serialized = markdown(editor);
    expect(serialized).toContain('caption: The real caption contains the word caption: literally.');
    expect(serialized).toContain('::::figure {#fig:nested}');
    expect(serialized).toContain(':::callout\nnested block source\n:::');
    const reopened = makeEditor(serialized);
    try { expect(reopened.getJSON()).toEqual(editor.getJSON()); } finally { reopened.destroy(); }
  } finally { editor.destroy(); }
});

test('the reserved caption marker is only structural at the paragraph start', () => {
  const source = ':::figure\n![A chart](./chart.svg)\n\ncaption: literal `caption:` and escaped \\caption: text.\n:::';
  const editor = makeEditor(source);
  try {
    const caption = nodes(editor, 'scientificCaption')[0].node;
    expect(caption.textContent).toContain('caption:');
    expect(caption.textContent).toContain('text.');
    const output = markdown(editor);
    expect(output).toMatch(/caption: literal `caption:` and escaped \\\\caption: text\./);
    const reopened = makeEditor(output);
    try { expect(reopened.getJSON()).toEqual(editor.getJSON()); } finally { reopened.destroy(); }
  } finally { editor.destroy(); }
});

test('duplicate and invalid labels are diagnosed without renaming imported source', () => {
  const source = [
    ':::figure {#fig:repeat}',
    '![First](a.png)',
    '',
    'caption: First.',
    ':::',
    '',
    ':::figure {#fig:repeat}',
    '![Second](b.png)',
    '',
    'caption: Second.',
    ':::',
    '',
    ':::table {#fig:wrong-kind}',
    '| A |',
    '| --- |',
    '',
    'caption: Invalid type prefix.',
    ':::',
  ].join('\n');
  const editor = makeEditor(source);
  try {
    expect(nodes(editor, 'scientificFigure').map(({ node }) => node.attrs.id)).toEqual(['repeat', 'repeat']);
    expect(nodes(editor, 'scientificFigure')[1].node.attrs.duplicate).toBe(true);
    expect(nodes(editor, 'scientificTable')[0].node.attrs.invalidLabel).toBe(true);
    expect(markdown(editor)).toContain(':::figure {#fig:repeat}');
    expect(markdown(editor)).toContain(':::table {#fig:wrong-kind}');
    expect(getScientificTargets(editor, 'figure')).toEqual([]);
  } finally { editor.destroy(); }
});

test('explicit figure commands preserve image alt/source, support relative upload URLs, and undo/redo', async () => {
  const editor = makeEditor('');
  try {
    await uploadImage(new File(['image bytes'], 'micrograph.png', { type: 'image/png' }), {
      mode: 'upload',
      onUpload: async () => ({ src: '../uploads/micrograph.png' }),
    }, editor);
    expect(nodes(editor, 'image')[0].node.attrs.src).toBe('../uploads/micrograph.png');
    editor.view.dispatch(closeHistory(editor.state.tr));
    editor.commands.updateAttributes('image', { alt: 'Uploaded cells' });
    editor.view.dispatch(closeHistory(editor.state.tr));
    const image = nodes(editor, 'image')[0];
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, image.position)));
    expect(addFigureCaption(editor)).toBe(true);
    let figure = nodes(editor, 'scientificFigure')[0].node;
    expect(figure.child(0).attrs).toMatchObject({ src: '../uploads/micrograph.png', alt: 'Uploaded cells' });
    expect(markdown(editor)).toContain('![Uploaded cells](../uploads/micrograph.png)');

    expect(editor.commands.undo()).toBe(true);
    expect(nodes(editor, 'scientificFigure')).toHaveLength(0);
    expect(nodes(editor, 'image')).toHaveLength(1);
    expect(editor.commands.redo()).toBe(true);
    expect(nodes(editor, 'scientificFigure')).toHaveLength(1);
    const captionPosition = nodes(editor, 'scientificFigure')[0].position + 2 + nodes(editor, 'image')[0].node.nodeSize;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, captionPosition + 1)));
    expect(removeScientificCaption(editor)).toBe(true);
    expect(nodes(editor, 'image')[0].node.attrs).toMatchObject({ src: '../uploads/micrograph.png', alt: 'Uploaded cells' });
    expect(editor.commands.undo()).toBe(true);
    figure = nodes(editor, 'scientificFigure')[0].node;
    expect(figure.child(0).attrs.alt).toBe('Uploaded cells');
  } finally { editor.destroy(); }
});

test('TableKit remains editable inside a caption wrapper and retains cell sizing attributes', () => {
  const ordinaryTable = '| Name | Value |\n| --- | --- |\n| A | 2 |';
  const editor = makeEditor(ordinaryTable);
  try {
    const table = nodes(editor, 'table')[0];
    const cell = nodes(editor, 'tableHeader')[0];
    const width = { ...cell.node.attrs, colwidth: [124] };
    editor.view.dispatch(editor.state.tr.setNodeMarkup(cell.position, undefined, width));
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, table.position)));
    expect(addTableCaption(editor)).toBe(true);
    let wrapper = nodes(editor, 'scientificTable')[0].node;
    expect(wrapper.child(0).child(0).child(0).attrs.colwidth).toEqual([124]);
    expect(editor.commands.undo()).toBe(true);
    expect(nodes(editor, 'scientificTable')).toHaveLength(0);
    expect(editor.commands.redo()).toBe(true);

    const tablePosition = nodes(editor, 'table')[0].position;
    const firstCellPosition = nodes(editor, 'tableCell')[0].position;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, firstCellPosition + 2)));
    expect(editor.commands.addRowAfter()).toBe(true);
    expect(editor.commands.addColumnAfter()).toBe(true);
    wrapper = nodes(editor, 'scientificTable')[0].node;
    expect(wrapper.child(0).childCount).toBe(3);
    expect(nodes(editor, 'tableHeader').some(({ node }) => node.attrs.colwidth?.[0] === 124)).toBe(true);
    expect(tablePosition).toBeGreaterThanOrEqual(0);
    expect(markdown(editor)).toContain('caption:');
  } finally { editor.destroy(); }
});

test('numbers and labeled targets are derived independently for figures and tables', () => {
  const source = [figuresAndTable, '', ':::figure {#fig:second}', '![Second](./two.png)', '', 'caption: Second figure.', ':::', '', ':::table {#tbl:second}', '| B |', '| --- |', '', 'caption: Second table.', ':::'].join('\n');
  const editor = makeEditor(source);
  try {
    const figures = nodes(editor, 'scientificFigure');
    const tables = nodes(editor, 'scientificTable');
    expect(figures.map(({ position }) => getScientificNumber(editor, 'figure', position))).toEqual([1, 2]);
    expect(tables.map(({ position }) => getScientificNumber(editor, 'table', position))).toEqual([1, 2]);
    expect(getScientificTargets(editor, 'figure').map(({ id, number }) => [id, number])).toEqual([['fig:micrograph', 1], ['fig:second', 2]]);
    expect(getScientificTargets(editor, 'table').map(({ id, number }) => [id, number])).toEqual([['tbl:results', 1], ['tbl:second', 2]]);

    const first = figures[0];
    const second = figures[1];
    const transaction = editor.state.tr.delete(first.position, first.position + first.node.nodeSize);
    const destination = transaction.mapping.map(second.position + second.node.nodeSize);
    transaction.insert(destination, first.node);
    editor.view.dispatch(transaction);
    expect(nodes(editor, 'scientificFigure').map(({ position }) => getScientificNumber(editor, 'figure', position))).toEqual([1, 2]);
    expect(nodes(editor, 'scientificTable').map(({ position }) => getScientificNumber(editor, 'table', position))).toEqual([1, 2]);
    const firstAfterMove = nodes(editor, 'scientificFigure')[0];
    editor.view.dispatch(editor.state.tr.delete(firstAfterMove.position, firstAfterMove.position + firstAfterMove.node.nodeSize));
    expect(nodes(editor, 'scientificFigure')).toHaveLength(1);
    expect(getScientificNumber(editor, 'figure', nodes(editor, 'scientificFigure')[0].position)).toBe(1);
    expect(nodes(editor, 'scientificTable').map(({ position }) => getScientificNumber(editor, 'table', position))).toEqual([1, 2]);
  } finally { editor.destroy(); }
});

test('body plugins and disabled core features preserve figure/table source without dropping captions', () => {
  const mermaid = [
    ':::figure {#fig:flow}',
    '```mermaid',
    'graph TD; A-->B',
    '```',
    '',
    'caption: Diagram from an unavailable body plugin.',
    ':::',
  ].join('\n');
  const withoutDiagrams = makeEditor(mermaid, { unknownPluginSyntax: 'preserve' });
  try {
    const figure = nodes(withoutDiagrams, 'scientificFigure')[0].node;
    expect(figure.child(0).type.name).toBe('scientificFigureOpaqueBody');
    expect(figure.child(0).attrs.source).toContain('graph TD; A-->B');
    expect(figure.child(1).textContent).toContain('unavailable body plugin');
    expect(markdown(withoutDiagrams)).toContain('graph TD; A-->B');
  } finally { withoutDiagrams.destroy(); }

  const unavailableImage = makeEditor(':::figure {#fig:off}\n![Alt](./relative.png)\n\ncaption: Kept while images are disabled.\n:::', {
    features: { image: false },
    unknownPluginSyntax: 'preserve',
  });
  try {
    const figure = nodes(unavailableImage, 'scientificFigure')[0].node;
    expect(figure.child(0).type.name).toBe('scientificFigureOpaqueBody');
    expect(figure.child(0).attrs.source).toContain('./relative.png');
    expect(figure.child(1).textContent).toContain('Kept while images are disabled');
    expect(markdown(unavailableImage)).toContain('![Alt](./relative.png)');
    expect(addFigureCaption(unavailableImage)).toBe(false);
  } finally { unavailableImage.destroy(); }

  const unavailableTable = makeEditor(':::table {#tbl:off}\n| A |\n| --- |\n| B |\n\ncaption: Kept while tables are disabled.\n:::', {
    features: { table: false },
    unknownPluginSyntax: 'preserve',
  });
  try {
    expect(nodes(unavailableTable, 'scientificTable')[0].node.child(0).attrs.source).toContain('| A |');
    expect(markdown(unavailableTable)).toContain('| B |');
    expect(markdown(unavailableTable)).toContain('caption: Kept while tables are disabled.');
    expect(addTableCaption(unavailableTable)).toBe(false);
  } finally { unavailableTable.destroy(); }
});

test('a plugin that declares figureBody can provide its own visual node without a figures import', () => {
  const visualBodyPlugin: EditorPlugin = {
    apiVersion: 1,
    id: 'sample-visual',
    capabilities: ['figureBody'],
    extensions: () => [Node.create({
      name: 'sampleVisualBody',
      group: 'block figureBody',
      atom: true,
      parseHTML() { return [{ tag: 'div[data-sample-visual]' }]; },
      renderHTML() { return ['div', { 'data-sample-visual': '', 'aria-label': 'Sample visual body' }]; },
    })],
    markdown(registry) {
      registry.registerBlock({
        name: 'sampleVisualBody',
        priority: 140,
        tokenize(source, context) {
          const text = ':::sample-visual';
          return context.mode === 'block' && source.startsWith(text, context.offset)
            ? { source: text, start: context.offset, end: context.offset + text.length }
            : null;
        },
        parse() { return { type: 'sampleVisualBody' }; },
        serialize() { return ':::sample-visual'; },
      });
    },
  };
  const editor = makeEditor(':::figure {#fig:custom}\n:::sample-visual\n\ncaption: Supplied by an optional body plugin.\n:::', {
    plugins: [figuresPlugin(), visualBodyPlugin],
  });
  try {
    const figure = nodes(editor, 'scientificFigure')[0].node;
    expect(figure.child(0).type.name).toBe('sampleVisualBody');
    expect(figure.attrs.bodySource).toBe('');
    expect(markdown(editor)).toContain(':::sample-visual');
    expect(markdown(editor)).toContain('caption: Supplied by an optional body plugin.');
  } finally { editor.destroy(); }
});

test('captions compose with optional math and citation codecs', () => {
  const source = ':::figure {#fig:equation}\n![Plot](plot.svg)\n\ncaption: **Fit** $x^2$ compared with [@doe2024].\n:::';
  const plugins = [figuresPlugin(), mathPlugin(), citationsPlugin({ source: 'embedded' })];
  const editor = makeEditor(source, { plugins });
  try {
    expect(nodes(editor, 'scientificMathInline')).toHaveLength(1);
    expect(nodes(editor, 'scientificCitation')).toHaveLength(1);
    const output = markdown(editor);
    expect(output).toContain('**Fit** $x^2$ compared with [@doe2024].');
    const reopened = makeEditor(output, { plugins: [figuresPlugin(), mathPlugin(), citationsPlugin({ source: 'embedded' })] });
    try {
      expect(nodes(reopened, 'scientificMathInline')).toHaveLength(1);
      expect(nodes(reopened, 'scientificCitation')).toHaveLength(1);
    } finally { reopened.destroy(); }
  } finally { editor.destroy(); }
});

test('two editors isolate labels/targets and preview exposes semantic captions and table association', async () => {
  const plugin = figuresPlugin({ labels: { figure: 'Lámina', table: 'Cuadro' } });
  const first = makeEditor(figuresAndTable, { plugins: [plugin] });
  const second = makeEditor(':::figure {#fig:only}\n![Other](./other.png)\n\ncaption: Only here.\n:::', { plugins: [plugin] });
  try {
    expect(getScientificTargets(first, 'figure').map(({ id }) => id)).toEqual(['fig:micrograph']);
    expect(getScientificTargets(second, 'figure').map(({ id }) => id)).toEqual(['fig:only']);
    expect(getScientificNumber(second, 'figure', nodes(second, 'scientificFigure')[0].position)).toBe(1);
  } finally { first.destroy(); second.destroy(); }

  const preview = await mount(<ContentEditorPreview content={figuresAndTable} plugins={[figuresPlugin({ labels: { figure: 'Lámina', table: 'Cuadro' } })]} config={{ unstyled: true, features: { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false } }} />);
  try {
    const figure = preview.container.querySelector('.te-scientific-figure');
    const table = preview.container.querySelector('.te-scientific-table table');
    const caption = preview.container.querySelector('.te-scientific-table figcaption');
    expect(figure?.getAttribute('aria-label')).toContain('Lámina 1');
    expect(caption?.textContent).toContain('Means of three replicates');
    expect(table?.getAttribute('aria-describedby')).toBe(caption?.id);
    expect(preview.container.querySelector('.te-scientific-figure img')?.getAttribute('alt')).toBe('Cells at 40x');
    expect(preview.container.querySelector('.te-scientific-number')?.textContent).toContain('Lámina 1');
  } finally { await preview.unmount(); }
});

test('paste-style duplicate labels are replaced with a new ID and a reference warning', async () => {
  const plugin = figuresPlugin();
  const source = ':::figure {#fig:existing}\n![One](one.png)\n\ncaption: Original.\n:::';
  let editor: TiptapEditor | null = null;
  const mounted = await mount(<Editor
    content={source}
    plugins={[plugin]}
    onEditorReady={(nextEditor) => { editor = nextEditor; }}
    config={{ features: { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false }, unstyled: true }}
  />);
  try {
    expect(editor).not.toBeNull();
    const original = nodes(editor, 'scientificFigure')[0];
    const duplicate = original.node.copy(original.node.content);
    const transaction = editor.state.tr.insert(editor.state.doc.content.size, duplicate);
    await act(async () => { editor?.view.dispatch(transaction); });
    const figures = nodes(editor, 'scientificFigure');
    expect(figures).toHaveLength(2);
    expect(figures.map(({ node }) => node.attrs.id)).toEqual(['existing', 'fig-1']);
    expect(figures[1].node.attrs.pastedDuplicate).toBe(true);
    expect(mounted.container.textContent).toContain('External references were not changed');
    expect(editor.commands.undo()).toBe(true);
    expect(nodes(editor, 'scientificFigure')).toHaveLength(1);
    expect(editor.commands.redo()).toBe(true);
    expect(nodes(editor, 'scientificFigure').map(({ node }) => node.attrs.id)).toEqual(['existing', 'fig-1']);
  } finally { await mounted.unmount(); }
});
