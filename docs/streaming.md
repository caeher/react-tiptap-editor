# Streaming integration and release validation

The transport receives text, the session retains exact Markdown, and the preview
renders partial text. Acceptance is a separate operation that changes TipTap.
Incomplete Markdown repairs belong only to the preview. Neither the renderer nor
the session calls a model or needs an API key.

## Installation

Install the editor in your React application. Streamdown and all four plugins
(code, math, Mermaid, and CJK) are included as runtime dependencies:

```sh
pnpm add @caeher/react-tiptap-editor
```

```tsx
import { Editor } from '@caeher/react-tiptap-editor';
import { StreamingContentPreview, useStreamingSession } from '@caeher/react-tiptap-editor/streaming';
import '@caeher/react-tiptap-editor/style';
import '@caeher/react-tiptap-editor/streaming/style';
import 'streamdown/styles.css';
```

The traditional entry does not import Streamdown or any `@streamdown/*`
plugin, editor plugin route, or scientific renderer, so streaming remains a
separate entry. The streaming entry is ESM and carries a `use client` boundary. On Node
22, CommonJS consumers need a version that supports `require(esm)` (22.12+), or
must use dynamic `import()`. Prefer ESM for the streaming entry.

When using Tailwind 4, scan the renderer's utility classes alongside this package:

```css
@import "tailwindcss";
@plugin "@tailwindcss/typography";
@custom-variant dark (&:where(.dark, .dark *));
@source "../node_modules/streamdown/dist/*.js";
```

Adjust the source path relative to your stylesheet. The custom dark variant is
needed when your theme switch toggles a `.dark` class rather than the OS theme.

| Optional plugin | Install | Export / extra CSS |
| --- | --- | --- |
| Highlighted code | `@streamdown/code` and its Shiki peer | `code` |
| Mathematics | `@streamdown/math`, `katex` | `math`; `katex/dist/katex.min.css` |
| Mermaid | `@streamdown/mermaid` | `mermaid` |
| CJK emphasis | `@streamdown/cjk` | `cjk` |

Pass explicitly imported plugins as `plugins={{ code, math, mermaid, cjk }}`.
Applications own plugin installation. The playground intentionally installs all
four; an application may select only those it uses. Plugins are trusted code.

## Accumulated Markdown

```tsx
export function Message({ markdown, receiving }: { markdown: string; receiving: boolean }) {
  return <StreamingContentPreview content={markdown}
    status={receiving ? 'streaming' : 'completed'}
    autoScroll className="max-h-80 overflow-y-auto" />;
}
```

Use exactly one source: `content` plus `status`, or a `session` snapshot.
`updateInterval` defaults to 32 ms (minimum 16). Parent state may still render for
each delta; displayed content is coalesced. Terminal snapshots flush immediately.
`animated` and `caret` affect presentation, never reception or saved source.
`theme` accepts `light`, `dark`, or `system`. Bounded `autoScroll` follows only
while the reader remains near the bottom; scrolling up suspends following.

## Push deltas and callbacks

```tsx
function GeneratedMessage() {
  const { state, start, cancel, reset } = useStreamingSession({
    onComplete: result => console.log('Complete:', result.sessionId),
    onCancel: result => console.log('Cancelled:', result.cancelReason),
    onError: result => console.error(result.error),
  });
  const generate = () => {
    const handle = start();
    // Real transports pass handle.signal to fetch / their SDK.
    handle.append('# Hello\n\n');
    handle.append('**Markdown**');
    handle.complete(); // use handle.fail(error) on transport failure
  };
  return <>
    <button onClick={generate}>Generate</button>
    <button onClick={() => cancel()}>Cancel</button>
    <button onClick={reset}>Reset</button>
    <StreamingContentPreview session={state} />
  </>;
}
```

`createStreamingSession` supplies the same controller outside React. `start`
supersedes an active session; its old handle becomes inert. Each handle has
`sessionId`, `signal`, `isActive`, `append`, `complete`, `fail`, and `cancel`.
Callbacks fire once per terminal transition, never on owner disposal. Unmounting
the hook disposes the active session silently. Cancellation and errors retain the
canonical partial source in state; `reset` clears it. Stop producer timers on the
handle's abort signal; completion aborts that signal too.

