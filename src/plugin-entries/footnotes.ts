import { Node, type AnyExtension, type Editor as TiptapEditor, type JSONContent } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Fragment, type Node as ProseMirrorNode } from '@tiptap/pm/model';
import { createElement } from 'react';
import type { EditorPlugin, MarkdownToken, PluginMarkdownCodec } from '../plugins/types';

export const PLUGIN_ID = 'footnotes' as const;

const DEFINITION_NODE = 'scientificFootnoteDefinition';
const REFERENCE_NODE = 'scientificFootnoteReference';
const OPAQUE_REFERENCE_NODE = 'scientificFootnoteOpaqueReference';
const FOOTNOTE_ID = /^[A-Za-z0-9_-]+$/;
let editorPrefixCounter = 0;

interface DefinitionTokenValue {
  readonly id: string;
  readonly body: string;
  readonly duplicate: boolean;
}

interface FootnoteReference {
  readonly id: string;
  readonly position: number;
}

interface FootnoteDefinition {
  readonly id: string;
  readonly position: number;
}

interface FootnoteIndex {
  readonly numbers: ReadonlyMap<string, number>;
  readonly definitions: ReadonlyMap<string, number>;
  readonly references: ReadonlyMap<string, readonly FootnoteReference[]>;
}

interface FootnoteEditorStorage {
  readonly domPrefix: string;
}

interface MarkdownStorage {
  readonly serializer: { serialize(content: unknown): string };
  getMarkdown(): string;
}

function lineBounds(source: string, start: number): { readonly end: number; readonly endWithBreak: number; readonly text: string } {
  const breakAt = source.indexOf('\n', start);
  const endWithBreak = breakAt < 0 ? source.length : breakAt + 1;
  const end = breakAt < 0 ? source.length : breakAt;
  return { end, endWithBreak, text: source.slice(start, end).replace(/\r$/, '') };
}

function hasFourSpaceIndent(line: string): boolean {
  return line.startsWith('\t') || /^ {4}/.test(line);
}

function removeContinuationIndent(line: string): string {
  if (line.startsWith('\t')) return line.slice(1);
  return line.slice(4);
}

