import * as React from "react"
import { CheckIcon, CopyIcon } from "lucide-react"
import { Button, cn } from "@caeher/ui"

/** Botón de icono que copia `value` y confirma durante 2 s. */
export function CopyButton({ value, label = "Copiar código", className }: { value: string; label?: string; className?: string }) {
  const [copied, setCopied] = React.useState(false)
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  React.useEffect(() => () => clearTimeout(timer.current), [])

  const copy = () => {
    void navigator.clipboard?.writeText(value).catch(() => {})
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 2000)
  }

  return (
    <>
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        onClick={copy}
        aria-label={copied ? "Copiado" : label}
        title={copied ? "Copiado" : label}
        className={cn("size-7 text-text-dim hover:text-foreground", className)}
      >
        {copied ? <CheckIcon className="size-3.5 text-success" /> : <CopyIcon className="size-3.5" />}
      </Button>
      <span role="status" className="sr-only">
        {copied ? "Copiado al portapapeles" : ""}
      </span>
    </>
  )
}
