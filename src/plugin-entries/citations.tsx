/* eslint-disable react-refresh/only-export-components */
import { Extension, Node, type AnyExtension, type Editor as TiptapEditor } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { Plugin } from '@tiptap/pm/state';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { createElement, useEffect, useState } from 'react';
import type { EditorPlugin, MarkdownToken, PluginMarkdownCodec } from '../plugins/types';
import {
  createCitationLibraryStore,
  createCitationSettingsStore,
  importBibTeX,
  importCSLJSON,
  type CitationLibrarySnapshot,
  type CitationLibraryStore,
  type CitationSettingsInput,
  type CitationSettingsSnapshot,
  type CitationSettingsStore,
} from '../plugins/citations-data';
import {
  formatCitationDocument,
  type CitationCluster,
  type CitationDocumentResult,
  type CitationItem,
  type CitationReference,
  type CitationRuntime,
} from '../plugins/citations-runtime';

export const PLUGIN_ID = 'citations' as const;

export type { CitationCluster, CitationItem, CitationReference } from '../plugins/citations-runtime';
export type { CitationRuntime } from '../plugins/citations-runtime';
export {
  CitationImportError,
  createCitationLibraryStore,
  createCitationSettingsStore,
  getCitationKeys,
  importBibTeX,
  importCSLJSON,
} from '../plugins/citations-data';
export type {
  CitationLibrarySnapshot,
  CitationLibraryStore,
  CitationLocaleOption,
  CitationSettingsInput,
  CitationSettingsSnapshot,
  CitationSettingsStore,
  CitationSourceFormat,
  CitationStyleOption,
} from '../plugins/citations-data';
export { formatCitationDocument } from '../plugins/citations-runtime';

export type CitationSource = 'external' | 'embedded';

export interface CitationPluginOptionsExternal extends CitationSettingsInput {
  readonly source: 'external';
  readonly references: CitationLibraryStore | CitationLibrarySnapshot;
  readonly settings?: CitationSettingsStore;
  readonly onError?: (error: Error) => void;
  readonly loadRuntime?: () => Promise<CitationRuntime>;
}

export interface CitationPluginOptionsEmbedded extends CitationSettingsInput {
  readonly source: 'embedded';
  readonly settings?: CitationSettingsStore;
  readonly onError?: (error: Error) => void;
  readonly loadRuntime?: () => Promise<CitationRuntime>;
}

export type CitationsPluginOptions = CitationPluginOptionsExternal | CitationPluginOptionsEmbedded;
export type CitationPluginOptions = CitationsPluginOptions;

export interface CitationRenderSnapshot {
  readonly status: 'loading' | 'ready' | 'pending' | 'error';
  readonly citations: ReadonlyMap<string, string>;
  readonly missingKeys: ReadonlyMap<string, readonly string[]>;
  readonly bibliography: readonly string[];
  readonly message?: string;
}

export interface CitationStorage {
  getSnapshot(): CitationRenderSnapshot;
  subscribe(listener: () => void): () => void;
  openDialog(options?: CitationDialogOptions): void;
  setDialogOpener(opener: (options?: CitationDialogOptions) => void): void;
  publish(snapshot: CitationRenderSnapshot): void;
}

export interface CitationDialogOptions {
  readonly from: number;
  readonly to: number;
  readonly clusterId?: string;
  readonly items?: readonly CitationItem[];
}

interface MutableCitationItem {
  key: string;
  locator?: string;
  label?: string;
  prefix?: string;
  suffix?: string;
  suppressAuthor?: boolean;
}

const EMPTY_SNAPSHOT: CitationRenderSnapshot = {
  status: 'pending',
  citations: new Map(),
  missingKeys: new Map(),
  bibliography: [],
};

function getStorage(editor: TiptapEditor): CitationStorage {
  return (editor.storage as unknown as Record<string, CitationStorage>).citations;
}

