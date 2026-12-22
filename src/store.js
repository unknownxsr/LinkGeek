/**
 * The player's data: %APPDATA%\Linkgeek\library.json, and its copies.
 *
 * - A file that exists but cannot be read is NEVER overwritten: it is renamed library.corrompu-DATE.json.
 *   Only a file that is not there, with no copy either, is a first launch.
 * - Copies, in the folder « sauvegardes »: library-derniere.json (the version before the last save) and
 *   library-AAAA-MM-JJ.json (the first save of each Linkgeek day, 7 days). Only valid text is copied.
 * - Every write goes to a .tmp file, forced onto the disk (fsync), then renamed: a power cut or a full disk
 *   leaves the old file whole.
 * See « Saved data » in docs/claude-details.md.
 */
const fs = require('fs');
const path = require('path');
const LGTime = require('./lgtime');

const DEFAULTS = {
  manual: [],        // games added by hand: { id, name, exePath, installDir, args }
  tracked: {},       // gameId -> { seconds, lastPlayed }
  sessions: [],      // { gameId, start, end }
  openSessions: {},  // gameId -> { start, lastTick } of the games being played (kept if Linkgeek stops without warning)
  favorites: [],
  hidden: [],
  sizes: {},         // gameId -> { bytes, at }
  overrides: {},     // gameId -> { name, cover }
  profile: {},       // { name, avatar (file path), top5: [gameId|null x5] }
  settings: { theme: 'classic', closeToTray: true, google: {} },
  account: null,     // Google account linked to the profile: { id, email, name, picture, linkedAt }
  collections: {     // id -> { name, ids: [gameId] }
    playing: { name: 'En cours', ids: [] },
    backlog: { name: 'À finir', ids: [] },
  },
  firstSeen: {},     // gameId -> first time the game was found
  coverCache: {},    // gameId -> { appid, at } (artwork found by name)
};

const COPIES = 'sauvegardes';
const LAST = 'library-derniere.json';
const DAY_FILE = /^library-\d{4}-\d{2}-\d{2}\.json$/;
const BEFORE_FILE = /^library-avant-restauration-[\d-]+\.json$/;
const kindOf = (name) => (name === LAST ? 'last' : DAY_FILE.test(name) ? 'day' : BEFORE_FILE.test(name) ? 'before' : null);
const DAYS_KEPT = 7;
const BEFORE_KEPT = 3;
const RETRY_MS = 30000;

// What belongs to this PC and its Google account: never exported, never replaced by a saved file. A file received
// from someone must not change the server Linkgeek talks to, nor who is signed in.
const OWN = ['account', 'onlineSession', 'membership', 'scanCache']; // scanCache: the games installed on this PC
const OWN_SETTINGS = ['google', 'firebase', 'adminHash'];
const OWN_PROFILE = ['twitch', 'links',      // verified accounts: the server says which ones
  'avatar', 'avatarV', 'avatarShare'];       // the picture is a file of this PC, deleted when another one is chosen
const ONLINE_CACHES = ['friendAvatars', 'friendBanners']; // friends' pictures: downloaded again when needed

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const sameKind = (def, v) => def === null || (Array.isArray(def) ? Array.isArray(v) : isObj(v));

/** Is this parsed JSON a Linkgeek library? Old versions had fewer fields: a missing one is not a defect. */
function isLibrary(d) {
  return isObj(d) && (d.tracked !== undefined || d.settings !== undefined)
    && ['tracked', 'sessions', 'settings'].every((k) => d[k] === undefined || sameKind(DEFAULTS[k], d[k]));
}

/** Saved data on top of the default values. */
function complete(raw) {
  const d = { ...structuredClone(DEFAULTS), ...raw };
  for (const [k, def] of Object.entries(DEFAULTS)) if (!sameKind(def, d[k])) d[k] = structuredClone(def);
  d.settings = { ...DEFAULTS.settings, ...(raw.settings || {}) };
  return d;
}

