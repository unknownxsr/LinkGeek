/**
 * Linkgeek × Discord / Epic Games / YouTube: verified account links (OAuth 2 « authorization code »).
 *
 * Everything sensitive runs here, on the server:
 *   1. linkStart  (the player, Firebase token) → a one-use « state » tied to the player + the sign-in address.
 *   2. The launcher opens that address in the browser. The service sends the player back to linkReturn
 *      (public address) with ?code=…&state=…; linkReturn exchanges the code WITH THE SECRET, reads the account,
 *      saves it, then REVOKES the token: Linkgeek keeps no Discord, Epic or Google token of any player.
 *      The browser shows a translated « Compte lié, tu peux revenir sur Linkgeek » page.
 *   3. linkPoll   (the player) waits for the result, like Twitch. linkUnlink removes a link.
 *
 * Database (written only by the functions, with the Admin SDK):
 *   linkStates/{state}         link in progress { uid, p, exp, join, lang, st, err?, link? }   (nobody can read it)
 *   linkPending/{uid}/{p}      the player's current state, to drop the previous one                 (nobody)
 *   discord/{uid}              { id, name, at }         ← exactly what discord-bot/bot.js reads     (the player and friends)
 *   epic/{uid}                 { id, name, at }                                                    (the player and friends)
 *   youtube/{uid}              { id, name, photo, subs, at }                                       (the player and friends)
 *   youtubeLive/{uid}          { live?: { v, title, startedAt }, video?: { v, title, at }, at }    (the player and friends)
 *   epicStats/{uid}            Fortnite summary cache (written by epicStats)                        (the player and friends)
 *   {p}Owners/{accountId}      uid: one external account = one Linkgeek account                     (nobody)
 *
 * The functions take their tools as arguments ({ db, P, now, … }) so the tests can give fake ones.
 */
const crypto = require('crypto');

const PROVIDERS = ['discord', 'epic', 'youtube'];
const LANGS = ['fr', 'en', 'es', 'de', 'ru'];
const STATE_TTL = 10 * 60 * 1000;           // the player has 10 minutes to sign in
const YT_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';
/** Shape of a valid account id per service (also a safe database key). */
const ID_RE = { discord: /^\d{15,22}$/, epic: /^[a-f0-9]{32}$/, youtube: /^UC[A-Za-z0-9_-]{22}$/ };
const NAMES = { discord: 'Discord', epic: 'Epic Games', youtube: 'YouTube' };

const ok = (body) => ({ code: 200, body });
const fail = (code, error) => ({ code, body: { error } });
const HTTP = { expired: 410, denied: 403, taken: 409, no_channel: 404, not_configured: 503, bad_provider: 400, upstream: 502 };
const compactObj = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
const randomState = () => crypto.randomBytes(24).toString('hex'); // 48 hex characters, unguessable

/* ---------------- The three services ---------------- */

/** fetch with a time limit; returns { ok, status, body } (body: JSON, or text). */
function makeHttp(fetchImpl) {
  return async (url, init = {}) => {
    const r = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(init.timeout || 12000) });
    const txt = await r.text().catch(() => '');
    let body = txt;
    try { body = txt ? JSON.parse(txt) : null; } catch { /* text, e.g. an RSS feed */ }
    return { ok: r.ok, status: r.status, body };
  };
}
const form = (o) => new URLSearchParams(compactObj(o)).toString();
const FORM = { 'Content-Type': 'application/x-www-form-urlencoded' };
const basic = (id, secret) => `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`;
/** Error of a service, with its own error code and message (never a token: those only come in successful answers). */
const upstream = (what, r) => {
  const b = (r && r.body && typeof r.body === 'object') ? r.body : {};
  const why = [b.errorCode || b.error || '', String(b.errorMessage || b.error_description || b.message || '').slice(0, 200)].filter(Boolean).join(' - ');
  const e = new Error(`${what} ${r.status}${why ? ` (${why})` : ''}`); e.code = 'upstream'; return e;
};

