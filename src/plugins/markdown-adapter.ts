import { Extension, Node, type AnyExtension, type Editor as TiptapEditor, type JSONContent } from '@tiptap/core';
import { DOMParser as ProseMirrorDOMParser, DOMSerializer } from '@tiptap/pm/model';
import type { MarkdownRegistry, MarkdownLexicalContext, MarkdownToken, PluginMarkdownCodec } from './types';
import { matchPluginSyntaxAt } from './markdown-inspection';

interface MarkdownItToken {
  type: string;
  tag: string;
  attrs?: Array<[string, string]> | null;
  map?: [number, number] | null;
  nesting: number;
  level: number;
  children?: MarkdownItToken[] | null;
  content: string;
  markup: string;
  info: string;
  meta?: unknown;
  block: boolean;
  hidden: boolean;
}

interface InlineParserState {
  src: string;
  pos: number;
  push(type: string, tag: string, nesting: number): MarkdownItToken;
}

interface BlockParserState {
  src: string;
  line: number;
  lineMax: number;
  bMarks: number[];
  eMarks: number[];
  tShift: number[];
  push(type: string, tag: string, nesting: number): MarkdownItToken;
}

interface MarkdownItLike {
  inline: { ruler: { after: (before: string, name: string, rule: (state: InlineParserState, silent: boolean) => boolean) => void } };
  block: { ruler: { before: (before: string, name: string, rule: (state: BlockParserState, startLine: number, endLine: number, silent: boolean) => boolean, options?: { alt?: string[] }) => void } };
  renderer: { rules: Record<string, ((tokens: MarkdownItToken[], index: number) => string) | undefined> };
}

export interface RegisteredMarkdownCodec extends PluginMarkdownCodec {
  readonly nodeName: string;
  readonly kind: 'inline' | 'block';
  readonly owner: string;
}

export class PluginMarkdownRegistry implements MarkdownRegistry {
  private owner = '';
  private readonly codecs: RegisteredMarkdownCodec[] = [];

  constructor(private readonly mode: 'editor' | 'preview') {}

  withOwner(owner: string, callback: () => void) {
    const previous = this.owner;
    this.owner = owner;
    try { callback(); } finally { this.owner = previous; }
  }

  registerInline(codec: PluginMarkdownCodec) { this.register(codec, 'inline'); }
  registerBlock(codec: PluginMarkdownCodec) { this.register(codec, 'block'); }

  getCodecs() { return [...this.codecs].sort((left, right) => (right.priority ?? 0) - (left.priority ?? 0)); }

  private register(codec: PluginMarkdownCodec, kind: RegisteredMarkdownCodec['kind']) {
    if (!this.owner) throw new Error('Markdown codecs must be registered from an EditorPlugin.markdown callback.');
    if (!codec.name || !/^[a-zA-Z][\w-]*$/.test(codec.name)) throw new Error(`Invalid Markdown codec name "${codec.name}".`);
    if (this.codecs.some((entry) => entry.name === codec.name)) throw new Error(`Duplicate Markdown codec name "${codec.name}".`);
    const nodeName = codec.nodeName ?? codec.name;
    if (!/^[a-zA-Z][\w-]*$/.test(nodeName)) throw new Error(`Invalid Markdown codec node name "${nodeName}".`);
    if (this.codecs.some((entry) => entry.nodeName === nodeName)) throw new Error(`Duplicate Markdown codec node name "${nodeName}".`);
    if (typeof codec.tokenize !== 'function' || typeof codec.parse !== 'function' || typeof codec.serialize !== 'function') {
      throw new Error(`Markdown codec "${codec.name}" must provide tokenize(), parse(), and serialize().`);
    }
    this.codecs.push({ ...codec, nodeName, kind, owner: this.owner });
  }
}

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function isEscaped(source: string, index: number): boolean {
  let slashes = 0;
  for (let cursor = index - 1; cursor >= 0 && source[cursor] === '\\'; cursor -= 1) slashes += 1;
  return slashes % 2 === 1;
}

function escapeAttribute(value: string): string { return escapeHtml(value); }

