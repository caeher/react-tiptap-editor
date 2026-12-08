import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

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
  const pluginStyles = name === 'math'
    ? readFileSync('src/plugins/math.css', 'utf8')
    : name === 'chemistry'
      ? readFileSync('src/plugins/chemistry.css', 'utf8')
    : name === 'citations'
      ? readFileSync('src/plugins/citations.css', 'utf8')
      : name === 'footnotes'
        ? readFileSync('src/plugins/footnotes.css', 'utf8')
      : name === 'figures'
        ? readFileSync('src/plugins/figures.css', 'utf8')
      : name === 'cross-references'
        ? readFileSync('src/plugins/cross-references.css', 'utf8')
      : name === 'toc'
        ? readFileSync('src/plugins/toc.css', 'utf8')
      : name === 'diagrams'
        ? readFileSync('src/plugins/diagrams.css', 'utf8')
      : name === 'callouts'
        ? readFileSync('src/plugins/callouts.css', 'utf8')
      : readFileSync('src/plugins/plugin.css', 'utf8');
  writeFileSync(`dist/plugins/${name}.css`, pluginStyles);
  writeFileSync(`dist/plugins/${name}.css.d.ts`, 'export {};\n');
}
rmSync('dist/plugin-entries', { recursive: true, force: true });
