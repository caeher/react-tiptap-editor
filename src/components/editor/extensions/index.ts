import StarterKit from '@tiptap/starter-kit';
import CodeBlockShiki from 'tiptap-extension-code-block-shiki';
import { TableKit } from '@tiptap/extension-table';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import Typography from '@tiptap/extension-typography';
import Underline from '@tiptap/extension-underline';
import Dropcursor from '@tiptap/extension-dropcursor';
import { Markdown } from 'tiptap-markdown';
import type { AnyExtension } from '@tiptap/core';
import { createSlashCommandExtension } from './slashCommandExtension';
import type { EditorConfig } from '../EditorConfig';
import { DEFAULT_CODE_BLOCK_SHIKI_THEME, DEFAULT_EDITOR_CONFIG } from '../EditorConfig';
import type { EditorPlugin, UnknownPluginSyntax } from '../../../plugins/types';
import { createPluginComposition, createPluginSlashCommand, decoratePluginExtensions, type PluginComposition } from '../../../plugins/composition';
import { createOpaquePluginExtensions } from '../../../plugins/markdown-adapter';
import { extendHeadingWithScientificLabels } from './headingLabels';

export type CreateEditorExtensionsOptions = {
  placeholder?: string;
  /** Omit slash menu by passing false or via config */
  slashCommand?: boolean;
  config?: EditorConfig;
  plugins?: readonly EditorPlugin[];
  unknownPluginSyntax?: UnknownPluginSyntax;
  /** Shiki default theme for code blocks. Editor omits this to use {@link DEFAULT_CODE_BLOCK_SHIKI_THEME}. */
  codeBlockDefaultTheme?: string;
};

export function createEditorExtensions(options: CreateEditorExtensionsOptions = {}) {
  return createEditorExtensionSet(options).extensions;
}

export function createEditorExtensionSet(
  options: CreateEditorExtensionsOptions & { mode?: 'editor' | 'preview' } = {},
): { extensions: AnyExtension[]; composition: PluginComposition } {
  const { placeholder = 'Write something…', codeBlockDefaultTheme } = options;
  const config = options.config ?? DEFAULT_EDITOR_CONFIG;
  const unknownPluginSyntax = options.unknownPluginSyntax ?? 'legacy';
  const composition = createPluginComposition({
    plugins: options.plugins,
    config,
    mode: options.mode ?? 'editor',
    unknownPluginSyntax,
  });
  const shikiDefaultTheme = codeBlockDefaultTheme ?? DEFAULT_CODE_BLOCK_SHIKI_THEME;
  const features = config.features;
  const hasCrossReferences = composition.orderedPlugins.some((plugin) => plugin.id === 'cross-references');
  const extensions: AnyExtension[] = [];

  // Keep the existing core schema and defaults before opt-in plugin extensions.
  const starterKit = StarterKit.configure({
    underline: false,
    codeBlock: false,
    heading: features.headings !== false ? { levels: [1, 2, 3, 4] } : false,
    link: features.link !== false ? {
      openOnClick: false,
      HTMLAttributes: { class: 'text-cyan-400 underline underline-offset-2 hover:text-cyan-300' },
    } : false,
    bold: features.textFormatting !== false ? {} : false,
    italic: features.textFormatting !== false ? {} : false,
    strike: features.textFormatting !== false ? {} : false,
    code: features.textFormatting !== false ? {} : false,
    blockquote: features.blockquote !== false ? {} : false,
    bulletList: features.lists !== false ? {} : false,
    orderedList: features.lists !== false ? {} : false,
    horizontalRule: features.horizontalRule !== false ? {} : false,
    dropcursor: false,
  });
  extensions.push(hasCrossReferences && features.headings !== false
    ? starterKit.extend({
        addExtensions() {
          return (this.parent?.() ?? []).map((extension) => extension.name === 'heading'
            ? extendHeadingWithScientificLabels(extension)
            : extension);
        },
      })
    : starterKit);

  if (features.codeBlock !== false) {
    extensions.push(CodeBlockShiki.extend({
      addAttributes() {
        return {
          ...this.parent?.(),
          theme: {
            default: null,
            parseHTML: (element: HTMLElement) => element.getAttribute('data-theme') || null,
            renderHTML: (attributes: Record<string, unknown>) => attributes.theme ? { 'data-theme': attributes.theme } : {},
          },
        };
      },
    }).configure({
      defaultTheme: shikiDefaultTheme,
      themes: { light: 'github-light', dark: 'material-theme-darker' },
    }));
  }

  if (features.table !== false) extensions.push(TableKit.configure({ table: { resizable: true } }));
  if (features.lists !== false) {
    extensions.push(TaskList);
    extensions.push(TaskItem.configure({ nested: true }));
  }
  if (features.image !== false) {
    extensions.push(Image.configure({
      inline: false,
      allowBase64: true,
      HTMLAttributes: { class: 'my-4 max-h-[480px] max-w-full rounded-lg object-contain' },
    }));
  }

  extensions.push(Placeholder.configure({ placeholder }));
  extensions.push(Typography);
  extensions.push(Underline);
  extensions.push(Dropcursor.configure({ color: 'var(--te-ring-selected)', width: 2 }));

  extensions.push(...decoratePluginExtensions(composition.extensions, composition.markdownCodecs, composition.mode));
  if (unknownPluginSyntax === 'preserve') extensions.push(...createOpaquePluginExtensions());

  // One Markdown extension owns both the existing schema codecs and plugin codecs.
  extensions.push(Markdown.configure({ html: false, transformPastedText: true, tightLists: true }));
  if (composition.markdownCodecs.length || unknownPluginSyntax === 'preserve' || unknownPluginSyntax === 'error') {
    extensions.push(composition.createMarkdownExtension());
  }
  if (composition.orderedPlugins.some((plugin) => plugin.targetProviders?.length)
    || (composition.mode === 'editor' && composition.orderedPlugins.some((plugin) => plugin.setup))) {
    extensions.push(composition.createLifecycleExtension());
  }

  if (features.slashCommand !== false && options.slashCommand !== false) {
    const pluginItems = composition.slashItems.map((item) => createPluginSlashCommand(item));
    const slash = createSlashCommandExtension(config, pluginItems);
    if (slash) extensions.push(slash);
  }

  return { extensions, composition };
}

export { createSlashCommandExtension, slashPluginKey } from './slashCommandExtension';
