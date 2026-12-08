import { Extension, Node, type AnyExtension, type Editor as TiptapEditor, type JSONContent } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { NodeSelection, Plugin, TextSelection } from '@tiptap/pm/state';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { createElement, useLayoutEffect, useState } from 'react';
import type { EditorPlugin, MarkdownToken, PluginMarkdownCodec, PluginTarget } from './types';
import { safeDirectiveDelimiterLength, scanDirectiveBlock } from './directives';

export const PLUGIN_ID = 'figures' as const;
const FIGURE_NODE = 'scientificFigure';
const TABLE_NODE = 'scientificTable';
const CAPTION_NODE = 'scientificCaption';
const OPAQUE_BODY_NODE = 'scientificFigureOpaqueBody';
const ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const DIRECTIVE_PATTERN = /^ {0,3}(:{3,})([A-Za-z][\w-]*)(?:[ \t]+(.*))?[ \t]*$/;
const FENCE_PATTERN = /^ {0,3}(`{3,}|~{3,})/;
const NESTED_DIRECTIVES = new Set(['figure', 'table', 'callout', 'definition', 'theorem', 'lemma', 'proof']);
export type ScientificKind = 'figure' | 'table';
type WrapperNodeName = typeof FIGURE_NODE | typeof TABLE_NODE;

export interface FiguresPluginOptions {
  /** Localized prefixes shown in the editor and preview. */
  labels?: Partial<Record<ScientificKind, string>>;
}

interface FigureTokenValue {
  readonly kind: ScientificKind;
  readonly id: string | null;
  readonly invalidLabel: boolean;
  readonly duplicateLabel: boolean;
  readonly body: string;
  readonly caption: string;
}

interface DirectiveLine {
  readonly start: number;
  readonly end: number;
  readonly endWithBreak: number;
  readonly text: string;
}

interface WrapperParts {
  readonly end: number;
  readonly id: string | null;
  readonly invalidLabel: boolean;
  readonly body: string;
  readonly caption: string;
}

interface FigureStorage {
  readonly figureLabel: string;
  readonly tableLabel: string;
  readonly imageEnabled: boolean;
  readonly tableEnabled: boolean;
  readonly figureBodyEnabled: boolean;
}

function lineAt(source: string, start: number): DirectiveLine {
  const newline = source.indexOf('\n', start);
  const endWithBreak = newline < 0 ? source.length : newline + 1;
  const end = newline < 0 ? source.length : newline;
  return { start, end, endWithBreak, text: source.slice(start, end).replace(/\r$/, '') };
}

function trimOuterBlankLines(source: string): string {
  const lines = source.split('\n');
  while (lines.length && /^[ \t]*$/.test(lines[0])) lines.shift();
  while (lines.length && /^[ \t]*$/.test(lines[lines.length - 1])) lines.pop();
  return lines.join('\n');
}

function openingLabel(kind: ScientificKind, details: string | undefined): { id: string | null; invalidLabel: boolean } {
  if (!details) return { id: null, invalidLabel: false };
  const label = /^\{#(fig|tbl):([^}]+)\}$/.exec(details.trim());
  const expected = kind === 'figure' ? 'fig' : 'tbl';
  if (!label || label[1] !== expected || !ID_PATTERN.test(label[2])) return { id: null, invalidLabel: true };
  return { id: label[2], invalidLabel: false };
}

function readWrapper(source: string, offset: number, kind: ScientificKind): WrapperParts | null {
  const opening = lineAt(source, offset);
  const openingMatch = /^ {0,3}(:{3,})(figure|table)(?:[ \t]+(\{#[^}]*\}))?[ \t]*$/.exec(opening.text);
  if (!openingMatch || openingMatch[2] !== kind) return null;
  const balanced = scanDirectiveBlock(source, offset, Number.POSITIVE_INFINITY, NESTED_DIRECTIVES);
  if (!balanced?.closed || balanced.invalidNesting || balanced.name !== kind) return null;
  const delimiter = openingMatch[1];
  const label = openingLabel(kind, openingMatch[3]);
  const nested: number[] = [];
  let fence: { marker: string; length: number } | undefined;
  let captionStart: number | undefined;
  const captionLines: string[] = [];
  let captionBlank = false;
  let cursor = opening.endWithBreak;

  while (cursor < source.length) {
    const line = lineAt(source, cursor);
    if (fence) {
      const closeFence = new RegExp(`^ {0,3}${fence.marker === '`' ? '`' : '~'}{${fence.length},}[ \\t]*$`);
      if (closeFence.test(line.text)) fence = undefined;
      else if (captionStart !== undefined && !/^[ \t]*$/.test(line.text)) return null;
      cursor = line.endWithBreak;
      continue;
    }

    const fenceOpening = FENCE_PATTERN.exec(line.text);
    if (fenceOpening) {
      if (captionStart !== undefined) return null;
      fence = { marker: fenceOpening[1][0], length: fenceOpening[1].length };
      cursor = line.endWithBreak;
      continue;
    }

    const closing = /^ {0,3}(:{3,})[ \t]*$/.exec(line.text);
    if (closing) {
      const length = closing[1].length;
      if (nested.length && length === nested[nested.length - 1]) {
        nested.pop();
      } else if (!nested.length && length === delimiter.length) {
        if (captionStart === undefined) return null;
        return {
          end: line.endWithBreak,
          id: label.id,
          invalidLabel: label.invalidLabel,
          body: trimOuterBlankLines(source.slice(opening.endWithBreak, captionStart)),
          caption: captionLines.join('\n').replace(/[ \t]+$/g, ''),
        };
      }
      cursor = line.endWithBreak;
      continue;
    }

    const directive = DIRECTIVE_PATTERN.exec(line.text);
    if (directive && NESTED_DIRECTIVES.has(directive[2])) {
      if (directive[1].length >= (nested.at(-1) ?? delimiter.length)) return null;
      if (captionStart !== undefined) return null;
      nested.push(directive[1].length);
      cursor = line.endWithBreak;
      continue;
    }

    if (!nested.length) {
      const caption = /^ {0,3}caption:(?:[ \t]?(.*))?$/.exec(line.text);
      if (caption && captionStart === undefined) {
        captionStart = cursor;
        captionLines.push(caption[1] ?? '');
        cursor = line.endWithBreak;
        continue;
      }
      if (captionStart !== undefined) {
        if (/^[ \t]*$/.test(line.text)) captionBlank = true;
        else if (captionBlank) return null;
        else captionLines.push(line.text.replace(/^ {0,3}/, ''));
      }
    }
    cursor = line.endWithBreak;
  }
  return null;
}

function hasPriorLabel(source: string, offset: number, kind: ScientificKind, id: string): boolean {
  let cursor = 0;
  let fence: { marker: string; length: number } | undefined;
  const directives: number[] = [];
  const expected = kind === 'figure' ? 'fig' : 'tbl';
  while (cursor < offset) {
    const line = lineAt(source, cursor);
    if (fence) {
      const closeFence = new RegExp(`^ {0,3}${fence.marker === '`' ? '`' : '~'}{${fence.length},}[ \\t]*$`);
      if (closeFence.test(line.text)) fence = undefined;
    } else {
      const fenceOpening = FENCE_PATTERN.exec(line.text);
      if (fenceOpening) fence = { marker: fenceOpening[1][0], length: fenceOpening[1].length };
      else {
        const closing = /^ {0,3}(:{3,})[ \t]*$/.exec(line.text);
        if (closing && directives.at(-1) === closing[1].length) directives.pop();
        else {
          const directive = DIRECTIVE_PATTERN.exec(line.text);
          if (directive && NESTED_DIRECTIVES.has(directive[2])) {
            if (!directives.length && directive[2] === kind) {
              const previous = /\{#(fig|tbl):([^}\s]+)\}/.exec(directive[3] ?? '');
              if (previous?.[1] === expected && previous[2] === id) return true;
            }
            directives.push(directive[1].length);
          }
        }
      }
    }
    if (line.endWithBreak <= cursor) break;
    cursor = line.endWithBreak;
  }
  return false;
}

function tokenizeWrapper(source: string, offset: number, kind: ScientificKind): MarkdownToken | null {
  const parts = readWrapper(source, offset, kind);
  if (!parts) return null;
  const tokenSource = source.slice(offset, parts.end);
  const id = parts.id;
  return {
    source: tokenSource,
    start: offset,
    end: parts.end,
    value: {
      kind,
      id,
      invalidLabel: parts.invalidLabel,
      duplicateLabel: id ? hasPriorLabel(source, offset, kind, id) : false,
      body: parts.body,
      caption: parts.caption,
    } satisfies FigureTokenValue,
  };
}

interface FigureRuntime {
  capabilities: ReadonlySet<string>;
  imageEnabled: boolean;
  tableEnabled: boolean;
}

function tokenCodec(kind: ScientificKind, runtime: FigureRuntime): PluginMarkdownCodec {
  const nodeName = kind === 'figure' ? FIGURE_NODE : TABLE_NODE;
  return {
    name: nodeName,
    priority: 130,
    tokenize(source, context) {
      return context.mode === 'block' ? tokenizeWrapper(source, context.offset, kind) : null;
    },
    parse(token, context) {
      const value = token.value as FigureTokenValue;
      const parsedBody = [...context.parseBlock(value.body)];
      const body = parsedBody.length === 1 ? parsedBody[0] : undefined;
      const specializedFence = /^ {0,3}`{3,}(mermaid|smiles)(?:[ \t].*)?\s*$/m.exec(value.body);
      const unavailableBodyPlugin = specializedFence && !runtime.capabilities.has(specializedFence[1] === 'mermaid' ? 'diagrams' : 'chemistry');
      const customFigureBody = Boolean(body && runtime.capabilities.has('figureBody') && !['paragraph', 'heading', 'blockquote', 'codeBlock', 'table', 'pluginOpaqueBlock'].includes(body.type ?? ''));
      const supportedBody = Boolean(body && parsedBody.length === 1 && !unavailableBodyPlugin && (kind === 'table'
        ? runtime.tableEnabled && body.type === 'table'
        : (runtime.imageEnabled && body.type === 'image') || customFigureBody));
      const fallbackBody: JSONContent = {
        type: OPAQUE_BODY_NODE,
        attrs: {
          source: value.body,
          requiredPlugin: unavailableBodyPlugin ? (specializedFence?.[1] === 'mermaid' ? 'diagrams' : 'chemistry') : kind === 'table' ? 'table' : 'figureBody',
        },
      };
      const parsedCaption = context.parseInline(value.caption) as readonly JSONContent[] | null | undefined;
      const captionContent = parsedCaption ? [...parsedCaption] : [];
      const attrs = {
        id: value.id,
        duplicate: value.duplicateLabel,
        invalidLabel: value.invalidLabel,
        pastedDuplicate: false,
        bodySource: '',
        originalSource: value.invalidLabel ? token.source : '',
      };
      return {
        type: nodeName,
        attrs,
        content: [supportedBody ? body! : fallbackBody, { type: CAPTION_NODE, content: captionContent }],
      };
    },
    serialize(node, context) {
      const attrs = node.attrs as { id?: string | null; invalidLabel?: boolean; originalSource?: string; bodySource?: string } | undefined;
      if (attrs?.invalidLabel && attrs.originalSource) return attrs.originalSource;
      const sourceBody = attrs?.bodySource || '';
      const bodyNode = node.content?.[0];
      const opaqueSource = bodyNode?.type === OPAQUE_BODY_NODE && typeof bodyNode.attrs?.source === 'string' ? bodyNode.attrs.source : '';
      const body = sourceBody || opaqueSource || (bodyNode ? context.renderChildren({ type: 'doc', content: [bodyNode] }).trim() : '');
      const captionNode = node.content?.find((child) => child.type === CAPTION_NODE);
      const caption = captionNode
        ? context.renderChildren({ type: 'doc', content: [{ type: 'paragraph', content: captionNode.content ?? [] }] }).trim()
        : '';
      const prefix = kind === 'figure' ? 'fig' : 'tbl';
      const label = attrs?.id ? ` {#${prefix}:${attrs.id}}` : '';
      const delimiterLength = safeDirectiveLength(body);
      const delimiter = ':'.repeat(delimiterLength);
      return `${delimiter}${kind}${label}\n${body}\n\ncaption:${caption ? ` ${caption}` : ''}\n${delimiter}`;
    },
  };
}

