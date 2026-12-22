// « Moments forts » (src/moments.js): node --test test   (from the project folder)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../src/moments');

const MIN = 60000;
const H = 60 * MIN;
const DAY = 24 * H;
const NOW = Date.UTC(2026, 11, 21, 12);
const s = (gameId, ago, hours) => ({ gameId, start: NOW - ago * DAY, end: NOW - ago * DAY + hours * H });
/** A game: hours shown, hours followed by Linkgeek. Steam knows its own total. */
const game = (id, total, o = {}) => {
  const steam = o.steam !== false;
  return { id, name: `Jeu ${id}`, steam, total: total * 3600, tracked: (o.tracked === undefined ? total : o.tracked) * 3600, steamSec: steam ? total * 3600 : 0, lastPlayed: NOW - DAY, addedAt: 1, hidden: false, running: 0, ...o, ...(o.tracked === undefined ? {} : { tracked: o.tracked * 3600 }) };
};
const ctx = (o = {}) => ({ now: NOW, sessions: [], games: [], daysSince: 0, firstScan: 1, level: 1, xp: 0, history: [], levelOf: (xp) => 1 + Math.floor(xp / 100), xpFor: (n) => (n - 1) * 100, pass: { season: 1, tier: 0, open: true }, trophies: [], ...o });
const start = (o) => M.update(null, ctx(o)).m;
const hours = (m, id) => m.hours.filter((x) => x.game === id);

test('reached before Linkgeek: no date, never an invented one', () => {
  const m = start({ games: [game('a', 292, { tracked: 0 })] });
  assert.deepEqual(hours(m, 'a').map((x) => [x.h, x.at]), [[10, null], [50, null], [100, null], [250, null]]);
  const v = M.view(m, ctx({ games: [game('a', 292, { tracked: 0 })] }));
  assert.deepEqual(v.dated, []);
  assert.deepEqual(v.undated.map((x) => [x.game, x.h]), [['a', 250]]); // one line: the highest
});

test('followed by Linkgeek from the first minute: the exact instant, found in the sessions', () => {
  const ss = [s('e', 20, 6), s('e', 10, 6)];
  const m = start({ games: [game('e', 12, { steam: false })], sessions: ss });
  assert.deepEqual(hours(m, 'e'), [{ game: 'e', name: 'Jeu e', h: 10, at: ss[1].start + 4 * H }]);
  // 5 h more were played without Linkgeek, nobody knows when: « about »
  const m2 = start({ games: [game('e', 17, { tracked: 12 })], sessions: ss });
  assert.equal(hours(m2, 'e')[0].about, true);
});

test('the first time is silent, even with a hundred milestones', () => {
  const r = M.update(null, ctx({ games: [game('a', 1200), game('b', 60)], sessions: [s('b', 3, 5)], level: 30 }));
  assert.deepEqual(r.fresh, []);
  assert.equal(r.changed, true);
});

test('passed during a game: now, and announced once', () => {
  const m = start({ games: [game('a', 499.9, { tracked: 1 })] });
  const t = NOW + 15 * MIN;
  const live = ctx({ now: t, games: [game('a', 500.1, { tracked: 1.2, running: NOW })] });
  const r = M.update(m, live);
  assert.deepEqual(r.fresh.map((x) => [x.k, x.h, x.at]), [['hours', 500, t]]);
  // Steam then gives a little less, and passes 500 h again: neither a second line nor a second notification
  M.update(m, ctx({ now: t + H, games: [game('a', 499.95, { tracked: 1.2 })] }));
  const again = M.update(m, ctx({ now: t + 2 * H, games: [game('a', 501, { tracked: 1.2 })] }));
  assert.deepEqual(again.fresh, []);
  assert.equal(hours(m, 'a').filter((x) => x.h === 500).length, 1);
});

test('passed while Linkgeek was closed: the last time it was played, « about » after more than a day', () => {
  const at = (closedDays, playedAgo) => {
    const m = start({ now: NOW - closedDays * DAY, games: [game('a', 95)] });
    return M.update(m, ctx({ games: [game('a', 101, { lastPlayed: NOW - playedAgo * DAY })] })).m.hours.find((x) => x.h === 100);
  };
  assert.deepEqual(at(0.9, 0.2), { game: 'a', name: 'Jeu a', h: 100, at: NOW - 0.2 * DAY });
  assert.deepEqual(at(12, 2), { game: 'a', name: 'Jeu a', h: 100, at: NOW - 2 * DAY, about: true });
});

