import { Extension, type AnyExtension, type Editor as TiptapEditor, type JSONContent } from '@tiptap/core';
import type { EditorPlugin, PluginContext, PluginCompositionOptions, PluginSlashItem, PluginTarget, PluginToolbarItem, ReadonlyPluginTargetRegistry } from './types';
import { PLUGIN_API_VERSION } from './types';
import { createCodecContext, PluginMarkdownRegistry, createPluginMarkdownExtension, type RegisteredMarkdownCodec } from './markdown-adapter';

class TargetRegistry implements ReadonlyPluginTargetRegistry {
  private values: readonly PluginTarget[] = [];
  private listeners = new Set<() => void>();

  getAll() { return this.values; }
  get(id: string) {
    const matches = this.values.filter((target) => target.id === id);
    return matches.length === 1 ? matches[0] : undefined;
  }
  subscribe(listener: () => void) {
    this.listeners.add(listener);
    let active = true;
    return () => { if (active) { active = false; this.listeners.delete(listener); } };
  }

  update(values: readonly PluginTarget[]) {
    for (const target of values) {
      if (!target.id) throw new Error('Plugin target IDs must not be empty.');
    }
    const nextValues = values
      .map((target) => Object.freeze({ ...target }))
      .sort((left, right) => left.position - right.position);
    const unchanged = nextValues.length === this.values.length && nextValues.every((target, index) => {
      const current = this.values[index];
      return current?.id === target.id && current.kind === target.kind && current.position === target.position
        && current.title === target.title && current.number === target.number;
    });
    if (unchanged) return;
    this.values = Object.freeze(nextValues);
    for (const listener of this.listeners) listener();
  }
}

function createReadonlySet(values: Iterable<string>): ReadonlySet<string> {
  const entries = new Set(values);
  const readonlySet: ReadonlySet<string> = {
    get size() { return entries.size; },
    has: (value) => entries.has(value),
    entries: () => entries.entries(),
    keys: () => entries.keys(),
    values: () => entries.values(),
    forEach(callback, thisArg) {
      entries.forEach((value) => callback.call(thisArg, value, value, readonlySet));
    },
    [Symbol.iterator]: () => entries[Symbol.iterator](),
  };
  return Object.freeze(readonlySet);
}

function validateId(id: string, kind: string) {
  if (!/^[a-z][a-z0-9-]*$/.test(id)) {
    throw new Error(`Invalid ${kind} ID "${id}". Use lowercase letters, numbers, and hyphens; start with a letter.`);
  }
}

export function orderPlugins(plugins: readonly EditorPlugin[] = []): EditorPlugin[] {
  const byId = new Map<string, EditorPlugin>();
  for (const plugin of plugins) {
    if (!plugin || typeof plugin !== 'object') throw new Error('Each editor plugin must be an object.');
    validateId(plugin.id, 'plugin');
    if (plugin.apiVersion !== PLUGIN_API_VERSION) {
      throw new Error(`Plugin "${plugin.id}" uses API version ${String(plugin.apiVersion)}; this editor supports version ${PLUGIN_API_VERSION}.`);
    }
    if (byId.has(plugin.id)) throw new Error(`Duplicate editor plugin ID "${plugin.id}".`);
    byId.set(plugin.id, plugin);
  }

  const ordered: EditorPlugin[] = [];
  const pending = [...plugins];
  while (pending.length) {
    let progressed = false;
    for (let index = 0; index < pending.length;) {
      const plugin = pending[index];
      const missing = (plugin.requires ?? []).filter((id) => !byId.has(id));
      if (missing.length) {
        throw new Error(`Plugin "${plugin.id}" requires missing plugin${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}.`);
      }
      if ((plugin.requires ?? []).every((id) => ordered.some((entry) => entry.id === id))) {
        ordered.push(plugin);
        pending.splice(index, 1);
        progressed = true;
      } else index += 1;
    }
    if (!progressed) {
      const cycle = pending.map((plugin) => plugin.id).join(' -> ');
      throw new Error(`Editor plugin dependency cycle detected: ${cycle}.`);
    }
  }
  return ordered;
}

function assertUnique(values: readonly { id: string }[], label: string) {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value.id)) throw new Error(`Duplicate ${label} ID "${value.id}".`);
    seen.add(value.id);
  }
}

export interface PluginComposition {
  readonly orderedPlugins: readonly EditorPlugin[];
  readonly extensions: readonly AnyExtension[];
  readonly slashItems: readonly PluginSlashItem[];
  readonly toolbarItems: readonly PluginToolbarItem[];
  readonly targetRegistry: ReadonlyPluginTargetRegistry;
  readonly markdownCodecs: readonly RegisteredMarkdownCodec[];
  readonly unknownPluginSyntax: PluginCompositionOptions['unknownPluginSyntax'];
  readonly mode: 'editor' | 'preview';
  createLifecycleExtension(): AnyExtension;
  createMarkdownExtension(): AnyExtension;
}

