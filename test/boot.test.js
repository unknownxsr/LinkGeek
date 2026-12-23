// Start-up of the interface (renderer/app.js): node --test test   (from the project folder)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app.js'), 'utf8').replace(/\r\n/g, '\n');
const cut = (re) => (SRC.match(re) || [''])[0];
const CODE = cut(/^const pagesReady = [\s\S]*?\n\}\);\n/m) + cut(/^async function reload\(\) \{[\s\S]*?\n\}\n/m);
const settle = () => new Promise((r) => setTimeout(r, 5));

function boot(readyState) {
  let ready = null;
  const env = {
    document: { readyState, addEventListener: (name, fn) => { assert.equal(name, 'DOMContentLoaded'); ready = fn; } },
    api: { getLibrary: async () => ({ games: [{ id: 'steam:1' }], running: [], collections: {} }) },
    state: { games: [], loaded: false }, setRanks() {},
  };
  vm.runInNewContext(CODE + '\n;globalThis.reload = reload;', env);
  return { env, pagesRead: () => ready && ready() };
}

// The home page has blocks drawn by files loaded after app.js (« En live »: twitch-ui.js). The games of the last scan
// are known at once: given to the page too early, it stopped on « homeLiveWidget is not defined », and with it the
// rest of the start-up (challenges, Boutique, daily bonus).
test('start-up: the games wait until every file of the interface is read', async () => {
  const { env, pagesRead } = boot('loading');
  const done = env.reload();
  await settle();
  assert.equal(env.state.games.length, 0, 'the document is still loading');
  pagesRead();
  await done;
  assert.equal(env.state.games.length, 1);
  assert.equal(env.state.loaded, true);
});

test('later reloads do not wait for anything', async () => {
  const { env } = boot('complete');
  await env.reload();
  assert.equal(env.state.games.length, 1);
});
