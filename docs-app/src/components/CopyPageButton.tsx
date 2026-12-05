import * as React from "react"
import { CheckIcon, CopyIcon } from "lucide-react"
import { Button } from "@caeher/ui"
import { htmlToMarkdown } from "../lib/html-to-markdown"

export function CopyPageButton() {
  const [state, setState] = React.useState<"idle" | "copied" | "error">("idle")
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  React.useEffect(() => () => clearTimeout(timer.current), [])

  const showState = (next: typeof state) => {
    setState(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setState("idle"), 2000)
  }

  const copyPage = async () => {
    const content = document.getElementById("content")
    if (!content || !navigator.clipboard?.writeText) {
      showState("error")
      return
    }

    try {
      await navigator.clipboard.writeText(htmlToMarkdown(content))
      showState("copied")
    } catch {
      showState("error")
    }
  }

  const label = state === "copied" ? "Copiado" : state === "error" ? "No se pudo copiar" : "Copiar página como Markdown"

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" variant="outline" onClick={copyPage} aria-label={label}>
        {state === "copied" ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
        {label}
      </Button>
      <span role="status" className="sr-only" aria-live="polite">
        {state === "copied" ? "Página copiada al portapapeles como Markdown" : state === "error" ? "No se pudo copiar la página" : ""}
      </span>
    </div>
  )
}
