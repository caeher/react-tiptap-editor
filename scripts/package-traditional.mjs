import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { Editor, ContentEditorPreview } from '@caeher/react-tiptap-editor';

const require = createRequire(import.meta.url);
for (const name of ['streamdown', '@streamdown/code', '@streamdown/math', '@streamdown/mermaid', '@streamdown/cjk', 'shiki', 'tiptap-extension-code-block-shiki', 'tiptap-markdown']) {
  assert.ok(import.meta.resolve(name), `${name} must be installed transitively`);
}
assert.equal(typeof Editor, 'function');
const commonJS = require('@caeher/react-tiptap-editor');
assert.equal(typeof commonJS.Editor, 'function');
assert.equal(typeof commonJS.createEditorExtensions, 'function');
const cjsRendererModule = await commonJS.createRendererLoader(() => import('data:text/javascript,export%20default%20%22esm-renderer%22'))();
assert.equal(cjsRendererModule.default, 'esm-renderer');
const rootBundle = readFileSync(require.resolve('@caeher/react-tiptap-editor'), 'utf8');
assert.doesNotMatch(rootBundle, /(?:from\s*|require\()\s*["'](?:katex|smilesdrawer|citation-js|mermaid|@streamdown\/mermaid)(?:\/|["'])/i, 'the root bundle must not import scientific renderers');
const pluginIds = ['math', 'chemistry', 'diagrams', 'citations', 'footnotes', 'figures', 'cross-references', 'toc', 'callouts'];
for (const id of pluginIds) {
  const route = `@caeher/react-tiptap-editor/plugins/${id}`;
  assert.equal((await import(route)).PLUGIN_ID, id);
  assert.equal(require(route).PLUGIN_ID, id);
  assert.ok(readFileSync(require.resolve(`${route}/style`), 'utf8').length, `${route}/style must be packed`);
}
assert.match(renderToString(React.createElement(ContentEditorPreview, { content: 'Traditional consumer' })), /./s);
assert.ok(readFileSync(require.resolve('@caeher/react-tiptap-editor/style'), 'utf8').length);
const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.com', pretendToBeVisual: true });
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
  const value = dom.window[name];
  Object.defineProperty(globalThis, name, { configurable: true, value: typeof value === 'function' && ['getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame'].includes(name) ? value.bind(dom.window) : value });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createRoot } = await import('react-dom/client');
const act = React.act ?? (await import('react-dom/test-utils')).act;
const root = createRoot(document.getElementById('root'));
await act(async () => root.render(React.createElement(React.Fragment, null,
  React.createElement(Editor, { content: 'Editable traditional consumer' }),
  React.createElement(ContentEditorPreview, { content: 'Preview traditional consumer' }),
)));
assert.match(document.body.textContent, /Editable traditional consumer/);
assert.match(document.body.textContent, /Preview traditional consumer/);
await act(async () => root.unmount());
dom.window.close();
console.log(JSON.stringify({ react: React.version, runtimeDependenciesInstalled: true, traditionalSSR: true, traditionalMount: true, commonJS: true, dynamicRendererImport: true, pluginSubpaths: pluginIds.length, rootHasNoScientificRenderers: true }));
