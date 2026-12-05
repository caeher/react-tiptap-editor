import * as React from "react"
import { sectionId } from "../lib/sections"

/** Inline: enlaces `[texto](url)`, `**negrita**` y `código`. */
function renderInline(text: string): React.ReactNode[] {
  const out: React.ReactNode[] = []
  const re = /\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|`([^`]+)`/g
  let last = 0
  let key = 0
  for (const m of text.matchAll(re)) {
    const index = m.index ?? 0
    if (index > last) out.push(text.slice(last, index))
    if (m[1] !== undefined) {
      out.push(
        <a key={key++} href={m[2]} target="_blank" rel="noreferrer" className="text-ring underline-offset-2 hover:underline">
          {m[1]}
        </a>
      )
    } else if (m[3] !== undefined) {
      out.push(
        <strong key={key++} className="font-medium text-foreground">
          {m[3]}
        </strong>
      )
    } else {
      out.push(
        <code key={key++} className="rounded bg-muted px-1 font-mono text-xs">
          {m[4]}
        </code>
      )
    }
    last = index + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

/** Renderizador mínimo de Markdown (títulos, listas y párrafos) para el CHANGELOG. */
export function Markdown({ source }: { source: string }) {
  const blocks: React.ReactNode[] = []
  const usedIds = new Map<string, number>()
  const uniqueId = (text: string) => {
    const base = sectionId(text) || "seccion"
    const n = usedIds.get(base) ?? 0
    usedIds.set(base, n + 1)
    return n ? `${base}-${n}` : base
  }
  let list: string[] = []
  const flush = () => {
    if (!list.length) return
    blocks.push(
      <ul key={blocks.length} className="grid list-disc gap-1 pl-5 text-sm text-muted-foreground">
        {list.map((item, i) => (
          <li key={i}>{renderInline(item)}</li>
        ))}
      </ul>
    )
    list = []
  }

  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim()
    const item = /^[*-]\s+(.*)$/.exec(line)
    if (item) {
      list.push(item[1])
      continue
    }
    flush()
    if (!line) continue
    const heading = /^(#{1,4})\s+(.*)$/.exec(line)
    if (heading) {
      const level = heading[1].length
      const text = renderInline(heading[2])
      if (level <= 2)
        blocks.push(
          <h2
            key={blocks.length}
            id={uniqueId(heading[2])}
            data-toc
            className="mt-6 scroll-mt-20 border-b border-border pb-2 text-xl tracking-tight text-foreground"
          >
            {text}
          </h2>
        )
      else
        blocks.push(
          <h3
            key={blocks.length}
            id={uniqueId(heading[2])}
            data-toc
            className="mt-2 scroll-mt-20 font-mono text-xs uppercase tracking-wider text-text-dim"
          >
            {text}
          </h3>
        )
      continue
    }
    blocks.push(
      <p key={blocks.length} className="text-sm leading-relaxed text-muted-foreground">
        {renderInline(line)}
      </p>
    )
  }
  flush()
  return <div className="grid gap-3">{blocks}</div>
}

/** Texto en línea con enlaces, **negrita** y `código` (descripciones de props, notas…). */
export function InlineMarkdown({ text }: { text: string }) {
  return <>{renderInline(text)}</>
}
