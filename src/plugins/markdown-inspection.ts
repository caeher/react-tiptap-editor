import type { EditorPlugin, PluginMarkdownDiagnostic } from './types';

export interface PluginSyntaxPresence {
  readonly id: string;
  readonly citationSource?: {
    readonly mode: 'external' | 'embedded';
    readonly isReady: () => boolean;
  };
}

interface SyntaxMatch extends PluginMarkdownDiagnostic {
  readonly block: boolean;
  readonly targetId?: string;
  readonly targetPlugin?: string;
}

const KNOWN_FENCES: Readonly<Record<string, string>> = {
  smiles: 'chemistry',
  mermaid: 'diagrams',
  bibliography: 'citations',
  toc: 'toc',
};

const DIRECTIVES: Readonly<Record<string, string>> = {
  figure: 'figures',
  table: 'figures',
  callout: 'callouts',
  theorem: 'callouts',
  proof: 'callouts',
};

function targetPluginForId(targetId: string): string | undefined {
  const prefix = targetId.slice(0, targetId.indexOf(':'));
  const providers: Readonly<Record<string, string>> = {
    sec: 'cross-references', eq: 'math', fig: 'figures', tbl: 'figures', thm: 'callouts',
    math: 'math', figure: 'figures', table: 'figures', theorem: 'callouts', callout: 'callouts', proof: 'callouts',
  };
  return providers[prefix];
}

function sourceTargetCount(source: string, targetId: string): number {
  const separator = targetId.indexOf(':');
  if (separator < 0) return 0;
  const prefix = targetId.slice(0, separator);
  const id = targetId.slice(separator + 1);
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = prefix === 'sec'
    ? new RegExp(`^ {0,3}#{1,4}\\s+.*\\{#sec:${escapedId}\\}[ \\t]*$`)
    : prefix === 'eq'
      ? new RegExp(`^\\$\\$[ \\t]+\\{#eq:${escapedId}\\}[ \\t]*$`)
      : prefix === 'fig'
        ? new RegExp(`^ {0,3}:{3,}figure[ \\t]+\\{#fig:${escapedId}\\}[ \\t]*$`)
        : prefix === 'tbl'
          ? new RegExp(`^ {0,3}:{3,}table[ \\t]+\\{#tbl:${escapedId}\\}[ \\t]*$`)
        : prefix === 'thm'
          ? new RegExp(`^ {0,3}:{3,}(?:theorem|callout)[ \\t]+\\{#thm:${escapedId}\\}[ \\t]*$`)
          : null;
  if (!pattern) return 0;

  let count = 0;
  let fence: { marker: string; length: number } | undefined;
  for (const line of source.split(/\r?\n/)) {
    if (fence) {
      if (new RegExp(`^ {0,3}${fence.marker}{${fence.length},}[ \\t]*$`).test(line)) fence = undefined;
      continue;
    }
    const opening = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (opening) { fence = { marker: opening[1][0], length: opening[1].length }; continue; }
    if (pattern.test(line)) count += 1;
  }
  return count;
}

