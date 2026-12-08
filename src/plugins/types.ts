import type { AnyExtension, Editor as TiptapEditor, JSONContent, Range } from '@tiptap/core';
import type { Transaction } from '@tiptap/pm/state';
import type { ReactNode } from 'react';
import type { EditorConfig, SlashItem } from '../components/editor/EditorConfig';

export const PLUGIN_API_VERSION = 1 as const;

export type PluginMode = 'editor' | 'preview';
export type UnknownPluginSyntax = 'legacy' | 'preserve' | 'error';
export type PluginTargetKind = 'math' | 'equation' | 'figure' | 'table' | 'callout' | (string & {});

export interface PluginTarget {
  readonly id: string;
  readonly kind: PluginTargetKind;
  readonly position: number;
  readonly title?: string;
  readonly number?: number | string;
}

export interface ReadonlyPluginTargetRegistry {
  getAll(): readonly PluginTarget[];
  get(id: string): PluginTarget | undefined;
  subscribe(listener: () => void): () => void;
}

export interface PluginTargetProvider {
  readonly id: string;
  getTargets(editor: TiptapEditor): readonly PluginTarget[];
}

export interface CitationSourceCapability {
  readonly mode: 'external' | 'embedded';
  /** Read by streaming diagnostics without importing the Citation.js engine. */
  readonly isReady: () => boolean;
}

export interface PluginContext {
  readonly apiVersion: typeof PLUGIN_API_VERSION;
  readonly config: EditorConfig;
  readonly mode: PluginMode;
  readonly capabilities: ReadonlySet<string>;
  readonly targets: ReadonlyPluginTargetRegistry;
}

export interface PluginToolbarItem {
  /** IDs are automatically prefixed with the owning plugin ID. */
  readonly id: string;
  readonly label: string;
  readonly icon?: ReactNode;
  readonly run: (editor: TiptapEditor) => void;
  readonly isActive?: (editor: TiptapEditor) => boolean;
  readonly isEnabled?: (editor: TiptapEditor) => boolean;
}

export interface PluginSlashItem extends Omit<SlashItem, 'command'> {
  /** Called with the slash trigger already removed in this transaction. Return false to keep the trigger when a dialog is cancelled. */
  readonly run?: (args: { editor: TiptapEditor; range: Range; transaction: Transaction }) => boolean | void;
  /** Legacy command form is accepted, but new plugins should use `run`. */
  readonly command?: SlashItem['command'];
}

export interface MarkdownToken {
  readonly source: string;
  readonly start: number;
  readonly end: number;
  readonly value?: unknown;
}

export interface MarkdownLexicalContext {
  readonly offset: number;
  readonly mode: 'inline' | 'block';
  readonly line?: number;
  readonly insideCode: false;
}

export interface PluginMarkdownContext {
  readonly mode: PluginMode;
  readonly offset: number;
  parseInline(markdown: string): readonly JSONContent[];
  parseBlock(markdown: string): readonly JSONContent[];
  renderChildren(node: JSONContent): string;
  escapeText(text: string): string;
}

export interface PluginMarkdownCodec {
  /** Unique token name in the per-editor Markdown registry. */
  readonly name: string;
  /** Defaults to `name`; the parsed JSON node must use this schema node type. */
  readonly nodeName?: string;
  readonly priority?: number;
  readonly tokenize: (source: string, context: MarkdownLexicalContext) => MarkdownToken | null;
  readonly parse: (token: MarkdownToken, context: PluginMarkdownContext) => JSONContent;
  readonly serialize: (node: JSONContent, context: PluginMarkdownContext) => string;
}

export interface MarkdownRegistry {
  registerInline(codec: PluginMarkdownCodec): void;
  registerBlock(codec: PluginMarkdownCodec): void;
}

export interface EditorPlugin {
  readonly apiVersion: typeof PLUGIN_API_VERSION;
  readonly id: string;
  readonly requires?: readonly string[];
  /** Lightweight capabilities contributed by this plugin (for example `figureBody`). */
  readonly capabilities?: readonly string[];
  readonly extensions?: (context: PluginContext) => readonly AnyExtension[];
  readonly slashItems?: (context: PluginContext) => readonly PluginSlashItem[];
  readonly toolbarItems?: (context: PluginContext) => readonly PluginToolbarItem[];
  readonly markdown?: (registry: MarkdownRegistry, context: PluginContext) => void;
  readonly targetProviders?: readonly PluginTargetProvider[];
  readonly styles?: readonly string[];
  readonly citationSource?: CitationSourceCapability;
  readonly setup?: (editor: TiptapEditor) => void | (() => void);
}

export interface PluginMarkdownDiagnostic {
  readonly kind: string;
  readonly requiredPlugin: string;
  readonly range: { readonly start: number; readonly end: number };
  readonly source: string;
  readonly message: string;
}

export interface PluginCompositionOptions {
  readonly plugins?: readonly EditorPlugin[];
  readonly config: EditorConfig;
  readonly mode?: PluginMode;
  readonly unknownPluginSyntax?: UnknownPluginSyntax;
}

