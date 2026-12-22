// « Tes analyses de la semaine » (src/insights.js): node --test test   (from the project folder)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const I = require('../src/insights');
const LG = require('../src/lgtime');

const H = 3600000;
const DAY = 24 * H;
const NOW = Date.UTC(2026, 11, 23, 12); // a Wednesday; its week starts on Monday 21 December at 1:00 Paris
const MONDAY = Date.UTC(2026, 11, 21, 0);
// a session `ago` days before that Monday (1 = Sunday 20, 2 = Saturday 19, 7 = Monday 14…), on the local clock
const s = (ago, hour, len, gameId = 'a') => { const start = new Date(2026, 11, 21 - ago, hour).getTime(); return { gameId, start, end: start + len * H }; };
const GENRES = { a: ['fps'], b: ['fps'], c: ['racing'] };
const genreOf = (id) => GENRES[id] || [];
const game = (id, o = {}) => ({ id, source: 'steam', playtimeSec: 0, lastPlayed: 0, addedAt: 1, hidden: false, ...o });
const GAMES = [game('a'), game('b'), game('c')];
const facts = (ss, games = GAMES, t = NOW) => I.facts(ss, games, genreOf, t);
const said = (id, ss, games) => I.BY_ID[id].when(facts(ss, games));
/** The same two evenings (Tuesday, Thursday) every week, from week `from` to week `to` before Monday. */
const steady = (from, to, len = 1.5, id = 'a') => { const out = []; for (let w = from; w <= to; w++) out.push(s(w * 7 - 1, 20, len, id), s(w * 7 - 3, 20, len, id)); return out; };

test('the file: unique ids, known categories, values that the rules give, and never a reproach', () => {
  const ids = new Set();
  for (const r of I.RULES) {
    assert.ok(!ids.has(r.id), r.id); ids.add(r.id);
    assert.ok(['overview', 'time', 'habits', 'games', 'moments'].includes(r.cat), r.id);
    assert.ok(['overview', 'time', 'habits', 'games', 'moments'].includes(r.open.cat) && ['7', '30', 'year', 'all'].includes(r.open.per), r.id);
    for (const [, k] of r.text.matchAll(/\{(\w+)\}/g)) assert.ok(['h', 'h2', 'n', 'n2', 'pct', 'game', 'genre', 'month', 'day'].includes(k), `${r.id} {${k}}`);
    assert.doesNotMatch(r.text, /\btrop\b|seulement|devrais|dommage|malheureusement/i, r.id);
  }
});

