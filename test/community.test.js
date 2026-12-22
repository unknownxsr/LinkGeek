/** « Toi et la communauté »: what the page may say, and the player's choice (src/community.js). The server side: firebase/functions/test. */
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/community');
const LGTime = require('../src/lgtime');

const NOW = Date.parse('2026-12-17T18:00:00Z'); // a Thursday
const AT = Date.parse('2026-12-16T23:50:00Z');
const P = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const week = (o = {}) => ({ w: LGTime.weekKey(NOW), at: AT, n: 40, p: P, ...o });
const doc = (o = {}) => ({ at: AT, week: week(), games: { n: 40, top: [{ n: 'Fortnite', s: 30 }, { n: 'Counter-Strike 2', s: 20 }, { n: 'Rocket League', s: 20 }, { n: 'Palworld', s: 10 }, { n: 'Raft', s: 9 }, { n: 'Hades', s: 8 }] }, ...o });
const read = (d, h = 7.5, top = null, now = NOW) => C.read(d, { now, hours: typeof h === 'function' ? h : () => h, top });

test('« tu joues plus que 70 % des joueurs »', () => {
  const w = read(doc()).week;
  assert.deepEqual([w.pct, w.now, w.median, w.n], [70, true, 5, 40]);
  assert.equal(read(doc(), 0.5).week.pct, 0);
  assert.equal(read(doc(), 60).week.pct, 90); // never « plus que tout le monde »
  assert.equal(read(doc(), 0).week.pct, null); // did not play: nothing to compare
});

test('my hours are those of the moment the figures were made', () => {
  const asked = []; read(doc(), (a, b) => { asked.push([a, b]); return 3; });
  assert.deepEqual(asked, [[LGTime.weekStart(NOW), AT]]);
});

test('nothing without figures, with 29 players, broken or old figures', () => {
  assert.equal(read(null), null);
  assert.equal(read({ at: AT }), null);
  assert.equal(read({ at: AT, week: week({ n: 29 }) }), null);
  assert.equal(read({ at: AT, week: week({ p: [1, 2] }) }), null);
  assert.equal(read({ at: AT, week: week({ p: [9, 8, 7, 6, 5, 4, 3, 2, 1] }) }), null);
  assert.equal(read({ at: AT, games: { n: 20, top: [{ n: 'Fortnite', s: 50 }] } }), null);
  assert.equal(read(doc(), 7.5, null, NOW + 10 * 86400000), null);
});

test('last week when this one says nothing yet, never an older one', () => {
  const last = LGTime.addDays(LGTime.weekKey(NOW), -7);
  const prev = week({ w: last, at: Date.parse('2026-12-13T23:50:00Z') });
  assert.equal(read({ at: AT, prev }).week.now, false);
  const start = LGTime.weekStart(NOW);
  assert.equal(read({ at: AT, week: week(), prev }, (a) => (a < start ? 5 : 0)).week.now, false); // played last week only
  assert.equal(read({ at: AT, prev: week({ w: LGTime.addDays(last, -7) }) }), null);
});

test('my favourite game in the top, ties share a rank', () => {
  const g = read(doc(), 7.5, 'Counter-Strike® 2').games;
  assert.deepEqual(g.mine, { rank: 2, name: 'Counter-Strike 2' });
  assert.deepEqual(g.top.map((x) => x.rank), [1, 2, 2, 4, 5]);
  assert.equal(read(doc(), 7.5, 'Jeu inconnu').games.mine, null);
  const last = read(doc(), 7.5, 'hades').games;
  assert.deepEqual([last.top.length, last.top[5].rank, last.top[5].mine], [6, 6, true]); // shown after the first five
});

/* ---------- the player's choice ---------- */
function setup(server, data = {}) {
  const calls = []; const store = { data, save() {} };
  const online = { session: { uid: 'me' }, down: false, async db(m, p, v) { calls.push(`${m} ${p}${m === 'PUT' ? ` ${v}` : ''}`); if (online.down) throw new Error('offline'); if (m === 'PUT') { server[p] = v; return v; } return server[p] === undefined ? null : server[p]; } };
  return { c: new C.Community({ online, store }), calls, online, store, server };
}
test('on by default: the server is told once, then the figures are read', async () => {
  const s = setup({ 'community/stats': doc() });
  await s.c.start();
  assert.deepEqual(s.calls, ['GET community/in/me', 'PUT community/in/me true', 'GET community/stats']);
  assert.ok(s.c.doc);
  await s.c.load(); assert.equal(s.calls.length, 3, 'kept for an hour');
});
test('refused: not counted, no figures read, nothing kept', async () => {
  const s = setup({ 'community/stats': doc() }); await s.c.start(); s.calls.length = 0;
  await s.c.set(false);
  assert.deepEqual(s.calls, ['PUT community/in/me false']);
  assert.equal(s.c.doc, null);
});
test('refused on another PC: this one follows, it never signs up again', async () => {
  const s = setup({ 'community/in/me': false, 'community/stats': doc() });
  await s.c.start();
  assert.deepEqual([s.c.on, s.c.doc, s.calls], [false, null, ['GET community/in/me']]);
});
test('no answer from the server: nothing is written', async () => {
  const s = setup({}); s.online.down = true; await s.c.start();
  assert.deepEqual(s.calls, ['GET community/in/me']);
});
test('refused without a connection: sent first at the next sign-in', async () => {
  const s = setup({ 'community/in/me': true }); s.online.down = true;
  await s.c.set(false); assert.equal(s.c.state().pending, true);
  s.online.down = false; s.calls.length = 0; await s.c.start();
  assert.deepEqual(s.calls, ['PUT community/in/me false']);
  assert.equal(s.c.state().pending, false);
});
test('account deletion: the choice goes too, only when the server has it', async () => {
  const s = setup({}); await s.c.start(); assert.deepEqual(s.c.deletePaths(), ['community/in/me']);
  const old = setup({}); old.online.down = true; await old.c.start(); assert.deepEqual(old.c.deletePaths(), []);
});
