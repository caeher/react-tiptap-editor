/* eslint-disable react-refresh/only-export-components -- this module is the registry of documentation page components. */
import * as React from "react"
import { Link } from "react-router"
import { Badge, Button } from "@caeher/ui"
import changelog from "../../../CHANGELOG.md?raw"
import pkg from "../../../package.json"
import { ComponentPreview } from "../components/ComponentPreview"
import { CodeBlock } from "../components/CodeBlock"
import { DocSection } from "../components/DocSection"
import { EditorPreviewPair } from "../components/demos/EditorPreviewPair"
import { StreamingPreviewDemo } from "../components/demos/StreamingPreviewDemo"
import { Markdown } from "../components/Markdown"
import { PackageManagerCommand } from "../components/PackageManagerCommand"
import { PropsTable } from "../components/PropsTable"
import {
  STREAMING_COMPATIBILITY_MATRIX,
  type StreamingCompatibilityEntry,
} from "@caeher/react-tiptap-editor/streaming"
import { PLUGIN_CAPABILITY_MATRIX } from "@caeher/react-tiptap-editor"

const installSnippet = `npm i @caeher/react-tiptap-editor`

const styleSnippet = `import "./editor.css"`

const tailwindSnippet = `@import "tailwindcss";
@import "./editor.css";
@plugin "@tailwindcss/typography";
@source "../node_modules/@caeher/react-tiptap-editor/dist/**";`

const quickStartCode = `import { useState } from "react"
import { Editor } from "@caeher/react-tiptap-editor"
import "./editor.css"

export function NoteEditor() {
  const [content, setContent] = useState("# Hello\\nStart typing…")
  return (
    <Editor
      content={content}
      onChange={setContent}
      placeholder="Write something amazing…"
    />
  )
}`

const editorProps = [
  { name: "content", type: "string", default: "''", description: "Controlled markdown source." },
  { name: "onChange", type: "(markdown: string) => void", description: "Called when markdown changes." },
  { name: "placeholder", type: "string", description: "Empty editor placeholder." },
  { name: "editable", type: "boolean", default: "true", description: "Read-only when false." },
  { name: "className", type: "string", default: "''", description: "Extra classes on the container." },
  { name: "config", type: "Partial<EditorConfig>", default: "{}", description: "Features, image, theme, and headless styling." },
  { name: "plugins", type: "readonly EditorPlugin[]", default: "[]", description: "Opt-in schema, Markdown codecs, toolbar, slash, targets, and setup." },
  { name: "unknownPluginSyntax", type: "'legacy' | 'preserve' | 'error'", default: "'legacy'", description: "How known syntax is handled when its codec is missing." },
  { name: "toolbarExtra", type: "ReactNode", description: "Nodes rendered in the toolbar." },
  { name: "onEditorReady", type: "(editor) => void", description: "Live TipTap instance for integrations." },
]

const previewProps = [
  { name: "content", type: "string", default: "''", description: "Markdown to render." },
  { name: "className", type: "string", default: "''", description: "Wrapper classes." },
  { name: "config", type: "Partial<EditorConfig>", default: "{}", description: "Same as Editor; slash commands stay off." },
  { name: "plugins", type: "readonly EditorPlugin[]", default: "[]", description: "Same schema/codecs as Editor; plugin UI and setup are skipped." },
  { name: "unknownPluginSyntax", type: "'legacy' | 'preserve' | 'error'", default: "'legacy'", description: "How known syntax is handled when its codec is missing." },
]

function Introduction() {
  return (
    <>
      <DocSection title="What it is">
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          <code className="font-mono">@caeher/react-tiptap-editor</code> is a Tailwind-styled React rich text editor
          built on TipTap. The public contract is <strong>markdown strings</strong>: you pass <code>content</code> and
          receive updated markdown from <code>onChange</code>.
        </p>
        <ul className="grid max-w-2xl list-disc gap-2 pl-5 text-sm leading-relaxed text-muted-foreground">
          <li>Toolbar, bubble menu, slash commands, tables, images, and links</li>
          <li>Shiki-powered fenced code blocks</li>
          <li>
            <code>ContentEditorPreview</code> for read-only rendering with the same extension stack
          </li>
          <li>
            Optional <code>/streaming</code> entry for LLM-style progressive markdown (Streamdown)
          </li>
        </ul>
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant="mono">v{pkg.version}</Badge>
          <Badge variant="outline">React 18 / 19</Badge>
          <Badge variant="outline">Tailwind CSS v4</Badge>
        </div>
      </DocSection>
      <DocSection title="Features">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Tiptap, syntax highlighting, and streaming dependencies are installed automatically. Your app supplies React. Import the published CSS
          export so typography and editor chrome stay in sync with the package.
        </p>
      </DocSection>
      <DocSection title="When to use it">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Use this package when you want a production-oriented markdown editor with minimal wiring: controlled state,
          sensible defaults, and optional streaming preview for AI features. Extend with{" "}
          <code>createEditorExtensions</code>, exported toolbar pieces, or custom slash items when you need a bespoke
          shell.
        </p>
      </DocSection>
      <DocSection title="Next steps">
        <div className="flex flex-wrap gap-3">
          <Button asChild size="sm">
            <Link to="/docs/installation">Installation</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/docs/quick-start">Quick start</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/docs/streaming-overview">Streaming</Link>
          </Button>
        </div>
      </DocSection>
    </>
  )
}

