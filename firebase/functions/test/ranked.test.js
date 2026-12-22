/**
 * Ranked mode (ranked.js) with a fake api-fortnite.com and a fake database (nothing leaves the PC).
 * The field names are the ones the real service answered on 2026-12-22; the values are made up.
 * Run from firebase/functions:  npm test
 */
const test = require('node:test');
const assert = require('node:assert');
const { makeRanked, _test: R } = require('../ranked');

const NOW = Date.UTC(2026, 11, 22, 20);
const MIN = 60000; const HOUR = 60 * MIN;
const ID = 'ab'.repeat(16); const ID2 = 'cd'.repeat(16);
const KEY = 'secret-key-for-tests';

const entry = (o) => ({
  trackguid: 'T', rankingType: 'ranked-br-combined', gameMode: 'Battle Royale', seasonId: null, seasonBegin: '2026-12-05T20:00:00.0000000+00:00',
  seasonEnd: '2027-12-05T20:00:00.0000000+00:00', isCurrent: true, currentDivision: 12, currentRank: 'Diamond I', highestDivision: 13, highestRank: 'Diamond II',
  hasPlayed: true, divisionCount: 22, rankProgress: 0.37, unrealRank: null, ...o,
});
const UNRANKED = { currentDivision: 0, currentRank: 'Unranked', highestDivision: 0, highestRank: 'Unranked', hasPlayed: false, rankProgress: 0 };
const LIST = [
  entry({ rankingType: 'ranked-squareclub', gameMode: 'Arena Boxfights', seasonBegin: '2026-10-01T08:00:01.0000000+00:00', ...UNRANKED }),
  entry({}),
  entry({ rankingType: 'SomeCodeName-duos-ranked', gameMode: 'SomeCodeName-duos-ranked', ...UNRANKED }),
  entry({ rankingType: 'ranked-blastberry-combined', gameMode: 'Reload Build', ...UNRANKED }),
];
const pl = (k, input, name, v) => ({ [`br_${k}_${input}_m0_playlist_${name}`]: v });
const STATS = {
  accountId: ID, startTime: 1, endTime: 2,
  stats: {
    ...pl('matchesplayed', 'keyboardmouse', 'habaneroduo', 20), ...pl('placetop1', 'keyboardmouse', 'habaneroduo', 4), ...pl('kills', 'keyboardmouse', 'habaneroduo', 40), ...pl('lastmodified', 'keyboardmouse', 'habaneroduo', 1797960000),
    ...pl('matchesplayed', 'gamepad', 'nobuildbr_habanero_duo', 5), ...pl('kills', 'gamepad', 'nobuildbr_habanero_duo', 2), ...pl('lastmodified', 'gamepad', 'nobuildbr_habanero_duo', 1797000000),
    ...pl('matchesplayed', 'keyboardmouse', 'habanerotrio', 3), ...pl('placetop1', 'keyboardmouse', 'habanerotrio', 3), ...pl('kills', 'keyboardmouse', 'habanerotrio', 9),
    // other modes: must not count
    ...pl('matchesplayed', 'keyboardmouse', 'habanero_blastberry_duos', 100), ...pl('kills', 'keyboardmouse', 'defaultduo', 500), ...pl('kills', 'keyboardmouse', 'showdownalt_duos', 700), br_arena_matchesplayed_keyboardmouse_m0_playlist_habaneroduo: 20,
  },
};

/** Fake service + fake database. answers: { ranked, stats } = [status, body] or an Error. */
function setup(answers = {}) {
  const w = { ranked: [200, LIST], stats: [200, STATS], calls: [], logs: [], tree: {}, ...answers };
  const db = {
    transaction: async (p, fn) => { fn(null); /* like Firebase: a first try on an empty value */ const v = fn(w.tree[p] === undefined ? null : structuredClone(w.tree[p])); if (v === undefined) return { committed: false, value: w.tree[p] }; w.tree[p] = v; return { committed: true, value: v }; },
  };
  const fetch = async (url, o) => {
    w.calls.push({ url, o });
    const a = url.includes('/profile/ranked') ? w.ranked : w.stats;
    if (a instanceof Error) throw a;
    return { ok: a[0] < 400, status: a[0], json: async () => { if (typeof a[1] === 'string') throw new SyntaxError('not JSON'); return structuredClone(a[1]); } };
  };
  const log = { warn: (...a) => w.logs.push(a.join(' ')), error: (...a) => w.logs.push(a.join(' ')) };
  const api = makeRanked({ fetch, key: () => ('key' in w ? w.key : KEY), log });
  w.get = (o = {}) => api.get({ accountId: ID, uid: 'me', db, now: NOW, ...o });
  w.sent = () => Object.values(w.tree.rankedQuota || {}).reduce((a, b) => a + b, 0);
  return w;
}

