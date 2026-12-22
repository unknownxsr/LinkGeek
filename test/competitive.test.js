// Compétitif tests: node --test test   (from the project folder)
const test = require('node:test');
const assert = require('node:assert/strict');
const { Competitive, GAMES, gameKey, cleanDpi, cleanSens, cleanRes } = require('../src/competitive');

const makeStore = (data = {}) => ({ data: { settings: {}, ...data }, saves: 0, save() { this.saves++; } });

test('the six competitive games are recognised in the library', () => {
  assert.deepEqual(GAMES.map((g) => g.key), ['valorant', 'cs2', 'fortnite', 'apex', 'overwatch', 'r6']);
  assert.equal(gameKey({ id: 'steam:730', name: 'Counter-Strike 2' }), 'cs2');
  assert.equal(gameKey({ id: 'steam:730', name: 'anything' }), 'cs2'); // the store id is enough
  assert.equal(gameKey({ id: 'pc:Riot.Valorant', name: 'VALORANT' }), 'valorant');
  assert.equal(gameKey({ id: 'epic:Fortnite', name: 'Fortnite' }), 'fortnite');
  assert.equal(gameKey({ id: 'ea:Apex', name: 'Apex Legends™' }), 'apex');
  assert.equal(gameKey({ id: 'battlenet:prometheus', name: 'Overwatch® 2' }), 'overwatch');
  assert.equal(gameKey({ id: 'battlenet:prometheus', name: 'Overwatch' }), 'overwatch');
  assert.equal(gameKey({ id: 'ubisoft:635', name: "Tom Clancy's Rainbow Six® Siege X" }), 'r6');
  assert.equal(gameKey({ id: 'steam:359550', name: "Tom Clancy's Rainbow Six Siege" }), 'r6');
});

test('look-alikes are not competitive games', () => {
  assert.equal(gameKey({ id: 'steam:1', name: 'Rocket League' }), null);
  assert.equal(gameKey({ id: 'steam:2', name: "Tom Clancy's Rainbow Six Extraction" }), null);
  assert.equal(gameKey({ id: 'steam:3', name: "Tom Clancy's Rainbow Six Siege - Test Server" }), null);
  assert.equal(gameKey({ id: 'steam:4', name: 'Apex Construct' }), null);
  assert.equal(gameKey({ id: 'steam:5', name: 'Counter-Strike: Source' }), null);
  assert.equal(gameKey(null), null);
  assert.equal(gameKey({}), null);
});

test('field cleaning', () => {
  assert.equal(cleanDpi('800'), 800);
  assert.equal(cleanDpi(' 1600 '), 1600);
  assert.equal(cleanDpi(''), null);
  assert.equal(cleanDpi('abc'), undefined);
  assert.equal(cleanDpi(10), undefined);
  assert.equal(cleanDpi(99999), undefined);
  assert.equal(cleanSens('1,25'), 1.25); // French decimal comma
  assert.equal(cleanSens('0.35'), 0.35);
  assert.equal(cleanSens('0'), undefined);
  assert.equal(cleanSens('-2'), undefined);
  assert.equal(cleanSens('abc'), undefined);
  assert.equal(cleanSens(''), null);
  assert.equal(cleanRes('1280 x 960'), '1280x960');
  assert.equal(cleanRes('1920×1080'), '1920x1080');
  assert.equal(cleanRes('1920'), undefined);
  assert.equal(cleanRes('10x10'), undefined);
  assert.equal(cleanRes(''), null);
});

test('the profile is saved field by field and kept on the PC', () => {
  const store = makeStore();
  const c = new Competitive({ store });
  c.set({ dpi: '800' });
  c.set({ game: { key: 'cs2', sens: '1,25' } });
  c.set({ game: { key: 'cs2', res: '1280x960' } });
  c.set({ game: { key: 'valorant', sens: 0.35 } });
  assert.deepEqual(store.data.competitive, { games: { cs2: { sens: 1.25, res: '1280x960' }, valorant: { sens: 0.35 } }, dpi: 800 });
  assert.equal(store.saves, 4);
  // emptying a field removes it; an empty game disappears
  c.set({ game: { key: 'valorant', sens: '' } });
  assert.equal(store.data.competitive.games.valorant, undefined);
  c.set({ dpi: '' });
  assert.equal('dpi' in store.data.competitive, false);
});

test('a wrong value is refused and nothing is saved', () => {
  const store = makeStore();
  const c = new Competitive({ store });
  c.set({ dpi: 800 });
  assert.throws(() => c.set({ dpi: 'abc' }), /DPI/);
  assert.throws(() => c.set({ game: { key: 'nope', sens: 1 } }), /Jeu inconnu/);
  assert.throws(() => c.set({ game: { key: 'cs2', sens: 'abc' } }), /sensibilité/);
  assert.throws(() => c.set({ game: { key: 'cs2', res: '1920' } }), /résolution/);
  assert.equal(store.data.competitive.dpi, 800);
  assert.deepEqual(store.data.competitive.games, {});
  assert.equal(store.saves, 1);
});

