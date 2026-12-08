import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { Editor as TiptapEditor } from '@tiptap/core';
import { expect, test, vi } from 'vitest';
import { createEditorExtensions } from '../src/components/editor/extensions';
import { ContentEditorPreview } from '../src/components/editor/ContentEditorPreview';
import { Editor } from '../src/components/editor/Editor';
import { DEFAULT_EDITOR_CONFIG } from '../src/components/editor/EditorConfig';
import { classifyChemicalSource, chemistryPlugin } from '../src/plugins/chemistry';
import { figuresPlugin } from '../src/plugins/figures';
import { mathPlugin } from '../src/plugin-entries/math';
import type { EditorPlugin } from '../src/plugins/types';

Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { configurable: true, value: true });

const deferredChemistryRenderer = vi.hoisted(() => ({
  promise: null as Promise<unknown> | null,
  resolve: null as ((value: unknown) => void) | null,
}));

const noCodeConfig = { features: { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false } };

function createChemistryEditor(markdown: string, plugins: readonly EditorPlugin[] = [chemistryPlugin()]) {
  return new TiptapEditor({
    extensions: createEditorExtensions({ config: { ...DEFAULT_EDITOR_CONFIG, features: { ...DEFAULT_EDITOR_CONFIG.features, codeBlock: false } }, plugins }),
    content: markdown,
  });
}

function getMarkdown(editor: TiptapEditor) {
  return (editor.storage as { markdown: { getMarkdown: () => string } }).markdown.getMarkdown();
}

function structures(editor: TiptapEditor) {
  const result: Array<{ attrs: Record<string, unknown>; marks: readonly unknown[] }> = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name === 'scientificChemicalStructure') result.push({ attrs: node.attrs as Record<string, unknown>, marks: node.marks });
  });
  return result;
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

async function flush(ms = 30) {
  await act(async () => { await new Promise((resolve) => window.setTimeout(resolve, ms)); });
}

async function waitForElement<T extends Element>(selector: string, root: ParentNode = document.body): Promise<T> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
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

function stubCanvasContext() {
  const previous = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext');
  const context = new Proxy({ canvas: null as unknown as HTMLCanvasElement }, {
    get(target, property) {
      if (property in target) return target[property as keyof typeof target];
      if (property === 'measureText') return () => ({ width: 12 });
      if (property === 'createLinearGradient' || property === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (property === 'getImageData' || property === 'createImageData') return () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 });
      return () => {};
    },
    set(target, property, value) { Reflect.set(target, property, value); return true; },
  });
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value(this: HTMLCanvasElement) { context.canvas = this; return context; },
  });
  return () => {
    if (previous) Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', previous);
    else delete (HTMLCanvasElement.prototype as { getContext?: unknown }).getContext;
  };
}

test('a missing optional SmilesDrawer peer keeps source editable and retries after installation', async () => {
  vi.doMock('smiles-drawer', () => { throw new Error('simulated missing optional peer'); });
  let live: TiptapEditor | null = null;
  const mounted = await mount(<Editor content={'```smiles\nCCO\n```'} plugins={[chemistryPlugin()]} config={noCodeConfig} onEditorReady={(editor) => { if (editor) live = editor; }} />);
  try {
    const alert = await waitForElement('[role="alert"]', mounted.container);
    expect(alert.textContent).toContain('install smiles-drawer@^2.4.2');
    expect(mounted.container.textContent).toContain('CCO');
    expect(getMarkdown(live!)).toContain('```smiles\nCCO\n```');

    vi.doUnmock('smiles-drawer');
    await click(await waitForElement('.te-chemistry-retry', mounted.container));
    expect(await waitForElement('.te-chemistry-rendered', mounted.container)).toBeTruthy();
    expect(getMarkdown(live!)).toContain('```smiles\nCCO\n```');
  } finally {
    vi.doUnmock('smiles-drawer');
    await mounted.unmount();
    live?.destroy();
  }
});

