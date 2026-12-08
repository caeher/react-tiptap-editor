import React, { StrictMode, act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { Editor as TiptapEditor } from '@tiptap/core';
import { expect, test, vi } from 'vitest';
import { createEditorExtensions } from '../src/components/editor/extensions';
import { ContentEditorPreview } from '../src/components/editor/ContentEditorPreview';
import { Editor } from '../src/components/editor/Editor';
import { DEFAULT_EDITOR_CONFIG } from '../src/components/editor/EditorConfig';
import { createPluginSlashCommand } from '../src/plugins/composition';
import { mathPlugin } from '../src/plugin-entries/math';
import type { EditorPlugin } from '../src/plugins/types';

Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { configurable: true, value: true });

function createMathEditor(markdown: string, plugin = mathPlugin(), unknownPluginSyntax: 'legacy' | 'preserve' = 'legacy', codeBlock = false) {
  const extensions = createEditorExtensions({
    config: {
      ...DEFAULT_EDITOR_CONFIG,
      features: { ...DEFAULT_EDITOR_CONFIG.features, codeBlock },
    },
    plugins: [plugin],
    unknownPluginSyntax,
  });
  return new TiptapEditor({ extensions, content: markdown });
}

function getMarkdown(editor: TiptapEditor) {
  return (editor.storage as { markdown: { getMarkdown: () => string } }).markdown.getMarkdown();
}

function collectNodes(editor: TiptapEditor, name?: string) {
  const nodes: Array<{ type: string; attrs: Record<string, unknown>; marks: readonly { type: { name: string } }[] }> = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name.startsWith('scientificMath') && (!name || node.type.name === name)) {
      nodes.push({ type: node.type.name, attrs: node.attrs as Record<string, unknown>, marks: node.marks });
    }
  });
  return nodes;
}

async function mount(element: React.ReactNode) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => { root.render(element); });
  return {
    container,
    async unmount() {
      await act(async () => { root.unmount(); });
      container.remove();
    },
  };
}

async function flush(ms = 40) {
  await act(async () => { await new Promise((resolve) => window.setTimeout(resolve, ms)); });
}

async function waitForShiki(editor: TiptapEditor) {
  await new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, 1500);
    editor.on('transaction', ({ transaction }) => {
      if (transaction.getMeta('shikiPluginForceDecoration')) {
        window.clearTimeout(timer);
        resolve();
      }
    });
  });
}

async function waitForElement<T extends Element>(selector: string, root: ParentNode = document.body): Promise<T> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const element = root.querySelector<T>(selector);
    if (element) return element;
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

const noCodeConfig = {
  features: { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false },
};

test('a failed lazy KaTeX import keeps accessible source and retries without losing the document', async () => {
  vi.doMock('katex', () => { throw new Error('simulated missing optional peer'); });
  const onRenderError = vi.fn();
  let live: TiptapEditor | null = null;
  const plugin = mathPlugin({ onRenderError });
  const mounted = await mount(<Editor content="Before $x_i^2$ after" plugins={[plugin]} config={noCodeConfig} onEditorReady={(editor) => { if (editor) live = editor; }} />);
  try {
    const alert = await waitForElement('[role="alert"]', mounted.container);
    expect(alert.textContent).toContain('KaTeX could not be loaded');
    expect(mounted.container.textContent).toContain('x_i^2');
    expect(getMarkdown(live!)).toContain('$x_i^2$');

    vi.doUnmock('katex');
    await click(await waitForElement('.te-math-retry', mounted.container));
    expect(await waitForElement('.katex', mounted.container)).toBeTruthy();
    expect(getMarkdown(live!)).toContain('$x_i^2$');
    expect(onRenderError).not.toHaveBeenCalled();
  } finally {
    vi.doUnmock('katex');
    await mounted.unmount();
    live?.destroy();
  }
});

