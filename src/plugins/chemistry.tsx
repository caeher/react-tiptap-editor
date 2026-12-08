import { Node, type AnyExtension, type Editor as TiptapEditor, type JSONContent } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Check, Copy, Pencil, RotateCw, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import type { EditorTheme } from '../components/editor/EditorConfig';
import type { EditorPlugin, MarkdownToken, PluginMarkdownCodec, PluginTarget } from './types';
import { createRendererLoader } from './renderer';

export const PLUGIN_ID = 'chemistry' as const;
export type ChemicalKind = 'molecule' | 'reaction';
export type ChemicalRenderer = 'svg' | 'canvas';

export interface ChemistryPluginOptions {
  /** Enable SMILES structure blocks. Defaults to true. */
  readonly structures?: boolean;
  /** Reuse mathPlugin's KaTeX nodes to enable the mhchem \ce and \pu commands. */
  readonly formulas?: boolean;
  /** Molecules support both renderers. Reactions always use SVG. Defaults to SVG. */
  readonly renderer?: ChemicalRenderer;
  /** Color theme used by the renderer. Defaults to the editor theme. */
  readonly theme?: EditorTheme;
  /** Maximum SMILES source length before parsing. Defaults to 20,000 characters. */
  readonly maxInputLength?: number;
  /** Called on a local render failure; the original SMILES remains in the document. */
  readonly onRenderError?: (error: Error, smiles: string) => void;
}

interface StructureAttrs {
  readonly smiles: string;
  readonly kind: ChemicalKind;
  readonly label: string | null;
  readonly alt: string | null;
  readonly renderer: ChemicalRenderer;
}

interface StructureNodeViewProps extends NodeViewProps {
  readonly maxInputLength: number;
  readonly themeOverride?: EditorTheme;
  readonly onRenderError?: ChemistryPluginOptions['onRenderError'];
}

type SmilesDrawerModule = typeof import('smiles-drawer')['default'];

const loadSmilesDrawer = createRendererLoader(async () => (await import('smiles-drawer')).default);
const DEFAULT_MAX_INPUT_LENGTH = 20_000;
const REACTION_PATTERN = /^[^>\r\n]+>(?:[^>\r\n]+)?>(?:[^>\r\n]+)$/;
const FENCE_OPEN_PATTERN = /^ {0,3}(`{3,}|~{3,})[ \t]*smiles(?:[ \t]+[^\r\n]*)?[ \t]*$/;

export function classifyChemicalSource(smiles: string): ChemicalKind {
  return REACTION_PATTERN.test(smiles) ? 'reaction' : 'molecule';
}

function lineEnd(source: string, start: number): number {
  const newline = source.indexOf('\n', start);
  return newline < 0 ? source.length : newline;
}

function tokenizeStructure(source: string, offset: number): MarkdownToken | null {
  const openingEnd = lineEnd(source, offset);
  const opening = source.slice(offset, openingEnd).replace(/\r$/, '');
  const match = FENCE_OPEN_PATTERN.exec(opening);
  if (!match || openingEnd === source.length) return null;

  const fence = match[1];
  const marker = fence[0];
  const contentStart = openingEnd + 1;
  let cursor = contentStart;
  while (cursor <= source.length) {
    const end = lineEnd(source, cursor);
    const line = source.slice(cursor, end).replace(/\r$/, '');
    const closing = new RegExp(`^ {0,3}${marker === '`' ? '`' : '~'}{${fence.length},}[ \\t]*$`);
    const afterLine = end < source.length ? end + 1 : end;
    if (closing.test(line)) {
      let smiles = source.slice(contentStart, cursor);
      if (smiles.endsWith('\r\n')) smiles = smiles.slice(0, -2);
      else if (smiles.endsWith('\n')) smiles = smiles.slice(0, -1);
      const endWithBreak = afterLine;
      const tokenSource = source.slice(offset, endWithBreak);
      return {
        source: tokenSource,
        start: offset,
        end: endWithBreak,
        value: { smiles, kind: classifyChemicalSource(smiles) } satisfies Pick<StructureAttrs, 'smiles' | 'kind'>,
      };
    }
    if (end === source.length) break;
    cursor = end + 1;
  }
  return null;
}

function fenceFor(smiles: string): string {
  let longest = 2;
  for (const line of smiles.split(/\r?\n/)) {
    const match = /^ {0,3}(`{3,})/.exec(line);
    if (match) longest = Math.max(longest, match[1].length);
  }
  return '`'.repeat(longest + 1);
}

