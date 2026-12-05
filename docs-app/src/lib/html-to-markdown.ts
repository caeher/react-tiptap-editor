const IGNORED_TAGS = new Set(["button", "input", "select", "textarea", "script", "style", "svg", "nav", "footer"])
const BLOCK_TAGS = new Set([
  "article",
  "blockquote",
  "dd",
  "details",
  "div",
  "dl",
  "dt",
  "figure",
  "header",
  "hr",
  "li",
  "main",
  "ol",
  "p",
  "section",
  "table",
  "ul",
])

function normalizeInline(value: string) {
  return value.replace(/\s+/g, " ").trim()
}

function codeFence(value: string) {
  const longest = Math.max(0, ...[...value.matchAll(/`+/g)].map((match) => match[0].length))
  return "`".repeat(Math.max(3, longest + 1))
}

function markdown(node: Node, listDepth = 0): string {
  if (node.nodeType === 3) return node.textContent ?? ""
  if (node.nodeType !== 1) return [...node.childNodes].map((child) => markdown(child, listDepth)).join("")

  const element = node as HTMLElement
  const tag = element.tagName.toLowerCase()
  if (
    IGNORED_TAGS.has(tag) ||
    element.hidden ||
    element.getAttribute("aria-hidden") === "true" ||
    element.getAttribute("role") === "status" ||
    element.classList.contains("sr-only") ||
    element.hasAttribute("data-copy-page-ignore")
  ) {
    return ""
  }

  if (element.hasAttribute("data-copy-page-code")) {
    const source = element.getAttribute("data-copy-page-code") ?? ""
    const fence = codeFence(source)
    return `\n\n${fence}tsx\n${source.trim()}\n${fence}\n\n`
  }
  if (tag === "pre") {
    const source = element.textContent?.replace(/\n+$/, "") ?? ""
    const fence = codeFence(source)
    return `\n\n${fence}\n${source}\n${fence}\n\n`
  }
  if (/^h[1-6]$/.test(tag)) {
    const level = Number(tag[1])
    return `\n\n${"#".repeat(level)} ${normalizeInline(children(element, listDepth))}\n\n`
  }
  if (tag === "br") return "\n"
  if (tag === "hr") return "\n\n---\n\n"
  if (tag === "code") {
    const value = normalizeInline(element.textContent ?? "")
    if (!value) return ""
    const longest = Math.max(0, ...[...value.matchAll(/`+/g)].map((match) => match[0].length))
    const fence = "`".repeat(longest + 1)
    const padding = value.startsWith("`") || value.endsWith("`") ? " " : ""
    return `${fence}${padding}${value}${padding}${fence}`
  }
  if (tag === "a") {
    const label = normalizeInline(children(element, listDepth))
    const href = element.getAttribute("href")
    return href && label ? `[${label}](${href})` : label
  }
  if (tag === "li") {
    const siblings = element.parentElement ? [...element.parentElement.children] : []
    const index = siblings.indexOf(element)
    const marker = element.parentElement?.tagName.toLowerCase() === "ol" ? `${index + 1}.` : "-"
    const indent = "  ".repeat(listDepth)
    const content = children(element, listDepth + 1).trim().replace(/\n{2,}/g, "\n")
    return `${indent}${marker} ${content}\n`
  }
  if (tag === "ul" || tag === "ol") return `\n${children(element, listDepth).trimEnd()}\n\n`
  if (tag === "blockquote") {
    const content = children(element, listDepth).trim()
    return `\n\n${content.split("\n").map((line) => `> ${line}`).join("\n")}\n\n`
  }
  if (tag === "table") return `\n\n${tableMarkdown(element)}\n\n`

  const content = children(element, listDepth)
  return BLOCK_TAGS.has(tag) ? `\n${content}\n` : content
}

function children(element: Element, listDepth: number) {
  let previousNode: Node | undefined
  let previousInline = false
  let previousValue = ""
  return [...element.childNodes].map((child) => {
    const value = markdown(child, listDepth)
    const inline = isInlineElement(child)
    const before = previousNode?.nodeType === 1 ? previousNode.textContent ?? "" : previousValue
    const after = child.nodeType === 1 ? child.textContent ?? "" : value
    const separator =
      inline &&
      previousInline &&
      /[\p{L}\p{N}_]$/u.test(before.trimEnd()) &&
      /^[\p{L}\p{N}_]/u.test(after.trimStart()) &&
      !/\s$/.test(previousValue) &&
      !/^\s/.test(value)
        ? " "
        : ""
    previousNode = child
    previousInline = inline
    previousValue = value
    return `${separator}${value}`
  }).join("")
}

function isInlineElement(node: Node) {
  if (node.nodeType !== 1) return false
  const tag = (node as Element).tagName.toLowerCase()
  return !BLOCK_TAGS.has(tag) && !/^h[1-6]$/.test(tag) && !["pre", "ul", "ol", "table", "br", "hr"].includes(tag)
}

function tableMarkdown(table: Element) {
  const rows = [...table.querySelectorAll("tr")].map((row) =>
    [...row.querySelectorAll("th, td")].map((cell) => normalizeInline(cell.textContent ?? "").replace(/\|/g, "\\|"))
  )
  if (!rows.length) return ""
  const width = Math.max(...rows.map((row) => row.length))
  const format = (row: string[]) => `| ${Array.from({ length: width }, (_, index) => row[index] ?? "").join(" | ")} |`
  const header = format(rows[0])
  const separator = format(Array.from({ length: width }, () => "---"))
  return [header, separator, ...rows.slice(1).map(format)].join("\n")
}

/** Convierte el contenido semántico de una página a Markdown y omite sus controles de interfaz. */
export function htmlToMarkdown(root: ParentNode): string {
  return [...root.childNodes]
    .map((node) => markdown(node))
    .join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}
