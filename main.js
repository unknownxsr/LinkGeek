const { app, BrowserWindow, ipcMain, shell, dialog, protocol, net, Tray, Menu, nativeImage, safeStorage, powerMonitor, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const crypto = require('crypto');
const { Store } = require('./src/store');
const { Library } = require('./src/library');
const { Tracker } = require('./src/tracker');
const PlayerType = require('./src/playertype');
const Insights = require('./src/insights');
const Moments = require('./src/moments');
const Recap = require('./src/recap');
const Together = require('./src/together');
const Community = require('./src/community');
const { GoogleAuth } = require('./src/google');
const { Online } = require('./src/online');
const { Achievements, PAGES } = require('./src/achievements');
const { Challenges, RANKS, sanitizeRanks, levelFromXp, xpForLevel } = require('./src/challenges');
const { Covers } = require('./src/covers');
const { DiscordPresence } = require('./src/discord');
const { setupUpdater } = require('./src/updater');
const { Shop, SHOP_THEMES, LEGACY_IDS } = require('./src/shop');
const { SeasonPass, passXpFrom } = require('./src/seasonpass');
const { Genres, GENRES } = require('./src/genres');
const { Titles } = require('./src/titles');
const { News } = require('./src/news');
const { FortniteTracker } = require('./src/fortnite');
const { TwitchLink, cleanLink: cleanTwitch } = require('./src/twitch');
const { AccountLinks, cleanAccounts, cleanEpicStats, PROVIDERS: LINK_PROVIDERS, SIGN_IN } = require('./src/links');
const { Recommender } = require('./src/recommend');
const { Notifier } = require('./src/notifier');
const { Social, gameKey } = require('./src/social');
const { Chat } = require('./src/chat');
const { Safety } = require('./src/safety');
const { Feed } = require('./src/feed');
const { Competitive } = require('./src/competitive');
const { Gallery } = require('./src/xhgallery');
const { XhOverlay } = require('./src/xhoverlay');
const { PcOpt } = require('./src/pcopt');
const pcsys = require('./src/pcsys');
const LGTime = require('./src/lgtime'); // Linkgeek day / week: from 1:00 to 1:00, Paris time

const FREE_THEMES = ['classic', 'dark', 'light'];
const THEMES = {
  classic: { bg: '#05060b', symbol: '#c9cfdc' },
  dark: { bg: '#000000', symbol: '#d0d0d0' },
  light: { bg: '#eef2fb', symbol: '#2b3140' },
  // themes sold in the Boutique
  ...Object.fromEntries(SHOP_THEMES.map((t) => [t.id, { bg: t.c.bg, symbol: t.symbol }])),
};

protocol.registerSchemesAsPrivileged([
  { scheme: 'nexus-img', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

app.setName('Linkgeek');
app.setAppUserModelId('com.zenshyy.linkgeek');
const firstInstance = app.requestSingleInstanceLock();
if (!firstInstance) app.quit();

let win;
let tray;
let store;
let library;
let tracker;
let online;
let achievements;
let challenges;
let covers;
let updater;
let shop;
let seasonPass; // Link Pass (src/seasonpass.js)
let genres;
let titles;
let news;
let reco;
let fortnite; // Tracker: Fortnite stats of any player (src/fortnite.js)
let twitchLink; // verified Twitch account (src/twitch.js → Firebase functions)
let accountLinks; // verified Discord / Epic / YouTube accounts (src/links.js → Firebase functions)
const linkUrls = {}; // state -> sign-in address, to open it again (« Rouvrir la page »)
const discord = new DiscordPresence();
let lastFriendGames = null; // uid -> game id, to notify when a friend starts a game
let lastFriendOnline = null; // uid -> online?, to notify when a friend comes online
let lastFriendLive = null; // uid -> live start (0 = not live), to notify when a friend goes live on Twitch
let notifier = null; // overlay notifications (top-right, on top of games)
let social = null;   // invites, duels, coéquipiers, contact, parrainage
let chat = null;     // messagerie entre amis
let chatFriendsT = null;
let safety = null;   // blocage, confidentialité, signalements (src/safety.js)
let together = null; // time played with friends (src/together.js)
let community = null; // « Toi et la communauté » (src/community.js)
let feed = null;     // fil d'activité des amis (src/feed.js)
let feedGamesT = null;
let pcopt = null; // Optimisation PC et Mode compétition, sur ce PC uniquement (src/pcopt.js)
let competitive = null; // profil compétitif et outils FPS, sur ce PC uniquement (src/competitive.js)
let gallery = null; // galerie de viseurs de la communauté, en ligne (src/xhgallery.js)
let xhOverlay = null; // viseur « Bureau » affiché au centre de l'écran, au-dessus des jeux (src/xhoverlay.js)
// Public download page (button « Partager » in the top bar)
const DOWNLOAD_URL = 'https://github.com/unknownxsr/linkgeek/releases/latest';
let quitting = false;

/* ---------------- Notifications (Paramètres → Notifications) ----------------
 * Each type can be switched off. When Linkgeek is not the window in front (a game is,
 * or it is minimised / in the tray), they show at the top-right of the screen, on top of
 * the game. When Linkgeek is in front, the app shows its own toast instead. */
const NOTIF_TYPES = ['trophy', 'friendOnline', 'friendGame', 'friendLive', 'invite', 'message', 'duel', 'challenge', 'level', 'moment', 'recap', 'wheel', 'update'];
// Interface languages: French is the original; 'en' texts are written here with L(), the other
// languages are translated from the French by the notification window (renderer/i18n-xx.js).
const LANGS = ['fr', 'en', 'es', 'de', 'ru'];
const L = (fr, en) => (store && store.data.settings.language === 'en' ? en : fr);
const uiLang = () => (store && LANGS.includes(store.data.settings.language) ? store.data.settings.language : 'fr');
/** Windows display language, e.g. 'es-ES' (after app ready). */
function systemLanguage() {
  if (process.env.LINKGEEK_SYSLANG) return process.env.LINKGEEK_SYSLANG; // tests
  try { return (app.getPreferredSystemLanguages && app.getPreferredSystemLanguages()[0]) || app.getLocale() || 'fr-FR'; } catch { return 'fr-FR'; }
}
/** Language for a first launch: the Windows language if Linkgeek has it, otherwise English. */
function detectLanguage() {
  const l = systemLanguage().toLowerCase().split(/[-_]/)[0];
  return LANGS.includes(l) ? l : 'en';
}
/**
 * Country of the player (2 letters, e.g. 'FR', 'US', 'BR'), from the Windows regional format
 * (then the display language). Used for the currency, the date / time format and the
 * country leaderboard.
 */
function systemRegion() {
  const pick = (loc) => { const m = /[-_]([A-Za-z]{2})(?:$|[-_@.])/.exec(String(loc || '')); return m ? m[1].toUpperCase() : null; };
  if (/^[A-Z]{2}$/.test(process.env.LINKGEEK_REGION || '')) return process.env.LINKGEEK_REGION; // tests
  let r = null;
  try { r = pick(app.getSystemLocale && app.getSystemLocale()); } catch { /* old Electron */ }
  return r || pick(systemLanguage()) || 'FR';
}
function notifOn(type) {
  const s = store.data.settings;
  if (type === 'friendGame') return s.notifyFriends !== false; // older setting, same switch
  return !(s.notifs && s.notifs[type] === false);
}
/**
 * n = { kicker, title, body, icon (emoji), img (url), round, accent ('r,g,b') }.
 * inApp: Linkgeek in front → ask the window for a toast (types the app has no toast for).
 */
function notify(type, n, inApp = false) {
  if (!store || !notifOn(type)) return;
  if ((type === 'friendOnline' || type === 'friendGame' || type === 'friendLive' || type === 'invite' || type === 'message') && dndActive()) return; // « Ne pas déranger »
  const front = win && !win.isDestroyed() && win.isVisible() && !win.isMinimized() && win.isFocused();
  if (front) { if (inApp) send('notify:inapp', { type, ...n }); return; }
  if (!notifier) notifier = new Notifier();
  notifier.show({ type, ...n, lang: uiLang() });
}
const TIER_ACCENT = { bronze: '205,127,50', silver: '200,210,222', gold: '242,185,44', platinum: '159,216,255' };
/** Once a Linkgeek day: the wheel can be spun (also right after the 1:00 reset). */
function checkDailyNotifs() {
  if (!store || !shop || !challenges) return;
  const seen = store.data.notifSeen || (store.data.notifSeen = {});
  const today = LGTime.dayKey();
  try {
    if (shop.wheel().free && seen.wheel !== today) {
      seen.wheel = today; store.save();
      notify('wheel', { kicker: L('Roulette du jour', 'Daily wheel'), title: L('Ton tour gratuit t\'attend', 'Your free spin is waiting'), body: L('Geek Coins, XP ou un thème au hasard : tente ta chance dans la Boutique.', 'Geek Coins, XP or a random theme: try your luck in the Shop.'), icon: '🎡', accent: '242,185,44' }, true);
    }
  } catch { /* not ready */ }
}

/**
 * My score in a duel for its week [start, end): minutes played (Linkgeek tracking) on the
 * duel's game, matched by name so it works whatever the store, or challenges completed.
 */
function duelScore(d, start, end) {
  if (d.kind === 'challenges') {
    const h = (challenges && challenges.data && challenges.data.history) || [];
    return h.filter((x) => x.at >= start && x.at < end && ['daily', 'weekly', 'onetime'].includes(x.kind)).length;
  }
  const key = d.game && d.game.key;
  if (!key || !library) return 0;
  const ids = new Set(library.games().filter((g) => gameKey(g.name) === key).map((g) => g.id));
  if (!ids.size) return 0;
  const sessions = [...store.data.sessions];
  if (tracker) for (const [gameId, r] of tracker.running) sessions.push({ gameId, start: r.start, end: Date.now() });
  let ms = 0;
  for (const s of sessions) if (ids.has(s.gameId)) ms += Math.max(0, Math.min(s.end, end) - Math.max(s.start, start));
  return Math.floor(ms / 60000);
}

/** A new message from a friend (src/chat.js): the window reloads the conversation, else a notification. */
function chatEvent(kind, e) {
  if (kind === 'rev') { send('chat:message', { from: e.from, rev: true }); return; } // a message was edited, deleted or got a reaction
  if (kind !== 'message') return;
  send('chat:message', e);
  if (e.quiet) return;
  if (e.mention) {
    // « @Toi » in a group: always notified, even when the group is muted
    notify('message', { kicker: L('Tu as été mentionné', 'You were mentioned'), title: e.name, body: e.text, img: '', icon: '@', round: true, accent: '242,185,44', duration: 9000, raw: true }, true);
    return;
  }
  const front = win && !win.isDestroyed() && win.isVisible() && !win.isMinimized() && win.isFocused();
  if (front && e.open) return; // already reading this conversation
  notify('message', { kicker: L('Nouveau message', 'New message'), title: e.name, body: e.text, img: e.photo || '', icon: '💬', round: true, accent: '79,179,255', duration: 7000, raw: true }, true);
}

/** News from src/social.js → window + notifications (top-right when Linkgeek is not in front). */
function socialEvent(kind, e) {
  if (kind === 'invite') {
    send('social:invite', e);
    notify('invite', { kicker: L('Invitation à jouer', 'Game invite'), title: L(`${e.name} t'invite à jouer`, `${e.name} invites you to play`), body: e.game.name, img: e.photo || '', icon: '🎮', round: true, accent: '79,179,255', duration: 9000 });
  } else if (kind === 'duelNew') {
    const d = e.duel;
    notify('duel', { kicker: L('Duel de la semaine', 'Weekly duel'), title: L(`${d.aName} te défie !`, `${d.aName} challenges you!`), body: `${d.kind === 'game' ? L(`Qui joue le plus à ${d.game.name} ?`, `Who plays ${d.game.name} the most?`) : L('Qui fait le plus de défis ?', 'Who completes the most challenges?')} · ${d.stake} Geek Coins`, icon: '⚔️', accent: '255,92,120' }, true);
  } else if (kind === 'duelAnswer') {
    const d = e.duel;
    if (d.a !== e.me) return;
    const ok = d.status === 'active';
    notify('duel', { kicker: L('Duel de la semaine', 'Weekly duel'), title: ok ? L(`${d.bName} accepte ton duel !`, `${d.bName} accepts your duel!`) : L(`${d.bName} refuse ton duel`, `${d.bName} declines your duel`), body: ok ? L('Que le meilleur gagne 🔥', 'May the best one win 🔥') : L('Ta mise t\'est rendue.', 'Your stake is given back.'), icon: '⚔️', accent: '255,92,120' }, true);
  } else if (kind === 'duelEnd') {
    const won = e.result === 'won'; const draw = e.result === 'draw';
    notify('duel', { kicker: L('Duel terminé', 'Duel over'), title: won ? L(`Tu gagnes ${e.stake * 2} Geek Coins !`, `You win ${e.stake * 2} Geek Coins!`) : draw ? L('Égalité : mise rendue', 'Draw: stake given back') : L('Duel perdu', 'Duel lost'), body: `${e.mine} – ${e.theirs}`, icon: won ? '🏆' : draw ? '🤝' : '⚔️', accent: won ? '242,185,44' : '255,92,120' }, true);
  }
}
let offlineSent = false;

const IMG_EXT = /\.(png|jpe?g|webp|gif|bmp|ico)$/i;

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
  if (channel === 'library:changed' && achievements) achievements.schedule();
  if (channel === 'library:changed' && challenges) challenges.schedule();
  if (channel === 'library:changed' && titles) titles.schedule();
  if (channel === 'library:changed') { feedGames(); scheduleMoments(); }
}

/** Numbers the profile titles are based on. */
function titleContext() {
  const played = library.games().filter((g) => g.playtimeSec > 0);
  const count = (k) => played.filter((g) => genres.get(g.id).includes(k)).length;
  let a = null;
  try { a = achievements.list(); } catch { /* not ready */ }
  return {
    fps: count('fps'), survival: count('survival'), adventure: count('adventure'), builder: count('builder'), racing: count('racing'),
    friends: online && online.session ? (online.snapshot.friends || []).length : 0,
    months: monthsOnLinkgeek(),
    achPct: a && a.total ? Math.floor((a.unlocked / a.total) * 100) : 0,
    level: challenges.levelInfo().level,
  };
}

/** Whole months since the account was created (or since first use on this PC), for the « Doyen » title. */
function monthsOnLinkgeek() {
  const m = store.data.membership || {};
  const seen = Object.values(store.data.firstSeen || {});
  const since = m.joinedAt || (seen.length ? Math.min(...seen) : null);
  return since ? Math.max(0, Math.floor((Date.now() - since) / (30.44 * 86400000))) : 0;
}

function announceTitles(list) {
  send('titles:unlocked', list);
  if (online) online.updateIdentity();
  // a profile title counts as a trophy notification (on top of the game when Linkgeek is not in front)
  if (list[0]) notify('trophy', { kicker: L('Nouveau titre débloqué', 'New title unlocked'), title: list[0].name, body: list[0].desc, icon: '🏷️', accent: '242,185,44' });
}

/* ---- Fil d'activité: what I publish for my friends (src/feed.js). Nothing leaves when the option is off. ---- */
/** New games in the library (not the first scan, not a big import). */
function feedGames() {
  clearTimeout(feedGamesT);
  feedGamesT = setTimeout(() => {
    if (!library || !feed) return;
    const games = library.games();
    const known = store.data.feedGames;
    if (!Array.isArray(known)) { store.data.feedGames = games.map((g) => g.id); store.save(); return; }
    const set = new Set(known);
    const fresh = games.filter((g) => !set.has(g.id));
    if (!fresh.length) return;
    store.data.feedGames = [...known, ...fresh.map((g) => g.id)];
    store.save();
    const g = fresh[fresh.length - 1];
    if (fresh.length <= 5) feed.publish('game', { a: g.name, n: fresh.length, img: g.cover });
  }, 5000);
}
/** A play session longer than all the ones before (30 min at least). */
function feedRecord() {
  if (!feed) return;
  const ss = store.data.sessions || [];
  const mins = (x) => Math.round((x.end - x.start) / 60000);
  if (typeof store.data.feedRecord !== 'number') { store.data.feedRecord = ss.reduce((m, x) => Math.max(m, mins(x)), 0); store.save(); return; }
  const last = ss[ss.length - 1];
  if (!last || mins(last) <= store.data.feedRecord || mins(last) < 30) return;
  store.data.feedRecord = mins(last);
  store.save();
  const g = library.games().find((x) => x.id === last.gameId);
  feed.publish('record', { a: g ? g.name : '', n: mins(last), img: g && g.cover });
}
/** My Twitch live starts (once per live). */
function feedLive() {
  const lv = feed && online && online.myTwitch ? online.myLive : null;
  const key = lv ? String(lv.startedAt || 1) : null;
  if (!key || store.data.feedLive === key) return;
  store.data.feedLive = key;
  store.save();
  feed.publish('live', { a: lv.title, b: lv.game });
}

function announceChallenges(r) {
  // pass XP: only the XP of completed challenges (never admin, wheel or the pass's own XP)
  r.pass = seasonPass ? seasonPass.addXp(passXpFrom(r)) : null;
  if (feed) {
    if (r.levelUp) feed.publish('level', { n: r.levelUp.to });
    if (r.levelUp && r.levelUp.rankUp) feed.publish('rank', { a: r.levelUp.rankName });
    if (r.pass && r.pass.to > r.pass.from) feed.publish('pass', { n: r.pass.to });
  }
  r.tokens = shop ? shop.reward(r) : 0; // Boutique tokens for challenges and new levels
  if (titles) titles.schedule(); // "Maître du jeu" (level 100)
  send('challenges:completed', r);
  if (r.levelUp && r.levelUp.rankUp && online) online.updateIdentity(); // new rank = new avatar frame
  if (r.levelUp && online) online.updateIdentity(); // friends see the new level
  // On top of the game when Linkgeek is not in front (the app shows its own toast otherwise)
  const sx = (n) => `${n >= 0 ? '+' : '−'}${Math.abs(n)} XP`;
  const done = r.completed.filter((c) => c.kind !== 'wheel' && c.kind !== 'admin' && c.kind !== 'pass'); // the wheel and the pass show their own prize
  const passUp = r.pass && r.pass.to > r.pass.from ? r.pass.to : 0;
  if (done.length) {
    const xp = done.reduce((a, c) => a + c.xp, 0);
    notify('challenge', {
      kicker: done.length > 1 ? L(`${done.length} défis réalisés`, `${done.length} challenges completed`) : L('Défi réalisé', 'Challenge completed'),
      title: done.length > 1 ? `${sx(xp)}${r.tokens ? ` · +${r.tokens} Geek Coins` : ''}` : done[0].title,
      body: done.length > 1 ? done.map((c) => c.title).join(' · ') : `${sx(done[0].xp)}${r.tokens ? ` · +${r.tokens} Geek Coins` : ''}`,
      icon: '✅', accent: '61,214,140',
    });
  }
  if (r.levelUp) {
    notify('level', {
      kicker: L('Niveau supérieur', 'Level up'),
      title: L(`Niveau ${r.levelUp.to} atteint !`, `Level ${r.levelUp.to} reached!`),
      body: (r.levelUp.rankUp ? L(`Nouveau badge : ${r.levelUp.rankName}`, `New badge: ${r.levelUp.rankName}`) : L('Continue tes défis pour monter encore.', 'Keep completing challenges to climb higher.'))
        + (passUp ? L(` · Link Pass : palier ${passUp}`, ` · Link Pass: tier ${passUp}`) : ''),
      icon: '⬆️', accent: '124,92,255',
    });
  } else if (passUp) {
    // one notification only when the level and the pass go up together (see above)
    notify('level', {
      kicker: 'Link Pass',
      title: L(`Palier ${passUp} atteint !`, `Tier ${passUp} reached!`),
      body: L('Récupère tes récompenses dans Défis.', 'Claim your rewards in Challenges.'),
      icon: '🎟️', accent: '124,92,255',
    });
  }
}

/** End of a season: the rewards left were given (SeasonPass.rollover). */
function announceSeasonEnd(sum) {
  send('pass:seasonEnd', sum);
  if (!sum.tiers.length && !sum.paidTiers.length) return;
  notify('level', {
    kicker: L(`Fin de la saison ${sum.season}`, `Season ${sum.season} is over`),
    title: [sum.coins ? `+${sum.coins} Geek Coins` : '', sum.xp ? `+${sum.xp} XP` : ''].filter(Boolean).join(' · '),
    body: L('Tes récompenses non récupérées t\'ont été données. Une nouvelle saison commence !', 'Your unclaimed rewards were given to you. A new season begins!'),
    icon: '🎟️', accent: '124,92,255',
  }, true);
}

/** Checks the season at its exact end (and every 6 h, setTimeout cannot wait 8 weeks). */
let passTimer = null;
function schedulePassCheck() {
  clearTimeout(passTimer);
  if (!seasonPass) return;
  let end = Date.now() + 6 * 3600000;
  try { end = Math.min(end, seasonPass.info().end + 2000); } catch (e) { console.error(e); }
  passTimer = setTimeout(() => { try { if (seasonPass.tick()) send('pass:changed'); } catch (e) { console.error(e); } schedulePassCheck(); }, Math.max(5000, end - Date.now()));
}

/** Wheel XP waiting to be added (also picked up at the next start if Linkgeek closed meanwhile). */
function payWheelXp() {
  const w = shop && shop.data.wheel;
  if (!w || !(w.pendingXp > 0)) return;
  const n = w.pendingXp;
  w.pendingXp = 0;
  store.save();
  challenges.grant({ xp: n, title: `Roulette : ${n} XP`, kind: 'wheel' });
}

/** Admin gifts: "title_<key>" gives a profile title, anything else is a trophy. */
function grantAchOrTitle(key, tier) {
  if (String(key).startsWith('title_')) { titles.grant(String(key).slice(6), Number(tier) > 0); return { title: true }; }
  return achievements.grant(String(key), tier);
}

function announceAchievements(list) {
  if (feed && list.length) feed.publish('ach', { a: list[list.length - 1].name, n: list.length });
  if (titles) titles.schedule(); // "Perfectionniste"
  send('achievements:unlocked', list);
  if (challenges) challenges.schedule();
  // On top of the game (top-right) when Linkgeek is not in front; the app shows its own toast otherwise
  const first = list[list.length - 1];
  if (!first) return;
  notify('trophy', {
    kicker: list.length > 1 ? L(`${list.length} trophées débloqués`, `${list.length} trophies unlocked`) : L(`Trophée ${first.tierName} débloqué`, `${first.tierName} trophy unlocked`),
    title: first.name,
    body: first.desc,
    icon: first.kind === 'ultimate' ? '👑' : first.secret ? '🔮' : '🏆',
    accent: first.kind === 'ultimate' ? '255,140,220' : first.secret ? '140,100,255' : TIER_ACCENT[first.rarity] || TIER_ACCENT.bronze,
    duration: 6500,
  });
}

/* ---------------- App icon (Paramètres → Apparence) ---------------- */
// Icons the player can pick; files in assets/app-icons (build/make-app-icons.ps1). The first one is the default.
const APP_ICONS = ['noir', 'blanc', 'eclipse', 'galaxie', 'pyramides', 'givre', 'sable', 'marbre', 'obsidienne', 'acier', 'kintsugi', 'montagnes'];
const appIconId = () => (APP_ICONS.includes(store && store.data.settings.appIcon) ? store.data.settings.appIcon : APP_ICONS[0]);
function appIconFile(ext) {
  return path.join(__dirname, 'assets', 'app-icons', `${appIconId()}.${ext}`);
}
/** Linkgeek's own shortcuts (Bureau, menu Démarrer, démarrage) take the chosen icon. Installed app only. */
function updateShortcutIcons() {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  const links = [
    path.join(app.getPath('desktop'), 'Linkgeek.lnk'),
    path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Linkgeek', 'Linkgeek.lnk'),
    startupLink(),
  ];
  const icon = appIconFile('ico');
  for (const lnk of links) {
    try {
      if (!fs.existsSync(lnk)) continue;
      const cur = shell.readShortcutLink(lnk);
      if (path.resolve(cur.target || '').toLowerCase() !== path.resolve(process.execPath).toLowerCase()) continue; // not ours
      if ((cur.icon || '').toLowerCase() === icon.toLowerCase()) continue;
      shell.writeShortcutLink(lnk, 'update', { icon, iconIndex: 0 });
    } catch { /* locked or unreadable: keep it */ }
  }
}
/** Window, taskbar (pinned too), tray and shortcuts show the chosen icon. */
function applyAppIcon() {
  try {
    if (win && !win.isDestroyed()) {
      win.setIcon(nativeImage.createFromPath(appIconFile(process.platform === 'win32' ? 'ico' : 'png')));
      if (process.platform === 'win32') win.setAppDetails({ appId: 'com.zenshyy.linkgeek', appIconPath: appIconFile('ico'), appIconIndex: 0, relaunchCommand: `"${process.execPath}"`, relaunchDisplayName: 'Linkgeek' });
    }
    if (tray) tray.setImage(trayImage());
  } catch (e) { console.error('app icon', e); }
  updateShortcutIcons();
}
function trayImage() {
  return process.platform === 'win32'
    ? nativeImage.createFromPath(appIconFile('ico')) // Windows takes the 16/24/32 px frame it needs
    : nativeImage.createFromPath(appIconFile('png')).resize({ width: 16, height: 16 });
}

function createWindow() {
  const theme = THEMES[store.data.settings.theme] || THEMES.classic;
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: theme.bg,
    title: 'Linkgeek',
    // .ico on Windows: the window and taskbar pick the exact size they need (16 … 256)
    icon: appIconFile(process.platform === 'win32' ? 'ico' : 'png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: theme.symbol, height: 52 },
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  // Pinning the window to the taskbar: Windows would take the icon of Linkgeek.exe (Electron's,
  // the exe is never modified). These properties give it the Linkgeek logo and how to relaunch.
  if (process.platform === 'win32') {
    try {
      win.setAppDetails({
        appId: 'com.zenshyy.linkgeek',
        appIconPath: appIconFile('ico'),
        appIconIndex: 0,
        relaunchCommand: `"${process.execPath}"`,
        relaunchDisplayName: 'Linkgeek',
      });
    } catch { /* older Windows: keep the default */ }
  }
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  // --hidden: started with Windows, stay in the tray and just track playtime
  if (!process.argv.includes('--hidden')) win.once('ready-to-show', () => win.show());
  win.on('close', (e) => {
    // Keep running in the tray so playtime keeps being tracked (unless disabled in settings)
    if (quitting) return;
    if (store.data.settings.closeToTray === false) { quitting = true; app.quit(); return; }
    e.preventDefault();
    win.hide();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

function createTray() {
  tray = new Tray(trayImage());
  tray.setToolTip('Linkgeek');
  buildTrayMenu();
  tray.on('click', () => { win.show(); win.focus(); });
}
/** Tray menu in the interface language (rebuilt when the language changes). */
const TRAY_TEXT = {
  fr: ['Ouvrir Linkgeek', 'Mode TV / manette', 'Quitter'],
  en: ['Open Linkgeek', 'TV / controller mode', 'Quit'],
  es: ['Abrir Linkgeek', 'Modo TV / mando', 'Salir'],
  de: ['Linkgeek öffnen', 'TV- / Controller-Modus', 'Beenden'],
  ru: ['Открыть Linkgeek', 'Режим ТВ / геймпад', 'Выход'],
};
function buildTrayMenu() {
  const t = TRAY_TEXT[store && store.data.settings.language] || TRAY_TEXT.fr;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: t[0], click: () => { win.show(); win.focus(); } },
    { label: t[1], click: () => { win.show(); win.focus(); send('tv:mode', true); } },
    { type: 'separator' },
    { label: t[2], click: () => { quitting = true; app.quit(); } },
  ]));
}

async function diskInfo(games) {
  const roots = new Set(games.map((g) => g.installDir && path.parse(g.installDir).root.toUpperCase()).filter(Boolean));
  const out = [];
  for (const root of roots) {
    try {
      const s = await fs.promises.statfs(root);
      const total = s.blocks * s.bsize;
      const free = s.bavail * s.bsize;
      const gamesBytes = games.filter((g) => g.installDir && g.installDir.toUpperCase().startsWith(root)).reduce((a, g) => a + (g.sizeBytes || 0), 0);
      out.push({ root, total, free, gamesBytes });
    } catch { /* ignore */ }
  }
  return out.sort((a, b) => a.root.localeCompare(b.root));
}

function launchGame(game) {
  const l = game.launch;
  if (!l) throw new Error('Pas de méthode de lancement');
  if (l.type === 'url') {
    if (!/^(steam|com\.epicgames\.launcher|uplay):\/\//.test(l.url)) throw new Error('URL non autorisée');
    return shell.openExternal(l.url);
  }
  if (l.type === 'shell') {
    spawn('explorer.exe', [l.target], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  if (l.type === 'exe') {
    if (!fs.existsSync(l.path)) throw new Error('Exécutable introuvable : ' + l.path);
    spawn(l.path, l.args || [], { cwd: path.dirname(l.path), detached: true, stdio: 'ignore' }).unref();
  }
}

/** Steam profile overridden by what the user customised in Linkgeek. */
function getProfile() {
  const p = store.data.profile || {};
  const base = library.profile || {};
  const top5 = Array.from({ length: 5 }, (_, i) => (p.top5 && p.top5[i]) || null);
  const avatar = p.avatar && fs.existsSync(p.avatar)
    ? 'nexus-img://local/?p=' + encodeURIComponent(p.avatar) + '&v=' + (p.avatarV || 0)
    : base.avatar || null;
  const acc = store.data.account;
  let a = null;
  try { a = achievements ? achievements.list() : null; } catch { /* not ready */ }
  const m = store.data.membership || {};
  const seen = Object.values(store.data.firstSeen || {});
  return {
    name: p.name || base.name || 'Joueur', avatar, customAvatar: !!p.avatar, customBanner: (p.banner && p.banner.data) || null, steamName: base.name || null, top5,
    // the window makes a small JPEG of a custom picture so friends can see it (see profile:setAvatarShare)
    needsAvatarShare: !!(p.avatar && fs.existsSync(p.avatar) && !(p.avatarShare && p.avatarShare.src === (p.avatarV || 0))),
    account: acc ? { email: acc.email, name: acc.name } : null,
    level: challenges ? challenges.levelInfo() : null,
    ranks: challenges ? challenges.ranks() : RANKS,
    admin: isAdmin(),
    records: library ? getRecords() : null,
    ach: a ? { unlocked: a.unlocked, total: a.total } : null,
    ultimate: a ? a.ultimate : null, // "Linkgeek Ultime" trophy: special badge
    friendCount: online && online.session ? (online.snapshot.friends || []).length : null,
    socials: p.socials || {},
    twitch: cleanTwitch(p.twitch), // verified (linked through Twitch), see src/twitch.js
    twitchLive: online && online.myTwitch ? online.myLive : null,
    links: cleanAccounts(p.links), // verified Discord / Epic / YouTube, see src/links.js
    youtubeLive: online && online.myLinks && online.myLinks.youtube ? online.myYtLive : null,
    bio: p.bio || '',
    // online only: date the account was created + member number (founder = first 100)
    member: m.member || null,
    joinedAt: m.joinedAt || null,
    localSince: seen.length ? Math.min(...seen) : null,
    frame: frameFor(p.frame),
    title: titles ? titles.equipped() : null,
    frameChoice: p.frame || 'auto',
    showcase: showcaseFor(p, a),
  };
}

/** The 5 showcased achievements, resolved (a slot whose achievement is locked again shows empty). */
const SHOWCASE_SLOTS = 5;
function showcaseFor(p, a) {
  const items = a ? a.items : [];
  return Array.from({ length: SHOWCASE_SLOTS }, (_, i) => {
    const k = p.showcase && p.showcase[i];
    const it = k && items.find((x) => x.key === k && x.tier >= 1);
    if (!it) return null;
    const t = it.tiers[0];
    // tier = rarity rank (1 Bronze … 4 Platine): what friends' Linkgeek uses to colour the trophy
    const rank = { bronze: 1, silver: 2, gold: 3, platinum: 4 }[it.rarity] || 1;
    return { key: it.key, name: it.name, icon: it.icon, kind: it.kind || (it.secret ? 'secret' : null), secret: !!it.secret, rarity: it.rarity, tier: rank, tierName: t.name, desc: t.desc, at: t.at };
  });
}

/* ---------------- Avatar frames ----------------
 * Every rank reached unlocks the matching frame around the profile picture.
 * "auto" (default) = the frame of the current rank; "none" = no frame.
 */
function rankFrames() {
  if (!challenges) return [];
  const lv = challenges.levelInfo().level;
  return challenges.ranks().filter((r) => lv >= r.min).map((r) => r.key);
}
/** Rank frames reached + frames bought in the Boutique ("f_…"). */
function unlockedFrames() {
  return [...rankFrames(), ...(shop ? shop.ownedFrames() : [])];
}
function frameFor(choice) {
  if (choice === 'none') return null;
  if (choice && unlockedFrames().includes(choice)) return choice;
  const ranks = rankFrames();
  return ranks[ranks.length - 1] || null; // "auto" = current rank
}

/* ---------------- Records ---------------- */

/** Longest session, longest run of consecutive days played, game of the month (from tracked sessions). */
function getRecords() {
  const sessions = [...store.data.sessions];
  const now = Date.now();
  if (tracker) for (const [gameId, r] of tracker.running) sessions.push({ gameId, start: r.start, end: now });
  let longest = null;
  const perDay = new Map(); // day start -> ms played that day
  for (const s of sessions) {
    const len = s.end - s.start;
    if (!longest || len > longest.ms) longest = { ms: len, gameId: s.gameId, at: s.start };
    for (let t = new Date(s.start).setHours(0, 0, 0, 0); t <= s.end; t = new Date(t + 36 * 3600000).setHours(0, 0, 0, 0)) {
      const next = new Date(t + 36 * 3600000).setHours(0, 0, 0, 0);
      const part = Math.min(s.end, next) - Math.max(s.start, t);
      if (part > 0) perDay.set(t, (perDay.get(t) || 0) + part);
    }
  }
  const [bestDayAt, bestDayMs] = [...perDay].sort((x, y) => y[1] - x[1])[0] || [];
  // most recently discovered game (first seen by Linkgeek after the first scan)
  const seen = Object.entries(store.data.firstSeen || {});
  const firstScan = seen.length ? Math.min(...seen.map(([, t]) => t)) : 0;
  const [newId, newAt] = seen.filter(([, t]) => t > firstScan + 3600000).sort((x, y) => y[1] - x[1])[0] || [];
  // runs of consecutive days played: Linkgeek days (1:00 → 1:00, Paris time); sessions from before
  // that change also count on their calendar day, so no run is broken by it (see src/lgtime.js)
  const { best, current } = LGTime.dayRuns(LGTime.playedDays(sessions, store.data.lgTimeSince || 0));
  // game of the month (the month starts on the 1st at 1:00, Paris time)
  const m0 = LGTime.monthStart();
  const per = {};
  for (const s of sessions) if (s.end > m0.start) per[s.gameId] = (per[s.gameId] || 0) + s.end - Math.max(s.start, m0.start);
  const [gid, ms] = Object.entries(per).sort((x, y) => y[1] - x[1])[0] || [];
  return {
    longest: longest && longest.ms >= 60000 ? longest : null,
    streak: { current, best },
    month: { gameId: gid || null, ms: ms || 0, month: m0.month, year: m0.year },
    bestDay: bestDayMs >= 60000 ? { at: bestDayAt, ms: bestDayMs } : null,
    newest: newId ? { gameId: newId, at: newAt } : null,
  };
}

/**
 * « Ton type de joueur » (Statistiques): computed once a month, on the 1st at 1:00 Paris (src/playertype.js),
 * from the tracked sessions only. The history of the past months stays on this PC (store.data.playerTypes).
 */
function playerTypeInfo() {
  const d = store.data;
  if (!d.playerTypes || typeof d.playerTypes !== 'object') d.playerTypes = {};
  const sessions = d.sessions || [];
  if (PlayerType.ensureMonth(d.playerTypes, sessions, (id) => (genres ? genres.get(id) : []))) store.save();
  const m = PlayerType.monthOf();
  const tracked = sessions.reduce((a, s) => a + Math.max(0, s.end - s.start), 0) / 3600000;
  return {
    key: m.key,
    current: d.playerTypes[m.key] || null,
    history: Object.keys(d.playerTypes).filter((k) => k < m.key).sort().reverse().slice(0, 6).map((k) => ({ key: k, type: d.playerTypes[k].type })),
    tracked: Math.round(tracked * 10) / 10,
    min: PlayerType.MIN_HOURS,
  };
}

/**
 * « Tes analyses de la semaine » (Statistiques): sentences computed once a week, on Monday at 1:00 Paris
 * (rules and texts in src/insights.js), from the tracked sessions only. They stay on this PC (store.data.insights).
 */
function insightsInfo(games) {
  const d = store.data;
  const next = Insights.ensureWeek(d.insights, d.sessions || [], games, (id) => (genres ? genres.get(id) : []));
  if (next) { d.insights = next; store.save(); }
  const { week, from, to, ready, items } = d.insights;
  return { week, from, to, ready, items };
}

/* ---------------- « Moments forts » (Statistiques, rules in src/moments.js) ---------------- */
const steamBase = new Map(); // gameId -> { steam, tracked }: Steam only gives its total when the library is read
/** Hours of a game right now: for Steam, its last known total + what Linkgeek has followed since. */
function totalNow(g) {
  const steam = g.platformPlaytimeSec || 0;
  let b = steamBase.get(g.id);
  if (!b || b.steam !== steam) { b = { steam, tracked: g.trackedSec }; steamBase.set(g.id, b); }
  return steam > 0 ? Math.max(g.playtimeSec, steam + g.trackedSec - b.tracked) : g.playtimeSec;
}
/**
 * Brings the milestones up to date (store.data.moments, on this PC only) and announces the new ones.
 * Returns what the page shows. Nothing before the first library scan.
 */
function momentsInfo(games = library ? library.games() : []) {
  if (!store || !tracker || !challenges || !challenges.ready || !seasonPass || !achievements || !games.length) return null;
  const d = store.data;
  const seen = Object.values(d.firstSeen || {});
  const p = challenges.data;
  const lv = challenges.levelInfo();
  const pass = seasonPass.info();
  const ctx = {
    now: Date.now(), sessions: d.sessions, daysSince: d.lgTimeSince || 0, firstScan: seen.length ? Math.min(...seen) : 0,
    games: games.map((g) => {
      const total = totalNow(g);
      return { id: g.id, name: g.name, steam: g.source === 'steam', total, tracked: g.trackedSec, steamSec: g.platformPlaytimeSec > 0 ? total : 0,
        lastPlayed: g.lastPlayed, addedAt: g.addedAt, hidden: g.hidden, running: (tracker.running.get(g.id) || {}).start || 0 };
    }),
    hidden: d.hidden, level: lv.level, xp: lv.xp, history: p.history, levelOf: (xp) => levelFromXp(xp).level, xpFor: xpForLevel,
    pass: { season: pass.season, tier: pass.tier, open: !pass.upcoming }, trophies: achievements.dated(),
  };
  const r = Moments.update(d.moments, ctx);
  d.moments = r.m;
  if (r.changed) store.save();
  if (r.fresh.length) announceMoments(r.fresh);
  return { m: r.m, ctx };
}
function momentsView(games) {
  const r = momentsInfo(games);
  if (!r) return null;
  const { sessions } = r.ctx;
  // the run of days under way counts the game being played
  const running = [...tracker.running].map(([gameId, x]) => ({ gameId, start: x.start, end: r.ctx.now }));
  r.ctx.streak = LGTime.dayRuns(LGTime.playedDays([...sessions, ...running], r.ctx.daysSince)).current;
  return Moments.view(r.m, r.ctx);
}
let momentsTimer = null;
function scheduleMoments() {
  clearTimeout(momentsTimer);
  momentsTimer = setTimeout(() => { try { momentsInfo(); } catch (e) { console.error('moments', e); } }, 3000);
}
/** Trophies that say the same thing as a milestone: their own notification is enough. */
const MOMENT_TWINS = { hours: { 50: 'one_game_50', 500: 'one_game_500' }, session: { 3: 'session_3h', 8: 'session_8h' }, streak: { 30: 'streak_30' } };
function announceMoments(list) {
  // a moment later: a trophy unlocked by the same session has shown up by then
  setTimeout(() => {
    const now = Date.now();
    const dates = Object.fromEntries(achievements.dated().map((t) => [t.key, t.at]));
    const said = (x) => Object.entries(MOMENT_TWINS[x.k]).some(([n, key]) => now - (dates[key] || 0) < 120000 && (x.k === 'hours' ? x.h === Number(n) : true));
    const top = new Map(); // one per game (its highest), one per record
    for (const x of list) {
      if (said(x) || (x.at && now - x.at > 3 * 86400000)) continue;
      const key = x.k === 'hours' ? x.game : x.k;
      if (!top.has(key) || x.h > top.get(key).h) top.set(key, x);
    }
    for (const x of [...top.values()].slice(0, 2)) {
      const min = Math.round((x.ms || 0) / 60000); const dur = `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`;
      notify('moment', {
        kicker: L('Moment fort', 'Highlight'),
        title: x.k === 'streak' ? L('Ta plus longue série de jours', 'Your longest run of days') : x.name,
        body: x.k === 'hours' ? L(`Cap des ${x.h} h de jeu franchi !`, `${x.h} h of play reached!`)
          : x.k === 'session' ? L(`Nouveau record de session : ${dur}`, `New session record: ${dur}`)
            : L(`${x.n} jours de suite`, `${x.n} days in a row`),
        icon: '🚩', accent: '255,69,96',
      }, true);
    }
  }, 6000);
}

/* ---------------- « Le temps joué avec tes amis » (Statistiques > Amis, rules in src/together.js) ---------------- */
/** Who is in the same game as me right now? Written on this PC only (store.data.sharedPlay). */
function lookTogether() {
  if (!together || !online || !tracker || !safety) return;
  const names = tracker.running.size ? new Map(library.games().map((g) => [g.id, g.name])) : new Map();
  const mine = [...tracker.running].map(([id, r]) => ({ id, name: names.get(id) || '', start: r.start }));
  if (together.look({ now: Date.now(), mine, friends: online.session ? online.snapshot.friends || [] : [], blocked: (uid) => safety.isBlocked(uid) })) store.save();
}
/** The time played with friends that may be shown: no blocked player, nobody who shares nothing. */
const sharedPlay = () => Together.visible(store.data.sharedPlay, { off: store.data.sharedOff, blocked: (uid) => !!safety && safety.isBlocked(uid) });

/** « Toi et la communauté »: null when I do not take part, or when there are not enough players. */
async function communityView(games) {
  if (!community || !community.on) return null;
  await Promise.race([community.load(), new Promise((r) => setTimeout(r, 1500))]); // never holds the page
  const now = Date.now();
  const list = [...store.data.sessions, ...[...tracker.running.values()].map((r) => ({ start: r.start, end: now }))];
  const hours = (from, to) => list.reduce((a, s) => a + Math.max(0, Math.min(s.end, to) - Math.max(s.start, from)), 0) / 3600000;
  const top = games.filter((g) => !g.hidden && g.playtimeSec > 0).sort((a, b) => b.playtimeSec - a.playtimeSec)[0];
  return Community.read(community.doc, { now, hours, top: top && top.name });
}

/* ---------------- « Récap du mois » (Statistiques, rules in src/recap.js) ---------------- */
/**
 * The recaps of the past months: made once, on the 1st at 1:00 (Paris time) or at the next start, then kept in
 * store.data.recaps on this PC. Nothing is made before the library and the milestones are ready.
 */
function recapsInfo(games = library ? library.games() : [], moments = null) {
  const view = moments || momentsView(games);
  if (!view) return null;
  const d = store.data;
  playerTypeInfo(); // the type shown this month is the one of the recap
  const names = new Map(games.map((g) => [g.id, g.name]));
  const started = [...Object.values(d.firstSeen || {}), ...(d.sessions || []).map((s) => s.start)].filter((t) => t > 0);
  const now = Date.now();
  const ctx = {
    now, sessions: [...(d.sessions || []), ...[...tracker.running].map(([gameId, x]) => ({ gameId, start: x.start, end: now }))],
    hidden: d.hidden || [], since: started.reduce((a, t) => Math.min(a, t), Infinity),
    nameOf: (id) => names.get(id), genreOf: (id) => (genres ? genres.get(id) : []), types: d.playerTypes, dated: () => view.dated,
    shared: sharedPlay(), // time played with friends
  };
  const x = Recap.ensure(d.recaps, ctx);
  if (x.changed) { d.recaps = x.r; store.save(); }
  if (x.fresh) announceRecap(x.fresh);
  return Recap.view(d.recaps, ctx);
}
/** Every minute: a new month has started. */
function checkMonthRecap() {
  if (store && store.data.recaps && store.data.recaps.done === Recap.keyOf(Date.now())) return;
  try { recapsInfo(); } catch (e) { console.error('recap', e); }
}
function announceRecap(r) {
  const [y, m] = r.key.split('-').map(Number);
  const month = (loc) => new Date(y, m - 1, 15).toLocaleDateString(loc, { month: 'long' });
  const fr = month('fr-FR');
  const all = Math.round(r.total / 60000); const h = Math.floor(all / 60); // rounded like the page
  const dur = h >= 10 ? `${Math.round(all / 60)} h` : `${h} h${all % 60 ? ` ${all % 60} min` : ''}`;
  notify('recap', {
    kicker: L('Récap du mois', 'Monthly recap'),
    title: L(`Ton récap ${/^[aeiouy]/.test(fr) ? "d'" : 'de '}${fr} est prêt`, `Your ${month('en-GB')} recap is ready`),
    body: L(`${dur} de jeu, jeu du mois : ${r.games[0].name}`, `${dur} played, game of the month: ${r.games[0].name}`),
    icon: '🎁', accent: '132,112,255', duration: 8000, recap: r.key,
  }, true);
}

/* ---------------- Social links ---------------- */
const SOCIAL_RE = {
  discord: /^([a-z0-9_.]{2,32}|\d{17,20})$/,
  twitch: /^[A-Za-z0-9_]{3,25}$/,
  tiktok: /^[A-Za-z0-9_.]{2,24}$/,
};
function cleanSocial(k, v) {
  let s = String(v || '').trim();
  if (!s) return undefined;
  if (k === 'twitch') s = s.replace(/^https?:\/\/(www\.)?twitch\.tv\//i, '');
  if (k === 'tiktok') s = s.replace(/^https?:\/\/(www\.)?tiktok\.com\//i, '');
  if (k === 'discord') s = s.replace(/^https?:\/\/(www\.)?discord(app)?\.com\/users\//i, '').toLowerCase();
  s = s.replace(/^@/, '').replace(/[/?#].*$/, '');
  if (!SOCIAL_RE[k].test(s)) {
    const names = { discord: 'Discord', twitch: 'Twitch', tiktok: 'TikTok' };
    throw new Error(`Nom ${names[k]} invalide : « ${String(v).slice(0, 40)} »`);
  }
  return s;
}

/* ---------------- Settings ---------------- */
const startupLink = () => path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'Linkgeek.lnk');

function setStartup(enabled) {
  const lnk = startupLink();
  if (!enabled) { try { fs.unlinkSync(lnk); } catch { /* not there */ } return; }
  // In dev the exe is electron.exe and needs the app folder as first argument
  const args = (app.isPackaged ? '' : `"${app.getAppPath()}" `) + '--hidden';
  shell.writeShortcutLink(lnk, 'create', {
    target: process.execPath, args, cwd: path.dirname(process.execPath),
    icon: appIconFile('ico'), iconIndex: 0, description: 'Linkgeek',
  });
}

function encrypt(s) {
  if (!s) return undefined;
  return safeStorage.isEncryptionAvailable() ? 'enc:' + safeStorage.encryptString(s).toString('base64') : s;
}
function decrypt(s) {
  if (!s) return undefined;
  if (!s.startsWith('enc:')) return s;
  try { return safeStorage.decryptString(Buffer.from(s.slice(4), 'base64')); } catch { return undefined; }
}

/**
 * online-config.json bundles the Google OAuth client + Firebase project so that
 * every Linkgeek install shared from this PC talks to the same server.
 * Looked up in userData first, then next to the app (bundled by make-setup).
 */
function readOnlineFile() {
  for (const p of [path.join(app.getPath('userData'), 'online-config.json'), path.join(__dirname, 'online-config.json')]) {
    try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { /* none */ }
  }
  return {};
}

/** OAuth client: from settings, else from online-config.json / google-oauth.json. */
function googleConfig() {
  const g = store.data.settings.google || {};
  if (g.clientId) return { clientId: g.clientId, clientSecret: decrypt(g.clientSecret), source: 'settings' };
  const shared = readOnlineFile().google;
  if (shared && shared.client_id) return { clientId: shared.client_id, clientSecret: shared.client_secret, source: 'file' };
  for (const p of [path.join(app.getPath('userData'), 'google-oauth.json'), path.join(__dirname, 'google-oauth.json')]) {
    try {
      const j = JSON.parse(fs.readFileSync(p, 'utf8'));
      const c = j.installed || j.web || j;
      if (c.client_id || c.clientId) return { clientId: c.client_id || c.clientId, clientSecret: c.client_secret || c.clientSecret, source: 'file' };
    } catch { /* none */ }
  }
  return null;
}

function firebaseConfig() {
  const f = store.data.settings.firebase;
  if (f && f.apiKey && f.databaseURL) return { ...f, source: 'settings' };
  const shared = readOnlineFile().firebase;
  if (shared && shared.apiKey && shared.databaseURL) return { ...shared, source: 'file' };
  return null;
}

/** Keeps userData/online-config.json in sync so make-setup can bundle it for friends. */
function writePortableConfig() {
  const g = googleConfig();
  const f = firebaseConfig();
  const out = {};
  if (g) out.google = { client_id: g.clientId, client_secret: g.clientSecret || undefined };
  if (f) out.firebase = { apiKey: f.apiKey, databaseURL: f.databaseURL, projectId: f.projectId || undefined };
  if (adminHash()) out.adminHash = adminHash();
  const d = discordConfig();
  if (d.clientId) out.discord = { clientId: d.clientId };
  try { fs.writeFileSync(path.join(app.getPath('userData'), 'online-config.json'), JSON.stringify(out, null, 2)); } catch { /* ignore */ }
}

/* ---------- Admin ----------
 * The admin is one Google account. Locally it is recognised by a SHA-256 of its
 * e-mail (the address itself is never shipped with the app). On the server, the
 * Firebase rules check the Google-verified e-mail, so nobody else can grant XP,
 * edit the ranks or show the admin tag, even with a modified copy of the app.
 */
const hashEmail = (e) => crypto.createHash('sha256').update(String(e || '').trim().toLowerCase()).digest('hex');
function adminHash() { return store.data.settings.adminHash || readOnlineFile().adminHash || null; }
function isAdmin() {
  const acc = store.data.account;
  const h = adminHash();
  return !!(h && acc && acc.email && hashEmail(acc.email) === h);
}
/** This week (Monday 00:00 → now, local time): its key (Monday's date) and hours played. */
/** This Linkgeek week (from Monday 1:00, Paris time): its key (Monday's date), its start and my hours played. */
function weekInfo() {
  const w0 = LGTime.weekStart();
  let ms = 0;
  for (const s of store.data.sessions) if (s.end > w0) ms += s.end - Math.max(s.start, w0);
  for (const r of tracker.running.values()) ms += Date.now() - Math.max(r.start, w0);
  return { week: LGTime.weekKey(), start: w0, hours: Math.min(168, Math.floor(ms / 36000) / 100) }; // rounded down: the server refuses hours ahead of time
}

/**
 * Admin dashboard totals, built from the global snapshot. Only counts and game names
 * go to the window: no player names, e-mails or socials.
 */
function adminStats(snap) {
  const { users, presence, cards, friends, memberCount, now, offlineAfter } = snap;
  const H = 3600000, D = 24 * H;
  const uids = Object.keys(users);
  const count = (list) => [...list.reduce((m, n) => m.set(n, (m.get(n) || 0) + 1), new Map())]
    .sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, n]) => ({ name, n }));

  // presence
  let online = 0, away = 0, active24 = 0, active7 = 0, active30 = 0;
  const playing = [];
  for (const p of Object.values(presence)) {
    if (!p || typeof p !== 'object') continue;
    const age = now - (Number(p.lastSeen) || 0);
    if (age < D) active24++;
    if (age < 7 * D) active7++;
    if (age < 30 * D) active30++;
    if (age > offlineAfter || p.state === 'offline') continue;
    if (p.state === 'away') away++; else online++;
    if (p.game && p.game.name) playing.push(String(p.game.name).slice(0, 120));
  }

  // players
  const ranks = challenges ? challenges.ranks() : RANKS;
  const byRank = ranks.map((r) => ({ name: r.name, min: r.min, key: r.key, n: 0 }));
  let levelSum = 0, levelMax = 0, new7 = 0, new30 = 0, founders = 0;
  const titles = [];
  for (const u of Object.values(users)) {
    if (!u || typeof u !== 'object') continue;
    const lv = Math.max(1, Number(u.level) || 1);
    levelSum += lv; levelMax = Math.max(levelMax, lv);
    let ri = 0; ranks.forEach((r, i) => { if (lv >= r.min) ri = i; });
    if (byRank[ri]) byRank[ri].n++;
    if (u.joinedAt && now - u.joinedAt < 7 * D) new7++;
    if (u.joinedAt && now - u.joinedAt < 30 * D) new30++;
    if (u.member && u.member <= 100) founders++;
    if (u.title) titles.push(u.title);
  }

  // play time (cards)
  const week = LGTime.weekKey(now);
  let totalHours = 0, weekHours = 0, gamesSum = 0, cardsN = 0, ultimate = 0, socials = 0;
  const favorites = [];
  for (const c of Object.values(cards)) {
    if (!c || typeof c !== 'object') continue;
    cardsN++;
    totalHours += Number(c.totalHours) || 0;
    if (c.week === week && LGTime.entryOk(c, week, 'weekHours')) weekHours += Number(c.weekHours) || 0;
    gamesSum += Number(c.games) || 0;
    if (c.ach && c.ach.ultimate) ultimate++;
    if (c.socials && Object.keys(c.socials).length) socials++;
    if (c.top && c.top.name) favorites.push(String(c.top.name).slice(0, 120));
  }

  // friendships (each one is stored on both sides)
  let links = 0, lonely = 0;
  for (const uid of uids) {
    const n = Object.keys(friends[uid] || {}).length;
    links += n;
    if (!n) lonely++;
  }

  // local history of the online count, sampled at most every 5 min, kept 7 days
  const hist = (store.data.adminHistory || []).filter((h) => now - h.at < 7 * D);
  if (!hist.length || now - hist[hist.length - 1].at >= 5 * 60000) hist.push({ at: now, n: online + away });
  store.data.adminHistory = hist; store.save();
  const dayStart = LGTime.dayStart(now);
  const peakToday = Math.max(online + away, ...hist.filter((h) => h.at >= dayStart).map((h) => h.n));

  return {
    at: now,
    online: { now: online + away, active: online, away, inGame: playing.length, peakToday, history: hist.filter((h) => now - h.at < D) },
    activity: { active24, active7, active30 },
    players: { members: Math.max(memberCount, uids.length), profiles: uids.length, new7, new30, founders, avgLevel: uids.length ? Math.round(levelSum / uids.length * 10) / 10 : 0, maxLevel: levelMax, byRank },
    play: { totalHours: Math.round(totalHours), weekHours: Math.round(weekHours), avgGames: cardsN ? Math.round(gamesSum / cardsN) : 0, ultimate, socials, cards: cardsN },
    friends: { pairs: Math.round(links / 2), avg: uids.length ? Math.round(links / uids.length * 10) / 10 : 0, lonely },
    playingNow: count(playing),
    favorites: count(favorites),
    titles: count(titles),
  };
}

function requireAdmin() { if (!isAdmin()) throw new Error('Réservé à l\'administrateur de Linkgeek'); }

/**
 * Admin gift of a Boutique item (theme, frame): gives it or takes it back.
 * Taking back the applied theme goes back to the default one; a removed frame stops showing
 * on its own (frameFor only accepts unlocked frames). Returns { item, themeReset }.
 */
function applyItemGrant(id, remove) {
  const item = shop.grantItem(String(id), !!remove);
  let themeReset = false;
  if (remove && item.kind === 'theme' && store.data.settings.theme === item.id) {
    store.data.settings.theme = 'classic';
    applyTheme('classic');
    store.save();
    themeReset = true;
  }
  if (item.kind === 'frame' && online) online.updateIdentity(); // friends see the frame change
  return { item, themeReset };
}

/** Accepts the firebaseConfig snippet copied from the Firebase console, or JSON. */
function parseFirebaseConfig(text) {
  const t = String(text || '');
  const pick = (k) => { const m = t.match(new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`)); return m ? m[1].trim() : null; };
  const cfg = { apiKey: pick('apiKey'), databaseURL: pick('databaseURL'), projectId: pick('projectId') };
  if (!cfg.apiKey) throw new Error('« apiKey » introuvable dans la configuration collée');
  if (!cfg.databaseURL) throw new Error('« databaseURL » introuvable : crée d\'abord la Realtime Database dans Firebase, puis recopie la configuration');
  if (!/^https?:\/\//.test(cfg.databaseURL)) throw new Error('databaseURL invalide');
  return cfg;
}

/** What friends see: current game (with a cover they can load) and online/away. */
function currentActivity() {
  const running = new Set(tracker ? tracker.runningIds() : []);
  const g = library ? library.games().find((x) => running.has(x.id)) : null;
  let game = null;
  if (g) {
    const remote = [g.cover, g.header, g.hero].find((u) => typeof u === 'string' && u.startsWith('https://')) || null;
    const steamId = g.source === 'steam' ? g.id.split(':')[1] : null;
    game = {
      id: g.id, name: g.name, source: g.source,
      cover: steamId ? `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${steamId}/header.jpg` : remote,
    };
  }
  // status chosen in Amis: « Invisible » = friends see me offline (and not my game); « Ne pas déranger » = red dot
  if (store.data.settings.invisible) return { state: 'offline', game: null };
  if (dndActive()) return { state: 'dnd', game };
  const idle = powerMonitor.getSystemIdleTime();
  return { state: !game && idle >= 600 ? 'away' : 'online', game };
}

const httpsArt = (g) => {
  if (!g) return null;
  if (g.source === 'steam') return `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${g.id.split(':')[1]}/library_600x900.jpg`;
  return [g.cover, g.header, g.hero].find((u) => typeof u === 'string' && u.startsWith('https://') && u.length <= 500) || null;
};

/** Wide artwork of a game for the profile banner (Steam hero, else the widest https image). */
const httpsBanner = (g) => {
  if (!g) return null;
  if (g.source === 'steam') return `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${g.id.split(':')[1]}/library_hero.jpg`;
  return [g.hero, g.header, g.cover].find((u) => typeof u === 'string' && u.startsWith('https://') && u.length <= 500) || null;
};

/** Public profile card friends see when they open my profile. */
function getCard() {
  const games = library.games();
  const byId = new Map(games.map((g) => [g.id, g]));
  const p = store.data.profile || {};
  const top5 = (p.top5 || []).map((id) => byId.get(id)).filter(Boolean).slice(0, 5)
    .map((g) => ({ name: g.name.slice(0, 120), source: g.source, ...(httpsArt(g) ? { cover: httpsArt(g) } : {}) }));
  const top = games.filter((g) => !g.hidden).sort((a, b) => b.playtimeSec - a.playtimeSec)[0];
  const a = achievements.list();
  const wk = weekInfo();
  const card = {
    top5,
    ach: { unlocked: a.unlocked, total: a.total, points: a.points, ...(a.ultimate ? { ultimate: true } : {}) },
    games: games.filter((g) => !g.hidden).length,
    totalHours: Math.round(games.reduce((s, g) => s + (g.playtimeSec || 0), 0) / 360) / 10,
    weekHours: wk.hours,
    week: wk.week,
  };
  const sc = showcaseFor(p, a).filter(Boolean)
    .map((s) => ({ name: String(s.name).slice(0, 60), icon: String(s.icon || 'trophy').slice(0, 20), tier: s.tier, ...(s.kind === 'secret' || s.kind === 'ultimate' ? { kind: s.kind } : {}) }));
  if (sc.length) card.showcase = sc;
  const soc = (store.data.profile && store.data.profile.socials) || {};
  if (Object.keys(soc).length) card.socials = { ...soc };
  if (p.bio) card.bio = String(p.bio).slice(0, 80);
  // my 40 most played games (name + hours): friends see the games we have in common in « Comparer »
  const played = games.filter((g) => !g.hidden && g.playtimeSec >= 360).sort((x, y) => y.playtimeSec - x.playtimeSec).slice(0, 40)
    .map((g) => ({ n: g.name.slice(0, 120), h: Math.round(g.playtimeSec / 360) / 10 }));
  if (played.length) card.played = played;
  const rec = getRecords();
  const monthGame = rec.month.gameId && games.find((g) => g.id === rec.month.gameId);
  card.records = {
    longestMin: rec.longest ? Math.round(rec.longest.ms / 60000) : 0,
    bestStreak: rec.streak.best,
    streak: rec.streak.current,
    ...(monthGame ? { monthGame: monthGame.name.slice(0, 120) } : {}),
  };
  if (top && top.playtimeSec > 0) card.top = { name: top.name.slice(0, 120), hours: Math.round(top.playtimeSec / 360) / 10, ...(httpsArt(top) ? { cover: httpsArt(top) } : {}) };
  // the banner of my profile page: first game of my top 5, else my most played game
  const bannerGame = (p.top5 || []).map((id) => byId.get(id)).find(Boolean) || top;
  const banner = httpsBanner(bannerGame);
  if (banner) card.banner = banner;
  return card;
}

function discordConfig() {
  const s = store.data.settings.discord || {};
  const shared = readOnlineFile().discord || {};
  return { enabled: s.enabled !== false, clientId: s.clientId || shared.clientId || null };
}

function updateDiscord() {
  discord.configure(discordConfig());
  const running = tracker ? [...tracker.running.entries()] : [];
  const g = running.length ? library.games().find((x) => x.id === running[0][0]) : null;
  discord.set(g ? { name: g.name, cover: httpsArt(g), start: running[0][1].start } : null);
}

/** "Mirko vient de lancer Rocket League": in the app, or as a Windows notification. */
/**
 * "Ne pas déranger": no friend notifications while it is on.
 *  - 'competitive' (default): while a game marked « partie classée » is running
 *  - 'playing': while any game is running · 'always' · 'off'
 */
const DND_MODES = ['off', 'competitive', 'playing', 'always'];
function dndActive() {
  const s = store.data.settings;
  const mode = DND_MODES.includes(s.dnd) ? s.dnd : 'competitive';
  if (mode === 'always') return true;
  if (mode === 'off' || !tracker) return false;
  const running = tracker.runningIds();
  if (mode === 'playing') return running.length > 0;
  const marked = new Set(s.dndGames || []);
  return running.some((id) => marked.has(id));
}

/**
 * Mode « en jeu »: when a game starts, Linkgeek gets out of the way (minimised, animations
 * paused by the window) to leave memory and CPU to the game. Back to normal when it stops.
 */
let gameModeOn = false;
let tvMode = false; // mode TV / manette (full screen, renderer/tv.js)
let tvHadGame = false;
/** Mode compétition: closes the apps the player chose when a competitive game starts, opens them again after (src/pcopt.js). */
let pcWasPlaying = false;
function pcModeTick(running) {
  if (!pcopt || process.platform !== 'win32') return;
  // a game starts while a laptop runs on its battery: say it once (Electron's documented powerMonitor)
  const playing = running.length > 0;
  if (playing && !pcWasPlaying) { try { if (powerMonitor.isOnBatteryPower()) send('pc:battery', {}); } catch { /* ignore */ } }
  pcWasPlaying = playing;
  pcopt.onRunning(running).then((r) => { if (r && ((r.closed && r.closed.length) || (r.reopened && r.reopened.length))) send('pc:mode', { closed: (r.closed || []).length, reopened: (r.reopened || []).length }); }).catch(() => {});
}
function updateGameMode(running) {
  const on = store.data.settings.gameMode !== false && running.length > 0;
  if (on && !gameModeOn && win && !win.isDestroyed() && win.isVisible() && !win.isMinimized()) win.minimize();
  // mode TV: the game is closed → back to the big screen, like a console
  // (only once, when the last game closes)
  if (running.length === 0 && tvHadGame && tvMode && win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.show(); win.setFullScreen(true); win.focus(); }
  tvHadGame = running.length > 0;
  gameModeOn = on;
  send('gamemode', { on, dnd: dndActive() }); // also tells the window whether « Ne pas déranger » is on
}

/**
 * A friend linked to Twitch goes live: a toast kept in the notification centre (always), plus the
 * notification on top of the game when Linkgeek is not in front. Not the first look after start
 * (lives already running), not during « Ne pas déranger », not if switched off in Paramètres → Notifications.
 */
function notifyFriendLives(snap) {
  const now = new Map(snap.friends.map((f) => [f.uid, f.twitchLive ? (f.twitchLive.startedAt || 1) : 0]));
  const prev = lastFriendLive;
  lastFriendLive = now;
  if (!prev || !notifOn('friendLive') || dndActive()) return;
  for (const f of snap.friends) {
    const l = f.twitchLive;
    if (!l || !f.twitch || !prev.has(f.uid) || prev.get(f.uid)) continue;
    const img = typeof f.photo === 'string' && /^(https:|data:image\/)/.test(f.photo) ? f.photo : (f.twitch.photo || '');
    send('friends:live', { uid: f.uid, name: f.name, photo: img, login: f.twitch.login, title: l.title, game: l.game, viewers: l.viewers });
    notify('friendLive', {
      kicker: L('Ami en live', 'Friend live'), title: L(`${f.name} est en live sur Twitch`, `${f.name} is live on Twitch`),
      body: l.game ? L(`Joue à ${l.game}`, `Playing ${l.game}`) : l.title, img, icon: '🔴', round: true, accent: '145,70,255',
    });
  }
}

/** My link changed on another PC (or was removed): the local copy follows the server. */
function syncMyTwitch(snap) {
  if (!snap.myTwitchKnown) return;
  const p = store.data.profile || (store.data.profile = {});
  const cur = cleanTwitch(p.twitch);
  const srv = cleanTwitch(snap.myTwitch);
  if (JSON.stringify(cur) === JSON.stringify(srv)) return;
  if (srv) p.twitch = srv; else delete p.twitch;
  if (srv && p.socials && p.socials.twitch) { delete p.socials.twitch; if (online) online.publishCard().catch(() => {}); } // the typed name is replaced by the verified account
  store.save();
  send('library:changed'); // the window reloads the profile
}

/** Same for Discord / Epic / YouTube: the local copy follows the server; a verified Discord replaces the typed name. */
function syncMyLinks(snap) {
  if (!snap.myLinksKnown) return;
  const p = store.data.profile || (store.data.profile = {});
  const cur = cleanAccounts(p.links);
  const srv = cleanAccounts(snap.myLinks);
  if (JSON.stringify(cur) === JSON.stringify(srv)) return;
  if (Object.keys(srv).length) p.links = srv; else delete p.links;
  if (srv.discord && p.socials && p.socials.discord) { delete p.socials.discord; if (online) online.publishCard().catch(() => {}); }
  store.save();
  send('library:changed');
}

/** A friend comes online / starts a game: in the app, or on top of the game (top-right). */
function notifyFriendGames(snap) {
  const now = new Map(snap.friends.map((f) => [f.uid, f.game ? f.game.id : null]));
  const prev = lastFriendGames;
  lastFriendGames = now;
  const onlineNow = new Map(snap.friends.map((f) => [f.uid, f.state !== 'offline']));
  const prevOnline = lastFriendOnline;
  lastFriendOnline = onlineNow;
  const photo = (f) => (typeof f.photo === 'string' && /^(https:|data:image\/)/.test(f.photo) ? f.photo : '');
  // friend online (not the first look after start: everybody would "come online")
  if (prevOnline) {
    for (const f of snap.friends) {
      if (!onlineNow.get(f.uid) || !prevOnline.has(f.uid) || prevOnline.get(f.uid)) continue;
      notify('friendOnline', {
        kicker: L('Ami en ligne', 'Friend online'), title: L(`${f.name} est en ligne`, `${f.name} is online`),
        body: f.game ? L(`Joue à ${f.game.name}`, `Playing ${f.game.name}`) : L('Viens jouer avec lui !', 'Come and play together!'),
        img: photo(f), icon: '🟢', round: true, accent: '61,214,140',
      }, true);
    }
  }
  if (!prev || store.data.settings.notifyFriends === false || dndActive()) return;
  for (const f of snap.friends) {
    if (!f.game || !prev.has(f.uid) || prev.get(f.uid) === f.game.id) continue;
    send('friends:activity', { uid: f.uid, name: f.name, photo: f.photo, game: f.game });
    notify('friendGame', {
      kicker: L('Un ami lance un jeu', 'A friend started a game'), title: L(`${f.name} joue maintenant`, `${f.name} is playing now`),
      body: L(`Vient de lancer ${f.game.name}`, `Just started ${f.game.name}`), img: photo(f), icon: '🎮', round: true, accent: '79,179,255',
    });
  }
}

function getSettings() {
  const s = store.data.settings;
  const g = googleConfig();
  let dataSize = 0;
  try { dataSize = fs.statSync(store.file).size; } catch { /* ignore */ }
  return {
    theme: s.theme || 'classic',
    appIcon: appIconId(),
    ownedThemes: shop ? [...shop.data.owned] : [],
    closeToTray: s.closeToTray !== false,
    navPos: s.navPos === 'bottom' ? 'bottom' : 'left', // where the menu sits: on the left, or as a bar at the bottom
    startup: fs.existsSync(startupLink()),
    google: g ? { configured: true, clientId: g.clientId, source: g.source } : { configured: false },
    firebase: (() => { const f = firebaseConfig(); return f ? { configured: true, projectId: f.projectId || null, databaseURL: f.databaseURL, source: f.source } : { configured: false }; })(),
    online: online ? { signedIn: !!online.session } : { signedIn: false },
    account: store.data.account,
    admin: { isAdmin: isAdmin(), online: !!(online && online.session) },
    notifyFriends: s.notifyFriends !== false,
    notifs: Object.fromEntries(NOTIF_TYPES.map((t) => [t, notifOn(t)])),
    gameMode: s.gameMode !== false,
    tvStart: !!s.tvStart, // open in mode TV
    tvPad: s.tvPad !== false, // a controller button (☰ / Start) opens mode TV
    homeLayout: s.homeLayout || null,
    dnd: DND_MODES.includes(s.dnd) ? s.dnd : 'competitive',
    dndGames: s.dndGames || [],
    dndActive: store ? dndActive() : false,
    invisible: !!s.invisible,
    weeklyBoard: s.weeklyBoard !== false,
    discord: { ...discordConfig(), connected: discord.ready },
    language: LANGS.includes(s.language) ? s.language : 'fr',
    region: systemRegion(), // country (currency, date / time format, country leaderboard)
    onboarded: !!s.onboarded,
    update: updater ? { ready: updater.ready || null } : null,
    hiddenCount: store.data.hidden.length,
    version: app.getVersion(),
    dataPath: app.getPath('userData'),
    dataSize,
  };
}

function applyTheme(theme) {
  const t = THEMES[theme] || THEMES.classic;
  if (win && !win.isDestroyed()) {
    win.setBackgroundColor(t.bg);
    try { win.setTitleBarOverlay({ color: '#00000000', symbolColor: t.symbol, height: 52 }); } catch { /* ignore */ }
  }
}

function registerIpc() {
  const findGame = (id) => library.games().find((g) => g.id === id);
  const snapshot = () => ({ games: library.games(), profile: getProfile(), running: tracker.runningIds(), collections: store.data.collections || {} });
  ipcMain.handle('profile:card', () => getCard());
  const setProfile = (patch) => {
    store.data.profile = { ...(store.data.profile || {}), ...patch };
    store.save();
    if (online) online.updateIdentity();
    if (challenges) challenges.schedule();
    if (achievements) achievements.schedule(); // pseudo with a 7, all socials linked…
    return getProfile();
  };

  ipcMain.handle('nav:visit', (_e, page) => {
    if (!PAGES.includes(page)) return false;
    const v = store.data.visitedPages || (store.data.visitedPages = []);
    if (!v.includes(page)) { v.push(page); store.save(); achievements.schedule(); }
    return true;
  });

  ipcMain.handle('library:get', () => snapshot());

  ipcMain.handle('library:rescan', async () => {
    await library.scan();
    library.computeSizes(() => send('library:changed'));
    covers.fill(library.games(), () => send('library:changed'))
      .finally(() => covers.fillDescriptions(library.games(), () => send('library:changed')));
    return snapshot();
  });

  ipcMain.handle('profile:setName', (_e, name) => setProfile({ name: String(name || '').trim().slice(0, 32) || undefined }));

  // one line under the title, visible by friends (control characters removed, 80 characters max)
  // bytes of a picture shown in the app (local file behind nexus-img:, or an https image), so the
  // renderer can draw it on a canvas it exports (a profile card) without the canvas being "tainted"
  ipcMain.handle('img:bytes', async (_e, src) => {
    try {
      const u = new URL(String(src || ''));
      if (u.protocol === 'nexus-img:') {
        const p = u.searchParams.get('p');
        if (!p || !IMG_EXT.test(p) || !fs.existsSync(p) || fs.statSync(p).size > 15e6) return null;
        return new Uint8Array(fs.readFileSync(p));
      }
      if (u.protocol !== 'https:') return null;
      const r = await net.fetch(u.toString(), { signal: AbortSignal.timeout(8000) });
      if (!r.ok || !/^image\//.test(r.headers.get('content-type') || '')) return null;
      const buf = new Uint8Array(await r.arrayBuffer());
      return buf.length <= 15e6 ? buf : null;
    } catch { return null; }
  });
  ipcMain.handle('profile:setBio', (_e, bio) => setProfile({ bio: String(bio || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || undefined }));

  ipcMain.handle('profile:setSocials', (_e, s) => {
    const socials = {};
    for (const k of Object.keys(SOCIAL_RE)) { const v = cleanSocial(k, s && s[k]); if (v) socials[k] = v; }
    const r = setProfile({ socials });
    if (online) online.publishCard().catch(() => {});
    return r;
  });

  ipcMain.handle('profile:setFrame', (_e, key) => {
    const k = String(key || 'auto');
    if (k !== 'auto' && k !== 'none' && !unlockedFrames().includes(k)) throw new Error('Ce contour n\'est pas encore débloqué');
    return setProfile({ frame: k === 'auto' ? undefined : k });
  });

  /* ---- Boutique ---- */
  ipcMain.handle('shop:get', () => ({ ...shop.list(challenges.levelInfo().level), titles: titles.list() }));
  ipcMain.handle('titles:equip', (_e, key) => {
    titles.equip(key ? String(key) : null);
    if (online) online.updateIdentity();
    return { shop: { ...shop.list(challenges.levelInfo().level), titles: titles.list() }, profile: getProfile() };
  });
  /* ---- Game news (Steam announcements) ---- */
  const steamGamesByPlaytime = () => library.games().filter((g) => g.source === 'steam' && !g.hidden).sort((a, b) => b.playtimeSec - a.playtimeSec);
  ipcMain.handle('news:get', async (_e, id) => {
    const g = findGame(String(id));
    if (!g) return { steam: false, items: [] };
    if (g.source === 'steam' && !news.cache[news.appid(g)]) await news.fill([g]);
    return { steam: g.source === 'steam', items: news.get(g) };
  });
  ipcMain.handle('news:seen', (_e, id) => {
    const g = findGame(String(id));
    const items = g ? news.get(g) : [];
    if (items.length) { news.markSeen(g.id, items[0].date); send('library:changed'); }
    return true;
  });
  /** Home: latest announcement of my most played Steam games (last 30 days). */
  ipcMain.handle('news:recent', () => {
    const since = Date.now() - 30 * 86400000;
    return steamGamesByPlaytime().slice(0, 25)
      .map((g) => ({ gameId: g.id, item: news.get(g)[0], isNew: news.isNew(g) }))
      .filter((x) => x.item && x.item.date > since)
      .sort((a, b) => (b.isNew - a.isNew) || b.item.date - a.item.date)
      .slice(0, 6);
  });
  /* ---- Player profile & recommendations ---- */
  ipcMain.handle('reco:get', () => ({ profile: reco.profile(), result: reco.cache.result || null, fresh: !!reco.cached() }));
  ipcMain.handle('reco:refresh', async () => ({ profile: reco.profile(), result: await reco.compute(), fresh: true }));

  ipcMain.handle('news:refresh', async () => { await news.fill(steamGamesByPlaytime(), null, true); send('library:changed'); return true; });
  /* ---- Tracker (Fortnite stats of any player, through the Firebase function) ---- */
  ipcMain.handle('tracker:fortnite', (_e, q) => fortnite.search(q || {}));
  ipcMain.handle('tracker:ranked', (_e, q) => fortnite.ranked(q || {}));

  /* ---- Twitch: verified account (Device Code Flow on the server) ---- */
  ipcMain.handle('twitch:start', () => twitchLink.start());
  ipcMain.handle('twitch:poll', async () => {
    const r = await twitchLink.poll();
    if (!r || !r.ok || !cleanTwitch(r.twitch)) return r;
    const p = store.data.profile || (store.data.profile = {});
    p.twitch = cleanTwitch(r.twitch);
    const hadTyped = !!(p.socials && p.socials.twitch);
    if (hadTyped) delete p.socials.twitch; // the old typed name (not verified) is replaced
    store.save();
    if (online) { online.setMyTwitch(r.twitch, r.live); if (hadTyped) online.publishCard().catch(() => {}); }
    if (achievements) achievements.schedule();
    return { ok: true, twitch: p.twitch, profile: getProfile() };
  });
  ipcMain.handle('twitch:unlink', async () => {
    const r = await twitchLink.unlink();
    if (!r || !r.ok) return r;
    if (store.data.profile) delete store.data.profile.twitch;
    store.save();
    if (online) online.setMyTwitch(null, null);
    return { ok: true, profile: getProfile() };
  });
  ipcMain.handle('twitch:open', (_e, url) => {
    const u = String(url || '');
    if (/^https:\/\/(www\.)?twitch\.tv\//.test(u)) return shell.openExternal(u);
    return null;
  });
  /* ---- Discord / Epic / YouTube: verified accounts (OAuth on the server, the browser comes back to the server) ---- */
  ipcMain.handle('links:providers', () => accountLinks.providers());
  ipcMain.handle('links:start', async (_e, provider, opts) => {
    const r = await accountLinks.start(String(provider || ''), { join: !(opts && opts.join === false), lang: uiLang() });
    if (!r || r.error) return r;
    linkUrls[r.state] = r.url;
    shell.openExternal(r.url);
    return { state: r.state, expiresIn: r.expiresIn, join: !!r.join };
  });
  ipcMain.handle('links:reopen', (_e, state) => {
    const u = linkUrls[String(state || '')];
    if (u && Object.values(SIGN_IN).some((re) => re.test(u))) return shell.openExternal(u);
    return null;
  });
  ipcMain.handle('links:poll', async (_e, state) => {
    const r = await accountLinks.poll(String(state || ''));
    if (!r || r.pending || r.error) { if (r && r.error) delete linkUrls[state]; return r; }
    delete linkUrls[state];
    const acc = cleanAccounts({ [r.provider]: r.link })[r.provider];
    if (!acc) return { error: 'upstream' };
    const p = store.data.profile || (store.data.profile = {});
    p.links = { ...cleanAccounts(p.links), [r.provider]: acc };
    const hadTyped = r.provider === 'discord' && !!(p.socials && p.socials.discord);
    if (hadTyped) delete p.socials.discord; // the old typed name (not verified) is replaced
    store.save();
    if (online) { online.setMyLink(r.provider, acc); if (hadTyped) online.publishCard().catch(() => {}); }
    if (achievements) achievements.schedule();
    return { ok: true, provider: r.provider, link: acc, joined: r.joined === true, profile: getProfile() };
  });
  ipcMain.handle('links:unlink', async (_e, provider) => {
    const pr = String(provider || '');
    const r = await accountLinks.unlink(pr);
    if (!r || !r.ok) return r;
    const p = store.data.profile || {};
    if (p.links) { delete p.links[pr]; if (!Object.keys(p.links).length) delete p.links; }
    store.save();
    if (online) online.setMyLink(pr, null);
    return { ok: true, profile: getProfile() };
  });
  ipcMain.handle('links:epicStats', async (_e, uid) => {
    const r = await accountLinks.epicStats(uid === 'me' ? null : String(uid || ''));
    if (!r || r.error) return r;
    return { ok: true, stats: cleanEpicStats(r.stats) };
  });
  ipcMain.handle('links:open', (_e, url) => {
    const u = String(url || '');
    if (/^https:\/\/(www\.)?(youtube\.com\/(watch\?v=[A-Za-z0-9_-]{11}|channel\/UC[A-Za-z0-9_-]{22})|discord\.com\/users\/\d{15,22})$/.test(u)) return shell.openExternal(u);
    return null;
  });
  ipcMain.handle('tracker:recent', () => fortnite.recent());
  ipcMain.handle('tracker:clearRecent', () => fortnite.clearRecent());

  ipcMain.handle('game:setGenres', (_e, id, list) => {
    genres.setOverride(String(id), Array.isArray(list) ? list.map(String) : null);
    send('library:changed');
    return { genres: genres.get(String(id)), detected: genres.detected(String(id)), custom: Array.isArray(genres.overrides[String(id)]) };
  });
  ipcMain.handle('shop:spin', () => {
    const prize = shop.spin();
    // XP lands when the wheel stops (no level-up toast while it is still turning)
    if (prize.kind === 'xp') setTimeout(payWheelXp, 5300);
    return { prize, shop: { ...shop.list(challenges.levelInfo().level), titles: titles.list() }, profile: getProfile() };
  });
  /** Buys one of today's Boutique items (theme or frame); apply = wear it right away. */
  const buyItem = (id, apply) => {
    const it = shop.buy(String(id));
    let profile;
    if (it.kind === 'theme' && apply) { store.data.settings.theme = it.id; applyTheme(it.id); store.save(); }
    if (it.kind === 'frame') profile = apply ? setProfile({ frame: it.id }) : getProfile();
    return { item: { id: it.id, kind: it.kind, name: it.name }, shop: { ...shop.list(challenges.levelInfo().level), titles: titles.list() }, settings: getSettings(), profile: profile || getProfile() };
  };
  ipcMain.handle('shop:buy', (_e, id, apply) => buyItem(id, apply));
  /** Called by the window when it opens (and now and then): pays today's login streak bonus once. */
  ipcMain.handle('shop:claimLogin', () => {
    const r = shop.claimLogin();
    return { result: r, shop: { ...shop.list(challenges.levelInfo().level), titles: titles.list() } };
  });
  /* ---- Mode TV / manette: full screen, the renderer draws the big interface ---- */
  ipcMain.handle('tv:set', (_e, on) => {
    tvMode = !!on;
    if (win && !win.isDestroyed()) {
      if (tvMode) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
      win.setFullScreen(tvMode);
    }
    return tvMode;
  });
  ipcMain.handle('shop:buyFrame', (_e, id, apply) => buyItem(id, apply));

  /** 5 showcased achievements: only unlocked ones, each at most once. */
  ipcMain.handle('profile:setShowcase', (_e, keys) => {
    const got = new Set(achievements.list().items.filter((it) => it.tier >= 1).map((it) => it.key));
    const seen = new Set();
    const showcase = Array.from({ length: SHOWCASE_SLOTS }, (_, i) => {
      const k = Array.isArray(keys) && typeof keys[i] === 'string' ? keys[i] : null;
      if (!k || !got.has(k) || seen.has(k)) return null;
      seen.add(k); return k;
    });
    return setProfile({ showcase });
  });

  ipcMain.handle('profile:setTop5', (_e, ids) => {
    const top5 = Array.from({ length: 5 }, (_, i) => (Array.isArray(ids) && typeof ids[i] === 'string' ? ids[i] : null));
    return setProfile({ top5 });
  });

  /** The custom picture's bytes, so the window can shrink it on a canvas. */
  ipcMain.handle('profile:avatarBytes', () => {
    const p = store.data.profile || {};
    if (!p.avatar || !fs.existsSync(p.avatar)) return null;
    if (fs.statSync(p.avatar).size > 25 * 1024 * 1024) return null;
    return { bytes: new Uint8Array(fs.readFileSync(p.avatar)), src: p.avatarV || 0 };
  });
  /** Small JPEG (128 px) of the custom picture, published online for friends. */
  ipcMain.handle('profile:setAvatarShare', (_e, dataUrl, src) => {
    const p = store.data.profile || {};
    if (!p.avatar) return false;
    const d = String(dataUrl || '');
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d) || d.length > 60000) throw new Error('Image invalide');
    p.avatarShare = { v: crypto.createHash('sha1').update(d).digest('hex').slice(0, 16), src: Number(src) || 0, data: d };
    store.data.profile = p;
    store.save();
    if (online) online.publishAvatar().catch(() => {});
    return true;
  });

  /** Banner from my photos: the file picked, read here; the window crops and shrinks it (canvas). */
  ipcMain.handle('profile:pickBanner', async () => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Choisir une bannière',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    if (fs.statSync(r.filePaths[0]).size > 25 * 1024 * 1024) throw new Error('Image trop lourde (25 Mo maximum)');
    return { bytes: new Uint8Array(fs.readFileSync(r.filePaths[0])) };
  });
  /** Saves the banner (JPEG, about 1500 × 375) and shares it with my friends; null = back to the automatic banner. */
  ipcMain.handle('profile:setBanner', (_e, dataUrl) => {
    const p = store.data.profile || {};
    if (dataUrl == null) delete p.banner;
    else {
      const d = String(dataUrl);
      if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d) || d.length > 200000) throw new Error('Image invalide');
      p.banner = { v: crypto.createHash('sha1').update(d).digest('hex').slice(0, 16), data: d };
    }
    store.data.profile = p;
    store.save();
    if (online) online.publishBanner().catch(() => {});
    return getProfile();
  });

  /** Photo: the file picked, read here; the window crops it (renderer/crop-ui.js), then profile:setAvatar saves it. */
  let pickedAvatar = null;
  ipcMain.handle('profile:pickAvatar', async () => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Choisir une photo de profil',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    if (fs.statSync(r.filePaths[0]).size > 25 * 1024 * 1024) throw new Error('Image trop lourde (25 Mo maximum)');
    pickedAvatar = r.filePaths[0];
    return { bytes: new Uint8Array(fs.readFileSync(pickedAvatar)) };
  });
  /** Saves the cropped photo (WebP made by the window); null = the file just picked, as it is (animated picture). */
  ipcMain.handle('profile:setAvatar', (_e, bytes) => {
    const crop = bytes == null ? null : Buffer.from(bytes);
    if (crop ? crop.length > 5 * 1024 * 1024 || crop.toString('latin1', 0, 4) !== 'RIFF' || crop.toString('latin1', 8, 12) !== 'WEBP' : !pickedAvatar) throw new Error('Image invalide');
    // Kept in app data so the picture survives if the original is moved/deleted
    const dest = path.join(app.getPath('userData'), 'avatar' + (crop ? '.webp' : path.extname(pickedAvatar).toLowerCase()));
    if (crop) fs.writeFileSync(dest, crop);
    else if (path.resolve(pickedAvatar) !== path.resolve(dest)) fs.copyFileSync(pickedAvatar, dest);
    const old = store.data.profile && store.data.profile.avatar;
    if (old && old !== dest && fs.existsSync(old)) { try { fs.unlinkSync(old); } catch { /* ignore */ } }
    pickedAvatar = null;
    return setProfile({ avatar: dest, avatarV: Date.now() });
  });

  /* ---- Settings ---- */
  ipcMain.handle('settings:get', () => getSettings());

  ipcMain.handle('settings:set', (_e, patch) => {
    const s = store.data.settings;
    if (patch && THEMES[patch.theme]) {
      if (!FREE_THEMES.includes(patch.theme) && !shop.owns(patch.theme)) throw new Error('Ce thème s\'achète dans la Boutique');
      s.theme = patch.theme; applyTheme(s.theme);
    }
    if (patch && APP_ICONS.includes(patch.appIcon)) {
      s.appIcon = patch.appIcon;
      applyAppIcon();
    }
    if (patch && typeof patch.closeToTray === 'boolean') s.closeToTray = patch.closeToTray;
    if (patch && (patch.navPos === 'left' || patch.navPos === 'bottom')) s.navPos = patch.navPos;
    if (patch && typeof patch.startup === 'boolean') setStartup(patch.startup);
    if (patch && typeof patch.notifyFriends === 'boolean') s.notifyFriends = patch.notifyFriends;
    if (patch && patch.notif && NOTIF_TYPES.includes(patch.notif.type) && typeof patch.notif.on === 'boolean') {
      // one notification type on / off (Paramètres → Notifications)
      if (patch.notif.type === 'friendGame') s.notifyFriends = patch.notif.on;
      else s.notifs = { ...(s.notifs || {}), [patch.notif.type]: patch.notif.on };
    }
    if (patch && typeof patch.gameMode === 'boolean') s.gameMode = patch.gameMode;
    if (patch && typeof patch.tvStart === 'boolean') s.tvStart = patch.tvStart;
    if (patch && typeof patch.tvPad === 'boolean') s.tvPad = patch.tvPad;
    if (patch && (Array.isArray(patch.homeLayout) || patch.homeLayout === null)) {
      // order + visibility of the home blocks: [{ id, hidden }]
      s.homeLayout = patch.homeLayout === null ? undefined : patch.homeLayout
        .filter((b) => b && typeof b.id === 'string' && /^[a-z]{2,12}$/.test(b.id)).slice(0, 20)
        .map((b) => ({ id: b.id, hidden: !!b.hidden }));
    }
    if (patch && DND_MODES.includes(patch.dnd)) s.dnd = patch.dnd;
    if (patch && typeof patch.invisible === 'boolean') s.invisible = patch.invisible;
    if (patch && (DND_MODES.includes(patch.dnd) || typeof patch.invisible === 'boolean') && online && online.session) setTimeout(() => online.heartbeat(true).catch(() => {}), 50); // friends see the new status right away
    if (patch && typeof patch.dndGame === 'string') {
      // marks / unmarks one game as « partie classée »
      const l = new Set(s.dndGames || []);
      if (l.has(patch.dndGame)) l.delete(patch.dndGame); else l.add(patch.dndGame.slice(0, 200));
      s.dndGames = [...l].slice(0, 300);
    }
    if (patch && typeof patch.weeklyBoard === 'boolean') {
      s.weeklyBoard = patch.weeklyBoard;
      if (online && online.session) { online.lastWeekly = ''; online.publishWeekly().catch(() => {}); }
    }
    if (patch && LANGS.includes(patch.language)) { s.language = patch.language; if (tray) buildTrayMenu(); }
    if (patch && typeof patch.onboarded === 'boolean') s.onboarded = patch.onboarded;
    if (patch && patch.discord && typeof patch.discord === 'object') {
      const cur = s.discord || {};
      const id = patch.discord.clientId !== undefined ? String(patch.discord.clientId || '').trim() : cur.clientId;
      if (id && !/^\d{15,25}$/.test(id)) throw new Error('L\'ID d\'application Discord est un nombre de 17 à 20 chiffres');
      s.discord = { enabled: typeof patch.discord.enabled === 'boolean' ? patch.discord.enabled : cur.enabled !== false, clientId: id || undefined };
      writePortableConfig();
      updateDiscord();
    }
    store.save();
    return getSettings();
  });

  /* ---- Collections ---- */
  const cols = () => store.data.collections || (store.data.collections = {});
  ipcMain.handle('collections:get', () => cols());
  ipcMain.handle('collections:create', (_e, name) => {
    const n = String(name || '').trim().slice(0, 30);
    if (!n) throw new Error('Donne un nom à la collection');
    const id = 'c' + Date.now().toString(36);
    cols()[id] = { name: n, ids: [] };
    store.save(); send('library:changed');
    return id;
  });
  ipcMain.handle('collections:rename', (_e, id, name) => {
    const c = cols()[id]; const n = String(name || '').trim().slice(0, 30);
    if (c && n) { c.name = n; store.save(); send('library:changed'); }
    return cols();
  });
  ipcMain.handle('collections:delete', (_e, id) => { delete cols()[id]; store.save(); send('library:changed'); return cols(); });
  ipcMain.handle('collections:toggle', (_e, id, gameId) => {
    const c = cols()[id];
    if (!c) throw new Error('Collection introuvable');
    const i = c.ids.indexOf(gameId);
    if (i >= 0) c.ids.splice(i, 1); else c.ids.push(String(gameId));
    store.save(); send('library:changed');
    return i < 0;
  });

  /* ---- Online account deletion ---- */
  ipcMain.handle('account:deleteOnline', async () => {
    if (!online || !online.session) throw new Error('Tu n\'es pas connecté au mode en ligne');
    if (twitchLink && store.data.profile && store.data.profile.twitch) await twitchLink.unlink().catch(() => null);
    for (const pr of Object.keys(cleanAccounts(store.data.profile && store.data.profile.links))) await accountLinks.unlink(pr).catch(() => null); // frees the indexes too
    const r = await online.deleteAccount();
    if (store.data.profile) { delete store.data.profile.twitch; delete store.data.profile.links; }
    store.data.account = null;
    store.data.sentRequests = [];
    store.data.membership = undefined;
    store.save();
    lastFriendGames = null;
    lastFriendLive = null;
    return { ...r, settings: getSettings() };
  });

  ipcMain.handle('settings:unhideAll', () => { store.data.hidden = []; store.save(); return getSettings(); });
  ipcMain.handle('settings:openData', () => shell.openPath(app.getPath('userData')));

  /* ---- Saved data (src/store.js): export, copies, restore ---- */
  const saveFilter = () => [{ name: L('Sauvegarde Linkgeek', 'Linkgeek backup'), extensions: ['json'] }];
  const writeError = (e) => (e.code === 'ENOSPC' ? new Error('Le disque est plein : libère un peu de place, puis réessaie.')
    : e.code ? new Error('Impossible d\'écrire le fichier à cet endroit.') : e);
  let pickedSave = null; // file chosen by the player: the window only ever gets its name
  ipcMain.handle('data:notice', (_e, seen) => {
    if (seen) { delete store.data.recovery; store.save(); }
    return { recovery: store.data.recovery || null, failed: store.failed ? { full: store.failed === 'ENOSPC' } : null };
  });
  ipcMain.handle('data:export', async () => {
    const r = await dialog.showSaveDialog(win, {
      title: L('Exporter mes données', 'Export my data'),
      defaultPath: path.join(app.getPath('documents'), `Linkgeek-sauvegarde-${new Date().toLocaleDateString('sv-SE')}.json`), filters: saveFilter(),
    });
    if (r.canceled || !r.filePath) return { canceled: true };
    try { store.exportTo(r.filePath); } catch (e) { throw writeError(e); }
    return { path: r.filePath };
  });
  ipcMain.handle('data:copies', () => store.copies());
  ipcMain.handle('data:pick', async () => {
    const r = await dialog.showOpenDialog(win, { title: L('Choisir une sauvegarde', 'Choose a backup'), properties: ['openFile'], filters: saveFilter() });
    if (r.canceled || !r.filePaths[0]) return null;
    if (fs.statSync(r.filePaths[0]).size > 100 * 1024 * 1024) throw new Error('Fichier trop lourd (100 Mo maximum)');
    const { date, size, games, seconds } = store.read(r.filePaths[0]);
    pickedSave = r.filePaths[0];
    return { name: path.basename(pickedSave), date, size, games, seconds };
  });
  /** which: the id of a copy, or 'file' for the file just picked. Linkgeek then restarts on the restored data. */
  ipcMain.handle('data:restore', (_e, which) => {
    try { store.restore(which === 'file' ? pickedSave || '' : String(which)); } catch (e) { throw writeError(e); }
    setTimeout(restartApp, 1200); // time to read the message
    return true;
  });

  ipcMain.handle('google:setConfig', (_e, cfg) => {
    const clientId = String((cfg && cfg.clientId) || '').trim();
    const clientSecret = String((cfg && cfg.clientSecret) || '').trim();
    if (clientId && !/\.apps\.googleusercontent\.com$/.test(clientId)) {
      throw new Error('L\'ID client doit se terminer par .apps.googleusercontent.com');
    }
    store.data.settings.google = clientId ? { clientId, clientSecret: encrypt(clientSecret) } : {};
    store.save();
    writePortableConfig();
    return getSettings();
  });

  ipcMain.handle('firebase:copyRules', () => {
    // The admin's e-mail is only written into the rules the admin copies to their own Firebase console
    const acc = store.data.account;
    const email = isAdmin() && /^[^'"\\\s]+@[^'"\\\s]+$/.test(acc.email) ? acc.email.trim().toLowerCase() : 'aucun-admin@invalid';
    const rules = fs.readFileSync(path.join(__dirname, 'firebase', 'database.rules.json'), 'utf8').split('__ADMIN_EMAIL__').join(email);
    clipboard.writeText(rules);
    return true;
  });

  /* ---------- Admin ---------- */
  const afterGrant = () => { if (online) online.updateIdentity(); return { profile: getProfile(), challenges: challenges.list() }; };
  ipcMain.handle('admin:selfGrant', (_e, g) => {
    requireAdmin();
    const xp = Number(g && g.xp); const level = Number(g && g.level);
    const hasXp = Number.isFinite(xp) && xp !== 0;
    const hasLevel = Number.isFinite(level) && level >= 1;
    const coins = Math.trunc(Number(g && g.coins));
    const hasCoins = Number.isFinite(coins) && coins !== 0;
    const hasAch = !!(g && g.ach);
    const hasItem = !!(g && g.item);
    const lc = Math.trunc(Number(g && g.linkCoins));
    const hasLc = Number.isFinite(lc) && lc !== 0;
    if (!hasXp && !hasLevel && !hasCoins && !hasLc && !hasAch && !hasItem) throw new Error('Indique de l\'XP, un niveau, des Geek Coins, des LinkCoins, un succès ou un article');
    const itemRes = hasItem ? applyItemGrant(g.item, g.itemRemove) : null;
    if (hasXp || hasLevel) {
      challenges.grant({
        xp: hasXp ? Math.max(-100000, Math.min(100000, xp)) : undefined,
        level: hasLevel ? Math.min(100, level) : undefined, // level 100 is the maximum
        title: hasLevel ? `Niveau fixé à ${Math.floor(level)} (admin)` : `${xp > 0 ? 'XP ajoutée' : 'XP retirée'} (admin)`,
      });
    }
    if (hasCoins) shop.add(Math.max(-1000000, Math.min(1000000, coins)), `${coins > 0 ? 'Geek Coins ajoutés' : 'Geek Coins retirés'} (admin)`);
    if (hasLc) shop.addLink(Math.max(-1000000, Math.min(1000000, lc)), `${lc > 0 ? 'LinkCoins ajoutés' : 'LinkCoins retirés'} (admin)`);
    const ach = hasAch ? grantAchOrTitle(String(g.ach), g.tier) : null;
    return { ...afterGrant(), shop: shop.list(challenges.levelInfo().level), ach, themeReset: !!(itemRes && itemRes.themeReset), settings: getSettings() };
  });
  ipcMain.handle('admin:shopCatalog', () => { requireAdmin(); return shop.catalog(); });
  ipcMain.handle('admin:achCatalog', () => {
    requireAdmin();
    return [...achievements.catalog(), ...titles.list().map((t) => ({ key: 'title_' + t.key, name: t.name, kind: 'title', tiers: ['Débloquer'] }))];
  });
  /** Admin tests of the Link Pass: tier, pass XP, Link Pass on/off, reset, end of season. */
  ipcMain.handle('admin:pass', (_e, a) => {
    requireAdmin();
    const n = Number(a && a.n);
    let ended = null;
    if (a.action === 'tier') seasonPass.setTier(n);
    else if (a.action === 'xp') seasonPass.adminXp(n);
    else if (a.action === 'reset') seasonPass.reset();
    else if (a.action === 'premium') seasonPass.setPremium(!!a.on);
    else if (a.action === 'end') { ended = seasonPass.simulateEnd(); if (ended) announceSeasonEnd(ended); }
    else throw new Error('Action inconnue');
    return { pass: seasonPass.info(), ended, shop: shop.list(challenges.levelInfo().level), ...afterGrant() };
  });
  ipcMain.handle('admin:rerollDaily', () => { requireAdmin(); challenges.rerollDaily(); return afterGrant(); });
  ipcMain.handle('admin:setRanks', async (_e, list) => {
    requireAdmin();
    const ranks = list ? sanitizeRanks(list) : RANKS;
    store.data.ranksConfig = ranks;
    store.save();
    let remote = false;
    let remoteError = null;
    try { remote = online ? await online.setRemoteRanks(ranks) : false; } catch (e) { remoteError = e.message; }
    send('library:changed');
    return { ...afterGrant(), remote, remoteError };
  });
  ipcMain.handle('admin:grant', async (_e, g) => {
    requireAdmin();
    if (!online || !online.session) throw new Error('Connecte-toi au mode en ligne pour gérer les autres joueurs');
    let uid = g && g.uid;
    if (!uid) uid = await online.resolveCode(g && g.code);
    await online.sendGrant(uid, {
      xp: Number(g.xp), level: g.level ? Number(g.level) : undefined, note: g.note,
      coins: Number(g.coins), linkCoins: Number(g.linkCoins), ach: g.ach || undefined, tier: g.ach ? Number(g.tier) : undefined,
      item: g.item && shop.catalog().some((x) => x.id === g.item) ? g.item : undefined,
      itemRemove: g.item ? !!g.itemRemove : undefined,
    });
    return true;
  });

  /** Global leaderboard of the week (top 10 + my rank). null when offline. */
  /* ---- Discord account link: Linkgeek ranks become roles on the Discord server (discord-bot/) ---- */
  const needOnline = () => { if (!online || !online.session) throw new Error('Connecte-toi au mode en ligne pour lier ton compte Discord'); };
  ipcMain.handle('discordLink:status', () => (online && online.session ? online.discordLinkStatus() : { signedIn: false }));
  ipcMain.handle('discordLink:start', () => { needOnline(); return online.discordLinkStart(); });
  ipcMain.handle('discordLink:unlink', () => { needOnline(); return online.discordUnlink(); });

  // scope: 'world' (every player) or 'country' (players of my country only)
  ipcMain.handle('board:weekly', async (_e, scope) => {
    const wk = weekInfo();
    const country = systemRegion();
    const byCountry = scope === 'country';
    const base = { week: wk.week, start: wk.start, myHours: wk.hours, enabled: store.data.settings.weeklyBoard !== false, scope: byCountry ? 'country' : 'world', country };
    if (!online || !online.session) return { ...base, offline: true, rows: [] };
    await online.publishWeekly().catch(() => {});
    try {
      const r = await online.weeklyTop(wk.week, base.enabled ? wk.hours : 0, 10, byCountry ? country : null);
      return { ...base, ...r };
    } catch (e) {
      return { ...base, rows: [], error: /refus|denied|401|403/i.test(String(e && e.message)) ? 'rules' : 'network' };
    }
  });

  ipcMain.handle('admin:stats', async () => {
    requireAdmin();
    if (!online || !online.session) throw new Error('Connecte-toi au mode en ligne pour voir le tableau de bord');
    let snap;
    try { snap = await online.adminSnapshot(); } catch (e) {
      if (/401|403|permission/i.test(String(e && e.message))) throw new Error('Le serveur refuse la lecture : republie les règles Firebase (Admin → Copier les règles)');
      throw e;
    }
    return adminStats(snap);
  });

  ipcMain.handle('firebase:setConfig', async (_e, text) => {
    store.data.settings.firebase = text ? parseFirebaseConfig(text) : undefined;
    store.save();
    writePortableConfig();
    online.emit({ status: online.session ? online.snapshot.status : (online.configured ? 'signed-out' : 'unconfigured') });
    return getSettings();
  });

  ipcMain.handle('google:importJson', async () => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Importer le fichier client OAuth téléchargé depuis Google Cloud',
      properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    let c;
    try { const j = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')); c = j.installed || j.web || j; } catch { c = null; }
    if (!c || !c.client_id) throw new Error('Fichier non reconnu : il doit contenir « client_id »');
    store.data.settings.google = { clientId: c.client_id, clientSecret: encrypt(c.client_secret) };
    store.save();
    writePortableConfig();
    return getSettings();
  });

  /* ---- Google account ---- */
  const google = new GoogleAuth((url) => shell.openExternal(url));
  const googleAvatarPath = () => path.join(app.getPath('userData'), 'avatar-google.jpg');

  async function applyGoogleProfile(acc, force) {
    const p = store.data.profile || {};
    const patch = {};
    if (acc.name && (force || !p.name)) patch.name = acc.name.slice(0, 32);
    if (acc.picture && (force || !p.avatar)) {
      try {
        if (await GoogleAuth.downloadPicture(acc.picture, googleAvatarPath())) {
          patch.avatar = googleAvatarPath();
          patch.avatarV = Date.now();
        }
      } catch { /* keep current picture */ }
    }
    return setProfile(patch);
  }

  ipcMain.handle('account:signIn', async () => {
    const cfg = googleConfig();
    if (!cfg) throw new Error('Configure d\'abord l\'ID client Google (section Compte)');
    const { account: acc, idToken } = await google.signIn(cfg);
    store.data.account = acc;
    store.save();
    challenges.schedule();
    const profile = await applyGoogleProfile(acc, false);
    if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
    let onlineError = null;
    if (online.configured) {
      try {
        if (!idToken) throw new Error('Google n\'a pas renvoyé de jeton d\'identité');
        await online.signInWithGoogle(idToken);
      } catch (e) { onlineError = e.message; }
    }
    return { settings: getSettings(), profile, onlineError };
  });

  /* ---- Friends ---- */
  ipcMain.handle('friends:get', () => online.snapshot);
  ipcMain.handle('friends:refresh', async () => { await online.poll(); return online.snapshot; });
  ipcMain.handle('friends:add', async (_e, code) => { const r = await online.addFriend(code); await online.poll(); return r; });
  ipcMain.handle('friends:accept', (_e, uid) => online.accept(String(uid)));
  ipcMain.handle('friends:decline', (_e, uid) => online.decline(String(uid)));
  ipcMain.handle('friends:remove', (_e, uid) => online.remove(String(uid)));
  ipcMain.handle('friends:copyCode', () => { if (online.code) clipboard.writeText(online.code); return !!online.code; });

  /* ---- Social: invites, duels, coéquipiers, contact, partage, parrainage (src/social.js) ---- */
  ipcMain.handle('social:get', () => social.state());
  ipcMain.handle('social:invite', (_e, fid, gameId) => {
    const g = findGame(gameId);
    if (!g) throw new Error('Jeu introuvable');
    return social.invite(String(fid), { name: g.name });
  });
  ipcMain.handle('social:answerInvite', async (_e, from, accept) => {
    const inv = social.invites.find((i) => i.from === from);
    await social.answerInvite(String(from));
    if (!accept || !inv) return { launched: false };
    // the same game in my library (matched by name, whatever the store)
    const g = library.games().find((x) => gameKey(x.name) === inv.game.key);
    if (!g) return { launched: false, missing: inv.game.name };
    await launchGame(g);
    return { launched: true, name: g.name };
  });
  ipcMain.handle('social:createDuel', (_e, o) => {
    const g = o && o.kind === 'game' ? findGame(o.gameId) : null;
    if (o && o.kind === 'game' && !g) throw new Error('Choisis un jeu');
    return social.createDuel({ fid: String(o.fid || ''), kind: o.kind, game: g ? { name: g.name } : null, stake: o.stake });
  });
  ipcMain.handle('social:answerDuel', (_e, id, accept) => social.answerDuel(String(id), !!accept));
  ipcMain.handle('social:cancelDuel', (_e, id) => social.cancelDuel(String(id)));
  ipcMain.handle('social:refresh', async () => { await Promise.all([social.pollDuels(), social.pollLfg(), social.pollInvites()]).catch(() => {}); return social.state(); });
  ipcMain.handle('social:setLfg', (_e, on, o) => social.setLfg(!!on, o || {}).then(() => social.state()));
  ipcMain.handle('social:askLfg', (_e, uid) => social.askLfg(String(uid)).then(() => social.state()));
  ipcMain.handle('social:feedback', (_e, msg) => social.sendFeedback(msg));
  ipcMain.handle('social:claimReferral', (_e, code) => social.claimReferral(code).then(() => social.state()));
  ipcMain.handle('share:info', () => ({ url: DOWNLOAD_URL, code: online && online.code, signedIn: !!(online && online.session), ...social.state().referral }));
  ipcMain.handle('share:copy', (_e, what) => {
    const code = online && online.code;
    const SHARE = {
      fr: [`Rejoins-moi sur Linkgeek, le launcher qui regroupe tous tes jeux 🎮\nTélécharge-le ici : ${DOWNLOAD_URL}`, `\nPuis entre mon code ami ${code} dans Amis pour qu'on joue ensemble !`],
      en: [`Join me on Linkgeek, the launcher that brings all your games together 🎮\nDownload it here: ${DOWNLOAD_URL}`, `\nThen enter my friend code ${code} in Friends so we can play together!`],
      es: [`Únete a mí en Linkgeek, el launcher que reúne todos tus juegos 🎮\nDescárgalo aquí: ${DOWNLOAD_URL}`, `\nLuego introduce mi código de amigo ${code} en Amigos para jugar juntos.`],
      de: [`Komm zu mir auf Linkgeek, den Launcher, der all deine Spiele vereint 🎮\nHier herunterladen: ${DOWNLOAD_URL}`, `\nGib dann meinen Freundescode ${code} unter Freunde ein, dann spielen wir zusammen!`],
      ru: [`Присоединяйся ко мне в Linkgeek — лаунчере, который собирает все твои игры 🎮\nСкачать: ${DOWNLOAD_URL}`, `\nПотом введи мой код друга ${code} во вкладке «Друзья», и будем играть вместе!`],
    }[uiLang()];
    const text = what === 'message' ? SHARE[0] + (code ? SHARE[1] : '') : DOWNLOAD_URL;
    clipboard.writeText(text);
    return true;
  });
  ipcMain.handle('share:open', () => shell.openExternal(DOWNLOAD_URL));
  /* ---- Messagerie entre amis (src/chat.js) ---- */
  ipcMain.handle('chat:get', () => chat.state());
  ipcMain.handle('chat:open', (_e, fid) => chat.open(String(fid || '')));
  ipcMain.handle('chat:close', () => { chat.close(); });
  ipcMain.handle('chat:send', (_e, fid, text, o) => chat.send(String(fid || ''), String(text || ''), { re: o && o.re ? String(o.re) : null }));
  ipcMain.handle('chat:react', (_e, id, mid, emoji, on) => chat.react(String(id || ''), String(mid || ''), String(emoji || ''), !!on));
  ipcMain.handle('chat:edit', (_e, id, mid, text) => chat.edit(String(id || ''), String(mid || ''), String(text || '')));
  ipcMain.handle('chat:delete', (_e, id, mid) => chat.remove(String(id || ''), String(mid || '')));
  ipcMain.handle('chat:pin', (_e, id, mid, on) => chat.pin(String(id || ''), String(mid || ''), !!on));
  ipcMain.handle('chat:typing', (_e, id) => { chat.typing(String(id || '')); });
  ipcMain.handle('chat:mute', (_e, id, on) => { chat.mute(String(id || ''), !!on); return chat.state(); });
  ipcMain.handle('chat:meet', (_e, uid, name, photo) => { chat.meet(String(uid || ''), String(name || ''), photo ? String(photo) : null); return chat.state(); });
  // Confidentialité, blocage, signalements (src/safety.js)
  ipcMain.handle('safety:get', () => safety.state());
  ipcMain.handle('safety:block', async (_e, uid, name, photo) => { await safety.block(String(uid || ''), String(name || ''), photo ? String(photo) : null); chat.changed(); return safety.state(); });
  ipcMain.handle('safety:unblock', async (_e, uid) => { await safety.unblock(String(uid || '')); chat.changed(); return safety.state(); });
  ipcMain.handle('community:get', () => community.state());
  ipcMain.handle('community:set', (_e, on) => community.set(on === true));
  ipcMain.handle('safety:privacy', (_e, patch) => safety.setPrivacy(patch && typeof patch === 'object' ? patch : {}));
  ipcMain.handle('safety:friend', (_e, uid, patch) => safety.setFriend(String(uid || ''), patch && typeof patch === 'object' ? patch : {}));
  ipcMain.handle('safety:catCreate', (_e, name) => { const id = safety.catCreate(String(name || '')); return { id, state: safety.state() }; });
  ipcMain.handle('safety:catRename', (_e, id, name) => safety.catRename(String(id || ''), String(name || '')));
  ipcMain.handle('safety:catDelete', (_e, id) => safety.catDelete(String(id || '')));
  ipcMain.handle('safety:catToggle', (_e, id) => safety.catToggle(String(id || '')));
  ipcMain.handle('safety:report', (_e, r) => safety.report(r && typeof r === 'object' ? r : {}));
  ipcMain.handle('safety:warnSeen', () => safety.warnSeen());
  ipcMain.handle('admin:reports', () => { requireAdmin(); return safety.listReports(); });
  ipcMain.handle('admin:reportAction', async (_e, id, action) => { requireAdmin(); await safety.reportAction(String(id || ''), String(action || '')); return safety.listReports(); });
  ipcMain.handle('admin:unban', async (_e, uid) => { requireAdmin(); await safety.unban(String(uid || '')); return safety.listReports(); });
  // Fil d'activité des amis (src/feed.js)
  ipcMain.handle('feed:get', (_e, force) => feed.load(!!force));
  ipcMain.handle('feed:react', (_e, uid, id, emoji, on) => feed.react(String(uid || ''), String(id || ''), String(emoji || ''), !!on));
  // Compétitif: the profile stays on this PC (never sent online)
  ipcMain.handle('competitive:get', () => competitive.state(library.games()));
  ipcMain.handle('competitive:set', (_e, patch) => {
    try { competitive.set(patch); } catch (e) { return { error: String((e && e.message) || e) }; }
    return { state: competitive.state(library.games()) };
  });
  ipcMain.handle('competitive:mouse', (_e, patch) => {
    try { competitive.saveMouse(patch); } catch (e) { return { error: String((e && e.message) || e) }; }
    return { state: competitive.state(library.games()) };
  });
  ipcMain.handle('competitive:reaction', async (_e, trials) => {
    try { const result = await competitive.addReaction(trials); return { result, state: competitive.state(library.games()) }; }
    catch (e) { return { error: String((e && e.message) || e) }; }
  });
  ipcMain.handle('competitive:aim', async (_e, op, p) => {
    const a = p && typeof p === 'object' ? p : {};
    try {
      if (op === 'start') return { run: competitive.aimStart(String(a.ex)) };
      if (op === 'finish') { const result = await competitive.aimFinish(String(a.ex), a.raw); return { result, state: competitive.state(library.games()) }; }
      if (op === 'board') return await competitive.aimBoard(String(a.ex), !!a.force);
      return { error: 'Action inconnue' };
    } catch (e) { return { error: String((e && e.message) || e) }; }
  });
  /** Crosshair « Bureau »: show | update | hide | state → { on, id, name, shortcut, shortcutOk } or { error }. */
  ipcMain.handle('competitive:overlay', async (_e, op, p) => {
    try {
      if (!xhOverlay) throw new Error('Pas encore prêt');
      const a = p && typeof p === 'object' ? p : {};
      if (op === 'show') return await xhOverlay.show({ id: a.id ? String(a.id) : null, name: a.name, v: a.v });
      if (op === 'update') return await xhOverlay.update({ id: a.id ? String(a.id) : null, v: a.v });
      if (op === 'hide') return xhOverlay.hide();
      if (op === 'state') return xhOverlay.state();
      throw new Error('Action inconnue');
    } catch (e) { return { error: String((e && e.message) || e) }; }
  });
  ipcMain.handle('competitive:crosshair', (_e, op, p) => {
    try {
      const a = p && typeof p === 'object' ? p : {};
      let id = null;
      if (op === 'save') { id = competitive.crosshairSave(a); if (xhOverlay && a.game === 'desktop') xhOverlay.update({ id, name: a.name, v: a.v, save: true }).catch(() => {}); }
      else if (op === 'duplicate') id = competitive.crosshairDuplicate(String(a.id || ''));
      else if (op === 'delete') { competitive.crosshairDelete(String(a.id || '')); if (xhOverlay) xhOverlay.forget(String(a.id || '')); }
      else if (op === 'favourite') competitive.crosshairFavourite(String(a.id || ''), a.on !== false);
      else if (op === 'rename') competitive.crosshairRename(String(a.id || ''), a.name);
      else if (op === 'tags') competitive.crosshairTags(String(a.id || ''), a.tags);
      else if (op === 'bgAdd') id = competitive.backgroundAdd(a); // a screenshot kept as a background of the preview (this PC only)
      else if (op === 'bgDelete') competitive.backgroundDelete(String(a.id || ''));
      else throw new Error('Action inconnue');
      return { id, state: competitive.state(library.games()) };
    } catch (e) { return { error: String((e && e.message) || e) }; }
  });
  // Optimisation PC: every answer is { state } or { error }; nothing is changed without one of these calls (a click in the page)
  const pcCall = async (fn) => {
    if (process.platform !== 'win32') return { error: 'Disponible sur Windows uniquement' };
    try { const extra = await fn(); return { ...(extra || {}), state: await pcopt.state() }; } catch (e) { return { error: String((e && e.message) || e) }; }
  };
  ipcMain.handle('pc:state', (_e, fresh) => pcCall(async () => { if (fresh) await pcopt.check(); }));
  ipcMain.handle('pc:fix', (_e, id) => pcCall(() => pcopt.fix(String(id || ''))));
  ipcMain.handle('pc:undo', (_e, id) => pcCall(() => pcopt.undo(String(id || ''))));
  ipcMain.handle('pc:open', (_e, key) => { const u = pcopt.link(String(key || '')); if (u) shell.openExternal(u); return !!u; });
  ipcMain.handle('pc:apps', async () => { try { return { apps: await pcopt.candidates() }; } catch { return { apps: [] }; } });
  ipcMain.handle('pc:mode', (_e, patch) => pcCall(async () => { pcopt.setMode(patch && typeof patch === 'object' ? patch : {}); }));
  ipcMain.handle('pc:fixall', () => pcCall(() => pcopt.fixAll())); // only after the player confirmed the exact list (pcopt.plan)
  ipcMain.handle('pc:usage', async (_e, fresh) => { try { return { drives: await pcopt.usage(!!fresh) }; } catch (e) { return { error: String((e && e.message) || e) }; } });
  ipcMain.handle('pc:live', async () => { try { return { live: await pcopt.live() }; } catch { return { live: null }; } });
  ipcMain.handle('pc:hogs', async () => { try { return { apps: await pcopt.hogs() }; } catch { return { apps: [] }; } });
  ipcMain.handle('pc:close', async (_e, p) => { try { await pcopt.closeOne(String(p || '')); return { ok: true }; } catch (e) { return { error: String((e && e.message) || e) }; } });
  /** Crosshair → « Exporter l'image »: the picture drawn by the window (PNG) or by src/crosshair.js (SVG), saved where the player chooses. */
  ipcMain.handle('competitive:export', async (_e, kind, data, name) => {
    try {
      const base = String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 40) || 'viseur';
      let buf;
      if (kind === 'png') {
        const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(data || ''));
        if (!m || m[1].length > 8e6) throw new Error('Image invalide');
        buf = Buffer.from(m[1], 'base64');
      } else if (kind === 'svg') {
        const s = String(data || '');
        // only what src/crosshair.js draws: one <svg> holding <g>, <rect> and <circle>, nothing else
        if (s.length > 300000 || !/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^<>]*>(?:<(?:g|rect|circle)\b[^<>]*>|<\/g>)*<\/svg>$/.test(s)) throw new Error('Image invalide');
        buf = Buffer.from('<?xml version="1.0" encoding="UTF-8"?>\n' + s + '\n', 'utf8');
      } else throw new Error('Format inconnu');
      const r = await dialog.showSaveDialog(win, {
        title: 'Enregistrer le viseur',
        defaultPath: path.join(app.getPath('pictures'), 'Linkgeek-viseur-' + base + '.' + kind),
        filters: [kind === 'png' ? { name: 'Image PNG', extensions: ['png'] } : { name: 'Image SVG', extensions: ['svg'] }],
      });
      if (r.canceled || !r.filePath) return { canceled: true };
      fs.writeFileSync(r.filePath, buf);
      return { path: r.filePath };
    } catch (e) { return { error: String((e && e.message) || e) }; }
  });
  // Crosshair gallery (online): every answer is the gallery as the page shows it, or { error }
  ipcMain.handle('competitive:gallery', async (_e, op, p) => {
    try {
      const a = p && typeof p === 'object' ? p : {};
      if (op === 'list') return await gallery.list(!!a.force);
      if (op === 'publish') await gallery.publish(a);
      else if (op === 'remove') await gallery.remove(String(a.id || ''));
      else if (op === 'like') await gallery.like(String(a.id || ''), a.on !== false);
      else if (op === 'use') await gallery.use(String(a.id || ''));
      else throw new Error('Action inconnue');
      return gallery.view();
    } catch (e) { return { error: String((e && e.message) || e), ...(gallery.cache ? { state: gallery.view() } : {}) }; }
  });
  ipcMain.handle('competitive:board', (_e, force) => competitive.reactionBoard(!!force).catch(() => ({ online: false, rows: [] })));
  // the screen Linkgeek is on: its current refresh rate (Electron) and the highest rate the graphics card
  // reports for it (Windows, read-only WMI query; null when Windows does not answer)
  let maxHzCache = null;
  ipcMain.handle('competitive:display', async () => {
    const { screen } = require('electron');
    let current = null;
    try { const d = win && !win.isDestroyed() ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay(); current = Math.round(d.displayFrequency) || null; } catch {}
    if (maxHzCache === null && process.platform === 'win32') {
      maxHzCache = await new Promise((resolve) => {
        require('child_process').execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
          '(Get-CimInstance Win32_VideoController | Measure-Object -Property MaxRefreshRate -Maximum).Maximum'],
          { timeout: 8000, windowsHide: true }, (err, out) => { const n = Math.round(Number(String(out || '').trim())); resolve(!err && n >= 24 && n <= 1000 ? n : 0); });
      });
    }
    return { current, max: maxHzCache || null };
  });
  // group conversations
  const gidArg = (id) => { const s = String(id || ''); return s.startsWith('g:') ? s.slice(2) : s; };
  const uidList = (l) => (Array.isArray(l) ? l.slice(0, 20).map((u) => String(u || '')).filter(Boolean) : []);
  ipcMain.handle('chat:groupCreate', (_e, name, uids) => chat.createGroup(String(name || ''), uidList(uids)));
  ipcMain.handle('chat:groupAdd', (_e, id, uids) => chat.addToGroup(gidArg(id), uidList(uids)));
  ipcMain.handle('chat:groupRename', (_e, id, name) => chat.renameGroup(gidArg(id), String(name || '')));
  ipcMain.handle('chat:groupRemove', (_e, id, uid) => chat.removeFromGroup(gidArg(id), String(uid || '')));
  ipcMain.handle('chat:groupLeave', (_e, id) => chat.leaveGroup(gidArg(id)));
  ipcMain.handle('admin:feedback', () => { requireAdmin(); return social.listFeedback(); });
  ipcMain.handle('admin:feedbackDelete', (_e, id) => { requireAdmin(); return social.deleteFeedback(String(id)); });

  ipcMain.handle('account:cancel', () => { google.cancel(); return true; });

  ipcMain.handle('account:useGoogleProfile', async () => {
    if (!store.data.account) throw new Error('Aucun compte Google relié');
    return applyGoogleProfile(store.data.account, true);
  });

  ipcMain.handle('account:signOut', async () => {
    await online.signOut();
    store.data.account = null;
    store.save();
    return getSettings();
  });

  ipcMain.handle('profile:resetAvatar', () => {
    const old = store.data.profile && store.data.profile.avatar;
    if (old && fs.existsSync(old)) { try { fs.unlinkSync(old); } catch { /* ignore */ } }
    return setProfile({ avatar: undefined, avatarShare: undefined }); // friends see the Google picture again
  });

  ipcMain.handle('game:launch', async (_e, id) => {
    const g = findGame(id);
    if (!g) throw new Error('Jeu introuvable');
    await launchGame(g);
    challenges.note('launch', { id: g.id });
    setTimeout(() => tracker.tick(), 8000);
    return true;
  });

  ipcMain.handle('game:toggleFavorite', (_e, id) => { const r = store.toggle('favorites', id); achievements.schedule(); challenges.schedule(); return r; });
  ipcMain.handle('achievements:get', () => achievements.list());
  ipcMain.handle('challenges:get', () => challenges.list());
  // Link Pass
  const passOut = (res) => ({ res, pass: seasonPass.info(), coins: shop.data.coins, linkCoins: shop.data.linkCoins });
  ipcMain.handle('pass:get', () => seasonPass.info());
  ipcMain.handle('pass:claim', (_e, tier, paid) => passOut(seasonPass.claim(tier, paid)));
  ipcMain.handle('pass:buy', () => passOut(seasonPass.buy()));
  ipcMain.handle('pass:claimAll', () => passOut(seasonPass.claimAll()));
  ipcMain.handle('game:toggleHidden', (_e, id) => store.toggle('hidden', id));

  ipcMain.handle('game:openFolder', (_e, id) => {
    const g = findGame(id);
    if (g && g.installDir) shell.openPath(g.installDir);
  });

  /**
   * Opens the uninstaller of a game, from the right place:
   * Steam → its own uninstall dialog; Epic → its library; Xbox / Microsoft Store / games added by
   * hand → Windows "Installed apps"; Battle.net, Ubisoft, EA, GOG → their uninstaller (registry).
   * Returns { how } so the window can say what happens next.
   */
  ipcMain.handle('game:uninstall', async (_e, id) => {
    const g = findGame(id);
    if (!g) throw new Error('Jeu introuvable');
    if (g.source === 'steam') { await shell.openExternal(`steam://uninstall/${g.id.split(':')[1]}`); return { how: 'steam' }; }
    if (g.source === 'epic') { await shell.openExternal('com.epicgames.launcher://library'); return { how: 'epic' }; }
    if (g.uninstall && typeof g.uninstall === 'string') {
      // the uninstaller registered by the game itself (it asks for confirmation on its own)
      spawn(g.uninstall, { shell: true, detached: true, stdio: 'ignore', windowsHide: false }).unref();
      return { how: 'program' };
    }
    await shell.openExternal('ms-settings:appsfeatures');
    return { how: 'windows' };
  });

  ipcMain.handle('game:openStore', (_e, id) => {
    const g = findGame(id);
    if (g && g.storeUrl) shell.openExternal(g.storeUrl);
  });

  ipcMain.handle('game:rename', (_e, id, name) => {
    store.data.overrides[id] = { ...(store.data.overrides[id] || {}), name: String(name || '').trim() || undefined };
    store.save();
    return true;
  });

  ipcMain.handle('game:setCover', async (_e, id) => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Choisir une jaquette',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
    });
    if (r.canceled || !r.filePaths[0]) return false;
    store.data.overrides[id] = { ...(store.data.overrides[id] || {}), cover: 'nexus-img://local/?p=' + encodeURIComponent(r.filePaths[0]) };
    store.save();
    return true;
  });

  /**
   * Every official artwork of a game, to pick its cover: the launcher's own images, then the Steam ones
   * (the game's own Steam page, or the one found by name for the other launchers): covers, wide capsules,
   * hero, store background and screenshots. Only the images that really exist are returned.
   */
  const artCache = new Map(); // appid -> { at, items }
  ipcMain.handle('game:artworks', async (_e, id) => {
    const g = library.games().find((x) => x.id === id);
    if (!g) throw new Error('Jeu introuvable');
    const items = [];
    const seen = new Set();
    const add = (url, kind, label) => {
      if (typeof url !== 'string' || !/^https:\/\//.test(url) || url.length > 600) return;
      const key = url.split('?')[0].replace(/_2x(\.\w+)$/, '$1');
      if (seen.has(key)) return;
      seen.add(key); items.push({ url, kind, label });
    };
    const ov = store.data.overrides[id] || {};
    const base = library.games().find((x) => x.id === id) || {};
    for (const [k, kind, label] of [['cover', 'tall', 'Jaquette'], ['header', 'wide', 'Bannière'], ['hero', 'wide', 'Grande image']]) {
      const u = base[k];
      if (u && u !== ov.cover) add(u, kind, label);
    }
    const appid = g.source === 'steam' ? g.id.split(':')[1] : covers && covers.cache[id] && covers.cache[id].appid;
    if (appid && /^\d+$/.test(String(appid))) {
      let hit = artCache.get(String(appid));
      if (!hit || Date.now() - hit.at > 6 * 3600000) {
        const CDN = `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${appid}`;
        const list = [
          [`${CDN}/library_600x900_2x.jpg`, 'tall', 'Jaquette Steam (HD)'], [`${CDN}/library_600x900.jpg`, 'tall', 'Jaquette Steam'],
          [`${CDN}/header.jpg`, 'wide', 'En-tête Steam'], [`${CDN}/capsule_616x353.jpg`, 'wide', 'Vignette Steam'], [`${CDN}/library_hero.jpg`, 'wide', 'Grande image Steam'],
        ];
        try {
          const r = await fetch(`https://store.steampowered.com/api/appdetails?appids=${appid}&l=french`, { signal: AbortSignal.timeout(8000) });
          const j = r.ok ? await r.json() : null;
          const d = j && j[appid] && j[appid].success && j[appid].data;
          if (d) {
            if (d.capsule_imagev5) list.push([d.capsule_imagev5, 'wide', 'Capsule']);
            if (d.background_raw) list.push([d.background_raw, 'wide', 'Fond de la page Steam']);
            for (const s of (d.screenshots || []).slice(0, 12)) list.push([s.path_full, 'wide', 'Capture d\'écran']);
          }
        } catch { /* offline: CDN images only */ }
        // keep only the images that exist (some games have no tall cover, for instance)
        const ok = await Promise.all(list.map(async ([u]) => {
          try { const r = await fetch(u, { method: 'HEAD', signal: AbortSignal.timeout(6000) }); return r.ok; } catch { return false; }
        }));
        hit = { at: Date.now(), items: list.filter((_, i) => ok[i]) };
        artCache.set(String(appid), hit);
      }
      for (const [u, kind, label] of hit.items) add(u, kind, label);
    }
    // the Microsoft Store images (games that are not on Steam, or a second choice), found by name
    try { for (const [u, kind, label] of await covers.msArtworks(g)) add(u, kind, label); } catch { /* offline */ }
    return { items, current: ov.cover || null };
  });
  /** Picks one of those artworks as the cover (null = back to the original cover). */
  ipcMain.handle('game:setCoverUrl', (_e, id, url) => {
    if (!library.games().some((x) => x.id === id)) throw new Error('Jeu introuvable');
    const ov = { ...(store.data.overrides[id] || {}) };
    if (url == null) delete ov.cover;
    else if (typeof url === 'string' && /^https:\/\//.test(url) && url.length <= 600) ov.cover = url;
    else throw new Error('Image invalide');
    store.data.overrides[id] = ov;
    store.save();
    send('library:changed');
    return true;
  });

  ipcMain.handle('game:addManual', async () => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Ajouter un jeu',
      properties: ['openFile'],
      filters: [{ name: 'Exécutables', extensions: ['exe', 'lnk', 'bat'] }],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    let exePath = r.filePaths[0];
    if (exePath.toLowerCase().endsWith('.lnk')) {
      try { exePath = shell.readShortcutLink(exePath).target || exePath; } catch { /* keep */ }
    }
    const name = path.basename(exePath).replace(/\.(exe|bat|lnk)$/i, '');
    const id = 'manual:' + crypto.createHash('md5').update(exePath.toLowerCase()).digest('hex').slice(0, 12);
    if (!store.data.manual.find((m) => m.id === id)) {
      store.data.manual.push({ id, name, exePath, installDir: path.dirname(exePath) });
      store.save();
    }
    await library.scan();
    library.computeSizes(() => send('library:changed'));
    return id;
  });

  ipcMain.handle('game:removeManual', async (_e, id) => {
    store.data.manual = store.data.manual.filter((m) => m.id !== id);
    store.save();
    await library.scan();
    return true;
  });

  ipcMain.handle('stats:get', async () => {
    const games = library.games();
    const moments = momentsView(games);
    return { sessions: store.data.sessions, disks: await diskInfo(games), records: getRecords(), playerType: playerTypeInfo(), insights: insightsInfo(games), moments, recaps: recapsInfo(games, moments), shared: sharedPlay(), community: await communityView(games) };
  });
  /** Linkgeek Wrapped: save the shareable picture (PNG drawn by the window). */
  ipcMain.handle('stats:saveImage', async (_e, dataUrl, name) => {
    const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
    if (!m) throw new Error('Image invalide');
    const r = await dialog.showSaveDialog(win, {
      title: 'Enregistrer mon récap Linkgeek',
      defaultPath: path.join(app.getPath('pictures'), String(name || 'Linkgeek-recap').replace(/[^\w.-]+/g, '-') + '.png'),
      filters: [{ name: 'Image PNG', extensions: ['png'] }],
    });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, Buffer.from(m[1], 'base64'));
    return r.filePath;
  });
  ipcMain.handle('stats:copyImage', (_e, dataUrl) => {
    const img = nativeImage.createFromDataURL(String(dataUrl || ''));
    if (img.isEmpty()) throw new Error('Image invalide');
    clipboard.writeImage(img);
    return true;
  });
}