function serializeStructure(node: JSONContent): string {
  const attrs = node.attrs as Partial<StructureAttrs> | undefined;
  const smiles = String(attrs?.smiles ?? '');
  const fence = fenceFor(smiles);
  return `${fence}smiles\n${smiles}${smiles.endsWith('\n') ? '' : '\n'}${fence}`;
}

function sourceFromElement(element: HTMLElement): StructureAttrs {
  const smiles = element.getAttribute('data-smiles') ?? element.textContent ?? '';
  const renderer = element.getAttribute('data-renderer') === 'canvas' ? 'canvas' : 'svg';
  return {
    smiles,
    kind: classifyChemicalSource(smiles),
    label: element.getAttribute('data-label'),
    alt: element.getAttribute('data-alt'),
    renderer,
  };
}

function createStructureNode(options: ChemistryPluginOptions, maxInputLength: number): AnyExtension {
  return Node.create({
    name: 'scientificChemicalStructure',
    group: 'block figureBody',
    atom: true,
    selectable: true,
    draggable: false,
    addAttributes() {
      return {
        smiles: { default: '' },
        kind: { default: 'molecule', validate: (value: unknown) => value === 'molecule' || value === 'reaction' },
        label: { default: null },
        alt: { default: null },
        renderer: { default: options.renderer ?? 'svg', validate: (value: unknown) => value === 'svg' || value === 'canvas' },
      };
    },
    parseHTML() {
      return [{ tag: 'figure[data-te-chemical-structure]', getAttrs: (element) => sourceFromElement(element as HTMLElement) }];
    },
    renderHTML({ node }) {
      const attrs = node.attrs as StructureAttrs;
      return ['figure', {
        'data-te-chemical-structure': '',
        'data-smiles': attrs.smiles,
        'data-kind': attrs.kind,
        'data-renderer': attrs.renderer,
        ...(attrs.label ? { 'data-label': attrs.label } : {}),
        ...(attrs.alt ? { 'data-alt': attrs.alt } : {}),
        'aria-label': attrs.alt || attrs.label || `${attrs.kind === 'reaction' ? 'Chemical reaction' : 'Chemical structure'} source: ${attrs.smiles}`,
        class: 'te-chemistry-source',
      }, attrs.smiles];
    },
    addNodeView() {
      return ReactNodeViewRenderer((props) => <StructureNodeView {...props} maxInputLength={maxInputLength} themeOverride={options.theme} onRenderError={options.onRenderError} />);
    },
  });
}

