import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@caeher/react-tiptap-editor/plugins/math/style': resolve(__dirname, '../src/plugins/math.css'),
      '@caeher/react-tiptap-editor/plugins/math': resolve(__dirname, '../src/plugin-entries/math.tsx'),
      '@caeher/react-tiptap-editor/plugins/citations/style': resolve(__dirname, '../src/plugins/citations.css'),
      '@caeher/react-tiptap-editor/plugins/citations': resolve(__dirname, '../src/plugin-entries/citations.tsx'),
      '@caeher/react-tiptap-editor/plugins/footnotes/style': resolve(__dirname, '../src/plugins/footnotes.css'),
      '@caeher/react-tiptap-editor/plugins/footnotes': resolve(__dirname, '../src/plugin-entries/footnotes.ts'),
      '@caeher/react-tiptap-editor/plugins/figures/style': resolve(__dirname, '../src/plugins/figures.css'),
      '@caeher/react-tiptap-editor/plugins/figures': resolve(__dirname, '../src/plugin-entries/figures.ts'),
      '@caeher/react-tiptap-editor/plugins/chemistry/style': resolve(__dirname, '../src/plugins/chemistry.css'),
      '@caeher/react-tiptap-editor/plugins/chemistry': resolve(__dirname, '../src/plugin-entries/chemistry.ts'),
      '@caeher/react-tiptap-editor/plugins/diagrams/style': resolve(__dirname, '../src/plugins/diagrams.css'),
      '@caeher/react-tiptap-editor/plugins/diagrams': resolve(__dirname, '../src/plugin-entries/diagrams.ts'),
      '@caeher/react-tiptap-editor/plugins/cross-references/style': resolve(__dirname, '../src/plugins/cross-references.css'),
      '@caeher/react-tiptap-editor/plugins/cross-references': resolve(__dirname, '../src/plugin-entries/cross-references.ts'),
      '@caeher/react-tiptap-editor/plugins/toc/style': resolve(__dirname, '../src/plugins/toc.css'),
      '@caeher/react-tiptap-editor/plugins/toc': resolve(__dirname, '../src/plugin-entries/toc.ts'),
      '@caeher/react-tiptap-editor/plugins/callouts/style': resolve(__dirname, '../src/plugins/callouts.css'),
      '@caeher/react-tiptap-editor/plugins/callouts': resolve(__dirname, '../src/plugin-entries/callouts.ts'),
      '@caeher/react-tiptap-editor': resolve(__dirname, '../src/index.ts'),
    },
  },
})