test('ranked player: modes, Battle Royale first, and the figures of the season', async () => {
  const w = setup();
  const r = await w.get();
  assert.equal(r.code, 200);
  const none = { rank: null, progress: null, unreal: null, best: null, played: false };
  assert.deepEqual(r.body, {
    ok: true, since: Date.UTC(2026, 11, 5, 20),
    modes: [
      { name: 'Battle Royale', rank: 'Diamond I', progress: 0.37, unreal: null, best: 'Diamond II', played: true, stats: { matches: 28, wins: 7, kd: 2.43 } }, // 51 eliminations / (28 - 7)
      { name: 'Reload Build', ...none },
      { name: 'Arena Boxfights', ...none },
    ],
  });
  assert.equal(w.calls[1].url, `https://prod.api-fortnite.com/api/v2/stats/${ID}?startTime=${Date.UTC(2026, 11, 5, 20) / 1000}`); // Battle Royale season, not the Arena one
  assert.equal(w.sent(), 2);
});

test('ranked in Reload only: no Battle Royale figure, and no note about a missing one', async () => {
  const list = LIST.map((e) => (e.gameMode === 'Reload Build' ? entry({ rankingType: e.rankingType, gameMode: e.gameMode }) : { ...e, ...UNRANKED }));
  for (const stats of [[200, STATS], [500, null]]) {
    const m = (await setup({ ranked: [200, list], stats }).get()).body.modes;
    assert.equal(m[1].rank, 'Diamond I'); assert.ok(m.every((x) => !('stats' in x) && !('late' in x)));
  }
});

test('nothing but the fields shown leaves the server', async () => {
  const txt = JSON.stringify((await setup().get()).body);
  for (const x of ['trackguid', 'seasonEnd', 'playlist', 'ranked-br', 'SomeCodeName', 'divisionCount', ID, KEY]) assert.ok(!txt.includes(x), x);
});

test('the key goes in a header, to this service only', async () => {
  const w = setup({ key: `  ${KEY}\n` });
  await w.get();
  for (const c of w.calls) { assert.ok(c.url.startsWith('https://prod.api-fortnite.com/')); assert.equal(c.o.headers['x-api-key'], KEY); assert.equal(c.o.redirect, 'error'); assert.ok(!c.url.includes(KEY)); }
});

test('unranked everywhere: one request, no figure', async () => {
  const w = setup({ ranked: [200, LIST.map((e) => ({ ...e, ...UNRANKED }))] });
  const r = await w.get();
  assert.ok(r.body.modes.length === 3 && r.body.modes.every((m) => m.rank === null && m.progress === null && m.best === null));
  assert.ok(r.body.modes.every((m) => !('stats' in m) && m.played === false));
  assert.equal(w.sent(), 1);
});

test('private stats: the ranks are not shown either', async () => {
  const w = setup({ stats: [403, { title: 'Forbidden', status: 403 }] });
  assert.deepEqual(await w.get(), { code: 403, body: { error: 'private' } });
  assert.deepEqual(await setup({ ranked: [403, null] }).get(), { code: 403, body: { error: 'private' } });
});

test('an endpoint outside the free plan is a failure of ours, not a private player', async () => {
  const w = setup({ ranked: [403, { error: 'Insufficient plan', required: ['pro'], current: 'free' }] });
  assert.deepEqual(await w.get(), { code: 502, body: { error: 'upstream' } });
});

test('service down: every way it can fail', async () => {
  const err = Object.assign(new Error('timeout'), { name: 'TimeoutError' });
  for (const ranked of [err, [500, null], [503, 'x'], [200, '<html>'], [200, { surprise: true }], [401, { error: 'bad key' }]]) {
    const w = setup({ ranked });
    assert.deepEqual(await w.get(), { code: 502, body: { error: 'upstream' } });
    assert.ok(w.logs.length && !w.logs.join().includes(KEY));
  }
  assert.deepEqual(await setup({ key: '' }).get(), { code: 502, body: { error: 'upstream' } });
  assert.deepEqual(await setup({ ranked: [404, null] }).get(), { code: 404, body: { error: 'not_found' } });
});

test('ranks received but not the stats: shown anyway, asked again after one minute', async () => {
  const w = setup({ stats: [503, null] });
  const r = await w.get();
  assert.equal(r.code, 200); assert.equal(r.body.partial, true); assert.equal(r.body.modes[0].late, true); assert.ok(!('stats' in r.body.modes[0])); assert.equal(r.body.modes[0].rank, 'Diamond I');
  w.stats = [200, STATS];
  assert.equal((await w.get({ now: NOW + 30000 })).body.partial, true);
  const again = (await w.get({ now: NOW + MIN })).body;
  assert.equal(again.modes[0].stats.wins, 7); assert.ok(!('partial' in again) && !('late' in again.modes[0]));
});