const CORE_EXTENSION_NAMES = new Set([
  'starterKit', 'codeBlockShiki', 'table', 'taskList', 'taskItem', 'image', 'placeholder',
  'typography', 'underline', 'dropcursor', 'markdown', 'slashCommand', 'pluginOpaqueInline',
  'pluginOpaqueBlock', 'pluginMarkdownAdapter', 'pluginLifecycle', 'doc', 'paragraph', 'text',
  'heading', 'bulletList', 'orderedList', 'listItem', 'blockquote', 'horizontalRule',
  'hardBreak', 'bold', 'italic', 'strike', 'code', 'link', 'tableRow', 'tableCell', 'tableHeader',
  'taskItem', 'taskList',
]);

export function createPluginComposition(options: PluginCompositionOptions): PluginComposition {
  const orderedPlugins = orderPlugins(options.plugins ?? []);
  const mode = options.mode ?? 'editor';
  const targets = new TargetRegistry();
  const targetView: ReadonlyPluginTargetRegistry = Object.freeze({
    getAll: () => targets.getAll(),
    get: (id: string) => targets.get(id),
    subscribe: (listener: () => void) => targets.subscribe(listener),
  });
  const capabilities = createReadonlySet(orderedPlugins.flatMap((plugin) => [plugin.id, ...(plugin.capabilities ?? [])]));
  const contexts = new Map<string, PluginContext>();
  const markdown = new PluginMarkdownRegistry(mode);
  const pluginExtensions: AnyExtension[] = [];
  const slashItems: PluginSlashItem[] = [];
  const toolbarItems: PluginToolbarItem[] = [];
  const providers: Array<{ id: string; getTargets: (editor: TiptapEditor) => readonly PluginTarget[] }> = [];

  for (const plugin of orderedPlugins) {
    const context: PluginContext = Object.freeze({
      apiVersion: PLUGIN_API_VERSION,
      config: options.config,
      mode,
      capabilities,
      targets: targetView,
    });
    contexts.set(plugin.id, context);
  }

  for (const plugin of orderedPlugins) {
    const pluginContext = contexts.get(plugin.id)!;
    markdown.withOwner(plugin.id, () => plugin.markdown?.(markdown, pluginContext));
    const contributedExtensions = plugin.extensions?.(pluginContext) ?? [];
    for (const extension of contributedExtensions) {
      const name = extension?.name;
      if (!name) throw new Error(`Plugin "${plugin.id}" returned an extension without a name.`);
      if (CORE_EXTENSION_NAMES.has(name)) throw new Error(`Plugin "${plugin.id}" cannot replace core extension "${name}".`);
      if (pluginExtensions.some((existing) => existing.name === name)) {
        throw new Error(`Duplicate plugin extension name "${name}" (from plugin "${plugin.id}").`);
      }
      pluginExtensions.push(extension);
    }

    const contributedSlash = plugin.slashItems?.(pluginContext) ?? [];
    for (const item of contributedSlash) {
      if (!item.run && !item.command) throw new Error(`Plugin slash item "${item.id}" from "${plugin.id}" must define run() or command().`);
      slashItems.push({ ...item, id: item.id.startsWith(`${plugin.id}:`) ? item.id : `${plugin.id}:${item.id}` });
    }

    const contributedToolbar = plugin.toolbarItems?.(pluginContext) ?? [];
    toolbarItems.push(...contributedToolbar.map((item) => ({
      ...item,
      id: item.id.startsWith(`${plugin.id}:`) ? item.id : `${plugin.id}:${item.id}`,
    })));

    for (const provider of plugin.targetProviders ?? []) {
      const id = provider.id.startsWith(`${plugin.id}:`) ? provider.id : `${plugin.id}:${provider.id}`;
      providers.push({ id, getTargets: provider.getTargets });
    }
  }

  assertUnique(slashItems, 'plugin slash command');
  assertUnique(toolbarItems, 'plugin toolbar item');
  assertUnique(providers, 'plugin target provider');
  const coreSlash = options.config.customSlashItems ?? [];
  const allSlashIds = [
    'paragraph', 'h1', 'h2', 'h3', 'bullet', 'ordered', 'task', 'quote', 'code', 'table', 'image', 'hr',
    ...coreSlash.map((item) => item.id), ...slashItems.map((item) => item.id),
  ];
  if (new Set(allSlashIds).size !== allSlashIds.length) {
    const duplicate = allSlashIds.find((id, index) => allSlashIds.indexOf(id) !== index);
    throw new Error(`Duplicate slash command ID "${duplicate}".`);
  }

  const codecNames = new Set<string>();
  const codecNodeNames = new Set<string>();
  for (const codec of markdown.getCodecs()) {
    if (codecNames.has(codec.name)) throw new Error(`Duplicate Markdown codec name "${codec.name}".`);
    codecNames.add(codec.name);
    if (codecNodeNames.has(codec.nodeName)) throw new Error(`Duplicate Markdown codec node name "${codec.nodeName}".`);
    codecNodeNames.add(codec.nodeName);
    if (CORE_EXTENSION_NAMES.has(codec.nodeName)) throw new Error(`Markdown codec "${codec.name}" cannot replace core node "${codec.nodeName}".`);
  }
  for (const name of codecNodeNames) {
    const extension = pluginExtensions.find((entry) => entry.name === name);
    if (!extension || extension.type !== 'node') throw new Error(`Markdown codec node "${name}" has no matching plugin node extension.`);
  }

  const setup = mode === 'editor' ? orderedPlugins.flatMap((plugin) => plugin.setup ? [plugin.setup] : []) : [];
  const targetProviders = providers;
  return {
    orderedPlugins,
    extensions: pluginExtensions,
    slashItems,
    toolbarItems: mode === 'editor' ? toolbarItems : [],
    targetRegistry: targetView,
    markdownCodecs: markdown.getCodecs(),
    unknownPluginSyntax: options.unknownPluginSyntax ?? 'legacy',
    mode,
    createMarkdownExtension: () => createPluginMarkdownExtension(markdown, {
      mode,
      unknownPluginSyntax: options.unknownPluginSyntax ?? 'legacy',
    }),
    createLifecycleExtension: () => Extension.create({
      name: 'pluginLifecycle',
      onBeforeCreate() {
        const editor = this.editor;
        const cleanups: Array<() => void> = [];
        let active = true;
        let subscribedTargets = false;
        const refreshTargets = () => targets.update(targetProviders.flatMap((provider) => provider.getTargets(editor)));
        const cleanupLifecycle = () => {
          if (!active) return;
          active = false;
          if (subscribedTargets) editor.off('transaction', refreshTargets);
          for (const cleanup of cleanups.reverse()) cleanup();
          targets.update([]);
        };
        editor.on('destroy', cleanupLifecycle);
        queueMicrotask(() => {
          if (!active || editor.isDestroyed) {
            cleanupLifecycle();
            return;
          }
          try {
            for (const callback of setup) {
              const cleanup = callback(editor);
              if (typeof cleanup === 'function') {
                let cleanupActive = true;
                const runCleanup = () => {
                  if (!cleanupActive) return;
                  cleanupActive = false;
                  cleanup();
                };
                if (active) cleanups.push(runCleanup);
                else runCleanup();
              }
              if (!active || editor.isDestroyed) break;
            }
          } catch (error) {
            cleanupLifecycle();
            throw error;
          }
          if (!active || editor.isDestroyed) {
            cleanupLifecycle();
            return;
          }
          refreshTargets();
          editor.on('transaction', refreshTargets);
          subscribedTargets = true;
        });
      },
    }),
  };
}