function newClusterId(): string {
  return `citation-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function isEscaped(source: string, offset: number): boolean {
  let backslashes = 0;
  for (let index = offset - 1; index >= 0 && source[index] === '\\'; index -= 1) backslashes += 1;
  return backslashes % 2 === 1;
}

function splitOutsideQuotes(source: string, delimiter: string): string[] | null {
  const parts: string[] = [];
  let start = 0;
  let quoted = false;
  let escaped = false;
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (escaped) { escaped = false; continue; }
    if (character === '\\') { escaped = true; continue; }
    if (character === '"') { quoted = !quoted; continue; }
    if (!quoted && character === delimiter) {
      parts.push(source.slice(start, index).trim());
      start = index + 1;
    }
  }
  if (quoted || escaped) return null;
  parts.push(source.slice(start).trim());
  return parts;
}

function parseQuotedValue(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed.startsWith('"')) return trimmed || null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return typeof parsed === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

function parseCitationItem(source: string): CitationItem | null {
  let remainder = source.trim();
  const suppressAuthor = remainder.startsWith('-@');
  if (suppressAuthor) remainder = remainder.slice(1);
  const keyMatch = /^@([A-Za-z0-9][A-Za-z0-9_.:/-]*)/.exec(remainder);
  if (!keyMatch) return null;
  const key = keyMatch[1];
  if (/^(?:fig|tbl|eq|sec|thm):/i.test(key)) return null;
  remainder = remainder.slice(keyMatch[0].length).trim();
  if (remainder.startsWith(',')) remainder = remainder.slice(1).trim();
  const fields = remainder ? splitOutsideQuotes(remainder, ',') : [];
  if (fields === null) return null;

  const result: { key: string; suppressAuthor?: boolean; locator?: string; label?: string; prefix?: string; suffix?: string } = { key };
  if (suppressAuthor) result.suppressAuthor = true;
  for (const field of fields ?? []) {
    if (!field) return null;
    const localizer = /^(p\.|pp\.)\s+(.+)$/i.exec(field);
    if (localizer) {
      result.label = localizer[1].toLowerCase();
      result.locator = localizer[2].trim();
      continue;
    }
    const assignment = /^(prefix|suffix|locator|label)\s*=\s*(.+)$/i.exec(field);
    if (!assignment) return null;
    const value = parseQuotedValue(assignment[2]);
    if (value === null) return null;
    const name = assignment[1].toLowerCase() as 'prefix' | 'suffix' | 'locator' | 'label';
    result[name] = value;
  }
  return result;
}

export function parseCitationCluster(source: string): readonly CitationItem[] | null {
  if (!source.startsWith('[') || !source.endsWith(']')) return null;
  const body = source.slice(1, -1);
  const items = splitOutsideQuotes(body, ';');
  if (!items?.length) return null;
  const parsed = items.map(parseCitationItem);
  return parsed.every((item): item is CitationItem => item !== null) ? parsed : null;
}

function tokenizeCitation(source: string, offset: number): MarkdownToken | null {
  if (source[offset] !== '[' || source[offset + 1] !== '@' && source.slice(offset + 1, offset + 3) !== '-@' || isEscaped(source, offset)) return null;
  if (/^\[@[a-z][a-z0-9-]*:[A-Za-z0-9_-]+\]/.test(source.slice(offset))) return null;
  let quoted = false;
  let escaped = false;
  for (let cursor = offset + 1; cursor < source.length; cursor += 1) {
    const character = source[cursor];
    if (character === '\n' || character === '\r') return null;
    if (escaped) { escaped = false; continue; }
    if (character === '\\') { escaped = true; continue; }
    if (character === '"') { quoted = !quoted; continue; }
    if (character !== ']' || quoted) continue;
    const end = cursor + 1;
    const raw = source.slice(offset, end);
    const items = parseCitationCluster(raw);
    return items ? { source: raw, start: offset, end, value: { items } } : null;
  }
  return null;
}

function serializeCitationItem(item: CitationItem): string {
  const output = `${item.suppressAuthor ? '-' : ''}@${item.key}`;
  const fields: string[] = [];
  if (item.locator && (item.label === 'p.' || item.label === 'pp.') && !/[;,"\\]/.test(item.locator)) {
    fields.push(`${item.label} ${item.locator}`);
  } else {
    if (item.locator) fields.push(`locator=${JSON.stringify(item.locator)}`);
    if (item.label) fields.push(`label=${JSON.stringify(item.label)}`);
  }
  if (item.prefix) fields.push(`prefix=${JSON.stringify(item.prefix)}`);
  if (item.suffix) fields.push(`suffix=${JSON.stringify(item.suffix)}`);
  return fields.length ? `${output}, ${fields.join(', ')}` : output;
}

export function serializeCitationCluster(items: readonly CitationItem[]): string {
  return `[${items.map(serializeCitationItem).join('; ')}]`;
}

interface BibliographyToken extends MarkdownToken {
  readonly value: { readonly format: 'bibtex' | 'csl-json'; readonly body: string; readonly source: string };
}

function tokenizeBibliography(source: string, offset: number): BibliographyToken | null {
  const opening = /^ {0,3}(`{3,}|~{3,})[ \t]*bibliography[ \t]+(bibtex|csl-json)[ \t]*\r?\n/i.exec(source.slice(offset));
  if (!opening) return null;
  const marker = opening[1][0];
  const length = opening[1].length;
  const format = opening[2].toLowerCase() as 'bibtex' | 'csl-json';
  const bodyStart = offset + opening[0].length;
  let lineStart = bodyStart;
  while (lineStart <= source.length) {
    const lineBreak = source.indexOf('\n', lineStart);
    const lineEnd = lineBreak < 0 ? source.length : lineBreak;
    const line = source.slice(lineStart, lineEnd).replace(/\r$/, '');
    const closing = new RegExp(`^ {0,3}${marker === '`' ? '`' : '~'}{${length},}[ \\t]*$`);
    if (closing.test(line)) {
      const end = lineBreak < 0 ? lineEnd : lineBreak + 1;
      const body = source.slice(bodyStart, lineStart).replace(/\r?\n$/, '');
      const tokenSource = source.slice(offset, end);
      return { source: tokenSource, start: offset, end, value: { format, body, source: tokenSource } };
    }
    if (lineBreak < 0) break;
    lineStart = lineBreak + 1;
  }
  return null;
}

