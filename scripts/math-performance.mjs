import { cpus } from 'node:os';
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { performance } from 'node:perf_hooks';
import * as katex from 'katex';

const katexDirectory = resolve('node_modules/katex/dist');
const katexPackage = JSON.parse(readFileSync('node_modules/katex/package.json', 'utf8'));
const formulas = Array.from({ length: 100 }, (_, index) => {
  const n = index + 1;
  switch (index % 4) {
    case 0: return `\\frac{x_{${n}}^2 + \\alpha_{${n}}}{\\sum_{k=1}^{n} k}`;
    case 1: return `\\begin{bmatrix} 1 & ${n} \\\\ ${n + 1} & 1 \\end{bmatrix}`;
    case 2: return `\\int_0^1 x^{${(n % 5) + 1}}\\,dx = \\frac{1}{${(n % 5) + 2}}`;
    default: return `\\sum_{j=1}^{${n}} j = \\frac{${n}(${n + 1})}{2}`;
  }
});

const renderOptions = {
  displayMode: false,
  output: 'htmlAndMathml',
  trust: false,
  throwOnError: true,
  maxExpand: 1000,
  maxSize: 20,
};

function renderCorpus() {
  for (const formula of formulas) katex.renderToString(formula, renderOptions);
}

renderCorpus();
const samples = [];
for (let run = 0; run < 10; run += 1) {
  const start = performance.now();
  renderCorpus();
  samples.push(performance.now() - start);
}
const sorted = [...samples].sort((left, right) => left - right);
const medianMs = (sorted[4] + sorted[5]) / 2;

const bundleDirectory = resolve('validation/.math-consumer-bundle');
const outputPaths = [];
function collectJavascript(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) collectJavascript(path);
    else if (entry.isFile() && entry.name.endsWith('.js')) outputPaths.push(path);
  }
}
collectJavascript(bundleDirectory);
const javascriptFiles = outputPaths.map((path) => {
  const contents = readFileSync(path);
  return { file: basename(path), rawBytes: contents.byteLength, gzipBytes: gzipSync(contents).byteLength };
});
if (javascriptFiles.length === 0) throw new Error('Build the isolated consumer assets with `pnpm benchmark:math` before collecting measurements.');
const mathCss = readFileSync('src/plugins/math.css');
const katexCss = readFileSync(resolve(katexDirectory, 'katex.min.css'));
const katexCssSource = katexCss.toString('utf8');
const fontPaths = [...new Set([...katexCssSource.matchAll(/url\((?:['"])?([^)'"\s]+?\.(?:woff2?|ttf|otf))(?:\?[^)'"\s]*)?(?:['"])?\)/g)].map((match) => resolve(katexDirectory, match[1])))];
const fonts = fontPaths.map((path) => ({ file: basename(path), rawBytes: statSync(path).size }));

const report = {
  generatedAt: new Date().toISOString(),
  environment: {
    platform: `${process.platform} ${cpus()[0]?.model ?? 'unknown CPU'}`,
    release: process.version,
    architecture: process.arch,
    katex: katexPackage.version,
  },
  rendering: {
    engine: 'KaTeX renderToString in Node, without DOM rendering',
    equations: formulas.length,
    warmupRuns: 1,
    measuredRuns: samples.length,
    options: renderOptions,
    samplesMs: samples.map((sample) => Number(sample.toFixed(2))),
    minMs: Number(Math.min(...samples).toFixed(2)),
    medianMs: Number(medianMs.toFixed(2)),
    meanMs: Number((samples.reduce((sum, sample) => sum + sample, 0) / samples.length).toFixed(2)),
    maxMs: Number(Math.max(...samples).toFixed(2)),
  },
  isolatedConsumer: {
    entry: 'src/plugin-entries/math.tsx',
    bundler: 'esbuild; browser ESM; minified; dynamic imports split into assets',
    external: ['react', 'react-dom', '@tiptap/*', 'lucide-react'],
    bundled: ['mathPlugin route and KaTeX peer renderer'],
    javascriptFiles,
    javascriptRawBytes: javascriptFiles.reduce((sum, file) => sum + file.rawBytes, 0),
    javascriptGzipBytes: javascriptFiles.reduce((sum, file) => sum + file.gzipBytes, 0),
    styles: [
      { file: 'src/plugins/math.css', rawBytes: mathCss.byteLength, gzipBytes: gzipSync(mathCss).byteLength },
      { file: 'katex/dist/katex.min.css', rawBytes: katexCss.byteLength, gzipBytes: gzipSync(katexCss).byteLength },
    ],
    katexFontAssets: { count: fonts.length, rawBytes: fonts.reduce((sum, font) => sum + font.rawBytes, 0), files: fonts },
  },
};

writeFileSync('validation/math-performance.json', `${JSON.stringify(report, null, 2)}\n`);
rmSync(bundleDirectory, { recursive: true, force: true });
console.log(JSON.stringify(report, null, 2));
