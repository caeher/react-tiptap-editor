/* eslint-disable react-refresh/only-export-components */
import { Extension, Node as TiptapNode, type AnyExtension, type Editor as TiptapEditor, type JSONContent } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { Hash, Link2 } from 'lucide-react';
import { createElement, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { EditorPlugin, MarkdownToken, PluginContext, PluginTarget, ReadonlyPluginTargetRegistry } from './types';

export const PLUGIN_ID = 'cross-references' as const;
const REFERENCE_NODE = 'scientificCrossReference';
const LABEL_ID = /^[A-Za-z0-9_-]+$/;
const LABEL_PREFIX = /^[a-z][a-z0-9-]*:/;
const KNOWN_TARGET_PREFIXES: Readonly<Record<string, string>> = Object.freeze({
  sec: 'section', eq: 'equation', fig: 'figure', tbl: 'table', thm: 'theorem',
});

export interface CrossReferencesPluginOptions {
  /** Locale for localized digits and default labels. */
  readonly locale?: string;
  /** Override the target-kind names displayed by `auto` references. */
  readonly labels?: Partial<Record<'section' | 'equation' | 'figure' | 'table' | 'theorem', string>>;
}

interface CrossReferenceNodeAttrs {
  readonly targetId?: string;
  readonly format?: 'auto' | 'number' | 'title';
}

interface PickerRequest {
  readonly from: number;
  readonly to: number;
}

interface NumberedHeading {
  readonly level: number;
  readonly number: string;
  children: number;
}

interface LabelCandidate {
  readonly prefix: 'sec' | 'eq';
  readonly value: string;
}

let editorDomSequence = 0;

function validTargetId(value: string): boolean {
  const separator = value.indexOf(':');
  return separator > 0
    && LABEL_PREFIX.test(value.slice(0, separator + 1))
    && LABEL_ID.test(value.slice(separator + 1));
}

function targetLabelForNode(node: { type: { name: string }; attrs: Record<string, unknown> }): LabelCandidate | null {
  if (node.type.name === 'heading' && typeof node.attrs.scientificLabel === 'string' && LABEL_ID.test(node.attrs.scientificLabel)) {
    return { prefix: 'sec', value: node.attrs.scientificLabel };
  }
  if (node.type.name === 'scientificMathBlock' && typeof node.attrs.label === 'string') {
    const match = /^eq:([A-Za-z0-9_-]+)$/.exec(node.attrs.label);
    if (match) return { prefix: 'eq', value: match[1] };
  }
  return null;
}

function duplicateLabelGroups(doc: TiptapEditor['state']['doc']): Map<string, number[]> {
  const groups = new Map<string, number[]>();
  doc.descendants((node, position) => {
    const candidate = targetLabelForNode(node as unknown as { type: { name: string }; attrs: Record<string, unknown> });
    if (!candidate) return;
    const key = `${candidate.prefix}:${candidate.value}`;
    const positions = groups.get(key) ?? [];
    positions.push(position);
    groups.set(key, positions);
  });
  return new Map([...groups].filter(([, positions]) => positions.length > 1));
}

function createReferenceDecorations(state: EditorState, registry: ReadonlyPluginTargetRegistry, namespace: string): DecorationSet {
  if (typeof document === 'undefined') return DecorationSet.empty;
  const duplicates = duplicateLabelGroups(state.doc);
  const decorations: Decoration[] = [];
  for (const [targetId, positions] of duplicates) {
    for (const position of positions) {
      const node = state.doc.nodeAt(position);
      if (!node || node.type.name !== 'heading' && node.type.name !== 'scientificMathBlock') continue;
      const message = node.type.name === 'heading' ? 'section' : 'equation';
      decorations.push(Decoration.widget(position + node.nodeSize, () => {
        const diagnostic = document.createElement('span');
        diagnostic.className = 'te-cross-reference-diagnostic';
        diagnostic.setAttribute('role', 'status');
        diagnostic.textContent = `Duplicate ${message} label ${targetId}; references are ambiguous.`;
        return diagnostic;
      }, { key: `cross-reference-duplicate-${targetId}-${position}`, side: 1 }));
    }
  }
  const targets = registry.getAll();
  const counts = new Map<string, number>();
  for (const target of targets) counts.set(target.id, (counts.get(target.id) ?? 0) + 1);
  for (const target of targets) {
    if (counts.get(target.id) !== 1) continue;
    const node = state.doc.nodeAt(target.position);
    if (!node) continue;
    decorations.push(Decoration.node(target.position, target.position + node.nodeSize, {
      id: targetDomId(namespace, target.id),
      'data-te-cross-reference-target': target.id,
    }));
  }
  return DecorationSet.create(state.doc, decorations);
}

function sectionTargets(editor: TiptapEditor): readonly PluginTarget[] {
  const targets: PluginTarget[] = [];
  const active: NumberedHeading[] = [];
  let rootNumber = 0;
  editor.state.doc.descendants((node, position) => {
    if (node.type.name !== 'heading') return;
    const title = node.textContent.trim();
    if (!title) return;
    const level = Number(node.attrs.level) || 1;
    while (active.length && active[active.length - 1].level >= level) active.pop();

    let number: string;
    if (!active.length) number = String(++rootNumber);
    else number = `${active[active.length - 1].number}.${++active[active.length - 1].children}`;
    active.push({ level, number, children: 0 });

    const label = node.attrs.scientificLabel;
    if (typeof label !== 'string' || !LABEL_ID.test(label)) return;
    targets.push({ id: `sec:${label}`, kind: 'section', position, title, number });
  });
  return targets;
}

function selectedHeading(editor: TiptapEditor): { node: NonNullable<ReturnType<typeof editor.state.doc.nodeAt>>; position: number } | null {
  const position = editor.state.selection.from;
  const direct = editor.state.doc.nodeAt(position);
  if (direct?.type.name === 'heading') return { node: direct, position };
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type.name === 'heading') return { node, position: $from.before(depth) };
  }
  return null;
}

