// Season pass tests: node --test test   (from the project folder)
const test = require('node:test');
const assert = require('node:assert/strict');
const LGTime = require('../src/lgtime');
const { SeasonPass, REWARDS, PREMIUM, PASS_PRICE, passXpFrom, seasonAt, seasonStart, tierOf, TIERS, XP_PER_TIER } = require('../src/seasonpass');
const { Challenges, xpForLevel } = require('../src/challenges');
const { Shop } = require('../src/shop');

const H = 3600000;
/** Paris wall-clock time → ms (lgtime handles summer / winter time). */
const paris = (key, h = 1, mi = 0) => LGTime.dayStartOf(key) + (h - 1) * H + mi * 60000;

/** A fake app: store + challenges + shop + pass, wired like main.js. */
function makeApp(now, data = {}) {
  const store = { data: { settings: {}, ...data }, saves: 0, save() { this.saves++; } };
  const clock = { t: now };
  const shop = new Shop(store);
  let pass;
  const results = [];
  const challenges = new Challenges({
    store, getGames: () => [], getRunning: () => new Map(), getFriends: () => null,
    onComplete: (r) => { // same order as main.js announceChallenges
      r.pass = pass ? pass.addXp(passXpFrom(r)) : null;
      r.tokens = shop.reward(r);
      results.push(r);
    },
  });
  const ended = [];
  pass = new SeasonPass({
    store, now: () => clock.t,
    payCoins: (n, why) => shop.add(n, why),
    payXp: (items) => challenges.grantItems(items, 'pass'),
    spendLinkCoins: (n, why) => shop.spendLink(n, why),
    onSeasonEnd: (s) => ended.push(s),
  });
  return { store, clock, shop, challenges, pass, results, ended };
}
/** What Challenges.check() reports for a finished challenge. */
const challengeDone = (app, xp, kind = 'daily') => {
  const p = app.challenges.data;
  p.xp += xp;
  app.challenges.onComplete({ completed: [{ title: 'Joue 30 min', xp, kind }], levelUp: null, level: app.challenges.levelInfo() });
};

test('reward table: 100 tiers, about 5 000 Geek Coins and 10 000 XP, the biggest at tier 100', () => {
  assert.equal(REWARDS.length, TIERS);
  const coins = REWARDS.reduce((a, r) => a + r.coins, 0);
  const xp = REWARDS.reduce((a, r) => a + r.xp, 0);
  assert.ok(coins >= 4800 && coins <= 5400, `coins ${coins}`);
  assert.ok(xp >= 9500 && xp <= 10500, `xp ${xp}`);
  for (const r of REWARDS) assert.ok(r.coins > 0 || r.xp > 0, `tier ${r.tier} gives something`);
  const last = REWARDS[99];
  assert.equal(last.size, 'max');
  for (const r of REWARDS.slice(0, 99)) assert.ok(r.coins < last.coins && r.xp < last.xp);
  assert.deepEqual(REWARDS.filter((r) => r.size === 'big').map((r) => r.tier), [10, 20, 30, 40, 50, 60, 70, 80, 90]);
  // normal tiers alternate coins / XP
  assert.ok(REWARDS[0].coins > 0 && !REWARDS[0].xp && REWARDS[1].xp > 0 && !REWARDS[1].coins);
});

test('tiers from pass XP', () => {
  assert.equal(XP_PER_TIER, 100);
  assert.equal(tierOf(0), 0);
  assert.equal(tierOf(99), 0);
  assert.equal(tierOf(100), 1);
  assert.equal(tierOf(2350), 23);
  assert.equal(tierOf(999999), 100);
});