test('played without being seen while Linkgeek stayed open for days: Steam gives the day', () => {
  const m = start({ now: NOW - 6 * DAY, games: [game('a', 98)] });
  M.update(m, ctx({ now: NOW - H, games: [game('a', 98)] })); // looked at, nothing new
  const r = M.update(m, ctx({ games: [game('a', 101, { lastPlayed: NOW - 4 * DAY })] }));
  assert.deepEqual(r.fresh.map((x) => [x.h, x.at]), [[100, NOW - 4 * DAY]]);
  assert.equal(hours(m, 'a').find((x) => x.h === 100).about, true);
});

test('hours that arrive all at once (Steam account linked) are older: no date, no notification', () => {
  const m = start({ now: NOW - H, games: [game('a', 2)] });
  const r = M.update(m, ctx({ games: [game('a', 518)] }));
  assert.deepEqual(r.fresh, []);
  assert.ok(hours(m, 'a').length === 5 && hours(m, 'a').every((x) => x.at === null));
  // the same a month later, for a game last played a year ago
  const m2 = start({ now: NOW - 30 * DAY, games: [game('a', 2)] });
  assert.deepEqual(M.update(m2, ctx({ games: [game('a', 60, { lastPlayed: NOW - 365 * DAY })] })).fresh, []);
  assert.ok(hours(m2, 'a').every((x) => x.at === null));
});

test('first launch: only when Steam confirms it', () => {
  const first = (g, ago = 5) => { const x = start({ games: [g], sessions: [s('a', ago, 1)] }).first[0]; return x ? x.real : 'rien'; };
  assert.equal(first(game('a', 1)), true); // all its time was followed by Linkgeek
  assert.equal(first(game('a', 40, { tracked: 1 })), 'rien'); // played long before
  assert.equal(first(game('a', 1, { steamSec: 0 }), 0.5), 'rien'); // Steam has not counted it yet: wait
  assert.equal(first(game('a', 1, { steamSec: 0 })), false);
  assert.equal(first(game('a', 1, { steam: false })), false); // elsewhere: « première partie suivie »
  assert.equal(first(game('a', 1, { steam: false, addedAt: NOW - 6 * DAY })), false);
  // said « suivie » too early, then Steam confirms, or denies
  const m = start({ games: [game('a', 1, { steamSec: 0 })], sessions: [s('a', 5, 1)] });
  assert.equal(M.update(m, ctx({ games: [game('a', 1)], sessions: [s('a', 5, 1)] })).m.first[0].real, true);
  const m2 = start({ games: [game('a', 1, { steamSec: 0 })], sessions: [s('a', 5, 1)] });
  assert.deepEqual(M.update(m2, ctx({ games: [game('a', 90, { tracked: 1 })], sessions: [s('a', 5, 1)] })).m.first, []);
});

test('session record: from 1 h, announced when beaten by 10 minutes', () => {
  assert.equal(start({ sessions: [s('a', 3, 0.9)] }).session, null);
  const m = start({ games: [game('a', 5)], sessions: [s('a', 9, 2)] });
  assert.equal(m.session.ms, 2 * H);
  let r = M.update(m, ctx({ games: [game('a', 5)], sessions: [s('a', 9, 2), s('a', 8, 2.1)] }));
  assert.equal(m.session.ms, 2.1 * H);
  assert.deepEqual(r.fresh, []); // 6 minutes more: kept, not announced
  r = M.update(m, ctx({ games: [game('a', 5)], sessions: [s('a', 9, 2), s('a', 8, 2.1), s('a', 1, 3)] }));
  assert.deepEqual(r.fresh.map((x) => [x.k, x.ms, x.name]), [['session', 3 * H, 'Jeu a']]);
});

test('run of days: from 3 days, the record announced once and not every day', () => {
  const days = (...l) => l.map((d) => s('a', d, 0.5));
  assert.equal(start({ sessions: days(2, 1) }).streak, null);
  const base = [30, 29, 28];
  const m = start({ sessions: days(...base) });
  assert.equal(m.streak.n, 3);
  const step = (...more) => M.update(m, ctx({ sessions: days(...base, ...more) })).fresh;
  assert.deepEqual(step(5, 4, 3), []); // equal: the record stays
  assert.deepEqual(step(5, 4, 3, 2), [{ k: 'streak', n: 4 }]);
  assert.deepEqual(step(5, 4, 3, 2, 1), []);
  assert.equal(m.streak.n, 5);
});

test('levels: dates from the XP history, unknown before it; an admin can take them back', () => {
  const history = [{ xp: 700, at: 300 }, { xp: 500, at: 200 }]; // 0 → 500 → 1200 XP: level 6, then 13
  assert.deepEqual(start({ level: 13, xp: 1200, history }).levels, { 5: 200, 10: 300 });
  const m = start({ level: 13, xp: 1200, history: history.slice(0, 1) });
  assert.deepEqual(m.levels, { 5: 0, 10: 300 });
  M.update(m, ctx({ level: 7, xp: 600 }));
  assert.deepEqual(m.levels, { 5: 0 });
  assert.deepEqual(M.update(m, ctx({ level: 20, xp: 1900 })).m.levels, { 5: 0, 10: NOW, 20: NOW });
});

