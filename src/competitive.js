/**
 * Linkgeek — « Compétitif »: the tools for FPS players (Labo souris, Crosshair, Optimisation PC, Échauffement).
 *
 * This file holds what the four tools share:
 *   - the list of competitive games and how they are recognised in the library;
 *   - the « profil compétitif », kept on this PC only (store.data.competitive), never sent online:
 *       { dpi, games: { <key>: { sens, res, crosshair } } }
 *     filled once, reused by every tool.
 * Each tool adds its own data next to it (mouse, crosshairs, pc, warmup) in its own step.
 */
const SENS = require('./sens');
const AIM = require('./aim');
const LGTime = require('./lgtime'); // Linkgeek day: 1:00 → 1:00 (Paris time)

const GAMES = [
  { key: 'valorant', name: 'Valorant', names: ['valorant'] },
  { key: 'cs2', name: 'Counter-Strike 2', short: 'CS2', ids: ['steam:730'], names: ['counterstrike2', 'cs2'] },
  { key: 'fortnite', name: 'Fortnite', ids: ['epic:Fortnite'], names: ['fortnite'] },
  { key: 'apex', name: 'Apex Legends', short: 'Apex', ids: ['steam:1172470'], names: ['apexlegends'] },
  { key: 'overwatch', name: 'Overwatch 2', short: 'Overwatch 2', ids: ['steam:2357570'], names: ['overwatch2', 'overwatch'] },
  { key: 'r6', name: 'Rainbow Six Siege', short: 'R6 Siege', ids: ['steam:359550'], starts: ['tomclancysrainbowsixsiege', 'rainbowsixsiege'] },
];
const KEYS = GAMES.map((g) => g.key);
const XH_KEYS = [...KEYS, 'desktop']; // crosshairs: the games, and « Bureau » (drawn by Linkgeek on the screen)
const DPI_MIN = 50, DPI_MAX = 64000;
const SENS_MAX = 1000;
const NOT_THE_GAME = /test ?server|\bdemo\b|\bbeta\b|\bpbe\b|dedicated server|\bsdk\b|workshop tools/i;

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');

/** Which competitive game a library entry is (its key), or null. */
function gameKey(g) {
  if (!g || typeof g !== 'object') return null;
  const id = String(g.id || '');
  for (const c of GAMES) if (c.ids && c.ids.includes(id)) return c.key;
  const raw = String(g.name || '');
  if (NOT_THE_GAME.test(raw)) return null;
  const n = norm(raw);
  if (!n) return null;
  for (const c of GAMES) {
    if (c.names && c.names.includes(n)) return c.key;
    if (c.starts && c.starts.some((s) => n.startsWith(s))) return c.key;
  }
  return null;
}

/** DPI announced by the mouse: a whole number, or null. */
function cleanDpi(v) {
  if (v === null || v === '' || v === undefined) return null;
  const n = Math.round(Number(String(v).replace(',', '.')));
  return Number.isFinite(n) && n >= DPI_MIN && n <= DPI_MAX ? n : undefined;
}
/** In-game sensitivity: a positive number (4 decimals kept), or null. */
function cleanSens(v) {
  if (v === null || v === '' || v === undefined) return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) && n > 0 && n <= SENS_MAX ? Math.round(n * 10000) / 10000 : undefined;
}
/** Resolution « 1920x1080 » (also accepts ×, *, spaces), or null. */
function cleanRes(v) {
  if (v === null || v === '' || v === undefined) return null;
  const m = /^\s*(\d{3,5})\s*[x×*]\s*(\d{3,5})\s*$/i.exec(String(v));
  if (!m) return undefined;
  const w = Number(m[1]), h = Number(m[2]);
  return w >= 320 && w <= 15360 && h >= 200 && h <= 8640 ? `${w}x${h}` : undefined;
}
const fs = require('fs');
const path = require('path');
const XH = require('./crosshair');
const XH_MAX = 60;               // crosshairs kept in the library
const BG_MAX = 8;                // screenshots kept as preview backgrounds of the crosshair editor
const BG_BYTES = 3 * 1024 * 1024; // one of them, at most (the page shrinks it to 2560×1440 JPEG before sending)
const HISTORY_MAX = 50;          // reaction tests kept on the PC
const BOARD_CACHE_MS = 60 * 1000;
const AIM_HISTORY_MAX = 300;      // warm-up runs kept on the PC (progress curve)
const cleanId = (v) => (v === null || v === '' || v === undefined ? null : (/^[a-z0-9]{6,24}$/.test(String(v)) ? String(v) : undefined));

