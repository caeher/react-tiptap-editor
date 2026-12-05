import { act, StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { renderToReadableStream } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';
import { StreamingContentPreview } from '../src/streaming/StreamingContentPreview';
import { useStreamingHandoff } from '../src/streaming/useStreamingHandoff';
import { createStreamingSession } from '../src/streaming/session';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; });

test('bounded preview follows the bottom, respects reader scroll, and exposes reception/theme', async () => {
  const container = document.createElement('div'); document.body.append(container);
  const root = createRoot(container);
  const render = (content: string, status: 'streaming' | 'completed' = 'completed') => root.render(<StreamingContentPreview content={content} status={status} autoScroll theme="dark" aria-label="Generated result" animated={false} />);
  await act(async () => render('First'));
  const preview = container.querySelector('.te-streaming') as HTMLDivElement;
  Object.defineProperties(preview, { scrollHeight: { value: 1000 }, clientHeight: { value: 100 } });
  await act(async () => render('Second'));
  expect(preview.scrollTop).toBe(1000);
  preview.scrollTop = 100; preview.dispatchEvent(new Event('scroll', { bubbles: true }));
  await act(async () => render('Third'));
  expect(preview.scrollTop).toBe(100);
  preview.scrollTop = 900; preview.dispatchEvent(new Event('scroll', { bubbles: true }));
  await act(async () => render('Fourth', 'streaming'));
  expect(preview.getAttribute('aria-busy')).toBe('true');
  expect(preview.classList.contains('dark')).toBe(true);
  expect(preview.tabIndex).toBe(0);
  expect(preview.getAttribute('aria-label')).toBe('Generated result');
  expect(document.activeElement).not.toBe(preview);
  await act(async () => render('Final'));
  expect(preview.scrollTop).toBe(1000);
  expect(preview.getAttribute('aria-busy')).toBe('false');
  await act(async () => root.unmount());
});
const fixture = '# Title\n\n**bold** *italic* [link](https://example.com)\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n```js\nconst a = 1;\n```';

test('real renderer SSR hydrates without recoverable errors', async () => {
  const element = <StreamingContentPreview content={fixture} status="completed" animated={false} />;
  const container = document.createElement('div'); document.body.append(container);
  const stream = await renderToReadableStream(element); await stream.allReady; container.innerHTML = await new Response(stream).text();
  const errors: unknown[] = [];
  let root;
  await act(async () => { root = hydrateRoot(container, element, { onRecoverableError: e => errors.push(e) }); });
  expect(errors).toEqual([]);
  expect(container.textContent).toContain('Title');
  await act(async () => root.unmount());
});

test('burst coalesces visual mutations, terminal flush and unmount clear timers', async () => {
  vi.useFakeTimers();
  const container = document.createElement('div'); document.body.append(container);
  const root = createRoot(container);
  const render = (content: string, status: 'streaming' | 'completed' = 'streaming') => root.render(<StreamingContentPreview content={content} status={status} animated={false} />);
  await act(async () => render(''));
  let mutations = 0;
  const observer = new MutationObserver(records => { mutations += records.length; });
  observer.observe(container.querySelector('.te-streaming-content')!, { subtree: true, childList: true, characterData: true });
  for (let i = 1; i <= 100; i++) await act(async () => render('x'.repeat(i)));
  expect(container.querySelector('.te-streaming-content')!.textContent).toBe('');
  await act(async () => vi.advanceTimersByTime(32));
  expect(container.textContent).toContain('x'.repeat(100));
  expect(mutations).toBeLessThan(100);
  console.log('100 deltas, visual mutation records:', mutations);
  await act(async () => render(fixture, 'completed'));
  expect(container.textContent).toContain('Title');
  observer.disconnect();
  await act(async () => root.unmount());
  expect(vi.getTimerCount()).toBe(0);
});

test('Strict Mode auto acceptance fires once', async () => {
  const controller = createStreamingSession(); const handle = controller.start(); handle.append('hello'); handle.complete();
  const accepted = vi.fn();
  function Harness() { useStreamingHandoff({ session: controller.getState(), onAccept: accepted, autoAccept: true }); return null; }
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(<StrictMode><Harness /></StrictMode>));
  expect(accepted).toHaveBeenCalledTimes(1);
  await act(async () => root.unmount());
});


test('defective math plugin preserves readable source and surrounding content', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  const container = document.createElement('div'); document.body.append(container);
  const root = createRoot(container, { onCaughtError: () => {}, onRecoverableError: () => {} });
  const source = 'Before\n\n$$x$$\n\nAfter';
  const broken = { name: 'katex' as const, type: 'math' as const,
    remarkPlugin: () => { throw Error('plugin failed'); },
    rehypePlugin: () => () => {},
  };
  await act(async () => root.render(<StreamingContentPreview content={source} plugins={{ math: broken }} />));
  expect(container.textContent).toContain('Before');
  expect(container.textContent).toContain('After');
  expect(container.textContent).toContain('$$x$$');
  await act(async () => root.unmount()); errors.mockRestore();
});

