/**
 * Twitch functions with a fake database and a fake Twitch (nothing leaves the PC).
 * Run from firebase/functions:  npm test
 */
const test = require('node:test');
const assert = require('node:assert');
const twitch = require('../twitch');
const { _test } = require('../index');

const T = _test.twitch;

/* ---------- fake database (same 3 calls as adminDb() in index.js) ---------- */
function fakeDb(init = {}) {
  const tree = JSON.parse(JSON.stringify(init));
  const parts = (p) => p.split('/').filter(Boolean);
  const get = (p) => { const v = parts(p).reduce((n, k) => (n && typeof n === 'object' ? n[k] : undefined), tree); return v === undefined ? null : JSON.parse(JSON.stringify(v)); };
  const set = (p, v) => {
    const ks = parts(p); let n = tree;
    for (const k of ks.slice(0, -1)) { if (!n[k] || typeof n[k] !== 'object') n[k] = {}; n = n[k]; }
    if (v === null || v === undefined) delete n[ks.at(-1)]; else n[ks.at(-1)] = JSON.parse(JSON.stringify(v));
    // like Firebase: an emptied parent disappears
    for (let i = ks.length - 1; i > 0; i--) { const par = ks.slice(0, i); const node = par.reduce((x, k) => (x ? x[k] : undefined), tree); if (node && typeof node === 'object' && !Object.keys(node).length) { const up = par.slice(0, -1).reduce((x, k) => x[k], tree); delete up[par.at(-1)]; } }
  };
  const writes = [];
  return {
    tree, writes,
    get: async (p) => get(p),
    update: async (o) => { writes.push(o); for (const [p, v] of Object.entries(o)) set(p, v); },
    transaction: async (p, fn) => { const v = fn(get(p)); if (v === undefined) return { committed: false, value: get(p) }; set(p, v); return { committed: true, value: v }; },
  };
}

/* ---------- fake Twitch ---------- */
function fakeTw(o = {}) {
  const calls = { token: 0, revoked: [] };
  return {
    calls,
    device: async () => o.device || { ok: true, status: 200, body: { device_code: 'DEV-SECRET', user_code: 'ABCDEFGH', verification_uri: 'https://www.twitch.tv/activate?public=true&device-code=ABCDEFGH', expires_in: 1800, interval: 5 } },
    token: async () => { calls.token++; const a = o.answers ? o.answers.shift() : null; return a || { ok: true, status: 200, body: { access_token: 'USER-TOKEN', refresh_token: 'R' } }; },
    me: async () => o.user || { id: '1234', login: 'Zenshyy', display_name: 'Zenshyy', profile_image_url: 'https://static-cdn.jtvnw.net/p.png', email: 'never@stored.test' },
    revoke: async (t) => { calls.revoked.push(t); },
    streams: async (ids) => ({ streams: (o.live || []).filter((s) => ids.includes(s.user_id)), checked: o.failIds ? ids.filter((x) => !o.failIds.includes(x)) : ids }),
  };
}
const pending = { ok: false, status: 400, body: { status: 400, message: 'authorization_pending' } };

test('start: only the user code goes back to the app, the device code stays on the server', async () => {
  const db = fakeDb();
  const r = await twitch.linkStart({ uid: 'u1', db, tw: fakeTw(), now: 1000 });
  assert.equal(r.code, 200);
  assert.equal(r.body.userCode, 'ABCDEFGH');
  assert.match(r.body.verifyUrl, /^https:\/\/www\.twitch\.tv\/activate/);
  assert.ok(!JSON.stringify(r.body).includes('DEV-SECRET'));
  assert.equal(db.tree.twitchDevice.u1.code, 'DEV-SECRET');
  assert.equal(db.tree.twitchDevice.u1.exp, 1000 + 1800 * 1000);
});

test('start: Twitch refuses → upstream', async () => {
  const r = await twitch.linkStart({ uid: 'u1', db: fakeDb(), tw: fakeTw({ device: { ok: false, status: 400, body: { message: 'invalid client' } } }), now: 1 });
  assert.deepEqual(r, { code: 502, body: { error: 'upstream' } });
});

test('poll: pending, too early, slow_down, then success; the token is revoked and never stored', async () => {
  const db = fakeDb();
  const tw = fakeTw({ answers: [pending, { ok: false, status: 400, body: { status: 400, message: 'slow_down' } }] });
  await twitch.linkStart({ uid: 'u1', db, tw, now: 0 });
  let r = await twitch.linkPoll({ uid: 'u1', db, tw, now: 1000 });
  assert.equal(r.body.pending, true); assert.equal(tw.calls.token, 0, 'before the interval Twitch is not asked');
  r = await twitch.linkPoll({ uid: 'u1', db, tw, now: 5000 });
  assert.equal(r.body.pending, true); assert.equal(tw.calls.token, 1);
  r = await twitch.linkPoll({ uid: 'u1', db, tw, now: 10000 });
  assert.equal(r.body.interval, 10, 'slow_down adds 5 s');
  r = await twitch.linkPoll({ uid: 'u1', db, tw, now: 20000 });
  assert.equal(r.code, 200); assert.equal(r.body.ok, true);
  assert.deepEqual(db.tree.twitch.u1, { id: '1234', login: 'zenshyy', name: 'Zenshyy', photo: 'https://static-cdn.jtvnw.net/p.png', at: 20000 });
  assert.equal(db.tree.twitchOwners['1234'], 'u1');
  assert.equal(db.tree.twitchDevice, undefined, 'code in progress removed');
  assert.deepEqual(tw.calls.revoked, ['USER-TOKEN']);
  const all = JSON.stringify(db.tree) + JSON.stringify(db.writes);
  assert.ok(!all.includes('USER-TOKEN') && !all.includes('never@stored.test'), 'no token and no e-mail in the database');
});

