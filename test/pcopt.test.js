// Optimisation PC tests: node --test test   (from the project folder). Windows is faked: nothing is changed on the PC.
const test = require('node:test');
const assert = require('node:assert/strict');
const { PcOpt, snapshot, evaluate, score, categories, storage, diskUsage, driverVersion, plans, LINKS, P_HIGH, APPS_MAX, CHECKS, META } = require('../src/pcopt');

const BAL = '381b4222-f694-41f0-9685-ff5bb260df2e';
const makeStore = (data = {}) => ({ data: { settings: {}, ...data }, saves: 0, save() { this.saves++; } });
const NOW = Date.parse('2026-12-20T12:00:00Z');

/** A fake Windows: holds the settings, records every write. */
function fakeSys(over = {}) {
  const w = {
    screens: [['\\\\.\\DISPLAY1', 'Écran A', 1920, 1080, 60, 240], ['\\\\.\\DISPLAY2', 'Écran B', 2560, 1440, 144, 144]],
    mouse: [6, 10, 1], power: BAL, plans: [[BAL, 'Utilisation normale'], [P_HIGH, 'Haute performance']],
    gameMode: null, recording: null, hags: 2, battery: 0,
    gpus: [{ name: 'NVIDIA GeForce RTX 4070 Ti', vendor: 'NVIDIA', version: '32.0.16.2124', date: '2026-11-07' }],
    disks: [{ drive: 'C:', size: 1000 * 1024 ** 3, free: 700 * 1024 ** 3 }, { drive: 'D:', size: 2000 * 1024 ** 3, free: 12 * 1024 ** 3 }],
    cpu: { name: 'AMD Ryzen 7 7800X3D 8-Core Processor', maker: 'AuthenticAMD', cores: 8, threads: 16, mhz: 4201 },
    ram: [{ size: 16 * 1024 ** 3, speed: 6000, conf: 6000, type: 34 }, { size: 16 * 1024 ** 3, speed: 6000, conf: 6000, type: 34 }],
    physical: [{ id: 0, media: 'SSD' }, { id: 1, media: 'HDD' }], parts: [{ drive: 'C', disk: 0 }, { drive: 'D', disk: 1 }],
    gpuPref: [], dxGlobal: 'SwapEffectUpgradeEnable=1;', build: 26100, wuBusy: false, wuReboot: false,
    startup: [{ name: 'Discord', cmd: '"C:\\Apps\\Discord\\Discord.exe" --start' }], procs: [{ path: 'C:\\Apps\\Discord\\Discord.exe', mem: 300 * 1024 ** 2 }],
    temp: { name: 'NVIDIA GeForce RTX 4070 Ti', temp: 61, util: 30 }, hogs: [],
    open: [], writes: [], fail: {}, ...over,
  };
  const sys = {
    w,
    async collect() {
      return {
        api: true, displays: w.screens ? w.screens.map((s) => `${s[0]}|${s[1]}|${s[2]}|${s[3]}|32|${s[4]}|${s[5]}`).join('\n') + '\n' : null,
        mouse: w.mouse ? w.mouse.join(',') : null, gameMode: w.gameMode, recording: w.recording, hags: w.hags,
        powerActive: w.power ? `GUID du mode de gestion de l’alimentation : ${w.power}  (${(w.plans.find((p) => p[0] === w.power) || [0, '?'])[1]})\r\n` : null,
        powerList: w.plans.map((p) => `GUID du mode de gestion de l’alimentation : ${p[0]}  (${p[1]})${p[0] === w.power ? ' *' : ''}`).join('\r\n'),
        battery: w.battery, gpus: w.gpus, disks: w.disks, cpu: w.cpu, ram: w.ram, physical: w.physical, parts: w.parts, gpuPref: w.gpuPref,
        dxGlobal: w.dxGlobal, build: w.build, wuBusy: w.wuBusy, wuReboot: w.wuReboot, startup: w.startup, procs: w.procs,
      };
    },
    async gpuTemp() { return w.temp; },
    async live() { return { cpu: 12, mem: { used: 8, total: 32 }, gpu: w.temp }; },
    async hogs() { return w.hogs; },
    async diskUse() { w.measured = (w.measured || 0) + 1; return w.use || {}; },
    async setHz(name, hz) { if (w.fail.hz === name) throw new Error('Windows a refusé ce réglage'); w.writes.push(['hz', name, hz]); w.screens.find((s) => s[0] === name)[4] = hz; return true; },
    async setMouse(v) { if (w.fail.mouse) throw new Error('Windows a refusé ce réglage'); w.writes.push(['mouse', ...v]); w.mouse = v.slice(); return true; },
    async setPower(g) { if (w.fail.power) throw new Error('Windows a refusé ce réglage'); w.writes.push(['power', g]); w.power = g; return true; },
    async openApps() { return w.open; },
    async closeApps(paths) { w.writes.push(['close', ...paths]); const hit = paths.filter((p) => w.open.some((a) => a.path === p)); w.open = w.open.filter((a) => !hit.includes(a.path)); return hit; },
    openApp(p) { w.writes.push(['open', p]); return true; },
  };
  return sys;
}
const make = (over, opts = {}) => {
  const sys = fakeSys(over); const store = makeStore(opts.data);
  const pc = new PcOpt({ store, sys, gameDirs: opts.games ? null : () => opts.dirs || ['D:\\Jeux\\Counter-Strike 2'], games: () => opts.games || [], competitiveIds: () => ['steam:730'], selfPath: 'C:\\Apps\\Linkgeek\\Linkgeek.exe', now: () => NOW });
  return { pc, sys, store, w: sys.w };
};
const by = (items, id) => items.find((i) => i.id === id);

