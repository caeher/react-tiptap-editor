import { useMemo } from 'react';
import { Streamdown, type ControlsConfig, type MermaidOptions, type PluginConfig } from 'streamdown';
import type { StreamingSessionState, StreamingStatus, StreamingTheme } from './types';

/**
 * Optional Streamdown plugins. Import them yourself so they stay optional and
 * are only loaded when enabled:
 *
 * ```ts
 * import { code } from '@streamdown/code';
 * <StreamingContentPreview plugins={{ code }} … />
 * ```
 */
export type StreamingPreviewPlugins = PluginConfig;

interface StreamingContentPreviewBaseProps {
  className?: string;
  /** Same values as `EditorConfig.theme`. Default: `'system'`. */
  theme?: StreamingTheme;
  plugins?: StreamingPreviewPlugins;
  /**
   * Visual animation of newly received text. Purely cosmetic: it never affects
   * the received data or `status`. Default: `true`.
   */
  animated?: boolean;
  /** Show a caret at the end of the text while streaming. Default: `false`. */
  caret?: boolean;
  /** Copy/download controls for code, tables, diagrams and images. */
  controls?: ControlsConfig;
  /** Mermaid options. `securityLevel` is forced to `'strict'`. */
  mermaid?: MermaidOptions;
  'aria-label'?: string;
}

/** Controlled accumulated Markdown (e.g. a chat message that grows over time). */
export interface StreamingContentPreviewContentProps extends StreamingContentPreviewBaseProps {
  /** Accumulated Markdown received so far. Rendered as-is; never mutated. */
  content: string;
  /** Reception status of `content`. Default: `'idle'`. */
  status?: StreamingStatus;
  session?: never;
}

/** Driven by a session controller (`useStreamingSession().state`). */
export interface StreamingContentPreviewSessionProps extends StreamingContentPreviewBaseProps {
  session: StreamingSessionState;
  content?: never;
  status?: never;
}

/**
 * Exactly one source controls the preview: either `content` (+ `status`) or
 * `session`. Passing both is a type error; at runtime `session` wins.
 */
export type StreamingContentPreviewProps =
  | StreamingContentPreviewContentProps
  | StreamingContentPreviewSessionProps;

const ROOT_CLASS =
  'te-streaming overflow-hidden rounded-2xl border border-[var(--te-border)] bg-[var(--te-bg-surface)] text-[var(--te-text)]';
const CONTENT_CLASS =
  'te-streaming-content prose max-w-none px-4 py-3 text-[15px] leading-relaxed text-inherit';

/**
 * Read-only progressive Markdown renderer powered by Streamdown.
 *
 * - Incomplete syntax is repaired for display only; the Markdown you pass in
 *   (or the session's canonical Markdown) is never modified.
 * - Raw HTML is not rendered (mirrors the editor's `html: false`).
 * - No network calls: the transport belongs to the consumer.
 */
export function StreamingContentPreview(props: StreamingContentPreviewProps) {
  const {
    className = '',
    theme = 'system',
    plugins,
    animated = true,
    caret = false,
    controls,
    mermaid,
  } = props;

  const markdown = props.session ? props.session.markdown : (props.content ?? '');
  const status: StreamingStatus = props.session ? props.session.status : (props.status ?? 'idle');
  const isStreaming = status === 'streaming';

  const mermaidOptions = useMemo<MermaidOptions>(
    () => ({ ...mermaid, config: { ...mermaid?.config, securityLevel: 'strict' } }),
    [mermaid]
  );

  const themeClass = theme === 'dark' ? 'dark' : theme === 'light' ? 'light' : '';

  return (
    <div
      className={`${ROOT_CLASS} ${themeClass} ${className}`}
      data-status={status}
      data-session-id={props.session?.sessionId ?? undefined}
      aria-busy={isStreaming}
      aria-label={props['aria-label']}
    >
      <Streamdown
        className={CONTENT_CLASS}
        mode="streaming"
        isAnimating={isStreaming}
        animated={animated}
        caret={caret ? 'block' : undefined}
        parseIncompleteMarkdown
        skipHtml
        plugins={plugins}
        controls={controls}
        mermaid={mermaidOptions}
      >
        {markdown}
      </Streamdown>
    </div>
  );
}
