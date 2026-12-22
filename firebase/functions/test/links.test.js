/**
 * Discord / Epic / YouTube links with a fake database and fake services (nothing leaves the PC).
 * Run from firebase/functions:  npm test
 */
const test = require('node:test');
const assert = require('node:assert');
const links = require('../links');
const { _test } = require('../index');

const L = _test.links;
const NOW = 1_800_000_000_000;
const STATE = 'a'.repeat(48);
const rand = () => STATE;

/* ---------- fake database (same calls as adminDb() in index.js) ---------- */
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
    // Like the real database: the function is first called with null (nothing cached yet); undefined aborts at
    // once; otherwise it is called again with the real value until both agree.
    transaction: async (p, fn) => {
      let guess = null;
      for (let i = 0; i < 5; i++) {
        const v = fn(guess);
        if (v === undefined) return { committed: false, value: get(p) };
        const real = get(p);
        if (JSON.stringify(real) === JSON.stringify(guess)) { set(p, v); return { committed: true, value: v === undefined ? null : v }; }
        guess = real;
      }
      return { committed: false, value: get(p) };
    },
    findBy: async (p, child, value) => { const all = get(p) || {}; const out = {}; for (const [k, x] of Object.entries(all)) if (x && x[child] === value) out[k] = x; return Object.keys(out).length ? out : null; },
  };
}

/* ---------- fake service adapter ---------- */
function fakeP(o = {}) {
  const calls = { revoked: [], joined: 0 };
  const acc = o.account || { id: '111122223333444455', name: 'zenshyy' };
  const one = {
    canJoin: true,
    authorizeUrl: (state, { join }) => `https://service.test/authorize?state=${state}&join=${join}`,
    exchange: async (code) => { if (code === 'BAD') throw Object.assign(new Error('refused'), { code: 'upstream' }); return { access: 'USER-TOKEN', raw: {} }; },
    account: async () => { if (o.noChannel) throw Object.assign(new Error('x'), { code: 'no_channel' }); return acc; },
    join: async () => { calls.joined++; return true; },
    revoke: async (t) => { calls.revoked.push(t.access); },
  };
  if (o.verify !== undefined) one.verify = async () => o.verify;
  return { calls, P: { [o.p || 'discord']: one } };
}

async function startAndReturn({ db, P, p = 'discord', uid = 'u1', query = { code: 'CODE' }, body = {} }) {
  const s = await links.linkStart({ uid, db, P, body: { provider: p, lang: 'en', ...body }, now: NOW, rand });
  const r = await links.linkReturn({ query: { state: STATE, ...query }, db, P, now: NOW + 1000 });
  const poll = await links.linkPoll({ uid, db, body: { state: STATE }, now: NOW + 2000 });
  return { s, r, poll };
}

test('Discord: start → return → poll; the link is written exactly where the bot reads it, the token is revoked', async () => {
  const db = fakeDb({ discord: { u9: { id: '999', name: 'x', at: 1 } } });
  const { P, calls } = fakeP();
  const { s, r, poll } = await startAndReturn({ db, P });
  assert.equal(s.code, 200);
  assert.ok(s.body.url.includes(STATE) && s.body.join === true, 'the box is ticked by default');
  assert.equal(r.code, 200);
  assert.match(r.html, /Discord account linked/);
  assert.deepEqual(db.tree.discord.u1, { id: '111122223333444455', name: 'zenshyy', at: NOW + 1000 }, '{ id, name, at } only');
  assert.equal(db.tree.discordOwners['111122223333444455'], 'u1');
  assert.deepEqual(calls.revoked, ['USER-TOKEN'], 'Linkgeek keeps no token');
  assert.equal(calls.joined, 1);
  assert.equal(poll.code, 200);
  assert.equal(poll.body.joined, true);
  assert.ok(!db.tree.linkStates && !db.tree.linkPending, 'nothing left in progress');
  assert.ok(!JSON.stringify(db.tree).includes('USER-TOKEN'), 'the token is never written');
});

test('Discord: the player can untick « Rejoindre le serveur »', async () => {
  const db = fakeDb();
  const { P, calls } = fakeP();
  const { s } = await startAndReturn({ db, P, body: { join: false } });
  assert.equal(s.body.join, false);
  assert.equal(calls.joined, 0);
});