test('molecule and reaction classification distinguishes the supported reaction separators', () => {
  expect(classifyChemicalSource('CCO')).toBe('molecule');
  expect(classifyChemicalSource('c1ccccc1')).toBe('molecule');
  expect(classifyChemicalSource('[Na+].[Cl-]')).toBe('molecule');
  expect(classifyChemicalSource('CCO.O=O>>CC=O.O')).toBe('reaction');
  expect(classifyChemicalSource('CCO>O>CC=O')).toBe('reaction');
  expect(classifyChemicalSource('CCO>O')).toBe('molecule');
  expect(classifyChemicalSource('CCO>>>CC=O')).toBe('molecule');
});

test('invalid SMILES stays in its own editable node and leaves adjacent paragraphs intact', async () => {
  let live: TiptapEditor | null = null;
  const source = 'Before the molecule.\n\n```smiles\nnot-a-valid-structure\n```\n\nAfter the molecule.';
  const mounted = await mount(<Editor content={source} plugins={[chemistryPlugin()]} config={noCodeConfig} onEditorReady={(editor) => { if (editor) live = editor; }} />);
  try {
    const alert = await waitForElement('[role="alert"]', mounted.container);
    expect(alert.textContent).toContain('Source is preserved.');
    expect(mounted.container.textContent).toContain('Before the molecule.');
    expect(mounted.container.textContent).toContain('After the molecule.');
    expect(getMarkdown(live!)).toContain('```smiles\nnot-a-valid-structure\n```');
  } finally { await mounted.unmount(); live?.destroy(); }
});

test('invalid reaction notation reports a local error without discarding its original source', async () => {
  let live: TiptapEditor | null = null;
  const source = 'Before the reaction.\n\n```smiles\nCCO>>not-a-valid-structure\n```\n\nAfter the reaction.';
  const mounted = await mount(<Editor content={source} plugins={[chemistryPlugin()]} config={noCodeConfig} onEditorReady={(editor) => { if (editor) live = editor; }} />);
  try {
    const alert = await waitForElement('[role="alert"]', mounted.container);
    expect(alert.textContent).toContain('Source is preserved.');
    expect(structures(live!)[0].attrs.kind).toBe('reaction');
    expect(mounted.container.textContent).toContain('CCO>>not-a-valid-structure');
    expect(mounted.container.textContent).toContain('Before the reaction.');
    expect(mounted.container.textContent).toContain('After the reaction.');
    expect(getMarkdown(live!)).toContain('```smiles\nCCO>>not-a-valid-structure\n```');
  } finally { await mounted.unmount(); live?.destroy(); }
});