function labelSelectedHeading(editor: TiptapEditor): string | null {
  const selected = selectedHeading(editor);
  if (!selected || typeof selected.node.attrs.scientificLabel === 'string') return null;
  const base = selected.node.textContent.trim().normalize('NFKD').replace(/\p{M}/gu, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'section';
  const used = new Set<string>();
  editor.state.doc.descendants((node) => {
    if (node.type.name === 'heading' && typeof node.attrs.scientificLabel === 'string') used.add(node.attrs.scientificLabel);
  });
  let label = base;
  let suffix = 1;
  while (used.has(label)) label = `${base}-${suffix++}`;
  editor.view.dispatch(editor.state.tr.setNodeMarkup(selected.position, undefined, {
    ...selected.node.attrs,
    scientificLabel: label,
  }));
  return label;
}

function createReferenceCodec() {
  return {
    name: REFERENCE_NODE,
    priority: 120,
    tokenize(source: string, context: { offset: number; mode: 'inline' | 'block' }): MarkdownToken | null {
      if (context.mode !== 'inline') return null;
      const match = /^\[@([a-z][a-z0-9-]*:[A-Za-z0-9_-]+)\]/.exec(source.slice(context.offset));
      if (!match || !validTargetId(match[1])) return null;
      const end = context.offset + match[0].length;
      return { source: match[0], start: context.offset, end, value: match[1] };
    },
    parse(token: MarkdownToken): JSONContent {
      return { type: REFERENCE_NODE, attrs: { targetId: String(token.value ?? ''), format: 'auto' } };
    },
    serialize(node: JSONContent): string {
      const attrs = node.attrs as CrossReferenceNodeAttrs | undefined;
      const targetId = String(attrs?.targetId ?? '');
      return validTargetId(targetId) ? `[@${targetId}]` : '';
    },
  };
}

function createEditorNamespace(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  return uuid?.replaceAll('-', '') ?? `editor-${++editorDomSequence}`;
}

function targetDomId(namespace: string, targetId: string): string {
  const encoded = Array.from(targetId, (character) => (character.codePointAt(0) ?? 0).toString(16)).join('-');
  return `te-cross-reference-${namespace}-${encoded}`;
}

function kindLabel(kind: string, options: CrossReferencesPluginOptions): string {
  const type = KNOWN_TARGET_PREFIXES[kind] ?? kind;
  const configured = options.labels?.[type as keyof NonNullable<CrossReferencesPluginOptions['labels']>];
  if (configured) return configured;
  const defaults: Record<string, string> = {
    section: 'Section', equation: 'Equation', figure: 'Figure', table: 'Table', theorem: 'Theorem',
    callout: 'Callout', math: 'Equation',
  };
  return defaults[type] ?? type.replaceAll('-', ' ').replace(/^\w/, (letter) => letter.toUpperCase());
}

function localizedNumber(number: number | string, locale?: string): string {
  if (typeof number === 'number') return new Intl.NumberFormat(locale).format(number);
  if (/^\d+(?:\.\d+)*$/.test(number)) {
    return number.split('.').map((part) => new Intl.NumberFormat(locale).format(Number(part))).join('.');
  }
  return number;
}

function formatTarget(target: PluginTarget, format: CrossReferenceNodeAttrs['format'], options: CrossReferencesPluginOptions): string {
  if (format === 'title') return target.title || target.id;
  if (format === 'number') return target.number === undefined ? target.title || target.id : localizedNumber(target.number, options.locale);
  if (target.number === undefined) return target.title || target.id;
  const label = kindLabel(target.kind, options);
  const number = localizedNumber(target.number, options.locale);
  return target.kind === 'equation' || target.kind === 'math' ? `${label} (${number})` : `${label} ${number}`;
}

function CrossReferenceView(props: NodeViewProps & {
  registry: ReadonlyPluginTargetRegistry;
  namespace: string;
  options: CrossReferencesPluginOptions;
}) {
  const { node, editor, registry, namespace, options } = props;
  const getSnapshot = registry.getAll;
  const targets = useSyncExternalStore(registry.subscribe, getSnapshot, getSnapshot);
  const targetId = String(node.attrs.targetId ?? '');
  const matches = targets.filter((target) => target.id === targetId);
  const target = matches.length === 1 ? matches[0] : undefined;
  const format = node.attrs.format === 'number' || node.attrs.format === 'title' ? node.attrs.format : 'auto';
  const display = target ? formatTarget(target, format, options) : `[@${targetId}]`;
  const status = matches.length > 1 ? `Ambiguous target ${targetId}; ${matches.length} labels use this ID.`
    : matches.length === 0 ? `Unresolved target ${targetId}.` : '';

  const navigate = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    if (!target || editor.isDestroyed) return;
    const element = editor.view.dom.ownerDocument.getElementById(targetDomId(namespace, targetId));
    element?.scrollIntoView?.({ block: 'center' });
    if (!editor.isEditable) return;
    const position = Math.min(target.position + 1, editor.state.doc.content.size);
    const selection = TextSelection.near(editor.state.doc.resolve(position));
    editor.view.dispatch(editor.state.tr.setSelection(selection).scrollIntoView());
    editor.view.focus();
  };

  return (
    <NodeViewWrapper as="span" className="te-cross-reference" data-target-id={targetId} data-status={status ? matches.length > 1 ? 'ambiguous' : 'missing' : 'resolved'}>
      {target ? (
        <a href={`#${targetDomId(namespace, targetId)}`} aria-label={`Cross-reference to ${display}`} onClick={navigate}>
          {display}
        </a>
      ) : <span className="te-cross-reference-source">{display}</span>}
      {status && <span className="te-cross-reference-diagnostic" role="status">{status}</span>}
    </NodeViewWrapper>
  );
}