test('a state is single-use, tied to its player and expires', async () => {
  const db = fakeDb();
  const { P } = fakeP();
  await links.linkStart({ uid: 'u1', db, P, body: { provider: 'discord' }, now: NOW, rand });
  assert.equal((await links.linkPoll({ uid: 'x9', db, body: { state: STATE }, now: NOW })).code, 410, 'another player gets nothing');
  assert.equal((await links.linkPoll({ uid: 'u1', db, body: { state: STATE }, now: NOW })).body.pending, true);
  await links.linkReturn({ query: { state: STATE, code: 'CODE' }, db, P, now: NOW + 1 });
  const again = await links.linkReturn({ query: { state: STATE, code: 'CODE' }, db, P, now: NOW + 2 });
  assert.equal(again.code, 410, 'replay refused');
  const db2 = fakeDb();
  await links.linkStart({ uid: 'u1', db: db2, P, body: { provider: 'discord' }, now: NOW, rand });
  assert.equal((await links.linkReturn({ query: { state: STATE, code: 'CODE' }, db: db2, P, now: NOW + 11 * 60 * 1000 })).code, 410, 'too late');
  assert.equal((await links.linkReturn({ query: { state: 'nope', code: 'CODE' }, db: db2, P, now: NOW })).code, 400);
});

test('a new start drops the previous state of the same player', async () => {
  const db = fakeDb();
  const { P } = fakeP();
  let n = 0;
  const r2 = () => (n++ ? 'b' : 'c').repeat(48);
  await links.linkStart({ uid: 'u1', db, P, body: { provider: 'discord' }, now: NOW, rand: r2 });
  await links.linkStart({ uid: 'u1', db, P, body: { provider: 'discord' }, now: NOW, rand: r2 });
  assert.deepEqual(Object.keys(db.tree.linkStates), ['b'.repeat(48)]);
});

test('one external account = one Linkgeek account (index, and links made by /lier)', async () => {
  const { P } = fakeP();
  let db = fakeDb({ discord: { u2: { id: '111122223333444455', name: 'z', at: 1 } }, discordOwners: { 111122223333444455: 'u2' } });
  let { poll } = await startAndReturn({ db, P });
  assert.equal(poll.code, 409);
  assert.equal(poll.body.error, 'taken');
  assert.ok(!db.tree.discord.u1);
  db = fakeDb({ discord: { u2: { id: '111122223333444455', name: 'z', at: 1 } } }); // /lier: no index entry
  ({ poll } = await startAndReturn({ db, P }));
  assert.equal(poll.body.error, 'taken');
  db = fakeDb({ discordOwners: { 111122223333444455: 'gone' } }); // owner deleted their account: free
  ({ poll } = await startAndReturn({ db, P }));
  assert.equal(poll.code, 200);
  assert.equal(db.tree.discordOwners['111122223333444455'], 'u1');
});

test('changing account frees the previous one; unlink removes link, index and what depends on it', async () => {
  const { P } = fakeP({ p: 'youtube', account: { id: 'UC' + 'b'.repeat(22), name: 'Chaîne', photo: 'https://yt3.ggpht.com/p.jpg', subs: 1200 } });
  const db = fakeDb({ youtube: { u1: { id: 'UC' + 'a'.repeat(22), name: 'Old', at: 1 } }, youtubeOwners: { ['UC' + 'a'.repeat(22)]: 'u1' }, youtubeLive: { u1: { video: { v: 'x' } } } });
  const { poll } = await startAndReturn({ db, P, p: 'youtube' });
  assert.equal(poll.code, 200);
  assert.deepEqual(db.tree.youtube.u1, { id: 'UC' + 'b'.repeat(22), name: 'Chaîne', photo: 'https://yt3.ggpht.com/p.jpg', subs: 1200, at: NOW + 1000 });
  assert.ok(!db.tree.youtubeOwners['UC' + 'a'.repeat(22)] && !(db.tree.youtubeLive || {}).u1);
  const u = await links.linkUnlink({ uid: 'u1', db, body: { provider: 'youtube' } });
  assert.equal(u.code, 200);
  assert.ok(!(db.tree.youtube || {}).u1 && !(db.tree.youtubeOwners || {})['UC' + 'b'.repeat(22)]);
});

