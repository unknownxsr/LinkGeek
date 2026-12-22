/**
 * Shop: themes and profile frames bought with tokens ("Geek Coins").
 * Tokens are earned by completing challenges (1 token per 8 XP) and by reaching
 * new levels (20 + 5 × level). XP from admin gifts, the wheel and the season pass
 * (kinds 'admin', 'wheel', 'pass') gives no tokens for
 * the challenge part. Everything is stored locally in store.data.shop.
 *
 * Since 2.1 the Boutique sells 10 items a day (4 common, 3 rare, 2 epic, 1 legendary),
 * the same for every player: the selection comes from the date and changes at 1:00
 * (Paris time). Items are grouped in 4 collections. The themes and frames sold before
 * 2.1 were removed for everyone (main.js takes them out of old saves, see LEGACY_IDS).
 */
const RARITIES = {
  common: { name: 'Commun', order: 0, price: 500 },
  rare: { name: 'Rare', order: 1, price: 1000 },
  epic: { name: 'Épique', order: 2, price: 1800 },
  legendary: { name: 'Légendaire', order: 3, price: 3000 },
};
const DAILY_SLOTS = { legendary: 1, epic: 2, rare: 3, common: 4 }; // 10 items, shown in this order
const COLLECTIONS = {
  elements: { name: 'Éléments' },
  arcade: { name: 'Arcade & rétro' },
  matieres: { name: 'Matières précieuses' },
  cosmos: { name: 'Cosmos & arcanes' },
};
const rg = (rgb, a = 0.35) => `radial-gradient(120px 60px at 90% 0%, rgba(${rgb},${a}), transparent)`;
/** c: colours of the little preview drawn in the Boutique (the full look is in styles.css). */
// The 20 themes sold until December 2026 are set aside in archives/themes-v1 (list, styles, canvas effects).
// Their ids are NOT in LEGACY_IDS: a player's save keeps them, so a theme that comes back is still owned.
// New themes (typeface and block shapes, not backdrops) go here.
const THEMES = [
  { id: 'matchday', col: 'arcade', rarity: 'rare', name: 'Jour de match', desc: 'Papier crème, blocs noirs et rouge vif, comme une affiche de résultat',
    c: { bg: '#f3eee3', side: '#f3eee3', card: '#111010', text: '#111010', muted: '#655f54', accent: '#e2101e', glow: 'none' }, symbol: '#e2101e' },
];
/**
 * Profile picture frames: once bought, chosen like the rank frames ("Modifier le profil")
 * and seen by friends (users/{uid}/frame). Ids start with "f_" so they never clash with rank keys.
 */
const FRAMES = [
  { id: 'f_braise', col: 'elements', rarity: 'common', name: 'Braise', desc: 'Un dégradé de braise rougeoyante' },
  { id: 'f_maree', col: 'elements', rarity: 'rare', name: 'Marée', desc: 'Une eau turquoise qui ondule sans fin' },
  { id: 'f_orage', col: 'elements', rarity: 'epic', name: 'Orage', desc: 'Des éclairs qui tournent et crépitent' },
  { id: 'f_phenix', col: 'elements', rarity: 'legendary', name: 'Phénix', desc: 'Des flammes qui tourbillonnent et des étincelles qui s\'envolent' },
  { id: 'f_cartouche', col: 'arcade', rarity: 'common', name: 'Cartouche', desc: 'Le plastique gris des consoles d\'antan' },
  { id: 'f_pixel', col: 'arcade', rarity: 'rare', name: '8 bits', desc: 'Des coins en pixels et des couleurs qui défilent' },
  { id: 'f_crt', col: 'arcade', rarity: 'epic', name: 'Néon CRT', desc: 'Un double néon magenta et cyan qui grésille' },
  { id: 'f_boss', col: 'arcade', rarity: 'legendary', name: 'Boss final', desc: 'Une bordure en fusion secouée par un glitch RGB' },
  { id: 'f_acier', col: 'matieres', rarity: 'common', name: 'Acier brossé', desc: 'Un métal brossé aux reflets froids' },
  { id: 'f_marbre', col: 'matieres', rarity: 'rare', name: 'Marbre', desc: 'Des veines de marbre qui glissent lentement' },
  { id: 'f_or', col: 'matieres', rarity: 'epic', name: 'Or liquide', desc: 'De l\'or poli parcouru d\'un reflet' },
  { id: 'f_lune', col: 'cosmos', rarity: 'common', name: 'Lune', desc: 'Une pierre lunaire argentée et ses cratères' },
  { id: 'f_constel', col: 'cosmos', rarity: 'rare', name: 'Constellation', desc: 'Un ciel de nuit et des étoiles qui scintillent' },
  { id: 'f_sceau', col: 'cosmos', rarity: 'epic', name: 'Sceau', desc: 'Un anneau runique doré qui tourne lentement' },
  { id: 'f_trounoir', col: 'cosmos', rarity: 'legendary', name: 'Trou noir', desc: 'Un disque d\'accrétion qui tourbillonne autour de ta photo' },
];
for (const it of [...THEMES, ...FRAMES]) it.price = RARITIES[it.rarity].price;