/** Reads a file: { state: 'absent' | 'bad' | 'ok', text, data, date, size, code }. */
function look(file, known) {
  let text; let st;
  try { text = fs.readFileSync(file, 'utf8'); st = fs.statSync(file); } catch (e) { return e.code === 'ENOENT' ? { state: 'absent' } : { state: 'bad', code: e.code }; }
  if (known !== undefined && text === known) return { state: 'ok', text };
  let data = null;
  try { data = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { /* cut, empty… */ }
  if (!isLibrary(data)) return { state: 'bad' };
  return { state: 'ok', text, data, date: Number.isFinite(data.savedAt) ? data.savedAt : Math.round(st.mtimeMs), size: st.size };
}

/** An antivirus or a backup program can hold a file for a moment: tries again before giving up. */
const LOCKED = new Set(['EBUSY', 'EPERM', 'EACCES']);
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function patiently(fn, tries = 4) {
  for (let i = 1; ; i++) {
    try { return fn(); } catch (e) { if (i >= tries || !LOCKED.has(e.code)) throw e; }
    pause(50);
  }
}

/** Safe write: the file is either the old one or the new one, never half of it. `ready` runs just before the change. */
function writeFile(file, text, ready) {
  const tmp = file + '.tmp';
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const fd = fs.openSync(tmp, 'w');
    try { fs.writeFileSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    if (ready) ready();
    patiently(() => fs.renameSync(tmp, file));
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch { /* not created */ }
    throw e;
  }
}

/** name.json, or name-2.json, name-3.json… when it is already taken. */
function freeName(dir, name) {
  for (let i = 1; ; i++) {
    const n = i === 1 ? `${name}.json` : `${name}-${i}.json`;
    if (!fs.existsSync(path.join(dir, n))) return n;
  }
}

/** Date (and time) of the player's PC, for a file name. */
function stamp(t, time = false) {
  const d = new Date(t); const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}${time ? `-${p(d.getHours())}${p(d.getMinutes())}` : ''}`;
}

/** The valid copies of a folder, the most recent first. */
function validCopies(dir) {
  let names = [];
  try { names = fs.readdirSync(path.join(dir, COPIES)); } catch { /* no copy yet */ }
  return names.filter(kindOf).map((id) => ({ id, kind: kindOf(id), ...look(path.join(dir, COPIES, id)) }))
    .filter((c) => c.state === 'ok').sort((a, b) => b.date - a.date);
}
const summary = (r) => ({ date: r.date, size: r.size, games: Object.keys(r.data.tracked || {}).length,
  seconds: Object.values(r.data.tracked || {}).reduce((n, g) => n + (Number(g && g.seconds) || 0), 0) });

class Store {
  constructor(dir, { now = Date.now } = {}) {
    this.dir = dir;
    this.file = path.join(dir, 'library.json');
    this.now = now;
    this.timer = null;
    this.onFail = null;  // called with the error at the first save that fails (full disk…)
    this.failed = null;  // why the last save failed (error code), null when it worked
    this.aside = null;   // name to give to the damaged library.json before anything is written in its place
    this.good = undefined; // last text known to be valid (read or written)
    this.closed = false; // a saved file was restored: the data in memory is the old one, it is not written any more

    let r = look(this.file);
    for (let i = 0; i < 10 && LOCKED.has(r.code); i++) { pause(50); r = look(this.file); }
    if (r.state === 'ok') { this.good = r.text; this.data = complete(r.data); return; }
    if (r.state === 'bad') this.aside = freeName(dir, 'library.corrompu-' + stamp(this.now()));
    const copy = validCopies(dir).find((c) => c.kind !== 'before');
    this.data = complete(copy ? copy.data : {});
    if (r.state === 'absent' && !copy) return; // first launch
    // told to the player at the next display (data:notice in main.js), kept until they have seen it
    this.data.recovery = { kind: copy ? 'restored' : 'lost', why: this.aside ? 'damaged' : 'missing', ...(copy ? { date: copy.date } : {}), ...(this.aside ? { file: this.aside } : {}) };
    this.flush();
  }

  /** Copies are there: a missing library.json is then not a first launch. */
  static hasCopies(dir) { return validCopies(dir).length > 0; }

  text() { return JSON.stringify({ ...this.data, savedAt: this.now() }); }

  save() {
    clearTimeout(this.timer);
    if (!this.closed) this.timer = setTimeout(() => this.flush(), 500);
  }

  /** Writes the data now. false: it could not be written (it is tried again a little later). */
  flush() {
    clearTimeout(this.timer);
    if (this.closed) return false;
    try {
      this.write(this.text());
      this.failed = null;
      return true;
    } catch (e) {
      console.error('store save failed', e);
      const first = !this.failed;
      this.failed = e.code || 'error';
      if (first && this.onFail) this.onFail(e);
      this.timer = setTimeout(() => this.flush(), RETRY_MS);
      if (this.timer.unref) this.timer.unref();
      return false;
    }
  }

  /** Replaces library.json by this text: the file already there is copied if it is good, put aside if it is damaged. */
  write(text) {
    writeFile(this.file, text, () => {
      const cur = look(this.file, this.good);
      if (cur.state === 'absent') { this.aside = null; return; }
      if (LOCKED.has(cur.code) && !this.aside) throw Object.assign(new Error('library.json is locked'), { code: cur.code });
      if (cur.state === 'ok' && !this.aside) return this.keepCopy(cur.text);
      const name = this.aside || freeName(this.dir, 'library.corrompu-' + stamp(this.now()));
      patiently(() => fs.renameSync(this.file, path.join(this.dir, name)));
      this.aside = null;
    });
    this.good = text;
  }

  /** Last good copy and copy of the day, from a text known to be valid. A failure here never stops the save. */
  keepCopy(text) {
    const dir = path.join(this.dir, COPIES);
    try {
      writeFile(path.join(dir, LAST), text);
      const day = LGTime.dayKey(this.now());
      if (this.day === day) return;
      const file = path.join(dir, `library-${day}.json`);
      if (look(file).state !== 'ok') writeFile(file, text);
      this.day = day;
      const days = fs.readdirSync(dir).filter((n) => DAY_FILE.test(n)).sort().reverse();
      for (const n of days.slice(DAYS_KEPT)) fs.unlinkSync(path.join(dir, n));
    } catch (e) { console.error('store copy failed', e); }
  }

  /** Paramètres → « Restaurer une sauvegarde »: [{ id, kind: 'last' | 'day' | 'before', date, size, games, seconds }] */
  copies() { return validCopies(this.dir).map((c) => ({ id: c.id, kind: c.kind, ...summary(c) })); }

  /** Reads a copy (its id) or a file picked by the player (its full path); throws if it is not a good save. */
  read(which) {
    const file = kindOf(which) ? path.join(this.dir, COPIES, which) : path.isAbsolute(which) ? which : null;
    const r = file ? look(file) : { state: 'bad' };
    if (r.state !== 'ok') throw new Error('Ce fichier n\'est pas une sauvegarde de Linkgeek, ou il est abîmé.');
    return { ...r, ...summary(r) };
  }

  /** « Exporter mes données »: everything but the account, the connection, the keys, the installed games and the friends' pictures. */
  exportTo(file) {
    const d = { ...this.data, settings: { ...this.data.settings }, profile: { ...this.data.profile } };
    for (const k of [...OWN, ...ONLINE_CACHES, 'recovery']) delete d[k];
    for (const k of OWN_SETTINGS) delete d.settings[k];
    for (const k of OWN_PROFILE) delete d.profile[k];
    writeFile(file, JSON.stringify({ ...d, savedAt: this.now() }));
  }

  /**
   * Puts a saved file in the place of the current data, which is kept first (« before » copy). From then on this
   * Store writes nothing: Linkgeek must restart to read the restored data.
   */
  restore(which) {
    const next = complete(this.read(which).data);
    const keep = (to, from, keys) => { for (const k of keys) if (from && from[k] !== undefined) to[k] = from[k]; else delete to[k]; };
    keep(next, this.data, OWN);
    keep(next.settings, this.data.settings, OWN_SETTINGS);
    keep(next.profile, this.data.profile, OWN_PROFILE);
    delete next.recovery;

    const dir = path.join(this.dir, COPIES);
    fs.mkdirSync(dir, { recursive: true });
    const before = freeName(dir, 'library-avant-restauration-' + stamp(this.now(), true));
    writeFile(path.join(dir, before), this.text());
    this.write(JSON.stringify({ ...next, savedAt: this.now() }));
    this.closed = true;
    clearTimeout(this.timer);
    try {
      const old = validCopies(this.dir).filter((c) => c.kind === 'before' && c.id !== before);
      for (const c of old.slice(BEFORE_KEPT - 1)) fs.unlinkSync(path.join(dir, c.id));
    } catch (e) { console.error('store copy not removed', e); }
  }

  toggle(listName, id) {
    const list = this.data[listName];
    const idx = list.indexOf(id);
    if (idx >= 0) list.splice(idx, 1); else list.push(id);
    this.save();
    return idx < 0;
  }
}

module.exports = { Store };
