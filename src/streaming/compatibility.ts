import type { StreamingPluginName, TiptapHandoffSupport, TiptapIncompatibilityKind } from './types';

export interface StreamingCompatibilityEntry {
  /** Markdown construct. */
  readonly feature: string;
  /** What renders it in the preview: Streamdown core or an optional plugin. */
  readonly preview: 'core' | StreamingPluginName;
  /** Optional peer the consumer must install for the preview, if any. */
  readonly peer: string | null;
  /** Expected behaviour when the canonical Markdown is handed to `Editor`. */
  readonly tiptap: TiptapHandoffSupport;
  /** `EditorConfig.features` flag that must be enabled for `tiptap: 'supported'`. */
  readonly editorFeature: string | null;
  /** Optional EditorPlugin ID that supplies schema/codec support for this syntax. */
  readonly editorPlugin?: string;
  /** Kind reported when the construct cannot be represented faithfully. */
  readonly incompatibility: TiptapIncompatibilityKind | null;
  readonly notes: string;
}

/**
 * Preview ↔ TipTap compatibility contract.
 *
 * Rules shared by every row:
 * 1. The canonical Markdown is never rewritten to make it fit the editor.
 * 2. Content the editor cannot represent stays visible in the preview and is
 *    reported as a {@link TiptapIncompatibility}; it is never dropped silently.
 * 3. A conversion classified as `requires-confirmation` only happens after an
 *    explicit decision by the consumer/user.
 * 4. When a construct depends on an `EditorConfig.features` flag that is off,
 *    it is reported as `disabled-feature` instead of being discarded.
 */
