/**
 * Twitch account link, launcher side. Everything sensitive happens in the Firebase functions
 * (firebase/functions/twitch.js): the launcher only sends the player's Firebase ID token and gets back
 * the code to type on twitch.tv, then the verified account (id, login, name, photo). No Twitch token,
 * no client secret ever reaches this PC.
 */
const KNOWN = ['auth', 'too_many', 'expired', 'denied', 'taken', 'busy', 'upstream'];

class TwitchLink {
  /**
   * @param {object} o
   * @param {() => ({databaseURL, projectId, functionsUrl}|null)} o.getConfig  Firebase project
   * @param {() => Promise<string>} o.getToken  Firebase ID token of the player signed in with Google
   */
  constructor(o) { Object.assign(this, o); }

  /** https://europe-west1-<project>.cloudfunctions.net/<name> (override: functionsUrl, or LINKGEEK_FUNCTIONS_URL for the tests). */
  url(name) {
    const c = this.getConfig();
    const base = process.env.LINKGEEK_FUNCTIONS_URL || (c && c.functionsUrl);
    if (base) return `${String(base).replace(/\/$/, '')}/${name}`;
    if (!c || !c.databaseURL) return null;
    let project = c.projectId;
    if (!project) {
      try { project = new URL(c.databaseURL).hostname.split('.')[0].replace(/-default-rtdb$/, ''); } catch { project = null; }
    }
    return project ? `https://europe-west1-${project}.cloudfunctions.net/${name}` : null;
  }

  /**
   * @returns {Promise<object>} the function's answer, or { error } with error one of KNOWN or
   * not_configured · not_signed_in · unavailable (function not deployed) · network
   */
  async call(name) {
    const url = this.url(name);
    if (!url) return { error: 'not_configured' };
    let token;
    try { token = await this.getToken(); } catch { return { error: 'not_signed_in' }; }
    if (!token) return { error: 'not_signed_in' };
    let r;
    try {
      r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(20000) });
    } catch { return { error: 'network' }; }
    if (r.status === 404) return { error: 'unavailable' };
    const j = await r.json().catch(() => null);
    if (!j) return { error: r.ok ? 'upstream' : 'unavailable' };
    if (j.error) return { error: KNOWN.includes(j.error) ? j.error : 'upstream' };
    return j;
  }

  /** { userCode, verifyUrl, expiresIn, interval } */
  start() { return this.call('twitchLinkStart'); }
  /** { pending: true, interval } until the player accepts, then { ok, twitch: { id, login, name, photo, at }, live } */
  poll() { return this.call('twitchLinkPoll'); }
  unlink() { return this.call('twitchUnlink'); }
}

/** Only well-formed values from the database reach the window. */
function cleanLink(t) {
  if (!t || typeof t !== 'object' || !/^\d{1,20}$/.test(String(t.id || '')) || !/^[a-z0-9_]{1,25}$/.test(String(t.login || ''))) return null;
  return {
    id: String(t.id), login: String(t.login), name: String(t.name || t.login).slice(0, 40),
    photo: typeof t.photo === 'string' && t.photo.startsWith('https://') ? t.photo : null, at: Number(t.at) || null,
  };
}
function cleanLive(l) {
  if (!l || typeof l !== 'object') return null;
  return {
    title: String(l.title || '').slice(0, 140), game: String(l.game || '').slice(0, 80), viewers: Math.max(0, Number(l.viewers) || 0),
    startedAt: Number(l.startedAt) || null, thumb: typeof l.thumb === 'string' && l.thumb.startsWith('https://') ? l.thumb : null, at: Number(l.at) || null,
  };
}

module.exports = { TwitchLink, cleanLink, cleanLive };
