/* Linkgeek — Compétitif → « Optimisation PC »: the check-up (16 points in 5 categories), « Corriger » / « Annuler », and the « Mode compétition ».
 *
 * This file decides; src/pcsys.js is the only one that touches Windows. Everything stays on this PC (store.data.competitive.pc).
 *  - A fix runs only when the player clicks. Before it, the exact old value is saved (`backup`); « Annuler » writes it back
 *    and forgets it. Fixing twice keeps the FIRST old value, so « Annuler » always returns to what the player had.
 *  - Fixable here: screen frequency, mouse acceleration, power plan. Game Mode, background recording and GPU scheduling are
 *    only read: Windows documents no way for a program to change them, so the page opens the Windows setting instead.
 *  - Mode compétition closes only the apps the player picked, never a launcher, a game, Windows or Linkgeek itself.
 */
const path = require('path');

/* Every point: [category, impact weight (3 élevé · 2 moyen · 1 faible), difficulty].
 * Categories: hw Composants · screen Écran · mouse Souris · win Windows · storage Stockage (« En direct » has no point).
 * Difficulty: click = 1 clic here · windows = a Windows setting · bios = the PC's BIOS · site = maker's site · launcher = the game's launcher. */
const META = {
  refresh: ['screen', 3, 'click'], accel: ['mouse', 3, 'click'], power: ['win', 3, 'click'],
  gamemode: ['win', 2, 'windows'], recording: ['win', 2, 'windows'], update: ['win', 2, 'windows'], startup: ['win', 2, 'windows'],
  hags: ['win', 1, 'windows'], windowed: ['win', 1, 'windows'], dnd: ['win', 1, 'windows'],
  gpu: ['hw', 2, 'site'], ram: ['hw', 3, 'bios'], gpupref: ['hw', 3, 'windows'], gputemp: ['hw', 2, null],
  disk: ['storage', 2, 'windows'], hdd: ['storage', 2, 'launcher'],
};
const CHECKS = Object.keys(META);
const CATS = ['hw', 'screen', 'mouse', 'win', 'storage'];
const FIXABLE = ['refresh', 'accel', 'power'];
// power plans (GUIDs are the same on every Windows; plans renamed or copied by the player are left alone)
const P_HIGH = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c';
const P_GOOD = new Set([P_HIGH, 'e9a42b02-d5df-448d-aa00-03f14749eb61', '9935e61f-1661-40c5-ae2f-8495027d5d5d']); // high, ultimate, AMD Ryzen High Performance
const P_LOW = new Set(['381b4222-f694-41f0-9685-ff5bb260df2e', 'a1841308-3541-4fab-bc81-f71556f20b4a', '9897998c-92de-4669-853f-b7cd3ecb2790']); // balanced, power saver, AMD Ryzen Balanced
// where « Ouvrir le réglage Windows » goes (documented ms-settings: links), and the makers' official driver pages
const LINKS = {
  refresh: 'ms-settings:display-advanced', accel: 'ms-settings:mousetouchpad', gamemode: 'ms-settings:gaming-gamemode', power: 'ms-settings:powersleep',
  hags: 'ms-settings:display-advancedgraphics', recording: 'ms-settings:gaming-gamedvr', disk: 'ms-settings:storagesense',
  gpupref: 'ms-settings:display-advancedgraphics', windowed: 'ms-settings:display-advancedgraphics', dnd: 'ms-settings:notifications',
  update: 'ms-settings:windowsupdate', startup: 'ms-settings:startupapps',
  nvidia: 'https://www.nvidia.com/Download/index.aspx', amd: 'https://www.amd.com/en/support/download/drivers.html', intel: 'https://www.intel.com/content/www/us/en/download-center/home.html',
};
const GB = 1024 ** 3;
const DISK_MIN_GB = 20; const DISK_MIN_PART = 0.1;
const DRIVER_OLD_MONTHS = 6;
const GPU_HOT = 85; // °C: NVIDIA cards start slowing down around 83–87 °C
const STARTUP_HEAVY = 400 * 1024 ** 2; // a program opened with Windows that holds 400 Mo or more
// base (JEDEC) speeds: sticks running exactly there often have XMP / EXPO switched off
const RAM_BASE = { DDR4: [2133, 2400], DDR5: [4800] };
const RAM_TYPE = { 26: 'DDR4', 34: 'DDR5', 24: 'DDR3' };
const APPS_MAX = 12;
// programs the Mode compétition may never close: launchers (closing one closes the game), Windows, Linkgeek
const NEVER = /^(steam|steamwebhelper|epicgameslauncher|battle\.net|riotclientservices|riotclientux|upc|ubisoftconnect|eadesktop|ealauncher|origin|galaxyclient|explorer|linkgeek|electron|taskmgr|vgc|vgtray|easyanticheat|beservice)$/i;
// « En direct » also leaves out shared runtimes: closing one would break every app built on it (not offered, never closed from there)
const SHARED = /^(msedgewebview2|runtimebroker|dwm|audiodg|svchost|conhost)$/i;