function safeDirectiveLength(body: string): number {
  return safeDirectiveDelimiterLength(body);
}

function getStorage(editor: TiptapEditor): FigureStorage | undefined {
  return (editor.storage as unknown as Record<string, FigureStorage>)[FIGURE_NODE];
}

function countNodeKind(editor: TiptapEditor, kind: ScientificKind, position: number): number {
  let current = 0;
  let number = 0;
  const expected = kind === 'figure' ? FIGURE_NODE : TABLE_NODE;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === expected) {
      current += 1;
      if (pos === position) number = current;
    }
  });
  return number;
}

function duplicateLabels(editor: TiptapEditor, kind: ScientificKind): Set<string> {
  const name = kind === 'figure' ? FIGURE_NODE : TABLE_NODE;
  const counts = new Map<string, number>();
  editor.state.doc.descendants((node) => {
    if (node.type.name !== name || typeof node.attrs.id !== 'string' || !node.attrs.id) return;
    counts.set(node.attrs.id, (counts.get(node.attrs.id) ?? 0) + 1);
  });
  return new Set([...counts].filter(([, count]) => count > 1).map(([id]) => id));
}

function captionText(node: JSONContent | undefined): string {
  if (!node) return '';
  if (typeof node.text === 'string') return node.text;
  return (node.content ?? []).map(captionText).join('');
}