test('errors: cancelled, refused code, no channel, token not issued for us, service not configured', async () => {
  let { P, calls } = fakeP();
  let db = fakeDb();
  let res = await startAndReturn({ db, P, query: { error: 'access_denied' } });
  assert.equal(res.r.code, 403);
  assert.equal(res.poll.body.error, 'denied');
  db = fakeDb();
  res = await startAndReturn({ db, P, query: { code: 'BAD' } });
  assert.equal(res.poll.body.error, 'upstream');
  assert.equal(calls.revoked.length, 0, 'no token, nothing to revoke');
  ({ P, calls } = fakeP({ p: 'youtube', noChannel: true }));
  db = fakeDb();
  res = await startAndReturn({ db, P, p: 'youtube' });
  assert.equal(res.poll.body.error, 'no_channel');
  assert.match(res.r.html, /no YouTube channel/);
  assert.equal(calls.revoked.length, 1, 'revoked even on error');
  ({ P, calls } = fakeP({ p: 'youtube', verify: false }));
  db = fakeDb();
  res = await startAndReturn({ db, P, p: 'youtube' });
  assert.equal(res.poll.body.error, 'upstream');
  assert.ok(!db.tree.youtube, 'a token from another app is refused');
  assert.equal(calls.revoked.length, 1);
  const s = await links.linkStart({ uid: 'u1', db, P: {}, body: { provider: 'epic' }, now: NOW, rand });
  assert.deepEqual([s.code, s.body.error], [503, 'not_configured']);
  assert.equal((await links.linkStart({ uid: 'u1', db, P: {}, body: { provider: 'twitter' }, now: NOW, rand })).code, 400);
});

test('only well-formed accounts are saved', () => {
  assert.equal(L.cleanAccount('discord', { id: 'abc', name: 'x' }), null);
  assert.equal(L.cleanAccount('epic', { id: '9626F441055349CE8CB7D7D5A483EAA2' }), null, 'lower-case hex only');
  assert.deepEqual(L.cleanAccount('epic', { id: '9626f441055349ce8cb7d7d5a483eaa2', name: 'Krnbry', email: 'no' }), { id: '9626f441055349ce8cb7d7d5a483eaa2', name: 'Krnbry' });
  assert.deepEqual(L.cleanAccount('youtube', { id: 'UC' + 'x'.repeat(22), name: 'C', photo: 'http://insecure', subs: null }), { id: 'UC' + 'x'.repeat(22), name: 'C' });
});

test('the return page is translated and escapes text', () => {
  assert.match(L.page(200, 'fr', 'ok', 'epic').html, /Compte Epic Games lié/);
  assert.match(L.page(200, 'de', 'ok', 'discord').html, /Discord-Konto verknüpft/);
  assert.match(L.page(409, 'es', 'taken', 'youtube').html, /ya está vinculada/);
  assert.match(L.page(200, 'zz', 'ok', 'discord').html, /lang="zz"|Compte Discord lié/);
  assert.ok(!L.page(200, '"><script>', 'ok').html.includes('<script>'));
});

/* ---------- the real adapters, with a fake network ---------- */
function fakeFetch(routes) {
  const seen = [];
  const f = async (url, init = {}) => {
    seen.push({ url: String(url), init });
    const h = routes.find(([re]) => re.test(String(url)));
    const [status, body] = h ? h[1](String(url), init) : [404, {}];
    return { ok: status < 300, status, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) };
  };
  return { f, seen };
}
const CFG = { project: 'demo', discord: { clientId: 'DC', guildId: '42' }, epic: { clientId: 'EP' }, youtube: { clientId: 'YT.apps' } };
const SECRET = (n) => ({ DISCORD_CLIENT_SECRET: 'dsec', DISCORD_BOT_TOKEN: 'bot', EPIC_CLIENT_SECRET: 'esec', YOUTUBE_CLIENT_SECRET: 'ysec', YOUTUBE_API_KEY: 'ykey' }[n]);

test('makeProviders: a service without client ID or secret is off', () => {
  assert.deepEqual(Object.keys(links.makeProviders({ fetch: () => null, cfg: { project: 'p', discord: {}, epic: { clientId: null }, youtube: {} }, secret: SECRET })), []);
  assert.deepEqual(Object.keys(links.makeProviders({ fetch: () => null, cfg: CFG, secret: () => '' })), []);
  assert.deepEqual(Object.keys(links.makeProviders({ fetch: () => null, cfg: CFG, secret: SECRET })).sort(), ['discord', 'epic', 'youtube', 'youtubeData']);
});