test('SMILES fences preserve source, backslashes, classification, editing and one-step undo', async () => {
  const molecule = 'F/C=C/F';
  const reaction = 'CCO.O=O>>CC=O.O';
  const source = `Molecule:\n\n~~~smiles\n${molecule}\n~~~\n\nReaction:\n\n\`\`\`smiles\n${reaction}\n\`\`\``;
  const editor = createChemistryEditor(source);
  try {
    expect(structures(editor).map(({ attrs }) => ({ smiles: attrs.smiles, kind: attrs.kind, marks: attrs.marks }))).toEqual([
      { smiles: molecule, kind: 'molecule', marks: undefined },
      { smiles: reaction, kind: 'reaction', marks: undefined },
    ]);
    const serialized = getMarkdown(editor);
    expect(serialized).toContain(`\`\`\`smiles\n${molecule}\n\`\`\``);
    expect(serialized).toContain(`\`\`\`smiles\n${reaction}\n\`\`\``);
    const reopened = createChemistryEditor(serialized);
    try {
      expect(structures(reopened).map(({ attrs }) => [attrs.smiles, attrs.kind])).toEqual([[molecule, 'molecule'], [reaction, 'reaction']]);
    } finally { reopened.destroy(); }
  } finally { editor.destroy(); }

  let live: TiptapEditor | null = null;
  const mounted = await mount(<Editor content={`\`\`\`smiles\n${molecule}\n\`\`\``} plugins={[chemistryPlugin()]} config={noCodeConfig} onEditorReady={(editor) => { if (editor) live = editor; }} />);
  try {
    const trigger = await waitForElement<HTMLButtonElement>('button[aria-label="Edit molecule SMILES"]', mounted.container);
    const before = getMarkdown(live!);
    await click(trigger);
    const cancelDialog = await waitForElement('[role="dialog"]');
    const cancelTextarea = cancelDialog.querySelector('textarea')!;
    expect(document.activeElement).toBe(cancelTextarea);
    setTextareaValue(cancelTextarea, 'draft that is discarded');
    await click([...cancelDialog.querySelectorAll('button')].find((button) => button.textContent?.includes('Cancel'))!);
    expect(getMarkdown(live!)).toBe(before);

    await click(trigger);
    const dialog = await waitForElement('[role="dialog"]');
    const textarea = dialog.querySelector('textarea')!;
    setTextareaValue(textarea, 'CCO>>CC=O');
    await click([...dialog.querySelectorAll('button')].find((button) => button.textContent?.includes('Save'))!);
    await flush();
    expect(structures(live!)[0].attrs).toMatchObject({ smiles: 'CCO>>CC=O', kind: 'reaction' });
    expect(getMarkdown(live!)).toContain('CCO>>CC=O');
    const savedMarkdown = getMarkdown(live!);
    const reopened = createChemistryEditor(savedMarkdown);
    try {
      expect(structures(reopened)[0].attrs.smiles).toBe('CCO>>CC=O');
      expect(getMarkdown(reopened)).toContain('```smiles\nCCO>>CC=O\n```');
    } finally { reopened.destroy(); }
    expect(live!.commands.undo()).toBe(true);
    expect(getMarkdown(live!)).toBe(before);
  } finally { await mounted.unmount(); live?.destroy(); }
});

test('pinned SmilesDrawer parser covers molecular fixtures and renders molecule and reaction SVGs', async () => {
  const restoreCanvasContext = stubCanvasContext();
  try {
  const { default: SmilesDrawer } = await import('smiles-drawer');
  const molecules = [
    'CCO',                         // simple bonds
    'c1ccccc1',                    // aromatic ring
    'C1=CC=CC=C1',                 // Kekule ring
    'C1CCCCC1',                    // numbered ring closure
    '[Na+].[Cl-]',                 // disconnected salt and charges
    '[13CH4]',                     // isotope
    '[NH4+]',                      // charge
    'N[C@@H](C)C(=O)O',            // stereochemistry
  ];
  const options = { width: 720, height: 360, padding: 28 };
  for (const smiles of molecules) {
    const graph = SmilesDrawer.Parser.parse(smiles);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const drawn = new SmilesDrawer.SvgDrawer(options).draw(graph, svg, 'light');
    expect(drawn.tagName.toLowerCase()).toBe('svg');
    expect(drawn.childElementCount).toBeGreaterThan(0);
  }

  for (const reactionSmiles of ['CCO.O=O>>CC=O.O', 'CCO>O>CC=O']) {
    const reaction = SmilesDrawer.ReactionParser.parse(reactionSmiles);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const drawn = new SmilesDrawer.ReactionDrawer({}, options).draw(reaction, svg, 'dark');
    expect(drawn.tagName.toLowerCase()).toBe('svg');
    expect(drawn.childElementCount).toBeGreaterThan(0);
  }
  expect(() => SmilesDrawer.ReactionParser.parse('CCO>>not-a-valid-structure')).toThrow();
  } finally { restoreCanvasContext(); }
});

