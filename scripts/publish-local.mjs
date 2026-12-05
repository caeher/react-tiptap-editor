import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const LOCAL_REGISTRY = 'http://127.0.0.1:4873';
const root = fileURLToPath(new URL('../', import.meta.url));
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const { name, version } = manifest;

function npmCliArgs(extra) {
  const npmExecpath = process.env.npm_execpath;
  const npmCli =
    npmExecpath?.endsWith('npm-cli.js')
      ? npmExecpath
      : join(process.execPath, '..', 'node_modules', 'npm', 'bin', 'npm-cli.js');
  return [npmCli, ...extra];
}

function runNpm(args) {
  const result = spawnSync(process.execPath, npmCliArgs(args), {
    cwd: root,
    encoding: 'utf8',
    timeout: 600_000,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) {
    console.error(result.error);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
  return result;
}

async function registryReady() {
  try {
    const response = await fetch(`${LOCAL_REGISTRY}/-/ping`);
    return response.ok;
  } catch {
    return false;
  }
}

async function localVersionPublished() {
  const encoded = encodeURIComponent(name);
  try {
    const response = await fetch(`${LOCAL_REGISTRY}/${encoded}`);
    if (!response.ok) return false;
    const data = await response.json();
    return Boolean(data.versions?.[version]);
  } catch {
    return false;
  }
}

if (!(await registryReady())) {
  console.error(
    `Local registry is not reachable at ${LOCAL_REGISTRY}.\n` +
      'Start it in another terminal with: pnpm registry:start',
  );
  process.exit(1);
}

if (await localVersionPublished()) {
  console.log(`Removing ${name}@${version} from the local registry so it can be republished...`);
  const unpublish = spawnSync(process.execPath, npmCliArgs([
    'unpublish',
    `${name}@${version}`,
    '--registry',
    LOCAL_REGISTRY,
    '--force',
  ]), { cwd: root, encoding: 'utf8' });
  if (unpublish.status !== 0) {
    console.error(unpublish.stdout);
    console.error(unpublish.stderr);
    process.exit(unpublish.status ?? 1);
  }
}

console.log(`Building ${name}@${version} ...`);
runNpm(['run', 'build']);

console.log(`Publishing ${name}@${version} to ${LOCAL_REGISTRY} ...`);
runNpm([
  'publish',
  '--registry',
  LOCAL_REGISTRY,
  '--access',
  'public',
  '--ignore-scripts',
]);

console.log(
  `\nInstalled from the local registry:\n` +
    `  pnpm add ${name}@${version} --registry ${LOCAL_REGISTRY}\n` +
    `Public npm (current latest is 1.6.2): install without --registry.`,
);