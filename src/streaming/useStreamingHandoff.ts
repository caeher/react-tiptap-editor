import { useEffect, useRef, useState } from 'react';
import type { StreamingSessionState, TiptapIncompatibility } from './types';

/** Conservative review: ambiguous syntax requires explicit acceptance. */
export function inspectStreamingMarkdown(markdown: string): TiptapIncompatibility[] {
  const result: TiptapIncompatibility[] = [];
  const patterns: [TiptapIncompatibility['kind'], RegExp][] = [
    ['mermaid', /^\s*(`{3,}|~{3,})mermaid\b/gm],
    ['math-block', /\$\$[\s\S]*?(?:\$\$|$)/g],
    ['math-inline', /(?<!\$)\$(?!\$)[^\n$]+\$/g],
    ['raw-html', /<\/?[a-zA-Z][^>]*>/g],
    ['footnote', /\[\^[^\]]+\]/g],
    ['cjk-emphasis', /[\u3000-\u9fff][*_]|[*_][\u3000-\u9fff]/g],
    ['disabled-feature', /^#{5,6}\s.+/gm],
  ];
  for (const [kind, pattern] of patterns) {
    for (const match of markdown.matchAll(pattern)) result.push({
      kind, handling: 'requires-confirmation',
      range: { start: match.index!, end: match.index! + match[0].length },
      message: `Review ${kind} before converting to the editor. Original source is retained.`,
    });
  }
  return result;
}

export interface StreamingHandoffOptions {
  session: StreamingSessionState;
  /** Set the controlled Editor content here. Called at most once per session. */
  onAccept: (markdown: string, sessionId: string) => void;
  /** Automatic completion is opt-in; partial/error results always require accept(). */
  autoAccept?: boolean;
  /** Supply schema/config-specific diagnostics, including disabled editor features. */
  inspect?: (markdown: string) => readonly TiptapIncompatibility[];
}

/** Keeps the existing document untouched until a terminal result is accepted. */
export function useStreamingHandoff({ session, onAccept, autoAccept = false, inspect = inspectStreamingMarkdown }: StreamingHandoffOptions) {
  const handled = useRef(new Set<string>());
  const [, refresh] = useState(0);
  const incompatibilities = inspect(session.markdown);
  const terminal = session.status === 'completed' || session.status === 'cancelled' || session.status === 'error';
  const pending = terminal && session.sessionId !== null && !handled.current.has(session.sessionId);
  const accept = (confirmLoss = false) => {
    if (!pending || !session.sessionId || (incompatibilities.length > 0 && !confirmLoss)) return false;
    handled.current.add(session.sessionId);
    refresh(value => value + 1);
    onAccept(session.markdown, session.sessionId);
    return true;
  };
  const discard = () => {
    if (session.sessionId && !handled.current.has(session.sessionId)) {
      handled.current.add(session.sessionId);
      refresh(value => value + 1);
    }
  };
  useEffect(() => {
    if (autoAccept && session.status === 'completed') accept();
  });
  return { accept, discard, pending, incompatibilities, source: session.markdown };
}