export const STREAMING_COMPATIBILITY_MATRIX: readonly StreamingCompatibilityEntry[] = Object.freeze([
  {
    feature: 'Paragraphs, headings H1–H4',
    preview: 'core',
    peer: null,
    tiptap: 'supported',
    editorFeature: 'headings',
    incompatibility: null,
    notes: 'The editor schema only declares heading levels 1–4.',
  },
  {
    feature: 'Headings H5–H6',
    preview: 'core',
    peer: null,
    tiptap: 'preserved-as-text',
    editorFeature: 'headings',
    incompatibility: 'disabled-feature',
    notes: 'Text is kept; the heading level is lost in the editor.',
  },
  {
    feature: 'Bold, italic, strikethrough, inline code',
    preview: 'core',
    peer: null,
    tiptap: 'supported',
    editorFeature: 'textFormatting',
    incompatibility: null,
    notes: 'Unclosed markers are repaired only visually while streaming.',
  },
  {
    feature: 'Links and autolinks',
    preview: 'core',
    peer: null,
    tiptap: 'supported',
    editorFeature: 'link',
    incompatibility: null,
    notes: 'While streaming, an incomplete URL is replaced by a placeholder at render time (never the partial URL).',
  },
  {
    feature: 'Bullet, ordered and task lists',
    preview: 'core',
    peer: null,
    tiptap: 'supported',
    editorFeature: 'lists',
    incompatibility: null,
    notes: '',
  },
  {
    feature: 'Blockquote, horizontal rule',
    preview: 'core',
    peer: null,
    tiptap: 'supported',
    editorFeature: 'blockquote / horizontalRule',
    incompatibility: null,
    notes: '',
  },
  {
    feature: 'GFM tables',
    preview: 'core',
    peer: null,
    tiptap: 'supported',
    editorFeature: 'table',
    incompatibility: null,
    notes: '',
  },
  {
    feature: 'Images',
    preview: 'core',
    peer: null,
    tiptap: 'supported',
    editorFeature: 'image',
    incompatibility: null,
    notes: 'While streaming, an incomplete image URL is replaced by a placeholder at render time.',
  },
  {
    feature: 'Fenced code blocks',
    preview: 'code',
    peer: '@streamdown/code',
    tiptap: 'supported',
    editorFeature: 'codeBlock',
    incompatibility: null,
    notes: 'Without the plugin, code renders unhighlighted. The editor uses tiptap-extension-code-block-shiki.',
  },
  {
    feature: 'Math ($$…$$ blocks)',
    preview: 'math',
    peer: '@streamdown/math',
    tiptap: 'supported',
    editorFeature: null,
    editorPlugin: 'math',
    incompatibility: null,
    notes: 'Install the opt-in math EditorPlugin and KaTeX peer. TeX stays in Markdown and rendering is lazy.',
  },
  {
    feature: 'Math (inline $…$)',
    preview: 'math',
    peer: '@streamdown/math',
    tiptap: 'supported',
    editorFeature: null,
    editorPlugin: 'math',
    incompatibility: null,
    notes: 'Install the opt-in math EditorPlugin and KaTeX peer. TeX source is kept outside Markdown marks.',
  },
  {
    feature: 'Mermaid diagrams (```mermaid)',
    preview: 'mermaid',
    peer: '@streamdown/mermaid',
    tiptap: 'preserved-as-code',
    editorFeature: 'codeBlock',
    editorPlugin: 'diagrams',
    incompatibility: 'mermaid',
    notes: 'The editor keeps the diagram source as a `mermaid` code block; it is not rendered.',
  },
  {
    feature: 'CJK-adjacent emphasis',
    preview: 'cjk',
    peer: '@streamdown/cjk',
    tiptap: 'preserved-as-text',
    editorFeature: 'textFormatting',
    incompatibility: 'cjk-emphasis',
    notes: 'Emphasis next to CJK punctuation may remain as literal markers in the editor.',
  },
  {
    feature: 'Footnotes',
    preview: 'core',
    peer: null,
    tiptap: 'supported',
    editorFeature: null,
    editorPlugin: 'footnotes',
    incompatibility: null,
    notes: 'Install the opt-in footnotes EditorPlugin for editable definitions and backlinks. Without it, inspectStreamingMarkdown reports the source that the receiving schema cannot model.',
  },
  {
    feature: 'Citations and bibliography',
    preview: 'core',
    peer: null,
    tiptap: 'requires-confirmation',
    editorFeature: null,
    editorPlugin: 'citations',
    incompatibility: 'citation',
    notes: 'Install the citations EditorPlugin and provide an external reference sidecar or one embedded bibliography source; otherwise structured citations remain visible as source.',
  },
  {
    feature: 'SMILES chemistry fences',
    preview: 'core',
    peer: null,
    tiptap: 'requires-confirmation',
    editorFeature: null,
    editorPlugin: 'chemistry',
    incompatibility: 'smiles',
    notes: 'The built-in Streamdown preview has no SMILES renderer; install the chemistry EditorPlugin for TipTap rendering. Streaming transport keeps the fence as Markdown source.',
  },
  {
    feature: 'Figure and table directives',
    preview: 'core',
    peer: null,
    tiptap: 'requires-confirmation',
    editorFeature: null,
    editorPlugin: 'figures',
    incompatibility: 'figure',
    notes: 'Install figuresPlugin for editable wrappers and targets. Each wrapper needs one body plus a final caption: an existing image for figures or a TableKit table for tables. Mermaid/SMILES bodies also need their own figureBody-capable plugin; disabled core bodies remain source in preserve mode.',
  },
  {
    feature: 'Callout, theorem, and proof directives',
    preview: 'core',
    peer: null,
    tiptap: 'requires-confirmation',
    editorFeature: null,
    editorPlugin: 'callouts',
    incompatibility: 'callout',
    notes: 'Install calloutsPlugin for six editable block kinds and theorem targets. Without it, inspectStreamingMarkdown reports the required callouts capability and preserves the directive source; malformed or over-deep source also remains opaque when the plugin is enabled.',
  },
  {
    feature: 'Cross-reference calls `[@kind:id]`',
    preview: 'core',
    peer: null,
    tiptap: 'requires-confirmation',
    editorFeature: null,
    editorPlugin: 'cross-references',
    incompatibility: 'target-label',
    notes: 'Install crossReferencesPlugin and the provider for the target kind. Missing or duplicate source labels stay pending and are reported without selecting an arbitrary target.',
  },
  {
    feature: 'Section target labels `{#sec:id}`',
    preview: 'core',
    peer: null,
    tiptap: 'requires-confirmation',
    editorFeature: null,
    editorPlugin: 'cross-references',
    incompatibility: 'target-label',
    notes: 'Install crossReferencesPlugin to parse stable labels on H1–H4 headings.',
  },
  {
    feature: 'Equation target labels `{#eq:id}`',
    preview: 'core',
    peer: null,
    tiptap: 'requires-confirmation',
    editorFeature: null,
    editorPlugin: 'math',
    incompatibility: 'target-label',
    notes: 'Install mathPlugin; equation labels belong to display equations and are numbered by occurrence.',
  },
  {
    feature: 'Figure/table target labels `{#fig:id}` / `{#tbl:id}`',
    preview: 'core',
    peer: null,
    tiptap: 'requires-confirmation',
    editorFeature: null,
    editorPlugin: 'figures',
    incompatibility: 'target-label',
    notes: 'Install figuresPlugin; figure and table sequences are independent and follow document order.',
  },
  {
    feature: 'Table of contents fences',
    preview: 'core',
    peer: null,
    tiptap: 'requires-confirmation',
    editorFeature: null,
    editorPlugin: 'toc',
    incompatibility: 'toc',
    notes: 'Install tocPlugin and crossReferencesPlugin to parse the intent fence and derive H1–H4 navigation. Without tocPlugin, handoff diagnostics report the original fence and its required plugin ID.',
  },
  {
    feature: 'Raw HTML',
    preview: 'core',
    peer: null,
    tiptap: 'preserved-as-text',
    editorFeature: null,
    incompatibility: 'raw-html',
    notes: 'Not rendered by the preview (skipHtml) and not parsed by the editor (html: false). Source is kept.',
  },
]);
