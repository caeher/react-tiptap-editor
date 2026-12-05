import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from 'tiptap-markdown';
import { expect, test, vi } from 'vitest';
import { createStreamingSession } from '../src/streaming/session';
import { createStreamingInsertion } from '../src/streaming/insertion';

function setup(autoAccept = false) {
  const editor = new Editor({ extensions: [StarterKit, Markdown], content: 'Alpha\n\nBeta\n\nGamma' });
  const session = createStreamingSession();
  const insertion = createStreamingInsertion({ editor, session, autoAccept });
  const start = () => { const handle = session.start(); insertion.capture(handle.sessionId); return handle; };
  return { editor, session, insertion, start };
}

test('cross-block replacement, concurrent edits and isolated undo/redo', () => {
  const { editor, insertion, start } = setup();
  editor.commands.insertContentAt(1, 'Before ');
  const prior = editor.getJSON();
  editor.commands.setTextSelection({ from: 10, to: 18 });
  const handle = start();
  const focus = vi.spyOn(editor.view, 'focus');
  const setContent = vi.spyOn(editor.commands, 'setContent');
  editor.commands.insertContentAt(editor.state.doc.content.size - 1, ' outside');
  const before = editor.getJSON();
  let updates = 0; editor.on('update', () => updates++);
  for (const delta of ['**new', ' text**']) handle.append(delta);
  expect(editor.getJSON()).toEqual(before);
  expect(updates).toBe(0);
  handle.complete(); expect(insertion.accept()).toBe(true);
  expect(updates).toBe(1);
  expect(focus).not.toHaveBeenCalled();
  expect(setContent).not.toHaveBeenCalled();
  const accepted = editor.getJSON();
  expect(editor.getText()).toContain('outside');
  editor.commands.insertContent('after');
  editor.commands.undo(); expect(editor.getJSON()).toEqual(accepted);
  editor.commands.undo(); expect(editor.getJSON()).toEqual(before);
  editor.commands.redo(); expect(editor.getJSON()).toEqual(accepted);
  expect(prior).not.toEqual(accepted);
  editor.destroy();
});

test('conflicts require manual selection and cannot silently overwrite', () => {
  const { editor, insertion, start } = setup(true);
  editor.commands.setTextSelection({ from: 1, to: 5 });
  const handle = start();
  editor.commands.insertContentAt(2, 'USER');
  handle.append('Generated'); handle.complete();
  expect(insertion.getState().conflict).toBe(true);
  expect(insertion.accept()).toBe(false);
  expect(editor.getText()).toContain('USER');
  editor.commands.setTextSelection(editor.state.doc.content.size - 1);
  expect(insertion.accept({ useCurrentSelection: true })).toBe(true);
  expect(editor.getText()).toContain('USER');
  editor.destroy();
});

test('cursor insertion, compatibility, stale sessions and lifecycle guards', () => {
  const { editor, insertion, start } = setup();
  editor.commands.setTextSelection(3);
  const handle = start(); handle.append('**X**'); handle.complete();
  expect(insertion.accept()).toBe(true);
  expect(editor.getText()).toContain('AlXpha');
  expect(insertion.accept()).toBe(false);
  const bad = start(); bad.append('$x$'); bad.complete();
  expect(insertion.accept()).toBe(false);
  expect(insertion.accept({ confirmLoss: true })).toBe(true);
  const snapshot = editor.getJSON();
  const cancelled = start(); cancelled.append('partial'); cancelled.cancel();
  expect(insertion.accept()).toBe(false);
  const failed = start(); failed.append('partial'); failed.fail('error');
  expect(insertion.accept()).toBe(false);
  const old = start(); const next = start(); old.append('stale'); next.append('new');
  editor.setEditable(false); next.complete(); expect(insertion.accept()).toBe(false);
  editor.setEditable(true);
  insertion.dispose(); expect(insertion.accept()).toBe(false);
  expect(editor.getJSON()).toEqual(snapshot);
  editor.destroy();
});

test('destroy during streaming disables late completion', () => {
  const { editor, insertion, start } = setup(true);
  const handle = start(); handle.append('partial'); editor.destroy(); handle.complete();
  expect(insertion.accept()).toBe(false);
});

test('structured Markdown ending in code preserves the untouched heading suffix', () => {
  const { editor, insertion, start } = setup();
  editor.commands.setContent('# Existing heading\n\nUntouched paragraph');
  editor.commands.setTextSelection(1);
  const handle = start(); handle.append('# Generated\n\n```js\nconst x = 1;\n```'); handle.complete();
  expect(insertion.accept()).toBe(true);
  const nodes = editor.getJSON().content!;
  expect(nodes.find(node => node.type === 'codeBlock')?.content?.[0].text).toBe('const x = 1;');
  expect(nodes.some(node => node.type === 'heading' && node.content?.[0].text === 'Existing heading')).toBe(true);
  expect(editor.getText()).toContain('Untouched paragraph');
  editor.commands.undo(); expect(editor.getText()).toBe('Existing heading\n\nUntouched paragraph');
  editor.destroy();
});

test('deleting the target blocks automatic insertion', () => {
  const { editor, insertion, start } = setup(true);
  editor.commands.setTextSelection({ from: 2, to: 5 });
  const handle = start();
  editor.commands.deleteRange({ from: 1, to: 6 });
  const edited = editor.getJSON();
  handle.append('replacement'); handle.complete();
  expect(insertion.getState().conflict).toBe(true);
  expect(editor.getJSON()).toEqual(edited);
  expect(insertion.accept()).toBe(false);
  editor.destroy();
});