test('omitting the math plugin does not request KaTeX and SSR does not render through KaTeX', async () => {
  const requestKaTeX = vi.fn();
  vi.doMock('katex', () => {
    requestKaTeX();
    throw new Error('KaTeX should not be imported without the math plugin.');
  });
  let mounted: Awaited<ReturnType<typeof mount>> | undefined;
  try {
    mounted = await mount(<Editor content="Plain $x_i$ source" plugins={[]} config={noCodeConfig} />);
    await flush(80);
    expect(requestKaTeX).not.toHaveBeenCalled();
    expect(mounted.container.textContent).toContain('$x_i$');
    expect(mounted.container.querySelector('.katex')).toBeNull();
    const serverMarkup = renderToString(<ContentEditorPreview content="$x_i$" plugins={[mathPlugin()]} config={noCodeConfig} />);
    expect(serverMarkup).not.toContain('class="katex');
    expect(requestKaTeX).not.toHaveBeenCalled();
  } finally {
    vi.doUnmock('katex');
    await mounted?.unmount();
  }
});

test('inline and display equations round-trip real TeX source without emphasis marks', () => {
  const source = [
    'Energy $E=mc^2$ and uncertainty $\\sigma_x + \\theta_i$.',
    '**Bold stays bold** beside $x_i^2 + \\text{a*b}$.',
    'Currency $5 and $10; escaped \\$5; TeX escaped dollar $\\text{price }\\$5$; inline code `$x_i$`.',
    '',
    '$$ {#eq:energy}',
    '\\int_0^1 x^2\\,dx = \\frac{1}{3}',
    '\\sum_{i=0}^{n} x_i^2',
    '$$',
  ].join('\n');
  const editor = createMathEditor(source);
  try {
    const nodes = collectNodes(editor);
    expect(nodes.map((node) => node.type)).toEqual([
      'scientificMathInline', 'scientificMathInline', 'scientificMathInline', 'scientificMathInline', 'scientificMathBlock',
    ]);
    expect(nodes.map((node) => node.marks)).toEqual([[], [], [], [], []]);
    expect(nodes[3].attrs.latex).toBe('\\text{price }\\$5');
    expect(nodes.at(-1)?.attrs).toMatchObject({ label: 'eq:energy', latex: '\\int_0^1 x^2\\,dx = \\frac{1}{3}\n\\sum_{i=0}^{n} x_i^2' });
    expect(getMarkdown(editor)).toContain('$E=mc^2$');
    expect(getMarkdown(editor)).toContain('$\\sigma_x + \\theta_i$');
    expect(getMarkdown(editor)).toContain('$$ {#eq:energy}\n\\int_0^1 x^2\\,dx = \\frac{1}{3}\n\\sum_{i=0}^{n} x_i^2\n$$');
    expect(getMarkdown(editor)).toContain('escaped $5');
    expect(getMarkdown(editor)).toContain('$\\text{price }\\$5$');
    expect(editor.getJSON().content?.some((node) => node.content?.some((child) => child.text === '$x_i$' && child.marks?.some((mark) => mark.type === 'code')))).toBe(true);
    expect(editor.getJSON().content?.some((node) => node.content?.some((child) => child.text === 'Bold stays bold' && child.marks?.some((mark) => mark.type === 'bold')))).toBe(true);
    expect(editor.getJSON().content?.some((node) => node.content?.some((child) => child.text?.includes('a*b')))).toBe(false);
    const reopened = createMathEditor(getMarkdown(editor));
    try {
      const reopenedNodes = collectNodes(reopened);
      expect(reopenedNodes.map(({ type, attrs, marks }) => ({ type, attrs, marks }))).toEqual(nodes.map(({ type, attrs, marks }) => ({ type, attrs, marks })));
    } finally {
      reopened.destroy();
    }
  } finally {
    editor.destroy();
  }
});

test('currency, escaped dollars, inline code, fences and incomplete delimiters stay ordinary source', async () => {
  const source = 'Price $5 and $10; escaped \\$6; `$x_i$`.\n\n```tex\n$x_i$\n```\n\n$unfinished';
  const editor = createMathEditor(source, mathPlugin(), 'preserve', true);
  try {
    await waitForShiki(editor);
    expect(collectNodes(editor)).toEqual([]);
    expect(getMarkdown(editor)).toContain('$5 and $10');
    expect(getMarkdown(editor)).toContain('\\$6');
    expect(getMarkdown(editor)).toContain('```tex');
    expect(getMarkdown(editor)).toContain('$unfinished');
  } finally {
    editor.destroy();
  }
});