function createReferenceNode(context: PluginContext, namespace: string, options: CrossReferencesPluginOptions): AnyExtension {
  return TiptapNode.create({
    name: REFERENCE_NODE,
    inline: true,
    group: 'inline',
    atom: true,
    selectable: false,
    addAttributes() {
      return {
        targetId: {
          default: '',
          parseHTML: (element: HTMLElement) => element.getAttribute('data-target-id') ?? '',
          renderHTML: (attributes: Record<string, unknown>) => ({ 'data-target-id': String(attributes.targetId ?? '') }),
        },
        format: {
          default: 'auto',
          parseHTML: (element: HTMLElement) => element.getAttribute('data-format') ?? 'auto',
          renderHTML: (attributes: Record<string, unknown>) => ({ 'data-format': String(attributes.format ?? 'auto') }),
        },
      };
    },
    parseHTML() { return [{ tag: 'span[data-te-cross-reference]' }]; },
    renderHTML({ node, HTMLAttributes }) {
      const attrs = node.attrs as CrossReferenceNodeAttrs;
      return ['span', { ...HTMLAttributes, 'data-te-cross-reference': '', 'data-target-id': attrs.targetId ?? '', 'data-format': attrs.format ?? 'auto' }, `[@${attrs.targetId ?? ''}]`];
    },
    addNodeView() {
      return ReactNodeViewRenderer((props) => <CrossReferenceView {...props} registry={context.targets} namespace={namespace} options={options} />);
    },
    addStorage() {
      return {
        markdown: {
          serialize(state: { write: (value: string) => void }, node: { attrs: CrossReferenceNodeAttrs }) {
            const targetId = String(node.attrs.targetId ?? '');
            state.write(validTargetId(targetId) ? `[@${targetId}]` : '');
          },
        },
      };
    },
  });
}