const int = (v) => (Number.isInteger(v) ? v : (typeof v === 'string' && /^-?\d+$/.test(v.trim()) ? Number(v) : null));
const vendorOf = (g) => { const s = `${g.vendor || ''} ${g.name || ''}`.toLowerCase(); return s.includes('nvidia') ? 'nvidia' : /amd|radeon|advanced micro/.test(s) ? 'amd' : s.includes('intel') ? 'intel' : null; };
/** The version as the maker writes it (NVIDIA: 32.0.15.6094 → 560.94); others unchanged. */
function driverVersion(vendor, v) {
  const s = String(v || '');
  if (vendor === 'nvidia') { const d = s.replace(/\./g, ''); if (d.length >= 5) { const t = d.slice(-5); return `${Number(t.slice(0, 3))}.${t.slice(3)}`; } }
  return s;
}
function plans(text) {
  const out = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s+\((.*)\)\s*(\*)?\s*$/i.exec(line);
    if (m && m[1] !== '00000000-0000-0000-0000-000000000000') out.push({ guid: m[1].toLowerCase(), name: m[2].trim().slice(0, 60), active: !!m[3] });
  }
  return out;
}

/** Raw values from pcsys.collect() → tidy snapshot. Anything Windows did not answer is null (shown as « inconnu »). */
function snapshot(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const displays = typeof r.displays === 'string' ? r.displays.split('\n').map((l) => l.split('|')).filter((p) => p.length === 7).map((p) => ({
    name: p[0], label: p[1] || '', width: Number(p[2]), height: Number(p[3]), hz: Number(p[5]), max: Number(p[6]),
  })).filter((d) => /^\\\\\.\\DISPLAY\d{1,2}$/.test(d.name) && d.hz >= 1 && d.max >= d.hz) : null;
  const m = typeof r.mouse === 'string' ? r.mouse.split(',').map(Number) : null;
  const list = plans(r.powerList);
  const act = plans(r.powerActive)[0] || list.find((p) => p.active) || null;
  const gpus = (Array.isArray(r.gpus) ? r.gpus : (r.gpus ? [r.gpus] : [])).filter((g) => g && g.name).map((g) => {
    const vendor = vendorOf(g);
    return { name: String(g.name).slice(0, 80), vendor, version: driverVersion(vendor, g.version), date: /^\d{4}-\d{2}-\d{2}$/.test(g.date || '') ? g.date : null };
  });
  const disks = (Array.isArray(r.disks) ? r.disks : (r.disks ? [r.disks] : [])).filter((d) => d && /^[A-Z]:$/i.test(d.drive || '') && d.size > 0)
    .map((d) => ({ drive: d.drive.toUpperCase(), size: Number(d.size), free: Math.max(0, Number(d.free) || 0) }));
  // SSD or HDD for each drive letter: partition → disk number → physical disk
  const arr = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? [v] : []));
  const media = {}; for (const p of arr(r.physical)) if (p && /^(SSD|HDD)$/.test(p.media)) media[String(p.id)] = p.media;
  for (const p of arr(r.parts)) {
    const dr = `${String(p && p.drive || '').toUpperCase()}:`; const d = disks.find((x) => x.drive === dr);
    if (d && p.disk != null) d.media = media[String(p.disk)] || null;
  }
  for (const d of disks) if (!('media' in d)) d.media = null;
  const c = r.cpu && typeof r.cpu === 'object' && r.cpu.name ? r.cpu : null;
  const sticks = arr(r.ram).filter((x) => x && Number(x.size) > 0);
  const rated = Math.max(0, ...sticks.map((x) => Number(x.speed) || 0)); const confs = sticks.map((x) => Number(x.conf) || 0).filter((n) => n > 0);
  const gpuPref = arr(r.gpuPref).filter((p) => p && typeof p.path === 'string' && /^[a-z]:\\/i.test(p.path)).map((p) => {
    const m = /GpuPreference=(\d)/.exec(String(p.v || '')); return { path: p.path, pref: m ? Number(m[1]) : 0 };
  });
  const dx = /SwapEffectUpgradeEnable=(\d)/.exec(String(r.dxGlobal || ''));
  // startup programs that are running now, with the memory they hold
  const procs = arr(r.procs).filter((p) => p && typeof p.path === 'string');
  const exeOf = (cmd) => { const s = String(cmd || '').trim(); const m = /^"([^"]+\.exe)"/i.exec(s) || /^([a-z]:\\[^"]*?\.exe)/i.exec(s); return m ? m[1] : null; };
  const startup = arr(r.startup).filter((x) => x && x.name).map((x) => {
    const exe = exeOf(x.cmd); const p = exe && procs.find((q) => q.path.toLowerCase() === exe.toLowerCase());
    return { label: String(x.name).replace(/[\u0000-\u001f<>]/g, '').slice(0, 50), exe, mem: p ? Number(p.mem) || 0 : null };
  });
  return {
    cpu: c ? { name: String(c.name).replace(/\s+/g, ' ').trim().slice(0, 80), cores: int(c.cores), threads: int(c.threads), mhz: int(c.mhz), vendor: /amd/i.test(`${c.maker} ${c.name}`) ? 'amd' : /intel/i.test(`${c.maker} ${c.name}`) ? 'intel' : null } : null,
    ram: sticks.length ? { total: sticks.reduce((a, x) => a + Number(x.size), 0), sticks: sticks.length, rated: rated || null, actual: confs.length ? Math.min(...confs) : null, type: RAM_TYPE[Number(sticks[0].type)] || null } : null,
    gpuPref, windowed: dx ? dx[1] === '1' : null, build: int(r.build),
    update: { busy: typeof r.wuBusy === 'boolean' ? r.wuBusy : null, reboot: typeof r.wuReboot === 'boolean' ? r.wuReboot : null },
    startup, gpuTemp: r.gpuTemp && Number.isFinite(r.gpuTemp.temp) ? { name: String(r.gpuTemp.name || ''), temp: Math.round(r.gpuTemp.temp) } : null,
    displays: displays && displays.length ? displays : null,
    mouse: m && m.length === 3 && m.every((n) => Number.isInteger(n) && n >= 0 && n <= 20) ? m : null,
    gameMode: int(r.gameMode), recording: int(r.recording), hags: int(r.hags),
    power: act ? { active: act.guid, name: act.name, plans: list.map((p) => ({ guid: p.guid, name: p.name })) } : null,
    laptop: Number(r.battery) > 0, gpus, disks,
  };
}

