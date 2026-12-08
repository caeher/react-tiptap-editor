import { useMemo, useState } from 'react'
import { ContentEditorPreview, Editor } from '@caeher/react-tiptap-editor'
import { crossReferencesPlugin } from '@caeher/react-tiptap-editor/plugins/cross-references'
import { tocPlugin } from '@caeher/react-tiptap-editor/plugins/toc'
import '@caeher/react-tiptap-editor/plugins/cross-references/style'
import '@caeher/react-tiptap-editor/plugins/toc/style'

const fence = '```'

const initialMarkdown = String.raw`# Study design {#sec:study-design}

${fence}toc
{"minLevel":1,"maxLevel":2,"title":"Article overview"}
${fence}

Long articles can store several tables of contents with different level ranges. Both lists below are derived from the same headings.

## Participants {#sec:participants}

We recorded consent, eligibility, and baseline measurements before the intervention.

### Eligibility

Participants were screened against the protocol and assigned a study identifier.

### Baseline measures

Age, group, and initial response were recorded before treatment.

${fence}toc
{"minLevel":2,"maxLevel":4,"title":"Section details"}
${fence}

## Procedure {#sec:procedure}

The procedure followed the same order for both study groups.

### Collection

Samples were collected at the start and after five minutes.

#### Handling

Samples were kept at a controlled temperature until measurement.

### Analysis

We compared the measured response with the baseline.

## Findings {#sec:findings}

The response increased after treatment and remained within the expected range.

### Limitations

The sample size was small and the follow-up period was short.
`

export default function TocDemo({ theme }: { theme: 'light' | 'dark' }) {
  const [content, setContent] = useState(initialMarkdown)
  const plugins = useMemo(() => [crossReferencesPlugin(), tocPlugin()], [])

  return (
    <section className="my-10 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-labelledby="toc-demo-title">
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-cyan-600 dark:text-cyan-400">Optional plugin · toc</p>
        <h2 id="toc-demo-title" className="text-xl font-bold text-slate-900 dark:text-white">Document table of contents</h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
          The article has two TOC blocks with different heading ranges. Follow a link in the editor or read-only preview; the saved Markdown keeps only each block's options.
        </p>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <h3 className="mb-2 text-sm font-semibold">Editable article</h3>
          <Editor content={content} onChange={setContent} plugins={plugins} unknownPluginSyntax="preserve" config={{ theme, unstyled: true }} />
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <h3 className="mb-2 text-sm font-semibold">Read-only preview</h3>
          <ContentEditorPreview content={content} plugins={plugins} unknownPluginSyntax="preserve" config={{ theme, unstyled: true }} />
        </div>
      </div>
    </section>
  )
}
