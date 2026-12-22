// « Ta journée type » (src/dayclock.js): node --test test   (from the project folder)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D = require('../src/dayclock');
const P = require('../src/playertype');

const MIN = 60000;
const H = 60 * MIN;
/** A session at the PC's clock: day of November 2026, hour (22.5 = 22:30), length in hours. */
const s = (gameId, day, hour, hours) => { const start = new Date(2026, 10, day, Math.floor(hour), Math.round((hour % 1) * 60)).getTime(); return { gameId, start, end: start + hours * H }; };
const mins = (d) => d.hours.map((v) => Math.round(v / MIN));

test('nothing played, or less than a minute: no clock', () => {
  assert.equal(D.compute([]), null);
  assert.equal(D.compute(undefined), null);
  assert.equal(D.compute([s('a', 3, 21, 0.01)]), null);
  assert.equal(D.compute([{ gameId: 'a', start: 5, end: 5 }, { gameId: 'a', start: 9, end: 2 }, null]), null);
});

test('a session is shared between the hours it crosses, past midnight too', () => {
  const d = D.compute([s('a', 3, 22.5, 2)]); // 22:30 → 0:30
  assert.deepEqual([mins(d)[22], mins(d)[23], mins(d)[0]], [30, 60, 30]);
  assert.equal(mins(d).reduce((a, v) => a + v, 0), 120);
  assert.equal(d.peak, 23);
  assert.equal(d.days, 1);
});

test('the average is counted on the days with play, not on the whole period', () => {
  const d = D.compute([s('a', 3, 21, 1), s('a', 10, 21, 0.5), s('b', 10, 15, 1)]);
  assert.equal(d.days, 2);
  assert.deepEqual([mins(d)[21], mins(d)[15]], [45, 30]);
  assert.equal(d.avg, 1.25 * H);
  assert.equal(Math.round(d.hours.reduce((a, v) => a + v, 0)), d.avg); // the bars add up to the figure on the right
});

test('two games open together count once: an hour never has more than 60 minutes', () => {
  const d = D.compute([s('a', 3, 20, 3), s('b', 3, 21, 1), s('c', 3, 22, 2)]);
  assert.deepEqual(mins(d).slice(20, 24), [60, 60, 60, 60]);
  assert.equal(d.total, 4 * H);
});

test('one game only: its own time and its own days', () => {
  const list = [s('a', 3, 20, 2), s('b', 3, 21, 1), s('b', 5, 9, 1), s('a', 7, 20, 1)];
  const d = D.compute(list, { game: 'b' });
  assert.deepEqual([d.days, d.total, mins(d)[21], mins(d)[9], mins(d)[20]], [2, 2 * H, 30, 30, 0]);
  assert.equal(D.compute(list, { game: 'z' }), null);
});

test('the period cuts the sessions', () => {
  const from = new Date(2026, 10, 10, 21, 30).getTime();
  const list = [s('a', 3, 9, 3), s('a', 10, 21, 1), s('a', 12, 15, 1)];
  const d = D.compute(list, { from, to: new Date(2026, 10, 12, 15, 15).getTime() });
  assert.deepEqual([d.days, d.total], [2, 45 * MIN]);
  assert.deepEqual([mins(d)[9], d.peak], [0, 21]);
  assert.equal(D.compute(list, { from: new Date(2026, 10, 20).getTime() }), null);
});

test('the ring is the first round value above the longest hour', () => {
  assert.equal(D.compute([s('a', 3, 21, 1)]).scale, 60);
  assert.equal(D.compute([s('a', 3, 21, 0.3)]).scale, 20);
  assert.equal(D.compute([s('a', 3, 21, 5 / 60)]).scale, 5);
  for (let m = 1; m <= 60; m++) { const d = D.compute([s('a', 3, 21, m / 60)]); assert.ok(d.scale >= m && D.SCALES.includes(d.scale), String(m)); }
});