test('Link Pass: important tiers only, season by season', () => {
  const m = start({});
  M.update(m, ctx({ pass: { season: 1, tier: 52, open: true } }));
  M.update(m, ctx({ now: NOW + 60 * DAY, pass: { season: 2, tier: 25, open: true } }));
  assert.deepEqual(m.pass, { '1:25': NOW, '1:50': NOW, '2:25': NOW + 60 * DAY });
});

test('rare trophies: gold and platinum; the date of the very first computation means nothing', () => {
  const t = (key, rarity, at) => ({ key, name: key, rarity, at });
  const l = M.rareTrophies([t('a', 'bronze', 1000), t('b', 'gold', 1500), t('c', 'gold', 9e9), t('d', 'silver', 9e9)]);
  assert.deepEqual(l.map((x) => [x.key, x.at]), [['b', null], ['c', 9e9]]);
  assert.equal(M.rareTrophies([t('b', 'gold', 1500), t('c', 'silver', 9e9)])[0].at, 1500); // alone at its date: real
});

test('the page: newest first, a hidden game never shows, a removed one stays with its name', () => {
  const m = start({ games: [game('a', 12, { steam: false }), game('b', 12, { steam: false }), game('c', 12, { steam: false })], sessions: [s('a', 9, 12), s('b', 5, 12), s('c', 2, 12)] });
  const v = M.view(m, ctx({ games: [game('a', 12, { steam: false }), game('b', 12, { steam: false, hidden: true })], hidden: ['b'] }));
  assert.ok(!v.dated.concat(v.undated, v.next).some((x) => x.game === 'b'));
  assert.ok(v.dated.some((x) => x.game === 'c' && x.name === 'Jeu c'));
  assert.deepEqual([...v.dated].sort((x, y) => y.at - x.at), v.dated);
});

test('next milestones: the three nearest, the games of the moment first', () => {
  const recent = { lastPlayed: NOW - DAY };
  const old = { lastPlayed: NOW - 700 * DAY };
  const games = [game('cs', 488, recent), game('old', 95, old), game('new', 7, recent), game('max', 1300, recent), game('hid', 9.9, { ...recent, hidden: true }), game('zero', 0.1, recent)];
  const n = M.next(start({ games }), ctx({ games, streak: 0, level: 100 }));
  assert.deepEqual(n.map((x) => [x.k, x.game || x.n]), [['hours', 'new'], ['hours', 'cs'], ['pass', 25]]);
  assert.equal(n[1].left, 12 * 3600);
  assert.ok(Math.abs(n[1].pct - 0.976) < 1e-9);
  assert.deepEqual(M.next(start({}), ctx({ level: 100, pass: { season: 1, tier: 100, open: true } })), []);
  // a run of days under way, close to the record
  const m = { ...start({}), streak: { n: 6, start: '2026-12-01', end: '2026-12-06' } };
  const run = (streak) => M.next(m, ctx({ streak })).find((x) => x.k === 'streak');
  assert.deepEqual([run(5).left, run(5).goal], [2, 7]);
  assert.equal(run(1), undefined);
  assert.equal(run(6), undefined); // already the record
});

test('every sentence of the page is translated in the four languages, with the same values', () => {
  const app = fs.readFileSync(path.join(__dirname, '../renderer/app.js'), 'utf8');
  const block = app.slice(app.indexOf('const MO_IC'), app.indexOf('data-moments-all]'));
  const texts = [...block.matchAll(/(['"])((?:(?!\1).)*\{\w+\}(?:(?!\1).)*)\1/g)].map((x) => x[2]).filter((t) => /[a-zé] /i.test(t) && !/[<$=]/.test(t));
  assert.ok(texts.length >= 14, String(texts.length));
  const slots = (t) => [...t.matchAll(/\{\w+\}/g)].map((x) => x[0]).sort().join();
  for (const f of ['i18n.js', 'i18n-es.js', 'i18n-de.js', 'i18n-ru.js']) {
    const src = fs.readFileSync(path.join(__dirname, '../renderer', f), 'utf8');
    for (const t of texts) {
      const at = src.indexOf(`${JSON.stringify(t)}: `);
      assert.ok(at >= 0, `${f}: ${t}`);
      const line = src.slice(at + JSON.stringify(t).length + 2, src.indexOf('\n', at)).trim().replace(/,$/, '');
      assert.equal(slots(JSON.parse(line)), slots(t), `${f}: ${t}`);
    }
  }
});
