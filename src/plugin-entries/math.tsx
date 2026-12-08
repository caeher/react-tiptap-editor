import { Node, type Editor as TiptapEditor, type JSONContent } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Check, Copy, Pencil, RotateCw, Sigma, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import type { KatexOptions } from 'katex';
import type { EditorPlugin, MarkdownToken, PluginMarkdownCodec, PluginTarget } from '../plugins/types';
import { createPluginRendererState, createRendererLoader } from '../plugins/renderer';

export const PLUGIN_ID = 'math' as const;

export interface MathPluginOptions {
  /** KaTeX macros are copied for every render so definitions cannot leak across formulas or editors. */
  readonly macros?: KatexOptions['macros'];
  /** Called when a TeX expression cannot be rendered. The original source remains in the document. */
  readonly onRenderError?: (error: Error, latex: string) => void;
}

type MathNodeName = 'scientificMathInline' | 'scientificMathBlock';
type MathEngine = typeof import('katex');
type RendererState = ReturnType<typeof createPluginRendererState<MathEngine>>;

interface MathNodeViewProps extends NodeViewProps {
  readonly mathOptions: MathPluginOptions;
  readonly mhchemEnabled: boolean;
}

interface MathAttrs {
  readonly latex: string;
  readonly label: string | null;
}

const loadKatex = createRendererLoader(() => import('katex'));
const loadKatexWithMhchem = createRendererLoader(async () => {
  const katex = await import('katex');
  await import('katex/contrib/mhchem');
  return katex;
});