test('state: games, library links and the four summaries', () => {
  const store = makeStore();
  const c = new Competitive({ store });
  c.set({ dpi: 800 });
  c.set({ game: { key: 'cs2', sens: 1.2 } });
  const lib = [
    { id: 'steam:730', name: 'Counter-Strike 2', cover: 'cs.jpg', playtimeSec: 100 },
    { id: 'epic:Fortnite', name: 'Fortnite', playtimeSec: 0 },
    { id: 'xbox:Fortnite', name: 'Fortnite', cover: 'fn.jpg', playtimeSec: 50 }, // the copy that is played wins
    { id: 'steam:1', name: 'Hades' },
  ];
  const st = c.state(lib);
  assert.equal(st.dpi, 800);
  assert.equal(st.games.length, 6);
  const by = Object.fromEntries(st.games.map((g) => [g.key, g]));
  assert.equal(by.cs2.gameId, 'steam:730');
  assert.equal(by.cs2.sens, 1.2);
  assert.equal(by.fortnite.gameId, 'xbox:Fortnite');
  assert.equal(by.valorant.gameId, null);
  assert.deepEqual(st.byGame, { 'steam:730': 'cs2', 'epic:Fortnite': 'fortnite', 'xbox:Fortnite': 'fortnite' });
  assert.deepEqual(st.tools, { mouse: { realDpi: null, polling: null }, crosshair: { count: 0 }, pc: { issues: null }, warmup: { pct: 0 } });
  // the tools' own data (written by the next steps) feeds the cards
  Object.assign(store.data.competitive, { mouse: { realDpi: 812, polling: 1000 }, crosshairs: ['a', 'b', 'c'].map((n) => ({ id: 'xhtest' + n, name: n, game: 'cs2', v: {} })), pc: { issues: 2 }, warmup: { day: require('../src/lgtime').dayKey(), runs: ['cibles', 'suivi', 'stop', 'stop', 'stop'] } });
  assert.deepEqual(c.state([]).tools, { mouse: { realDpi: 812, polling: 1000 }, crosshair: { count: 3 }, pc: { issues: 2 }, warmup: { pct: 100 } });
});

test('a damaged file does not break the page', () => {
  const c = new Competitive({ store: makeStore({ competitive: 'oops' }) });
  assert.equal(c.state(undefined).dpi, null);
  const c2 = new Competitive({ store: makeStore({ competitive: { games: null, dpi: 'x' } }) });
  assert.equal(c2.state([]).dpi, null);
});

test('Labo souris: measurements are checked before they are kept', () => {
  const store = makeStore();
  const c = new Competitive({ store });
  c.saveMouse({ polling: { hz: 1001, nominal: 1000, stability: 97 } });
  c.saveMouse({ realDpi: 810 });
  c.saveMouse({ screenHz: 144 });
  const m = c.state([]).mouse;
  assert.equal(m.polling, 1000);
  assert.equal(m.stability, 97);
  assert.equal(m.realDpi, 810);
  assert.equal(m.screenHz, 144);
  assert.equal(c.state([]).tools.mouse.realDpi, 810);
  for (const bad of [{ realDpi: -5 }, { realDpi: 'abc' }, { screenHz: 99999 }, { polling: { hz: 0 } }, {}, null]) {
    assert.throws(() => c.saveMouse(bad), 'refused: ' + JSON.stringify(bad));
  }
  assert.equal(c.state([]).mouse.realDpi, 810, 'a refused value changes nothing');
});

test('Labo souris: reaction test keeps a history and only records real improvements', async () => {
  const store = makeStore();
  const c = new Competitive({ store }); // signed out: nothing is published
  const first = await c.addReaction([250, 231, 262, 244, 238]);
  assert.deepEqual([first.avg, first.best, first.record, first.published], [245, 231, true, false]);
  const second = await c.addReaction([300, 290, 310, 305, 295]);
  assert.equal(second.record, false);
  const r = c.state([]).mouse.reaction;
  assert.deepEqual([r.bestAvg, r.best, r.count], [245, 231, 2]);
  assert.deepEqual(r.history.map((h) => h.avg), [245, 300]);
  await assert.rejects(() => c.addReaction([250, 240]), 'five trials are needed');
  await assert.rejects(() => c.addReaction([250, 240, 30, 260, 255]), 'a 30 ms click is a guess');
  await assert.rejects(() => c.addReaction('nope'));
  assert.equal(c.state([]).mouse.reaction.count, 2);
  for (let i = 0; i < 60; i++) await c.addReaction([260, 250, 270, 255, 265]);
  assert.equal(store.data.competitive.mouse.reaction.history.length, 50, 'the history is capped');
  const board = await c.reactionBoard();
  assert.equal(board.online, false);
});
