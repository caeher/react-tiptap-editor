# @caeher/react-tiptap-editor

A feature-rich, Tailwind CSS-styled React rich text editor built on top of Tiptap.

**Documentation:** [caeher.github.io/react-tiptap-editor](https://caeher.github.io/react-tiptap-editor/) — usage guides with live examples (`pnpm dev:docs` to run locally).

Streaming: see the [complete integration guide](docs/streaming.md) for installation,
public API, optional AI SDK adapter, compatibility matrix and validation commands.
Run `pnpm dev` for three deterministic scenarios with cancellation, retry, speed
and simulated errors. Release evidence is in [validation](validation/README.md).

## Features
- Fully customizable and configurable
- Built-in Tailwind CSS styling (supports v4.x)
- Markdown output out of the box
- Built-in toolbar, bubble menu, slash commands, and Shiki-powered code blocks
- Read-only `ContentEditorPreview` for rendering saved markdown with the same stack as the editor

## Installation

Install the package in your React application:

```bash
npm install @caeher/react-tiptap-editor
```

Tiptap, Markdown support, Shiki syntax highlighting, Streamdown, and its code, math, Mermaid, and CJK plugins are installed automatically as runtime dependencies. React 18 or 19 and React DOM remain peer dependencies supplied by your application. KaTeX is an optional peer for the math plugin, SmilesDrawer for chemistry structures, and Mermaid plus DOMPurify for the isolated diagrams plugin.

No additional packages are needed for the core editor or streaming functionality. Install KaTeX or SmilesDrawer only when enabling their respective scientific plugins. Keep the stylesheet imports and Tailwind setup described below.

### Tailwind Typography

This editor uses Tailwind CSS `prose` classes for styling. To ensure these styles are generated, you must have the `@tailwindcss/typography` plugin installed and configured in your project:

```bash
npm install -D @tailwindcss/typography
```

## Configuring Tailwind CSS 4.x

To ensure the editor styles are properly applied in your project, you need to include the library's CSS. In Tailwind CSS v4, you can import the stylesheet directly into your global CSS file.

Add the following to your global `index.css` (or `app.css`):

```css
@import "tailwindcss";
@import "@caeher/react-tiptap-editor/style";

/* Your custom styles */
```

Or, if your project uses a `tailwind.config.js` or `tailwind.config.ts` (if you maintain a v4 config file structure or use the Vite plugin), make sure to include the paths to the library components so Tailwind can scan them:

```ts
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    // Add the library to your content paths
    "./node_modules/@caeher/react-tiptap-editor/dist/**/*.{js,ts,jsx,tsx}"
  ],
  // ...
}
```

## Syntax highlighting (Shiki)

Fenced markdown with a language id becomes a code block with Shiki highlighting, for example:

````markdown
```js
const x = 1;
```
````

Set `config.features.codeBlock` to `false` to disable code blocks in both the editor and `ContentEditorPreview`.

In the full **Editor**, each block can also get its own Shiki theme from the code-block toolbar. That per-block `theme` is stored in the serialized markdown when present.

In **`ContentEditorPreview`**, there is no toolbar: the Shiki `defaultTheme` follows `config.theme`:

| `config.theme` | Shiki default theme |
|----------------|---------------------|
| `light` | `github-light` |
| `dark` | `material-theme-darker` |
| `system` or omitted | Dual light/dark theme follows `prefers-color-scheme` |

The editor and preview keep their TipTap instance when the theme changes. CSS variables select the resolved Shiki theme for `light`, `dark`, or `system`.

Per-block theme from the editor still wins when it is stored on the node.

## Basic Usage

Here is a quick example of how to use the `Editor` component in your React application:

```tsx
import { useState } from 'react';
import { Editor } from '@caeher/react-tiptap-editor';
import '@caeher/react-tiptap-editor/dist/index.css'; // You can also import the CSS directly in your entry file

function App() {
  // Note: the editor outputs markdown by default
  const [content, setContent] = useState('# Hello World!\nStart typing...');

  return (
    <div className="max-w-4xl mx-auto mt-10">
      <Editor
        content={content}
        onChange={(markdown) => setContent(markdown)}
        placeholder="Write something amazing..."
      />
    </div>
  );
}

export default App;
```

## Content preview (read-only)

Use `ContentEditorPreview` to render the same markdown the editor produces, without toolbar, bubble menu, or slash commands. Shiki highlighting applies when code blocks are enabled and peers are installed.

```tsx
import { useState } from 'react';
import { Editor, ContentEditorPreview } from '@caeher/react-tiptap-editor';
import '@caeher/react-tiptap-editor/dist/index.css';

function App() {
  const [content, setContent] = useState('# Title\n\n```ts\nconst ok = true;\n```');

  return (
    <div className="grid max-w-5xl gap-6 md:grid-cols-2">
      <Editor content={content} onChange={setContent} config={{ theme: 'dark' }} />
      <ContentEditorPreview content={content} config={{ theme: 'dark' }} />
    </div>
  );
}
```

## Headless mode

Components never import CSS on their own: the default look is opt-in through `@caeher/react-tiptap-editor/style`. To drop the built-in Tailwind classes as well, pass `unstyled: true`:

```tsx
<Editor config={{ unstyled: true }} className="my-editor" />
```

In headless mode only stable hooks remain for your own styles: semantic classes (`te-editor`, `te-preview`, `tiptap-root`, `tiptap-editor-shell`, `te-toolbar-button`, `te-bubble-button`) and state attributes (`data-theme`, `data-unstyled`, `data-active`, `aria-pressed`).

## Plugins

The root entry exports the versioned `EditorPlugin` contract, Markdown codec
types, `inspectPluginMarkdown`, `PLUGIN_CAPABILITY_MATRIX`, and the headless
`createEditorExtensions` builder. Plugins are trusted application code; a
document cannot download or activate plugins.

Memoize plugin instances and share the same list with the editor and preview:

```tsx
import { useMemo, useState } from 'react';
import { ContentEditorPreview, Editor, type EditorPlugin } from '@caeher/react-tiptap-editor';

function ScientificEditor() {
  const [markdown, setMarkdown] = useState('# Notes');
  const plugins = useMemo<readonly EditorPlugin[]>(() => [myPlugin], []);
  return <>
    <Editor content={markdown} onChange={setMarkdown} plugins={plugins} />
    <ContentEditorPreview content={markdown} plugins={plugins} />
  </>;
}
```

`createEditorExtensions({ plugins, config })` builds the same schema without
React UI. Plugin extensions and Markdown codecs register synchronously. Lazy
renderers can use `createRendererLoader` or `createPluginRendererState`; the
renderer helpers avoid DOM access during SSR and keep source visible while
loading or after a failed import.

`unknownPluginSyntax` controls imports when a plugin codec is missing:

| Value | Behavior |
|---|---|
| `legacy` | Current Markdown behavior; this is the default. |
| `preserve` | Keeps recognized plugin syntax in accessible opaque nodes and round-trips that source byte for byte, including with code blocks disabled. |
| `error` | Rejects unsupported Markdown before replacing the current document. |

Use `inspectPluginMarkdown(source, plugins)` to get missing plugin IDs and
source ranges without changing content. `setup(editor)` runs for each editor
instance and can return an idempotent cleanup. Preview shares the plugin schema
and codecs, but skips plugin toolbar/slash contributions and setup.

Changing plugin IDs, schema features, or codecs requires saving Markdown and
remounting with a new React `key`. Recreating an equivalent array with the same
memoized plugin objects does not recreate the editor or discard history.

The package publishes isolated routes and `/style` subroutes for `math`,
`chemistry`, `diagrams`, `citations`, `footnotes`, `figures`,
`cross-references`, `toc`, and `callouts`. The root entry does not import plugin
engines. The math route includes editable inline/display LaTeX, lazy KaTeX
rendering and source fallbacks; the chemistry route includes editable SMILES
molecules/reactions with a lazy SmilesDrawer renderer and optional mhchem
contributions to the math route. The citations route includes local BibTeX/CSL
import, document-wide CSL formatting, and source fallbacks. The footnotes route
adds editable endnotes and backlinks without an external renderer. Figures and
tables add editable wrappers below, and cross-references resolve stable labels
against the installed target providers. Diagrams have an editable Mermaid node
and lazy SVG renderer. TOC derives document navigation without a renderer; callouts add semantic blocks with derived theorem numbering and
source-preserving diagnostics. Install an optional peer only when a
selected plugin requires it, and keep the source fallback visible if its
renderer is unavailable.

### Document table of contents

`tocPlugin` adds an opt-in Markdown block whose entries are derived from the
current document headings. Import it from the isolated route and include its
stylesheet; section labels use the same anchors as `crossReferencesPlugin`.
It supports non-empty H1–H4 headings, omits empty headings, and gives unlabeled
headings document-local anchors that may change when headings are renamed or
reordered. Add `{#sec:id}` labels when links need stable identity across edits.
The root entry does not import the TOC plugin.

```tsx
import { useMemo } from 'react';
import { tocPlugin } from '@caeher/react-tiptap-editor/plugins/toc';
import { crossReferencesPlugin } from '@caeher/react-tiptap-editor/plugins/cross-references';
import '@caeher/react-tiptap-editor/plugins/toc/style';
import '@caeher/react-tiptap-editor/plugins/cross-references/style';

const plugins = useMemo(() => [crossReferencesPlugin(), tocPlugin()], []);
```

The persisted fence stores only options. An empty fence uses H1–H4 and the
title `Contenido`; JSON may set `minLevel`, `maxLevel`, and `title` (up to 200
characters). Unknown keys, malformed JSON, and invalid level ranges remain
visible with a diagnostic. The list itself is derived and never written to
Markdown.

````markdown
```toc
{"minLevel":1,"maxLevel":2,"title":"Resumen"}
```
````

### LaTeX equations

Install the optional KaTeX peer and import the isolated plugin and both stylesheets. Importing the root entry alone does not load KaTeX.

```bash
pnpm add katex
```

```tsx
import { useMemo, useState } from 'react';
import { Editor, ContentEditorPreview } from '@caeher/react-tiptap-editor';
import { mathPlugin } from '@caeher/react-tiptap-editor/plugins/math';
import '@caeher/react-tiptap-editor/plugins/math/style';
import 'katex/dist/katex.min.css';

function ScientificNotes() {
  const [markdown, setMarkdown] = useState('Energy is $E=mc^2$.');
  const plugins = useMemo(() => [mathPlugin()], []);
  return <>
    <Editor content={markdown} onChange={setMarkdown} plugins={plugins} />
    <ContentEditorPreview content={markdown} plugins={plugins} />
  </>;
}
```

Inline math uses `$…$` without whitespace next to the delimiters; display math uses `$$` on its own lines. `\$` is a literal dollar, and code spans/fences are left as code. A dollar followed by a digit is treated as currency (`$5`), not math. TeX stays in the Markdown source and is not parsed for bold/italic marks. The parser supports a KaTeX subset; unsupported commands, incomplete delimiters, and render errors keep their source available. KaTeX runs with `trust: false`, HTML+MathML output, `maxExpand: 1000`, and `maxSize: 20`.

Use `/` to insert an inline or display equation, the toolbar buttons, or the equation node's edit dialog. In the dialog, Enter inserts a line break, Ctrl/⌘+Enter saves, and Escape cancels. Saving is one undoable change. The read-only preview uses the same schema and KaTeX output, keeps the MathML accessible, and exposes a Copy LaTeX source button.

The traditional root entry supports ESM and CommonJS `require()`. Streaming
continues to use the separate `/streaming` entry.

### Chemical structures and formulas

Install the optional renderer peer and import the isolated chemistry route and
its stylesheet. SMILES structures load SmilesDrawer only when a structure node
renders; importing the root editor entry does not load it.

```bash
pnpm add smiles-drawer@^2.4.2
```

```tsx
import { useMemo, useState } from 'react';
import { ContentEditorPreview, Editor } from '@caeher/react-tiptap-editor';
import { chemistryPlugin } from '@caeher/react-tiptap-editor/plugins/chemistry';
import '@caeher/react-tiptap-editor/plugins/chemistry/style';

function ChemistryNotes() {
  const [markdown, setMarkdown] = useState('```smiles\nCCO\n```');
  const plugins = useMemo(() => [chemistryPlugin({ structures: true })], []);
  return <>
    <Editor content={markdown} onChange={setMarkdown} plugins={plugins} />
    <ContentEditorPreview content={markdown} plugins={plugins} />
  </>;
}
```

````markdown
```smiles
CCO
```

```smiles
CCO.O=O>>CC=O.O
```
````

Molecule blocks support SVG or canvas (`renderer: 'svg' | 'canvas'`). Reactions
with the `reactants>reagents>products` or `reactants>>products` form render as
SVG; canvas requests for reactions use the SVG adapter. The default source
limit is 20,000 characters and can be raised or lowered with
`maxInputLength`. A parser, peer, or size error keeps the editable SMILES,
reports the problem beside that block, and offers a retry for peer-load errors.
The view includes a copy-source action and uses the application light, dark,
or system theme. `figuresPlugin` can wrap SMILES as a `figureBody`; use the
figure caption for its explanatory text.

For mhchem, install KaTeX and enable formulas with the math plugin. This keeps
`\ce{...}` in the existing math nodes and codec; structure-only chemistry
does not load KaTeX.

```bash
pnpm add katex
```

```tsx
import { useMemo } from 'react';
import { mathPlugin } from '@caeher/react-tiptap-editor/plugins/math';
import { chemistryPlugin } from '@caeher/react-tiptap-editor/plugins/chemistry';
import '@caeher/react-tiptap-editor/plugins/math/style';
import 'katex/dist/katex.min.css';

const plugins = useMemo(() => [mathPlugin(), chemistryPlugin({ formulas: true })], []);
```

Use `$\ce{H2O}$`, `$\ce{SO4^2-}$`, or `$$\ce{2 H2 + O2 -> 2 H2O}$$`.
`formulas: true` requires `mathPlugin()` in the same plugin list. The mhchem
contribution is loaded only when a formula uses `\ce` or `\pu`, before the
first such render, and uses the same KaTeX package instance as math. The tested
SMILES engine is npm `smiles-drawer` 2.4.2 (MIT); its project site still names
2.2.1. The README examples use the npm tarball version. SMILES describes
connectivity, while mhchem formats formulas and reaction notation; neither
validates chemical feasibility or balance.

### Mermaid diagrams

Install the optional Mermaid renderer and SVG sanitizer, then import the
isolated diagrams route and stylesheet. Mermaid and DOMPurify are optional
peers; neither is imported from the root editor entry. Mermaid 12.4.1 targets
Node 22.12+, ES2024-capable browsers, and Safari 17.4+.

```bash
pnpm add mermaid@^12.4.1 dompurify@^3.5.1
```

```tsx
import { useMemo, useState } from 'react';
import { ContentEditorPreview, Editor } from '@caeher/react-tiptap-editor';
import { diagramsPlugin } from '@caeher/react-tiptap-editor/plugins/diagrams';
import '@caeher/react-tiptap-editor/plugins/diagrams/style';

function MethodsNotes() {
  const [markdown, setMarkdown] = useState('```mermaid\nflowchart LR\n  Collect --> Review\n```');
  const plugins = useMemo(() => [diagramsPlugin()], []);
  return <>
    <Editor content={markdown} onChange={setMarkdown} plugins={plugins} />
    <ContentEditorPreview content={markdown} plugins={plugins} />
  </>;
}
```

The codec claims only `mermaid` fences; every other language remains on its
existing Shiki path. Supported diagrams are flowchart (`flowchart` or `graph`),
sequence, state, and ER. The node is also a `figureBody`, so `figuresPlugin()`
can wrap it with a caption without adding a diagrams-to-figures import. With no
diagrams plugin, fences keep the current code-block behavior; use
`unknownPluginSyntax="preserve"` when a document must keep unsupported diagram
source opaque.

The Source and Preview tabs are keyboard accessible. Edit in Source, then Save
for one undoable change; Cancel or Escape discards the draft. Invalid source can
be saved and remains visible with a local diagnostic. Read-only previews keep
the source available without edit controls. Rendering follows the editor theme
and is debounced by 250 ms. The default pre-render limits are 20,000 source
characters and 500 edge tokens, configurable with `maxInputLength` and
`maxEdges`.

Mermaid is initialized with strict security, automatic DOM scanning disabled,
and HTML labels disabled. Mermaid directives and frontmatter configuration are
rejected; links and actions are disabled. Rendered SVG passes through DOMPurify,
external resources and active SVG content are removed, and SVG IDs are scoped to
each node render. A renderer error never replaces the saved Mermaid source.
Streaming's `@streamdown/mermaid` renderer is a separate plugin contract: it
renders streamed text in a preview, while `/plugins/diagrams` adds editable
TipTap nodes and a Markdown codec.

Measured from the 2026-12-08 build of this checkout: the diagrams ESM route is
13,365 bytes (5,506 gzip), its CommonJS route is 14,206 bytes (5,773 gzip), and
the root ESM bundle is 277,373 bytes (91,981 gzip). The compressed
`npm pack --ignore-scripts` tarball is 974,679 bytes. Mermaid and DOMPurify stay
external to these bundles and are requested only when a diagram renders.

### Citations and bibliography

The isolated citations route parses BibTeX/CSL-JSON and formats complete
documents with CSL. Install its optional peers only when you use it, then import
the route stylesheet:

```bash
pnpm add @citation-js/core @citation-js/plugin-bibtex @citation-js/plugin-csl citeproc
```

```tsx
import { useMemo, useState } from 'react';
import { Editor, ContentEditorPreview } from '@caeher/react-tiptap-editor';
import {
  citationsPlugin,
  createCitationLibraryStore,
  createCitationSettingsStore,
  importBibTeX,
} from '@caeher/react-tiptap-editor/plugins/citations';
import '@caeher/react-tiptap-editor/plugins/citations/style';

// Load and validate this application-owned sidecar before rendering the editor.
const source = await importBibTeX(bibtexText);
function ScientificNotes() {
  const [markdown, setMarkdown] = useState('A result [@doe2024].\n\n:::references\n:::');
  const references = useMemo(() => createCitationLibraryStore(source), []);
  const settings = useMemo(() => createCitationSettingsStore({ style: 'apa', locale: 'en-US' }), []);
  const plugins = useMemo(() => [citationsPlugin({ source: 'external', references, settings })], [references, settings]);
  return <>
    <Editor content={markdown} onChange={setMarkdown} plugins={plugins} />
    <ContentEditorPreview content={markdown} plugins={plugins} />
  </>;
}
```

Pass `plugins` to both the editable surface and preview. External references stay
outside Markdown, so save/transport the original source or CSL-JSON sidecar with
the document. With `source: 'embedded'`, one fenced `bibliography bibtex` or
`bibliography csl-json` block travels in Markdown. The two source policies cannot
be mixed. A `:::references` block marks where generated entries appear; it stores
no formatted bibliography.

Use the Insert citation toolbar or slash command to search local records. The
accessible dialog can add multiple items, reorder them, set prefixes/suffixes,
locators, and suppress an author; confirming is one undo step, while cancelling
does not edit the document. Markdown supports clusters such as
`[@doe2024, p. 12; -@roe2023]`; locators, prefixes, and suffixes are preserved
when the document is reopened. Unknown keys remain visible as pending source.
Only CSL style/locale IDs registered by Citation.js or XML templates supplied
by the application are used. Updating the style or locale re-renders editor and
preview without changing Markdown or history.

The citation processor is lazy, performs no network requests, and renders
reference data as text instead of executable HTML. Imported URLs are restricted
to HTTP(S), and are never fetched. Citation.js modules are MIT licensed;
`citeproc` 2.5.0 (`citeproc-js`, by Michael McMillan with contributions from
Frank Bennett) is licensed `CPAL-1.0 OR AGPL-1.0`. Review the selected license
and preserve its attribution when distributing the processor. The root package
entry does not import any citation engine.

### Footnotes

Footnotes use the isolated `/plugins/footnotes` route and no external runtime
peer. Import its stylesheet and pass one memoized plugin instance to the editor
and read-only preview:

```tsx
import { useMemo, useState } from 'react';
import { Editor, ContentEditorPreview } from '@caeher/react-tiptap-editor';
import { footnotesPlugin } from '@caeher/react-tiptap-editor/plugins/footnotes';
import '@caeher/react-tiptap-editor/plugins/footnotes/style';

function ResearchNotes() {
  const [markdown, setMarkdown] = useState('A result[^method].\n\n[^method]: Details.');
  const plugins = useMemo(() => [footnotesPlugin()], []);
  return <>
    <Editor content={markdown} onChange={setMarkdown} plugins={plugins} />
    <ContentEditorPreview content={markdown} plugins={plugins} />
  </>;
}
```

Inline calls use `[^id]`; definitions use `[^id]:` followed by the first
paragraph and any continued blocks indented by four spaces. Blank lines,
paragraphs, lists, tables, code blocks, and other schema-supported blocks can
appear inside a definition. Calls number by first appearance. Repeated calls
share a definition and receive separate backlinks; orphan definitions remain
editable at the end. The Insert footnote toolbar action and `/footnote` command
create a call and definition in one undo step. Edit definition blocks directly
in the document; follow a call or backlink with the keyboard to navigate without
changing Markdown.

IDs accept ASCII letters, digits, `_`, and `-`. Duplicate or invalid IDs and
calls nested inside definitions remain visible as source with a diagnostic.
Calls without definitions stay pending; deleting a call never deletes its
definition. Nested notes and manual numbering are not supported. With the plugin
omitted, `unknownPluginSyntax="preserve"` keeps note syntax as accessible source,
and streaming diagnostics identify it before handoff to an editor schema without
the plugin.

### Scientific figures and tables

Use the isolated `/plugins/figures` route for semantic figure/table wrappers,
editable captions, optional labels, and numbering derived from document order.
The root entry does not import the plugin. No additional renderer or runtime
peer is needed:

```tsx
import { useMemo, useState } from 'react';
import { ContentEditorPreview, Editor } from '@caeher/react-tiptap-editor';
import { figuresPlugin } from '@caeher/react-tiptap-editor/plugins/figures';
import '@caeher/react-tiptap-editor/plugins/figures/style';

function ResultsEditor() {
  const [markdown, setMarkdown] = useState(initialMarkdown);
  const plugins = useMemo(() => [figuresPlugin()], []);
  return <>
    <Editor content={markdown} onChange={setMarkdown} plugins={plugins} unknownPluginSyntax="preserve" />
    <ContentEditorPreview content={markdown} plugins={plugins} unknownPluginSyntax="preserve" />
  </>;
}
```

```markdown
:::figure {#fig:micrograph}
![Cells seen at 40x](./images/cells.png)

caption: Micrograph of the sample, **scale 10 µm**.
:::

:::table {#tbl:results}
| Group | Mean |
| --- | --- |
| A | 3.2 |

caption: Means of three replicates.
:::
```

The image `alt` text describes what the image contains; the editable caption
gives its context. A table wrapper keeps the existing TableKit table, editing
commands, cell attributes, and resize support, and links its accessible
description to the caption. `Figure 1` and `Table 1` are shown in the UI and preview, but are
not written into Markdown. Figure and table sequences are independent and
update when blocks move or are deleted. Pass localized prefixes with
`figuresPlugin({ labels: { figure: 'Lámina', table: 'Cuadro' } })`.

Use `{#fig:id}` or `{#tbl:id}` for stable ASCII labels; duplicate imported labels
remain unchanged and show an ambiguity diagnostic. The toolbar's Add caption
and Remove caption actions wrap or unwrap a selected image/table in one undoable
edit. Ordinary images and GFM tables stay ordinary and unnumbered. Disabled
image/table features are not re-enabled by wrappers; with `preserve`, their
source stays visible while captions remain editable. Diagram or chemistry
blocks can serve as figure bodies when their plugin declares the `figureBody`
capability. Captions accept inline Markdown and inline math/citation nodes when
their own opt-in plugins are installed.

### Cross-references

Use the isolated `/plugins/cross-references` route and its stylesheet with each
target provider your document uses. The core provides stable section labels;
the math and figures plugins add equation, figure, and table targets. A provider
for a future kind can join through the public target registry without importing
that plugin into the cross-reference entry.

```tsx
import { useMemo, useState } from 'react';
import { ContentEditorPreview, Editor } from '@caeher/react-tiptap-editor';
import { crossReferencesPlugin } from '@caeher/react-tiptap-editor/plugins/cross-references';
import { mathPlugin } from '@caeher/react-tiptap-editor/plugins/math';
import { figuresPlugin } from '@caeher/react-tiptap-editor/plugins/figures';
import '@caeher/react-tiptap-editor/plugins/cross-references/style';

function PaperEditor() {
  const [markdown, setMarkdown] = useState(initialMarkdown);
  const plugins = useMemo(() => [crossReferencesPlugin(), mathPlugin(), figuresPlugin()], []);
  return <>
    <Editor content={markdown} onChange={setMarkdown} plugins={plugins} unknownPluginSyntax="preserve" />
    <ContentEditorPreview content={markdown} plugins={plugins} unknownPluginSyntax="preserve" />
  </>;
}
```

```markdown
## Methods {#sec:methods}

Compare [@eq:energy] with [@fig:micrograph] and [@tbl:results].

$$ {#eq:energy}
E=mc^2
$$
```

Headings H1–H4 may carry a final `{#sec:id}` label without changing their
visible title. Use `{#eq:id}` on display equations and `{#fig:id}` / `{#tbl:id}`
on figure and table directives. Labels are stable ASCII IDs; section, equation,
figure, and table numbers are derived from document order and are never saved
into Markdown. References use one target per `[@kind:id]` call. The v1 Markdown
syntax stores `auto`, which displays a localized kind and current number (or
title when a provider has no number); displayed values are never serialized.
Use the toolbar or `/cross-reference` picker to search by target type, title,
or label. The keyboard picker can be cancelled without consuming the slash text
and inserts one undoable reference. Select an unlabeled heading and use **Label
selected section** to assign a stable ASCII slug; collisions receive a numeric
suffix, and the action is one undoable edit.

Missing labels remain visible as `[@kind:id]`; duplicate imported labels are
reported as ambiguous and never resolve to the first match. New pasted labels
that collide with an existing section or equation label receive deterministic
numeric suffixes. Removing a target leaves its calls in place, and undo restores
their resolution. The editor and preview share numbering and resolution, while
each editor instance gets its own namespaced DOM anchors. Cross-reference calls
are distinct from CSL citations: `[@doe2024]` still belongs to the citations
plugin and bibliography source. Install the math and figures routes when their
labels are used; missing plugin syntax can be retained with
`unknownPluginSyntax="preserve"` and reported by the streaming inspector.

### Callouts, theorems, and proofs

Import the opt-in `/plugins/callouts` route and its stylesheet. The root entry
does not import the plugin. It adds six editable block kinds without changing
ordinary blockquotes:

```tsx
import { useMemo } from 'react';
import { ContentEditorPreview, Editor } from '@caeher/react-tiptap-editor';
import { calloutsPlugin } from '@caeher/react-tiptap-editor/plugins/callouts';
import '@caeher/react-tiptap-editor/plugins/callouts/style';

const plugins = useMemo(() => [calloutsPlugin()], []);
<Editor content={markdown} onChange={setMarkdown} plugins={plugins} unknownPluginSyntax="preserve" />
<ContentEditorPreview content={markdown} plugins={plugins} unknownPluginSyntax="preserve" />
```

```markdown
:::callout note "Sampling note"
Record the calibration batch before comparing measurements.
:::

:::callout warning "Sampling limits"
The sample does not represent the whole population.
:::

::::theorem "Convergence" {#thm:convergence}
For this example, $a_n = 1/n$ tends to zero.

:::proof
For every ε > 0, choose N > 1/ε.
:::
::::
```

The title is an optional JSON string. Nested directives use a shorter colon
delimiter than their parent; code fences are ignored while finding the matching
close. The maximum nesting depth defaults to 8 and can be changed with
`calloutsPlugin({ maxDepth: 12 })`. Incomplete, over-deep, unknown-kind, and
invalid-attribute source is kept in a visible opaque block with a diagnostic.
Theorem and lemma share one derived sequence in editor and preview; numbers are
never stored. `{#thm:id}` is available on theorem/lemma blocks and becomes a
cross-reference target when `crossReferencesPlugin` is installed. Toolbar and
slash actions convert, title-edit, and unwrap blocks as undoable edits. Notes
and warnings use semantic headings and never mount an alert role.

## Props Reference

### `<Editor />`

| Prop | Type | Default | Description |
|---|---|---|---|
| `content` | `string` | `''` | Initial markdown content of the editor. |
| `onChange` | `(markdown: string) => void` | `undefined` | Callback fired when the content changes, returning markdown. |
| `placeholder` | `string` | `undefined` | Placeholder text when the editor is empty. |
| `editable` | `boolean` | `true` | Whether the editor is read-only or not. |
| `className` | `string` | `''` | Additional CSS classes for the editor container. |
| `config` | `Partial<EditorConfig>` | `{}` | Advanced configuration for features and images. |
| `plugins` | `readonly EditorPlugin[]` | `[]` | Opt-in schema, Markdown, slash, toolbar, target, and setup contributions. |
| `unknownPluginSyntax` | `'legacy' \| 'preserve' \| 'error'` | `'legacy'` | Handling for known syntax without a registered codec. |

### `<ContentEditorPreview />`

| Prop | Type | Default | Description |
|---|---|---|---|
| `content` | `string` | `''` | Markdown source to render. |
| `className` | `string` | `''` | Additional CSS classes for the outer container. |
| `config` | `Partial<EditorConfig>` | `{}` | Same shape as for `Editor` (features, image, `theme`). Slash commands are always off in preview. |
| `plugins` | `readonly EditorPlugin[]` | `[]` | Same schema and codecs as the editable editor; plugin UI and setup are skipped. |
| `unknownPluginSyntax` | `'legacy' \| 'preserve' \| 'error'` | `'legacy'` | Handling for known syntax without a registered codec. |

## Streaming preview (experimental)

`@caeher/react-tiptap-editor/streaming` is an **optional, isolated entry** that renders Markdown while it is being generated (for example by an LLM), powered by [Streamdown](https://streamdown.ai/). The main entry never imports it: if you only use `Editor` / `ContentEditorPreview`, you do not need to install anything new.

> [!NOTE]
> This release defines the streaming contract and packaging. Render batching and theming polish, the preview → editor hand-off, and insertion into an existing document are tracked in issues #2, #3 and #4.

### Installation

```bash
npm install @caeher/react-tiptap-editor
# Streamdown and all four plugins are included.
```

```ts
import 'streamdown/styles.css';                       // Streamdown animations
import '@caeher/react-tiptap-editor/streaming/style'; // maps Streamdown tokens to the --te-* variables
```

Streamdown renders Tailwind CSS utilities, so let Tailwind v4 scan it too (path relative to your CSS file):

```css
@source "../node_modules/streamdown/dist/*.js";
```

### Concepts

| Concept | Meaning |
|---|---|
| **Transport** | Yours: fetch, SSE, WebSocket, AI SDK… The renderer never performs network calls and needs no AI SDK. |
| **Session** | One generation, with an id and a status: `idle` → `streaming` → `completed` \| `cancelled` \| `error`. |
| **Canonical Markdown** | The exact concatenation of the received deltas. Incomplete syntax (`**bold`, open fences, partial links) is repaired **only while rendering** and is never written back. |
| **Animation** | Visual only (`animated`, `caret`). It never changes the received data or the status. |

### Accumulated Markdown (controlled)

Use this when your source already gives you all the text received so far (e.g. a chat message that grows):

```tsx
import { StreamingContentPreview } from '@caeher/react-tiptap-editor/streaming';

<StreamingContentPreview content={message.text} status={isLoading ? 'streaming' : 'completed'} />
```

### Deltas from an `AsyncIterable<string>`

```tsx
import { StreamingContentPreview, useStreamingSession } from '@caeher/react-tiptap-editor/streaming';
import { code } from '@streamdown/code';

function Generate({ prompt }: { prompt: string }) {
  const { state, consume, cancel } = useStreamingSession({
    onComplete: (result) => console.log('done', result.markdown),
    onError: (result) => console.warn('failed, partial text kept:', result.markdown),
  });

  return (
    <>
      <button onClick={() => consume(myTextStream(prompt))}>Generate</button>
      <button onClick={() => cancel()} disabled={state.status !== 'streaming'}>Stop</button>
      <StreamingContentPreview session={state} plugins={{ code }} />
    </>
  );
}
```

`consume()` never rejects: it resolves with the final `StreamingSessionResult`. Cancelling while it waits for the next chunk closes the iterator (`iterator.return()`) and discards any late chunk. With the AI SDK, pass its text stream: `consume(result.textStream)`.

### Push deltas and cancellation

For callback-style sources, start a session and keep its **handle**. A handle is bound to one session: once that session ends or a newer one starts, every call on it returns `false`, so a stale producer can never write into a new session.

```ts
const { start } = useStreamingSession();

const session = start(); // a session that is still streaming is cancelled ('superseded')
try {
  const res = await fetch('/api/generate', { signal: session.signal }); // you own the transport
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!session.append(value)) break; // false once cancelled, superseded or unmounted
  }
  session.complete();
} catch (error) {
  session.fail(error); // no-op (returns false) if the session was already cancelled
}
```

`session.signal` aborts as soon as the session stops being active (complete, error, cancel, superseded, reset, unmount); pass it to `fetch` or your SDK so the request stops too.

| Method | Semantics |
|---|---|
| `start({ sessionId?, initialMarkdown? })` | New `push` session; returns a handle. Retrying means calling it again (new id). |
| `consume(iterable, { signal?, sessionId?, initialMarkdown? })` | New `iterable` session that reads the deltas. Aborting `signal` cancels it with reason `'aborted'`. |
| `handle.append(delta)` | Appends text. Empty deltas are accepted and do not notify. |
| `handle.complete()` / `handle.fail(error)` / `handle.cancel(reason?)` | Terminal transitions. Each callback fires **once**. Partial Markdown is kept on cancel and error. |
| `cancel(reason?)` | Cancels the active session. |
| `reset()` | Cancels (reason `'reset'`) and returns to `idle` with empty Markdown. |
| `dispose()` | Called on unmount: aborts silently, **without callbacks**. The controller stays reusable (React Strict Mode safe). |

A session is fed by exactly one source: `push` (`start`) or `iterable` (`consume`). The preview also takes exactly one source: `content` (+ `status`) **or** `session`; passing both is a type error. `createStreamingSession()` provides the same controller without React.

Cancelling or failing keeps the partial text visible. Nothing is written into an `Editor` automatically: handing the result to the editor is an explicit action of your app (e.g. render `<Editor content={state.markdown} />` once the session is `completed`, or after the user accepts a cancelled/failed result).

### `<StreamingContentPreview />`

| Prop | Type | Default | Description |
|---|---|---|---|
| `content` | `string` | — | Accumulated Markdown. Mutually exclusive with `session`. |
| `status` | `StreamingStatus` | `'idle'` | Reception status of `content`. |
| `session` | `StreamingSessionState` | — | State from `useStreamingSession()`. Mutually exclusive with `content`. |
| `plugins` | `{ code?, math?, mermaid?, cjk? }` | `undefined` | Streamdown plugins you import yourself; only these are loaded. |
| `theme` | `'light' \| 'dark' \| 'system'` | `'system'` | Same values as `EditorConfig.theme`. |
| `animated` | `boolean` | `true` | Animate newly received text (visual only). |
| `caret` | `boolean` | `false` | Show a caret while streaming. |
| `controls` | Streamdown `ControlsConfig` | Streamdown default | Copy/download controls for code, tables, diagrams and images. |
| `mermaid` | Streamdown `MermaidOptions` | `undefined` | `securityLevel` is always forced to `'strict'`. |
| `className` | `string` | `''` | Extra classes for the outer container. |

The container exposes `aria-busy` while streaming, plus `data-status` and `data-session-id`.

### Security defaults

- Raw HTML is **not rendered** (`skipHtml`), mirroring the editor's `html: false`; it stays in the source.
- Incomplete links and images render as inert placeholders until their URL is complete.
- Mermaid always runs with `securityLevel: 'strict'`.

### Preview ↔ TipTap compatibility

Exported as `STREAMING_COMPATIBILITY_MATRIX`. Content the editor cannot represent is never dropped silently: it stays in the canonical Markdown and is reported as a `TiptapIncompatibility` (`kind`, `handling`, source `range`, `message`). Conversions that may lose information require an explicit decision.

| Construct | Preview | Peer | In `Editor` |
|---|---|---|---|
| Paragraphs, headings H1–H4, bold/italic/strike/inline code, links, lists, task lists, blockquote, rule, tables, images | core | — | supported (when enabled in `features`) |
| Headings H5–H6 | core | — | text kept, level lost |
| Fenced code | `code` plugin | `@streamdown/code` | supported (Shiki code block) |
| Math blocks `$$…$$` | `math` plugin | `@streamdown/math` | supported with `mathPlugin` and the optional KaTeX peer |
| Inline math `$…$` | `math` plugin | `@streamdown/math` | supported with `mathPlugin` and the optional KaTeX peer |
| Mermaid | `mermaid` plugin | `@streamdown/mermaid` | kept as a `mermaid` code block |
| SMILES structures | no built-in Streamdown renderer | — | rendered in TipTap with `chemistryPlugin`; streaming preview keeps the fence as source/code |
| CJK-adjacent emphasis | `cjk` plugin | `@streamdown/cjk` | markers may stay literal |
| Figure/table directives | core | — | requires `figuresPlugin`, one body, and a final `caption:` paragraph; image/table bodies need their core features, Mermaid/SMILES bodies need their own `figureBody` plugin |
| Callout/theorem/lemma/proof directives | core | — | requires `calloutsPlugin`; missing support is reported with a source range, and preserve mode retains the directive |
| Cross-reference labels and calls | core | — | requires `crossReferencesPlugin`; sections are built in, while equation and figure/table targets require `mathPlugin` and `figuresPlugin` |
| Footnotes | core | — | supported with the opt-in `footnotesPlugin` |
| Raw HTML | not rendered | — | kept as text |

### Supported versions and verified limitations

| Area | Status |
|---|---|
| Streamdown | `^2.8.0` (verified with 2.8.1), Apache-2.0. Plugins: `@streamdown/code` 2.x and `@streamdown/math` / `mermaid` / `cjk` 1.x, all Apache-2.0. |
| React | 18 and 19 (verified with 18.3 and 19.3). |
| Module format | **ESM only.** Streamdown and its plugins only publish ESM, so there is no CommonJS build of this entry. CommonJS code can load it through a bundler or Node's `require(esm)` (Node ≥ 22.12). |
| SSR / RSC | The entry is marked `"use client"`. Server rendering works; on React 18 Streamdown logs harmless `useLayoutEffect` warnings (not on React 19). |
| TypeScript | Declarations verified with `bundler`, `node16`, `nodenext` and `node10` resolution. The plugin typings need `lib: ["esnext"]` (Shiki) or `skipLibCheck: true`. |
| Visual repair | Repairs come from Streamdown (`remend`). Example: in `**bold [link](https://exa` the incomplete link becomes a placeholder, but the `**` stays literal until more text arrives. |

## Local registry (Verdaccio)

To try an unpublished build in another app without pushing to the public npm registry, run a local Verdaccio instance (proxying everything else from npmjs) and publish from this repo:

```bash
pnpm registry:start
```

In a second terminal, from the library root:

```bash
pnpm publish:local
```

`publish:local` runs `pnpm build` before publishing (`--ignore-scripts` skips `prepack`). If that version is already on the local registry, the script unpublishes it first so you can republish the same semver during development.

Install in another project:

```bash
pnpm add @caeher/react-tiptap-editor@1.9.0 --registry http://127.0.0.1:4873
```

Peer dependencies resolve through Verdaccio's npmjs proxy. Omit `--registry` to use the package published on [npm](https://www.npmjs.com/package/@caeher/react-tiptap-editor) (latest there is 1.6.2 at time of writing).

The repo includes [`.npmrc`](.npmrc) with a host-only dummy auth token for `127.0.0.1:4873` (npm refuses to publish without one even when Verdaccio allows anonymous publish). It does not change the default registry used by `pnpm install` in this project.

## Publication and versions

The package is published on npm as **@caeher/react-tiptap-editor** (public scope). The `dist/` folder is not versioned in git: it is generated in `prepack` when you run `pnpm publish` or `pnpm pack`.

Enable commit-message validation locally (optional but recommended):

```bash
git config core.hooksPath .githooks
git config commit.template .gitmessage
```

### First-time setup (per machine and npm account)

1. Create an [npmjs.com](https://www.npmjs.com/) account with **2FA** in *Authorization and publishing* mode (`npm profile get` should show `two-factor auth: auth-and-writes`).
2. Sign in: `npm login` or `npm login --auth-type=web`.
3. Confirm publish permission on the **@caeher** scope.
4. Dry-run the tarball: `pnpm run pack:check`.
5. Publish with a 2FA OTP when publishing locally: `pnpm run publish:npm -- --otp=123456`.

### CI (GitHub Actions)

[`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) builds and deploys the documentation site to GitHub Pages on every push to `main` (and via `workflow_dispatch`). npm publication is not automated in CI at the moment.

### Each release

1. Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, etc.; see [.gitmessage](.gitmessage)).
2. Bump version and update `CHANGELOG.md`:
   - `pnpm run release:patch` | `release:minor` | `release:major`
   - or `pnpm run release` (bump from commits since the last tag).
3. Push with tags: `git push --follow-tags origin main` (adjust branch if needed).
4. Publish to npm locally: `pnpm run publish:npm -- --otp=<2fa-code>` (`prepack` runs build, tests, and typecheck). Optionally create a **GitHub Release** from the new tag for release notes; docs deploy from `main` separately.

## Contributing

We welcome contributions to `@caeher/react-tiptap-editor`! Follow these steps to set up the project locally:

1. **Fork the repository**
   Go to the [repository page](https://github.com/caeher/react-tiptap-editor) and click the "Fork" button.

2. **Clone your fork**
   ```bash
   git clone https://github.com/YOUR_USERNAME/react-tiptap-editor.git
   cd react-tiptap-editor
   ```

3. **Install dependencies**
   ```bash
   pnpm install
   ```

4. **Make your changes**
   - The editor components are located in `src/components/editor`.
   - Make sure your code follows the existing style.
   - Run `pnpm lint` to check for formatting or linting errors.

5. **Submit a Pull Request**
   - Commit with [Conventional Commits](https://www.conventionalcommits.org/) (see [.gitmessage](.gitmessage)).
   - Push to your fork and submit a PR to the `main` branch of the original repository.

Streaming preview updates are coalesced every `updateInterval` milliseconds (default 32,
minimum 16); terminal states flush the original Markdown immediately. Parent renders
remain controlled by the caller. Timers are removed on unmount.
`autoScroll` defaults to false; when enabled, give the preview a bounded height.
Scrolling away from the bottom suspends following until the reader returns.
The generation indicator is visual only; `aria-busy` exposes reception without
announcing every delta. Reduced-motion preferences disable transitions and animations.

Preview URL policy allows absolute HTTP/HTTPS/mailto links and HTTPS images only.
Relative URLs, unfinished targets and all other protocols are inactive. Raw HTML
is skipped. Plugins are trusted application code, passed explicitly through `plugins`;
no plugin package is imported by this entry. Mermaid uses strict security. A failed
rendering block falls back to its original Markdown, preserving adjacent blocks.
Import `streamdown/styles.css` and the streaming stylesheet; math additionally needs
`katex/dist/katex.min.css`. Code requires `@streamdown/code` (Shiki), diagrams
`@streamdown/mermaid`, math `@streamdown/math`, and CJK `@streamdown/cjk`.
Code copy/download controls are provided by Streamdown through `controls`.

### Accepting a generation into a controlled editor

```tsx
const [document, setDocument] = useState(originalMarkdown);
const { state, start, cancel } = useStreamingSession();
const handoff = useStreamingHandoff({ session: state, onAccept: setDocument });

return <>
  <StreamingContentPreview session={state} />
  <button disabled={!handoff.pending} onClick={() => handoff.accept()}>Accept</button>
  {handoff.incompatibilities.length > 0 && <button onClick={() => handoff.accept(true)}>
    Accept conversion after reviewing source
  </button>}
  <button onClick={handoff.discard}>Discard result</button>
  <Editor content={document} onChange={setDocument} />
</>;
```

Import `useStreamingHandoff` from the streaming entry. The document remains unchanged
on cancellation/error; partial Markdown remains in `handoff.source`. Acceptance is
idempotent per session within the mounted hook, including Strict Mode effect replay.
`autoAccept` is opt-in and only accepts completed results without diagnostics.
Keep the hook mounted across retries. The consumer owns network cancellation and
should pass the session handle's signal to its transport. The built-in inspector is
conservative (it may flag syntax inside code); supply `inspect` for the actual editor
schema and disabled features. Keep `source` separately when accepting a conversion.
No TipTap extensions or editor dependencies are imported by the handoff hook.

`StreamingEditorFlow` composes preview, review controls and a persistent controlled
editor without importing TipTap into the streaming bundle:

```tsx
<StreamingEditorFlow session={state} onAccept={setDocument}
  inspect={source => inspectStreamingMarkdown(source, ['table'])}
  review={result => <>
    <button disabled={!result.pending} onClick={() => result.accept()}>Accept</button>
    {result.incompatibilities.length > 0 && <button onClick={() => result.accept(true)}>
      Confirm conversion after reviewing original source
    </button>}
    <button onClick={result.discard}>Discard</button>
  </>}>
  <Editor content={document} onChange={setDocument} />
</StreamingEditorFlow>
```

Pass disabled schema features to `inspectStreamingMarkdown` (second argument).
Acceptance replaces the controlled document; it does not insert into an existing
selection. Persist canonical source separately for audit/recovery across reset.
Run controller tests with `node --experimental-strip-types --test tests/streaming-session.test.mjs`.

Streaming regression tests: `pnpm exec vitest run` (jsdom, real Streamdown renderer).
They cover Suspense-compatible SSR/hydration, a burst of 100 controlled updates,
terminal flush, timer cleanup, Strict Mode acceptance and a deliberately failing
math plugin. Use React streaming SSR (`renderToReadableStream` or
`renderToPipeableStream`); `renderToString` cannot resolve Streamdown Suspense.
The burst test measures visual DOM mutations, rather than parent React renders:
controlled parents still render when their own state changes, while Streamdown
receives coalesced content. It asserts fewer than 100 visual mutations.
## Insert streaming output at a selection

The optional streaming entry exports `createStreamingInsertion`. Obtain the live
TipTap instance through `<Editor onEditorReady={setEditor} />`, create the
integration once per editor, and dispose it when its owner unmounts:

```tsx
const session = createStreamingSession();
const insertion = createStreamingInsertion({ editor, session, autoAccept: false });
const handle = session.start();
insertion.capture(handle.sessionId); // immediately, before appending deltas
handle.append('**Generated text**');
handle.complete();
insertion.accept();
// cleanup: insertion.dispose(); session.dispose();
```

Subscribe to the controller (or use `useSyncExternalStore`) and pass its snapshot
to `StreamingContentPreview`; its existing update batching keeps partial Markdown
outside the persistent document. An empty selection inserts at the captured
cursor; a nonempty selection replaces its mapped range. Generation never focuses
the editor. Acceptance places the cursor after the inserted result without
forcing focus, emits the normal editor update, and creates one isolated undo step.

Local edits outside the target are preserved. If an edit intersects the target,
`insertion.getState().conflict` becomes true and automatic acceptance stops.
Ask the user to select a new destination, then explicitly call
`insertion.accept({ useCurrentSelection: true })`. This uses the current selection
instead of overwriting the conflicted range. Compatibility warnings block
acceptance unless `confirmLoss: true` is explicitly supplied. Pass `inspect` to
include disabled-feature diagnostics for your editor configuration.

Only completed, current sessions can be accepted. Cancel/error, discard, disposal,
and editor destruction leave the document untouched. Read-only editors reject
capture and acceptance. `autoAccept: true` opts into acceptance on completion;
conflicts and compatibility warnings still require manual review.