function parseMarkdownChildren(editor: TiptapEditor, markdown: string, inline: boolean): readonly JSONContent[] {
  if (typeof document === 'undefined') return [];
  const storage = editor.storage as { markdown?: { parser?: { parse: (source: string, options?: { inline?: boolean }) => string } } };
  if (!storage.markdown?.parser) return [];
  const container = document.createElement('div');
  container.innerHTML = storage.markdown.parser.parse(markdown, inline ? { inline: true } : undefined);
  const parser = ProseMirrorDOMParser.fromSchema(editor.schema);
  const fragment = inline ? parser.parseSlice(container).content : parser.parse(container).content;
  return fragment.toJSON() as JSONContent[];
}

export function createCodecContext(mode: 'editor' | 'preview', editor: TiptapEditor, offset: number) {
  return {
    mode,
    offset,
    parseInline: (markdown: string) => parseMarkdownChildren(editor, markdown, true),
    parseBlock: (markdown: string) => parseMarkdownChildren(editor, markdown, false),
    renderChildren: (node: JSONContent) => {
      const model = editor.schema.nodeFromJSON({ type: 'doc', content: node.content ?? [] });
      const serializer = (editor.storage as { markdown?: { serializer?: { serialize: (content: unknown) => string } } }).markdown?.serializer;
      return serializer?.serialize(model.content) ?? '';
    },
    escapeText: escapeHtml,
  };
}

function domSpecToHtml(value: unknown, children = ''): string {
  if (typeof value === 'string' || typeof value === 'number') return escapeHtml(String(value));
  if (!Array.isArray(value) || typeof value[0] !== 'string') return children;
  const tag = value[0];
  const attributes = value[1] && typeof value[1] === 'object' && !Array.isArray(value[1]) ? value[1] as Record<string, unknown> : {};
  const attrs = Object.entries(attributes).map(([name, attr]) => attr === null || attr === undefined || attr === false
    ? '' : ` ${name}="${escapeAttribute(attr === true ? '' : String(attr))}"`).join('');
  const contentIndex = value.findIndex((entry, index) => index > 0 && entry === 0);
  const nested = contentIndex >= 0
    ? children
    : value.slice(attributes === value[1] ? 2 : 1).map((entry) => domSpecToHtml(entry)).join('');
  if (/^(img|br|hr|input|meta|link)$/i.test(tag)) return `<${tag}${attrs}>`;
  return `<${tag}${attrs}>${nested}</${tag}>`;
}

function renderJsonNode(editor: TiptapEditor, json: JSONContent): string {
  const node = editor.schema.nodeFromJSON(json);
  if (typeof document !== 'undefined') {
    const element = DOMSerializer.fromSchema(editor.schema).serializeNode(node);
    if (element instanceof HTMLElement) return element.outerHTML;
    const container = document.createElement('div');
    container.append(element);
    return container.innerHTML;
  }
  const spec = node.type.spec.toDOM?.(node);
  const children = node.content.content.map((child) => renderJsonNode(editor, child.toJSON() as JSONContent)).join('');
  return domSpecToHtml(spec, children);
}

function createOpaqueMarkup(source: string, kind: string, requiredPlugin: string, block: boolean) {
  const tag = block ? 'div' : 'span';
  const attr = block ? 'data-te-opaque-block' : 'data-te-opaque-inline';
  return `<${tag} ${attr}="" data-kind="${escapeAttribute(kind)}" data-required-plugin="${escapeAttribute(requiredPlugin)}" data-source="${escapeAttribute(source)}" aria-label="Unrendered ${escapeAttribute(requiredPlugin)} Markdown source" class="te-plugin-source">${escapeHtml(source)}</${tag}>`;
}

function findCodecToken(codecs: readonly RegisteredMarkdownCodec[], kind: RegisteredMarkdownCodec['kind'], source: string, offset: number): { codec: RegisteredMarkdownCodec; token: MarkdownToken } | null {
  const lexicalContext: MarkdownLexicalContext = { offset, mode: kind, insideCode: false };
  for (const codec of codecs) {
    if (codec.kind !== kind) continue;
    const token = codec.tokenize(source, lexicalContext);
    if (!token) continue;
    if (!Number.isInteger(token.start) || !Number.isInteger(token.end) || token.start !== offset || token.end <= offset || token.end > source.length) {
      throw new Error(`Markdown codec "${codec.name}" must return a non-empty range beginning at context.offset.`);
    }
    const tokenSource = source.slice(token.start, token.end);
    if (token.source !== tokenSource) throw new Error(`Markdown codec "${codec.name}" returned source that does not match its token range.`);
    return { codec, token };
  }
  return null;
}