function wrapperTargets(editor: TiptapEditor, kind: ScientificKind, includeDuplicates = false): PluginTarget[] {
  const name = kind === 'figure' ? FIGURE_NODE : TABLE_NODE;
  const duplicates = duplicateLabels(editor, kind);
  const positions: Array<{ id: string; position: number; title: string }> = [];
  editor.state.doc.descendants((node, position) => {
    if (node.type.name !== name || typeof node.attrs.id !== 'string' || !ID_PATTERN.test(node.attrs.id)) return;
    if (node.attrs.invalidLabel) return;
    if (!includeDuplicates && duplicates.has(node.attrs.id)) return;
    positions.push({ id: node.attrs.id, position, title: captionText(node.childCount > 1 ? node.child(1).toJSON() as JSONContent : undefined) });
  });
  const ordinals = new Map<number, number>();
  let ordinal = 0;
  editor.state.doc.descendants((node, position) => {
    if (node.type.name === name) ordinals.set(position, ++ordinal);
  });
  return positions.map((target) => ({
    id: `${kind === 'figure' ? 'fig' : 'tbl'}:${target.id}`,
    kind,
    position: target.position,
    title: target.title || undefined,
    number: ordinals.get(target.position),
  }));
}

function duplicateAt(editor: TiptapEditor, kind: ScientificKind, id: string): boolean {
  return Boolean(id) && duplicateLabels(editor, kind).has(id);
}

