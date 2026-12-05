import * as React from "react"
import { RotateCcwIcon } from "lucide-react"
import { Button, cn, Tabs, TabsContent, TabsList, TabsTrigger } from "@caeher/ui"
import { CodeBlock } from "./CodeBlock"

export type PreviewAlign = "center" | "start" | "end"
export type PreviewBackground = "plain" | "dots" | "grid"

export type ComponentPreviewProps = {
  /** Demo en vivo. */
  children: React.ReactNode
  /** Código fuente que se muestra en la pestaña «Código» (el propio archivo del ejemplo, vía `?raw`). */
  code: string
  /** Alineación horizontal de la demo (en vertical va centrada; `previewClassName` puede cambiarlo). */
  align?: PreviewAlign
  /** Alto mínimo de la zona de preview (número en px o cualquier longitud CSS). */
  minHeight?: number | string
  /** Fondo de la zona de preview. */
  background?: PreviewBackground
  /** Muestra el botón «Reiniciar demo», que vuelve a montar el ejemplo con su estado inicial. */
  resettable?: boolean
  className?: string
}

const ALIGN: Record<PreviewAlign, { frame: string; content: string }> = {
  center: { frame: "justify-center", content: "[&>*]:mx-auto" },
  start: { frame: "justify-start", content: "" },
  end: { frame: "justify-end", content: "[&>*]:ml-auto" },
}

const BACKGROUND: Record<PreviewBackground, string> = {
  plain: "",
  dots: "preview-dots",
  grid: "preview-grid",
}

/** Pestañas Preview / Código para un ejemplo, con opciones de presentación y reinicio. */
export function ComponentPreview({
  children,
  code,
  align = "center",
  minHeight,
  background = "dots",
  resettable = true,
  className,
}: ComponentPreviewProps) {
  const [tab, setTab] = React.useState("preview")
  const [demoKey, setDemoKey] = React.useState(0)

  return (
    <div className="min-w-0" data-copy-page-code={code}>
      <Tabs value={tab} onValueChange={setTab} className="min-w-0 gap-3">
      <div className="flex items-center justify-between gap-2">
        <TabsList variant="line" aria-label="Vista del ejemplo">
          <TabsTrigger value="preview">Preview</TabsTrigger>
          <TabsTrigger value="code">Código</TabsTrigger>
        </TabsList>
        {resettable && tab === "preview" && (
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            onClick={() => setDemoKey((k) => k + 1)}
            aria-label="Reiniciar demo"
            title="Reiniciar demo"
            className="size-7 text-text-dim hover:text-foreground"
          >
            <RotateCcwIcon className="size-3.5" />
          </Button>
        )}
      </div>
      <TabsContent value="preview" className="min-w-0">
        <div
          className={cn(
            "flex min-h-40 items-center overflow-x-auto rounded-lg border border-border-card p-4 sm:p-8",
            ALIGN[align].frame,
            BACKGROUND[background],
            className
          )}
          style={minHeight !== undefined ? { minHeight } : undefined}
        >
          <div key={demoKey} className={cn("w-full min-w-0", ALIGN[align].content)}>
            {children}
          </div>
        </div>
      </TabsContent>
      <TabsContent value="code" className="min-w-0">
        <CodeBlock preClassName="max-h-[480px]">{code}</CodeBlock>
      </TabsContent>
      </Tabs>
    </div>
  )
}
