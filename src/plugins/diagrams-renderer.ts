import type { MermaidConfig } from 'mermaid';
import type { Config } from 'dompurify';

export type DiagramTheme = 'light' | 'dark';
export type SupportedDiagramKind = 'flowchart' | 'sequence' | 'state' | 'er';

export interface DiagramDiagnostic {
  readonly code: 'empty' | 'size' | 'edges' | 'configuration' | 'action' | 'unsupported' | 'syntax';
  readonly message: string;
}

export interface DiagramRenderOptions {
  readonly source: string;
  readonly id: string;
  readonly theme: DiagramTheme;
  readonly maxInputLength: number;
  readonly maxEdges: number;
}

export const DIAGRAM_RENDER_DEBOUNCE_MS = 250;
const SECURITY_POLICY = 'strict-svg-v1';
const SVG_SANITIZE_OPTIONS: Config = {
  USE_PROFILES: { svg: true, svgFilters: false },
  FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed', 'image', 'a'],
  FORBID_ATTR: ['src', 'srcset'],
  ALLOW_UNKNOWN_PROTOCOLS: false,
};

type MermaidModule = typeof import('mermaid')['default'];
type DOMPurifyFactory = typeof import('dompurify')['default'];
type DOMPurifyInstance = ReturnType<DOMPurifyFactory>;

interface DiagramEngines {
  readonly mermaid: MermaidModule;
  readonly purifier: DOMPurifyInstance;
}

let enginePromise: Promise<DiagramEngines> | undefined;
let renderQueue: Promise<unknown> = Promise.resolve();
const renderCache = new Map<string, string>();
const MAX_CACHE_ENTRIES = 48;

function loadEngines(): Promise<DiagramEngines> {
  if (!enginePromise) {
    enginePromise = Promise.all([import('mermaid'), import('dompurify')]).then(([mermaidModule, purifierModule]) => {
      if (typeof window === 'undefined') throw new Error('Mermaid diagrams can only render in a browser.');
      return {
        mermaid: mermaidModule.default,
        purifier: (purifierModule.default as DOMPurifyFactory)(window),
      };
    }).catch((error: unknown) => {
      enginePromise = undefined;
      throw error;
    });
  }
  return enginePromise;
}

function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const result = renderQueue.then(work, work);
  renderQueue = result.then(() => undefined, () => undefined);
  return result;
}

function edgeCount(source: string, kind: SupportedDiagramKind | null): number {
  const connectors = kind === 'sequence'
    ? /(?:-->>|->>|--x|-x|--\)|-\)|<-->|<--|-->|->)/g
    : kind === 'er'
      ? /(?:\|\|--o|\|\|--\||\|o--|\}o--|\}\|--|--o\{|--\|\||--\|o|--\{)/g
      : /(?:<-->|<--|-->|--o|--x|o--|x--|\|\|--|--\|\||==>|-.->|<\.\.>|---)/g;
  return source.match(connectors)?.length ?? 0;
}

export function getSupportedDiagramKind(source: string): SupportedDiagramKind | null {
  const firstStatement = source.split(/\r?\n/).map((line) => line.trim()).find((line) => line && !line.startsWith('%%')) ?? '';
  if (/^(?:flowchart|graph)\s+(?:TB|TD|BT|RL|LR)\b/i.test(firstStatement)) return 'flowchart';
  if (/^sequenceDiagram\b/i.test(firstStatement)) return 'sequence';
  if (/^stateDiagram(?:-v2)?\b/i.test(firstStatement)) return 'state';
  if (/^erDiagram\b/i.test(firstStatement)) return 'er';
  return null;
}