function makeCaptionDomId(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return `te-scientific-caption-${uuid}`;
  return `te-scientific-caption-${Math.random().toString(36).slice(2)}`;
}

function ScientificWrapperView(props: NodeViewProps & { kind: ScientificKind }) {
  const { node, editor, getPos } = props;
  const kind = props.kind;
  const [captionId] = useState(makeCaptionDomId);
  const storage = getStorage(editor);
  const position = typeof getPos === 'function' ? getPos() : undefined;
  const number = typeof position === 'number' ? countNodeKind(editor, kind, position) : 0;
  const id = typeof node.attrs.id === 'string' ? node.attrs.id : '';
  const duplicate = Boolean(id && duplicateAt(editor, kind, id)) || Boolean(node.attrs.duplicate);
  const invalid = Boolean(node.attrs.invalidLabel);
  const pastedDuplicate = Boolean(node.attrs.pastedDuplicate);
  const label = kind === 'figure' ? storage?.figureLabel ?? 'Figure' : storage?.tableLabel ?? 'Table';
  const caption = captionText(node.childCount > 1 ? node.child(1).toJSON() as JSONContent : undefined);
  const bodyNode = node.childCount ? node.child(0) : null;
  const opaqueBody = bodyNode?.type.name === OPAQUE_BODY_NODE;
  const sourceBody = opaqueBody
    ? String(bodyNode?.attrs.source ?? '')
    : typeof node.attrs.bodySource === 'string' ? node.attrs.bodySource : '';
  useLayoutEffect(() => {
    const root = document.querySelector(`[data-scientific-caption-ref="${captionId}"]`);
    if (!(root instanceof HTMLElement)) return;
    const captionElement = root.querySelector('figcaption');
    const tableElement = kind === 'table' ? root.querySelector('table') : null;
    if (captionElement) captionElement.id = captionId;
    if (tableElement && captionElement) tableElement.setAttribute('aria-describedby', captionId);
  }, [captionId, kind, node]);

  return createElement(NodeViewWrapper, {
    as: 'div',
    className: `te-scientific-node-shell te-scientific-${kind}`,
    'data-scientific-caption-ref': captionId,
    'data-scientific-id': id || undefined,
    'data-body-source': sourceBody && !opaqueBody ? '' : undefined,
    'data-invalid-label': invalid ? '' : undefined,
    'data-duplicate-label': duplicate ? '' : undefined,
    'data-pasted-duplicate': pastedDuplicate ? '' : undefined,
    'aria-label': `${label} ${number}${caption ? `: ${caption}` : ''}`,
  }, sourceBody && !opaqueBody && createElement('pre', {
    className: 'te-scientific-source',
    'aria-label': `Preserved ${kind} body source`,
  }, sourceBody),
  invalid && createElement('p', { className: 'te-scientific-diagnostic', role: 'status' }, `Invalid ${kind} label; source is preserved.`),
  duplicate && createElement('p', { className: 'te-scientific-diagnostic', role: 'status' }, `Duplicate ${kind} label ${id}; references are ambiguous.`),
  pastedDuplicate && createElement('p', { className: 'te-scientific-diagnostic', role: 'status' }, `The pasted ${kind} received a new label. External references were not changed.`),
  createElement('span', { className: 'te-scientific-number', 'aria-hidden': true }, `${label} ${number}`),
  createElement(NodeViewContent, {
    as: 'figure',
    className: `te-scientific-content te-scientific-content-${kind}`,
    'aria-label': `${label} ${number}${caption ? `: ${caption}` : ''}`,
  }));
}

