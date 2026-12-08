import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { Editor as TiptapEditor } from '@tiptap/core';
import { expect, test, vi } from 'vitest';
import { createEditorExtensions } from '../src/components/editor/extensions';
import { ContentEditorPreview } from '../src/components/editor/ContentEditorPreview';
import { Editor } from '../src/components/editor/Editor';
import { DEFAULT_EDITOR_CONFIG } from '../src/components/editor/EditorConfig';
import { figuresPlugin } from '../src/plugin-entries/figures';
import {
  DIAGRAM_RENDER_DEBOUNCE_MS,
  diagramsPlugin,
  enqueueDiagramRender,
  getSupportedDiagramKind,
  inspectDiagramSource,
  renderMermaidDiagram,
  sanitizeMermaidSvg,
} from '../src/plugins/diagrams';
import type { EditorPlugin } from '../src/plugins/types';

Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { configurable: true, value: true });

const noCodeConfig = { features: { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false } };

function makeEditor(markdown: string, plugins: readonly EditorPlugin[] = [diagramsPlugin()], config = noCodeConfig) {
  return new TiptapEditor({ extensions: createEditorExtensions({ config, plugins }), content: markdown });
}

function getMarkdown(editor: TiptapEditor) {
  return (editor.storage as { markdown: { getMarkdown: () => string } }).markdown.getMarkdown();
}

function diagrams(editor: TiptapEditor) {
  const found: Array<{ source: string; language: string }> = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name === 'scientificDiagram') found.push(node.attrs as { source: string; language: string });
  });
  return found;
}

async function mount(element: React.ReactNode) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => { root.render(element); });
  return {
    container,
    async rerender(next: React.ReactNode) { await act(async () => root.render(next)); },
    async unmount() { await act(async () => { root.unmount(); }); container.remove(); },
  };
}

async function flush(ms = 20) {
  await act(async () => { await new Promise((resolve) => window.setTimeout(resolve, ms)); });
}

async function waitFor<T extends Element>(selector: string, root: ParentNode = document.body): Promise<T> {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const found = root.querySelector<T>(selector);
    if (found) return found;
    await flush(20);
  }
  throw new Error(`Timed out waiting for ${selector}`);
}

async function click(element: Element) {
  await act(async () => { (element as HTMLElement).click(); });
}

function setTextareaValue(field: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  setter?.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
  field.dispatchEvent(new Event('change', { bubbles: true }));
}