/**
 * The 8 points. status: 'ok' | 'warn' (worth fixing) | 'info' (nothing wrong, or nothing Linkgeek can judge) | 'unknown'.
 * action: 'fix' (Linkgeek can do it on click) | 'open' (opens the Windows setting) | 'link' (maker's site) | null.
 * `drives` = letters of the disks that hold games (['D:']), `now` = Date.now().
 */
function evaluate(s, { drives = [], games = [], now = Date.now() } = {}) {
  const items = [];
  if (!drives.length) drives = [...new Set(games.map((g) => (/^[a-z]:/i.test(g.dir || '') ? g.dir.slice(0, 2).toUpperCase() : null)).filter(Boolean))];
  s = { gpuPref: [], startup: [], update: {}, ...s };
  // 1 — every screen at its best frequency
  if (!s.displays) items.push({ id: 'refresh', status: 'unknown', action: 'open', screens: [] });
  else {
    const low = s.displays.filter((d) => d.hz < d.max - 1);
    items.push({ id: 'refresh', status: low.length ? 'warn' : 'ok', action: low.length ? 'fix' : null, screens: s.displays.map((d, i) => ({ n: i + 1, hz: d.hz, max: d.max, low: d.hz < d.max - 1 })) });
  }
  // 2 — mouse acceleration (« Améliorer la précision du pointeur »)
  if (!s.mouse) items.push({ id: 'accel', status: 'unknown', action: 'open' });
  else items.push({ id: 'accel', status: s.mouse[2] ? 'warn' : 'ok', action: s.mouse[2] ? 'fix' : null, on: !!s.mouse[2] });
  // 3 — Windows Game Mode (on unless switched off)
  items.push({ id: 'gamemode', status: s.gameMode === 0 ? 'warn' : 'ok', action: s.gameMode === 0 ? 'open' : null, on: s.gameMode !== 0 });
  // 4 — power plan
  if (!s.power) items.push({ id: 'power', status: 'unknown', action: 'open', laptop: s.laptop });
  else {
    const hasHigh = s.power.plans.some((p) => p.guid === P_HIGH);
    const good = P_GOOD.has(s.power.active); const low = P_LOW.has(s.power.active);
    items.push({ id: 'power', status: good ? 'ok' : low ? 'warn' : 'info', action: good ? null : low && hasHigh ? 'fix' : low ? 'open' : null, name: s.power.name, custom: !good && !low, laptop: s.laptop });
  }
  // 5 — hardware-accelerated GPU scheduling: shown, never changed here
  items.push({ id: 'hags', status: s.hags === null ? 'unknown' : 'info', action: 'open', on: s.hags === null ? null : s.hags === 2 });
  // 6 — Game Bar background recording
  items.push({ id: 'recording', status: s.recording === 1 ? 'warn' : 'ok', action: s.recording === 1 ? 'open' : null, on: s.recording === 1 });
  // 7 — graphics driver: version, age, maker's page
  const gpus = s.gpus.map((g) => {
    const months = g.date ? Math.max(0, Math.floor((now - Date.parse(g.date)) / (30.44 * 86400000))) : null;
    return { name: g.name, vendor: g.vendor, version: g.version, date: g.date, months, old: months !== null && months >= DRIVER_OLD_MONTHS && (g.vendor === 'nvidia' || g.vendor === 'amd') };
  });
  items.push({ id: 'gpu', status: !gpus.length ? 'unknown' : gpus.some((g) => g.old) ? 'warn' : 'info', action: gpus.some((g) => g.vendor) ? 'link' : null, gpus });
  // 8 — room left on the disks that hold games
  const want = new Set(drives.map((d) => String(d).toUpperCase()));
  let disks = s.disks.filter((d) => want.has(d.drive)); const games_ = disks.length > 0;
  if (!disks.length) disks = s.disks.filter((d) => d.drive === 'C:');
  disks = disks.map((d) => ({ drive: d.drive, freeGb: Math.floor(d.free / GB), sizeGb: Math.round(d.size / GB), low: d.free < DISK_MIN_GB * GB || d.free / d.size < DISK_MIN_PART }));
  items.push({ id: 'disk', status: !disks.length ? 'unknown' : disks.some((d) => d.low) ? 'warn' : 'ok', action: disks.some((d) => d.low) ? 'open' : null, disks, games: games_ });
  // 9 — RAM: the speed the sticks announce vs the speed they run at. Advice only: Linkgeek never touches the BIOS.
  const r = s.ram;
  if (!r || !r.rated || !r.actual) items.push({ id: 'ram', status: 'unknown', action: null });
  else {
    const slow = r.actual < r.rated - 50; const base = !slow && (RAM_BASE[r.type] || []).includes(r.actual);
    items.push({ id: 'ram', status: slow ? 'warn' : base ? 'info' : 'ok', action: null, rated: r.rated, actual: r.actual, type: r.type, base, profile: s.cpu && s.cpu.vendor === 'amd' ? 'EXPO' : 'XMP' });
  }
  // 10 — games told to run on the power-saving (built-in) graphics card. Only read: the page opens Windows' graphics settings.
  const inGame = (p) => games.find((g) => g.dir && g.dir.length > 3 && p.toLowerCase().startsWith(g.dir.toLowerCase().replace(/[\\/]+$/, '') + '\\'));
  if (s.gpus.length < 2) items.push({ id: 'gpupref', status: 'info', action: null, single: true, laptop: s.laptop });
  else {
    const low = [...new Set(s.gpuPref.filter((p) => p.pref === 1).map((p) => inGame(p.path)).filter(Boolean).map((g) => g.name))];
    items.push({ id: 'gpupref', status: low.length ? 'warn' : 'ok', action: low.length ? 'open' : null, games: low, laptop: s.laptop });
  }
  // 11 — graphics card temperature (NVIDIA's own tool); « non disponible » when there is no reading, never a guess
  const t = s.gpuTemp;
  items.push(t ? { id: 'gputemp', status: t.temp >= GPU_HOT ? 'warn' : 'ok', action: null, temp: t.temp, name: t.name, hot: GPU_HOT }
    : { id: 'gputemp', status: 'unknown', action: null, nvidia: s.gpus.some((g) => g.vendor === 'nvidia') });
  // 12 — games installed on a hard disk drive (HDD)
  const gameDrive = (g) => (/^[a-z]:/i.test(g.dir || '') ? g.dir.slice(0, 2).toUpperCase() : null);
  const known = games.filter((g) => { const d = s.disks.find((x) => x.drive === gameDrive(g)); return d && d.media; });
  const onHdd = known.filter((g) => s.disks.find((x) => x.drive === gameDrive(g)).media === 'HDD');
  items.push({ id: 'hdd', status: !known.length ? 'unknown' : onHdd.length ? 'warn' : 'ok', action: null,
    games: onHdd.map((g) => g.name).slice(0, 20), count: onHdd.length, drives: [...new Set(onHdd.map(gameDrive))] });
  // 13 — « Optimisations pour les jeux en mode fenêtré » (Windows 11 only): read only
  if (s.build && s.build < 22000) items.push({ id: 'windowed', status: 'info', action: null, na: true });
  else items.push({ id: 'windowed', status: s.windowed === false ? 'warn' : s.windowed === true ? 'ok' : 'info', action: s.windowed === true ? null : 'open', on: s.windowed });
  // 14 — « Ne pas déranger » while playing: Windows offers no documented way to read it, so the player checks it
  items.push({ id: 'dnd', status: 'info', action: 'open', manual: true });
  // 15 — Windows Update installing now, or waiting for a restart
  const u = s.update;
  items.push(u.busy === null && u.reboot === null ? { id: 'update', status: 'unknown', action: 'open' }
    : { id: 'update', status: u.busy || u.reboot ? 'warn' : 'ok', action: u.busy || u.reboot ? 'open' : null, busy: !!u.busy, reboot: !!u.reboot });
  // 16 — programs opened with Windows, the heaviest first (memory they hold right now)
  const st = s.startup.slice().sort((a, b) => (b.mem || 0) - (a.mem || 0));
  const heavy = st.filter((x) => x.mem >= STARTUP_HEAVY);
  items.push({ id: 'startup', status: heavy.length ? 'warn' : 'ok', action: 'open', count: st.length, heavy: heavy.length,
    apps: st.slice(0, 8).map((x) => ({ label: x.label, mb: x.mem === null ? null : Math.round(x.mem / 1024 ** 2) })) });
  return items.map((it) => ({ ...it, cat: META[it.id][0], impact: META[it.id][1], diff: META[it.id][2] }));
}

