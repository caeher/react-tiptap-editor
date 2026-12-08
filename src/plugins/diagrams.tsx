/* eslint-disable react-refresh/only-export-components */
import { Node, type AnyExtension, type Editor as TiptapEditor, type JSONContent } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Check, Network, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { EditorTheme } from '../components/editor/EditorConfig';
import type { EditorPlugin, MarkdownToken, PluginMarkdownCodec } from './types';
import { DIAGRAM_RENDER_DEBOUNCE_MS, inspectDiagramSource, renderMermaidDiagram, type DiagramDiagnostic } from './diagrams-renderer';

export const PLUGIN_ID = 'diagrams' as const;
const NODE_NAME = 'scientificDiagram';
const DEFAULT_SOURCE = 'flowchart LR\n  Start[Start] --> Review[Review]';
const DEFAULT_MAX_INPUT_LENGTH = 20_000;
const DEFAULT_MAX_EDGES = 500;
const OPEN_FENCE = /^ {0,3}(`{3,}|~{3,})[ \t]*mermaid(?:[ \t]+[^\r\n]*)?[ \t]*$/i;

export interface DiagramsPluginOptions {
  /** Fixed diagram color mode. By default, the editor's live theme is followed. */
  readonly theme?: EditorTheme;
  /** Reject larger source before it reaches Mermaid. Defaults to 20,000 characters. */
  readonly maxInputLength?: number;
  /** Reject diagrams with more connector tokens before parsing. Defaults to 500. */
  readonly maxEdges?: number;
  /** Called when the local renderer rejects a source. The Markdown source stays intact. */
  readonly onRenderError?: (error: Error, source: string) => void;
}

interface DiagramAttrs {
  readonly source: string;
  readonly language: 'mermaid';
}

interface DiagramNodeViewProps extends NodeViewProps {
  readonly themeOverride?: EditorTheme;
  readonly maxInputLength: number;
  readonly maxEdges: number;
  readonly onRenderError?: DiagramsPluginOptions['onRenderError'];
}

interface DiagramTokenValue { readonly source: string }

function lineEnd(source: string, start: number): number {
  const newline = source.indexOf('\n', start);
  return newline < 0 ? source.length : newline;
}

function tokenizeDiagram(source: string, offset: number): MarkdownToken | null {
  const openingEnd = lineEnd(source, offset);
  const opening = source.slice(offset, openingEnd).replace(/\r$/, '');
  const match = OPEN_FENCE.exec(opening);
  if (!match || openingEnd === source.length) return null;
  const fence = match[1];
  const marker = fence[0];
  const contentStart = openingEnd + 1;
  let cursor = contentStart;
  while (cursor <= source.length) {
    const end = lineEnd(source, cursor);
    const line = source.slice(cursor, end).replace(/\r$/, '');
    const close = new RegExp(`^ {0,3}${marker === '`' ? '`' : '~'}{${fence.length},}[ \\t]*$`);
    const afterLine = end < source.length ? end + 1 : end;
    if (close.test(line)) {
      return {
        source: source.slice(offset, afterLine),
        start: offset,
        end: afterLine,
        value: { source: source.slice(contentStart, cursor) } satisfies DiagramTokenValue,
      };
    }
    if (end === source.length) break;
    cursor = end + 1;
  }
  return null;
}

function fenceFor(source: string): string {
  let longest = 2;
  for (const line of source.split(/\r?\n/)) {
    const match = /^ {0,3}(`{3,})/.exec(line);
    if (match) longest = Math.max(longest, match[1].length);
  }
  return '`'.repeat(longest + 1);
}

function serializeDiagram(node: JSONContent): string {
  const attrs = node.attrs as Partial<DiagramAttrs> | undefined;
  const source = String(attrs?.source ?? '');
  const fence = fenceFor(source);
  return `${fence}mermaid\n${source}${source.endsWith('\n') ? '' : '\n'}${fence}`;
}

function sourceFromElement(element: HTMLElement): DiagramAttrs {
  return { source: element.getAttribute('data-source') ?? element.textContent ?? '', language: 'mermaid' };
}

