import type {
  ConsumeOptions,
  StartSessionOptions,
  StreamingCancelReason,
  StreamingSessionCallbacks,
  StreamingSessionController,
  StreamingSessionHandle,
  StreamingSessionId,
  StreamingSessionOptions,
  StreamingSessionResult,
  StreamingSessionState,
  StreamingSourceKind,
  StreamingTerminalStatus,
} from './types';

export const IDLE_STREAMING_STATE: StreamingSessionState = Object.freeze({
  sessionId: null,
  status: 'idle',
  markdown: '',
  source: null,
  deltaCount: 0,
  error: null,
  cancelReason: null,
});

let idCounter = 0;

/** Default session id generator: `crypto.randomUUID()` when available. */
export function createStreamingSessionId(): StreamingSessionId {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (typeof cryptoApi?.randomUUID === 'function') return cryptoApi.randomUUID();
  idCounter += 1;
  return `te-stream-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

function toError(error: unknown): Error {
  if (error instanceof Error) return error;
  return new Error(typeof error === 'string' ? error : 'Streaming source failed', { cause: error });
}

function reportCallbackError(error: unknown) {
  const report = (globalThis as { reportError?: (e: unknown) => void }).reportError;
  if (typeof report === 'function') report(error);
  else console.error(error);
}

const ABORTED: unique symbol = Symbol('aborted');

/** Resolves with `ABORTED` as soon as `signal` aborts, without leaking rejections. */
function raceAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T | typeof ABORTED> {
  if (signal.aborted) {
    promise.catch(() => undefined);
    return Promise.resolve(ABORTED);
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => resolve(ABORTED);
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      }
    );
  });
}

const callbackUpdaters = new WeakMap<StreamingSessionController, (callbacks: StreamingSessionCallbacks) => void>();

/**
 * Internal: replaces the callbacks of a controller (used by `useStreamingSession`
 * so callbacks always see the latest props). Not part of the public API.
 */
export function updateStreamingSessionCallbacks(
  controller: StreamingSessionController,
  callbacks: StreamingSessionCallbacks
) {
  callbackUpdaters.get(controller)?.(callbacks);
}

type SessionRecord = {
  readonly id: StreamingSessionId;
  readonly abort: AbortController;
  result: StreamingSessionResult | null;
};

/**
 * Creates a framework-agnostic streaming session controller.
 *
 * - The canonical Markdown is the exact concatenation of accepted deltas.
 * - Each session has its own handle and `AbortSignal`; handles of older
 *   sessions become inert, so late producers cannot touch a newer session.
 * - Callbacks fire at most once per session and never after `dispose()`.
 */
export function createStreamingSession(options: StreamingSessionOptions = {}): StreamingSessionController {
  const listeners = new Set<() => void>();
  let state: StreamingSessionState = IDLE_STREAMING_STATE;
  let active: SessionRecord | null = null;
  let callbacks: StreamingSessionCallbacks = {
    onComplete: options.onComplete,
    onError: options.onError,
    onCancel: options.onCancel,
  };

  const setState = (next: StreamingSessionState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };

  const isStreaming = (record: SessionRecord) =>
    active === record && state.status === 'streaming';

  function finish(
    record: SessionRecord,
    status: StreamingTerminalStatus,
    details: { error?: Error; cancelReason?: StreamingCancelReason },
    notify: boolean
  ): boolean {
    if (!isStreaming(record)) return false;
    active = null;
    const error = details.error ?? null;
    const cancelReason = details.cancelReason ?? null;
    // Capture the result before notifying: a listener may start a new session synchronously.
    record.result = { sessionId: record.id, status, markdown: state.markdown, error, cancelReason };
    setState({ ...state, status, error, cancelReason });
    record.abort.abort(error ?? cancelReason ?? status);

    if (!notify) return true;
    const callback =
      status === 'completed' ? callbacks.onComplete : status === 'error' ? callbacks.onError : callbacks.onCancel;
    if (callback) {
      try {
        callback(record.result);
      } catch (callbackError) {
        reportCallbackError(callbackError);
      }
    }
    return true;
  }

  function begin(source: StreamingSourceKind, startOptions: StartSessionOptions = {}): SessionRecord {
    if (active) finish(active, 'cancelled', { cancelReason: 'superseded' }, true);
    const record: SessionRecord = {
      id: startOptions.sessionId ?? (options.generateId ?? createStreamingSessionId)(),
      abort: new AbortController(),
      result: null,
    };
    active = record;
    setState({
      sessionId: record.id,
      status: 'streaming',
      markdown: startOptions.initialMarkdown ?? '',
      source,
      deltaCount: 0,
      error: null,
      cancelReason: null,
    });
    return record;
  }

  function append(record: SessionRecord, delta: string): boolean {
    if (!isStreaming(record) || typeof delta !== 'string') return false;
    if (delta.length === 0) return true;
    setState({ ...state, markdown: state.markdown + delta, deltaCount: state.deltaCount + 1 });
    return true;
  }

  function createHandle(record: SessionRecord): StreamingSessionHandle {
    return {
      sessionId: record.id,
      signal: record.abort.signal,
      isActive: () => isStreaming(record),
      append: (delta) => append(record, delta),
      complete: () => finish(record, 'completed', {}, true),
      fail: (error) => finish(record, 'error', { error: toError(error) }, true),
      cancel: (reason = 'user') => finish(record, 'cancelled', { cancelReason: reason }, true),
    };
  }

  async function consume(
    source: AsyncIterable<string>,
    consumeOptions: ConsumeOptions = {}
  ): Promise<StreamingSessionResult> {
    const { signal, ...startOptions } = consumeOptions;
    const record = begin('iterable', startOptions);
    const onExternalAbort = () => finish(record, 'cancelled', { cancelReason: 'aborted' }, true);

    if (signal?.aborted) onExternalAbort();
    else signal?.addEventListener('abort', onExternalAbort, { once: true });

    let iterator: AsyncIterator<string> | undefined;
    let sourceSettled = false;
    try {
      iterator = source[Symbol.asyncIterator]();
      while (isStreaming(record)) {
        const next = await raceAbort(iterator.next(), record.abort.signal);
        if (next === ABORTED || !isStreaming(record)) break;
        if (next.done) {
          sourceSettled = true;
          finish(record, 'completed', {}, true);
          break;
        }
        if (typeof next.value !== 'string') {
          finish(record, 'error', { error: new TypeError('Streaming sources must yield strings') }, true);
          break;
        }
        append(record, next.value);
      }
    } catch (error) {
      sourceSettled = true;
      finish(record, 'error', { error: toError(error) }, true);
    } finally {
      signal?.removeEventListener('abort', onExternalAbort);
      if (!sourceSettled && iterator?.return) {
        // Close the source without waiting: a hung source must not block us.
        try {
          Promise.resolve(iterator.return()).catch(() => undefined);
        } catch {
          // ignore errors from closing the source
        }
      }
    }

    return record.result!;
  }

  const controller: StreamingSessionController = {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start: (startOptions) => createHandle(begin('push', startOptions)),
    consume,
    cancel: (reason = 'user') => (active ? finish(active, 'cancelled', { cancelReason: reason }, true) : false),
    reset: () => {
      if (active) finish(active, 'cancelled', { cancelReason: 'reset' }, true);
      active = null;
      if (state !== IDLE_STREAMING_STATE) setState(IDLE_STREAMING_STATE);
    },
    dispose: () => {
      if (active) finish(active, 'cancelled', { cancelReason: 'disposed' }, false);
      active = null;
    },
  };
  callbackUpdaters.set(controller, (next) => {
    callbacks = { onComplete: next.onComplete, onError: next.onError, onCancel: next.onCancel };
  });
  return controller;
}
