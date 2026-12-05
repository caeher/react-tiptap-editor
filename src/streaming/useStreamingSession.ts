import { useEffect, useState, useSyncExternalStore } from 'react';
import { createStreamingSession, updateStreamingSessionCallbacks } from './session';
import type {
  StreamingSessionController,
  StreamingSessionOptions,
  StreamingSessionState,
} from './types';

export interface UseStreamingSessionResult {
  /** Current snapshot; pass it to `<StreamingContentPreview session={state} />`. */
  state: StreamingSessionState;
  /** Stable controller. Its methods are stable too and safe in effect deps. */
  controller: StreamingSessionController;
  start: StreamingSessionController['start'];
  consume: StreamingSessionController['consume'];
  cancel: StreamingSessionController['cancel'];
  reset: StreamingSessionController['reset'];
}

/**
 * React binding for {@link createStreamingSession}.
 *
 * Callbacks always see the latest props. On unmount the active session is
 * disposed silently: its signal aborts and no callback fires afterwards.
 * `generateId` is read once, when the controller is created.
 */
export function useStreamingSession(options: StreamingSessionOptions = {}): UseStreamingSessionResult {
  const [controller] = useState(() => createStreamingSession(options));
  const { onComplete, onError, onCancel } = options;

  useEffect(() => {
    updateStreamingSessionCallbacks(controller, { onComplete, onError, onCancel });
  }, [controller, onComplete, onError, onCancel]);

  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);

  useEffect(() => () => controller.dispose(), [controller]);

  return {
    state,
    controller,
    start: controller.start,
    consume: controller.consume,
    cancel: controller.cancel,
    reset: controller.reset,
  };
}
