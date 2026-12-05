import { useState } from "react"
import { ContentEditorPreview, Editor } from "@caeher/react-tiptap-editor"
import { useDocsEditorTheme } from "../../lib/use-docs-editor-theme"

const DEFAULT_MARKDOWN = [
  "# Docs demo",
  "",
  "Edit this **markdown** editor — the preview updates with the same stack.",
  "",
  "- Slash commands (type /)",
  "- Tables and task lists",
  "- Shiki code blocks",
  "",
  "```ts",
  'const editor = "markdown-first"',
  "```",
].join("\n")

type EditorPreviewPairProps = {
  initialMarkdown?: string
  minHeight?: string
  showPreview?: boolean
}

export function EditorPreviewPair({
  initialMarkdown = DEFAULT_MARKDOWN,
  minHeight = "min-h-[280px]",
  showPreview = true,
}: EditorPreviewPairProps) {
  const theme = useDocsEditorTheme()
  const [content, setContent] = useState(initialMarkdown)

  return (
    <div className={showPreview ? "grid gap-4 lg:grid-cols-2" : ""}>
      <Editor
        content={content}
        onChange={setContent}
        placeholder="Write markdown…"
        className={minHeight}
        config={{ theme }}
      />
      {showPreview && (
        <ContentEditorPreview content={content} className={minHeight} config={{ theme }} />
      )}
    </div>
  )
}