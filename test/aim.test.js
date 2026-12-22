// Échauffement tests: node --test test   (from the project folder)
const test = require('node:test');
const assert = require('node:assert/strict');
const AIM = require('../src/aim');
const SENS = require('../src/sens');
const { Competitive } = require('../src/competitive');

const makeStore = (data = {}) => ({ data: { settings: {}, ...data }, saves: 0, save() { this.saves++; } });

test('three exercises of 30 to 60 seconds', () => {
  assert.deepEqual(AIM.EX_IDS, ['cibles', 'suivi', 'stop']);
  for (const ex of AIM.EX_IDS) { const E = AIM.EXERCISES[ex]; assert.ok(E.dur >= 30 && E.dur <= 60, ex); assert.ok(E.ref < E.cap, ex); }
});

test('Cibles: score from hits and accuracy, impossible runs refused', () => {
  assert.deepEqual(AIM.result('cibles', { hits: 60, shots: 75, gaps: [400, 500, 600] }), { ex: 'cibles', score: 4800, acc: 80, rt: 500, hits: 60 });
  assert.equal(AIM.result('cibles', { hits: 0, shots: 0 }).score, 0);
  assert.equal(AIM.result('cibles', { hits: 10, shots: 9 }), null);     // more hits than shots
  assert.equal(AIM.result('cibles', { hits: 181, shots: 181 }), null);  // more than 6 hits a second
  assert.equal(AIM.result('cibles', { hits: 1.5, shots: 3 }), null);
  assert.equal(AIM.result('cibles', null), null);
  assert.ok(AIM.result('cibles', { hits: 180, shots: 180 }).score <= AIM.EXERCISES.cibles.cap);
});

test('Suivi: share of the time on the target', () => {
  assert.deepEqual(AIM.result('suivi', { on: 21000, total: 30000 }), { ex: 'suivi', score: 7000, acc: 70, rt: null, hits: 0 });
  assert.equal(AIM.result('suivi', { on: 31000, total: 30000 }), null);
  assert.equal(AIM.result('suivi', { on: 1000, total: 5000 }), null);   // the exercise did not last its time
  assert.equal(AIM.result('suivi', { on: 30000, total: 30000 }).score, 10000);
});

test('Stop: reaction times, nothing faster than a human', () => {
  const r = AIM.result('stop', { times: [300, 400, 500], shown: 4 });
  assert.deepEqual(r, { ex: 'stop', score: 85 + 75 + 65, acc: 75, rt: 400, hits: 3 });
  assert.equal(AIM.stopPoints(150), 100); assert.equal(AIM.stopPoints(1500), 10);
  assert.equal(AIM.result('stop', { times: [120], shown: 1 }), null);            // 120 ms: not a reaction
  assert.equal(AIM.result('stop', { times: [300, 300], shown: 1 }), null);       // more hits than targets
  assert.equal(AIM.result('stop', { times: [], shown: 200 }), null);             // more targets than the time allows
  const best = AIM.result('stop', { times: Array(66).fill(150), shown: 66 });
  assert.ok(best.score <= AIM.EXERCISES.stop.cap);
  assert.equal(AIM.result('nope', {}), null);
});

test('the daily gauge', () => {
  assert.equal(AIM.gauge([]), 0);
  assert.equal(AIM.gauge(['cibles']), 30);
  assert.equal(AIM.gauge(['cibles', 'cibles']), 40);
  assert.equal(AIM.gauge(['cibles', 'suivi']), 60);
  assert.equal(AIM.gauge(['cibles', 'suivi', 'stop']), 100);                // the three exercises once = warmed up
  assert.equal(AIM.gauge(['cibles', 'suivi', 'stop', 'stop']), 100);
  assert.equal(AIM.gauge(Array(30).fill('suivi')), 100);                 // never above 100
  assert.equal(AIM.gauge(['x', null, 'cibles']), 30);                    // unknown ids do not count
  assert.equal(AIM.gauge(null), 0);
});

