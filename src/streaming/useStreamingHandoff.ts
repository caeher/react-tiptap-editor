import { useEffect, useRef, useState } from 'react';
import type { StreamingSessionState, TiptapIncompatibility } from './types';
import { inspectPluginMarkdown, type PluginSyntaxPresence } from '../plugins/markdown-inspection';

/** Conservative review: ambiguous syntax requires explicit acceptance. */
export function inspectStreamingMarkdown(
  markdown: string,
  disabledFeatures: readonly string[] = [],
  plugins: readonly PluginSyntaxPresence[] = [],
): TiptapIncompatibility[] {
  const result: TiptapIncompatibility[] = inspectPluginMarkdown(markdown, plugins).map((diagnostic) => ({
    kind: diagnostic.kind as TiptapIncompatibility['kind'],
    handling: 'requires-confirmation',
    range: diagnostic.range,
    requiredPlugin: diagnostic.requiredPlugin,
    message: diagnostic.message,
  }));
  const patterns: [TiptapIncompatibility['kind'], RegExp][] = [
    ['raw-html', /<\/?[a-zA-Z][^>]*>/g],
    ['cjk-emphasis', /[\u3000-\u9fff][*_]|[*_][\u3000-\u9fff]/g],
    ['disabled-feature', /^#{5,6}\s.+/gm],
  ];
  const featurePatterns: Record<string, RegExp> = {
    headings: /^#{1,6}\s.+/gm,
    lists: /^\s*(?:[-+*]|\d+[.)])\s.+/gm,
    codeBlock: /^\s*(?:`{3,}|~{3,}).*/gm,
    table: /^\s*\|.*\|\s*$/gm,
    image: /!\[[^\]]*\]\([^)]*\)/g,
    link: /\[[^\]]*\]\([^)]*\)/g,
    blockquote: /^\s*>.+/gm,
    horizontalRule: /^\s*(?:---+|\*\*\*+|___+)\s*$/gm,
    textFormatting: /\*[^*]+\*|_[^_]+_|~~[^~]+~~|`[^`]+`/g,
  };
  for (const feature of disabledFeatures) {
    if (featurePatterns[feature]) patterns.push(['disabled-feature', featurePatterns[feature]]);
  }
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
  const [handledSnapshot, setHandledSnapshot] = useState<ReadonlySet<string>>(() => new Set());
  const incompatibilities = inspect(session.markdown);
  const terminal = session.status === 'completed' || session.status === 'cancelled' || session.status === 'error';
  const pending = terminal && session.sessionId !== null && !handledSnapshot.has(session.sessionId);
  const accept = (confirmLoss = false) => {
    if (!terminal || !session.sessionId || handled.current.has(session.sessionId) || (incompatibilities.length > 0 && !confirmLoss)) return false;
    handled.current.add(session.sessionId);
    setHandledSnapshot(new Set(handled.current));
    onAccept(session.markdown, session.sessionId);
    return true;
  };
  const discard = () => {
    if (session.sessionId && !handled.current.has(session.sessionId)) {
      handled.current.add(session.sessionId);
      setHandledSnapshot(new Set(handled.current));
    }
  };
  useEffect(() => {
    if (autoAccept && session.status === 'completed') accept();
  });
  return { accept, discard, pending, incompatibilities, source: session.markdown };
}
