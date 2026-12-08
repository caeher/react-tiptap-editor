/** Shared scanner for the balanced block directives used by scientific plugins. */
export interface DirectiveBlockScan {
  readonly start: number;
  readonly end: number;
  readonly bodyStart: number;
  readonly bodyEnd: number;
  readonly closingStart: number;
  readonly delimiter: string;
  readonly name: string;
  readonly arguments: string;
  readonly body: string;
  readonly source: string;
  readonly closed: boolean;
  readonly depthExceeded: boolean;
  readonly invalidNesting: boolean;
}

interface DirectiveLine {
  readonly start: number;
  readonly end: number;
  readonly endWithBreak: number;
  readonly text: string;
}

function lineAt(source: string, start: number): DirectiveLine {
  const newline = source.indexOf('\n', start);
  const endWithBreak = newline < 0 ? source.length : newline + 1;
  const end = newline < 0 ? source.length : newline;
  return { start, end, endWithBreak, text: source.slice(start, end).replace(/\r$/, '') };
}

/**
 * Scans a directive without interpreting lines inside backtick or tilde fences.
 * A closer must have exactly the opening delimiter length. Nested directives
 * must use a shorter delimiter than their parent.
 */
export function scanDirectiveBlock(
  source: string,
  offset: number,
  maxDepth = Number.POSITIVE_INFINITY,
  nestedDirectiveNames?: ReadonlySet<string>,
): DirectiveBlockScan | null {
  const opening = lineAt(source, offset);
  const match = /^ {0,3}(:{3,})([A-Za-z][\w-]*)(?:[ \t]+(.*))?[ \t]*$/.exec(opening.text);
  if (!match) return null;

  const delimiter = match[1];
  const nested: number[] = [];
  let fence: { marker: '`' | '~'; length: number } | undefined;
  let depthExceeded = 1 > maxDepth;
  let invalidNesting = false;
  let cursor = opening.endWithBreak;

  while (cursor < source.length) {
    const line = lineAt(source, cursor);
    if (fence) {
      const marker = fence.marker === '`' ? '`' : '~';
      if (new RegExp(`^ {0,3}${marker}{${fence.length},}[ \\t]*$`).test(line.text)) fence = undefined;
      cursor = line.endWithBreak;
      continue;
    }

    const fenceOpening = /^ {0,3}(`{3,}|~{3,})/.exec(line.text);
    if (fenceOpening) {
      fence = { marker: fenceOpening[1][0] as '`' | '~', length: fenceOpening[1].length };
      cursor = line.endWithBreak;
      continue;
    }

    const closing = /^ {0,3}(:{3,})[ \t]*$/.exec(line.text);
    if (closing) {
      const length = closing[1].length;
      if (nested.length && length === nested[nested.length - 1]) nested.pop();
      else if (!nested.length && length === delimiter.length) {
        return {
          start: offset,
          end: line.endWithBreak,
          bodyStart: opening.endWithBreak,
          bodyEnd: line.start,
          closingStart: line.start,
          delimiter,
          name: match[2],
          arguments: match[3]?.trim() ?? '',
          body: source.slice(opening.endWithBreak, line.start),
          source: source.slice(offset, line.endWithBreak),
          closed: true,
          depthExceeded,
          invalidNesting,
        };
      }
      cursor = line.endWithBreak;
      continue;
    }

    const directive = /^ {0,3}(:{3,})([A-Za-z][\w-]*)(?:[ \t]+(.*))?[ \t]*$/.exec(line.text);
    if (directive && (!nestedDirectiveNames || nestedDirectiveNames.has(directive[2]))) {
      const parentLength = nested.at(-1) ?? delimiter.length;
      if (directive[1].length >= parentLength) invalidNesting = true;
      else {
        const nextDepth = nested.length + 2;
        if (nextDepth > maxDepth) depthExceeded = true;
        nested.push(directive[1].length);
      }
    }
    cursor = line.endWithBreak;
  }

  return {
    start: offset,
    end: source.length,
    bodyStart: opening.endWithBreak,
    bodyEnd: source.length,
    closingStart: source.length,
    delimiter,
    name: match[2],
    arguments: match[3]?.trim() ?? '',
    body: source.slice(opening.endWithBreak),
    source: source.slice(offset),
    closed: false,
    depthExceeded,
    invalidNesting,
  };
}

/** Smallest valid outer delimiter that cannot collide with a body directive. */
export function safeDirectiveDelimiterLength(body: string): number {
  let longest = 2;
  let fence: { marker: '`' | '~'; length: number } | undefined;
  for (const line of body.split('\n')) {
    if (fence) {
      const marker = fence.marker === '`' ? '`' : '~';
      if (new RegExp(`^ {0,3}${marker}{${fence.length},}[ \\t]*$`).test(line)) fence = undefined;
      continue;
    }
    const fenceOpening = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fenceOpening) {
      fence = { marker: fenceOpening[1][0] as '`' | '~', length: fenceOpening[1].length };
      continue;
    }
    const match = /^ {0,3}(:{3,})(?:[A-Za-z][\w-]*(?:[ \t].*)?|[ \t]*)$/.exec(line);
    if (match) longest = Math.max(longest, match[1].length);
  }
  return Math.max(3, longest + 1);
}

export function trimDirectiveBody(source: string): string {
  const lines = source.split('\n');
  while (lines.length && /^[ \t]*$/.test(lines[0])) lines.shift();
  while (lines.length && /^[ \t]*$/.test(lines[lines.length - 1])) lines.pop();
  return lines.join('\n');
}
