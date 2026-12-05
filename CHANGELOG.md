# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.0.0/) y [Semantic Versioning](https://semver.org/lang/es/).

# [1.9.0](https://github.com/caeher/react-tiptap-editor/compare/v1.8.0...v1.9.0) (2026-12-05)

- Add GitHub Pages documentation site with live examples (`pnpm dev:docs`) and deploy workflow on `main`.
- Add headless mode (`config.unstyled`) with semantic `te-*` hooks; stylesheet import is opt-in via `/style` or app-owned CSS (`examples/styles/editor.css`).
- Bundle TipTap, Shiki, Markdown, Streamdown, and `@streamdown/*` plugins as runtime dependencies; React and React DOM remain the only peer dependencies.
- Add local Verdaccio publish scripts and release tooling (standard-version, commit-msg hook, `prepack` checks).

# [1.8.0](https://github.com/caeher/react-tiptap-editor/compare/v1.7.0...v1.8.0) (2026-12-05)

- Raise minimum TipTap peer dependencies to `^3.32.0`.
- Add pnpm `overrides` for patched transitive dependencies and pin ProseMirror packages used in tests.
- Refresh development toolchain (Vite, ESLint, typescript-eslint, tsup) and KaTeX dev dependency.

# [1.7.0](https://github.com/caeher/react-tiptap-editor/compare/v1.6.2...v1.7.0) (2026-12-05)

- Add optional `@caeher/react-tiptap-editor/streaming` entry with progressive Markdown preview, session controller, editor handoff, and cursor/selection insertion.
- Add deterministic playground scenarios, integration tests, tarball smoke checks, and a 50 KiB performance benchmark.
- Document streaming installation, public API, transport adapters, compatibility, and validation commands in `docs/streaming.md`.
- Fix handoff render-time ref reads, duplicate StarterKit underline registration, CSS export typings under TypeScript 6, and structured insertion slice boundaries.

# [1.2.0](https://github.com/caeher/react-tiptap-editor/compare/v1.1.0...v1.2.0) (2026-05-10)


### Bug Fixes

* re-export SlashItem from useEditorSlashCommand to fix broken imports ([3c5d72c](https://github.com/caeher/react-tiptap-editor/commit/3c5d72cb78e750e0f340b53731669760de804550))
* resolve lint errors and avoid circular dependencies by refactoring types ([1b5d3be](https://github.com/caeher/react-tiptap-editor/commit/1b5d3bec9f4ef6866aabc04da80b94cbad772341))


### Features

* implement comprehensive editor improvements including theming, extensibility, and accessibility ([58188ca](https://github.com/caeher/react-tiptap-editor/commit/58188ca123fb23d74ca88fb6e139957a33a4efd3))

# [1.1.0](https://github.com/caeher/react-tiptap-editor/compare/v1.0.0...v1.1.0) (2026-05-10)


### Bug Fixes

* EditorCodeBlockBar linter ([d37898f](https://github.com/caeher/react-tiptap-editor/commit/d37898fe111ec9967cc50d31f3ac0227ef1cba8e))


### Features

* add options to codeblocks ([f200f3a](https://github.com/caeher/react-tiptap-editor/commit/f200f3a65700570c738ff4040a36fe43f6867bc1))

# 1.0.0 (2026-05-03)


### Bug Fixes

* configures semantic releases ([10bb056](https://github.com/caeher/react-tiptap-editor/commit/10bb056ed5dd57188558a9e57b3ddf87ffdbbf24))
* editor componentes ([de6a647](https://github.com/caeher/react-tiptap-editor/commit/de6a647f4d7936c2993a31e6372187c3dd2c5665))
* link images ([c61422c](https://github.com/caeher/react-tiptap-editor/commit/c61422c58d6913ddc5eca0f8f637c67f6086f58d))


### Features

* replace native link prompt with custom popover in toolbar ([0f23634](https://github.com/caeher/react-tiptap-editor/commit/0f23634b0daeec1b6b657a280543bbad0e83227a))
