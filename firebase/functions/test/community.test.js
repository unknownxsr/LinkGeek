/** « Toi et la communauté »: anonymous figures, thresholds, and the real database rules. Run from firebase/functions: npm test */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const C = require('../community');
const LGTime = require('../lgtime');
const { makeDb } = require('./rules-eval');

const NOW = Date.parse('2026-12-19T23:50:00Z'); // Sunday 00:50 in Paris
const WEEK = LGTime.weekKey(NOW);
const card = (i, o = {}) => ({ at: NOW - 3600000, week: WEEK, weekHours: 1 + i * 0.5, top: { name: i % 2 ? 'Counter-Strike 2' : 'Rocket League', hours: 100 + i }, ...o });
const cards = (n, o) => Array.from({ length: n }, (_, i) => card(i, typeof o === 'function' ? o(i) : o));
/** A small database: get(path) and update({ path: value }), and what was read. */
function fakeDb(tree) {
  const reads = [];
  const at = (p) => p.split('/').reduce((n, k) => (n == null ? n : n[k]), tree);
  return { tree, reads, get: async (p) => { reads.push(p); const v = at(p); return v === undefined ? null : JSON.parse(JSON.stringify(v)); }, update: async (o) => { for (const [p, v] of Object.entries(o)) { const ks = p.split('/'); let n = tree; for (const k of ks.slice(0, -1)) n = n[k] || (n[k] = {}); n[ks.at(-1)] = v; } } };
}
const town = (n, o) => fakeDb({ community: { in: Object.fromEntries(cards(n).map((_, i) => [`player${i}`, true])) }, cards: Object.fromEntries(cards(n, o).map((c, i) => [`player${i}`, c])) });

