import pkg from "../../../package.json"

const repoUrl = pkg.repository.url.replace(/^git\+/, "").replace(/\.git$/, "")

export const BASENAME = import.meta.env.BASE_URL.replace(/\/$/, "")

export function withBase(path: string): string {
  return `${BASENAME}${path.startsWith("/") ? path : `/${path}`}`
}

export const SITE_LINKS = {
  npm: "https://www.npmjs.com/package/@caeher/react-tiptap-editor",
  repo: repoUrl,
  issues: pkg.bugs?.url ?? `${repoUrl}/issues`,
} as const

export const NAV_LINKS = [
  { label: "Docs", href: withBase("/docs/introduction") },
  { label: "Changelog", href: withBase("/docs/changelog") },
]

export function editUrl(filePath: string): string {
  return `${repoUrl}/edit/main/${filePath}`
}

export function newIssueUrl(title: string): string {
  const base = SITE_LINKS.issues.replace(/\/$/, "")
  return `${base}/new?title=${encodeURIComponent(title)}`
}

export function sourceUrl(filePath: string): string {
  return `${repoUrl}/blob/main/${filePath}`
}