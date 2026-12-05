import * as React from "react"
import { CheckIcon, CopyIcon } from "lucide-react"
import { Button, cn } from "@caeher/ui"
import { toPackageManager, usePackageManager } from "../../lib/package-manager"

type InstallCommandProps = {
  command: string
  className?: string
}

/** Comando de instalación (escrito con npm) con botón para copiarlo al portapapeles. */
export function InstallCommand({ command: npmCommand, className }: InstallCommandProps) {
  // Muestra el comando con el gestor de paquetes elegido en la documentación.
  const [manager] = usePackageManager()
  const command = toPackageManager(npmCommand, manager)
  const [copied, setCopied] = React.useState(false)
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  React.useEffect(() => () => clearTimeout(timer.current), [])

  const copy = () => {
    void navigator.clipboard?.writeText(command).catch(() => {})
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div
      className={cn(
        "inline-flex max-w-full items-center gap-3 rounded-lg border border-border-card bg-card py-1.5 pr-1.5 pl-4 font-mono text-sm",
        className
      )}
    >
      <span aria-hidden className="select-none text-text-dim">
        $
      </span>
      <code className="truncate text-foreground">{command}</code>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="size-8 shrink-0"
        onClick={copy}
        aria-label={copied ? "Copiado" : "Copiar comando"}
      >
        {copied ? <CheckIcon className="size-4 text-success" /> : <CopyIcon className="size-4" />}
      </Button>
      <span role="status" className="sr-only">
        {copied ? "Comando copiado" : ""}
      </span>
    </div>
  )
}