function Installation() {
  return (
    <>
      <DocSection title="Peer dependencies">
        <ul className="grid max-w-2xl list-disc gap-2 pl-5 text-sm text-muted-foreground">
          <li>React 18 or 19</li>
          <li>TipTap and its extensions are installed automatically</li>
          <li>
            Included for code blocks: <code>shiki</code>, <code>tiptap-extension-code-block-shiki</code>,{" "}
            <code>tiptap-markdown</code>
          </li>
          <li>
            <code>@tailwindcss/typography</code> for <code>prose</code> classes
          </li>
          <li>
            Optional for scientific equations: <code>katex</code> (install only when using <code>mathPlugin</code>)
          </li>
        </ul>
      </DocSection>
      <DocSection title="Install">
        <PackageManagerCommand command={installSnippet} />
      </DocSection>
      <DocSection title="Tailwind CSS 4">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Provide your application stylesheet. The demos share examples/styles/editor.css. Scan dist only when using the optional built-in Tailwind classes:
        </p>
        <CodeBlock lang="css">{tailwindSnippet}</CodeBlock>
      </DocSection>
      <DocSection title="Streaming (optional)">
        <p className="max-w-2xl text-sm text-muted-foreground">
          <code>streamdown</code> and all four <code>@streamdown/*</code> plugins are included. Import{" "}
          <code>@caeher/react-tiptap-editor/streaming/style</code> and <code>streamdown/styles.css</code>. See the
          streaming guides for details.
        </p>
      </DocSection>
    </>
  )
}

function QuickStart() {
  return (
    <>
      <DocSection title="Import styles">
        <p>Own the editor styles in your app. Set <code>config={JSON.stringify({ unstyled: true })}</code> to remove built-in utility classes and style semantic hooks such as te-editor, te-preview and te-toolbar-button using data-active and aria-pressed states.</p>
        <CodeBlock>{styleSnippet}</CodeBlock>
      </DocSection>
      <DocSection title="Controlled editor">
        <CodeBlock lang="tsx">{quickStartCode}</CodeBlock>
        <div className="mt-6">
          <ComponentPreview code={quickStartCode} align="start" minHeight={320}>
            <EditorPreviewPair showPreview={false} minHeight="min-h-[320px]" />
          </ComponentPreview>
        </div>
      </DocSection>
    </>
  )
}

function EditorPage() {
  return (
    <>
      <DocSection title="Live example">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Try the toolbar, bubble menu, and type <code>/</code> for slash commands. Output stays markdown.
        </p>
        <ComponentPreview code={"<EditorPreviewPair />"} align="start" minHeight={360}>
          <EditorPreviewPair />
        </ComponentPreview>
      </DocSection>
      <DocSection title="Props">
        <PropsTable props={editorProps} />
      </DocSection>
    </>
  )
}

function PreviewPage() {
  return (
    <>
      <DocSection title="Live example">
        <p className="max-w-2xl text-sm text-muted-foreground">
          The preview uses the same extensions as the editor but disables editing affordances.
        </p>
        <ComponentPreview code={"<ContentEditorPreview content={markdown} />"} align="start" minHeight={280}>
          <EditorPreviewPair showPreview={false} minHeight="min-h-[280px]" />
        </ComponentPreview>
      </DocSection>
      <DocSection title="Theme note">
        <p className="max-w-2xl text-sm text-muted-foreground">
          <code>light</code>, <code>dark</code>, and <code>system</code> update Shiki dual-theme CSS without recreating the editor instance.
        </p>
      </DocSection>
      <DocSection title="Props">
        <PropsTable props={previewProps} />
      </DocSection>
    </>
  )
}

function PluginsPage() {
  const example = `const plugins = useMemo(() => [myPlugin], [])

<Editor plugins={plugins} unknownPluginSyntax="preserve" />
<ContentEditorPreview plugins={plugins} unknownPluginSyntax="preserve" />

const extensions = createEditorExtensions({ plugins, config })`
  return (
    <>
      <DocSection title="Versioned contract">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Import <code>EditorPlugin</code> and <code>createEditorExtensions</code> from the root. A plugin can register
          TipTap schema, synchronous Markdown codecs, slash items, toolbar items, target providers, styles, and
          per-editor setup/cleanup. Plugins are trusted code supplied by the application.
        </p>
        <CodeBlock lang="tsx">{example}</CodeBlock>
      </DocSection>
      <DocSection title="Capability matrix">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th className="py-2 pr-3">Plugin</th>
                <th className="py-2 pr-3">Syntax</th>
                <th className="py-2 pr-3">Infrastructure contract</th>
                <th className="py-2">Renderer</th>
              </tr>
            </thead>
            <tbody>
              {PLUGIN_CAPABILITY_MATRIX.map((entry) => (
                <tr key={entry.id} className="border-b border-border align-top">
                  <td className="py-2 pr-3"><code>{entry.entrypoint}</code></td>
                  <td className="py-2 pr-3">{entry.syntax}</td>
                  <td className="py-2 pr-3">{entry.infrastructure.join(", ")}</td>
                  <td className="py-2">{entry.renderer}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 max-w-2xl text-xs text-muted-foreground">
          Math, chemistry, diagrams, and citations have opt-in renderers. Footnotes provide editable endnotes without an external renderer;
          figures/tables provide editable wrappers and derived numbering; cross-references resolve stable labels from the enabled providers. The TOC derives navigation from document headings without a renderer dependency.
        </p>
      </DocSection>
      <DocSection title="Source preservation and remounts">
        <p className="max-w-2xl text-sm text-muted-foreground">
          <code>legacy</code> keeps current parsing, <code>preserve</code> stores recognized unsupported constructs as
          accessible source, and <code>error</code> blocks a replacement before it changes the document. Use
          <code> inspectPluginMarkdown</code> for ranges and required plugin IDs. Plugin/schema changes need a saved
          Markdown remount with a new <code>key</code>; an equivalent array with the same memoized plugin instances
          keeps editor history. Preview uses the same codecs and skips plugin UI/setup.
        </p>
        <CodeBlock lang="tsx">{`const plugins = useMemo(() => [myPlugin], [])
<Editor key={documentSchemaVersion} plugins={plugins} onEditorReady={setEditor} />`}</CodeBlock>
      </DocSection>
      <DocSection title="Footnotes">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Import <code>footnotesPlugin</code> from <code>/plugins/footnotes</code> and its <code>/style</code> route.
          Calls keep stable ASCII IDs and receive a derived number from first appearance. A definition may contain
          multiple paragraphs and any block supported by the active editor schema; indent every continuation line by
          four spaces. Definitions serialize after the document in call order, with orphan definitions after them.
        </p>
        <CodeBlock lang="tsx">{`import { useMemo } from "react"
import { footnotesPlugin } from "@caeher/react-tiptap-editor/plugins/footnotes"
import "@caeher/react-tiptap-editor/plugins/footnotes/style"

const plugins = useMemo(() => [footnotesPlugin()], [])
<Editor content={markdown} onChange={setMarkdown} plugins={plugins} />
<ContentEditorPreview content={markdown} plugins={plugins} />`}</CodeBlock>
        <CodeBlock>{`A result[^method] and a repeat[^method].

[^method]: First paragraph.

    A second paragraph with **formatting**.

    - One condition
    - Another condition`}</CodeBlock>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Use the toolbar action or <code>/footnote</code> to add a call and definition in one undo step. Edit note
          blocks directly; call and backlink anchors support keyboard navigation and do not change Markdown. Missing
          definitions stay pending, orphan definitions stay editable, and removing a call does not remove its note.
          Duplicate or invalid IDs and nested calls remain visible as source with a diagnostic. Nested notes, manual
          numbering, and automatic orphan cleanup are outside this version. With no plugin, use
          <code> unknownPluginSyntax="preserve"</code> to retain the source; streaming handoff diagnostics flag notes
          when the receiving editor has no footnote schema.
        </p>
      </DocSection>
      <DocSection title="Mermaid diagrams">
        <p className="max-w-3xl text-sm text-muted-foreground">
          Install the optional <code>mermaid</code> and <code>dompurify</code> peers, then import <code>diagramsPlugin</code>
          from <code>/plugins/diagrams</code> and <code>/plugins/diagrams/style</code>. The main package entry does not load
          either renderer. Mermaid 12.4.1 requires Node 22.12 or newer, an ES2024-capable browser, and Safari 17.4 or newer.
        </p>
        <CodeBlock lang="tsx">{`import { useMemo, useState } from "react"
import { Editor, ContentEditorPreview } from "@caeher/react-tiptap-editor"
import { diagramsPlugin } from "@caeher/react-tiptap-editor/plugins/diagrams"
import "@caeher/react-tiptap-editor/plugins/diagrams/style"

function MermaidNotes() {
  const [markdown, setMarkdown] = useState(\`\`\`mermaid
flowchart LR
  Collect --> Review
\`\`\`)
  const plugins = useMemo(() => [diagramsPlugin()], [])
  return <>
    <Editor content={markdown} plugins={plugins} onChange={setMarkdown} />
    <ContentEditorPreview content={markdown} plugins={plugins} />
  </>
}`}</CodeBlock>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Mermaid is used because it renders the same text-fence syntax as the saved Markdown and supports the four required
          diagram families. Viz.js/Graphviz is suited to DOT graphs but does not provide the same sequence, state, and ER
          vocabulary. PlantUML has broad UML notation but often adds a Java/Graphviz runtime to local workflows.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead><tr className="border-b text-muted-foreground"><th className="py-2 pr-3">Engine</th><th className="py-2 pr-3">Fit</th><th className="py-2">Tradeoff</th></tr></thead>
            <tbody>
              <tr className="border-b align-top"><td className="py-2 pr-3">Mermaid</td><td className="py-2 pr-3">Markdown fences, flowchart, sequence, state, ER, local SVG</td><td className="py-2">Large optional runtime; v12.4.1 target is Node 22.12+, ES2024, Safari 17.4+</td></tr>
              <tr className="border-b align-top"><td className="py-2 pr-3">Viz.js / Graphviz</td><td className="py-2 pr-3">DOT graphs with several layout engines</td><td className="py-2">Different grammar; lacks the same semantic diagram range</td></tr>
              <tr className="border-b align-top"><td className="py-2 pr-3">PlantUML</td><td className="py-2 pr-3">Broad UML notation</td><td className="py-2">Local use may require Java and Graphviz</td></tr>
            </tbody>
          </table>
        </div>
        <p className="max-w-3xl text-sm text-muted-foreground">
          The editor supports <code>flowchart</code>/<code>graph</code>, <code>sequenceDiagram</code>,
          <code> stateDiagram</code>/<code>stateDiagram-v2</code>, and <code>erDiagram</code>. The Source and Preview tabs
          work with keyboard focus. Save commits one undoable Markdown change; Cancel and Escape discard the draft. Invalid
          or unsupported source stays editable, and the preview reports its local error without replacing the saved text.
          Read-only previews keep the source available and hide save controls.
        </p>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Rendering is debounced by 250 ms and limited to 20,000 characters and 500 edge tokens by default; both limits can
          be lowered per plugin. Mermaid runs with strict security, no automatic DOM scan, and HTML labels disabled. The
          source cannot set Mermaid directives or frontmatter configuration; links/actions are disabled. DOMPurify removes
          active SVG content, and the plugin removes external resources and rewrites SVG IDs per render. A render failure
          never changes the Markdown source.
        </p>
      </DocSection>
      <DocSection title="Scientific figures and tables">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Import <code>figuresPlugin</code> from <code>/plugins/figures</code> and its <code>/style</code> route. A figure
          uses an existing image or a block from a plugin that declares the <code>figureBody</code> capability; a table
          wrapper contains the existing TableKit table. The image <code>alt</code> describes the visual content, while
          the editable caption explains its context. The table receives an accessible description pointing to its caption.
        </p>
        <CodeBlock lang="tsx">{`import { useMemo } from "react"
import { figuresPlugin } from "@caeher/react-tiptap-editor/plugins/figures"
import "@caeher/react-tiptap-editor/plugins/figures/style"

const plugins = useMemo(() => [figuresPlugin({
  labels: { figure: "Figure", table: "Table" },
})], [])
<Editor content={markdown} onChange={setMarkdown} plugins={plugins} unknownPluginSyntax="preserve" />
<ContentEditorPreview content={markdown} plugins={plugins} unknownPluginSyntax="preserve" />`}</CodeBlock>
        <CodeBlock>{`:::figure {#fig:micrograph}
![Cells seen at 40x](./images/cells.png)

caption: Micrograph of the sample, **scale 10 µm**.
:::

:::table {#tbl:results}
| Group | Mean |
| --- | --- |
| A | 3.2 |

caption: Means of three replicates.
:::`}</CodeBlock>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Labels use stable ASCII IDs with the matching <code>fig:</code> or <code>tbl:</code> prefix. Figure and table
          numbers are derived independently from document order and never saved in Markdown; moving or deleting a wrapper
          recalculates them without a numbering transaction. The toolbar can add a caption around a selected image/table
          and remove it while preserving the body. Ordinary images and GFM tables remain unwrapped and unnumbered. With
          core image/table features disabled, imported body source stays visible and the caption remains editable. Missing
          diagram/chemistry bodies stay opaque in preserve mode; captions can still contain inline math or citations when
          those plugins are installed. Duplicate labels remain unchanged and produce an ambiguity diagnostic.
        </p>
      </DocSection>
      <DocSection title="Callouts, theorems, and proofs">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Import <code>calloutsPlugin</code> from <code>/plugins/callouts</code> with its <code>/style</code> route. The
          plugin adds editable <code>note</code>, <code>warning</code>, <code>definition</code>, <code>theorem</code>,
          <code>lemma</code>, and <code>proof</code> blocks; core blockquotes keep their existing behavior.
        </p>
        <CodeBlock lang="tsx">{`import { useMemo } from "react"
import { calloutsPlugin } from "@caeher/react-tiptap-editor/plugins/callouts"
import "@caeher/react-tiptap-editor/plugins/callouts/style"

const plugins = useMemo(() => [calloutsPlugin({ maxDepth: 8 })], [])
<Editor content={markdown} onChange={setMarkdown} plugins={plugins} unknownPluginSyntax="preserve" />
<ContentEditorPreview content={markdown} plugins={plugins} unknownPluginSyntax="preserve" />`}</CodeBlock>
        <CodeBlock>{`:::callout note "Sampling note"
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
::::`}</CodeBlock>
        <p className="max-w-2xl text-sm text-muted-foreground">
          A <code>callout</code> directive requires <code>note</code> or <code>warning</code>; the other four kinds use
          their own directive name. An optional title is a JSON string, so quotes and backslashes are escaped with JSON
          rules. Directives balance by exact colon count; nested openings must be shorter than the outer delimiter, and
          fenced code does not affect matching. The default nesting limit is 8 and can be set with <code>maxDepth</code>.
          Incomplete, over-deep, unknown-kind, and invalid-attribute source stays visible in an opaque block with a
          diagnostic. Theorem and lemma share document-order numbering in editor and preview; the number is never
          serialized. Labels <code>{'{#thm:id}'}</code> are accepted only on theorem/lemma blocks and publish targets
          for <code>crossReferencesPlugin</code>; with that plugin, use <code>[@thm:id]</code>.
        </p>
        <p className="max-w-2xl text-sm text-muted-foreground">
          The toolbar converts a selected block or changes the selected callout kind, edits its title, and unwraps it
          without dropping child blocks. Slash commands insert all six kinds. Notes and warnings use semantic
          <code>aside</code> elements with visible text labels, never <code>role="alert"</code>. The renderer respects
          application theme variables and <code>unstyled</code>; preview hides editing controls. Inner content uses
          the active schema, so installed math, citations, footnotes, lists, tables, and code plugins keep their nodes.
        </p>
      </DocSection>
      <DocSection title="Cross-references">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Import <code>crossReferencesPlugin</code> from <code>/plugins/cross-references</code> and its <code>/style</code> route,
          then pass the same memoized plugin list to the editor and preview. Section targets are provided by the heading schema;
          equation targets need <code>mathPlugin</code>, and figure/table targets need <code>figuresPlugin</code>.
        </p>
        <CodeBlock lang="tsx">{`import { useMemo } from "react"
import { crossReferencesPlugin } from "@caeher/react-tiptap-editor/plugins/cross-references"
import { mathPlugin } from "@caeher/react-tiptap-editor/plugins/math"
import { figuresPlugin } from "@caeher/react-tiptap-editor/plugins/figures"
import "@caeher/react-tiptap-editor/plugins/cross-references/style"

const plugins = useMemo(() => [
  crossReferencesPlugin(), mathPlugin(), figuresPlugin(),
], [])
<Editor content={markdown} onChange={setMarkdown} plugins={plugins} unknownPluginSyntax="preserve" />
<ContentEditorPreview content={markdown} plugins={plugins} unknownPluginSyntax="preserve" />`}</CodeBlock>
        <CodeBlock>{`## Methods {#sec:methods}

Compare [@eq:energy], [@fig:micrograph], and [@tbl:results].

$$ {#eq:energy}
E=mc^2
$$

:::figure {#fig:micrograph}
![Cells](./images/cells.png)

caption: Cells in the sample.
:::

:::table {#tbl:results}
| Group | Mean |
| --- | --- |
| A | 3.2 |

caption: Means of three replicates.
:::`}</CodeBlock>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th scope="col" className="py-2 pr-3">Target</th>
                <th scope="col" className="py-2 pr-3">Label</th>
                <th scope="col" className="py-2 pr-3">Provider</th>
                <th scope="col" className="py-2">Derived number</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-border align-top"><th scope="row" className="py-2 pr-3">Section</th><td className="py-2 pr-3"><code>{'{#sec:id}'}</code></td><td className="py-2 pr-3"><code>crossReferencesPlugin</code></td><td className="py-2">Hierarchical H1–H4 order</td></tr>
              <tr className="border-b border-border align-top"><th scope="row" className="py-2 pr-3">Equation</th><td className="py-2 pr-3"><code>{'{#eq:id}'}</code></td><td className="py-2 pr-3"><code>mathPlugin</code></td><td className="py-2">Labeled display equation order</td></tr>
              <tr className="border-b border-border align-top"><th scope="row" className="py-2 pr-3">Figure</th><td className="py-2 pr-3"><code>{'{#fig:id}'}</code></td><td className="py-2 pr-3"><code>figuresPlugin</code></td><td className="py-2">Independent figure order</td></tr>
              <tr className="border-b border-border align-top"><th scope="row" className="py-2 pr-3">Table</th><td className="py-2 pr-3"><code>{'{#tbl:id}'}</code></td><td className="py-2 pr-3"><code>figuresPlugin</code></td><td className="py-2">Independent table order</td></tr>
              <tr className="align-top"><th scope="row" className="py-2 pr-3">Theorem</th><td className="py-2 pr-3"><code>{'{#thm:id}'}</code></td><td className="py-2 pr-3"><code>calloutsPlugin</code></td><td className="py-2">Future target provider</td></tr>
            </tbody>
          </table>
        </div>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Labels are stable ASCII IDs: <code>{'{#sec:id}'}</code> at the end of an H1–H4 heading,
          <code> {'{#eq:id}'}</code> on a display equation, and <code>{'{#fig:id}'}</code> / <code>{'{#tbl:id}'}</code> on
          their figure/table directives. Numbers come from current document order and never enter Markdown. The v1 call syntax
          <code> [@kind:id]</code> stores <code>auto</code>; its displayed number or title can change when a target moves or is renamed.
          Missing targets remain as source and show a diagnostic. Imported duplicate IDs are ambiguous and never link to the
          first match; newly pasted collisions receive deterministic suffixes. Deleting a target leaves references intact,
          and undo restores resolution. Each editor instance uses its own DOM anchor namespace.
        </p>
        <p className="max-w-2xl text-sm text-muted-foreground">
          The <strong>Label selected section</strong> toolbar action assigns an ASCII slug to the selected unlabeled heading in
          one undoable edit. The toolbar and <code>/cross-reference</code> picker search by kind, title, or label. It supports
          keyboard navigation, Escape cancellation, and focus return; choosing a result inserts one undoable call. Cross-reference IDs require a
          namespace prefix, so bibliography calls such as <code>[@doe2024]</code> remain CSL citations handled by
          <code> citationsPlugin</code>, not by the cross-reference resolver. With missing providers, use
          <code> unknownPluginSyntax="preserve"</code> to retain labels/calls as source and inspect streaming handoff diagnostics.
        </p>
      </DocSection>
      <DocSection title="Document table of contents">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Import <code>tocPlugin</code> from <code>/plugins/toc</code> and its <code>/style</code> route, together with
          <code> crossReferencesPlugin</code> for the shared section index and labeled anchors. This inserts a TOC inside
          the user document; it is separate from the documentation site's page-navigation sidebar.
        </p>
        <CodeBlock lang="tsx">{`import { useMemo } from "react"
import { Editor, ContentEditorPreview } from "@caeher/react-tiptap-editor"
import { crossReferencesPlugin } from "@caeher/react-tiptap-editor/plugins/cross-references"
import { tocPlugin } from "@caeher/react-tiptap-editor/plugins/toc"
import "@caeher/react-tiptap-editor/plugins/cross-references/style"
import "@caeher/react-tiptap-editor/plugins/toc/style"

const plugins = useMemo(() => [crossReferencesPlugin(), tocPlugin()], [])
<Editor content={markdown} onChange={setMarkdown} plugins={plugins} />
<ContentEditorPreview content={markdown} plugins={plugins} />`}</CodeBlock>
        <CodeBlock>{`\`\`\`toc
{"minLevel":1,"maxLevel":2,"title":"Summary"}
\`\`\`

# Results {#sec:results}

\`\`\`toc
{"minLevel":2,"maxLevel":4,"title":"Details"}
\`\`\`

## Methods {#sec:methods}
### Sample collection
#### Preparation
## Findings`}</CodeBlock>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Each fence stores intent and options only: <code>minLevel</code> and <code>maxLevel</code> accept integers 1–4,
          and <code>title</code> accepts up to 200 characters. Invalid JSON, unknown keys, and invalid ranges stay visible
          with a diagnostic. The TOC derives links from non-empty headings, folds skipped heading levels into the list
          hierarchy, and omits empty titles. Explicit <code>{'{#sec:id}'}</code> labels use the cross-reference anchor;
          unlabeled headings get document-local anchors with deterministic suffixes for duplicate titles. Those unlabeled
          anchors are not promised to remain stable after a rename or reorder. If headings are disabled, the TOC explains
          why it is empty. Streaming handoff reports a missing <code>toc</code> plugin while preserving the fence source.
        </p>
      </DocSection>
      <DocSection title="Isolated imports and styles">
        <p className="max-w-2xl text-sm text-muted-foreground">
          The package publishes <code>/plugins/math</code>, <code>/chemistry</code>, <code>/diagrams</code>,
          <code>/citations</code>, <code>/footnotes</code>, <code>/figures</code>, <code>/cross-references</code>,
          <code>/toc</code>, and <code>/callouts</code>, each with a <code>/style</code> route. Import only the selected
          route and its CSS. The root editor entry does not import scientific engines; renderer helpers defer imports
          and retain source on load errors.
        </p>
        <CodeBlock lang="tsx">{`import { mathPlugin } from "@caeher/react-tiptap-editor/plugins/math"
import "@caeher/react-tiptap-editor/plugins/math/style"
import "katex/dist/katex.min.css"`}</CodeBlock>
      </DocSection>
      <DocSection title="Citations and bibliography">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Install the optional peers with <code>pnpm add @citation-js/core @citation-js/plugin-bibtex @citation-js/plugin-csl citeproc</code>,
          then import <code>citationsPlugin</code> from <code>/plugins/citations</code> and its <code>/style</code> route.
          Import BibTeX or CSL-JSON before constructing the editor. The Insert citation toolbar/slash command searches
          those local records; its accessible dialog supports ordered multi-item clusters, prefixes/suffixes, author
          suppression, and page or other locators. Save confirms one undoable Markdown change; Cancel leaves Markdown alone.
        </p>
        <CodeBlock lang="tsx">{`import { useMemo, useState } from "react"
import { Editor, ContentEditorPreview } from "@caeher/react-tiptap-editor"
import {
  citationsPlugin, createCitationLibraryStore, createCitationSettingsStore, importBibTeX,
} from "@caeher/react-tiptap-editor/plugins/citations"
import "@caeher/react-tiptap-editor/plugins/citations/style"

// Load this application-owned sidecar before rendering.
const snapshot = await importBibTeX(bibtexText)
function CitationSurfaces() {
  const [markdown, setMarkdown] = useState("A result [@doe2024].\\n\\n:::references\\n:::")
  const references = useMemo(() => createCitationLibraryStore(snapshot), [])
  const settings = useMemo(() => createCitationSettingsStore({ style: "apa", locale: "en-US" }), [])
  const plugins = useMemo(() => [citationsPlugin({ source: "external", references, settings })], [references, settings])
  return <><Editor content={markdown} onChange={setMarkdown} plugins={plugins} />
    <ContentEditorPreview content={markdown} plugins={plugins} /></>
}`}</CodeBlock>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Select a registered CSL style/locale ID or supply CSL XML as <code>style: {'{ id, template }'}</code> and
          <code> locale: {'{ id, definition }'}</code>. Style changes refresh editor and preview without changing saved
          citation Markdown or undo history. For a portable, self-contained file choose <code>source: "embedded"</code>
          and include exactly one <code>bibliography bibtex</code> or <code>bibliography csl-json</code> fence. External
          and embedded references cannot be combined. With external sources, transport the original BibTeX or CSL-JSON
          sidecar with the Markdown. <code>:::references</code> inserts the generated, cited-only bibliography; output
          is not persisted.
        </p>
        <CodeBlock>{`A result [@doe2024, p. 12; -@roe2023].
An unresolved key stays visible: [@missing2026].

\`\`\`bibliography bibtex
@article{doe2024, title={Method}, author={Doe, Jane}, year={2024}}
\`\`\`

:::references
:::`}</CodeBlock>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Version 1 accepts bracketed citation clusters, semicolon-separated items, <code>-@</code> author suppression,
          <code> p.</code>/<code> pp.</code> locators, and escaped JSON strings for prefixes and suffixes. Narrative
          citations, a complete CSL style catalogue, remote DOI/ISBN lookup, and footnote citation semantics are outside
          this plugin. It makes no network requests and displays reference fields as text, never executable HTML.
          Citation.js modules are MIT; citeproc-js 2.5.0 is by Michael McMillan with contributions from Frank Bennett and
          is licensed <code>CPAL-1.0 OR AGPL-1.0</code>. Check the selected license and retain attribution when distributing.
        </p>
      </DocSection>
      <DocSection title="KaTeX equations">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Install the optional <code>katex</code> peer with <code>pnpm add katex</code>. The factory lives at the
          isolated <code>/plugins/math</code> route; the root entry does not import KaTeX. Import both the plugin
          stylesheet and KaTeX stylesheet so its bundled fonts resolve in your app.
        </p>
        <CodeBlock lang="tsx">{`const plugins = useMemo(() => [mathPlugin({
  macros: { "\\\\RR": "\\\\mathbb{R}" },
})], [])

<Editor content={markdown} onChange={setMarkdown} plugins={plugins} />
<ContentEditorPreview content={markdown} plugins={plugins} />`}</CodeBlock>
        <DocSection title="Markdown syntax and source">
          <CodeBlock lang="tsx">{`Inline: $E=mc^2$ and $\\sigma_x$.

$$ {#eq:energy}
\\int_0^1 x^2\\,dx = \\frac{1}{3}
$$

Literal dollar: \\$5. Code stays code: \`$x_i$\`.`}</CodeBlock>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Inline delimiters require non-space content immediately after the opening dollar and before the closing
            dollar. A closing dollar followed by a digit is not math, so prices such as <code>$5</code> and <code>$10</code>
            remain text. Use <code>\\$</code> for a literal dollar. Fenced code and code spans are never parsed as math.
            Unclosed delimiters remain source. TeX is stored as an atomic node, so underscores and asterisks inside an
            equation cannot become Markdown marks. KaTeX supports a TeX subset; unsupported commands remain recoverable
            in the editor and report a render diagnostic.
          </p>
        </DocSection>
        <DocSection title="Renderer choice">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead><tr className="border-b text-muted-foreground"><th className="py-2 pr-3">Engine</th><th className="py-2 pr-3">Fit</th><th className="py-2">Tradeoff</th></tr></thead>
              <tbody>
                <tr className="border-b border-border align-top"><td className="py-2 pr-3">KaTeX (initial)</td><td className="py-2 pr-3">Synchronous render API, HTML + MathML, lazy browser loading</td><td className="py-2">Smaller integration surface; supports a TeX subset and needs explicit CSS/fonts.</td></tr>
                <tr className="border-b border-border align-top"><td className="py-2 pr-3">MathJax 4</td><td className="py-2 pr-3">TeX, MathML, AsciiMath, SVG/CHTML, expression exploration</td><td className="py-2">Broader interactive accessibility, with more asynchronous component and font setup.</td></tr>
              </tbody>
            </table>
          </div>
          <p className="max-w-2xl text-xs text-muted-foreground">This is an integration comparison, not a size or speed benchmark.</p>
        </DocSection>
        <DocSection title="Editing and accessibility">
          <ul className="grid max-w-2xl list-disc gap-2 pl-5 text-sm text-muted-foreground">
            <li>The edit dialog has a labelled LaTeX textarea, Cancel and Save buttons, Escape cancellation, and returns focus to the equation control. Enter adds a line; Ctrl/⌘+Enter saves one undo step.</li>
            <li>The visual KaTeX HTML is hidden from assistive technology while its MathML remains available. During load or render errors, the original source and a live diagnostic remain visible.</li>
            <li>The preview uses the same nodes and codec but has no edit controls. Its Copy LaTeX source button copies the stored TeX.</li>
            <li>Labels such as <code>{'{#eq:energy}'}</code> register equation targets for cross-reference plugins. Do not combine an equation label with a KaTeX <code>\\tag</code>.</li>
          </ul>
        </DocSection>
      </DocSection>
    </>
  )
}

function ConfigurationPage() {
  return (
    <>
      <DocSection title="Features">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Toggle blocks with <code>config.features</code>: text formatting, headings, lists, blockquote, code blocks,
          tables, images, links, horizontal rules, slash commands.
        </p>
        <CodeBlock lang="tsx">{`const config = {
  features: {
    table: false,
    slashCommand: true,
  },
  theme: "dark",
}`}</CodeBlock>
      </DocSection>
      <DocSection title="Theme">
        <p className="max-w-2xl text-sm text-muted-foreground">
          <code>theme</code> accepts <code>light</code>, <code>dark</code>, or <code>system</code> (default{" "}
          <code>system</code> in types; playground often sets explicit light/dark).
        </p>
      </DocSection>
    </>
  )
}

function ImagesPage() {
  return (
    <>
      <DocSection title="Modes">
        <ul className="grid max-w-2xl list-disc gap-2 pl-5 text-sm text-muted-foreground">
          <li>
            <code>url</code> — popover with URL input
          </li>
          <li>
            <code>upload</code> — file picker; provide <code>onUpload</code> returning <code>{"{ src }"}</code>
          </li>
          <li>
            <code>disabled</code> — hide image insertion
          </li>
        </ul>
        <CodeBlock lang="tsx">{`config={{
  image: {
    mode: "upload",
    onUpload: async (file) => ({ src: await uploadToCdn(file) }),
    maxFileSize: 5_242_880,
  },
}}`}</CodeBlock>
      </DocSection>
    </>
  )
}

function CodeBlocksPage() {
  return (
    <>
      <DocSection title="Shiki">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Fenced blocks with a language id render with Shiki. In the editor, each block can pick its own theme from the
          code-block toolbar; that theme is serialized into markdown when set.
        </p>
      </DocSection>
      <DocSection title="Disable code blocks">
        <CodeBlock lang="tsx">{`config={{ features: { codeBlock: false } }}`}</CodeBlock>
      </DocSection>
    </>
  )
}

function MarkdownPage() {
  return (
    <>
      <DocSection title="Supported constructs">
        <ul className="grid max-w-2xl list-disc gap-2 pl-5 text-sm text-muted-foreground">
          <li>Headings H1–H4, paragraphs, bold/italic/strike/underline, inline code</li>
          <li>Bullet, ordered, and task lists (tight lists)</li>
          <li>Links, images, blockquotes, horizontal rules</li>
          <li>GitHub-flavored tables (resizable in the editor)</li>
          <li>Fenced code with language id</li>
          <li>Scientific syntax is opt-in; use <code>unknownPluginSyntax="preserve"</code> to retain unsupported source.</li>
        </ul>
      </DocSection>
      <DocSection title="Chemistry structures and mhchem">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Install the optional <code>smiles-drawer</code> peer with <code>pnpm add smiles-drawer@^2.4.2</code>. Import
          <code> chemistryPlugin</code> from <code>/plugins/chemistry</code> and its <code>/style</code> route. SmilesDrawer
          is loaded only when a structure node renders; a missing peer leaves the SMILES source visible with a retry action.
          The tested npm tarball is 2.4.2, while the project site currently advertises 2.2.1; the API fixture targets npm 2.4.2.
        </p>
        <CodeBlock lang="tsx">{`const plugins = useMemo(() => [chemistryPlugin({
  structures: true,
  renderer: "svg", // molecules can also use "canvas"; reactions use SVG
})], [])

<Editor content={markdown} onChange={setMarkdown} plugins={plugins} />
<ContentEditorPreview content={markdown} plugins={plugins} />`}</CodeBlock>
        <CodeBlock>{`\`\`\`smiles
CCO
\`\`\`

\`\`\`smiles
CCO.O=O>>CC=O.O
\`\`\``}</CodeBlock>
        <p className="max-w-2xl text-sm text-muted-foreground">
          A molecule fence stores its exact SMILES source; dot-separated components, aromatic and Kekulé forms, ring closures,
          isotopes, charges, and stereochemistry are covered by parser fixtures. Reaction detection accepts the
          <code> reactants&gt;reagents&gt;products</code> and <code>reactants&gt;&gt;products</code> separators. A malformed
          source reports an error on its own node without changing neighboring content. Canvas is available for molecules;
          reaction/canvas requests fall back to SVG. Canvas includes an accessible label and a readable, copyable source.
          The default input limit is 20,000 characters and <code>maxInputLength</code> changes it. SMILES drawings show
          connectivity only; they do not validate chemistry, balance reactions, or infer a mechanism. Figure labels and
          explanatory captions belong to <code>figuresPlugin</code>'s wrapper.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-xs">
            <thead><tr className="border-b text-muted-foreground"><th className="py-2 pr-3">Structure</th><th className="py-2 pr-3">SVG</th><th className="py-2">Canvas</th></tr></thead>
            <tbody>
              <tr className="border-b border-border"><th scope="row" className="py-2 pr-3">Molecule</th><td className="py-2 pr-3">Supported, responsive viewBox</td><td className="py-2">Supported, with accessible source</td></tr>
              <tr><th scope="row" className="py-2 pr-3">Reaction</th><td className="py-2 pr-3">Supported by ReactionParser and ReactionDrawer</td><td className="py-2">Uses the SVG adapter</td></tr>
            </tbody>
          </table>
        </div>
        <DocSection title="mhchem formulas">
          <p className="max-w-2xl text-sm text-muted-foreground">
            Set <code>formulas: true</code> to require <code>mathPlugin()</code> and add mhchem to the existing math renderer.
            It adds no formula node or dollar codec of its own. Import the math stylesheet and KaTeX CSS/fonts as well;
            structure-only mode never loads KaTeX. KaTeX's official mhchem contribution is lazy-loaded before the first
            <code> \ce</code> or <code>\pu</code> render and uses the same KaTeX ESM instance as math.
          </p>
          <CodeBlock>{`const plugins = useMemo(() => [mathPlugin(), chemistryPlugin({ formulas: true })], [])

Water $\\ce{H2O}$; sulfate $\\ce{SO4^2-}$.

$$
\\ce{2 H2 + O2 -> 2 H2O}
$$`}</CodeBlock>
        </DocSection>
      </DocSection>
    </>
  )
}

function StreamingOverview() {
  return (
    <>
      <DocSection title="Concepts">
        <table className="w-full max-w-2xl text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="py-2 pr-4">Concept</th>
              <th className="py-2">Meaning</th>
            </tr>
          </thead>
          <tbody className="text-muted-foreground">
            <tr className="border-b border-border">
              <td className="py-2 pr-4 font-mono text-xs">Transport</td>
              <td className="py-2">Your fetch, SSE, WebSocket, or AI SDK — not included.</td>
            </tr>
            <tr className="border-b border-border">
              <td className="py-2 pr-4 font-mono text-xs">Session</td>
              <td className="py-2">One generation with status idle → streaming → completed | cancelled | error.</td>
            </tr>
            <tr>
              <td className="py-2 pr-4 font-mono text-xs">Preview</td>
              <td className="py-2">Streamdown renders canonical markdown; incomplete syntax is repaired visually only.</td>
            </tr>
          </tbody>
        </table>
      </DocSection>
      <DocSection title="Installation">
        <CodeBlock>{`import { StreamingContentPreview, useStreamingSession } from "@caeher/react-tiptap-editor/streaming"
import "@caeher/react-tiptap-editor/streaming/style"
import "streamdown/styles.css"`}</CodeBlock>
        <div className="mt-6">
          <StreamingPreviewDemo />
        </div>
      </DocSection>
    </>
  )
}

function StreamingSessionPage() {
  return (
    <>
      <DocSection title="Hooks">
        <p className="max-w-2xl text-sm text-muted-foreground">
          <code>useStreamingSession</code> exposes <code>state</code>, <code>start</code>, <code>consume</code>,{" "}
          <code>cancel</code>, and <code>reset</code>. Use <code>consume(asyncIterable)</code> for delta streams or{" "}
          <code>start()</code> for push-style <code>append</code> / <code>complete</code>.
        </p>
      </DocSection>
      <DocSection title="Push API">
        <CodeBlock lang="tsx">{`const handle = start()
handle.append(delta)
handle.complete()`}</CodeBlock>
      </DocSection>
    </>
  )
}

function StreamingHandoffPage() {
  return (
    <>
      <DocSection title="Handoff">
        <p className="max-w-2xl text-sm text-muted-foreground">
          <code>useStreamingHandoff</code> lets users accept or discard generated markdown before committing it to your
          app state.
        </p>
      </DocSection>
      <DocSection title="Insertion">
        <p className="max-w-2xl text-sm text-muted-foreground">
          <code>createStreamingInsertion</code> with <code>onEditorReady</code> inserts accepted markdown at the current
          selection inside a live <code>Editor</code>.
        </p>
      </DocSection>
    </>
  )
}

function StreamingCompatibilityPage() {
  return (
    <>
      <DocSection title="Matrix">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th className="py-2 pr-3">Construct</th>
                <th className="py-2 pr-3">In Editor</th>
                <th className="py-2 pr-3">Editor plugin</th>
                <th className="py-2">Notes</th>
              </tr>
            </thead>
            <tbody>
              {STREAMING_COMPATIBILITY_MATRIX.map((row: StreamingCompatibilityEntry) => (
                <tr key={row.feature} className="border-b border-border align-top">
                  <td className="py-2 pr-3 text-foreground">{row.feature}</td>
                  <td className="py-2 pr-3 font-mono text-tag-foreground">{row.tiptap}</td>
                  <td className="py-2 pr-3 font-mono text-tag-foreground">{row.editorPlugin ?? "—"}</td>
                  <td className="py-2 text-muted-foreground">{row.notes || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DocSection>
    </>
  )
}

function ApiReference() {
  return (
    <>
      <DocSection title="Editor">
        <PropsTable props={editorProps} />
      </DocSection>
      <DocSection title="Preview">
        <PropsTable props={previewProps} />
      </DocSection>
      <DocSection title="Streaming">
        <p className="max-w-2xl text-sm text-muted-foreground">
          See <code>@caeher/react-tiptap-editor/streaming</code> types for{" "}
          <code>StreamingContentPreview</code>, session controllers, and compatibility helpers.
        </p>
      </DocSection>
    </>
  )
}

function ChangelogPage() {
  const body = changelog.replace(/^#\s+Changelog\s*/i, "")
  return (
    <div className="py-2">
      <Markdown source={body} />
    </div>
  )
}

export const DOC_CONTENT: Record<string, React.ComponentType> = {
  introduction: Introduction,
  installation: Installation,
  "quick-start": QuickStart,
  editor: EditorPage,
  preview: PreviewPage,
  plugins: PluginsPage,
  configuration: ConfigurationPage,
  images: ImagesPage,
  "code-blocks": CodeBlocksPage,
  markdown: MarkdownPage,
  "streaming-overview": StreamingOverview,
  "streaming-session": StreamingSessionPage,
  "streaming-handoff": StreamingHandoffPage,
  "streaming-compatibility": StreamingCompatibilityPage,
  "api-reference": ApiReference,
  changelog: ChangelogPage,
}

