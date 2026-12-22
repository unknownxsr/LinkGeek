/**
 * Linkgeek × Twitch: verified account link (Device Code Flow, confidential client) and « live » status.
 *
 * Everything here runs on the server. The client secret (secret TWITCH_CLIENT_SECRET) never reaches the
 * launcher, and the player's Twitch token is thrown away (and revoked) as soon as their id, login, name and
 * photo have been read: Linkgeek keeps no Twitch token of any player.
 *
 * Database (written only here, with the Admin SDK, which is not bound by the rules):
 *   twitchDevice/{uid}    link in progress: device code, expiry, polling interval   (nobody can read it)
 *   twitch/{uid}          { id, login, name, photo, at }                             (the player and their friends)
 *   twitchOwners/{tid}    uid: one Twitch account can only be linked to one Linkgeek account (nobody can read it)
 *   twitchLive/{uid}      { title, game, viewers, startedAt, thumb, at } while live  (the player and their friends)
 *
 * The functions take their tools as arguments ({ db, tw, now }) so the tests can give fake ones.
 */
const CLIENT_ID = 'm2thbvbhzdjcxzi05dto51rct43hm0'; // public: the secret is the private part
const SCOPES = ''; // no permission at all: /helix/users still gives id, login, name and photo (never the e-mail)
const ID_URL = 'https://id.twitch.tv/oauth2';
const HELIX = 'https://api.twitch.tv/helix';
const ACTIVATE = 'https://www.twitch.tv/activate';

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const ok = (body) => ({ code: 200, body });
const fail = (code, error) => ({ code, body: { error } });
/** The Realtime Database cannot store null or undefined values inside an object. */
const compactObj = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));

/** Twitch's answer while the player has not finished → our code. Twitch sends { status, message }. */
function deviceError(status, body) {
  const m = String((body && (body.message || body.error)) || '').toLowerCase();
  if (m.includes('pending')) return 'pending';
  if (m.includes('slow')) return 'slow_down';
  if (m.includes('denied') || m.includes('declined')) return 'denied';
  if (m.includes('expired') || m.includes('invalid device code')) return 'expired';
  if (status === 429) return 'busy';
  return 'upstream';
}

/** Only what Linkgeek shows, checked (an odd answer never ends up in the database). */
function cleanUser(u) {
  if (!u) return null;
  const id = String(u.id || '');
  const login = String(u.login || '').toLowerCase();
  if (!/^\d{1,20}$/.test(id) || !/^[a-z0-9_]{1,25}$/.test(login)) return null;
  const photo = String(u.profile_image_url || '');
  return compactObj({
    id,
    login,
    name: String(u.display_name || login).replace(/[\u0000-\u001f]/g, '').slice(0, 40) || login,
    photo: photo.startsWith('https://') && photo.length <= 500 ? photo : null,
  });
}

/** A Get Streams entry → what is stored in twitchLive/{uid}. */
function streamToLive(s, now) {
  const thumb = String(s.thumbnail_url || '').replace('{width}', '440').replace('{height}', '248');
  return compactObj({
    title: String(s.title || '').replace(/[\u0000-\u001f]/g, ' ').slice(0, 140),
    game: String(s.game_name || '').slice(0, 80),
    viewers: Math.max(0, Math.round(Number(s.viewer_count) || 0)),
    startedAt: Date.parse(s.started_at) || now,
    thumb: thumb.startsWith('https://') && thumb.length <= 500 ? thumb : null,
    at: now,
  });
}

/**
 * Worth a database write? A new live, a new title / game / thumbnail, or a real change in viewers
 * (at least 5 and 10 %): a live with 3 → 4 viewers is not rewritten every 2 minutes.
 */
function liveChanged(old, nu) {
  if (!old) return true;
  if (old.title !== nu.title || old.game !== nu.game || old.startedAt !== nu.startedAt || old.thumb !== nu.thumb) return true;
  const a = Number(old.viewers) || 0;
  return Math.abs(nu.viewers - a) >= Math.max(5, a * 0.1);
}

/**
 * The writes of one live check.
 * byTid: twitchId → uid of linked players · current: twitchLive as it is · streams: Get Streams entries
 * checked: uids whose Twitch answer was received (a failed batch never deletes a live).
 */
function diffLive(byTid, current, streams, checked, now) {
  const next = {};
  for (const s of streams) { const uid = byTid[String(s.user_id)]; if (uid) next[uid] = streamToLive(s, now); }
  const up = {};
  for (const [uid, live] of Object.entries(next)) if (liveChanged(current[uid], live)) up[`twitchLive/${uid}`] = live;
  for (const uid of Object.keys(current || {})) if (!next[uid] && checked.has(uid)) up[`twitchLive/${uid}`] = null;
  return up;
}

