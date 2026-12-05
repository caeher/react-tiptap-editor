import * as React from "react"

export type Theme = "dark" | "light"
export type ThemePreference = Theme | "system"

/** Clave de `localStorage`; el script inline de `index.html` la lee antes de pintar. */
export const THEME_STORAGE_KEY = "caeher-docs-theme"
const THEME_CHANGE_EVENT = "caeher-docs-theme-change"
const SYSTEM_THEME_QUERY = "(prefers-color-scheme: dark)"

function isThemePreference(value: string | null | undefined): value is ThemePreference {
  return value === "dark" || value === "light" || value === "system"
}

function currentPreference(): ThemePreference {
  const declared = document.documentElement.dataset.theme
  if (isThemePreference(declared)) return declared

  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY)
    if (isThemePreference(stored)) return stored
  } catch {
    // El almacenamiento puede no estar disponible en modo privado.
  }

  return document.documentElement.classList.contains("light") ? "light" : "dark"
}

function resolveTheme(preference: ThemePreference): Theme {
  if (preference !== "system") return preference
  return window.matchMedia(SYSTEM_THEME_QUERY).matches ? "dark" : "light"
}

function applyTheme(preference: ThemePreference, persist = true) {
  const root = document.documentElement
  const theme = resolveTheme(preference)
  root.dataset.theme = preference
  root.classList.toggle("light", theme === "light")
  root.classList.toggle("dark", theme === "dark")

  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, preference)
    } catch {
      // El tema dura lo que la pestaña si el almacenamiento no está disponible.
    }
  }
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT))
}

function nextPreference(preference: ThemePreference): ThemePreference {
  if (preference === "dark") return "light"
  if (preference === "light") return "system"
  return "dark"
}

/** Preferencia de tema de la documentación, sincronizada con el sistema operativo. */
export function useTheme() {
  const [state, setState] = React.useState(() => {
    const preference = currentPreference()
    return { preference, theme: resolveTheme(preference) }
  })

  const toggle = React.useCallback(() => {
    applyTheme(nextPreference(currentPreference()))
  }, [])

  React.useEffect(() => {
    const syncTheme = () => {
      const preference = currentPreference()
      setState({ preference, theme: resolveTheme(preference) })
    }
    const media = window.matchMedia(SYSTEM_THEME_QUERY)
    const syncSystemTheme = () => {
      if (currentPreference() === "system") applyTheme("system", false)
    }

    window.addEventListener(THEME_CHANGE_EVENT, syncTheme)
    if (media.addEventListener) media.addEventListener("change", syncSystemTheme)
    else media.addListener?.(syncSystemTheme)
    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, syncTheme)
      if (media.removeEventListener) media.removeEventListener("change", syncSystemTheme)
      else media.removeListener?.(syncSystemTheme)
    }
  }, [])

  return { ...state, toggle }
}
