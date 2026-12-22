/** « Le temps joué avec tes amis »: who is counted, how long, and what the page says (src/together.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../src/together');

const MIN = 60000;
const H = 60 * MIN;
const T0 = Date.parse('2026-12-10T19:00:00Z');
const CS = { id: 'steam:730', name: 'Counter-Strike 2' };
const RL = { id: 'epic:Sugar', name: 'Rocket League®' };
const friend = (o = {}) => ({ uid: 'lucas', name: 'Lucas', state: 'online', game: CS, sharesPlay: true, since: T0, lastSeen: T0, ...o });
/** Looks every 20 s from `a` to `b` (minutes after T0); `at(t)` gives the friends seen at that moment. */
function run(w, a, b, at, mine = [{ ...CS, start: T0 }], extra = {}) {
  for (let t = T0 + a * MIN; t <= T0 + b * MIN; t += 20000) w.look({ now: t, mine, friends: at(t), ...extra });
}
const fresh = () => new T.Watch({ data: {} });
const minutes = (w) => w.list.map((s) => Math.round((s.end - s.start) / MIN));

test('same game at the same time: one moment, as long as both play', () => {
  const w = fresh();
  run(w, 0, 60, (t) => [friend({ lastSeen: t })]);
  assert.equal(w.list.length, 1);
  assert.deepEqual({ ...w.list[0], end: 0 }, { uid: 'lucas', name: 'Lucas', gameId: 'steam:730', start: T0, end: 0 });
  assert.deepEqual(minutes(w), [60]);
});

test('counted from the moment the second one arrives', () => {
  const w = fresh();
  run(w, 0, 60, (t) => (t < T0 + 25 * MIN ? [friend({ game: null, lastSeen: t })] : [friend({ since: T0 + 25 * MIN, lastSeen: t })]));
  assert.deepEqual(minutes(w), [35]);
  const v = fresh(); // the friend was there first
  run(v, 30, 60, (t) => [friend({ lastSeen: t })], [{ ...CS, start: T0 + 30 * MIN }]);
  assert.deepEqual(minutes(v), [30]);
});

test('another game, no game, offline or a passing minute: nothing', () => {
  for (const o of [{ game: RL }, { game: null }, { state: 'offline' }]) {
    const w = fresh(); run(w, 0, 30, (t) => [friend({ lastSeen: t, ...o })]);
    assert.equal(w.list.length, 0, JSON.stringify(o));
  }
  const w = fresh(); run(w, 0, 0.7, (t) => [friend({ lastSeen: t })]);
  assert.equal(w.list.length, 0);
});

test('nothing is counted for a friend who shares nothing, an unknown choice, or a blocked player', () => {
  for (const o of [{ sharesPlay: false }, { sharesPlay: undefined }]) {
    const w = fresh(); run(w, 0, 30, (t) => [friend({ lastSeen: t, ...o })]);
    assert.equal(w.list.length, 0, JSON.stringify(o));
  }
  const w = fresh(); run(w, 0, 30, (t) => [friend({ lastSeen: t })], undefined, { blocked: (u) => u === 'lucas' });
  assert.equal(w.list.length, 0);
});

test('sharing turned off later: the past leaves the page, and comes back if they turn it on again', () => {
  const store = { data: {} }; const w = new T.Watch(store);
  run(w, 0, 30, (t) => [friend({ lastSeen: t })]);
  w.look({ now: T0 + 31 * MIN, mine: [], friends: [friend({ sharesPlay: false })] });
  assert.equal(T.visible(store.data.sharedPlay, { off: store.data.sharedOff }).length, 0);
  w.look({ now: T0 + 32 * MIN, mine: [], friends: [friend({ sharesPlay: undefined })] }); // not known: nothing changes
  assert.equal(store.data.sharedOff.lucas, true);
  w.look({ now: T0 + 33 * MIN, mine: [], friends: [friend()] });
  assert.equal(T.visible(store.data.sharedPlay, { off: store.data.sharedOff }).length, 1);
  assert.equal(T.visible(store.data.sharedPlay, { blocked: () => true }).length, 0);
});

test('the same game on two platforms is the same game', () => {
  const w = fresh();
  run(w, 0, 10, (t) => [friend({ game: { id: 'steam:252950', name: 'Rocket League' }, lastSeen: t })], [{ ...RL, start: T0 }]);
  assert.equal(w.list[0].gameId, 'epic:Sugar'); // written with my own id
  assert.equal(T.sameGame({ id: '', name: '' }, { id: '', name: '' }), false);
});