test('season calendar: 8 weeks from Monday 21 December 2026 at 1:00 Paris, then the next ones', () => {
  assert.equal(seasonStart(1), paris('2026-12-21'));
  assert.equal(seasonStart(2), paris('2027-02-15'));
  assert.equal(seasonStart(3), paris('2027-04-12')); // summer time: still 1:00 in Paris
  assert.equal(new Date(seasonStart(3)).toISOString(), '2027-04-11T23:00:00.000Z');
  assert.deepEqual(seasonAt(paris('2026-12-21', 0, 59)), { n: 1, start: seasonStart(1), end: seasonStart(2), upcoming: true });
  assert.equal(seasonAt(paris('2026-12-21')).upcoming, false);
  assert.equal(seasonAt(paris('2027-02-15', 0, 59)).n, 1);
  assert.equal(seasonAt(paris('2027-02-15')).n, 2);
  assert.equal(seasonAt(paris('2027-05-10', 15)).n, 3);
  assert.equal(seasonAt(paris('2027-06-10', 15)).n, 4);
});

test('existing players start at tier 0 (migration), garbage is cleaned', () => {
  const app = makeApp(paris('2027-01-05', 12), { progress: { xp: 5000, history: [], completed: {} }, shop: { coins: 300 } });
  const i = app.pass.info();
  assert.equal(i.season, 1);
  assert.equal(i.tier, 0);
  assert.equal(i.ready, 0);
  assert.deepEqual(app.store.data.seasonPass, { v: 2, season: 1, xp: 0, claimed: [], premium: false, claimedP: [] });
  app.store.data.seasonPass = { season: 'x', xp: -5, claimed: [3, 3, 'a', 500] };
  assert.deepEqual(app.pass.data, { v: 2, season: 1, xp: 0, claimed: [3], premium: false, claimedP: [] });
});

test('challenge XP feeds the pass, even at level 100; nothing before the season starts', () => {
  const before = makeApp(paris('2026-12-18', 12));
  challengeDone(before, 60);
  assert.equal(before.pass.info().xp, 0);
  assert.equal(before.pass.info().upcoming, true);

  const app = makeApp(paris('2027-01-05', 12));
  challengeDone(app, 60, 'daily');
  challengeDone(app, 300, 'weekly');
  challengeDone(app, 150, 'onetime');
  assert.equal(app.pass.info().xp, 510);
  assert.deepEqual(app.results[2].pass, { from: 3, to: 5, ready: 5 });

  const max = makeApp(paris('2027-01-05', 12), { progress: { xp: xpForLevel(100), history: [], completed: {} } });
  challengeDone(max, 90);
  assert.equal(max.challenges.levelInfo().level, 100);
  assert.equal(max.pass.info().xp, 90);
});

test('no XP loop: admin, wheel and pass XP never count for the pass', () => {
  const app = makeApp(paris('2027-01-05', 12));
  app.challenges.grant({ xp: 5000, title: 'Cadeau (admin)' });
  app.challenges.grant({ xp: 35, title: 'Roulette : 35 XP', kind: 'wheel' });
  assert.equal(app.pass.info().xp, 0);
  app.pass.setTier(30);
  app.pass.claimAll(); // pays thousands of XP through grantItems
  assert.equal(app.pass.info().xp, 3000);
  assert.ok(app.results.some((r) => r.completed.some((c) => c.kind === 'pass')));
});

test('no double Geek Coins: pass XP gives no coins per XP, claimed coins are paid once', () => {
  const app = makeApp(paris('2027-01-05', 12));
  app.pass.setTier(2);
  const c0 = app.shop.data.coins;
  const r1 = app.pass.claim(1); // 20 Geek Coins
  assert.equal(r1.coins, REWARDS[0].coins);
  assert.equal(app.shop.data.coins, c0 + REWARDS[0].coins);
  const r2 = app.pass.claim(2); // XP only, below a level up
  assert.equal(r2.xp, REWARDS[1].xp);
  assert.equal(app.shop.data.coins, c0 + REWARDS[0].coins, 'XP of the pass gave no Geek Coins');
  assert.throws(() => app.pass.claim(2), /déjà/);
  assert.throws(() => app.pass.claim(3), /pas encore/);
  assert.deepEqual(app.pass.claimAll(), { coins: 0, xp: 0, tiers: [], paidTiers: [] });
  // history labels
  assert.equal(app.shop.data.log[0].why, 'Link Pass · palier 1');
  assert.equal(app.challenges.data.history[0].title, 'Link Pass · palier 2');
  assert.equal(app.challenges.data.history[0].kind, 'pass');
});

