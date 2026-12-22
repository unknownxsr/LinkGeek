// « Récap du mois » (src/recap.js): node --test test   (from the project folder)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = require('../src/recap');
const P = require('../src/playertype');

const H = 3600000;
const DAY = 24 * H;
const at = (iso) => Date.parse(iso);
const s = (gameId, iso, hours) => ({ gameId, start: at(iso), end: at(iso) + hours * H });
const NOW = at('2026-12-21T12:00:00Z');
const ctx = (o = {}) => ({ now: NOW, sessions: [], hidden: [], since: at('2026-01-01T00:00:00Z'), nameOf: (id) => `Jeu ${id}`, genreOf: () => ['fps'], types: {}, dated: () => [], shared: [], ...o });
const NOV = [s('a', '2026-11-03T19:00:00Z', 3), s('b', '2026-11-10T19:00:00Z', 2), s('a', '2026-11-20T19:00:00Z', 4)];

test('a month goes from the 1st at 1:00 to the next 1st at 1:00, Paris time, winter and summer', () => {
  const iso = (key) => Object.values(R.bounds(key)).map((t) => new Date(t).toISOString());
  assert.deepEqual(iso('2026-12'), ['2026-12-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z']);
  assert.deepEqual(iso('2026-07'), ['2026-06-30T23:00:00.000Z', '2026-07-31T23:00:00.000Z']);
  assert.deepEqual(iso('2026-03'), ['2026-03-01T00:00:00.000Z', '2026-03-31T23:00:00.000Z']); // summer time starts in between
  assert.deepEqual([R.addMonths('2026-12', 1), R.addMonths('2026-01', -1), R.addMonths('2026-03', -14)], ['2027-01', '2025-12', '2025-01']);
});

test('ready on the 1st at 1:00 (Paris time), not one second before', () => {
  const sessions = [...NOV, s('a', '2026-12-05T19:00:00Z', 5)];
  const { r } = R.ensure(null, ctx({ sessions }));
  assert.deepEqual(Object.keys(r.months), ['2026-11']);
  const before = R.ensure(r, ctx({ sessions, now: at('2026-12-31T23:59:59Z') })); // 0:59:59 in Paris
  assert.equal(before.changed, false);
  const after = R.ensure(r, ctx({ sessions, now: at('2027-01-01T00:00:00Z') }));
  assert.equal(after.fresh.key, '2026-12');
  assert.equal(after.fresh.total, 5 * H);
  assert.equal(R.ensure(after.r, ctx({ sessions, now: at('2027-01-01T00:01:00Z') })).fresh, null); // announced once
});

test('Linkgeek closed on the 1st: made and announced at the next start, even months later', () => {
  const sessions = [...NOV, s('a', '2026-12-05T19:00:00Z', 5), s('b', '2027-01-08T19:00:00Z', 6)];
  const { r } = R.ensure(null, ctx({ sessions: sessions.slice(0, 3) }));
  const late = R.ensure(r, ctx({ sessions, now: at('2027-02-17T12:00:00Z') }));
  assert.deepEqual(Object.keys(late.r.months), ['2026-11', '2026-12', '2027-01']);
  assert.equal(late.fresh.key, '2027-01'); // only the last one is announced
});

test('first start with this feature: the past months fill the archive, last month is announced only if it has just ended', () => {
  const sessions = [s('a', '2026-08-03T19:00:00Z', 3), ...NOV];
  const late = R.ensure(null, ctx({ sessions }));
  assert.deepEqual(Object.keys(late.r.months), ['2026-08', '2026-11']); // nothing in September and October
  assert.equal(late.fresh, null);
  assert.equal(R.ensure(null, ctx({ sessions, now: at('2026-12-03T12:00:00Z') })).fresh.key, '2026-11');
  assert.deepEqual(R.ensure(null, ctx()).r, { done: '2026-12', months: {} });
});

test('less than one hour in the month: no recap, no notification', () => {
  const sessions = [s('a', '2026-12-05T19:00:00Z', 0.9)];
  const { r } = R.ensure(null, ctx({ sessions }));
  const x = R.ensure(r, ctx({ sessions, now: at('2027-01-01T08:00:00Z') }));
  assert.equal(x.fresh, null);
  assert.deepEqual(x.r, { done: '2027-01', months: {} });
});