test('a friend whose PC stops without a word is counted 90 s more at most', () => {
  const w = fresh();
  run(w, 0, 30, (t) => [friend({ lastSeen: Math.min(t, T0 + 10 * MIN) })]);
  assert.equal(w.list[0].end, T0 + 10 * MIN + T.PROOF_MS);
});

test('a short hole stays one moment, a long one makes two', () => {
  const at = (hole) => (t) => (t > T0 + 20 * MIN && t < T0 + (20 + hole) * MIN ? [friend({ state: 'offline', game: null })] : [friend({ lastSeen: t, since: t < T0 + 20.1 * MIN ? T0 : T0 + (20 + hole) * MIN })]);
  const a = fresh(); run(a, 0, 40, at(2)); assert.deepEqual(minutes(a), [40]);
  const b = fresh(); run(b, 0, 40, at(8)); assert.deepEqual(minutes(b), [20, 12]);
});

test('this PC asleep with the game open: the night is not counted', () => {
  const w = fresh(); const at = (t) => [friend({ lastSeen: t })];
  run(w, 0, 30, at); run(w, 400, 430, at);
  assert.deepEqual(minutes(w), [30, 30]);
});

test('two friends at once: one hour of my time, one hour for each', () => {
  const s = (uid, a, b, gameId = 'a') => ({ uid, name: uid, gameId, start: T0 + a * H, end: T0 + b * H });
  const v = T.view([s('lucas', 0, 2), s('maya', 1, 3), s('lucas', 30, 31, 'b')]);
  assert.equal(v.ms, 4 * H);
  assert.deepEqual(v.friends.map((f) => [f.uid, f.ms / H]), [['lucas', 3], ['maya', 2]]);
  assert.deepEqual(v.games.map((g) => [g.id, g.ms / H, g.friends.map((f) => f.uid)]), [['a', 3, ['lucas', 'maya']], ['b', 1, ['lucas']]]);
  assert.deepEqual([v.best.uid, v.best.gameId, v.best.ms / H], ['lucas', 'a', 2]);
});

test('the most faithful duo is the one with the most days, not the most hours', () => {
  const day = 24 * H; const s = (uid, d, h) => ({ uid, name: uid, gameId: 'a', start: T0 + d * day, end: T0 + d * day + h * H });
  const list = [s('lucas', 0, 5), s('maya', 1, 1), s('maya', 2, 1), s('maya', 3, 1)];
  const v = T.view(list);
  assert.equal(v.friends[0].uid, 'lucas');
  assert.deepEqual([v.duo.uid, v.duo.days], ['maya', 3]);
  assert.equal(T.view([s('lucas', 0, 5)]).duo, null); // one evening is not a habit
});

test('the period, the hidden games and one game', () => {
  const s = (gameId, a, b) => ({ uid: 'lucas', name: 'Lucas', gameId, start: T0 + a * H, end: T0 + b * H });
  const list = [s('a', 0, 2), s('b', 5, 6)];
  assert.equal(T.view(list, { from: T0 + H }).ms, 2 * H);
  assert.equal(T.view(list, { hidden: ['a'] }).ms, H);
  assert.equal(T.view(list, { game: 'a' }).ms, 2 * H);
  assert.equal(T.view(list, { from: T0 + 10 * H }), null);
  assert.equal(T.view([]), null);
});

test('the monthly recap reads the same list', () => {
  const R = require('../src/recap');
  const w = fresh();
  run(w, 0, 90, (t) => [friend({ lastSeen: t })]);
  const f = R.build('2026-12', { now: T0 + 40 * 24 * H, sessions: [{ gameId: CS.id, start: T0, end: T0 + 90 * MIN }], hidden: [], since: T0, nameOf: () => CS.name, genreOf: () => ['fps'], types: {}, dated: () => [], shared: w.list }).friends;
  assert.deepEqual([f.top[0].uid, Math.round(f.ms / MIN)], ['lucas', 90]);
});

test('the sharing choice comes from the server: never chosen = on, a failed read changes nothing', async () => {
  const { Online } = require('../src/online');
  let answer; const o = Object.create(Online.prototype);
  Object.assign(o, { acts: {}, db: async (m, p) => { assert.equal(p, 'privacy/lucas/act'); if (answer instanceof Error) throw answer; return answer; } });
  answer = new Error('offline'); await o.readAct('lucas'); assert.equal(o.acts.lucas, undefined);
  answer = null; await o.readAct('lucas'); assert.equal(o.acts.lucas, true);
  answer = false; await o.readAct('lucas'); assert.equal(o.acts.lucas, false);
  answer = new Error('offline'); await o.readAct('lucas'); assert.equal(o.acts.lucas, false);
});
