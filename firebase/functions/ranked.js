/**
 * Fortnite ranked mode, read from api-fortnite.com (not affiliated with Epic Games, not fortnite-api.com).
 *
 *   GET /api/v1/profile/ranked?accountId=…            rank and progress of each mode, current season (free plan)
 *   GET /api/v2/stats/{accountId}?startTime=…         wins, eliminations and matches since the season started
 *
 * Their terms: data may be shown in an app and cached while it is current; no lasting archive, and no raw answer
 * passed on. So: 5 min of cache in memory, never written anywhere, and only the fields the launcher shows.
 *
 * Database: rankedQuota/{h<hour>}  number of requests sent in that hour (no player data, nobody can read it).
 */
const BASE = 'https://prod.api-fortnite.com';
const CACHE_MS = 5 * 60 * 1000;
const PARTIAL_MS = 60 * 1000;      // ranks received but not the season stats: tried again sooner
const DAILY_MAX = 8000;            // requests over any 24 h, all players together (free plan: 10,000 a day)
const PLAYER_DAY = 200;            // requests one player can cause in 24 h
const HOUR = 3600 * 1000;
const TIMEOUT = 9000;

const NAME = /^[A-Za-z0-9][A-Za-z0-9 .:'&-]{1,39}$/;
const RANK = /^(Bronze|Silver|Gold|Platinum|Diamond|Elite|Champion)( I{1,3})?$|^Unreal$/;
/** Battle Royale ranked playlists, with and without building. The other « habanero » ones are other modes. */
const BR_KEY = /^br_(placetop1|kills|matchesplayed)_(?:keyboardmouse|gamepad|touch)_m0_playlist_(?:habanero|nobuildbr_habanero_)(?:solo|duo|trio|squad)$/;

const int = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : 0);
const rankName = (v) => (RANK.test(String(v || '')) ? String(v) : null); // « Unranked » and anything unknown → null

/** One entry of /profile/ranked → what a card shows, or null (past season, or a mode only known by a code name). */
function mode(e) {
  if (!e || typeof e !== 'object' || e.isCurrent !== true) return null;
  const type = String(e.rankingType || ''); const name = String(e.gameMode || '').trim();
  if (!type || type === name || !NAME.test(name)) return null;
  const rank = e.hasPlayed === false ? null : rankName(e.currentRank);
  const p = Number(e.rankProgress);
  return {
    type, name, rank, // type stays on the server
    progress: rank && rank !== 'Unreal' && e.rankProgress !== null && p >= 0 && p <= 1 ? Math.round(p * 100) / 100 : null, // 0 to 1
    unreal: rank === 'Unreal' ? int(e.unrealRank) || null : null, // place among Unreal players
    best: rank ? rankName(e.highestRank) : null,
    played: e.hasPlayed === true, // ranked matches played, but maybe no rank yet
  };
}

function modes(list) {
  const order = (m) => (/^ranked-br/.test(m.type) ? 0 : /^ranked-zb/.test(m.type) ? 1 : /blastberry/.test(m.type) ? 2 : 3);
  return (Array.isArray(list) ? list : []).map(mode).filter(Boolean).sort((a, b) => order(a) - order(b)).slice(0, 12);
}

/** Start (ms) of the current Battle Royale ranked season. */
function brStart(list, now) {
  const e = (Array.isArray(list) ? list : []).find((x) => x && x.isCurrent === true && /^ranked-br/.test(String(x.rankingType)));
  const t = e ? Date.parse(e.seasonBegin) : NaN;
  return t > 0 && t < now ? t : null;
}

/**
 * Stats of the season → { matches, wins, kd }, or null without a ranked match.
 * K/D: the service gives no death count, so a match that is not won counts as one death.
 */
function brStats(stats) {
  const n = { matchesplayed: 0, placetop1: 0, kills: 0 };
  for (const [k, v] of Object.entries(stats && typeof stats === 'object' ? stats : {})) {
    const m = k.match(BR_KEY);
    if (m) n[m[1]] += int(v);
  }
  const matches = n.matchesplayed; const wins = Math.min(n.placetop1, matches);
  return matches ? { matches, wins, kd: Math.round((n.kills / Math.max(1, matches - wins)) * 100) / 100 } : null;
}

/** Counts n requests. False when the last 24 h would go over the limit (sliding, because their reset time is not known). */
async function reserve(db, now, n = 1, max = DAILY_MAX) {
  const h = Math.floor(now / HOUR);
  const r = await db.transaction('rankedQuota', (cur) => {
    const keep = {}; let sum = 0;
    for (const [k, v] of Object.entries(cur || {})) {
      const at = Number(k.slice(1));
      if (at >= h - 24 && at <= h) { keep[k] = int(v); sum += int(v); }
    }
    if (sum + n > max) return undefined;
    keep[`h${h}`] = (keep[`h${h}`] || 0) + n;
    return keep;
  });
  return r.committed;
}