/**
 * Builds the adapter of each configured service. A service without clientId (or without its secret) is absent:
 * linkStart then answers not_configured and the launcher shows « bientôt disponible ».
 * @param {object} o  { fetch, cfg (links-config.js), secret: (name) => string }
 */
function makeProviders(o) {
  const http = makeHttp(o.fetch);
  const sec = (n) => String((o.secret && o.secret(n)) || '').trim(); // a pasted secret can carry a line break
  const returnUrl = `https://europe-west1-${o.cfg.project}.cloudfunctions.net/linkReturn`;
  const P = {};

  const dc = o.cfg.discord || {};
  if (dc.clientId && sec('DISCORD_CLIENT_SECRET')) {
    const API = 'https://discord.com/api';
    P.discord = {
      canJoin: !!(dc.guildId && sec('DISCORD_BOT_TOKEN')),
      authorizeUrl: (state, { join }) => `https://discord.com/oauth2/authorize?${new URLSearchParams({
        client_id: dc.clientId, response_type: 'code', redirect_uri: returnUrl, scope: join ? 'identify guilds.join' : 'identify', state, prompt: 'none',
      })}`,
      async exchange(code) {
        const r = await http(`${API}/oauth2/token`, { method: 'POST', headers: FORM, body: form({ grant_type: 'authorization_code', code, redirect_uri: returnUrl, client_id: dc.clientId, client_secret: sec('DISCORD_CLIENT_SECRET') }) });
        if (!r.ok || !r.body || !r.body.access_token) throw upstream('Discord token', r);
        return { access: r.body.access_token, raw: r.body };
      },
      async account(t) {
        const r = await http(`${API}/users/@me`, { headers: { Authorization: `Bearer ${t.access}` } });
        if (!r.ok || !r.body) throw upstream('Discord users/@me', r);
        return { id: String(r.body.id || ''), name: String(r.body.username || '') };
      },
      /** « Rejoindre le serveur Discord LinkGeek »: the bot adds the player (201) or they were already in (204). */
      async join(t, userId) {
        const r = await http(`${API}/guilds/${dc.guildId}/members/${userId}`, { method: 'PUT', headers: { Authorization: `Bot ${sec('DISCORD_BOT_TOKEN')}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ access_token: t.access }) });
        if (!r.ok) console.warn('Discord guilds.join', r.status, r.body && r.body.message);
        return r.ok;
      },
      async revoke(t) {
        await http(`${API}/oauth2/token/revoke`, { method: 'POST', headers: FORM, body: form({ token: t.access, token_type_hint: 'access_token', client_id: dc.clientId, client_secret: sec('DISCORD_CLIENT_SECRET') }) });
      },
    };
  }

  const ep = o.cfg.epic || {};
  if (ep.clientId && sec('EPIC_CLIENT_SECRET')) {
    const API = 'https://api.epicgames.dev';
    const auth = () => basic(ep.clientId, sec('EPIC_CLIENT_SECRET'));
    P.epic = {
      authorizeUrl: (state) => `https://www.epicgames.com/id/authorize?${new URLSearchParams({
        client_id: ep.clientId, redirect_uri: returnUrl, response_type: 'code', scope: 'basic_profile', state,
      })}`,
      async exchange(code) {
        const r = await http(`${API}/epic/oauth/v2/token`, { method: 'POST', headers: { ...FORM, Authorization: auth() }, body: form({ grant_type: 'authorization_code', code, redirect_uri: returnUrl }) });
        if (!r.ok || !r.body || !r.body.access_token) throw upstream('Epic token', r);
        return { access: r.body.access_token, raw: r.body };
      },
      async account(t) {
        const id = String(t.raw.account_id || '');
        let name = '';
        const r = await http(`${API}/epic/id/v2/accounts?accountId=${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${t.access}` } });
        if (r.ok && Array.isArray(r.body)) { const a = r.body.find((x) => x && x.accountId === id); if (a) name = String(a.displayName || ''); }
        if (!name) name = jwtClaim(t.access, 'dn'); // the token itself carries the display name
        return { id, name };
      },
      async revoke(t) {
        await http(`${API}/epic/oauth/v2/revoke`, { method: 'POST', headers: { ...FORM, Authorization: auth() }, body: form({ token: t.access }) });
      },
    };
  }

  const yt = o.cfg.youtube || {};
  if (yt.clientId && sec('YOUTUBE_CLIENT_SECRET')) {
    P.youtube = {
      authorizeUrl: (state) => `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
        client_id: yt.clientId, redirect_uri: returnUrl, response_type: 'code', scope: YT_SCOPE, state, access_type: 'online', prompt: 'select_account',
      })}`,
      async exchange(code) {
        const r = await http('https://oauth2.googleapis.com/token', { method: 'POST', headers: FORM, body: form({ grant_type: 'authorization_code', code, redirect_uri: returnUrl, client_id: yt.clientId, client_secret: sec('YOUTUBE_CLIENT_SECRET') }) });
        if (!r.ok || !r.body || !r.body.access_token) throw upstream('Google token', r);
        return { access: r.body.access_token, raw: r.body };
      },
      /** The token must have been issued for OUR application, with the YouTube read permission. */
      async verify(t) {
        const r = await http(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(t.access)}`);
        const b = r.body || {};
        return r.ok && (b.aud === yt.clientId || b.azp === yt.clientId) && String(b.scope || '').split(' ').includes(YT_SCOPE);
      },
      async account(t) {
        const r = await http('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true&fields=items(id,snippet(title,thumbnails/default/url),statistics(subscriberCount,hiddenSubscriberCount))', { headers: { Authorization: `Bearer ${t.access}` } });
        if (!r.ok) throw upstream('YouTube channels', r);
        const c = r.body && Array.isArray(r.body.items) && r.body.items[0];
        if (!c) { const e = new Error('no channel'); e.code = 'no_channel'; throw e; }
        const st = c.statistics || {};
        const photo = c.snippet && c.snippet.thumbnails && c.snippet.thumbnails.default && c.snippet.thumbnails.default.url;
        return { id: String(c.id || ''), name: String((c.snippet && c.snippet.title) || ''), photo: typeof photo === 'string' && photo.startsWith('https://') ? photo : null, subs: st.hiddenSubscriberCount ? null : Number(st.subscriberCount) || 0 };
      },
      async revoke(t) {
        await http('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: FORM, body: form({ token: t.access }) });
      },
    };
    /** For the live check (API key: no player token is used). */
    P.youtubeData = makeYoutubeData(http, () => sec('YOUTUBE_API_KEY'));
  }
  return P;
}

