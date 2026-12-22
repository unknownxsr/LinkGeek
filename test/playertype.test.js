// « Ton type de joueur » (src/playertype.js): node --test test   (from the project folder)
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/playertype');

const H = 3600000;
// a session on the local clock: day (yyyy, m 0-11, d), start hour, length in hours
const at = (y, m, d, h, len, gameId = 'a') => { const start = new Date(y, m, d, h).getTime(); return { gameId, start, end: start + len * H }; };
const G = { a: ['fps'], b: ['survival'], c: ['adventure', 'survival'], d: [], e: ['builder'], f: ['racing'], g: ['fps'] };
const genreOf = (id) => G[id] || [];

test('every type has a name, a sentence, colours and a drawing; the last one always matches', () => {
  const ids = new Set();
  for (const t of P.TYPES) {
    assert.ok(t.id && !ids.has(t.id), `id ${t.id}`); ids.add(t.id);
    assert.ok(t.name && t.line && /^#[0-9a-f]{6}$/i.test(t.c1) && /^#[0-9a-f]{6}$/i.test(t.c2), t.id);
    assert.match(t.art, /^<svg [^>]*viewBox="0 0 160 160"/);
    assert.equal(typeof t.when, 'function');
  }
  assert.ok(P.TYPES.length >= 12);
  assert.equal(P.TYPES[P.TYPES.length - 1].when({}), true);
});

test('facts: genres split a game in equal parts, moments of the day and weekend use the local clock', () => {
  // Wed 2 Dec 2026: 2 h of FPS at 23:00 (night) + Sat 5 Dec: 2 h of a survival/adventure game at 9:00 (morning)
  const f = P.facts([at(2026, 11, 2, 23, 2, 'a'), at(2026, 11, 5, 9, 2, 'c')], genreOf);
  assert.equal(f.hours, 4);
  assert.equal(f.sessions, 2);
  assert.equal(f.avgMin, 120);
  assert.deepEqual(f.genres, { fps: 0.5, adventure: 0.25, survival: 0.25 });
  assert.equal(f.genre, 'fps'); // half of the time is « yours »
  assert.equal(f.slots.night, 0.5);
  assert.equal(f.slots.morning, 0.5);
  assert.equal(f.weekend, 0.5);
  assert.equal(f.games, 2);
  assert.equal(f.topShare, 0.5);
});

test('facts: only the part inside the window counts, games without a genre go in « other »', () => {
  const s = at(2026, 11, 2, 20, 4, 'd'); // 20:00 → 24:00
  const f = P.facts([s], genreOf, s.start + 2 * H, Infinity);
  assert.equal(f.hours, 2);
  assert.deepEqual(f.genres, { other: 1 });
  assert.equal(f.genre, null);
  assert.equal(f.slots.night, 1); // the 2 h kept are 22:00 → 24:00
  assert.equal(P.facts([{ gameId: 'a', start: 0, end: 30000 }], genreOf).sessions, 0); // under a minute: ignored
});

test('rules: the first true rule wins, in the order of the file', () => {
  const base = { genre: null, genres: {}, slots: { morning: 0.1, day: 0.4, evening: 0.4, night: 0.1 }, weekend: 0.3, avgMin: 90, games: 3, topShare: 0.5 };
  const pick = (o) => P.pick({ ...base, ...o, slots: { ...base.slots, ...(o.slots || {}) } }).id;
  assert.equal(pick({ genre: 'fps', slots: { night: 0.45 } }), 'tacticien');
  assert.equal(pick({ genre: 'fps' }), 'tireur');
  assert.equal(pick({ genre: 'survival' }), 'survivant');
  assert.equal(pick({ genre: 'adventure' }), 'aventurier');
  assert.equal(pick({ genre: 'builder' }), 'architecte');
  assert.equal(pick({ genre: 'racing' }), 'pilote');
  assert.equal(pick({ weekend: 0.75 }), 'weekend');
  assert.equal(pick({ slots: { night: 0.6 } }), 'nuit');
  assert.equal(pick({ avgMin: 200 }), 'marathon');
  assert.equal(pick({ topShare: 0.8 }), 'fidele');
  assert.equal(pick({ slots: { morning: 0.4 } }), 'levetot');
  assert.equal(pick({ avgMin: 30 }), 'eclair');
  assert.equal(pick({ games: 8, topShare: 0.3 }), 'explorateur');
  assert.equal(pick({}), 'polyvalent');
  // a strong habit beats the genre: an FPS player who plays mostly on weekends
  assert.equal(pick({ genre: 'fps', weekend: 0.8 }), 'weekend');
});

test('reasons: three short phrases at most, the genre first', () => {
  const r = P.reasons({ genre: 'fps', slot: 'night', slots: { night: 0.6 }, weekend: 0.7, avgMin: 120 });
  assert.deepEqual(r, ['FPS', 'Surtout après 22 h', 'Surtout le week-end']);
  assert.deepEqual(P.reasons({ genre: null, slot: 'day', slots: { day: 0.3 }, weekend: 0.2, avgMin: 25 }), ['Jeux variés', 'Sessions courtes']);
});

test('genreTime: time per genre, a two-genre game counts half in each', () => {
  assert.deepEqual(P.genreTime([{ gameId: 'a', ms: 4 }, { gameId: 'c', ms: 2 }, { gameId: 'd', ms: 3 }, { gameId: 'b', ms: 0 }], genreOf),
    { fps: 4, adventure: 1, survival: 1, other: 3 });
});

test('the month changes on the 1st at 1:00 Paris time', () => {
  assert.equal(P.monthOf(Date.UTC(2026, 10, 30, 23, 30)).key, '2026-11'); // 1 Dec 0:30 Paris
  const m = P.monthOf(Date.UTC(2026, 11, 1, 0, 0)); // 1 Dec 1:00 Paris
  assert.equal(m.key, '2026-12');
  assert.equal(m.prevKey, '2026-11');
  assert.equal(m.start, Date.UTC(2026, 11, 1, 0, 0));
  assert.equal(P.monthOf(Date.UTC(2027, 0, 1, 0, 0)).prevKey, '2026-12'); // over the new year
  assert.equal(P.monthOf(Date.UTC(2026, 6, 1, 0, 0)).start, Date.UTC(2026, 5, 30, 23, 0)); // summer time: 1:00 Paris = 23:00 UTC
});

test('ensureMonth: once a month, from last month, or from everything for a new player, never under 5 h', () => {
  const now = Date.UTC(2026, 11, 10, 12);
  const nov = (d, h, len, id) => at(2026, 10, d, h, len, id);
  const hist = {};
  assert.equal(P.ensureMonth(hist, [nov(3, 20, 2, 'a'), nov(4, 20, 2, 'a')], genreOf, now), false); // 4 h: not yet
  assert.deepEqual(hist, {});
  // a new player: 4 h in November + 2 h in December → computed from everything
  assert.equal(P.ensureMonth(hist, [nov(3, 20, 2, 'a'), nov(4, 20, 2, 'a'), at(2026, 11, 8, 20, 2, 'a')], genreOf, now), true);
  assert.equal(hist['2026-12'].basis, 'all');
  assert.equal(hist['2026-12'].type, 'tireur');
  // already there: not computed again, even if the sessions change
  assert.equal(P.ensureMonth(hist, [], genreOf, now), false);
  assert.equal(hist['2026-12'].type, 'tireur');
  // next month: from December's sessions only
  const ss = [1, 2, 3, 4, 5, 6].map((d) => at(2026, 11, d, 10, 1, 'e'));
  assert.equal(P.ensureMonth(hist, ss, genreOf, Date.UTC(2027, 0, 3, 12)), true);
  assert.equal(hist['2027-01'].basis, 'month');
  assert.equal(hist['2027-01'].facts.hours, 6);
  assert.equal(hist['2027-01'].type, 'architecte');
});

test('ensureMonth keeps two years of history', () => {
  const hist = {};
  for (let i = 0; i < 30; i++) hist[`2024-${String(i).padStart(2, '0')}`] = { type: 'polyvalent' };
  const ss = [1, 2, 3, 4, 5, 6].map((d) => at(2026, 10, d, 10, 1, 'e'));
  P.ensureMonth(hist, ss, genreOf, Date.UTC(2026, 11, 10, 12));
  assert.equal(Object.keys(hist).length, 24);
  assert.ok(hist['2026-12']);
});