/** « Prêt pour le compétitif » out of 100: weight of the good points ÷ weight of the points Linkgeek could judge (ok or warn). */
function score(items) {
  let all = 0; let ok = 0;
  for (const it of items) if (it.status === 'ok' || it.status === 'warn') { all += it.impact; if (it.status === 'ok') ok += it.impact; }
  return { value: all ? Math.round((100 * ok) / all) : null, ok, all };
}
/** Each category: 'warn' when a point needs fixing, 'ok' when every judged point is good, 'info' when nothing could be judged. */
function categories(items) {
  return CATS.map((id) => {
    const its = items.filter((i) => i.cat === id); const warn = its.filter((i) => i.status === 'warn').length;
    return { id, warn, state: warn ? 'warn' : its.some((i) => i.status === 'ok') ? 'ok' : 'info' };
  });
}
/** Each drive that holds games: size, free, SSD / HDD, and the games on it (biggest first). */
function storage(s, games) {
  const out = [];
  for (const d of s.disks) {
    const on = games.filter((g) => g.dir && g.dir.slice(0, 2).toUpperCase() === d.drive && g.bytes > 0).sort((a, b) => b.bytes - a.bytes);
    if (!on.length && d.drive !== 'C:') continue;
    out.push({ drive: d.drive, size: d.size, free: d.free, media: d.media, games: on.map((g) => ({ name: g.name, bytes: g.bytes })) });
  }
  return out;
}

