import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStreamingSession } from '../src/streaming/session.ts';

test('canonical source, empty deltas and terminal callbacks', () => {
  let completed = 0;
  const controller = createStreamingSession({ onComplete: () => completed++ });
  const handle = controller.start();
  handle.append(''); handle.append('**hello'); handle.append('**');
  assert.equal(controller.getState().deltaCount, 2);
  assert.equal(handle.complete(), true);
  assert.equal(handle.complete(), false);
  assert.equal(handle.append('late'), false);
  assert.equal(controller.getState().markdown, '**hello**');
  assert.equal(completed, 1);
});

test('cancel during pending read closes iterator and discards late result', async () => {
  let resolve;
  let closed = 0;
  const source = { [Symbol.asyncIterator]() { return {
    next: () => new Promise(r => { resolve = r; }),
    return: async () => { closed++; return { done: true }; },
  }; } };
  const controller = createStreamingSession();
  const result = controller.consume(source);
  controller.cancel();
  assert.equal((await result).status, 'cancelled');
  const next = controller.start(); next.append('new');
  resolve({ value: 'late', done: false });
  await Promise.resolve();
  assert.equal(controller.getState().markdown, 'new');
  assert.equal(closed, 1);
});

test('source errors preserve partial and retry invalidates old handle', async () => {
  const controller = createStreamingSession();
  const result = await controller.consume((async function* () { yield 'partial'; throw Error('failed'); })());
  assert.equal(result.status, 'error'); assert.equal(result.markdown, 'partial');
  const old = controller.start(); const current = controller.start();
  assert.equal(old.append('stale'), false);
  current.append('fresh'); controller.dispose();
  assert.equal(current.append('late'), false);
  assert.equal(current.signal.aborted, true);
  controller.reset(); assert.equal(controller.getState().status, 'idle');
});
