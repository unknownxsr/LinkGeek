/**
 * Discord / Epic Games / YouTube account links, launcher side. Everything sensitive happens in the Firebase
 * functions (firebase/functions/links.js): the launcher sends the player's Firebase ID token, gets a sign-in
 * address, opens it in the browser, then waits for the verified account. No client secret and no Discord,
 * Epic or Google token ever reaches this PC (the service sends the player back to the server, not here).
 */
const { TwitchLink } = require('./twitch');

const PROVIDERS = ['discord', 'epic', 'youtube'];
const KNOWN = ['auth', 'too_many', 'expired', 'denied', 'taken', 'no_channel', 'not_configured', 'upstream', 'busy', 'private', 'not_found'];
/** The sign-in pages the launcher may open (the address comes from our server, checked anyway). */
const SIGN_IN = {
  discord: /^https:\/\/discord\.com\/oauth2\/authorize\?/,
  epic: /^https:\/\/www\.epicgames\.com\/id\/authorize\?/,
  youtube: /^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth\?/,
};

class AccountLinks extends TwitchLink {
  /** POST with a JSON body; same error codes as TwitchLink.call, plus not_configured when a link is off. */
  async call(name, body = {}) {
    const url = this.url(name);
    if (!url) return { error: 'not_configured' };
    let token;
    try { token = await this.getToken(); } catch { return { error: 'not_signed_in' }; }
    if (!token) return { error: 'not_signed_in' };
    let r;
    try {
      r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    } catch { return { error: 'network' }; }
    if (r.status === 404) return { error: 'not_configured' }; // not deployed yet: « bientôt disponible »
    const j = await r.json().catch(() => null);
    if (!j) return { error: r.ok ? 'upstream' : 'unavailable' };
    if (j.error) return { error: KNOWN.includes(j.error) ? j.error : 'upstream' };
    return j;
  }

  /** Which links are switched on (public answer, kept 5 minutes). [] when nothing is deployed yet. */
  async providers() {
    if (this.prov && Date.now() - this.prov.at < 5 * 60 * 1000) return this.prov.list;
    const url = this.url('linkProviders');
    if (!url) return [];
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
      const j = r.ok ? await r.json().catch(() => null) : null;
      const list = r.status === 404 ? [] : (j && Array.isArray(j.providers) ? j.providers.filter((p) => PROVIDERS.includes(p)) : null);
      if (list) this.prov = { at: Date.now(), list };
      return list || [];
    } catch { return (this.prov && this.prov.list) || []; }
  }

  /** { state, url, expiresIn, join } — url is checked before being opened. */
  async start(provider, opts = {}) {
    if (!PROVIDERS.includes(provider)) return { error: 'not_configured' };
    const r = await this.call('linkStart', { provider, join: opts.join !== false, lang: opts.lang || 'fr' });
    if (r && !r.error && !(SIGN_IN[provider].test(String(r.url || '')) && /^[a-f0-9]{48}$/.test(String(r.state || '')))) return { error: 'upstream' };
    return r;
  }
  /** { pending: true } until the player has finished in the browser, then { ok, provider, link, joined } */
  poll(state) { return this.call('linkPoll', { state }); }
  unlink(provider) { return this.call('linkUnlink', { provider }); }
  /** Fortnite summary of a linked Epic account (mine, or a friend's). */
  epicStats(uid) { return this.call('epicStats', uid ? { uid } : {}); }
}

/* ---- Only well-formed values from the database reach the window ---- */
const ID_RE = { discord: /^\d{15,22}$/, epic: /^[a-f0-9]{32}$/, youtube: /^UC[A-Za-z0-9_-]{22}$/ };
function cleanAccount(p, a) {
  if (!a || typeof a !== 'object' || !ID_RE[p] || !ID_RE[p].test(String(a.id || ''))) return null;
  const out = { id: String(a.id), name: String(a.name || '').slice(0, 60) || String(a.id).slice(0, 8), at: Number(a.at) || null };
  if (p === 'youtube') {
    out.photo = typeof a.photo === 'string' && a.photo.startsWith('https://') ? a.photo : null;
    out.subs = Number.isFinite(Number(a.subs)) && a.subs !== null && a.subs !== undefined ? Math.max(0, Math.floor(Number(a.subs))) : null;
  }
  return out;
}
/** { discord, epic, youtube } with only the valid ones. */
function cleanAccounts(o) {
  const out = {};
  for (const p of PROVIDERS) { const a = cleanAccount(p, o && o[p]); if (a) out[p] = a; }
  return out;
}
const VIDEO_RE = /^[A-Za-z0-9_-]{11}$/;
function cleanYtLive(l) {
  if (!l || typeof l !== 'object') return null;
  const live = l.live && VIDEO_RE.test(String(l.live.v)) ? { v: String(l.live.v), title: String(l.live.title || '').slice(0, 140), startedAt: Number(l.live.startedAt) || null } : null;
  const video = l.video && VIDEO_RE.test(String(l.video.v)) ? { v: String(l.video.v), title: String(l.video.title || '').slice(0, 140), at: Number(l.video.at) || null } : null;
  return live || video ? { live, video } : null;
}
function cleanEpicStats(s) {
  if (!s || typeof s !== 'object') return null;
  const n = (v) => Math.max(0, Number(v) || 0);
  return { wins: n(s.wins), kills: n(s.kills), matches: n(s.matches), kd: n(s.kd), winRate: n(s.winRate), level: s.level == null ? null : n(s.level), at: Number(s.at) || null };
}

module.exports = { AccountLinks, PROVIDERS, SIGN_IN, cleanAccount, cleanAccounts, cleanYtLive, cleanEpicStats };
