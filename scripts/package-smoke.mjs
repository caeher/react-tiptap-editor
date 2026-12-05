import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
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
const results = [];
for (const major of [18, 19]) {
  const consumer = join(workspace, `react-${major}`); mkdirSync(consumer);
  const dependencies = Object.fromEntries(Object.entries(manifest.peerDependencies).filter(([name]) => name !== 'streamdown' && !name.startsWith('@streamdown/')));
  Object.assign(dependencies, {
    [manifest.name]: `file:${tarball.replaceAll('\\', '/')}`,
    react: `${major}`, 'react-dom': `${major}`, '@types/react': `${major}`, '@types/react-dom': `${major}`,
    typescript: manifest.devDependencies.typescript, jsdom: manifest.devDependencies.jsdom,
  });
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module', dependencies }, null, 2));
  console.log(`Installing isolated React ${major} consumer (without Streamdown)...`);
  run('npm', ['install', '--ignore-scripts', '--legacy-peer-deps', '--no-audit', '--no-fund'], consumer);
  writeFileSync(join(consumer, 'traditional.mjs'), readFileSync(join(root, 'scripts', 'package-traditional.mjs'), 'utf8'));
  const traditional = JSON.parse(run(process.execPath, ['traditional.mjs'], consumer).split('\n').at(-1));
  run('npm', ['install', '--ignore-scripts', '--legacy-peer-deps', '--no-audit', '--no-fund', `streamdown@${manifest.peerDependencies.streamdown}`], consumer);
  const fixture = readFileSync(join(root, 'scripts', 'package-consumer.mjs'), 'utf8');
  writeFileSync(join(consumer, 'streaming.mjs'), fixture);
  const streaming = JSON.parse(run(process.execPath, ['streaming.mjs'], consumer).split('\n').at(-1));
  writeFileSync(join(consumer, 'consumer.tsx'), `
import { Editor, ContentEditorPreview, type EditorProps } from '${manifest.name}';
import { StreamingContentPreview, StreamingEditorFlow, createStreamingSession, createStreamingInsertion, useStreamingSession, useStreamingHandoff, inspectStreamingMarkdown, STREAMING_COMPATIBILITY_MATRIX, type StreamingInsertionOptions } from '${manifest.name}/streaming';
import '${manifest.name}/style';
import '${manifest.name}/streaming/style';
const props: EditorProps = {content:'hello'};
const controller = createStreamingSession();
const element = <><Editor {...props}/><ContentEditorPreview content="hello"/><StreamingContentPreview session={controller.getState()}/></>;
export {element, StreamingEditorFlow, createStreamingInsertion, useStreamingSession, useStreamingHandoff, inspectStreamingMarkdown, STREAMING_COMPATIBILITY_MATRIX};
export type {StreamingInsertionOptions};
`);
  writeFileSync(join(consumer, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2023', module: 'ESNext', moduleResolution: 'Bundler', jsx: 'react-jsx', strict: true, skipLibCheck: true, noEmit: true }, include: ['consumer.tsx'] }));
  run(process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit'], consumer);
  results.push({ ...traditional, ...streaming, types: true, publicStyles: true });
  writeFileSync(join(output, 'package-smoke.json'), JSON.stringify({ generatedAt: new Date().toISOString(), node: process.version, tarball: packed[0].filename, results }, null, 2) + '\n');
  console.log(`React ${major}: traditional ESM import/mount, streaming SSR/hydration, types and styles passed.`);
  if (!traditional.commonJS) console.warn(`Known traditional CommonJS limitation: ${traditional.commonJSError}`);
}
writeFileSync(join(output, 'package-smoke.json'), JSON.stringify({ generatedAt: new Date().toISOString(), node: process.version, tarball: packed[0].filename, results }, null, 2) + '\n');
console.log(`Consumer fixtures retained at ${workspace}`);