test('real adapters: right addresses, minimum permissions, secret only on the server side, token revoked', async () => {
  const jwt = `h.${Buffer.from(JSON.stringify({ dn: 'FromJwt' })).toString('base64url')}.s`;
  const { f, seen } = fakeFetch([
    [/discord\.com\/api\/oauth2\/token$/, () => [200, { access_token: 'DTOK' }]],
    [/discord\.com\/api\/users\/@me/, () => [200, { id: '111122223333444455', username: 'zenshyy', email: 'never@kept' }]],
    [/discord\.com\/api\/guilds\/42\/members\//, () => [201, {}]],
    [/token\/revoke$/, () => [200, {}]],
    [/api\.epicgames\.dev\/epic\/oauth\/v2\/token$/, () => [200, { access_token: jwt, account_id: '9626f441055349ce8cb7d7d5a483eaa2' }]],
    [/api\.epicgames\.dev\/epic\/id\/v2\/accounts/, () => [200, [{ accountId: '9626f441055349ce8cb7d7d5a483eaa2', displayName: 'Krnbry' }]]],
    [/epic\/oauth\/v2\/revoke$/, () => [200, {}]],
    [/oauth2\.googleapis\.com\/token$/, () => [200, { access_token: 'GTOK' }]],
    [/tokeninfo/, () => [200, { aud: 'YT.apps', scope: 'https://www.googleapis.com/auth/youtube.readonly' }]],
    [/youtube\/v3\/channels/, () => [200, { items: [{ id: 'UC' + 'c'.repeat(22), snippet: { title: 'Ma chaîne', thumbnails: { default: { url: 'https://yt3.ggpht.com/a.jpg' } } }, statistics: { subscriberCount: '321', hiddenSubscriberCount: false } }] }]],
    [/oauth2\.googleapis\.com\/revoke$/, () => [200, {}]],
  ]);
  const P = links.makeProviders({ fetch: f, cfg: CFG, secret: SECRET });
  const du = new URL(P.discord.authorizeUrl(STATE, { join: true }));
  assert.equal(du.searchParams.get('scope'), 'identify guilds.join');
  assert.equal(new URL(P.discord.authorizeUrl(STATE, { join: false })).searchParams.get('scope'), 'identify');
  assert.equal(du.searchParams.get('redirect_uri'), 'https://europe-west1-demo.cloudfunctions.net/linkReturn');
  assert.equal(new URL(P.epic.authorizeUrl(STATE)).searchParams.get('scope'), 'basic_profile');
  assert.equal(new URL(P.youtube.authorizeUrl(STATE)).searchParams.get('scope'), 'https://www.googleapis.com/auth/youtube.readonly');
  for (const u of [P.discord.authorizeUrl(STATE, { join: true }), P.epic.authorizeUrl(STATE), P.youtube.authorizeUrl(STATE)]) assert.ok(!/sec|bot|ykey/.test(u), 'no secret in the address the player sees');

  for (const p of ['discord', 'epic', 'youtube']) {
    const db = fakeDb();
    await links.linkStart({ uid: 'u1', db, P, body: { provider: p }, now: NOW, rand });
    const r = await links.linkReturn({ query: { state: STATE, code: 'C' }, db, P, now: NOW });
    assert.equal(r.code, 200, p);
    assert.ok(!JSON.stringify(db.tree).match(/TOK|eyJ|never@kept/), `${p}: no token or e-mail stored`);
  }
  const hit = (re) => seen.filter((x) => re.test(x.url));
  assert.equal(hit(/token\/revoke$/).length, 1);
  assert.equal(hit(/epic\/oauth\/v2\/revoke$/).length, 1);
  assert.equal(hit(/oauth2\.googleapis\.com\/revoke$/).length, 1);
  assert.equal(hit(/guilds\/42\/members/)[0].init.headers.Authorization, 'Bot bot');
  assert.match(hit(/epic\/oauth\/v2\/token$/)[0].init.headers.Authorization, /^Basic /);
});

test('Epic: the display name falls back to the token when the accounts call fails', () => {
  const jwt = `h.${Buffer.from(JSON.stringify({ dn: 'Krnbry' })).toString('base64url')}.s`;
  assert.equal(L.jwtClaim(jwt, 'dn'), 'Krnbry');
  assert.equal(L.jwtClaim(`eg1~${jwt}`, 'dn'), 'Krnbry');
  assert.equal(L.jwtClaim('garbage', 'dn'), '');
});

/* ---------- YouTube live / new video ---------- */
const FEED = (entries) => `<?xml version="1.0"?><feed>${entries.map((e) => `<entry><yt:videoId>${e.v}</yt:videoId><title>${e.t}</title><published>${new Date(e.p).toISOString()}</published></entry>`).join('')}</feed>`;

test('RSS feed parsing (newest first, titles unescaped, junk ignored)', () => {
  const f = L.parseFeed(FEED([{ v: 'aaaaaaaaaaa', t: 'Old', p: NOW - 1e7 }, { v: 'bbbbbbbbbbb', t: 'Tom &amp; Jerry', p: NOW }, { v: 'bad', t: 'x', p: NOW }]));
  assert.deepEqual(f.map((e) => e.v), ['bbbbbbbbbbb', 'aaaaaaaaaaa']);
  assert.equal(f[0].title, 'Tom & Jerry');
});

test('youtubeCheck: live, new video, quiet channel; few quota units; writes only changes', async () => {
  const c1 = 'UC' + '1'.repeat(22); const c2 = 'UC' + '2'.repeat(22); const c3 = 'UC' + '3'.repeat(22);
  const feeds = {
    [c1]: [{ v: 'live0000001', t: 'En direct', p: NOW - 3600e3 }, { v: 'vid00000001', t: 'Vidéo', p: NOW - 5 * 3600e3 }],
    [c2]: [{ v: 'vid00000002', t: 'Nouvelle', p: NOW - 2 * 3600e3 }],
    [c3]: [{ v: 'vid00000003', t: 'Ancienne', p: NOW - 30 * 24 * 3600e3 }],
  };
  let calls = 0;
  const yd = {
    feed: async (id) => L.parseFeed(FEED(feeds[id])),
    videos: async (ids) => { calls++; assert.ok(!ids.includes('vid00000003'), 'old videos cost nothing'); return { live0000001: { state: 'live', startedAt: NOW - 600e3 }, vid00000001: { state: 'none' }, vid00000002: { state: 'none' } }; },
  };
  const db = fakeDb({ youtube: { u1: { id: c1 }, u2: { id: c2 }, u3: { id: c3 } }, youtubeLive: { gone: { video: { v: 'x' } } } });
  const r = await links.youtubeCheck({ db, yd, now: NOW });
  assert.equal(calls, 1);
  assert.equal(r.units, 1);
  assert.deepEqual(db.tree.youtubeLive.u1.live, { v: 'live0000001', title: 'En direct', startedAt: NOW - 600e3 });
  assert.equal(db.tree.youtubeLive.u1.video.v, 'vid00000001');
  assert.equal(db.tree.youtubeLive.u2.video.v, 'vid00000002');
  assert.ok(!db.tree.youtubeLive.u3 && !db.tree.youtubeLive.gone);
  const before = db.writes.length;
  await links.youtubeCheck({ db, yd, now: NOW + 60e3 });
  assert.equal(db.writes.length, before, 'nothing changed: nothing written');
});

test('epic stats: account id search and summary', () => {
  const p = _test.checkParams({ accountId: '9626F441055349CE8CB7D7D5A483EAA2' });
  assert.equal(p.accountId, '9626f441055349ce8cb7d7d5a483eaa2');
  assert.equal(_test.statsUrl(p), 'https://fortnite-api.com/v2/stats/br/v2/9626f441055349ce8cb7d7d5a483eaa2?timeWindow=lifetime');
  assert.equal(_test.checkParams({ accountId: '../x' }).error, 'invalid_name');
  assert.equal(_test.checkParams({ name: 'Ninja' }).name, 'Ninja', 'the search by name still works');
  assert.deepEqual(_test.statsSummary({ stats: { all: { overall: { wins: 3, kills: 50, matches: 40, kd: 1.2345, winRate: 7.55 } } }, battlePass: { level: 80 } }), { wins: 3, kills: 50, matches: 40, kd: 1.23, winRate: 7.6, level: 80 });
  assert.equal(_test.statsSummary({ stats: {} }), null);
});
