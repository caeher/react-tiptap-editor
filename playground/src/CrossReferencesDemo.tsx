import { useMemo, useState } from 'react'
import type { Editor as TiptapEditor } from '@tiptap/core'
import { ContentEditorPreview, Editor } from '@caeher/react-tiptap-editor'
import { crossReferencesPlugin } from '@caeher/react-tiptap-editor/plugins/cross-references'
import { figuresPlugin } from '@caeher/react-tiptap-editor/plugins/figures'
import { mathPlugin } from '@caeher/react-tiptap-editor/plugins/math'
import '@caeher/react-tiptap-editor/plugins/cross-references/style'
import '@caeher/react-tiptap-editor/plugins/figures/style'
import '@caeher/react-tiptap-editor/plugins/math/style'
import 'katex/dist/katex.min.css'

const initialMarkdown = String.raw`# Results {#sec:results}

The method is in [@sec:methods]. Compare [@eq:energy], [@fig:cells], [@fig:signal], and [@tbl:measurements].

## Methods {#sec:methods}

The labeled display equation is numbered from its current position:

$$ {#eq:energy}
E=mc^2
$$

:::figure {#fig:cells}
![Microscope image of stained cells](./figures/micrograph.svg)

caption: Cells in the control sample.
:::

:::table {#tbl:measurements}
| Time | Response |
| ---: | ---: |
| 0 min | 0.12 |
| 5 min | 0.36 |

caption: Measured response over time.
:::

:::figure {#fig:signal}
![Line plot with a rising response](./figures/response.svg)

caption: Normalized signal after treatment.
:::`

export default function CrossReferencesDemo({ theme }: { theme: 'light' | 'dark' }) {
  const [content, setContent] = useState(initialMarkdown)
  const [editor, setEditor] = useState<TiptapEditor | null>(null)
  const plugins = useMemo(() => [crossReferencesPlugin(), mathPlugin(), figuresPlugin()], [])

  const moveFirstFigureAfterSecond = () => {
    if (!editor || editor.isDestroyed) return
    const figures: Array<{ node: typeof editor.state.doc; position: number }> = []
    editor.state.doc.descendants((node, position) => {
      if (node.type.name === 'scientificFigure') figures.push({ node, position })
    })
    if (figures.length < 2) return
    const [first, second] = figures
    const transaction = editor.state.tr.delete(first.position, first.position + first.node.nodeSize)
    transaction.insert(transaction.mapping.map(second.position + second.node.nodeSize), first.node)
    editor.view.dispatch(transaction)
  }

  return (
    <section className="my-10 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-labelledby="cross-references-demo-title">
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-cyan-600 dark:text-cyan-400">Optional plugin · cross-references</p>
        <h2 id="cross-references-demo-title" className="text-xl font-bold text-slate-900 dark:text-white">Stable scientific references</h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
          Move the first figure after the second. Its label and Markdown call stay fixed while both editor and preview show the new figure number.
        </p>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <button type="button" onClick={moveFirstFigureAfterSecond} disabled={!editor} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200">
          Move first figure after second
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