function tokenizeReferences(source: string, offset: number): MarkdownToken | null {
  const match = /^ {0,3}:::references[ \t]*\r?\n[ \t]*:::[ \t]*(?:\r?\n|$)/i.exec(source.slice(offset));
  if (!match) return null;
  return { source: match[0], start: offset, end: offset + match[0].length, value: { source: match[0] } };
}

function createCitationCodecs(): { inline: PluginMarkdownCodec; bibliography: PluginMarkdownCodec; references: PluginMarkdownCodec } {
  return {
    inline: {
      name: 'scientificCitation',
      priority: 110,
      tokenize(source, context) { return tokenizeCitation(source, context.offset); },
      parse(token, context) {
        const value = token.value as { items: CitationItem[] };
        return { type: 'scientificCitation', attrs: { clusterId: `citation-${context.offset}`, items: value.items } };
      },
      serialize(node) {
        const attrs = node.attrs as { items?: readonly CitationItem[] } | undefined;
        return serializeCitationCluster(attrs?.items ?? []);
      },
    },
    bibliography: {
      name: 'scientificBibliography',
      priority: 110,
      tokenize(source, context) { return context.mode === 'block' ? tokenizeBibliography(source, context.offset) : null; },
      parse(token) {
        const value = token.value as { format: 'bibtex' | 'csl-json'; body: string; source: string };
        return { type: 'scientificBibliography', attrs: value };
      },
      serialize(node) {
        const attrs = node.attrs as { format?: string; body?: string; source?: string } | undefined;
        if (attrs?.source) return attrs.source;
        const marker = '```';
        return `${marker}bibliography ${attrs?.format === 'csl-json' ? 'csl-json' : 'bibtex'}\n${attrs?.body ?? ''}\n${marker}`;
      },
    },
    references: {
      name: 'scientificReferences',
      priority: 110,
      tokenize(source, context) { return context.mode === 'block' ? tokenizeReferences(source, context.offset) : null; },
      parse(token) { return { type: 'scientificReferences', attrs: { source: token.source } }; },
      serialize(node) {
        const attrs = node.attrs as { source?: string } | undefined;
        return attrs?.source ?? ':::references\n:::';
      },
    },
  };
}

function createCitationStorage(): CitationStorage {
  let snapshot = EMPTY_SNAPSHOT;
  let open: CitationStorage['openDialog'] = () => {};
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      let active = true;
      return () => { if (active) { active = false; listeners.delete(listener); } };
    },
    openDialog(options) { open(options); },
    setDialogOpener(opener) { open = opener; },
    publish(next) {
      snapshot = next;
      for (const listener of listeners) listener();
    },
  };
}

function serializeBibliographyNode(attrs: { format?: string; body?: string }): string {
  return `\`\`\`bibliography ${attrs.format === 'csl-json' ? 'csl-json' : 'bibtex'}\n${attrs.body ?? ''}\n\`\`\``;
}

function createCitationNode(): AnyExtension {
  return Node.create({
    name: 'scientificCitation',
    inline: true,
    group: 'inline',
    atom: true,
    selectable: true,
    addAttributes() {
      return {
        clusterId: {
          default: null,
          parseHTML: (element: HTMLElement) => element.getAttribute('data-cluster-id'),
          renderHTML: (attributes: Record<string, unknown>) => attributes.clusterId ? { 'data-cluster-id': String(attributes.clusterId) } : {},
        },
        items: {
          default: [],
          parseHTML: (element: HTMLElement) => {
            try { return JSON.parse(element.getAttribute('data-items') ?? '[]') as CitationItem[]; }
            catch { return []; }
          },
          renderHTML: (attributes: Record<string, unknown>) => ({ 'data-items': JSON.stringify(attributes.items ?? []) }),
        },
      };
    },
    parseHTML() { return [{ tag: 'span[data-te-citation]' }]; },
    renderHTML({ node, HTMLAttributes }) {
      const attrs = node.attrs as { items: CitationItem[] };
      return ['span', { ...HTMLAttributes, 'data-te-citation': '', 'data-source': serializeCitationCluster(attrs.items), 'aria-label': `Citation ${serializeCitationCluster(attrs.items)}` }, serializeCitationCluster(attrs.items)];
    },
    addNodeView() { return ReactNodeViewRenderer(CitationNodeView, { as: 'span' }); },
  });
}

