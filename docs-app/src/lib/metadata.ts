// @ts-expect-error Vite's native config loader requires the explicit TypeScript extension.
import { DOC_PAGES } from "./registry.ts"

export type PageMetadata = {
  path: string
  title: string
  description: string
}

export const PUBLIC_PAGE_METADATA: PageMetadata[] = [
  {
    path: "/",
    title: "React Tiptap Editor | Markdown editor for React",
    description:
      "Feature-rich Tailwind-styled Tiptap editor with markdown I/O, preview, and optional streaming preview for LLM output.",
  },
  ...DOC_PAGES.map((page) => ({
    path: `/docs/${page.slug}`,
    title: `${page.title} | React Tiptap Editor`,
    description: page.description,
  })),
]

export function getPageMetadata(pathname: string): PageMetadata & { noindex?: boolean } {
  const path = pathname.replace(/\/+$/, "") || "/"
  return (
    PUBLIC_PAGE_METADATA.find((page) => page.path === path) ?? {
      path,
      title: "Not found | React Tiptap Editor",
      description: "The page you requested does not exist.",
      noindex: true,
    }
  )
}