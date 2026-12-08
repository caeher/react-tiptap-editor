/**
 * Streaming contract for `@caeher/react-tiptap-editor/streaming`.
 *
 * The contract is provider-agnostic: nothing here knows about a specific AI SDK,
 * HTTP transport or model. Consumers own the transport (fetch, SSE, WebSocket…)
 * and feed text into a session; the renderer never performs network calls.
 *
 * Two independent notions are kept apart on purpose:
 * - **Data reception** (`StreamingStatus`): whether text is still arriving.
 * - **Visual animation** (`isAnimating` in the preview): whether the renderer is
 *   still showing a "generating" affordance. Animation can be disabled or end
 *   later than reception; it never changes the received data.
 */

/**
 * Same values as `EditorTheme` from the main entry. Declared here so this entry
 * does not import editor modules.
 */
export type StreamingTheme = 'light' | 'dark' | 'system';

/** Lifecycle of a streaming session (data reception, not animation). */
export type StreamingStatus = 'idle' | 'streaming' | 'completed' | 'cancelled' | 'error';

/** Terminal statuses: once reached, a session never changes again. */
export type StreamingTerminalStatus = Extract<StreamingStatus, 'completed' | 'cancelled' | 'error'>;

/** Opaque identifier of a session. Every `start()`/`consume()` creates a new one. */
export type StreamingSessionId = string;

/**
 * Who feeds a session. Fixed when the session starts, so two sources can never
 * control the same session:
 * - `push`: the consumer calls `handle.append(delta)` (SSE callbacks, sockets…).
 * - `iterable`: the controller reads an `AsyncIterable<string>` of deltas.
 *
 * Fully controlled accumulated Markdown (e.g. `useChat().messages[n].content`)
 * does not need a session at all: pass `content` + `status` to the preview.
 */
export type StreamingSourceKind = 'push' | 'iterable';

/** Why a session was cancelled. */
export type StreamingCancelReason =
  /** `handle.cancel()` / `controller.cancel()` without a reason. */
  | 'user'
  /** A newer session was started while this one was streaming. */
  | 'superseded'
  /** `controller.reset()` was called while streaming. */
  | 'reset'
  /** The `AbortSignal` passed to `consume()` was aborted. */
  | 'aborted'
  /** The owner (hook/component) unmounted. No callbacks fire for this reason. */
  | 'disposed'
  | (string & {});

/** Immutable snapshot of the controller's current session. */
export interface StreamingSessionState {
  /** `null` while idle (never started or after `reset()`). */
  readonly sessionId: StreamingSessionId | null;
  readonly status: StreamingStatus;
  /**
   * Canonical Markdown: the exact concatenation of every accepted delta (plus
   * `initialMarkdown`). Visual repairs of incomplete syntax (closing `**`,
   * unterminated fences, partial links…) are applied only while rendering and
   * are **never** written here. Partial text is kept on cancel and error.
   */
  readonly markdown: string;
  readonly source: StreamingSourceKind | null;
  /** Number of non-empty deltas accepted in this session. */
  readonly deltaCount: number;
  /** Set only when `status === 'error'`. */
  readonly error: Error | null;
  /** Set only when `status === 'cancelled'`. */
  readonly cancelReason: StreamingCancelReason | null;
}

/** Final snapshot handed to callbacks and returned by `consume()`. */
export interface StreamingSessionResult {
  readonly sessionId: StreamingSessionId;
  readonly status: StreamingTerminalStatus;
  readonly markdown: string;
  readonly error: Error | null;
  readonly cancelReason: StreamingCancelReason | null;
}

export interface StreamingSessionCallbacks {
  /** Fired once when a session completes. */
  onComplete?: (result: StreamingSessionResult) => void;
  /** Fired once when a session fails. Partial `markdown` is preserved. */
  onError?: (result: StreamingSessionResult) => void;
  /**
   * Fired once when a session is cancelled (user, superseded, reset, aborted).
   * Not fired when the owner is disposed/unmounted.
   */
  onCancel?: (result: StreamingSessionResult) => void;
}

export interface StreamingSessionOptions extends StreamingSessionCallbacks {
  /** Custom id generator. Defaults to `crypto.randomUUID()` with a counter fallback. */
  generateId?: () => StreamingSessionId;
}

export interface StartSessionOptions {
  /** Explicit id (e.g. the id of the chat message being generated). Must be unique. */
  sessionId?: StreamingSessionId;
  /** Markdown the session starts with (e.g. resuming a partial result on retry). */
  initialMarkdown?: string;
}