export function decoratePluginExtensions(
  extensions: readonly AnyExtension[],
  codecs: readonly RegisteredMarkdownCodec[],
  mode: 'editor' | 'preview',
): AnyExtension[] {
  const byNode = new Map(codecs.map((codec) => [codec.nodeName, codec]));
  return extensions.map((extension) => {
    const codec = byNode.get(extension.name);
    if (!codec || extension.type !== 'node') return extension;
    const extendable = extension as AnyExtension & { extend?: (config: Record<string, unknown>) => AnyExtension };
    if (!extendable.extend) return extension;
    return extendable.extend({
      addStorage(this: { parent?: () => Record<string, unknown>; editor: TiptapEditor; options: unknown }) {
        const base = this.parent?.() ?? {};
        const baseMarkdown = (base.markdown ?? {}) as Record<string, unknown>;
        return {
          ...base,
          markdown: {
            ...baseMarkdown,
            serialize(this: { editor: TiptapEditor }, state: { write: (value: string) => void; closeBlock?: (node: unknown) => void }, node: { toJSON?: () => JSONContent; content?: unknown }, parent: unknown, index: number) {
              void parent;
              void index;
              const json = node.toJSON?.() ?? node as unknown as JSONContent;
              const serialized = codec.serialize(json, createCodecContext(mode, this.editor, 0));
              state.write(serialized);
              if (codec.kind === 'block') state.closeBlock?.(node);
            },
          },
        };
      },
    });
  });
}

export function createPluginSlashCommand(item: PluginSlashItem) {
  return {
    ...item,
    command: ({ editor, range }: { editor: TiptapEditor; range: { from: number; to: number } }) => {
      if (!editor.isEditable || editor.isDestroyed) return;
      if (item.run) {
        const transaction = editor.state.tr.delete(range.from, range.to);
        const shouldApply = item.run({ editor, range, transaction });
        if (shouldApply === false) return;
        if (transaction.docChanged && !editor.isDestroyed) editor.view.dispatch(transaction);
        return;
      }
      item.command?.({ editor, range });
    },
  };
}