test('busiest stretch: the shortest run of hours with half of the playtime, midnight included', () => {
  const night = D.compute([s('a', 3, 23, 2), s('a', 5, 23, 2), s('a', 7, 15, 1)]);
  assert.deepEqual(night.stretch, { from: 23, to: 1, len: 2, pct: 80 });
  assert.deepEqual(D.compute([s('a', 3, 21, 1), s('a', 4, 15, 0.5)]).stretch, { from: 21, to: 22, len: 1, pct: 67 });
  const all = D.compute(Array.from({ length: 24 }, (_, h) => s('a', 1 + h, h, 0.5))); // spread over the whole day
  assert.equal(all.stretch, null);
});

test('moments of the day: the same limits as the player types, and 100 % in all', () => {
  const slots = Object.fromEntries(D.PARTS.map(([id, a, b]) => [id, [a, b]]));
  assert.deepEqual(slots, P.SLOTS);
  const d = D.compute([s('a', 3, 6, 1), s('a', 3, 12, 1), s('a', 3, 18, 1)]);
  assert.deepEqual(d.parts.map((p) => p.pct).sort(), [0, 33, 33, 34]);
  assert.deepEqual(D.compute([s('a', 3, 5, 1), s('a', 3, 22, 1)]).parts.map((p) => p.pct), [0, 0, 0, 100]);
  assert.deepEqual(D.percents([0, 0]), [0, 0]);
  assert.equal(D.percents([1, 1, 1, 1, 1, 1, 1]).reduce((a, v) => a + v, 0), 100);
});

test('few days: said by the page', () => {
  assert.equal(D.compute([s('a', 3, 21, 1), s('a', 4, 21, 1)]).few, true);
  assert.equal(D.compute([s('a', 3, 21, 1), s('a', 4, 21, 1), s('a', 5, 21, 1)]).few, false);
});

test('nights where the clock changes lose no minute', () => {
  for (const [m, day] of [[9, 25], [2, 29]]) { // October and March 2026
    const start = new Date(2026, m, day, 0, 0).getTime();
    const d = D.compute([{ gameId: 'a', start, end: start + 6 * H }]);
    assert.equal(d.total, 6 * H);
  }
});

test('every sentence of the clock is translated in the four languages, with the same values', () => {
  const app = fs.readFileSync(path.join(__dirname, '../renderer/app.js'), 'utf8');
  const block = app.slice(app.indexOf('/* ---- « Ta journée type »'), app.indexOf('/** The games to choose from'));
  const calls = [...block.matchAll(/(?:moFill|trPart)\(([^)]*)/g)].flatMap((m) => [...m[1].matchAll(/(['"])((?:\\.|(?!\1).)+)\1/g)].map((x) => x[2]));
  const texts = [...new Set([...calls, 'Ta journée type', 'Matin', 'Après-midi', 'Soirée', 'Nuit', 'Tu joues à toute heure de la journée.', 'en moyenne, les jours où tu joues', 'en moyenne, les jours où tu y joues'])].filter((t) => /[a-zé]{3}/i.test(t));
  assert.ok(texts.length >= 14, String(texts.length));
  const slots = (t) => [...t.matchAll(/\{\w+\}/g)].map((x) => x[0]).sort().join();
  for (const f of ['i18n.js', 'i18n-es.js', 'i18n-de.js', 'i18n-ru.js']) {
    const src = fs.readFileSync(path.join(__dirname, '../renderer', f), 'utf8');
    for (const t of texts) {
      const i = Math.max(src.indexOf(`${JSON.stringify(t)}: "`), src.indexOf(`'${t.replace(/'/g, "\\'")}': `));
      assert.ok(i >= 0, `${f}: ${t}`);
      if (slots(t)) assert.equal(slots(src.slice(src.indexOf(': ', i + t.length), src.indexOf('\n', i))), slots(t), `${f}: ${t}`);
    }
  }
});