test('a game played across the 1st is shared between the two months, and its last night stays in the old one', () => {
  const sessions = [s('a', '2026-11-30T22:00:00Z', 4)]; // 23:00 → 3:00 in Paris
  const nov = R.build('2026-11', ctx({ sessions }));
  assert.equal(nov.total, 2 * H);
  assert.deepEqual([nov.days, nov.best], [1, { day: '2026-11-30', ms: 2 * H }]);
  assert.equal(R.build('2026-12', ctx({ sessions })).total, 2 * H);
});

test('total, games, longest session, best day', () => {
  const r = R.build('2026-11', ctx({ sessions: NOV }));
  assert.deepEqual([r.total, r.sessions, r.days, r.count], [9 * H, 3, 3, 2]);
  assert.deepEqual(r.games, [{ id: 'a', name: 'Jeu a', ms: 7 * H }, { id: 'b', name: 'Jeu b', ms: 2 * H }]);
  assert.deepEqual(r.longest, { game: 'a', name: 'Jeu a', ms: 4 * H, at: NOV[2].start });
  assert.equal(r.best.day, '2026-11-20');
});

test('compared with the month before only if Linkgeek was there for the whole of it', () => {
  const sessions = [s('a', '2026-10-05T17:00:00Z', 5), ...NOV];
  assert.deepEqual(R.build('2026-11', ctx({ sessions })).prev, { key: '2026-10', total: 5 * H, sessions: 1, days: 1 });
  assert.equal(R.build('2026-11', ctx({ sessions, since: at('2026-10-04T10:00:00Z') })).prev, null);
  assert.equal(R.build('2026-11', ctx({ sessions, since: Infinity })).prev, null);
  assert.equal(R.build('2026-11', ctx({ sessions: NOV })).prev.total, 0); // there, but nothing played
  // arrived in the middle of the month: said on the first slide
  assert.equal(R.build('2026-11', ctx({ sessions: NOV, since: NOV[0].start })).since, NOV[0].start);
  assert.equal(R.build('2026-11', ctx({ sessions: NOV })).since, null);
});

test('player type: the same as the one shown the month after, or none with less than 5 h', () => {
  const r = R.build('2026-11', ctx({ sessions: NOV }));
  const f = P.facts(NOV, () => ['fps'], r.from, r.to);
  assert.equal(r.type.id, P.pick(f).id);
  const shown = { '2026-12': { type: 'nuit', basis: 'month', facts: f } };
  assert.equal(R.build('2026-11', ctx({ sessions: NOV, types: shown })).type.id, 'nuit');
  assert.equal(R.build('2026-11', ctx({ sessions: NOV, types: { '2026-12': { ...shown['2026-12'], basis: 'all' } } })).type.id, r.type.id);
  assert.equal(R.build('2026-11', ctx({ sessions: NOV.slice(0, 1) })).type, null);
});

test('highlight: the strongest milestone of the month, never one without a date', () => {
  const t = NOV[2].start;
  const dated = [{ k: 'level', n: 10, at: t }, { k: 'hours', game: 'a', name: 'A', h: 100, at: t }, { k: 'hours', game: 'a', name: 'A', h: 1000, at: null }, { k: 'hours', game: 'b', name: 'B', h: 500, at: t + 30 * DAY }];
  assert.equal(R.build('2026-11', ctx({ sessions: NOV, dated: () => dated })).moment.h, 100);
  assert.equal(R.build('2026-11', ctx({ sessions: NOV, dated: () => [{ k: 'first', game: 'a', name: 'A', real: false, at: t }] })).moment, null);
});

test('time with friends: cut to the month, two friends at once count once', () => {
  assert.equal(R.build('2026-11', ctx({ sessions: NOV })).friends, null);
  const play = (uid, iso, hours, gameId = 'a') => ({ uid, name: uid.toUpperCase(), ...s(gameId, iso, hours) });
  const shared = [play('lucas', '2026-11-20T19:00:00Z', 3), play('maya', '2026-11-20T20:00:00Z', 2), play('lucas', '2026-11-10T19:00:00Z', 1, 'b'), play('lucas', '2026-12-02T19:00:00Z', 9)];
  const f = R.build('2026-11', ctx({ sessions: NOV, shared })).friends;
  assert.deepEqual([f.ms, f.count], [4 * H, 2]);
  assert.deepEqual(f.top.map((x) => [x.name, x.ms, x.gameName]), [['LUCAS', 4 * H, 'Jeu a'], ['MAYA', 2 * H, 'Jeu a']]);
});

