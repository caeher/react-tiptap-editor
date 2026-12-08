"use client";

/**
 * `@caeher/react-tiptap-editor/streaming`
 *
 * Isolated entry: it is the only place that imports `streamdown`. The main
 * entry (`@caeher/react-tiptap-editor`) never imports it, so consumers that only
 * use `Editor` / `ContentEditorPreview` do not need to install Streamdown.
 */
export {
  StreamingContentPreview,
  type StreamingContentPreviewProps,
  type StreamingContentPreviewContentProps,
  type StreamingContentPreviewSessionProps,
  type StreamingPreviewPlugins,
} from './StreamingContentPreview';
export { createStreamingSession, createStreamingSessionId, IDLE_STREAMING_STATE } from './session';
export { createStreamingInsertion, type StreamingInsertionOptions } from './insertion';
export { useStreamingSession, type UseStreamingSessionResult } from './useStreamingSession';
export { useStreamingHandoff, inspectStreamingMarkdown, type StreamingHandoffOptions } from './useStreamingHandoff';
export { StreamingEditorFlow, type StreamingEditorFlowProps } from './StreamingEditorFlow';
export { STREAMING_COMPATIBILITY_MATRIX, type StreamingCompatibilityEntry } from './compatibility';
export type {
  ConsumeOptions,
  StartSessionOptions,
  StreamingCancelReason,
  StreamingPluginName,
  StreamingSessionCallbacks,
  StreamingSessionController,
  StreamingSessionHandle,
  StreamingSessionId,
  StreamingSessionOptions,
  StreamingSessionResult,
  StreamingSessionState,
  StreamingSourceKind,
  StreamingStatus,
  StreamingTerminalStatus,
  StreamingTheme,
  TiptapHandoffSupport,
  TiptapIncompatibility,
  TiptapIncompatibilityKind,
} from './types';
