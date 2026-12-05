import type { ReactNode } from 'react';
import { StreamingContentPreview, type StreamingPreviewPlugins } from './StreamingContentPreview';
import { useStreamingHandoff, type StreamingHandoffOptions } from './useStreamingHandoff';

export interface StreamingEditorFlowProps extends StreamingHandoffOptions {
  plugins?: StreamingPreviewPlugins;
  /** Render the consumer's controlled Editor; it stays mounted across generations. */
  children: ReactNode;
  /** Render review controls; accept(true) explicitly approves conversion loss. */
  review: (handoff: ReturnType<typeof useStreamingHandoff>) => ReactNode;
}

/** Composition without importing TipTap into the optional streaming entry. */
export function StreamingEditorFlow({ children, review, plugins, ...options }: StreamingEditorFlowProps) {
  const handoff = useStreamingHandoff(options);
  return <>
    {options.session.status !== 'idle' && <StreamingContentPreview session={options.session} plugins={plugins} />}
    {review(handoff)}
    {children}
  </>;
}
