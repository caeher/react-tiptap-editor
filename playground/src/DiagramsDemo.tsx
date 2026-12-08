import { useMemo, useState } from 'react'
import { ContentEditorPreview, Editor } from '@caeher/react-tiptap-editor'
import { diagramsPlugin } from '@caeher/react-tiptap-editor/plugins/diagrams'
import '@caeher/react-tiptap-editor/plugins/diagrams/style'

const initialMarkdown = [
  '# Workflow diagram samples',
  '',
  'Flowchart:',
  '',
  '```mermaid',
  'flowchart LR',
  '  Collect[Collect data] --> Clean[Clean records]',
  '  Clean --> Review[Review results]',
  '```',
  '',
  'Sequence:',
  '',
  '```mermaid',
  'sequenceDiagram',
  '  Researcher->>Editor: Add source',
  '  Editor-->>Researcher: Show preview',
  '```',
  '',
  'State:',
  '',
  '```mermaid',
  'stateDiagram-v2',
  '  [*] --> Draft',
  '  Draft --> Reviewed',
  '  Reviewed --> Published',
  '```',
  '',
  'ER:',
  '',
  '```mermaid',
  'erDiagram',
  '  AUTHOR ||--o{ STUDY : writes',
  '  STUDY ||--|{ OBSERVATION : contains',
  '```',
  '',
  'Invalid Mermaid stays in the source and reports a local error:',
  '',
  '```mermaid',
  'flowchart LR',
  '  A[Incomplete] -->',
  '```',
].join('\n')

export default function DiagramsDemo() {
  const [content, setContent] = useState(initialMarkdown)
  const lightPlugins = useMemo(() => [diagramsPlugin({ theme: 'light' })], [])
  const darkPlugins = useMemo(() => [diagramsPlugin({ theme: 'dark' })], [])

  return (
    <section className="my-10 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-labelledby="diagrams-demo-title">
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-cyan-600 dark:text-cyan-400">Optional plugin · Mermaid 12</p>
        <h2 id="diagrams-demo-title" className="text-xl font-bold text-slate-900 dark:text-white">Editable Mermaid diagrams</h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
          Edit the source fences on the left. The read-only preview on the right uses a separate dark theme at the same time;
          unsupported and invalid source stays visible with a local diagnostic.
        </p>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 text-slate-900 dark:border-slate-700">
          <h3 className="mb-2 text-sm font-semibold">Light editor</h3>
          <Editor content={content} onChange={setContent} plugins={lightPlugins} config={{ theme: 'light', unstyled: true }} />
        </div>
        <div className="min-w-0 rounded-xl border border-slate-700 bg-slate-950 p-3 text-slate-100 dark:border-slate-700">
          <h3 className="mb-2 text-sm font-semibold">Dark read-only preview</h3>
          <ContentEditorPreview content={content} plugins={darkPlugins} config={{ theme: 'dark', unstyled: true }} />
        </div>
      </div>
      <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
        The plugin supports flowchart, sequence, state and ER diagrams. Save commits one undo step; Cancel discards the draft.
        Mermaid configuration directives and diagram actions are disabled, and rendered SVG is sanitized locally.
      </p>
    </section>
  )
}
