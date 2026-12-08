const assert = require('node:assert/strict');
const editor = require('@caeher/react-tiptap-editor');

assert.equal(typeof editor.Editor, 'function');
assert.equal(typeof editor.createRendererLoader, 'function');

async function main() {
  const load = editor.createRendererLoader(() => import('data:text/javascript,export%20default%20%22esm-only%22'));
  const module = await load();
  assert.equal(module.default, 'esm-only');
  console.log(JSON.stringify({ commonJS: true, dynamicImport: true }));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