function createBibliographyNode(): AnyExtension {
  return Node.create({
    name: 'scientificBibliography',
    group: 'block',
    atom: true,
    isolating: true,
    addAttributes() {
      return {
        format: { default: 'bibtex', parseHTML: (element: HTMLElement) => element.getAttribute('data-format') ?? 'bibtex', renderHTML: () => ({}) },
        body: { default: '', parseHTML: (element: HTMLElement) => element.getAttribute('data-body') ?? '', renderHTML: () => ({}) },
        source: { default: null, parseHTML: (element: HTMLElement) => element.getAttribute('data-source'), renderHTML: () => ({}) },
      };
    },
    parseHTML() { return [{ tag: 'pre[data-te-bibliography]' }]; },
    renderHTML({ node, HTMLAttributes }) {
      const attrs = node.attrs as { format: string; body: string };
      return ['pre', { ...HTMLAttributes, 'data-te-bibliography': '', 'data-format': attrs.format, 'data-body': attrs.body, 'data-source': String(node.attrs.source ?? ''), 'aria-label': 'Embedded bibliography source' }, attrs.body];
    },
    addNodeView() { return ReactNodeViewRenderer(EmbeddedBibliographyNodeView); },
  });
}

function createReferencesNode(): AnyExtension {
  return Node.create({
    name: 'scientificReferences',
    group: 'block',
    atom: true,
    isolating: true,
    parseHTML() { return [{ tag: 'section[data-te-references]' }]; },
    addAttributes() {
      return { source: { default: ':::references\n:::', parseHTML: (element: HTMLElement) => element.getAttribute('data-source') ?? ':::references\n:::', renderHTML: () => ({}) } };
    },
    renderHTML({ node }) { return ['section', { 'data-te-references': '', 'data-source': String(node.attrs.source), 'aria-label': 'Generated bibliography' }]; },
    addNodeView() { return ReactNodeViewRenderer(ReferencesNodeView); },
  });
}

function CitationNodeView({ node, editor, getPos }: NodeViewProps) {
  const attrs = node.attrs as { clusterId: string; items: CitationItem[] };
  const storage = getStorage(editor);
  const [snapshot, setSnapshot] = useState(storage.getSnapshot());
  useEffect(() => storage.subscribe(() => setSnapshot(storage.getSnapshot())), [storage]);
  const source = serializeCitationCluster(attrs.items);
  const missing = snapshot.missingKeys.get(attrs.clusterId) ?? [];
  const rendered = snapshot.citations.get(attrs.clusterId);
  const isPending = missing.length > 0 || snapshot.status === 'pending' || snapshot.status === 'loading';
  const position = typeof getPos === 'function' ? getPos() : undefined;

  return (
    <NodeViewWrapper as="span" className="te-citation-node" contentEditable={false} data-pending={isPending ? '' : undefined}>
      <span className="te-citation-output" aria-live="polite" aria-label={missing.length ? `Citation pending: ${missing.join(', ')}` : undefined}>
        {rendered ?? source}
      </span>
      {missing.length > 0 && <span className="te-citation-pending" role="status"> pending: {missing.join(', ')}</span>}
      {snapshot.status === 'error' && <span className="te-citation-diagnostic" role="status"> {snapshot.message}</span>}
      {editor.isEditable && typeof position === 'number' && (
        <button
          type="button"
          className="te-citation-edit"
          aria-label={`Edit citation ${source}`}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => storage.openDialog({ from: position, to: position + node.nodeSize, clusterId: attrs.clusterId, items: attrs.items })}
        >Edit</button>
      )}
    </NodeViewWrapper>
  );
}

function EmbeddedBibliographyNodeView({ node }: NodeViewProps) {
  const attrs = node.attrs as { format: string; body: string };
  return (
    <NodeViewWrapper as="div" className="te-citation-source" contentEditable={false}>
      <div className="te-citation-source-label">Embedded bibliography source ({attrs.format})</div>
      <pre aria-label="Embedded bibliography source">{serializeBibliographyNode(attrs)}</pre>
    </NodeViewWrapper>
  );
}

function ReferencesNodeView({ editor }: NodeViewProps) {
  const storage = getStorage(editor);
  const [snapshot, setSnapshot] = useState(storage.getSnapshot());
  useEffect(() => storage.subscribe(() => setSnapshot(storage.getSnapshot())), [storage]);
  return (
    <NodeViewWrapper as="section" className="te-citations-bibliography" contentEditable={false} aria-label="Generated bibliography">
      <h3>References</h3>
      {snapshot.status === 'loading' && <p role="status">Loading citations…</p>}
      {snapshot.status === 'pending' && <p role="status">Reference source is missing or incomplete.</p>}
      {snapshot.status === 'error' && <p role="alert">{snapshot.message}</p>}
      {snapshot.status === 'ready' && (snapshot.bibliography.length
        ? <ol>{snapshot.bibliography.map((entry, index) => <li key={`${index}-${entry}`}>{entry}</li>)}</ol>
        : <p>No cited references.</p>)}
    </NodeViewWrapper>
  );
}