test('real editor renderer selects SVG for reactions and redraws molecule color when theme changes', async () => {
  const restoreCanvasContext = stubCanvasContext();
  let live: TiptapEditor | null = null;
  const source = '```smiles\nCCO>>CC=O\n```\n\n```smiles\nc1ccccc1\n```';
  function ThemeSurface() {
    const [theme, setTheme] = React.useState<'light' | 'dark'>('light');
    const plugins = React.useMemo(() => [chemistryPlugin({ renderer: 'canvas' })], []);
    return <>
      <button type="button" onClick={() => setTheme('dark')}>Use dark chemistry theme</button>
      <Editor content={source} plugins={plugins} config={{ ...noCodeConfig, theme }} onEditorReady={(editor) => { if (editor) live = editor; }} />
    </>;
  }
  const mounted = await mount(<ThemeSurface />);
  try {
    await waitForElement('svg.te-chemistry-rendered', mounted.container);
    const reaction = mounted.container.querySelector('[data-kind="reaction"] svg')!;
    const molecule = mounted.container.querySelector('[data-kind="molecule"] canvas')!;
    expect(reaction).toBeTruthy();
    // Canvas is represented by an accessible node even in jsdom, where a drawing context is not provided.
    expect(molecule.getAttribute('role')).toBe('img');
    expect(molecule.getAttribute('aria-label')).toContain('Chemical structure');
    expect(mounted.container.querySelector('code[aria-label="SMILES source"]')?.textContent).toBe('c1ccccc1');
    const before = reaction.outerHTML;
    const markdownBeforeThemeChange = getMarkdown(live!);
    await click(await waitForElement('button', mounted.container));
    await flush(100);
    expect(mounted.container.querySelector('[data-kind="reaction"] svg')?.outerHTML).not.toBe(before);
    expect(getMarkdown(live!)).toBe(markdownBeforeThemeChange);
  } finally {
    await mounted.unmount();
    live?.destroy();
    restoreCanvasContext();
  }
});

test('a source over the configured limit is rejected before loading or calling the renderer', async () => {
  vi.resetModules();
  const requestRenderer = vi.fn();
  vi.doMock('smiles-drawer', () => { requestRenderer(); throw new Error('renderer should not be requested for oversized input'); });
  const { chemistryPlugin: isolatedChemistryPlugin } = await import('../src/plugins/chemistry');
  const mounted = await mount(<Editor content={'```smiles\nCCCO\n```'} plugins={[isolatedChemistryPlugin({ maxInputLength: 3 })]} config={noCodeConfig} />);
  try {
    const alert = await waitForElement('[role="alert"]', mounted.container);
    expect(alert.textContent).toContain('3 character limit');
    expect(requestRenderer).not.toHaveBeenCalled();
    expect(mounted.container.textContent).toContain('CCCO');
  } finally { vi.doUnmock('smiles-drawer'); await mounted.unmount(); }
});

test('an obsolete renderer promise does not render the previous SMILES after editing', async () => {
  vi.resetModules();
  deferredChemistryRenderer.promise = new Promise((resolve) => { deferredChemistryRenderer.resolve = resolve; });
  vi.doMock('smiles-drawer', async () => await deferredChemistryRenderer.promise);
  const { chemistryPlugin: isolatedChemistryPlugin } = await import('../src/plugins/chemistry');
  const fakeRenderer = {
    Parser: { parse: (smiles: string) => smiles },
    ReactionParser: { parse: (smiles: string) => smiles },
    SvgDrawer: class { draw(source: string, target: SVGSVGElement) { const text = document.createElementNS('http://www.w3.org/2000/svg', 'text'); text.textContent = source; target.append(text); return target; } },
    ReactionDrawer: class { draw(_source: string, target: SVGSVGElement) { return target; } },
    Drawer: class { draw() {} },
  };
  let live: TiptapEditor | null = null;
  const mounted = await mount(<Editor content={'```smiles\nCCO\n```'} plugins={[isolatedChemistryPlugin()]} config={noCodeConfig} onEditorReady={(editor) => { if (editor) live = editor; }} />);
  try {
    expect((await waitForElement('[role="status"]', mounted.container)).textContent).toContain('Loading chemical renderer');
    await act(async () => { live!.commands.setContent('```smiles\nCCN\n```'); });
    await act(async () => { deferredChemistryRenderer.resolve!({ default: fakeRenderer }); });
    const svg = await waitForElement<SVGSVGElement>('.te-chemistry-rendered', mounted.container);
    expect(svg.textContent).toBe('CCN');
    expect(getMarkdown(live!)).toContain('CCN');
  } finally {
    vi.doUnmock('smiles-drawer');
    deferredChemistryRenderer.promise = null;
    deferredChemistryRenderer.resolve = null;
    await mounted.unmount();
    live?.destroy();
  }
});