function hasPlugin(plugins: readonly PluginSyntaxPresence[], id: string, markdown = ''): boolean {
  const plugin = plugins.find((plugin) => plugin.id === id);
  if (!plugin) return false;
  if (id !== 'citations') return true;
  const source = plugin.citationSource;
  if (!source?.isReady()) return false;
  if (source.mode === 'external') return true;
  return [...markdown.matchAll(/^ {0,3}(?:`{3,}|~{3,})[ \t]*bibliography[ \t]+(?:bibtex|csl-json)[^\n]*$/gim)].length === 1;
}

function lineEnd(source: string, from: number): number {
  const index = source.indexOf('\n', from);
  return index < 0 ? source.length : index + 1;
}

function footnoteDefinitionEnd(source: string, start: number): number {
  const openingEnd = lineEnd(source, start);
  let cursor = openingEnd;
  let lastContinuationEnd = openingEnd;
  while (cursor < source.length) {
    const end = lineEnd(source, cursor);
    const line = source.slice(cursor, end).replace(/\r?\n$/, '');
    if (/^[ \t]*$/.test(line)) {
      cursor = end;
      continue;
    }
    if (!(line.startsWith('\t') || /^ {4}/.test(line))) break;
    lastContinuationEnd = end;
    cursor = end;
  }
  return Math.max(openingEnd, lastContinuationEnd);
}

function sourceAt(source: string, from: number, to: number): string {
  return source.slice(from, to);
}

function findFenceEnd(source: string, opener: RegExpMatchArray, afterOpen: number): number {
  const fence = opener[1];
  const marker = fence[0];
  const count = fence.length;
  let cursor = afterOpen;
  while (cursor < source.length) {
    const end = lineEnd(source, cursor);
    const line = source.slice(cursor, end).replace(/\r?\n$/, '');
    const closing = new RegExp(`^ {0,3}${marker === '`' ? '`' : '~'}{${count},}\\s*$`);
    if (closing.test(line)) return end;
    cursor = end;
  }
  return source.length;
}

function findDirectiveEnd(source: string, afterOpen: number, kind: string): number {
  let depth = 1;
  let cursor = afterOpen;
  while (cursor < source.length) {
    const end = lineEnd(source, cursor);
    const line = source.slice(cursor, end).replace(/\r?\n$/, '');
    const fence = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fence) {
      const fenceEnd = findFenceEnd(source, fence, end);
      cursor = fenceEnd;
      continue;
    }
    if (/^\s*:::\s*$/.test(line)) {
      depth -= 1;
      if (depth === 0) return end;
    } else if (new RegExp(`^\\s*:::${kind}(?:\\s|$)`).test(line)) {
      depth += 1;
    }
    cursor = end;
  }
  return source.length;
}

function inlineMatch(source: string, start: number): Omit<SyntaxMatch, 'block'> | null {
  const tail = source.slice(start);
  let match: RegExpExecArray | null = null;
  let requiredPlugin = '';
  let kind = '';

  if (tail.startsWith('$$')) {
    const close = source.indexOf('$$', start + 2);
    const end = close < 0 ? source.length : close + 2;
    match = [source.slice(start, end)] as unknown as RegExpExecArray;
    requiredPlugin = 'math';
    kind = 'math-block';
  } else if (tail.startsWith('$') && !tail.startsWith('$$')) {
    const close = source.indexOf('$', start + 1);
    if (close < 0) {
      match = [source.slice(start)] as unknown as RegExpExecArray;
      requiredPlugin = 'math';
      kind = 'math-inline';
    } else if (close > start + 1 && !/[\s$]/.test(source[start + 1]) && !/[\s$]/.test(source[close - 1])) {
      match = [source.slice(start, close + 1)] as unknown as RegExpExecArray;
      requiredPlugin = 'math';
      kind = 'math-inline';
    }
  } else if ((match = /^\[@([a-z][a-z0-9-]*:[A-Za-z0-9_-]+)\]/.exec(tail))) {
    requiredPlugin = 'cross-references';
    kind = 'cross-reference';
  } else if ((match = /^\[(?:-?@)[^\]\n]+\]/.exec(tail))) {
    requiredPlugin = 'citations';
    kind = 'citation';
  } else if ((tail.startsWith('[@') || tail.startsWith('[-@')) && !tail.includes(']')) {
    match = [tail.split('\n', 1)[0]] as unknown as RegExpExecArray;
    requiredPlugin = 'citations';
    kind = 'citation';
  } else if ((match = /^\[\^[^\]\n]+\]/.exec(tail))) {
    requiredPlugin = 'footnotes';
    kind = 'footnote';
  } else if (tail.startsWith('[^') && !tail.includes(']')) {
    match = [tail.split('\n', 1)[0]] as unknown as RegExpExecArray;
    requiredPlugin = 'footnotes';
    kind = 'footnote';
  } else if ((match = /^\{#(sec|eq|fig|tbl|thm|math|figure|table|callout|theorem|proof):([A-Za-z0-9_-]+)\}/.exec(tail))) {
    requiredPlugin = targetPluginForId(`${match[1]}:${match[2]}`) ?? 'cross-references';
    kind = 'target-label';
  } else if (/^\{#(?:sec|eq|fig|tbl|thm|math|figure|table|callout|theorem|proof):/.test(tail) && !tail.includes('}')) {
    match = [tail.split('\n', 1)[0]] as unknown as RegExpExecArray;
    requiredPlugin = 'cross-references';
    kind = 'target-label';
  }

  if (!match) return null;
  const tokenSource = match[0];
  return {
    kind,
    requiredPlugin,
    ...(kind === 'cross-reference' ? { targetId: match?.[1] } : {}),
    ...(kind === 'cross-reference' ? { targetPlugin: targetPluginForId(match?.[1] ?? '') } : {}),
    range: { start, end: start + tokenSource.length },
    source: tokenSource,
    message: `Requires the ${requiredPlugin} plugin; the original Markdown source is preserved.`,
  };
}

function escapedAt(source: string, index: number): boolean {
  let slashes = 0;
  for (let cursor = index - 1; cursor >= 0 && source[cursor] === '\\'; cursor -= 1) slashes += 1;
  return slashes % 2 === 1;
}

function skipCodeSpan(source: string, index: number): number | null {
  if (source[index] !== '`') return null;
  let run = 1;
  while (source[index + run] === '`') run += 1;
  const close = source.indexOf('`'.repeat(run), index + run);
  if (close < 0) return null;
  return close + run;
}

function scanInline(source: string, from: number, to: number, plugins: readonly PluginSyntaxPresence[]): SyntaxMatch[] {
  const result: SyntaxMatch[] = [];
  let cursor = from;
  while (cursor < to) {
    if (escapedAt(source, cursor)) {
      cursor += 1;
      continue;
    }
    const codeEnd = skipCodeSpan(source, cursor);
    if (codeEnd !== null) {
      cursor = codeEnd;
      continue;
    }
    const match = inlineMatch(source, cursor);
    if (match && match.range.end <= to) {
      let requiredPlugin = match.requiredPlugin;
      let message: string | undefined;
      if (!hasPlugin(plugins, requiredPlugin, source)) {
        message = requiredPlugin === 'citations'
          ? 'Requires the citations plugin and a reference source; the original Markdown source is preserved.'
          : `Requires the ${requiredPlugin} plugin; the original Markdown source is preserved.`;
      } else if (match.targetId) {
        const targetPlugin = match.targetPlugin;
        if (targetPlugin && !hasPlugin(plugins, targetPlugin, source)) {
          requiredPlugin = targetPlugin;
          message = `Cross-reference ${match.targetId} needs the ${targetPlugin} target provider; its source remains pending.`;
        } else {
          const count = sourceTargetCount(source, match.targetId);
          if (count === 0) message = `Cross-reference target ${match.targetId} is missing; its source remains pending.`;
          else if (count > 1) message = `Cross-reference target ${match.targetId} is duplicated; its source is ambiguous.`;
        }
      }
      if (message) result.push({ ...match, requiredPlugin, message, block: false });
      cursor = match.range.end;
      continue;
    }
    cursor += 1;
  }
  return result;
}

/** Lightweight syntax inspection shared with the isolated streaming entry. */
export function inspectPluginMarkdown(
  source: string,
  plugins: readonly (PluginSyntaxPresence | EditorPlugin)[] = [],
): PluginMarkdownDiagnostic[] {
  const result: SyntaxMatch[] = [];
  const sourcePlugins = plugins as readonly PluginSyntaxPresence[];
  let cursor = 0;
  let inlineStart = 0;

  while (cursor < source.length) {
    const end = lineEnd(source, cursor);
    const line = source.slice(cursor, end).replace(/\r?\n$/, '');
    const fence = /^ {0,3}(`{3,}|~{3,})\s*([\w-]+)?[^\n]*$/.exec(line);
    if (fence) {
      result.push(...scanInline(source, inlineStart, cursor, sourcePlugins));
      const language = (fence[2] ?? '').toLowerCase();
      const afterOpen = end;
      const blockEnd = findFenceEnd(source, fence, afterOpen);
      const requiredPlugin = KNOWN_FENCES[language];
      if (requiredPlugin && !hasPlugin(sourcePlugins, requiredPlugin, source)) {
        const fullSource = sourceAt(source, cursor, blockEnd);
        result.push({
          kind: language,
          requiredPlugin,
          range: { start: cursor, end: blockEnd },
          source: fullSource,
          message: requiredPlugin === 'citations'
            ? 'Requires the citations plugin and a reference source; the original Markdown source is preserved.'
            : `Requires the ${requiredPlugin} plugin; the original Markdown source is preserved.`,
          block: true,
        });
      }
      cursor = blockEnd;
      inlineStart = cursor;
      continue;
    }

    const directive = /^ {0,3}:::(figure|table|callout|theorem|proof)(?:\s|$)/.exec(line);
    if (directive) {
      result.push(...scanInline(source, inlineStart, cursor, sourcePlugins));
      const requiredPlugin = DIRECTIVES[directive[1]];
      const blockEnd = findDirectiveEnd(source, end, directive[1]);
      if (!hasPlugin(sourcePlugins, requiredPlugin, source)) {
        result.push({
          kind: directive[1],
          requiredPlugin,
          range: { start: cursor, end: blockEnd },
          source: sourceAt(source, cursor, blockEnd),
          message: requiredPlugin === 'citations'
            ? 'Requires the citations plugin and a reference source; the original Markdown source is preserved.'
            : `Requires the ${requiredPlugin} plugin; the original Markdown source is preserved.`,
          block: true,
        });
      }
      cursor = blockEnd;
      inlineStart = cursor;
      continue;
    }

    const footnoteDefinition = /^ {0,3}\[\^([^\]\r\n]+)\]:/.exec(line);
    if (footnoteDefinition) {
      result.push(...scanInline(source, inlineStart, cursor, sourcePlugins));
      const blockEnd = footnoteDefinitionEnd(source, cursor);
      if (!hasPlugin(sourcePlugins, 'footnotes')) {
        result.push({
          kind: 'footnote',
          requiredPlugin: 'footnotes',
          range: { start: cursor, end: blockEnd },
          source: sourceAt(source, cursor, blockEnd),
          message: 'Requires the footnotes plugin; the original definition source is preserved.',
          block: true,
        });
      }
      cursor = blockEnd;
      inlineStart = cursor;
      continue;
    }

    if (/^\s*\$\$(?:[ \t]+\{#eq:[A-Za-z0-9_-]+\})?[ \t]*$/.test(line)) {
      result.push(...scanInline(source, inlineStart, cursor, sourcePlugins));
      let blockEnd = end;
      while (blockEnd < source.length) {
        const nextEnd = lineEnd(source, blockEnd);
        if (/^\s*\$\$\s*(?:\r?\n)?$/.test(source.slice(blockEnd, nextEnd))) {
          blockEnd = nextEnd;
          break;
        }
        blockEnd = nextEnd;
      }
      if (!hasPlugin(sourcePlugins, 'math')) {
        result.push({
          kind: 'math-block', requiredPlugin: 'math',
          range: { start: cursor, end: blockEnd }, source: sourceAt(source, cursor, blockEnd),
          message: 'Requires the math plugin; the original Markdown source is preserved.', block: true,
        });
      }
      cursor = blockEnd;
      inlineStart = cursor;
      continue;
    }
    cursor = end;
  }
  result.push(...scanInline(source, inlineStart, source.length, sourcePlugins));
  return result.map(({ kind, requiredPlugin, range, source: tokenSource, message }) => ({
    kind,
    requiredPlugin,
    range,
    source: tokenSource,
    message,
  }));
}

/** Internal lexer used by MarkdownIt rules; it never examines code tokens. */
export function matchPluginSyntaxAt(source: string, offset: number, mode: 'inline' | 'block') {
  if (mode === 'inline') {
    if (escapedAt(source, offset)) return null;
    const codeEnd = skipCodeSpan(source, offset);
    if (codeEnd !== null) return null;
    return inlineMatch(source, offset);
  }

  const lineStart = offset;
  const end = lineEnd(source, lineStart);
  const line = source.slice(lineStart, end).replace(/\r?\n$/, '');
  const fence = /^ {0,3}(`{3,}|~{3,})\s*(smiles|mermaid|bibliography|toc)\b[^\n]*$/.exec(line);
  if (fence) {
    const blockEnd = findFenceEnd(source, fence, end);
    return { kind: fence[2].toLowerCase(), requiredPlugin: KNOWN_FENCES[fence[2].toLowerCase()], range: { start: lineStart, end: blockEnd }, source: sourceAt(source, lineStart, blockEnd), message: '' };
  }
  const directive = /^ {0,3}:::(figure|table|callout|theorem|proof)(?:\s|$)/.exec(line);
  if (directive) {
    const blockEnd = findDirectiveEnd(source, end, directive[1]);
    return { kind: directive[1], requiredPlugin: DIRECTIVES[directive[1]], range: { start: lineStart, end: blockEnd }, source: sourceAt(source, lineStart, blockEnd), message: '' };
  }
  if (/^\s*\$\$(?:[ \t]+\{#eq:[A-Za-z0-9_-]+\})?[ \t]*$/.test(line)) {
    let blockEnd = end;
    while (blockEnd < source.length) {
      const nextEnd = lineEnd(source, blockEnd);
      if (/^\s*\$\$\s*(?:\r?\n)?$/.test(source.slice(blockEnd, nextEnd))) {
        blockEnd = nextEnd;
        break;
      }
      blockEnd = nextEnd;
    }
    return { kind: 'math-block', requiredPlugin: 'math', range: { start: lineStart, end: blockEnd }, source: sourceAt(source, lineStart, blockEnd), message: '' };
  }
  if (/^ {0,3}\[\^[^\]\r\n]+\]:/.test(line)) {
    const blockEnd = footnoteDefinitionEnd(source, lineStart);
    return { kind: 'footnote', requiredPlugin: 'footnotes', range: { start: lineStart, end: blockEnd }, source: sourceAt(source, lineStart, blockEnd), message: '' };
  }
  return null;
}