class Competitive {
  constructor({ store, online = null, isBlocked = () => false, now = () => Date.now(), onRun = () => {}, dir = null }) {
    this.store = store; this.online = online; this.isBlocked = isBlocked; this.now = now; this.onRun = onRun;
    this.dir = dir; // the Linkgeek data folder (imported preview backgrounds are files there)
    this.aimPending = null; this.aimBoards = {};
    this.board = null; this.boardAt = 0;
  }

  get me() { return this.online && this.online.session ? this.online.session.uid : null; }

  /** Labo souris data, on this PC: { polling, stability, pollingAt, realDpi, dpiAt, screenHz, screenAt, reaction: { bestAvg, best, history } } */
  get mouse() {
    const c = this.local;
    if (!c.mouse || typeof c.mouse !== 'object') c.mouse = {};
    const m = c.mouse;
    if (!m.reaction || typeof m.reaction !== 'object') m.reaction = {};
    if (!Array.isArray(m.reaction.history)) m.reaction.history = [];
    return m;
  }

  get local() {
    const d = this.store.data;
    if (!d.competitive || typeof d.competitive !== 'object') d.competitive = {};
    const c = d.competitive;
    if (!c.games || typeof c.games !== 'object') c.games = {};
    return c;
  }

  /** What the page shows: the profile, the games (with the library entry when installed) and the tools' summaries. */
  state(library = []) {
    const c = this.local;
    const owned = {}; const byGame = {};
    for (const g of library || []) {
      const k = gameKey(g);
      if (!k) continue;
      byGame[g.id] = k;
      if (!owned[k] || (g.playtimeSec || 0) > (owned[k].playtimeSec || 0)) owned[k] = g; // the copy that is really played
    }
    const xhIds = new Set(this.crosshairs.map((x) => x.id));
    const games = GAMES.map((g) => {
      const p = c.games[g.key] || {};
      const lib = owned[g.key];
      return { key: g.key, name: g.name, short: g.short || g.name, gameId: lib ? lib.id : null, cover: lib ? (lib.cover || null) : null,
        sens: typeof p.sens === 'number' ? p.sens : null, res: p.res || null, crosshair: xhIds.has(p.crosshair) ? p.crosshair : null };
    });
    const mouse = this.mouse;
    const rh = mouse.reaction.history.filter((x) => x && typeof x.avg === 'number');
    const pc = c.pc && typeof c.pc === 'object' ? c.pc : {};
    const warm = this.warmState();
    return {
      dpi: typeof c.dpi === 'number' ? c.dpi : null,
      games, byGame,
      tools: {
        mouse: { realDpi: typeof mouse.realDpi === 'number' ? mouse.realDpi : null, polling: typeof mouse.polling === 'number' ? mouse.polling : null },
        crosshair: { count: this.crosshairs.length },
        pc: { issues: typeof pc.issues === 'number' ? pc.issues : null },
        warmup: { pct: warm.pct },
      },
      mouse: {
        polling: typeof mouse.polling === 'number' ? mouse.polling : null,
        pollingHz: typeof mouse.pollingHz === 'number' ? mouse.pollingHz : null,
        stability: typeof mouse.stability === 'number' ? mouse.stability : null,
        realDpi: typeof mouse.realDpi === 'number' ? mouse.realDpi : null,
        screenHz: typeof mouse.screenHz === 'number' ? mouse.screenHz : null,
        reaction: {
          bestAvg: typeof mouse.reaction.bestAvg === 'number' ? mouse.reaction.bestAvg : null,
          best: typeof mouse.reaction.best === 'number' ? mouse.reaction.best : null,
          count: rh.length,
          history: rh.slice(-12).map((x) => ({ at: x.at, avg: x.avg, best: x.best })),
        },
      },
      warmup: warm,
      crosshairs: this.crosshairs.map((x) => ({ id: x.id, name: x.name, game: x.game, v: x.v, at: x.at, tags: XH.cleanTags(x.tags) })),
      crosshairMax: XH_MAX,
      // imported preview backgrounds: the picture is read by the window through the app's own nexus-img: protocol
      backgrounds: this.backgrounds.filter((b) => fs.existsSync(this.bgFile(b.id))).map((b) => ({ id: b.id, w: b.w, h: b.h, c: b.c,
        url: 'nexus-img://local/?p=' + encodeURIComponent(this.bgFile(b.id)).replace(/'/g, '%27') + '&v=' + b.at })),
      backgroundMax: BG_MAX,
      online: !!this.me,
      limits: { dpiMin: DPI_MIN, dpiMax: DPI_MAX },
    };
  }

  /** The crosshair library (local only). Entries that no longer pass the checks are dropped. */
  get crosshairs() {
    const c = this.local;
    if (!Array.isArray(c.crosshairs)) c.crosshairs = [];
    c.crosshairs = c.crosshairs.filter((x) => x && typeof x === 'object' && cleanId(x.id) && XH_KEYS.includes(x.game) && typeof x.name === 'string' && x.v && typeof x.v === 'object');
    return c.crosshairs;
  }

  /** Screenshots imported as backgrounds of the crosshair preview: [{ id, w, h, c (colour at the centre), at }].
   *  The pictures are files of the Linkgeek data folder; nothing of this is ever sent online. */
  get backgrounds() {
    const c = this.local;
    if (!Array.isArray(c.xhBgs)) c.xhBgs = [];
    c.xhBgs = c.xhBgs.filter((b) => b && typeof b === 'object' && cleanId(b.id) && b.w > 0 && b.h > 0);
    return c.xhBgs;
  }
  bgFile(id) { return path.join(this.dir || '', 'crosshair-backgrounds', id + '.jpg'); }
  /** { data: 'data:image/jpeg;base64,…', w, h, c } → the id of the new background. */
  backgroundAdd(input) {
    const p = input && typeof input === 'object' ? input : {};
    if (!this.dir) throw new Error('Import impossible');
    const list = this.backgrounds;
    if (list.length >= BG_MAX) throw new Error('Tu as déjà 8 fonds importés : supprimes-en un.');
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(typeof p.data === 'string' ? p.data : '');
    const buf = m ? Buffer.from(m[1], 'base64') : null;
    const w = Math.round(Number(p.w)); const h = Math.round(Number(p.h));
    if (!buf || buf.length < 100 || buf.length > BG_BYTES || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff
      || !(w >= 64 && w <= 3840 && h >= 64 && h <= 2160)) throw new Error('Image illisible');
    const id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    fs.mkdirSync(path.dirname(this.bgFile(id)), { recursive: true });
    fs.writeFileSync(this.bgFile(id), buf);
    list.push({ id, w, h, c: XH.cleanHex(p.c) || '#808080', at: this.now() });
    this.store.save();
    return id;
  }
  backgroundDelete(id) {
    const list = this.backgrounds; const i = list.findIndex((b) => b.id === id);
    if (i < 0) throw new Error('Fond inconnu');
    list.splice(i, 1);
    try { fs.unlinkSync(this.bgFile(id)); } catch { /* already gone */ }
    this.store.save();
  }

  /** Creates (no id) or updates a crosshair: { id?, name, game, v, tags? }. Returns its id. Tags not given are kept. */
  crosshairSave(input) {
    const p = input && typeof input === 'object' ? input : {};
    const list = this.crosshairs;
    const game = String(p.game || '');
    if (!XH_KEYS.includes(game)) throw new Error('Jeu inconnu');
    const name = XH.cleanName(p.name);
    if (!name) throw new Error('Donne un nom à ton viseur');
    const v = XH.clean(game, p.v);
    if (!v) throw new Error('Viseur invalide');
    const id = cleanId(p.id);
    if (id) {
      const cur = list.find((x) => x.id === id);
      if (!cur) throw new Error('Viseur inconnu');
      if (cur.game !== game) this.unfavourite(id);
      Object.assign(cur, { name, game, v, at: Date.now(), tags: XH.cleanTags('tags' in p ? p.tags : cur.tags) });
      this.store.save();
      return id;
    }
    if (list.length >= XH_MAX) throw new Error('Ta bibliothèque de viseurs est pleine');
    const nid = 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    list.push({ id: nid, name, game, v, at: Date.now(), tags: XH.cleanTags(p.tags) });
    this.store.save();
    return nid;
  }

  crosshairDuplicate(id) {
    const cur = this.crosshairs.find((x) => x.id === id);
    if (!cur) throw new Error('Viseur inconnu');
    return this.crosshairSave({ name: XH.cleanName(cur.name.slice(0, XH.NAME_MAX - 8) + ' (copie)'), game: cur.game, v: cur.v, tags: cur.tags });
  }

  /** A new name, without touching the crosshair nor its place in the list. */
  crosshairRename(id, name) {
    const cur = this.crosshairs.find((x) => x.id === id);
    if (!cur) throw new Error('Viseur inconnu');
    const nm = XH.cleanName(name);
    if (!nm) throw new Error('Donne un nom à ton viseur');
    cur.name = nm; this.store.save();
  }

  /** The tags of a crosshair (a few short words, see XH.cleanTags). */
  crosshairTags(id, tags) {
    const cur = this.crosshairs.find((x) => x.id === id);
    if (!cur) throw new Error('Viseur inconnu');
    cur.tags = XH.cleanTags(tags); this.store.save();
  }

  crosshairDelete(id) {
    const list = this.crosshairs; const i = list.findIndex((x) => x.id === id);
    if (i < 0) throw new Error('Viseur inconnu');
    list.splice(i, 1);
    this.unfavourite(id);
    this.store.save();
  }

  /** Makes a crosshair the favourite of its own game (on = false removes it). */
  crosshairFavourite(id, on = true) {
    const cur = this.crosshairs.find((x) => x.id === id);
    if (!cur) throw new Error('Viseur inconnu');
    this.set({ game: { key: cur.game, crosshair: on ? id : null } });
  }

  unfavourite(id) {
    const games = this.local.games;
    for (const k of Object.keys(games)) if (games[k] && games[k].crosshair === id) { delete games[k].crosshair; if (!Object.keys(games[k]).length) delete games[k]; }
  }

  /** patch: { dpi } and/or { game: { key, sens, res, crosshair } } — only the fields given are changed. */
  set(patch) {
    const c = this.local;
    const p = patch && typeof patch === 'object' ? patch : {};
    if ('dpi' in p) {
      const v = cleanDpi(p.dpi);
      if (v === undefined) throw new Error(`Le DPI doit être entre ${DPI_MIN} et ${DPI_MAX}`);
      if (v === null) delete c.dpi; else c.dpi = v;
    }
    if (p.game && typeof p.game === 'object') {
      const key = String(p.game.key || '');
      if (!KEYS.includes(key)) throw new Error('Jeu inconnu');
      const cur = c.games[key] && typeof c.games[key] === 'object' ? c.games[key] : {};
      const put = (field, v, msg) => { if (v === undefined) throw new Error(msg); if (v === null) delete cur[field]; else cur[field] = v; };
      if ('sens' in p.game) put('sens', cleanSens(p.game.sens), 'La sensibilité doit être un nombre positif');
      if ('res' in p.game) put('res', cleanRes(p.game.res), 'Écris la résolution comme 1920x1080');
      if ('crosshair' in p.game) {
        const xid = cleanId(p.game.crosshair);
        put('crosshair', xid && !this.crosshairs.some((x) => x.id === xid && x.game === key) ? undefined : xid, 'Viseur inconnu');
      }
      if (Object.keys(cur).length) c.games[key] = cur; else delete c.games[key];
    }
    this.store.save();
  }

  /** A finished mouse or screen test. patch: { polling: { hz, nominal, stability } } | { realDpi } | { screenHz } */
  saveMouse(patch) {
    const m = this.mouse; const p = patch && typeof patch === 'object' ? patch : {};
    const now = Date.now();
    if (!(p.polling && typeof p.polling === 'object') && !('realDpi' in p) && !('screenHz' in p)) throw new Error('Mesure invalide');
    if (p.polling && typeof p.polling === 'object') {
      const hz = Math.round(Number(p.polling.hz)); const nominal = Number(p.polling.nominal); const st = Math.round(Number(p.polling.stability));
      if (!(hz >= 30 && hz <= 20000) || !SENS.POLLING_STEPS.includes(nominal) || !(st >= 0 && st <= 100)) throw new Error('Mesure invalide');
      m.polling = nominal; m.pollingHz = hz; m.stability = st; m.pollingAt = now;
    }
    if ('realDpi' in p) {
      const v = cleanDpi(p.realDpi);
      if (!v) throw new Error('Mesure invalide');
      m.realDpi = v; m.dpiAt = now;
    }
    if ('screenHz' in p) {
      const v = Math.round(Number(p.screenHz));
      if (!(v >= 10 && v <= 1000)) throw new Error('Mesure invalide');
      m.screenHz = v; m.screenAt = now;
    }
    this.store.save();
  }

  /**
   * A finished reaction test (5 trials). Kept on the PC; the best average is also published for the
   * friends' ranking when the player is signed in (aim/{uid}/reaction, capped by the server rules).
   */
  async addReaction(trials) {
    const st = SENS.reactionStats(trials);
    if (!st) throw new Error('Test invalide');
    const r = this.mouse.reaction;
    const record = !(typeof r.bestAvg === 'number') || st.avg < r.bestAvg;
    r.history.push({ at: Date.now(), avg: st.avg, best: st.best });
    if (r.history.length > HISTORY_MAX) r.history.splice(0, r.history.length - HISTORY_MAX);
    if (record) r.bestAvg = st.avg;
    if (!(typeof r.best === 'number') || st.best < r.best) r.best = st.best;
    this.store.save();
    let published = false;
    if (this.me && (record || !r.publishedAt)) published = await this.publishReaction();
    return { avg: st.avg, best: st.best, record, published };
  }

  /** Sends my best average (and best single time) to my friends' ranking. */
  async publishReaction() {
    const me = this.me; const r = this.mouse.reaction;
    if (!me || typeof r.bestAvg !== 'number') return false;
    const body = { ms: r.bestAvg, best: Math.min(r.best || r.bestAvg, r.bestAvg), at: this.online.now() };
    try { await this.online.db('PUT', `aim/${me}/reaction`, body); } catch { return false; }
    r.publishedAt = Date.now(); this.store.save(); this.boardAt = 0;
    return true;
  }

  /** Ranking between friends on the reaction test: best average first. Me included when I have a score. */
  async reactionBoard(force = false) {
    const me = this.me; const r = this.mouse.reaction;
    const mine = typeof r.bestAvg === 'number' ? [{ uid: me || 'me', me: true, ms: r.bestAvg, best: r.best || r.bestAvg }] : [];
    if (!me) return { online: false, rows: mine };
    if (!force && this.board && Date.now() - this.boardAt < BOARD_CACHE_MS) return this.board;
    const friends = (this.online.snapshot.friends || []).filter((f) => !this.isBlocked(f.uid));
    const rows = [...mine];
    await Promise.all(friends.map(async (f) => {
      const v = await this.online.db('GET', `aim/${f.uid}/reaction`).catch(() => null);
      const ms = Math.round(Number(v && v.ms)); const best = Math.round(Number(v && v.best));
      if (!(ms >= 120 && ms <= SENS.REACTION_MAX)) return; // same limits as the server rules
      rows.push({ uid: f.uid, name: f.name, photo: f.photo || null, ms, best: best >= SENS.REACTION_MIN && best <= ms ? best : ms });
    }));
    rows.sort((a, b) => a.ms - b.ms || a.best - b.best);
    this.board = { online: true, rows: rows.slice(0, 50) }; this.boardAt = Date.now();
    return this.board;
  }

  /* ---------------- Échauffement (Aim Trainer) ---------------- */
  /** Warm-up data, on this PC: { best: { ex: { score, acc, rt, at } }, history: [{ at, ex, score, acc, rt }], day, runs: [ex…], published: { ex: at } } */
  get warm() {
    const c = this.local;
    if (!c.warmup || typeof c.warmup !== 'object') c.warmup = {};
    const w = c.warmup;
    if (!w.best || typeof w.best !== 'object') w.best = {};
    if (!Array.isArray(w.history)) w.history = [];
    if (!Array.isArray(w.runs)) w.runs = [];
    if (!w.published || typeof w.published !== 'object') w.published = {};
    return w;
  }
  /** Aim challenges are offered to players who own a competitive FPS or already used the trainer. */
  aimEligible(games) { return this.warm.history.length > 0 || this.state(games).games.some((g) => g.gameId); }
  /** Today's runs (the list empties when the Linkgeek day changes, at 1:00). */
  todayRuns() { const w = this.warm; return w.day === LGTime.dayKey(this.now()) ? w.runs.filter((x) => AIM.EX_IDS.includes(x)) : []; }
  bestScores() { const b = {}; for (const ex of AIM.EX_IDS) { const v = this.warm.best[ex]; b[ex] = v && typeof v.score === 'number' ? v.score : 0; } return b; }
  /** What the page shows for the warm-up. */
  warmState() {
    const w = this.warm; const runs = this.todayRuns(); const best = this.bestScores();
    const hist = w.history.filter((h) => h && AIM.EX_IDS.includes(h.ex) && typeof h.score === 'number');
    return {
      pct: AIM.gauge(runs), runsToday: runs.length, doneToday: [...new Set(runs)],
      best: Object.fromEntries(AIM.EX_IDS.map((ex) => [ex, w.best[ex] && typeof w.best[ex].score === 'number' ? { score: w.best[ex].score, acc: w.best[ex].acc, rt: w.best[ex].rt || null, at: w.best[ex].at } : null])),
      rank: AIM.rank(AIM.rating(best)), total: hist.length,
      history: hist.slice(-120).map((h) => ({ at: h.at, ex: h.ex, score: h.score, acc: h.acc })),
    };
  }
  /** A run starts: remembered here so a result can only be saved after the exercise really lasted its time. */
  aimStart(ex) {
    if (!AIM.EXERCISES[ex]) throw new Error('Exercice inconnu');
    this.aimPending = { ex, at: this.now() };
    return { ex, dur: AIM.EXERCISES[ex].dur };
  }
  /** A run ends: checks it, keeps it, fills the gauge, and sends a new best to the friends' ranking. */
  async aimFinish(ex, raw) {
    const pend = this.aimPending; this.aimPending = null;
    const E = AIM.EXERCISES[ex];
    const elapsed = pend && pend.ex === ex ? (this.now() - pend.at) / 1000 : -1;
    if (!E || elapsed < E.dur * 0.95 || elapsed > E.dur + 300) throw new Error('Exercice non terminé');
    const r = AIM.result(ex, raw);
    if (!r) throw new Error('Résultat invalide');
    const w = this.warm; const at = this.now();
    const before = AIM.rank(AIM.rating(this.bestScores())); const pctBefore = AIM.gauge(this.todayRuns());
    w.history.push({ at, ex, score: r.score, acc: r.acc, rt: r.rt });
    if (w.history.length > AIM_HISTORY_MAX) w.history.splice(0, w.history.length - AIM_HISTORY_MAX);
    const record = !(w.best[ex] && w.best[ex].score >= r.score) && r.score > 0;
    if (record) w.best[ex] = { score: r.score, acc: r.acc, rt: r.rt, at };
    const day = LGTime.dayKey(at);
    if (w.day !== day) { w.day = day; w.runs = []; }
    w.runs.push(ex);
    this.store.save();
    const after = AIM.rank(AIM.rating(this.bestScores())); const pct = AIM.gauge(this.todayRuns());
    let published = false;
    if (this.me && (record || (!w.published[ex] && w.best[ex]))) published = await this.publishAim(ex);
    try { this.onRun({ ex, warmed: pct >= 100 && pctBefore < 100 }); } catch {}
    return { ...r, record, pct, rank: after, rankUp: after.index > before.index, published };
  }
  /** Sends my best score of one exercise to my friends' ranking. */
  async publishAim(ex) {
    const me = this.me; const b = this.warm.best[ex];
    if (!me || !AIM.EXERCISES[ex] || !b || !(b.score > 0)) return false;
    const body = { score: Math.min(AIM.EXERCISES[ex].cap, Math.round(b.score)), acc: Math.max(0, Math.min(100, Math.round(b.acc || 0))), at: this.online.now() };
    try { await this.online.db('PUT', `aim/${me}/ex/${ex}`, body); } catch { return false; }
    this.warm.published[ex] = Date.now(); this.store.save(); delete this.aimBoards[ex];
    return true;
  }
  /** Ranking between friends for one exercise: best score first. Me included when I have a score. */
  async aimBoard(ex, force = false) {
    const E = AIM.EXERCISES[ex]; if (!E) return { online: false, rows: [] };
    const me = this.me; const b = this.warm.best[ex];
    const mine = b && b.score > 0 ? [{ uid: me || 'me', me: true, score: b.score, acc: b.acc || 0 }] : [];
    if (!me) return { online: false, rows: mine };
    const c = this.aimBoards[ex];
    if (!force && c && Date.now() - c.at < BOARD_CACHE_MS) return c.board;
    const friends = (this.online.snapshot.friends || []).filter((f) => !this.isBlocked(f.uid));
    const rows = [...mine];
    await Promise.all(friends.map(async (f) => {
      const v = await this.online.db('GET', `aim/${f.uid}/ex/${ex}`).catch(() => null);
      const score = Number(v && v.score); const acc = Number(v && v.acc);
      if (!Number.isInteger(score) || score < 1 || score > E.cap) return; // same limits as the server rules
      rows.push({ uid: f.uid, name: f.name, photo: f.photo || null, score, acc: acc >= 0 && acc <= 100 ? Math.round(acc) : 0 });
    }));
    rows.sort((a, z) => z.score - a.score || z.acc - a.acc);
    const board = { online: true, rows: rows.slice(0, 50) };
    this.aimBoards[ex] = { board, at: Date.now() };
    return board;
  }

  /** What « supprimer mon compte en ligne » must erase. */
  deletePaths() { return this.me ? [`aim/${this.me}`] : []; }
}

module.exports = { Competitive, GAMES, gameKey, cleanDpi, cleanSens, cleanRes, DPI_MIN, DPI_MAX };
