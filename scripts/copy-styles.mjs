import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';

for (const [source, name] of [['src/components/editor/editor.css', 'index'], ['src/streaming/streaming.css', 'streaming']]) {
  copyFileSync(source, `dist/${name}.css`);
  writeFileSync(`dist/${name}.css.d.ts`, 'export {};\n');
}

writeFileSync('dist/streaming.d.ts', "export * from './streaming/index';\n");

mkdirSync('dist/plugins', { recursive: true });
for (const name of ['math', 'chemistry', 'diagrams', 'citations', 'footnotes', 'figures', 'cross-references', 'toc', 'callouts']) {
  for (const extension of ['js', 'cjs', 'js.map', 'cjs.map']) {
    const source = `dist/plugin-entries/${name}.${extension}`;
    try { copyFileSync(source, `dist/plugins/${name}.${extension}`); } catch (error) {
      if (!error || typeof error !== 'object' || !('code' in error) || error.code !== 'ENOENT') throw error;
    }
  }
  copyFileSync(`dist/plugin-entries/${name}.d.ts`, `dist/plugins/${name}.d.ts`);
  copyFileSync('src/plugins/plugin.css', `dist/plugins/${name}.css`);
  writeFileSync(`dist/plugins/${name}.css.d.ts`, 'export {};\n');
}
rmSync('dist/plugin-entries', { recursive: true, force: true });