`controller.consume(asyncIterable, { signal })` adapts an asynchronous text source,
closes it on cancellation, and resolves a terminal result instead of rejecting.
Explicit session IDs must be unique. `getState` / `subscribe` support
`useSyncExternalStore`; retain one controller across a generation.

## Optional AI SDK adapter

AI SDK integrations are consumer code; this package does not install an AI SDK
or supply server credentials. Given an SDK result exposing `textStream`, adapt
only text deltas, rather than stringifying protocol events:

```ts
import { createStreamingSession } from '@caeher/react-tiptap-editor/streaming';

async function displayAIResult(
  result: { textStream: AsyncIterable<string> },
  signal: AbortSignal,
  session: ReturnType<typeof createStreamingSession>,
) {
  return session.consume(result.textStream, { signal });
}
```

Pass the same external abort signal to the SDK request and this adapter. Abort
that controller from the UI so the SDK transport and rendering session both stop.
For an SDK hook exposing accumulated assistant text instead, use the accumulated
Markdown example. Do not feed the same message through both APIs.

## Generate, review, then edit

`useStreamingHandoff({ session, onAccept, autoAccept?, inspect? })` returns
`pending`, `source`, `incompatibilities`, `accept(confirmLoss?)`, and `discard`.
Set controlled Editor content in `onAccept`. `accept` fires once per session
within the mounted hook. Manual acceptance can recover completed, cancelled, or
failed partial output; automatic acceptance only uses completed output without
diagnostics. Cancellation alone never modifies the document.

`StreamingEditorFlow` combines this hook, preview, a `review` render function and
the consumer's persistent editor children. See the executable
[three-scenario playground](../playground/src/StreamingDemo.tsx).

## Insert at a cursor or selection

Use `createStreamingInsertion({ editor, session, autoAccept?, inspect? })` and
capture immediately after starting the session, before the producer sends data:

```tsx
const insertion = createStreamingInsertion({ editor, session });
const handle = session.start();
insertion.capture(handle.sessionId);
handle.append('Generated **text**');
handle.complete();
insertion.accept();
// Owner cleanup: insertion.dispose(); session.dispose();
```

Get the live editor using `onEditorReady`. Keep the editor config and callback
stable (for example `useMemo` and a React state setter); create/dispose the
integration in an effect keyed by the editor and controller. See the playground
for a complete React implementation.

An empty selection inserts at its captured cursor; a nonempty selection replaces
the mapped range. Concurrent edits outside that range are preserved. Conflicting
edits stop automatic application: show `getState().conflict`, let the user select
a new destination, then call `accept({ useCurrentSelection: true })` explicitly.
This never silently reuses a damaged destination. `discard` abandons the target.
Insertion accepts only a completed active session, and rejects read-only or
destroyed editors. Cancelling, failing or disposing does not insert partials.

Preview never changes history or calls `onChange`. Acceptance converts canonical
Markdown once, dispatches one document-changing transaction, then closes its
history group. One undo removes the complete insertion, redo restores it, and
typing before/after remains in separate groups. Generation never takes focus;
acceptance moves the selection after the result without focusing the editor.

## Compatibility matrix

The exported `STREAMING_COMPATIBILITY_MATRIX` is the detailed machine-readable
contract. This summary assumes default editor features; disabled features need
additional diagnostics using `inspectStreamingMarkdown(source, disabledFeatures)`.

