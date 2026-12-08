import { useMemo, useState } from 'react'
import { ContentEditorPreview, Editor } from '@caeher/react-tiptap-editor'
import { mathPlugin } from '@caeher/react-tiptap-editor/plugins/math'
import '@caeher/react-tiptap-editor/plugins/math/style'
import 'katex/dist/katex.min.css'

const initialMarkdown = String.raw`# LaTeX equations

Inline math: $E=mc^2$ and $\sigma_x + \theta_i$.

Currency stays text: $5 and $10. An escaped dollar is \$5. Code spans and fenced code stay literal.

An unclosed delimiter stays visible: $x_i. An unsupported command keeps its source: $\notACommand$.

$$
\int_0^1 x^2\,dx = \frac{1}{3}
$$

$$ {#eq:energy}
E=mc^2
$$
`

export default function MathDemo({ theme }: { theme: 'light' | 'dark' }) {
  const [content, setContent] = useState(initialMarkdown)
  const plugins = useMemo(() => [mathPlugin({ macros: { '\\RR': '\\mathbb{R}' } })], [])

  return (
    <section className="my-10 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-labelledby="math-demo-title">
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-cyan-600 dark:text-cyan-400">Optional plugin · KaTeX</p>
        <h2 id="math-demo-title" className="text-xl font-bold text-slate-900 dark:text-white">Math editor and read-only preview</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Try valid formulas, an unsupported command, currency, escaped dollars, and an incomplete delimiter. The same Markdown is shown in the editor and preview in both themes.
        </p>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <h3 className="mb-2 text-sm font-semibold">Editable source</h3>
          <Editor content={content} onChange={setContent} plugins={plugins} config={{ theme, unstyled: true }} />
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <h3 className="mb-2 text-sm font-semibold">Read-only preview</h3>
          <ContentEditorPreview content={content} plugins={plugins} config={{ theme, unstyled: true }} />
        </div>
      </div>
      <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
        KaTeX styles and fonts are imported explicitly. The plugin itself is loaded from its isolated package route.
      </p>
    </section>
  )
}
