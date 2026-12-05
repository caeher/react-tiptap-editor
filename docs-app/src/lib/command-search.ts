import changelog from "../../../CHANGELOG.md?raw"
import { DOC_PAGES, docPath, type PageStatus } from "./registry"
import { sectionId } from "./sections"

export type CommandGroup = "Getting started" | "Editor" | "Streaming" | "Reference"

export type CommandSearchItem = {
  id: string
  path: string
  title: string
  description: string
  category: string
  status?: PageStatus
  group: CommandGroup
  kind: "page" | "heading"
  pageTitle?: string
}

const DOC_HEADINGS: Record<string, string[]> = {
  introduction: ["What it is", "Features", "When to use it", "Next steps"],
  installation: ["Peer dependencies", "Install", "Tailwind CSS 4", "Streaming (optional)"],
  "quick-start": ["Controlled editor", "Import styles"],
  editor: ["Live example", "Props"],
  preview: ["Live example", "Theme note"],
  configuration: ["Features", "Theme"],
  images: ["Modes"],
  "code-blocks": ["Shiki", "Disable code blocks"],
  markdown: ["Supported constructs"],
  "streaming-overview": ["Concepts", "Installation"],
  "streaming-session": ["Hooks", "Push API"],
  "streaming-handoff": ["Handoff", "Insertion"],
  "streaming-compatibility": ["Matrix"],
  "api-reference": ["Editor", "Preview", "Streaming"],
  changelog: [],
}

function uniqueMarkdownHeadings(source: string) {
  const usedIds = new Map<string, number>()
  return [...source.matchAll(/^#{1,4}\s+(.*)$/gm)].map((match) => {
    const title = match[1].trim()
    const base = sectionId(title) || "section"
    const count = usedIds.get(base) ?? 0
    usedIds.set(base, count + 1)
    return { title, id: count ? `${base}-${count}` : base }
  })
}

function createPageItems(): CommandSearchItem[] {
  return DOC_PAGES.map((page) => ({
    id: `page:${docPath(page.slug)}`,
    path: docPath(page.slug),
    title: page.title,
    description: page.description,
    category: page.category,
    status: page.status,
    group: page.category as CommandGroup,
    kind: "page" as const,
  }))
}

function createHeadingItems(pages: CommandSearchItem[]): CommandSearchItem[] {
  const items: CommandSearchItem[] = []
  const pageByPath = new Map(pages.map((page) => [page.path, page]))

  for (const page of DOC_PAGES) {
    const entry = pageByPath.get(docPath(page.slug))!
    const source = page.slug === "changelog" ? changelog.replace(/^#\s+Changelog\s*/i, "") : undefined
    const headings = source
      ? uniqueMarkdownHeadings(source)
      : (DOC_HEADINGS[page.slug] ?? []).map((title) => ({ title, id: sectionId(title) }))
    items.push(
      ...headings.map((heading) => ({
        id: `heading:${entry.path}#${heading.id}`,
        path: `${entry.path}#${heading.id}`,
        title: heading.title,
        description: entry.title,
        category: entry.category,
        group: entry.group,
        kind: "heading" as const,
        pageTitle: entry.title,
      }))
    )
  }

  return items
}

export const COMMAND_PAGE_INDEX = createPageItems()
export const COMMAND_HEADING_INDEX = createHeadingItems(COMMAND_PAGE_INDEX)

function normalize(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "")
}

export function searchCommandItems(query: string): CommandSearchItem[] {
  const normalizedQuery = normalize(query.trim())
  if (!normalizedQuery) return COMMAND_PAGE_INDEX

  const pageMatches = COMMAND_PAGE_INDEX.filter((item) =>
    normalize(`${item.title} ${item.description} ${item.category} ${item.path}`).includes(normalizedQuery)
  )
  const headingMatches = COMMAND_HEADING_INDEX.filter((item) =>
    normalize(`${item.title} ${item.pageTitle} ${item.category}`).includes(normalizedQuery)
  )
  const seen = new Set(pageMatches.map((item) => item.path))
  return [...pageMatches, ...headingMatches.filter((item) => !seen.has(item.path))]
}