/**
 * The app used to be called "Nexus Launcher": move its data (playtime, profile,
 * settings, avatar) to the new Linkgeek folder on first launch.
 */
function migrateLegacyData() {
  const oldDir = path.join(app.getPath('appData'), 'Nexus Launcher');
  const newDir = app.getPath('userData');
  const oldFile = path.join(oldDir, 'library.json');
  const newFile = path.join(newDir, 'library.json');
  try {
    // copies are there: library.json was lost, not "never created"; src/store.js brings the last copy back
    if (fs.existsSync(oldFile) && !fs.existsSync(newFile) && !Store.hasCopies(newDir)) {
      fs.mkdirSync(newDir, { recursive: true });
      for (const f of fs.readdirSync(oldDir)) {
        if (f === 'library.json' || f === 'google-oauth.json' || /^avatar/i.test(f)) {
          fs.copyFileSync(path.join(oldDir, f), path.join(newDir, f));
        }
      }
      const data = JSON.parse(fs.readFileSync(newFile, 'utf8'));
      if (data.profile && typeof data.profile.avatar === 'string' && data.profile.avatar.startsWith(oldDir)) {
        data.profile.avatar = path.join(newDir, data.profile.avatar.slice(oldDir.length));
      }
      fs.writeFileSync(newFile, JSON.stringify(data));
    }
  } catch (e) { console.error('migration failed', e); }

  // Old "start with Windows" shortcut → recreate it under the new name
  const oldLnk = path.join(path.dirname(startupLink()), 'Nexus Launcher.lnk');
  if (fs.existsSync(oldLnk)) {
    try { fs.unlinkSync(oldLnk); setStartup(true); } catch { /* ignore */ }
  }
}

