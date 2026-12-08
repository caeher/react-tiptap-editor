import React, { act, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Editor as TiptapEditor } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { expect, test } from 'vitest';
import { Editor } from '../src/components/editor/Editor';
import { ContentEditorPreview } from '../src/components/editor/ContentEditorPreview';
import { DEFAULT_EDITOR_CONFIG } from '../src/components/editor/EditorConfig';
import { createEditorExtensions } from '../src/components/editor/extensions';
import { citationsPlugin } from '../src/plugin-entries/citations';
import { footnotesPlugin, insertFootnote } from '../src/plugin-entries/footnotes';
import { mathPlugin } from '../src/plugin-entries/math';
import { inspectPluginMarkdown } from '../src/plugins/markdown-inspection';
import type { EditorPlugin } from '../src/plugins/types';
import { inspectStreamingMarkdown } from '../src/streaming/useStreamingHandoff';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

function makeEditor(markdown: string, options: {
  plugins?: readonly EditorPlugin[];
  unknownPluginSyntax?: 'legacy' | 'preserve' | 'error';
  codeBlock?: boolean;
  onUpdate?: () => void;
} = {}) {
  const features = { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: options.codeBlock ?? false };
  const editorOptions = {
    extensions: createEditorExtensions({
      plugins: options.plugins,
      unknownPluginSyntax: options.unknownPluginSyntax,
      config: { ...DEFAULT_EDITOR_CONFIG, features },
    }),
    content: markdown,
  };
  return new TiptapEditor(options.onUpdate ? { ...editorOptions, onUpdate: options.onUpdate } : editorOptions);
}

function getMarkdown(editor: TiptapEditor): string {
  return (editor.storage as { markdown: { getMarkdown: () => string } }).markdown.getMarkdown();
}

function findNodes(editor: TiptapEditor, type: string) {
  const result: Array<{ node: ProseMirrorNode; position: number }> = [];
  editor.state.doc.descendants((node, position) => {
    if (node.type.name === type) result.push({ node, position });
  });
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

async function waitForShiki(editor: TiptapEditor) {
  await new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, 1500);
    const onTransaction = ({ transaction }: { transaction: { getMeta: (name: string) => unknown } }) => {
      if (!transaction.getMeta('shikiPluginForceDecoration')) return;
      window.clearTimeout(timer);
      editor.off('transaction', onTransaction);
      resolve();
    };
    editor.on('transaction', onTransaction);
  });
}

test('multiline definitions round-trip paragraphs, lists, tables, code, escapes, Unicode, and EOF', async () => {
  const markdown = [
    'A finding[^sample] and a repeat[^sample].',
    '',
    String.raw`[^sample]: Première note avec café, Ω, and \[^literal].`,
    '',
    '    Second paragraph with **emphasis**.',
    '',
    '    - First condition',
    '    - Second condition',
    '',
    '    | Name | Value |',
    '    | --- | --- |',
    '    | alpha | 2 |',
    '',
    '    ```ts',
    "    const note = 'code';",
    '    ```',
  ].join('\n');
  const editor = makeEditor(markdown, { plugins: [footnotesPlugin()], codeBlock: true });
  const canonical = getMarkdown(editor);
  const definition = findNodes(editor, 'scientificFootnoteDefinition')[0]?.node;
  expect(canonical).toContain('A finding[^sample] and a repeat[^sample].');
  expect(canonical).toMatch(/\[\^sample\]: .+\u03a9/);
  expect(canonical).toContain('    Second paragraph with **emphasis**.');
  expect(canonical).toContain('    - First condition');
  expect(canonical).toContain('    | Name | Value |');
  expect(canonical).toContain("    const note = 'code';");
  expect(canonical.endsWith('```')).toBe(true);
  const childTypes = definition?.content.content.map((node) => node.type.name) ?? [];
  expect(childTypes).toContain('bulletList');
  expect(childTypes).toContain('table');
  expect(childTypes).toContain('codeBlock');

  const reopened = makeEditor(canonical, { plugins: [footnotesPlugin()], codeBlock: true });
  expect(reopened.getJSON()).toEqual(editor.getJSON());
  await Promise.all([waitForShiki(editor), waitForShiki(reopened)]);
  reopened.destroy();
  editor.destroy();
});

test('escaped calls, code spans, citations, repeated/missing references, and orphan definitions stay distinct', () => {
  const markdown = [
    'Literal \\[^not-a-call], code `[^in-code]`, and [@smith2024]. Repeated[^known] and again[^known]; missing[^later].',
    '',
    '[^known]: A shared note.',
    '',
    '[^orphan]: An editable orphan.',
  ].join('\n');
  const editor = makeEditor(markdown, { plugins: [footnotesPlugin()], unknownPluginSyntax: 'preserve' });
  expect(findNodes(editor, 'scientificFootnoteReference').map(({ node }) => node.attrs.id)).toEqual(['known', 'known', 'later']);
  expect(findNodes(editor, 'scientificFootnoteOpaqueReference')).toHaveLength(0);
  const output = getMarkdown(editor);
  expect(output).toContain('Literal \\[^not-a-call\\]');
  expect(output).toContain('`[^in-code]`');
  expect(output).toContain('[@smith2024]');
  expect(output).toContain('[^known]: A shared note.');
  expect(output).toContain('[^orphan]: An editable orphan.');
  expect(output.indexOf('[^known]:')).toBeLessThan(output.indexOf('[^orphan]:'));
  editor.destroy();
});

