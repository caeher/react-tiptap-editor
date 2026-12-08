/* eslint-disable react-refresh/only-export-components */
import { Extension, Node as TiptapNode, type AnyExtension, type Editor as TiptapEditor } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { BookOpen } from 'lucide-react';
import { createElement, useCallback, useMemo, useSyncExternalStore, type KeyboardEvent, type MouseEvent } from 'react';
import type { EditorPlugin, PluginContext, PluginMarkdownCodec, MarkdownToken } from './types';
import { crossReferenceTargetDomId, getPluginDomNamespace } from './target-anchors';
import { collectSectionHeadings } from './section-index';

export const PLUGIN_ID = 'toc' as const;
const NODE_NAME = 'scientificTableOfContents';

export interface TableOfContentsOptions {
  readonly minLevel: number;
  readonly maxLevel: number;
  readonly title: string;
}

export const DEFAULT_TABLE_OF_CONTENTS_OPTIONS: TableOfContentsOptions = Object.freeze({
  minLevel: 1,
  maxLevel: 4,
  title: 'Contenido',
});

/** Maximum title length accepted in the JSON options fence. */
export const MAX_TABLE_OF_CONTENTS_TITLE_LENGTH = 200;

export interface TableOfContentsEntry {
  readonly title: string;
  readonly level: number;
  readonly position: number;
  readonly anchorId: string;
  readonly targetId?: string;
  readonly depth: number;
}

export interface TableOfContentsTreeEntry {
  readonly entry: TableOfContentsEntry;
  readonly children: readonly TableOfContentsTreeEntry[];
}

export interface TableOfContentsSnapshot {
  readonly title: string;
  readonly entries: readonly TableOfContentsEntry[];
  readonly items: readonly TableOfContentsTreeEntry[];
  readonly message?: string;
}

interface TocCodecValue {
  readonly options?: TableOfContentsOptions;
  readonly diagnostic?: string;
  readonly source: string;
}

interface TocNodeAttrs extends TableOfContentsOptions {
  readonly source?: string;
  readonly diagnostic?: string | null;
}

interface HeadingRecord {
  readonly title: string;
  readonly level: number;
  readonly position: number;
  readonly anchorId: string;
  readonly targetId?: string;
}

interface MutableTreeEntry {
  entry: TableOfContentsEntry;
  children: MutableTreeEntry[];
}

const EMPTY_SNAPSHOT: TableOfContentsSnapshot = Object.freeze({
  title: DEFAULT_TABLE_OF_CONTENTS_OPTIONS.title,
  entries: Object.freeze([]),
  items: Object.freeze([]),
});

