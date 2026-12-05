import * as React from "react"
import type { EditorTheme } from "@caeher/react-tiptap-editor"

/** Maps the docs site `html.dark` / `html.light` classes to EditorConfig.theme. */
export function useDocsEditorTheme(): EditorTheme {
  const [theme, setTheme] = React.useState<EditorTheme>(() =>
    document.documentElement.classList.contains("dark") ? "dark" : "light"
  )

  React.useEffect(() => {
    const root = document.documentElement
    const observer = new MutationObserver(() => {
      setTheme(root.classList.contains("dark") ? "dark" : "light")
    })
    observer.observe(root, { attributes: true, attributeFilter: ["class"] })
    return () => observer.disconnect()
  }, [])

  return theme
}