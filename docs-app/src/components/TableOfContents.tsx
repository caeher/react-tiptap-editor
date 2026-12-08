import * as React from "react"
import { useLocation } from "react-router"
import { cn } from "../lib/cn"

type Heading = { id: string; text: string; level: 2 | 3 }

/** Encabezados que entran en el índice: `h2`/`h3` con `id` y `data-toc` dentro de `<main>`. */
const HEADING_SELECTOR = "main h2[id][data-toc], main h3[id][data-toc]"

/** Distancia (px) bajo el header fijo a partir de la cual una sección cuenta como visible. */
const ACTIVE_OFFSET = 96

function collectHeadings(): Heading[] {
  return Array.from(document.querySelectorAll<HTMLElement>(HEADING_SELECTOR)).map((el) => ({
    id: el.id,
    text: el.textContent?.trim() ?? "",
    level: el.tagName === "H3" ? 3 : 2,
  }))
}

/** Scrollspy: la última sección cuyo título ya pasó por debajo del header. */
function useActiveHeading(headings: Heading[]) {
  const [active, setActive] = React.useState<string | undefined>()

  React.useEffect(() => {
    if (!headings.length) {
      return
    }
    let frame = 0
    const update = () => {
      frame = 0
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
      if (atBottom) {
        setActive(headings[headings.length - 1].id)
        return
      }
      let current = headings[0].id
      for (const h of headings) {
        const el = document.getElementById(h.id)
        if (el && el.getBoundingClientRect().top <= ACTIVE_OFFSET) current = h.id
      }
      setActive(current)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
    }
  }, [headings])

  return headings.length ? active : undefined
}

/** Índice "En esta página" generado desde los `h2/h3` de la página actual. */
export function TableOfContents({ className }: { className?: string }) {
  const { pathname } = useLocation()
  const [headings, setHeadings] = React.useState<Heading[]>([])

  // Re-escanea al cambiar de página y cuando el contenido cambia (filtros, demos…).
  React.useEffect(() => {
    const main = document.querySelector("main")
    const sync = () =>
      setHeadings((prev) => {
        const next = collectHeadings()
        const same = prev.length === next.length && prev.every((h, i) => h.id === next[i].id && h.text === next[i].text)
        return same ? prev : next
      })
    sync()
    if (!main) return
    const observer = new MutationObserver(sync)
    observer.observe(main, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [pathname])

  const active = useActiveHeading(headings)

  if (!headings.length) return null

  return (
    <nav aria-label="En esta página" className={cn("grid gap-2 text-sm", className)}>
      <p className="font-mono text-[10px] uppercase tracking-[0.7px] text-text-dim">En esta página</p>
      <ul className="grid gap-1 border-l border-border">
        {headings.map((h) => {
          const isActive = h.id === active
          return (
            <li key={h.id}>
              <a
                href={`#${h.id}`}
                aria-current={isActive ? "location" : undefined}
                className={cn(
                  "-ml-px block border-l py-0.5 text-[13px] leading-snug no-underline transition-colors",
                  h.level === 3 ? "pl-6" : "pl-3",
                  isActive
                    ? "border-ring text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                {h.text}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