function stringAttr(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function slugForTitle(title: string): string {
  const slug = title.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'section';
}

function collectHeadings(doc: ProseMirrorNode, namespace: string): HeadingRecord[] {
  const sourceHeadings = collectSectionHeadings(doc);
  const labelCounts = new Map<string, number>();
  for (const heading of sourceHeadings) {
    if (heading.targetId) labelCounts.set(heading.targetId, (labelCounts.get(heading.targetId) ?? 0) + 1);
  }

  const slugCounts = new Map<string, number>();
  return sourceHeadings.map((heading) => {
    const targetId = heading.targetId && labelCounts.get(heading.targetId) === 1 ? heading.targetId : undefined;
    if (targetId) return {
      title: heading.title,
      level: heading.level,
      position: heading.position,
      anchorId: crossReferenceTargetDomId(namespace, targetId),
      targetId,
    };
    const slug = slugForTitle(heading.title);
    const count = (slugCounts.get(slug) ?? 0) + 1;
    slugCounts.set(slug, count);
    return {
      title: heading.title,
      level: heading.level,
      position: heading.position,
      anchorId: `te-toc-${namespace}-${slug}${count > 1 ? `-${count}` : ''}`,
    };
  });
}

function makeTree(entries: readonly HeadingRecord[]): TableOfContentsTreeEntry[] {
  const roots: MutableTreeEntry[] = [];
  const stack: MutableTreeEntry[] = [];
  for (const heading of entries) {
    while (stack.length && stack[stack.length - 1].entry.level >= heading.level) stack.pop();
    const entry: TableOfContentsEntry = Object.freeze({
      title: heading.title,
      level: heading.level,
      position: heading.position,
      anchorId: heading.anchorId,
      ...(heading.targetId ? { targetId: heading.targetId } : {}),
      depth: stack.length,
    });
    const item: MutableTreeEntry = { entry, children: [] };
    if (stack.length) stack[stack.length - 1].children.push(item);
    else roots.push(item);
    stack.push(item);
  }
  const freeze = (items: readonly MutableTreeEntry[]): TableOfContentsTreeEntry[] => items.map((item) => Object.freeze({
    entry: item.entry,
    children: Object.freeze(freeze(item.children)),
  }));
  return freeze(roots);
}

/** Builds the same derived section snapshot used by editor, preview, and navigation. */
export function buildTableOfContentsSnapshot(
  doc: ProseMirrorNode,
  options: TableOfContentsOptions = DEFAULT_TABLE_OF_CONTENTS_OPTIONS,
  namespace = 'snapshot',
  headingsEnabled = true,
): TableOfContentsSnapshot {
  if (!headingsEnabled) return Object.freeze({
    title: options.title,
    entries: Object.freeze([]),
    items: Object.freeze([]),
    message: 'Headings are disabled. Enable config.features.headings to populate this table of contents.',
  });

  const all = collectHeadings(doc, namespace);
  const selected = all.filter((heading) => heading.level >= options.minLevel && heading.level <= options.maxLevel);
  const depthStack: number[] = [];
  const entries = selected.map((heading) => {
    while (depthStack.length && depthStack[depthStack.length - 1] >= heading.level) depthStack.pop();
    const depth = depthStack.length;
    depthStack.push(heading.level);
    return Object.freeze({
      title: heading.title,
      level: heading.level,
      position: heading.position,
      anchorId: heading.anchorId,
      ...(heading.targetId ? { targetId: heading.targetId } : {}),
      depth,
    });
  });
  return Object.freeze({
    title: options.title,
    entries: Object.freeze(entries),
    items: Object.freeze(makeTree(selected)),
    ...(entries.length ? {} : { message: 'No non-empty H1–H4 headings match this table of contents range.' }),
  });
}

function decodeOptions(body: string): { options?: TableOfContentsOptions; diagnostic?: string } {
  if (!body.trim()) return { options: DEFAULT_TABLE_OF_CONTENTS_OPTIONS };
  let value: unknown;
  try { value = JSON.parse(body); }
  catch (error) {
    return { diagnostic: `Options must be valid JSON${error instanceof Error ? `: ${error.message}` : '.'}` };
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { diagnostic: 'Options must be a JSON object.' };
  const record = value as Record<string, unknown>;
  const unknownKeys = Object.keys(record).filter((key) => !['minLevel', 'maxLevel', 'title'].includes(key));
  if (unknownKeys.length) return { diagnostic: `Unknown option${unknownKeys.length > 1 ? 's' : ''}: ${unknownKeys.join(', ')}.` };
  const minLevel = record.minLevel === undefined ? 1 : record.minLevel;
  const maxLevel = record.maxLevel === undefined ? 4 : record.maxLevel;
  const title = record.title === undefined ? DEFAULT_TABLE_OF_CONTENTS_OPTIONS.title : record.title;
  if (!Number.isInteger(minLevel) || Number(minLevel) < 1 || Number(minLevel) > 4) {
    return { diagnostic: 'minLevel must be an integer from 1 to 4.' };
  }
  if (!Number.isInteger(maxLevel) || Number(maxLevel) < 1 || Number(maxLevel) > 4) {
    return { diagnostic: 'maxLevel must be an integer from 1 to 4.' };
  }
  if (Number(minLevel) > Number(maxLevel)) return { diagnostic: 'minLevel must be less than or equal to maxLevel.' };
  if (typeof title !== 'string' || !title.trim()) return { diagnostic: 'title must be a non-empty string.' };
  if (Array.from(title).length > MAX_TABLE_OF_CONTENTS_TITLE_LENGTH) {
    return { diagnostic: `title must be at most ${MAX_TABLE_OF_CONTENTS_TITLE_LENGTH} characters.` };
  }
  return { options: Object.freeze({ minLevel: Number(minLevel), maxLevel: Number(maxLevel), title }) };
}

function readTocFence(source: string, offset: number): { source: string; body: string } | null {
  const opening = /^ {0,3}(`{3,}|~{3,})[ \t]*toc[ \t]*(?:\r?\n|$)/i.exec(source.slice(offset));
  if (!opening) return null;
  const marker = opening[1][0];
  const openingEnd = offset + opening[0].length;
  let cursor = openingEnd;
  while (cursor < source.length) {
    const lineEnd = source.indexOf('\n', cursor);
    const next = lineEnd < 0 ? source.length : lineEnd + 1;
    const line = source.slice(cursor, lineEnd < 0 ? source.length : lineEnd).replace(/\r$/, '');
    const closing = /^ {0,3}(`+|~+)[ \t]*$/.exec(line);
    if (closing && closing[1][0] === marker && closing[1].length >= opening[1].length) {
      return { source: source.slice(offset, next), body: source.slice(openingEnd, cursor).replace(/\r?\n$/, '') };
    }
    cursor = next;
  }
  return null;
}

function createTableOfContentsCodec(): PluginMarkdownCodec {
  return {
    name: NODE_NAME,
    priority: 120,
    tokenize(source: string, context): MarkdownToken | null {
      if (context.mode !== 'block') return null;
      const fence = readTocFence(source, context.offset);
      if (!fence) return null;
      return {
        source: fence.source,
        start: context.offset,
        end: context.offset + fence.source.length,
        value: { ...decodeOptions(fence.body), source: fence.source } satisfies TocCodecValue,
      };
    },
    parse(token) {
      const value = token.value as TocCodecValue;
      return {
        type: NODE_NAME,
        attrs: {
          ...(value.options ?? DEFAULT_TABLE_OF_CONTENTS_OPTIONS),
          source: value.diagnostic ? value.source : '',
          diagnostic: value.diagnostic ?? null,
        },
      };
    },
    serialize(node) {
      const attrs = node.attrs as TocNodeAttrs | undefined;
      if (attrs?.diagnostic && attrs.source) return attrs.source;
      const options = {
        minLevel: Number(attrs?.minLevel) || 1,
        maxLevel: Number(attrs?.maxLevel) || 4,
        title: stringAttr(attrs?.title) || DEFAULT_TABLE_OF_CONTENTS_OPTIONS.title,
      };
      if (options.minLevel === 1 && options.maxLevel === 4 && options.title === DEFAULT_TABLE_OF_CONTENTS_OPTIONS.title) {
        return '```toc\n```';
      }
      return `\`\`\`toc\n${JSON.stringify(options)}\n\`\`\``;
    },
  };
}

class TocSnapshotStore {
  private readonly listeners = new Set<() => void>();
  private listening = false;
  private documentSnapshot: ProseMirrorNode | null = null;
  private readonly snapshots = new Map<string, TableOfContentsSnapshot>();

  constructor(private readonly editor: TiptapEditor, private readonly namespace: string, private readonly headingsEnabled: boolean) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    if (this.editor.isDestroyed) return () => {};
    this.listeners.add(listener);
    if (!this.listening) {
      this.editor.on('transaction', this.onTransaction);
      this.editor.on('destroy', this.onDestroy);
      this.listening = true;
    }
    return () => {
      this.listeners.delete(listener);
      if (!this.listeners.size) this.detach();
    };
  };

  getSnapshot(options: TableOfContentsOptions): TableOfContentsSnapshot {
    if (this.editor.isDestroyed) return EMPTY_SNAPSHOT;
    const doc = this.editor.state.doc;
    if (doc !== this.documentSnapshot) {
      this.documentSnapshot = doc;
      this.snapshots.clear();
    }
    const key = `${options.minLevel}:${options.maxLevel}:${options.title}:${this.headingsEnabled}`;
    let snapshot = this.snapshots.get(key);
    if (!snapshot) {
      snapshot = buildTableOfContentsSnapshot(doc, options, this.namespace, this.headingsEnabled);
      this.snapshots.set(key, snapshot);
    }
    return snapshot;
  }

  private readonly onTransaction = ({ transaction }: { transaction: { docChanged: boolean } }) => {
    if (!transaction.docChanged) return;
    this.documentSnapshot = null;
    this.snapshots.clear();
    for (const listener of this.listeners) listener();
  };

  private readonly onDestroy = () => {
    this.listeners.clear();
    this.detach();
  };

  private detach() {
    if (!this.listening) return;
    this.editor.off('transaction', this.onTransaction);
    this.editor.off('destroy', this.onDestroy);
    this.listening = false;
  }
}

