import * as React from "react"

export const PACKAGE_MANAGERS = ["npm", "pnpm", "yarn", "bun"] as const
export type PackageManager = (typeof PACKAGE_MANAGERS)[number]

/** Clave de `localStorage` con el gestor de paquetes preferido. */
export const PACKAGE_MANAGER_STORAGE_KEY = "caeher-docs-package-manager"
const CHANGE_EVENT = "caeher-docs-package-manager-change"

/** Respaldo en memoria por si `localStorage` falla al escribir. */
let memory: PackageManager | undefined

function isPackageManager(value: unknown): value is PackageManager {
  return PACKAGE_MANAGERS.includes(value as PackageManager)
}

function read(): PackageManager {
  try {
    const stored = localStorage.getItem(PACKAGE_MANAGER_STORAGE_KEY)
    if (isPackageManager(stored)) return stored
  } catch {
    // Almacenamiento no disponible: se usa el valor en memoria.
  }
  return memory ?? "npm"
}

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === PACKAGE_MANAGER_STORAGE_KEY) onChange()
  }
  window.addEventListener(CHANGE_EVENT, onChange)
  window.addEventListener("storage", onStorage)
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange)
    window.removeEventListener("storage", onStorage)
  }
}

function write(manager: PackageManager) {
  try {
    localStorage.setItem(PACKAGE_MANAGER_STORAGE_KEY, manager)
  } catch {
    // Sin almacenamiento la preferencia dura lo que la pestaña (se avisa igualmente a los bloques).
  }
  memory = manager
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

/**
 * Gestor de paquetes preferido, compartido por todos los bloques de comando
 * de la página y entre pestañas (evento `storage`).
 */
export function usePackageManager() {
  const manager = React.useSyncExternalStore(
    subscribe,
    read,
    () => "npm" as PackageManager
  )
  return [manager, write] as const
}

/** Traduce un comando escrito con npm (`npm i`, `npm i -D`, `npx`) al gestor indicado. */
export function toPackageManager(command: string, manager: PackageManager): string {
  return command
    .split("\n")
    .map((line) => {
      const install = /^npm (?:install|i)(?<dev> (?:-D|--save-dev))?(?<rest>(?: .*)?)$/.exec(line)
      if (install?.groups) {
        const { dev, rest } = install.groups
        if (!rest.trim()) return manager === "npm" ? "npm install" : `${manager} install`
        if (manager === "npm") return `npm i${dev ? " -D" : ""}${rest}`
        return `${manager} add${dev ? " -D" : ""}${rest}`
      }
      const exec = /^npx (?<rest>.+)$/.exec(line)
      if (exec?.groups) {
        const runner = { npm: "npx", pnpm: "pnpm dlx", yarn: "yarn dlx", bun: "bunx" }[manager]
        return `${runner} ${exec.groups.rest}`
      }
      return line
    })
    .join("\n")
}