test('preserve mode without the plugin keeps the complete definition source in an opaque block', () => {
  const definitionSource = '[^kept]: First paragraph.\n\n    A continued paragraph.\n    - One\n    - Two';
  const markdown = `Text[^kept].\n\n${definitionSource}`;
  const editor = makeEditor(markdown, { unknownPluginSyntax: 'preserve' });
  const opaque = findNodes(editor, 'pluginOpaqueBlock').find(({ node }) => node.attrs.requiredPlugin === 'footnotes');
  expect(opaque?.node.attrs.source).toBe(definitionSource);
  expect(getMarkdown(editor)).toContain(definitionSource);
  editor.destroy();
});

test('duplicates, invalid IDs, and nested calls are visible as source with diagnostics', () => {
  const markdown = [
    'Use[^same].',
    '',
    '[^same]: First definition.',
    '',
    '[^same]: Duplicate source **must stay literal**.',
    '',
    '[^bad:id]: Invalid identifier.',
    '',
    '[^outer]: Outer text.',
    '',
    '    Nested call[^inner] is rejected.',
    '',
    '[^inner]: Inner definition.',
  ].join('\n');
  const editor = makeEditor(markdown, { plugins: [footnotesPlugin()], unknownPluginSyntax: 'preserve' });
  const definitions = findNodes(editor, 'scientificFootnoteDefinition');
  expect(definitions).toHaveLength(5);
  expect(definitions.map(({ node }) => node.attrs.opaque)).toEqual([false, true, true, true, false]);
  expect(definitions[1].node.attrs.diagnostic).toMatch(/Duplicate footnote ID/);
  expect(definitions[2].node.attrs.diagnostic).toMatch(/Invalid footnote ID/);
  expect(definitions[3].node.attrs.diagnostic).toMatch(/not allowed inside a footnote/);
  const output = getMarkdown(editor);
  expect(output).toContain('[^same]: Duplicate source **must stay literal**.');
  expect(output).toContain('[^bad:id]: Invalid identifier.');
  expect(output).toContain('Nested call[^inner] is rejected.');
  expect(inspectPluginMarkdown(markdown, []).some((entry) => entry.kind === 'footnote' && entry.requiredPlugin === 'footnotes')).toBe(true);
  expect(inspectStreamingMarkdown(markdown).some((entry) => entry.kind === 'footnote' && entry.requiredPlugin === 'footnotes')).toBe(true);
  expect(inspectStreamingMarkdown(markdown, [], [{ id: 'footnotes' }])).toHaveLength(0);
  editor.destroy();
});

test('reference order derives definition order without a transaction; deleting a call leaves its definition', () => {
  let updates = 0;
  const editor = makeEditor('First[^a], then[^b].\n\n[^b]: Note B.\n\n[^a]: Note A.', {
    plugins: [footnotesPlugin()], onUpdate: () => { updates += 1; },
  });
  const initialOutput = getMarkdown(editor);
  expect(initialOutput.indexOf('\n\n[^a]:')).toBeLessThan(initialOutput.indexOf('\n\n[^b]:'));
  const [first, second] = findNodes(editor, 'scientificFootnoteReference');
  const moved = editor.state.tr.delete(first.position, first.position + first.node.nodeSize);
  let secondPosition = -1;
  moved.doc.descendants((node, position) => {
    if (node.type.name === 'scientificFootnoteReference' && node.attrs.id === 'b') secondPosition = position;
  });
  moved.insert(secondPosition + second.node.nodeSize, first.node);
  editor.view.dispatch(moved);
  expect(getMarkdown(editor).indexOf('\n\n[^b]:')).toBeLessThan(getMarkdown(editor).indexOf('\n\n[^a]:'));
  expect(updates).toBe(1);
  getMarkdown(editor);
  getMarkdown(editor);
  expect(updates).toBe(1);
  expect(findNodes(editor, 'scientificFootnoteReference').map(({ node }) => node.attrs.id)).toEqual(['b', 'a']);

  const bReference = findNodes(editor, 'scientificFootnoteReference').find(({ node }) => node.attrs.id === 'b')!;
  editor.view.dispatch(editor.state.tr.delete(bReference.position, bReference.position + bReference.node.nodeSize));
  expect(getMarkdown(editor)).toContain('[^b]: Note B.');
  expect(editor.commands.undo()).toBe(true);
  expect(findNodes(editor, 'scientificFootnoteReference').map(({ node }) => node.attrs.id)).toContain('b');
  expect(editor.commands.redo()).toBe(true);
  editor.destroy();
});

