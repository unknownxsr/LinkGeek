// Tracker, ranked mode: the launcher's side (src/fortnite.js): node --test test   (from the project folder)
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { FortniteTracker } = require('../src/fortnite');

const ID = 'ab'.repeat(16);
const BODY = { ok: true, modes: [{ name: 'Battle Royale', rank: 'Gold II', progress: 0.5, unreal: null, best: 'Gold II', played: true, stats: { matches: 9, wins: 1, kd: 1.5 } }], since: 5 };

async function setup(t, o = {}) {
  const w = { code: 200, body: BODY, seen: [], saved: 0 };
  const srv = http.createServer((q, r) => { w.seen.push({ url: q.url, auth: q.headers.authorization }); r.writeHead(w.code); r.end(typeof w.body === 'string' ? w.body : JSON.stringify(w.body)); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  t.after(() => srv.close());
  const base = `http://127.0.0.1:${srv.address().port}`;
  const store = { data: {}, save: () => { w.saved++; } };
  w.store = store;
  w.f = new FortniteTracker({ store, getConfig: () => ({ databaseURL: 'https://x-default-rtdb.firebaseio.com', statsUrl: `${base}/fortniteStats`, ...o.config }), getToken: async () => 'tok', ...o.over });
  return w;
}

test('asks fortniteRanked with the player\'s token, once in 2 minutes, and saves nothing', async (t) => {
  const w = await setup(t);
  const r = await w.f.ranked({ accountId: ID.toUpperCase() });
  assert.deepEqual(r, { ok: true, modes: BODY.modes, since: 5, partial: false });
  await w.f.ranked({ accountId: ID });
  assert.deepEqual(w.seen, [{ url: `/fortniteRanked?accountId=${ID}`, auth: 'Bearer tok' }]);
  assert.equal(w.saved, 0); assert.deepEqual(w.store.data, {});
});

test('every failure has its code, and is not kept', async (t) => {
  const w = await setup(t);
  for (const [code, error, want] of [[403, 'private', 'private'], [429, 'quota', 'quota'], [502, 'upstream', 'upstream'], [429, 'too_many', 'too_many'], [500, 'boom', 'unavailable']]) { w.code = code; w.body = { error }; assert.deepEqual(await w.f.ranked({ accountId: ID }), { error: want }); }
  w.code = 404; w.body = '<html>'; assert.deepEqual(await w.f.ranked({ accountId: ID }), { error: 'unavailable' }); // not deployed yet
  w.code = 200; w.body = { ...BODY, partial: true }; assert.equal((await w.f.ranked({ accountId: ID })).partial, true);
  w.body = BODY; assert.equal((await w.f.ranked({ accountId: ID })).partial, false);
  assert.deepEqual(await w.f.ranked({ accountId: 'Pseudo' }), { error: 'invalid_name' });
});

test('addresses: the project\'s server, or none', async (t) => {
  const w = await setup(t, { config: { statsUrl: undefined, projectId: 'demo' } });
  assert.equal(w.f.rankedUrl(), 'https://europe-west1-demo.cloudfunctions.net/fortniteRanked');
  const x = await setup(t, { config: { statsUrl: 'https://example.com/stats' } });
  assert.deepEqual(await x.f.ranked({ accountId: ID }), { error: 'not_configured' });
  const y = await setup(t, { over: { getToken: async () => { throw new Error('offline'); } } });
  assert.deepEqual(await y.f.ranked({ accountId: ID }), { error: 'not_signed_in' });
  const z = await setup(t, { config: { statsUrl: 'http://127.0.0.1:1/fortniteStats' } });
  assert.deepEqual(await z.f.ranked({ accountId: ID }), { error: 'network' });
});