/** One claim of a JWT, without checking it (the token comes straight from the service over HTTPS). */
function jwtClaim(jwt, k) {
  try { return String(JSON.parse(Buffer.from(String(jwt).replace(/^eg1~/, '').split('.')[1], 'base64url').toString('utf8'))[k] || ''); } catch { return ''; }
}

/** Only well-formed accounts are saved. */
function cleanAccount(p, a) {
  if (!a || !ID_RE[p] || !ID_RE[p].test(String(a.id || ''))) return null;
  const out = { id: String(a.id), name: String(a.name || '').replace(/[\u0000-\u001f]/g, '').slice(0, 60) || String(a.id).slice(0, 8) };
  if (p === 'youtube') {
    out.photo = typeof a.photo === 'string' && a.photo.startsWith('https://') ? a.photo.slice(0, 300) : null;
    out.subs = Number.isFinite(a.subs) && a.subs >= 0 ? Math.floor(a.subs) : null;
  }
  return compactObj(out);
}

/* ---------------- The page shown in the browser at the end ---------------- */
const PAGE = {
  fr: { ok: 'Compte {s} lié', back: 'Tu peux revenir sur Linkgeek.', err: 'La liaison n’a pas abouti', expired: 'Ce lien a expiré. Relance la connexion depuis Linkgeek.', denied: 'Connexion annulée. Tu peux réessayer depuis Linkgeek.', taken: 'Ce compte {s} est déjà lié à un autre compte Linkgeek.', no_channel: 'Ce compte Google n’a pas de chaîne YouTube.', not_configured: 'Cette liaison n’est pas encore disponible.', upstream: '{s} ne répond pas pour l’instant. Réessaie dans quelques minutes.' },
  en: { ok: '{s} account linked', back: 'You can go back to Linkgeek.', err: 'The link did not work', expired: 'This link has expired. Start again from Linkgeek.', denied: 'Sign-in cancelled. You can try again from Linkgeek.', taken: 'This {s} account is already linked to another Linkgeek account.', no_channel: 'This Google account has no YouTube channel.', not_configured: 'This link is not available yet.', upstream: '{s} is not answering right now. Try again in a few minutes.' },
  es: { ok: 'Cuenta de {s} vinculada', back: 'Ya puedes volver a Linkgeek.', err: 'La vinculación no se completó', expired: 'Este enlace ha caducado. Vuelve a empezar desde Linkgeek.', denied: 'Inicio de sesión cancelado. Puedes reintentarlo desde Linkgeek.', taken: 'Esta cuenta de {s} ya está vinculada a otra cuenta de Linkgeek.', no_channel: 'Esta cuenta de Google no tiene canal de YouTube.', not_configured: 'Esta vinculación aún no está disponible.', upstream: '{s} no responde ahora mismo. Inténtalo en unos minutos.' },
  de: { ok: '{s}-Konto verknüpft', back: 'Du kannst zu Linkgeek zurückkehren.', err: 'Die Verknüpfung hat nicht geklappt', expired: 'Dieser Link ist abgelaufen. Starte erneut in Linkgeek.', denied: 'Anmeldung abgebrochen. Du kannst es in Linkgeek erneut versuchen.', taken: 'Dieses {s}-Konto ist bereits mit einem anderen Linkgeek-Konto verknüpft.', no_channel: 'Dieses Google-Konto hat keinen YouTube-Kanal.', not_configured: 'Diese Verknüpfung ist noch nicht verfügbar.', upstream: '{s} antwortet gerade nicht. Versuche es in ein paar Minuten erneut.' },
  ru: { ok: 'Аккаунт {s} привязан', back: 'Можно вернуться в Linkgeek.', err: 'Привязка не удалась', expired: 'Срок действия ссылки истёк. Начните заново в Linkgeek.', denied: 'Вход отменён. Можно повторить в Linkgeek.', taken: 'Этот аккаунт {s} уже привязан к другому аккаунту Linkgeek.', no_channel: 'У этого аккаунта Google нет канала YouTube.', not_configured: 'Эта привязка пока недоступна.', upstream: '{s} сейчас не отвечает. Попробуйте через несколько минут.' },
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function page(code, lang, key, p) {
  const t = PAGE[LANGS.includes(lang) ? lang : 'fr'];
  const s = NAMES[p] || 'Linkgeek';
  const good = key === 'ok';
  const title = good ? t.ok.replace('{s}', s) : t.err;
  const text = good ? t.back : (t[key] || t.upstream).replace('{s}', s);
  const html = `<!doctype html><html lang="${esc(lang || 'fr')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Linkgeek</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0e0e10;color:#f2f2f5;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}main{max-width:420px;padding:36px 32px;border-radius:22px;background:#1a1a1d;border:1px solid #2a2a2f;text-align:center}i{display:grid;place-items:center;width:64px;height:64px;margin:0 auto 16px;border-radius:50%;font-style:normal;font-size:32px;background:${good ? '#1f3d2a;color:#4ade80' : '#3d1f24;color:#ff6b7a'}}h1{font-size:22px;margin:0 0 8px}p{margin:0;color:#a0a0ab}</style></head>
<body><main><i>${good ? '✓' : '!'}</i><h1>${esc(title)}</h1><p>${esc(text)}</p></main></body></html>`;
  return { code, html };
}

/* ---------------- What each function does ---------------- */

/** linkStart: one-use state tied to the player (the previous one is dropped), and the sign-in address. */
async function linkStart({ uid, db, P, body, now, rand = randomState }) {
  const p = String((body && body.provider) || '');
  if (!PROVIDERS.includes(p)) return fail(400, 'bad_provider');
  const a = P[p];
  if (!a) return fail(503, 'not_configured');
  const state = rand();
  const join = p === 'discord' && !!a.canJoin && body.join !== false;
  const lang = LANGS.includes(body.lang) ? body.lang : 'fr';
  const prev = await db.get(`linkPending/${uid}/${p}`);
  const up = { [`linkStates/${state}`]: { uid, p, exp: now + STATE_TTL, join, lang, st: 'wait' }, [`linkPending/${uid}/${p}`]: state };
  if (prev && prev !== state) up[`linkStates/${prev}`] = null;
  await db.update(up);
  return ok({ ok: true, provider: p, state, url: a.authorizeUrl(state, { join }), expiresIn: STATE_TTL / 1000, join });
}

/**
 * Saves a verified account. One external account = one Linkgeek account: an index entry whose link no longer
 * exists (account deleted, unlinked) is free. For Discord, links written by the bot's /lier have no index entry
 * yet: they are found through discord/.indexOn id.
 */
async function saveLink({ db, uid, p, acc, now }) {
  const owner = await db.get(`${p}Owners/${acc.id}`);
  let stale = null;
  if (owner && owner !== uid) {
    const cur = await db.get(`${p}/${owner}`);
    if (cur && String(cur.id) === acc.id) return { error: 'taken' };
    stale = owner;
  }
  if (p === 'discord' && db.findBy) {
    const same = (await db.findBy('discord', 'id', acc.id)) || {};
    if (Object.keys(same).some((k) => k !== uid)) return { error: 'taken' };
  }
  const tx = await db.transaction(`${p}Owners/${acc.id}`, (cur) => (cur === null || cur === undefined || cur === uid || cur === stale ? uid : undefined));
  if (!tx.committed) return { error: 'taken' };

  const link = { ...acc, at: now };
  const up = { [`${p}/${uid}`]: link };
  const prev = await db.get(`${p}/${uid}`);
  if (prev && prev.id && String(prev.id) !== acc.id) { // another account of this service was linked before: free it
    if ((await db.get(`${p}Owners/${prev.id}`)) === uid) up[`${p}Owners/${prev.id}`] = null;
    if (p === 'youtube') up[`youtubeLive/${uid}`] = null;
    if (p === 'epic') up[`epicStats/${uid}`] = null;
  }
  await db.update(up);
  return { link };
}

/** linkReturn (public address, GET): the service sends the player back here. Returns { code, html }. */
async function linkReturn({ query, db, P, now }) {
  const q = query || {};
  const state = String(q.state || '');
  if (!/^[a-f0-9]{48}$/.test(state)) return page(400, 'fr', 'expired');
  const rec = await db.get(`linkStates/${state}`);
  const lang = (rec && rec.lang) || 'fr';
  if (!rec || rec.st !== 'wait' || now > rec.exp) return page(410, lang, 'expired', rec && rec.p);
  // One use only. The real database first calls the function with null (nothing cached on this server yet):
  // answering undefined there would abort the transaction without ever reading 'wait'. So null is kept as null
  // (the database then retries with the real value), and the lock is ours only if 'busy' was written.
  const lock = await db.transaction(`linkStates/${state}/st`, (cur) => (cur === 'wait' ? 'busy' : (cur === null || cur === undefined ? null : undefined)));
  if (!lock.committed || lock.value !== 'busy') return page(410, lang, 'expired', rec.p);

  const p = rec.p;
  const finish = async (err, extra = {}) => {
    await db.update(err
      ? { [`linkStates/${state}/st`]: 'err', [`linkStates/${state}/err`]: err }
      : { [`linkStates/${state}/st`]: 'ok', ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [`linkStates/${state}/${k}`, v])) });
    return page(err ? (HTTP[err] || 502) : 200, lang, err || 'ok', p);
  };
  if (q.error) return finish(q.error === 'access_denied' ? 'denied' : 'upstream');
  const code = String(q.code || '');
  if (!code || code.length > 2048) return finish('upstream');
  const a = P[p];
  if (!a) return finish('not_configured');

  let token;
  try { token = await a.exchange(code); } catch (e) { console.warn(`${p} exchange:`, e && e.message); return finish('upstream'); }
  let acc = null; let err = null; let joined = null;
  try {
    if (a.verify && !(await a.verify(token))) err = 'upstream';
    else {
      acc = cleanAccount(p, await a.account(token));
      if (!acc) err = 'upstream';
      else if (rec.join && a.join) joined = await a.join(token, acc.id).catch(() => false);
    }
  } catch (e) {
    err = e && e.code === 'no_channel' ? 'no_channel' : 'upstream';
    if (err === 'upstream') console.warn(`${p} account:`, e && e.message);
  } finally {
    try { await a.revoke(token); } catch (e) { console.warn(`${p} revoke:`, e && e.message); } // Linkgeek keeps no token
  }
  if (err) return finish(err);
  const r = await saveLink({ db, uid: rec.uid, p, acc, now });
  if (r.error) return finish(r.error);
  return finish(null, compactObj({ link: r.link, joined }));
}