test('insertion puts reference and definition in one undo step and the note body accepts edits', () => {
  const editor = makeEditor('Start here.', { plugins: [footnotesPlugin()] });
  expect(findNodes(editor, 'scientificFootnoteDefinition')).toHaveLength(0);
  expect(insertFootnote(editor)).toBe(true);
  expect(findNodes(editor, 'scientificFootnoteReference').map(({ node }) => node.attrs.id)).toEqual(['note-1']);
  expect(findNodes(editor, 'scientificFootnoteDefinition').map(({ node }) => node.attrs.id)).toEqual(['note-1']);
  expect(editor.commands.undo()).toBe(true);
  expect(findNodes(editor, 'scientificFootnoteReference')).toHaveLength(0);
  expect(findNodes(editor, 'scientificFootnoteDefinition')).toHaveLength(0);
  expect(editor.commands.redo()).toBe(true);
  const definition = findNodes(editor, 'scientificFootnoteDefinition')[0];
  editor.view.dispatch(editor.state.tr.insertText('Keyboard-editable note', definition.position + 2));
  expect(getMarkdown(editor)).toContain('[^note-1]: Keyboard-editable note');
  editor.destroy();
});

test('math and citations inside notes use installed codecs and retain source when plugins are absent', () => {
  const markdown = 'A result[^research].\n\n[^research]: The result is $x^2$ and cites [@doe2024].';
  const editor = makeEditor(markdown, {
    plugins: [footnotesPlugin(), mathPlugin(), citationsPlugin({ source: 'embedded' })],
  });
  const types: string[] = [];
  editor.state.doc.descendants((node) => { types.push(node.type.name); });
  expect(types).toContain('scientificMathInline');
  expect(types).toContain('scientificCitation');
  expect(getMarkdown(editor)).toContain('$x^2$');
  expect(getMarkdown(editor)).toContain('[@doe2024]');
  editor.destroy();

  const fallback = makeEditor(markdown, { plugins: [footnotesPlugin()], unknownPluginSyntax: 'preserve' });
  const opaqueTypes: string[] = [];
  fallback.state.doc.descendants((node) => { opaqueTypes.push(node.type.name); });
  expect(opaqueTypes.filter((type) => type === 'pluginOpaqueInline')).toHaveLength(2);
  expect(getMarkdown(fallback)).toContain('$x^2$');
  expect(getMarkdown(fallback)).toContain('[@doe2024]');
  fallback.destroy();
});

test('controlled editor and previews expose accessible backlinks with unique editor-prefixed DOM IDs', async () => {
  const plugin = footnotesPlugin();
  let live: TiptapEditor | undefined;
  function Harness() {
    const [content, setContent] = useState('Call[^repeat] and again[^repeat].\n\n[^repeat]: Shared note.');
    const plugins = useMemo(() => [plugin], []);
    return <>
      <Editor content={content} onChange={setContent} plugins={plugins} unknownPluginSyntax="preserve" onEditorReady={(editor) => { if (editor) live = editor; }} />
      <ContentEditorPreview content={content} plugins={plugins} unknownPluginSyntax="preserve" />
      <ContentEditorPreview content={content} plugins={plugins} unknownPluginSyntax="preserve" />
    </>;
  }
  const mounted = await mount(<Harness />);
  const references = [...mounted.container.querySelectorAll<HTMLElement>('a[role="doc-noteref"]')];
  const backlinks = [...mounted.container.querySelectorAll<HTMLElement>('a[role="doc-backlink"]')];
  expect(references.length).toBe(6);
  expect(backlinks.length).toBe(6);
  const ids = [...mounted.container.querySelectorAll<HTMLElement>('[id]')].map((element) => element.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const reference of references) expect(mounted.container.querySelector(reference.getAttribute('href')!)).not.toBeNull();
  for (const backlink of backlinks) expect(mounted.container.querySelector(backlink.getAttribute('href')!)).not.toBeNull();
  expect(mounted.container.querySelectorAll('.te-footnote-content[contenteditable="false"]')).toHaveLength(0);
  expect(mounted.container.querySelectorAll('.te-preview .te-footnote-endnotes')).toHaveLength(2);
  expect(mounted.container.querySelectorAll('.te-preview button[aria-label="Insert footnote"]')).toHaveLength(0);

  const insertButton = mounted.container.querySelector<HTMLButtonElement>('.te-editor button[aria-label="Insert footnote"]');
  expect(insertButton).not.toBeNull();
  await act(async () => { insertButton?.click(); });
  expect(live).toBeDefined();
  expect(findNodes(live!, 'scientificFootnoteDefinition')).toHaveLength(2);
  expect(mounted.container.querySelectorAll('.te-preview [data-footnote-id="note-1"]')).toHaveLength(2);
  await mounted.unmount();
});

