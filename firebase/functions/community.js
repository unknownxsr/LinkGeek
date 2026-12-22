/**
 * « Toi et la communauté » (Statistiques > Amis): the anonymous figures of the Linkgeek players, once a day.
 *
 *   community/in/{uid}   true / false: does this player take part? Written by the player, read by them only.
 *   community/stats      written here only: { at, week?, prev?, games? }, read by the players who take part.
 *     week / prev  { w: '2026-12-21', at, n, p: [9 numbers] }   hours of the week at 10 %, 20 % … 90 % of the players
 *     games        { n, top: [{ n: 'Counter-Strike 2', s: 12 }] }   the most played games, s = share of the players in %
 *
 * Source: the profile cards the players already publish (cards/{uid}: weekHours, top), whose hours are capped by
 * the database rules. Nothing goes out under MIN_PLAYERS players, nor for a game under MIN_PER_GAME players, and
 * never a name, an id, a list of players or the exact number of one of them.
 */
const LGTime = require('./lgtime'); // the same file as src/lgtime.js (checked by the tests)

const MIN_PLAYERS = 30;
const MIN_PER_GAME = 5;
const TOP = 10;
const BATCH = 50;
const FRESH_MS = 30 * 24 * 3600000; // a card older than that no longer says what the player likes

const UID = /^[A-Za-z0-9_-]{1,128}$/;
const gameKey = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[™®©]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
const down10 = (n) => Math.floor(n / 10) * 10; // « plus de 40 joueurs », never the exact number

/** Hours at 10 %, 20 % … 90 % of the players: each one is the average of three neighbours, never somebody's own figure. */
function deciles(hours) {
  const s = [...hours].sort((a, b) => a - b);
  return Array.from({ length: 9 }, (_, i) => {
    const k = Math.min(s.length - 2, Math.max(1, Math.round(((i + 1) / 10) * s.length) - 1));
    return Math.round(((s[k - 1] + s[k] + s[k + 1]) / 3) * 10) / 10;
  });
}

/** The hours of the week under way, from the cards written during it. Null under MIN_PLAYERS. */
function weekPart(cards, week, now) {
  const hours = cards.filter((c) => c.week === week && LGTime.entryOk(c, week, 'weekHours')).map((c) => Number(c.weekHours) || 0).filter((h) => h > 0);
  return hours.length < MIN_PLAYERS ? null : { w: week, at: now, n: down10(hours.length), p: deciles(hours) };
}

/** The games most often played the most. Null under MIN_PLAYERS players. */
function gamesPart(cards, now) {
  const tops = cards.filter((c) => Number(c.at) > now - FRESH_MS && c.top && Number(c.top.hours) > 0).map((c) => cleanName(c.top.name)).filter(gameKey);
  if (tops.length < MIN_PLAYERS) return null;
  const by = new Map();
  for (const name of tops) { const k = gameKey(name); const g = by.get(k) || { count: 0, names: {} }; g.count++; g.names[name] = (g.names[name] || 0) + 1; by.set(k, g); }
  const top = [...by.values()].filter((g) => g.count >= MIN_PER_GAME)
    .map((g) => ({ n: Object.keys(g.names).sort((a, b) => g.names[b] - g.names[a] || a.localeCompare(b))[0], count: g.count }))
    .sort((a, b) => b.count - a.count || a.n.localeCompare(b.n)).slice(0, TOP)
    .map((g) => ({ n: g.n, s: Math.round((g.count / tops.length) * 100) }));
  return top.length ? { n: down10(tops.length), top } : null;
}

/** What goes online. `old`: the previous result, whose week becomes « la semaine dernière ». */
function build(cards, old, now) {
  const week = LGTime.weekKey(now); const last = LGTime.addDays(week, -7);
  const out = { at: now };
  const w = weekPart(cards, week, now); if (w) out.week = w;
  const prev = [old && old.week, old && old.prev].find((x) => x && x.w === last); if (prev) out.prev = prev;
  const g = gamesPart(cards, now); if (g) out.games = g;
  return out;
}

/** Reads the players who take part, and writes the result. db: { get(path), update(object) }. */
async function run({ db, now }) {
  const members = Object.entries((await db.get('community/in')) || {}).filter(([uid, v]) => v === true && UID.test(uid)).map(([uid]) => uid);
  let cards = [];
  if (members.length >= MIN_PLAYERS) { // otherwise no profile card is even read
    const banned = (await db.get('banned')) || {};
    const list = members.filter((uid) => !banned[uid]);
    for (let i = 0; i < list.length; i += BATCH) cards.push(...await Promise.all(list.slice(i, i + BATCH).map((uid) => db.get(`cards/${uid}`))));
    cards = cards.filter((c) => c && typeof c === 'object');
  }
  const out = build(cards, await db.get('community/stats'), now);
  await db.update({ 'community/stats': out });
  return { members: members.length, cards: cards.length, week: !!out.week, games: out.games ? out.games.top.length : 0 };
}

module.exports = { run, build, deciles, weekPart, gamesPart, MIN_PLAYERS, MIN_PER_GAME };
