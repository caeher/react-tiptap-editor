import { Profiler, act } from 'react';
import { createRoot } from 'react-dom/client';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from 'tiptap-markdown';
import { expect, test, vi } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { arch, cpus, platform, release } from 'node:os';
import { performance } from 'node:perf_hooks';
import { version as reactVersion } from 'react';
import { StreamingContentPreview } from '../src/streaming/StreamingContentPreview';
import { createStreamingSession } from '../src/streaming/session';
import { createStreamingInsertion } from '../src/streaming/insertion';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

test('50 KiB stream coalesces preview and uses one document transaction', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  const source = '# Benchmark\n\n**Markdown** with a [link](https://example.com).\n\n' + ('Deterministic document text for measuring small streamed deltas. '.repeat(180) + '\n\n').repeat(5);
  const editor = new Editor({ extensions: [StarterKit, Markdown], content: 'Existing document' });
  const session = createStreamingSession();
  const insertion = createStreamingInsertion({ editor, session });
  const handle = session.start(); insertion.capture(handle.sessionId);
  let documentTransactions = 0;
  editor.on('transaction', ({ transaction }) => { if (transaction.docChanged) documentTransactions++; });
  const container = document.createElement('div'); document.body.append(container);
  const root = createRoot(container);
  let commits = 0; let visualBatches = 0;
  const observer = new MutationObserver(records => { if (records.length) visualBatches++; });
  observer.observe(container, { subtree: true, childList: true, characterData: true });
  const started = performance.now();
  let deltas = 0;
  try {
    for (let offset = 0; offset < source.length; offset += 64) {
      handle.append(source.slice(offset, offset + 64)); deltas++;
      await act(async () => root.render(<Profiler id="preview" onRender={() => commits++}><StreamingContentPreview session={session.getState()} animated={false} /></Profiler>));
      await act(async () => vi.advanceTimersByTime(2));
    }
    handle.complete();
    await act(async () => root.render(<StreamingContentPreview session={session.getState()} animated={false} />));
    expect(documentTransactions).toBe(0);
    const streamingMs = performance.now() - started;
    expect(visualBatches).toBeLessThan(deltas / 2);
    await act(async () => root.unmount());
    observer.disconnect(); container.remove();
    expect(vi.getTimerCount()).toBe(0);
    expect(insertion.accept()).toBe(true);
    const acceptedTransactions = documentTransactions;
    expect(acceptedTransactions).toBe(1);
    editor.destroy();
    const baseline = new Editor({ extensions: [StarterKit, Markdown], content: 'Existing document' });
    let baselineTransactions = 0;
    baseline.on('transaction', ({ transaction }) => { if (transaction.docChanged) baselineTransactions++; });
    const baselineStart = performance.now();
    for (let offset = 0; offset < source.length; offset += 64) baseline.commands.setContent(source.slice(0, offset + 64));
    const baselineMs = performance.now() - baselineStart;
    baseline.destroy();
    const report = { generatedAt: new Date().toISOString(), environment: { node: process.version, react: reactVersion, os: `${platform()} ${release()} ${arch()}`, cpu: cpus()[0]?.model, renderer: 'jsdom; real Streamdown; fake 2ms arrival / 32ms preview clock' }, bytes: new TextEncoder().encode(source).length, chunkBytes: 64, deltas, preview: { parentCommits: commits, visualMutationBatches: visualBatches, documentTransactions: acceptedTransactions, durationMs: Math.round(streamingMs), pendingPreviewTimersAfterUnmount: 0 }, setContentPerDelta: { documentTransactions: baselineTransactions, durationMs: Math.round(baselineMs) } };
    mkdirSync('validation', { recursive: true });
    writeFileSync('validation/streaming-performance.json', JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report));
    expect(baselineTransactions).toBe(deltas);
  } finally {
    observer.disconnect();
    if (!editor.isDestroyed) { await act(async () => root.unmount()); editor.destroy(); container.remove(); }
    vi.useRealTimers();
  }
}, 120_000);
