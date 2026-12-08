# Editor playground

Run `pnpm playground` to start the Vite playground or `pnpm build:playground` to build it.

The Plugin fixture demonstrates the infrastructure from issue 001 without installing a scientific renderer:

- Toggle the fixture on/off to compare the same saved Markdown with and without its schema and inline codec. The editor is explicitly remounted when the schema changes, and the preview receives the same plugin set.
- Use the fixture toolbar action or type `/demo` to insert a plugin node.
- Toggle **Simulate import error** and load the renderer to see source retained during both loading and failure. Turn the toggle off and retry to load the ESM-only renderer dynamically.
- The sample uses `unknownPluginSyntax="preserve"`, so known syntax with a missing plugin remains visible as source.

The demo plugin and renderer are local fixtures. The Math, citations, footnotes, figures, cross-reference, chemistry, and Mermaid demos import only their isolated plugin routes. The Mermaid example exercises flowchart, sequence, state, ER, and invalid source in a light editor beside a dark read-only preview, so both renderer themes run at the same time. The footnotes example shares one multiline definition across multiple calls and lets you compare editable content with the read-only preview. The cross-reference example combines section, equation, figure, and table targets; moving its first figure updates both surfaces while preserving the stable label and reference Markdown.
