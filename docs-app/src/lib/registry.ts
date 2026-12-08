export type PageStatus = "new" | "beta"

export type DocCategory =
  | "Getting started"
  | "Editor"
  | "Plugins"
  | "Streaming"
  | "Reference"

export type RegistryEntry<C extends string = string> = {
  slug: string
  title: string
  description: string
  category: C
  status?: PageStatus
}

export const DOC_PAGES: RegistryEntry<DocCategory>[] = [
  {
    slug: "introduction",
    title: "Introduction",
    description: "What @caeher/react-tiptap-editor is and how markdown flows through the editor.",
    category: "Getting started",
  },
  {
    slug: "installation",
    title: "Installation",
    description: "Install the package with all runtime dependencies and configure Tailwind v4.",
    category: "Getting started",
  },
  {
    slug: "quick-start",
    title: "Quick start",
    description: "Controlled Editor with markdown state in a few lines.",
    category: "Getting started",
  },
  {
    slug: "editor",
    title: "Editor",
    description: "Toolbar, bubble menu, slash commands, and Editor props.",
    category: "Editor",
  },
  {
    slug: "preview",
    title: "Content preview",
    description: "Read-only ContentEditorPreview with the same rendering stack.",
    category: "Editor",
  },
  {
    slug: "plugins",
    title: "Plugins",
    description: "Versioned plugin contract, isolated routes, capability matrix, and remount behavior.",
    category: "Plugins",
  },
  {
    slug: "configuration",
    title: "Configuration",
    description: "EditorConfig features, theme, images, and custom slash items.",
    category: "Editor",
  },
  {
    slug: "images",
    title: "Images",
    description: "URL, upload, and disabled image modes.",
    category: "Editor",
  },
  {
    slug: "code-blocks",
    title: "Code blocks",
    description: "Shiki highlighting in the editor and preview.",
    category: "Editor",
  },
  {
    slug: "markdown",
    title: "Markdown",
    description: "Supported markdown constructs and serialization behavior.",
    category: "Editor",
  },
  {
    slug: "streaming-overview",
    title: "Streaming overview",
    description: "Optional streaming entry, transport, session, and preview.",
    category: "Streaming",
    status: "beta",
  },
  {
    slug: "streaming-session",
    title: "Session API",
    description: "useStreamingSession, push deltas, consume, and cancel.",
    category: "Streaming",
    status: "beta",
  },
  {
    slug: "streaming-handoff",
    title: "Handoff and insertion",
    description: "Accept generated markdown and insert at selection.",
    category: "Streaming",
    status: "beta",
  },
  {
    slug: "streaming-compatibility",
    title: "Compatibility",
    description: "Preview versus Editor construct matrix.",
    category: "Streaming",
    status: "beta",
  },
  {
    slug: "api-reference",
    title: "API reference",
    description: "Editor, preview, and streaming props and exports.",
    category: "Reference",
  },
  {
    slug: "changelog",
    title: "Changelog",
    description: "Release history for the package.",
    category: "Reference",
  },
]

export const DOC_CATEGORIES: DocCategory[] = [
  "Getting started",
  "Editor",
  "Plugins",
  "Streaming",
  "Reference",
]

export function findDocPage(slug: string | undefined) {
  return DOC_PAGES.find((p) => p.slug === slug)
}

export function docPath(slug: string) {
  return `/docs/${slug}`
}

export type SearchResult = RegistryEntry<DocCategory> & { path: string; kind: "doc" }

export type NavGroup = { title: string; items: SearchResult[] }

export const NAV_GROUPS: NavGroup[] = DOC_CATEGORIES.map((category) => ({
  title: category,
  items: DOC_PAGES.filter((p) => p.category === category).map((p) => ({
    ...p,
    path: docPath(p.slug),
    kind: "doc" as const,
  })),
})).filter((g) => g.items.length > 0)

export const SEARCH_INDEX: SearchResult[] = NAV_GROUPS.flatMap((g) => g.items)

export function findByPath(path: string) {
  return SEARCH_INDEX.find((p) => p.path === path)
}

function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
}

export function searchPages(query: string): SearchResult[] {
  const q = normalize(query.trim())
  if (!q) return SEARCH_INDEX
  return SEARCH_INDEX.filter((p) =>
    normalize(`${p.title} ${p.description} ${p.category} ${p.slug}`).includes(q)
  )
}