| Construct | Preview | TipTap / acceptance |
| --- | --- | --- |
| Paragraphs, H1–H4 | Core | Supported |
| H5–H6 | Core | Heading level is lost; review required |
| Bold, italic, strike, inline code | Core | Supported; incomplete syntax repaired only in preview |
| Lists including tasks | Core | Supported |
| Tables | Core | Supported with table feature |
| Links / images | Core | Supported; preview allows absolute HTTP(S)/mailto links, HTTPS images |
| Blockquote / rule | Core | Supported |
| Fenced code | Core, optional highlighting plugin | Supported with codeBlock feature |
| Mermaid | `@streamdown/mermaid` | The streamed preview renders Mermaid; the original fence stays source and the receiving TipTap editor needs `diagramsPlugin` |
| SMILES structures | No built-in Streamdown renderer | TipTap supports the opt-in chemistry plugin; the streaming preview keeps the fence as source/code |
| Block / inline mathematics | Streamdown math plugin | Supported when the opt-in `mathPlugin` EditorPlugin and KaTeX peer are installed |
| CJK-adjacent emphasis | CJK plugin | May become literal markers; review required |
| Footnotes | Core | Supported with `footnotesPlugin`; otherwise `inspectStreamingMarkdown` reports the source for confirmation |
| Document TOC fences | Core | Supported with `tocPlugin` and `crossReferencesPlugin`; without them, handoff diagnostics report the missing plugin and keep the original fence |
| Figure/table directives | Core | Requires `figuresPlugin`; each wrapper needs a body and final `caption:` paragraph. Figure images and TableKit tables use their existing features; Mermaid/SMILES bodies also require their own `figureBody` plugin. |
| Callout/theorem/lemma/proof directives | Core | Requires `calloutsPlugin`; otherwise handoff diagnostics name the required capability and preserve the original directive. The plugin preserves malformed or over-deep directives as opaque source. |
| Raw HTML | Skipped | Not interpreted as HTML; review required |
| Disabled editor features | Depends on construct | Pass disabled feature names to the inspector; review required |

The streaming compatibility matrix describes the destination renderer separately from TipTap. Streamdown does not
include a built-in SMILES renderer; installing `chemistryPlugin` does not make SMILES render in the streaming preview.
Pass a target-specific inspector when an application supplies its own Streamdown renderer.

The `math` option in `StreamingContentPreview` is a Streamdown renderer. It is
separate from `mathPlugin` at `@caeher/react-tiptap-editor/plugins/math`, which
adds editable inline and display equation nodes to `Editor` and the read-only
preview. Install `katex`, import that isolated route, and pass the same memoized
plugin instance to both editor surfaces. With it enabled, the TeX remains the
canonical Markdown source and handoff no longer needs math-specific loss
confirmation. The root package entry still does not import KaTeX.

Pass installed editor plugin IDs to `inspectStreamingMarkdown` to skip constructs
with registered codecs. The third argument accepts plugin objects or `{ id }`
values; the streaming entry imports only the lightweight scanner, never plugin
engines. For missing codecs, `unknownPluginSyntax="preserve"` keeps recognized
source in accessible opaque nodes and `"error"` blocks replacement before the
current document changes. Remaining diagnostics block conversion until explicitly confirmed. Handoff uses
`accept(true)`; insertion uses `accept({ confirmLoss: true })`. Keep the canonical
source separately when approving lossy conversion or resetting a session. Preview
fallbacks retain readable source if a rendering block fails. Relative/unsafe URLs
are disabled in preview; Mermaid security is forced to strict.

## Editor plugin capabilities

The main package publishes these opt-in editor plugin routes. Streaming can
inspect their presence without importing their renderers:

| Syntax | Editor plugin ID |
| --- | --- |
| `$...$`, `$$...$$` | `math` |
| `smiles` fences | `chemistry` |
| `mermaid` fences | `diagrams` |
| `[@key]`, bibliography fences | `citations` |
| `[^id]` | `footnotes` |
| Figure/table directives | `figures` |
| `[@kind:id]` calls | `cross-references` (plus the target provider) |
| `{#sec:id}` section labels | `cross-references` |
| `{#eq:id}` equation labels | `math` |
| `{#fig:id}` / `{#tbl:id}` labels | `figures` |
| `{#thm:id}` theorem labels | `callouts` |
| `toc` fences | `toc` |
| Callout/theorem/proof directives | `callouts` |