export function createPluginMarkdownExtension(
  registry: PluginMarkdownRegistry,
  options: {
    mode: 'editor' | 'preview';
    unknownPluginSyntax: 'legacy' | 'preserve' | 'error';
  },
): AnyExtension {
  const installed = new WeakSet<object>();
  const codecs = registry.getCodecs();
  return Extension.create({
    name: 'pluginMarkdownAdapter',
    priority: 51,
    addStorage() {
      return {
        markdown: {
          parse: {
            setup(this: { editor: TiptapEditor }, markdownit: MarkdownItLike) {
              if (installed.has(markdownit as object)) return;
              installed.add(markdownit as object);
              const editor = this.editor;
              const inlineRuleName = 'tePluginInlineCodec';
              const blockRuleName = 'tePluginBlockCodec';

              const renderToken = (token: MarkdownItToken, block: boolean) => {
                const meta = token.meta as { codec?: RegisteredMarkdownCodec; parsed?: JSONContent; source?: string; kind?: string; requiredPlugin?: string } | undefined;
                if (!meta) return '';
                if (meta.codec && meta.parsed) {
                  try { return renderJsonNode(editor, meta.parsed); }
                  catch { return createOpaqueMarkup(meta.source ?? '', meta.codec.name, meta.codec.owner, block); }
                }
                return createOpaqueMarkup(meta.source ?? '', meta.kind ?? 'unknown', meta.requiredPlugin ?? 'plugin', block);
              };

              markdownit.renderer.rules[inlineRuleName] = (tokens, index) => renderToken(tokens[index], false);
              markdownit.renderer.rules[blockRuleName] = (tokens, index) => renderToken(tokens[index], true);

              markdownit.inline.ruler.after('backticks', inlineRuleName, (state, silent) => {
                const offset = state.pos;
                if (isEscaped(state.src, offset)) return false;
                const custom = findCodecToken(codecs, 'inline', state.src, offset);
                if (custom) {
                  if (!silent) {
                    const token = state.push(inlineRuleName, '', 0);
                    token.meta = { codec: custom.codec, source: custom.token.source, kind: custom.codec.name, requiredPlugin: custom.codec.owner, parsed: custom.codec.parse(custom.token, createCodecContext(options.mode, editor, offset)) };
                  }
                  state.pos = custom.token.end;
                  return true;
                }
                if (options.unknownPluginSyntax === 'legacy') return false;
                const syntax = matchPluginSyntaxAt(state.src, offset, 'inline');
                if (!syntax) return false;
                if (syntax.kind === 'target-label'
                  && /^\{#sec:[A-Za-z0-9_-]+\}$/.test(syntax.source)
                  && codecs.some((codec) => codec.owner === 'cross-references')) return false;
                if (options.unknownPluginSyntax === 'error') {
                  throw new PluginMarkdownSyntaxError(syntax.kind, syntax.requiredPlugin, syntax.range.start, syntax.range.end);
                }
                if (!silent) {
                  const token = state.push(inlineRuleName, '', 0);
                  token.meta = { source: syntax.source, kind: syntax.kind, requiredPlugin: syntax.requiredPlugin };
                }
                state.pos = syntax.range.end;
                return true;
              });

              markdownit.block.ruler.before('fence', blockRuleName, (state, startLine, _endLine, silent) => {
                const start = state.bMarks[startLine] + state.tShift[startLine];
                const custom = findCodecToken(codecs, 'block', state.src, start);
                if (custom) {
                  if (!silent) {
                    const token = state.push(blockRuleName, '', 0);
                    token.map = [startLine, startLine + custom.token.source.split('\n').length - (custom.token.source.endsWith('\n') ? 1 : 0)];
                    token.meta = { codec: custom.codec, source: custom.token.source, kind: custom.codec.name, requiredPlugin: custom.codec.owner, parsed: custom.codec.parse(custom.token, createCodecContext(options.mode, editor, start)) };
                  }
                  state.line = startLine + custom.token.source.split('\n').length - (custom.token.source.endsWith('\n') ? 1 : 0);
                  return true;
                }
                if (options.unknownPluginSyntax === 'legacy') return false;
                const syntax = matchPluginSyntaxAt(state.src, start, 'block');
                if (!syntax) return false;
                if (options.unknownPluginSyntax === 'error') {
                  throw new PluginMarkdownSyntaxError(syntax.kind, syntax.requiredPlugin, syntax.range.start, syntax.range.end);
                }
                if (!silent) {
                  const token = state.push(blockRuleName, '', 0);
                  token.map = [startLine, startLine + syntax.source.split('\n').length - (syntax.source.endsWith('\n') ? 1 : 0)];
                  token.meta = { source: syntax.source, kind: syntax.kind, requiredPlugin: syntax.requiredPlugin };
                }
                state.line = startLine + syntax.source.split('\n').length - (syntax.source.endsWith('\n') ? 1 : 0);
                return true;
              }, { alt: ['paragraph', 'reference', 'blockquote', 'list'] });
            },
          },
        },
      };
    },
  });
}

export class PluginMarkdownSyntaxError extends Error {
  readonly range: { start: number; end: number };
  readonly requiredPlugin: string;
  constructor(kind: string, requiredPlugin: string, start: number, end: number) {
    super(`Markdown construct "${kind}" at ${start}-${end} requires plugin "${requiredPlugin}"; content was not replaced.`);
    this.name = 'PluginMarkdownSyntaxError';
    this.range = { start, end };
    this.requiredPlugin = requiredPlugin;
  }
}

export function createOpaquePluginExtensions(): AnyExtension[] {
  const inlineNode = Node.create({
    name: 'pluginOpaqueInline',
    inline: true,
    group: 'inline',
    atom: true,
    selectable: true,
    addAttributes() {
      return {
        source: { default: '' },
        kind: { default: 'unknown' },
        requiredPlugin: { default: 'plugin' },
      };
    },
    parseHTML() {
      return [{ tag: 'span[data-te-opaque-inline]', getAttrs: (element) => {
        const el = element as HTMLElement;
        return { source: el.getAttribute('data-source') ?? el.textContent ?? '', kind: el.getAttribute('data-kind') ?? 'unknown', requiredPlugin: el.getAttribute('data-required-plugin') ?? 'plugin' };
      } }];
    },
    renderHTML({ node }) {
      const attrs = node.attrs as { source: string; kind: string; requiredPlugin: string };
      return ['span', { 'data-te-opaque-inline': '', 'data-source': attrs.source, 'data-kind': attrs.kind, 'data-required-plugin': attrs.requiredPlugin, 'aria-label': `Unrendered ${attrs.requiredPlugin} Markdown source`, class: 'te-plugin-source' }, attrs.source];
    },
    addStorage() {
      return { markdown: { serialize(state: { write: (value: string) => void }, node: { attrs: { source: string } }) { state.write(node.attrs.source); } } };
    },
  });

  const blockNode = Node.create({
    name: 'pluginOpaqueBlock',
    group: 'block',
    atom: true,
    selectable: true,
    addAttributes() {
      return {
        source: { default: '' },
        kind: { default: 'unknown' },
        requiredPlugin: { default: 'plugin' },
      };
    },
    parseHTML() {
      return [{ tag: 'div[data-te-opaque-block]', getAttrs: (element) => {
        const el = element as HTMLElement;
        return { source: el.getAttribute('data-source') ?? el.textContent ?? '', kind: el.getAttribute('data-kind') ?? 'unknown', requiredPlugin: el.getAttribute('data-required-plugin') ?? 'plugin' };
      } }];
    },
    renderHTML({ node }) {
      const attrs = node.attrs as { source: string; kind: string; requiredPlugin: string };
      return ['div', { 'data-te-opaque-block': '', 'data-source': attrs.source, 'data-kind': attrs.kind, 'data-required-plugin': attrs.requiredPlugin, 'aria-label': `Unrendered ${attrs.requiredPlugin} Markdown source`, class: 'te-plugin-source', role: 'group' }, attrs.source];
    },
    addStorage() {
      return { markdown: { serialize(state: { write: (value: string) => void; closeBlock: (node: unknown) => void }, node: { attrs: { source: string } }) { state.write(node.attrs.source); state.closeBlock(node); } } };
    },
  });

  return [inlineNode, blockNode];
}

