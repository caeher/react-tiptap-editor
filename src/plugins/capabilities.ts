export interface PluginCapabilityEntry {
  readonly id: string;
  readonly entrypoint: `@caeher/react-tiptap-editor/plugins/${string}`;
  readonly syntax: string;
  readonly infrastructure: readonly string[];
  readonly renderer: 'none in this release' | 'KaTeX (lazy, HTML + MathML)' | 'SmilesDrawer 2.4.2 (lazy SVG/canvas)' | 'Mermaid 12.4.1 (lazy, sanitized SVG)' | 'CSL processor (lazy, document-wide)' | 'Editable endnotes (no external renderer)';
}

/** Published opt-in routes for the scientific plugin contracts. */
export const PLUGIN_CAPABILITY_MATRIX: readonly PluginCapabilityEntry[] = Object.freeze([
  { id: 'math', entrypoint: '@caeher/react-tiptap-editor/plugins/math', syntax: '$…$ and $$…$$', infrastructure: ['inline/block schema', 'source editor', 'Markdown codecs', 'toolbar', 'slash', 'equation targets'], renderer: 'KaTeX (lazy, HTML + MathML)' },
  { id: 'chemistry', entrypoint: '@caeher/react-tiptap-editor/plugins/chemistry', syntax: 'smiles fences; optional mhchem via math', infrastructure: ['molecule/reaction schema', 'Markdown codecs', 'toolbar', 'slash', 'figureBody', 'targets'], renderer: 'SmilesDrawer 2.4.2 (lazy SVG/canvas)' },
  { id: 'diagrams', entrypoint: '@caeher/react-tiptap-editor/plugins/diagrams', syntax: 'mermaid fences (flowchart, sequence, state, ER)', infrastructure: ['editable source/preview tabs', 'Markdown codec', 'toolbar', 'slash', 'figureBody'], renderer: 'Mermaid 12.4.1 (lazy, sanitized SVG)' },
  { id: 'citations', entrypoint: '@caeher/react-tiptap-editor/plugins/citations', syntax: '[@key] and bibliography fences', infrastructure: ['inline/block schema', 'Markdown codecs', 'citation dialog', 'source/settings stores', 'document-wide processor'], renderer: 'CSL processor (lazy, document-wide)' },
  { id: 'footnotes', entrypoint: '@caeher/react-tiptap-editor/plugins/footnotes', syntax: '[^id] and [^id]: definitions', infrastructure: ['editable inline references', 'editable block definitions', 'Markdown codecs', 'toolbar', 'slash', 'backlinks'], renderer: 'Editable endnotes (no external renderer)' },
  { id: 'figures', entrypoint: '@caeher/react-tiptap-editor/plugins/figures', syntax: 'figure/table directives', infrastructure: ['semantic wrappers', 'editable captions', 'derived numbering', 'Markdown codecs', 'toolbar', 'targets'], renderer: 'none in this release' },
  { id: 'cross-references', entrypoint: '@caeher/react-tiptap-editor/plugins/cross-references', syntax: '[@kind:id] calls and {#sec:id} labels', infrastructure: ['inline schema', 'Markdown codecs', 'section numbering', 'target resolution', 'toolbar picker', 'slash picker', 'keyboard navigation', 'missing/ambiguous diagnostics', 'namespaced anchors'], renderer: 'none in this release' },
  { id: 'toc', entrypoint: '@caeher/react-tiptap-editor/plugins/toc', syntax: '```toc JSON options fence', infrastructure: ['derived section index', 'H1–H4 navigation', 'Markdown codec', 'toolbar', 'slash', 'preview'], renderer: 'none in this release' },
  { id: 'callouts', entrypoint: '@caeher/react-tiptap-editor/plugins/callouts', syntax: 'note/warning/definition/theorem/lemma/proof directives', infrastructure: ['editable block schema', 'shared balanced-directive codec', 'JSON titles and theorem labels', 'toolbar conversion/title editing/unwrap', 'six slash commands', 'derived shared theorem/lemma numbering', 'callout target provider', 'source-preserving diagnostics', 'accessible editor/preview'], renderer: 'none in this release' },
]);

