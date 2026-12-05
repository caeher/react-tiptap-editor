import { useEffect, useState } from "react"
import { StreamingContentPreview, useStreamingSession } from "@caeher/react-tiptap-editor/streaming"
import "@caeher/react-tiptap-editor/streaming/style"
import "streamdown/styles.css"
import { code } from "@streamdown/code"
import { Button } from "@caeher/ui"
import { useDocsEditorTheme } from "../../lib/use-docs-editor-theme"

const SAMPLE = `# Streaming preview

This text arrives in **chunks** like an LLM response.

\`\`\`js
console.log("partial markdown")
\`\`\`
`

async function* simulateStream(text: string, delayMs = 40) {
  for (let i = 1; i <= text.length; i++) {
    await new Promise((r) => setTimeout(r, delayMs))
    yield text.slice(0, i)
  }
}

export function StreamingPreviewDemo() {
  const theme = useDocsEditorTheme()
  const { state, consume, cancel, reset } = useStreamingSession()
  const [busy, setBusy] = useState(false)

  useEffect(() => () => reset(), [reset])

  const run = () => {
    if (busy) return
    setBusy(true)
    void consume(simulateStream(SAMPLE)).finally(() => setBusy(false))
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={run} disabled={busy || state.status === "streaming"}>
          Simulate stream
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => cancel()}
          disabled={state.status !== "streaming"}
        >
          Cancel
        </Button>
        <Button size="sm" variant="ghost" onClick={() => reset()}>
          Reset
        </Button>
      </div>
      <StreamingContentPreview session={state} plugins={{ code }} theme={theme} className="min-h-[200px]" />
    </div>
  )
}