function readTheme(editor: TiptapEditor, override?: EditorTheme): 'light' | 'dark' {
  const theme = override ?? editor.view.dom.closest<HTMLElement>('[data-theme]')?.dataset.theme ?? 'system';
  if (theme === 'light' || theme === 'dark') return theme;
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function useChemicalTheme(editor: TiptapEditor, override?: EditorTheme): 'light' | 'dark' {
  const [theme, setTheme] = useState(() => readTheme(editor, override));
  useEffect(() => {
    const root = editor.view.dom.closest<HTMLElement>('[data-theme]');
    const update = () => setTheme(readTheme(editor, override));
    update();
    const observer = root && typeof MutationObserver !== 'undefined'
      ? new MutationObserver(update)
      : null;
    observer?.observe(root!, { attributes: true, attributeFilter: ['data-theme'] });
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    media?.addEventListener?.('change', update);
    return () => {
      observer?.disconnect();
      media?.removeEventListener?.('change', update);
    };
  }, [editor, override]);
  return theme;
}

// eslint-disable-next-line react-refresh/only-export-components
function StructureNodeView({ node, editor, updateAttributes, maxInputLength, themeOverride, onRenderError }: StructureNodeViewProps) {
  const smiles = String(node.attrs.smiles ?? '');
  const kind = node.attrs.kind === 'reaction' ? 'reaction' : 'molecule';
  const renderer = node.attrs.renderer === 'canvas' ? 'canvas' : 'svg';
  const label = typeof node.attrs.label === 'string' ? node.attrs.label : '';
  const alt = typeof node.attrs.alt === 'string' ? node.attrs.alt : '';
  const editable = editor.isEditable;
  const theme = useChemicalTheme(editor, themeOverride);
  const targetRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const rendererRef = useRef<SmilesDrawerModule | null>(null);
  const reportedErrorRef = useRef<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draft, setDraft] = useState(smiles);
  const dialogId = useId();
  const [copyStatus, setCopyStatus] = useState('');
  const [renderState, setRenderState] = useState<{ status: 'source' | 'loading' | 'ready' | 'error'; error?: Error }>({ status: 'source' });
  const inputLimitError = useMemo(() => smiles.length > maxInputLength
    ? new Error(`SMILES source exceeds the ${maxInputLength.toLocaleString()} character limit.`)
    : null, [maxInputLength, smiles]);
  const visibleRenderState = inputLimitError ? { status: 'error' as const, error: inputLimitError } : renderState;

  useEffect(() => {
    let active = true;
    if (inputLimitError) {
      rendererRef.current = null;
      return () => { active = false; };
    }
    if (typeof window === 'undefined') return () => { active = false; };
    queueMicrotask(() => { if (active) setRenderState({ status: 'loading' }); });
    void loadSmilesDrawer().then((rendererEngine) => {
      if (!active) return;
      rendererRef.current = rendererEngine;
      setRenderState({ status: 'ready' });
    }).catch((reason: unknown) => {
      if (!active) return;
      const error = reason instanceof Error ? reason : new Error(String(reason));
      setRenderState({ status: 'error', error });
    });
    return () => { active = false; };
  }, [inputLimitError, maxInputLength, smiles]);

  useEffect(() => {
    let active = true;
    const target = targetRef.current;
    const engine = rendererRef.current;
    if (!target) return;
    target.replaceChildren();
    if (renderState.status !== 'ready' || !engine || inputLimitError) {
      return () => target.replaceChildren();
    }
    try {
      const options = { width: 720, height: 360, padding: 28, compactDrawing: false, bondLength: 32 };
      let rendered: SVGSVGElement | HTMLCanvasElement;
      const actualRenderer = kind === 'reaction' ? 'svg' : renderer;
      if (kind === 'reaction') {
        const reaction = engine.ReactionParser.parse(smiles);
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        rendered = new engine.ReactionDrawer({}, options).draw(reaction, svg, theme) as SVGSVGElement;
        rendered.setAttribute('role', 'img');
        rendered.setAttribute('aria-label', alt || label || `Chemical reaction: ${smiles}`);
        rendered.setAttribute('viewBox', rendered.getAttribute('viewBox') || '0 0 720 360');
        rendered.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      } else {
        const graph = engine.Parser.parse(smiles);
        if (actualRenderer === 'canvas') {
          const canvas = document.createElement('canvas');
          canvas.width = options.width;
          canvas.height = options.height;
          new engine.Drawer(options).draw(graph, canvas, theme);
          canvas.setAttribute('role', 'img');
          canvas.setAttribute('aria-label', alt || label || `Chemical structure: ${smiles}`);
          rendered = canvas;
        } else {
          const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          rendered = new engine.SvgDrawer(options).draw(graph, svg, theme);
          rendered.setAttribute('role', 'img');
          rendered.setAttribute('aria-label', alt || label || `Chemical structure: ${smiles}`);
          if (!rendered.hasAttribute('viewBox')) rendered.setAttribute('viewBox', '0 0 720 360');
          rendered.setAttribute('preserveAspectRatio', 'xMidYMid meet');
        }
      }
      rendered.classList.add('te-chemistry-rendered');
      target.append(rendered);
      reportedErrorRef.current = null;
    } catch (reason) {
      const error = reason instanceof Error ? reason : new Error(String(reason));
      queueMicrotask(() => { if (active) setRenderState({ status: 'error', error }); });
    }
    return () => { active = false; target.replaceChildren(); };
  }, [alt, inputLimitError, kind, label, maxInputLength, renderState.status, renderer, smiles, theme]);

  useEffect(() => {
    if (visibleRenderState.status !== 'error' || !visibleRenderState.error) return;
    if (reportedErrorRef.current === smiles) return;
    reportedErrorRef.current = smiles;
    onRenderError?.(visibleRenderState.error, smiles);
  }, [onRenderError, smiles, visibleRenderState.error, visibleRenderState.status]);

  useEffect(() => {
    if (dialogOpen) textareaRef.current?.focus();
  }, [dialogOpen]);

  const closeDialog = () => {
    setDialogOpen(false);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };
  const save = () => {
    if (!editor.isEditable || editor.isDestroyed) return;
    updateAttributes({ smiles: draft, kind: classifyChemicalSource(draft) });
    closeDialog();
  };
  const onDialogKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeDialog();
    } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.stopPropagation();
      save();
    }
  };
  const copySource = async () => {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(smiles);
      else {
        const field = document.createElement('textarea');
        field.value = smiles;
        field.setAttribute('readonly', '');
        field.style.position = 'fixed';
        field.style.opacity = '0';
        document.body.append(field);
        field.select();
        const copied = document.execCommand('copy');
        field.remove();
        if (!copied) throw new Error('Clipboard copy was rejected.');
      }
      setCopyStatus('SMILES source copied.');
    } catch {
      setCopyStatus('Could not copy SMILES source.');
    }
  };
  const retryRenderer = () => {
    rendererRef.current = null;
    setRenderState({ status: 'source' });
    void loadSmilesDrawer().then((engine) => {
      rendererRef.current = engine;
      setRenderState({ status: 'ready' });
    }).catch((reason: unknown) => setRenderState({ status: 'error', error: reason instanceof Error ? reason : new Error(String(reason)) }));
  };
  const statusMessage = visibleRenderState.status === 'loading'
    ? 'Loading chemical renderer…'
    : visibleRenderState.status === 'error'
      ? `${visibleRenderState.error?.message || 'Chemical structure could not be rendered.'} Source is preserved.${inputLimitError ? '' : ' If the renderer package is missing, install smiles-drawer@^2.4.2 and retry.'}`
      : '';

  return (
    <NodeViewWrapper as="figure" className={`te-chemistry-node te-chemistry-node--${kind}`} contentEditable={false} data-te-chemical-structure="" data-kind={kind}>
      <div className="te-chemistry-render-target" ref={targetRef} aria-label={alt || label || `${kind === 'reaction' ? 'Chemical reaction' : 'Chemical structure'} rendering`} />
      {statusMessage && <p className="te-chemistry-status" role={visibleRenderState.status === 'error' ? 'alert' : 'status'}>{statusMessage}</p>}
      <code className="te-chemistry-source" aria-label={`${kind === 'reaction' ? 'Reaction' : 'SMILES'} source`}>{smiles || 'Empty SMILES source'}</code>
      <div className="te-chemistry-actions">
        <button type="button" className="te-chemistry-action" aria-label="Copy SMILES source" title="Copy SMILES source" onMouseDown={(event) => event.preventDefault()} onClick={() => void copySource()}><Copy size={14} aria-hidden="true" /></button>
        {editable && <button ref={triggerRef} type="button" className="te-chemistry-action" aria-label={`Edit ${kind} SMILES`} title="Edit SMILES source" onMouseDown={(event) => event.preventDefault()} onClick={() => { setDraft(smiles); setDialogOpen(true); }}><Pencil size={14} aria-hidden="true" /></button>}
      </div>
      <span className="te-chemistry-copy-status" role="status" aria-live="polite">{copyStatus}</span>
      {visibleRenderState.status === 'error' && !inputLimitError && editable && <button type="button" className="te-chemistry-retry" onClick={retryRenderer}><RotateCw size={14} aria-hidden="true" /> Retry renderer</button>}
      {dialogOpen && typeof document !== 'undefined' && createPortal(
        <div className="te-chemistry-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDialog(); }}>
          <section className="te-chemistry-dialog" role="dialog" aria-modal="true" aria-labelledby={`${dialogId}-title`} onKeyDown={onDialogKeyDown}>
            <h3 id={`${dialogId}-title`}>Edit {kind} SMILES</h3>
            <label htmlFor={`${dialogId}-source`}>SMILES source</label>
            <textarea id={`${dialogId}-source`} ref={textareaRef} value={draft} onChange={(event) => setDraft(event.target.value)} spellCheck={false} />
            <p>Enter edits source; Ctrl+Enter (or ⌘+Enter) saves. Escape cancels.</p>
            <div className="te-chemistry-dialog-actions">
              <button type="button" onClick={closeDialog}><X size={16} aria-hidden="true" /> Cancel</button>
              <button type="button" onClick={save}><Check size={16} aria-hidden="true" /> Save</button>
            </div>
          </section>
        </div>,
        document.body,
      )}
    </NodeViewWrapper>
  );
}