Callout directives use balanced colon delimiters; code fences do not close a
directive. The receiving editor requires the `callouts` capability to edit the
six structured block kinds. Without it, `inspectStreamingMarkdown` reports the
required plugin and source range; preserve mode keeps the source opaque through
handoff. Installing `crossReferencesPlugin` as well lets `[@thm:id]` resolve
theorem and lemma labels. The streaming entry reads only the capability ID and
does not load the callouts plugin or any visual engine.

The `mermaid` row describes the receiving editor capability. In a streaming
preview, the optional `@streamdown/mermaid` plugin renders streamed text; in
TipTap, `@caeher/react-tiptap-editor/plugins/diagrams` loads Mermaid and
DOMPurify lazily, owns the editable `scientificDiagram` node, and serializes the
source fence. They are separate plugin APIs and cannot be passed to each
other's `plugins` prop. They share Mermaid source syntax and strict security
defaults, but the Streamdown renderer does not enable TipTap editing. Before
handoff, keep the original Markdown and let the receiving editor's
`inspectPluginMarkdown` report missing diagram support; do not convert a
preview SVG into saved content.

Use `Editor` and `ContentEditorPreview` with the same memoized plugin list.
Schema, codec, or plugin ID changes require saving Markdown and remounting the
editor; recreating an equivalent array with the same plugin objects keeps the
current editor and undo history. Math and citations include optional renderers.
The footnotes route parses editable block definitions, derives call numbers, and
creates editor-prefixed call/backlink IDs. The figures route parses editable
captions and derives independent figure/table numbers. The cross-references route
resolves section, equation, figure, table, and future provider targets without
loading those providers itself. The inspector reports missing call/label
providers and missing or duplicate source targets; code spans and fenced code
are excluded. With `unknownPluginSyntax="preserve"`, labels and calls that the
receiving editor cannot model remain as source. Other reserved routes expose
their contracts until their issues add specialized renderers.

Citation diagnostics require both the citations plugin and a usable reference
source. An external source is an application-owned sidecar; an embedded source
must include one complete `bibliography` fence. `inspectStreamingMarkdown`
reports unresolved source setup without importing Citation.js or citeproc into
the streaming entry. The editor keeps unknown citation keys visible as pending.

## Reproduce validation

```sh
pnpm install
pnpm test
pnpm exec tsc --noEmit
pnpm lint
pnpm build
pnpm build:playground
pnpm test:package
pnpm dev
```

The default playground includes all three scenarios and a light/dark switch.
`/?streaming` shows just the streaming examples. Try Start/restart, Cancel, Reset,
Simulate error, delay changes, incomplete Markdown and optional plugins. In the
insertion scenario, edit outside and inside the captured selection before accepting.

`pnpm test` writes `validation/streaming-performance.json` for a document larger
than 50 KiB with 64-byte chunks. It records the machine, React commits, visual
mutation batches, document transactions and wall-clock duration. It compares
batched preview plus final insertion with replacing the accumulated document on
every delta. Timings include jsdom/React test overhead and use a simulated 2 ms
arrival / 32 ms preview clock; these are reproducible regression measurements,
not browser latency claims. Parent commits are distinct from visual updates.

`pnpm test:package` packs the built artifact without publishing, installs isolated
React 18/19 consumers in the OS temporary directory, tests the traditional entry
before installing Streamdown, then checks streaming SSR/hydration, public types
and CSS exports. It writes `validation/package-smoke.json` and retains temporary
consumer fixtures for inspection. It needs registry access on the first run.
SSR uses React's streaming API to resolve renderer Suspense; `renderToString`
alone is not the streaming preview SSR contract. This matrix covers Node and
jsdom with core rendering, not every plugin/framework combination.

The package smoke asserts root `require()` for React 18 and 19 and loads an
ESM-only renderer through dynamic `import()` from a CommonJS consumer. The root
bundles `tiptap-markdown`'s ESM source; TipTap and ProseMirror remain external.

See [validation notes](../validation/README.md) for actual results and known limits.