export function inspectDiagramSource(source: string, options: { readonly maxInputLength: number; readonly maxEdges: number }): DiagramDiagnostic | null {
  if (!source.trim()) return { code: 'empty', message: 'Add Mermaid source to render this diagram.' };
  if (source.length > options.maxInputLength) {
    return { code: 'size', message: `Diagram source exceeds the ${options.maxInputLength.toLocaleString()} character limit.` };
  }
  if (edgeCount(source, getSupportedDiagramKind(source)) > options.maxEdges) {
    return { code: 'edges', message: `Diagram exceeds the ${options.maxEdges.toLocaleString()} edge limit.` };
  }
  if (/^\s*---\s*\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/.test(source)) {
    return { code: 'configuration', message: 'Mermaid frontmatter configuration is disabled; source is preserved.' };
  }
  if (/%%\s*\{[\s\S]*?\}%%/.test(source)) {
    return { code: 'configuration', message: 'Mermaid directives are disabled; source is preserved.' };
  }
  if (/(?:^|\n)\s*click\s+\S+/i.test(source) || /\b(?:href|callback)\s+(?:"|')/i.test(source)) {
    return { code: 'action', message: 'Mermaid links and actions are disabled; source is preserved.' };
  }
  if (!getSupportedDiagramKind(source)) {
    return { code: 'unsupported', message: 'This plugin supports flowchart, sequence, state, and ER diagrams. Source is preserved.' };
  }
  return null;
}

function replaceInternalReferences(root: SVGSVGElement, prefix: string): void {
  const idMap = new Map<string, string>();
  const counts = new Map<string, number>();
  for (const element of [root, ...Array.from(root.querySelectorAll<SVGElement>('[id]'))]) {
    const previous = element.getAttribute('id');
    if (previous) {
      const count = counts.get(previous) ?? 0;
      counts.set(previous, count + 1);
      const next = `${prefix}-${previous.replace(/[^a-zA-Z0-9_.-]/g, '-')}${count ? `-${count}` : ''}`;
      if (count === 0) idMap.set(previous, next);
      element.setAttribute('id', next);
    }
  }

  const rewrite = (value: string): string => {
    let result = value;
    for (const [previous, next] of idMap) {
      const escaped = previous.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      result = result.replace(new RegExp(`url\\(\\s*(['"]?)#${escaped}\\1\\s*\\)`, 'g'), `url(#${next})`);
      if (result === `#${previous}`) result = `#${next}`;
    }
    return result;
  };

  for (const element of [root, ...Array.from(root.querySelectorAll<SVGElement>('*'))]) {
    for (const attribute of Array.from(element.attributes)) {
      if (attribute.name === 'aria-labelledby' || attribute.name === 'aria-describedby') {
        element.setAttribute(attribute.name, attribute.value.split(/\s+/).map((id) => idMap.get(id) ?? id).join(' '));
      } else if (attribute.name === 'href' || attribute.name === 'xlink:href') {
        const href = attribute.value;
        if (href.startsWith('#')) element.setAttribute(attribute.name, rewrite(href));
        else element.removeAttribute(attribute.name);
      } else if (attribute.name.toLowerCase() === 'style' && /url\(\s*['"]?(?!#)/i.test(attribute.value)) {
        element.removeAttribute(attribute.name);
      } else {
        element.setAttribute(attribute.name, rewrite(attribute.value));
      }
    }
    if (element.tagName.toLowerCase() === 'style') {
      const css = element.textContent ?? '';
      if (/@import|url\(\s*['"]?(?!#)/i.test(css)) element.remove();
      else {
        let rewritten = css;
        for (const [previous, next] of idMap) {
          const escaped = previous.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          rewritten = rewritten.replace(new RegExp(`#${escaped}(?![\\w-])`, 'g'), `#${next}`);
        }
        element.textContent = rewritten;
      }
    }
  }
}

export function sanitizeMermaidSvg(svg: string, prefix: string, purifier: DOMPurifyInstance): string {
  const sanitized = purifier.sanitize(svg, SVG_SANITIZE_OPTIONS) as string;
  const parsed = new DOMParser().parseFromString(sanitized, 'image/svg+xml');
  if (parsed.querySelector('parsererror') || parsed.documentElement.localName.toLowerCase() !== 'svg') {
    throw new Error('Mermaid returned an invalid SVG document.');
  }
  const root = document.importNode(parsed.documentElement, true) as unknown as SVGSVGElement;
  for (const element of [root, ...Array.from(root.querySelectorAll<SVGElement>('*'))]) {
    for (const attribute of Array.from(element.attributes)) {
      if (/^on/i.test(attribute.name)) element.removeAttribute(attribute.name);
      if (/^(?:src|srcset)$/i.test(attribute.name)) element.removeAttribute(attribute.name);
      if (/^(?:href|xlink:href)$/i.test(attribute.name) && !attribute.value.startsWith('#')) element.removeAttribute(attribute.name);
      if (/url\(\s*['"]?(?!#)/i.test(attribute.value)) element.removeAttribute(attribute.name);
    }
    if (element.tagName.toLowerCase() === 'style' && /@import|url\(\s*['"]?(?!#)/i.test(element.textContent ?? '')) element.remove();
  }
  replaceInternalReferences(root, prefix.replace(/[^a-zA-Z0-9_.-]/g, '-'));
  root.setAttribute('role', 'img');
  root.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  root.removeAttribute('width');
  root.removeAttribute('height');
  return new XMLSerializer().serializeToString(root);
}

function themeConfig(theme: DiagramTheme, maxInputLength: number, maxEdges: number): MermaidConfig {
  return {
    startOnLoad: false,
    securityLevel: 'strict',
    htmlLabels: false,
    maxTextSize: maxInputLength,
    maxEdges,
    theme: theme === 'dark' ? 'dark' : 'default',
    flowchart: { htmlLabels: false, useMaxWidth: true },
    sequence: { useMaxWidth: true },
    er: { useMaxWidth: true },
  };
}

export async function renderMermaidDiagram(options: DiagramRenderOptions): Promise<string> {
  const diagnostic = inspectDiagramSource(options.source, options);
  if (diagnostic) throw new Error(diagnostic.message);
  const cacheKey = `${SECURITY_POLICY}\0${options.theme}\0${options.source}`;

  return enqueue(async () => {
    const { mermaid, purifier } = await loadEngines();
    mermaid.initialize(themeConfig(options.theme, options.maxInputLength, options.maxEdges));
    const cached = renderCache.get(cacheKey);
    if (cached) return sanitizeMermaidSvg(cached, options.id, purifier);

    await mermaid.parse(options.source);
    const result = await mermaid.render(options.id, options.source);
    const safe = sanitizeMermaidSvg(result.svg, options.id, purifier);
    renderCache.set(cacheKey, safe);
    if (renderCache.size > MAX_CACHE_ENTRIES) renderCache.delete(renderCache.keys().next().value as string);
    return safe;
  });
}

/** Test utility: pending work is still serialized, and one failure cannot poison later renders. */
export function enqueueDiagramRender<T>(work: () => Promise<T>): Promise<T> {
  return enqueue(work);
}
