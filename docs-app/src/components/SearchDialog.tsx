/* eslint-disable react-refresh/only-export-components -- this component module also exports its documented keyboard helpers. */
import * as React from "react"
import { useNavigate } from "react-router"
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@caeher/ui"
import type { CommandGroup as CommandGroupName } from "../lib/command-search"
import { usePackageManager, toPackageManager } from "../lib/package-manager"
import { SITE_LINKS } from "../lib/site-links"
import { useTheme } from "../lib/theme"
import { StatusBadge } from "./StatusBadge"

type SearchDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** `true` en macOS/iOS, para mostrar ⌘ en lugar de Ctrl. */
export function isApplePlatform() {
  return typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent)
}

/** Abre/cierra la búsqueda con ⌘K / Ctrl+K (y `/` fuera de campos de texto). */
export function useSearchShortcut(setOpen: React.Dispatch<React.SetStateAction<boolean>>) {
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey) && !event.altKey) {
        event.preventDefault()
        setOpen((open) => !open)
        return
      }
      if (event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const target = event.target as Element | null
        const editable = target?.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox']")
        if (editable) return
        event.preventDefault()
        setOpen(true)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [setOpen])
}

const GROUP_ORDER: CommandGroupName[] = ["Getting started", "Editor", "Streaming", "Reference"]

function normalize(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "")
}

export function SearchDialog({ open, onOpenChange }: SearchDialogProps) {
  const navigate = useNavigate()
  const [query, setQuery] = React.useState("")
  const [announcement, setAnnouncement] = React.useState("")
  const [searchIndex, setSearchIndex] = React.useState<typeof import("../lib/command-search") | null>(null)
  const { preference, toggle: toggleTheme } = useTheme()
  const [packageManager] = usePackageManager()
  const results = React.useMemo(() => searchIndex?.searchCommandItems(query) ?? [], [searchIndex, query])
  const groupedResults = React.useMemo(
    () => GROUP_ORDER.map((title) => ({ title, items: results.filter((item) => item.group === title) })).filter((group) => group.items.length),
    [results]
  )
  const nextTheme = preference === "dark" ? "light" : preference === "light" ? "system" : "dark"
  const themeAction = `Switch to ${nextTheme} theme`
  const quickActions = [
    {
      id: "theme",
      title: themeAction,
      keywords: "tema claro oscuro sistema apariencia",
      onSelect: () => {
        toggleTheme()
        setAnnouncement(nextTheme === "system" ? "System theme preference" : `${nextTheme} theme activated`)
      },
    },
    {
      id: "install",
      title: "Copiar comando de instalación",
      keywords: "install npm pnpm yarn bun @caeher/react-tiptap-editor",
      onSelect: () => {
        const writeText = navigator.clipboard?.writeText
        if (!writeText) {
          setAnnouncement("Could not copy install command")
          return
        }
        void writeText
          .call(
            navigator.clipboard,
            toPackageManager(
              "npm i @caeher/react-tiptap-editor",
              packageManager
            )
          )
          .then(
            () => setAnnouncement("Install command copied"),
            () => setAnnouncement("Could not copy install command")
          )
      },
    },
    {
      id: "github",
      title: "Open GitHub",
      keywords: "repository source code",
      onSelect: () => window.open(SITE_LINKS.repo, "_blank", "noopener,noreferrer"),
    },
  ].filter((action) => !query.trim() || normalize(`${action.title} ${action.keywords}`).includes(normalize(query.trim())))

  React.useEffect(() => {
    if (!open || searchIndex) return
    let cancelled = false
    void import("../lib/command-search").then((module) => {
      if (!cancelled) setSearchIndex(module)
    })
    return () => {
      cancelled = true
    }
  }, [open, searchIndex])

  return (
    <CommandDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setQuery("")
          setAnnouncement("")
        }
        onOpenChange(nextOpen)
      }}
      title="Search documentation"
      description="Find pages, sections, and quick actions."
      className="max-h-[min(80vh,36rem)]"
    >
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder="Search pages, sections, actions…"
      />
      <CommandList>
        <CommandEmpty>{searchIndex ? "No results." : "Loading index…"}</CommandEmpty>
        {groupedResults.map((group) => (
          <CommandGroup key={group.title} heading={group.title}>
            {group.items.map((item) => (
              <CommandItem
                key={item.id}
                value={`${item.title} ${item.pageTitle ?? ""} ${item.description} ${item.category} ${item.path}`}
                keywords={[item.title, item.description, item.category, item.pageTitle ?? ""]}
                onSelect={() => {
                  onOpenChange(false)
                  navigate(item.path)
                }}
              >
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="flex items-center gap-2 text-foreground">
                    {item.title} <StatusBadge status={item.status} />
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {item.kind === "heading" ? `In ${item.pageTitle}` : item.description}
                  </span>
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
        {quickActions.length > 0 && (
          <CommandGroup heading="Quick actions">
            {quickActions.map((action) => (
              <CommandItem
                key={action.id}
                value={`${action.title} ${action.keywords}`}
                onSelect={action.onSelect}
              >
                {action.title}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
      {!searchIndex && (
        <p className="border-t px-3 py-2 text-xs text-muted-foreground" role="status">
          Loading index…
        </p>
      )}
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
    </CommandDialog>
  )
}
