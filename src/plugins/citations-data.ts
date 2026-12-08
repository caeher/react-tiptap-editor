import type { CitationReference } from './citations-runtime';
import { loadCitationRuntime } from './citations-runtime';

export type CitationSourceFormat = 'bibtex' | 'csl-json';
export type CitationStyleOption = string | { readonly id: string; readonly template?: string };
export type CitationLocaleOption = string | { readonly id: string; readonly definition?: string };

export interface CitationLibrarySnapshot {
  readonly revision: number;
  readonly format: CitationSourceFormat;
  /** Original input, retained for re-export and error recovery. */
  readonly source: string;
  readonly originalBibTeX?: string;
  readonly entries: readonly CitationReference[];
}

export interface CitationLibraryStore {
  getSnapshot(): CitationLibrarySnapshot;
  subscribe(listener: () => void): () => void;
  replace(snapshot: CitationLibrarySnapshot): CitationLibrarySnapshot;
}

export interface CitationSettingsSnapshot {
  readonly revision: number;
  readonly style: { readonly id: string; readonly template?: string };
  readonly locale: { readonly id: string; readonly definition?: string };
}

export interface CitationSettingsInput {
  readonly style?: CitationStyleOption;
  readonly locale?: CitationLocaleOption;
}

export interface CitationSettingsStore {
  getSnapshot(): CitationSettingsSnapshot;
  subscribe(listener: () => void): () => void;
  update(settings: CitationSettingsInput): CitationSettingsSnapshot;
}

export class CitationImportError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'CitationImportError';
  }
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

function reservedKey(key: string): boolean {
  return /^(?:fig|tbl|eq|sec|thm):/i.test(key);
}

function validateEntries(entries: readonly CitationReference[]): CitationReference[] {
  const ids = new Set<string>();
  return entries.map((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new CitationImportError(`Reference ${index + 1} must be a CSL-JSON object.`);
    }
    const key = String(entry.id ?? '').trim();
    if (!key) throw new CitationImportError(`Reference ${index + 1} has no stable id/key.`);
    if (reservedKey(key)) {
      throw new CitationImportError(`Reference key "${key}" uses a reserved prefix. Rename it before importing.`);
    }
    if (ids.has(key)) throw new CitationImportError(`Duplicate reference key "${key}".`);
    ids.add(key);
    const safe = clone({ ...entry, id: key }) as Record<string, unknown>;
    const url = safe.URL;
    if (typeof url === 'string' && url.trim()) {
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') delete safe.URL;
      } catch {
        delete safe.URL;
      }
    }
    return deepFreeze(safe as CitationReference);
  });
}

/**
 * Finds BibTeX entry keys outside comments and macro definitions. Citation.js
 * remains responsible for parsing nested values, macros, and TeX accents.
 */