const stores = new WeakMap<TiptapEditor, WeakMap<PluginContext, TocSnapshotStore>>();

function snapshotStore(editor: TiptapEditor, context: PluginContext, namespace: string): TocSnapshotStore {
  let byContext = stores.get(editor);
  if (!byContext) { byContext = new WeakMap(); stores.set(editor, byContext); }
  let store = byContext.get(context);
  if (!store) {
    store = new TocSnapshotStore(editor, namespace, context.config.features.headings !== false);
    byContext.set(context, store);
  }
  return store;
}

function createTocAnchorExtension(namespace: string, headingsEnabled: boolean): AnyExtension {
  const key = new PluginKey<DecorationSet>(`scientificTocAnchors-${namespace}`);
  return Extension.create({
    name: 'scientificTocAnchorRuntime',
    addProseMirrorPlugins() {
      return [new Plugin<DecorationSet>({
        key,
        state: {
          init: (_config, state) => anchorDecorations(state.doc, namespace, headingsEnabled),
          apply(transaction, previous, _oldState, newState) {
            return transaction.docChanged ? anchorDecorations(newState.doc, namespace, headingsEnabled) : previous;
          },
        },
        props: {
          decorations(state) { return key.getState(state) ?? DecorationSet.empty; },
        },
      })];
    },
  });
}