/** linkPoll: has the player finished in the browser? Only the player who started it gets the answer. */
async function linkPoll({ uid, db, body, now }) {
  const state = String((body && body.state) || '');
  if (!/^[a-f0-9]{48}$/.test(state)) return fail(410, 'expired');
  const rec = await db.get(`linkStates/${state}`);
  if (!rec || rec.uid !== uid) return fail(410, 'expired');
  const clear = () => db.update({ [`linkStates/${state}`]: null, [`linkPending/${uid}/${rec.p}`]: null });
  if (rec.st === 'wait' || rec.st === 'busy') {
    if (now > Number(rec.exp) + 60 * 1000) { await clear(); return fail(410, 'expired'); }
    return ok({ pending: true });
  }
  await clear();
  if (rec.st === 'ok' && rec.link) return ok(compactObj({ ok: true, provider: rec.p, link: rec.link, joined: rec.joined }));
  const e = rec.err || 'upstream';
  return fail(HTTP[e] || 502, e);
}

/** linkUnlink: removes the link, its index entry and what depends on it. */
async function linkUnlink({ uid, db, body }) {
  const p = String((body && body.provider) || '');
  if (!PROVIDERS.includes(p)) return fail(400, 'bad_provider');
  const cur = await db.get(`${p}/${uid}`);
  const up = { [`${p}/${uid}`]: null, [`linkPending/${uid}/${p}`]: null };
  if (p === 'youtube') up[`youtubeLive/${uid}`] = null;
  if (p === 'epic') up[`epicStats/${uid}`] = null;
  if (cur && cur.id && (await db.get(`${p}Owners/${cur.id}`)) === uid) up[`${p}Owners/${cur.id}`] = null;
  await db.update(up);
  return ok({ ok: true });
}