test('chemistry structures do not request KaTeX; mhchem reuses math nodes only when enabled', async () => {
  const requestKatex = vi.fn();
  vi.doMock('katex', () => { requestKatex(); throw new Error('KaTeX should be deferred to math formulas.'); });
  const structureMount = await mount(<Editor content={'```smiles\nCCO\n```'} plugins={[chemistryPlugin()]} config={noCodeConfig} />);
  try {
    await waitForElement('.te-chemistry-rendered', structureMount.container);
    expect(requestKatex).not.toHaveBeenCalled();
  } finally { vi.doUnmock('katex'); await structureMount.unmount(); }

  expect(() => createEditorExtensions({ plugins: [chemistryPlugin({ formulas: true })], config: DEFAULT_EDITOR_CONFIG })).toThrow('requires missing plugin: math');
  const missingMhchemMount = await mount(<Editor content={'Water $\\ce{H2O}$.'} plugins={[mathPlugin()]} config={noCodeConfig} />);
  try {
    expect((await waitForElement('[role="alert"]', missingMhchemMount.container)).textContent).toContain('mhchem is not enabled');
    expect(missingMhchemMount.container.textContent).toContain('\\ce{H2O}');
  } finally { await missingMhchemMount.unmount(); }

  const source = String.raw`Formula $\ce{H2O}$, charge $\ce{SO4^2-}$, reaction $\ce{2 H2 + O2 -> 2 H2O}$.`;
  const plugin = chemistryPlugin({ formulas: true });
  const mounted = await mount(<>
    <Editor content={source} plugins={[mathPlugin(), plugin]} config={noCodeConfig} />
    <ContentEditorPreview content={source} plugins={[mathPlugin(), plugin]} config={noCodeConfig} />
  </>);
  try {
    const rendered = await waitForElement('.katex', mounted.container);
    expect(rendered.querySelector('math')).toBeTruthy();
    const formulas = [...mounted.container.querySelectorAll('.katex')];
    expect(formulas).toHaveLength(6);
    expect(formulas[0].querySelector('msub')).toBeTruthy();
    expect(formulas[1].querySelector('msup')).toBeTruthy();
    expect(mounted.container.querySelectorAll('.te-chemistry-node')).toHaveLength(0);
  } finally { await mounted.unmount(); }
});

test('figureBody capability parses SMILES inside an editable scientific figure wrapper', () => {
  const source = ':::figure {#fig:molecule}\n\n```smiles\nc1ccccc1\n```\n\ncaption: Benzene.\n:::';
  const editor = createChemistryEditor(source, [figuresPlugin(), chemistryPlugin()]);
  try {
    const chemical = structures(editor);
    expect(chemical).toHaveLength(1);
    expect(chemical[0].attrs.smiles).toBe('c1ccccc1');
    const figure = editor.state.doc.content.content.find((node) => node.type.name === 'scientificFigure');
    expect(figure?.child(0).type.name).toBe('scientificChemicalStructure');
    expect(getMarkdown(editor)).toContain('```smiles\nc1ccccc1\n```');
    expect(getMarkdown(editor)).toContain('caption: Benzene.');
  } finally { editor.destroy(); }
});

test('preview is read only, SSR stays renderer-free, and source remains available', async () => {
  const source = '```smiles\n[Na+].[Cl-]\n```';
  const markup = renderToString(<ContentEditorPreview content={source} plugins={[chemistryPlugin()]} config={noCodeConfig} />);
  expect(markup).not.toContain('SmilesDrawer');
  const mounted = await mount(<ContentEditorPreview content={source} plugins={[chemistryPlugin()]} config={noCodeConfig} />);
  try {
    await waitForElement('.te-chemistry-rendered', mounted.container);
    expect(mounted.container.querySelector('button[aria-label^="Edit"]')).toBeNull();
    expect(mounted.container.querySelector('button[aria-label="Copy SMILES source"]')).toBeTruthy();
    expect(mounted.container.textContent).toContain('[Na+].[Cl-]');
  } finally { await mounted.unmount(); }
});
