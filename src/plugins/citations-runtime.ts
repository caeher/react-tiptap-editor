export interface CitationReference {
  readonly id: string | number;
  readonly [field: string]: unknown;
}

export interface CitationItem {
  readonly key: string;
  readonly locator?: string;
  readonly label?: string;
  readonly prefix?: string;
  readonly suffix?: string;
  readonly suppressAuthor?: boolean;
}

export interface CitationCluster {
  readonly id: string;
  readonly items: readonly CitationItem[];
}

interface CitationRegister {
  get(name: string): string | undefined;
}

interface CitationCslConfig {
  readonly styles: CitationRegister;
  readonly locales: CitationRegister;
}

interface CitationProcessorEngine {
  rebuildProcessorState(
    citations: readonly ProcessorCitation[],
    mode: 'text',
    uncitedItemIds: readonly string[],
  ): Array<[string, number, string]>;
  makeBibliography(): [unknown, string[]];
}

interface ProcessorCitation {
  readonly citationID: string;
  readonly citationItems: readonly {
    readonly id: string;
    readonly locator?: string;
    readonly label?: string;
    readonly prefix?: string;
    readonly suffix?: string;
    readonly 'suppress-author'?: boolean;
  }[];
  readonly properties: { readonly noteIndex: 0 };
}

interface CitationProcessorConstructor {
  new (
    system: {
      retrieveItem: (id: string) => CitationReference;
      retrieveLocale: (locale: string) => string;
    },
    style: string,
    locale: string,
    forceLocale: boolean,
  ): CitationProcessorEngine;
}

export interface CitationRuntime {
  readonly Cite: new (source: unknown, options?: { forceType?: string }) => { readonly data: CitationReference[] };
  readonly csl: CitationCslConfig;
  readonly Processor: CitationProcessorConstructor;
}

let runtimePromise: Promise<CitationRuntime> | undefined;

/** Import optional parsers and styles only when the citations route is used. */
export function loadCitationRuntime(): Promise<CitationRuntime> {
  runtimePromise ??= Promise.all([
    import('@citation-js/core'),
    import('citeproc'),
  ]).then(async ([core, citeproc]) => {
    await Promise.all([
      import('@citation-js/plugin-bibtex'),
      import('@citation-js/plugin-csl'),
    ]);
    const coreApi = core as unknown as {
      readonly Cite: CitationRuntime['Cite'];
      readonly plugins: { config: { get(name: '@csl'): CitationCslConfig } };
    };
    const processorNamespace = citeproc as unknown as { readonly default?: { readonly Engine?: CitationProcessorConstructor }; readonly Engine?: CitationProcessorConstructor };
    const processor = processorNamespace.default ?? processorNamespace;
    if (!coreApi.Cite || !coreApi.plugins || !processor.Engine) {
      throw new Error('The Citation.js or citeproc peer is unavailable. Install the optional citations dependencies.');
    }
    return {
      Cite: coreApi.Cite,
      csl: coreApi.plugins.config.get('@csl'),
      Processor: processor.Engine,
    };
  }).catch((error: unknown) => {
    runtimePromise = undefined;
    throw error;
  });
  return runtimePromise;
}

export interface CitationFormatSettings {
  readonly style: { readonly id: string; readonly template?: string };
  readonly locale: { readonly id: string; readonly definition?: string };
}

export interface CitationDocumentResult {
  readonly citations: ReadonlyMap<string, string>;
  readonly missingKeys: ReadonlyMap<string, readonly string[]>;
  readonly bibliography: readonly string[];
}

const CSL_TEXT_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…',
};

/** Citation styles return XHTML; retain its words while dropping markup for safe text rendering. */
function bibliographyText(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:div|p|li|tr)\s*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
      if (name[0] === '#') {
        const hexadecimal = name[1]?.toLowerCase() === 'x';
        const codePoint = Number.parseInt(name.slice(hexadecimal ? 2 : 1), hexadecimal ? 16 : 10);
        return Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
          ? String.fromCodePoint(codePoint)
          : '�';
      }
      return CSL_TEXT_ENTITIES[name.toLowerCase()] ?? entity;
    })
    .trim();
}

/**
 * Formats all clusters in document order with one fresh CSL processor. This is
 * what gives author/year disambiguation and numeric labels document scope.
 */
export async function formatCitationDocument(
  clusters: readonly CitationCluster[],
  references: readonly CitationReference[],
  settings: CitationFormatSettings,
  loader: () => Promise<CitationRuntime> = loadCitationRuntime,
): Promise<CitationDocumentResult> {
  const runtime = await loader();
  const referencesById = new Map(references.map((reference) => [String(reference.id), reference]));
  const missingKeys = new Map<string, readonly string[]>();
  const validClusters: ProcessorCitation[] = [];

  for (const cluster of clusters) {
    const missing = [...new Set(cluster.items.filter((item) => !referencesById.has(item.key)).map((item) => item.key))];
    if (missing.length) {
      missingKeys.set(cluster.id, missing);
      continue;
    }
    validClusters.push({
      citationID: cluster.id,
      citationItems: cluster.items.map((item) => ({
        id: item.key,
        ...(item.locator ? { locator: item.locator } : {}),
        ...(item.label ? { label: item.label === 'p.' || item.label === 'pp.' ? 'page' : item.label } : {}),
        ...(item.prefix ? { prefix: item.prefix } : {}),
        ...(item.suffix ? { suffix: item.suffix } : {}),
        ...(item.suppressAuthor ? { 'suppress-author': true } : {}),
      })),
      properties: { noteIndex: 0 },
    });
  }

  if (validClusters.length === 0) return { citations: new Map(), missingKeys, bibliography: [] };

  const styleXml = settings.style.template ?? runtime.csl.styles.get(settings.style.id);
  if (!styleXml) throw new Error(`CSL style "${settings.style.id}" was not found. Supply its XML template.`);
  const localeXml = settings.locale.definition ?? runtime.csl.locales.get(settings.locale.id);
  if (!localeXml) throw new Error(`CSL locale "${settings.locale.id}" was not found. Supply its XML definition.`);

  const referencesByIdCopy = new Map(referencesById);
  const fallbackLocale = runtime.csl.locales.get('en-US') ?? runtime.csl.locales.get('en_US') ?? localeXml;
  const engine = new runtime.Processor({
    retrieveItem(id) {
      const reference = referencesByIdCopy.get(id);
      if (!reference) throw new Error(`Citation key "${id}" is unresolved.`);
      return JSON.parse(JSON.stringify(reference)) as CitationReference;
    },
    retrieveLocale(locale) {
      if (locale === settings.locale.id) return localeXml;
      const alternate = locale.replaceAll('-', '_');
      return runtime.csl.locales.get(locale) ?? runtime.csl.locales.get(alternate) ?? fallbackLocale;
    },
  }, styleXml, settings.locale.id, true);

  const citationResults = engine.rebuildProcessorState(validClusters, 'text', []);
  const citations = new Map(citationResults.map((result) => [result[0], result[2]]));
  const bibliography = engine.makeBibliography()[1].map((entry) => bibliographyText(String(entry)));
  return { citations, missingKeys, bibliography };
}