function readDiagramTheme(editor: TiptapEditor, override?: EditorTheme): 'light' | 'dark' {
  const configured = override ?? editor.view.dom.closest<HTMLElement>('[data-theme]')?.dataset.theme ?? 'system';
  if (configured === 'dark') return 'dark';
  if (configured === 'light') return 'light';
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function isMissingRendererPeer(error: Error | null): boolean {
  if (!error) return false;
  return /cannot find|failed to resolve|module not found|err_module_not_found|failed to fetch dynamically imported module/i.test(error.message)
    && /mermaid|dompurify|dynamically imported module/i.test(error.message);
}

function useDiagramTheme(editor: TiptapEditor, override?: EditorTheme): 'light' | 'dark' {
  const [theme, setTheme] = useState(() => readDiagramTheme(editor, override));
  useEffect(() => {
    const root = editor.view.dom.closest<HTMLElement>('[data-theme]');
    const update = () => setTheme(readDiagramTheme(editor, override));
    const followsSystem = override === undefined || override === 'system';
    const observer = followsSystem && root && typeof MutationObserver !== 'undefined'
      ? new MutationObserver(update)
      : null;
    observer?.observe(root!, { attributes: true, attributeFilter: ['data-theme'] });
    const media = followsSystem ? window.matchMedia?.('(prefers-color-scheme: dark)') : undefined;
    media?.addEventListener?.('change', update);
    return () => {
      observer?.disconnect();
      media?.removeEventListener?.('change', update);
    };
  }, [editor, override]);
  return theme;
}

function createDiagramNode(options: { theme?: EditorTheme; maxInputLength: number; maxEdges: number; onRenderError?: DiagramsPluginOptions['onRenderError'] }): AnyExtension {
  return Node.create({
    name: NODE_NAME,
    group: 'block figureBody',
    atom: true,
    selectable: true,
    draggable: false,
    addAttributes() {
      return {
        source: { default: '' },
        language: { default: 'mermaid', validate: (value: unknown) => value === 'mermaid' },
      };
    },
    parseHTML() {
      return [{ tag: 'figure[data-te-diagram]', getAttrs: (element) => sourceFromElement(element as HTMLElement) }];
    },
    renderHTML({ node }) {
      const attrs = node.attrs as DiagramAttrs;
      return ['figure', {
        'data-te-diagram': '',
        'data-language': attrs.language,
        'data-source': attrs.source,
        'aria-label': `Mermaid diagram source: ${attrs.source}`,
        class: 'te-diagram-source',
      }, attrs.source];
    },
    addNodeView() {
      return ReactNodeViewRenderer((props) => <DiagramNodeView
        {...props}
        themeOverride={options.theme}
        maxInputLength={options.maxInputLength}
        maxEdges={options.maxEdges}
        onRenderError={options.onRenderError}
      />);
    },
  });
}

function DiagramNodeView({ node, editor, updateAttributes, themeOverride, maxInputLength, maxEdges, onRenderError }: DiagramNodeViewProps) {
  const source = String(node.attrs.source ?? '');
  const readOnly = !editor.isEditable;
  const renderTheme = useDiagramTheme(editor, themeOverride);
  const nodeId = useId().replace(/[^a-zA-Z0-9_.-]/g, '-');
  const revisionRef = useRef(0);
  const [tab, setTab] = useState<'preview' | 'source'>('preview');
  const [draftState, setDraftState] = useState({ source, value: source });
  const draft = draftState.source === source ? draftState.value : source;
  const [editing, setEditing] = useState(false);
  const [renderState, setRenderState] = useState<{ requestKey: string; status: 'loading' | 'ready' | 'error'; svg: string; error?: Error } | null>(null);
  const reportedErrorRef = useRef<string | null>(null);
  const liveSource = editing ? draft : source;
  const diagnostic: DiagramDiagnostic | null = inspectDiagramSource(liveSource, { maxInputLength, maxEdges });
  const diagnosticMessage = diagnostic?.message;
  const requestKey = `${liveSource}\0${renderTheme}\0${maxInputLength}\0${maxEdges}`;
  const currentRender = renderState?.requestKey === requestKey ? renderState : null;
  const status = currentRender?.status ?? 'debouncing';
  const svg = currentRender?.status === 'ready' ? currentRender.svg : '';
  const error = currentRender?.error ?? null;
  const missingRendererPeer = status === 'error' && isMissingRendererPeer(error);

  useEffect(() => {
    let active = true;
    const revision = ++revisionRef.current;
    const timer = window.setTimeout(() => {
      if (diagnosticMessage) {
        if (active && revisionRef.current === revision) setRenderState({ requestKey, status: 'error', svg: '', error: new Error(diagnosticMessage) });
        return;
      }
      setRenderState({ requestKey, status: 'loading', svg: '' });
      void renderMermaidDiagram({
        source: liveSource,
        id: `te-diagram-${nodeId}-${revision}`,
        theme: renderTheme,
        maxInputLength,
        maxEdges,
      }).then((result) => {
        if (!active || revisionRef.current !== revision) return;
        setRenderState({ requestKey, status: 'ready', svg: result });
        reportedErrorRef.current = null;
      }).catch((reason: unknown) => {
        if (!active || revisionRef.current !== revision) return;
        const nextError = reason instanceof Error ? reason : new Error(String(reason));
        setRenderState({ requestKey, status: 'error', svg: '', error: nextError });
      });
    }, DIAGRAM_RENDER_DEBOUNCE_MS);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [diagnosticMessage, liveSource, maxEdges, maxInputLength, nodeId, renderTheme, requestKey]);

  useEffect(() => {
    if (status !== 'error' || !error || reportedErrorRef.current === liveSource) return;
    reportedErrorRef.current = liveSource;
    onRenderError?.(error, liveSource);
  }, [error, liveSource, onRenderError, status]);

  const save = () => {
    if (readOnly || editor.isDestroyed) return;
    updateAttributes({ source: draft, language: 'mermaid' });
    setEditing(false);
    setTab('preview');
  };
  const cancel = () => {
    setDraftState({ source, value: source });
    setEditing(false);
  };
  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const nextTab = event.key === 'Home' || event.key === 'ArrowLeft' || event.key === 'ArrowUp'
      ? 'source'
      : 'preview';
    setTab(nextTab);
    document.getElementById(`diagram-${nextTab}-tab-${nodeId}`)?.focus();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancel();
    } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.stopPropagation();
      save();
    }
  };

  return (
    <NodeViewWrapper as="figure" className={`te-diagram-node te-diagram-node--${renderTheme}`} contentEditable={false} data-te-diagram="">
      <div className="te-diagram-tabs" role="tablist" aria-label="Diagram view">
        <button type="button" role="tab" id={`diagram-source-tab-${nodeId}`} aria-controls={`diagram-source-panel-${nodeId}`} aria-selected={tab === 'source'} tabIndex={tab === 'source' ? 0 : -1} onClick={() => setTab('source')} onKeyDown={onTabKeyDown}>Source</button>
        <button type="button" role="tab" id={`diagram-preview-tab-${nodeId}`} aria-controls={`diagram-preview-panel-${nodeId}`} aria-selected={tab === 'preview'} tabIndex={tab === 'preview' ? 0 : -1} onClick={() => setTab('preview')} onKeyDown={onTabKeyDown}>Preview</button>
      </div>
      <section id={`diagram-source-panel-${nodeId}`} role="tabpanel" aria-labelledby={`diagram-source-tab-${nodeId}`} hidden={tab !== 'source'} className="te-diagram-source-panel">
        {readOnly
          ? <pre aria-label="Mermaid source"><code>{source || 'Empty Mermaid source'}</code></pre>
          : <>
              <label className="te-diagram-sr-only" htmlFor={`diagram-textarea-${nodeId}`}>Mermaid source</label>
              <textarea
                id={`diagram-textarea-${nodeId}`}
                aria-label="Mermaid source"
                spellCheck={false}
                value={draft}
                onChange={(event) => { setDraftState({ source, value: event.target.value }); setEditing(true); }}
                onKeyDown={onKeyDown}
              />
              <div className="te-diagram-actions">
                <button type="button" onClick={cancel} disabled={!editing}><X size={14} aria-hidden="true" /> Cancel</button>
                <button type="button" onClick={save} disabled={!editing}><Check size={14} aria-hidden="true" /> Save</button>
              </div>
            </>}
      </section>
      <section id={`diagram-preview-panel-${nodeId}`} role="tabpanel" aria-labelledby={`diagram-preview-tab-${nodeId}`} hidden={tab !== 'preview'} className="te-diagram-preview-panel">
        <div
          className="te-diagram-render-target"
          aria-label="Mermaid diagram preview"
          dangerouslySetInnerHTML={{ __html: status === 'ready' ? svg : '' }}
        />
        <p className="te-diagram-status" role={status === 'error' ? 'alert' : 'status'}>
          {status === 'debouncing' ? 'Preparing diagram preview…'
            : status === 'loading' ? 'Rendering diagram…'
              : status === 'error' ? `${error?.message || 'Diagram could not be rendered.'} Source is preserved.${missingRendererPeer ? ' If the optional renderer peers are missing, install mermaid@^12.4.1 and dompurify@^3.5.1.' : ''}`
                : ''}
        </p>
        <details className="te-diagram-accessible-source">
          <summary>Mermaid source</summary>
          <pre><code>{liveSource || 'Empty Mermaid source'}</code></pre>
        </details>
      </section>
    </NodeViewWrapper>
  );
}

