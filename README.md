# @caeher/react-tiptap-editor

A feature-rich, Tailwind CSS-styled React rich text editor built on top of Tiptap.

**Documentation:** [caeher.github.io/react-tiptap-editor](https://caeher.github.io/react-tiptap-editor/) — usage guides with live examples (`pnpm dev:docs` to run locally).

Streaming: see the [complete integration guide](docs/streaming.md) for installation,
public API, optional AI SDK adapter, compatibility matrix and validation commands.
Run `pnpm dev` for three deterministic scenarios with cancellation, retry, speed
and simulated errors. Release evidence is in [validation](validation/README.md).

## Features
- Fully customizable and configurable
- Built-in Tailwind CSS styling (supports v4.x)
- Markdown output out of the box
- Built-in toolbar, bubble menu, slash commands, and Shiki-powered code blocks
- Read-only `ContentEditorPreview` for rendering saved markdown with the same stack as the editor

## Installation

Install the package and its peer dependencies:

```bash
npm install @caeher/react-tiptap-editor @tiptap/core @tiptap/react @tiptap/starter-kit @tiptap/pm
```

> [!NOTE]
> The package ships **no bundled runtime dependencies**; everything runs through declared peer dependencies, which helps avoid version conflicts in apps like Next.js.

### Peer Dependencies

Ensure you have the following installed in your project:

- `react` (v18 or v19)
- `react-dom` (v18 or v19)
- `@tiptap/core`
- `@tiptap/react`
- `@tiptap/starter-kit`
- `@tiptap/pm`

**Code blocks (syntax highlighting)** use [Shiki](https://shiki.style/) via `tiptap-extension-code-block-shiki`. If you leave `config.features.codeBlock` enabled (the default), install these as well:

```bash
npm install shiki tiptap-extension-code-block-shiki tiptap-markdown
```

The published `package.json` may mark `shiki` and `tiptap-extension-code-block-shiki` as optional peers, but they are **required whenever code blocks are enabled**.

If you encounter `ERESOLVE` warnings during installation, you can use the `--legacy-peer-deps` flag.

### Tailwind Typography

This editor uses Tailwind CSS `prose` classes for styling. To ensure these styles are generated, you must have the `@tailwindcss/typography` plugin installed and configured in your project:

```bash
npm install -D @tailwindcss/typography
```

## Configuring Tailwind CSS 4.x

To ensure the editor styles are properly applied in your project, you need to include the library's CSS. In Tailwind CSS v4, you can import the stylesheet directly into your global CSS file.

Add the following to your global `index.css` (or `app.css`):

```css
@import "tailwindcss";
@import "@caeher/react-tiptap-editor/style";

/* Your custom styles */
```

Or, if your project uses a `tailwind.config.js` or `tailwind.config.ts` (if you maintain a v4 config file structure or use the Vite plugin), make sure to include the paths to the library components so Tailwind can scan them:

```ts
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    // Add the library to your content paths
    "./node_modules/@caeher/react-tiptap-editor/dist/**/*.{js,ts,jsx,tsx}"
  ],
  // ...
}
```

## Syntax highlighting (Shiki)

Fenced markdown with a language id becomes a code block with Shiki highlighting, for example:

````markdown
```js
const x = 1;
```
````

Set `config.features.codeBlock` to `false` to disable code blocks in both the editor and `ContentEditorPreview`.

In the full **Editor**, each block can also get its own Shiki theme from the code-block toolbar. That per-block `theme` is stored in the serialized markdown when present.

In **`ContentEditorPreview`**, there is no toolbar: the Shiki `defaultTheme` follows `config.theme`:

| `config.theme` | Shiki default theme |
|----------------|---------------------|
| `light` | `github-light` |
| `dark` | `material-theme-darker` |
| `system` or omitted | `material-theme-darker` |

The preview does not read `prefers-color-scheme` for `system`. For a preview that tracks OS dark mode, resolve light vs dark in your app and pass `config={{ theme: 'light' | 'dark' }}` explicitly.

Per-block theme from the editor still wins when it is stored on the node.

## Basic Usage

Here is a quick example of how to use the `Editor` component in your React application:

```tsx
import { useState } from 'react';
import { Editor } from '@caeher/react-tiptap-editor';
import '@caeher/react-tiptap-editor/dist/index.css'; // You can also import the CSS directly in your entry file

function App() {
  // Note: the editor outputs markdown by default
  const [content, setContent] = useState('# Hello World!\nStart typing...');

  return (
    <div className="max-w-4xl mx-auto mt-10">
      <Editor
        content={content}
        onChange={(markdown) => setContent(markdown)}
        placeholder="Write something amazing..."
      />
    </div>
  );
}

export default App;
```

## Content preview (read-only)

Use `ContentEditorPreview` to render the same markdown the editor produces, without toolbar, bubble menu, or slash commands. Shiki highlighting applies when code blocks are enabled and peers are installed.

```tsx
import { useState } from 'react';
import { Editor, ContentEditorPreview } from '@caeher/react-tiptap-editor';
import '@caeher/react-tiptap-editor/dist/index.css';

function App() {
  const [content, setContent] = useState('# Title\n\n```ts\nconst ok = true;\n```');

  return (
    <div className="grid max-w-5xl gap-6 md:grid-cols-2">
      <Editor content={content} onChange={setContent} config={{ theme: 'dark' }} />
      <ContentEditorPreview content={content} config={{ theme: 'dark' }} />
    </div>
  );
}
```

## Headless mode

Components never import CSS on their own: the default look is opt-in through `@caeher/react-tiptap-editor/style`. To drop the built-in Tailwind classes as well, pass `unstyled: true`:

```tsx
<Editor config={{ unstyled: true }} className="my-editor" />
```

In headless mode only stable hooks remain for your own styles: semantic classes (`te-editor`, `te-preview`, `tiptap-root`, `tiptap-editor-shell`, `te-toolbar-button`, `te-bubble-button`) and state attributes (`data-theme`, `data-unstyled`, `data-active`, `aria-pressed`).

## Props Reference

### `<Editor />`

| Prop | Type | Default | Description |
|---|---|---|---|
| `content` | `string` | `''` | Initial markdown content of the editor. |
| `onChange` | `(markdown: string) => void` | `undefined` | Callback fired when the content changes, returning markdown. |
| `placeholder` | `string` | `undefined` | Placeholder text when the editor is empty. |
| `editable` | `boolean` | `true` | Whether the editor is read-only or not. |
| `className` | `string` | `''` | Additional CSS classes for the editor container. |
| `config` | `Partial<EditorConfig>` | `{}` | Advanced configuration for features and images. |

### `<ContentEditorPreview />`

| Prop | Type | Default | Description |
|---|---|---|---|
| `content` | `string` | `''` | Markdown source to render. |
| `className` | `string` | `''` | Additional CSS classes for the outer container. |
| `config` | `Partial<EditorConfig>` | `{}` | Same shape as for `Editor` (features, image, `theme`). Slash commands are always off in preview. |

## Streaming preview (experimental)

`@caeher/react-tiptap-editor/streaming` is an **optional, isolated entry** that renders Markdown while it is being generated (for example by an LLM), powered by [Streamdown](https://streamdown.ai/). The main entry never imports it: if you only use `Editor` / `ContentEditorPreview`, you do not need to install anything new.

> [!NOTE]
> This release defines the streaming contract and packaging. Render batching and theming polish, the preview → editor hand-off, and insertion into an existing document are tracked in issues #2, #3 and #4.

### Installation

```bash
npm install streamdown
# Optional plugins, only for the features you enable:
npm install @streamdown/code      # syntax highlighting (Shiki)
npm install @streamdown/math      # KaTeX (also import 'katex/dist/katex.min.css')
npm install @streamdown/mermaid   # diagrams
npm install @streamdown/cjk       # CJK-friendly emphasis
```

```ts
import 'streamdown/styles.css';                       // Streamdown animations
import '@caeher/react-tiptap-editor/streaming/style'; // maps Streamdown tokens to the --te-* variables
```

Streamdown renders Tailwind CSS utilities, so let Tailwind v4 scan it too (path relative to your CSS file):

```css
@source "../node_modules/streamdown/dist/*.js";
```

### Concepts

| Concept | Meaning |
|---|---|
| **Transport** | Yours: fetch, SSE, WebSocket, AI SDK… The renderer never performs network calls and needs no AI SDK. |
| **Session** | One generation, with an id and a status: `idle` → `streaming` → `completed` \| `cancelled` \| `error`. |
| **Canonical Markdown** | The exact concatenation of the received deltas. Incomplete syntax (`**bold`, open fences, partial links) is repaired **only while rendering** and is never written back. |
| **Animation** | Visual only (`animated`, `caret`). It never changes the received data or the status. |

### Accumulated Markdown (controlled)

Use this when your source already gives you all the text received so far (e.g. a chat message that grows):

```tsx
import { StreamingContentPreview } from '@caeher/react-tiptap-editor/streaming';

<StreamingContentPreview content={message.text} status={isLoading ? 'streaming' : 'completed'} />
```

### Deltas from an `AsyncIterable<string>`

```tsx
import { StreamingContentPreview, useStreamingSession } from '@caeher/react-tiptap-editor/streaming';
import { code } from '@streamdown/code';

function Generate({ prompt }: { prompt: string }) {
  const { state, consume, cancel } = useStreamingSession({
    onComplete: (result) => console.log('done', result.markdown),
    onError: (result) => console.warn('failed, partial text kept:', result.markdown),
  });

  return (
    <>
      <button onClick={() => consume(myTextStream(prompt))}>Generate</button>
      <button onClick={() => cancel()} disabled={state.status !== 'streaming'}>Stop</button>
      <StreamingContentPreview session={state} plugins={{ code }} />
    </>
  );
}
```

`consume()` never rejects: it resolves with the final `StreamingSessionResult`. Cancelling while it waits for the next chunk closes the iterator (`iterator.return()`) and discards any late chunk. With the AI SDK, pass its text stream: `consume(result.textStream)`.

### Push deltas and cancellation

For callback-style sources, start a session and keep its **handle**. A handle is bound to one session: once that session ends or a newer one starts, every call on it returns `false`, so a stale producer can never write into a new session.

```ts
const { start } = useStreamingSession();

const session = start(); // a session that is still streaming is cancelled ('superseded')
try {
  const res = await fetch('/api/generate', { signal: session.signal }); // you own the transport
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!session.append(value)) break; // false once cancelled, superseded or unmounted
  }
  session.complete();
} catch (error) {
  session.fail(error); // no-op (returns false) if the session was already cancelled
}
```

`session.signal` aborts as soon as the session stops being active (complete, error, cancel, superseded, reset, unmount); pass it to `fetch` or your SDK so the request stops too.

| Method | Semantics |
|---|---|
| `start({ sessionId?, initialMarkdown? })` | New `push` session; returns a handle. Retrying means calling it again (new id). |
| `consume(iterable, { signal?, sessionId?, initialMarkdown? })` | New `iterable` session that reads the deltas. Aborting `signal` cancels it with reason `'aborted'`. |
| `handle.append(delta)` | Appends text. Empty deltas are accepted and do not notify. |
| `handle.complete()` / `handle.fail(error)` / `handle.cancel(reason?)` | Terminal transitions. Each callback fires **once**. Partial Markdown is kept on cancel and error. |
| `cancel(reason?)` | Cancels the active session. |
| `reset()` | Cancels (reason `'reset'`) and returns to `idle` with empty Markdown. |
| `dispose()` | Called on unmount: aborts silently, **without callbacks**. The controller stays reusable (React Strict Mode safe). |

A session is fed by exactly one source: `push` (`start`) or `iterable` (`consume`). The preview also takes exactly one source: `content` (+ `status`) **or** `session`; passing both is a type error. `createStreamingSession()` provides the same controller without React.

Cancelling or failing keeps the partial text visible. Nothing is written into an `Editor` automatically: handing the result to the editor is an explicit action of your app (e.g. render `<Editor content={state.markdown} />` once the session is `completed`, or after the user accepts a cancelled/failed result).

### `<StreamingContentPreview />`

| Prop | Type | Default | Description |
|---|---|---|---|
| `content` | `string` | — | Accumulated Markdown. Mutually exclusive with `session`. |
| `status` | `StreamingStatus` | `'idle'` | Reception status of `content`. |
| `session` | `StreamingSessionState` | — | State from `useStreamingSession()`. Mutually exclusive with `content`. |
| `plugins` | `{ code?, math?, mermaid?, cjk? }` | `undefined` | Streamdown plugins you import yourself; only these are loaded. |
| `theme` | `'light' \| 'dark' \| 'system'` | `'system'` | Same values as `EditorConfig.theme`. |
| `animated` | `boolean` | `true` | Animate newly received text (visual only). |
| `caret` | `boolean` | `false` | Show a caret while streaming. |
| `controls` | Streamdown `ControlsConfig` | Streamdown default | Copy/download controls for code, tables, diagrams and images. |
| `mermaid` | Streamdown `MermaidOptions` | `undefined` | `securityLevel` is always forced to `'strict'`. |
| `className` | `string` | `''` | Extra classes for the outer container. |

The container exposes `aria-busy` while streaming, plus `data-status` and `data-session-id`.

### Security defaults

- Raw HTML is **not rendered** (`skipHtml`), mirroring the editor's `html: false`; it stays in the source.
- Incomplete links and images render as inert placeholders until their URL is complete.
- Mermaid always runs with `securityLevel: 'strict'`.

### Preview ↔ TipTap compatibility

Exported as `STREAMING_COMPATIBILITY_MATRIX`. Content the editor cannot represent is never dropped silently: it stays in the canonical Markdown and is reported as a `TiptapIncompatibility` (`kind`, `handling`, source `range`, `message`). Conversions that may lose information require an explicit decision.

| Construct | Preview | Peer | In `Editor` |
|---|---|---|---|
| Paragraphs, headings H1–H4, bold/italic/strike/inline code, links, lists, task lists, blockquote, rule, tables, images | core | — | supported (when enabled in `features`) |
| Headings H5–H6 | core | — | text kept, level lost |
| Fenced code | `code` plugin | `@streamdown/code` | supported (Shiki code block) |
| Math blocks `$$…$$` | `math` plugin | `@streamdown/math` | kept as text |
| Inline math `$…$` | `math` plugin | `@streamdown/math` | requires confirmation (`_`/`*` may become marks) |
| Mermaid | `mermaid` plugin | `@streamdown/mermaid` | kept as a `mermaid` code block |
| CJK-adjacent emphasis | `cjk` plugin | `@streamdown/cjk` | markers may stay literal |
| Footnotes, raw HTML | core / not rendered | — | kept as text |

### Supported versions and verified limitations

| Area | Status |
|---|---|
| Streamdown | `^2.8.0` (verified with 2.8.1), Apache-2.0. Plugins: `@streamdown/code` 2.x and `@streamdown/math` / `mermaid` / `cjk` 1.x, all Apache-2.0. |
| React | 18 and 19 (verified with 18.3 and 19.3). |
| Module format | **ESM only.** Streamdown and its plugins only publish ESM, so there is no CommonJS build of this entry. CommonJS code can load it through a bundler or Node's `require(esm)` (Node ≥ 22.12). |
| SSR / RSC | The entry is marked `"use client"`. Server rendering works; on React 18 Streamdown logs harmless `useLayoutEffect` warnings (not on React 19). |
| TypeScript | Declarations verified with `bundler`, `node16`, `nodenext` and `node10` resolution. The plugin typings need `lib: ["esnext"]` (Shiki) or `skipLibCheck: true`. |
| Visual repair | Repairs come from Streamdown (`remend`). Example: in `**bold [link](https://exa` the incomplete link becomes a placeholder, but the `**` stays literal until more text arrives. |

## Local registry (Verdaccio)

To try an unpublished build in another app without pushing to the public npm registry, run a local Verdaccio instance (proxying everything else from npmjs) and publish from this repo:

```bash
pnpm registry:start
```

In a second terminal, from the library root:

```bash
pnpm publish:local
```

`publish:local` runs `pnpm build` before publishing (`--ignore-scripts` skips `prepack`). If that version is already on the local registry, the script unpublishes it first so you can republish the same semver during development.

Install in another project:

```bash
pnpm add @caeher/react-tiptap-editor@1.8.0 --registry http://127.0.0.1:4873
```

Peer dependencies resolve through Verdaccio's npmjs proxy. Omit `--registry` to use the package published on [npm](https://www.npmjs.com/package/@caeher/react-tiptap-editor) (latest there is 1.6.2 at time of writing).

The repo includes [`.npmrc`](.npmrc) with a host-only dummy auth token for `127.0.0.1:4873` (npm refuses to publish without one even when Verdaccio allows anonymous publish). It does not change the default registry used by `pnpm install` in this project.

## Publication and versions

The package is published on npm as **@caeher/react-tiptap-editor** (public scope). The `dist/` folder is not versioned in git: it is generated in `prepack` when you run `pnpm publish` or `pnpm pack`.

Enable commit-message validation locally (optional but recommended):

```bash
git config core.hooksPath .githooks
git config commit.template .gitmessage
```

### First-time setup (per machine and npm account)

1. Create an [npmjs.com](https://www.npmjs.com/) account with **2FA** in *Authorization and publishing* mode (`npm profile get` should show `two-factor auth: auth-and-writes`).
2. Sign in: `npm login` or `npm login --auth-type=web`.
3. Confirm publish permission on the **@caeher** scope.
4. Dry-run the tarball: `pnpm run pack:check`.
5. Publish with a 2FA OTP when publishing locally: `pnpm run publish:npm -- --otp=123456`.

### CI (GitHub Actions)

[`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) builds and deploys the documentation site to GitHub Pages on every push to `main` (and via `workflow_dispatch`). npm publication is not automated in CI at the moment.

### Each release

1. Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, etc.; see [.gitmessage](.gitmessage)).
2. Bump version and update `CHANGELOG.md`:
   - `pnpm run release:patch` | `release:minor` | `release:major`
   - or `pnpm run release` (bump from commits since the last tag).
3. Push with tags: `git push --follow-tags origin main` (adjust branch if needed).
4. Publish to npm locally: `pnpm run publish:npm -- --otp=<2fa-code>` (`prepack` runs build, tests, and typecheck). Optionally create a **GitHub Release** from the new tag for release notes; docs deploy from `main` separately.

## Contributing

We welcome contributions to `@caeher/react-tiptap-editor`! Follow these steps to set up the project locally:

1. **Fork the repository**
   Go to the [repository page](https://github.com/caeher/react-tiptap-editor) and click the "Fork" button.

2. **Clone your fork**
   ```bash
   git clone https://github.com/YOUR_USERNAME/react-tiptap-editor.git
   cd react-tiptap-editor
   ```

3. **Install dependencies**
   ```bash
   pnpm install
   ```

4. **Make your changes**
   - The editor components are located in `src/components/editor`.
   - Make sure your code follows the existing style.
   - Run `pnpm lint` to check for formatting or linting errors.

5. **Submit a Pull Request**
   - Commit with [Conventional Commits](https://www.conventionalcommits.org/) (see [.gitmessage](.gitmessage)).
   - Push to your fork and submit a PR to the `main` branch of the original repository.

Streaming preview updates are coalesced every `updateInterval` milliseconds (default 32,
minimum 16); terminal states flush the original Markdown immediately. Parent renders
remain controlled by the caller. Timers are removed on unmount.
`autoScroll` defaults to false; when enabled, give the preview a bounded height.
Scrolling away from the bottom suspends following until the reader returns.
The generation indicator is visual only; `aria-busy` exposes reception without
announcing every delta. Reduced-motion preferences disable transitions and animations.

Preview URL policy allows absolute HTTP/HTTPS/mailto links and HTTPS images only.
Relative URLs, unfinished targets and all other protocols are inactive. Raw HTML
is skipped. Plugins are trusted application code, passed explicitly through `plugins`;
no plugin package is imported by this entry. Mermaid uses strict security. A failed
rendering block falls back to its original Markdown, preserving adjacent blocks.
Import `streamdown/styles.css` and the streaming stylesheet; math additionally needs
`katex/dist/katex.min.css`. Code requires `@streamdown/code` (Shiki), diagrams
`@streamdown/mermaid`, math `@streamdown/math`, and CJK `@streamdown/cjk`.
Code copy/download controls are provided by Streamdown through `controls`.

### Accepting a generation into a controlled editor

```tsx
const [document, setDocument] = useState(originalMarkdown);
const { state, start, cancel } = useStreamingSession();
const handoff = useStreamingHandoff({ session: state, onAccept: setDocument });

return <>
  <StreamingContentPreview session={state} />
  <button disabled={!handoff.pending} onClick={() => handoff.accept()}>Accept</button>
  {handoff.incompatibilities.length > 0 && <button onClick={() => handoff.accept(true)}>
    Accept conversion after reviewing source
  </button>}
  <button onClick={handoff.discard}>Discard result</button>
  <Editor content={document} onChange={setDocument} />
</>;
```

Import `useStreamingHandoff` from the streaming entry. The document remains unchanged
on cancellation/error; partial Markdown remains in `handoff.source`. Acceptance is
idempotent per session within the mounted hook, including Strict Mode effect replay.
`autoAccept` is opt-in and only accepts completed results without diagnostics.
Keep the hook mounted across retries. The consumer owns network cancellation and
should pass the session handle's signal to its transport. The built-in inspector is
conservative (it may flag syntax inside code); supply `inspect` for the actual editor
schema and disabled features. Keep `source` separately when accepting a conversion.
No TipTap extensions or editor dependencies are imported by the handoff hook.

`StreamingEditorFlow` composes preview, review controls and a persistent controlled
editor without importing TipTap into the streaming bundle:

```tsx
<StreamingEditorFlow session={state} onAccept={setDocument}
  inspect={source => inspectStreamingMarkdown(source, ['table'])}
  review={result => <>
    <button disabled={!result.pending} onClick={() => result.accept()}>Accept</button>
    {result.incompatibilities.length > 0 && <button onClick={() => result.accept(true)}>
      Confirm conversion after reviewing original source
    </button>}
    <button onClick={result.discard}>Discard</button>
  </>}>
  <Editor content={document} onChange={setDocument} />
</StreamingEditorFlow>
```

Pass disabled schema features to `inspectStreamingMarkdown` (second argument).
Acceptance replaces the controlled document; it does not insert into an existing
selection. Persist canonical source separately for audit/recovery across reset.
Run controller tests with `node --experimental-strip-types --test tests/streaming-session.test.mjs`.

Streaming regression tests: `pnpm exec vitest run` (jsdom, real Streamdown renderer).
They cover Suspense-compatible SSR/hydration, a burst of 100 controlled updates,
terminal flush, timer cleanup, Strict Mode acceptance and a deliberately failing
math plugin. Use React streaming SSR (`renderToReadableStream` or
`renderToPipeableStream`); `renderToString` cannot resolve Streamdown Suspense.
The burst test measures visual DOM mutations, rather than parent React renders:
controlled parents still render when their own state changes, while Streamdown
receives coalesced content. It asserts fewer than 100 visual mutations.
## Insert streaming output at a selection

The optional streaming entry exports `createStreamingInsertion`. Obtain the live
TipTap instance through `<Editor onEditorReady={setEditor} />`, create the
integration once per editor, and dispose it when its owner unmounts:

```tsx
const session = createStreamingSession();
const insertion = createStreamingInsertion({ editor, session, autoAccept: false });
const handle = session.start();
insertion.capture(handle.sessionId); // immediately, before appending deltas
handle.append('**Generated text**');
handle.complete();
insertion.accept();
// cleanup: insertion.dispose(); session.dispose();
```

Subscribe to the controller (or use `useSyncExternalStore`) and pass its snapshot
to `StreamingContentPreview`; its existing update batching keeps partial Markdown
outside the persistent document. An empty selection inserts at the captured
cursor; a nonempty selection replaces its mapped range. Generation never focuses
the editor. Acceptance places the cursor after the inserted result without
forcing focus, emits the normal editor update, and creates one isolated undo step.

Local edits outside the target are preserved. If an edit intersects the target,
`insertion.getState().conflict` becomes true and automatic acceptance stops.
Ask the user to select a new destination, then explicitly call
`insertion.accept({ useCurrentSelection: true })`. This uses the current selection
instead of overwriting the conflicted range. Compatibility warnings block
acceptance unless `confirmLoss: true` is explicitly supplied. Pass `inspect` to
include disabled-feature diagnostics for your editor configuration.

Only completed, current sessions can be accepted. Cancel/error, discard, disposal,
and editor destruction leave the document untouched. Read-only editors reject
capture and acceptance. `autoAccept: true` opts into acceptance on completion;
conflicts and compatibility warnings still require manual review.

