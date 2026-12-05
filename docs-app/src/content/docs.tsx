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

const installSnippet = `npm i @caeher/react-tiptap-editor @tiptap/core @tiptap/react @tiptap/starter-kit @tiptap/pm`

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
  { name: "config", type: "Partial<EditorConfig>", default: "{}", description: "Features, image, theme." },
  { name: "toolbarExtra", type: "ReactNode", description: "Nodes rendered in the toolbar." },
  { name: "onEditorReady", type: "(editor) => void", description: "Live TipTap instance for integrations." },
]

const previewProps = [
  { name: "content", type: "string", default: "''", description: "Markdown to render." },
  { name: "className", type: "string", default: "''", description: "Wrapper classes." },
  { name: "config", type: "Partial<EditorConfig>", default: "{}", description: "Same as Editor; slash commands stay off." },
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
          Peer dependencies are not bundled — your app controls TipTap and React versions. Import the published CSS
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
          <li>TipTap core, react, starter-kit, pm, and extension peers listed in the README</li>
          <li>
            For code blocks: <code>shiki</code>, <code>tiptap-extension-code-block-shiki</code>,{" "}
            <code>tiptap-markdown</code>
          </li>
          <li>
            <code>@tailwindcss/typography</code> for <code>prose</code> classes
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
          Add <code>streamdown</code> and any <code>@streamdown/*</code> plugins you enable. Import{" "}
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
          For <code>config.theme: &apos;system&apos;</code>, the preview does not read <code>prefers-color-scheme</code>.
          Resolve light vs dark in your app and pass <code>light</code> or <code>dark</code> explicitly when you need OS
          sync.
        </p>
      </DocSection>
      <DocSection title="Props">
        <PropsTable props={previewProps} />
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
        </ul>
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
                <th className="py-2">Notes</th>
              </tr>
            </thead>
            <tbody>
              {STREAMING_COMPATIBILITY_MATRIX.map((row: StreamingCompatibilityEntry) => (
                <tr key={row.feature} className="border-b border-border align-top">
                  <td className="py-2 pr-3 text-foreground">{row.feature}</td>
                  <td className="py-2 pr-3 font-mono text-tag-foreground">{row.tiptap}</td>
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

