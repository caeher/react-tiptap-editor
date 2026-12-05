import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import React from 'react';
import { PassThrough } from 'node:stream';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { renderToPipeableStream } from 'react-dom/server';
import { StreamingContentPreview, createStreamingSession, createStreamingInsertion } from '@caeher/react-tiptap-editor/streaming';
const require = createRequire(import.meta.url);
assert.equal(typeof createStreamingInsertion, 'function');
assert.ok(readFileSync(require.resolve('@caeher/react-tiptap-editor/streaming/style'), 'utf8').length);
assert.ok(readFileSync(require.resolve('streamdown/styles.css'), 'utf8').length);
const session = createStreamingSession();
const handle = session.start(); handle.append('# Tarball\n\n**SSR and hydration**'); handle.complete();
const element = React.createElement(StreamingContentPreview, { session: session.getState(), animated: false });
const html = await new Promise((resolve, reject) => {
  const chunks = []; const output = new PassThrough();
  output.on('data', chunk => chunks.push(chunk));
  output.on('end', () => resolve(Buffer.concat(chunks).toString()));
  output.on('error', reject);
  const stream = renderToPipeableStream(element, { onAllReady() { stream.pipe(output); }, onError: reject });
});
assert.match(html, /Tarball/);
const dom = new JSDOM(`<div id="root">${html}</div>`, { url: 'https://example.com', pretendToBeVisual: true });
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
  const value = dom.window[name];
  Object.defineProperty(globalThis, name, { configurable: true, value: typeof value === 'function' && ['getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame'].includes(name) ? value.bind(dom.window) : value });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { hydrateRoot } = await import('react-dom/client');
const act = React.act ?? (await import('react-dom/test-utils')).act;
const errors = []; let root;
await act(async () => { root = hydrateRoot(document.getElementById('root'), element, { onRecoverableError: error => errors.push(error.message) }); });
assert.deepEqual(errors, []);
assert.match(document.getElementById('root').textContent, /SSR and hydration/);
await act(async () => root.unmount());
dom.window.close();
console.log(JSON.stringify({ streamingSSR: true, hydrationErrors: errors.length }));
