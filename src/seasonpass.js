/**
 * Link Pass (season pass), shown at the top of the Défis page.
 *
 *  - Two tracks: the free one (top) and the paid one (bottom), unlocked for the season with
 *    PASS_PRICE LinkCoins (second currency, shop.js; for now only the admin gives LinkCoins).
 *    Buying late unlocks the paid rewards of the tiers already reached.
 *  - A season lasts SEASON_WEEKS weeks. Season 1 starts on SEASON_START at 1:00 (Paris time,
 *    see lgtime.js); the next seasons follow on their own (2, 3…), always on a Monday at 1:00.
 *  - TIERS tiers, XP_PER_TIER "pass XP" each. Pass XP comes only from the XP of completed
 *    challenges (daily, weekly, Premiers pas): main.js calls addXp() from announceChallenges.
 *    It keeps counting at level 100. It never comes from the pass itself, the admin or the wheel.
 *  - Rewards (Geek Coins and XP for now) are claimed by the player. At the end of a season the
 *    rewards reached but not claimed are given automatically, then the pass restarts at tier 0.
 *  - Everything is stored on the PC in store.data.seasonPass =
 *    { v, season, xp, claimed: [free tiers], premium: bool, claimedP: [paid tiers] }.
 *
 * Paying is done by the caller (main.js): payCoins(n, why) → shop.add, payXp([{ xp, title }]) →
 * challenges.grantItems(…, 'pass'), whose XP gives no Geek Coins (shop.reward skips kind 'pass').
 */
const LGTime = require('./lgtime');

// ---- Settings (easy to change)
const SEASON_START = '2026-12-21'; // Monday, season 1 starts at 1:00 Paris time
const SEASON_WEEKS = 8;
const TIERS = 100;
const XP_PER_TIER = 100;
const PASS_PRICE = 1000; // LinkCoins, for one season

const DAY = 86400000;
const SEASON_DAYS = SEASON_WEEKS * 7;
const MAX_XP = TIERS * XP_PER_TIER;

/**
 * The 100 rewards. Edit here: { tier, size: 'normal' | 'mid' | 'big' | 'max', coins, xp }.
 *  - normal tiers alternate Geek Coins (odd tiers) and XP (even tiers), slowly growing;
 *  - every 5 tiers a bigger reward (coins or XP in turn);
 *  - every 10 tiers a big tier with coins and XP;
 *  - tier 100: the biggest reward of the season.
 * Total: about 5 100 Geek Coins and 10 250 XP. Later items (themes, frames, titles) can be
 * added as extra fields here and paid in SeasonPass.pay().
 */
function buildRewards() {
  const r5 = (x) => Math.round(x / 5) * 5;
  const out = [];
  for (let n = 1; n <= TIERS; n++) {
    const f = (n - 1) / (TIERS - 1); // 0 → 1 over the season
    let size = 'normal';
    let coins = 0;
    let xp = 0;
    if (n === TIERS) { size = 'max'; coins = 1000; xp = 1500; }
    else if (n % 10 === 0) { size = 'big'; coins = r5(150 + 170 * f); xp = r5(280 + 300 * f); }
    else if (n % 5 === 0) { size = 'mid'; if ((n / 5) % 4 === 1) coins = r5(80 + 90 * f); else xp = r5(220 + 220 * f); }
    else if (n % 2) coins = r5(20 + 30 * f);
    else xp = r5(50 + 60 * f);
    out.push({ tier: n, size, coins, xp });
  }
  return out;
}
const REWARDS = buildRewards();

/**
 * The paid track (bottom row): empty for now, to fill later. Same shape as REWARDS
 * ({ tier, size, coins, xp }); a tier with nothing (coins 0, xp 0) shows an empty locked slot.
 * Later items (themes, frames, titles) go here as extra fields, paid in SeasonPass.pay().
 */
function buildPremium() {
  return REWARDS.map((r) => ({ tier: r.tier, size: r.size, coins: 0, xp: 0 }));
}
const PREMIUM = buildPremium();
const isEmpty = (r) => !(r && (r.coins > 0 || r.xp > 0));

// ---- Season calendar
const dayNum = (key) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d) / DAY; };
/** Start (ms) of season n (n ≥ 1). */
const seasonStart = (n) => LGTime.dayStartOf(LGTime.addDays(SEASON_START, (n - 1) * SEASON_DAYS));
/** The season at instant t: { n, start, end, upcoming }. Before season 1: n = 1 and upcoming = true. */
function seasonAt(t = Date.now()) {
  const first = seasonStart(1);
  if (t < first) return { n: 1, start: first, end: seasonStart(2), upcoming: true };
  const n = Math.floor((dayNum(LGTime.dayKey(t)) - dayNum(SEASON_START)) / SEASON_DAYS) + 1;
  return { n, start: seasonStart(n), end: seasonStart(n + 1), upcoming: false };
}

