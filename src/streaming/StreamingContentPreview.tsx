import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Block, Streamdown, type BlockProps, type ControlsConfig, type MermaidOptions, type PluginConfig } from 'streamdown';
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
  /** Minimum visual refresh interval in milliseconds. Default: 32. */
  updateInterval?: number;
  /** Follow updates while the reader remains at the bottom of this scroll container. */
  autoScroll?: boolean;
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

class PreviewBoundary extends Component<{ children: ReactNode; source: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <pre>{this.props.source}</pre> : this.props.children; }
}

function safeUrl(url: string, key: string) {
  try {
    const parsed = new URL(url);
    return (key === 'src' ? ['https:'] : ['https:', 'http:', 'mailto:']).includes(parsed.protocol) ? url : '';
  } catch { return ''; }
}

function SafeBlock(props: BlockProps) {
  return <PreviewBoundary source={props.content}><Block {...props} /></PreviewBoundary>;
}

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
  const root = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [displayed, setDisplayed] = useState(markdown);
  const latest = useRef(markdown);
  useEffect(() => { latest.current = markdown; }, [markdown]);
  const interval = props.updateInterval ?? 32;
  useEffect(() => {
    if (!isStreaming) return;
    const timer = setInterval(() => setDisplayed(latest.current), Math.max(16, Number.isFinite(interval) ? interval : 32));
    return () => clearInterval(timer);
  }, [isStreaming, interval]);
  const visible = isStreaming ? displayed : markdown;
  useEffect(() => {
    if (props.autoScroll && following.current && root.current) root.current.scrollTop = root.current.scrollHeight;
  }, [visible, props.autoScroll]);

  const mermaidOptions = useMemo<MermaidOptions>(
    () => ({ ...mermaid, config: { ...mermaid?.config, securityLevel: 'strict' } }),
    [mermaid]
  );

  const themeClass = theme === 'dark' ? 'dark' : theme === 'light' ? 'light' : '';

  return (
    <div
      ref={root}
      tabIndex={props.autoScroll ? 0 : undefined}
      onScroll={() => {
        const el = root.current;
        if (el) following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 32;
      }}
      className={`${ROOT_CLASS} ${themeClass} ${className}`}
      data-status={status}
      data-session-id={props.session?.sessionId ?? undefined}
      aria-busy={isStreaming}
      aria-label={props['aria-label']}
    >
      {isStreaming && <span className="te-streaming-indicator" aria-hidden="true">Generating…</span>}
      <PreviewBoundary source={visible}>
      <Streamdown
        BlockComponent={SafeBlock}
        className={CONTENT_CLASS}
        mode="streaming"
        isAnimating={isStreaming}
        animated={animated}
        caret={caret ? 'block' : undefined}
        parseIncompleteMarkdown
        skipHtml
        urlTransform={safeUrl}
        plugins={plugins}
        controls={controls}
        mermaid={mermaidOptions}
      >
        {isStreaming ? displayed : markdown}
      </Streamdown>
      </PreviewBoundary>
    </div>
  );
}
