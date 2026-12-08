import { useMemo, useState } from 'react'
import { ContentEditorPreview, Editor } from '@caeher/react-tiptap-editor'
import { footnotesPlugin } from '@caeher/react-tiptap-editor/plugins/footnotes'
import '@caeher/react-tiptap-editor/plugins/footnotes/style'

const initialMarkdown = `# Footnotes

The first measurement used a chilled sample[^method], then repeated the same method[^method]. A separate setup detail follows[^setup].

[^setup]: The instrument was calibrated before each run.

[^method]: The sample stayed below 4 °C during transfer.

    A second paragraph remains editable, with **formatting**.

    - Record the starting temperature
    - Repeat the measurement
`

export default function FootnotesDemo({ theme }: { theme: 'light' | 'dark' }) {
  const [content, setContent] = useState(initialMarkdown)
  const plugins = useMemo(() => [footnotesPlugin()], [])

  return (
    <section className="my-10 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-labelledby="footnotes-demo-title">
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-cyan-600 dark:text-cyan-400">Optional plugin · editable Markdown endnotes</p>
        <h2 id="footnotes-demo-title" className="text-xl font-bold text-slate-900 dark:text-white">Footnotes and backlinks</h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
          The two calls to <code>method</code> share one editable definition. Move a call to see numbering and definition order update; the saved IDs stay stable.
        </p>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <h3 className="mb-2 text-sm font-semibold">Editor</h3>
          <Editor content={content} onChange={setContent} plugins={plugins} unknownPluginSyntax="preserve" config={{ theme, unstyled: true }} />
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <h3 className="mb-2 text-sm font-semibold">Read-only preview</h3>
          <ContentEditorPreview content={content} plugins={plugins} unknownPluginSyntax="preserve" config={{ theme, unstyled: true }} />
        </div>
      </div>
      <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
        Follow each numbered call or its return arrow with the keyboard. Definitions without calls remain in the endnotes list.
      </p>
    </section>
  )
}