test('the check-up reads the sixteen points, each with its category, impact and difficulty', async () => {
  const { pc, store } = make();
  const s = await pc.state(true);
  assert.deepEqual(s.items.map((i) => i.id), ['refresh', 'accel', 'gamemode', 'power', 'hags', 'recording', 'gpu', 'disk', 'ram', 'gpupref', 'gputemp', 'hdd', 'windowed', 'dnd', 'update', 'startup']);
  assert.deepEqual(s.items.map((i) => i.id).sort(), CHECKS.slice().sort());
  assert.ok(s.items.every((i) => ['hw', 'screen', 'mouse', 'win', 'storage'].includes(i.cat) && [1, 2, 3].includes(i.impact)));
  assert.ok(s.items.filter((i) => i.action === 'fix').every((i) => META[i.id][2] === 'click')); // only the 1-click points are fixed by Linkgeek
  assert.deepEqual(by(s.items, 'refresh').screens, [{ n: 1, hz: 60, max: 240, low: true }, { n: 2, hz: 144, max: 144, low: false }]);
  assert.equal(by(s.items, 'refresh').status, 'warn'); assert.equal(by(s.items, 'refresh').action, 'fix');
  assert.equal(by(s.items, 'accel').status, 'warn'); assert.equal(by(s.items, 'accel').on, true);
  assert.equal(by(s.items, 'gamemode').status, 'ok'); // absent = on, Windows' default
  assert.equal(by(s.items, 'power').status, 'warn'); assert.equal(by(s.items, 'power').action, 'fix'); assert.equal(by(s.items, 'power').name, 'Utilisation normale');
  assert.deepEqual([by(s.items, 'hags').status, by(s.items, 'hags').action, by(s.items, 'hags').on], ['info', 'open', true]);
  assert.equal(by(s.items, 'recording').status, 'ok');
  assert.equal(by(s.items, 'gpu').gpus[0].version, '621.24'); assert.equal(by(s.items, 'gpu').status, 'info'); assert.equal(by(s.items, 'gpu').gpus[0].months, 1);
  assert.deepEqual(by(s.items, 'disk').disks, [{ drive: 'D:', freeGb: 12, sizeGb: 2000, low: true }]); // the games' disk only
  assert.equal(s.issues, 4); assert.equal(store.data.competitive.pc.issues, 4);
  assert.ok(s.items.every((i) => i.undo === false));
});

