import { Node, type AnyExtension, type Editor as TiptapEditor } from '@tiptap/core';
import { NodeSelection, TextSelection, type Transaction } from '@tiptap/pm/state';
import { Fragment } from '@tiptap/pm/model';
import { findWrapping } from '@tiptap/pm/transform';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { createElement, useId } from 'react';
import type { EditorPlugin, MarkdownToken, PluginMarkdownCodec, PluginTarget } from './types';
import { safeDirectiveDelimiterLength, scanDirectiveBlock, trimDirectiveBody } from './directives';

export const PLUGIN_ID = 'callouts' as const;
const CALLOUT_NODE = 'scientificCallout';
const OPAQUE_NODE = 'scientificCalloutOpaque';
const ID_PATTERN = /^[A-Za-z0-9_-]+$/;

export type CalloutKind = 'note' | 'warning' | 'definition' | 'theorem' | 'lemma' | 'proof';
const KINDS = new Set<CalloutKind>(['note', 'warning', 'definition', 'theorem', 'lemma', 'proof']);
const NUMBERED_KINDS = new Set<CalloutKind>(['theorem', 'lemma']);

export interface CalloutsPluginOptions {
  /** Maximum directive nesting depth. The outermost directive has depth 1. */
  readonly maxDepth?: number;
  /** Localized labels shown in the editor and preview. */
  readonly labels?: Partial<Record<CalloutKind, string>>;
}

interface CalloutTokenValue {
  readonly kind: CalloutKind | null;
  readonly title: string | null;
  readonly label: string | null;
  readonly scan: NonNullable<ReturnType<typeof scanDirectiveBlock>>;
  readonly reason: string | null;
}

interface CalloutStorage {
  readonly labels: Record<CalloutKind, string>;
}

interface CalloutLocation {
  readonly node: import('@tiptap/pm/model').Node;
  readonly position: number;
}