function getExternalStore(source: CitationsPluginOptions, settings: CitationSettingsInput): {
  library?: CitationLibraryStore;
  settings: CitationSettingsStore;
} {
  const external = source.source === 'external'
    ? ('getSnapshot' in source.references ? source.references : createCitationLibraryStore(source.references))
    : undefined;
  return { library: external, settings: source.settings ?? createCitationSettingsStore(settings) };
}

function collectClusters(editor: TiptapEditor): CitationCluster[] {
  const clusters: CitationCluster[] = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name !== 'scientificCitation') return;
    const items = node.attrs.items as CitationItem[];
    clusters.push({ id: String(node.attrs.clusterId), items: items ?? [] });
  });
  return clusters;
}

function collectEmbeddedSources(editor: TiptapEditor): Array<{ format: string; body: string }> {
  const sources: Array<{ format: string; body: string }> = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name === 'scientificBibliography') sources.push({ format: String(node.attrs.format), body: String(node.attrs.body) });
  });
  return sources;
}

function collectReferenceLocations(editor: TiptapEditor): number {
  let count = 0;
  editor.state.doc.descendants((node) => { if (node.type.name === 'scientificReferences') count += 1; });
  return count;
}

function settingsForProcessor(settings: CitationSettingsSnapshot) {
  return { style: settings.style, locale: settings.locale };
}

function citationsLifecycleExtension(
  libraryStore: CitationLibraryStore | undefined,
  settingsStore: CitationSettingsStore,
  options: CitationsPluginOptions,
  loadRuntime?: () => Promise<CitationRuntime>,
): AnyExtension {
  // Tiptap schema nodes are separate extensions; this holder contributes the
  // per-editor lifecycle and dialog without adding another schema node.
  return Extension.create({
    name: 'citations',
    addStorage() { return createCitationStorage(); },
    addProseMirrorPlugins() {
      const editor = this.editor;
      const storage = getStorage(editor);
      return [new Plugin({
        view: () => {
          let generation = 0;
          let cachedKey = '';
          let cachedSnapshot: CitationRenderSnapshot | undefined;
          let active = true;
          let closeDialog = () => {};
          const renderDialog = (dialogOptions?: CitationDialogOptions) => {
            if (!editor.isEditable || editor.isDestroyed || typeof document === 'undefined') return;
            closeDialog();
            closeDialog = openCitationDialog(editor, options.source, libraryStore, dialogOptions);
          };
          storage.setDialogOpener(renderDialog);

          const refresh = () => {
            const documentNode = editor.state.doc;
            const clusters = collectClusters(editor);
            const embedded = collectEmbeddedSources(editor);
            const referencesLocations = collectReferenceLocations(editor);
            const external = libraryStore?.getSnapshot();
            const settings = settingsStore.getSnapshot();
            const docFingerprint = JSON.stringify(documentNode.toJSON());
            const cacheKey = `${docFingerprint}|${external?.revision ?? 'embedded'}|${external?.source.length ?? ''}|${settings.revision}|${options.source}`;
            if (cacheKey === cachedKey && cachedSnapshot) return;
            const currentGeneration = ++generation;
            cachedKey = cacheKey;
            const busy: CitationRenderSnapshot = {
              status: 'loading', citations: new Map(), missingKeys: new Map(), bibliography: [],
            };
            storage.publish(busy);

            void (async () => {
              try {
                let sourceSnapshot: CitationLibrarySnapshot | undefined;
                if (options.source === 'external' && embedded.length > 0) throw new Error('This citations plugin uses external references; remove the embedded bibliography block.');
                if (options.source === 'external') sourceSnapshot = external;
                else if (embedded.length === 1) {
                  sourceSnapshot = embedded[0].format === 'csl-json'
                    ? await importCSLJSON(embedded[0].body)
                    : await importBibTeX(embedded[0].body);
                }

                if (options.source === 'embedded' && embedded.length > 1) throw new Error('Only one embedded bibliography source is allowed.');
                if (referencesLocations > 1) throw new Error('Only one :::references block is allowed.');
                if (!sourceSnapshot || sourceSnapshot.entries.length === 0) {
                  const pending: CitationRenderSnapshot = {
                    status: 'pending', citations: new Map(), missingKeys: new Map(), bibliography: [],
                    message: 'Reference source is missing or incomplete.',
                  };
                  if (active && currentGeneration === generation && editor.state.doc === documentNode) {
                    cachedSnapshot = pending;
                    storage.publish(pending);
                  }
                  return;
                }
                const formatted: CitationDocumentResult = await formatCitationDocument(
                  clusters,
                  sourceSnapshot.entries,
                  settingsForProcessor(settings),
                  loadRuntime,
                );
                if (!active || currentGeneration !== generation || editor.isDestroyed || editor.state.doc !== documentNode) return;
                const result: CitationRenderSnapshot = {
                  status: 'ready',
                  citations: formatted.citations,
                  missingKeys: formatted.missingKeys,
                  bibliography: formatted.bibliography,
                };
                cachedSnapshot = result;
                storage.publish(result);
              } catch (error) {
                if (!active || currentGeneration !== generation || editor.isDestroyed || editor.state.doc !== documentNode) return;
                const failure = error instanceof Error ? error : new Error(String(error));
                options.onError?.(failure);
                const result: CitationRenderSnapshot = {
                  status: 'error', citations: new Map(), missingKeys: new Map(), bibliography: [], message: failure.message,
                };
                cachedSnapshot = result;
                storage.publish(result);
              }
            })();
          };

          const stopLibrary = libraryStore?.subscribe(refresh);
          const stopSettings = settingsStore.subscribe(refresh);
          refresh();
          return {
            update: refresh,
            destroy() {
              active = false;
              generation += 1;
              stopLibrary?.();
              stopSettings();
              closeDialog();
              storage.setDialogOpener(() => {});
            },
          };
        },
      })];
    },
  });
}