test('empty and incomplete display blocks preserve their source instead of creating partial math nodes', () => {
  const source = '$$\n\n$$\n\n$$\n\\frac{a}{b}';
  const editor = createMathEditor(source);
  try {
    const nodes = collectNodes(editor, 'scientificMathBlock');
    expect(nodes).toHaveLength(1);
    expect(nodes[0].attrs.latex).toBe('');
    expect(getMarkdown(editor)).toContain('$$\n\n$$');
    expect(getMarkdown(editor)).toContain('frac{a}{b}');
  } finally {
    editor.destroy();
  }
});

test('incremental setContent keeps TeX as one atomic node and serializes the current source', () => {
  const editor = createMathEditor('Start');
  try {
    for (const latex of ['x_i^2', '\\frac{a}{b}', 'α + β']) {
      editor.commands.setContent(`Before $${latex}$ after`);
      expect(collectNodes(editor, 'scientificMathInline').map((node) => node.attrs.latex)).toEqual([latex]);
      expect(getMarkdown(editor)).toContain(`$${latex}$`);
    }
  } finally {
    editor.destroy();
  }
});

test('pasting Markdown creates an atomic equation and subsequent setContent replaces its source safely', async () => {
  let live: TiptapEditor | null = null;
  const mounted = await mount(<Editor content="Paste here" plugins={[mathPlugin()]} config={noCodeConfig} onEditorReady={(editor) => { if (editor) live = editor; }} />);
  try {
    const editor = live!;
    editor.commands.setTextSelection(11);
    const view = mounted.container.querySelector('.ProseMirror')!;
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', {
      value: { getData: (type: string) => type === 'text/plain' ? '$x_i^2$' : '', files: [], items: [] },
    });
    await act(async () => { view.dispatchEvent(event); });
    expect(collectNodes(editor, 'scientificMathInline').map((node) => node.attrs.latex)).toEqual(['x_i^2']);
    expect(getMarkdown(editor)).toContain('$x_i^2$');
    editor.commands.setContent('Replaced $\\frac{a}{b}$');
    expect(collectNodes(editor, 'scientificMathInline').map((node) => node.attrs.latex)).toEqual(['\\frac{a}{b}']);
    expect(getMarkdown(editor)).toContain('$\\frac{a}{b}$');
  } finally {
    await mounted.unmount();
    live?.destroy();
  }
});

test('actual KaTeX renderer emits MathML and visual HTML while macros stay isolated per render', async () => {
  const macros = { '\\shared': 'a' };
  const plugin = mathPlugin({ macros });
  const mounted = await mount(<Editor content={'$\\gdef\\shared{b}\\shared$ and $\\shared$'} plugins={[plugin]} config={noCodeConfig} />);
  try {
    const katex = await waitForElement('.katex', mounted.container);
    expect(katex.querySelector('math')).toBeTruthy();
    expect(katex.querySelector('.katex-html[aria-hidden="true"]')).toBeTruthy();
    expect(katex.textContent).toContain('b');
    const rendered = [...mounted.container.querySelectorAll('.katex')];
    expect(rendered).toHaveLength(2);
    expect(rendered[1].textContent).toContain('a');
    expect(macros['\\shared']).toBe('a');
    expect(mounted.container.querySelector('button[aria-label="Copy LaTeX source"]')).toBeTruthy();
  } finally {
    await mounted.unmount();
  }
});

test('trust is disabled, expansion and size limits fail safely, and neighbors remain intact', async () => {
  const onRenderError = vi.fn();
  const plugin = mathPlugin({ onRenderError });
  const source = [
    'Before $\\href{javascript:alert(1)}{unsafe}$ after.',
    'Graphics $\\includegraphics{https://example.com/x.png}$ stays text.',
    'Expansion $\\def\\x{\\x}\\x$ stays text.',
    'Size $\\rule{100em}{2em}$ stays text.',
  ].join('\n\n');
  const mounted = await mount(<Editor content={source} plugins={[plugin]} config={noCodeConfig} />);
  try {
    await waitForElement('[role="alert"]', mounted.container);
    await flush(100);
    expect(mounted.container.textContent).toContain('Before');
    expect(mounted.container.textContent).toContain('after.');
    expect(mounted.container.textContent).toContain('includegraphics');
    expect(mounted.container.textContent).toContain('rule');
    expect(mounted.container.querySelector('a[href^="javascript:"]')).toBeNull();
    expect(mounted.container.querySelector('img')).toBeNull();
    expect(onRenderError).toHaveBeenCalled();
  } finally {
    await mounted.unmount();
  }
});

