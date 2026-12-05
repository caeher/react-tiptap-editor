import * as React from "react"
import { ChevronDownIcon } from "lucide-react"
import { Button, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@caeher/ui"
import type { PropDoc } from "../content/components/types"
import { InlineMarkdown } from "./Markdown"

function PropRow({ prop }: { prop: PropDoc }) {
  return (
    <TableRow>
      <TableCell className="align-top font-mono text-xs text-foreground">
        <span className="grid gap-1">
          {prop.name}
          {prop.inheritedFrom && (
            <span className="font-sans text-[10px] text-text-dim" title={`Heredada de ${prop.inheritedFrom}`}>
              {prop.inheritedFrom}
            </span>
          )}
        </span>
      </TableCell>
      <TableCell className="align-top font-mono text-xs whitespace-normal break-words text-tag-foreground">{prop.type}</TableCell>
      <TableCell className="align-top font-mono text-xs whitespace-normal text-muted-foreground">{prop.default ?? "—"}</TableCell>
      <TableCell className="align-top text-xs">
        {prop.required ? <span className="text-ring">Sí</span> : <span className="text-muted-foreground">No</span>}
      </TableCell>
      <TableCell className="align-top text-xs whitespace-normal text-muted-foreground">
        {prop.description ? <InlineMarkdown text={prop.description} /> : null}
      </TableCell>
    </TableRow>
  )
}

/**
 * Tabla de props de la sección «API Reference».
 * `inherited` son las props heredadas sin documentación propia: se muestran al desplegar.
 */
export function PropsTable({ props, inherited = [] }: { props: PropDoc[]; inherited?: PropDoc[] }) {
  const [expanded, setExpanded] = React.useState(false)
  const id = React.useId()

  return (
    <div className="grid gap-2">
      <div className="overflow-x-auto rounded-lg border border-border-card">
        <Table className="min-w-[44rem]">
          <TableHeader>
            <TableRow>
              <TableHead className="w-[20%]">Prop</TableHead>
              <TableHead className="w-[28%]">Tipo</TableHead>
              <TableHead className="w-[12%]">Default</TableHead>
              <TableHead className="w-[10%]">Requerido</TableHead>
              <TableHead>Descripción</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {props.map((prop) => (
              <PropRow key={prop.name} prop={prop} />
            ))}
          </TableBody>
          {inherited.length > 0 && (
            <TableBody id={id} hidden={!expanded} className="border-t">
              {inherited.map((prop) => (
                <PropRow key={prop.name} prop={prop} />
              ))}
            </TableBody>
          )}
        </Table>
      </div>
      {inherited.length > 0 && (
        <Button
          variant="ghost"
          size="sm"
          className="justify-self-start text-xs text-muted-foreground"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((value) => !value)}
        >
          <ChevronDownIcon className={expanded ? "rotate-180 transition-transform" : "transition-transform"} aria-hidden />
          {expanded ? "Ocultar" : "Mostrar"} {inherited.length}{" "}
          {inherited.length === 1 ? "prop heredada más" : "props heredadas más"}
        </Button>
      )}
    </div>
  )
}