function getReferenceTitle(reference: CitationReference): string {
  const title = reference.title;
  const author = reference.author;
  const authorName = Array.isArray(author)
    ? author.map((name) => {
      if (!name || typeof name !== 'object') return '';
      const value = name as Record<string, unknown>;
      return String(value.literal ?? [value.given, value.family].filter(Boolean).join(' '));
    }).filter(Boolean).join(', ')
    : '';
  return [typeof title === 'string' ? title : '', authorName, reference.issued && typeof reference.issued === 'object'
    ? String((reference.issued as { 'date-parts'?: unknown[][] })['date-parts']?.[0]?.[0] ?? '') : ''].filter(Boolean).join(' — ')
    || String(reference.id);
}

async function getDialogReferences(source: 'external' | 'embedded', editor: TiptapEditor, libraryStore?: CitationLibraryStore) {
  if (source === 'external') return libraryStore?.getSnapshot().entries ?? [];
  const embedded = collectEmbeddedSources(editor);
  if (embedded.length !== 1) return [];
  const snapshot = embedded[0].format === 'csl-json'
    ? await importCSLJSON(embedded[0].body)
    : await importBibTeX(embedded[0].body);
  return snapshot.entries;
}

function getCitationAtPosition(editor: TiptapEditor, from: number, to: number, id?: string) {
  let found: { position: number; node: ProseMirrorNode } | undefined;
  editor.state.doc.descendants((node, position) => {
    if (node.type.name === 'scientificCitation' && (!id || String(node.attrs.clusterId) === id) && position <= from && position + node.nodeSize >= to) {
      found = { position, node };
      return false;
    }
  });
  return found;
}