/** Kinds of challenge XP that count for the pass (not 'admin', 'wheel' or 'pass'). */
const PASS_KINDS = ['daily', 'weekly', 'onetime'];
/** Pass XP earned by a challenges result (see Challenges.check / grant / grantItems). */
const passXpFrom = (r) => ((r && r.completed) || []).filter((c) => PASS_KINDS.includes(c.kind) && c.xp > 0).reduce((a, c) => a + c.xp, 0);

const tierOf = (xp) => Math.min(TIERS, Math.floor(Math.max(0, xp) / XP_PER_TIER));
const label = (tier, paid, end) => `Link Pass · palier ${tier}${paid ? ' (payant)' : ''}${end ? ' (fin de saison)' : ''}`;
const fresh = (season) => ({ v: 2, season, xp: 0, claimed: [], premium: false, claimedP: [] });
const tiersList = (a) => (Array.isArray(a) ? [...new Set(a.filter((x) => Number.isInteger(x) && x >= 1 && x <= TIERS))] : []);

class SeasonPass {
  /**
   * @param {object} o { store, payCoins(n, why), payXp(items), spendLinkCoins(n, why), onSeasonEnd(summary) }
   */
  constructor(o) {
    this.store = o.store;
    this.payCoins = o.payCoins || (() => {});
    this.payXp = o.payXp || (() => {});
    this.spendLinkCoins = o.spendLinkCoins || (() => { throw new Error('LinkCoins indisponibles'); });
    this.onSeasonEnd = o.onSeasonEnd || (() => {});
    this.now = o.now || (() => Date.now()); // tests
  }

  /** Saved state, created for players who never had a pass (they start at tier 0 of the current season). */
  get data() {
    const d = this.store.data;
    const cur = seasonAt(this.now()).n;
    if (!d.seasonPass || typeof d.seasonPass !== 'object') d.seasonPass = fresh(cur);
    const p = d.seasonPass;
    p.v = 2;
    p.season = Number.isInteger(p.season) && p.season >= 1 ? p.season : cur;
    p.xp = Math.max(0, Math.min(MAX_XP, Math.floor(Number(p.xp) || 0)));
    p.claimed = tiersList(p.claimed);
    p.premium = p.premium === true;
    p.claimedP = tiersList(p.claimedP);
    return p;
  }

  /** Pays rewards: list of { tier, paid }. */
  pay(list, end = false) {
    let coins = 0;
    const xpItems = [];
    for (const { tier, paid } of list) {
      const r = (paid ? PREMIUM : REWARDS)[tier - 1];
      if (r.coins) { this.payCoins(r.coins, label(tier, paid, end)); coins += r.coins; }
      if (r.xp) xpItems.push({ xp: r.xp, title: label(tier, paid, end) });
    }
    if (xpItems.length) this.payXp(xpItems);
    return { coins, xp: xpItems.reduce((a, x) => a + x.xp, 0), tiers: list.filter((x) => !x.paid).map((x) => x.tier), paidTiers: list.filter((x) => x.paid).map((x) => x.tier) };
  }

  /** Reached rewards not claimed yet: [{ tier, paid }] (paid ones only with the Link Pass, and only if not empty). */
  ready(p = this.data) {
    const out = [];
    const top = tierOf(p.xp);
    for (let t = 1; t <= top; t++) if (!p.claimed.includes(t) && !isEmpty(REWARDS[t - 1])) out.push({ tier: t, paid: false });
    if (p.premium) for (let t = 1; t <= top; t++) if (!p.claimedP.includes(t) && !isEmpty(PREMIUM[t - 1])) out.push({ tier: t, paid: true });
    return out;
  }
  mark(p, list) {
    for (const x of list) (x.paid ? p.claimedP : p.claimed).push(x.tier);
  }

  /**
   * A new season started: gives the rewards reached but not claimed, then restarts at tier 0
   * (the Link Pass must be bought again). Returns { season, coins, xp, tiers, paidTiers } or null.
   */
  rollover(force = false) {
    const p = this.data;
    const cur = seasonAt(this.now()).n;
    if (!force && p.season >= cur) return null;
    const left = this.ready(p);
    const ended = p.season;
    // the new season is saved first, so paying (which may call back into the pass) never pays twice
    this.store.data.seasonPass = fresh(force ? Math.max(cur, p.season) : cur);
    this.store.save();
    const paid = left.length ? this.pay(left, true) : { coins: 0, xp: 0, tiers: [], paidTiers: [] };
    return { season: ended, ...paid };
  }

  /** Checks for a new season (called before every read or change). */
  tick() {
    const r = this.rollover();
    if (r) this.onSeasonEnd(r);
    return r;
  }