function anchorDecorations(doc: ProseMirrorNode, namespace: string, headingsEnabled: boolean): DecorationSet {
  if (!headingsEnabled) return DecorationSet.empty;
  const headings = collectHeadings(doc, namespace);
  const decorations = headings.filter((heading) => !heading.targetId).map((heading) => {
    const node = doc.nodeAt(heading.position);
    if (!node) return null;
    return Decoration.node(heading.position, heading.position + node.nodeSize, {
      id: heading.anchorId,
      tabindex: '-1',
      'data-te-toc-target': '',
    });
  }).filter((decoration): decoration is Decoration => decoration !== null);
  return DecorationSet.create(doc, decorations);
}

function TocList(props: {
  readonly items: readonly TableOfContentsTreeEntry[];
  readonly onNavigate: (event: MouseEvent<HTMLAnchorElement>, entry: TableOfContentsEntry) => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLAnchorElement>, entry: TableOfContentsEntry) => void;
}) {
  return <ol>{props.items.map(({ entry, children }) => (
    <li key={`${entry.anchorId}-${entry.position}`} data-level={entry.level}>
      <a
        href={`#${entry.anchorId}`}
        onClick={(event) => props.onNavigate(event, entry)}
        onKeyDown={(event) => props.onKeyDown(event, entry)}
      >{entry.title}</a>
      {children.length > 0 && <TocList items={children} onNavigate={props.onNavigate} onKeyDown={props.onKeyDown} />}
    </li>
  ))}</ol>;
}