function readBibTeXKeys(source: string): string[] {
  const keys: string[] = [];
  let cursor = 0;
  while (cursor < source.length) {
    if (source[cursor] === '%') {
      const newline = source.indexOf('\n', cursor);
      cursor = newline < 0 ? source.length : newline + 1;
      continue;
    }
    if (source[cursor] !== '@') { cursor += 1; continue; }
    const match = /^@([a-z]+)\s*([({])/i.exec(source.slice(cursor));
    if (!match) { cursor += 1; continue; }
    const entryType = match[1].toLowerCase();
    const open = match[2];
    const close = open === '{' ? '}' : ')';
    const contentStart = cursor + match[0].length;
    if (entryType === 'comment' || entryType === 'preamble' || entryType === 'string') {
      cursor = contentStart;
      continue;
    }
    const comma = source.indexOf(',', contentStart);
    if (comma < 0) { cursor = contentStart; continue; }
    const key = source.slice(contentStart, comma).trim();
    if (key) keys.push(key);

    let braces = 0;
    let parentheses = 0;
    let quoted = false;
    cursor = comma + 1;
    while (cursor < source.length) {
      const character = source[cursor];
      if (character === '\\') { cursor += 2; continue; }
      if (character === '"') quoted = !quoted;
      if (!quoted) {
        if (character === '{') braces += 1;
        else if (character === '}' && braces > 0) braces -= 1;
        else if (open === '(' && braces === 0 && character === '(') parentheses += 1;
        else if (open === '(' && braces === 0 && character === ')' && parentheses > 0) parentheses -= 1;
        else if (character === close && braces === 0 && parentheses === 0) { cursor += 1; break; }
      }
      cursor += 1;
    }
  }
  return keys;
}

function makeSnapshot(
  format: CitationSourceFormat,
  source: string,
  entries: readonly CitationReference[],
  revision = 0,
): CitationLibrarySnapshot {
  const safeEntries = Object.freeze(validateEntries(entries));
  return Object.freeze({
    revision,
    format,
    source,
    ...(format === 'bibtex' ? { originalBibTeX: source } : {}),
    entries: safeEntries,
  });
}

/** Converts BibTeX with Citation.js and retains the complete original input. */
export async function importBibTeX(source: string): Promise<CitationLibrarySnapshot> {
  if (typeof source !== 'string' || !source.trim()) throw new CitationImportError('BibTeX source must not be empty.');
  const keys = readBibTeXKeys(source);
  if (keys.length === 0) throw new CitationImportError('BibTeX source contains no reference entries.');
  const seen = new Set<string>();
  for (const key of keys) {
    if (reservedKey(key)) throw new CitationImportError(`Reference key "${key}" uses a reserved prefix. Rename it before importing.`);
    if (seen.has(key)) throw new CitationImportError(`Duplicate reference key "${key}".`);
    seen.add(key);
  }
  try {
    const { Cite } = await loadCitationRuntime();
    const cite = new Cite(source, { forceType: '@bibtex/text' });
    if (cite.data.length !== keys.length) {
      throw new CitationImportError(`BibTeX entry count mismatch: found ${keys.length} keys but parsed ${cite.data.length} references.`);
    }
    return makeSnapshot('bibtex', source, cite.data);
  } catch (error) {
    if (error instanceof CitationImportError) throw error;
    throw new CitationImportError(`Could not parse BibTeX: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}

/** Validates and normalizes application-provided CSL-JSON through Citation.js. */
export async function importCSLJSON(input: string | unknown): Promise<CitationLibrarySnapshot> {
  let parsed: unknown;
  let source: string;
  try {
    parsed = typeof input === 'string' ? JSON.parse(input) as unknown : clone(input);
    source = typeof input === 'string' ? input : JSON.stringify(input);
  } catch (error) {
    throw new CitationImportError(`Could not parse CSL-JSON: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
  if (!Array.isArray(parsed)) throw new CitationImportError('CSL-JSON input must be an array of reference objects.');
  try {
    const { Cite } = await loadCitationRuntime();
    const cite = new Cite(parsed);
    return makeSnapshot('csl-json', source, cite.data);
  } catch (error) {
    if (error instanceof CitationImportError) throw error;
    throw new CitationImportError(`Could not validate CSL-JSON: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}

export function createCitationLibraryStore(initial: CitationLibrarySnapshot): CitationLibraryStore {
  let current = makeSnapshot(initial.format, initial.source, initial.entries, initial.revision);
  const listeners = new Set<() => void>();
  return Object.freeze({
    getSnapshot: () => current,
    subscribe(listener: () => void) {
      listeners.add(listener);
      let active = true;
      return () => { if (active) { active = false; listeners.delete(listener); } };
    },
    replace(snapshot: CitationLibrarySnapshot) {
      current = makeSnapshot(snapshot.format, snapshot.source, snapshot.entries, current.revision + 1);
      for (const listener of listeners) listener();
      return current;
    },
  });
}

function normalizeStyle(style: CitationStyleOption | undefined) {
  if (typeof style === 'string') return { id: style };
  return style ?? { id: 'apa' };
}

function normalizeLocale(locale: CitationLocaleOption | undefined) {
  if (typeof locale === 'string') return { id: locale };
  return locale ?? { id: 'en-US' };
}

export function createCitationSettingsStore(initial: CitationSettingsInput = {}): CitationSettingsStore {
  let current: CitationSettingsSnapshot = Object.freeze({
    revision: 0,
    style: Object.freeze(normalizeStyle(initial.style)),
    locale: Object.freeze(normalizeLocale(initial.locale)),
  });
  const listeners = new Set<() => void>();
  return Object.freeze({
    getSnapshot: () => current,
    subscribe(listener: () => void) {
      listeners.add(listener);
      let active = true;
      return () => { if (active) { active = false; listeners.delete(listener); } };
    },
    update(settings: CitationSettingsInput) {
      current = Object.freeze({
        revision: current.revision + 1,
        style: Object.freeze(normalizeStyle(settings.style ?? current.style)),
        locale: Object.freeze(normalizeLocale(settings.locale ?? current.locale)),
      });
      for (const listener of listeners) listener();
      return current;
    },
  });
}

export function getCitationKeys(snapshot: CitationLibrarySnapshot): readonly string[] {
  return snapshot.entries.map((entry) => String(entry.id));
}
