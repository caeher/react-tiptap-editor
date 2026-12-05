import { Link } from "react-router"
import { Button } from "@caeher/ui"
import { PageHeader } from "../components/PageHeader"

export function NotFoundPage() {
  return (
    <div className="grid gap-6 pb-10">
      <PageHeader eyebrow="404" title="Página no encontrada" description="La ruta que buscas no existe o se movió." />
      <div className="flex gap-3">
        <Button asChild size="sm">
          <Link to="/">Inicio</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link to="/components">Componentes</Link>
        </Button>
      </div>
    </div>
  )
}