/** Old states (player never came back) are removed by the scheduled check. */
async function cleanStates({ db, now }) {
  const all = (await db.get('linkStates')) || {};
  const up = {};
  for (const [s, r] of Object.entries(all)) if (!r || now > Number(r.exp) + 60 * 60 * 1000) up[`linkStates/${s}`] = null;
  if (Object.keys(up).length) await db.update(up);
  return Object.keys(up).length;
}

/* ---------------- YouTube: « EN LIVE » and « Nouvelle vidéo » ---------------- */
const VIDEO_RE = /^[A-Za-z0-9_-]{11}$/;
const FEED_RECENT_MS = 7 * 24 * 3600 * 1000;   // only recent entries are checked with the API (quota)
const NEW_VIDEO_MS = 48 * 3600 * 1000;         // « Nouvelle vidéo » for 48 hours
const PER_CHANNEL = 2;                          // newest entries checked per channel

const unxml = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
/** Public RSS feed of a channel (no quota): newest first, [{ v, title, published }]. */
function parseFeed(xml) {
  const out = [];
  for (const m of String(xml || '').matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const v = (e.match(/<yt:videoId>([^<]+)<\/yt:videoId>/) || [])[1];
    const title = (e.match(/<title>([^<]*)<\/title>/) || [])[1];
    const published = Date.parse((e.match(/<published>([^<]+)<\/published>/) || [])[1] || '');
    if (v && VIDEO_RE.test(v) && Number.isFinite(published)) out.push({ v, title: unxml(title || '').slice(0, 140), published });
  }
  return out.sort((a, b) => b.published - a.published);
}