function stubSvgMetrics() {
  const descriptors = new Map<string, PropertyDescriptor | undefined>();
  const methods: Record<string, (...args: unknown[]) => unknown> = {
    getBBox: () => ({ x: 0, y: 0, width: 120, height: 60 }),
    getComputedTextLength: function (this: SVGTextContentElement) { return Math.max(12, (this.textContent?.length ?? 1) * 8); },
    getSubStringLength: (_start: unknown, length: unknown) => Math.max(12, Number(length) * 8),
  };
  for (const [name, method] of Object.entries(methods)) {
    descriptors.set(name, Object.getOwnPropertyDescriptor(SVGElement.prototype, name));
    Object.defineProperty(SVGElement.prototype, name, { configurable: true, value: method });
  }
  return () => {
    for (const [name, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(SVGElement.prototype, name, descriptor);
      else delete (SVGElement.prototype as unknown as Record<string, unknown>)[name];
    }
  };
}

const flowchart = 'flowchart LR\n  A[Collect] --> B[Clean]';
const sequence = 'sequenceDiagram\n  Alice->>Bob: Review the result';
const state = 'stateDiagram-v2\n  [*] --> Draft\n  Draft --> Published';
const er = 'erDiagram\n  AUTHOR ||--o{ BOOK : writes';

test('Mermaid fences parse, serialize and reopen with exact source, longer nested fences, and adjacent text', () => {
  const diagramSource = 'flowchart LR\n  A[Start] --> B[Finish]\n  %% nested fence follows\n`````\n';
  const markdown = `Before.\n\n${'``````'}mermaid\n${diagramSource}${'``````'}\n\nAfter.`;
  const editor = makeEditor(markdown);
  try {
    expect(diagrams(editor)).toEqual([{ source: diagramSource, language: 'mermaid' }]);
    expect(getMarkdown(editor)).toBe(markdown);
    const reopened = makeEditor(getMarkdown(editor));
    try { expect(diagrams(reopened)).toEqual([{ source: diagramSource, language: 'mermaid' }]); }
    finally { reopened.destroy(); }
    expect(editor.getText()).toContain('Before.');
    expect(editor.getText()).toContain('After.');
  } finally { editor.destroy(); }
});

test('SSR keeps diagram source in the document without importing Mermaid', () => {
  vi.doMock('mermaid', () => { throw new Error('Mermaid must not load during SSR'); });
  try {
    const source = `\`\`\`mermaid\n${flowchart}\n\`\`\``;
    const markup = renderToString(<ContentEditorPreview content={source} plugins={[diagramsPlugin()]} config={noCodeConfig} />);
    expect(markup).toContain('tiptap-preview');
    expect(markup).not.toContain('Mermaid must not load during SSR');
  } finally { vi.doUnmock('mermaid'); }
});

test('the mermaid codec wins over Shiki while ordinary fences stay code blocks and the plugin survives codeBlock=false', async () => {
  const source = `\`\`\`mermaid\n${flowchart}\n\`\`\`\n\n\`\`\`ts\nconst answer = 42\n\`\`\``;
  const editor = new TiptapEditor({
    extensions: createEditorExtensions({ config: DEFAULT_EDITOR_CONFIG, plugins: [diagramsPlugin()] }),
    content: source,
  });
  try {
    expect(diagrams(editor)).toHaveLength(1);
    const nodes: string[] = [];
    editor.state.doc.descendants((node) => nodes.push(node.type.name));
    expect(nodes).toContain('codeBlock');
    await flush(100);
  } finally { editor.destroy(); }

  const withoutCodeBlocks = makeEditor(`\`\`\`mermaid\n${flowchart}\n\`\`\``, [diagramsPlugin()], noCodeConfig);
  try {
    expect(withoutCodeBlocks.schema.nodes.codeBlock).toBeUndefined();
    expect(diagrams(withoutCodeBlocks)).toHaveLength(1);
  } finally { withoutCodeBlocks.destroy(); }
});

test('diagram blocks participate in figureBody when combined with the figures plugin', () => {
  const markdown = `:::figure\n\n\`\`\`mermaid\n${flowchart}\n\`\`\`\n\ncaption: Processing stages\n:::`;
  const editor = makeEditor(markdown, [figuresPlugin(), diagramsPlugin()]);
  try {
    expect(editor.schema.nodes.scientificDiagram).toBeDefined();
    const figure = editor.state.doc.content.content.find((node) => node.type.name === 'scientificFigure');
    expect(figure?.childCount).toBe(2);
    expect(figure?.child(0).type.name).toBe('scientificDiagram');
    expect(diagrams(editor)).toHaveLength(1);
    expect(getMarkdown(editor)).toContain(`\`\`\`mermaid\n${flowchart}\n\`\`\``);
    expect(getMarkdown(editor)).toContain('caption: Processing stages');
  } finally { editor.destroy(); }
});

test('Source and Preview tabs are keyboard accessible; save is one undoable edit and cancel leaves Markdown untouched', async () => {
  let live: TiptapEditor | null = null;
  const original = `\`\`\`mermaid\n${flowchart}\n\`\`\``;
  const mounted = await mount(<Editor content={original} plugins={[diagramsPlugin()]} config={noCodeConfig} onEditorReady={(editor) => { if (editor) live = editor; }} />);
  try {
    const sourceTab = await waitFor<HTMLButtonElement>('[role="tab"][aria-selected="false"]', mounted.container);
    await click(sourceTab);
    const field = await waitFor<HTMLTextAreaElement>('textarea[aria-label="Mermaid source"]', mounted.container);
    const changed = 'flowchart LR\n  A[New] --> B[Saved]';
    await act(async () => setTextareaValue(field, changed));
    expect(getMarkdown(live!)).toBe(original);
    await click(mounted.container.querySelector('.te-diagram-actions button:last-child')!);
    expect(diagrams(live!)[0].source).toBe(changed);
    let undoSucceeded = false;
    await act(async () => { undoSucceeded = live!.commands.undo(); });
    expect(undoSucceeded).toBe(true);
    expect(getMarkdown(live!)).toBe(original);

    await click(mounted.container.querySelector('[role="tab"][aria-selected="false"]')!);
    const cancelField = await waitFor<HTMLTextAreaElement>('textarea[aria-label="Mermaid source"]', mounted.container);
    await act(async () => setTextareaValue(cancelField, 'not saved'));
    await click(mounted.container.querySelector('.te-diagram-actions button:first-child')!);
    expect(getMarkdown(live!)).toBe(original);
    expect((mounted.container.querySelector('textarea') as HTMLTextAreaElement).value).toBe(`${flowchart}\n`);

    const sourceTabAgain = mounted.container.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')!;
    await act(async () => sourceTabAgain.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
    expect(mounted.container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe('Preview');
    const previewTabAgain = mounted.container.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')!;
    await act(async () => previewTabAgain.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })));
    expect(mounted.container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe('Source');
  } finally { await mounted.unmount(); live?.destroy(); }
});

test('read-only preview keeps source visible and does not expose edit controls', async () => {
  const markdown = `\`\`\`mermaid\n${flowchart}\n\`\`\``;
  const mounted = await mount(<ContentEditorPreview content={markdown} plugins={[diagramsPlugin()]} config={noCodeConfig} />);
  try {
    await click(await waitFor('[role="tab"][aria-selected="false"]', mounted.container));
    expect(await waitFor('pre[aria-label="Mermaid source"]', mounted.container)).toBeTruthy();
    expect(mounted.container.querySelector('textarea')).toBeNull();
    expect(mounted.container.querySelector('.te-diagram-actions')).toBeNull();
  } finally { await mounted.unmount(); }
});

test('render validation is debounced by 250ms and unsafe directives, frontmatter, actions and limits are rejected', async () => {
  expect(DIAGRAM_RENDER_DEBOUNCE_MS).toBe(250);
  expect(inspectDiagramSource('%%{init: {"securityLevel":"loose"}}%%\n' + flowchart, { maxInputLength: 20_000, maxEdges: 500 })?.code).toBe('configuration');
  expect(inspectDiagramSource(`---\nconfig:\n  securityLevel: loose\n---\n${flowchart}`, { maxInputLength: 20_000, maxEdges: 500 })?.code).toBe('configuration');
  expect(inspectDiagramSource(`${flowchart}\nclick A "https://example.com"`, { maxInputLength: 20_000, maxEdges: 500 })?.code).toBe('action');
  expect(inspectDiagramSource(flowchart, { maxInputLength: 8, maxEdges: 500 })?.code).toBe('size');
  expect(inspectDiagramSource('flowchart LR\n  A-->B\n  B-->C', { maxInputLength: 20_000, maxEdges: 1 })?.code).toBe('edges');
  expect(getSupportedDiagramKind('classDiagram\n  class A')).toBeNull();
  await expect(renderMermaidDiagram({ source: `%%{init: {"securityLevel":"loose"}}%%\n${flowchart}`, id: 'blocked-config', theme: 'light', maxInputLength: 20_000, maxEdges: 500 })).rejects.toThrow(/directives are disabled/);

  vi.useFakeTimers();
  const mounted = await mount(<ContentEditorPreview content={`\`\`\`mermaid\n${flowchart}\n\`\`\``} plugins={[diagramsPlugin()]} config={noCodeConfig} />);
  try {
    expect(mounted.container.textContent).toContain('Preparing diagram preview');
    await act(async () => { await vi.advanceTimersByTimeAsync(DIAGRAM_RENDER_DEBOUNCE_MS - 1); });
    expect(mounted.container.textContent).toContain('Preparing diagram preview');
  } finally {
    await mounted.unmount();
    vi.useRealTimers();
  }
});

test('Mermaid runtime import failures keep the complete editable source and nearby text', async () => {
  vi.doMock('mermaid', () => { throw new Error('simulated missing Mermaid peer'); });
  let live: TiptapEditor | null = null;
  const markdown = `Before.\n\n\`\`\`mermaid\n${flowchart}\n\`\`\`\n\nAfter.`;
  const mounted = await mount(<Editor content={markdown} plugins={[diagramsPlugin()]} config={noCodeConfig} onEditorReady={(editor) => { if (editor) live = editor; }} />);
  try {
    const alert = await waitFor('[role="alert"]', mounted.container);
    expect(alert.textContent).toContain('Source is preserved.');
    expect(getMarkdown(live!)).toBe(markdown);
    expect(mounted.container.textContent).toContain('Before.');
    expect(mounted.container.textContent).toContain('After.');
  } finally {
    vi.doUnmock('mermaid');
    await mounted.unmount();
    live?.destroy();
  }
});

test('real Mermaid renders the four supported grammars; IDs stay unique across theme-isolated renders', async () => {
  const restoreMetrics = stubSvgMetrics();
  try {
    const corpus = [flowchart, sequence, state, er];
    const rendered = await Promise.all(corpus.map((source, index) => renderMermaidDiagram({
      source,
      id: `corpus-${index}`,
      theme: index % 2 ? 'dark' : 'light',
      maxInputLength: 20_000,
      maxEdges: 500,
    })));
    expect(rendered.every((svg) => svg.includes('<svg'))).toBe(true);
    expect(getSupportedDiagramKind(flowchart)).toBe('flowchart');
    expect(getSupportedDiagramKind(sequence)).toBe('sequence');
    expect(getSupportedDiagramKind(state)).toBe('state');
    expect(getSupportedDiagramKind(er)).toBe('er');

    const duplicateSource = 'flowchart LR\n  A[Same] --> B[Graph]';
    const [lightSvg, darkSvg] = await Promise.all([
      renderMermaidDiagram({ source: duplicateSource, id: 'simultaneous-light', theme: 'light', maxInputLength: 20_000, maxEdges: 500 }),
      renderMermaidDiagram({ source: duplicateSource, id: 'simultaneous-dark', theme: 'dark', maxInputLength: 20_000, maxEdges: 500 }),
    ]);
    const allIds = [...lightSvg.matchAll(/\sid="([^"]+)"/g), ...darkSvg.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
    expect(new Set(allIds).size).toBe(allIds.length);
    expect(lightSvg).toContain('simultaneous-light');
    expect(darkSvg).toContain('simultaneous-dark');
  } finally { restoreMetrics(); }
});

test('real DOMPurify strips active SVG content, event handlers, dangerous URLs and external resources', async () => {
  const { default: createDOMPurify } = await import('dompurify');
  const purifier = createDOMPurify(window);
  const unsafe = `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)" id="same"><script>alert(1)</script><foreignObject><img src="https://attacker.test/pixel" /></foreignObject><a href="javascript:alert(1)"><text>Run</text></a><image href="https://attacker.test/image.svg" /><path id="same" onclick="alert(2)" fill="url(https://attacker.test/x)" /><path fill="url(#same)" /></svg>`;
  const cleaned = sanitizeMermaidSvg(unsafe, 'safe-prefix', purifier);
  const parsed = new DOMParser().parseFromString(cleaned, 'image/svg+xml');
  expect(parsed.querySelector('script, foreignObject, image, a')).toBeNull();
  expect(parsed.querySelector('[onload], [onclick]')).toBeNull();
  expect(parsed.querySelector('[href^="javascript:"], [href^="https:"], [fill*="https:"]')).toBeNull();
  expect(parsed.documentElement.getAttribute('id')).toContain('safe-prefix');
  expect(new Set([...parsed.querySelectorAll('[id]')].map((element) => element.id)).size).toBe(parsed.querySelectorAll('[id]').length);
});

test('invalid Mermaid can be saved and preview errors keep its source and neighboring text', async () => {
  let live: TiptapEditor | null = null;
  const original = `Before.\n\n\`\`\`mermaid\n${flowchart}\n\`\`\`\n\nAfter.`;
  const invalidSource = 'flowchart LR\n  A[Incomplete] -->';
  const mounted = await mount(<Editor content={original} plugins={[diagramsPlugin()]} config={noCodeConfig} onEditorReady={(editor) => { if (editor) live = editor; }} />);
  try {
    await click(await waitFor('[role="tab"][aria-selected="false"]', mounted.container));
    const field = await waitFor<HTMLTextAreaElement>('textarea[aria-label="Mermaid source"]', mounted.container);
    await act(async () => setTextareaValue(field, invalidSource));
    await click(mounted.container.querySelector('.te-diagram-actions button:last-child')!);
    const alert = await waitFor('[role="alert"]', mounted.container);
    expect(alert.textContent).toContain('Source is preserved.');
    expect(getMarkdown(live!)).toContain(`\`\`\`mermaid\n${invalidSource}\n\`\`\``);
    expect(getMarkdown(live!)).toContain('Before.');
    expect(getMarkdown(live!)).toContain('After.');
    expect(mounted.container.querySelector('.te-diagram-render-target')?.innerHTML).toBe('');
    let undoSucceeded = false;
    await act(async () => { undoSucceeded = live!.commands.undo(); });
    expect(undoSucceeded).toBe(true);
    expect(getMarkdown(live!)).toBe(original);
  } finally { await mounted.unmount(); live?.destroy(); }
});

test('render queue serializes theme initialization and recovers after a slow or failed prior render', async () => {
  const events: string[] = [];
  let releaseFirst: (() => void) | undefined;
  const first = enqueueDiagramRender(async () => {
    events.push('first:start');
    await new Promise<void>((resolve) => { releaseFirst = resolve; });
    events.push('first:end');
  });
  const second = enqueueDiagramRender(async () => { events.push('second'); });
  await Promise.resolve();
  expect(events).toEqual(['first:start']);
  releaseFirst?.();
  await Promise.all([first, second]);
  expect(events).toEqual(['first:start', 'first:end', 'second']);
  await expect(enqueueDiagramRender(async () => { throw new Error('isolated render failure'); })).rejects.toThrow('isolated render failure');
  await expect(enqueueDiagramRender(async () => 'next render')).resolves.toBe('next render');
});

test('unmount clears the pending debounce timer before it can start a render', async () => {
  vi.useFakeTimers();
  const setTimeoutSpy = vi.spyOn(window, 'setTimeout');
  const clearTimeoutSpy = vi.spyOn(window, 'clearTimeout');
  const mounted = await mount(<ContentEditorPreview content={`\`\`\`mermaid\n${flowchart}\n\`\`\``} plugins={[diagramsPlugin()]} config={noCodeConfig} />);
  try {
    const debounceIndex = setTimeoutSpy.mock.calls.findIndex(([, delay]) => delay === DIAGRAM_RENDER_DEBOUNCE_MS);
    const debounceTimer = debounceIndex >= 0 ? setTimeoutSpy.mock.results[debounceIndex]?.value : undefined;
    expect(debounceTimer).toBeDefined();
    await mounted.unmount();
    expect(clearTimeoutSpy).toHaveBeenCalledWith(debounceTimer);
    await act(async () => { await vi.advanceTimersByTimeAsync(DIAGRAM_RENDER_DEBOUNCE_MS + 1); });
    expect(mounted.container.querySelector('.te-diagram-node')).toBeNull();
  } finally {
    setTimeoutSpy.mockRestore();
    clearTimeoutSpy.mockRestore();
    vi.useRealTimers();
    if (mounted.container.isConnected) await mounted.unmount();
  }
});
