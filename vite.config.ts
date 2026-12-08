import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'path';

// https://vitejs.dev/config/
export default defineConfig(() => {
  return {
    root: 'playground',
    plugins: [
      react(),
      tailwindcss(),
    ],
    resolve: {
      alias: [
        { find: /^@caeher\/react-tiptap-editor\/plugins\/cross-references\/style$/, replacement: resolve(__dirname, 'src/plugins/cross-references.css') },
        { find: /^@caeher\/react-tiptap-editor\/plugins\/cross-references$/, replacement: resolve(__dirname, 'src/plugin-entries/cross-references.ts') },
        { find: /^@caeher\/react-tiptap-editor\/plugins\/toc\/style$/, replacement: resolve(__dirname, 'src/plugins/toc.css') },
        { find: /^@caeher\/react-tiptap-editor\/plugins\/toc$/, replacement: resolve(__dirname, 'src/plugin-entries/toc.ts') },
        { find: /^@caeher\/react-tiptap-editor$/, replacement: resolve(__dirname, 'src/index.ts') },
      ],
    },
    build: {
      outDir: '../dist-playground',
      emptyOutDir: true,
    }
  };
});
