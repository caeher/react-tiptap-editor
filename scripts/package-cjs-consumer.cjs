const assert = require('node:assert/strict');
const editor = require('@caeher/react-tiptap-editor');
const chemistry = require('@caeher/react-tiptap-editor/plugins/chemistry');

assert.equal(typeof editor.Editor, 'function');
assert.equal(typeof editor.createRendererLoader, 'function');
assert.equal(chemistry.PLUGIN_ID, 'chemistry');
assert.equal(chemistry.chemistryPlugin().id, 'chemistry');

async function main() {
  const load = editor.createRendererLoader(() => import('data:text/javascript,export%20default%20%22esm-only%22'));
  const module = await load();
  assert.equal(module.default, 'esm-only');
  console.log(JSON.stringify({ commonJS: true, dynamicImport: true, chemistryRoute: true }));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
