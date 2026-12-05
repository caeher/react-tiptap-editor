import * as React from "react"
import { Outlet, useLocation, useNavigate } from "react-router"
import { ScrollArea, Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SidebarProvider } from "@caeher/ui"
import { BASENAME, NAV_LINKS } from "../lib/site-links"
import { DocsNav } from "./DocsNav"
import { ScrollManager } from "./ScrollManager"
import { SearchDialog, useSearchShortcut } from "./SearchDialog"
import { SiteHeader } from "./SiteHeader"
import { TableOfContents } from "./TableOfContents"

/**
 * Intercepta clics en `<a>` internos (p. ej. los del `NavBar` de la librería,
 * que no conoce el router) y los convierte en navegación del cliente.
 */
function useInternalLinkNavigation() {
  const navigate = useNavigate()
  return React.useCallback(
    (event: React.MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const anchor = (event.target as HTMLElement).closest("a")
      if (!anchor || (anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return
      const url = new URL(anchor.href, window.location.href)
      if (url.origin !== window.location.origin) return
      if (BASENAME && url.pathname !== BASENAME && !url.pathname.startsWith(`${BASENAME}/`)) return
      event.preventDefault()
      navigate(`${url.pathname.slice(BASENAME.length) || "/"}${url.search}${url.hash}`)
    },
    [navigate]
  )
}

/** Alto del header fijo; los sidebars sticky se colocan justo debajo. */
const HEADER_OFFSET = "top-16 h-[calc(100svh-4rem)]"

export function Layout() {
  const onClick = useInternalLinkNavigation()
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [searchOpen, setSearchOpen] = React.useState(false)
  useSearchShortcut(setSearchOpen)

  const isDocs = pathname.startsWith("/docs")
  const closeMenu = React.useCallback(() => setMenuOpen(false), [])

  return (
    // `SidebarProvider` da el contexto al `Sidebar` de la librería; anulamos su layout flex de app.
    <SidebarProvider defaultOpen className="block min-h-svh" onClick={onClick}>
      <a
        href="#content"
        className="sr-only z-50 rounded-md bg-background px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:ring-2 focus:ring-ring"
      >
        Skip to content
      </a>
      <ScrollManager />
      <SiteHeader onOpenMenu={() => setMenuOpen(true)} onOpenSearch={() => setSearchOpen(true)} />

      <div className="mx-auto flex w-full max-w-[1440px] items-start gap-8 px-4 sm:px-6 xl:gap-10">
        {isDocs && (
          <aside className={`sticky hidden w-56 shrink-0 md:block ${HEADER_OFFSET}`}>
            <ScrollArea className="h-full">
              <DocsNav className="py-6 pr-3" />
            </ScrollArea>
          </aside>
        )}
        <main id="content" tabIndex={-1} className="min-w-0 flex-1 pb-20 outline-none">
          <Outlet />
        </main>
        {isDocs && (
          <aside className={`sticky hidden w-52 shrink-0 xl:block ${HEADER_OFFSET}`}>
            <ScrollArea className="h-full">
              <TableOfContents className="py-10 pr-2" />
            </ScrollArea>
          </aside>
        )}
      </div>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="w-[85vw] max-w-xs gap-0 p-0">
          <SheetHeader className="border-b border-border">
            <SheetTitle>React Tiptap Editor</SheetTitle>
            <SheetDescription className="sr-only">Navegación de la documentación</SheetDescription>
          </SheetHeader>
          <ScrollArea className="min-h-0 flex-1">
            <nav aria-label="Principal (móvil)" className="grid gap-1 border-b border-border p-3 text-sm">
              {NAV_LINKS.map((l) => (
                <a
                  key={l.label}
                  href={l.href}
                  onClick={closeMenu}
                  className="rounded-md px-2 py-1.5 text-muted-foreground no-underline hover:bg-muted/40 hover:text-foreground"
                >
                  {l.label}
                </a>
              ))}
            </nav>
            <DocsNav className="px-3 py-4" onNavigate={closeMenu} />
          </ScrollArea>
        </SheetContent>
      </Sheet>

      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </SidebarProvider>
  )
}
