import type { Editor as TiptapEditor } from '@tiptap/core';
import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useMemo } from 'react';
import { createEditorExtensions } from './extensions';
import './editor.css';
import {
  EditorConfigContext,
  DEFAULT_EDITOR_CONFIG,
  codeBlockShikiThemeForEditorTheme,
  type EditorConfig,
} from './EditorConfig';

function getMarkdown(editor: TiptapEditor): string {
  const storage = editor.storage as { markdown?: { getMarkdown?: () => string } };
  return storage.markdown?.getMarkdown?.() ?? '';
}

export type ContentEditorPreviewProps = {
  /** Markdown source to render */
  content?: string;
  className?: string;
  config?: Partial<EditorConfig>;
};

function mergeConfig(
  defaults: EditorConfig,
  overrides?: Partial<EditorConfig>
): EditorConfig {
  if (!overrides) return defaults;
  return {
    features: { ...defaults.features, ...overrides.features },
    image: { ...defaults.image, ...overrides.image },
    theme: overrides.theme ?? defaults.theme,
  };
}

const PREVIEW_SHELL_CLASS =
  'tiptap-editor-shell prose max-w-none px-4 py-3 text-[15px] leading-relaxed focus:outline-none text-inherit prose-headings:text-inherit prose-a:text-inherit prose-strong:text-inherit prose-p:text-inherit';

export function ContentEditorPreview({
  content = '',
  className = '',
  config: userConfig,
}: ContentEditorPreviewProps) {
  const config = useMemo(() => mergeConfig(DEFAULT_EDITOR_CONFIG, userConfig), [userConfig]);
  const extensions = useMemo(
    () =>
      createEditorExtensions({
        config,
        slashCommand: false,
        codeBlockDefaultTheme: codeBlockShikiThemeForEditorTheme(config.theme),
      }),
    [config]
  );

  const editor = useEditor(
    {
      extensions,
      content,
      editable: false,
      immediatelyRender: false,
      editorProps: {
        attributes: {
          class: PREVIEW_SHELL_CLASS,
        },
      },
    },
    [extensions]
  );

  useEffect(() => {
    if (!editor || editor.isDestroyed || content === undefined) return;
    const current = getMarkdown(editor);
    if (current === content) return;
    editor.commands.setContent(content, { emitUpdate: false });
  }, [content, editor]);

  const themeClass =
    config.theme === 'dark' ? 'dark' : config.theme === 'light' ? 'light' : '';

  return (
    <EditorConfigContext.Provider value={config}>
      <div
        className={`overflow-hidden rounded-2xl border border-[var(--te-border)] bg-[var(--te-bg-surface)] text-[var(--te-text)] ${themeClass} ${className}`}
      >
        <EditorContent editor={editor} className="tiptap-root tiptap-preview" />
      </div>
    </EditorConfigContext.Provider>
  );
}