test('aim ranks: own names, one rating from the three exercises', () => {
  assert.equal(AIM.RANKS.length, 8);
  assert.equal(AIM.rank(0).name, 'Recrue'); assert.equal(AIM.rank(100).index, 7); assert.equal(AIM.rank(100).next, null);
  assert.equal(AIM.rank(14).index, 0); assert.equal(AIM.rank(15).index, 1); assert.equal(AIM.rank(15).next, 30);
  assert.equal(AIM.rating({}), 0);
  assert.equal(AIM.rating({ cibles: 8500 }), 33);                        // one exercise at its reference = a third
  assert.equal(AIM.points('suivi', 3000), 0); assert.equal(AIM.points('suivi', 6000), 50); assert.equal(AIM.points('stop', 500), 0);
  assert.equal(AIM.rating({ cibles: 99999, suivi: 99999, stop: 99999 }), 100);
  for (let i = 0; i < 8; i++) assert.match(AIM.insignia(i), /^<svg class="aim-ins r\d"/);
  const names = AIM.RANKS.map((r) => r.name.toLowerCase()).join(' ');
  for (const taken of ['fer', 'bronze', 'argent', 'or ', 'platine', 'diamant', 'radiant', 'immortel', 'global', 'champion', 'prédateur', 'master']) assert.ok(!names.includes(taken), taken);
});

test('sensitivity and field of view come from the profile', () => {
  assert.deepEqual(AIM.degPerCount(SENS, 'cs2', 2), { deg: 0.044, fromProfile: true });
  assert.ok(Math.abs(AIM.degPerCount(SENS, 'valorant', 0.4).deg - 0.028) < 1e-9);
  assert.deepEqual(AIM.degPerCount(SENS, 'cs2', null), { deg: AIM.DEG_DEFAULT, fromProfile: false });
  assert.ok(Math.abs(AIM.vfov('valorant') - 70.53) < 0.05);
  assert.ok(Math.abs(AIM.vfov('cs2') - 73.74) < 0.05);
  assert.ok(Math.abs(AIM.vfov('r6') - 60) < 0.05);
  assert.equal(AIM.vfov('unknown'), AIM.vfov('valorant'));
});

test('a run is kept only when the exercise really lasted its time', async () => {
  let t = Date.parse('2026-12-20T15:00:00Z'); const events = [];
  const c = new Competitive({ store: makeStore(), now: () => t, onRun: (e) => events.push(e) });
  await assert.rejects(c.aimFinish('cibles', { hits: 50, shots: 60 }), /non terminé/);   // never started
  c.aimStart('cibles'); t += 5000;
  await assert.rejects(c.aimFinish('cibles', { hits: 50, shots: 60 }), /non terminé/);   // 5 s instead of 30
  c.aimStart('cibles'); t += 30000;
  await assert.rejects(c.aimFinish('suivi', { on: 1, total: 30000 }), /non terminé/);    // another exercise than the one started
  c.aimStart('cibles'); t += 30000;
  await assert.rejects(c.aimFinish('cibles', { hits: 500, shots: 500 }), /invalide/);
  assert.throws(() => c.aimStart('nope'), /inconnu/);
  c.aimStart('cibles'); t += 30500;
  const r = await c.aimFinish('cibles', { hits: 50, shots: 62, gaps: [550] });
  assert.equal(r.score, 4032); assert.equal(r.record, true); assert.equal(r.pct, 30); assert.equal(r.published, false);
  await assert.rejects(c.aimFinish('cibles', { hits: 50, shots: 62 }), /non terminé/);   // the same run cannot be sent twice
  assert.deepEqual(events, [{ ex: 'cibles', warmed: false }]);
});

test('gauge, best scores and rank over a day, then a new day', async () => {
  let t = Date.parse('2026-12-20T15:00:00Z'); const events = [];
  const store = makeStore(); const c = new Competitive({ store, now: () => t, onRun: (e) => events.push(e) });
  const run = async (ex, raw) => { c.aimStart(ex); t += AIM.EXERCISES[ex].dur * 1000 + 200; return c.aimFinish(ex, raw); };
  await run('cibles', { hits: 30, shots: 60 });                                  // 1500
  const worse = await run('cibles', { hits: 20, shots: 60 });
  assert.equal(worse.record, false); assert.equal(worse.pct, 40);
  assert.equal((await run('suivi', { on: 15000, total: 30200 })).pct, 70);
  let r = await run('stop', { times: [400, 450, 500], shown: 5 });
  assert.equal(r.pct, 100);
  assert.deepEqual(events.map((e) => e.warmed), [false, false, false, true]);    // « échauffé » announced once
  r = await run('stop', { times: [400], shown: 5 });
  assert.equal(r.pct, 100); assert.equal(events[4].warmed, false);
  let s = c.state([]);
  assert.equal(s.tools.warmup.pct, 100); assert.equal(s.warmup.runsToday, 5); assert.deepEqual(s.warmup.doneToday.sort(), ['cibles', 'stop', 'suivi']);
  assert.equal(s.warmup.best.cibles.score, 1500); assert.equal(s.warmup.total, 5); assert.equal(s.warmup.history.length, 5);
  assert.equal(s.warmup.rank.name, AIM.rank(AIM.rating({ cibles: 1500, suivi: 4967, stop: 210 })).name);
  // rank up when a much better score comes
  r = await run('cibles', { hits: 120, shots: 125 });
  assert.equal(r.record, true); assert.equal(r.rankUp, true); assert.ok(r.rank.index > s.warmup.rank.index);
  // next Linkgeek day: the gauge starts again, the best scores stay
  t += 26 * 3600 * 1000;
  s = c.state([]);
  assert.equal(s.tools.warmup.pct, 0); assert.equal(s.warmup.runsToday, 0); assert.equal(s.warmup.best.cibles.score, 11520);
  assert.equal((await run('suivi', { on: 100, total: 30000 })).pct, 30);
});

