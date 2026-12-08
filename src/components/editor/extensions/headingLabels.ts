import type { AnyExtension } from '@tiptap/core';

const LABEL_RULE = 'teScientificHeadingLabelCapture';

interface InlineToken {
  type: string;
  content: string;
}

interface HeadingToken {
  type: string;
  content?: string;
  children?: InlineToken[] | null;
  attrSet?: (name: string, value: string) => void;
}

interface MarkdownItHeadingParser {
  core: { ruler: { after: (before: string, name: string, rule: (state: { tokens: HeadingToken[] }) => void) => void } };
}

interface MarkdownState {
  write(value: string): void;
  renderInline(node: { content: { size: number } }): void;
  closeBlock(node: unknown): void;
}

interface HeadingNode {
  attrs: { level?: number; scientificLabel?: string | null };
  content: { size: number };
}

const installedParsers = new WeakSet<object>();

function installHeadingLabelParser(markdownit: MarkdownItHeadingParser): void {
  if (installedParsers.has(markdownit as object)) return;
  installedParsers.add(markdownit as object);

  markdownit.core.ruler.after('inline', LABEL_RULE, (state) => {
    for (let index = 0; index < state.tokens.length; index += 1) {
      if (state.tokens[index].type !== 'heading_open') continue;
      const inline = state.tokens[index + 1];
      const children = inline?.type === 'inline' ? inline.children : null;
      const source = inline?.content ?? '';
      const match = /[ \t]+\{#sec:([A-Za-z0-9_-]+)\}$/.exec(source);
      const last = children?.at(-1);
      if (!match || last?.type !== 'text') continue;
      state.tokens[index].attrSet?.('data-scientific-label', match[1]);
      last.content = last.content.replace(/[ \t]*\{#sec:[A-Za-z0-9_-]+\}$/, '');
      if (!last.content) children?.pop();
    }
  });
}

/** Adds the optional label attribute to StarterKit's existing heading node. */
export function extendHeadingWithScientificLabels(extension: AnyExtension): AnyExtension {
  const extendable = extension as AnyExtension & {
    extend: (config: Record<string, unknown>) => AnyExtension;
  };
  return extendable.extend({
    addAttributes(this: { parent?: () => Record<string, unknown> }) {
      return {
        ...this.parent?.(),
        scientificLabel: {
          default: null,
          parseHTML: (element: HTMLElement) => element.getAttribute('data-scientific-label'),
          renderHTML: (attributes: Record<string, unknown>) => typeof attributes.scientificLabel === 'string'
            ? { 'data-scientific-label': attributes.scientificLabel }
            : {},
        },
      };
    },
    addStorage() {
      return {
        markdown: {
          serialize(state: MarkdownState, node: HeadingNode) {
            const level = Math.max(1, Math.min(6, Number(node.attrs.level) || 1));
            state.write(`${'#'.repeat(level)} `);
            state.renderInline(node);
            if (typeof node.attrs.scientificLabel === 'string' && node.attrs.scientificLabel) {
              state.write(` {#sec:${node.attrs.scientificLabel}}`);
            }
            state.closeBlock(node);
          },
          parse: {
            setup: installHeadingLabelParser,
          },
        },
      };
    },
  });
}
