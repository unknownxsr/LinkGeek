// Game tracking (src/tracker.js): node --test test   (from the project folder)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../src/store');
const { Tracker, parseProcesses } = require('../src/tracker');

const T0 = Date.UTC(2026, 11, 20, 20);
const S = 1000;
const GAMES = [{ id: 'a', installDir: 'C:\\Jeux\\A' }, { id: 'b', installDir: 'C:\\Jeux\\B' }, { id: 'rbx', installDir: 'C:\\Local\\Roblox\\Versions' }];
const EXE = { a: 'C:\\Jeux\\A\\a.exe', b: 'C:\\Jeux\\B\\b.exe' };

/** Linkgeek on a temporary folder, with a clock and a list of running games that the test moves by hand. */
function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lg-tracker-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const w = { on: [], app: null };
  w.open = () => { const store = new Store(dir); w.app = { store, tracker: new Tracker(store, () => GAMES, () => {}, async () => w.on.map((id) => (typeof id === 'string' ? { path: EXE[id], window: true } : id))) }; };
  /** Plays for `sec` seconds: one tick every 20 s, written to the disk like in the app. */
  w.play = async (sec) => { for (let i = 0; i < sec; i += 20) { t.mock.timers.tick(20 * S); await w.app.tracker.tick(); w.app.store.flush(); } };
  w.wait = (sec) => t.mock.timers.tick(sec * S);
  w.sessions = () => w.app.store.data.sessions.map((s) => [s.gameId, (s.start - T0) / S, (s.end - T0) / S]);
  w.open();
  return w;
}

test('Linkgeek stopped without warning: the game being played is kept at the next start', async (t) => {
  const w = setup(t);
  w.on = ['a'];
  await w.play(600); // seen from 20 s to 600 s, then the power goes out: neither stop() nor finish()
  w.wait(3600);
  w.on = [];
  w.open();
  assert.deepEqual(w.sessions(), [['a', 20, 600]]); // up to the last time the game was seen, not up to now
  assert.equal(w.app.store.data.tracked.a.seconds, 580); // sessions and total agree
});

test('kept once only, even if Linkgeek stops again right after', async (t) => {
  const w = setup(t);
  w.on = ['a', 'b'];
  await w.play(300);
  w.open(); // stopped again before anything was written: the file still has the open sessions
  w.open();
  w.app.store.flush();
  w.open();
  assert.deepEqual(w.sessions(), [['a', 20, 300], ['b', 20, 300]]);
});

test('the game still runs when Linkgeek comes back: a second session, without counting the gap', async (t) => {
  const w = setup(t);
  w.on = ['a'];
  await w.play(300);
  w.wait(120);
  w.open();
  await w.play(200); // from 420 s: seen again at 440 s
  w.on = [];
  await w.play(20);
  assert.deepEqual(w.sessions().map(([id, a]) => [id, a]), [['a', 20], ['a', 440]]);
  assert.equal(w.sessions()[0][2], 300);
});

test('normal end and normal quit: one session, nothing left open', async (t) => {
  const w = setup(t);
  w.on = ['a'];
  await w.play(200);
  w.on = [];
  await w.play(20);
  w.open();
  assert.equal(w.sessions().length, 1);
  w.on = ['b'];
  await w.play(200);
  w.app.tracker.stop(); // Linkgeek closed by the player during a game
  w.open();
  assert.deepEqual(w.sessions().map((s) => s[0]), ['a', 'b']);
  assert.deepEqual(w.app.store.data.openSessions, {});
});

test('under 30 s, or a damaged file: no session is invented', async (t) => {
  const w = setup(t);
  w.on = ['a'];
  await w.play(40); // seen at 20 s and 40 s
  w.open();
  assert.deepEqual(w.sessions(), []);
  w.app.store.data.openSessions = { a: { start: 'x', lastTick: null }, b: null, c: { start: T0 + 9e9, lastTick: T0 + 9.1e9 } };
  w.app.store.flush();
  w.open();
  assert.deepEqual(w.sessions(), []);
  w.app.store.data.openSessions = 'x';
  w.app.store.flush();
  w.open();
  assert.deepEqual(w.app.store.data.openSessions, {});
});

// Roblox starts itself after an update (--launch-to-tray) and stays there after the player closes it
const roblox = (window, version = 'version-1') => ({ path: 'C:\\Local\\Roblox\\Versions\\' + version + '\\RobloxPlayerBeta.exe', window });
const robloxCrash = { path: 'C:\\Local\\Roblox\\Versions\\version-1\\RobloxCrashHandler.exe', window: false };

test('Roblox hidden in the tray is not a game being played', async (t) => {
  const w = setup(t);
  w.on = [roblox(false), robloxCrash];
  await w.play(600);
  assert.deepEqual(w.app.tracker.runningIds(), []);
  assert.deepEqual(w.sessions(), []);
  assert.equal(w.app.store.data.tracked.rbx, undefined);
});

test('Roblox played, then left in the tray: only the time with a window counts', async (t) => {
  const w = setup(t);
  w.on = [roblox(true), robloxCrash];
  await w.play(600);
  w.on = [roblox(false), robloxCrash];
  await w.play(3600);
  assert.deepEqual(w.sessions(), [['rbx', 20, 620]]);
  assert.equal(w.app.store.data.tracked.rbx.seconds, 580);
  w.on = [roblox(true, 'version-2')]; // opened again after an update: another folder
  await w.play(200);
  assert.deepEqual(w.app.tracker.runningIds(), ['rbx']);
});

test('another game without a window of its own still counts (Store games have none)', async (t) => {
  const w = setup(t);
  w.on = [{ path: EXE.a, window: false }];
  await w.play(200);
  assert.deepEqual(w.app.tracker.runningIds(), ['a']);
});

test('the list given by Windows is read line by line', () => {
  assert.deepEqual(parseProcesses('1|C:\\Jeux\\A\\a.exe\r\n0|C:\\b|c.exe\r\n\r\nxx\r\n'), [{ window: true, path: 'C:\\Jeux\\A\\a.exe' }, { window: false, path: 'C:\\b|c.exe' }]);
  assert.deepEqual(parseProcesses(''), []);
});
