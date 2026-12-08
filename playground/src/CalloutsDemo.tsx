import { useMemo, useState } from 'react'
import type { Editor as TiptapEditor } from '@tiptap/core'
import { ContentEditorPreview, Editor } from '@caeher/react-tiptap-editor'
import { calloutsPlugin } from '@caeher/react-tiptap-editor/plugins/callouts'
import { crossReferencesPlugin } from '@caeher/react-tiptap-editor/plugins/cross-references'
import { mathPlugin } from '@caeher/react-tiptap-editor/plugins/math'
import '@caeher/react-tiptap-editor/plugins/callouts/style'
import '@caeher/react-tiptap-editor/plugins/cross-references/style'
import '@caeher/react-tiptap-editor/plugins/math/style'
import 'katex/dist/katex.min.css'

const initialMarkdown = String.raw`# Sampling results

The result below uses the stable target [@thm:convergence]. Its displayed number follows the current order.

:::callout note "Field note"
Calibration was checked against the reference sample before each run.
:::

:::callout warning "Sampling limits"
The three measurements do not represent the whole population.
:::

::::theorem "Convergence of the estimate" {#thm:convergence}
For $a_n = 1/n$, the estimate converges to zero as the sample size grows.

:::proof
Given any $\varepsilon > 0$, choose $N > 1/\varepsilon$. Then $n > N$ implies $|a_n| < \varepsilon$.
:::
::::

:::lemma "Bounded error" {#thm:error-bound}
The normalized error stays below the stated sampling threshold.
:::`

export default function CalloutsDemo({ theme }: { theme: 'light' | 'dark' }) {
  const [content, setContent] = useState(initialMarkdown)
  const [editor, setEditor] = useState<TiptapEditor | null>(null)
  const plugins = useMemo(() => [calloutsPlugin(), crossReferencesPlugin(), mathPlugin()], [])

  const moveTheoremAfterLemma = () => {
    if (!editor || editor.isDestroyed) return
    let theorem: { node: typeof editor.state.doc; position: number } | undefined
    let lemma: { node: typeof editor.state.doc; position: number } | undefined
    editor.state.doc.descendants((node, position) => {
      if (node.type.name !== 'scientificCallout') return
      if (node.attrs.kind === 'theorem' && !theorem) theorem = { node, position }
      if (node.attrs.kind === 'lemma' && !lemma) lemma = { node, position }
    })
    if (!theorem || !lemma) return
    const transaction = editor.state.tr.delete(theorem.position, theorem.position + theorem.node.nodeSize)
    const destination = transaction.mapping.map(lemma.position + lemma.node.nodeSize)
    transaction.insert(destination, theorem.node)
    editor.view.dispatch(transaction.scrollIntoView())
  }

  return (
    <section className="my-10 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-labelledby="callouts-demo-title">
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-cyan-600 dark:text-cyan-400">Optional plugin · callouts</p>
        <h2 id="callouts-demo-title" className="text-xl font-bold text-slate-900 dark:text-white">Callouts and theorem numbering</h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
          Edit the note, warning, theorem, proof, math, or stable reference. The preview shares the same derived numbering.
        </p>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <button type="button" onClick={moveTheoremAfterLemma} disabled={!editor} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200">
          Move theorem after lemma
        </button>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <h3 className="mb-2 text-sm font-semibold">Editable article</h3>
          <Editor content={content} onChange={setContent} plugins={plugins} onEditorReady={setEditor} unknownPluginSyntax="preserve" config={{ theme, unstyled: true }} />
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <h3 className="mb-2 text-sm font-semibold">Read-only preview</h3>
          <ContentEditorPreview content={content} plugins={plugins} unknownPluginSyntax="preserve" config={{ theme, unstyled: true }} />
        </div>
      </div>
    </section>
  )
}
