import { useMemo, useState } from 'react'
import { ContentEditorPreview, Editor } from '@caeher/react-tiptap-editor'
import {
  citationsPlugin,
  createCitationSettingsStore,
} from '@caeher/react-tiptap-editor/plugins/citations'
import '@caeher/react-tiptap-editor/plugins/citations/style'

const initialMarkdown = `# Citations and bibliography

An author-date citation with a locator [@doe2024, p. 12].

The missing key remains visible until its reference is added [@missing2026].

\`\`\`bibliography bibtex
@article{doe2024,
  title = {A Portable Research Result},
  author = {Doe, Jane},
  year = {2024},
  journal = {Journal of the Playground}
}
\`\`\`

:::references
:::
`

export default function CitationsDemo({ theme }: { theme: 'light' | 'dark' }) {
  const [content, setContent] = useState(initialMarkdown)
  const [style, setStyle] = useState<'apa' | 'vancouver'>('apa')
  const settings = useMemo(() => createCitationSettingsStore({ style: 'apa', locale: 'en-US' }), [])
  const plugins = useMemo(() => [citationsPlugin({ source: 'embedded', settings })], [settings])

  return (
    <section className="my-10 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-labelledby="citations-demo-title">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-cyan-600 dark:text-cyan-400">Optional plugin · Citation.js + citeproc</p>
          <h2 id="citations-demo-title" className="text-xl font-bold text-slate-900 dark:text-white">Citations and generated bibliography</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
            Change style without editing the Markdown. The embedded source travels with this document; the unknown key stays visible in both surfaces.
          </p>
        </div>
        <div className="flex gap-2" aria-label="Citation style">
          <button type="button" aria-pressed={style === 'apa'} onClick={() => { setStyle('apa'); settings.update({ style: 'apa', locale: 'en-US' }) }} className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700">
            APA author-date
          </button>
          <button type="button" aria-pressed={style === 'vancouver'} onClick={() => { setStyle('vancouver'); settings.update({ style: 'vancouver', locale: 'en-US' }) }} className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700">
            Vancouver numeric
          </button>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <h3 className="mb-2 text-sm font-semibold">Editable Markdown</h3>
          <Editor content={content} onChange={setContent} plugins={plugins} config={{ theme, unstyled: true }} />
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <h3 className="mb-2 text-sm font-semibold">Read-only preview</h3>
          <ContentEditorPreview content={content} plugins={plugins} config={{ theme, unstyled: true }} />
        </div>
      </div>
      <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
        Citation data is text-only and resolved locally. A missing key is reported as pending rather than silently omitted.
      </p>
    </section>
  )
}