/**
 * What fills each drive of `disks` (from storage()), in 4 parts: system, apps, games, other.
 * system = the Windows folder (on its drive) + pagefile / hibernation / swap files; apps = sizes declared by installers
 * (a program with no folder is counted on the Windows drive, where installers put it by default; programs inside a game
 * folder or inside Windows are left out, already counted); games = the library's games; other = the rest of the used space.
 * When the measured parts add up to more than the used space, system then apps are lowered: never a negative « other ».
 */
function diskUsage(disks, raw, games = []) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const win = /^[a-z]:$/i.test(r.winDrive || '') ? r.winDrive.toUpperCase() : 'C:';
  const arr = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? [v] : []));
  const dirs = games.filter((g) => g && typeof g.dir === 'string' && g.dir.length > 3).map((g) => g.dir.toLowerCase().replace(/[\\/]+$/, '') + '\\');
  const winDir = `${win.toLowerCase()}\\windows\\`;
  const seen = new Set(); const apps = {};
  for (const a of arr(r.apps)) {
    const kb = Number(a && a.kb); if (!(kb > 0)) continue;
    const loc = String((a && a.loc) || '').trim().replace(/^"|"$/g, '').toLowerCase();
    const key = `${loc}|${kb}`; if (seen.has(key)) continue; seen.add(key); // the same program listed twice
    if (loc && (dirs.some((d) => (loc + '\\').startsWith(d)) || loc.startsWith(winDir))) continue;
    const drive = /^[a-z]:/.test(loc) ? loc.slice(0, 2).toUpperCase() : win;
    apps[drive] = (apps[drive] || 0) + kb * 1024;
  }
  const sysFiles = {}; for (const f of arr(r.sysFiles)) { const d = String((f && f.drive) || '').toUpperCase(); if (/^[A-Z]:$/.test(d) && f.bytes > 0) sysFiles[d] = (sysFiles[d] || 0) + Number(f.bytes); }
  const winBytes = Number.isFinite(r.windows) && r.windows > 0 ? r.windows : null;
  return disks.map((d) => {
    const used = Math.max(0, d.size - d.free);
    const gamesB = games.filter((g) => g.dir && g.dir.slice(0, 2).toUpperCase() === d.drive && g.bytes > 0).reduce((t, g) => t + g.bytes, 0);
    let system = (d.drive === win ? (winBytes || 0) : 0) + (sysFiles[d.drive] || 0);
    let appsB = apps[d.drive] || 0;
    let g = Math.min(gamesB, used);
    appsB = Math.min(appsB, used - g);
    system = Math.min(system, used - g - appsB);
    return { drive: d.drive, size: d.size, free: d.free, media: d.media, system, apps: appsB, games: g, other: used - g - appsB - system,
      count: games.filter((x) => x.dir && x.dir.slice(0, 2).toUpperCase() === d.drive).length, windows: d.drive === win ? winBytes !== null : null };
  });
}

