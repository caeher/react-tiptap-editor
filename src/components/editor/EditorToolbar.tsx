import { useTw } from './EditorConfig';
import type { Editor } from '@tiptap/core';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Code,
  List,
  ListOrdered,
  ListTodo,
  Quote,
  SquareCode,
  Table,
  Minus,
  Undo2,
  Redo2,
  ChevronDown,
  BetweenVerticalStart,
  BetweenVerticalEnd,
  BetweenHorizontalStart,
  BetweenHorizontalEnd,
  Rows3,
  Columns3,
  Trash2,
} from 'lucide-react';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { EditorLinkPopover } from './EditorLinkPopover';
import { useEditorConfig } from './EditorConfig';
import { EditorImagePopover } from './EditorImagePopover';
import { EditorImageUpload } from './EditorImageUpload';
import type { PluginToolbarItem } from '../../plugins/types';

const ToolbarEditableContext = createContext(true);

type EditorToolbarProps = {
  editor: Editor | null;
  extra?: React.ReactNode;
  pluginItems?: readonly PluginToolbarItem[];
};

function ToolbarButton({
  onClick,
  active,
  disabled,
  title,
  children,
}: {
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  children: React.ReactNode;
}) {
  const tw = useTw();
  const editable = useContext(ToolbarEditableContext);
  const isDisabled = disabled || !editable;
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={isDisabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => { if (!isDisabled) onClick(); }}
      aria-pressed={active ?? undefined}
      data-active={active ? '' : undefined}
      className={`te-toolbar-button ${tw(`rounded-lg p-2 transition ${
        isDisabled
          ? 'cursor-not-allowed text-[var(--te-text-muted)] opacity-50'
          : active
            ? 'bg-[var(--te-accent)]/20 text-[var(--te-accent)]'
            : 'text-[var(--te-text-muted)] hover:bg-[var(--te-bg-hover)] hover:text-[var(--te-text)]'
      }`)}`.trim()}
    >
      {children}
    </button>
  );
}

