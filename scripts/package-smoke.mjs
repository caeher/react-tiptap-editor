import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const output = resolve(root, 'validation');
mkdirSync(output, { recursive: true });
const workspace = mkdtempSync(join(tmpdir(), 'tiptap-package-smoke-'));
function run(command, args, cwd) {
  // No interpolated shell input: npm's JS CLI is invoked directly on Windows.
  const cli = command === 'npm' ? process.env.npm_execpath : null;
  const npmCli = cli?.endsWith('npm-cli.js') ? cli : join(process.execPath, '..', 'node_modules', 'npm', 'bin', 'npm-cli.js');
  const result = command === 'npm'
    ? spawnSync(process.execPath, [npmCli, ...args], { cwd, encoding: 'utf8', timeout: 300_000 })
    : spawnSync(command, args, { cwd, encoding: 'utf8', timeout: 120_000 });
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')}\n${result.stdout}\n${result.stderr}\n${result.error ?? ''}`);
  return result.stdout.trim();
}
const packed = JSON.parse(run('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', workspace], root));
const tarball = join(workspace, packed[0].filename);
const rootImportsMath = /(?:\bfrom\s*|\bimport\s*\(|\brequire\s*\()\s*['"](?:katex|smiles-drawer)(?:\/[^'"]*)?['"]/.test(
  readFileSync(join(root, 'dist/index.js'), 'utf8') + readFileSync(join(root, 'dist/index.cjs'), 'utf8'),
);
if (rootImportsMath) throw new Error('The package root statically imports KaTeX or SmilesDrawer.');
const rootBundle = readFileSync(join(root, 'dist/index.js'), 'utf8') + readFileSync(join(root, 'dist/index.cjs'), 'utf8');
if (/(?:\bfrom\s*|\bimport\s*\(|\brequire\s*\()\s*['"](?:mermaid|dompurify)(?:\/[^'"]*)?['"]/.test(rootBundle)) {
  throw new Error('The package root statically imports Mermaid or DOMPurify.');
}
if (/(?:\bfrom\s*|\bimport\s*\(|\brequire\s*\()\s*['"](?:@citation-js\/[^'"]+|citeproc)(?:\/[^'"]*)?['"]/.test(rootBundle)) {
  throw new Error('The package root statically imports Citation.js or citeproc.');
}
const packedPaths = new Set(packed[0].files.map((file) => file.path));
if (!packedPaths.has('dist/plugins/math.js') || !packedPaths.has('dist/plugins/math.css') || !packedPaths.has('dist/plugins/math.d.ts')) {
  throw new Error('The math route, style route, or declarations are missing from the tarball.');
}
if (!packedPaths.has('dist/plugins/chemistry.js') || !packedPaths.has('dist/plugins/chemistry.css') || !packedPaths.has('dist/plugins/chemistry.d.ts')) {
  throw new Error('The chemistry route, style route, or declarations are missing from the tarball.');
}
if (!packedPaths.has('dist/plugins/citations.js') || !packedPaths.has('dist/plugins/citations.css') || !packedPaths.has('dist/plugins/citations.d.ts')) {
  throw new Error('The citations route, style route, or declarations are missing from the tarball.');
}
if (!packedPaths.has('dist/plugins/footnotes.js') || !packedPaths.has('dist/plugins/footnotes.css') || !packedPaths.has('dist/plugins/footnotes.d.ts')) {
  throw new Error('The footnotes route, style route, or declarations are missing from the tarball.');
}
if (!packedPaths.has('dist/plugins/cross-references.js') || !packedPaths.has('dist/plugins/cross-references.css') || !packedPaths.has('dist/plugins/cross-references.d.ts')) {
  throw new Error('The cross-references route, style route, or declarations are missing from the tarball.');
}
if (!packedPaths.has('dist/plugins/toc.js') || !packedPaths.has('dist/plugins/toc.cjs') || !packedPaths.has('dist/plugins/toc.css') || !packedPaths.has('dist/plugins/toc.d.ts')) {
  throw new Error('The TOC route, style route, or declarations are missing from the tarball.');
}
if (!readFileSync(join(root, 'dist/plugins/math.css'), 'utf8').includes('.te-math-node')) {
  throw new Error('The packaged math stylesheet is missing its editor styles.');
}
if (!readFileSync(join(root, 'dist/plugins/chemistry.css'), 'utf8').includes('.te-chemistry-node')) {
  throw new Error('The packaged chemistry stylesheet is missing its editor styles.');
}
if (!readFileSync(join(root, 'dist/plugins/citations.css'), 'utf8').includes('.te-citation-node')) {
  throw new Error('The packaged citations stylesheet is missing its editor styles.');
}
if (!readFileSync(join(root, 'dist/plugins/footnotes.css'), 'utf8').includes('.te-footnote-reference')) {
  throw new Error('The packaged footnotes stylesheet is missing its editor styles.');
}
if (!readFileSync(join(root, 'dist/plugins/cross-references.css'), 'utf8').includes('.te-cross-reference')) {
  throw new Error('The packaged cross-references stylesheet is missing its editor styles.');
}
if (!readFileSync(join(root, 'dist/plugins/toc.css'), 'utf8').includes('.te-table-of-contents')) {
  throw new Error('The packaged TOC stylesheet is missing its editor styles.');
}
const katexCssPath = join(root, 'node_modules/katex/dist/katex.min.css');
if (!existsSync(katexCssPath) || !existsSync(join(root, 'node_modules/katex/dist/fonts/KaTeX_Main-Regular.woff2'))) {
  throw new Error('The explicit KaTeX stylesheet or its font assets cannot be resolved.');
}
const results = [];
for (const major of [18, 19]) {
  const consumer = join(workspace, `react-${major}`); mkdirSync(consumer);
  const dependencies = {};
  Object.assign(dependencies, {
    [manifest.name]: `file:${tarball.replaceAll('\\', '/')}`,
    react: `${major}`, 'react-dom': `${major}`, '@types/react': `${major}`, '@types/react-dom': `${major}`,
    typescript: manifest.devDependencies.typescript, jsdom: manifest.devDependencies.jsdom,
  });
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module', dependencies }, null, 2));
  console.log(`Installing isolated React ${major} consumer with the editor as its only editor dependency...`);
  run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund'], consumer);
  writeFileSync(join(consumer, 'traditional.mjs'), readFileSync(join(root, 'scripts', 'package-traditional.mjs'), 'utf8'));
  const traditional = JSON.parse(run(process.execPath, ['traditional.mjs'], consumer).split('\n').at(-1));
  writeFileSync(join(consumer, 'math-route.mjs'), `import { mathPlugin, PLUGIN_ID } from '${manifest.name}/plugins/math';\nconst plugin = mathPlugin();\nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID }));\n`);
  const mathRoute = JSON.parse(run(process.execPath, ['math-route.mjs'], consumer).split('\n').at(-1));
  if (mathRoute.plugin !== 'math' || mathRoute.route !== 'math') throw new Error('The math package route could not be loaded without rendering.');
  writeFileSync(join(consumer, 'chemistry-route.mjs'), `import { chemistryPlugin, PLUGIN_ID } from '${manifest.name}/plugins/chemistry';\nconst plugin = chemistryPlugin();\nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID, renderer: plugin.id }));\n`);
  const chemistryRoute = JSON.parse(run(process.execPath, ['chemistry-route.mjs'], consumer).split('\n').at(-1));
  if (chemistryRoute.plugin !== 'chemistry' || chemistryRoute.route !== 'chemistry') throw new Error('The chemistry route could not be loaded without its optional renderer peer.');
  writeFileSync(join(consumer, 'diagrams-route.mjs'), `import { diagramsPlugin, PLUGIN_ID } from '${manifest.name}/plugins/diagrams';\nconst plugin = diagramsPlugin();\nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID }));\n`);
  const diagramsRoute = JSON.parse(run(process.execPath, ['diagrams-route.mjs'], consumer).split('\n').at(-1));
  if (diagramsRoute.plugin !== 'diagrams' || diagramsRoute.route !== 'diagrams') throw new Error('The diagrams route could not load without optional renderer peers.');
  writeFileSync(join(consumer, 'diagrams-route.cjs'), `const { diagramsPlugin, PLUGIN_ID } = require('${manifest.name}/plugins/diagrams');\nconst plugin = diagramsPlugin();\nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID }));\n`);
  const diagramsCommonJSRoute = JSON.parse(run(process.execPath, ['diagrams-route.cjs'], consumer).split('\n').at(-1));
  if (diagramsCommonJSRoute.plugin !== 'diagrams' || diagramsCommonJSRoute.route !== 'diagrams') throw new Error('The diagrams CommonJS route could not load without optional renderer peers.');
  const diagramsCjs = readFileSync(join(root, 'dist/plugins/diagrams.cjs'), 'utf8');
  if (!/import\(["']mermaid["']\)/.test(diagramsCjs) || !/import\(["']dompurify["']\)/.test(diagramsCjs)) {
    throw new Error('The CommonJS diagrams route must keep Mermaid and DOMPurify as lazy ESM imports.');
  }
  writeFileSync(join(consumer, 'citations-route.mjs'), `import { citationsPlugin, PLUGIN_ID } from '${manifest.name}/plugins/citations';\nconst plugin = citationsPlugin({source:'embedded'});\nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID }));\n`);
  const citationsRoute = JSON.parse(run(process.execPath, ['citations-route.mjs'], consumer).split('\n').at(-1));
  if (citationsRoute.plugin !== 'citations' || citationsRoute.route !== 'citations') throw new Error('The citations route could not load without its optional peers.');
  writeFileSync(join(consumer, 'footnotes-route.mjs'), `import { footnotesPlugin, PLUGIN_ID } from '${manifest.name}/plugins/footnotes';\nconst plugin = footnotesPlugin();\nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID }));\n`);
  const footnotesRoute = JSON.parse(run(process.execPath, ['footnotes-route.mjs'], consumer).split('\n').at(-1));
  if (footnotesRoute.plugin !== 'footnotes' || footnotesRoute.route !== 'footnotes') throw new Error('The footnotes package route could not be loaded.');
  writeFileSync(join(consumer, 'cross-references-route.mjs'), `import { crossReferencesPlugin, PLUGIN_ID } from '${manifest.name}/plugins/cross-references';\nconst plugin = crossReferencesPlugin();\nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID }));\n`);
  const crossReferencesRoute = JSON.parse(run(process.execPath, ['cross-references-route.mjs'], consumer).split('\n').at(-1));
  if (crossReferencesRoute.plugin !== 'cross-references' || crossReferencesRoute.route !== 'cross-references') throw new Error('The cross-references package route could not be loaded.');
  writeFileSync(join(consumer, 'toc-route.mjs'), `import { tocPlugin, PLUGIN_ID } from '${manifest.name}/plugins/toc';\nconst plugin = tocPlugin();\nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID }));\n`);
  const tocRoute = JSON.parse(run(process.execPath, ['toc-route.mjs'], consumer).split('\n').at(-1));
  if (tocRoute.plugin !== 'toc' || tocRoute.route !== 'toc' || tocRoute.requires?.[0] !== 'cross-references') throw new Error('The TOC package route could not load or did not declare its cross-reference dependency.');
  writeFileSync(join(consumer, 'toc-route.cjs'), `const { tocPlugin, PLUGIN_ID } = require('${manifest.name}/plugins/toc');\nconst plugin = tocPlugin();\nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID }));\n`);
  const tocCommonJSRoute = JSON.parse(run(process.execPath, ['toc-route.cjs'], consumer).split('\n').at(-1));
  if (tocCommonJSRoute.plugin !== 'toc' || tocCommonJSRoute.route !== 'toc') throw new Error('The TOC CommonJS route could not be loaded.');
  writeFileSync(join(consumer, 'commonjs.cjs'), readFileSync(join(root, 'scripts', 'package-cjs-consumer.cjs'), 'utf8'));
  const commonJS = JSON.parse(run(process.execPath, ['commonjs.cjs'], consumer).split('\n').at(-1));
  if (!commonJS.commonJS || !commonJS.dynamicImport || !commonJS.chemistryRoute) throw new Error('CommonJS consumer did not load its isolated chemistry route or an ESM-only renderer.');
  const fixture = readFileSync(join(root, 'scripts', 'package-consumer.mjs'), 'utf8');
  writeFileSync(join(consumer, 'streaming.mjs'), fixture);
  const streaming = JSON.parse(run(process.execPath, ['streaming.mjs'], consumer).split('\n').at(-1));
  writeFileSync(join(consumer, 'consumer.tsx'), `
import { Editor, ContentEditorPreview, type EditorProps } from '${manifest.name}';
import { PLUGIN_ID as mathPlugin, mathPlugin as createMathPlugin, type EditorPlugin as MathPlugin, type MathPluginOptions } from '${manifest.name}/plugins/math';
import { PLUGIN_ID as chemistryPlugin, chemistryPlugin as createChemistryPlugin, type EditorPlugin as ChemistryPlugin, type ChemistryPluginOptions } from '${manifest.name}/plugins/chemistry';
import { PLUGIN_ID as diagramsPlugin, type EditorPlugin as DiagramsPlugin } from '${manifest.name}/plugins/diagrams';
import { PLUGIN_ID as citationsPlugin, type EditorPlugin as CitationsPlugin } from '${manifest.name}/plugins/citations';
import { citationsPlugin as createCitationsPlugin, type CitationPluginOptions } from '${manifest.name}/plugins/citations';
import { PLUGIN_ID as footnotesPlugin, type EditorPlugin as FootnotesPlugin } from '${manifest.name}/plugins/footnotes';
import { footnotesPlugin as createFootnotesPlugin } from '${manifest.name}/plugins/footnotes';
import { PLUGIN_ID as figuresPlugin, type EditorPlugin as FiguresPlugin } from '${manifest.name}/plugins/figures';
import { PLUGIN_ID as crossReferencesPlugin, type EditorPlugin as CrossReferencesPlugin } from '${manifest.name}/plugins/cross-references';
import { PLUGIN_ID as tocPlugin, tocPlugin as createTocPlugin, type EditorPlugin as TocPlugin } from '${manifest.name}/plugins/toc';
import { PLUGIN_ID as calloutsPlugin, type EditorPlugin as CalloutsPlugin } from '${manifest.name}/plugins/callouts';
import { StreamingContentPreview, StreamingEditorFlow, createStreamingSession, createStreamingInsertion, useStreamingSession, useStreamingHandoff, inspectStreamingMarkdown, STREAMING_COMPATIBILITY_MATRIX, type StreamingInsertionOptions } from '${manifest.name}/streaming';
import '${manifest.name}/style';
import '${manifest.name}/streaming/style';
import '${manifest.name}/plugins/math/style';
import '${manifest.name}/plugins/chemistry/style';
import '${manifest.name}/plugins/diagrams/style';
import '${manifest.name}/plugins/citations/style';
import '${manifest.name}/plugins/footnotes/style';
import '${manifest.name}/plugins/figures/style';
import '${manifest.name}/plugins/cross-references/style';
import '${manifest.name}/plugins/toc/style';
import '${manifest.name}/plugins/callouts/style';
const props: EditorProps = {content:'hello'};
const pluginContracts: Array<[string, MathPlugin | ChemistryPlugin | DiagramsPlugin | CitationsPlugin | FootnotesPlugin | FiguresPlugin | CrossReferencesPlugin | TocPlugin | CalloutsPlugin]> = [];
const mathOptions: MathPluginOptions = { macros: { '\\RR': '\\mathbb{R}' } };
const mathInstance: MathPlugin = createMathPlugin(mathOptions);
const chemistryOptions: ChemistryPluginOptions = { structures: true, renderer: 'canvas', maxInputLength: 20000 };
const chemistryInstance: ChemistryPlugin = createChemistryPlugin(chemistryOptions);
const citationsOptions: CitationPluginOptions = { source: 'embedded' };
const citationsInstance: CitationsPlugin = createCitationsPlugin(citationsOptions);
const footnotesInstance: FootnotesPlugin = createFootnotesPlugin();
const tocInstance: TocPlugin = createTocPlugin();
const routeIds = [mathPlugin, chemistryPlugin, diagramsPlugin, citationsPlugin, footnotesPlugin, figuresPlugin, crossReferencesPlugin, tocPlugin, calloutsPlugin];
const controller = createStreamingSession();
const element = <><Editor {...props}/><ContentEditorPreview content="hello"/><StreamingContentPreview session={controller.getState()}/></>;
export {element, pluginContracts, routeIds, mathInstance, chemistryInstance, citationsInstance, footnotesInstance, tocInstance, StreamingEditorFlow, createStreamingInsertion, useStreamingSession, useStreamingHandoff, inspectStreamingMarkdown, STREAMING_COMPATIBILITY_MATRIX};
export type {StreamingInsertionOptions};
`);
  writeFileSync(join(consumer, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2023', module: 'ESNext', moduleResolution: 'Bundler', jsx: 'react-jsx', strict: true, skipLibCheck: true, noEmit: true }, include: ['consumer.tsx'] }));
  run(process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit'], consumer);
  results.push({ ...traditional, ...commonJS, ...streaming, diagramsRoute: true, diagramsCommonJSRoute: true, tocRoute: true, tocCommonJSRoute: true, types: true, publicStyles: true });
  writeFileSync(join(output, 'package-smoke.json'), JSON.stringify({ generatedAt: new Date().toISOString(), node: process.version, tarball: packed[0].filename, results }, null, 2) + '\n');
  console.log(`React ${major}: traditional ESM import/mount, streaming SSR/hydration, types and styles passed.`);
  if (!traditional.commonJS) console.warn(`Known traditional CommonJS limitation: ${traditional.commonJSError}`);
}
writeFileSync(join(output, 'package-smoke.json'), JSON.stringify({ generatedAt: new Date().toISOString(), node: process.version, tarball: packed[0].filename, results }, null, 2) + '\n');
console.log(`Consumer fixtures retained at ${workspace}`);
