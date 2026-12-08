# Streaming release evidence

Validation date: 2026-12-08. This combines the existing streaming evidence with
the math plugin verification; nothing was published and the package version is
1.9.0. Streaming timing data below was recorded on 2026-12-05; see the math
section for the 2026-12-08 renderer baseline.

## Checks

| Check | Result |
| --- | --- |
| `pnpm test` | 44 Vitest tests + 3 Node streaming tests pass |
| `pnpm lint` | Pass without warnings |
| `pnpm typecheck` | Pass |
| `pnpm build` | Pass, including declarations for public CSS exports |
| `pnpm build:docs` | Pass; large renderer/language chunk warning |
| `pnpm build:playground` | Pass; large optional plugin/language chunk warning |
| `pnpm test:package` | ESM/CJS imports and mount, plugin routes, styles/types, streaming SSR/hydration pass on React 18.3.1 and 19.3.1 |
| Single-package installation | Runtime dependencies install transitively; Editor, ContentEditorPreview, and streaming are checked on React 18 and 19 |
| Additional traditional CommonJS probe | Known dependency failure; see follow-up below |

The tarball smoke installs real isolated consumers in the OS temporary directory,
installs the editor without separately listing any of its runtime dependencies,
then checks traditional and streaming entries. It uses only public package imports, including
both CSS export paths. SSR uses `renderToPipeableStream` and hydrates into jsdom
with zero recoverable errors. Detailed results: [package-smoke.json](package-smoke.json).

The regression suite covers chunk boundaries (sizes 1, 2, 7 and 64), incomplete
Markdown source preservation, stale handles, single delivery, incompatibilities,
simulated failure/retry, cancel/disposal task cleanup, scroll-follow suspension,
accessibility state, SSR/hydration, concurrent edits, target deletion, read-only
and destroyed editors, isolated undo/redo, and structured insertion boundaries.

## Performance

Recorded environment: Windows 10.0.26300 x64, Intel Core i7-10510U, Node 24.18.1,
React 19.2.6, real Streamdown in jsdom. Source: 58,573 bytes of prose with Markdown,
sent in 916 chunks of 64 bytes (last chunk shorter).

| Metric | Coalesced preview, then accept | `setContent` per delta |
| --- | --- | --- |
| Document-changing transactions | 0 during preview, 1 accepted insertion | 916 |
| Preview React commits | 973, including controlled parent commits | Not measured |
| Visual DOM mutation batches | 60 | Not measured |
| Wall-clock duration | 5,141 ms preview | 85,558 ms accumulated replacement |
| Preview timers after unmount | 0 | Not applicable |

This uses a fake 2 ms arrival / 32 ms preview clock and real wall-clock duration.
Preview time includes React act/render/DOM test overhead; baseline time includes
Markdown conversion and editor transactions. It measures two workflows rather
than claiming equal renderer costs or browser frame latency. The final insertion
is asserted separately; its conversion time is not included in preview duration.
CPU load affects timings. Treat transaction counts and batching assertions as the
stable regression signal. Raw output: [streaming-performance.json](streaming-performance.json).

## Browser review

BrowserOS neo / Chromium, local Vite playground, default React 19 installation:

- Three regions are available from the default page; labels identify fixture,
  delay, plugin switches, and review controls. Keyboard focus has a visible outline.
- Generate → edit completes and accepts once, retaining readable source and
  converting code, list, table and link content.
- Cursor insertion preserves surrounding content; Undo restores the original
  document. Review found and fixed a trailing-code-block boundary problem, now
  covered by an integration test.
- Simulated failure reaches error status, restart reaches completed, and cancel
  reaches cancelled with a retained partial source. Producer cleanup is also
  verified with fake timers in the source tests.
- Optional math, Mermaid, CJK and code plugins render from local fixtures.
- Light and dark appearance were inspected. Review found and fixed the missing
  Tailwind class-based dark variant and renderer utility scanning.
- Bounded preview has a 318 px client area / 587 px scroll area for the Markdown
  fixture; completion follows to the bottom. Reader-scroll suspension and return
  to following are covered by the integration test.
- `aria-busy`, a labelled focusable preview and terminal status text are present;
  reception does not focus the editor. This is a focused review, not a full
  screen-reader or automated WCAG audit.

## Math renderer

Recorded 2026-12-08 on Windows 11 x64, Intel Core i7-1185G7, Node 22.23.4,
KaTeX 0.19.1. Reproduce with `pnpm benchmark:math`; the command bundles the
isolated `/plugins/math` consumer with KaTeX as a split ESM asset, then runs
100 deterministic fractions, matrices, integrals, and sums through KaTeX's real
`renderToString` implementation in Node. It warms once and measures ten full
corpora. This is a local baseline without pass/fail thresholds, not a comparison
against MathJax or a browser paint benchmark.

The median time for 100 equations was 19.74 ms (21.57 ms mean; 14.29–30.42 ms
range). The isolated consumer emitted 278,738 JavaScript bytes (81,718 bytes
gzip across the entry and KaTeX renderer chunk). The plugin and KaTeX styles
totaled 29,370 raw bytes (4,842 gzip). KaTeX's CSS references 60 font assets
across alternate formats, totaling 1,076,572 raw bytes; browsers normally fetch
the preferred WOFF2 assets rather than every fallback format. Raw environment,
sample, asset, and option data: [math-performance.json](math-performance.json).

## Known limits and follow-up

1. **Traditional CommonJS / Node 24**: direct `require()` reaches the existing
   `tiptap-markdown/dist/tiptap-markdown.umd.js` loader and fails with
   `Cannot read properties of undefined (reading 'Extension')` at
   `core.Extension.create`. The dependency's UMD entry runs as ESM and lacks the
   expected `core` global. The package's CommonJS build strategy and Markdown
   dependency range predate this work. `package-traditional.mjs` catches only
   this separately reported probe; ESM/mount/type/SSR failures still fail the
   smoke. Follow-up: replace/fix that dependency entry or bundle a compatible
   Markdown adapter, then make the CommonJS probe a required assertion. Use ESM
   meanwhile. Both React rows explicitly record `commonJS: false`.
2. **Playground bundle size**: all optional plugins and Shiki languages are
   intentionally available for manual review, producing chunks above Vite's
   500 kB threshold. Follow-up: lazy-load plugin groups/language subsets if the
   playground becomes a deployed product. The library keeps these dependencies
   external and optional.
3. Matrix coverage is Node/jsdom core rendering for React 18/19 and Chromium
   manual review on React 19. Other browsers, framework-specific RSC builds,
   remote collaboration/Yjs, plugin combinations on React 18, and transport SDK
   versions are not certified by these checks.

## Draft release notes

Add progressive Markdown preview, provider-independent streaming sessions,
explicit review before editing, and conflict-aware insertion at a cursor or
selection with one undo step. New examples run without credentials and reproduce
cancellation, retry, errors and optional plugins. Preserve canonical source when
approving a lossy conversion. Install the optional renderer and its styles only
when using streaming; existing ESM editor consumers need no new peers. Prefer
ESM; the CommonJS dependency limitation above remains open. Regenerate `package-smoke.json` with `pnpm test:package` after bumping the version so the tarball filename matches.