function hasEarlierDefinition(source: string, offset: number, id: string): boolean {
  let cursor = 0;
  let fence: { readonly marker: string; readonly length: number } | undefined;
  while (cursor < offset) {
    const bounds = lineBounds(source, cursor);
    const line = bounds.text;
    if (fence) {
      const close = new RegExp(`^ {0,3}${fence.marker}{${fence.length},}[ \\t]*$`);
      if (close.test(line)) fence = undefined;
    } else {
      const openingFence = /^ {0,3}(`{3,}|~{3,})/.exec(line);
      if (openingFence) fence = { marker: openingFence[1][0], length: openingFence[1].length };
      else {
        const definition = /^ {0,3}\[\^([^\]\r\n]+)\]:/.exec(line);
        if (definition?.[1] === id) return true;
      }
    }
    if (bounds.endWithBreak <= cursor) break;
    cursor = bounds.endWithBreak;
  }
  return false;
}

function tokenizeDefinition(source: string, offset: number): MarkdownToken | null {
  const opening = lineBounds(source, offset);
  const match = /^\[\^([^\]\r\n]+)\]:[ \t]*(.*)$/.exec(opening.text);
  if (!match) return null;

  const id = match[1];
  const bodyLines = [match[2]];
  let lastConsumedEnd = opening.endWithBreak;
  let cursor = opening.endWithBreak;
  let pendingBlankLines = 0;

  while (cursor < source.length) {
    const bounds = lineBounds(source, cursor);
    const blank = /^[ \t]*$/.test(bounds.text);
    if (blank) {
      pendingBlankLines += 1;
      cursor = bounds.endWithBreak;
      continue;
    }
    if (!hasFourSpaceIndent(bounds.text)) break;
    while (pendingBlankLines > 0) {
      bodyLines.push('');
      pendingBlankLines -= 1;
    }
    bodyLines.push(removeContinuationIndent(bounds.text));
    lastConsumedEnd = bounds.endWithBreak;
    cursor = bounds.endWithBreak;
  }

  const end = Math.max(opening.endWithBreak, lastConsumedEnd);
  return {
    source: source.slice(offset, end),
    start: offset,
    end,
    value: { id, body: bodyLines.join('\n'), duplicate: hasEarlierDefinition(source, offset, id) } satisfies DefinitionTokenValue,
  };
}

function tokenizeReference(source: string, offset: number): MarkdownToken | null {
  const match = /^\[\^([^\]\r\n]+)\]/.exec(source.slice(offset));
  if (!match) return null;
  return { source: match[0], start: offset, end: offset + match[0].length, value: match[1] };
}

function tokenizeOpaqueReference(source: string, offset: number): MarkdownToken | null {
  const token = tokenizeReference(source, offset);
  if (!token || FOOTNOTE_ID.test(String(token.value))) return null;
  return token;
}

function hasNestedFootnote(content: readonly JSONContent[] = []): boolean {
  for (const node of content) {
    if (node.type === REFERENCE_NODE || node.type === OPAQUE_REFERENCE_NODE || node.type === DEFINITION_NODE) return true;
    if (hasNestedFootnote(node.content)) return true;
  }
  return false;
}

function definitionCodec(): PluginMarkdownCodec {
  return {
    name: DEFINITION_NODE,
    priority: 120,
    tokenize(source, context) { return context.mode === 'block' ? tokenizeDefinition(source, context.offset) : null; },
    parse(token, context) {
      const value = token.value as DefinitionTokenValue;
      const parsedContent = [...context.parseBlock(value.body)];
      const invalidId = !FOOTNOTE_ID.test(value.id);
      const nested = hasNestedFootnote(parsedContent);
      const noParseContent = parsedContent.length === 0 && value.body.trim().length > 0;
      const diagnostic = invalidId
        ? `Invalid footnote ID "${value.id}".`
        : value.duplicate
          ? `Duplicate footnote ID "${value.id}"; this definition is preserved as source.`
          : nested
            ? 'Footnote calls and definitions are not allowed inside a footnote; this definition is preserved as source.'
            : noParseContent
              ? 'Footnote content could not be parsed; the original source is preserved.'
              : null;
      return {
        type: DEFINITION_NODE,
        attrs: { id: value.id, source: diagnostic ? token.source : '', opaque: Boolean(diagnostic), diagnostic },
        content: parsedContent.length ? parsedContent : [{ type: 'paragraph' }],
      };
    },
    serialize(node, context) {
      const attrs = node.attrs as { id?: string; source?: string; opaque?: boolean } | undefined;
      if (attrs?.opaque && attrs.source) return attrs.source;
      return serializeDefinitionSource(String(attrs?.id ?? ''), context.renderChildren(node));
    },
  };
}

function referenceCodecs(): { readonly reference: PluginMarkdownCodec; readonly opaque: PluginMarkdownCodec } {
  const reference: PluginMarkdownCodec = {
    name: REFERENCE_NODE,
    priority: 110,
    tokenize(source, context) {
      const token = tokenizeReference(source, context.offset);
      return token && FOOTNOTE_ID.test(String(token.value)) ? token : null;
    },
    parse(token) { return { type: REFERENCE_NODE, attrs: { id: String(token.value) } }; },
    serialize(node) { return `[^${String(node.attrs?.id ?? '')}]`; },
  };
  const opaque: PluginMarkdownCodec = {
    name: OPAQUE_REFERENCE_NODE,
    nodeName: OPAQUE_REFERENCE_NODE,
    priority: 111,
    tokenize(source, context) { return tokenizeOpaqueReference(source, context.offset); },
    parse(token) { return { type: OPAQUE_REFERENCE_NODE, attrs: { source: token.source, id: String(token.value) } }; },
    serialize(node) { return String(node.attrs?.source ?? ''); },
  };
  return { reference, opaque };
}

function serializeDefinitionSource(id: string, body: string): string {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const first = lines.shift() ?? '';
  return `[^${id}]: ${first}${lines.map((line) => `\n    ${line}`).join('')}`;
}

function getFootnoteIndex(editor: TiptapEditor): FootnoteIndex {
  const references: FootnoteReference[] = [];
  const definitions: FootnoteDefinition[] = [];
  editor.state.doc.descendants((node, position) => {
    if (node.type.name === REFERENCE_NODE) references.push({ id: String(node.attrs.id), position });
    if (node.type.name === DEFINITION_NODE) {
      definitions.push({ id: String(node.attrs.id), position });
      if (isOpaqueDefinition(node)) return false;
    }
  });

  const referencesById = new Map<string, FootnoteReference[]>();
  const numbers = new Map<string, number>();
  for (const reference of references) {
    if (!numbers.has(reference.id)) numbers.set(reference.id, numbers.size + 1);
    const group = referencesById.get(reference.id) ?? [];
    group.push(reference);
    referencesById.set(reference.id, group);
  }

  const firstDefinitionById = new Map<string, number>();
  for (const definition of definitions) {
    if (!firstDefinitionById.has(definition.id)) firstDefinitionById.set(definition.id, definition.position);
    if (FOOTNOTE_ID.test(definition.id) && !numbers.has(definition.id)) numbers.set(definition.id, numbers.size + 1);
  }
  return { numbers, definitions: firstDefinitionById, references: referencesById };
}

function safeDomPart(value: string): string {
  return encodeURIComponent(value).replaceAll('%', '_');
}

function getDefinitionOrdinal(editor: TiptapEditor, id: string, position: number): number {
  let ordinal = 0;
  editor.state.doc.descendants((node, currentPosition) => {
    if (node.type.name === DEFINITION_NODE && String(node.attrs.id) === id) {
      if (currentPosition === position) return false;
      if (currentPosition < position) ordinal += 1;
    }
  });
  return ordinal;
}

function getEditorPrefix(editor: TiptapEditor): string {
  return (editor.storage as unknown as Record<string, FootnoteEditorStorage>)[DEFINITION_NODE]?.domPrefix ?? 'te-footnotes';
}

function FootnoteReferenceView({ node, editor, getPos }: NodeViewProps) {
  const id = String(node.attrs.id);
  const position = typeof getPos === 'function' ? getPos() ?? -1 : -1;
  const index = getFootnoteIndex(editor);
  const number = index.numbers.get(id);
  const references = index.references.get(id) ?? [];
  const ordinal = references.findIndex((reference) => reference.position === position) + 1;
  const prefix = getEditorPrefix(editor);
  const referenceDomId = `${prefix}-ref-${safeDomPart(id)}-${ordinal || 1}`;
  const definitionPosition = index.definitions.get(id);
  const href = definitionPosition === undefined
    ? undefined
    : `#${prefix}-def-${safeDomPart(id)}-${getDefinitionOrdinal(editor, id, definitionPosition)}`;
  const label = number === undefined ? `Footnote ${id} is pending` : `Footnote ${number}${href ? '' : ', definition missing'}`;

  return createElement(NodeViewWrapper, { as: 'span', className: 'te-footnote-reference', contentEditable: false },
    href
      ? createElement('a', { href, id: referenceDomId, role: 'doc-noteref', 'aria-label': label }, String(number))
      : createElement('span', { id: referenceDomId, role: 'doc-noteref', 'aria-label': label, 'data-pending': '' }, `${number ?? '?'}?`),
  );
}

function OpaqueFootnoteReferenceView({ node }: NodeViewProps) {
  const source = String(node.attrs.source ?? '');
  return createElement(NodeViewWrapper, {
    as: 'span', className: 'te-footnote-source', contentEditable: false,
    'aria-label': `Invalid footnote reference ${String(node.attrs.id ?? '')}`,
  }, source);
}

function FootnoteDefinitionView({ node, editor, getPos }: NodeViewProps) {
  const attrs = node.attrs as { id: string; source?: string; opaque?: boolean; diagnostic?: string };
  const id = String(attrs.id ?? '');
  const position = typeof getPos === 'function' ? getPos() ?? -1 : -1;
  const index = getFootnoteIndex(editor);
  const number = index.numbers.get(id);
  const ordinal = getDefinitionOrdinal(editor, id, position);
  const prefix = getEditorPrefix(editor);
  const definitionDomId = `${prefix}-def-${safeDomPart(id)}-${ordinal}`;
  const conflict = attrs.opaque === true;
  const references = index.references.get(id) ?? [];

  return createElement(NodeViewWrapper, {
    as: 'section', className: 'te-footnote-endnotes', role: 'doc-endnotes', 'aria-label': 'Footnotes',
    'data-footnote-id': id,
  }, createElement('ol', {}, createElement('li', {
    id: definitionDomId,
    role: 'doc-footnote',
    value: number,
    'data-orphan': references.length === 0 ? '' : undefined,
    'aria-label': number ? `Footnote ${number}` : `Footnote ${id}`,
  },
  createElement('span', { className: 'te-footnote-number', 'aria-hidden': true }, number ? `${number}.` : `${id}.`),
  conflict
    ? createElement('div', { className: 'te-footnote-conflict', role: 'status' },
      createElement('p', {}, attrs.diagnostic ?? `Footnote ${id} is preserved as source.`),
      createElement('pre', {}, String(attrs.source ?? '')),
      createElement(NodeViewContent, { as: 'div', className: 'te-footnote-hidden-content', 'aria-hidden': true }),
    )
    : createElement(NodeViewContent, { as: 'div', className: 'te-footnote-content' }),
  references.length > 0 && createElement('nav', { className: 'te-footnote-backlinks', 'aria-label': `Back to references for footnote ${number ?? id}` },
    references.map((reference, indexInGroup) => createElement('a', {
      key: reference.position,
      href: `#${prefix}-ref-${safeDomPart(id)}-${indexInGroup + 1}`,
      role: 'doc-backlink',
      'aria-label': `Back to footnote reference ${indexInGroup + 1}`,
    }, '↩')),
  ),
  )));
}

function createFootnoteReferenceNode(): AnyExtension {
  return Node.create({
    name: REFERENCE_NODE,
    inline: true,
    group: 'inline',
    atom: true,
    selectable: true,
    addAttributes() {
      return { id: { default: '', parseHTML: (element: HTMLElement) => element.getAttribute('data-footnote-id') ?? '', renderHTML: () => ({}) } };
    },
    parseHTML() { return [{ tag: 'sup[data-te-footnote-reference]' }]; },
    renderHTML({ node, HTMLAttributes }) {
      return ['sup', { ...HTMLAttributes, 'data-te-footnote-reference': '', 'data-footnote-id': String(node.attrs.id), 'aria-label': `Footnote reference ${String(node.attrs.id)}` }, String(node.attrs.id)];
    },
    addNodeView() { return ReactNodeViewRenderer(FootnoteReferenceView, { as: 'span' }); },
  });
}

function createOpaqueReferenceNode(): AnyExtension {
  return Node.create({
    name: OPAQUE_REFERENCE_NODE,
    inline: true,
    group: 'inline',
    atom: true,
    selectable: true,
    addAttributes() {
      return {
        source: { default: '' },
        id: { default: '' },
      };
    },
    parseHTML() { return [{ tag: 'span[data-te-footnote-source]', getAttrs: (element) => ({ source: (element as HTMLElement).getAttribute('data-source') ?? '', id: (element as HTMLElement).getAttribute('data-id') ?? '' }) }]; },
    renderHTML({ node }) { return ['span', { 'data-te-footnote-source': '', 'data-source': String(node.attrs.source), 'data-id': String(node.attrs.id), 'aria-label': `Invalid footnote reference ${String(node.attrs.id)}` }, String(node.attrs.source)]; },
    addNodeView() { return ReactNodeViewRenderer(OpaqueFootnoteReferenceView, { as: 'span' }); },
  });
}

function createFootnoteDefinitionNode(): AnyExtension {
  return Node.create({
    name: DEFINITION_NODE,
    priority: 49,
    group: 'block',
    content: 'block+',
    defining: true,
    isolating: true,
    addAttributes() {
      return {
        id: { default: '', parseHTML: (element: HTMLElement) => element.getAttribute('data-footnote-id') ?? '', renderHTML: () => ({}) },
        source: { default: '', parseHTML: (element: HTMLElement) => element.getAttribute('data-source') ?? '', renderHTML: () => ({}) },
        opaque: { default: false, parseHTML: (element: HTMLElement) => element.hasAttribute('data-opaque'), renderHTML: (attrs: Record<string, unknown>) => attrs.opaque ? { 'data-opaque': '' } : {} },
        diagnostic: { default: null, parseHTML: (element: HTMLElement) => element.getAttribute('data-diagnostic'), renderHTML: (attrs: Record<string, unknown>) => attrs.diagnostic ? { 'data-diagnostic': String(attrs.diagnostic) } : {} },
      };
    },
    parseHTML() { return [{ tag: 'section[data-te-footnote-definition]' }]; },
    renderHTML({ node, HTMLAttributes }) {
      return ['section', { ...HTMLAttributes, 'data-te-footnote-definition': '', 'data-footnote-id': String(node.attrs.id), 'data-source': String(node.attrs.source ?? ''), role: 'doc-endnotes', 'aria-label': `Footnote ${String(node.attrs.id)}` }, ['div', {}, 0]];
    },
    addNodeView() { return ReactNodeViewRenderer(FootnoteDefinitionView); },
    addStorage() {
      return { domPrefix: `te-footnotes-${++editorPrefixCounter}` } satisfies FootnoteEditorStorage;
    },
    onBeforeCreate() {
      const editor = this.editor;
      const markdown = (editor.storage as unknown as { markdown?: MarkdownStorage }).markdown;
      if (!markdown) return;
      const serializer = markdown.serializer;
      markdown.getMarkdown = () => serializeFootnoteDocument(editor, serializer);
    },
  });
}

function isOpaqueDefinition(node: ProseMirrorNode): boolean {
  return node.type.name === DEFINITION_NODE && Boolean(node.attrs.opaque);
}

function serializeFootnoteDocument(editor: TiptapEditor, serializer: MarkdownStorage['serializer']): string {
  const doc = editor.state.doc;
  const rootNodes = doc.content.content;
  const definitions = rootNodes
    .map((node) => ({ node }))
    .filter(({ node }) => node.type.name === DEFINITION_NODE);
  if (!definitions.length) return serializer.serialize(doc);

  const withoutDefinitions = doc.copy(Fragment.fromArray(rootNodes.filter((node) => node.type.name !== DEFINITION_NODE)));
  const body = serializer.serialize(withoutDefinitions).replace(/\s+$/, '');
  const referencesInOrder: string[] = [];
  doc.descendants((node) => {
    if (node.type.name === REFERENCE_NODE) {
      const id = String(node.attrs.id);
      if (!referencesInOrder.includes(id)) referencesInOrder.push(id);
    }
    if (isOpaqueDefinition(node)) return false;
  });

  const groups = new Map<string, typeof definitions>();
  for (const definition of definitions) {
    const id = String(definition.node.attrs.id);
    const group = groups.get(id) ?? [];
    group.push(definition);
    groups.set(id, group);
  }
  const orderedGroups: typeof definitions[] = [];
  const seen = new Set<string>();
  for (const id of referencesInOrder) {
    const group = groups.get(id);
    if (group) { orderedGroups.push(group); seen.add(id); }
  }
  for (const [id, group] of groups) {
    if (!seen.has(id) && FOOTNOTE_ID.test(id)) orderedGroups.push(group);
  }
  for (const definition of definitions) {
    const id = String(definition.node.attrs.id);
    if (!FOOTNOTE_ID.test(id)) orderedGroups.push([definition]);
  }

  const noteMarkdown = orderedGroups.flatMap((group) => group.map(({ node }) => {
    if (isOpaqueDefinition(node) && typeof node.attrs.source === 'string' && node.attrs.source) return node.attrs.source;
    const children = serializer.serialize(node.content);
    return serializeDefinitionSource(String(node.attrs.id), children);
  })).join('\n\n');
  return body ? `${body}\n\n${noteMarkdown}` : noteMarkdown;
}

function createDeterministicId(editor: TiptapEditor): string {
  const used = new Set<string>();
  editor.state.doc.descendants((node) => {
    if (node.type.name === REFERENCE_NODE || node.type.name === DEFINITION_NODE) used.add(String(node.attrs.id));
  });
  let sequence = 1;
  while (used.has(`note-${sequence}`)) sequence += 1;
  return `note-${sequence}`;
}

function addFootnoteToTransaction(editor: TiptapEditor, transaction: TiptapEditor['state']['tr'], position: number): boolean {
  if (!editor.isEditable || editor.isDestroyed) return false;
  const id = createDeterministicId(editor);
  const reference = editor.schema.nodes[REFERENCE_NODE]?.create({ id });
  const definitionType = editor.schema.nodes[DEFINITION_NODE];
  const paragraph = editor.schema.nodes.paragraph?.create();
  if (!reference || !definitionType || !paragraph) return false;
  transaction.insert(position, reference);
  transaction.insert(transaction.doc.content.size, definitionType.create({ id }, paragraph));
  return true;
}

/** Inserts a new reference and its editable definition in one transaction. */
export function insertFootnote(editor: TiptapEditor): boolean {
  if (!editor.isEditable || editor.isDestroyed) return false;
  const { from, to } = editor.state.selection;
  const transaction = editor.state.tr;
  transaction.delete(from, to);
  if (!addFootnoteToTransaction(editor, transaction, from)) return false;
  editor.view.dispatch(transaction);
  return true;
}

export function footnotesPlugin(): EditorPlugin {
  const definitions = definitionCodec();
  const references = referenceCodecs();
  return {
    apiVersion: 1,
    id: PLUGIN_ID,
    extensions: () => [createFootnoteReferenceNode(), createOpaqueReferenceNode(), createFootnoteDefinitionNode()],
    markdown(registry) {
      registry.registerInline(references.reference);
      registry.registerInline(references.opaque);
      registry.registerBlock(definitions);
    },
    slashItems: () => [{
      id: 'insert',
      title: 'Footnote',
      keywords: ['footnote', 'note', 'endnote', 'reference'],
      run: ({ editor, range, transaction }) => addFootnoteToTransaction(editor, transaction, range.from),
    }],
    toolbarItems: () => [{
      id: 'insert',
      label: 'Insert footnote',
      icon: createElement('span', { 'aria-hidden': true, className: 'te-footnote-toolbar-icon' }, 'fn'),
      run: (editor) => { insertFootnote(editor); },
      isEnabled: (editor) => editor.isEditable && !editor.isDestroyed,
    }],
    styles: ['/plugins/footnotes/style'],
  };
}

export type { EditorPlugin } from '../plugins/types';