function parseOpeningArguments(name: string, args: string): { kind: CalloutKind | null; title: string | null; label: string | null; reason: string | null } {
  let kindName: string;
  let remaining: string;
  if (name === 'callout') {
    const separator = args.search(/[ \t]/);
    kindName = separator < 0 ? args : args.slice(0, separator);
    remaining = separator < 0 ? '' : args.slice(separator).trim();
  } else {
    kindName = name;
    remaining = args.trim();
  }

  if (!KINDS.has(kindName as CalloutKind)) return { kind: null, title: null, label: null, reason: 'unknown-kind' };
  const kind = kindName as CalloutKind;
  if (name === 'callout' && kind !== 'note' && kind !== 'warning') {
    return { kind: null, title: null, label: null, reason: 'unknown-kind' };
  }
  let title: string | null = null;
  let label: string | null = null;

  if (remaining.startsWith('"')) {
    let end = 1;
    let escaped = false;
    for (; end < remaining.length; end += 1) {
      const character = remaining[end];
      if (escaped) { escaped = false; continue; }
      if (character === '\\') { escaped = true; continue; }
      if (character === '"') break;
    }
    if (end >= remaining.length) return { kind, title: null, label: null, reason: 'invalid-title' };
    try {
      const parsed: unknown = JSON.parse(remaining.slice(0, end + 1));
      if (typeof parsed !== 'string') return { kind, title: null, label: null, reason: 'invalid-title' };
      title = parsed;
    } catch {
      return { kind, title: null, label: null, reason: 'invalid-title' };
    }
    remaining = remaining.slice(end + 1).trim();
  }

  if (remaining) {
    const labelMatch = /^\{#thm:([A-Za-z0-9_-]+)\}$/.exec(remaining);
    if (!labelMatch) return { kind, title, label: null, reason: 'unknown-attribute' };
    if (!NUMBERED_KINDS.has(kind)) return { kind, title, label: null, reason: 'label-not-allowed' };
    label = labelMatch[1];
    remaining = '';
  }

  if (remaining || (label && !ID_PATTERN.test(label))) return { kind, title, label: null, reason: 'unknown-attribute' };
  return { kind, title, label, reason: null };
}

function tokenizeCallout(source: string, offset: number, maxDepth: number): MarkdownToken | null {
  const scan = scanDirectiveBlock(source, offset, maxDepth);
  if (!scan || !['callout', 'definition', 'theorem', 'lemma', 'proof'].includes(scan.name)) return null;
  const parsed = parseOpeningArguments(scan.name, scan.arguments);
  const reason = parsed.reason
    ?? (!scan.closed ? 'unclosed-directive' : scan.depthExceeded ? 'maximum-depth-exceeded' : scan.invalidNesting ? 'invalid-nesting' : null);
  return {
    source: scan.source,
    start: offset,
    end: scan.end,
    value: { ...parsed, scan, reason } satisfies CalloutTokenValue,
  };
}

function calloutCodec(maxDepth: number): PluginMarkdownCodec {
  return {
    name: CALLOUT_NODE,
    priority: 140,
    tokenize(source, context) {
      return context.mode === 'block' ? tokenizeCallout(source, context.offset, maxDepth) : null;
    },
    parse(token, context) {
      const value = token.value as CalloutTokenValue;
      if (value.reason || !value.kind) {
        return {
          type: OPAQUE_NODE,
          attrs: { source: token.source, reason: value.reason ?? 'invalid-directive' },
        };
      }
      const content = [...context.parseBlock(trimDirectiveBody(value.scan.body))];
      return {
        type: CALLOUT_NODE,
        attrs: { kind: value.kind, title: value.title, label: value.label },
        content: content.length ? content : [{ type: 'paragraph' }],
      };
    },
    serialize(node, context) {
      const attrs = node.attrs as { kind?: CalloutKind; title?: string | null; label?: string | null };
      const kind = attrs.kind && KINDS.has(attrs.kind) ? attrs.kind : 'note';
      const directive = kind === 'note' || kind === 'warning' ? `callout ${kind}` : kind;
      const title = typeof attrs.title === 'string' ? ` ${JSON.stringify(attrs.title)}` : '';
      const label = attrs.label && NUMBERED_KINDS.has(kind) && ID_PATTERN.test(attrs.label) ? ` {#thm:${attrs.label}}` : '';
      const body = context.renderChildren(node).trim();
      const delimiter = ':'.repeat(safeDirectiveDelimiterLength(body));
      return `${delimiter}${directive}${title}${label}\n${body}\n${delimiter}`;
    },
  };
}

function opaqueNode(): AnyExtension {
  return Node.create({
    name: OPAQUE_NODE,
    group: 'block',
    atom: true,
    selectable: true,
    addAttributes() {
      return {
        source: { default: '' },
        reason: { default: 'malformed-directive' },
      };
    },
    parseHTML() {
      return [{ tag: 'div[data-te-callout-source]', getAttrs: (element) => {
        const el = element as HTMLElement;
        return { source: el.getAttribute('data-source') ?? el.textContent ?? '', reason: el.getAttribute('data-reason') ?? 'malformed-directive' };
      } }];
    },
    renderHTML({ node }) {
      return ['div', {
        'data-te-callout-source': '',
        'data-source': String(node.attrs.source ?? ''),
        'data-reason': String(node.attrs.reason ?? 'malformed-directive'),
        'aria-label': 'Callout source preserved because its directive is invalid',
      }, ['div', { class: 'te-callout-diagnostic' }, `Callout source preserved (${String(node.attrs.reason ?? 'malformed-directive')}).`], ['pre', {}, String(node.attrs.source ?? '')]];
    },
    addStorage() {
      return { markdown: { serialize(state: { write: (value: string) => void; closeBlock?: (node: unknown) => void }, node: { attrs: { source: string } }) {
        state.write(node.attrs.source);
        state.closeBlock?.(node);
      } } };
    },
  });
}

function makeCalloutNode(labels: Record<CalloutKind, string>): AnyExtension {
  return Node.create({
    name: CALLOUT_NODE,
    group: 'block',
    content: 'block+',
    defining: true,
    isolating: true,
    addAttributes() {
      return {
        kind: {
          default: 'note',
          validate: (value: unknown) => typeof value === 'string' && KINDS.has(value as CalloutKind),
          parseHTML: (element: HTMLElement) => element.getAttribute('data-callout-kind') ?? 'note',
          renderHTML: (attributes: Record<string, unknown>) => ({ 'data-callout-kind': String(attributes.kind ?? 'note') }),
        },
        title: {
          default: null,
          validate: (value: unknown) => value === null || typeof value === 'string',
          parseHTML: (element: HTMLElement) => element.getAttribute('data-callout-title'),
          renderHTML: (attributes: Record<string, unknown>) => attributes.title ? { 'data-callout-title': String(attributes.title) } : {},
        },
        label: {
          default: null,
          validate: (value: unknown) => value === null || typeof value === 'string' && ID_PATTERN.test(value),
          parseHTML: (element: HTMLElement) => element.getAttribute('data-callout-label'),
          renderHTML: (attributes: Record<string, unknown>) => attributes.label ? { 'data-callout-label': String(attributes.label) } : {},
        },
      };
    },
    parseHTML() {
      return [{
        tag: '[data-te-scientific-callout]',
        contentElement: (element) => (element as HTMLElement).querySelector('[data-te-callout-content]') ?? element,
        getAttrs: (element) => {
          const el = element as HTMLElement;
          return {
            kind: el.getAttribute('data-callout-kind') ?? 'note',
            title: el.getAttribute('data-callout-title'),
            label: el.getAttribute('data-callout-label'),
          };
        },
      }];
    },
    addStorage() { return { labels }; },
    renderHTML({ node, HTMLAttributes }) {
      const kind = node.attrs.kind as CalloutKind;
      const tag = kind === 'note' || kind === 'warning' ? 'aside' : 'section';
      return [tag, {
        ...HTMLAttributes,
        'data-te-scientific-callout': '',
        'data-callout-kind': kind,
        'data-callout-label': node.attrs.label || undefined,
        'aria-label': kind,
      }, ['header', { 'data-te-callout-heading': '' }, kind], ['div', { 'data-te-callout-content': '' }, 0]];
    },
    addNodeView() { return ReactNodeViewRenderer(CalloutNodeView); },
  });
}

function countNumberedCallouts(editor: TiptapEditor, position: number): number {
  let count = 0;
  let number = 0;
  editor.state.doc.descendants((node, currentPosition) => {
    if (node.type.name !== CALLOUT_NODE || !NUMBERED_KINDS.has(node.attrs.kind as CalloutKind)) return;
    count += 1;
    if (currentPosition === position) number = count;
  });
  return number;
}

function duplicateLabel(editor: TiptapEditor, label: string): boolean {
  let count = 0;
  editor.state.doc.descendants((node) => {
    if (node.type.name === CALLOUT_NODE && node.attrs.label === label) count += 1;
  });
  return count > 1;
}

function calloutTargets(editor: TiptapEditor): PluginTarget[] {
  const targets: PluginTarget[] = [];
  editor.state.doc.descendants((node, position) => {
    const kind = node.attrs.kind as CalloutKind;
    const label = node.attrs.label;
    if (node.type.name !== CALLOUT_NODE || !NUMBERED_KINDS.has(kind) || typeof label !== 'string' || !ID_PATTERN.test(label) || duplicateLabel(editor, label)) return;
    const title = typeof node.attrs.title === 'string' ? node.attrs.title : '';
    targets.push({ id: `thm:${label}`, kind: 'callout', position, title: title || undefined, number: countNumberedCallouts(editor, position) });
  });
  return targets;
}

function nodeAtSelection(editor: TiptapEditor): CalloutLocation | null {
  const selection = editor.state.selection;
  if (selection instanceof NodeSelection && selection.node.type.name === CALLOUT_NODE) return { node: selection.node, position: selection.from };
  for (let depth = selection.$from.depth; depth > 0; depth -= 1) {
    const node = selection.$from.node(depth);
    if (node.type.name === CALLOUT_NODE) return { node, position: selection.$from.before(depth) };
  }
  return null;
}

function attrsFor(kind: CalloutKind, title: string | null = null, label: string | null = null) {
  return { kind, title, label: NUMBERED_KINDS.has(kind) ? label : null };
}

function createCalloutNode(editor: TiptapEditor, kind: CalloutKind, title: string | null = null): import('@tiptap/pm/model').Node | null {
  const type = editor.schema.nodes[CALLOUT_NODE];
  const paragraph = editor.schema.nodes.paragraph?.createAndFill();
  if (!type || !paragraph) return null;
  try { return type.createChecked(attrsFor(kind, title), Fragment.from(paragraph)); } catch { return null; }
}

/** Inserts a callout at the current selection as one undoable document change. */
export function insertScientificCallout(editor: TiptapEditor, kind: CalloutKind, title: string | null = null): boolean {
  if (!editor.isEditable || editor.isDestroyed || !KINDS.has(kind)) return false;
  const node = createCalloutNode(editor, kind, title);
  if (!node) return false;
  const transaction = editor.state.tr.replaceRangeWith(editor.state.selection.from, editor.state.selection.to, node);
  editor.view.dispatch(transaction.scrollIntoView());
  return true;
}

/** Converts the selected block range, or changes the kind of the containing wrapper. */
export function convertScientificCallout(editor: TiptapEditor, kind: CalloutKind): boolean {
  if (!editor.isEditable || editor.isDestroyed || !KINDS.has(kind)) return false;
  const selected = nodeAtSelection(editor);
  if (selected) {
    const label = NUMBERED_KINDS.has(kind) ? selected.node.attrs.label as string | null : null;
    const transaction = editor.state.tr.setNodeMarkup(selected.position, undefined, { ...selected.node.attrs, ...attrsFor(kind, selected.node.attrs.title as string | null, label) });
    editor.view.dispatch(transaction);
    return true;
  }
  const selection = editor.state.selection;
  const range = selection.$from.blockRange(selection.$to);
  const type = editor.schema.nodes[CALLOUT_NODE];
  if (!range || !type) return false;
  const wrapping = findWrapping(range, type, attrsFor(kind));
  if (!wrapping) return false;
  const transaction = editor.state.tr.wrap(range, wrapping);
  editor.view.dispatch(transaction.scrollIntoView());
  return true;
}

/** Edits only persisted title/kind attributes; derived numbering never changes the document. */
export function editScientificCallout(editor: TiptapEditor, title: string | null, kind?: CalloutKind): boolean {
  if (!editor.isEditable || editor.isDestroyed) return false;
  const selected = nodeAtSelection(editor);
  if (!selected) return false;
  const currentKind = selected.node.attrs.kind as CalloutKind;
  const nextKind = kind ?? currentKind;
  if (!KINDS.has(nextKind)) return false;
  const label = NUMBERED_KINDS.has(nextKind) ? selected.node.attrs.label as string | null : null;
  const transaction = editor.state.tr.setNodeMarkup(selected.position, undefined, {
    ...selected.node.attrs,
    ...attrsFor(nextKind, title, label),
  });
  editor.view.dispatch(transaction);
  return true;
}

/** Removes a wrapper while retaining every child block in document order. */
export function unwrapScientificCallout(editor: TiptapEditor): boolean {
  if (!editor.isEditable || editor.isDestroyed) return false;
  const selected = nodeAtSelection(editor);
  if (!selected) return false;
  const transaction = editor.state.tr.replaceWith(selected.position, selected.position + selected.node.nodeSize, selected.node.content);
  const selectionPosition = Math.min(selected.position + 1, transaction.doc.content.size - 1);
  transaction.setSelection(TextSelection.near(transaction.doc.resolve(Math.max(0, selectionPosition)), 1));
  editor.view.dispatch(transaction.scrollIntoView());
  return true;
}

export function getScientificCalloutNumber(editor: TiptapEditor, position: number): number {
  return countNumberedCallouts(editor, position);
}

export function getScientificCalloutTargets(editor: TiptapEditor): readonly PluginTarget[] {
  return calloutTargets(editor);
}

function CalloutNodeView({ node, editor, getPos }: NodeViewProps) {
  const headingId = useId();
  const kind = KINDS.has(node.attrs.kind as CalloutKind) ? node.attrs.kind as CalloutKind : 'note';
  const labels = (editor.storage as unknown as Record<string, CalloutStorage>)[CALLOUT_NODE]?.labels;
  const label = labels?.[kind] ?? kind;
  let number = 0;
  if (NUMBERED_KINDS.has(kind) && typeof getPos === 'function') {
    try {
      const position = getPos();
      if (typeof position === 'number') number = countNumberedCallouts(editor, position);
    } catch { /* The node was removed during an update. */ }
  }
  const title = typeof node.attrs.title === 'string' ? node.attrs.title : '';
  const displayLabel = NUMBERED_KINDS.has(kind) ? `${label} ${number}` : label;
  const semanticTag = kind === 'note' || kind === 'warning' ? 'aside' : 'section';
  return createElement(NodeViewWrapper, {
    as: semanticTag,
    className: `te-callout te-callout-${kind}`,
    'data-te-scientific-callout': '',
    'data-callout-kind': kind,
    'data-callout-label': typeof node.attrs.label === 'string' ? node.attrs.label : undefined,
    'data-callout-duplicate-label': typeof node.attrs.label === 'string' && duplicateLabel(editor, node.attrs.label) ? '' : undefined,
    'aria-labelledby': headingId,
  }, createElement('header', { id: headingId, className: 'te-callout-heading' },
    createElement('span', { className: 'te-callout-kind' }, displayLabel),
    title ? createElement('span', { className: 'te-callout-title' }, title) : null,
  ), createElement(NodeViewContent, { as: 'div', className: 'te-callout-content' }),
  kind === 'proof' ? createElement('span', { className: 'te-callout-qed', 'aria-hidden': true }, '□') : null);
}

function toolbarCanWrap(editor: TiptapEditor, kind: CalloutKind): boolean {
  if (!editor.isEditable || editor.isDestroyed) return false;
  if (nodeAtSelection(editor)) return true;
  const range = editor.state.selection.$from.blockRange(editor.state.selection.$to);
  const type = editor.schema.nodes[CALLOUT_NODE];
  return Boolean(range && type && findWrapping(range, type, attrsFor(kind)));
}

/** Creates the optional callout, theorem, lemma and proof blocks. */
export function calloutsPlugin(options: CalloutsPluginOptions = {}): EditorPlugin {
  const maxDepth = options.maxDepth ?? 8;
  if (!Number.isInteger(maxDepth) || maxDepth < 1 || maxDepth > 32) throw new RangeError('calloutsPlugin maxDepth must be an integer from 1 to 32.');
  const defaults: Record<CalloutKind, string> = {
    note: 'Note', warning: 'Warning', definition: 'Definition', theorem: 'Theorem', lemma: 'Lemma', proof: 'Proof',
  };
  const labels = { ...defaults, ...options.labels };
  const toolbarKinds: readonly CalloutKind[] = ['note', 'warning', 'definition', 'theorem', 'lemma', 'proof'];
  return {
    apiVersion: 1,
    id: PLUGIN_ID,
    extensions() {
      return [opaqueNode(), makeCalloutNode(labels)];
    },
    markdown(registry) { registry.registerBlock(calloutCodec(maxDepth)); },
    targetProviders: [{ id: 'theorems', getTargets: calloutTargets }],
    slashItems() {
      return toolbarKinds.map((kind) => ({
        id: `insert-${kind}`,
        title: `Insert ${defaults[kind].toLocaleLowerCase()}`,
        keywords: ['callout', 'theorem', 'lemma', 'proof', kind],
        run: ({ editor, range, transaction }: { editor: TiptapEditor; range: { from: number }; transaction: Transaction }) => {
          const node = createCalloutNode(editor, kind);
          if (!node) return false;
          transaction.replaceRangeWith(range.from, range.from, node);
          const cursor = Math.min(range.from + 2, transaction.doc.content.size - 1);
          transaction.setSelection(TextSelection.near(transaction.doc.resolve(Math.max(0, cursor)), 1));
          return true;
        },
      }));
    },
    toolbarItems() {
      return [
        ...toolbarKinds.map((kind) => ({
          id: `make-${kind}`,
          label: `Convert selection to ${defaults[kind].toLocaleLowerCase()}`,
          run: (editor: TiptapEditor) => { convertScientificCallout(editor, kind); },
          isActive: (editor: TiptapEditor) => nodeAtSelection(editor)?.node.attrs.kind === kind,
          isEnabled: (editor: TiptapEditor) => toolbarCanWrap(editor, kind),
        })),
        {
          id: 'edit-title',
          label: 'Edit callout title',
          run(editor: TiptapEditor) {
            const current = nodeAtSelection(editor);
            if (!current || typeof window === 'undefined' || typeof window.prompt !== 'function') return;
            const title = window.prompt('Callout title', typeof current.node.attrs.title === 'string' ? current.node.attrs.title : '');
            if (title !== null) editScientificCallout(editor, title || null);
          },
          isEnabled: (editor: TiptapEditor) => editor.isEditable && Boolean(nodeAtSelection(editor)),
        },
        {
          id: 'unwrap',
          label: 'Unwrap callout',
          run: unwrapScientificCallout,
          isEnabled: (editor: TiptapEditor) => editor.isEditable && Boolean(nodeAtSelection(editor)),
        },
      ];
    },
    styles: ['/plugins/callouts/style'],
  };
}