function createDiagramCodec(): PluginMarkdownCodec {
  return {
    name: NODE_NAME,
    priority: 200,
    tokenize(source, context) { return context.mode === 'block' ? tokenizeDiagram(source, context.offset) : null; },
    parse(token) {
      const value = token.value as DiagramTokenValue;
      return { type: NODE_NAME, attrs: { source: value.source, language: 'mermaid' } };
    },
    serialize: serializeDiagram,
  };
}

export function diagramsPlugin(input: DiagramsPluginOptions = {}): EditorPlugin {
  const options: DiagramsPluginOptions = { ...input };
  const maxInputLength = options.maxInputLength ?? DEFAULT_MAX_INPUT_LENGTH;
  const maxEdges = options.maxEdges ?? DEFAULT_MAX_EDGES;
  if (options.theme && !['light', 'dark', 'system'].includes(options.theme)) {
    throw new Error('diagramsPlugin theme must be "light", "dark", or "system".');
  }
  if (!Number.isSafeInteger(maxInputLength) || maxInputLength < 1 || maxInputLength > 1_000_000) {
    throw new Error('diagramsPlugin maxInputLength must be an integer from 1 to 1,000,000.');
  }
  if (!Number.isSafeInteger(maxEdges) || maxEdges < 1 || maxEdges > 100_000) {
    throw new Error('diagramsPlugin maxEdges must be an integer from 1 to 100,000.');
  }
  const codec = createDiagramCodec();
  return {
    apiVersion: 1,
    id: PLUGIN_ID,
    capabilities: ['figureBody'],
    extensions: () => [createDiagramNode({ ...options, maxInputLength, maxEdges })],
    markdown(registry) { registry.registerBlock(codec); },
    toolbarItems: () => [{
      id: 'insert-diagram',
      label: 'Insert Mermaid diagram',
      icon: <Network size={16} aria-hidden="true" />,
      run(editor) {
        if (!editor.isEditable || editor.isDestroyed) return;
        editor.commands.insertContent({ type: NODE_NAME, attrs: { source: DEFAULT_SOURCE, language: 'mermaid' } });
      },
      isEnabled: (editor) => editor.isEditable && !editor.isDestroyed,
    }],
    slashItems: () => [{
      id: 'diagram',
      title: 'Mermaid diagram',
      keywords: ['diagram', 'mermaid', 'flowchart', 'sequence', 'state', 'ER'],
      run({ editor, range, transaction }) {
        if (!editor.isEditable || editor.isDestroyed) return false;
        transaction.replaceRangeWith(range.from, range.from, editor.schema.nodes[NODE_NAME].create({ source: DEFAULT_SOURCE, language: 'mermaid' }));
      },
    }],
    styles: ['/plugins/diagrams/style'],
  };
}

export { DIAGRAM_RENDER_DEBOUNCE_MS, getSupportedDiagramKind, inspectDiagramSource, renderMermaidDiagram, sanitizeMermaidSvg, enqueueDiagramRender } from './diagrams-renderer';
export type { DiagramDiagnostic, DiagramTheme, SupportedDiagramKind } from './diagrams-renderer';
export type { EditorPlugin, PluginMarkdownCodec, PluginMarkdownContext, PluginTarget } from './types';
