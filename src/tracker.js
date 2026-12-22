const { execFile } = require('child_process');
const path = require('path');

const INTERVAL_MS = 20000;
const MIN_SESSION_MS = 30000; // shorter ones are not kept
// Ignore helpers that live in game folders but aren't the game itself
const IGNORED_EXE = /(crashhandler|crashreport|unitycrashhandler|easyanticheat|battleye|uninstall|setup|redist|vc_redist|dxsetup)/i;

// Games that stay in the tray, without a window, when nobody plays: Roblox even starts itself there after an
// update (--launch-to-tray). They only count with a window. Not a rule for every game: the window of a Store
// game belongs to Windows, not to the game.
const TRAY_EXE = /^robloxplayerbeta\.exe$/i;

/** The lines « 1|path » (has a window) or « 0|path » printed below → [{ window, path }] */
const parseProcesses = (text) => String(text || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => /^[01]\|./.test(l))
  .map((l) => ({ window: l[0] === '1', path: l.slice(2) }));

function listProcesses() {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      "Get-Process | Where-Object Path | ForEach-Object { '{0}|{1}' -f [int]($_.MainWindowHandle -ne 0), $_.Path }"],
    { windowsHide: true, maxBuffer: 1 << 24 }, (err, stdout) => {
      if (err) return resolve([]);
      resolve(parseProcesses(stdout));
    });
  });
}

/**
 * Detects running games by matching process executable paths against each
 * game's install folder. Works whatever the game was launched from.
 */
class Tracker {
  constructor(store, getGames, onChange, list = listProcesses) {
    this.store = store;
    this.getGames = getGames;
    this.onChange = onChange;
    this.listProcesses = list; // the tests give their own
    this.running = new Map(); // gameId -> { start, lastTick }
    this.timer = null;
    this.recover();
  }

  /**
   * Games being played are also written in store.data.openSessions at each tick. Whatever is still there when
   * Linkgeek starts was being played when it stopped without warning (crash, power cut, killed): it becomes a
   * session that ends the last time the game was seen (20 s are lost at most).
   */
  recover() {
    const open = this.store.data.openSessions;
    this.store.data.openSessions = {};
    if (!open || typeof open !== 'object') return;
    for (const [id, r] of Object.entries(open)) {
      if (r && Number.isFinite(r.start) && Number.isFinite(r.lastTick) && r.lastTick <= Date.now()) this.addSession(id, r.start, r.lastTick);
    }
    if (Object.keys(open).length) this.store.save();
  }

  addSession(gameId, start, end) {
    if (!(end - start >= MIN_SESSION_MS)) return;
    const list = this.store.data.sessions;
    list.push({ gameId, start, end });
    if (list.length > 5000) list.splice(0, 1000);
  }

  start() {
    this.tick();
    this.timer = setInterval(() => this.tick(), INTERVAL_MS);
  }

  stop() {
    clearInterval(this.timer);
    const now = Date.now();
    for (const id of [...this.running.keys()]) this.finish(id, now, true);
    this.store.flush();
  }

  async tick() {
    const games = this.getGames().filter((g) => g.installDir && g.installDir.length > 3);
    if (!games.length) return;
    const procs = (await this.listProcesses())
      .filter((p) => !IGNORED_EXE.test(path.basename(p.path)) && (p.window || !TRAY_EXE.test(path.basename(p.path))))
      .map((p) => p.path.toLowerCase());

    const now = Date.now();
    const active = new Set();
    for (const g of games) {
      const dir = g.installDir.toLowerCase().replace(/[\\/]+$/, '') + '\\';
      if (procs.some((p) => p.startsWith(dir))) active.add(g.id);
    }

    let changed = false;
    for (const id of active) {
      const t = this.store.data.tracked[id] || (this.store.data.tracked[id] = { seconds: 0, lastPlayed: 0 });
      const r = this.running.get(id);
      if (r) {
        t.seconds += Math.min(now - r.lastTick, INTERVAL_MS * 3) / 1000;
        r.lastTick = now;
      } else {
        this.running.set(id, { start: now, lastTick: now });
        changed = true;
      }
      t.lastPlayed = now;
      const { start, lastTick } = this.running.get(id);
      this.store.data.openSessions[id] = { start, lastTick };
    }
    for (const id of [...this.running.keys()]) {
      if (!active.has(id)) { this.finish(id, now); changed = true; }
    }
    if (active.size || changed) this.store.save();
    if (changed) this.onChange([...this.running.keys()]);
  }

  finish(id, now, quitting = false) {
    const r = this.running.get(id);
    if (!r) return;
    this.running.delete(id);
    delete this.store.data.openSessions[id];
    const end = Math.max(r.lastTick, Math.min(now, r.lastTick + INTERVAL_MS));
    // Game closed within 30 s: secret trophy "Tout ça pour ça" (not when Linkgeek itself quits)
    if (!quitting && end - r.start < MIN_SESSION_MS) this.store.data.quickSessions = (this.store.data.quickSessions || 0) + 1;
    this.addSession(id, r.start, end);
  }

  runningIds() { return [...this.running.keys()]; }
}

module.exports = { Tracker, parseProcesses, listProcesses };