function openCitationDialog(
  editor: TiptapEditor,
  source: 'external' | 'embedded',
  libraryStore: CitationLibraryStore | undefined,
  options?: CitationDialogOptions,
): () => void {
  if (typeof document === 'undefined' || !editor.isEditable || editor.isDestroyed) return () => {};
  const initialSelection = options ?? { from: editor.state.selection.from, to: editor.state.selection.to };
  const selectedPosition = options?.clusterId ? getCitationAtPosition(editor, initialSelection.from, initialSelection.to, options.clusterId) : undefined;
  const selected: MutableCitationItem[] = [...(options?.items ?? (selectedPosition?.node.attrs.items as CitationItem[] | undefined) ?? [])]
    .map((item) => ({ key: item.key, locator: item.locator, label: item.label, prefix: item.prefix, suffix: item.suffix, suppressAuthor: item.suppressAuthor }));
  const root = document.createElement('div');
  root.dataset.teCitationDialog = '';
  root.className = 'te-citation-dialog-backdrop';
  root.setAttribute('role', 'presentation');
  const dialog = document.createElement('div');
  dialog.className = 'te-citation-dialog';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'te-citation-dialog-title');
  dialog.tabIndex = -1;
  const heading = document.createElement('h2');
  heading.id = 'te-citation-dialog-title';
  heading.textContent = options?.clusterId ? 'Edit citation' : 'Insert citation';
  const searchLabel = document.createElement('label');
  searchLabel.textContent = 'Search references';
  const search = document.createElement('input');
  search.type = 'search';
  search.setAttribute('aria-label', 'Search references');
  search.autocomplete = 'off';
  const status = document.createElement('p');
  status.className = 'te-citation-dialog-status';
  status.setAttribute('role', 'status');
  const results = document.createElement('div');
  results.className = 'te-citation-dialog-results';
  results.setAttribute('role', 'group');
  results.setAttribute('aria-label', 'Available references');
  const selectedList = document.createElement('div');
  selectedList.className = 'te-citation-dialog-selected';
  selectedList.setAttribute('role', 'group');
  selectedList.setAttribute('aria-label', 'Selected citations');
  const actions = document.createElement('div');
  actions.className = 'te-citation-dialog-actions';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'Cancel';
  cancel.setAttribute('aria-label', 'Cancel');
  const save = document.createElement('button');
  save.type = 'button';
  save.textContent = options?.clusterId ? 'Save citation' : 'Insert citation';
  save.setAttribute('aria-label', options?.clusterId ? 'Save citation' : 'Insert citation');
  save.disabled = true;
  actions.append(cancel, save);
  searchLabel.append(search);
  dialog.append(heading, searchLabel, status, results, selectedList, actions);
  root.append(dialog);
  document.body.append(root);

  let references: readonly CitationReference[] = [];
  let closed = false;
  let searchTerm = '';
  const restoreFocus = () => {
    if (closed) return;
    closed = true;
    root.remove();
    if (!editor.isDestroyed) editor.commands.focus();
  };
  const renderResults = () => {
    results.replaceChildren();
    const query = searchTerm.trim().toLocaleLowerCase();
    const visible = references.filter((reference) => !query || `${reference.id} ${getReferenceTitle(reference)}`.toLocaleLowerCase().includes(query)).slice(0, 30);
    for (const reference of visible) {
      const key = String(reference.id);
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `${getReferenceTitle(reference)} [${key}]`;
      button.setAttribute('aria-pressed', String(selected.some((item) => item.key === key)));
      button.addEventListener('click', () => {
        const index = selected.findIndex((item) => item.key === key);
        if (index >= 0) selected.splice(index, 1);
        else selected.push({ key });
        renderResults();
        renderSelected();
      });
      results.append(button);
    }
    if (!visible.length) {
      const empty = document.createElement('p');
      empty.textContent = query ? 'No matching references.' : 'No references are available.';
      results.append(empty);
    }
  };
  const renderSelected = () => {
    selectedList.replaceChildren();
    selected.forEach((item, index) => {
      const row = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.textContent = getReferenceTitle(references.find((reference) => String(reference.id) === item.key) ?? { id: item.key });
      const locator = document.createElement('input');
      locator.type = 'text';
      locator.value = item.locator ?? '';
      locator.placeholder = 'e.g. 12';
      locator.setAttribute('aria-label', `Locator for ${item.key}`);
      locator.addEventListener('input', () => { if (locator.value) item.locator = locator.value; else delete item.locator; });
      const label = document.createElement('select');
      label.setAttribute('aria-label', `Locator label for ${item.key}`);
      for (const [value, text] of [['', 'No label'], ['p.', 'Page'], ['pp.', 'Pages']] as const) {
        const option = document.createElement('option'); option.value = value; option.textContent = text; label.append(option);
      }
      label.value = item.label ?? '';
      label.addEventListener('change', () => { if (label.value) item.label = label.value; else delete item.label; });
      const prefix = document.createElement('input');
      prefix.value = item.prefix ?? ''; prefix.placeholder = 'Prefix'; prefix.setAttribute('aria-label', `Prefix for ${item.key}`);
      prefix.addEventListener('input', () => { if (prefix.value) item.prefix = prefix.value; else delete item.prefix; });
      const suffix = document.createElement('input');
      suffix.value = item.suffix ?? ''; suffix.placeholder = 'Suffix'; suffix.setAttribute('aria-label', `Suffix for ${item.key}`);
      suffix.addEventListener('input', () => { if (suffix.value) item.suffix = suffix.value; else delete item.suffix; });
      const suppressLabel = document.createElement('label');
      const suppress = document.createElement('input'); suppress.type = 'checkbox'; suppress.checked = item.suppressAuthor === true;
      suppress.setAttribute('aria-label', `Suppress author for ${item.key}`);
      suppress.addEventListener('change', () => { item.suppressAuthor = suppress.checked; });
      suppressLabel.append(suppress, document.createTextNode('Suppress author'));
      const remove = document.createElement('button');
      remove.type = 'button'; remove.textContent = 'Remove'; remove.setAttribute('aria-label', `Remove ${item.key}`);
      remove.addEventListener('click', () => { selected.splice(index, 1); renderSelected(); renderResults(); });
      const moveEarlier = document.createElement('button');
      moveEarlier.type = 'button'; moveEarlier.textContent = 'Move earlier'; moveEarlier.disabled = index === 0;
      moveEarlier.addEventListener('click', () => { if (index > 0) { [selected[index - 1], selected[index]] = [selected[index], selected[index - 1]]; renderSelected(); } });
      const moveLater = document.createElement('button');
      moveLater.type = 'button'; moveLater.textContent = 'Move later'; moveLater.disabled = index === selected.length - 1;
      moveLater.addEventListener('click', () => { if (index < selected.length - 1) { [selected[index + 1], selected[index]] = [selected[index], selected[index + 1]]; renderSelected(); } });
      row.append(legend, locator, label, prefix, suffix, suppressLabel, moveEarlier, moveLater, remove);
      selectedList.append(row);
    });
    save.disabled = selected.length === 0 || !references.length;
  };
  search.addEventListener('input', () => { searchTerm = search.value; renderResults(); });
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { event.preventDefault(); restoreFocus(); return; }
    if (event.key !== 'Tab') return;
    const focusable = [...dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)')];
    if (!focusable.length) return;
    const first = focusable[0]; const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  dialog.addEventListener('keydown', onKeyDown);
  cancel.addEventListener('click', restoreFocus);
  root.addEventListener('click', (event) => { if (event.target === root) restoreFocus(); });
  save.addEventListener('click', () => {
    if (!editor.isEditable || editor.isDestroyed || !selected.length) return;
    const node = editor.schema.nodes.scientificCitation.create({
      clusterId: options?.clusterId ?? newClusterId(),
      items: selected.map((item) => ({ ...item })),
    });
    const transaction = editor.state.tr;
    const existing = options?.clusterId ? getCitationAtPosition(editor, initialSelection.from, initialSelection.to, options.clusterId) : undefined;
    if (existing) transaction.replaceWith(existing.position, existing.position + existing.node.nodeSize, node);
    else transaction.replaceRangeWith(initialSelection.from, initialSelection.to, node);
    editor.view.dispatch(transaction);
    restoreFocus();
  });

  status.textContent = 'Loading references…';
  search.disabled = true;
  void getDialogReferences(source, editor, libraryStore).then((loaded) => {
    if (closed) return;
    references = loaded;
    status.textContent = loaded.length ? `${loaded.length} references available.` : 'Reference source is missing or incomplete.';
    search.disabled = false;
    renderResults();
    renderSelected();
    search.focus();
  }).catch((error: unknown) => {
    if (closed) return;
    status.textContent = error instanceof Error ? error.message : String(error);
    search.disabled = true;
  });
  search.focus();
  return restoreFocus;
}

