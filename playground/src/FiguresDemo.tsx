import { useMemo, useState } from 'react'
import type { Editor as TiptapEditor } from '@tiptap/core'
import { ContentEditorPreview, Editor } from '@caeher/react-tiptap-editor'
import { figuresPlugin } from '@caeher/react-tiptap-editor/plugins/figures'
import '@caeher/react-tiptap-editor/plugins/figures/style'

const initialMarkdown = `# Results: microscopy and measurements

The four labeled objects below keep their scientific captions in Markdown. Move the first figure or table to see its independent number update in both surfaces.

:::figure {#fig:cells}
![Microscope image of stained cells](./figures/micrograph.svg)

caption: **Figure context.** Stained cells from the control sample at 40x.
:::

:::table {#tbl:conditions}
| Group | Temperature | Replicates |
| --- | ---: | ---: |
| Control | 21 °C | 3 |
| Treated | 21 °C | 3 |

caption: Conditions shared by both experimental groups.
:::

:::figure {#fig:signal}
![Line plot with a rising response](./figures/response.svg)

caption: **Signal response.** Mean normalized intensity over time.
:::

:::table {#tbl:measurements}
| Time | Control | Treated |
| ---: | ---: | ---: |
| 0 min | 0.12 | 0.11 |
| 5 min | 0.21 | 0.36 |
| 10 min | 0.24 | 0.62 |

caption: Normalized signal from three independent measurements.
:::`

export default function FiguresDemo({ theme }: { theme: 'light' | 'dark' }) {
  const [content, setContent] = useState(initialMarkdown)
  const [editor, setEditor] = useState<TiptapEditor | null>(null)
  const plugins = useMemo(() => [figuresPlugin()], [])

  const moveFirstToEnd = (type: 'scientificFigure' | 'scientificTable') => {
    if (!editor || editor.isDestroyed) return
    const wrappers: Array<{ node: typeof editor.state.doc; position: number }> = []
    editor.state.doc.descendants((node, position) => {
      if (node.type.name === type) wrappers.push({ node, position })
    })
    if (wrappers.length < 2) return
    const first = wrappers[0]
    const second = wrappers[1]
    const transaction = editor.state.tr.delete(first.position, first.position + first.node.nodeSize)
    const destination = transaction.mapping.map(second.position + second.node.nodeSize)
    transaction.insert(destination, first.node)
    editor.view.dispatch(transaction)
  }

  return (
    <section className="my-10 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-labelledby="figures-demo-title">
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-cyan-600 dark:text-cyan-400">Optional plugin · figures and tables</p>
        <h2 id="figures-demo-title" className="text-xl font-bold text-slate-900 dark:text-white">Scientific captions and numbering</h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
          Edit captions in the source surface, reorder each sequence with the controls, and compare the same numbered output in preview.
        </p>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => moveFirstToEnd('scientificFigure')} disabled={!editor} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200">
          Move first figure after second
        </button>
        <button type="button" onClick={() => moveFirstToEnd('scientificTable')} disabled={!editor} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200">
          Move first table after second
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
