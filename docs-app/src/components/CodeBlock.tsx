import * as React from "react"
import { cn } from "@caeher/ui"
import { highlight } from "../lib/highlight"
import { useHighlightedTokens, type CodeLang } from "../lib/shiki"
import { CopyButton } from "./CopyButton"

type CodeBlockProps = {
  children: string
  label?: string
  lang?: CodeLang
  /** Muestra el botón de copiar (por defecto sí). */
  copy?: boolean
  /** Antepone `$ ` a cada comando en `bash` (no se copia). */
  prompt?: boolean
  className?: string
  /** Clases del `<pre>` (p. ej. alto máximo con scroll). */
  preClassName?: string
}

/** Contenido resaltado con Shiki; mientras carga usa el resaltador ligero de `lib/highlight`. */
export function HighlightedCode({ code, lang = "tsx", prompt = false }: { code: string; lang?: CodeLang; prompt?: boolean }) {
  const tokens = useHighlightedTokens(code, lang)
  if (!tokens) return <>{highlight(code, lang === "bash" ? "bash" : "tsx")}</>

  return (
    <>
      {tokens.map((line, i) => (
        <React.Fragment key={i}>
          {prompt && line.length > 0 && !line[0].content.trimStart().startsWith("#") && (
            <span className="tok-comment select-none">$ </span>
          )}
          {line.map((token, j) => (
            <span key={j} className="shiki-token" style={token.htmlStyle as React.CSSProperties}>
              {token.content}
            </span>
          ))}
          {i < tokens.length - 1 ? "\n" : null}
        </React.Fragment>
      ))}
    </>
  )
}

export function CodeBlock({
  children,
  label,
  lang = "tsx",
  copy = true,
  prompt = lang === "bash",
  className,
  preClassName,
}: CodeBlockProps) {
  return (
    <div className={cn("grid gap-2", className)}>
      {label && <h3 className="font-mono text-xs uppercase tracking-wider text-text-dim">{label}</h3>}
      <div className="group/code relative min-w-0">
        <pre
          className={cn(
            "overflow-x-auto rounded-lg border border-border-card bg-card/60 px-4 py-3 pr-12 font-mono text-xs leading-relaxed text-foreground",
            preClassName
          )}
        >
          <code>
            <HighlightedCode code={children} lang={lang} prompt={prompt} />
          </code>
        </pre>
        {copy && <CopyButton value={children} className="absolute top-2 right-2" />}
      </div>
    </div>
  )
}
