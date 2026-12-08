import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { defineConfig, type Plugin } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { dirname, resolve } from "node:path"
// @ts-expect-error Vite's native config loader requires the TypeScript extension.
import { PUBLIC_PAGE_METADATA } from "./docs-app/src/lib/metadata.ts"

const projectRoot = import.meta.dirname
const root = resolve(projectRoot, "docs-app")
const outDir = resolve(projectRoot, "docs-dist")
const packageMetadata = JSON.parse(readFileSync(resolve(import.meta.dirname, "package.json"), "utf8")) as {
  homepage?: string
  repository: { url: string }
}

function spaFallback(): Plugin {
  return {
    name: "docs-spa-404-fallback",
    apply: "build",
    closeBundle() {
      const indexHtml = readFileSync(resolve(outDir, "index.html"), "utf8")
      const fallbackHtml = indexHtml.replace(
        "</head>",
        '    <meta name="robots" content="noindex, follow" />\n  </head>'
      )
      writeFileSync(resolve(outDir, "404.html"), fallbackHtml)
    },
  }
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
}

function replaceTag(html: string, needle: string, replacement: string) {
  const match = html.indexOf(needle)
  if (match < 0) return html
  const start = html.lastIndexOf("<", match)
  const end = html.indexOf(">", match)
  if (start < 0 || end < 0) return html
  return `${html.slice(0, start)}${replacement}${html.slice(end + 1)}`
}

function replaceMeta(html: string, attribute: "name" | "property", key: string, content: string) {
  return replaceTag(html, `${attribute}="${key}"`, `<meta ${attribute}="${key}" content="${escapeHtml(content)}" />`)
}

function docsArtifacts(): Plugin {
  return {
    name: "docs-static-seo-artifacts",
    apply: "build",
    closeBundle() {
      const [owner] = (process.env.GITHUB_REPOSITORY ?? "").split("/")
      const homepage = packageMetadata.homepage ?? "https://caeher.github.io/react-tiptap-editor/"
      const origin = owner ? `https://${owner}.github.io/` : `${new URL(homepage).origin}/`
      const siteRoot = new URL(pagesBase().slice(1), origin)
      const imageUrl = new URL("og-image.png", siteRoot).href
      const indexHtml = readFileSync(resolve(outDir, "index.html"), "utf8")
      const entries = PUBLIC_PAGE_METADATA.map(({ path, title, description }) => {
        const location = new URL(path.slice(1), siteRoot).href
        if (path !== "/") {
          let routeHtml = indexHtml
          const titleStart = routeHtml.indexOf("<title>")
          const titleEnd = routeHtml.indexOf("</title>", titleStart)
          if (titleStart >= 0 && titleEnd >= 0) {
            routeHtml = `${routeHtml.slice(0, titleStart)}<title>${escapeHtml(title)}</title>${routeHtml.slice(titleEnd + 8)}`
          }
          routeHtml = replaceMeta(routeHtml, "name", "description", description)
          routeHtml = replaceMeta(routeHtml, "property", "og:title", title)
          routeHtml = replaceMeta(routeHtml, "property", "og:description", description)
          routeHtml = replaceMeta(routeHtml, "property", "og:url", location)
          routeHtml = replaceMeta(routeHtml, "property", "og:image", imageUrl)
          routeHtml = replaceMeta(routeHtml, "name", "twitter:title", title)
          routeHtml = replaceMeta(routeHtml, "name", "twitter:description", description)
          routeHtml = replaceMeta(routeHtml, "name", "twitter:image", imageUrl)
          routeHtml = replaceTag(routeHtml, 'rel="canonical"', `<link rel="canonical" href="${escapeHtml(location)}" />`)
          const outputPath = resolve(outDir, path.slice(1), "index.html")
          mkdirSync(dirname(outputPath), { recursive: true })
          writeFileSync(outputPath, routeHtml)
        }
        return `  <url><loc>${location}</loc></url>`
      })
      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...entries,
        "</urlset>",
        "",
      ].join("\n")
      writeFileSync(resolve(outDir, "sitemap.xml"), xml)
    },
  }
}

function pagesBase(): string {
  const repo = process.env.GITHUB_REPOSITORY
  if (repo) {
    const name = repo.split("/")[1]
    if (name) return `/${name}/`
  }
  return "/react-tiptap-editor/"
}

export default defineConfig({
  root,
  plugins: [react(), tailwindcss(), spaFallback(), docsArtifacts()],
  base: pagesBase(),
  resolve: {
    alias: [
      ...['math', 'chemistry', 'diagrams', 'citations', 'footnotes', 'figures', 'cross-references', 'toc', 'callouts'].flatMap((plugin) => [
        {
          find: `@caeher/react-tiptap-editor/plugins/${plugin}/style`,
          replacement: resolve(projectRoot, plugin === 'math' ? 'src/plugins/math.css' : plugin === 'citations' ? 'src/plugins/citations.css' : plugin === 'footnotes' ? 'src/plugins/footnotes.css' : plugin === 'toc' ? 'src/plugins/toc.css' : 'src/plugins/plugin.css'),
        },
        {
          find: `@caeher/react-tiptap-editor/plugins/${plugin}`,
          replacement: resolve(projectRoot, `src/plugin-entries/${plugin}.${plugin === 'math' || plugin === 'citations' ? 'tsx' : 'ts'}`),
        },
      ]),
      {
        find: "@caeher/react-tiptap-editor/streaming/style",
        replacement: resolve(projectRoot, "src/streaming/streaming.css"),
      },
      {
        find: "@caeher/react-tiptap-editor/streaming",
        replacement: resolve(projectRoot, "src/streaming/index.ts"),
      },
      {
        find: "@caeher/react-tiptap-editor/style",
        replacement: resolve(projectRoot, "src/components/editor/editor.css"),
      },
      {
        find: "@caeher/react-tiptap-editor",
        replacement: resolve(projectRoot, "src/index.ts"),
      },
    ],
  },
  build: {
    outDir: "../docs-dist",
    emptyOutDir: true,
  },
})