/* ---------------- Twitch API ---------------- */
/**
 * @param {{ fetch: Function, secret: () => string }} o
 * The app token (client credentials) is kept in memory until it expires.
 */
function makeTwitch(o) {
  const f = o.fetch;
  let app = null; // { token, exp }
  const post = async (url, params) => {
    const r = await f(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params).toString(), signal: AbortSignal.timeout(10000) });
    const body = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, body: body || {} };
  };
  const secret = () => {
    const s = String(o.secret() || '').trim();
    if (!s) throw new Error('TWITCH_CLIENT_SECRET is empty: run firebase functions:secrets:set TWITCH_CLIENT_SECRET');
    return s;
  };
  async function appToken(force = false) {
    if (!force && app && Date.now() < app.exp) return app.token;
    const r = await post(`${ID_URL}/token`, { client_id: CLIENT_ID, client_secret: secret(), grant_type: 'client_credentials' });
    if (!r.ok || !r.body.access_token) throw new Error(`Twitch app token refused (${r.status})`);
    app = { token: r.body.access_token, exp: Date.now() + Math.max(60, (Number(r.body.expires_in) || 3600) - 300) * 1000 };
    return app.token;
  }
  const helix = (path, token) => f(`${HELIX}${path}`, { headers: { 'Client-Id': CLIENT_ID, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000) });
  return {
    device: () => post(`${ID_URL}/device`, { client_id: CLIENT_ID, scopes: SCOPES }),
    token: async (deviceCode) => post(`${ID_URL}/token`, {
      client_id: CLIENT_ID, client_secret: secret(), device_code: deviceCode, scopes: SCOPES, grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    }),
    /** The player behind a user token (no id/login given = the token's own account). */
    async me(token) {
      const r = await helix('/users', token);
      if (!r.ok) throw new Error(`Twitch users ${r.status}`);
      const j = await r.json().catch(() => null);
      return j && Array.isArray(j.data) ? j.data[0] : null;
    },
    /** Best effort: the token stops working at once (Linkgeek never stored it anyway). */
    revoke: (token) => post(`${ID_URL}/revoke`, { client_id: CLIENT_ID, token }).catch(() => null),
    /** Live streams of these Twitch ids, by batches of 100. checked = ids of the batches that answered. */
    async streams(ids) {
      const streams = []; const checked = [];
      for (let i = 0; i < ids.length; i += 100) {
        const part = ids.slice(i, i + 100);
        const q = `/streams?type=live&first=100&${part.map((id) => `user_id=${encodeURIComponent(id)}`).join('&')}`;
        try {
          let r = await helix(q, await appToken());
          if (r.status === 401) r = await helix(q, await appToken(true)); // token revoked or expired early
          if (!r.ok) { console.warn(`Twitch streams ${r.status}`); continue; }
          const j = await r.json().catch(() => null);
          if (!j || !Array.isArray(j.data)) continue;
          streams.push(...j.data.filter((s) => s && s.type === 'live'));
          checked.push(...part);
        } catch (e) { console.warn('Twitch streams:', e && e.message); }
      }
      return { streams, checked };
    },
  };
}

/* ---------------- What each function does ---------------- */
/** twitchLinkStart: asks Twitch for a code; the device code stays on the server. */
async function linkStart({ uid, db, tw, now }) {
  const r = await tw.device();
  const b = r.body || {};
  if (!r.ok || !b.device_code || !b.user_code) { console.warn('Twitch device code refused', r.status, b.message); return fail(502, r.status === 429 ? 'busy' : 'upstream'); }
  const interval = clamp(Number(b.interval) || 5, 2, 60);
  const expiresIn = clamp(Number(b.expires_in) || 1800, 60, 1800);
  await db.update({ [`twitchDevice/${uid}`]: { code: String(b.device_code), exp: now + expiresIn * 1000, interval, next: now + interval * 1000 } });
  const url = String(b.verification_uri || '');
  return ok({ ok: true, userCode: String(b.user_code), verifyUrl: url.startsWith('https://') ? url : ACTIVATE, expiresIn, interval });
}

