const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const Module = require('module');

const origLoad = Module._load;
Module._load = function (req) {
  if (req === 'vscode') {
    return {
      env: { appRoot: path.join(os.tmpdir(), 'gc-nonexistent') },
      StatusBarAlignment: { Right: 2 },
      ConfigurationTarget: { Global: 1 },
      Uri: { file: (p) => ({ fsPath: p }) },
      ViewColumn: { One: 1 },
      workspace: { getConfiguration: () => ({ get: () => undefined, update: async () => {} }) }
    };
  }
  return origLoad.apply(this, arguments);
};

const { _test } = require('./extension.js');
const { buildPatchCss, patchHtmlContent, resolveModelToElement, readPbtxtSelectedModel, CDP_DOM_OBSERVER_JS } = _test;

// CDP script compiles cleanly
new vm.Script(CDP_DOM_OBSERVER_JS);

// Model & Orchestrator resolution
assert.strictEqual(resolveModelToElement('MODEL_PLACEHOLDER_M437'), 'carbon');
assert.strictEqual(resolveModelToElement('MODEL_PLACEHOLDER_M532'), 'neon');
assert.strictEqual(resolveModelToElement('MODEL_PLACEHOLDER_M557'), 'helium');
assert.strictEqual(resolveModelToElement('MODEL_PLACEHOLDER_M526'), 'hydrogen');
assert.strictEqual(resolveModelToElement('MODEL_PLACEHOLDER_M537'), 'neon');
assert.strictEqual(resolveModelToElement('MODEL_PLACEHOLDER_M667'), 'carbon');
assert.strictEqual(resolveModelToElement('Select model, current: Orchestrator (Neon)'), 'neon');
assert.strictEqual(resolveModelToElement('Select model, current: Orchestrator (Carbon)'), 'carbon');
assert.strictEqual(resolveModelToElement('UNKNOWN_MODEL_XYZ'), null);
// Bare Orchestrator falls back to antigravity_state.pbtxt / config.json main model (never null when configured)
const bareOrch = resolveModelToElement('Select model, current: Orchestrator');
assert(bareOrch === null || ['carbon', 'neon', 'helium', 'hydrogen'].includes(bareOrch), 'unexpected bare Orchestrator result: ' + bareOrch);

// pbtxt parser reads last_selected_agent_model
const tmpPbtxt = path.join(os.tmpdir(), `gc-test-${Date.now()}.pbtxt`);
try {
  fs.writeFileSync(tmpPbtxt, 'foo: 1\nlast_selected_agent_model:  MODEL_PLACEHOLDER_M557\n', 'utf8');
  assert.strictEqual(readPbtxtSelectedModel(tmpPbtxt), 'MODEL_PLACEHOLDER_M557');
  assert.strictEqual(readPbtxtSelectedModel(tmpPbtxt + '.missing'), null);
} finally {
  fs.rmSync(tmpPbtxt, { force: true });
}

// buildPatchCss has no dead data-gc-model selectors and tones down Helium white glare
const css = buildPatchCss();
assert(!css.includes('data-gc-model'), 'dead data-gc-model selector should be removed');
assert(css.includes('background-color: #B6C1D4'), 'Helium bg should match soft light slate-blue');
assert(css.includes('home-hydrogen.svg'), 'Hydrogen should use animated SVG wallpaper');
assert(!css.includes('.empty::before'), 'should not render duplicate wallpaper inside empty editor');
assert(css.includes(':has(.part.editor > .content .editor-group-container.empty):not(:has(.part.editor > .content .editor-group-container:not(.empty)))::before'), 'should boost single full-window wallpaper opacity only when all editor groups are empty');
assert(css.includes('center / cover no-repeat'), 'background should preserve aspect ratio with cover');
assert(!css.includes('backdrop-filter'), 'no blur filter on active tab');

// patchHtmlContent toggles cache-busting cleanly
const origHtml = '<html><link href="workbench.desktop.main.css"></html>';
const enabled = patchHtmlContent(origHtml, true, 123);
assert.strictEqual(enabled, '<html><link href="workbench.desktop.main.css?v=123"></html>');
assert.strictEqual(patchHtmlContent(enabled, false), origHtml);

console.log('test.js: all checks passed');