  /**
   * Adds pass XP from completed challenges. Does nothing before season 1 starts.
   * Returns { from, to, ready } (tiers before / after, rewards waiting) or null.
   */
  addXp(n) {
    n = Math.floor(Number(n) || 0);
    if (n <= 0) return null;
    this.tick();
    if (seasonAt(this.now()).upcoming) return null;
    const p = this.data;
    const from = tierOf(p.xp);
    p.xp = Math.min(MAX_XP, p.xp + n);
    this.store.save();
    const to = tierOf(p.xp);
    return { from, to, ready: this.ready(p).length };
  }

  /** Claims one reached tier of a track (paid = bottom row). */
  claim(tier, paid = false) {
    this.tick();
    const p = this.data;
    tier = Math.floor(Number(tier));
    paid = !!paid;
    if (!(tier >= 1 && tier <= TIERS)) throw new Error('Palier invalide');
    if (tier > tierOf(p.xp)) throw new Error('Ce palier n\'est pas encore atteint');
    if (paid && !p.premium) throw new Error('Débloque le Link Pass pour récupérer cette récompense');
    if (isEmpty((paid ? PREMIUM : REWARDS)[tier - 1])) throw new Error('Rien à récupérer sur ce palier');
    if ((paid ? p.claimedP : p.claimed).includes(tier)) throw new Error('Récompense déjà récupérée');
    this.mark(p, [{ tier, paid }]);
    this.store.save();
    return this.pay([{ tier, paid }]);
  }

  /** Claims every reached reward (both tracks). */
  claimAll() {
    this.tick();
    const p = this.data;
    const left = this.ready(p);
    if (!left.length) return { coins: 0, xp: 0, tiers: [], paidTiers: [] };
    this.mark(p, left);
    this.store.save();
    return this.pay(left);
  }

  /** Buys the Link Pass for this season with LinkCoins (the paid rewards of reached tiers unlock at once). */
  buy() {
    this.tick();
    const p = this.data;
    if (p.premium) throw new Error('Tu as déjà le Link Pass de cette saison');
    this.spendLinkCoins(PASS_PRICE, `Link Pass · saison ${p.season}`); // throws when there are not enough
    p.premium = true;
    this.store.save();
    return { season: p.season, price: PASS_PRICE };
  }

  // ---- Admin (tests)
  setTier(t) {
    const p = this.data;
    t = Math.max(0, Math.min(TIERS, Math.floor(Number(t) || 0)));
    p.xp = t * XP_PER_TIER;
    p.claimed = p.claimed.filter((x) => x <= t);
    p.claimedP = p.claimedP.filter((x) => x <= t);
    this.store.save();
  }
  adminXp(n) {
    const p = this.data;
    p.xp = Math.max(0, Math.min(MAX_XP, p.xp + Math.trunc(Number(n) || 0)));
    p.claimed = p.claimed.filter((x) => x <= tierOf(p.xp));
    p.claimedP = p.claimedP.filter((x) => x <= tierOf(p.xp));
    this.store.save();
  }
  /** Gives (true) or removes (false) the Link Pass of the current season, without LinkCoins. */
  setPremium(on) {
    const p = this.data;
    p.premium = !!on;
    if (!on) p.claimedP = [];
    this.store.save();
  }
  reset() {
    this.store.data.seasonPass = fresh(seasonAt(this.now()).n);
    this.store.save();
  }
  /** Same as a real end of season: gives what is left and restarts at tier 0. */
  simulateEnd() { return this.rollover(true); }

  /** Everything the Défis page needs. */
  info() {
    this.tick();
    const now = this.now();
    const s = seasonAt(now);
    const p = this.data;
    const tier = tierOf(p.xp);
    const max = tier >= TIERS;
    const state = (r, claimed, owned) => (isEmpty(r) ? 'empty' : claimed.includes(r.tier) ? 'claimed' : owned && r.tier <= tier ? 'ready' : 'locked');
    const nextFree = REWARDS.find((r) => r.tier > tier && !isEmpty(r)) || null;
    return {
      season: p.season, upcoming: s.upcoming, start: s.start, end: s.end,
      daysLeft: Math.max(0, Math.ceil((s.end - now) / DAY)), startsIn: s.upcoming ? Math.max(0, Math.ceil((s.start - now) / DAY)) : 0,
      xp: p.xp, tier, max, into: max ? XP_PER_TIER : p.xp - tier * XP_PER_TIER, perTier: XP_PER_TIER, tiers: TIERS,
      premium: p.premium, price: PASS_PRICE,
      ready: this.ready(p).length,
      next: nextFree,
      rewards: REWARDS.map((r) => ({ ...r, state: state(r, p.claimed, true) })),
      paid: PREMIUM.map((r) => ({ ...r, state: state(r, p.claimedP, p.premium) })),
    };
  }
}

module.exports = { SeasonPass, passXpFrom, PASS_KINDS, REWARDS, PREMIUM, buildRewards, buildPremium, seasonAt, seasonStart, tierOf, SEASON_START, SEASON_WEEKS, TIERS, XP_PER_TIER, PASS_PRICE };