export function EditorToolbar({ editor, extra, pluginItems = [] }: EditorToolbarProps) {
  const tw = useTw();
  const config = useEditorConfig();
  const { features, image: imageConfig } = config;
  const [headingOpen, setHeadingOpen] = useState(false);
  const headingRef = useRef<HTMLDivElement>(null);
  const [, setEditorVersion] = useState(0);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const update = () => setEditorVersion((version) => version + 1);
    editor.on('transaction', update);
    editor.on('selectionUpdate', update);
    return () => {
      editor.off('transaction', update);
      editor.off('selectionUpdate', update);
    };
  }, [editor]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (headingRef.current && !headingRef.current.contains(e.target as Node)) {
        setHeadingOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  if (!editor || editor.isDestroyed) {
    return (
      <div className={tw('flex flex-wrap gap-1 border-b border-[var(--te-border-muted)] px-2 py-2')}>
        <span className={tw('text-xs text-[var(--te-text-muted)]')}>Loading editor…</span>
      </div>
    );
  }

  const chain = () => editor.chain().focus();
  const editable = editor.isEditable;

  const headingActive = [1, 2, 3, 4].find((level) => editor.isActive('heading', { level }));

  return (
    <ToolbarEditableContext.Provider value={editable}>
    <div
      className={tw('flex flex-wrap items-center gap-1 border-b border-[var(--te-border-muted)] px-2 py-2')}
      aria-disabled={!editable || undefined}
      inert={!editable || undefined}
    >
      <ToolbarButton title="Undo" onClick={() => chain().undo().run()} disabled={!editor.can().undo()}>
        <Undo2 size={18} />
      </ToolbarButton>
      <ToolbarButton title="Redo" onClick={() => chain().redo().run()} disabled={!editor.can().redo()}>
        <Redo2 size={18} />
      </ToolbarButton>

      <div className={tw('mx-1 h-6 w-px bg-[var(--te-border-muted)]')} />

      {features.headings && (
        <div className={tw('relative')} ref={headingRef}>
          <button
            type="button"
            title="Heading level"
            aria-label="Heading level"
            disabled={!editable}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setHeadingOpen((o) => !o)}
            className={tw('flex items-center gap-1 rounded-lg px-2 py-2 text-sm text-[var(--te-text-muted)] hover:bg-[var(--te-bg-hover)] hover:text-[var(--te-text)]')}
          >
            {headingActive ? (
              <span className={tw('font-medium')}>H{headingActive}</span>
            ) : (
              <span className={tw('font-medium')}>Paragraph</span>
            )}
            <ChevronDown size={14} />
          </button>
          {headingOpen && (
            <div className={tw('absolute left-0 top-full z-20 mt-1 min-w-[160px] rounded-xl border border-[var(--te-border-muted)] bg-[var(--te-bg-surface)] py-1 shadow-xl')}>
              <button
                type="button"
                disabled={!editable}
                className={tw('flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-[var(--te-text-muted)] hover:bg-[var(--te-bg-hover)] hover:text-[var(--te-text)]')}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  chain().setParagraph().run();
                  setHeadingOpen(false);
                }}
              >
                Paragraph
              </button>
              {[1, 2, 3, 4].map((level) => (
                <button
                  key={level}
                  type="button"
                  disabled={!editable}
                  className={tw('flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-[var(--te-text-muted)] hover:bg-[var(--te-bg-hover)] hover:text-[var(--te-text)]')}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    chain().toggleHeading({ level: level as 1 | 2 | 3 | 4 }).run();
                    setHeadingOpen(false);
                  }}
                >
                  Heading {level}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {features.textFormatting && (
        <>
          <ToolbarButton
            title="Bold"
            active={editor.isActive('bold')}
            onClick={() => chain().toggleBold().run()}
          >
            <Bold size={18} />
          </ToolbarButton>
          <ToolbarButton
            title="Italic"
            active={editor.isActive('italic')}
            onClick={() => chain().toggleItalic().run()}
          >
            <Italic size={18} />
          </ToolbarButton>
          <ToolbarButton
            title="Underline"
            active={editor.isActive('underline')}
            onClick={() => chain().toggleUnderline().run()}
          >
            <Underline size={18} />
          </ToolbarButton>
          <ToolbarButton
            title="Strikethrough"
            active={editor.isActive('strike')}
            onClick={() => chain().toggleStrike().run()}
          >
            <Strikethrough size={18} />
          </ToolbarButton>
          <ToolbarButton
            title="Inline code"
            active={editor.isActive('code')}
            onClick={() => chain().toggleCode().run()}
          >
            <Code size={18} />
          </ToolbarButton>
        </>
      )}

      <div className={tw('mx-1 h-6 w-px bg-[var(--te-border-muted)]')} />

      {features.lists && (
        <>
          <ToolbarButton
            title="Bullet list"
            active={editor.isActive('bulletList')}
            onClick={() => chain().toggleBulletList().run()}
          >
            <List size={18} />
          </ToolbarButton>
          <ToolbarButton
            title="Ordered list"
            active={editor.isActive('orderedList')}
            onClick={() => chain().toggleOrderedList().run()}
          >
            <ListOrdered size={18} />
          </ToolbarButton>
          <ToolbarButton
            title="Task list"
            active={editor.isActive('taskList')}
            onClick={() => chain().toggleTaskList().run()}
          >
            <ListTodo size={18} />
          </ToolbarButton>
        </>
      )}

      {features.blockquote && (
        <ToolbarButton
          title="Blockquote"
          active={editor.isActive('blockquote')}
          onClick={() => chain().toggleBlockquote().run()}
        >
          <Quote size={18} />
        </ToolbarButton>
      )}

      {features.codeBlock && (
        <ToolbarButton
          title="Code block"
          active={editor.isActive('codeBlock')}
          onClick={() => chain().toggleCodeBlock().run()}
        >
          <SquareCode size={18} />
        </ToolbarButton>
      )}

      <div className={tw('mx-1 h-6 w-px bg-[var(--te-border-muted)]')} />

      {features.table && (
        <ToolbarButton title="Insert table" onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>
          <Table size={18} />
        </ToolbarButton>
      )}

      {features.image && imageConfig.mode === 'url' && <EditorImagePopover editor={editor} />}
      {features.image && imageConfig.mode === 'upload' && <EditorImageUpload editor={editor} />}
      
      {features.link && <EditorLinkPopover editor={editor} />}

      {features.horizontalRule && (
        <ToolbarButton title="Horizontal rule" onClick={() => chain().setHorizontalRule().run()}>
          <Minus size={18} />
        </ToolbarButton>
      )}

      {features.table && (
        <>
          <div className={tw('mx-1 h-6 w-px bg-[var(--te-border-muted)]')} />
          <ToolbarButton
            title="Add row above"
            disabled={!editor.can().addRowBefore()}
            onClick={() => chain().addRowBefore().run()}
          >
            <BetweenVerticalStart size={18} />
          </ToolbarButton>
          <ToolbarButton
            title="Add row below"
            disabled={!editor.can().addRowAfter()}
            onClick={() => chain().addRowAfter().run()}
          >
            <BetweenVerticalEnd size={18} />
          </ToolbarButton>
          <ToolbarButton
            title="Add column before"
            disabled={!editor.can().addColumnBefore()}
            onClick={() => chain().addColumnBefore().run()}
          >
            <BetweenHorizontalStart size={18} />
          </ToolbarButton>
          <ToolbarButton
            title="Add column after"
            disabled={!editor.can().addColumnAfter()}
            onClick={() => chain().addColumnAfter().run()}
          >
            <BetweenHorizontalEnd size={18} />
          </ToolbarButton>
          <ToolbarButton
            title="Delete row"
            disabled={!editor.can().deleteRow()}
            onClick={() => chain().deleteRow().run()}
          >
            <Rows3 size={18} />
          </ToolbarButton>
          <ToolbarButton
            title="Delete column"
            disabled={!editor.can().deleteColumn()}
            onClick={() => chain().deleteColumn().run()}
          >
            <Columns3 size={18} />
          </ToolbarButton>
          <ToolbarButton
            title="Delete table"
            disabled={!editor.can().deleteTable()}
            onClick={() => chain().deleteTable().run()}
          >
            <Trash2 size={18} />
          </ToolbarButton>
        </>
      )}

      {pluginItems.length > 0 && (
        <>
          <div className={tw('mx-1 h-6 w-px bg-[var(--te-border-muted)]')} />
          {pluginItems.map((item) => {
            const active = item.isActive?.(editor) ?? false;
            const enabled = item.isEnabled?.(editor) ?? true;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                aria-label={item.label}
                aria-pressed={item.isActive ? active : undefined}
                data-active={active ? '' : undefined}
                disabled={!editable || !enabled}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  if (editor.isEditable && !editor.isDestroyed && (item.isEnabled?.(editor) ?? true)) item.run(editor);
                }}
                className={`te-toolbar-button ${tw('rounded-lg p-2 text-[var(--te-text-muted)] hover:bg-[var(--te-bg-hover)] hover:text-[var(--te-text)]')}`.trim()}
              >
                {item.icon ?? item.label}
              </button>
            );
          })}
        </>
      )}

      {extra && (
        <>
          <div className={tw('mx-1 h-6 w-px bg-[var(--te-border-muted)]')} />
          <div className={tw('flex items-center gap-1')}>{extra}</div>
        </>
      )}
    </div>
    </ToolbarEditableContext.Provider>
  );
}
