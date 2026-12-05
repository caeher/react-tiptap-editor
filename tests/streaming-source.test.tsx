import { afterEach, expect, test, vi } from 'vitest';
import { simulateStream, STREAMING_FIXTURES } from '../playground/src/streamingSource';
import { createStreamingSession } from '../src/streaming/session';
import { inspectStreamingMarkdown } from '../src/streaming/useStreamingHandoff';

afterEach(() => vi.useRealTimers());

test('every chunk boundary preserves exact Markdown including incomplete syntax', () => {
  vi.useFakeTimers();
  for (const source of Object.values(STREAMING_FIXTURES)) {
    for (const chunkSize of [1, 2, 7, 64]) {
      const session = createStreamingSession();
      simulateStream(session.start(), source, { delay: () => 1, chunkSize });
      vi.runAllTimers();
      expect(session.getState().status).toBe('completed');
      expect(session.getState().markdown).toBe(source);
      expect(vi.getTimerCount()).toBe(0);
    }
  }
  expect(inspectStreamingMarkdown(STREAMING_FIXTURES.plugins).map(entry => entry.kind)).toEqual(expect.arrayContaining(['math-block', 'mermaid', 'cjk-emphasis']));
});

test('cancel, restart, error and disposal stop producer tasks and late callbacks', () => {
  vi.useFakeTimers();
  const onComplete = vi.fn(); const onError = vi.fn();
  const session = createStreamingSession({ onComplete, onError });
  const old = session.start(); simulateStream(old, STREAMING_FIXTURES.markdown, { delay: () => 20 });
  session.cancel(); expect(vi.getTimerCount()).toBe(0);
  const next = session.start(); simulateStream(next, STREAMING_FIXTURES.markdown, { delay: () => 1, failAt: 48 });
  expect(old.append('obsolete')).toBe(false);
  vi.runAllTimers(); expect(onError).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
  simulateStream(session.start(), STREAMING_FIXTURES.markdown, { delay: () => 1 });
  session.dispose(); vi.runAllTimers();
  expect(vi.getTimerCount()).toBe(0); expect(onComplete).not.toHaveBeenCalled();
});