function repairDuplicateLabels(transactions: readonly Transaction[], oldState: EditorState, newState: EditorState): Transaction | null {
      if (!transactions.some((transaction) => transaction.docChanged)) return null;
      const existing = new Set<string>();
      oldState.doc.descendants((node, start) => {
        const label = targetLabelForNode(node as unknown as { type: { name: string }; attrs: Record<string, unknown> });
        if (!label) return;
        let position = start;
        let deleted = false;
        for (const transaction of transactions) {
          const result = transaction.mapping.mapResult(position, 1);
          if (result.deleted) { deleted = true; break; }
          position = result.pos;
        }
        if (deleted) return;
        const mapped = newState.doc.nodeAt(position);
        const mappedLabel = mapped && targetLabelForNode(mapped as unknown as { type: { name: string }; attrs: Record<string, unknown> });
        if (mappedLabel?.prefix === label.prefix && mappedLabel.value === label.value) existing.add(`${position}:${label.prefix}:${label.value}`);
      });

      const groups = new Map<string, Array<{ position: number; prefix: 'sec' | 'eq'; value: string; existing: boolean }>>();
      newState.doc.descendants((node, position) => {
        const label = targetLabelForNode(node as unknown as { type: { name: string }; attrs: Record<string, unknown> });
        if (!label) return;
        const key = `${label.prefix}:${label.value}`;
        const entries = groups.get(key) ?? [];
        entries.push({ ...label, position, existing: existing.has(`${position}:${label.prefix}:${label.value}`) });
        groups.set(key, entries);
      });

      const usedByPrefix = new Map<string, Set<string>>();
      for (const entries of groups.values()) {
        const used = usedByPrefix.get(entries[0].prefix) ?? new Set<string>();
        for (const entry of entries) used.add(entry.value);
        usedByPrefix.set(entries[0].prefix, used);
      }
      const repairs: Array<{ position: number; node: NonNullable<ReturnType<typeof newState.doc.nodeAt>>; attrs: Record<string, unknown> }> = [];
      // Build repairs after collecting duplicate groups so collisions are deterministic in document order.
      for (const [, entries] of groups) {
        if (entries.length < 2) continue;
        const keep = entries.find((entry) => entry.existing) ?? entries[0];
        for (const entry of entries) {
          if (entry === keep || entry.existing) continue;
          const used = usedByPrefix.get(entry.prefix)!;
          let suffix = 1;
          let value = `${entry.value}-${suffix}`;
          while (used.has(value)) value = `${entry.value}-${++suffix}`;
          used.add(value);
          const node = newState.doc.nodeAt(entry.position);
          if (!node) continue;
          const attr = entry.prefix === 'sec' ? 'scientificLabel' : 'label';
          repairs.push({ position: entry.position, node, attrs: { ...node.attrs, [attr]: entry.prefix === 'eq' ? `eq:${value}` : value } });
        }
      }
      if (!repairs.length) return null;
      const transaction = newState.tr;
      for (const repair of repairs) transaction.setNodeMarkup(repair.position, undefined, repair.attrs);
      return transaction.docChanged ? transaction : null;
}

function createPickerKey(): PluginKey<PickerRequest | null> {
  return new PluginKey<PickerRequest | null>('scientificCrossReferencePicker');
}

function openPicker(editor: TiptapEditor, key: PluginKey<PickerRequest | null>, range: PickerRequest): void {
  if (!editor.isEditable || editor.isDestroyed) return;
  editor.view.dispatch(editor.state.tr.setMeta(key, range));
}

function closePicker(editor: TiptapEditor, key: PluginKey<PickerRequest | null>): void {
  const request = key.getState(editor.state);
  if (!request || editor.isDestroyed) return;
  editor.view.dispatch(editor.state.tr.setMeta(key, null));
  editor.view.focus();
}