function createCaptionNode(): AnyExtension {
  return Node.create({
    name: CAPTION_NODE,
    content: 'inline*',
    defining: true,
    parseHTML() { return [{ tag: 'figcaption[data-te-scientific-caption]' }]; },
    renderHTML() { return ['figcaption', { 'data-te-scientific-caption': '' }, 0]; },
  });
}

function createOpaqueBodyNode(): AnyExtension {
  return Node.create({
    name: OPAQUE_BODY_NODE,
    group: 'block',
    atom: true,
    selectable: true,
    addAttributes() {
      return {
        source: { default: '' },
        requiredPlugin: { default: 'figures' },
      };
    },
    parseHTML() {
      return [{ tag: 'pre[data-te-scientific-source-body]', getAttrs: (element) => ({
        source: (element as HTMLElement).getAttribute('data-source') ?? element.textContent ?? '',
        requiredPlugin: (element as HTMLElement).getAttribute('data-required-plugin') ?? 'figures',
      }) }];
    },
    renderHTML({ node }) {
      return ['pre', {
        'data-te-scientific-source-body': '',
        'data-source': String(node.attrs.source ?? ''),
        'data-required-plugin': String(node.attrs.requiredPlugin ?? 'figures'),
        'aria-label': `Unrendered ${String(node.attrs.requiredPlugin ?? 'figure')} body source`,
      }, String(node.attrs.source ?? '')];
    },
  });
}