test('the time file is the one of the application', () => {
  const read = (p) => fs.readFileSync(path.join(__dirname, p), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(read('../lgtime.js'), read('../../../src/lgtime.js'), 'copy src/lgtime.js to firebase/functions/lgtime.js');
});

test('29 players: nothing at all; 30 players: the figures', async () => {
  const a = town(29); await C.run({ db: a, now: NOW });
  assert.deepEqual(a.tree.community.stats, { at: NOW });
  assert.equal(a.reads.some((p) => p.startsWith('cards')), false, 'no profile card is read under 30 players');
  const b = town(30); await C.run({ db: b, now: NOW });
  assert.equal(b.tree.community.stats.week.p.length, 9);
  assert.equal(b.tree.community.stats.games.top.length, 2);
});

test('30 players take part, but only 29 played this week: no hours', () => {
  const list = cards(30, (i) => (i ? {} : { weekHours: 0 }));
  const out = C.build(list, null, NOW);
  assert.equal(out.week, undefined);
  assert.ok(out.games);
});

test('a game needs 5 players', () => {
  const list = cards(40, (i) => ({ top: { name: i < 4 ? 'Jeu rare' : i < 9 ? 'Jeu de cinq' : 'Fortnite', hours: 10 } }));
  assert.deepEqual(C.build(list, null, NOW).games, { n: 40, top: [{ n: 'Fortnite', s: 78 }, { n: 'Jeu de cinq', s: 13 }] });
  assert.equal(C.build(cards(30, (i) => ({ top: { name: `Jeu ${i}`, hours: 1 } })), null, NOW).games, undefined);
});

test('the same game written in two ways is one game', () => {
  const list = cards(30, (i) => ({ top: { name: i < 10 ? 'Tom Clancy’s Rainbow Six® Siege' : 'Tom Clancy\'s Rainbow Six Siege', hours: 1 } }));
  assert.deepEqual(C.build(list, null, NOW).games.top, [{ n: 'Tom Clancy\'s Rainbow Six Siege', s: 100 }]);
});

test('those who refuse, are banned or left are not counted', async () => {
  const db = town(33); db.tree.community.in.player0 = false; delete db.tree.community.in.player1; db.tree.banned = { player2: { at: 1 }, player3: { at: 1 } };
  await C.run({ db, now: NOW });
  assert.deepEqual(db.tree.community.stats, { at: NOW }, '29 players left');
  for (const p of ['cards/player0', 'cards/player1', 'cards/player2']) assert.equal(db.reads.includes(p), false, `${p} is not read`);
});

test('nothing that points at somebody goes out', async () => {
  const db = town(34, (i) => ({ weekHours: i === 7 ? 41.37 : 1 + i * 0.5, bio: 'secret', socials: { x: 'pseudo' } }));
  await C.run({ db, now: NOW });
  const s = JSON.stringify(db.tree.community.stats);
  assert.equal(/player\d|secret|pseudo|41\.37|"count"/.test(s), false, s);
  assert.deepEqual(Object.keys(db.tree.community.stats).sort(), ['at', 'games', 'week']);
  assert.equal(db.tree.community.stats.week.n, 30, 'rounded number of players');
});

test('impossible hours and cards of another week are ignored', () => {
  const list = cards(32, (i) => (i === 0 ? { weekHours: 168 } : i === 1 ? { week: LGTime.addDays(WEEK, -7) } : i === 2 ? { at: NOW - 9 * 86400000 } : {}));
  assert.equal(C.build(list, null, NOW).week, undefined, '29 honest cards of this week');
});

test('the nine figures go up, and none is the figure of one player', () => {
  const hours = Array.from({ length: 50 }, (_, i) => i * i * 0.013 + 0.1);
  const p = C.deciles(hours);
  assert.deepEqual([...p].sort((a, b) => a - b), p);
  assert.ok(Math.abs(p[4] - hours[24]) < 0.2);
  assert.equal(p.some((x) => hours.some((h) => Math.abs(h - x) < 1e-9)), false);
});

test('on Monday, the week that ends becomes « la semaine dernière », for one week only', () => {
  const sunday = Date.parse('2026-12-20T23:50:00Z'); // Monday 00:50 in Paris: still the old week
  const old = C.build(cards(30, { at: sunday - 3600000 }), null, sunday);
  assert.equal(old.week.w, '2026-12-14');
  const tuesday = C.build([], old, sunday + 86400000);
  assert.equal(tuesday.week, undefined);
  assert.equal(tuesday.prev.w, '2026-12-14');
  assert.equal(C.build([], tuesday, sunday + 5 * 86400000).prev.w, '2026-12-14');
  assert.equal(C.build([], tuesday, sunday + 8 * 86400000).prev, undefined);
});

/* ---------- database rules ---------- */
const me = { uid: 'u1', token: { email: 'player@example.test', email_verified: true } };
const other = { uid: 'x9', token: { email: 'x@example.test', email_verified: true } };
const admin = { uid: 'ad', token: { email: '__ADMIN_EMAIL__', email_verified: true } };
const start = () => makeDb({ community: { in: { u1: true, x9: false }, stats: { at: 1 } }, banned: { b1: { at: 1, reason: 'spam' } } });

test('rules: my choice is mine, and only yes or no', () => {
  const db = start();
  assert.equal(db.write('PUT', 'community/in/u1', false, me), true);
  assert.equal(db.write('PUT', 'community/in/u1', true, me), true);
  for (const v of ['oui', 1, { a: true }]) assert.equal(db.write('PUT', 'community/in/u1', v, me), false, JSON.stringify(v));
  assert.equal(db.write('PUT', 'community/in/u1', true, other), false);
  assert.equal(db.write('DELETE', 'community/in/u1', null, me), true, 'account deletion');
});
test('rules: nobody else sees who takes part, not even the admin', () => {
  const db = start();
  assert.equal(db.read('community/in/u1', me), true);
  for (const who of [other, admin, null]) for (const p of ['community', 'community/in', 'community/in/u1']) assert.equal(db.read(p, who), false, p);
});
test('rules: the figures are read by those who take part, and written by the server only', () => {
  const db = start();
  assert.equal(db.read('community/stats', me), true);
  assert.equal(db.read('community/stats', other), false, 'refused');
  assert.equal(db.read('community/stats', admin), false, 'has not joined');
  assert.equal(db.read('community/stats', null), false);
  for (const who of [me, other, admin]) { assert.equal(db.write('PUT', 'community/stats', { at: 2 }, who), false); assert.equal(db.write('PUT', 'community/stats/at', 2, who), false); assert.equal(db.write('PUT', 'community/autre', true, who), false); }
  const banned = { uid: 'b1', token: me.token };
  assert.equal(db.write('PUT', 'community/in/b1', true, banned), false);
  assert.equal(db.write('PUT', 'community/in/b1', false, banned), true, 'refusing stays possible');
});