function applyReference(
  editor: TiptapEditor,
  key: PluginKey<PickerRequest | null>,
  targetId: string,
): void {
  const request = key.getState(editor.state);
  if (!request || !editor.isEditable || editor.isDestroyed) return;
  const node = editor.schema.nodes[REFERENCE_NODE]?.create({ targetId, format: 'auto' });
  if (!node) return;
  const from = Math.max(0, Math.min(request.from, editor.state.doc.content.size));
  const to = Math.max(from, Math.min(request.to, editor.state.doc.content.size));
  const transaction = editor.state.tr.delete(from, to).insert(from, node);
  transaction.setSelection(TextSelection.near(transaction.doc.resolve(Math.min(from + node.nodeSize, transaction.doc.content.size))));
  transaction.setMeta(key, null);
  editor.view.dispatch(transaction);
  editor.view.focus();
}

function TargetPicker(props: {
  readonly editor: TiptapEditor;
  readonly registry: ReadonlyPluginTargetRegistry;
  readonly namespace: string;
  readonly options: CrossReferencesPluginOptions;
  readonly onClose: () => void;
  readonly onSelect: (targetId: string) => void;
}) {
  const { editor, registry, namespace, options, onClose, onSelect } = props;
  const targets = useSyncExternalStore(registry.subscribe, registry.getAll, registry.getAll);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const titleId = `${namespace}-picker-title`;
  const searchId = `${namespace}-picker-search`;
  const optionsId = `${namespace}-picker-options`;
  const uniqueTargets = targets.filter((target, index) => targets.findIndex((candidate) => candidate.id === target.id) === index
    && targets.filter((candidate) => candidate.id === target.id).length === 1);
  const normalizedQuery = query.trim().toLocaleLowerCase(options.locale);
  const filtered = uniqueTargets.filter((target) => `${target.id} ${target.kind} ${target.title ?? ''}`.toLocaleLowerCase(options.locale).includes(normalizedQuery));

  useEffect(() => { input.current?.focus(); }, []);

  const choose = (index: number) => {
    const target = filtered[index];
    if (target && editor.isEditable && !editor.isDestroyed) onSelect(target.id);
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); onClose(); }
    else if (event.key === 'ArrowDown' && filtered.length) {
      event.preventDefault();
      const next = (active + 1) % filtered.length;
      setActive(next);
      optionRefs.current[next]?.focus();
    } else if (event.key === 'ArrowUp' && filtered.length) {
      event.preventDefault();
      const next = (active - 1 + filtered.length) % filtered.length;
      setActive(next);
      optionRefs.current[next]?.focus();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(active);
    }
  };

  return (
    <div className="te-cross-reference-picker-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="te-cross-reference-picker" role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={onKeyDown}>
        <h2 id={titleId}>Insert cross-reference</h2>
        <label htmlFor={searchId}>Search by type, title, or label</label>
        <input
          ref={input}
          id={searchId}
          type="search"
          value={query}
          onChange={(event) => { setQuery(event.currentTarget.value); setActive(0); }}
          aria-label="Search cross-reference targets"
          aria-controls={optionsId}
          autoComplete="off"
        />
        <div id={optionsId} role="listbox" aria-label="Cross-reference targets">
          {filtered.map((target, index) => (
            <button
              key={`${target.id}-${target.position}`}
              ref={(element) => { optionRefs.current[index] = element; }}
              type="button"
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(index)}
            >
              <span>{formatTarget(target, 'auto', options)}</span>
              <small>{target.kind} · {target.id}{target.title ? ` · ${target.title}` : ''}</small>
            </button>
          ))}
          {!filtered.length && <p role="status">No labeled targets match this search.</p>}
        </div>
        <button type="button" aria-label="Cancel cross-reference" onClick={onClose}>Cancel</button>
      </section>
    </div>
  );
}