function createWrapperNode(kind: ScientificKind, storage: FigureStorage): AnyExtension {
  const name: WrapperNodeName = kind === 'figure' ? FIGURE_NODE : TABLE_NODE;
  const bodyTypes: string[] = [];
  if (kind === 'table' && storage.tableEnabled) bodyTypes.push('table');
  if (kind === 'figure' && storage.imageEnabled) bodyTypes.push('image');
  if (kind === 'figure' && storage.figureBodyEnabled) bodyTypes.push('figureBody');
  bodyTypes.push(OPAQUE_BODY_NODE);
  return Node.create({
    name,
    group: 'block',
    content: `(${bodyTypes.join(' | ')}) ${CAPTION_NODE}`,
    defining: true,
    isolating: true,
    addAttributes() {
      return {
        id: { default: null, parseHTML: (element: HTMLElement) => element.getAttribute('data-scientific-id'), renderHTML: (attributes: Record<string, unknown>) => attributes.id ? { 'data-scientific-id': String(attributes.id) } : {} },
        duplicate: { default: false, parseHTML: (element: HTMLElement) => element.hasAttribute('data-duplicate-label'), renderHTML: (attributes: Record<string, unknown>) => attributes.duplicate ? { 'data-duplicate-label': '' } : {} },
        invalidLabel: { default: false, parseHTML: (element: HTMLElement) => element.hasAttribute('data-invalid-label'), renderHTML: (attributes: Record<string, unknown>) => attributes.invalidLabel ? { 'data-invalid-label': '' } : {} },
        pastedDuplicate: { default: false, parseHTML: (element: HTMLElement) => element.hasAttribute('data-pasted-duplicate'), renderHTML: (attributes: Record<string, unknown>) => attributes.pastedDuplicate ? { 'data-pasted-duplicate': '' } : {} },
        bodySource: { default: '', parseHTML: (element: HTMLElement) => element.getAttribute('data-body-source') ?? '', renderHTML: (attributes: Record<string, unknown>) => attributes.bodySource ? { 'data-body-source': String(attributes.bodySource) } : {} },
        originalSource: { default: '', parseHTML: (element: HTMLElement) => element.getAttribute('data-original-source') ?? '', renderHTML: (attributes: Record<string, unknown>) => attributes.originalSource ? { 'data-original-source': String(attributes.originalSource) } : {} },
      };
    },
    parseHTML() {
      return [{ tag: `figure[data-te-scientific-${kind}]` }];
    },
    renderHTML({ node, HTMLAttributes }) {
      return ['figure', {
        ...HTMLAttributes,
        [`data-te-scientific-${kind}`]: '',
        'data-scientific-id': node.attrs.id ? String(node.attrs.id) : undefined,
        'data-duplicate-label': node.attrs.duplicate ? '' : undefined,
        'data-invalid-label': node.attrs.invalidLabel ? '' : undefined,
        'data-pasted-duplicate': node.attrs.pastedDuplicate ? '' : undefined,
      }, 0];
    },
    addNodeView() {
      return ReactNodeViewRenderer((props) => createElement(ScientificWrapperView, { ...props, kind }));
    },
    addStorage() { return storage; },
  });
}

function captionPluginExtension(): AnyExtension {
  return Extension.create({
    name: 'scientificFigureIdRepair',
    addProseMirrorPlugins() {
      return [new Plugin({
        appendTransaction(transactions, oldState, newState) {
          if (!transactions.some((transaction) => transaction.docChanged)) return null;
          const previous = new Map<string, Set<number>>();
          for (const kind of ['figure', 'table'] as const) {
            const name = kind === 'figure' ? FIGURE_NODE : TABLE_NODE;
            const mappedPositions = new Set<number>();
            oldState.doc.descendants((node, start) => {
              if (node.type.name !== name || typeof node.attrs.id !== 'string' || !node.attrs.id) return;
              let position = start;
              let deleted = false;
              for (const transaction of transactions) {
                const result = transaction.mapping.mapResult(position, 1);
                if (result.deleted) { deleted = true; break; }
                position = result.pos;
              }
              const mapped = !deleted ? newState.doc.nodeAt(position) : null;
              if (mapped?.type.name === name && mapped.attrs.id === node.attrs.id) mappedPositions.add(position);
            });
            previous.set(kind, mappedPositions);
          }

          const repairs: Array<{ position: number; kind: ScientificKind; id: string }> = [];
          for (const kind of ['figure', 'table'] as const) {
            const name = kind === 'figure' ? FIGURE_NODE : TABLE_NODE;
            const groups = new Map<string, Array<{ position: number; existing: boolean }>>();
            const priorPositions = previous.get(kind) ?? new Set<number>();
            newState.doc.descendants((node, position) => {
              if (node.type.name !== name || typeof node.attrs.id !== 'string' || !ID_PATTERN.test(node.attrs.id)) return;
              const entries = groups.get(node.attrs.id) ?? [];
              entries.push({ position, existing: priorPositions.has(position) });
              groups.set(node.attrs.id, entries);
            });
            const used = new Set(groups.keys());
            for (const [, entries] of groups) {
              if (entries.length < 2) continue;
              let preserved = entries.some((entry) => entry.existing);
              for (const entry of entries) {
                if (entry.existing || (!preserved && entries[0] === entry)) { preserved = true; continue; }
                let sequence = 1;
                const prefix = kind === 'figure' ? 'fig' : 'tbl';
                let replacement = `${prefix}-${sequence}`;
                while (used.has(replacement)) replacement = `${prefix}-${++sequence}`;
                used.add(replacement);
                repairs.push({ position: entry.position, kind, id: replacement });
              }
            }
          }
          if (!repairs.length) return null;
          const transaction = newState.tr;
          for (const repair of repairs) {
            const node = transaction.doc.nodeAt(repair.position);
            if (!node) continue;
            transaction.setNodeMarkup(repair.position, undefined, { ...node.attrs, id: repair.id, pastedDuplicate: true, duplicate: false });
          }
          return transaction.docChanged ? transaction : null;
        },
      })];
    },
  });
}