export interface ConsumeOptions extends StartSessionOptions {
  /** Aborting it cancels the session with reason `'aborted'`. */
  signal?: AbortSignal;
}

/**
 * Handle bound to one session. Every method is a no-op returning `false` once the
 * session is terminal or no longer the active one, so a stale producer can never
 * modify a newer session.
 */
export interface StreamingSessionHandle {
  readonly sessionId: StreamingSessionId;
  /**
   * Aborted as soon as this session stops being active for any reason
   * (complete, error, cancel, superseded, reset, dispose). Pass it to `fetch`
   * or your SDK so the transport stops too: the consumer owns the transport.
   */
  readonly signal: AbortSignal;
  /** `true` while this session is the active one and still streaming. */
  isActive(): boolean;
  /** Appends a text delta. Empty deltas are accepted but do not notify. */
  append(delta: string): boolean;
  complete(): boolean;
  fail(error: unknown): boolean;
  cancel(reason?: StreamingCancelReason): boolean;
}

/** Framework-agnostic session controller. */
export interface StreamingSessionController {
  getState(): StreamingSessionState;
  /** Subscribe to state changes. Compatible with `useSyncExternalStore`. */
  subscribe(listener: () => void): () => void;
  /**
   * Starts a `push` session. A session that is still streaming is cancelled
   * first with reason `'superseded'`. Retrying = calling `start()` again: a new
   * id is issued and the previous handle becomes inert.
   */
  start(options?: StartSessionOptions): StreamingSessionHandle;
  /**
   * Starts an `iterable` session and reads the deltas. Never rejects: resolves
   * with the terminal result. When the session is cancelled while waiting for
   * the next chunk, `iterator.return()` is called and late chunks are discarded.
   */
  consume(source: AsyncIterable<string>, options?: ConsumeOptions): Promise<StreamingSessionResult>;
  /** Cancels the active session if it is streaming. */
  cancel(reason?: StreamingCancelReason): boolean;
  /** Cancels the active session (reason `'reset'`) and returns to `idle` with empty Markdown. */
  reset(): void;
  /**
   * Silently stops the active session (reason `'disposed'`, no callbacks) and
   * aborts its signal. The controller stays usable, which keeps React Strict
   * Mode's mount → unmount → mount cycle safe.
   */
  dispose(): void;
}

/* -------------------------------------------------------------------------- */
/*                       Preview ↔ TipTap compatibility                        */
/* -------------------------------------------------------------------------- */

/** Optional Streamdown plugins the preview understands. */
export type StreamingPluginName = 'code' | 'math' | 'mermaid' | 'cjk';

/** How a construct behaves when the canonical Markdown is handed to the TipTap editor. */
export type TiptapHandoffSupport =
  /** Round-trips through the editor schema. */
  | 'supported'
  /** Kept, but with reduced semantics (e.g. diagram kept as a code block). */
  | 'preserved-as-code'
  /** Kept as literal text; its rendered meaning is lost in the editor. */
  | 'preserved-as-text'
  /** Conversion can change or lose content: needs an explicit user decision. */
  | 'requires-confirmation';

export type TiptapIncompatibilityKind =
  | 'math-block'
  | 'math-inline'
  | 'mermaid'
  | 'raw-html'
  | 'footnote'
  | 'cjk-emphasis'
  | 'citation'
  | 'target-label'
  | 'smiles'
  | 'bibliography'
  | 'toc'
  | 'figure'
  | 'table'
  | 'callout'
  | 'theorem'
  | 'proof'
  /** Construct exists in the schema but is disabled by `EditorConfig.features`. */
  | 'disabled-feature';

/**
 * Report entry for content that the preview can render but the TipTap schema
 * cannot represent faithfully. Reports never mutate the canonical Markdown:
 * the source is always preserved and conversion that would lose information
 * requires an explicit choice by the consumer.
 */
export interface TiptapIncompatibility {
  readonly kind: TiptapIncompatibilityKind;
  readonly handling: Exclude<TiptapHandoffSupport, 'supported'>;
  /** Offsets into the canonical Markdown (`[start, end)`). */
  readonly range: { readonly start: number; readonly end: number };
  /** Optional plugin ID that provides a lossless schema/codec for this syntax. */
  readonly requiredPlugin?: string;
  /** Human readable explanation, safe to show in UI. */
  readonly message: string;
}