function createCrossReferenceRuntime(
  context: PluginContext,
  key: PluginKey<PickerRequest | null>,
  namespace: string,
  options: CrossReferencesPluginOptions,
): AnyExtension {
  return Extension.create({
    name: 'scientificCrossReferenceRuntime',
    addProseMirrorPlugins() {
      const editor = this.editor;
      return [new Plugin<PickerRequest | null>({
        key,
        state: {
          init: (): PickerRequest | null => null,
          apply(transaction, previous) {
            const meta = transaction.getMeta(key) as PickerRequest | null | undefined;
            if (meta !== undefined) return meta;
            if (!previous || !transaction.docChanged) return previous;
            const from = transaction.mapping.mapResult(previous.from, 1);
            const to = transaction.mapping.mapResult(previous.to, -1);
            if (from.deletedAcross || to.deletedAcross || to.pos < from.pos) return null;
            return { from: from.pos, to: to.pos };
          },
        },
        props: {
          decorations(state) { return createReferenceDecorations(state, context.targets, namespace); },
        },
        view(view) {
          let currentView = view;
          let host: HTMLDivElement | null = null;
          let root: Root | null = null;
          let active = true;
          let targetRefreshScheduled = false;
          const render = () => {
            const request = key.getState(currentView.state);
            if (request && currentView.dom.ownerDocument) {
              if (!host) {
                host = currentView.dom.ownerDocument.createElement('div');
                host.dataset.teCrossReferencePickerRoot = namespace;
                currentView.dom.ownerDocument.body.append(host);
                root = createRoot(host);
              }
              root?.render(createElement(TargetPicker, {
                editor,
                registry: context.targets,
                namespace,
                options,
                onClose: () => closePicker(editor, key),
                onSelect: (targetId: string) => applyReference(editor, key, targetId),
              }));
            } else root?.render(null);
          };
          const refreshTargets = () => {
            render();
            if (targetRefreshScheduled) return;
            targetRefreshScheduled = true;
            queueMicrotask(() => {
              targetRefreshScheduled = false;
              if (active && !editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta('crossReferenceTargetsChanged', true));
            });
          };
          const unsubscribe = context.targets.subscribe(refreshTargets);
          render();
          return {
            update(nextView) { currentView = nextView; render(); },
            destroy() {
              active = false;
              unsubscribe();
              queueMicrotask(() => { root?.unmount(); host?.remove(); });
            },
          };
        },
        appendTransaction: repairDuplicateLabels,
      })];
    },
  });
}

/** Adds stable, derived references to section, equation, figure, table and future targets. */
export function crossReferencesPlugin(options: CrossReferencesPluginOptions = {}): EditorPlugin {
  const keys = new WeakMap<PluginContext, PluginKey<PickerRequest | null>>();
  const namespaceByContext = new WeakMap<PluginContext, string>();
  const getKey = (context: PluginContext) => {
    let key = keys.get(context);
    if (!key) { key = createPickerKey(); keys.set(context, key); }
    return key;
  };
  const getNamespace = (context: PluginContext) => {
    let namespace = namespaceByContext.get(context);
    if (!namespace) { namespace = createEditorNamespace(); namespaceByContext.set(context, namespace); }
    return namespace;
  };
  const codec = createReferenceCodec();
  return {
    apiVersion: 1,
    id: PLUGIN_ID,
    extensions(context) {
      const key = getKey(context);
      const namespace = getNamespace(context);
      return [
        createReferenceNode(context, namespace, options),
        createCrossReferenceRuntime(context, key, namespace, options),
      ];
    },
    markdown(registry) { registry.registerInline(codec); },
    targetProviders: [{ id: 'sections', getTargets: sectionTargets }],
    slashItems(context) {
      const key = getKey(context);
      return [{
        id: 'insert-reference',
        title: 'Cross-reference',
        keywords: ['cross-reference', 'reference', 'target', 'label'],
        run: ({ editor, range }) => {
          openPicker(editor, key, range);
          return false;
        },
      }];
    },
    toolbarItems(context) {
      const key = getKey(context);
      return [{
        id: 'insert-reference',
        label: 'Insert cross-reference',
        icon: createElement(Link2, { size: 18, 'aria-hidden': true }),
        run(editor) { openPicker(editor, key, { from: editor.state.selection.from, to: editor.state.selection.to }); },
        isEnabled: (editor) => editor.isEditable && !editor.isDestroyed,
      }, {
        id: 'label-section',
        label: 'Label selected section',
        icon: createElement(Hash, { size: 18, 'aria-hidden': true }),
        run(editor) { labelSelectedHeading(editor); },
        isEnabled(editor) {
          const heading = selectedHeading(editor);
          return editor.isEditable && !editor.isDestroyed && Boolean(heading && typeof heading.node.attrs.scientificLabel !== 'string');
        },
      }];
    },
    styles: ['/plugins/cross-references/style'],
  };
}

export type { EditorPlugin, PluginTarget } from './types';
