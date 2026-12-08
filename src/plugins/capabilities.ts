export interface PluginCapabilityEntry {
  readonly id: string;
  readonly entrypoint: `@caeher/react-tiptap-editor/plugins/${string}`;
  readonly syntax: string;
  readonly infrastructure: readonly string[];
  readonly renderer: 'none in this release';
}

/** Published opt-in routes reserved for the follow-up scientific plugin issues. */
export const PLUGIN_CAPABILITY_MATRIX: readonly PluginCapabilityEntry[] = Object.freeze([
  { id: 'math', entrypoint: '@caeher/react-tiptap-editor/plugins/math', syntax: '$…$ and $$…$$', infrastructure: ['schema', 'Markdown codecs', 'toolbar', 'slash', 'setup', 'targets'], renderer: 'none in this release' },
  { id: 'chemistry', entrypoint: '@caeher/react-tiptap-editor/plugins/chemistry', syntax: 'smiles fences', infrastructure: ['schema', 'Markdown codecs', 'toolbar', 'slash', 'setup', 'targets'], renderer: 'none in this release' },
  { id: 'diagrams', entrypoint: '@caeher/react-tiptap-editor/plugins/diagrams', syntax: 'mermaid fences', infrastructure: ['schema', 'Markdown codecs', 'toolbar', 'slash', 'setup', 'targets'], renderer: 'none in this release' },
  { id: 'citations', entrypoint: '@caeher/react-tiptap-editor/plugins/citations', syntax: '[@key] and bibliography fences', infrastructure: ['schema', 'Markdown codecs', 'toolbar', 'slash', 'setup', 'targets'], renderer: 'none in this release' },
  { id: 'footnotes', entrypoint: '@caeher/react-tiptap-editor/plugins/footnotes', syntax: '[^id]', infrastructure: ['schema', 'Markdown codecs', 'toolbar', 'slash', 'setup', 'targets'], renderer: 'none in this release' },
  { id: 'figures', entrypoint: '@caeher/react-tiptap-editor/plugins/figures', syntax: 'figure/table directives', infrastructure: ['schema', 'Markdown codecs', 'toolbar', 'slash', 'setup', 'targets'], renderer: 'none in this release' },
  { id: 'cross-references', entrypoint: '@caeher/react-tiptap-editor/plugins/cross-references', syntax: '{#type:id} labels', infrastructure: ['schema', 'Markdown codecs', 'toolbar', 'slash', 'setup', 'targets'], renderer: 'none in this release' },
  { id: 'toc', entrypoint: '@caeher/react-tiptap-editor/plugins/toc', syntax: 'toc fences', infrastructure: ['schema', 'Markdown codecs', 'toolbar', 'slash', 'setup', 'targets'], renderer: 'none in this release' },
  { id: 'callouts', entrypoint: '@caeher/react-tiptap-editor/plugins/callouts', syntax: 'callout/theorem/proof directives', infrastructure: ['schema', 'Markdown codecs', 'toolbar', 'slash', 'setup', 'targets'], renderer: 'none in this release' },
]);