test('friends ranking per exercise: only plausible scores, best first', async () => {
  const puts = [];
  const online = { session: { uid: 'me' }, now: () => 1, snapshot: { friends: [{ uid: 'a', name: 'Ana' }, { uid: 'b', name: 'Bob' }, { uid: 'c', name: 'Cheat' }, { uid: 'd', name: 'Blocked' }] },
    async db(method, path, body) {
      if (method === 'PUT') { puts.push([path, body]); return null; }
      return { 'aim/a/ex/cibles': { score: 5200, acc: 88 }, 'aim/b/ex/cibles': { score: 900, acc: 60 }, 'aim/c/ex/cibles': { score: 999999, acc: 100 }, 'aim/d/ex/cibles': { score: 7000, acc: 90 } }[path] || null;
    } };
  let t = Date.parse('2026-12-20T15:00:00Z');
  const c = new Competitive({ store: makeStore(), online, isBlocked: (u) => u === 'd', now: () => t });
  c.aimStart('cibles'); t += 31000;
  const r = await c.aimFinish('cibles', { hits: 50, shots: 62 });
  assert.equal(r.published, true);
  assert.deepEqual(puts, [['aim/me/ex/cibles', { score: 4032, acc: 81, at: 1 }]]);
  c.aimStart('cibles'); t += 31000; await c.aimFinish('cibles', { hits: 10, shots: 62 });
  assert.equal(puts.length, 1);                                                   // a worse run is not sent again
  const b = await c.aimBoard('cibles', true);
  assert.deepEqual(b.rows.map((x) => [x.name || 'me', x.score]), [['Ana', 5200], ['me', 4032], ['Bob', 900]]);
  assert.deepEqual((await c.aimBoard('nope')).rows, []);
  assert.deepEqual(c.deletePaths(), ['aim/me']);
});

test('aim challenges: fixed XP per day and week, more exercises never give more', async () => {
  const { Challenges } = require('../src/challenges');
  const store = makeStore(); const done = [];
  const ch = new Challenges({ store, getGames: () => [], getRunning: () => new Map(), getFriends: () => null, getAim: () => true, onComplete: (r) => done.push(...r.completed) });
  ch.ready = true;
  assert.equal(ch.context().aim, true);
  const per = ch.periods();
  ch.data.current.day = { key: per.dKey, ids: ['warm', 'aim3', 'play30'] };
  ch.data.current.week = { key: per.wKey, ids: ['warm3', 'play5h', 'games4'] };
  const val = (k) => { const s = ch.state(); return [...s.daily.items, ...s.weekly.items].find((i) => i.key === k).value; };
  ch.note('aim', { ex: 'cibles' }); ch.note('aim', { ex: 'suivi' }); clearTimeout(ch.timer);
  assert.equal(val('aim3'), 2); assert.equal(val('warm'), 0); assert.equal(ch.check(), null);
  ch.note('aim', { ex: 'stop' }); ch.note('warm'); clearTimeout(ch.timer);
  assert.equal(val('warm3'), 1);
  ch.check();
  assert.deepEqual(done.map((c) => [c.title, c.xp, c.kind]), [['Termine ton échauffement du jour', 60, 'daily'], ['Fais 3 exercices de visée', 50, 'daily']]);
  const xp = ch.data.xp;
  for (let i = 0; i < 40; i++) ch.note('aim', { ex: 'cibles' });
  ch.note('warm'); clearTimeout(ch.timer);
  assert.equal(ch.check(), null);                 // nothing more to earn today: no XP loop
  assert.equal(ch.data.xp, xp); assert.equal(done.length, 2);
  // players without a competitive game who never used the trainer are not offered aim challenges
  const other = new Challenges({ store: makeStore(), getGames: () => [], getRunning: () => new Map(), getFriends: () => null, onComplete() {} });
  assert.equal(other.context().aim, false);
});
