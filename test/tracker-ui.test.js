// Tracker page (renderer/tracker-ui.js): node --test test   (from the project folder)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'tracker-ui.js'), 'utf8');
const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null };
const ui = vm.runInNewContext(SRC + '\n;({ TKI, TK_MODE_TOPS, tkTopCard, TKR_ORDER, tkrBadge });', { document: doc, window: {}, state: {}, api: {}, localStorage: { getItem: () => null } });
const text = (html) => html.replace(/<[^>]+>/g, '|').replace(/[\s\u202f\u00a0]+/g, ' ').replace(/(\| ?)+/g, '|');

test('one icon family: no emoji, and every icon asked for exists', () => {
  assert.doesNotMatch(SRC, /\p{Extended_Pictographic}/u);
  const used = [...SRC.matchAll(/tk(?:I|Tile|Stat|Hero|Section)\('([\w]+)'/g)].map((m) => m[1]);
  assert.ok(used.length > 15);
  for (const k of [...used, 'solo', 'duo', 'squad', 'ltm', 'all', 'keyboardMouse', 'gamepad', 'touch', 'season', 'always']) assert.match(ui.TKI[k] || '', /^<(g|path) /, k);
});

// the release is built on GitHub from the repository only: a badge missing there shows a broken picture to every player
test('ranks: the picture of every badge is in the project', () => {
  const badges = [...ui.TKR_ORDER].flatMap((key) => (key === 'Unreal' ? [ui.tkrBadge({ key, div: 0 })] : [1, 2, 3].map((div) => ui.tkrBadge({ key, div })))).concat(ui.tkrBadge(null));
  assert.equal(badges.length, 23);
  const missing = badges.map((h) => h.match(/src="\.\.\/([^"]+)"/)[1]).filter((f) => !fs.existsSync(path.join(__dirname, '..', f)));
  assert.deepEqual(missing, []);
});

test('Tops: each mode shows its own two, compared with the matches of this mode', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(ui.TK_MODE_TOPS)), { solo: [10, 25], duo: [5, 12], squad: [3, 6] });
  const h = text(ui.tkTopCard('solo', 'Solo', { matches: 4900, top10: 302, top25: 679, top3: 9 }));
  assert.match(h, /\|Solo\|4 900\|parties\|Top 10\|302\|1 partie sur 16\|Top 25\|679\|1 partie sur 7\|/);
  assert.doesNotMatch(h, /Top 3/);
});

test('Tops: never, almost always, and a figure missing', () => {
  assert.match(text(ui.tkTopCard('duo', 'Duo', { matches: 8, top5: 0, top12: 0 })), /Top 5\|0\|Pas encore\|Top 12\|0\|Pas encore/);
  assert.doesNotMatch(text(ui.tkTopCard('duo', 'Duo', { matches: 8, top12: 2 })), /Top 5/); // not sent by the service: left out, not « 0 »
  const h = ui.tkTopCard('squad', 'Escouade', { matches: 10, top3: 9, top6: 12 });
  assert.match(text(h), /Top 3\|9\|90,0 %\|des parties\|Top 6\|12\|100,0 %/); // not « 1 partie sur 1 », never above 100 %
  assert.match(h, /width:100\.0%/);
});