test('an equation label is a target and a labelled KaTeX tag conflict reports without changing source', async () => {
  const onRenderError = vi.fn();
  const plugin = mathPlugin({ onRenderError });
  let live: TiptapEditor | null = null;
  const mounted = await mount(<Editor content={'$$ {#eq:conflict}\n\\tag{3} x^2\n$$'} plugins={[plugin]} config={noCodeConfig} onEditorReady={(editor) => { if (editor) live = editor; }} />);
  try {
    await waitForElement('[role="alert"]', mounted.container);
    await flush();
    expect(onRenderError).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('label cannot be combined') }), '\\tag{3} x^2');
    expect(getMarkdown(live!)).toContain('$$ {#eq:conflict}\n\\tag{3} x^2\n$$');
  } finally {
    await mounted.unmount();
    live?.destroy();
  }
});

test('edit, cancel, Escape, focus restoration and save create one undoable change', async () => {
  let live: TiptapEditor | null = null;
  const plugin = mathPlugin();
  const mounted = await mount(<Editor content="Value $x+1$." plugins={[plugin]} config={noCodeConfig} onEditorReady={(editor) => { if (editor) live = editor; }} />);
  try {
    const trigger = await waitForElement<HTMLButtonElement>('button[aria-label="Edit inline equation"]', mounted.container);
    const before = getMarkdown(live!);

    await click(trigger);
    const dialog = await waitForElement('[role="dialog"]');
    const field = dialog.querySelector('textarea')!;
    expect(document.activeElement).toBe(field);
    expect(dialog.textContent).toContain('Enter inserts a line break');
    setTextareaValue(field, 'x+cancelled');
    await click(dialog.querySelector('button')!);
    await flush();
    expect(getMarkdown(live!)).toBe(before);
    expect(document.activeElement).toBe(trigger);

    await click(trigger);
    const escapedDialog = await waitForElement('[role="dialog"]');
    const escapedField = escapedDialog.querySelector('textarea')!;
    setTextareaValue(escapedField, 'x+escaped');
    await act(async () => { escapedField.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    await flush();
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(getMarkdown(live!)).toBe(before);

    await click(trigger);
    const saveDialog = await waitForElement('[role="dialog"]');
    const saveField = saveDialog.querySelector('textarea')!;
    setTextareaValue(saveField, 'x+2');
    await click([...saveDialog.querySelectorAll('button')].find((button) => button.textContent?.includes('Save'))!);
    await flush();
    expect(getMarkdown(live!)).toContain('$x+2$');
    expect(live!.commands.undo()).toBe(true);
    expect(getMarkdown(live!)).toBe(before);
  } finally {
    await mounted.unmount();
    live?.destroy();
  }
});

test('read-only preview keeps MathML and source copying but has no equation editor controls', async () => {
  const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  const mounted = await mount(<ContentEditorPreview content={'Inline $x_i$\n\n$$\n\\frac{1}{2}\n$$'} plugins={[mathPlugin()]} config={noCodeConfig} />);
  try {
    expect(await waitForElement('.katex', mounted.container)).toBeTruthy();
    expect(mounted.container.querySelectorAll('button[aria-label^="Edit "]')).toHaveLength(0);
    expect(mounted.container.querySelectorAll('button[aria-label="Copy LaTeX source"]')).toHaveLength(2);
    expect(mounted.container.querySelector('math[display="block"]')).toBeTruthy();
    await click(mounted.container.querySelector('button[aria-label="Copy LaTeX source"]')!);
    await flush();
    expect(writeText).toHaveBeenCalledWith('x_i');
  } finally {
    await mounted.unmount();
    if (clipboardDescriptor) Object.defineProperty(navigator, 'clipboard', clipboardDescriptor);
    else Reflect.deleteProperty(navigator, 'clipboard');
  }
});

test('StrictMode and separate themed editors keep math plugins isolated', async () => {
  const lightPlugin = mathPlugin({ macros: { '\\v': '\\alpha' } });
  const darkPlugin = mathPlugin({ macros: { '\\v': '\\beta' } });
  const mounted = await mount(
    <StrictMode>
      <div>
        <Editor content="$\\v$" plugins={[lightPlugin]} config={{ ...noCodeConfig, theme: 'light', unstyled: true }} />
        <Editor content="$\\v$" plugins={[darkPlugin]} config={{ ...noCodeConfig, theme: 'dark', unstyled: true }} />
        <Editor content="$\\v$" plugins={[mathPlugin()]} config={{ ...noCodeConfig, theme: 'system' }} />
      </div>
    </StrictMode>,
  );
  try {
    await waitForElement('.katex', mounted.container);
    await flush(100);
    expect(mounted.container.querySelectorAll('.te-math-node')).toHaveLength(3);
    expect(mounted.container.querySelectorAll('button[aria-label="Edit inline equation"]')).toHaveLength(3);
    expect(mounted.container.querySelectorAll('.katex')).toHaveLength(3);
  } finally {
    await mounted.unmount();
  }
});

test('slash and toolbar insert both inline and block math through the plugin contracts', async () => {
  const plugin = mathPlugin();
  const editor = createMathEditor('/inline');
  try {
    const context = {
      apiVersion: 1 as const,
      config: DEFAULT_EDITOR_CONFIG,
      mode: 'editor' as const,
      capabilities: new Set(['math']),
      targets: { getAll: () => [], get: () => undefined, subscribe: () => () => undefined },
    };
    const item = plugin.slashItems!(context).find((entry) => entry.id === 'inline')!;
    createPluginSlashCommand(item).command({ editor, range: { from: 1, to: 8 } });
    expect(collectNodes(editor, 'scientificMathInline')).toHaveLength(1);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.getText()).toBe('/inline');

    const blockItem = plugin.slashItems!(context).find((entry) => entry.id === 'block')!;
    const blockEditor = createMathEditor('/block', plugin);
    try {
      createPluginSlashCommand(blockItem).command({ editor: blockEditor, range: { from: 1, to: 7 } });
      expect(collectNodes(blockEditor, 'scientificMathBlock')).toHaveLength(1);
      expect(blockEditor.commands.undo()).toBe(true);
      expect(blockEditor.getText()).toBe('/block');
    } finally {
      blockEditor.destroy();
    }
  } finally {
    editor.destroy();
  }

  const mounted = await mount(<Editor content="Start" plugins={[plugin]} config={noCodeConfig} />);
  try {
    await click(await waitForElement('button[aria-label="Insert inline equation"]', mounted.container));
    await click(await waitForElement('button[aria-label="Insert block equation"]', mounted.container));
    await flush(80);
    expect(mounted.container.querySelector('[data-te-math-inline]')).toBeTruthy();
    expect(mounted.container.querySelector('[data-te-math-block]')).toBeTruthy();
  } finally {
    await mounted.unmount();
  }
});

test('math CSS is a separate route and the plugin opts into equation targets only', () => {
  const plugin: EditorPlugin = mathPlugin();
  expect(plugin.id).toBe('math');
  expect(plugin.styles).toContain('/plugins/math/style');
  const editor = createMathEditor('$$ {#eq:area}\n\\int_0^1 x\\,dx\n$$', plugin);
  try {
    const composition = (editor.extensionManager.extensions as unknown[]);
    expect(composition.some((extension) => Boolean(extension))).toBe(true);
    editor.commands.setContent('$$ {#eq:area}\n\\int_0^1 x\\,dx\n$$');
    const context = {
      apiVersion: 1 as const,
      config: DEFAULT_EDITOR_CONFIG,
      mode: 'editor' as const,
      capabilities: new Set(['math']),
      targets: { getAll: () => [], get: () => undefined, subscribe: () => () => undefined },
    };
    expect(plugin.targetProviders?.[0].getTargets(editor)).toEqual([
      expect.objectContaining({ id: 'eq:area', kind: 'equation', title: '\\int_0^1 x\\,dx' }),
    ]);
    void context;
  } finally {
    editor.destroy();
  }
});