const fail = (code, error) => ({ code, body: { error } });

/** Their status → our error. A 403 is either a private player or an endpoint outside the plan. */
function upstreamError(status, body) {
  if (status === 403) return body && (body.required || /plan/i.test(String(body.error || ''))) ? fail(502, 'upstream') : fail(403, 'private');
  if (status === 404 || status === 400) return fail(404, 'not_found');
  if (status === 429) return fail(429, 'quota');
  return fail(502, 'upstream');
}

/** @param {object} o  fetch, key: () => string (the secret), log */
function makeRanked({ fetch, key, log = console }) {
  const cache = new Map();  // accountId → { until, body }
  const players = new Map(); // uid → { day, n }

  /** One request to the service. The key goes in a header, to this address only (no redirect followed). */
  async function call(path, { db, now, uid }) {
    const k = String(key() || '').trim(); // a pasted key can carry spaces or a line break
    if (!k) { log.error('API_FORTNITE_COM_KEY is empty: run firebase functions:secrets:set API_FORTNITE_COM_KEY'); return fail(502, 'upstream'); }
    const day = Math.floor(now / (24 * HOUR)); const p = players.get(uid);
    const used = p && p.day === day ? p.n : 0;
    if (used >= PLAYER_DAY) return fail(429, 'too_many');
    if (!(await reserve(db, now))) { log.warn(`rankedQuota: ${DAILY_MAX} requests in 24 h, limit reached`); return fail(429, 'quota'); }
    if (players.size > 5000) players.clear();
    players.set(uid, { day, n: used + 1 });
    let r;
    try { r = await fetch(BASE + path, { headers: { 'x-api-key': k, accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT) }); }
    catch (e) { log.warn('api-fortnite.com unreachable:', e && e.name); return fail(502, 'upstream'); }
    const body = await r.json().catch(() => null);
    if (r.ok && body) return { data: body };
    if (r.ok) { log.warn('api-fortnite.com: unreadable answer'); return fail(502, 'upstream'); }
    const f = upstreamError(r.status, body);
    if (f.body.error === 'upstream' || f.body.error === 'quota') log.warn(`api-fortnite.com answered ${r.status}`); // 401 = key refused
    return f;
  }

  /** @returns {Promise<{code: number, body: object}>} body: { ok, modes, since, partial? } or { error } */
  async function get({ accountId, uid, db, now }) {
    const id = String(accountId || '').trim().toLowerCase();
    if (!/^[a-f0-9]{32}$/.test(id)) return fail(400, 'invalid_name');
    const hit = cache.get(id);
    if (hit && now < hit.until) return { code: 200, body: hit.body };

    const r = await call(`/api/v1/profile/ranked?accountId=${id}`, { db, now, uid });
    if (!r.data) return r;
    if (!Array.isArray(r.data)) { log.warn('api-fortnite.com: unexpected ranked answer'); return fail(502, 'upstream'); }
    const list = modes(r.data); const start = brStart(r.data, now);
    const body = { ok: true, modes: list.map(({ type, ...m }) => m), since: start };

    // Nothing ranked this season: no figure to ask for. Otherwise this second answer also tells whether the player
    // keeps their stats private, and then their ranks are not shown either.
    if (body.modes.some((m) => m.rank)) {
      const br = list.findIndex((m) => m.rank && /^ranked-br/.test(m.type));
      const s = await call(`/api/v2/stats/${id}${start ? `?startTime=${Math.floor(start / 1000)}` : ''}`, { db, now, uid });
      if (!s.data && s.body.error === 'private') return s;
      if (!s.data) body.partial = true;
      if (br >= 0 && !s.data) body.modes[br].late = true; // the card says that the figures are missing
      if (br >= 0 && s.data && start) body.modes[br].stats = brStats(s.data.stats);
    }
    cache.delete(id);
    cache.set(id, { until: now + (body.partial ? PARTIAL_MS : CACHE_MS), body });
    if (cache.size > 2000) cache.delete(cache.keys().next().value);
    return { code: 200, body };
  }
  return { get };
}

module.exports = { makeRanked, _test: { mode, modes, brStart, brStats, reserve, upstreamError, CACHE_MS, PARTIAL_MS, DAILY_MAX, PLAYER_DAY } };