function nodeAtSelection(editor: TiptapEditor): { node: ProseMirrorNode; position: number } | null {
  const selection = editor.state.selection;
  if (selection instanceof NodeSelection) return { node: selection.node, position: selection.from };
  for (let depth = selection.$from.depth; depth > 0; depth -= 1) {
    const node = selection.$from.node(depth);
    if (node.type.name === 'table' || node.type.name === 'image' || isFigureBodyNode(node)) {
      return { node, position: selection.$from.before(depth) };
    }
  }
  return null;
}

function isFigureBodyNode(node: ProseMirrorNode): boolean {
  return node.type.spec.group?.split(/\s+/).includes('figureBody') ?? false;
}

function wrapperAtSelection(editor: TiptapEditor): { node: ProseMirrorNode; position: number; kind: ScientificKind } | null {
  const selection = editor.state.selection;
  if (selection instanceof NodeSelection && (selection.node.type.name === FIGURE_NODE || selection.node.type.name === TABLE_NODE)) {
    return { node: selection.node, position: selection.from, kind: selection.node.type.name === FIGURE_NODE ? 'figure' : 'table' };
  }
  for (let depth = selection.$from.depth; depth > 0; depth -= 1) {
    const node = selection.$from.node(depth);
    if (node.type.name === FIGURE_NODE || node.type.name === TABLE_NODE) {
      return { node, position: selection.$from.before(depth), kind: node.type.name === FIGURE_NODE ? 'figure' : 'table' };
    }
  }
  return null;
}

function createUniqueId(editor: TiptapEditor, kind: ScientificKind): string {
  const name = kind === 'figure' ? FIGURE_NODE : TABLE_NODE;
  const used = new Set<string>();
  editor.state.doc.descendants((node) => { if (node.type.name === name && typeof node.attrs.id === 'string') used.add(node.attrs.id); });
  const prefix = kind === 'figure' ? 'fig' : 'tbl';
  let sequence = 1;
  while (used.has(`${prefix}-${sequence}`)) sequence += 1;
  return `${prefix}-${sequence}`;
}

function canWrapSelection(editor: TiptapEditor, kind: ScientificKind): boolean {
  if (!editor.isEditable || editor.isDestroyed || wrapperAtSelection(editor)) return false;
  const selected = nodeAtSelection(editor);
  if (!selected) return false;
  const storage = getStorage(editor);
  if (kind === 'table') return storage?.tableEnabled === true && selected.node.type.name === 'table';
  return (storage?.imageEnabled === true && selected.node.type.name === 'image')
    || (storage?.figureBodyEnabled === true && isFigureBodyNode(selected.node));
}

/** Wraps the selected core image in an editable figure caption without replacing its node. */
export function addFigureCaption(editor: TiptapEditor): boolean {
  return wrapSelectedBody(editor, 'figure');
}

/** Wraps the selected TableKit table in an editable scientific caption. */
export function addTableCaption(editor: TiptapEditor): boolean {
  return wrapSelectedBody(editor, 'table');
}