function usesMhchem(latex: string): boolean {
  return /\\(?:ce|pu)\s*\{/.test(latex);
}

function isEscaped(source: string, index: number): boolean {
  let slashes = 0;
  for (let cursor = index - 1; cursor >= 0 && source[cursor] === '\\'; cursor -= 1) slashes += 1;
  return slashes % 2 === 1;
}

function tokenizeInlineMath(source: string, offset: number): MarkdownToken | null {
  if (source[offset] !== '$' || source[offset + 1] === '$' || isEscaped(source, offset)) return null;
  const first = source[offset + 1];
  if (!first || /\s/.test(first) || /\d/.test(first)) return null;

  for (let cursor = offset + 2; cursor < source.length; cursor += 1) {
    const character = source[cursor];
    if (character === '\n' || character === '\r') return null;
    if (character !== '$' || isEscaped(source, cursor)) continue;
    const before = source[cursor - 1];
    const after = source[cursor + 1];
    if (!before || /\s/.test(before) || after === '$' || (after !== undefined && /\d/.test(after))) return null;
    const end = cursor + 1;
    return { source: source.slice(offset, end), start: offset, end, value: source.slice(offset + 1, cursor) };
  }
  return null;
}

function tokenizeBlockMath(source: string, offset: number): (MarkdownToken & { value: { latex: string; label: string | null } }) | null {
  const remaining = source.slice(offset);
  const firstBreak = remaining.indexOf('\n');
  if (firstBreak < 0) return null;
  const opening = remaining.slice(0, firstBreak).replace(/\r$/, '');
  const openingMatch = /^\$\$(?:[ \t]+\{#(eq:[A-Za-z0-9_-]+)\})?[ \t]*$/.exec(opening);
  if (!openingMatch) return null;

  let lineStart = firstBreak + 1;
  while (lineStart <= remaining.length) {
    const lineBreak = remaining.indexOf('\n', lineStart);
    const lineEnd = lineBreak < 0 ? remaining.length : lineBreak;
    const line = remaining.slice(lineStart, lineEnd).replace(/\r$/, '');
    if (/^\$\$[ \t]*$/.test(line)) {
      const end = lineStart + line.length;
      const latex = remaining.slice(firstBreak + 1, lineStart).replace(/\r?\n$/, '');
      return {
        source: source.slice(offset, offset + end),
        start: offset,
        end: offset + end,
        value: { latex, label: openingMatch[1] ?? null },
      };
    }
    if (lineBreak < 0) break;
    lineStart = lineBreak + 1;
  }
  return null;
}

function serializeInline(node: JSONContent): string {
  const attrs = node.attrs as MathAttrs | undefined;
  return `$${String(attrs?.latex ?? '')}$`;
}

function serializeBlock(node: JSONContent): string {
  const attrs = node.attrs as MathAttrs | undefined;
  const latex = String(attrs?.latex ?? '');
  const label = attrs?.label ? ` {#${attrs.label}}` : '';
  return `$$${label}\n${latex}\n$$`;
}

function getAttrs(element: HTMLElement): MathAttrs {
  return {
    latex: element.getAttribute('data-latex') ?? element.textContent ?? '',
    label: element.getAttribute('data-label') || null,
  };
}

function createMathNode(name: MathNodeName, inline: boolean, options: MathPluginOptions, mhchemEnabled: boolean) {
  return Node.create({
    name,
    inline,
    group: inline ? 'inline' : 'block',
    atom: true,
    selectable: true,
    draggable: false,
    addAttributes() {
      return {
        latex: { default: '' },
        label: { default: null },
      };
    },
    parseHTML() {
      return [{ tag: inline ? 'span[data-te-math-inline]' : 'div[data-te-math-block]', getAttrs: (element) => getAttrs(element as HTMLElement) }];
    },
    renderHTML({ node }) {
      const attrs = node.attrs as MathAttrs;
      const tag = inline ? 'span' : 'div';
      return [tag, {
        [inline ? 'data-te-math-inline' : 'data-te-math-block']: '',
        'data-latex': attrs.latex,
        ...(attrs.label ? { 'data-label': attrs.label } : {}),
        'aria-label': `${inline ? 'Inline' : 'Block'} equation source${attrs.label ? ` ${attrs.label}` : ''}`,
        class: `te-math-source te-math-source--${inline ? 'inline' : 'block'}`,
      }, attrs.latex];
    },
    addNodeView() {
      return ReactNodeViewRenderer((props) => <MathNodeView {...props} mathOptions={options} mhchemEnabled={mhchemEnabled} />);
    },
  });
}

function cloneMacros(macros: KatexOptions['macros']): KatexOptions['macros'] {
  if (!macros) return undefined;
  return Object.fromEntries(Object.entries(macros).map(([name, definition]) => [
    name,
    definition && typeof definition === 'object' ? { ...definition } : definition,
  ]));
}

function copyText(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  if (typeof document === 'undefined') return Promise.reject(new Error('Clipboard is not available in this environment.'));
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.append(field);
  field.select();
  const copied = document.execCommand('copy');
  field.remove();
  return copied ? Promise.resolve() : Promise.reject(new Error('Clipboard copy was rejected.'));
}

// eslint-disable-next-line react-refresh/only-export-components
function MathNodeView({ node, editor, updateAttributes, mathOptions, mhchemEnabled }: MathNodeViewProps) {
  const inline = node.type.name === 'scientificMathInline';
  const latex = String(node.attrs.latex ?? '');
  const label = (node.attrs.label as string | null) ?? null;
  const editable = editor.isEditable;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const rendererRef = useRef<RendererState | null>(null);
  const reportedErrorRef = useRef<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const dialogId = useId();
  const [draft, setDraft] = useState(latex);
  const [copyStatus, setCopyStatus] = useState('');
  const [rendererState, setRendererState] = useState<{ status: 'source' | 'loading' | 'ready' | 'error'; renderer?: MathEngine; error?: Error }>({ status: 'source' });
  const labelledTagConflict = Boolean(label && /\\tag\*?\s*\{/.test(latex));
  const onRenderError = mathOptions.onRenderError;

  useEffect(() => {
    const loader = mhchemEnabled && usesMhchem(latex) ? loadKatexWithMhchem : loadKatex;
    const state = createPluginRendererState({ source: latex, loadRenderer: loader });
    rendererRef.current = state;
    const unsubscribe = state.subscribe(() => {
      const snapshot = state.getSnapshot();
      setRendererState({ status: snapshot.status, renderer: snapshot.renderer, error: snapshot.error });
    });
    void state.load();
    return () => {
      unsubscribe();
      state.dispose();
      if (rendererRef.current === state) rendererRef.current = null;
    };
  }, [latex, mhchemEnabled]);

  useEffect(() => {
    if (!dialogOpen) return;
    textareaRef.current?.focus();
  }, [dialogOpen]);

  const rendered = useMemo(() => {
    if (labelledTagConflict) return { source: latex, error: new Error('An equation label cannot be combined with a KaTeX \\tag command.') };
    if (usesMhchem(latex) && !mhchemEnabled) return { source: latex, error: new Error('mhchem is not enabled. Add chemistryPlugin({ formulas: true }) alongside mathPlugin().') };
    if (rendererState.status !== 'ready' || !rendererState.renderer) return null;
    try {
      const html = rendererState.renderer.renderToString(latex, {
        displayMode: !inline,
        output: 'htmlAndMathml',
        trust: false,
        throwOnError: true,
        maxExpand: 1000,
        maxSize: 20,
        macros: cloneMacros(mathOptions.macros),
      });
      return { source: latex, html };
    } catch (reason) {
      const error = reason instanceof Error ? reason : new Error(String(reason));
      return { source: latex, error };
    }
  }, [inline, labelledTagConflict, latex, mathOptions.macros, mhchemEnabled, rendererState]);

  useEffect(() => {
    if (!rendered?.error) {
      if (rendered?.html) reportedErrorRef.current = null;
      return;
    }
    if (reportedErrorRef.current === latex) return;
    reportedErrorRef.current = latex;
    onRenderError?.(rendered.error, latex);
  }, [latex, onRenderError, rendered]);

  const openDialog = () => {
    if (!editable) return;
    setDraft(latex);
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const save = () => {
    if (!editor.isEditable || editor.isDestroyed) return;
    updateAttributes({ latex: draft });
    closeDialog();
  };

  const handleDialogKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeDialog();
      return;
    }
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.stopPropagation();
      save();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = event.currentTarget.querySelectorAll<HTMLElement>('textarea, button:not([disabled])');
    const first = focusable.item(0);
    const last = focusable.item(focusable.length - 1);
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const copySource = async () => {
    try {
      await copyText(latex);
      setCopyStatus('LaTeX source copied.');
    } catch {
      setCopyStatus('Could not copy LaTeX source.');
    }
  };

  const retryRenderer = () => { void rendererRef.current?.load(); };
  const viewTag = inline ? 'span' : 'div';
  const html = rendered?.source === latex ? rendered.html : undefined;
  const renderError = rendered?.source === latex ? rendered.error : undefined;
  const errorMessage = renderError?.message;
  const loading = rendererState.status === 'source' || rendererState.status === 'loading';

  return (
    <NodeViewWrapper
      as={viewTag}
      className={`te-math-node te-math-node--${inline ? 'inline' : 'block'}`}
      contentEditable={false}
      {...(inline ? { 'data-te-math-inline': '' } : { 'data-te-math-block': '' })}
    >
      <span className="te-math-expression">
        {html !== undefined
          ? <span className="te-math-rendered" dangerouslySetInnerHTML={{ __html: html }} />
          : <code className="te-math-source" aria-label={`LaTeX source${label ? ` ${label}` : ''}`}>{latex || (inline ? '∅' : 'Empty equation')}</code>}
        {loading && <span className="te-math-status" role="status">Loading KaTeX…</span>}
        {rendererState.status === 'error' && <span className="te-math-status" role="alert">KaTeX could not be loaded. The LaTeX source is preserved.</span>}
        {errorMessage && <span className="te-math-status" role="alert">Equation could not be rendered: {errorMessage}</span>}
      </span>
      {label && <span className="te-math-label" aria-label={`Equation label ${label}`}>{label}</span>}
      <span className="te-math-actions">
        <button type="button" className="te-math-action" aria-label="Copy LaTeX source" title="Copy LaTeX source" onMouseDown={(event) => event.preventDefault()} onClick={() => void copySource()}>
          <Copy size={14} aria-hidden="true" />
        </button>
        {editable && <button ref={triggerRef} type="button" className="te-math-action" aria-label={`Edit ${inline ? 'inline' : 'block'} equation`} title="Edit equation" onMouseDown={(event) => event.preventDefault()} onClick={openDialog}>
          <Pencil size={14} aria-hidden="true" />
        </button>}
      </span>
      <span className="te-math-copy-status" role="status" aria-live="polite">{copyStatus}</span>
      {rendererState.status === 'error' && editable && <button type="button" className="te-math-retry" onClick={retryRenderer}><RotateCw size={14} aria-hidden="true" /> Retry KaTeX</button>}
      {dialogOpen && typeof document !== 'undefined' && createPortal(
        <div className="te-math-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDialog(); }}>
          <section className="te-math-dialog" role="dialog" aria-modal="true" aria-labelledby={`${dialogId}-title`} onKeyDown={handleDialogKeyDown}>
            <h3 id={`${dialogId}-title`}>Edit {inline ? 'inline' : 'block'} equation</h3>
            <label htmlFor={`${dialogId}-source`}>LaTeX source</label>
            <textarea id={`${dialogId}-source`} ref={textareaRef} value={draft} onChange={(event) => setDraft(event.target.value)} spellCheck={false} />
            <p className="te-math-dialog-hint">Enter inserts a line break. Ctrl+Enter (or ⌘+Enter) saves. Escape cancels.</p>
            <div className="te-math-dialog-actions">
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

function createMathCodecs(): { inline: PluginMarkdownCodec; block: PluginMarkdownCodec } {
  const inline: PluginMarkdownCodec = {
    name: 'scientificMathInline',
    priority: 100,
    tokenize(source, context) { return tokenizeInlineMath(source, context.offset); },
    parse(token) { return { type: 'scientificMathInline', attrs: { latex: String(token.value ?? ''), label: null } }; },
    serialize: serializeInline,
  };
  const block: PluginMarkdownCodec = {
    name: 'scientificMathBlock',
    priority: 100,
    tokenize(source, context) { return tokenizeBlockMath(source, context.offset); },
    parse(token) {
      const value = token.value as { latex: string; label: string | null };
      return { type: 'scientificMathBlock', attrs: value };
    },
    serialize: serializeBlock,
  };
  return { inline, block };
}

function findMathTargets(editor: TiptapEditor): readonly PluginTarget[] {
  const targets: PluginTarget[] = [];
  let number = 0;
  editor.state.doc.descendants((node, position) => {
    if (node.type.name !== 'scientificMathBlock' || typeof node.attrs.label !== 'string' || !/^eq:[A-Za-z0-9_-]+$/.test(node.attrs.label)) return;
    number += 1;
    targets.push({ id: node.attrs.label, kind: 'equation', position, title: String(node.attrs.latex ?? ''), number });
  });
  return targets;
}

function createMathJson(name: MathNodeName, latex: string, label: string | null = null): JSONContent {
  return { type: name, attrs: { latex, label } };
}

export function mathPlugin(options: MathPluginOptions = {}): EditorPlugin {
  const codecs = createMathCodecs();
  return {
    apiVersion: 1,
    id: PLUGIN_ID,
    extensions(context) {
      const mhchemEnabled = context.capabilities.has('mhchem');
      return [
        createMathNode('scientificMathInline', true, options, mhchemEnabled),
        createMathNode('scientificMathBlock', false, options, mhchemEnabled),
      ];
    },
    markdown(registry) {
      registry.registerInline(codecs.inline);
      registry.registerBlock(codecs.block);
    },
    slashItems: () => [
      {
        id: 'inline',
        title: 'Inline equation',
        keywords: ['math', 'latex', 'equation', 'formula'],
        run: ({ editor, range, transaction }) => {
          if (!editor.isEditable || editor.isDestroyed) return false;
          const node = editor.schema.nodes.scientificMathInline.create({ latex: 'x^2', label: null });
          transaction.insert(range.from, node);
        },
      },
      {
        id: 'block',
        title: 'Block equation',
        keywords: ['math', 'latex', 'equation', 'formula', 'display'],
        run: ({ editor, range, transaction }) => {
          if (!editor.isEditable || editor.isDestroyed) return false;
          const node = editor.schema.nodes.scientificMathBlock.create({ latex: '\\int_0^1 x^2\\,dx', label: null });
          transaction.replaceRangeWith(range.from, range.from, node);
        },
      },
    ],
    toolbarItems: () => [
      {
        id: 'insert-inline',
        label: 'Insert inline equation',
        icon: <Sigma size={18} aria-hidden="true" />,
        run(editor) {
          if (!editor.isEditable || editor.isDestroyed) return;
          editor.commands.insertContent(createMathJson('scientificMathInline', 'x^2'));
        },
        isEnabled: (editor) => editor.isEditable && !editor.isDestroyed,
      },
      {
        id: 'insert-block',
        label: 'Insert block equation',
        icon: <Sigma size={18} aria-hidden="true" />,
        run(editor) {
          if (!editor.isEditable || editor.isDestroyed) return;
          editor.commands.insertContent(createMathJson('scientificMathBlock', '\\int_0^1 x^2\\,dx'));
        },
        isEnabled: (editor) => editor.isEditable && !editor.isDestroyed,
      },
    ],
    targetProviders: [{ id: 'equations', getTargets: findMathTargets }],
    styles: ['/plugins/math/style'],
  };
}

export type { EditorPlugin, PluginTarget } from '../plugins/types';
