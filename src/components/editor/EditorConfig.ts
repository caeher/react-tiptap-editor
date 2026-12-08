import { createContext, useContext, useEffect, useState } from 'react';
import type { Editor, Range } from '@tiptap/core';

/** Image handling modes */
export type ImageMode = 'url' | 'upload' | 'disabled';

/** Editor theme options */
export type EditorTheme = 'light' | 'dark' | 'system';

export interface ImageUploadResult {
  /** The final URL to embed in the editor */
  src: string;
}

export interface EditorImageConfig {
  /** How images are inserted: 'url' (popover with URL input), 'upload' (file picker), 'disabled' */
  mode: ImageMode;
  /** 
   * Required when mode is 'upload'. 
   * Called with the selected File; must return the URL to embed.
   * Supports absolute URLs ("https://cdn.example.com/img/1.png") 
   * and relative paths ("/uploads/1.png") — the consumer controls this.
   */
  onUpload?: (file: File) => Promise<ImageUploadResult>;
  /** 
   * Optional base path prepended to relative URLs returned by onUpload.
   * Example: "https://cdn.example.com" → a result { src: "/uploads/1.png" } 
   * becomes "https://cdn.example.com/uploads/1.png"
   */
  retrieveBasePath?: string;
  /** Accepted MIME types for the file picker. Default: 'image/*' */
  accept?: string;
  /** Max file size in bytes. Default: 5MB (5_242_880) */
  maxFileSize?: number;
}

export interface EditorFeatures {
  /** Enable bold, italic, underline, strike, inline code. Default: true */
  textFormatting: boolean;
  /** Enable heading levels. Default: true */
  headings: boolean;
  /** Enable bullet, ordered, and task lists. Default: true */
  lists: boolean;
  /** Enable blockquote. Default: true */
  blockquote: boolean;
  /** Enable code blocks with Shiki highlighting. Default: true */
  codeBlock: boolean;
  /** Enable table insertion and editing. Default: true */
  table: boolean;
  /** Enable image insertion. Default: true */
  image: boolean;
  /** Enable link insertion. Default: true */
  link: boolean;
  /** Enable horizontal rule. Default: true */
  horizontalRule: boolean;
  /** Enable slash command menu. Default: true */
  slashCommand: boolean;
}

export type SlashItem = {
  id: string;
  title: string;
  keywords?: string[];
  featureKey?: keyof EditorFeatures;
  /** Runs after deleting the `/query` trigger range */
  command: (opts: { editor: Editor; range: Range }) => void;
};

export interface EditorConfig {
  features: EditorFeatures;
  image: EditorImageConfig;
  /** Theme mode. Default: 'dark' */
  theme?: EditorTheme;
  /** Custom slash command items to append to the default list */
  customSlashItems?: SlashItem[];
  /**
   * Headless mode. When `true`, components render no built-in Tailwind/visual
   * classes: only semantic `te-*` hooks, `data-*` state attributes and the
   * `className` you pass. Default: false.
   */
  unstyled?: boolean;
}

export function mergeEditorConfig(defaults: EditorConfig, overrides?: Partial<EditorConfig>): EditorConfig {
  if (!overrides) return defaults;
  return {
    features: { ...defaults.features, ...overrides.features },
    image: { ...defaults.image, ...overrides.image },
    theme: overrides.theme ?? defaults.theme,
    customSlashItems: overrides.customSlashItems ?? defaults.customSlashItems,
    unstyled: overrides.unstyled ?? defaults.unstyled,
  };
}

function createLiveEditorConfig(initial: EditorConfig) {
  let current = initial;
  return {
    value: new Proxy(initial, {
      get: (_target, key) => current[key as keyof EditorConfig],
    }),
    update(next: EditorConfig) { current = next; },
  };
}

/** Updates visual config through a stable proxy without rebuilding the editor schema. */
export function useLiveEditorConfig(config: EditorConfig): EditorConfig {
  const [live] = useState(() => createLiveEditorConfig(config));
  useEffect(() => live.update(config), [config, live]);
  return live.value;
}

/** Shiki theme used for code blocks when the editor UI theme is `light`. */
export const CODE_BLOCK_SHIKI_THEME_LIGHT = 'github-light';

/** Shiki theme used for code blocks when the editor UI theme is `dark` or `system`. */
export const CODE_BLOCK_SHIKI_THEME_DARK = 'material-theme-darker';

/**
 * Default Shiki theme for new code blocks (editor chrome).
 * `ContentEditorPreview` uses {@link codeBlockShikiThemeForEditorTheme} instead.
 */
export const DEFAULT_CODE_BLOCK_SHIKI_THEME = CODE_BLOCK_SHIKI_THEME_DARK;

/** Maps UI `config.theme` to the Shiki `defaultTheme` for read-only preview. */
export function codeBlockShikiThemeForEditorTheme(theme: EditorTheme | undefined): string {
  if (theme === 'light') return CODE_BLOCK_SHIKI_THEME_LIGHT;
  return CODE_BLOCK_SHIKI_THEME_DARK;
}

export const DEFAULT_EDITOR_CONFIG: EditorConfig = {
  features: {
    textFormatting: true,
    headings: true,
    lists: true,
    blockquote: true,
    codeBlock: true,
    table: true,
    image: true,
    link: true,
    horizontalRule: true,
    slashCommand: true,
  },
  image: {
    mode: 'url',
  },
  theme: 'system',
};

export const EditorConfigContext = createContext<EditorConfig>(DEFAULT_EDITOR_CONFIG);

export function useEditorConfig(): EditorConfig {
  return useContext(EditorConfigContext);
}

/** Joins class names, dropping empty values. */
export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Returns a helper that yields the built-in visual classes, or an empty string
 * when the editor runs in headless (`unstyled`) mode.
 */
export function useTw(): (classes: string) => string {
  const { unstyled } = useEditorConfig();
  return unstyled ? () => '' : (classes) => classes;
}

/** Resolves an image source based on configuration */
export function resolveImageSrc(result: ImageUploadResult, config: EditorImageConfig): string {
  const { src } = result;
  if (src.startsWith('http://') || src.startsWith('https://') || src.startsWith('data:')) {
    return src;
  }
  if (config.retrieveBasePath) {
    const base = config.retrieveBasePath.replace(/\/$/, '');
    const path = src.startsWith('/') ? src : `/${src}`;
    return `${base}${path}`;
  }
  return src;
}

/** Handles the image upload process */
export async function uploadImage(
  file: File,
  config: EditorImageConfig,
  editor: Editor
): Promise<void> {
  const maxSize = config.maxFileSize ?? 5 * 1024 * 1024;
  if (file.size > maxSize) {
    alert(`File is too large. Max size is ${Math.round(maxSize / 1024 / 1024)}MB.`);
    return;
  }

  if (!config.onUpload) {
    console.error('EditorConfig: onUpload is required for mode: "upload"');
    return;
  }

  try {
    const result = await config.onUpload(file);
    const resolvedSrc = resolveImageSrc(result, config);
    editor.chain().focus().setImage({ src: resolvedSrc }).run();
  } catch (error) {
    console.error('Failed to upload image:', error);
    alert('Failed to upload image. Please try again.');
  }
}