function makeYoutubeData(http, key) {
  return {
    async feed(channelId) {
      const r = await http(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`, { timeout: 8000 });
      return r.ok ? parseFeed(r.body) : null;
    },
    /** videos.list: 1 quota unit per call of up to 50 videos → { v: { state: live|upcoming|none, startedAt } } */
    async videos(ids) {
      const out = {};
      for (let i = 0; i < ids.length; i += 50) {
        const part = ids.slice(i, i + 50);
        const r = await http(`https://www.googleapis.com/youtube/v3/videos?${new URLSearchParams({ part: 'snippet,liveStreamingDetails', id: part.join(','), key: key(), fields: 'items(id,snippet(liveBroadcastContent),liveStreamingDetails(actualStartTime))' })}`);
        if (!r.ok || !r.body) { console.warn('YouTube videos.list', r.status); continue; }
        for (const it of r.body.items || []) {
          const s = it.snippet && it.snippet.liveBroadcastContent;
          out[it.id] = { state: ['live', 'upcoming'].includes(s) ? s : 'none', startedAt: Date.parse((it.liveStreamingDetails && it.liveStreamingDetails.actualStartTime) || '') || null };
        }
      }
      return out;
    },
  };
}

/** What a channel shows now: live (from the API) and/or a video published in the last 48 h (from the feed). */
function youtubeStatus(feed, details, now) {
  let live = null; let video = null;
  for (const e of feed.slice(0, PER_CHANNEL)) {
    const d = details[e.v];
    if (!live && d && d.state === 'live') live = { v: e.v, title: e.title, startedAt: d.startedAt || e.published };
  }
  for (const e of feed) {
    if (now - e.published > NEW_VIDEO_MS) break;
    const d = details[e.v];
    if (d && d.state !== 'none') continue; // a live or a planned live is not a « new video »
    video = { v: e.v, title: e.title, at: e.published };
    break;
  }
  return live || video ? compactObj({ live, video }) : null;
}
const sameStatus = (a, b) => JSON.stringify(a ? { l: a.live && a.live.v, v: a.video && a.video.v } : null) === JSON.stringify(b ? { l: b.live && b.live.v, v: b.video && b.video.v } : null);

