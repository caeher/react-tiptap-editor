import { copyFileSync, writeFileSync } from 'node:fs';

for (const [source, name] of [['src/components/editor/editor.css', 'index'], ['src/streaming/streaming.css', 'streaming']]) {
  copyFileSync(source, `dist/${name}.css`);
  writeFileSync(`dist/${name}.css.d.ts`, 'export {};\n');
}