test('settings Linkgeek may not change are only shown, with the Windows page to open', async () => {
  const { pc } = make({ gameMode: 0, recording: 1, hags: 1 });
  const s = await pc.state(true);
  assert.deepEqual([by(s.items, 'gamemode').status, by(s.items, 'gamemode').action], ['warn', 'open']);
  assert.deepEqual([by(s.items, 'recording').status, by(s.items, 'recording').action], ['warn', 'open']);
  assert.equal(by(s.items, 'hags').on, false); assert.equal(by(s.items, 'hags').status, 'info');
  for (const id of ['gamemode', 'recording', 'hags', 'gpu', 'disk']) await assert.rejects(pc.fix(id), /se change dans Windows/);
  assert.match(pc.link('gamemode'), /^ms-settings:/); assert.match(pc.link('nvidia'), /^https:\/\/www\.nvidia\.com\//);
  assert.equal(pc.link('constructor'), null); assert.equal(pc.link('x'), null);
  assert.ok(Object.values(LINKS).every((u) => /^(ms-settings:[a-z-]+|https:\/\/www\.(nvidia|amd|intel)\.com\/)/.test(u)));
});

test('« Corriger » then « Annuler » puts the mouse back exactly as it was', async () => {
  const { pc, w, store } = make({ mouse: [4, 9, 2] });
  await pc.fix('accel');
  assert.deepEqual(w.mouse, [0, 0, 0]);
  assert.deepEqual(store.data.competitive.pc.backup.accel, [4, 9, 2]);
  let s = await pc.state();
  assert.equal(by(s.items, 'accel').status, 'ok'); assert.equal(by(s.items, 'accel').undo, true);
  await pc.undo('accel');
  assert.deepEqual(w.mouse, [4, 9, 2]);
  assert.equal(store.data.competitive.pc.backup.accel, undefined);
  s = await pc.state();
  assert.equal(by(s.items, 'accel').status, 'warn'); assert.equal(by(s.items, 'accel').undo, false);
  await assert.rejects(pc.undo('accel'), /Rien à annuler/);
});

test('fixing twice keeps the first old value', async () => {
  const { pc, w, store } = make({ mouse: [6, 10, 1] });
  await pc.fix('accel');
  w.mouse = [3, 5, 1]; // the player switched it back on in Windows, with other values
  await pc.fix('accel');
  assert.deepEqual(store.data.competitive.pc.backup.accel, [6, 10, 1]);
  await pc.undo('accel');
  assert.deepEqual(w.mouse, [6, 10, 1]);
});

test('screen frequency: only the low screens change, and undo restores each one', async () => {
  const { pc, w, store } = make();
  await pc.fix('refresh');
  assert.deepEqual(w.writes, [['hz', '\\\\.\\DISPLAY1', 240]]);
  assert.deepEqual(store.data.competitive.pc.backup.refresh, { '\\\\.\\DISPLAY1': 60 });
  assert.equal(by((await pc.state()).items, 'refresh').status, 'ok');
  await pc.undo('refresh');
  assert.equal(w.screens[0][4], 60); assert.equal(w.screens[1][4], 144);
  assert.equal(store.data.competitive.pc.backup.refresh, undefined);
});

test('a one-hertz gap (59 for 60) is not a problem', async () => {
  const { pc } = make({ screens: [['\\\\.\\DISPLAY1', 'A', 1920, 1080, 59, 60]] });
  const it = by((await pc.state(true)).items, 'refresh');
  assert.equal(it.status, 'ok'); assert.equal(it.action, null);
  await assert.rejects(pc.fix('refresh'), /déjà bon/);
});

test('power plan: fix, undo, and plans Linkgeek leaves alone', async () => {
  const { pc, w, store } = make();
  await pc.fix('power');
  assert.equal(w.power, P_HIGH); assert.equal(store.data.competitive.pc.backup.power, BAL);
  assert.equal(by((await pc.state()).items, 'power').status, 'ok');
  await pc.undo('power');
  assert.equal(w.power, BAL);
  // a plan made by the player: no warning, nothing to fix
  const custom = make({ power: '2665e7bf-e31d-4983-9414-f6b3f53e15ac', plans: [['2665e7bf-e31d-4983-9414-f6b3f53e15ac', 'Mon mode'], [P_HIGH, 'Haute performance']] });
  const it = by((await custom.pc.state(true)).items, 'power');
  assert.deepEqual([it.status, it.action, it.custom], ['info', null, true]);
  // no high-performance plan on this PC (many laptops): the Windows page, not a fix
  const none = make({ plans: [[BAL, 'Utilisation normale']], battery: 1 });
  const it2 = by((await none.pc.state(true)).items, 'power');
  assert.deepEqual([it2.status, it2.action, it2.laptop], ['warn', 'open', true]);
  await assert.rejects(none.pc.fix('power'), /déjà bon/);
});

test('when Windows refuses, no undo is offered and nothing is kept', async () => {
  const { pc, w, store } = make({ fail: { mouse: true, power: true, hz: '\\\\.\\DISPLAY1' } });
  await assert.rejects(pc.fix('accel'), /refusé/);
  await assert.rejects(pc.fix('power'), /refusé/);
  await assert.rejects(pc.fix('refresh'), /refusé/);
  assert.deepEqual(w.writes, []);
  const b = store.data.competitive.pc.backup;
  assert.equal(b.accel, undefined); assert.equal(b.power, undefined); assert.deepEqual(b.refresh, {});
  assert.ok((await pc.state()).items.every((i) => i.undo === false));
});

test('the saved old value survives a restart of Linkgeek', async () => {
  const a = make({ mouse: [6, 10, 1] });
  await a.pc.fix('accel');
  const b = make({ mouse: [0, 0, 0] }, { data: JSON.parse(JSON.stringify(a.store.data)) });
  assert.equal(by((await b.pc.state(true)).items, 'accel').undo, true);
  await b.pc.undo('accel');
  assert.deepEqual(b.w.mouse, [6, 10, 1]);
});

test('what Windows does not answer is « inconnu », never a guess', async () => {
  const { pc } = make({ screens: null, mouse: null, power: null, plans: [], hags: null, gpus: [], disks: [] });
  const s = await pc.state(true);
  for (const id of ['refresh', 'accel', 'power', 'hags', 'gpu', 'disk']) assert.equal(by(s.items, id).status, 'unknown', id);
  assert.equal(s.issues, 0);
  assert.deepEqual(snapshot(null), { cpu: null, ram: null, gpuPref: [], windowed: null, build: null, update: { busy: null, reboot: null }, startup: [], gpuTemp: null, displays: null, mouse: null, gameMode: null, recording: null, hags: null, power: null, laptop: false, gpus: [], disks: [] });
  assert.deepEqual(snapshot({ displays: 'nonsense', mouse: '1,2', gpus: 'x' }).displays, null);
});

test('drivers and disks', () => {
  assert.equal(driverVersion('nvidia', '32.0.15.6094'), '560.94');
  assert.equal(driverVersion('amd', '32.0.21030.2001'), '32.0.21030.2001');
  const s = snapshot({ gpus: [{ name: 'AMD Radeon RX 7800', vendor: 'Advanced Micro Devices, Inc.', version: '31.0.1', date: '2026-01-10' }, { name: 'Intel(R) UHD', vendor: 'Intel Corporation', version: '30.0', date: '2022-01-01' }],
    disks: [{ drive: 'C:', size: 500 * 1024 ** 3, free: 40 * 1024 ** 3 }] });
  const items = evaluate(s, { drives: [], now: NOW });
  const g = by(items, 'gpu');
  assert.deepEqual(g.gpus.map((x) => [x.vendor, x.old]), [['amd', true], ['intel', false]]); // Intel's built-in chips update rarely: no warning
  assert.equal(g.status, 'warn'); assert.equal(g.action, 'link');
  const d = by(items, 'disk');
  assert.deepEqual([d.games, d.disks[0].drive, d.disks[0].low, d.status], [false, 'C:', true, 'warn']); // 8 % free
  assert.deepEqual(plans('GUID : 381B4222-F694-41F0-9685-FF5BB260DF2E  (Balanced) *').map((p) => [p.guid, p.name, p.active]), [[BAL, 'Balanced', true]]);
});

test('Mode compétition: only chosen apps, never a launcher, a game, Windows or Linkgeek', async () => {
  const { pc, w } = make({ open: [
    { path: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', name: 'chrome', label: 'Google Chrome' },
    { path: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', name: 'chrome', label: 'Google Chrome' },
    { path: 'C:\\Program Files (x86)\\Steam\\steam.exe', name: 'steam', label: 'Steam' },
    { path: 'C:\\Windows\\explorer.exe', name: 'explorer', label: 'Explorateur' },
    { path: 'C:\\Program Files\\WindowsApps\\Claude_1\\app\\Claude.exe', name: 'claude', label: 'Claude' },
    { path: 'D:\\Jeux\\Counter-Strike 2\\game\\bin\\win64\\cs2.exe', name: 'cs2', label: 'CS2' },
    { path: 'C:\\Apps\\Linkgeek\\Linkgeek.exe', name: 'Linkgeek', label: 'Linkgeek' },
    { path: 'C:\\Apps\\Spotify\\Spotify.exe', name: 'Spotify', label: 'Spotify' },
  ] });
  assert.deepEqual((await pc.candidates()).map((a) => a.label), ['Google Chrome', 'Spotify']);
  for (const p of ['C:\\Program Files (x86)\\Steam\\steam.exe', 'C:\\Windows\\explorer.exe', 'D:\\Jeux\\Counter-Strike 2\\cs2.exe', 'C:\\Apps\\Linkgeek\\Linkgeek.exe', 'chrome.exe', 'C:\\x\\run.bat', '']) {
    assert.throws(() => pc.setMode({ add: { path: p } }), /ne peut pas être choisie/, p);
  }
  pc.setMode({ add: { path: 'C:\\Apps\\Spotify\\Spotify.exe', label: 'Spotify' } });
  pc.setMode({ add: { path: 'C:\\Apps\\Spotify\\Spotify.exe', label: 'Spotify' } }); // twice = once
  assert.equal((await pc.state()).mode.apps.length, 1);
  // off by default: a competitive game starts, nothing is closed
  assert.equal(await pc.onRunning(['steam:730']), null);
  assert.deepEqual(w.writes, []);
  await pc.onRunning([]);
  // on: closed at launch, opened again after the game, once
  pc.setMode({ on: true });
  assert.equal(await pc.onRunning(['steam:999']), null); // not a competitive game
  assert.deepEqual(await pc.onRunning(['steam:730']), { closed: ['C:\\Apps\\Spotify\\Spotify.exe'] });
  assert.equal(await pc.onRunning(['steam:730']), null); // still playing: nothing more
  assert.equal((await pc.state()).mode.active, true);
  assert.deepEqual(await pc.onRunning([]), { reopened: ['C:\\Apps\\Spotify\\Spotify.exe'] });
  assert.equal(await pc.onRunning([]), null);
  assert.deepEqual(w.writes, [['close', 'C:\\Apps\\Spotify\\Spotify.exe'], ['open', 'C:\\Apps\\Spotify\\Spotify.exe']]);
  // an app that was not open is not started after the game
  await pc.onRunning(['steam:730']);
  assert.deepEqual(await pc.onRunning([]), { reopened: [] });
  pc.setMode({ remove: 'c:\\apps\\spotify\\SPOTIFY.exe' });
  assert.equal((await pc.state()).mode.apps.length, 0);
});

test('Mode compétition: the list is limited, and apps closed before a crash come back', async () => {
  const { pc } = make();
  for (let i = 0; i < APPS_MAX; i++) pc.setMode({ add: { path: `C:\\Apps\\a${i}\\app${i}.exe` } });
  assert.throws(() => pc.setMode({ add: { path: 'C:\\Apps\\more\\more.exe' } }), /Liste pleine/);
  const b = make({}, { data: { competitive: { pc: { mode: { on: true, apps: [], closed: ['C:\\Apps\\Spotify\\Spotify.exe'] } } } } });
  assert.deepEqual(await b.pc.onRunning([]), { reopened: ['C:\\Apps\\Spotify\\Spotify.exe'] });
  assert.deepEqual(b.store.data.competitive.pc.mode.closed, []);
});

/* ---------------- the new check-up (2026-12-21) ---------------- */
const G = 1024 ** 3;
const GAMES = [
  { name: 'Counter-Strike 2', dir: 'D:\\Jeux\\Counter-Strike 2', bytes: 60 * G },
  { name: 'Valorant', dir: 'C:\\Riot Games\\VALORANT', bytes: 40 * G },
  { name: 'Rocket League', dir: 'D:\\Jeux\\rocketleague', bytes: 25 * G },
  { name: 'Sans taille', dir: 'C:\\Jeux\\x', bytes: 0 },
];

test('score « Prêt pour le compétitif »: weighted by impact, unknown and info points left out', () => {
  const it = (id, status) => ({ id, status, impact: META[id][1], cat: META[id][0] });
  assert.deepEqual(score([it('refresh', 'ok'), it('accel', 'warn'), it('gamemode', 'ok'), it('hags', 'info'), it('gpu', 'unknown')]), { value: 63, ok: 5, all: 8 }); // (3+2)/(3+3+2)
  assert.deepEqual(score([it('refresh', 'ok'), it('windowed', 'ok')]), { value: 100, ok: 4, all: 4 });
  assert.deepEqual(score([it('ram', 'warn'), it('dnd', 'info')]), { value: 0, ok: 0, all: 3 });
  assert.deepEqual(score([it('dnd', 'info'), it('gpu', 'unknown')]), { value: null, ok: 0, all: 0 }); // nothing judged: no number invented
  const cats = categories([it('refresh', 'ok'), it('accel', 'warn'), it('ram', 'info'), it('hdd', 'unknown')]);
  assert.deepEqual(cats.map((c) => [c.id, c.state, c.warn]), [['hw', 'info', 0], ['screen', 'ok', 0], ['mouse', 'warn', 1], ['win', 'info', 0], ['storage', 'info', 0]]);
});

test('the score on a real check-up, and « Ne pas déranger » never counts', async () => {
  const { pc } = make({}, { games: GAMES });
  const s = await pc.state(true);
  const judged = s.items.filter((i) => i.status === 'ok' || i.status === 'warn');
  const ok = judged.filter((i) => i.status === 'ok').reduce((a, i) => a + i.impact, 0); const all = judged.reduce((a, i) => a + i.impact, 0);
  assert.deepEqual(s.score, { value: Math.round((100 * ok) / all), ok, all });
  assert.equal(by(s.items, 'dnd').status, 'info'); assert.equal(by(s.items, 'dnd').action, 'open');
  assert.equal(s.issues, s.items.filter((i) => i.status === 'warn').length);
});

test('SSD / HDD: each drive gets its disk type, and games on a hard disk are listed', async () => {
  const { pc } = make({}, { games: GAMES });
  const s = await pc.state(true);
  const hdd = by(s.items, 'hdd');
  assert.deepEqual([hdd.status, hdd.count, hdd.drives, hdd.games], ['warn', 2, ['D:'], ['Counter-Strike 2', 'Rocket League']]);
  assert.deepEqual(s.storage.map((d) => [d.drive, d.media, d.games.map((g) => g.name)]), [['C:', 'SSD', ['Valorant']], ['D:', 'HDD', ['Counter-Strike 2', 'Rocket League']]]);
  // everything on an SSD
  const ssd = make({ physical: [{ id: 0, media: 'SSD' }, { id: 1, media: 'SSD' }] }, { games: GAMES });
  assert.equal(by((await ssd.pc.state(true)).items, 'hdd').status, 'ok');
  // Windows does not say the type (« Unspecified »): unknown, never a guess
  const unk = make({ physical: [{ id: 0, media: 'Unspecified' }, { id: 1, media: null }] }, { games: GAMES });
  const u = await unk.pc.state(true);
  assert.equal(by(u.items, 'hdd').status, 'unknown'); assert.ok(u.storage.every((d) => d.media === null));
  // no partition info at all
  assert.deepEqual(snapshot({ disks: [{ drive: 'E:', size: 10, free: 5 }], physical: { id: 3, media: 'HDD' } }).disks, [{ drive: 'E:', size: 10, free: 5, media: null }]);
});

test('RAM: the speed the sticks announce against the speed they really run at', () => {
  const ram = (speed, conf, type = 34) => snapshot({ ram: [{ size: 16 * G, speed, conf, type }, { size: 16 * G, speed, conf, type }], cpu: { name: 'Intel Core i7', maker: 'GenuineIntel' } });
  const r1 = by(evaluate(ram(6000, 4800)), 'ram');
  assert.deepEqual([r1.status, r1.rated, r1.actual, r1.type, r1.profile, r1.action], ['warn', 6000, 4800, 'DDR5', 'XMP', null]); // advice only: no button
  const r2 = by(evaluate(ram(6000, 6000)), 'ram');
  assert.deepEqual([r2.status, r2.base], ['ok', false]);
  const r3 = by(evaluate(ram(4800, 4800)), 'ram'); // the sticks report only their base speed: likely profile off, said as info
  assert.deepEqual([r3.status, r3.base], ['info', true]);
  const r4 = by(evaluate(ram(3200, 3190, 26)), 'ram'); // a few MT/s apart is the same speed
  assert.deepEqual([r4.status, r4.type], ['ok', 'DDR4']);
  const amd = snapshot({ ram: [{ size: G, speed: 3600, conf: 2133, type: 26 }], cpu: { name: 'AMD Ryzen 5 5600X', maker: 'AuthenticAMD' } });
  assert.equal(by(evaluate(amd), 'ram').profile, 'EXPO');
  // two different sticks: the slowest one sets the real speed
  assert.equal(snapshot({ ram: [{ size: G, speed: 6000, conf: 6000, type: 34 }, { size: G, speed: 6000, conf: 5600, type: 34 }] }).ram.actual, 5600);
  assert.equal(by(evaluate(snapshot({})), 'ram').status, 'unknown');
});

test('graphics card temperature: NVIDIA reading, alert above the threshold, « non disponible » otherwise', async () => {
  const hot = make({ temp: { name: 'RTX', temp: 88 } });
  assert.deepEqual([by((await hot.pc.state(true)).items, 'gputemp').status, by((await hot.pc.state()).items, 'gputemp').temp], ['warn', 88]);
  const none = make({ temp: null, gpus: [{ name: 'AMD Radeon RX 7800 XT', vendor: 'AMD', version: '1', date: '2026-11-01' }] });
  const t = by((await none.pc.state(true)).items, 'gputemp');
  assert.deepEqual([t.status, t.temp, t.nvidia], ['unknown', undefined, false]);
});

test('games told to use the built-in graphics card are found, only when there are two cards', async () => {
  const two = [{ name: 'AMD Radeon(TM) Graphics', vendor: 'AMD', version: '1', date: '2026-11-01' }, { name: 'NVIDIA GeForce RTX 4070 Ti', vendor: 'NVIDIA', version: '32.0.16.2124', date: '2026-11-07' }];
  const pref = [{ path: 'D:\\Jeux\\Counter-Strike 2\\game\\bin\\win64\\cs2.exe', v: 'GpuPreference=1;' }, { path: 'C:\\Riot Games\\VALORANT\\live\\VALORANT.exe', v: 'GpuPreference=2;' }, { path: 'C:\\Tools\\x.exe', v: 'GpuPreference=1;' }];
  const { pc } = make({ gpus: two, gpuPref: pref }, { games: GAMES });
  const g = by((await pc.state(true)).items, 'gpupref');
  assert.deepEqual([g.status, g.action, g.games], ['warn', 'open', ['Counter-Strike 2']]); // x.exe is not a game: ignored
  const one = make({ gpuPref: pref }, { games: GAMES });
  assert.deepEqual([by((await one.pc.state(true)).items, 'gpupref').status, by((await one.pc.state()).items, 'gpupref').single], ['info', true]);
});

test('Windows points that are only read: windowed games, Windows Update, startup apps', () => {
  const ev = (raw) => evaluate(snapshot(raw));
  assert.deepEqual([by(ev({ dxGlobal: 'SwapEffectUpgradeEnable=0;', build: 26100 }), 'windowed').status, by(ev({ build: 26100 }), 'windowed').status, by(ev({ build: 19045 }), 'windowed').na], ['warn', 'info', true]);
  assert.equal(by(ev({ wuBusy: true, wuReboot: false }), 'update').status, 'warn');
  assert.equal(by(ev({ wuBusy: false, wuReboot: true }), 'update').reboot, true);
  assert.equal(by(ev({}), 'update').status, 'unknown');
  const st = by(ev({ startup: [{ name: 'Léger', cmd: 'C:\\A\\a.exe' }, { name: 'Lourd', cmd: '"C:\\B\\b.exe" -x' }, { name: 'Fermé', cmd: 'C:\\C\\c.exe' }],
    procs: [{ path: 'c:\\a\\A.exe', mem: 50 * 1024 ** 2 }, { path: 'C:\\B\\b.exe', mem: 900 * 1024 ** 2 }] }), 'startup');
  assert.deepEqual([st.status, st.heavy, st.count, st.apps], ['warn', 1, 3, [{ label: 'Lourd', mb: 900 }, { label: 'Léger', mb: 50 }, { label: 'Fermé', mb: null }]]);
  for (const id of ['windowed', 'update', 'startup', 'gpupref', 'dnd']) assert.match(LINKS[id], /^ms-settings:/, id);
});

test('« Tout corriger »: the exact list first, then only the 1-click points, each undoable exactly', async () => {
  const { pc, w, store } = make({ mouse: [6, 10, 1], gameMode: 0 });
  const s = await pc.state(true);
  assert.deepEqual(s.plan, [{ id: 'refresh', n: 1, from: '60 Hz', to: '240 Hz' }, { id: 'accel' }, { id: 'power', from: 'Utilisation normale', to: 'Haute performance' }]);
  assert.deepEqual(w.writes, []); // reading the list changes nothing
  const r = await pc.fixAll();
  assert.deepEqual(r, { done: ['refresh', 'accel', 'power'], failed: [] });
  assert.deepEqual(w.writes, [['hz', '\\\\.\\DISPLAY1', 240], ['mouse', 0, 0, 0], ['power', P_HIGH]]); // the Windows-only points (Mode Jeu) untouched
  assert.deepEqual((await pc.state()).plan, []);
  for (const id of ['refresh', 'accel', 'power']) await pc.undo(id);
  assert.deepEqual([w.screens[0][4], w.mouse, w.power], [60, [6, 10, 1], BAL]);
  assert.deepEqual(store.data.competitive.pc.backup, {}); // nothing left once everything is undone
  // one refusal does not stop the others
  const f = make({ fail: { mouse: true } });
  await f.pc.state(true);
  assert.deepEqual(await f.pc.fixAll(), { done: ['refresh', 'power'], failed: ['accel'] });
});

test('« En direct »: heavy apps never include a launcher, a game, Windows, Linkgeek or a shared runtime', async () => {
  const hogs = [
    { path: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', label: 'Google Chrome', cpu: 3.27, mem: 1200 * 1024 ** 2 },
    { path: 'C:\\Program Files (x86)\\Steam\\steam.exe', label: 'Steam', cpu: 1, mem: 500 * 1024 ** 2 },
    { path: 'C:\\Riot Games\\Riot Client\\RiotClientServices.exe', label: 'Riot', cpu: 1, mem: 400 * 1024 ** 2 },
    { path: 'C:\\Windows\\System32\\dwm.exe', label: 'DWM', cpu: 2, mem: 300 * 1024 ** 2 },
    { path: 'C:\\Program Files (x86)\\Microsoft\\EdgeWebView\\Application\\131\\msedgewebview2.exe', label: 'WebView2', cpu: 0, mem: 600 * 1024 ** 2 },
    { path: 'D:\\Jeux\\Counter-Strike 2\\game\\bin\\win64\\cs2.exe', label: 'CS2', cpu: 40, mem: 4000 * 1024 ** 2 },
    { path: 'C:\\Apps\\Linkgeek\\Linkgeek.exe', label: 'Linkgeek', cpu: 1, mem: 300 * 1024 ** 2 },
    { path: 'C:\\Apps\\Spotify\\Spotify.exe', label: 'Spotify', cpu: 0.04, mem: 250 * 1024 ** 2 },
    { path: 'not a path', label: 'x', cpu: 1, mem: 1 },
  ];
  const { pc, w } = make({ hogs, open: hogs.map((h) => ({ path: h.path, name: h.label, label: h.label })) });
  pc.setMode({ add: { path: 'C:\\Apps\\Spotify\\Spotify.exe', label: 'Spotify' } });
  assert.deepEqual(await pc.hogs(), [
    { path: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', label: 'Google Chrome', cpu: 3.3, mb: 1200, chosen: false },
    { path: 'C:\\Apps\\Spotify\\Spotify.exe', label: 'Spotify', cpu: 0, mb: 250, chosen: true },
  ]);
  for (const h of hogs.slice(1, 7)) await assert.rejects(pc.closeOne(h.path), /ne peut pas être fermée/, h.label);
  await assert.rejects(pc.closeOne(''), /ne peut pas être fermée/);
  assert.deepEqual(w.writes, []); // nothing closed
  assert.equal(await pc.closeOne('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'), true);
  assert.deepEqual(w.writes, [['close', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe']]);
  await assert.rejects(pc.closeOne('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'), /pas fermée/); // already gone
  assert.deepEqual(await pc.live(), { cpu: 12, mem: { used: 8, total: 32 }, gpu: w.temp });
});

test('storage bars and the « Composants » sheet', async () => {
  const { pc } = make({}, { games: GAMES });
  const s = await pc.state(true);
  assert.deepEqual(s.storage.find((d) => d.drive === 'D:').games, [{ name: 'Counter-Strike 2', bytes: 60 * G }, { name: 'Rocket League', bytes: 25 * G }]); // biggest first
  assert.deepEqual(s.hw.cpu, { name: 'AMD Ryzen 7 7800X3D 8-Core Processor', cores: 8, threads: 16, mhz: 4201, vendor: 'amd' });
  assert.deepEqual(s.hw.ram, { gb: 32, sticks: 2, rated: 6000, actual: 6000, type: 'DDR5' });
  assert.deepEqual(s.hw.temp, { name: 'NVIDIA GeForce RTX 4070 Ti', temp: 61 });
  assert.deepEqual(s.displays.map((d) => [d.n, d.width, d.height, d.hz, d.max]), [[1, 1920, 1080, 60, 240], [2, 2560, 1440, 144, 144]]);
  assert.deepEqual(s.mouse, { accel: true });
  assert.deepEqual(storage(snapshot({ disks: [{ drive: 'E:', size: 10, free: 1 }] }), []), []); // a drive without games is not drawn (only C: always is)
});

test('Stockage: each drive split into Système, Applications, Jeux and Autres', async () => {
  const disks = [{ drive: 'C:', size: 1000 * G, free: 700 * G, media: 'SSD' }, { drive: 'D:', size: 2000 * G, free: 1800 * G, media: 'HDD' }];
  const raw = {
    winDrive: 'C:', windows: 36 * G,
    sysFiles: [{ drive: 'C:', bytes: 12 * G }, { drive: 'C:', bytes: 2 * G }, { drive: 'D:', bytes: 1 * G }],
    apps: [
      { loc: 'C:\\Program Files\\Google\\Chrome\\Application', kb: 5 * 1024 ** 2 },
      { loc: '"C:\\Program Files\\Git\\"', kb: 1024 ** 2 },
      { loc: '', kb: 2 * 1024 ** 2 }, // no folder: on the Windows drive
      { loc: 'C:\\Program Files\\Google\\Chrome\\Application', kb: 5 * 1024 ** 2 }, // listed twice: counted once
      { loc: 'D:\\Jeux\\Counter-Strike 2', kb: 60 * 1024 ** 2 }, // a game: counted with the games, not twice
      { loc: 'C:\\Windows\\System32\\x.exe', kb: 1024 ** 2 }, // inside Windows: already in Système
      { loc: 'D:\\Outils\\app', kb: 3 * 1024 ** 2 },
      { loc: 'C:\\x', kb: 0 },
    ],
  };
  const u = diskUsage(disks, raw, GAMES);
  assert.deepEqual(u.map((d) => [d.drive, d.system / G, d.apps / G, d.games / G, d.other / G, d.count]), [
    ['C:', 50, 8, 40, 202, 2], // used 300 = 50 + 8 + 40 + 202
    ['D:', 1, 3, 85, 111, 2], // used 200
  ]);
  assert.ok(u.every((d) => d.system + d.apps + d.games + d.other === d.size - d.free));
  // the Windows folder could not be measured: « Autres » keeps it, nothing invented
  const n = diskUsage(disks, { ...raw, windows: null }, GAMES);
  assert.deepEqual([n[0].system / G, n[0].windows], [14, false]);
  // parts bigger than the used space: lowered, never a negative « Autres »
  const full = diskUsage([{ drive: 'C:', size: 100 * G, free: 50 * G }], raw, GAMES);
  assert.deepEqual([full[0].games / G, full[0].apps / G, full[0].system / G, full[0].other], [40, 8, 2, 0]);
  assert.deepEqual(diskUsage(disks, null, []).map((d) => [d.system, d.apps, d.games, d.other / G]), [[0, 0, 0, 300], [0, 0, 0, 200]]);
  // measured once, kept 10 minutes, measured again on « Relancer »
  const { pc, w } = make({ use: raw }, { games: GAMES });
  await pc.usage(); await pc.usage();
  assert.equal(w.measured, 1);
  await pc.usage(true);
  assert.equal(w.measured, 2);
  assert.deepEqual(w.writes, []); // reading only
});