/** Scheduled (every 6 minutes): RSS of each linked channel + one videos.list per 50 recent videos. */
async function youtubeCheck({ db, yd, now }) {
  const links = (await db.get('youtube')) || {};
  const current = (await db.get('youtubeLive')) || {};
  const feeds = {};
  for (const [uid, l] of Object.entries(links)) {
    if (!l || !ID_RE.youtube.test(String(l.id))) continue;
    try { feeds[uid] = await yd.feed(l.id); } catch { feeds[uid] = null; }
  }
  const ids = [];
  for (const f of Object.values(feeds)) if (f) for (const e of f.slice(0, PER_CHANNEL)) if (now - e.published < FEED_RECENT_MS) ids.push(e.v);
  const details = ids.length ? await yd.videos([...new Set(ids)]) : {};
  const up = {};
  for (const [uid, f] of Object.entries(feeds)) {
    if (!f) continue; // feed unreachable: keep what we know
    const next = youtubeStatus(f, details, now);
    if (!sameStatus(current[uid], next)) up[`youtubeLive/${uid}`] = next ? { ...next, at: now } : null;
  }
  for (const uid of Object.keys(current)) if (!links[uid]) up[`youtubeLive/${uid}`] = null; // unlinked meanwhile
  if (Object.keys(up).length) await db.update(up);
  return { channels: Object.keys(feeds).length, units: Math.ceil(new Set(ids).size / 50), writes: Object.keys(up).length };
}

module.exports = {
  PROVIDERS, NAMES, ID_RE, makeProviders, linkStart, linkReturn, linkPoll, linkUnlink, cleanStates, youtubeCheck,
  _test: { cleanAccount, jwtClaim, page, parseFeed, youtubeStatus, saveLink, makeHttp },
};