function wrapSelectedBody(editor: TiptapEditor, kind: ScientificKind): boolean {
  if (!canWrapSelection(editor, kind)) return false;
  const selected = nodeAtSelection(editor);
  const wrapperName = kind === 'figure' ? FIGURE_NODE : TABLE_NODE;
  const wrapperType = editor.schema.nodes[wrapperName];
  const captionType = editor.schema.nodes[CAPTION_NODE];
  if (!selected || !wrapperType || !captionType) return false;
  let wrapper;
  try {
    wrapper = wrapperType.createChecked({ id: createUniqueId(editor, kind) }, [selected.node, captionType.create()]);
  } catch { return false; }
  const transaction = editor.state.tr.replaceWith(selected.position, selected.position + selected.node.nodeSize, wrapper);
  const captionPosition = selected.position + 1 + selected.node.nodeSize;
  transaction.setSelection(TextSelection.create(transaction.doc, Math.min(captionPosition + 1, transaction.doc.content.size - 1)));
  editor.view.dispatch(transaction.scrollIntoView());
  return true;
}

/** Removes a scientific wrapper while keeping the image/table node and its attributes intact. */
export function removeScientificCaption(editor: TiptapEditor): boolean {
  if (!editor.isEditable || editor.isDestroyed) return false;
  const wrapper = wrapperAtSelection(editor);
  if (!wrapper || wrapper.node.childCount < 2) return false;
  const body = wrapper.node.child(0);
  const transaction = editor.state.tr.replaceWith(wrapper.position, wrapper.position + wrapper.node.nodeSize, body);
  editor.view.dispatch(transaction.scrollIntoView());
  return true;
}

function wrapperExtension(kind: ScientificKind, storage: FigureStorage): AnyExtension {
  return createWrapperNode(kind, storage);
}

function createTargetProvider(kind: ScientificKind) {
  return {
    id: kind,
    getTargets: (editor: TiptapEditor) => wrapperTargets(editor, kind, true),
  };
}

/** Creates the opt-in figure/table wrappers and their synchronous Markdown codecs. */
export function figuresPlugin(options: FiguresPluginOptions = {}): EditorPlugin {
  const labels = { figure: options.labels?.figure ?? 'Figure', table: options.labels?.table ?? 'Table' };
  return {
    apiVersion: 1,
    id: PLUGIN_ID,
    extensions(context) {
      const storage: FigureStorage = {
        figureLabel: labels.figure,
        tableLabel: labels.table,
        imageEnabled: context.config.features.image !== false,
        tableEnabled: context.config.features.table !== false,
        figureBodyEnabled: context.capabilities.has('figureBody'),
      };
      return [
        createCaptionNode(),
        createOpaqueBodyNode(),
        wrapperExtension('figure', storage),
        wrapperExtension('table', storage),
        captionPluginExtension(),
      ];
    },
    markdown(registry, context) {
      const runtime: FigureRuntime = {
        capabilities: context.capabilities,
        imageEnabled: context.config.features.image !== false,
        tableEnabled: context.config.features.table !== false,
      };
      registry.registerBlock(tokenCodec('figure', runtime));
      registry.registerBlock(tokenCodec('table', runtime));
    },
    targetProviders: [createTargetProvider('figure'), createTargetProvider('table')],
    toolbarItems: () => [
      { id: 'add-figure-caption', label: 'Add figure caption', run: addFigureCaption, isEnabled: (editor) => canWrapSelection(editor, 'figure') },
      { id: 'remove-figure-caption', label: 'Remove figure caption', run: removeScientificCaption, isEnabled: (editor) => wrapperAtSelection(editor)?.kind === 'figure' && editor.isEditable },
      { id: 'add-table-caption', label: 'Add table caption', run: addTableCaption, isEnabled: (editor) => canWrapSelection(editor, 'table') },
      { id: 'remove-table-caption', label: 'Remove table caption', run: removeScientificCaption, isEnabled: (editor) => wrapperAtSelection(editor)?.kind === 'table' && editor.isEditable },
    ],
    styles: ['/plugins/figures/style'],
  };
}

export function getScientificNumber(editor: TiptapEditor, kind: ScientificKind, position: number): number {
  return countNodeKind(editor, kind, position);
}

export function getScientificTargets(editor: TiptapEditor, kind: ScientificKind): readonly PluginTarget[] {
  return wrapperTargets(editor, kind);
}