/** Closes Linkgeek as « Quitter » does, then opens it again. A downloaded update waits for the next closing. */
async function restartApp() {
  quitting = true;
  if (notifier) notifier.destroy();
  if (xhOverlay) xhOverlay.destroy();
  if (tracker) tracker.stop();
  discord.disconnect();
  if (online && online.session && !offlineSent) { offlineSent = true; await online.goOffline().catch(() => {}); }
  app.relaunch({ args: process.argv.slice(1).filter((a) => a !== '--hidden') }); // --hidden: started with Windows, without a window
  app.exit(0);
}

app.on('second-instance', () => {
  if (win) { win.show(); if (win.isMinimized()) win.restore(); win.focus(); }
});

app.whenReady().then(async () => {
  if (!firstInstance) return; // Linkgeek is already open: two of them must not write library.json
  protocol.handle('nexus-img', (req) => {
    const p = new URL(req.url).searchParams.get('p');
    if (!p || !IMG_EXT.test(p)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(p).toString());
  });

  migrateLegacyData();
  store = new Store(app.getPath('userData'));
  store.onFail = (e) => send('data:saveFailed', { full: e.code === 'ENOSPC' });
  // first launch: the interface takes the language of Windows (never changed after that)
  if (!LANGS.includes(store.data.settings.language)) { store.data.settings.language = detectLanguage(); store.save(); }
  library = new Library(store, async (exe) => (await app.getFileIcon(exe, { size: 'large' })).toDataURL());
  covers = new Covers(store);
  library.covers = covers;
  tracker = new Tracker(store, () => library.games(), (running) => {
    send('games:running', running);
    send('library:changed');
    updateGameMode(running);
    pcModeTick(running);
    feedRecord();
    lookTogether();
    if (online) online.heartbeat().catch(() => {}); // friends see the new game right away
    updateDiscord();
  });
  online = new Online({
    getConfig: firebaseConfig,
    loadRefreshToken: () => decrypt(store.data.onlineSession),
    saveRefreshToken: (t) => { store.data.onlineSession = t ? encrypt(t) : undefined; store.save(); },
    getActivity: currentActivity,
    getIdentity: () => {
      const p = getProfile();
      const acc = store.data.account;
      return { name: p.name, photo: (acc && acc.picture) || null, level: p.level ? p.level.level : 1, admin: p.admin, frame: p.frame, title: p.title ? p.title.key : null };
    },
    getCard,
    getAvatar: () => {
      const p = store.data.profile || {};
      return p.avatar && p.avatarShare && p.avatarShare.data ? { v: p.avatarShare.v, data: p.avatarShare.data } : null;
    },
    getBanner: () => {
      const p = store.data.profile || {};
      return p.banner && p.banner.data ? { v: p.banner.v, data: p.banner.data } : null;
    },
    loadBannerCache: () => store.data.friendBanners || {},
    saveBannerCache: (c) => { store.data.friendBanners = c; store.save(); },
    loadAvatarCache: () => store.data.friendAvatars || {},
    saveAvatarCache: (c) => { store.data.friendAvatars = c; store.save(); },
    getWeekly:() => ({ ...weekInfo(), enabled: store.data.settings.weeklyBoard !== false, country: systemRegion() }),
    onWeeklyPublished: (w) => {
      const l = store.data.weeklyWeeks || (store.data.weeklyWeeks = []);
      if (!l.includes(w)) { l.push(w); if (l.length > 60) l.shift(); store.save(); }
    },
    getWeeklyWeeks: () => store.data.weeklyWeeks || [],
    onMembership: (m) => {
      const cur = store.data.membership || {};
      if (cur.member === m.member && cur.joinedAt === m.joinedAt) return;
      store.data.membership = m;
      store.save();
      send('library:changed');
    },
    onSentRequest: (fid) => {
      const l = store.data.sentRequests || (store.data.sentRequests = []);
      if (!l.includes(fid)) { l.push(String(fid)); if (l.length > 200) l.shift(); store.save(); }
    },
    getSentRequests: () => store.data.sentRequests || [],
    onRanks: (remote) => {
      if (!remote) return; // no shared table yet: keep the local one
      let ranks;
      try { ranks = sanitizeRanks(Object.values(remote)); } catch { return; }
      if (JSON.stringify(ranks) === JSON.stringify(store.data.ranksConfig || RANKS)) return;
      store.data.ranksConfig = ranks;
      store.save();
      send('library:changed');
    },
    onGrant: (g) => {
      const by = String(g.by || 'l\'administrateur').slice(0, 40);
      const why = g.note ? `${String(g.note).slice(0, 80)} — de ${by}` : `Cadeau de ${by}`;
      if (Number.isFinite(g.xp) || Number.isFinite(g.level)) {
        challenges.grant({
          xp: Number.isFinite(g.xp) ? g.xp : undefined,
          level: Number.isFinite(g.level) ? g.level : undefined,
          title: g.note ? why : (Number.isFinite(g.level) ? `Niveau ${g.level} attribué par ${by}` : why),
        });
      }
      if (Number.isFinite(g.coins) && g.coins !== 0) {
        const n = Math.max(-1000000, Math.min(1000000, Math.trunc(g.coins)));
        shop.add(n, why);
        send('shop:coins', { n, why });
      }
      if (typeof g.ach === 'string' && g.ach) { try { grantAchOrTitle(g.ach, Number(g.tier)); } catch { /* unknown trophy */ } }
      if (Number.isFinite(g.linkCoins) && g.linkCoins !== 0) {
        const n = shop.addLink(Math.max(-1000000, Math.min(1000000, Math.trunc(g.linkCoins))), why);
        if (n) send('shop:linkCoins', { n, why });
      }
      if (typeof g.item === 'string' && g.item) {
        try {
          const r = applyItemGrant(g.item, g.itemRemove === true);
          send('shop:item', { name: r.item.name, kind: r.item.kind, remove: g.itemRemove === true, by, themeReset: r.themeReset });
        } catch { /* unknown item (older Linkgeek) */ }
      }
      online.updateIdentity();
    },
    onUpdate: (snap) => {
      send('friends:changed', snap);
      if (chat) { clearTimeout(chatFriendsT); chatFriendsT = setTimeout(() => chat.changed(), 300); } // names / statuses in the Messages list
      if (snap.status === 'online') {
        notifyFriendGames(snap);
        notifyFriendLives(snap);
        feedLive();
        syncMyTwitch(snap);
        syncMyLinks(snap);
        lookTogether();
        const myGame = currentActivity().game;
        achievements.notePlayedWith(myGame, snap.friends);
        achievements.schedule();
        titles.schedule(); // « Boute-en-train » (10 amis)
        challenges.notePlayedWith(myGame, snap.friends);
        challenges.schedule();
      }
    },
  });
  // Invites, duels de la semaine, « Recherche un coéquipier », Contact, parrainage (src/social.js)
  social = new Social({
    online, store,
    weekInfo: () => weekInfo(),
    score: duelScore,
    version: () => app.getVersion(),
    coins: () => shop.data.coins,
    addCoins: (n, why) => { shop.add(n, why); send('shop:coins', { n, why }); },
    addPacks: () => {}, // no more boosters (the collectible cards were removed)
    onEvent: socialEvent,
    onChange: (st) => send('social:changed', st),
  });
  // Messagerie entre amis (src/chat.js)
  chat = new Chat({
    online, store,
    onEvent: chatEvent,
    onChange: (st) => send('chat:changed', st),
    onLive: (st) => send('chat:live', st), // « écrit… », « vu », épinglés of the open conversation
    getBlocked: () => (safety ? safety.blockedSet() : new Set()),
  });
  safety = new Safety({ online, store, onChange: (st) => send('safety:changed', st) });
  competitive = new Competitive({
    store, online, isBlocked: (uid) => safety.isBlocked(uid), dir: app.getPath('userData'),
    // aim challenges: one note per exercise, one when the daily warm-up is complete (XP only comes from the challenges)
    onRun: (r) => { if (!challenges) return; challenges.note('aim', { ex: r.ex }); if (r.warmed) challenges.note('warm'); },
  });
  pcopt = new PcOpt({
    store, sys: pcsys, selfPath: process.execPath,
    games: () => library.games().filter((g) => g.installDir).map((g) => ({ name: g.name, dir: g.installDir, bytes: g.sizeBytes || 0 })),
    competitiveIds: () => competitive.state(library.games()).games.map((g) => g.gameId).filter(Boolean),
  });
  gallery = new Gallery({ online, isBlocked: (uid) => safety.isBlocked(uid), isAdmin: () => isAdmin() });
  xhOverlay = new XhOverlay({ electron: require('electron'), file: path.join(app.getPath('userData'), 'xhoverlay.json'), onChange: (s) => send('competitive:overlay', s) });
  xhOverlay.registerShortcut(); // Ctrl + Maj + X: shows or hides the « Bureau » crosshair, even in a game
  feed = new Feed({ online, store, shares: (t) => safety.shares(t), isBlocked: (uid) => safety.isBlocked(uid) });
  online.isBlocked = (uid) => safety.isBlocked(uid);
  together = new Together.Watch(store);
  community = new Community.Community({ online, store });
  setInterval(lookTogether, 20 * 1000);
  online.beforeDelete = async () => { await chat.deleteMine(); await gallery.deleteMine(); };
  online.getLateDeletePaths = () => gallery.lateDeletePaths();
  online.onStarted = () => {
    social.start(); chat.start();
    safety.start().catch(() => {});
    community.start().catch(() => {});
    setTimeout(() => feed.cleanup().catch(() => {}), 90 * 1000);
  };
  online.onStopped = () => { social.stop(); chat.stop(); safety.stop(); feed.stop(); community.stop(); };
  online.getExtraDeletePaths = () => [...social.deletePaths(), ...chat.deletePaths(), ...safety.deletePaths(), ...community.deletePaths(), ...feed.deletePaths(), ...competitive.deletePaths()];
  achievements = new Achievements(store, () => library.games(), () => online && online.snapshot, announceAchievements);
  achievements.getName = () => (library.profile && library.profile.name) || ''; // Steam name when no Linkgeek pseudo
  // since this version, days and weeks change at 1:00 (Paris time): remember when, so older data keeps its own days
  if (!store.data.lgTimeSince) { store.data.lgTimeSince = Date.now(); store.save(); }
  challenges = new Challenges({
    store,
    getGames: () => library.games(),
    getRunning: () => tracker.running,
    getFriends: () => online && online.snapshot,
    getAim: () => !!competitive && competitive.aimEligible(library.games()),
    getRanks: () => store.data.ranksConfig || RANKS,
    onComplete: announceChallenges,
  });
  genres = new Genres(store);
  library.genres = genres;
  news = new News(store);
  library.news = news;
  fortnite = new FortniteTracker({ store, getConfig: firebaseConfig, getToken: () => (online ? online.token() : Promise.reject(new Error('offline'))) });
  twitchLink = new TwitchLink({ getConfig: firebaseConfig, getToken: () => (online && online.session ? online.token() : Promise.reject(new Error('offline'))) });
  accountLinks = new AccountLinks({ getConfig: firebaseConfig, getToken: () => (online && online.session ? online.token() : Promise.reject(new Error('offline'))) });
  reco = new Recommender(store, () => library.games(), (id) => (genres.cache[id] || {}).tags, () => library.ownedSteam || new Set());
  titles = new Titles(store, titleContext, announceTitles);
  shop = new Shop(store);
  // the collectible cards were removed (2.1): their saved data goes too
  if (store.data.cards) { delete store.data.cards; store.save(); }
  // the « Valeur de ta bibliothèque » panel was removed (Statistiques redesign): its Steam price cache goes too
  if (store.data.libPrices) { delete store.data.libPrices; store.save(); }
  shop.init(challenges.levelInfo().level); // tokens for the levels reached before the Boutique existed
  seasonPass = new SeasonPass({
    store,
    payCoins: (n, why) => shop.add(n, why),
    payXp: (items) => challenges.grantItems(items, 'pass'), // kind 'pass': no Geek Coins, no pass XP
    spendLinkCoins: (n, why) => shop.spendLink(n, why),
    onSeasonEnd: announceSeasonEnd,
  });
  setTimeout(() => { try { seasonPass.tick(); } catch (e) { console.error(e); } schedulePassCheck(); }, 6000); // a season ended while Linkgeek was closed
  setTimeout(payWheelXp, 8000); // wheel XP not added because Linkgeek closed during the spin
  // the Christmas theme and the items sold before 2.1 were removed for everyone (admin included): taken out of the collection
  const gone = new Set(['noel', ...LEGACY_IDS]);
  if (shop.data.owned.some((id) => gone.has(id)) || shop.data.frames.some((id) => gone.has(id))) {
    shop.data.owned = shop.data.owned.filter((id) => !gone.has(id));
    shop.data.frames = shop.data.frames.filter((id) => !gone.has(id));
    store.save();
  }
  // an old frame was chosen: back to "auto" (rank frame); online.publishFrame sends it at the next connection, so friends stop seeing the old one
  if (store.data.profile && gone.has(store.data.profile.frame)) { delete store.data.profile.frame; store.save(); }
  // a bought theme that is no longer owned (edited file): back to the default
  const th = store.data.settings.theme;
  if (th && !FREE_THEMES.includes(th) && !shop.owns(th)) store.data.settings.theme = 'classic';

  registerIpc();
  createWindow();
  createTray();
  setTimeout(updateShortcutIcons, 4000); // after an update the installer rewrites them with the default icon

  updater = setupUpdater({
    send,
    notify: (version) => notify('update', {
      kicker: L('Mise à jour du launcher', 'Launcher update'), title: L(`Linkgeek ${version} est prêt`, `Linkgeek ${version} is ready`),
      body: L('Elle sera installée à la prochaine fermeture de Linkgeek.', 'It will be installed the next time Linkgeek closes.'), icon: '⬇️', accent: '34,211,238',
    }),
    beforeInstall: async () => {
      quitting = true;
      if (tracker) tracker.stop();
      if (store) store.flush();
      if (online && online.session && !offlineSent) { offlineSent = true; await online.goOffline(); }
    },
  });
  // Paramètres → Notifications → « Tester »: shows one on top of everything, even with Linkgeek in front
  ipcMain.handle('notify:test', () => {
    if (!notifier) notifier = new Notifier();
    notifier.show({ type: 'trophy', kicker: L('Trophée Or débloqué', 'Gold trophy unlocked'), title: L('Exemple de notification', 'Sample notification'), body: L('Elle s\'affiche ici, même par-dessus tes jeux.', 'It shows up here, even on top of your games.'), icon: '🏆', accent: TIER_ACCENT.gold, lang: uiLang() });
    return true;
  });
  ipcMain.handle('update:install', () => updater.install());
  ipcMain.handle('update:status', () => ({ version: app.getVersion(), ready: updater.ready || null, ...updater.status() }));
  ipcMain.handle('update:check', () => updater.check({ manual: true }));

  await library.scan();
  achievements.ready = true;
  challenges.ready = true;
  titles.ready = true;
  // wheel ready / boosters to open: once a day (at start, then right after midnight)
  setTimeout(checkDailyNotifs, 12000);
  setInterval(checkDailyNotifs, 60000);
  setTimeout(checkMonthRecap, 15000);
  setInterval(checkMonthRecap, 60000);
  challenges.startClock();
  setInterval(() => { if (tracker.running.size) scheduleMoments(); }, 60000); // a milestone passed during a game
  send('library:changed');
  tracker.start();
  updateDiscord();
  library.computeSizes(() => send('library:changed'));
  // artwork first (it finds the Steam page of non-Steam games), then genres of the games played
  covers.fill(library.games(), () => send('library:changed'))
    .finally(() => covers.fillDescriptions(library.games(), () => send('library:changed')))
    .finally(() => genres.fill(library.games().filter((g) => g.playtimeSec > 0), () => send('library:changed'))
      // recommendations need the tags of my games: computed once they are known (cached 12 h)
      .finally(() => { if (!reco.cached()) reco.compute().then((r) => { if (r) send('reco:changed'); }).catch(() => {}); }));
  // Steam news of my games, refreshed every 3 hours (most played first)
  const refreshNews = () => news.fill(library.games().filter((g) => g.source === 'steam' && !g.hidden).sort((a, b) => b.playtimeSec - a.playtimeSec), () => send('library:changed'));
  setTimeout(refreshNews, 5000);
  setInterval(refreshNews, 3 * 3600 * 1000 + 60000);
  online.resume();
  // keep the public card (hours this week, achievements…) fresh for friends
  setInterval(() => { if (online.session) online.publishCard().catch(() => {}); }, 5 * 60 * 1000);
});

app.on('before-quit', (e) => {
  quitting = true;
  if (notifier) notifier.destroy();
  if (xhOverlay) xhOverlay.destroy();
  if (updater) updater.installOnQuit(); // a downloaded update is installed when Linkgeek closes
  if (tracker) tracker.stop();
  if (store) store.flush();
  discord.disconnect();
  // Tell friends we went offline before exiting (max ~2.5 s)
  if (online && online.session && !offlineSent) {
    e.preventDefault();
    offlineSent = true;
    online.goOffline().finally(() => app.quit());
  }
});

app.on('window-all-closed', () => { /* keep tray alive */ });
