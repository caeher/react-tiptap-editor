import { defineConfig, type Options } from 'tsup';

const external = [
  'react',
  'react-dom',
  '@tiptap/core',
  '@tiptap/react',
  '@tiptap/pm',
  '@tiptap/starter-kit',
  '@tiptap/extension-placeholder',
  '@tiptap/extension-link',
  '@tiptap/extension-image',
  '@tiptap/extension-table',
  '@tiptap/extension-underline',
  '@tiptap/extension-typography',
  '@tiptap/extension-list',
  '@tiptap/extension-dropcursor',
  '@tiptap/suggestion',
  'shiki',
  'tiptap-extension-code-block-shiki',
  'tiptap-markdown',
  'lucide-react',
  // Runtime dependencies imported by the `/streaming` entry only.
  'streamdown',
  /^@streamdown\//,
];

const shared: Options = {
  format: ['esm', 'cjs'],
  dts: true,
  minify: true,
  // `dist` is cleaned by the build script: two parallel configs must not clean each other.
  clean: false,
  external,
  sourcemap: true,
  treeshake: true,
  shims: true,
};

export default defineConfig([
  {
    ...shared,
    entry: { index: 'src/index.ts' },
  },
  {
    ...shared,
    // Isolated entry: the only one that imports `streamdown`.
    entry: { streaming: 'src/streaming/index.ts' },
    // ESM only: `streamdown` and `@streamdown/*` only export an `import` condition,
    // so a CJS build could never `require()` them. CommonJS callers on Node >= 22.12
    // load this ESM file through `require(esm)`.
    format: ['esm'],
    // Streamdown is a client component; keep the boundary for React Server Components.
    banner: { js: '"use client";' },
    // Rollup tree-shaking strips module directives such as "use client"; esbuild keeps them.
    treeshake: false,
  },
]);
