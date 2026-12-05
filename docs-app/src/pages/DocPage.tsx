import { useParams } from "react-router"
import { PageFooter } from "../components/PageFooter"
import { PageHeader } from "../components/PageHeader"
import { DOC_CONTENT } from "../content/docs"
import { findDocPage } from "../lib/registry"
import { NotFoundPage } from "./NotFoundPage"

export function DocPage() {
  const { slug } = useParams()
  const page = findDocPage(slug)
  const Content = slug ? DOC_CONTENT[slug] : undefined
  if (!page || !Content) return <NotFoundPage />
  return (
    <article>
      <PageHeader eyebrow={page.category} title={page.title} description={page.description} status={page.status} />
      <Content />
      <PageFooter
        title={page.title}
        sourcePath={page.slug === "changelog" ? "CHANGELOG.md" : "docs-app/src/content/docs.tsx"}
      />
    </article>
  )
}