function createStructureCodec(renderer: ChemicalRenderer): PluginMarkdownCodec {
  return {
    name: 'scientificChemicalStructure',
    priority: 120,
    tokenize(source, context) { return context.mode === 'block' ? tokenizeStructure(source, context.offset) : null; },
    parse(token) {
      const value = token.value as Pick<StructureAttrs, 'smiles' | 'kind'>;
      return { type: 'scientificChemicalStructure', attrs: { ...value, label: null, alt: null, renderer } };
    },
    serialize: serializeStructure,
  };
}

function moleculeTarget(editor: TiptapEditor): readonly PluginTarget[] {
  const targets: PluginTarget[] = [];
  let number = 0;
  editor.state.doc.descendants((node, position) => {
    if (node.type.name !== 'scientificChemicalStructure' || typeof node.attrs.label !== 'string' || !/^[A-Za-z0-9_-]+$/.test(node.attrs.label)) return;
    number += 1;
    targets.push({ id: `chem:${node.attrs.label}`, kind: 'molecule', position, title: String(node.attrs.alt || node.attrs.smiles || ''), number });
  });
  return targets;
}

export function chemistryPlugin(input: ChemistryPluginOptions = {}): EditorPlugin {
  const options: ChemistryPluginOptions = { ...input };
  const structures = options.structures ?? true;
  const formulas = options.formulas ?? false;
  const renderer = options.renderer ?? 'svg';
  const maxInputLength = options.maxInputLength ?? DEFAULT_MAX_INPUT_LENGTH;
  if (renderer !== 'svg' && renderer !== 'canvas') throw new Error('chemistryPlugin renderer must be "svg" or "canvas".');
  if (options.theme && !['light', 'dark', 'system'].includes(options.theme)) throw new Error('chemistryPlugin theme must be "light", "dark", or "system".');
  if (!Number.isSafeInteger(maxInputLength) || maxInputLength < 1 || maxInputLength > 1_000_000) {
    throw new Error('chemistryPlugin maxInputLength must be an integer from 1 to 1,000,000.');
  }
  const structureNode = structures ? createStructureNode(options, maxInputLength) : null;
  const codec = structures ? createStructureCodec(renderer) : null;
  return {
    apiVersion: 1,
    id: PLUGIN_ID,
    ...(formulas ? { requires: ['math'] } : {}),
    capabilities: [...(formulas ? ['mhchem'] : []), ...(structures ? ['figureBody'] : [])],
    extensions: () => structureNode ? [structureNode] : [],
    markdown(registry) { if (codec) registry.registerBlock(codec); },
    targetProviders: structures ? [{ id: 'structures', getTargets: moleculeTarget }] : [],
    toolbarItems: () => structures ? [{
      id: 'insert-structure',
      label: 'Insert chemical structure',
      run(editor) {
        if (!editor.isEditable || editor.isDestroyed) return;
        editor.commands.insertContent({ type: 'scientificChemicalStructure', attrs: { smiles: 'c1ccccc1', kind: 'molecule', renderer } });
      },
      isEnabled: (editor) => editor.isEditable && !editor.isDestroyed,
    }] : [],
    slashItems: () => structures ? [{
      id: 'structure',
      title: 'Chemical structure',
      keywords: ['chemistry', 'smiles', 'molecule', 'reaction'],
      run({ editor, range, transaction }) {
        if (!editor.isEditable || editor.isDestroyed) return false;
        transaction.replaceRangeWith(range.from, range.from, editor.schema.nodes.scientificChemicalStructure.create({ smiles: 'c1ccccc1', kind: 'molecule', renderer }));
      },
    }] : [],
    styles: ['/plugins/chemistry/style'],
  };
}

export type { EditorPlugin, PluginTarget } from './types';