/** twitchLinkPoll: has the player accepted on Twitch? On success, saves the link (never the token). */
async function linkPoll({ uid, db, tw, now }) {
  const d = await db.get(`twitchDevice/${uid}`);
  if (!d || !d.code) return fail(410, 'expired');
  if (now > d.exp) { await db.update({ [`twitchDevice/${uid}`]: null }); return fail(410, 'expired'); }
  if (now < Number(d.next) - 500) return ok({ pending: true, interval: d.interval }); // too early: Twitch is not asked

  const r = await tw.token(d.code);
  if (!r.ok || !r.body.access_token) {
    const e = deviceError(r.status, r.body);
    if (e === 'pending' || e === 'slow_down') {
      const interval = e === 'slow_down' ? Math.min(60, Number(d.interval) + 5) : Number(d.interval);
      await db.update({ [`twitchDevice/${uid}/interval`]: interval, [`twitchDevice/${uid}/next`]: now + interval * 1000 });
      return ok({ pending: true, interval });
    }
    if (e === 'denied' || e === 'expired') { await db.update({ [`twitchDevice/${uid}`]: null }); return fail(e === 'denied' ? 403 : 410, e); }
    console.warn('Twitch device token', r.status, r.body && r.body.message);
    return fail(502, e === 'busy' ? 'busy' : 'upstream');
  }

  const token = r.body.access_token;
  let user = null;
  try { user = cleanUser(await tw.me(token)); } catch (e) { console.warn('Twitch users:', e && e.message); }
  await tw.revoke(token); // not needed any more: Linkgeek keeps no token
  await db.update({ [`twitchDevice/${uid}`]: null });
  if (!user) return fail(502, 'upstream');

  // One Twitch account = one Linkgeek account. An index entry whose link no longer exists (account deleted) is free.
  const owner = await db.get(`twitchOwners/${user.id}`);
  let stale = null;
  if (owner && owner !== uid) {
    const t = await db.get(`twitch/${owner}`);
    if (t && t.id === user.id) return fail(409, 'taken');
    stale = owner;
  }
  const tx = await db.transaction(`twitchOwners/${user.id}`, (cur) => (cur === null || cur === undefined || cur === uid || cur === stale ? uid : undefined));
  if (!tx.committed) return fail(409, 'taken');

  const link = { ...user, at: now };
  const up = { [`twitch/${uid}`]: link };
  const prev = await db.get(`twitch/${uid}`);
  if (prev && prev.id && prev.id !== user.id) { // another Twitch account was linked before: free it
    if ((await db.get(`twitchOwners/${prev.id}`)) === uid) up[`twitchOwners/${prev.id}`] = null;
    up[`twitchLive/${uid}`] = null;
  }
  await db.update(up);

  // Already live? Shown at once, without waiting for the next check
  let live = null;
  try {
    const s = await tw.streams([user.id]);
    if (s.streams[0]) { live = streamToLive(s.streams[0], now); await db.update({ [`twitchLive/${uid}`]: live }); }
  } catch { /* the next check will do it */ }
  return ok({ ok: true, twitch: link, live });
}

/** twitchUnlink: removes everything (link, index, live status, code in progress). */
async function unlink({ uid, db }) {
  const t = await db.get(`twitch/${uid}`);
  const up = { [`twitch/${uid}`]: null, [`twitchLive/${uid}`]: null, [`twitchDevice/${uid}`]: null };
  if (t && t.id && (await db.get(`twitchOwners/${t.id}`)) === uid) up[`twitchOwners/${t.id}`] = null;
  await db.update(up);
  return ok({ ok: true });
}

/** twitchLiveCheck (every 2 minutes): who is live among the linked players. Writes only what changed. */
async function liveCheck({ db, tw, now }) {
  const links = (await db.get('twitch')) || {};
  const current = (await db.get('twitchLive')) || {};
  const byTid = {};
  for (const [uid, t] of Object.entries(links)) if (t && /^\d{1,20}$/.test(String(t.id))) byTid[String(t.id)] = uid;
  const ids = Object.keys(byTid);
  const res = ids.length ? await tw.streams(ids) : { streams: [], checked: [] };
  const checked = new Set(res.checked.map((id) => byTid[id]));
  const up = diffLive(byTid, current, res.streams, checked, now);
  for (const uid of Object.keys(current)) if (!links[uid]) up[`twitchLive/${uid}`] = null; // unlinked meanwhile
  if (Object.keys(up).length) await db.update(up);
  return { linked: ids.length, live: res.streams.length, writes: Object.keys(up).length };
}

module.exports = {
  CLIENT_ID, SCOPES, makeTwitch, linkStart, linkPoll, unlink, liveCheck,
  _test: { deviceError, cleanUser, streamToLive, liveChanged, diffLive },
};