function TableOfContentsView(props: NodeViewProps & { readonly context: PluginContext; readonly namespace: string }) {
  const { editor, node, context, namespace } = props;
  const attrs = node.attrs as TocNodeAttrs;
  const options = useMemo<TableOfContentsOptions>(() => ({
    minLevel: Number(attrs.minLevel) || 1,
    maxLevel: Number(attrs.maxLevel) || 4,
    title: stringAttr(attrs.title) || DEFAULT_TABLE_OF_CONTENTS_OPTIONS.title,
  }), [attrs.minLevel, attrs.maxLevel, attrs.title]);
  const store = useMemo(() => snapshotStore(editor, context, namespace), [editor, context, namespace]);
  const subscribe = useCallback((listener: () => void) => store.subscribe(listener), [store]);
  const getSnapshot = useCallback(() => store.getSnapshot(options), [store, options]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const navigate = useCallback((event: MouseEvent<HTMLAnchorElement> | KeyboardEvent<HTMLAnchorElement>, entry: TableOfContentsEntry) => {
    event.preventDefault();
    if (editor.isDestroyed) return;
    const ownerDocument = editor.view.dom.ownerDocument;
    const target = ownerDocument.getElementById(entry.anchorId);
    if (!target) return;
    if (editor.isEditable) {
      const position = Math.min(entry.position + 1, editor.state.doc.content.size);
      const selection = TextSelection.near(editor.state.doc.resolve(position), 1);
      editor.view.dispatch(editor.state.tr.setSelection(selection).setMeta('addToHistory', false));
    }
    const reducedMotion = ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    target.scrollIntoView?.({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    (target as HTMLElement).focus?.({ preventScroll: true });
  }, [editor]);

  const onKeyDown = useCallback((event: KeyboardEvent<HTMLAnchorElement>, entry: TableOfContentsEntry) => {
    if (event.key !== 'Enter') return;
    navigate(event, entry);
  }, [navigate]);

  const diagnostic = stringAttr(attrs.diagnostic);
  if (diagnostic) {
    return (
      <NodeViewWrapper as="section" className="te-table-of-contents te-table-of-contents--invalid" data-te-table-of-contents="invalid">
        <p role="status" className="te-table-of-contents__diagnostic">Invalid table of contents options: {diagnostic}</p>
        <pre><code>{stringAttr(attrs.source)}</code></pre>
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper as="section" className="te-table-of-contents" data-te-table-of-contents="">
      <nav aria-label={snapshot.title}>
        <h2 className="te-table-of-contents__title">{snapshot.title}</h2>
        {snapshot.entries.length > 0
          ? <TocList items={snapshot.items} onNavigate={navigate} onKeyDown={onKeyDown} />
          : <p role="status" className="te-table-of-contents__empty">{snapshot.message}</p>}
      </nav>
    </NodeViewWrapper>
  );
}

function createTableOfContentsNode(context: PluginContext, namespace: string): AnyExtension {
  return TiptapNode.create({
    name: NODE_NAME,
    group: 'block',
    atom: true,
    isolating: true,
    selectable: true,
    addAttributes() {
      return {
        minLevel: { default: 1, parseHTML: (element: HTMLElement) => Number(element.getAttribute('data-min-level')) || 1 },
        maxLevel: { default: 4, parseHTML: (element: HTMLElement) => Number(element.getAttribute('data-max-level')) || 4 },
        title: { default: DEFAULT_TABLE_OF_CONTENTS_OPTIONS.title, parseHTML: (element: HTMLElement) => element.getAttribute('data-title') || DEFAULT_TABLE_OF_CONTENTS_OPTIONS.title },
        source: { default: '', parseHTML: (element: HTMLElement) => element.getAttribute('data-source') ?? '' },
        diagnostic: { default: null, parseHTML: (element: HTMLElement) => element.getAttribute('data-diagnostic') },
      };
    },
    parseHTML() { return [{ tag: 'section[data-te-table-of-contents]' }]; },
    renderHTML({ node, HTMLAttributes }) {
      const attrs = node.attrs as TocNodeAttrs;
      return ['section', {
        ...HTMLAttributes,
        'data-te-table-of-contents': '',
        'data-min-level': attrs.minLevel,
        'data-max-level': attrs.maxLevel,
        'data-title': attrs.title,
        ...(attrs.source ? { 'data-source': attrs.source } : {}),
        ...(attrs.diagnostic ? { 'data-diagnostic': attrs.diagnostic } : {}),
      }, attrs.source || attrs.title];
    },
    addNodeView() {
      return ReactNodeViewRenderer((props) => <TableOfContentsView {...props} context={context} namespace={namespace} />);
    },
  });
}

function createTocNodeJson(options: TableOfContentsOptions = DEFAULT_TABLE_OF_CONTENTS_OPTIONS) {
  return { type: NODE_NAME, attrs: options };
}

/** Creates the opt-in document table of contents. It has no renderer dependency. */
export function tocPlugin(): EditorPlugin {
  const codec = createTableOfContentsCodec();
  return {
    apiVersion: 1,
    id: PLUGIN_ID,
    requires: ['cross-references'],
    extensions(context) {
      const namespace = getPluginDomNamespace(context);
      return [
        createTableOfContentsNode(context, namespace),
        createTocAnchorExtension(namespace, context.config.features.headings !== false),
      ];
    },
    markdown(registry) { registry.registerBlock(codec); },
    slashItems: () => [{
      id: 'insert',
      title: 'Table of contents',
      keywords: ['toc', 'contents', 'navigation', 'headings'],
      run: ({ editor, range, transaction }) => {
        if (!editor.isEditable || editor.isDestroyed) return false;
        const node = editor.schema.nodes[NODE_NAME]?.create(DEFAULT_TABLE_OF_CONTENTS_OPTIONS);
        if (!node) return false;
        transaction.replaceRangeWith(range.from, range.to, node);
      },
    }],
    toolbarItems: () => [{
      id: 'insert',
      label: 'Insert table of contents',
      icon: createElement(BookOpen, { size: 18, 'aria-hidden': true }),
      run(editor) {
        if (!editor.isEditable || editor.isDestroyed) return;
        editor.chain().focus().insertContent(createTocNodeJson()).run();
      },
      isEnabled: (editor) => editor.isEditable && !editor.isDestroyed,
    }],
    styles: ['/plugins/toc/style'],
  };
}

export type { EditorPlugin } from './types';