function selectedCitation(editor: TiptapEditor): { position: number; node: ProseMirrorNode } | undefined {
  const selection = editor.state.selection;
  return getCitationAtPosition(editor, selection.from, selection.to);
}

export function citationsPlugin(options: CitationsPluginOptions): EditorPlugin {
  if (!options || (options.source !== 'external' && options.source !== 'embedded')) {
    throw new Error('citationsPlugin requires source: "external" or source: "embedded".');
  }
  const { library, settings } = getExternalStore(options, options);
  const codecs = createCitationCodecs();
  const sourceReady = () => options.source === 'embedded' || Boolean(library?.getSnapshot().entries.length);
  return {
    apiVersion: 1,
    id: PLUGIN_ID,
    citationSource: {
      mode: options.source,
      isReady: sourceReady,
    },
    extensions: () => [createCitationNode(), createBibliographyNode(), createReferencesNode(), citationsLifecycleExtension(
      library, settings, options, options.loadRuntime,
    )],
    markdown(registry) {
      registry.registerInline(codecs.inline);
      registry.registerBlock(codecs.bibliography);
      registry.registerBlock(codecs.references);
    },
    slashItems: () => [{
      id: 'insert',
      title: 'Citation',
      keywords: ['citation', 'cite', 'reference', 'bibliography', 'paper'],
      run: ({ editor, range }) => {
        if (!editor.isEditable || editor.isDestroyed) return false;
        getStorage(editor).openDialog({ from: range.from, to: range.to });
        return false;
      },
    }],
    toolbarItems: () => [
      {
        id: 'insert',
        label: 'Insert citation',
        icon: createElement('span', { 'aria-hidden': true, className: 'te-citation-toolbar-icon' }, '[@]'),
        run(editor) {
          if (!editor.isEditable || editor.isDestroyed) return;
          getStorage(editor).openDialog({ from: editor.state.selection.from, to: editor.state.selection.to });
        },
        isEnabled: (editor) => editor.isEditable && !editor.isDestroyed,
      },
      {
        id: 'edit',
        label: 'Edit selected citation',
        icon: createElement('span', { 'aria-hidden': true, className: 'te-citation-toolbar-icon' }, '✎'),
        run(editor) {
          if (!editor.isEditable || editor.isDestroyed) return;
          const found = selectedCitation(editor);
          if (!found) return;
          const attrs = found.node.attrs as { clusterId: string; items: CitationItem[] };
          getStorage(editor).openDialog({ from: found.position, to: found.position + found.node.nodeSize, clusterId: attrs.clusterId, items: attrs.items });
        },
        isEnabled: (editor) => editor.isEditable && !editor.isDestroyed && Boolean(selectedCitation(editor)),
      },
    ],
    styles: ['/plugins/citations/style'],
  };
}

export type { EditorPlugin } from '../plugins/types';
