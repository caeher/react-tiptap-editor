import { useMemo, useState } from 'react'
import { ContentEditorPreview, Editor } from '@caeher/react-tiptap-editor'
import { chemistryPlugin } from '@caeher/react-tiptap-editor/plugins/chemistry'
import { mathPlugin } from '@caeher/react-tiptap-editor/plugins/math'
import '@caeher/react-tiptap-editor/plugins/chemistry/style'
import '@caeher/react-tiptap-editor/plugins/math/style'
import 'katex/dist/katex.min.css'

const initialMarkdown = `# Chemistry structures and formulas

Edit the source below; the read-only preview uses the same plugin set.

Molecule (aspirin):

\`\`\`smiles
CC(=O)Oc1ccccc1C(=O)O
\`\`\`

Aromatic ring:

\`\`\`smiles
c1ccccc1
\`\`\`

Reaction with agents:

\`\`\`smiles
CCO.O=O>>CC=O.O
\`\`\`

Formula $\\ce{H2O}$; sulfate $\\ce{SO4^2-}$.

$$
\\ce{2 H2 + O2 -> 2 H2O}
$$

Invalid source stays visible with a local diagnostic:

\`\`\`smiles
not-a-valid-structure
\`\`\`
`

export default function ChemistryDemo({ theme }: { theme: 'light' | 'dark' }) {
  const [content, setContent] = useState(initialMarkdown)
  const plugins = useMemo(() => [mathPlugin(), chemistryPlugin({ structures: true, formulas: true, renderer: 'svg' })], [])
  const canvasPlugins = useMemo(() => [chemistryPlugin({ structures: true, renderer: 'canvas' })], [])

  return (
    <section className="my-10 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-labelledby="chemistry-demo-title">
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-cyan-600 dark:text-cyan-400">Optional plugin · SmilesDrawer and mhchem</p>
        <h2 id="chemistry-demo-title" className="text-xl font-bold text-slate-900 dark:text-white">Chemistry editor and preview</h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
          Edit molecules and reaction SMILES in the source. The renderer follows this playground's theme; invalid input keeps its source and reports a block-local error.
        </p>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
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
        Molecules support SVG/canvas; reactions use SVG. mhchem uses the existing math nodes and loads only when a formula needs it. Copy or edit controls keep the original source available.
      </p>
      <div className="mt-6 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
        <h3 className="mb-2 text-sm font-semibold">Canvas molecule preview</h3>
        <ContentEditorPreview content={'```smiles\nCCO\n```'} plugins={canvasPlugins} config={{ theme, unstyled: true }} />
      </div>
    </section>
  )
}
