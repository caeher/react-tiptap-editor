import type { Editor } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import { TextSelection, type Transaction } from '@tiptap/pm/state';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { DOMParser, Slice } from '@tiptap/pm/model';
import type { StreamingSessionController, TiptapIncompatibility } from './types';
import { inspectStreamingMarkdown } from './useStreamingHandoff';

export interface StreamingInsertionOptions {
  editor: Editor;
  session: StreamingSessionController;
  autoAccept?: boolean;
  inspect?: (markdown: string) => readonly TiptapIncompatibility[];
}

/** Pair with StreamingContentPreview. Preview never writes to the editor. */
export function createStreamingInsertion({ editor, session, autoAccept = false, inspect = inspectStreamingMarkdown }: StreamingInsertionOptions) {
  let target: { id: string; from: number; to: number; document: ProseMirrorNode; conflict: boolean } | null = null;
  let disposed = false;
  const writable = () => !disposed && !editor.isDestroyed && editor.isEditable;
  const onTransaction = ({ transaction }: { transaction: Transaction }) => {
    if (!target || !transaction.docChanged) return;
    // Inspect each step in its own coordinate system, then map the endpoints.
    transaction.steps.forEach((step, index) => {
      if (!target) return;
      const map = transaction.mapping.maps[index];
      let changed = false;
      map.forEach((from, to) => {
        if (target && (target.from === target.to
          ? from <= target.from && to >= target.to
          : from < target.to && to > target.from || from === to && from > target.from && from < target.to)) changed = true;
      });
      // Mark-only steps have an empty map but can still modify the destination.
      const bounds = step as unknown as { from?: number; to?: number };
      if (bounds.from !== undefined && bounds.to !== undefined && bounds.from < target.to && bounds.to > target.from) changed = true;
      target.conflict ||= changed;
      const empty = target.from === target.to;
      target.from = map.map(target.from, 1);
      target.to = empty ? target.from : map.map(target.to, -1);
      if (target.to < target.from) { target.to = target.from; target.conflict = true; }
    });
  };
  editor.on('transaction', onTransaction);
  const discard = () => { target = null; };
  const accept = (options: { confirmLoss?: boolean; useCurrentSelection?: boolean } = {}) => {
    const state = session.getState();
    if (!writable() || !target || state.sessionId !== target.id || state.status !== 'completed') return false;
    if (target.conflict && !options.useCurrentSelection) return false;
    if (inspect(state.markdown).length && !options.confirmLoss) return false;
    const storage = editor.storage as { markdown?: { parser?: { parse: (source: string) => string } } };
    if (!storage.markdown?.parser) return false;
    // Parse canonical Markdown once; never persist renderer repairs.
    const element = document.createElement('div');
    element.innerHTML = storage.markdown.parser.parse(state.markdown);
    const parsed = DOMParser.fromSchema(editor.schema).parse(element);
    // Inline prose joins the surrounding paragraph. Structured blocks stay closed
    // so a trailing code block/list cannot absorb the untouched document suffix.
    const singleParagraph = parsed.childCount === 1 && parsed.firstChild?.type.name === 'paragraph';
    const content = new Slice(singleParagraph ? parsed.firstChild!.content : parsed.content, 0, 0);
    const range = options.useCurrentSelection ? editor.state.selection : target;
    const tr = closeHistory(editor.state.tr).replaceRange(range.from, range.to, content);
    const end = tr.mapping.map(range.to, 1);
    tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(end, tr.doc.content.size))));
    target = null;
    editor.view.dispatch(tr);
    // Isolate subsequent typing from the accepted result too.
    if (!editor.isDestroyed) editor.view.dispatch(closeHistory(editor.state.tr));
    return true;
  };
  const unsubscribe = session.subscribe(() => {
    const state = session.getState();
    if (!target) return;
    if (state.sessionId !== target.id || state.status === 'cancelled' || state.status === 'error' || state.status === 'idle') discard();
    else if (autoAccept && state.status === 'completed') accept();
  });
  const dispose = () => {
    disposed = true;
    discard();
    unsubscribe();
    editor.off('transaction', onTransaction);
    editor.off('destroy', dispose);
  };
  editor.on('destroy', dispose);
  return {
    /** Call immediately after session.start(), before feeding any deltas. Empty selection inserts at cursor. */
    capture(sessionId: string) {
      const state = session.getState();
      if (!writable() || state.status !== 'streaming' || state.sessionId !== sessionId) return false;
      const { from, to } = editor.state.selection;
      target = { id: sessionId, from, to, document: editor.state.doc, conflict: false };
      return true;
    },
    accept, discard, dispose,
    getState: () => ({ pending: !!target && session.getState().status === 'completed', conflict: target?.conflict ?? false }),
  };
}