const cleanApp = (a) => {
  const p = a && typeof a.path === 'string' ? a.path.trim() : '';
  if (!/^[a-z]:\\[^<>"|?*\n]{1,240}\.exe$/i.test(p)) return null;
  const base = path.win32.basename(p).replace(/\.exe$/i, '');
  const label = String((a && a.label) || base).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40) || base;
  return { path: p, label };
};

class PcOpt {
  /** sys = src/pcsys.js (or a fake in tests); gameDirs() = install folders of the library's games; competitiveIds() = ids of the competitive games in the library. */
  // games() = the library's installed games: [{ name, dir, bytes }] (storage bars, HDD and graphics-card checks)
  constructor({ store, sys, gameDirs = null, games = () => [], competitiveIds = () => [], selfPath = '', now = () => Date.now() }) {
    this.store = store; this.sys = sys; this.games = () => (games() || []).filter((g) => g && typeof g.dir === 'string' && g.dir);
    this.gameDirs = gameDirs || (() => this.games().map((g) => g.dir)); this.competitiveIds = competitiveIds; this.selfPath = selfPath; this.now = now;
    this.last = null; this.busyMode = false; this.active = false;
  }

  get data() {
    const d = this.store.data;
    if (!d.competitive || typeof d.competitive !== 'object') d.competitive = {};
    const c = d.competitive;
    if (!c.pc || typeof c.pc !== 'object') c.pc = {};
    if (!c.pc.backup || typeof c.pc.backup !== 'object') c.pc.backup = {};
    if (!c.pc.mode || typeof c.pc.mode !== 'object') c.pc.mode = {};
    if (!Array.isArray(c.pc.mode.apps)) c.pc.mode.apps = [];
    if (!Array.isArray(c.pc.mode.closed)) c.pc.mode.closed = [];
    return c.pc;
  }
  save() { if (this.store.save) this.store.save(); }

  drives() { return [...new Set(this.gameDirs().map((d) => (/^[a-z]:/i.test(d || '') ? d.slice(0, 2).toUpperCase() : null)).filter(Boolean))]; }
  canUndo(id) { const b = this.data.backup; return id === 'refresh' ? !!(b.refresh && Object.keys(b.refresh).length) : id === 'accel' ? Array.isArray(b.accel) : id === 'power' ? typeof b.power === 'string' : false; }

  /** What the page shows. Runs the check-up when `fresh` (or never run in this session). */
  async state(fresh = false) {
    if (fresh || !this.last) await this.check();
    const d = this.data; const { snap, items } = this.last;
    return {
      at: d.at || null, issues: typeof d.issues === 'number' ? d.issues : null,
      items: items.map((it) => ({ ...it, undo: this.canUndo(it.id) })),
      score: score(items), cats: categories(items), plan: this.plan(),
      hw: { cpu: snap.cpu, ram: snap.ram ? { gb: Math.round(snap.ram.total / GB), sticks: snap.ram.sticks, rated: snap.ram.rated, actual: snap.ram.actual, type: snap.ram.type } : null,
        gpus: snap.gpus.map((g) => ({ name: g.name, vendor: g.vendor, version: g.version })), temp: snap.gpuTemp, laptop: snap.laptop },
      displays: (snap.displays || []).map((x, i) => ({ n: i + 1, label: x.label, width: x.width, height: x.height, hz: x.hz, max: x.max })),
      mouse: snap.mouse ? { accel: !!snap.mouse[2] } : null,
      storage: storage(snap, this.games()),
      mode: { on: d.mode.on === true, apps: d.mode.apps.map((a) => ({ path: a.path, label: a.label })), max: APPS_MAX, active: this.active },
    };
  }
  /** What « Tout corriger » would change, exactly (shown before the player confirms): only the 1-click points that need it. */
  plan() {
    if (!this.last) return [];
    const { snap, items } = this.last; const out = [];
    for (const it of items) {
      if (it.action !== 'fix') continue;
      if (it.id === 'refresh') for (const x of it.screens.filter((y) => y.low)) out.push({ id: 'refresh', n: x.n, from: `${x.hz} Hz`, to: `${x.max} Hz` });
      else if (it.id === 'accel') out.push({ id: 'accel' });
      else if (it.id === 'power') { const hi = snap.power.plans.find((p) => p.guid === P_HIGH); out.push({ id: 'power', from: snap.power.name, to: hi ? hi.name : '' }); }
    }
    return out;
  }
  /** « Tout corriger » after the player confirmed: each 1-click point in turn; one refusal does not stop the others. */
  async fixAll() {
    const ids = [...new Set(this.plan().map((p) => p.id))]; const done = []; const failed = [];
    for (const id of ids) { try { await this.fix(id); done.push(id); } catch { failed.push(id); } }
    return { done, failed };
  }
  async check() {
    const raw = await this.sys.collect();
    if (raw && this.sys.gpuTemp) { try { raw.gpuTemp = await this.sys.gpuTemp(); } catch { raw.gpuTemp = null; } }
    const snap = snapshot(raw);
    const items = evaluate(snap, { drives: this.drives(), games: this.games(), now: this.now() });
    this.last = { snap, items };
    const d = this.data; d.issues = items.filter((i) => i.status === 'warn').length; d.at = this.now(); this.save();
    return this.last;
  }

  /** « Corriger »: saves the old value first, then changes the setting. Only for FIXABLE points that are 'warn'. */
  async fix(id) {
    if (!FIXABLE.includes(id)) throw new Error('Ce réglage se change dans Windows');
    const { snap, items } = await this.check(); // never act on an old reading
    const it = items.find((i) => i.id === id);
    if (!it || it.action !== 'fix') throw new Error('Ce réglage est déjà bon');
    const b = this.data.backup;
    if (id === 'refresh') {
      const low = snap.displays.filter((x) => x.hz < x.max - 1);
      if (!b.refresh || typeof b.refresh !== 'object') b.refresh = {};
      for (const x of low) if (!(x.name in b.refresh)) b.refresh[x.name] = x.hz;
      this.save();
      let done = 0; let err = null;
      for (const x of low) { try { await this.sys.setHz(x.name, x.max); done++; } catch (e) { err = e; if (b.refresh[x.name] === x.hz) delete b.refresh[x.name]; } }
      this.save();
      if (!done) throw err || new Error('Windows a refusé ce réglage');
    } else if (id === 'accel') {
      const had = Array.isArray(b.accel);
      if (!had) { b.accel = snap.mouse.slice(); this.save(); }
      try { await this.sys.setMouse([0, 0, 0]); } catch (e) { if (!had) { delete b.accel; this.save(); } throw e; }
    } else {
      const had = typeof b.power === 'string';
      if (!had) { b.power = snap.power.active; this.save(); }
      try { await this.sys.setPower(P_HIGH); } catch (e) { if (!had) { delete b.power; this.save(); } throw e; }
    }
    await this.check();
    return true;
  }
  /** « Annuler »: writes the saved value back, exactly, then forgets it. */
  async undo(id) {
    if (!this.canUndo(id)) throw new Error('Rien à annuler pour ce réglage');
    const b = this.data.backup;
    if (id === 'refresh') {
      let err = null;
      for (const [name, hz] of Object.entries(b.refresh)) { try { await this.sys.setHz(name, hz); delete b.refresh[name]; } catch (e) { err = e; } }
      if (!Object.keys(b.refresh).length) delete b.refresh;
      this.save();
      if (err) { await this.check(); throw err; }
    } else if (id === 'accel') { await this.sys.setMouse(b.accel.slice()); delete b.accel; this.save(); }
    else { await this.sys.setPower(b.power); delete b.power; this.save(); }
    await this.check();
    return true;
  }
  /** The address « Ouvrir le réglage Windows » / « Site du fabricant » opens; null when the key is not one of ours. */
  link(key) { return Object.prototype.hasOwnProperty.call(LINKS, key) ? LINKS[key] : null; }

  /* ---------------- Stockage ---------------- */
  /** Each drive split into Système / Applications / Jeux / Autres. Measured on demand (≈ 5 s), kept 10 minutes. */
  async usage(fresh = false) {
    if (!this.last) await this.check();
    const t = this.now();
    if (!fresh && this.use && t - this.use.at < 10 * 60000) return this.use.drives;
    const raw = this.sys.diskUse ? await this.sys.diskUse() : {};
    const drives = diskUsage(storage(this.last.snap, this.games()), raw, this.games());
    this.use = { at: t, drives };
    return drives;
  }

  /* ---------------- En direct ---------------- */
  /** Processor, memory and graphics card temperature now (the page asks every 2 s, only while « En direct » is shown). */
  async live() { return this.sys.live ? this.sys.live() : null; }
  /** The programs using the most right now that the player may close: never Windows, a launcher, a game or Linkgeek. */
  async hogs() {
    const out = [];
    for (const h of (this.sys.hogs ? await this.sys.hogs() : [])) {
      const a = cleanApp(h); if (!a || !this.allowed(a.path)) continue;
      if (SHARED.test(path.win32.basename(a.path).replace(/\.exe$/i, ''))) continue; // runtimes other apps are built on: never offered
      out.push({ ...a, cpu: Math.max(0, Math.round((Number(h.cpu) || 0) * 10) / 10), mb: Math.round((Number(h.mem) || 0) / 1024 ** 2), chosen: this.data.mode.apps.some((x) => x.path.toLowerCase() === a.path.toLowerCase()) });
      if (out.length >= 8) break;
    }
    return out;
  }
  /** « Fermer » on one program, after the player's click. Same protection as the Mode compétition. */
  async closeOne(p) {
    if (!this.allowed(p) || SHARED.test(path.win32.basename(String(p)).replace(/\.exe$/i, ''))) throw new Error('Cette appli ne peut pas être fermée ici');
    const closed = await this.sys.closeApps([cleanApp({ path: p }).path]);
    if (!closed.length) throw new Error('L\'appli ne s\'est pas fermée');
    return true;
  }

  /* ---------------- Mode compétition ---------------- */
  /** May this program be chosen? Never Windows, a launcher, a game, a Store app or Linkgeek. */
  allowed(p) {
    const a = cleanApp({ path: p }); if (!a) return false;
    const low = a.path.toLowerCase(); const base = path.win32.basename(low).replace(/\.exe$/, '');
    if (NEVER.test(base) || /^[a-z]:\\windows\\/.test(low) || low.includes('\\windowsapps\\')) return false;
    if (this.selfPath && low === this.selfPath.toLowerCase()) return false;
    return !this.gameDirs().some((d) => d && d.length > 3 && low.startsWith(d.toLowerCase().replace(/[\\/]+$/, '') + '\\'));
  }
  /** Apps open right now that may be chosen (one line per program). */
  async candidates() {
    const seen = new Set(); const out = [];
    for (const raw of await this.sys.openApps()) {
      const a = cleanApp(raw); if (!a || !this.allowed(a.path)) continue;
      const k = a.path.toLowerCase(); if (seen.has(k)) continue; seen.add(k);
      out.push({ ...a, chosen: this.data.mode.apps.some((x) => x.path.toLowerCase() === k) });
    }
    return out.sort((x, y) => x.label.localeCompare(y.label));
  }
  setMode({ on, add, remove } = {}) {
    const m = this.data.mode;
    if (typeof on === 'boolean') m.on = on;
    if (add) {
      const a = cleanApp(add);
      if (!a || !this.allowed(a.path)) throw new Error('Cette appli ne peut pas être choisie');
      if (!m.apps.some((x) => x.path.toLowerCase() === a.path.toLowerCase())) {
        if (m.apps.length >= APPS_MAX) throw new Error('Liste pleine');
        m.apps.push(a);
      }
    }
    if (typeof remove === 'string') m.apps = m.apps.filter((x) => x.path.toLowerCase() !== remove.toLowerCase());
    this.save();
  }
  /**
   * Called whenever the list of running games changes. A competitive game starts → closes the chosen apps that are open;
   * the last one stops → opens again the ones this mode closed (kept on disk, so a Linkgeek restart does not lose them).
   */
  async onRunning(runningIds) {
    if (this.busyMode) return null;
    const m = this.data.mode; const comp = new Set(this.competitiveIds());
    const playing = (runningIds || []).some((id) => comp.has(id));
    this.busyMode = true;
    try {
      if (playing && !this.active) {
        this.active = true;
        if (m.on !== true || !m.apps.length) return null;
        const closed = await this.sys.closeApps(m.apps.map((a) => a.path).filter((p) => this.allowed(p)));
        m.closed = [...new Set([...m.closed, ...closed])]; this.save();
        return { closed };
      }
      if (!playing && (this.active || m.closed.length)) {
        this.active = false;
        const again = m.closed.filter((p) => this.allowed(p)); m.closed = []; this.save();
        for (const p of again) this.sys.openApp(p);
        return { reopened: again };
      }
      return null;
    } finally { this.busyMode = false; }
  }
}

module.exports = { PcOpt, CHECKS, CATS, META, FIXABLE, LINKS, P_HIGH, APPS_MAX, GPU_HOT, NEVER, snapshot, evaluate, score, categories, storage, diskUsage, driverVersion, plans };