test('poll: refusal on Twitch → denied, expired code → expired', async () => {
  let db = fakeDb(); let tw = fakeTw({ answers: [{ ok: false, status: 400, body: { status: 400, message: 'access_denied' } }] });
  await twitch.linkStart({ uid: 'u1', db, tw, now: 0 });
  assert.deepEqual(await twitch.linkPoll({ uid: 'u1', db, tw, now: 6000 }), { code: 403, body: { error: 'denied' } });
  assert.equal(db.tree.twitchDevice, undefined);
  db = fakeDb(); tw = fakeTw();
  await twitch.linkStart({ uid: 'u1', db, tw, now: 0 });
  assert.deepEqual(await twitch.linkPoll({ uid: 'u1', db, tw, now: 1801 * 1000 }), { code: 410, body: { error: 'expired' } });
  assert.deepEqual(await twitch.linkPoll({ uid: 'u2', db, tw, now: 0 }), { code: 410, body: { error: 'expired' } }, 'no code started');
  tw = fakeTw({ answers: [{ ok: false, status: 400, body: { status: 400, message: 'invalid device code' } }] });
  await twitch.linkStart({ uid: 'u1', db, tw, now: 0 });
  assert.equal((await twitch.linkPoll({ uid: 'u1', db, tw, now: 6000 })).body.error, 'expired');
});

test('one Twitch account cannot be linked to two Linkgeek accounts', async () => {
  const db = fakeDb({ twitch: { u1: { id: '1234', login: 'zenshyy', name: 'Zenshyy', at: 1 } }, twitchOwners: { 1234: 'u1' } });
  const tw = fakeTw();
  await twitch.linkStart({ uid: 'u2', db, tw, now: 0 });
  assert.deepEqual(await twitch.linkPoll({ uid: 'u2', db, tw, now: 6000 }), { code: 409, body: { error: 'taken' } });
  assert.equal(db.tree.twitchOwners['1234'], 'u1');
  assert.equal(db.tree.twitch.u2, undefined);
});

test('an index entry left by a deleted account does not block', async () => {
  const db = fakeDb({ twitchOwners: { 1234: 'gone' } });
  const tw = fakeTw();
  await twitch.linkStart({ uid: 'u2', db, tw, now: 0 });
  const r = await twitch.linkPoll({ uid: 'u2', db, tw, now: 6000 });
  assert.equal(r.code, 200);
  assert.equal(db.tree.twitchOwners['1234'], 'u2');
});

test('linking another Twitch account frees the old one; already live → shown at once', async () => {
  const db = fakeDb({ twitch: { u1: { id: '999', login: 'old', name: 'old', at: 1 } }, twitchOwners: { 999: 'u1' }, twitchLive: { u1: { title: 'x', at: 1 } } });
  const tw = fakeTw({ live: [{ user_id: '1234', type: 'live', title: 'Ranked', game_name: 'Fortnite', viewer_count: 42, started_at: '2026-12-17T20:00:00Z', thumbnail_url: 'https://static-cdn.jtvnw.net/previews-ttv/live_user_zenshyy-{width}x{height}.jpg' }] });
  await twitch.linkStart({ uid: 'u1', db, tw, now: 0 });
  const r = await twitch.linkPoll({ uid: 'u1', db, tw, now: 6000 });
  assert.equal(r.code, 200);
  assert.equal(db.tree.twitchOwners['999'], undefined);
  assert.equal(db.tree.twitchOwners['1234'], 'u1');
  assert.equal(db.tree.twitchLive.u1.title, 'Ranked');
  assert.equal(db.tree.twitchLive.u1.thumb, 'https://static-cdn.jtvnw.net/previews-ttv/live_user_zenshyy-440x248.jpg');
});

test('unlink removes the link, the index, the live status and a code in progress', async () => {
  const db = fakeDb({ twitch: { u1: { id: '1234' } }, twitchOwners: { 1234: 'u1' }, twitchLive: { u1: { title: 'x' } }, twitchDevice: { u1: { code: 'c' } } });
  const r = await twitch.unlink({ uid: 'u1', db });
  assert.equal(r.code, 200);
  assert.deepEqual(db.tree, {});
});