/** Ids of the themes and frames removed for everyone (sold before 2.1, or dropped in the December 2026 theme review): main.js cleans them out of old saves. */
const LEGACY_IDS = ['neon', 'ocean', 'forest', 'ember', 'sakura', 'synthwave', 'royal', 'aurora', 'holo', 'tempete', 'cristal', 'cyber', 'f_inferno', 'f_glacier', 'f_prism', 'f_void',
  // themes removed in the theme review of December 2026
  'givre', 'bits16', 'cuivre', 'jade', 'minuit', 'abysses', 'ambre', 'vapor', 'obsidienne', 'astral', 'comete', 'volcan', 'arcade', 'glitch'];

const LGTime = require('./lgtime'); // Linkgeek day: from 1:00 to 1:00, Paris time
const nowMs = () => Number(process.env.LINKGEEK_TEST_NOW) || Date.now(); // tests can fake the date

/* ---- Daily Boutique: same 10 items for everyone, new ones every day at 1:00 (Paris time) ---- */
/** The Boutique day (YYYY-MM-DD): the Linkgeek day, which turns at 1:00 (Paris time). */
const shopDay = (t = nowMs()) => LGTime.dayKey(t);
/** When the next Boutique opens (timestamp of the next 1:00 in Paris). */
const nextRotation = (t = nowMs()) => LGTime.nextDay(t);
const prevDay = (day) => LGTime.addDays(day, -1);
/** Small seeded random generator: the same day gives the same Boutique on every PC. */
function seeded(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h += 0x6d2b79f5; let x = h; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
/** The ids on sale on a given day: 1 legendary, 2 epic, 3 rare, 4 common; yesterday's items come back last. */
function dailyIds(day, avoidYesterday = true) {
  const rnd = seeded(`linkgeek-shop-${day}`);
  const before = avoidYesterday ? new Set(dailyIds(prevDay(day), false)) : new Set();
  const out = [];
  for (const [rar, n] of Object.entries(DAILY_SLOTS)) {
    const pool = [...THEMES, ...FRAMES].filter((it) => it.rarity === rar).map((it) => ({ id: it.id, k: rnd() + (before.has(it.id) ? 1 : 0) }));
    pool.sort((a, b) => a.k - b.k);
    out.push(...pool.slice(0, n).map((x) => x.id));
  }
  return out;
}

/**
 * Daily wheel: one free spin per day (local midnight). Weights are percentages,
 * from the most likely prize to the rarest. A theme won when every theme is
 * already owned is paid as THEME_DUPLICATE tokens instead.
 */
const WHEEL = [
  // keys kept from the first economy (they style the slices); amounts lowered in 1.8.1
  { key: 'c10', kind: 'coins', n: 5, w: 35 },
  { key: 'x15', kind: 'xp', n: 15, w: 25 },
  { key: 'c25', kind: 'coins', n: 10, w: 18 },
  { key: 'x35', kind: 'xp', n: 35, w: 12 },
  { key: 'c50', kind: 'coins', n: 25, w: 8 },
  { key: 'theme', kind: 'theme', n: 1, w: 2 },
];
const THEME_ODDS = { common: 60, rare: 28, epic: 10, legendary: 2 }; // wheel "random theme" prize
const THEME_DUPLICATE = 150;
/**
 * Days of the wheel and the login streak: Linkgeek days (1:00 → 1:00, Paris time).
 * Saves from before that change hold a calendar day in "day": a day counts as done if either
 * "day" or the Linkgeek day of "at" says so (no second spin or bonus on the update night),
 * and a streak stays alive if either of them is today or yesterday (no streak lost).
 */
const dayKey = (t) => LGTime.dayKey(t);
const daysOf = (x) => [x && x.day, x && x.at ? dayKey(x.at) : null].filter(Boolean);

/**
 * Login streak: opening Linkgeek on consecutive days gives a growing token bonus
 * (day 1 → 10 … day 7 and after → 50). Missing a day starts again at day 1.
 */
const STREAK_BONUS = [10, 15, 20, 25, 30, 35, 50];
const streakBonus = (n) => STREAK_BONUS[Math.min(Math.max(n, 1), STREAK_BONUS.length) - 1];

/**
 * Offre du jour: one of today's 10 items the player does not own, at -30 % until the
 * Boutique changes. Picked at the first look of the day and kept in store.data.shop.deal,
 * so it does not change after a restart or a purchase.
 */
const DEAL_PCT = 30;
const dealPrice = (price) => Math.max(5, Math.round((price * (100 - DEAL_PCT)) / 100 / 5) * 5);

const XP_PER_TOKEN = 8;
const tokensForXp = (xp) => Math.max(0, Math.round(xp / XP_PER_TOKEN));
const tokensForLevel = (lv) => 20 + 5 * lv;

const findItem = (id) => {
  const t = THEMES.find((x) => x.id === id);
  if (t) return { ...t, kind: 'theme' };
  const f = FRAMES.find((x) => x.id === id);
  return f ? { ...f, kind: 'frame' } : null;
};

class Shop {
  constructor(store) { this.store = store; }

  get data() {
    const d = this.store.data;
    if (!d.shop || typeof d.shop !== 'object') d.shop = {};
    const s = d.shop;
    s.coins = Number(s.coins) || 0;
    s.owned = Array.isArray(s.owned) ? s.owned : [];
    s.frames = Array.isArray(s.frames) ? s.frames : []; // bought profile frames
    s.log = Array.isArray(s.log) ? s.log : [];   // [{ at, n, why }]
    // LinkCoins: second currency, spent on the Link Pass (seasonpass.js); for now only the admin gives them
    s.linkCoins = Math.max(0, Math.trunc(Number(s.linkCoins) || 0));
    s.lcLog = Array.isArray(s.lcLog) ? s.lcLog : []; // [{ at, n, why }]
    return s;
  }

  owns(id) { return this.data.owned.includes(id) && THEMES.some((t) => t.id === id); }
  ownsItem(it) { return it.kind === 'frame' ? this.data.frames.includes(it.id) : this.data.owned.includes(it.id); }

  /** Today's Boutique: { day, endsAt, ids }. */
  today(now = nowMs()) {
    const day = shopDay(now);
    return { day, endsAt: nextRotation(now), ids: dailyIds(day) };
  }

  /** Today's deal ({ id, kind, name, price, was, pct, endsAt, owned }) or null. */
  deal(now = nowMs()) {
    const s = this.data;
    const { day, endsAt, ids } = this.today(now);
    if (!s.deal || s.deal.day !== day) {
      const pool = ids.filter((id) => !this.ownsItem(findItem(id)));
      s.deal = { day, id: pool.length ? pool[require('crypto').randomInt(pool.length)] : null };
      this.store.save();
    }
    const it = s.deal.id && findItem(s.deal.id);
    if (!it || !ids.includes(it.id)) return null;
    return {
      id: it.id, kind: it.kind, name: it.name, desc: it.desc, rarity: it.rarity,
      price: dealPrice(it.price), was: it.price, pct: DEAL_PCT, endsAt, owned: this.ownsItem(it),
    };
  }

  /** Price paid today for an item: the deal price if it is today's deal. */
  priceOf(it, now = nowMs()) {
    const d = this.data.deal;
    return d && d.day === shopDay(now) && d.id === it.id ? dealPrice(it.price) : it.price;
  }

  ownedFrames() { return this.data.frames.filter((id) => FRAMES.some((f) => f.id === id)); }

  /** Buys one of today's items (theme or frame). Returns the item. */
  buy(id) {
    const it = findItem(String(id));
    if (!it) throw new Error('Article introuvable');
    const s = this.data;
    if (this.ownsItem(it)) throw new Error(it.kind === 'frame' ? 'Tu possèdes déjà ce contour' : 'Tu possèdes déjà ce thème');
    if (!this.today().ids.includes(it.id)) throw new Error('Cet article n\'est pas en vente aujourd\'hui');
    const price = this.priceOf(it);
    if (s.coins < price) throw new Error(`Il te manque ${price - s.coins} Geek Coins`);
    s.coins -= price;
    (it.kind === 'frame' ? s.frames : s.owned).push(it.id);
    s.log.unshift({ at: Date.now(), n: -price, why: `Achat : ${it.kind === 'frame' ? 'contour' : 'thème'} ${it.name}${price < it.price ? ' (offre du jour)' : ''}` });
    s.log = s.log.slice(0, 40);
    this.store.save();
    return it;
  }
  buyFrame(id) { return this.buy(id); }

  /** Adds (n > 0) or removes (n < 0) LinkCoins; never below 0. Returns the change. */
  addLink(n, why) {
    const s = this.data;
    n = Math.trunc(Number(n) || 0);
    const next = Math.max(0, s.linkCoins + n);
    const d = next - s.linkCoins;
    if (!d) return 0;
    s.linkCoins = next;
    s.lcLog.unshift({ at: Date.now(), n: d, why: String(why).slice(0, 120) });
    s.lcLog = s.lcLog.slice(0, 40);
    this.store.save();
    return d;
  }
  /** Spends LinkCoins, or throws when there are not enough. */
  spendLink(n, why) {
    const s = this.data;
    if (s.linkCoins < n) throw new Error(`Il te manque ${(n - s.linkCoins).toLocaleString('fr-FR')} LinkCoins`);
    return -this.addLink(-n, why);
  }

  add(n, why) {
    if (!n) return 0;
    const s = this.data;
    s.coins += n;
    s.log.unshift({ at: Date.now(), n, why: String(why).slice(0, 120) });
    s.log = s.log.slice(0, 40);
    this.store.save();
    return n;
  }

  /** First launch with the shop: tokens for every level already reached. */
  init(level) {
    const s = this.data;
    if (s.maxLevelPaid !== undefined) return 0;
    let n = 0;
    for (let lv = 2; lv <= level; lv++) n += tokensForLevel(lv);
    s.maxLevelPaid = level;
    return this.add(n, `Bonus d'ouverture de la Boutique (niveaux 2 à ${level})`);
  }

  /** Called with each challenge result (see Challenges.onComplete). Returns tokens earned. */
  reward(r) {
    const s = this.data;
    let total = 0;
    for (const c of r.completed || []) {
      if (c.kind === 'admin' || c.kind === 'wheel' || c.kind === 'pass' || !(c.xp > 0)) continue; // no coins for gifted XP
      total += this.add(tokensForXp(c.xp), `Défi : ${c.title}`);
    }
    if (r.levelUp) {
      const from = Math.max(s.maxLevelPaid || 1, r.levelUp.from);
      for (let lv = from + 1; lv <= r.levelUp.to; lv++) total += this.add(tokensForLevel(lv), `Niveau ${lv} atteint`);
      s.maxLevelPaid = Math.max(s.maxLevelPaid || 1, r.levelUp.to);
      this.store.save();
    }
    return total;
  }

  /** Where the login streak stands (without changing it). */
  loginInfo(now = Date.now()) {
    const l = this.data.login || {};
    const today = dayKey(now);
    const yesterday = LGTime.addDays(today, -1);
    const claimed = daysOf(l).includes(today);
    const alive = claimed || daysOf(l).includes(yesterday);
    const streak = alive ? l.streak || 0 : 0;
    return { streak, best: l.best || 0, claimedToday: claimed, nextBonus: streakBonus(claimed ? streak + 1 : streak + 1), bonuses: STREAK_BONUS };
  }

  /** First opening of the day: extends (or restarts) the streak and pays its bonus. null if already done today. */
  claimLogin(now = Date.now()) {
    const s = this.data;
    const l = s.login || {};
    const today = dayKey(now);
    if (daysOf(l).includes(today) || (l.at && l.at > now + 3600000)) return null; // already today / clock set back
    const yesterday = LGTime.addDays(today, -1);
    const kept = daysOf(l).includes(yesterday);
    const streak = kept ? (l.streak || 0) + 1 : 1;
    const bonus = streakBonus(streak);
    s.login = { day: today, at: now, streak, best: Math.max(l.best || 0, streak) };
    this.add(bonus, `Série de connexion : jour ${streak}`);
    return { streak, bonus, best: s.login.best, broken: !!l.day && !kept && (l.streak || 0) > 1, nextBonus: streakBonus(streak + 1), bonuses: STREAK_BONUS };
  }

  /** Every item the admin can give or take back: themes and frames. */
  catalog() {
    const plural = { common: 'communs', rare: 'rares', epic: 'épiques', legendary: 'légendaires' };
    return [
      ...THEMES.map((t) => ({ id: t.id, kind: 'theme', name: t.name, group: `Thèmes ${plural[t.rarity]}` })),
      ...FRAMES.map((f) => ({ id: f.id, kind: 'frame', name: f.name, group: `Contours ${plural[f.rarity]}` })),
    ].map((x) => ({ ...x, owned: x.kind === 'frame' ? this.data.frames.includes(x.id) : this.data.owned.includes(x.id) }));
  }

  /** Admin: gives (remove = false) or takes back an item, without tokens. Returns the item. */
  grantItem(id, remove = false) {
    const it = this.catalog().find((x) => x.id === id);
    if (!it) throw new Error('Article de la Boutique inconnu');
    const s = this.data;
    const list = it.kind === 'frame' ? s.frames : s.owned;
    const i = list.indexOf(id);
    if (remove) { if (i >= 0) list.splice(i, 1); } else if (i < 0) list.push(id);
    this.store.save();
    return it;
  }

  /** Wheel state for the window: segments, whether today's free spin is still available. */
  wheel(now = Date.now()) {
    const w = this.data.wheel || {};
    return {
      segments: WHEEL.map(({ key, kind, n, w: pct }) => ({ key, kind, n, pct })),
      free: !daysOf(w).includes(dayKey(now)) && !(w.at > now), // clock set back: wait
      nextAt: LGTime.nextDay(now), // the next 1:00 (Paris time)
      last: w.last || null,
      duplicate: THEME_DUPLICATE,
      spins: w.spins || 0,
    };
  }

  /**
   * Spends today's free spin. Coins and themes are applied here; XP is returned
   * for the caller to add (it goes through the challenges / levels engine).
   */
  spin(now = Date.now()) {
    const s = this.data;
    if (!this.wheel(now).free) throw new Error('Tu as déjà tourné la roulette aujourd\'hui. Reviens demain !');
    const { randomInt } = require('crypto');
    let r = randomInt(100);
    let prize = WHEEL[0];
    for (const p of WHEEL) { if (r < p.w) { prize = p; break; } r -= p.w; }
    const out = { key: prize.key, kind: prize.kind, n: prize.n };
    if (prize.kind === 'coins') this.add(prize.n, `Roulette : ${prize.n} Geek Coins`);
    if (prize.kind === 'theme') {
      const left = THEMES.filter((t) => !s.owned.includes(t.id));
      if (left.length) {
        // rarity first (among rarities still missing), then a theme of it
        const groups = Object.entries(THEME_ODDS).map(([rr, w]) => ({ w, list: left.filter((t) => t.rarity === rr) })).filter((g) => g.list.length);
        let roll = randomInt(groups.reduce((a, g) => a + g.w, 0));
        const g = groups.find((x) => (roll -= x.w) < 0) || groups[0];
        const t = g.list[randomInt(g.list.length)];
        s.owned.push(t.id);
        s.log.unshift({ at: now, n: 0, why: `Roulette : thème ${t.name} gagné` });
        s.log = s.log.slice(0, 40);
        out.theme = { id: t.id, name: t.name };
      } else {
        this.add(THEME_DUPLICATE, 'Roulette : thème (tous déjà possédés) remplacé par des Geek Coins');
        out.duplicate = THEME_DUPLICATE;
      }
    }
    s.wheel = { day: dayKey(now), at: now, last: { ...out, at: now }, spins: ((s.wheel && s.wheel.spins) || 0) + 1, pendingXp: prize.kind === 'xp' ? prize.n : 0 };
    this.store.save();
    return out;
  }

  list(level = 1) {
    const s = this.data;
    const today = this.today();
    const onSale = new Set(today.ids);
    const mark = (it, kind) => ({ ...it, kind, owned: kind === 'frame' ? s.frames.includes(it.id) : s.owned.includes(it.id), inShop: onSale.has(it.id) });
    return {
      coins: s.coins,
      linkCoins: s.linkCoins,
      linkLog: s.lcLog.slice(0, 20),
      level,
      // every theme and frame (settings and profile list the owned ones)
      themes: THEMES.map((t) => mark(t, 'theme')),
      frames: FRAMES.map((f) => mark(f, 'frame')),
      today: { day: today.day, endsAt: today.endsAt, ids: today.ids },
      collections: COLLECTIONS,
      counts: { themes: THEMES.length, frames: FRAMES.length },
      now: nowMs(),
      rarities: RARITIES,
      themeOdds: THEME_ODDS,
      log: s.log.slice(0, 15),
      rates: { perXp: XP_PER_TOKEN, level: tokensForLevel(0), perLevel: 5 },
      wheel: this.wheel(),
      login: this.loginInfo(),
      deal: this.deal(),
    };
  }
}

module.exports = { Shop, SHOP_THEMES: THEMES, SHOP_FRAMES: FRAMES, LEGACY_IDS, shopDay, nextRotation, dailyIds, tokensForXp, tokensForLevel };