test('claim all: every reached tier once, coins and XP added up', () => {
  const app = makeApp(paris('2027-01-05', 12));
  app.pass.setTier(10);
  app.pass.claim(3);
  const r = app.pass.claimAll();
  assert.deepEqual(r.tiers, [1, 2, 4, 5, 6, 7, 8, 9, 10]);
  const want = REWARDS.slice(0, 10).filter((x) => x.tier !== 3);
  assert.equal(r.coins, want.reduce((a, x) => a + x.coins, 0));
  assert.equal(r.xp, want.reduce((a, x) => a + x.xp, 0));
  assert.equal(app.pass.info().ready, 0);
});

test('end of season: unclaimed rewards are given automatically, then tier 0 of the next season', () => {
  const app = makeApp(paris('2027-02-10', 12));
  app.pass.setTier(12);
  app.pass.claim(1);
  const coins0 = app.shop.data.coins;
  app.clock.t = paris('2027-02-15', 1, 5); // season 2 started
  const i = app.pass.info();
  assert.equal(i.season, 2);
  assert.equal(i.tier, 0);
  assert.equal(app.ended.length, 1);
  const s = app.ended[0];
  assert.equal(s.season, 1);
  assert.deepEqual(s.tiers, [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const want = REWARDS.slice(1, 12);
  assert.equal(s.coins, want.reduce((a, x) => a + x.coins, 0));
  assert.equal(app.shop.data.coins - coins0 >= s.coins, true); // + level-up coins, if any
  assert.equal(app.shop.data.log.find((l) => /palier 2 /.test(l.why) || /palier 3/.test(l.why)).why.includes('fin de saison'), true);
  // only once
  app.pass.info();
  assert.equal(app.ended.length, 1);
  // the pass XP paid at the end of the season did not feed the new season
  assert.equal(app.pass.info().xp, 0);
});

test('a player away for several seasons gets the rewards of the season they played', () => {
  const app = makeApp(paris('2027-01-10', 12));
  app.pass.setTier(4);
  app.clock.t = paris('2027-06-01', 12); // season 3
  const i = app.pass.info();
  assert.equal(i.season, 3);
  assert.deepEqual(app.ended[0].tiers, [1, 2, 3, 4]);
  assert.equal(app.ended[0].season, 1);
});

test('admin: set tier, add pass XP, reset, simulate the end of the season', () => {
  const app = makeApp(paris('2027-01-05', 12));
  app.pass.setTier(40);
  assert.equal(app.pass.info().tier, 40);
  app.pass.claimAll();
  app.pass.setTier(5);
  assert.deepEqual(app.pass.data.claimed, [1, 2, 3, 4, 5]);
  app.pass.adminXp(250);
  assert.equal(app.pass.info().xp, 750);
  const end = app.pass.simulateEnd();
  assert.deepEqual(end.tiers, [6, 7]);
  assert.equal(app.pass.info().tier, 0);
  assert.equal(app.pass.info().season, 1);
  app.pass.setTier(3);
  app.pass.reset();
  assert.deepEqual(app.store.data.seasonPass, { v: 2, season: 1, xp: 0, claimed: [], premium: false, claimedP: [] });
});

/** Fills the (empty for now) paid track for a test, then puts it back. */
function withPremium(fill, fn) {
  const old = PREMIUM.map((r) => ({ ...r }));
  fill.forEach(([t, coins, xp]) => { PREMIUM[t - 1].coins = coins; PREMIUM[t - 1].xp = xp; });
  try { fn(); } finally { old.forEach((r, i) => Object.assign(PREMIUM[i], r)); }
}

test('LinkCoins: admin adds and removes, never below 0, logged', () => {
  const app = makeApp(paris('2027-01-05', 12));
  assert.equal(app.shop.data.linkCoins, 0);
  assert.equal(app.shop.addLink(1500, 'LinkCoins ajoutés (admin)'), 1500);
  assert.equal(app.shop.addLink(-2000, 'LinkCoins retirés (admin)'), -1500);
  assert.equal(app.shop.data.linkCoins, 0);
  assert.equal(app.shop.data.lcLog.length, 2);
  assert.equal(app.shop.list(1).linkCoins, 0);
});

test('buying the Link Pass: 1000 LinkCoins, once a season, refused without enough', () => {
  const app = makeApp(paris('2027-01-05', 12));
  assert.equal(PASS_PRICE, 1000);
  app.shop.addLink(999, 'test');
  assert.throws(() => app.pass.buy(), /Il te manque 1 LinkCoins/);
  assert.equal(app.pass.info().premium, false);
  app.shop.addLink(1, 'test');
  app.pass.buy();
  assert.equal(app.shop.data.linkCoins, 0);
  assert.equal(app.pass.info().premium, true);
  assert.equal(app.shop.data.lcLog[0].why, 'Link Pass · saison 1');
  assert.throws(() => app.pass.buy(), /déjà/);
  // the Geek Coins are untouched
  assert.equal(app.shop.data.coins, 0);
});

test('paid track: empty for now (nothing to claim), locked without the Link Pass', () => {
  const app = makeApp(paris('2027-01-05', 12));
  app.pass.setTier(10);
  const i = app.pass.info();
  assert.equal(i.paid.length, 100);
  assert.ok(i.paid.every((r) => r.state === 'empty'));
  assert.equal(i.ready, 10);
  assert.throws(() => app.pass.claim(1, true), /Débloque le Link Pass/);
  app.pass.setPremium(true);
  assert.throws(() => app.pass.claim(1, true), /Rien à récupérer/);
});

test('buying late unlocks the paid rewards already reached; claim all takes both tracks', () => {
  withPremium([[1, 100, 0], [2, 0, 200], [5, 300, 0], [40, 999, 0]], () => {
    const app = makeApp(paris('2027-01-05', 12));
    app.pass.setTier(30);
    let i = app.pass.info();
    assert.equal(i.paid[0].state, 'locked');
    assert.equal(i.ready, 30); // free only
    app.shop.addLink(1000, 'test');
    app.pass.buy();
    i = app.pass.info();
    assert.deepEqual([i.paid[0].state, i.paid[1].state, i.paid[4].state, i.paid[39].state, i.paid[2].state], ['ready', 'ready', 'ready', 'locked', 'empty']);
    assert.equal(i.ready, 33);
    const c0 = app.shop.data.coins;
    const r = app.pass.claim(5, true);
    assert.equal(r.coins, 300);
    assert.equal(app.shop.data.coins, c0 + 300);
    assert.equal(app.shop.data.log[0].why, 'Link Pass · palier 5 (payant)');
    const all = app.pass.claimAll();
    assert.deepEqual(all.paidTiers, [1, 2]);
    assert.equal(all.tiers.length, 30);
    assert.equal(app.pass.info().ready, 0);
  });
});

test('end of season: paid rewards given too, then the Link Pass must be bought again', () => {
  withPremium([[3, 50, 0], [4, 0, 80]], () => {
    const app = makeApp(paris('2027-02-10', 12));
    app.pass.setTier(5);
    app.pass.setPremium(true);
    app.pass.claim(3, true);
    app.clock.t = paris('2027-02-16', 12);
    const i = app.pass.info();
    assert.equal(i.premium, false);
    assert.equal(i.season, 2);
    assert.deepEqual(app.ended[0].paidTiers, [4]);
    assert.deepEqual(app.ended[0].tiers, [1, 2, 3, 4, 5]);
  });
});

test('migration from the first version of the pass (v1, no paid track)', () => {
  const app = makeApp(paris('2027-01-05', 12), { seasonPass: { v: 1, season: 1, xp: 450, claimed: [1, 2] } });
  assert.deepEqual(app.pass.data, { v: 2, season: 1, xp: 450, claimed: [1, 2], premium: false, claimedP: [] });
  assert.equal(app.pass.info().ready, 2);
});