test('live check: writes a new live, nothing while nothing changes, deletes when it stops', async () => {
  const s = { user_id: '1234', type: 'live', title: 'Ranked', game_name: 'Fortnite', viewer_count: 40, started_at: '2026-12-17T20:00:00Z', thumbnail_url: 'https://x/{width}x{height}.jpg' };
  const db = fakeDb({ twitch: { u1: { id: '1234' }, u2: { id: '55' } } });
  let r = await twitch.liveCheck({ db, tw: fakeTw({ live: [s] }), now: 1 });
  assert.equal(r.writes, 1); assert.equal(db.tree.twitchLive.u1.viewers, 40);
  r = await twitch.liveCheck({ db, tw: fakeTw({ live: [{ ...s, viewer_count: 43 }] }), now: 2 });
  assert.equal(r.writes, 0, '40 → 43 viewers: not worth a write');
  r = await twitch.liveCheck({ db, tw: fakeTw({ live: [{ ...s, viewer_count: 60 }] }), now: 3 });
  assert.equal(r.writes, 1, '40 → 60 viewers: written');
  r = await twitch.liveCheck({ db, tw: fakeTw({ live: [{ ...s, viewer_count: 60, title: 'Chill' }] }), now: 4 });
  assert.equal(r.writes, 1, 'new title: written');
  r = await twitch.liveCheck({ db, tw: fakeTw({ live: [], failIds: ['1234'] }), now: 5 });
  assert.equal(db.tree.twitchLive.u1.title, 'Chill', 'Twitch did not answer for this batch: the live is kept');
  r = await twitch.liveCheck({ db, tw: fakeTw({ live: [] }), now: 6 });
  assert.equal((db.tree.twitchLive || {}).u1, undefined, 'live over: deleted');
});

test('live check: a status left by an unlinked player is cleaned', async () => {
  const db = fakeDb({ twitch: {}, twitchLive: { gone: { title: 'x' } } });
  await twitch.liveCheck({ db, tw: fakeTw(), now: 1 });
  assert.equal((db.tree.twitchLive || {}).gone, undefined);
});

test('live check: Get Streams is called by batches of 100', async () => {
  const links = {}; for (let i = 0; i < 250; i++) links[`u${i}`] = { id: String(1000 + i) };
  const db = fakeDb({ twitch: links });
  const batches = [];
  const tw = twitch.makeTwitch({
    secret: () => 'S',
    fetch: async (url) => {
      if (url.includes('/oauth2/token')) return { ok: true, status: 200, json: async () => ({ access_token: 'APP', expires_in: 5000000 }) };
      batches.push((url.match(/user_id=/g) || []).length);
      return { ok: true, status: 200, json: async () => ({ data: [] }) };
    },
  });
  await twitch.liveCheck({ db, tw, now: 1 });
  assert.deepEqual(batches, [100, 100, 50]);
});

test('Twitch API: the app token is kept until it expires; the secret is never sent to Helix', async () => {
  let tokenCalls = 0; const seen = [];
  const tw = twitch.makeTwitch({
    secret: () => ' MY-SECRET\n',
    fetch: async (url, o = {}) => {
      if (url.includes('/oauth2/token')) { tokenCalls++; assert.match(o.body, /client_secret=MY-SECRET&/); return { ok: true, status: 200, json: async () => ({ access_token: 'APP', expires_in: 5000000 }) }; }
      seen.push(JSON.stringify(o.headers)); return { ok: true, status: 200, json: async () => ({ data: [] }) };
    },
  });
  await tw.streams(['1']); await tw.streams(['2']);
  assert.equal(tokenCalls, 1);
  assert.ok(seen.every((h) => !h.includes('MY-SECRET')));
  const empty = twitch.makeTwitch({ secret: () => '', fetch: async () => { throw new Error('no call expected'); } });
  await assert.rejects(() => empty.token('d'), /TWITCH_CLIENT_SECRET is empty/);
});

test('helpers', () => {
  assert.equal(T.deviceError(400, { message: 'authorization_pending' }), 'pending');
  assert.equal(T.deviceError(400, { message: 'slow_down' }), 'slow_down');
  assert.equal(T.deviceError(400, { message: 'invalid device code' }), 'expired');
  assert.equal(T.deviceError(400, { message: 'access_denied' }), 'denied');
  assert.equal(T.deviceError(500, {}), 'upstream');
  assert.equal(T.cleanUser({ id: 'abc', login: 'x' }), null);
  assert.equal(T.cleanUser({ id: '1', login: 'Bad Name!' }), null);
  assert.equal(T.cleanUser({ id: '1', login: 'ok', profile_image_url: 'http://not-https' }).photo, undefined);
  assert.equal(twitch.SCOPES, '', 'no Twitch permission asked (no e-mail)');
  assert.equal(_test.rateLimited('t:u', 0, 2), false); assert.equal(_test.rateLimited('t:u', 1, 2), false); assert.equal(_test.rateLimited('t:u', 2, 2), true);
});
