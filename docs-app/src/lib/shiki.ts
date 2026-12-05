import * as React from "react"
import type { HighlighterCore, ThemedToken } from "shiki/core"

export type CodeLang = "tsx" | "bash" | "css"

/** Tokens por línea; cada token lleva `--shiki-light` / `--shiki-dark` en `htmlStyle` (ver `index.css`). */
export type CodeTokens = ThemedToken[][]

const THEMES = { light: "vitesse-light", dark: "vitesse-dark" } as const

let instance: HighlighterCore | undefined
let pending: Promise<HighlighterCore> | undefined

/**
 * Carga Shiki bajo demanda con solo los lenguajes y temas que usa la docs y el
 * motor de regex en JS (sin WASM), para no inflar el bundle inicial.
 */
export function loadHighlighter(): Promise<HighlighterCore> {
  pending ??= Promise.all([
    import("shiki/core"),
    import("shiki/engine/javascript"),
  ]).then(async ([{ createHighlighterCore }, { createJavaScriptRegexEngine }]) => {
    instance = await createHighlighterCore({
      themes: [import("shiki/themes/vitesse-light.mjs"), import("shiki/themes/vitesse-dark.mjs")],
      langs: [import("shiki/langs/tsx.mjs"), import("shiki/langs/bash.mjs"), import("shiki/langs/css.mjs")],
      engine: createJavaScriptRegexEngine(),
    })
    return instance
  })
  return pending
}

const cache = new Map<string, CodeTokens>()

function tokenize(highlighter: HighlighterCore, code: string, lang: CodeLang): CodeTokens {
  const key = `${lang}\0${code}`
  let tokens = cache.get(key)
  if (!tokens) {
    tokens = highlighter.codeToTokens(code, { lang, themes: THEMES, defaultColor: false }).tokens
    cache.set(key, tokens)
  }
  return tokens
}

/**
 * Tokens resaltados de `code`, o `null` mientras Shiki carga (la primera vez).
 * Una vez cargado, el resultado es síncrono, así que no hay parpadeo al navegar.
 */
export function useHighlightedTokens(code: string, lang: CodeLang): CodeTokens | null {
  const [ready, setReady] = React.useState(() => instance !== undefined)

  React.useEffect(() => {
    if (ready) return
    let active = true
    loadHighlighter().then(
      () => active && setReady(true),
      () => {}
    )
    return () => {
      active = false
    }
  }, [ready])

  return React.useMemo(() => (ready && instance ? tokenize(instance, code, lang) : null), [ready, code, lang])
}
