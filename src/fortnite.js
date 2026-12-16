/**
 * Tracker: Fortnite stats of any player (like Fortnite Tracker).
 * The fortnite-api.com key lives on the server: the launcher calls the
 * Firebase function `fortniteStats` (firebase/functions/index.js) with the
 * player's Firebase ID token. Only the searched name, platform and period are
 * sent. Answers are kept 2 minutes in memory; the last searches are saved.
 */
const MEM_MS = 2 * 60 * 1000;
const RECENT_MAX = 8;
const TYPES = ['epic', 'psn', 'xbl'];
const WINDOWS = ['season', 'lifetime'];
const KNOWN = ['auth', 'too_many', 'private', 'not_found', 'invalid_name', 'busy', 'upstream'];

class FortniteTracker {
  /**
   * @param {object} o
   * @param {object} o.store
   * @param {() => ({apiKey, databaseURL, projectId, statsUrl}|null)} o.getConfig  Firebase project
   * @param {() => Promise<string>} o.getToken  Firebase ID token of the signed-in player
   */
  constructor(o) {
    Object.assign(this, o);
    this.mem = new Map();
  }

  /** https://europe-west1-<project>.cloudfunctions.net/fortniteStats, or statsUrl from online-config.json. */
  url() {
    if (process.env.LINKGEEK_STATS_URL) return process.env.LINKGEEK_STATS_URL;
    const c = this.getConfig();
    if (!c || !c.databaseURL) return null;
    if (c.statsUrl) return c.statsUrl;
    let project = c.projectId;
    if (!project) {
      try { project = new URL(c.databaseURL).hostname.split('.')[0].replace(/-default-rtdb$/, ''); } catch { project = null; }
    }
    return project ? `https://europe-west1-${project}.cloudfunctions.net/fortniteStats` : null;
  }

  recent() {
    const r = this.store.data.trackerRecent;
    return Array.isArray(r) ? r : [];
  }

  remember(name, accountType) {
    const list = this.recent().filter((x) => !(x.name.toLowerCase() === name.toLowerCase() && x.accountType === accountType));
    list.unshift({ name, accountType });
    this.store.data.trackerRecent = list.slice(0, RECENT_MAX);
    this.store.save();
  }

  clearRecent() {
    this.store.data.trackerRecent = [];
    this.store.save();
    return [];
  }

  /**
   * @returns {Promise<{ok: true, data, timeWindow, accountType, cachedAt} | {error: string}>}
   * error: not_configured · not_signed_in · unavailable · network · one of KNOWN
   */
  async search(q) {
    const name = String((q && q.name) || '').trim().slice(0, 64);
    if (!name) return { error: 'invalid_name' };
    const accountType = TYPES.includes(q.accountType) ? q.accountType : 'epic';
    const timeWindow = WINDOWS.includes(q.timeWindow) ? q.timeWindow : 'lifetime';
    const key = `${name.toLowerCase()}|${accountType}|${timeWindow}`;
    const hit = this.mem.get(key);
    if (hit && Date.now() - hit.at < MEM_MS) return hit.body;

    const base = this.url();
    if (!base) return { error: 'not_configured' };
    let token;
    try { token = await this.getToken(); } catch { return { error: 'not_signed_in' }; }
    if (!token) return { error: 'not_signed_in' };

    let r;
    try {
      r = await fetch(`${base}?${new URLSearchParams({ name, accountType, timeWindow })}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      return { error: 'network' };
    }
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !j.ok) {
      const code = j && KNOWN.includes(j.error) ? j.error : 'unavailable'; // no JSON = the function is not deployed
      return { error: code };
    }
    const body = { ok: true, data: j.data, timeWindow: j.timeWindow, accountType: j.accountType, cachedAt: j.cachedAt || Date.now() };
    this.mem.set(key, { at: Date.now(), body });
    if (this.mem.size > 50) this.mem.delete(this.mem.keys().next().value);
    this.remember((j.data && j.data.account && j.data.account.name) || name, accountType);
    return body;
  }
}

module.exports = { FortniteTracker };