test('cache: 5 minutes for each account', async () => {
  const w = setup();
  await w.get(); await w.get({ uid: 'other', now: NOW + 5 * MIN - 1 });
  assert.equal(w.calls.length, 2);
  await w.get({ now: NOW + 5 * MIN }); assert.equal(w.calls.length, 4);
  await w.get({ accountId: ID2, now: NOW + 5 * MIN }); assert.equal(w.calls.length, 6);
});

test('daily limit for everybody: nothing is sent once it is reached, and it slides', async () => {
  const h = Math.floor(NOW / HOUR); const w = setup();
  w.tree.rankedQuota = { [`h${h - 25}`]: 5000, [`h${h - 10}`]: R.DAILY_MAX - 2 };
  assert.equal((await w.get()).code, 200); // the hour before yesterday no longer counts
  assert.ok(!(`h${h - 25}` in w.tree.rankedQuota));
  const n = w.calls.length;
  assert.deepEqual(await w.get({ accountId: ID2 }), { code: 429, body: { error: 'quota' } });
  assert.equal(w.calls.length, n);
  assert.equal((await w.get()).code, 200); // already in the cache: still answered
  assert.equal((await w.get({ accountId: ID2, now: NOW + 16 * HOUR })).code, 200);
  assert.ok(R.DAILY_MAX < 10000);
});

test('limit reached between the two requests: the ranks are still shown', async () => {
  const w = setup(); w.tree.rankedQuota = { [`h${Math.floor(NOW / HOUR)}`]: R.DAILY_MAX - 1 };
  const r = await w.get();
  assert.equal(r.body.partial, true); assert.equal(r.body.modes[0].rank, 'Diamond I'); assert.equal(w.sent(), R.DAILY_MAX);
});

test('their own limit (429) says « quota » too', async () => {
  assert.deepEqual(await setup({ ranked: [429, { error: 'x' }] }).get(), { code: 429, body: { error: 'quota' } });
});

test('one player cannot use up the requests of everybody', async () => {
  const w = setup(); let r;
  for (let i = 0; i < 101; i++) r = await w.get({ accountId: i.toString(16).padStart(32, '0') });
  assert.deepEqual(r, { code: 429, body: { error: 'too_many' } });
  assert.equal(w.sent(), R.PLAYER_DAY);
  assert.equal((await w.get({ uid: 'other' })).code, 200);
  assert.equal((await w.get({ accountId: ID2, now: NOW + 24 * HOUR })).code, 200);
});

test('a wrong account id sends nothing', async () => {
  const w = setup();
  for (const accountId of ['', undefined, 'Pseudo', `${ID}/../x`, 'g'.repeat(32), ['a']]) assert.deepEqual(await w.get({ accountId }), { code: 400, body: { error: 'invalid_name' } });
  assert.equal(w.calls.length, 0);
});

test('one entry: Unreal, odd values, past season', () => {
  assert.deepEqual(R.mode(entry({ currentRank: 'Unreal', highestRank: 'Unreal', unrealRank: 1532, rankProgress: 0 })), { type: 'ranked-br-combined', name: 'Battle Royale', rank: 'Unreal', progress: null, unreal: 1532, best: 'Unreal', played: true });
  assert.equal(R.mode(entry({ rankProgress: 37 })).progress, null); // not on the scale we know: not shown
  assert.equal(R.mode(entry({ rankProgress: null })).progress, null);
  assert.equal(R.mode(entry({ rankProgress: 0 })).progress, 0);
  assert.equal(R.mode(entry({ hasPlayed: undefined })).rank, 'Diamond I');
  assert.equal(R.mode(entry({ currentRank: '<b>x</b>' })).rank, null);
  for (const e of [null, 'x', entry({ isCurrent: false }), entry({ gameMode: '<img src=x>' }), entry({ rankingType: null })]) assert.equal(R.mode(e), null);
  assert.equal(R.mode(entry({ currentRank: 'Unranked' })).played, true); // placement matches: played, no rank yet
  assert.deepEqual(R.brStats({ ...pl('matchesplayed', 'touch', 'habanerosolo', 3), ...pl('placetop1', 'touch', 'habanerosolo', 3), ...pl('kills', 'touch', 'habanerosolo', 9) }), { matches: 3, wins: 3, kd: 9 }); // never beaten
  assert.equal(R.brStats({}), null); assert.equal(R.brStats(null), null);
  assert.equal(R.brStart([entry({ seasonBegin: null })], NOW), null);
});
