import type { Editor as TiptapEditor } from '@tiptap/core';
import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useMemo } from 'react';
import { createEditorExtensionSet } from './extensions';
import {
  EditorConfigContext,
  DEFAULT_EDITOR_CONFIG,
  type EditorConfig,
  mergeEditorConfig,
  useLiveEditorConfig,
  cx,
} from './EditorConfig';
import type { EditorPlugin, UnknownPluginSyntax } from '../../plugins/types';
import { useStableFeatureSchema, useStablePluginList, useStablePluginSyntax } from '../../plugins/react';

function getMarkdown(editor: TiptapEditor): string {
  const storage = editor.storage as { markdown?: { getMarkdown?: () => string } };
  return storage.markdown?.getMarkdown?.() ?? '';
}

export type ContentEditorPreviewProps = {
  /** Markdown source to render */
  content?: string;
  className?: string;
  config?: Partial<EditorConfig>;
  /** Same plugin set as the editable editor; UI and setup contributions are skipped. */
  plugins?: readonly EditorPlugin[];
  unknownPluginSyntax?: UnknownPluginSyntax;
};

const PREVIEW_SHELL_CLASS =
  'tiptap-editor-shell prose max-w-none px-4 py-3 text-[15px] leading-relaxed focus:outline-none text-inherit prose-headings:text-inherit prose-a:text-inherit prose-strong:text-inherit prose-p:text-inherit';

export function ContentEditorPreview({
  content = '',
  className = '',
  config: userConfig,
  plugins: userPlugins,
  unknownPluginSyntax = 'legacy',
}: ContentEditorPreviewProps) {
  const config = mergeEditorConfig(DEFAULT_EDITOR_CONFIG, userConfig);
  const liveConfig = useLiveEditorConfig(config);
  const plugins = useStablePluginList(userPlugins);
  const syntaxMode = useStablePluginSyntax(unknownPluginSyntax);
  useStableFeatureSchema(config.features);
  const extensionSet = useMemo(() => createEditorExtensionSet({
    config: liveConfig,
    plugins,
    unknownPluginSyntax: syntaxMode,
    slashCommand: false,
    mode: 'preview',
  }), [liveConfig, plugins, syntaxMode]);
  const extensions = extensionSet.extensions;

  const editor = useEditor(
    {
      extensions,
      content,
      editable: false,
      immediatelyRender: false,
      editorProps: {
        attributes: {
          class: config.unstyled ? 'tiptap-editor-shell' : PREVIEW_SHELL_CLASS,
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
        className={cx(
          'te-preview',
          !config.unstyled &&
            'overflow-hidden rounded-2xl border border-[var(--te-border)] bg-[var(--te-bg-surface)] text-[var(--te-text)]',
          themeClass,
          className
        )}
        data-theme={config.theme}
        data-unstyled={config.unstyled ? '' : undefined}
      >
        <EditorContent editor={editor} className="tiptap-root tiptap-preview" />
      </div>
    </EditorConfigContext.Provider>
  );
}
