# Unreleased

- Add deterministic streaming playground scenarios: independent preview, generation
  handoff to an editor, and cursor/selection insertion; include retry, cancel,
  reset, live speed changes, simulated errors and optional plugin fixtures.
- Document streaming installation, public API, transport adapters, compatibility,
  source preservation, conflicts and isolated insertion undo/redo.
- Add chunk-boundary/lifecycle regressions, a 50 KiB performance comparison and
  isolated tarball smoke tests for React 18/19, SSR/hydration, public styles/types
  and traditional consumers without Streamdown.
- Fix handoff render-time ref reads, remove duplicate StarterKit underline
  registration, and provide declarations for public CSS imports under TypeScript 6.
- Keep structured insertion boundaries closed so a trailing generated code block
  cannot absorb the untouched heading or paragraph after the destination.
- Release preparation only: no package version change or automatic publication.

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
