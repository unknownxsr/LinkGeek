/** The page of one game in Statistiques (src/gamestats.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const GS = require('../src/gamestats');
const LG = require('../src/lgtime');

const H = 3600000; const D = 24 * H;
const NOW = Date.parse('2026-12-16T20:00:00Z');
const s = (at, hours, gameId = 'cs') => ({ gameId, start: Date.parse(at), end: Date.parse(at) + hours * H });
const sum = (c) => c.points.reduce((a, p) => a + p.ms, 0);

test('figures: total, number, average, record and its date, days', () => {
  const list = [s('2026-12-10T18:00:00Z', 1), s('2026-12-10T20:00:00Z', 3), s('2026-12-14T18:00:00Z', 2), s('2026-12-14T18:00:00Z', 9, 'autre')];
  const r = GS.compute(list, { game: 'cs' });
  assert.deepEqual(r, { ms: 6 * H, count: 3, avg: 2 * H, days: 2, best: { ms: 3 * H, at: Date.parse('2026-12-10T20:00:00Z') }, first: Date.parse('2026-12-10T18:00:00Z'), last: Date.parse('2026-12-14T20:00:00Z') });
});
test('nothing for a game never tracked, or not in the period', () => {
  assert.equal(GS.compute([], { game: 'cs' }), null);
  assert.equal(GS.compute([s('2026-12-01T18:00:00Z', 1)], { game: 'cs', from: Date.parse('2026-12-10T00:00:00Z') }), null);
  assert.equal(GS.curve([s('2026-12-01T18:00:00Z', 1, 'autre')], { game: 'cs', now: NOW }), null);
});
test('a session across the start of the period only counts its part, with its real date', () => {
  const r = GS.compute([s('2026-12-09T22:00:00Z', 4)], { game: 'cs', from: Date.parse('2026-12-09T23:00:00Z') });
  assert.equal(r.ms, 3 * H);
  assert.equal(r.best.at, Date.parse('2026-12-09T22:00:00Z'));
});
test('curve of 7 days: seven points, a night split at 1:00, nothing lost', () => {
  const from = Date.parse('2026-12-09T23:00:00Z'); // 10 December, midnight in Paris
  const list = [s('2026-12-12T22:30:00Z', 3), s('2026-12-09T23:10:00Z', 0.5)]; // 23:30 → 2:30 in Paris; 0:10 on the first day
  const c = GS.curve(list, { game: 'cs', from, now: NOW });
  assert.equal(c.unit, 'day'); assert.equal(c.points.length, 7);
  assert.deepEqual(c.points.map((p) => p.ms / H), [0.5, 0, 1.5, 1.5, 0, 0, 0]);
  assert.equal(sum(c), 3.5 * H);
});
test('a game started today still gets fourteen days', () => {
  const c = GS.curve([s('2026-12-16T18:00:00Z', 1)], { game: 'cs', now: NOW });
  assert.deepEqual([c.unit, c.points.length, c.peak], ['day', 14, 13]);
});
test('longer periods: weeks, then months, always up to now and nothing lost', () => {
  const at = (days) => [{ gameId: 'cs', start: NOW - days * D, end: NOW - days * D + 5 * H }, { gameId: 'cs', start: NOW - 2 * H, end: NOW }];
  const w = GS.curve(at(100), { game: 'cs', now: NOW });
  assert.equal(w.unit, 'week'); assert.equal(sum(w), 7 * H);
  assert.equal(w.points.at(-1).at, LG.weekStart(NOW));
  const m = GS.curve(at(800), { game: 'cs', now: NOW });
  assert.equal(m.unit, 'month'); assert.equal(sum(m), 7 * H);
  assert.equal(m.points.at(-1).at, LG.monthStart(NOW).start);
  assert.ok(m.points.length >= 27 && m.points.length <= 28);
  assert.equal(new Set(m.points.map((p) => p.at)).size, m.points.length);
});
test('summer and winter time: every day once', () => {
  const now = Date.parse('2026-11-02T20:00:00Z');
  const c = GS.curve([s('2026-10-01T10:00:00Z', 1)], { game: 'cs', now });
  assert.equal(c.unit, 'day');
  assert.deepEqual(c.points.map((p) => LG.dayKey(p.at)), Array.from({ length: 33 }, (_, i) => LG.addDays('2026-10-01', i)));
});
test('the scale is always at or above the highest point', () => {
  for (const h of [0.1, 0.6, 2, 5, 11, 23]) { const c = GS.curve([s('2026-12-15T02:00:00Z', h)], { game: 'cs', now: NOW }); assert.ok(c.top >= c.points[c.peak].ms && c.top <= Math.max(0.5 * H, c.points[c.peak].ms * 2.01), String(h)); }
});
test('next milestone', () => {
  const caps = [10, 50, 100, 250, 500, 1000];
  assert.deepEqual(GS.nextCap(30 * 3600, caps), { h: 50, left: 20 * 3600, pct: 50 });
  assert.deepEqual(GS.nextCap(0, caps), { h: 10, left: 36000, pct: 0 });
  assert.equal(GS.nextCap(50 * 3600, caps).h, 100);
  assert.equal(GS.nextCap(1000 * 3600, caps), null);
});
