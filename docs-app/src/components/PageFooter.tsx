import { ArrowLeft, ArrowRight, CircleAlert, Pencil } from "lucide-react"
import { Link, useLocation } from "react-router"
import { SEARCH_INDEX, type SearchResult } from "../lib/registry"
import { editUrl, newIssueUrl } from "../lib/site-links"

type PageFooterProps = {
  /** Título de la página, para prellenar el issue. */
  title: string
  /** Ruta en el repo del archivo que contiene el contenido de la página. */
  sourcePath: string
}

function PagerCard({ page, direction }: { page: SearchResult; direction: "prev" | "next" }) {
  const isNext = direction === "next"
  return (
    <Link
      to={page.path}
      rel={direction}
      className={
        "group grid gap-1 rounded-lg border border-border-card p-4 no-underline transition-colors hover:bg-muted/40 " +
        (isNext ? "text-right sm:col-start-2" : "")
      }
    >
      <span
        className={
          "flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.7px] text-text-dim " +
          (isNext ? "justify-end" : "")
        }
      >
        {!isNext && <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5" aria-hidden />}
        {isNext ? "Siguiente" : "Anterior"}
        {isNext && <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />}
      </span>
      <span className="text-foreground">{page.title}</span>
    </Link>
  )
}

/** Pie de página: editar en GitHub, reportar un issue y tarjetas anterior/siguiente. */
export function PageFooter({ title, sourcePath }: PageFooterProps) {
  const { pathname } = useLocation()
  const index = SEARCH_INDEX.findIndex((p) => p.path === pathname)
  const prev = index > 0 ? SEARCH_INDEX[index - 1] : undefined
  const next = index >= 0 ? SEARCH_INDEX[index + 1] : undefined

  return (
    <footer className="grid gap-6 pt-8">
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <a
          href={editUrl(sourcePath)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-muted-foreground no-underline hover:text-foreground"
        >
          <Pencil className="size-3.5" aria-hidden />
          Editar esta página en GitHub
        </a>
        <a
          href={newIssueUrl(`docs: ${title}`)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-muted-foreground no-underline hover:text-foreground"
        >
          <CircleAlert className="size-3.5" aria-hidden />
          Reportar un issue
        </a>
      </div>
      {(prev || next) && (
        <nav aria-label="Paginación" className="grid gap-3 sm:grid-cols-2">
          {prev && <PagerCard page={prev} direction="prev" />}
          {next && <PagerCard page={next} direction="next" />}
        </nav>
      )}
    </footer>
  )
}
