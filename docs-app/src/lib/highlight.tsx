import * as React from "react"

const KEYWORDS = new Set(
  (
    "import from export default const let var function return if else for of while new class extends " +
    "await async try catch throw typeof as type interface satisfies true false null undefined"
  ).split(" ")
)

/** Tokens de TS/TSX, por orden de prioridad. */
const TOKEN_PARTS = [
  // 1 · comentario
  /\/\/[^\n]*|\/\*[\s\S]*?\*\//.source,
  // 2 · cadena
  /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/.source,
  // 3 · etiqueta JSX (tras `<` o `</`)
  /(?<=<\/?)[A-Za-z][\w.]*/.source,
  // 4 · número
  /\b\d+(?:\.\d+)?\b/.source,
  // 5 · atributo JSX (`name=`)
  /[A-Za-z_$][\w$-]*(?=[=])/.source,
  // 6 · llamada a función
  /[A-Za-z_$][\w$]*(?=\s*\()/.source,
  // 7 · identificador
  /[A-Za-z_$][\w$]*/.source,
]

const TOKEN = new RegExp(TOKEN_PARTS.map((part) => `(${part})`).join("|"), "g")

/** Resaltado mínimo de TS/TSX y bash; los colores viven en `index.css` (`.tok-*`) para ambos temas. */
export function highlight(code: string, lang: "tsx" | "bash" = "tsx"): React.ReactNode[] {
  if (lang === "bash") {
    return code.split("\n").map((line, i) => (
      <React.Fragment key={i}>
        {/^\s*#/.test(line) ? (
          <span className="tok-comment">{line}</span>
        ) : (
          <>
            <span className="tok-comment select-none">$ </span>
            {line}
          </>
        )}
        {i < code.split("\n").length - 1 ? "\n" : null}
      </React.Fragment>
    ))
  }

  const out: React.ReactNode[] = []
  let last = 0
  let k = 0
  for (const m of code.matchAll(TOKEN)) {
    const index = m.index ?? 0
    if (index > last) out.push(code.slice(last, index))
    const [text, comment, str, tag, num, attr, call, ident] = m
    let cls: string | undefined
    if (comment) cls = "tok-comment"
    else if (str) cls = "tok-string"
    else if (tag) cls = /^[A-Z]/.test(tag) ? "tok-component" : "tok-tag"
    else if (num) cls = "tok-number"
    else if (attr) cls = "tok-attr"
    else if (call) cls = KEYWORDS.has(call) ? "tok-keyword" : "tok-fn"
    else if (ident && KEYWORDS.has(ident)) cls = "tok-keyword"
    out.push(
      cls ? (
        <span key={k++} className={cls}>
          {text}
        </span>
      ) : (
        text
      )
    )
    last = index + text.length
  }
  if (last < code.length) out.push(code.slice(last))
  return out
}