test('hiding a game removes it from the archive, showing it again puts it back', () => {
  const dated = () => [{ k: 'hours', game: 'a', name: 'A', h: 100, at: NOV[0].start }];
  const { r } = R.ensure(null, ctx({ sessions: NOV, dated }));
  const hid = R.ensure(r, ctx({ sessions: NOV, dated: () => [], hidden: ['a'] }));
  assert.equal(hid.changed, true);
  assert.ok(!JSON.stringify([hid.r.months['2026-11'].games, hid.r.months['2026-11'].moment, hid.r.months['2026-11'].longest]).includes('"a"'));
  assert.equal(hid.r.months['2026-11'].total, 2 * H);
  assert.equal(R.ensure(hid.r, ctx({ sessions: NOV, hidden: ['a'] })).changed, false);
  assert.equal(R.ensure(hid.r, ctx({ sessions: NOV, dated })).r.months['2026-11'].total, 9 * H);
  // another hidden game, never played that month: nothing to do
  assert.equal(R.ensure(r, ctx({ sessions: NOV, hidden: ['z'] })).changed, false);
});

test('a removed game keeps its name in the archive', () => {
  const { r } = R.ensure(null, ctx({ sessions: NOV }));
  const gone = R.ensure(r, ctx({ sessions: NOV, nameOf: (id) => (id === 'a' ? undefined : `Jeu ${id}`), hidden: ['b'] }));
  assert.equal(gone.r.months['2026-11'].games[0].name, 'Jeu a');
});

test('PC clock ahead for a while: the false months go away and the real ones still come', () => {
  const sessions = [...NOV, s('a', '2026-12-05T19:00:00Z', 5)];
  let back;
  for (const now of ['2027-06-15T12:00:00Z', '2030-01-15T12:00:00Z']) {
    back = R.ensure(R.ensure(null, ctx({ sessions, now: at(now) })).r, ctx({ sessions }));
    assert.deepEqual(Object.keys(back.r.months), ['2026-11']);
    assert.equal(back.fresh, null);
  }
  assert.equal(R.ensure(back.r, ctx({ sessions, now: at('2027-01-01T10:00:00Z') })).fresh.key, '2026-12');
});

test('two years are kept; the page gets the newest first and the month under way', () => {
  const sessions = Array.from({ length: 40 }, (_, i) => s('a', `${R.addMonths('2026-12', -i)}-02T19:00:00Z`, 2));
  const { r } = R.ensure(null, ctx({ sessions }));
  assert.equal(Object.keys(r.months).length, R.KEEP);
  const v = R.view(r, ctx({ sessions }));
  assert.deepEqual([v.list[0].key, v.now.key, v.now.ms, v.now.ready], ['2026-11', '2026-12', 2 * H, at('2027-01-01T00:00:00Z')]);
});

test('every sentence of the recap is translated in the four languages, with the same values', () => {
  const app = fs.readFileSync(path.join(__dirname, '../renderer/app.js'), 'utf8');
  const block = app.slice(app.indexOf('const RECAP_SEEN'), app.indexOf('/* ---- Statistics: one period'));
  const texts = [...new Set([...block.matchAll(/(?:moFill|trPart|\btr)\(([^)]*)/g)].flatMap((m) => [...m[1].matchAll(/(['"])((?:\\.|(?!\1).)+)\1/g)].map((x) => x[2].replace(/\\u2019/g, '’').replace(/\\'/g, "'"))))].filter((t) => /[a-zé]{3}/i.test(t));
  assert.ok(texts.length >= 14, String(texts.length));
  const slots = (t) => [...t.matchAll(/\{\w+\}/g)].map((x) => x[0]).sort().join();
  for (const f of ['i18n.js', 'i18n-es.js', 'i18n-de.js', 'i18n-ru.js']) {
    const src = fs.readFileSync(path.join(__dirname, '../renderer', f), 'utf8');
    for (const t of texts) {
      const at1 = Math.max(src.indexOf(`${JSON.stringify(t)}: "`), src.indexOf(`'${t.replace(/'/g, "\\'")}': `));
      assert.ok(at1 >= 0, `${f}: ${t}`);
      if (slots(t)) assert.equal(slots(src.slice(src.indexOf(': ', at1 + t.length), src.indexOf('\n', at1))), slots(t), `${f}: ${t}`);
    }
  }
});