test('every sentence is translated in the four languages, with the same values', () => {
  const slots = (t) => [...t.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join();
  for (const f of ['i18n.js', 'i18n-es.js', 'i18n-de.js', 'i18n-ru.js']) {
    const src = fs.readFileSync(path.join(__dirname, '../renderer', f), 'utf8');
    for (const r of I.RULES) {
      const at = src.indexOf(`${JSON.stringify(r.text)}: `);
      assert.ok(at >= 0, `${f}: ${r.text}`);
      const line = src.slice(at + JSON.stringify(r.text).length + 2, src.indexOf('\n', at)).trim().replace(/,$/, '');
      assert.equal(slots(JSON.parse(line)), slots(r.text), `${f}: ${r.id}`);
    }
  }
});

test('nothing is said before 5 h and two weeks', () => {
  assert.equal(facts([]).ready, false);
  assert.equal(facts([s(3, 20, 3), s(4, 20, 3)]).ready, false); // 6 h, but 4 days
  assert.equal(facts([s(20, 20, 2), s(4, 20, 2)]).ready, false); // 3 weeks, but 4 h
  assert.equal(facts([s(20, 20, 3), s(4, 20, 3)]).ready, true);
  assert.deepEqual(I.pick(facts([s(3, 20, 3), s(4, 20, 3)])), []);
});

test('the week: a record, more than usual, calmer, or nothing when it is a usual one', () => {
  const past = steady(2, 10); // 3 h a week
  assert.equal(said('weekUp', [...past, ...steady(1, 1)]), null);
  assert.equal(said('weekBest', [...past, ...steady(1, 1)]), null);
  const up = [...past, ...steady(1, 1, 3)]; // 6 h
  assert.deepEqual(said('weekUp', up), { h: 6 * H, pct: 100 });
  assert.deepEqual(said('weekBest', up), { h: 6 * H });
  const calm = [...past, s(3, 20, 1)];
  assert.deepEqual(said('weekCalm', calm), { h: H, h2: 3 * H });
  assert.equal(said('weekUp', calm), null);
  assert.equal(said('weekCalm', past), null); // no play at all last week: nothing is said about it
  // a bigger week, 8 weeks ago: « depuis octobre »
  const rec = said('weekRecord', [...up, s(8 * 7 - 5, 14, 5)]);
  assert.equal(new Date(rec.month).getMonth(), 9);
  assert.equal(said('weekBest', [...up, s(8 * 7 - 5, 14, 5)]), null);
  assert.equal(said('weekRecord', [...up, s(3 * 7 - 5, 14, 5)]), null); // beaten 3 weeks ago: not a record
});

test('week and weekend: only with a clear difference, over 4 weeks with enough play', () => {
  const we = (len) => [1, 2, 3, 4].flatMap((w) => [s(w * 7 - 5, 15, len), s(w * 7 - 6, 15, len)]); // Saturday, Sunday
  const mix = [...steady(1, 4), ...we(3)]; // per day: 3 h against 36 min
  assert.deepEqual(said('weekend', mix), { h: 3 * H, h2: 35 * 60000 });
  assert.equal(said('weekdays', mix), null);
  assert.deepEqual(said('weekendOnly', we(3)), { h: 3 * H });
  assert.ok(said('weekdays', [...steady(1, 4, 4), ...we(0.5)]));
  assert.equal(said('weekend', [...steady(1, 4, 2.5), ...we(1.2)]), null); // 1 h 12 against 1 h: no
  assert.equal(said('weekend', we(3).slice(0, 4)), null); // two weeks: not a habit yet
});

test('a game not started for 3 weeks: only when it is sure, and no longer once it is started again', () => {
  const ss = [...steady(1, 8), s(24, 21, 3, 'b'), s(31, 21, 2, 'b'), s(38, 21, 2, 'b')];
  assert.deepEqual(said('away', ss), { game: 'b', n: 3 });
  assert.equal(said('away', [...ss, s(18, 21, 1, 'b')]), null); // two weeks
  assert.equal(said('away', ss, [game('a'), game('b', { lastPlayed: MONDAY - 5 * DAY })]), null); // Steam saw it last week
  assert.equal(said('away', ss, [game('a'), game('b', { hidden: true })]), null);
  assert.equal(said('away', ss.filter((x) => x.gameId === 'b')), null); // Linkgeek was not in use: it cannot know
  const it = { id: 'away', p: { game: 'b', n: 3 } };
  assert.equal(I.stillTrue(it, game('b', { lastPlayed: MONDAY - 24 * DAY }), MONDAY), true);
  assert.equal(I.stillTrue(it, game('b', { lastPlayed: MONDAY + DAY }), MONDAY), false);
  assert.equal(I.stillTrue(it, game('b'), MONDAY, true), false); // running now
  assert.equal(I.stillTrue(it, undefined, MONDAY), false); // removed or hidden
});

test('a new game or genre: never one that was played before Linkgeek', () => {
  const ss = [...steady(1, 8), s(3, 15, 2, 'c')];
  assert.deepEqual(said('newGame', ss, [game('a'), game('c', { playtimeSec: 2 * 3600 })]), { game: 'c', h: 2 * H });
  assert.deepEqual(said('newGenre', ss, [game('a'), game('c', { playtimeSec: 2 * 3600 })]), { genre: 'racing', h: 2 * H });
  const veteran = [game('a'), game('c', { playtimeSec: 300 * 3600 })]; // 300 h on Steam
  assert.equal(said('newGame', ss, veteran), null);
  assert.equal(said('newGenre', ss, veteran), null);
  // elsewhere the past is unknown: only a game that has just come into the library
  assert.equal(said('newGame', ss, [game('a'), game('c', { source: 'epic' })]), null);
  assert.ok(said('newGame', ss, [game('a'), game('c', { source: 'epic', addedAt: MONDAY - 6 * DAY })]));
  assert.equal(said('newGame', ss, [game('a', { addedAt: MONDAY - 7 * DAY }), game('c', { source: 'epic', addedAt: MONDAY - 7 * DAY })]), null); // first scan
});

test('back on a game after 4 weeks or more', () => {
  const ss = [...steady(1, 10), s(50, 21, 3, 'b'), s(3, 15, 2, 'b')];
  assert.deepEqual(said('back', ss), { game: 'b', n: 6, h: 2 * H });
  assert.equal(said('back', [...ss, s(20, 21, 1, 'b')]), null);
});

test('average session: 20 % and 10 minutes, on two full months', () => {
  assert.deepEqual(said('avgUp', [...steady(1, 4, 2), ...steady(5, 8, 1.5)]), { h: 2 * H, h2: 1.5 * H });
  assert.deepEqual(said('avgDown', [...steady(1, 4, 1.5), ...steady(5, 8, 2)]), { h: 1.5 * H, h2: 2 * H });
  assert.equal(said('avgUp', [...steady(1, 4, 1.6), ...steady(5, 8, 1.5)]), null);
  assert.equal(said('avgUp', steady(1, 4, 2)), null); // nothing to compare with
});

test('longest session: an absolute record, or since a month', () => {
  const ss = [...steady(1, 14), s(2, 14, 4)];
  assert.deepEqual(said('sessionBest', ss), { h: 4 * H, game: 'a' });
  const old = [...ss, s(80, 14, 5)];
  assert.equal(said('sessionBest', old), null);
  assert.equal(said('sessionRecord', old).month, s(80, 14, 5).start);
  assert.equal(said('sessionRecord', [...ss, s(30, 14, 5)]), null); // a month ago: too recent
});

test('the choice: 5 at most, 2 per category, 1 per group, and it changes from one week to the next', () => {
  const ss = [...steady(1, 12), s(2, 14, 4), s(1, 14, 2), s(9, 14, 2, 'b'), s(50, 21, 3, 'b'), s(24, 21, 3, 'c'), s(31, 21, 3, 'c'), s(38, 21, 3, 'c')];
  const f = facts(ss);
  const items = I.pick(f);
  assert.ok(items.length >= 3 && items.length <= I.MAX, String(items.length));
  const rules = items.map((it) => I.BY_ID[it.id]);
  assert.equal(new Set(rules.map((r) => r.group)).size, rules.length);
  for (const c of new Set(rules.map((r) => r.cat))) assert.ok(rules.filter((r) => r.cat === c).length <= 2, c);
  // what opened the list last week no longer does
  const first = items[0];
  const again = I.pick(f, { [`${first.id}|${first.p.game || ''}`]: LG.addDays(f.key, -7) });
  assert.notEqual(again[0].id, first.id);
});

test('computed once a week, on Monday at 1:00 Paris; the current week is not counted', () => {
  const ss = [...steady(1, 8), s(2, 14, 4)];
  const a = I.ensureWeek(null, ss, GAMES, genreOf, NOW);
  assert.equal(a.week, '2026-12-21');
  assert.equal(a.to, MONDAY);
  assert.ok(a.ready && a.items.length);
  assert.equal(I.ensureWeek(a, [], GAMES, genreOf, NOW + 3 * DAY), null); // same week: kept
  assert.equal(I.ensureWeek(a, ss, GAMES, genreOf, MONDAY + 7 * DAY - 60000), null); // Monday 0:59
  assert.equal(I.ensureWeek(a, ss, GAMES, genreOf, MONDAY + 7 * DAY).week, '2026-12-28'); // Monday 1:00
  const later = { gameId: 'a', start: MONDAY + 10 * H, end: MONDAY + 20 * H };
  assert.deepEqual(I.ensureWeek(null, [...ss, later], GAMES, genreOf, NOW).items, a.items);
});
