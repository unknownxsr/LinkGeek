/* Linkgeek — renderer */
const api = window.nexus;

const state = {
  cmpFriends: (() => { try { return localStorage.getItem('linkgeek-cmp-friends') === '1'; } catch { return false; } })(),
  games: [],
  profile: null,
  running: new Set(),
  view: 'home',
  gameId: null,
  prevView: 'library',
  q: '',
  source: 'all',
  sort: 'recent',
  collection: null,
  news: {},          // gameId -> { steam, items }
  newsOpen: null,    // id of the announcement shown in full
  recentNews: null,
  collections: {},
  friendProfile: null,
  statsPeriod: (() => { try { return localStorage.getItem('lg-stats-period') || 'all'; } catch { return 'all'; } })(),
  profileTab: (() => { try { return localStorage.getItem('lg-profile-tab') || 'overview'; } catch { return 'overview'; } })(),
  statsCat: (() => {
    try {
      const v = localStorage.getItem('lg-stats-cat'); if (v) return v;
      return { activity: 'time', records: 'moments', hours: 'habits', top: 'games', platforms: 'games', games: 'games', aim: 'aim' }[localStorage.getItem('lg-stats-tab')] || 'overview';
    } catch { return 'overview'; }
  })(),
  friendsTab: 'list',
  board: 'week',
  showHidden: false,
  tableSort: { key: 'playtimeSec', dir: -1 },
  settings: null,
  settingsTab: 'appearance',
  friends: { status: 'disconnected', friends: [], requests: [], code: null },
  friendQuery: '',
  ach: null,
  achFilter: 'all',
  chal: null,
  signingIn: false,
  stats: null,
  loaded: false,
};

const SOURCES = {
  steam: { label: 'Steam', color: '#5fb4ec' },
  epic: { label: 'Epic Games', color: '#d7dbe3' },
  xbox: { label: 'Xbox / Game Pass', color: '#3ddc84' },
  msstore: { label: 'Microsoft Store', color: '#00a4ef' },
  battlenet: { label: 'Battle.net', color: '#148eff' },
  ubisoft: { label: 'Ubisoft Connect', color: '#a9b4ff' },
  ea: { label: 'EA app', color: '#ff4747' },
  gog: { label: 'GOG', color: '#b16cf0' },
  pc: { label: 'Jeux PC', color: '#2dd4bf' },
  manual: { label: 'Ajoutés', color: '#f5a524' },
};

/* ---------------- Icons ---------------- */
const I = {
  play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  disk: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 14h18"/><path d="M16.5 17h.01"/></svg>',
  calendar: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  pad: '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="6"/><path d="M6 12h4M8 10v4M15 11h.01M18 13h.01"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/></svg>',
  ext: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
  image: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.9 8.3 2 12 2 12s3.5 7 10 7c1.8 0 3.3-.5 4.6-1.2"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  trophy: '<svg viewBox="0 0 24 24"><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4v2a3 3 0 0 0 4 3M16 6h4v2a3 3 0 0 1-4 3M12 13v4M8 20h8M9 17h6"/></svg>',
  layers: '<svg viewBox="0 0 24 24"><path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/></svg>',
  bolt: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
};

/* ---------------- Formatting ---------------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function fmtTime(sec, empty = 'Jamais joué') {
  if (!sec || sec < 60) return sec > 0 ? '< 1 min' : empty;
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  if (h >= 100) return `${h.toLocaleString('fr-FR')} h`;
  if (h > 0) return m ? `${h} h ${m} min` : `${h} h`;
  return `${m} min`;
}
function fmtHours(sec) {
  const h = sec / 3600;
  return h >= 10 ? `${Math.round(h).toLocaleString('fr-FR')} h` : `${h.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} h`;
}
function fmtSize(b) {
  if (!b) return '—';
  const u = ['o', 'Ko', 'Mo', 'Go', 'To'];
  let i = 0;
  while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
  return `${b.toLocaleString('fr-FR', { maximumFractionDigits: b < 10 ? 1 : 0 })} ${u[i]}`;
}
function fmtAgo(ms) {
  if (!ms) return 'Jamais';
  const d = (Date.now() - ms) / 1000;
  if (d < 60) return "À l'instant";
  if (d < 3600) return `Il y a ${Math.floor(d / 60)} min`;
  if (d < 86400) return `Il y a ${Math.floor(d / 3600)} h`;
  const days = Math.floor(d / 86400);
  if (days === 1) return 'Hier';
  if (days < 30) return `Il y a ${days} jours`;
  if (days < 365) return `Il y a ${Math.floor(days / 30)} mois`;
  return fmtDayNum(ms, true);
}

/* ---------------- Country: date format, currency ---------------- */
/** Locale of the interface language in the player's country, e.g. 'fr-FR', 'en-US', 'es-MX'. */
const userLoc = () => (typeof linkgeekLocale === 'function' ? linkgeekLocale() : 'fr-FR');
/** Short date in numbers, in the country's order: 17/11 in France, 11/17 in the United States. */
function fmtDayNum(ms, year = false) {
  try { return new Date(ms).toLocaleDateString(userLoc(), { day: '2-digit', month: '2-digit', ...(year ? { year: 'numeric' } : {}) }); } catch { return new Date(ms).toLocaleDateString('fr-FR'); }
}
/** Name of a country in the interface language ('FR' → France / Francia / Frankreich…). */
function countryName(cc) {
  const lang = (state.settings && state.settings.language) || 'fr';
  try { return new Intl.DisplayNames([lang], { type: 'region' }).of(cc) || cc; } catch { return cc; }
}
/* ---------------- Images ---------------- */
function hue(str) { let h = 0; for (const c of str) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
function initials(name) { return name.replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?'; }
function placeholder(g, big = false) {
  const h = hue(g.name);
  const style = `background: linear-gradient(145deg, hsl(${h} 55% 32%), hsl(${(h + 50) % 360} 60% 16%)); font-size: ${big ? 28 : 15}px;`;
  if (g.icon) return `<div class="placeholder" style="${style}"><img class="exe-icon" src="${esc(g.icon)}" alt=""></div>`;
  return `<div class="placeholder" style="${style}">${big ? esc(g.name) : esc(initials(g.name))}</div>`;
}
/** The cover, then the artwork found online (covers.js), then the wide header if nothing else loads. */
function coverSources(g) { return [...new Set([g.cover, g.coverAlt, g.header].filter(Boolean))]; }

function coverHtml(g, cls = 'cover') {
  const srcs = coverSources(g);
  const square = g.coverStyle === 'square';
  if (!srcs.length) return `<div class="${cls}">${placeholder(g, cls === 'cover')}</div>`;
  const bg = square && g.coverBg ? `style="background:${esc(g.coverBg)}"` : '';
  const backdrop = square && cls === 'cover' ? `<div class="backdrop" style="background-image:url('${esc(srcs[0])}')"></div>` : '';
  return `<div class="${cls}${square ? ' square' : ''}" ${bg}>${backdrop}<img loading="lazy" src="${esc(srcs[0])}" data-fb='${esc(JSON.stringify(srcs.slice(1)))}' data-gid="${esc(g.id)}" alt=""></div>`;
}
function heroSrc(g) { return g.hero || (g.source === 'steam' ? g.header : null) || g.cover; }

// Fallback chain for broken images
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img instanceof HTMLImageElement && img.classList.contains('hero-logo')) {
    const h = document.createElement('h1'); h.textContent = img.alt; img.replaceWith(h); return;
  }
  if (!(img instanceof HTMLImageElement) || !img.dataset.gid) return;
  let fb = [];
  try { fb = JSON.parse(img.dataset.fb || '[]'); } catch { /* ignore */ }
  if (fb.length) { img.dataset.fb = JSON.stringify(fb.slice(1)); img.src = fb[0]; return; }
  const g = state.games.find((x) => x.id === img.dataset.gid);
  const box = img.parentElement;
  if (g && box) { box.classList.remove('square'); box.innerHTML = placeholder(g, box.classList.contains('cover')); }
}, true);

/* ---------------- Helpers ---------------- */
const $ = (s, el = document) => el.querySelector(s);
const visibleGames = () => state.games.filter((g) => state.showHidden || !g.hidden);
const byId = (id) => state.games.find((g) => g.id === id);

/** keep = also store it in the notification centre (plain confirmations are not kept). */
function toast(msg, err = false, keep = false, cls = '') {
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : '') + (keep ? ' keep' : '') + (cls ? ` ${cls}` : '');
  t.innerHTML = (err ? '⚠️ ' : '') + esc(msg);
  $('#toasts').appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; }, 2800);
  setTimeout(() => t.remove(), 3200);
}

/* ---------------- Notification centre (bell next to the logo) ----------------
 * Every important toast (challenges, levels, tokens, trophies, titles, friends,
 * updates, wheel prizes) is copied here and kept on this PC (last 60). */
const NOTIF_KEY = 'linkgeek-notifs';
const NOTIF_NAV = [['moment-toast', 'stats'], ['recap-toast', 'stats'], ['f-toast', 'friends'], ['coin-toast', 'shop'], ['title-toast', 'shop'], ['lvup', 'challenges'], ['ch', 'challenges'], ['update', 'settings'], ['ach', 'achievements'], ['keep', 'shop']];
const notifs = (() => { try { const l = JSON.parse(localStorage.getItem(NOTIF_KEY) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } })();
const saveNotifs = () => { try { localStorage.setItem(NOTIF_KEY, JSON.stringify(notifs.slice(0, 60))); } catch { /* ignore */ } };

function recordToast(t) {
  const cls = t.className;
  if (!/\b(ach|coin-toast|f-toast|update|keep)\b/.test(cls) || /\berr\b/.test(cls)) return;
  const copy = t.cloneNode(true);
  copy.querySelectorAll('button, script').forEach((b) => b.remove()); // no dead buttons in the list
  const nav = (NOTIF_NAV.find(([c]) => new RegExp(`\\b${c}\\b`).test(cls)) || [])[1] || null;
  notifs.unshift({ at: Date.now(), cls: cls.replace(/\btoast\b/, '').trim(), html: copy.innerHTML, nav, read: false });
  notifs.length = Math.min(notifs.length, 60);
  saveNotifs();
  renderNotifs();
}

function renderNotifs() {
  const unread = notifs.filter((n) => !n.read).length;
  const c = $('#notif-count');
  if (c) { c.textContent = unread > 9 ? '9+' : unread || ''; c.classList.toggle('on', unread > 0); }
  const p = $('#notif-panel');
  if (!p || p.hidden) return;
  p.innerHTML = `<div class="np-head"><b>Notifications</b>${notifs.length ? '<button class="link" data-notif-clear>Tout effacer</button>' : ''}</div>
    <div class="np-list">${notifs.length ? notifs.map((n, i) => `<div class="np-item ${n.read ? '' : 'unread'} ${esc(n.cls)}" ${n.nav ? `data-notif-go="${i}"` : ''}>
        <div class="np-body">${n.html}</div><small class="np-when">${esc(fmtAgo(n.at))}</small></div>`).join('')
      : `<div class="np-empty"><svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg><b>Aucune notification</b><span>Tes défis, niveaux, Geek Coins, succès et l'activité de tes amis apparaîtront ici.</span></div>`}</div>`;
}

function toggleNotifs(open) {
  const p = $('#notif-panel');
  if (!p) return;
  p.hidden = open === undefined ? !p.hidden : !open;
  renderNotifs();
  if (!p.hidden) {
    // opening marks everything as read (the dots stay visible until next opening)
    setTimeout(() => { notifs.forEach((n) => { n.read = true; }); saveNotifs(); const c = $('#notif-count'); if (c) { c.textContent = ''; c.classList.remove('on'); } }, 400);
  }
}

document.addEventListener('click', (e) => {
  if (e.target.closest('#notif-bell')) { toggleNotifs(); return; }
  if (e.target.closest('#dnd-moon')) { toggleDndMoon(); return; }
  if (e.target.closest('[data-series-locked]')) { toast('🔒 La série 2 n\'est pas encore accessible'); return; }
  const item = e.target.closest('[data-notif-go]');
  if (item) { const n = notifs[Number(item.dataset.notifGo)]; toggleNotifs(false); if (n && /moment-toast/.test(n.cls)) state.statsCat = 'moments'; const rk = n && /\brk-(\d{4}-\d{2})\b/.exec(n.cls); if (rk) state.statsCat = 'overview'; if (n && n.nav) go(n.nav); if (rk) openRecap(rk[1]); return; }
  if (e.target.closest('[data-notif-clear]')) { notifs.length = 0; saveNotifs(); renderNotifs(); return; }
  const p = $('#notif-panel');
  if (p && !p.hidden && !e.target.closest('.notif-wrap')) toggleNotifs(false);
}, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const p = $('#notif-panel'); if (p && !p.hidden) toggleNotifs(false); } });
new MutationObserver((muts) => { for (const m of muts) for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList.contains('toast')) recordToast(n); })
  .observe($('#toasts'), { childList: true });
renderNotifs();

function filteredGames() {
  const q = state.q.trim().toLowerCase();
  let list = visibleGames();
  if (state.source === 'fav') list = list.filter((g) => g.favorite);
  else if (state.source !== 'all') list = list.filter((g) => g.source === state.source);
  if (state.collection) list = list.filter((g) => (g.collections || []).includes(state.collection));
  if (q) list = list.filter((g) => g.name.toLowerCase().includes(q) || (g.publisher || '').toLowerCase().includes(q));
  const sorters = {
    added: (a, b) => (b.addedAt || 0) - (a.addedAt || 0) || a.name.localeCompare(b.name),
    recent: (a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0) || a.name.localeCompare(b.name),
    name: (a, b) => a.name.localeCompare(b.name, 'fr'),
    playtime: (a, b) => b.playtimeSec - a.playtimeSec,
    size: (a, b) => (b.sizeBytes || 0) - (a.sizeBytes || 0),
  };
  return list.sort(sorters[state.sort]);
}

/* ---------------- Sidebar ---------------- */
/**
 * Friends see a custom profile picture through a small JPEG (128 px, square crop)
 * made here on a canvas (works for PNG, JPG, WebP and GIF), then sent online by main.
 */
async function ensureAvatarShare() {
  if (state.avatarSharing || !state.profile || !state.profile.needsAvatarShare) return;
  state.avatarSharing = true;
  try {
    const r = await api.avatarBytes();
    if (!r) return;
    const bmp = await createImageBitmap(new Blob([r.bytes]));
    const S = 128, side = Math.min(bmp.width, bmp.height);
    const c = document.createElement('canvas'); c.width = S; c.height = S;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1a1e29'; ctx.fillRect(0, 0, S, S); // transparent PNG: no black background
    ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, S, S);
    let q = 0.85, data = c.toDataURL('image/jpeg', q);
    while (data.length > 58000 && q > 0.3) { q -= 0.15; data = c.toDataURL('image/jpeg', q); }
    await api.setAvatarShare(data, r.src);
    state.profile.needsAvatarShare = false;
  } catch (e) { console.warn('avatar share', e); } finally { state.avatarSharing = false; }
}

function renderSidebar() {
  const p = state.profile;
  if (p && p.needsAvatarShare) ensureAvatarShare();
  const name = p && p.name ? p.name : 'Joueur';
  const total = state.games.reduce((a, g) => a + g.playtimeSec, 0);
  const lv = p && p.level;
  $('#profile').innerHTML = `
    ${avatarHtml('avatar')}
    <div class="who"><div class="who-name"><b>${esc(name)}</b>${lv ? levelBadge(lv.level, 'sm') : ''}</div>${p && p.title ? `<span class="who-title" title="Niveau ${lv ? lv.level : 1}${lv ? ` · ${esc(lv.rankName)}` : ''}">« ${esc(p.title.name)} »</span>` : `<span>${lv ? `Niveau ${lv.level} · ${esc(lv.rankName)}` : `${fmtHours(total)} de jeu au total`}</span>`}</div>`;
  $('#profile').classList.toggle('active', state.view === 'profile');

  // a game is shown under the page it was opened from
  const navView = () => { let v = state.view; if (v === 'game') v = state.prevView; if (v === 'gamestats') v = state.gsFrom === 'game' ? state.prevView : state.gsFrom; return v === 'gamestats' ? 'stats' : v; };
  document.querySelectorAll('#nav button').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === navView());
  });
  $('#nav-count').textContent = visibleGames().length || '';
  const fr = state.friends;
  const onlineCount = (fr.friends || []).filter((f) => f.state !== 'offline').length;
  const reqCount = (fr.requests || []).length;
  const badge = $('#nav-friends');
  badge.textContent = reqCount ? reqCount : (onlineCount || '');
  badge.className = 'count' + (reqCount ? ' alert' : onlineCount ? ' live' : '');
  badge.title = reqCount ? `${reqCount} demande(s) d'ami` : onlineCount ? `${onlineCount} ami(s) en ligne` : '';
  $('#nav-ach').textContent = state.ach ? `${state.ach.unlocked}/${state.ach.total}` : '';
  $('#nav-shop').textContent = state.shop ? fmtCoins(state.shop.coins) : '';
  $('#nav-shop').title = state.shop ? `${fmtCoins(state.shop.coins)} Geek Coins` : '';
  const tbc = $('#tb-coins');
  if (tbc) { tbc.hidden = !state.shop; if (state.shop) { tbc.innerHTML = `${COIN}<b>${fmtCoins(state.shop.coins)}</b>`; tbc.title = `${fmtCoins(state.shop.coins)} Geek Coins`; } }
  if (typeof renderLinkCoins === 'function') renderLinkCoins(); // pass-ui.js
  const left = state.chal ? state.chal.daily.items.filter((c) => !c.doneAt).length : 0;
  const nc = $('#nav-chal');
  nc.textContent = left || (state.chal ? '✓' : '');
  nc.className = 'count' + (left ? ' todo' : state.chal ? ' live' : '');
  nc.title = left ? `${left} défi(s) du jour restant(s)` : state.chal ? 'Défis du jour terminés' : '';

  const recents = visibleGames().filter((g) => g.lastPlayed).sort((a, b) => b.lastPlayed - a.lastPlayed).slice(0, 8);
  $('#recents').innerHTML = recents.length ? recents.map((g) => `
    <button class="recent ${state.running.has(g.id) ? 'running' : ''}" data-open="${esc(g.id)}">
      ${coverHtml(g, 'thumb')}
      <div class="meta"><b>${esc(g.name)}</b><span>${state.running.has(g.id) ? '<span style="color:var(--good)">● En cours</span>' : esc(fmtAgo(g.lastPlayed))}</span></div>
    </button>`).join('') : '<div style="padding:8px 12px;color:var(--faint);font-size:12.5px">Aucun jeu lancé récemment</div>';
}

/* ---------------- Cards ---------------- */
function gameCard(g) {
  const running = state.running.has(g.id);
  return `
  <div class="card" tabindex="0" data-open="${esc(g.id)}">
    <div class="cover-wrap" style="position:relative">
      ${coverHtml(g)}
      <div class="badges">
        ${running ? '<span class="chip live">En cours</span>' : g.newsNew ? '<span class="chip news" title="Une mise à jour ou une annonce est sortie depuis ta dernière partie">Nouveau</span>' : '<span></span>'}
        ${g.favorite ? `<span class="star-mini">${I.star}</span>` : ''}
      </div>
      <div class="overlay">
        <button class="play-fab" data-launch="${esc(g.id)}" title="Jouer">${I.play}</button>
        <button class="fav-btn ${g.favorite ? 'on' : ''}" data-fav="${esc(g.id)}" title="Favori">${I.star}</button>
      </div>
    </div>
    <div class="info">
      <div class="title" title="${esc(g.name)}">${esc(g.name)}</div>
      <div class="meta" ${!OWN_PLAYTIME.has(g.source) && !g.playtimeSec ? `title="${esc(NOT_YET_TIP)}"` : ''}><span class="dot ${g.source}"></span>${esc(!OWN_PLAYTIME.has(g.source) && !g.playtimeSec ? 'Pas encore joué' : playLabel(g))}${g.sizeBytes ? `<span class="sep"></span>${fmtSize(g.sizeBytes)}` : ''}</div>
    </div>
  </div>`;
}

function wideCard(g) {
  return `
  <button class="wide-card" data-open="${esc(g.id)}">
    <div class="bg" style="background-image:url('${esc(heroSrc(g) || '')}')"></div>
    <div class="shade"></div>
    <div class="txt"><b>${esc(g.name)}</b><span>${state.running.has(g.id) ? 'En cours' : esc(fmtAgo(g.lastPlayed))} · ${esc(fmtTime(g.playtimeSec))}</span></div>
    <span class="play-fab" data-launch="${esc(g.id)}">${I.play}</span>
  </button>`;
}

function kpi(icon, label, value, hint = '') {
  return `<div class="kpi"><div class="label">${icon}${esc(label)}</div><div class="value" title="${esc(value)}">${esc(value)}</div>${hint ? `<div class="hint" title="${esc(hint)}">${esc(hint)}</div>` : ''}</div>`;
}

function totals(list = visibleGames()) {
  const time = list.reduce((a, g) => a + g.playtimeSec, 0);
  const size = list.reduce((a, g) => a + (g.sizeBytes || 0), 0);
  const top = [...list].sort((a, b) => b.playtimeSec - a.playtimeSec)[0];
  return { time, size, top, count: list.length };
}

/* ---------------- Views ---------------- */
function viewHome() {
  const games = visibleGames();
  if (!games.length) return state.loaded ? emptyLibrary() : loadingView();
  const recent = [...games].sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0));
  state.heroList = heroGames(games, recent);
  if (!(state.heroIdx < state.heroList.length)) state.heroIdx = 0;

  // Dashboard: the blocks in the order chosen by the player, packed in rows of 3 columns;
  // the last block of a row widens to fill it, so there is never a hole between widgets
  // A block is moved by holding it (or straight away in « Personnaliser » mode) and dropping it
  // where it should go; see the drag code below (HOME_DRAG).
  const layout = homeLayout();
  const rows = homeRows(layout.filter((b) => !b.hidden));
  const editing = !!state.homeEdit;
  const hidden = layout.filter((b) => b.hidden);
  return `
  <div class="page">
    ${editing ? `<div class="home-edit-bar">
        <div class="heb-txt"><b>${I.edit}Personnalise ton accueil</b><span>Maintiens un bloc et glisse-le où tu veux · ✕ pour le masquer</span></div>
        ${hidden.length ? `<div class="heb-hidden"><small>Blocs masqués :</small>${hidden.map((b) => `<button class="heb-chip" data-hb-show="${b.id}" title="${esc(HOME_BLOCKS[b.id].desc)}">＋ ${esc(HOME_BLOCKS[b.id].label)}</button>`).join('')}</div>` : ''}
        <div class="heb-btns"><button class="ghost sm" data-hb-reset>Rétablir par défaut</button><button class="btn-play sm" data-home-edit>Terminé</button></div>
      </div>`
    : `<div class="home-tools"><button class="ghost sm" data-home-edit title="Déplacer ou masquer les blocs de l'accueil (tu peux aussi maintenir un bloc pour le déplacer)">${I.edit}Personnaliser l'accueil</button></div>`}
    <div class="dash ${editing ? 'editing' : ''}">
      ${rows.map((row) => `<div class="dash-row g3">${row.map(({ id, span }) => `<div class="dash-cell" data-hb="${id}" style="grid-column: span ${span}">${HOME_BLOCKS[id].html(games)}${editing ? `<div class="hb-ov"><span class="hb-grip">${GRIP_ICON}<span>${esc(HOME_BLOCKS[id].label)}</span></span><button class="hb-hide" data-hb-hide="${id}" title="Masquer ce bloc">✕</button></div>` : ''}</div>`).join('')}</div>`).join('')}
      ${rows.length ? '' : '<div class="panel w-empty" style="padding:40px"><b>Ton accueil est vide</b><span>Réaffiche des blocs avec « Personnaliser l\'accueil ».</span></div>'}
    </div>
  </div>`;
}
const GRIP_ICON = '<svg viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></svg>';

/* ---- Home blocks: what the player can move or hide ("Personnaliser l'accueil") ---- */
const HOME_BLOCKS = {
  hero: { label: 'Reprendre la partie', desc: 'Les derniers jeux joués, en grand', span: 3,
    html: () => `<section class="hero">${heroInner(state.heroList[state.heroIdx], state.heroIdx, state.heroList.length)}</section>` },
  board: { label: 'Classement de la semaine', desc: 'Les joueurs de Linkgeek qui ont le plus joué', span: 2, html: () => weeklyBoardSection() },
  friends: { label: 'Amis', desc: 'Qui est en ligne', span: 1, html: () => homeFriendsWidget() },
  live: { label: 'En live', desc: 'Les lives de tes amis', span: 3, html: () => homeLiveWidget() }, // renderer/twitch-ui.js
  chal: { label: 'Défis', desc: 'Tes 3 défis les plus avancés', span: 1, html: () => homeChallengesWidget() },
  shop: { label: 'Boutique', desc: 'Un article à t\'offrir', span: 1, html: () => homeShopWidget() },
  ach: { label: 'Succès', desc: 'Tes derniers trophées et les plus proches', span: 1, html: () => homeAchWidget() },
  lib: { label: 'Bibliothèque', desc: 'Tes jeux par plateforme et ceux jamais lancés', span: 2, html: (games) => homeLibWidget(games) },
  stats: { label: 'Statistiques', desc: 'Ton temps de jeu de la semaine', span: 1, html: (games) => homeStatsWidget(games) },
  info: { label: 'À savoir', desc: 'Roulette, niveau, défis du moment', span: 1, html: () => infoPanel() },
  news: { label: 'Nouveautés', desc: 'Les mises à jour récentes de tes jeux Steam', span: 2, html: () => recentNewsSection() },
  reco: { label: 'Recommandations', desc: 'Des jeux Steam dans tes genres préférés', span: 3, off: true, html: () => recoSection() },
  favs: { label: 'Favoris', desc: 'Tes jeux favoris', span: 3, off: true, html: () => homeFavsSection() },
};
const HOME_DEFAULT = ['hero', 'board', 'friends', 'live', 'chal', 'ach', 'shop', 'lib', 'stats', 'info', 'news', 'reco', 'favs'];
/** Saved order + visibility, completed with blocks added in later versions. */
function homeLayout() {
  const saved = ((state.settings && state.settings.homeLayout) || []).filter((b) => HOME_BLOCKS[b.id]);
  const out = saved.map((b) => ({ id: b.id, hidden: !!b.hidden }));
  for (const id of HOME_DEFAULT) {
    if (out.some((b) => b.id === id)) continue;
    const b = { id, hidden: !!HOME_BLOCKS[id].off };
    if (id === 'live') out.splice(out.findIndex((x) => x.id === 'friends') + 1, 0, b); // next to « Amis », the other new blocks go to the end
    else out.push(b);
  }
  return out;
}
/** Packs the visible blocks into rows of 3 columns; the last one of each row fills what is left. */
function homeRows(blocks) {
  const rows = []; let row = []; let used = 0;
  const close = () => { if (!row.length) return; row[row.length - 1].span += 3 - used; rows.push(row); row = []; used = 0; };
  for (const b of blocks) {
    const span = HOME_BLOCKS[b.id].span;
    if (used + span > 3) close();
    row.push({ id: b.id, span }); used += span;
    if (used === 3) close();
  }
  close();
  return rows;
}
function homeFavsSection() {
  const favs = visibleGames().filter((g) => g.favorite);
  return homeCard('favs', { title: 'Favoris', sub: `${favs.length} jeu${favs.length > 1 ? 'x' : ''}`, nav: favs.length > 6 ? 'library' : null },
    favs.length ? `<div class="grid hc-pad">${favs.slice(0, 6).map(gameCard).join('')}</div>` : '<div class="w-empty"><b>Pas encore de favori</b><span>Clique sur l\'étoile d\'un jeu pour l\'ajouter ici.</span></div>');
}
async function saveHomeLayout(list) {
  try { state.settings = await api.setSettings({ homeLayout: list }); } catch (e) { toast(errMsg(e), true); }
  if (list && list.some((b) => b.id === 'reco' && !b.hidden) && !state.reco) loadReco();
  if (state.view === 'home') render(true);
}
/* ---- Home: move a block by holding it and dropping it somewhere else ----
 * Outside « Personnaliser » mode: hold a block ~0,45 s (without moving) to pick it up.
 * In « Personnaliser » mode: any press-and-move on a block picks it up.
 * While dragging, the block follows the pointer; it is dropped before or after the block under
 * the pointer (left / right half), and the page scrolls by itself near the top / bottom edges. */
const HOME_DRAG = { timer: 0, start: null, cell: null, ghost: null, target: null, side: null, raf: 0, dy: 0, moved: false, suppressClick: false };
const HOLD_MS = 450;

function homeDragStart(cell, x, y) {
  const r = cell.getBoundingClientRect();
  const g = cell.cloneNode(true);
  g.classList.add('hb-ghost');
  g.removeAttribute('data-hb');
  const w = Math.min(r.width, 520);
  const scale = w / r.width;
  Object.assign(g.style, { width: `${r.width}px`, height: `${r.height}px`, left: '0px', top: '0px', transform: `translate(${x - (x - r.left) * scale}px, ${y - (y - r.top) * scale}px) scale(${scale})` });
  g.dataset.ox = String((x - r.left) * scale); g.dataset.oy = String((y - r.top) * scale); g.dataset.s = String(scale);
  document.body.appendChild(g);
  cell.classList.add('hb-src');
  document.documentElement.classList.add('hb-dragging');
  Object.assign(HOME_DRAG, { cell, ghost: g, moved: true, target: null, side: null });
  const scroll = () => { if (!HOME_DRAG.ghost) return; if (HOME_DRAG.dy) $('#main').scrollTop += HOME_DRAG.dy; HOME_DRAG.raf = requestAnimationFrame(scroll); };
  HOME_DRAG.raf = requestAnimationFrame(scroll);
  homeDragMove(x, y);
}
function homeDragMove(x, y) {
  const g = HOME_DRAG.ghost;
  if (!g) return;
  g.style.transform = `translate(${x - Number(g.dataset.ox)}px, ${y - Number(g.dataset.oy)}px) scale(${g.dataset.s})`;
  // auto-scroll near the edges of the content area
  const m = $('#main').getBoundingClientRect();
  HOME_DRAG.dy = y < m.top + 70 ? -14 : y > m.bottom - 70 ? 14 : 0;
  // drop target: the block under the pointer, before / after depending on the half
  const el = document.elementFromPoint(x, y);
  const t = el && el.closest('.dash-cell');
  document.querySelectorAll('.dash-cell.hb-before, .dash-cell.hb-after').forEach((c) => c.classList.remove('hb-before', 'hb-after'));
  if (t && t !== HOME_DRAG.cell) {
    const tr = t.getBoundingClientRect();
    const wide = tr.width > m.width * 0.8; // a full-width block: top half = before, bottom half = after
    const side = wide ? (y < tr.top + tr.height / 2 ? 'before' : 'after') : (x < tr.left + tr.width / 2 ? 'before' : 'after');
    t.classList.add(side === 'before' ? 'hb-before' : 'hb-after');
    t.classList.toggle('hb-wide', wide);
    HOME_DRAG.target = t; HOME_DRAG.side = side;
  } else { HOME_DRAG.target = null; HOME_DRAG.side = null; }
}
async function homeDragEnd(cancel = false) {
  clearTimeout(HOME_DRAG.timer);
  const { cell, ghost, target, side } = HOME_DRAG;
  cancelAnimationFrame(HOME_DRAG.raf);
  if (ghost) ghost.remove();
  document.documentElement.classList.remove('hb-dragging');
  document.querySelectorAll('.hb-src, .hb-before, .hb-after').forEach((c) => c.classList.remove('hb-src', 'hb-before', 'hb-after'));
  Object.assign(HOME_DRAG, { start: null, cell: null, ghost: null, target: null, side: null, dy: 0 });
  if (ghost) { HOME_DRAG.suppressClick = true; setTimeout(() => { HOME_DRAG.suppressClick = false; }, 300); } // the release must not click what is under the pointer
  if (ghost) refreshHomeLive(); // a live that started or ended during the drag
  if (!ghost || cancel || !target) return;
  const from = cell.dataset.hb; const to = target.dataset.hb;
  const list = homeLayout();
  const item = list.splice(list.findIndex((b) => b.id === from), 1)[0];
  const at = list.findIndex((b) => b.id === to) + (side === 'after' ? 1 : 0);
  list.splice(at, 0, item);
  await saveHomeLayout(list);
}
document.addEventListener('pointerdown', (e) => {
  if (state.view !== 'home' || e.button !== 0) return;
  const cell = e.target.closest('.dash-cell');
  if (!cell || e.target.closest('[data-hb-hide]')) return;
  HOME_DRAG.start = { x: e.clientX, y: e.clientY, cell };
  if (state.homeEdit) { e.preventDefault(); return; } // edit mode: moving the pointer picks the block up
  clearTimeout(HOME_DRAG.timer);
  HOME_DRAG.timer = setTimeout(() => {
    const s = HOME_DRAG.start;
    if (s && s.cell === cell) { window.getSelection().removeAllRanges(); homeDragStart(cell, s.lx ?? s.x, s.ly ?? s.y); }
  }, HOLD_MS);
});
document.addEventListener('pointermove', (e) => {
  const s = HOME_DRAG.start;
  if (HOME_DRAG.ghost) { e.preventDefault(); return homeDragMove(e.clientX, e.clientY); }
  if (!s) return;
  s.lx = e.clientX; s.ly = e.clientY;
  const far = Math.hypot(e.clientX - s.x, e.clientY - s.y) > 6;
  if (!far) return;
  if (state.homeEdit) homeDragStart(s.cell, e.clientX, e.clientY);
  else { clearTimeout(HOME_DRAG.timer); HOME_DRAG.start = null; } // moved before the hold: a normal click / selection
});
document.addEventListener('pointerup', () => { if (HOME_DRAG.ghost) homeDragEnd(); else { clearTimeout(HOME_DRAG.timer); HOME_DRAG.start = null; } });
document.addEventListener('pointercancel', () => homeDragEnd(true));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && HOME_DRAG.ghost) homeDragEnd(true); });
document.addEventListener('click', (e) => { if (HOME_DRAG.suppressClick && e.target.closest('.dash')) { e.preventDefault(); e.stopPropagation(); } }, true);

document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-home-edit],[data-hb-hide],[data-hb-show],[data-hb-reset]');
  if (!t) return;
  const d = t.dataset;
  if (d.homeEdit !== undefined) { state.homeEdit = !state.homeEdit; return render(true); }
  const list = homeLayout();
  if (d.hbHide) { list.find((b) => b.id === d.hbHide).hidden = true; return saveHomeLayout(list); }
  if (d.hbShow) {
    // shown again at the end of the page
    const i = list.findIndex((b) => b.id === d.hbShow);
    const [b] = list.splice(i, 1); b.hidden = false; list.push(b);
    await saveHomeLayout(list);
    return $('#main').scrollTo({ top: $('#main').scrollHeight, behavior: 'smooth' });
  }
  if (d.hbReset !== undefined) return saveHomeLayout(null);
});

/* ---- Home widgets ----
 * Every block below the hero is the same card: an icon in the colour of its category, a title,
 * one line of context and a « Tout voir » button that opens the category; then its content. */
const HOME_IC = {
  friends: ['#30d158', '<svg viewBox="0 0 24 24"><circle cx="9" cy="7.8" r="3.7"/><path d="M2.3 19.3c0-3.5 2.9-5.9 6.7-5.9s6.7 2.4 6.7 5.9a1.2 1.2 0 0 1-1.2 1.2h-11a1.2 1.2 0 0 1-1.2-1.2z"/><circle class="o" cx="17.3" cy="8.6" r="2.9"/><path class="o" d="M17.4 13.3c2.6.2 4.5 2.3 4.5 5.4 0 .7-.5 1.2-1.2 1.2h-3.2c.1-.2.1-.4.1-.6 0-2.3-.9-4.200-2.300-5.500.6-.3 1.300-.5 2.100-.5z"/></svg>'],
  live: ['#9146ff', '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.7"/><path class="s" d="M7.6 7.6a6.2 6.2 0 0 0 0 8.8M16.4 7.6a6.2 6.2 0 0 1 0 8.8"/><path class="s o" d="M4.5 4.5a10.6 10.6 0 0 0 0 15M19.5 4.5a10.6 10.6 0 0 1 0 15"/></svg>'],
  chal: ['#ff375f', '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 2.800a9.200 9.200 0 1 0 0 18.400 9.200 9.200 0 0 0 0-18.400zM12 6a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM12 9.200a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600z"/></svg>'],
  ach: ['#ffcc00', '<svg viewBox="0 0 24 24"><path d="M7.200 3.500h9.600v6.300a4.800 4.800 0 0 1-9.600 0z"/><path class="s" d="M17 5.500h3v1.800a3 3 0 0 1-3 3M7 5.500H4v1.800a3 3 0 0 0 3 3"/><path d="M11 14.400h2v3.600h-2z"/><rect x="7.600" y="18" width="8.800" height="2.500" rx="1.200"/></svg>'],
  shop: ['#ff9f0a', '<svg viewBox="0 0 24 24"><path d="M4.2 9.300a1.200 1.200 0 0 1 1.200-1.100h13.200a1.200 1.200 0 0 1 1.200 1.100l1 9.300a2.200 2.200 0 0 1-2.200 2.400H5.400a2.200 2.200 0 0 1-2.200-2.400z"/><path class="s" d="M8.500 8.200V7a3.500 3.500 0 0 1 7 0v1.200"/></svg>'],
  lib: ['#5e5ce6', '<svg viewBox="0 0 24 24"><rect x="2.6" y="4" width="4.6" height="16" rx="1.3"/><rect x="8.6" y="4" width="4.6" height="16" rx="1.3"/><rect class="o" x="15.3" y="4.7" width="4.5" height="15.6" rx="1.3" transform="rotate(-14 17.5 12.5)"/></svg>'],
  stats: ['#40c8e0', '<svg viewBox="0 0 24 24"><rect class="o" x="3" y="11" width="4.6" height="9.5" rx="1.3"/><rect x="9.7" y="3.5" width="4.6" height="17" rx="1.3"/><rect class="o" x="16.4" y="14" width="4.6" height="6.5" rx="1.3"/></svg>'],
  board: ['#ffcc00', '<svg viewBox="0 0 24 24"><path d="M7.200 3.500h9.600v6.300a4.800 4.800 0 0 1-9.600 0z"/><path class="s" d="M17 5.500h3v1.800a3 3 0 0 1-3 3M7 5.500H4v1.800a3 3 0 0 0 3 3"/><path d="M11 14.400h2v3.600h-2z"/><rect x="7.600" y="18" width="8.800" height="2.500" rx="1.200"/></svg>'],
  info: ['#0a84ff', '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 2.8a9.2 9.2 0 1 0 0 18.4 9.2 9.2 0 0 0 0-18.4zM12 6.6a1.35 1.35 0 1 0 0 2.7 1.35 1.35 0 0 0 0-2.7zM10.8 10.8h2.4v6.6h-2.4z"/></svg>'],
  news: ['#bf5af2', '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M3.5 6A2.5 2.5 0 0 1 6 3.5h8.5A2.5 2.5 0 0 1 17 6v12.2a2.3 2.3 0 0 0 .5 1.3H7a3.5 3.5 0 0 1-3.5-3.5zM7 7.6h6.5V10H7zM7 12h6.5v1.6H7zM7 15.2h4.2v1.6H7z"/><path class="o" d="M18.4 8.5h1.1A1.5 1.5 0 0 1 21 10v7.9a1.6 1.6 0 0 1-3.2 0V9.1a.6.6 0 0 1 .6-.6z"/></svg>'],
  reco: ['#63e6e2', '<svg viewBox="0 0 24 24"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.900z"/><path class="o" d="M19 15l.8 2.200L22 18l-2.200.8L19 21l-.8-2.200L16 18l2.200-.8z"/></svg>'],
  favs: ['#ffcc00', '<svg viewBox="0 0 24 24"><path d="m12 3 2.800 5.700 6.200.9-4.500 4.400 1 6.200L12 17.300 6.500 20.200l1-6.200L3 9.600l6.200-.9z"/></svg>'],
};
/** The one card every home block uses. `act` = extra controls in the header (tabs, Actualiser…). */
function homeCard(id, { title, sub, nav, act, cls }, body) {
  const [c, svg] = HOME_IC[id] || HOME_IC.info;
  return `<section class="hc w-${id} ${cls || ''}" style="--c:${c}">
    <header class="hc-head">
      <span class="hc-ic">${svg}</span>
      <div class="hc-tt"><h2>${title}</h2>${sub ? `<small>${sub}</small>` : ''}</div>
      ${act ? `<div class="hc-act">${act}</div>` : ''}
      ${nav ? `<button class="hc-go" data-nav="${nav}">Tout voir →</button>` : ''}
    </header>
    <div class="hc-body">${body}</div>
  </section>`;
}
const homeWidget = (cls, title, sub, nav, body) => homeCard(cls, { title, sub, nav }, `<div class="w-body">${body}</div>`);
/** A thin strip of key figures at the bottom of a card. */
const homeFoot = (items) => `<div class="hc-foot">${items.filter(Boolean).map(([v, k, x]) => `<div${x ? ` class="${x}"` : ''}><b>${v}</b><span>${k}</span></div>`).join('')}</div>`;

function homeFriendsWidget() {
  const fr = state.friends;
  if (!fr || fr.status === 'unconfigured' || fr.configured === false || !fr.signedIn) {
    return homeWidget('friends', 'Amis', 'Qui est en ligne', null,
      `<div class="w-empty"><b>${fr && fr.signedIn === false ? 'Connecte-toi pour voir tes amis' : 'Mode en ligne non configuré'}</b><span>Tes amis apparaîtront ici avec leur statut.</span><button class="ghost sm" data-goto-account>Se connecter</button></div>`);
  }
  const list = fr.friends || [];
  const order = { playing: 0, online: 1, away: 2, offline: 3 };
  const shown = [...list].sort((a, b) => order[friendState(a)] - order[friendState(b)] || (b.lastSeen || 0) - (a.lastSeen || 0) || a.name.localeCompare(b.name, 'fr')).slice(0, 5);
  const on = list.filter((f) => friendState(f) !== 'offline').length;
  const playing = list.filter((f) => friendState(f) === 'playing').length;
  const req = (fr.requests || []).length;
  const body = shown.length ? `<div class="w-list">${shown.map((f) => {
    const s = friendState(f);
    const line = s === 'playing' ? `Joue à <b>${esc(f.game.name)}</b>` : s === 'offline' ? (f.lastSeen ? 'Vu ' + esc(fmtAgo(f.lastSeen).toLowerCase()) : 'Hors ligne') : STATUS[s].label;
    return `<button class="w-row wf ${STATUS[s].cls}" data-friend-open="${esc(f.uid)}">
      ${friendAvatar(f, 'sm')}
      <div class="w-txt"><b>${esc(f.name)}</b><small class="${STATUS[s].cls}">${line}</small></div>
      ${levelBadge(f.level || 1, 'xs')}
    </button>`;
  }).join('')}${shown.length < 5 ? `<button class="w-row w-add" data-nav="friends"><span class="w-add-ic">+</span><div class="w-txt"><b>Ajouter un ami</b><small>Avec son code ami</small></div></button>` : ''}</div>
    ${typeof feedHomeBlock === 'function' ? feedHomeBlock() : ''}
    ${homeFoot([[on, 'en ligne'], [playing, 'en jeu'], [req, `demande${req > 1 ? 's' : ''}`, req ? 'hot' : '']])}`
    : '<div class="w-empty"><b>Pas encore d\'amis</b><span>Ajoute-les avec leur code ami.</span><button class="ghost sm" data-nav="friends">Ajouter un ami</button></div>';
  return homeWidget('friends', 'Amis', `<span class="w-on"></span>${on} en ligne · ${list.length} ami${list.length > 1 ? 's' : ''}`, list.length ? 'friends' : null, body);
}

function homeChallengesWidget() {
  const c = state.chal;
  let body;
  if (!c) body = '<div class="skeleton" style="height:180px"></div>';
  else {
    const day = (c.daily && c.daily.items) || [];
    const week = (c.weekly && c.weekly.items) || [];
    const row = (x) => {
      const ok = !!x.doneAt;
      return `<button class="hq-row ${ok ? 'done' : ''}" data-nav="challenges">
        <span class="hq-ck">${ok ? '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>' : ''}</span>
        <div class="hq-tx"><b>${esc(x.title)}</b>${ok ? '' : `<div class="hq-bar"><i style="width:${pctOf(x.value, x.goal).toFixed(1)}%"></i></div>`}</div>
        <em translate="no">+${x.xp}</em>
      </button>`;
    };
    const group = (title, arr) => (arr.length ? `<div class="hq-g"><div class="hq-h"><b>${title}</b><span translate="no">${arr.filter((x) => x.doneAt).length}/${arr.length}</span></div>
        <div class="hq-l">${arr.map(row).join('')}</div></div>` : '');
    body = (day.length || week.length ? `<div class="hq">${group('Aujourd\'hui', day)}${group('Cette semaine', week)}</div>`
      : '<div class="w-empty"><b>Tous tes défis sont terminés 🎉</b><span>De nouveaux défis arrivent à 1 h du matin.</span></div>'); // no level line here (removed 2026-12-21)
  }
  return homeWidget('chal', 'Défis', 'Jour et semaine', 'challenges', body);
}

function homeAchWidget() {
  const a = state.ach;
  let body; let sub = 'Tes trophées';
  if (!a || !a.items) body = '<div class="skeleton" style="height:180px"></div>';
  else {
    const items = a.items.filter((it) => it.kind !== 'ultimate');
    const got = items.filter((it) => it.tier >= 1).sort((x, y) => (y.tiers[0].at || 0) - (x.tiers[0].at || 0));
    const near = items.filter((it) => it.tier < 1 && !it.hidden).sort((x, y) => pctOf(y.value, y.tiers[0].goal) - pctOf(x.value, x.tiers[0].goal));
    sub = `${got.length} / ${items.length} débloqués`;
    const pts = items.reduce((n, it) => n + it.tiers.slice(0, it.tier).reduce((m, t) => m + (t.points || 0), 0), 0);
    const pct = pctOf(got.length, items.length);
    // the last trophy won takes the stage; with none yet, the closest one does
    const hero = got[0] || near[0];
    const locked = !got[0];
    const rest = [...got, ...near].filter((it) => it !== hero).slice(0, 10);
    const t = hero && hero.tiers[0];
    body = `<div class="ha-v">${hero ? `<button class="ha-hero ${locked ? 'locked' : ''}" data-r="${troArt(hero)}" data-nav="achievements" title="${esc(t.desc)}">
        <span class="ha-big">${trophySvg(troArt(hero), hero.icon, locked, hero.hidden)}</span>
        <small>${locked ? 'Prochain trophée' : 'Dernier trophée'}</small>
        <b>${esc(hero.name)}</b>
        <span class="ha-st">${locked ? `<span>${fmtAch(hero.value, hero.unit)} / ${fmtAch(t.goal, hero.unit)}</span>` : `<span class="ok">✓ Débloqué ${esc(fmtAgo(t.at).toLowerCase())}</span>`}<em>+${t.points} pts</em></span>
      </button>` : ''}
      ${rest.length ? `<div class="ha-strip">${rest.map((it) => `<button class="${it.tier >= 1 ? '' : 'locked'}" data-nav="achievements" title="${esc(it.name)}">${trophySvg(troArt(it), it.icon, it.tier < 1, it.hidden)}</button>`).join('')}</div>` : ''}
      <div class="ha-prog"><div><b>${got.length} trophées</b><small>sur ${items.length}</small><span class="ha-pts">${pts.toLocaleString('fr-FR')} pts</span></div>
        <div class="ha-bar"><i style="width:${pct.toFixed(1)}%"></i></div></div>
    </div>`;
  }
  return homeWidget('ach', 'Succès', sub, 'achievements', body);
}

/** One of today's items: the best thing you can afford right now, otherwise the closest one to afford. */
function homeShopPick(s) {
  const pool = [...s.themes, ...s.frames].filter((it) => it.inShop && !it.owned).map((it) => ({ kind: it.kind, it }));
  if (!pool.length) return null;
  const ok = pool.filter((x) => x.it.price <= s.coins).sort((a, b) => b.it.price - a.it.price);
  return ok[0] || pool.sort((a, b) => a.it.price - b.it.price)[0];
}
function homeShopWidget() {
  const s = state.shop;
  let body;
  if (!s) body = '<div class="skeleton" style="height:150px"></div>';
  else {
    const pick = homeShopPick(s);
    if (!pick) body = '<div class="w-empty"><b>Tu as toute la Boutique du jour 🎉</b><span>De nouveaux articles arrivent à 1 h.</span></div>';
    else {
      const { kind, it } = pick;
      const afford = s.coins >= priceNow(it);
      const p = state.profile || {};
      const prev = kind === 'theme' ? themePreview(it)
        : `<div class="ws-frame"><span class="fp-pic framed r-${esc(it.id)}">${p.avatar ? `<img src="${esc(p.avatar)}" alt="">` : `<div>${esc(initials(p.name || 'Joueur'))}</div>`}</span></div>`;
      body = `<div class="ws">
        <div class="ws-prev">${prev}</div>
        <div class="ws-info">
          <small>${kind === 'theme' ? 'Thème' : 'Contour'} ${esc(rarName(it.rarity).toLowerCase())}</small>
          <b>${esc(it.name)}</b>
          ${afford ? `<button class="btn-play sm" data-shop-buy="${esc(it.id)}">${priceTag(it)}</button>`
            : `<span class="ws-miss">${COIN}${fmtCoins(priceNow(it))} · encore ${fmtCoins(priceNow(it) - s.coins)}</span>`}
        </div>
      </div>`;
    }
    const left = s.wheel ? Math.max(0, s.wheel.nextAt - Date.now()) : 0;
    const today = [...s.themes, ...s.frames].filter((it) => it.inShop).length;
    body += s.wheel ? `<button class="hs-wheel ${s.wheel.free ? 'free' : ''}" data-nav="shop">
        <span class="hs-wic">${COIN}</span>
        <div><b>${s.wheel.free ? 'Tour de roue gratuit' : 'Roulette du jour'}</b>
        <small>${s.wheel.free ? 'À tenter aujourd\'hui' : `Prochain tour dans ${Math.floor(left / 3600000)} h ${String(Math.floor(left / 60000) % 60).padStart(2, '0')} min`}</small></div>
        ${s.wheel.free ? '<span class="hs-go">Tourner</span>' : ''}
      </button>` : '';
    body += homeFoot([[today, 'articles aujourd\'hui'], [[...s.themes, ...s.frames].filter((it) => it.owned).length, 'possédés']]);
  }
  return homeWidget('shop', 'Boutique', s ? `${COIN}<b class="ws-bal">${fmtCoins(s.coins)}</b> Geek Coins` : '', 'shop', body);
}

function homeStatsWidget(games) {
  const t = totals(games);
  const sessions = allSessions();
  const day0 = new Date(); day0.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(day0); d.setDate(d.getDate() - (6 - i)); return { d, sec: 0 }; });
  const from = days[0].d.getTime();
  for (const s of sessions) {
    if (s.end < from) continue;
    const i = Math.floor((new Date(Math.max(s.start, from)).setHours(0, 0, 0, 0) - from) / 86400000);
    if (i >= 0 && i < 7) days[i].sec += (s.end - Math.max(s.start, from)) / 1000;
  }
  const week = days.reduce((a, d) => a + d.sec, 0);
  const prev = playedBetween(sessions, from - 7 * 86400000, from) / 1000;
  const max = Math.max(1, ...days.map((d) => d.sec));
  const top = t.top && t.top.playtimeSec ? t.top.name : '—';
  const delta = prev ? Math.round(((week - prev) / prev) * 100) : null;
  const most = games.filter((g) => g.playtimeSec > 0).sort((a, b) => b.playtimeSec - a.playtimeSec).slice(0, 3);
  const topList = most.length ? `<div class="wst-top"><small>Les plus joués</small>${most.map((g) => `<button class="wst-g" data-open="${esc(g.id)}" title="${esc(g.name)}">${coverHtml(g, 'cover')}<span translate="no">${esc(g.name)}</span><b>${esc(fmtTime(g.playtimeSec))}</b><i style="width:${Math.max(4, Math.round((g.playtimeSec / most[0].playtimeSec) * 100))}%"></i></button>`).join('')}</div>` : '';
  const body = `<div class="hst-big"><b>${week ? fmtTime(week) : '0 h'}</b><span>ces 7 jours</span>
      ${delta !== null ? `<em class="${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '+' : ''}${delta} %</em>` : ''}</div>
    <div class="wst-chart">${days.map((d) => `<div title="${esc(fmtTime(d.sec))}"><span><i style="height:${Math.max(3, Math.round((d.sec / max) * 100))}%" class="${d.sec ? '' : 'zero'}"></i></span><small>${d.d.toLocaleDateString(typeof linkgeekLocale === 'function' ? linkgeekLocale() : 'fr-FR', { weekday: 'short' }).slice(0, 2)}</small></div>`).join('')}</div>
    ${topList}
    ${homeFoot([[fmtHours(t.time), 'au total'], [`<span title="${esc(top)}">${esc(top)}</span>`, 'le plus joué']])}`;
  return homeWidget('stats', 'Statistiques', 'Ton temps de jeu', 'stats', body);
}

/** Library: how many games, on which platforms, and the ones still waiting to be launched. */
function homeLibWidget(games) {
  const by = {};
  for (const g of games) by[g.source] = (by[g.source] || 0) + 1;
  const plats = Object.entries(by).sort((a, b) => b[1] - a[1]);
  const t = totals(games);
  const never = games.filter((g) => !g.lastPlayed && !g.playtimeSec);
  // the same pick for the whole day, so the covers don't change at every refresh
  const seed = Math.floor(Date.now() / 86400000);
  const order = (g) => { let h = seed; for (const ch of g.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  const waiting = never.length >= 3;
  const pick = (waiting ? [...never].sort((a, b) => order(a) - order(b)) : [...games].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))).slice(0, 16);
  const two = pick.length > 6; // enough covers for two rows (how many show depends on the width, see .hl-covers.two)
  const body = `<div class="hl">
      <div class="hl-side">
        <div class="hl-num"><b>${games.length}</b><span>jeu${games.length > 1 ? 'x' : ''} · ${fmtSize(t.size)}</span></div>
        <div class="hl-plats">${plats.slice(0, 5).map(([src, n]) => `<button class="hl-pl" data-nav="library" style="--pc:${(SOURCES[src] || SOURCES.manual).color}"><i></i><span>${esc((SOURCES[src] || SOURCES.manual).label)}</span><b>${n}</b></button>`).join('')}
          ${plats.length > 5 ? `<small class="hl-more">+ ${plats.length - 5} autre${plats.length - 5 > 1 ? 's' : ''}</small>` : ''}</div>
      </div>
      <div class="hl-main">
        <div class="hl-k"><b>${waiting ? 'Jamais lancés' : 'Ajoutés récemment'}</b>${waiting ? `<span>${never.length} jeu${never.length > 1 ? 'x' : ''} qui t'attendent</span>` : ''}</div>
        <div class="hl-covers${two ? ' two' : ''}">${pick.map((g) => `<button class="hl-game" data-open="${esc(g.id)}" title="${esc(g.name)}">${coverHtml(g, 'cover')}</button>`).join('')}${'<i></i>'.repeat(Math.max(0, (two ? 16 : 6) - pick.length))}</div>
      </div>
    </div>`;
  return homeCard('lib', { title: 'Bibliothèque', sub: `${plats.length} plateforme${plats.length > 1 ? 's' : ''}`, nav: 'library' }, body);
}

/* ---- Home: hero carousel (5 games, a new one every 5 s, in a loop) ---- */
const HERO_COUNT = 5, HERO_MS = 5000;
/** Running game first, then the most recently played ones (games with artwork preferred). */
function heroGames(games, recent) {
  const list = [];
  const add = (g) => { if (g && !list.includes(g) && list.length < HERO_COUNT) list.push(g); };
  games.filter((g) => state.running.has(g.id)).forEach(add);
  recent.filter((g) => heroSrc(g)).forEach(add);
  recent.forEach(add);
  return list;
}
function heroInner(g, idx, n) {
  const running = state.running.has(g.id);
  if (!state.heroAt) state.heroAt = Date.now();
  const elapsed = Math.min(HERO_MS, Math.max(0, Date.now() - state.heroAt)); // keeps the progress bar in step after a re-render
  const next = n > 1 ? state.heroList[(idx + 1) % n] : null;
  const nextImg = next && (next.header || heroSrc(next));
  const two = (x) => String(x).padStart(2, '0');
  const stats = [[fmtTime(g.playtimeSec), 'Temps de jeu'], [fmtAgo(g.lastPlayed), 'Dernière partie'], g.sizeBytes ? [fmtSize(g.sizeBytes), 'Sur le disque'] : null].filter(Boolean);
  const status = running ? '<i></i>En cours' : g.lastPlayed && idx === 0 ? '<i></i>Reprendre la partie' : `<span class="dot ${g.source}"></span>${g.lastPlayed ? 'Joué récemment' : 'À découvrir'}`;
  // « Cinéma » layout: the picture fills the banner, the status and the counter sit on top,
  // and one glass bar at the bottom holds the buttons, the figures and the next game
  return `<div class="hero-bg" style="background-image:url('${esc(heroSrc(g) || '')}')"></div>
    <div class="hx-top">
      <span class="hx-pill${running ? ' live' : ''}">${status}</span>
      ${n > 1 ? `<span class="hx-count" translate="no"><b>${two(idx + 1)}</b> / ${two(n)}</span>` : ''}
    </div>
    <div class="hero-content">
      ${g.logo ? `<img class="hero-logo" src="${esc(g.logo)}" alt="${esc(g.name)}">` : `<h1>${esc(g.name)}</h1>`}
    </div>
    <div class="hx-bar">
      <div class="actions">
        ${playButton(g)}
        <button class="btn-glass" data-open="${esc(g.id)}">Détails</button>
        <button class="btn-glass square ${g.favorite ? 'on' : ''}" data-fav="${esc(g.id)}" title="Favori">${I.star}</button>
      </div>
      <div class="hx-stats">${stats.map(([v, k]) => `<div><b>${esc(v)}</b><small>${k}</small></div>`).join('')}</div>
      ${next ? `<button class="hx-next" data-hero-dot="${(idx + 1) % n}" title="${esc(next.name)}"><div><small>Suivant</small><b translate="no">${esc(next.name)}</b></div>${nextImg ? `<img src="${esc(nextImg)}" alt="">` : ''}<i class="hx-prog" style="animation-delay:-${elapsed}ms"></i></button>` : ''}
    </div>`;
}
/** Swaps only the hero (no full re-render), with a short fade. */
function showHero(i) {
  const el = $('.hero');
  const list = state.heroList || [];
  if (!el || state.view !== 'home' || list.length < 2) return;
  state.heroIdx = (i + list.length) % list.length;
  state.heroAt = Date.now();
  el.classList.add('fading');
  setTimeout(() => {
    el.innerHTML = heroInner(list[state.heroIdx], state.heroIdx, list.length);
    el.classList.remove('fading');
  }, 280);
}
setInterval(() => {
  const el = $('.hero');
  if (!el || state.view !== 'home') return;
  // paused while hovered / hidden / a dialog is open: push the deadline back
  if (document.hidden || state.inGame || el.matches(':hover') || document.querySelector('#modal-root .modal')) { state.heroAt = (state.heroAt || Date.now()) + 500; return; }
  if (Date.now() - (state.heroAt || 0) < HERO_MS - 100) return;
  showHero((state.heroIdx || 0) + 1);
}, 500);

/* ---- Home: global leaderboard of the week (all players, Monday → Sunday) ---- */
async function loadWeekly() {
  if (state.weeklyLoading) return;
  state.weeklyLoading = true;
  const scope = state.boardScope || 'world';
  try { state.weekly = await api.weeklyBoard(scope); state.weeklyAt = Date.now(); } catch { state.weekly = state.weekly || { rows: [], error: 'network' }; }
  state.weeklyLoading = false;
  if (state.view === 'home') renderSoon();
}
setInterval(() => { if (state.view === 'home' && !document.hidden) loadWeekly(); }, 120000);

function weeklyBoardSection() {
  const w = state.weekly;
  if (!w && !state.weeklyLoading) loadWeekly();
  const d0 = w ? new Date(w.start) : null;
  const d1 = d0 ? new Date(w.start + 6 * 86400000) : null;
  const dm = (d) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const sub = d0 ? `Du lundi ${dm(d0)} au dimanche ${dm(d1)} · remis à zéro chaque lundi à 1 h` : 'Remis à zéro chaque lundi à 1 h';
  const hrs = (h) => `${String(Math.round(h * 10) / 10).replace('.', ',')} h`;
  const medals = ['🥇', '🥈', '🥉'];
  const avatar = (r) => {
    const photo = r.me ? (state.profile && state.profile.avatar) || r.photo : r.photo;
    return `<div class="f-avatar ${r.frame ? `framed r-${esc(r.frame)}` : ''}" style="--h:${hue(r.name || '?')}">${photo ? `<img src="${esc(photo)}" alt="" referrerpolicy="no-referrer">` : `<span>${esc(initials(r.name || '?'))}</span>`}</div>`;
  };
  const row = (r, rank, max) => `<div class="lb-row ${r.me ? 'me' : ''}" ${r.friend ? `data-friend-open="${esc(r.uid)}"` : ''}>
      <span class="lb-rank">${rank <= 3 ? medals[rank - 1] : rank}</span>
      ${avatar(r)}
      <div class="lb-name"><b>${esc(r.name)}${r.me ? ' <small>(toi)</small>' : r.friend ? ' <small class="wb-friend">ami</small>' : ''}</b>${levelBadge(r.level || 1, 'xs')}</div>
      <div class="lb-bar"><i style="width:${Math.max(3, Math.round((r.hours / max) * 100))}%"></i></div>
      <b class="lb-val">${hrs(r.hours)}</b>
    </div>`;
  let body;
  if (!w) body = '<div class="skeleton" style="height:220px"></div>';
  else if (w.offline) body = `<div class="wb-empty">${I.trophy || ''}<div><b>Connecte-toi pour voir le classement</b><span>Le classement réunit tous les joueurs de Linkgeek. Connecte-toi avec Google pour y participer.</span></div><button class="ghost" data-goto-account>Se connecter</button></div>`;
  else if (w.error === 'rules') body = '<p class="news-empty">Le classement n\'est pas encore activé sur le serveur.</p>';
  else if (w.error) body = '<p class="news-empty">Impossible de charger le classement pour le moment.</p>';
  else if (!w.rows.length) {
    // nobody has played yet: the podium is drawn anyway, every place still to take
    const free = [['La première place est libre', 'Lance un jeu pour la prendre'], ['Place libre', 'Tes amis peuvent aussi y entrer'], ['Place libre', 'Le classement repart chaque lundi']];
    body = `<div class="wb-pod">${free.map(([t, s], i) => `<div class="wb-pl p${i + 1}"><b>${i + 1}</b><div><span>${t}</span><small>${s}</small></div></div>`).join('')}${w.enabled ? `<div class="wb-pl me"><b>–</b><div><span class="wb-me-n"><span translate="no">${esc((state.profile && state.profile.name) || 'Moi')}</span><small>(toi)</small></span><small><span translate="no">${hrs(w.myHours || 0)}</span> <span>cette semaine</span></small></div><em>Lance un jeu pour entrer au classement</em></div>` : ''}</div>`;
  }
  else {
    const max = Math.max(1, ...w.rows.map((r) => r.hours));
    const SLOTS = 5; // always 5 places on the podium, the empty ones are still to take
    body = w.rows.slice(0, SLOTS).map((r, i) => row(r, i + 1, max)).join('');
    for (let i = w.rows.length; i < SLOTS; i++) body += `<div class="lb-row free"><span class="lb-rank">${i + 1}</span><div class="f-avatar free-av"></div><div class="lb-name"><span>Place libre</span></div><div class="lb-bar"></div><b class="lb-val">—</b></div>`;
    const meIdx = w.rows.findIndex((r) => r.me);
    if (meIdx >= SLOTS) body += `<div class="wb-sep">···</div>${row(w.rows[meIdx], meIdx + 1, max)}`;
    if (w.enabled && !w.rows.some((r) => r.me)) {
      body += w.myHours > 0 && w.myRank
        ? `<div class="wb-sep">···</div>${row({ me: true, name: (state.profile && state.profile.name) || 'Moi', level: state.profile && state.profile.level ? state.profile.level.level : 1, frame: state.profile && state.profile.frame, hours: w.myHours }, w.myRank, max)}`
        : '<p class="wb-note">Tu n\'as pas encore joué cette semaine : lance un jeu pour entrer dans le classement.</p>';
    }
  }
  const scope = state.boardScope || 'world';
  const cc = (w && w.country) || (state.settings && state.settings.region) || 'FR';
  const tabs = `<div class="segmented sm wb-scope"><button class="${scope === 'world' ? 'active' : ''}" data-board-scope="world">🌍 Monde</button><button class="${scope === 'country' ? 'active' : ''}" data-board-scope="country">📍 <span translate="no">${esc(countryName(cc))}</span></button></div>`;
  return homeCard('board', { title: 'Classement général de la semaine', sub: esc(sub), act: `<div class="wb-head-act">${tabs}${w && !w.offline ? '<button class="link" data-board-refresh>Actualiser</button>' : ''}</div>` },
    `<div class="lb wb">${body}</div>
    ${w && !w.enabled ? '<p class="lb-note">Tu as choisi de ne pas apparaître dans le classement (Paramètres → Général).</p>' : ''}`);
}

/* ---- Settings → Account: link the Discord account (Linkgeek rank = role on the Discord server) ---- */
const DISCORD_INVITE = 'https://discord.gg/brQ5WKAyNe';
async function loadDiscordLink() {
  if (state.discordLinkLoading) return;
  state.discordLinkLoading = true;
  try { state.discordLink = await api.discordLinkStatus(); } catch { state.discordLink = { error: true }; }
  state.discordLinkLoading = false;
  if (state.view === 'settings' && state.settingsTab === 'account') render(true);
}
// while a code is waiting to be typed on Discord, check every 8 s whether the bot used it
setInterval(() => {
  const d = state.discordLink;
  if (d && d.code && !document.hidden && state.view === 'settings' && state.settingsTab === 'account') loadDiscordLink();
}, 8000);
function discordLinkBlock() {
  const d = state.discordLink;
  if (!d) { loadDiscordLink(); return ''; }
  const head = `<div><b>${DISCORD_IC}Compte Discord</b><span>Lie ton compte Discord : ton rang Linkgeek (Bronze, Or, Diamant, Master…) devient un rôle sur le serveur Discord de Linkgeek, mis à jour tout seul quand tu montes de niveau.</span></div>`;
  if (d.error) return `<div class="set-discord">${head}<button class="ghost" data-dlink="refresh">Réessayer</button></div>`;
  if (d.linked) {
    return `<div class="set-discord linked">${head}
      <div class="dl-state"><span class="chip live">✓ Lié</span><b translate="no">${esc(d.linked.name || 'Discord')}</b>
        <button class="ghost" data-dlink="unlink">Délier</button></div></div>`;
  }
  if (d.code) {
    return `<div class="set-discord">${head}
      <ol class="dl-steps">
        <li><a href="${DISCORD_INVITE}" target="_blank" rel="noopener">Rejoins le serveur Discord de Linkgeek</a></li>
        <li>Dans n'importe quel salon, tape <b>/lier</b> puis ce code :</li>
      </ol>
      <div class="dl-code"><b translate="no">${esc(d.code)}</b><button class="ghost" data-dlink="copy">Copier</button></div>
      <p class="set-note">Le code est valable 15 minutes. Cette page se met à jour toute seule une fois le compte lié.</p></div>`;
  }
  return `<div class="set-discord">${head}<button class="btn-play sm" data-dlink="start">${DISCORD_IC}Lier mon compte Discord</button></div>`;
}
const DISCORD_IC = '<svg class="dc-ic" viewBox="0 0 24 24"><path fill-rule="evenodd" d="M19.3 5.3A16.6 16.6 0 0 0 15.2 4l-.5 1a15.4 15.4 0 0 0-5.4 0L8.8 4a16.6 16.6 0 0 0-4.1 1.3C2.1 9.2 1.4 13 1.8 16.7a16.7 16.7 0 0 0 5 2.5l1-1.6a10.8 10.8 0 0 1-1.6-.8l.4-.3a11.9 11.9 0 0 0 10.8 0l.4.3c-.5.3-1 .6-1.6.8l1 1.6a16.6 16.6 0 0 0 5-2.5c.5-4.3-.8-8.1-2.9-11.4zM8.7 14.5c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2z"/></svg>';
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-dlink]');
  if (!b) return;
  const a = b.dataset.dlink;
  try {
    if (a === 'refresh') return loadDiscordLink();
    if (a === 'copy') { await navigator.clipboard.writeText(state.discordLink.code); return toast('Code copié : colle-le après /lier sur Discord'); }
    if (a === 'start') state.discordLink = await api.discordLinkStart();
    if (a === 'unlink') { state.discordLink = await api.discordUnlink(); toast('Compte Discord délié : tes rôles de rang seront retirés'); }
    render(true);
  } catch (err) { toast(errMsg(err), true); }
});

/* ---- Home: "À savoir" — the first piece of news in large, the next ones listed beside it ---- */
const pctOf = (v, g) => Math.max(0, Math.min(100, g ? (v / g) * 100 : 0));
function infoSlides() {
  const out = [];
  const s = state.shop;
  // daily wheel
  if (s && s.wheel) {
    if (s.wheel.free) out.push({ icon: COIN, cls: 'gold', kicker: 'Roulette du jour', title: 'Ton tour gratuit t\'attend', text: 'Geek Coins, XP ou un thème au hasard : tente ta chance dans la Boutique.', nav: 'shop', cta: 'Tourner la roue' });
    else {
      const left = Math.max(0, s.wheel.nextAt - Date.now());
      out.push({ icon: COIN, cls: 'gold', kicker: 'Roulette du jour', title: `Prochain tour dans ${Math.floor(left / 3600000)} h ${String(Math.floor(left / 60000) % 60).padStart(2, '0')} min`, text: 'Tu as déjà tourné la roue aujourd\'hui. Reviens après 1 h du matin !', nav: 'shop' });
    }
  }
  // challenges
  const c = state.chal;
  if (c && c.daily) {
    const todo = c.daily.items.filter((x) => !x.doneAt);
    if (todo.length) {
      const best = [...todo].sort((a, b) => pctOf(b.value, b.goal) - pctOf(a.value, a.goal))[0];
      out.push({ icon: CH_ICONS[best.icon] || I.bolt, cls: 'violet', kicker: `${todo.length} défi${todo.length > 1 ? 's' : ''} du jour à terminer`, title: best.title, text: `${fmtGoal(best.value, best.unit)} / ${fmtGoal(best.goal, best.unit)} · +${best.xp} XP`, pct: pctOf(best.value, best.goal), nav: 'challenges' });
    } else out.push({ icon: I.bolt, cls: 'green', kicker: 'Défis du jour', title: 'Tous terminés, bravo 🎉', text: 'De nouveaux défis arrivent à 1 h du matin.', nav: 'challenges' });
    const wk = c.weekly && c.weekly.items.filter((x) => !x.doneAt).sort((a, b) => pctOf(b.value, b.goal) - pctOf(a.value, a.goal))[0];
    if (wk) out.push({ icon: CH_ICONS[wk.icon] || I.calendar, cls: 'blue', kicker: 'Défi de la semaine', title: wk.title, text: `${fmtGoal(wk.value, wk.unit)} / ${fmtGoal(wk.goal, wk.unit)} · +${wk.xp} XP`, pct: pctOf(wk.value, wk.goal), nav: 'challenges' });
  }
  // closest achievement tier
  const a = state.ach && state.ach.items && state.ach.items
    .filter((it) => it.tier < 1 && !it.hidden && it.kind !== 'ultimate')
    .map((it) => ({ it, next: it.tiers[0], p: pctOf(it.value, it.tiers[0].goal) }))
    .filter((x) => x.p < 100).sort((x, y) => y.p - x.p)[0];
  if (a) out.push({ icon: `<span class="info-trophy">${trophySvg(a.it.rarity, a.it.icon)}</span>`, cls: a.it.rarity, kicker: `Trophée ${a.next.name} · +${a.next.points} pts`, title: a.it.name, text: `${fmtAch(a.it.value, a.it.unit)} / ${fmtAch(a.next.goal, a.it.unit)} · encore ${fmtAch(Math.max(0, a.next.goal - a.it.value), a.it.unit)}`, pct: a.p, nav: 'achievements' });
  // level
  const lv = state.profile && state.profile.level;
  if (lv && lv.max) out.push({ icon: levelBadge(lv.level, 'sm'), cls: 'gold', kicker: `Niveau ${lv.level} · ${lv.rankName}`, title: 'Niveau maximum atteint 👑', text: 'Tu es au sommet ! Les défis te rapportent toujours des Geek Coins.', pct: 100, nav: 'challenges' });
  else if (lv) out.push({ icon: levelBadge(lv.level, 'sm'), cls: 'violet', kicker: `Niveau ${lv.level} · ${lv.rankName}`, title: `Encore ${(lv.needed - lv.into).toLocaleString('fr-FR')} XP pour le niveau ${lv.level + 1}`, text: lv.nextRank ? `Badge ${lv.nextRank.name} et son contour au niveau ${lv.nextRank.level}.` : 'Tu as atteint le rang le plus haut !', pct: pctOf(lv.into, lv.needed), nav: 'challenges' });
  // closest profile title
  const t = s && (s.titles || []).filter((x) => !x.unlockedAt && x.goal).sort((x, y) => pctOf(y.value, y.goal) - pctOf(x.value, x.goal))[0];
  if (t) out.push({ icon: '🏷️', cls: 'gold', kicker: 'Titre à débloquer', title: `« ${t.name} »`, text: t.desc || '', meta: `${t.value} / ${t.goal}`, pct: pctOf(t.value, t.goal), nav: 'profile' });
  // weekly leaderboard
  const w = state.weekly;
  if (w && !w.offline && w.enabled && w.myRank) out.push({ icon: I.trophy, cls: 'gold', kicker: 'Classement de la semaine', title: w.myRank === 1 ? 'Tu es 1er cette semaine 🥇' : `Tu es ${w.myRank}e cette semaine`, text: `${String(w.myHours).replace('.', ',')} h de jeu depuis lundi.` });
  // friends
  const fr = state.friends && state.friends.friends;
  if (fr) {
    const on = fr.filter((f) => friendState(f) !== 'offline').length;
    const req = (state.friends.requests || []).length;
    if (req) out.push({ icon: I.user || '👋', cls: 'green', kicker: 'Amis', title: `${req} demande${req > 1 ? 's' : ''} d'ami en attente`, text: 'Accepte-les depuis l\'onglet Amis.', nav: 'friends' });
    else if (on) out.push({ icon: '👥', cls: 'green', kicker: 'Amis', title: `${on} ami${on > 1 ? 's' : ''} en ligne`, text: 'Va voir à quoi ils jouent.', nav: 'friends' });
  }
  return out;
}
const infoBar = (sl) => (sl.pct !== undefined ? `<div class="info-bar"><i style="width:${sl.pct.toFixed(1)}%"></i></div>` : '');
function infoPanel() {
  const slides = infoSlides();
  const f = slides[0];
  const rest = slides.slice(1, 5);
  const body = !f ? '<p class="news-empty">Rien de neuf pour l\'instant.</p>' : `<div class="info-a">
      <div class="info-f ${esc(f.cls || '')} ${f.nav ? 'go' : ''}" ${f.nav ? `data-nav="${f.nav}"` : ''}>
        <div class="info-ic ${esc(f.cls || '')}">${f.icon}</div>
        <small class="info-k">${esc(f.kicker)}</small>
        <b class="info-t">${esc(f.title)}</b>
        <span class="info-x">${esc(f.text)}</span>
        ${f.meta ? `<span class="info-m">${esc(f.meta)}</span>` : ''}
        ${infoBar(f)}
        ${f.cta ? `<span class="info-cta"><span>${esc(f.cta)}</span> →</span>` : ''}
      </div>
      ${rest.length ? `<div class="info-l">${rest.map((sl) => `<div class="info-r ${esc(sl.cls || '')} ${sl.nav ? 'go' : ''}" ${sl.nav ? `data-nav="${sl.nav}"` : ''}>
          <div class="info-ic ${esc(sl.cls || '')}">${sl.icon}</div>
          <div class="info-rt"><small class="info-k">${esc(sl.kicker)}</small><b>${esc(sl.title)}</b>${infoBar(sl)}</div>
          ${sl.nav ? '<svg class="info-ch" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>' : ''}
        </div>`).join('')}</div>` : ''}
    </div>`;
  return homeCard('info', { title: 'À savoir', sub: 'Les infos du moment, mises à jour en direct' }, body);
}
/* ---- Home: player profile & recommendations ---- */
function playerProfilePanel() {
  const r = state.reco;
  const prof = r && r.profile;
  return `<section class="section home-col">
    <div class="section-head"><div><h2>Ton profil de joueur</h2><div class="sub">${prof && prof.games ? `D'après ton temps de jeu sur ${prof.games} jeu${prof.games > 1 ? 'x' : ''}` : 'Calculé à partir de tes jeux'}</div></div></div>
    <div class="panel player-prof">
      ${!prof ? '<div class="skeleton" style="height:180px"></div>'
        : !prof.families.length ? '<p class="news-empty">Joue un peu, et Linkgeek découvrira tes genres préférés (il faut connaître les étiquettes de tes jeux, ça arrive dans quelques instants).</p>'
        : prof.families.map((f, i) => `<div class="pp-row">
            <div class="pp-label"><b>${esc(f.name)}</b><span>${f.pct} %</span></div>
            <div class="pp-bar"><i style="width:${Math.max(4, Math.round((f.pct / prof.families[0].pct) * 100))}%;opacity:${1 - i * 0.12}"></i></div>
          </div>`).join('')}
    </div>
  </section>`;
}

function recoSection() {
  const r = state.reco;
  const items = (r && r.result && r.result.items) || [];
  const loading = !r || (!items.length && !r.failed);
  return homeCard('reco', { title: 'Recommandés pour toi', sub: 'Jeux Steam populaires dans tes genres préférés, que tu n\'as pas encore', act: `<button class="link" data-reco-refresh>${state.recoLoading ? 'Recherche…' : 'Actualiser'}</button>` },
    `${items.length ? `<div class="reco-grid hc-pad">${items.map((it) => `<a class="reco-card" href="${esc(it.url)}" target="_blank" title="Voir ${esc(it.name)} sur Steam">
        <div class="reco-img"><img src="${esc(it.header)}" alt="" loading="lazy">
          ${it.discount ? `<span class="reco-promo">−${it.discount} %</span>` : ''}</div>
        <div class="reco-body">
          <b>${esc(it.name)}</b>
          <div class="reco-why">${it.because.map((b) => `<span>${esc(b)}</span>`).join('')}</div>
          <div class="reco-foot">
            <span class="reco-rate" title="Évaluations positives sur Steam">👍 ${it.rating} %</span>
            <span class="reco-price">${it.free ? 'Gratuit' : it.price ? `${it.discount && it.initial ? `<s>${esc(it.initial)}</s>` : ''}<b>${esc(it.price)}</b>` : ''}</span>
          </div>
        </div>
      </a>`).join('')}</div>`
      : `<div class="reco-empty">${loading ? '<span class="spinner"></span>Linkgeek cherche des jeux qui te correspondent…' : 'Pas de recommandation pour le moment : réessaie plus tard (il faut une connexion Internet).'}</div>`}`);
}

async function loadReco(force = false) {
  try {
    if (force) { state.recoLoading = true; render(true); }
    state.reco = force ? await api.refreshReco() : await api.getReco();
    if (!force && state.reco && !state.reco.result && !state.recoAsked) {
      state.recoAsked = true; // first time: compute in the background
      api.refreshReco().then((r) => { state.reco = r; if (state.view === 'home') renderSoon(); }).catch(() => { state.reco.failed = true; });
    }
  } catch { state.reco = { ...(state.reco || {}), failed: true }; }
  state.recoLoading = false;
  if (state.view === 'home') renderSoon();
}

function playButton(g) {
  return state.running.has(g.id)
    ? `<button class="btn-play running">${I.bolt.replace('<svg', '<svg style="fill:none;stroke:currentColor;stroke-width:1.8"')}En cours d'exécution</button>`
    : `<button class="btn-play" data-launch="${esc(g.id)}">${I.play}Jouer</button>`;
}

function loadingView() {
  return `<div class="page"><div class="skeleton" style="height:420px"></div><div class="grid" style="margin-top:34px">${'<div class="skeleton" style="aspect-ratio:2/3"></div>'.repeat(6)}</div></div>`;
}

function emptyLibrary() {
  return `<div class="page"><div class="empty" style="margin-top:80px"><b>Aucun jeu détecté</b>Linkgeek scanne Steam, Epic Games, Xbox / Game Pass, Microsoft Store, Battle.net, Ubisoft Connect, EA app et GOG.<br>Tu peux aussi ajouter un jeu à la main.<br><br><button class="btn-play" data-add>${I.play}Ajouter un jeu</button></div></div>`;
}

/* ---- Library: grid or list view (remembered on this PC) ---- */
const VIEW_ICONS = {
  grid: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>',
  list: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="4" height="4" rx="1"/><rect x="4" y="15" width="4" height="4" rx="1"/><path d="M11 7h9M11 17h9"/></svg>',
};
function libView() {
  if (!state.libView) { try { state.libView = localStorage.getItem('linkgeek-libview') === 'list' ? 'list' : 'grid'; } catch { state.libView = 'grid'; } }
  return state.libView;
}
function setLibView(v) {
  state.libView = v === 'list' ? 'list' : 'grid';
  try { localStorage.setItem('linkgeek-libview', state.libView); } catch { /* ignore */ }
  render(true);
}

function libraryList(list) {
  const head = (key, label, cls = '') => `<div class="ll-h ${cls} ${key ? 'sortable' : ''} ${state.sort === key ? 'on' : ''}" ${key ? `data-lib-sort="${key}"` : ''}>${label}${state.sort === key ? '<span class="arrow">↓</span>' : ''}</div>`;
  return `<div class="lib-list">
    <div class="ll-row ll-head">
      ${head('name', 'Titre', 'll-title')}${head('', 'Plateforme')}${head('playtime', 'Temps de jeu', 'num')}${head('recent', 'Dernière partie', 'num')}${head('size', 'Taille', 'num')}<div></div>
    </div>
    ${list.map((g) => {
      const running = state.running.has(g.id);
      return `<div class="ll-row ll-game ${running ? 'running' : ''}" data-open="${esc(g.id)}" tabindex="0">
        <div class="ll-title">
          <div class="ll-cover">${coverHtml(g, 'thumb')}${g.newsNew && !running ? '<i class="ll-new" title="Une mise à jour ou une annonce est sortie depuis ta dernière partie"></i>' : ''}</div>
          <div class="ll-name"><b title="${esc(g.name)}">${esc(g.name)}</b>
            ${running ? '<span class="ll-run">● En cours</span>' : `<button class="ll-launch" data-launch="${esc(g.id)}">${I.play}Lancer</button>`}</div>
        </div>
        <div class="ll-src"><span class="dot ${g.source}"></span>${esc((SOURCES[g.source] || {}).label || g.source)}</div>
        <div class="num">${g.playtimeSec ? esc(playLabel(g)) : `<span class="ll-dim" ${OWN_PLAYTIME.has(g.source) ? '' : `title="${esc(NOT_YET_TIP)}"`}>${OWN_PLAYTIME.has(g.source) ? '—' : NOT_YET_TRACKED}</span>`}</div>
        <div class="num">${running ? '<span class="ll-run">Maintenant</span>' : g.lastPlayed ? esc(fmtAgo(g.lastPlayed)) : '<span class="ll-dim">Jamais</span>'}</div>
        <div class="num">${g.sizeBytes ? fmtSize(g.sizeBytes) : '<span class="ll-dim">—</span>'}</div>
        <div class="ll-actions">
          <button class="ll-ico ${g.favorite ? 'on' : ''}" data-fav="${esc(g.id)}" title="Favori">${I.star}</button>
          <button class="ll-ico" data-open="${esc(g.id)}" title="Détails">⋯</button>
        </div>
      </div>`;
    }).join('')}
  </div>`;
}

function viewLibrary() {
  const all = visibleGames();
  const list = filteredGames();
  const count = (s) => (s === 'all' ? all.length : s === 'fav' ? all.filter((g) => g.favorite).length : all.filter((g) => g.source === s).length);
  const tabs = [['all', 'Tous'], ['fav', 'Favoris'], ...Object.entries(SOURCES).map(([k, v]) => [k, v.label])]
    .filter(([k]) => k === 'all' || count(k) > 0);

  return `
  <div class="page">
    <div class="page-head">
      <div><h1>Ma bibliothèque</h1><div class="sub">${all.length} jeux · ${fmtHours(totals(all).time)} de jeu · ${fmtSize(totals(all).size)}</div></div>
      <div class="search lib-search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="lib-q" placeholder="Rechercher un jeu…" value="${esc(state.q)}" autocomplete="off" spellcheck="false">${state.q ? `<button class="lib-q-clear" data-lib-q-clear title="Effacer la recherche">×</button>` : ''}</div>
    </div>
    <div class="toolbar">
      <div class="segmented">
        ${tabs.map(([k, label]) => `<button class="${state.source === k ? 'active' : ''}" data-source="${k}">${SOURCES[k] ? `<span class="dot ${k}"></span>` : ''}${label}<span class="n">${count(k)}</span></button>`).join('')}
      </div>
      <div class="spacer"></div>
      ${state.q ? `<span class="result-count">« ${esc(state.q)} » · ${list.length} résultat${list.length > 1 ? 's' : ''}</span>` : ''}
      <div class="segmented sm view-switch" role="group" aria-label="Affichage">
        <button class="${libView() === 'grid' ? 'active' : ''}" data-lib-view="grid" title="Affichage en grille">${VIEW_ICONS.grid}</button>
        <button class="${libView() === 'list' ? 'active' : ''}" data-lib-view="list" title="Affichage en liste">${VIEW_ICONS.list}</button>
      </div>
      <button class="toggle ${state.showHidden ? 'on' : ''}" data-toggle-hidden>${state.showHidden ? I.eye : I.eyeOff}Masqués</button>
      <select class="select" id="sort">
        <option value="recent" ${state.sort === 'recent' ? 'selected' : ''}>Utilisation la plus récente</option>
        <option value="name" ${state.sort === 'name' ? 'selected' : ''}>Nom (A → Z)</option>
        <option value="playtime" ${state.sort === 'playtime' ? 'selected' : ''}>Temps de jeu</option>
        <option value="size" ${state.sort === 'size' ? 'selected' : ''}>Taille sur le disque</option>
        <option value="added" ${state.sort === 'added' ? 'selected' : ''}>Ajouts récents</option>
      </select>
    </div>
    ${(() => { const n = duplicateGroups().length; return n ? `<button class="dup-banner" data-dup-open>${I.layers}<span><b>${n} jeu${n > 1 ? 'x' : ''} en double</b> installé${n > 1 ? 's' : ''} sur plusieurs plateformes</span><i>Choisir lequel garder →</i></button>` : ''; })()}
    <div class="col-bar">
      <span class="col-label">${I.layers}Collections</span>
      ${Object.entries(state.collections).map(([id, c]) => {
        const n = all.filter((g) => (g.collections || []).includes(id)).length;
        return `<button class="col-chip ${state.collection === id ? 'active' : ''}" data-col="${esc(id)}">${esc(c.name)}<span class="n">${n}</span></button>`;
      }).join('')}
      <button class="col-chip add" data-col-new title="Créer une collection">＋ Nouvelle</button>
      ${state.collection && state.collections[state.collection] ? `<span class="spacer"></span>
        <button class="link" data-col-rename="${esc(state.collection)}">Renommer</button>
        <button class="link danger" data-col-del="${esc(state.collection)}">Supprimer la collection</button>` : ''}
    </div>
    ${list.length ? (libView() === 'list' ? libraryList(list) : `<div class="grid">${list.map(gameCard).join('')}</div>`) : state.collection ? `<div class="empty"><b>Collection vide</b>Ouvre un jeu puis utilise « Collections » pour l'y ranger.</div>` : `<div class="empty"><b>Aucun jeu trouvé</b>Essaie un autre filtre ou une autre recherche.</div>`}
  </div>`;
}

function viewGame() {
  const g = byId(state.gameId);
  if (!g) { state.view = state.prevView; return render(); }
  const sessions = (state.stats ? state.stats.sessions : []).filter((s) => s.gameId === g.id);
  const avg = sessions.length ? sessions.reduce((a, s) => a + (s.end - s.start), 0) / sessions.length / 1000 : 0;
  const hero = g.hero || (g.source === 'steam' ? g.header : null);
  const blur = !g.hero || g.coverStyle === 'square';

  return `
  <div style="animation:fade .25s ease">
    <section class="detail-hero">
      <div class="hero-bg ${blur ? 'blur' : ''}" style="background-image:url('${esc(hero || g.cover || '')}')"></div>
      <button class="btn-glass back" data-back>${I.back}Retour</button>
      <div class="detail-top">
        ${coverHtml(g)}
        <div class="txt">
          <span class="chip"><span class="dot ${g.source}"></span>${esc(g.sourceLabel)}</span>
          ${state.running.has(g.id) ? '<span class="chip live" style="margin-left:6px">En cours</span>' : ''}
          <h1>${esc(g.name)}</h1>
          <div class="publisher">${esc(g.publisher || '')}</div>
          <div class="actions">
            ${playButton(g)}
            ${typeof compGameActions === 'function' ? compGameActions(g) : ''}
            <button class="btn-glass square ${g.favorite ? 'on' : ''}" data-fav="${esc(g.id)}" title="Favori">${I.star}</button>
            <button class="btn-glass square" data-folder="${esc(g.id)}" title="Ouvrir le dossier">${I.folder}</button>
            <button class="btn-glass square danger" data-uninstall="${esc(g.id)}" title="Désinstaller">${I.trash}</button>
          </div>
        </div>
      </div>
    </section>

    <div class="detail-body">
      <div>
        <div class="stat-tiles">
          ${g.source === 'steam' || g.playtimeSec
            ? kpi(I.clock, 'Temps de jeu', fmtTime(g.playtimeSec), g.source === 'steam' ? 'Données Steam + suivi Linkgeek' : 'Suivi par Linkgeek')
            : kpi(I.clock, 'Temps de jeu', 'Pas encore joué', 'Compté quand Linkgeek est ouvert')}
          ${kpi(I.calendar, 'Dernière session', fmtAgo(g.lastPlayed), g.lastPlayed ? new Date(g.lastPlayed).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : '')}
          ${kpi(I.disk, 'Taille sur le disque', g.sizeBytes ? fmtSize(g.sizeBytes) : 'Calcul…', g.installDir ? 'Disque ' + g.installDir.slice(0, 2) : '')}
        </div>
        <div class="panel" style="margin-top:16px">
          <div class="gs-link"><h2>Activité — 30 derniers jours</h2><button class="ghost sm" data-game-stats="${esc(g.id)}">Toutes les statistiques</button></div>
          ${activityChart(sessions, 30)}
          <div class="kv" style="margin-top:16px;flex-direction:row;gap:28px">
            <div style="flex-direction:column;gap:2px"><span>Sessions suivies</span><b style="text-align:left">${sessions.length}</b></div>
            <div style="flex-direction:column;gap:2px"><span>Durée moyenne</span><b style="text-align:left">${avg ? fmtTime(avg) : '—'}</b></div>
          </div>
        </div>
        ${newsPanel(g)}
        ${g.description ? `<div class="panel" style="margin-top:16px"><h2>Description</h2><p>${esc(g.description)}</p></div>` : ''}
      </div>
      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="panel">
          <h2>Informations</h2>
          <div class="kv">
            <div><span>Plateforme</span><b>${esc(g.sourceLabel)}</b></div>
            ${g.publisher ? `<div><span>Éditeur</span><b>${esc(g.publisher)}</b></div>` : ''}
            <div><span>Taille</span><b>${fmtSize(g.sizeBytes)}</b></div>
            <div><span>Temps de jeu</span><b>${esc(g.source === 'steam' || g.playtimeSec ? fmtTime(g.playtimeSec) : NOT_YET_TRACKED)}</b></div>
          </div>
          ${g.installDir ? `<div class="path" style="margin-top:14px">${esc(g.installDir)}</div>` : ''}
        </div>
        <div class="panel">
          <h2>Collections</h2>
          <div class="col-pick">
            ${Object.entries(state.collections).map(([id, c]) => {
              const on = (g.collections || []).includes(id);
              return `<button class="col-chip ${on ? 'active' : ''}" data-col-toggle="${esc(id)}" data-gid="${esc(g.id)}">${on ? '✓ ' : ''}${esc(c.name)}</button>`;
            }).join('')}
            <button class="col-chip add" data-col-new data-gid="${esc(g.id)}">＋ Nouvelle</button>
          </div>
        </div>
        <div class="panel">
          <h2>Genre</h2>
          <div class="col-pick">
            ${[['fps', 'Tir'], ['survival', 'Survie'], ['adventure', 'Aventure / RPG'], ['builder', 'Gestion / Simulation'], ['racing', 'Course / Sport']].map(([k, l]) => {
              const on = (g.genres || []).includes(k);
              return `<button class="col-chip ${on ? 'active' : ''}" data-genre="${k}" data-gid="${esc(g.id)}">${on ? '✓ ' : ''}${l}</button>`;
            }).join('')}
          </div>
          <p class="genre-note">${g.genresCustom ? `Choisi par toi · <button class="link" data-genre-reset="${esc(g.id)}">revenir à la détection automatique</button>` : 'Détecté automatiquement · compte pour les titres de la Boutique'}</p>
        </div>
        <div class="panel" style="padding:10px">
          <div class="menu-list">
            <button data-soc-invite="" data-game="${esc(g.id)}">${INVITE_IC}Inviter un ami à jouer</button>
            <button data-folder="${esc(g.id)}">${I.folder}Ouvrir le dossier d'installation</button>
            ${g.storeUrl ? `<button data-store="${esc(g.id)}">${I.ext}Page du magasin</button>` : ''}
            <button data-rename="${esc(g.id)}">${I.edit}Renommer</button>
            <button data-cover="${esc(g.id)}">${I.image}Choisir la jaquette</button>
            <button data-hide="${esc(g.id)}">${g.hidden ? I.eye : I.eyeOff}${g.hidden ? 'Afficher dans la bibliothèque' : 'Masquer de la bibliothèque'}</button>
            ${g.source === 'manual' ? `<button class="danger" data-remove="${esc(g.id)}">${I.trash}Retirer de Linkgeek</button>` : ''}
            <button data-dnd-game="${esc(g.id)}" title="Pendant ce jeu, aucune notification d'amis (réglage « Ne pas déranger » → Parties classées)">${DND_ICON}${(state.settings && (state.settings.dndGames || []).includes(g.id)) ? '✓ Partie classée : ne pas déranger' : 'Partie classée : ne pas déranger'}</button>
            <button class="danger" data-uninstall="${esc(g.id)}">${I.trash}Désinstaller…</button>
          </div>
        </div>
      </div>
    </div>
  </div>`;
}

/* ---------------- Game news (Steam announcements) ---------------- */
const fmtNewsDate = (ms) => new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

function newsPanel(g) {
  const n = state.news[g.id];
  const head = '<h2 class="news-h">Nouveautés</h2>';
  if (g.source !== 'steam') {
    const q = `https://www.google.com/search?q=${encodeURIComponent(`${g.name} patch notes`)}`;
    return `<div class="panel news-panel" style="margin-top:16px">${head}
      <p class="news-empty">Les nouveautés automatiques ne sont disponibles que pour les jeux Steam : ${esc(g.sourceLabel)} ne les publie pas.</p>
      <div class="set-actions">${g.storeUrl ? `<button class="ghost" data-store="${esc(g.id)}">${I.ext}Voir sur le site du jeu</button>` : ''}<a class="ghost btn-link" href="${esc(q)}" target="_blank">${I.ext}Chercher les notes de mise à jour</a></div>
    </div>`;
  }
  if (!n) return `<div class="panel news-panel" style="margin-top:16px">${head}<div class="skeleton" style="height:120px"></div></div>`;
  if (!n.items.length) return `<div class="panel news-panel" style="margin-top:16px">${head}<p class="news-empty">Aucune annonce officielle récente pour ce jeu.</p></div>`;
  return `<div class="panel news-panel" style="margin-top:16px">${head}
    <div class="news-list">${n.items.map((it, i) => {
      const fresh = g.lastPlayed && it.date > g.lastPlayed;
      const open = state.newsOpen === it.id;
      return `<article class="news-item ${open ? 'open' : ''}">
        ${it.image ? `<img class="news-img" src="${esc(it.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
        <div class="news-meta">${it.patch ? '<span class="chip patch">Mise à jour</span>' : '<span class="chip">Annonce</span>'}${fresh ? '<span class="chip news">Nouveau</span>' : ''}<span>${esc(fmtNewsDate(it.date))}</span></div>
        <h3>${esc(it.title)}</h3>
        ${open ? `<div class="news-text">${esc(it.text)}</div>` : `<p class="news-sum">${esc(it.summary)}</p>`}
        <div class="news-actions">
          ${it.text.length > 320 ? `<button class="link" data-news-toggle="${esc(it.id)}">${open ? 'Réduire' : 'Lire la suite'}</button>` : ''}
          <a class="link" href="${esc(it.url)}" target="_blank">Voir sur Steam ${I.ext}</a>
        </div>
      </article>${i < n.items.length - 1 ? '' : ''}`;
    }).join('')}</div>
  </div>`;
}

async function loadNews(id) {
  try {
    state.news[id] = await api.getNews(id);
    if (state.view === 'game' && state.gameId === id) renderSoon();
    const g = byId(id);
    if (g && g.newsNew) { await api.markNewsSeen(id); } // opening the game page clears the "Nouveau" badge
  } catch (e) { console.error(e); }
}

async function loadRecentNews() {
  try { state.recentNews = await api.getRecentNews(); if (state.view === 'home') renderSoon(); } catch { /* ignore */ }
}

function recentNewsSection() {
  const list = (state.recentNews || []).filter((x) => byId(x.gameId)).slice(0, 6); // 6 = the 3 × 2 grid of cards on the home page
  return homeCard('news', { title: 'Mises à jour récentes', sub: 'Annonces officielles de tes jeux Steam', act: '<button class="link" data-news-refresh>Actualiser</button>' },
    `<div class="news-compact">${list.length ? list.map((x) => {
      const g = byId(x.gameId);
      return `<button class="nc-row" data-open="${esc(g.id)}">
        <img src="${esc(g.header || heroSrc(g) || g.cover || '')}" alt="" loading="lazy">
        <div><span class="nc-game">${esc(g.name)}${x.isNew ? '<span class="chip news">Nouveau</span>' : ''}</span><b>${esc(x.item.title)}</b><small>${esc(fmtAgo(x.item.date))}</small></div>
      </button>`;
    }).join('') : `<p class="news-empty">${state.recentNews ? 'Aucune annonce ces 30 derniers jours.' : 'Chargement des annonces…'}</p>`}</div>`);
}

function activityChart(sessions, days) {
  const day0 = new Date(); day0.setHours(0, 0, 0, 0);
  const buckets = Array.from({ length: days }, (_, i) => {
    const d = new Date(day0); d.setDate(d.getDate() - (days - 1 - i));
    return { d, sec: 0 };
  });
  const startMs = buckets[0].d.getTime();
  for (const s of sessions) {
    if (s.end < startMs) continue;
    const idx = Math.floor((new Date(s.start).setHours(0, 0, 0, 0) - startMs) / 86400000);
    if (idx >= 0 && idx < days) buckets[idx].sec += (s.end - s.start) / 1000;
  }
  const max = Math.max(...buckets.map((b) => b.sec), 1);
  if (!sessions.length) {
    return `<div class="empty" style="padding:34px 20px"><b>Pas encore de sessions suivies</b>Laisse Linkgeek tourner (il reste dans la barre des tâches) : chaque partie sera enregistrée automatiquement, quel que soit le launcher utilisé.</div>`;
  }
  return `<div class="columns">${buckets.map((b, i) => `
    <div class="col">
      <div class="tip">${fmtDayNum(b.d)} ·${b.sec ? fmtTime(b.sec) : 'aucune session'}</div>
      <div class="c ${b.sec ? '' : 'zero'}" style="height:${b.sec ? Math.max(4, (b.sec / max) * 100) : 2}%"></div>
      <label>${i % Math.ceil(days / 10) === 0 || i === days - 1 ? b.d.getDate() : '&nbsp;'}</label>
    </div>`).join('')}</div>`;
}

/* ---------------- Statistics helpers ----------------
 * Only Steam reports its own playtime. For every other platform Linkgeek only
 * knows the sessions it tracked itself: "0 h" there means "not played with Linkgeek open yet"
 * (the tracking is on; it starts counting at the next game). */
const OWN_PLAYTIME = new Set(['steam']);
const NOT_YET_TRACKED = 'Pas encore joué avec Linkgeek';
const NOT_YET_TIP = 'Le temps de jeu se compte dès que tu joues avec Linkgeek ouvert (ce launcher ne partage pas son historique).';
function playLabel(g, empty = 'Pas encore joué') {
  if (OWN_PLAYTIME.has(g.source)) return fmtTime(g.playtimeSec, empty);
  return g.playtimeSec ? `${fmtTime(g.playtimeSec)} suivies` : NOT_YET_TRACKED;
}
const DAYS_FR = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const mondayOf = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
/** ms played between a and b (sessions cut at the edges, running games included). */
function playedBetween(sessions, a, b) {
  let ms = 0;
  for (const s of sessions) { const x = Math.max(s.start, a); const y = Math.min(s.end, b); if (y > x) ms += y - x; }
  return ms;
}
function allSessions() {
  const now = Date.now();
  const list = [...((state.stats && state.stats.sessions) || [])];
  for (const id of state.running) list.push({ gameId: id, start: state.runningSince && state.runningSince[id] ? state.runningSince[id] : now, end: now });
  return list;
}
/** Minutes per weekday (Mon=0) x hour, over the last `weeks` weeks. */
function heatGrid(sessions, weeks = 12) {
  const grid = Array.from({ length: 7 }, () => new Array(24).fill(0));
  const from = Date.now() - weeks * 7 * 86400000;
  for (const s of sessions) {
    let t = Math.max(s.start, from);
    while (t < s.end) {
      const d = new Date(t);
      const next = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime();
      const part = Math.min(next, s.end) - t;
      grid[(d.getDay() + 6) % 7][d.getHours()] += part / 60000;
      t = next;
    }
  }
  return grid;
}
function heatmapPanel(sessions, weeks = 12, label = '12 dernières semaines') {
  const g = heatGrid(sessions, weeks);
  const max = Math.max(...g.flat());
  if (max < 1) return '<div class="empty">Joue un peu avec Linkgeek ouvert : la grille se remplira avec tes horaires de jeu.</div>';
  const days = g.map((row) => row.reduce((a, v) => a + v, 0));
  const favD = days.indexOf(Math.max(...days));
  const m = (v) => (v >= 60 ? `${Math.floor(v / 60)} h ${String(Math.round(v % 60)).padStart(2, '0')}` : `${Math.round(v)} min`);
  return `<div class="heat">
      <div class="heat-hours"><span></span>${g[0].map((_, h) => `<span>${h % 3 === 0 ? `${h} h` : ''}</span>`).join('')}</div>
      ${g.map((row, d) => `<div class="heat-row"><span class="heat-day">${DAYS_FR[d].slice(0, 3)}.</span>${row.map((v, h) => `<i style="--v:${(v / max).toFixed(3)}" title="${DAYS_FR[d]} ${h} h : ${v ? m(v) : 'rien'} (${label})"></i>`).join('')}</div>`).join('')}
    </div>
    <div class="heat-facts">
      <div><span>Jour le plus actif</span><b class="cap">${DAYS_FR[favD]}</b></div>
      <div class="heat-scale"><span>Moins</span>${[0.08, 0.3, 0.55, 0.8, 1].map((v) => `<i style="--v:${v}"></i>`).join('')}<span>Plus</span></div>
    </div>`;
}
function cmpCard(label, now, before, hint) {
  const h = (ms) => (ms ? fmtTime(ms / 1000) : '0 h');
  let delta = '';
  if (before > 60000) {
    const pct = Math.round(((now - before) / before) * 100);
    delta = `<span class="cmp-d ${pct > 0 ? 'up' : pct < 0 ? 'down' : ''}">${pct > 0 ? '↑' : pct < 0 ? '↓' : '='} ${Math.abs(pct)} %</span>`;
  } else if (now > 60000) delta = '<span class="cmp-d up">nouveau</span>';
  return `<div class="cmp"><span class="cmp-l">${esc(label)}</span><div class="cmp-v"><b>${h(now)}</b>${delta}</div><small><span>${esc(hint)}</span> : <span>${h(before)}</span></small></div>`;
}
function comparisonsPanel(sessions) {
  const now = Date.now();
  const w0 = mondayOf(now);
  const m0 = new Date(now); m0.setHours(0, 0, 0, 0); m0.setDate(1);
  const pm0 = new Date(m0); pm0.setMonth(pm0.getMonth() - 1);
  const pmEnd = Math.min(m0.getTime(), pm0.getTime() + (now - m0.getTime()));
  const week = playedBetween(sessions, w0, now);
  const month = playedBetween(sessions, m0.getTime(), now);
  let friends = '';
  if (state.cmpFriends) {
    const wk = currentWeekKey();
    const list = ((state.friends && state.friends.friends) || []).filter((f) => f.card && f.card.week === wk && LGTime.entryOk(f.card, wk, 'weekHours'));
    if (!list.length) friends = '<div class="cmp-friends"><span>Pas encore de données de tes amis pour cette semaine.</span></div>';
    else {
      const avg = list.reduce((a, f) => a + cardWeek(f.card), 0) / list.length;
      const mine = week / 3600000;
      const pct = avg > 0 ? Math.round(((mine - avg) / avg) * 100) : null;
      const txt = pct === null ? `Tes amis n'ont pas encore joué cette semaine, toi ${fmtTime(week / 1000) || '0 h'}.`
        : pct === 0 ? 'Tu as joué autant que la moyenne de tes amis cette semaine.'
          : `Tu as joué ${Math.abs(pct)} % de ${pct > 0 ? 'plus' : 'moins'} que la moyenne de tes amis cette semaine.`;
      friends = `<div class="cmp-friends ${pct > 0 ? 'up' : pct < 0 ? 'down' : ''}"><b>${esc(txt)}</b><span>Moyenne de ${list.length} ami${list.length > 1 ? 's' : ''} : ${String(Math.round(avg * 10) / 10).replace('.', ',')} h · toi : ${String(Math.round(mine * 10) / 10).replace('.', ',')} h</span></div>`;
    }
  }
  return `<div class="cmps">
      ${cmpCard('Cette semaine', week, playedBetween(sessions, w0 - 7 * 86400000, now - 7 * 86400000), 'Même moment la semaine dernière')}
      ${cmpCard('Ce mois-ci', month, playedBetween(sessions, pm0.getTime(), pmEnd), `Même moment en ${MONTHS_FR[pm0.getMonth()]}`)}
    </div>
    <label class="cmp-toggle"><button class="switch ${state.cmpFriends ? 'on' : ''}" data-cmp-friends role="switch" aria-checked="${!!state.cmpFriends}"><i></i></button>Comparer avec mes amis</label>
    ${friends}`;
}
function statsRecords(r) {
  if (!r) return '';
  const card = (icon, label, value, sub) => `<div class="srec"><div class="srec-ic">${icon}</div><span>${esc(label)}</span><b title="${esc(value)}">${esc(value)}</b><small title="${esc(sub)}">${esc(sub)}</small></div>`;
  const lg = r.longest && byId(r.longest.gameId);
  const nw = r.newest && byId(r.newest.gameId);
  const dt = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  return `<div class="srecs">
      ${card(I.bolt, 'Session la plus longue', r.longest ? fmtDur(r.longest.ms) : '—', r.longest ? `${lg ? lg.name : 'Jeu supprimé'} · ${dt(r.longest.at)}` : 'Pas encore de session suivie')}
      ${card(I.calendar, 'Plus longue série', `${r.streak.best} jour${r.streak.best > 1 ? 's' : ''}`, r.streak.current ? `Série en cours : ${r.streak.current} jour${r.streak.current > 1 ? 's' : ''}` : 'Aucune série en cours')}
      ${card(I.clock, 'Jour le plus joué', r.bestDay ? fmtDur(r.bestDay.ms) : '—', r.bestDay ? dt(r.bestDay.at) : 'Pas encore de session suivie')}
      ${card(I.star, 'Dernier jeu découvert', nw ? nw.name : '—', nw ? `Ajouté le ${dt(r.newest.at)}` : r.period ? 'Aucun nouveau jeu sur cette période' : 'Aucun nouveau jeu depuis l\'installation')}
    </div>`;
}

/* ---------------- Linkgeek Wrapped ----------------
 * Animated recap of the year (in December / January), from the
 * sessions Linkgeek tracked, ending with a picture to save or copy. */
function wrappedPeriods() {
  const now = new Date();
  const list = [];
  const y = now.getMonth() === 11 ? now.getFullYear() : now.getMonth() === 0 ? now.getFullYear() - 1 : null;
  if (y) list.unshift({ key: 'year', label: `Mon année ${y}`, title: `ton année ${y}`, from: new Date(y, 0, 1).getTime(), to: Math.min(Date.now(), new Date(y + 1, 0, 1).getTime()), year: true });
  return list;
}
function wrappedButtons() {
  return `<button class="btn-glass wrap-btn" data-stats-export><span aria-hidden="true">📸</span><span>Exporter en image</span></button>`
    + wrappedPeriods().map((p, i) => `<button class="${p.year ? 'btn-play' : 'btn-glass'} wrap-btn" data-wrapped="${i}"><span aria-hidden="true">🎁</span><span>${esc(p.label)}</span></button>`).join('')
    + recapButton();
}

/* ---- Stats card to share (image drawn on a canvas: text and shapes only, so it can always be exported) ---- */
function statsCardData() {
  const games = visibleGames();
  const t = totals(games);
  const week = allSessions().filter((s) => s.end > Date.now() - 7 * 86400000).reduce((a, s) => a + (s.end - Math.max(s.start, Date.now() - 7 * 86400000)), 0);
  // playtime counted only while Linkgeek was open (not Steam's own counter)
  const trackedTotal = games.reduce((s, g) => s + (g.trackedSec || 0), 0);
  const top = [...games].filter((g) => g.trackedSec > 0).sort((x, y) => y.trackedSec - x.trackedSec).slice(0, 5);
  const p = state.profile || {};
  const a = state.ach || {};
  return {
    name: p.name || 'Joueur', level: p.level ? p.level.level : 1, rank: p.level ? p.level.rankName : '',
    hours: Math.round(trackedTotal / 3600), games: t.count, size: t.size, weekH: Math.round(week / 360000) / 10,
    ach: a.items ? `${a.items.filter((x) => x.tier >= 1 && x.kind !== 'ultimate').length}/${a.items.filter((x) => x.kind !== 'ultimate').length}` : null,
    top: top.map((g) => ({ name: g.name, h: Math.round(g.trackedSec / 3600), source: g.source })),
  };
}
function drawStatsCard(cv, d) {
  const x = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const F = '"Segoe UI", sans-serif';
  const bg = x.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0d0a22'); bg.addColorStop(0.5, '#171037'); bg.addColorStop(1, '#05222f');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const glow = (cx, cy, r, col) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, col); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.fillRect(0, 0, W, H); };
  glow(W - 120, 90, 560, 'rgba(10,132,255,.42)'); glow(100, H - 80, 560, 'rgba(100,210,255,.3)');
  const grad = x.createLinearGradient(80, 0, W - 80, 0); grad.addColorStop(0, '#5eb0ff'); grad.addColorStop(1, '#0a84ff');
  const fit = (s, max) => { let n = String(s); while (x.measureText(n).width > max && n.length > 2) n = n.slice(0, -1); return n === String(s) ? n : n.trim() + '…'; };
  // header: level hexagon + name
  const hx = 150, hy = 170, hr = 72;
  x.beginPath(); for (let i = 0; i < 6; i++) { const an = Math.PI / 3 * i - Math.PI / 2; x[i ? 'lineTo' : 'moveTo'](hx + hr * Math.cos(an), hy + hr * Math.sin(an)); } x.closePath();
  x.fillStyle = grad; x.fill();
  x.fillStyle = '#fff'; x.font = `900 ${d.level >= 100 ? 50 : 58}px ${F}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(d.level), hx, hy + 2);
  x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  x.fillStyle = 'rgba(255,255,255,.65)'; x.font = `700 28px ${F}`; x.fillText('MES STATS LINKGEEK', 260, 130);
  x.fillStyle = '#fff'; x.font = `800 64px ${F}`; x.fillText(fit(d.name, W - 340), 260, 198);
  x.fillStyle = 'rgba(255,255,255,.7)'; x.font = `600 30px ${F}`; x.fillText(fit(`Niveau ${d.level} · ${d.rank}`, W - 340), 260, 244);
  // big number
  x.fillStyle = grad; x.font = `900 200px ${F}`;
  const hs = d.hours.toLocaleString('fr-FR');
  x.fillText(hs, 74, 470);
  const w = x.measureText(hs).width;
  x.fillStyle = '#fff'; x.font = `700 54px ${F}`; x.fillText('heures de jeu', 96 + w, 420);
  x.fillStyle = 'rgba(255,255,255,.6)'; x.font = `600 28px ${F}`; x.fillText('suivies par Linkgeek', 98 + w, 462);
  // tiles
  const tiles = [['Jeux', String(d.games)], ['Cette semaine', `${String(d.weekH).replace('.', ',')} h`], ['Succès', d.ach || '—'], ['Niveau', String(d.level || 1)]];
  tiles.forEach(([k, v], i) => {
    const tx = 80 + (i % 2) * 470, ty = 530 + Math.floor(i / 2) * 150;
    x.fillStyle = 'rgba(255,255,255,.07)'; x.beginPath(); x.roundRect(tx, ty, 450, 130, 24); x.fill();
    x.fillStyle = 'rgba(255,255,255,.6)'; x.font = `600 26px ${F}`; x.fillText(k.toUpperCase(), tx + 32, ty + 48);
    x.fillStyle = '#fff'; x.font = `800 48px ${F}`; x.fillText(v, tx + 32, ty + 104);
  });
  // top games
  const ty0 = 870;
  x.fillStyle = '#fff'; x.font = `800 40px ${F}`; x.fillText('Mes jeux les plus joués', 80, ty0);
  const max = Math.max(1, ...d.top.map((g) => g.h));
  d.top.forEach((g, i) => {
    const y = ty0 + 40 + i * 74;
    x.fillStyle = 'rgba(255,255,255,.06)'; x.beginPath(); x.roundRect(80, y, 920, 60, 16); x.fill();
    x.fillStyle = 'rgba(167,139,250,.28)'; x.beginPath(); x.roundRect(80, y, Math.max(60, 920 * (g.h / max)), 60, 16); x.fill();
    x.fillStyle = grad; x.font = `900 32px ${F}`; x.fillText(String(i + 1), 104, y + 41);
    x.fillStyle = '#fff'; x.font = `600 30px ${F}`; x.fillText(fit(g.name, 640), 150, y + 40);
    x.fillStyle = 'rgba(255,255,255,.8)'; x.textAlign = 'right'; x.fillText(`${g.h.toLocaleString('fr-FR')} h`, 980, y + 40); x.textAlign = 'left';
  });
  if (!d.top.length) { x.fillStyle = 'rgba(255,255,255,.6)'; x.font = `500 30px ${F}`; x.fillText('Pas encore de temps de jeu enregistré.', 80, ty0 + 70); }
  x.fillStyle = 'rgba(255,255,255,.5)'; x.font = `600 26px ${F}`;
  x.fillText(new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }), 80, H - 50);
  x.textAlign = 'right'; x.fillText('linkgeek', W - 80, H - 50); x.textAlign = 'left';
}
/** Window with a 1080 x 1350 picture to copy or save (stats, player type). draw(canvas) may be async. */
function imageModal({ title, intro, file, draw }) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-bg"><div class="modal sx-modal">
    <div class="ep-head"><h2>${esc(title)}</h2><button class="ep-x" data-sx="close" title="Fermer">✕</button></div>
    <p class="dup-intro">${esc(intro)}</p>
    <canvas class="sx-canvas" width="1080" height="1350"></canvas>
    <div class="row"><button class="ghost" data-sx="copy">Copier</button><button class="primary" data-sx="save">Enregistrer l'image</button></div>
  </div></div>`;
  const cv = root.querySelector('.sx-canvas');
  const ready = Promise.resolve().then(() => draw(cv)).catch(() => {});
  root.onclick = async (e) => {
    const b = e.target.closest('[data-sx]');
    if (!b) { if (e.target.classList.contains('modal-bg')) root.innerHTML = ''; return; }
    const a = b.dataset.sx;
    if (a === 'close') { root.innerHTML = ''; return; }
    await ready;
    const url = cv.toDataURL('image/png');
    try {
      if (a === 'save') { const f = await api.saveImage(url, file); if (f) toast('Image enregistrée'); }
      if (a === 'copy') { await api.copyImage(url); toast('Image copiée : colle-la où tu veux (Ctrl+V)'); }
    } catch (err) { toast(errMsg(err), true); }
  };
}
function statsExportModal() {
  const d = statsCardData();
  imageModal({ title: '📸 Exporter mes stats', intro: 'Une image de tes stats, prête à partager sur les réseaux (format portrait 1080 × 1350).', file: `Linkgeek-stats-${d.name}`, draw: (cv) => drawStatsCard(cv, d) });
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-stats-export]')) return;
  statsExportModal();
});
function recapData(p) {
  const ss = allSessions().filter((s) => s.end > p.from && s.start < p.to).map((s) => ({ ...s, start: Math.max(s.start, p.from), end: Math.min(s.end, p.to) }));
  const per = {};
  const days = new Map();
  let longest = null;
  for (const s of ss) {
    per[s.gameId] = (per[s.gameId] || 0) + s.end - s.start;
    if (!longest || s.end - s.start > longest.ms) longest = { ms: s.end - s.start, gameId: s.gameId };
    for (let t = LGTime.dayStart(s.start); t < s.end; t = LGTime.nextDay(t)) { // days from 1:00 to 1:00, like the recap of the month
      const part = Math.min(s.end, LGTime.nextDay(t)) - Math.max(s.start, t);
      if (part > 0) days.set(t, (days.get(t) || 0) + part);
    }
  }
  const total = Object.values(per).reduce((a, v) => a + v, 0);
  const top = Object.entries(per).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, ms]) => ({ game: byId(id), name: (byId(id) || {}).name || 'Jeu supprimé', ms }));
  const bestDay = [...days].sort((a, b) => b[1] - a[1])[0];
  const grid = Array.from({ length: 7 }, () => new Array(24).fill(0));
  for (const s of ss) for (let t = s.start; t < s.end;) { const d = new Date(t); const nx = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime(); grid[(d.getDay() + 6) % 7][d.getHours()] += Math.min(nx, s.end) - t; t = nx; }
  const hours = new Array(24).fill(0).map((_, h) => grid.reduce((a, r) => a + r[h], 0));
  const dsum = grid.map((r) => r.reduce((a, v) => a + v, 0));
  const fam = state.reco && state.reco.profile && state.reco.profile.families && state.reco.profile.families[0];
  return {
    total, sessions: ss.length, games: Object.keys(per).length, days: days.size, top, longest,
    bestDay: bestDay ? { at: bestDay[0] + 12 * 3600000, ms: bestDay[1] } : null,
    favHour: total ? hours.indexOf(Math.max(...hours)) : null, favDay: total ? dsum.indexOf(Math.max(...dsum)) : null,
    genre: fam ? fam.name : null,
  };
}
/** « 18 sessions · 12 jours · 3 jeux », in the language of the interface. */
const recapCounts = (sessions, days, games) => [`${sessions} session${sessions > 1 ? 's' : ''}`, `${days} jour${days > 1 ? 's' : ''}`, `${games} jeu${games > 1 ? 'x' : ''}`].map((t) => trPart(t)).join(' · ');
function wrappedSlides(p, d) {
  const h = (ms) => Math.round(ms / 3600000).toLocaleString('fr-FR');
  const name = (state.profile && state.profile.name) || 'Joueur';
  if (d.total < 60000) return [{ cls: 's1', html: `<small>Linkgeek Wrapped</small><h1>Pas encore assez de parties</h1><p>Linkgeek n'a suivi aucune session sur ${esc(p.title)}. Laisse-le ouvert quand tu joues et reviens le mois prochain !</p>` }];
  const g1 = d.top[0];
  const out = [
    { cls: 's1', html: `<small>Linkgeek Wrapped</small><h1>${esc(name)}, voici ${esc(p.title)} 🎮</h1><p>Prêt à revoir tes parties ?</p>` },
    { cls: 's2', html: `<small>Ton temps de jeu</small><div class="w-big">${h(d.total)}<span>h</span></div><p translate="no">${esc(recapCounts(d.sessions, d.days, d.games))}</p>` },
  ];
  if (g1) out.push({ cls: 's3', bg: g1.game ? heroSrc(g1.game) : null, html: `<small>Ton jeu n°1</small><h1>${esc(g1.name)}</h1><div class="w-big sm">${h(g1.ms)}<span>h</span></div><p>soit ${Math.round((g1.ms / d.total) * 100)} % de ton temps de jeu</p>` });
  if (d.top.length > 1) out.push({ cls: 's4', html: `<small>Ton top ${d.top.length}</small><ol class="w-top">${d.top.map((x, i) => `<li style="--i:${i}"><span>${i + 1}</span>${x.game ? coverHtml(x.game, 'thumb') : ''}<b>${esc(x.name)}</b><em>${h(x.ms)} h</em></li>`).join('')}</ol>` });
  if (d.genre) out.push({ cls: 's5', html: `<small>Ton genre préféré</small><h1 class="w-grad">${esc(d.genre)}</h1><p>D'après tout ton temps de jeu</p>` });
  out.push({ cls: 's6', html: `<small>Tes records</small><div class="w-recs">
      ${d.longest ? `<div><span>Session la plus longue</span><b>${esc(fmtDur(d.longest.ms))}</b><em>${esc((byId(d.longest.gameId) || {}).name || '')}</em></div>` : ''}
      ${d.bestDay ? `<div><span>Ta plus grosse journée</span><b>${esc(fmtDur(d.bestDay.ms))}</b><em>le ${new Date(d.bestDay.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</em></div>` : ''}
    </div>` });
  if (d.favHour !== null) out.push({ cls: 's7', html: `<small>Tes habitudes</small><h1>Tu joues surtout le <span class="w-grad">${DAYS_FR[d.favDay]}</span>, vers <span class="w-grad">${d.favHour} h</span></h1>` });
  out.push({ cls: 's8', share: true, html: `<small>À partager</small><h1>Ton récap en image</h1><canvas class="w-canvas" width="1080" height="1350"></canvas>
    <div class="w-actions"><button class="btn-play" data-w="save">Enregistrer l'image</button><button class="btn-glass" data-w="copy">Copier</button></div>` });
  return out;
}
function drawShare(cv, p, d) {
  const x = cv.getContext('2d');
  const W = 1080, H = 1350;
  const bg = x.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#120a2a'); bg.addColorStop(0.55, '#1b0f3d'); bg.addColorStop(1, '#062a3a');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const glow = (cx, cy, r, c) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, c); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.fillRect(0, 0, W, H); };
  glow(900, 120, 520, 'rgba(10,132,255,.45)'); glow(120, 1250, 520, 'rgba(100,210,255,.32)');
  const grad = x.createLinearGradient(80, 0, 1000, 0); grad.addColorStop(0, '#5eb0ff'); grad.addColorStop(1, '#0a84ff');
  x.textBaseline = 'alphabetic';
  x.fillStyle = 'rgba(255,255,255,.7)'; x.font = '700 34px "Segoe UI", sans-serif';
  x.fillText('LINKGEEK WRAPPED', 80, 120);
  x.fillStyle = '#fff'; x.font = '800 64px "Segoe UI", sans-serif';
  x.fillText(capFirst(trPart(p.title)), 80, 200);
  x.fillStyle = grad; x.font = '900 220px "Segoe UI", sans-serif';
  const hrs = String(Math.round(d.total / 3600000));
  x.fillText(hrs, 70, 440);
  const w = x.measureText(hrs).width;
  x.fillStyle = '#fff'; x.font = '700 60px "Segoe UI", sans-serif'; x.fillText(trPart('heures de jeu'), 90 + w, 430);
  x.fillStyle = 'rgba(255,255,255,.75)'; x.font = '500 36px "Segoe UI", sans-serif';
  x.fillText(recapCounts(d.sessions, d.days, d.games), 80, 500);
  x.fillStyle = '#fff'; x.font = '800 44px "Segoe UI", sans-serif'; x.fillText(trPart('Mon top 5'), 80, 610);
  d.top.forEach((t, i) => {
    const y = 680 + i * 78;
    x.fillStyle = 'rgba(255,255,255,.08)'; x.beginPath(); x.roundRect(80, y - 50, 920, 66, 18); x.fill();
    x.fillStyle = grad; x.font = '900 40px "Segoe UI", sans-serif'; x.fillText(String(i + 1), 108, y);
    x.fillStyle = '#fff'; x.font = '600 36px "Segoe UI", sans-serif';
    let n = t.name; while (x.measureText(n).width > 640 && n.length > 3) n = n.slice(0, -2);
    x.fillText(n === t.name ? n : n + '…', 170, y);
    x.fillStyle = 'rgba(255,255,255,.7)'; x.textAlign = 'right'; x.fillText(`${Math.round(t.ms / 3600000)} h`, 975, y); x.textAlign = 'left';
  });
  const facts = [d.genre && [trPart('Genre préféré'), trPart(d.genre)], d.longest && [trPart('Session record'), trPart(fmtDur(d.longest.ms))], d.favHour !== null && [trPart('Moment préféré'), `${trPart(DAYS_FR[d.favDay])}, ${trPart(`${d.favHour} h`)}`]].filter(Boolean);
  facts.forEach(([k, v], i) => {
    const y = 1130 + Math.floor(i / 2) * 0; const xx = 80 + i * 320;
    x.fillStyle = 'rgba(255,255,255,.6)'; x.font = '600 26px "Segoe UI", sans-serif'; x.fillText(k.toUpperCase(), xx, y);
    x.fillStyle = '#fff'; x.font = '800 34px "Segoe UI", sans-serif';
    let s = String(v); const full = s;
    while (x.measureText(s + '…').width > 290 && s.length > 3) s = s.slice(0, -1);
    x.fillText(s === full ? s : s.trim() + '…', xx, y + 48);
  });
  x.fillStyle = 'rgba(255,255,255,.55)'; x.font = '600 28px "Segoe UI", sans-serif';
  x.fillText(trPart('{name} sur Linkgeek').replace('{name}', () => (state.profile && state.profile.name) || trPart('Joueur')), 80, 1290);
}
function openWrapped(i) {
  const p = wrappedPeriods()[i];
  if (!p) return;
  const d = recapData(p);
  playWrapped(wrappedSlides(p, d), { label: 'Linkgeek Wrapped', file: `Linkgeek-recap-${p.title}`, draw: (cv) => drawShare(cv, p, d) });
}
/** The slides one after the other, like a story: arrows, click on the sides, Escape. The last one draws the picture to share. */
function playWrapped(slides, { label, file, draw }) {
  const root = $('#modal-root');
  let idx = 0; let timer = null;
  const show = (n) => {
    // the recap was replaced (another window, a page change…): stop its timer and keyboard shortcuts
    if (!root.querySelector('.wrapped .w-stage')) { clearTimeout(timer); document.removeEventListener('keydown', key); return; }
    idx = Math.max(0, Math.min(slides.length - 1, n));
    const s = slides[idx];
    root.querySelector('.w-stage').innerHTML = `<div class="w-slide ${s.cls}"${s.vars ? ` style="${s.vars}"` : ''}>${s.bg ? `<div class="w-bg" style="background-image:url('${esc(s.bg)}')"></div>` : ''}<div class="w-in">${s.html}</div></div>`;
    root.querySelectorAll('.w-prog i').forEach((b, k) => { b.className = k < idx ? 'done' : k === idx ? (s.share ? 'done' : 'on') : ''; });
    root.querySelector('.wrapped').classList.toggle('share', !!s.share);
    clearTimeout(timer);
    if (s.share) draw(root.querySelector('.w-canvas')); else timer = setTimeout(() => show(idx + 1), 5500);
  };
  root.innerHTML = `<div class="modal-bg w-bg-root"><div class="wrapped" role="dialog" aria-label="${esc(label)}">
    <div class="w-prog">${slides.map(() => '<i></i>').join('')}</div>
    <button class="w-close" data-w="close" title="Fermer">✕</button>
    <div class="w-stage"></div>
    <button class="w-nav prev" data-w="prev" aria-label="Précédent"></button><button class="w-nav next" data-w="next" aria-label="Suivant"></button>
  </div></div>`;
  const close = () => { clearTimeout(timer); root.innerHTML = ''; root.onclick = null; document.removeEventListener('keydown', key); };
  const key = (e) => {
    if (!root.querySelector('.wrapped')) { clearTimeout(timer); document.removeEventListener('keydown', key); return; }
    if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') show(idx + 1); if (e.key === 'ArrowLeft') show(idx - 1);
  };
  document.addEventListener('keydown', key);
  root.onclick = async (e) => {
    if (e.target.classList.contains('w-bg-root')) return close();
    const b = e.target.closest('[data-w]');
    if (!b) return;
    const a = b.dataset.w;
    if (a === 'close') return close();
    if (a === 'next') return show(idx + 1);
    if (a === 'prev') return show(idx - 1);
    const url = root.querySelector('.w-canvas').toDataURL('image/png');
    try {
      if (a === 'save') { const f = await api.saveImage(url, file); if (f) toast('Image enregistrée'); }
      if (a === 'copy') { await api.copyImage(url); toast('Image copiée : colle-la où tu veux (Ctrl+V)'); }
    } catch (err) { toast(errMsg(err), true); }
  };
  show(0);
}

/* ---- Récap du mois (src/recap.js): the same player, shorter ---- */
const RECAP_SEEN = 'lg-recap-seen';
const recapsData = () => (state.stats && state.stats.recaps) || null;
const recapFind = (key) => ((recapsData() || {}).list || []).find((r) => r.key === key);
const capFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const recapIsNew = (r) => { const info = recapsData(); return !!info && r.key === window.Recap.addMonths(info.now.key, -1) && (localStorage.getItem(RECAP_SEEN) || '') < r.key; };
/** Last month's recap, next to « Mon année » at the top of the page. */
function recapButton() {
  const info = recapsData(); const r = info && window.Recap && recapFind(window.Recap.addMonths(info.now.key, -1));
  if (!r) return '';
  const [y, m] = r.key.split('-').map(Number); const name = MONTHS_FR[m - 1];
  return `<button class="btn-glass wrap-btn${recapIsNew(r) ? ' is-new' : ''}" data-recap="${r.key}"><span aria-hidden="true">🎁</span><span>Récap ${/^[aeiouy]/.test(name) ? "d'" : 'de '}${name} ${y}</span></button>`;
}
/** « 42 h », or « 4 h 24 » below ten hours: digits large, units small. */
const recapBig = (ms) => { const all = Math.round(ms / 60000), h = all >= 600 ? Math.round(all / 60) : Math.floor(all / 60), min = all % 60; const u = (x) => trPart(`1 ${x}`).replace(/^1\s*/, '');
  return h >= 10 || !min ? `${h.toLocaleString(userLoc())}<span>${esc(u('h'))}</span>` : h ? `${h}<span>${esc(u('h'))}</span>${String(min).padStart(2, '0')}` : `${min}<span>${esc(u('min'))}</span>`; };
const recapDay = (at, o = { day: 'numeric', month: 'long' }) => { const lang = document.documentElement.lang || 'fr'; const t = new Date(at).toLocaleDateString(lang, o); return lang === 'fr' ? t.replace(/^1 /, '1er ') : t; };
const recapH = (ms) => (ms >= 35970000 ? moHours(Math.round(ms / 3600000)) : ms < 60000 ? moHours(0) : moDur(Math.round(ms / 60000) * 60));
/** The sentence and the date of the month's highlight. */
function recapMoment(r, mine = false) {
  const x = r.moment;
  return x ? { k: x.k, html: moText(x, mine), at: x.at, about: x.about }
    : { k: 'session', html: moFill(mine ? 'Ma plus longue session : {h} sur {game}' : 'Ta plus longue session : {h} sur {game}', { h: moDur(r.longest.ms / 1000), game: r.longest.name || trPart('Jeu supprimé') }), at: r.longest.at };
}
/** Compared with the month before: { tpl, val, up }. */
function recapDiff(r) {
  if (!r.prev) return null;
  const diff = r.total - r.prev.total; const month = ptMonth(r.prev.key, { month: 'long' });
  if (r.prev.total < 60000) return { html: moFill("Tu n'avais pas joué en {month}", { month }) };
  if (Math.abs(diff) < Math.max(900000, r.prev.total * 0.03)) return { html: moFill("Autant de jeu qu'en {month}", { month }) };
  return { html: moFill(diff > 0 ? "{h} de plus qu'en {month}" : "{h} de moins qu'en {month}", { h: recapH(Math.abs(diff)), month }) };
}
function recapSlides(r) {
  const P = window.PlayerType; const title = capFirst(ptMonth(r.key));
  const g1 = r.games[0]; const G = byId(g1.id); const T = r.type && P && P.BY_ID[r.type.id];
  const nm = (x) => esc(x.name || trPart('Jeu supprimé'));
  const out = [{ cls: 'm1', html: `<small>Ton récap du mois</small><h1 translate="no">${esc(title)}</h1><div class="w-big" translate="no">${recapBig(r.total)}</div>
      <p translate="no">${esc(recapCounts(r.sessions, r.days, r.count))}</p>
      ${r.since ? `<p class="w-note" translate="no">${moFill('Suivi par Linkgeek depuis le {date}', { date: recapDay(r.since) })}</p>` : ''}` }];
  const tall = G && G.coverStyle !== 'square' && coverSources(G)[0]; // a portrait cover fills the slide better than a wide banner
  out.push({ cls: 's3 m2', bg: tall || (G ? heroSrc(G) : null), html: `<small>Ton jeu du mois</small><h1 translate="no">${nm(g1)}</h1><div class="w-big sm" translate="no">${recapBig(g1.ms)}</div><p>soit ${Math.round((g1.ms / r.total) * 100)} % de ton temps de jeu</p>
      ${r.games.length > 1 ? `<ol class="w-top" start="2" translate="no">${r.games.slice(1, 3).map((x, i) => `<li style="--i:${i}"><span>${i + 2}</span>${byId(x.id) ? coverHtml(byId(x.id), 'thumb') : '<i class="thumb"></i>'}<b>${nm(x)}</b><em>${esc(recapH(x.ms))}</em></li>`).join('')}</ol>` : ''}` });
  if (T) out.push({ cls: 'm3', vars: `--p1:${T.c1};--p2:${T.c2}`, html: `<small>Ton type de joueur du mois</small><div class="w-art">${T.art}</div><h1>${esc(T.name)}</h1><p>${esc(T.line)}</p><div class="w-why">${P.reasons(r.type.facts).map((x) => `<span>${esc(x)}</span>`).join('')}</div>` });
  const mo = recapMoment(r); const [yy, mm, dd] = r.best.day.split('-').map(Number);
  out.push({ cls: 'm4', html: `<small>Ton moment fort</small><span class="w-mo" data-k="${mo.k}">${moChip(mo.k)}</span><h1 class="w-mt" translate="no">${mo.html}</h1><p translate="no">${esc(mo.about ? trPart('vers le {date}').replace('{date}', recapDay(mo.at)) : capFirst(recapDay(mo.at, { weekday: 'long', day: 'numeric', month: 'long' })))}</p>
      <div class="w-recs"><div>${LGTime.dayKey(mo.at) === r.best.day && ['session', 'hours'].includes(mo.k) // the same day twice says nothing
    ? `<span>En moyenne</span><b translate="no">${esc(recapH(r.total / r.days))}</b><em>par jour de jeu</em>`
    : `<span>Ta plus grosse journée</span><b translate="no">${esc(recapH(r.best.ms))}</b><em translate="no">${esc(capFirst(recapDay(new Date(yy, mm - 1, dd, 12), { weekday: 'long', day: 'numeric', month: 'long' })))}</em>`}</div></div>` });
  if (r.friends) out.push({ cls: 'm5', html: `<small>Avec tes amis</small><div class="w-big" translate="no">${recapBig(r.friends.ms)}</div><p>Compté quand Linkgeek est ouvert chez vous deux</p>
      <ol class="w-top" translate="no">${r.friends.top.map((f, i) => `<li style="--i:${i}"><span>${i + 1}</span><i class="w-ini">${esc((f.name || '?').slice(0, 1).toUpperCase())}</i><b>${esc(f.name)}<small>${esc(f.gameName)}</small></b><em>${esc(recapH(f.ms))}</em></li>`).join('')}</ol>` });
  const df = recapDiff(r);
  if (df) {
    const max = Math.max(r.total, r.prev.total, 1); const bar = (key, ms, now) => `<div class="w-cmp${now ? ' now' : ''}" translate="no"><span>${esc(capFirst(ptMonth(key, { month: 'long' })))}</span><i><u style="--w:${((ms / max) * 100).toFixed(1)}%"></u></i><b>${esc(recapH(ms))}</b></div>`;
    out.push({ cls: 'm6', html: `<small>D'un mois à l'autre</small><h1 class="w-mt" translate="no">${df.html}</h1><div class="w-cmps">${bar(r.prev.key, r.prev.total)}${bar(r.key, r.total, true)}</div>
      <p translate="no">${moFill('Jours de jeu : {a}, contre {b} le mois d\u2019avant', { a: r.days, b: r.prev.days })}</p>` });
  }
  out.push({ cls: 's8', share: true, html: `<small>À partager</small><h1>Ton récap en image</h1><canvas class="w-canvas" width="1080" height="1350"></canvas>
    <div class="w-actions"><button class="btn-play" data-w="save">Enregistrer l'image</button><button class="btn-glass" data-w="copy">Copier</button></div>` });
  return out;
}
/** The picture to share: drawn with text and shapes only (no game artwork, so it can always be exported). */
async function drawRecapCard(cv, r) {
  const P = window.PlayerType; const T = r.type && P && P.BY_ID[r.type.id];
  const x = cv.getContext('2d'); const W = cv.width, H = cv.height; const tr = (s) => trPart(s) || s;
  const plain = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent; };
  try { await document.fonts.load('800 80px Outfit'); } catch { /* the system font is used */ }
  const F = 'Outfit, "Segoe UI", sans-serif'; const c1 = T ? T.c1 : '#8f7bff', c2 = T ? T.c2 : '#3a2bd6';
  const bg = x.createLinearGradient(0, 0, W * 0.5, H); bg.addColorStop(0, c1); bg.addColorStop(0.4, c2); bg.addColorStop(1, '#0b0d16');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const gl = x.createRadialGradient(W - 120, 120, 0, W - 120, 120, 640); gl.addColorStop(0, 'rgba(255,255,255,.2)'); gl.addColorStop(1, 'transparent'); x.fillStyle = gl; x.fillRect(0, 0, W, H);
  const text = (s, px, py, font, color, align = 'left', max = 0) => {
    x.font = font; x.fillStyle = color; x.textAlign = align; let t = String(s);
    if (max) while (x.measureText(t).width > max && t.length > 3) t = `${t.replace(/…$/, '').slice(0, -1).trimEnd()}…`;
    x.fillText(t, px, py); return x.measureText(t).width;
  };
  const wrap = (s, max) => { const out = []; let line = ''; for (const w of String(s).split(' ')) { const t = line ? `${line} ${w}` : w; if (line && x.measureText(t).width > max) { out.push(line); line = w; } else line = t; } if (line) out.push(line); return out; };
  x.textBaseline = 'alphabetic';
  text(tr('Mon récap du mois'), 70, 118, `700 32px ${F}`, 'rgba(255,255,255,.8)');
  text(capFirst(ptMonth(r.key)), 70, 200, `800 76px ${F}`, '#fff', 'left', W - 140);
  // the total, large
  const total = plain(recapBig(r.total).replace(/<span>/g, ' ').replace(/<\/span>/g, ' ')).trim();
  const w0 = text(total, 62, 420, `800 196px ${F}`, '#fff', 'left', W - 124);
  if (w0 < W - 480) text(tr('de jeu'), 62 + w0 + 28, 420, `700 54px ${F}`, 'rgba(255,255,255,.85)');
  text(recapCounts(r.sessions, r.days, r.count), 70, 484, `600 36px ${F}`, 'rgba(255,255,255,.82)');
  const df = recapDiff(r); let y = 540;
  if (df) {
    const t = plain(df.html); x.font = `700 32px ${F}`; const w = Math.min(W - 140, x.measureText(t).width + 56);
    x.fillStyle = 'rgba(255,255,255,.2)'; x.beginPath(); x.roundRect(70, 520, w, 62, 31); x.fill(); text(t, 98, 562, x.font, '#fff', 'left', w - 56); y = 618;
  }
  // the games
  const top = r.games.slice(0, 3);
  top.forEach((g, i) => {
    x.fillStyle = 'rgba(8,10,20,.34)'; x.beginPath(); x.roundRect(70, y, W - 140, 92, 26); x.fill();
    x.fillStyle = 'rgba(255,255,255,.2)'; x.save(); x.beginPath(); x.roundRect(70, y, W - 140, 92, 26); x.clip(); x.fillRect(70, y, (W - 140) * (g.ms / top[0].ms), 92); x.restore();
    text(String(i + 1), 104, y + 60, `800 40px ${F}`, '#fff');
    text(g.name || tr('Jeu supprimé'), 156, y + 59, `700 36px ${F}`, '#fff', 'left', 610);
    text(recapH(g.ms), W - 104, y + 59, `700 34px ${F}`, '#fff', 'right'); y += 106;
  });
  // type and highlight
  const mo = recapMoment(r, true);
  const rows = [T && [tr('Mon type de joueur'), tr(T.name)], [tr('Mon moment fort'), plain(mo.html)]].filter(Boolean);
  y += 26; const artW = T ? 250 : 0; const room = W - 140 - artW - (artW ? 30 : 0);
  if (T) {
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(T.art.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="250" height="250" '));
    try { await img.decode(); x.drawImage(img, W - 70 - artW, y + 20, artW, artW); } catch { /* no drawing */ }
  }
  for (const [k, v] of rows) {
    text(k, 70, y + 26, `700 27px ${F}`, 'rgba(255,255,255,.72)'); x.font = `800 38px ${F}`;
    const l = wrap(v, room).slice(0, 2); l.forEach((t, i) => text(t, 70, y + 72 + i * 44, `800 38px ${F}`, '#fff', 'left', room)); y += 72 + l.length * 44 + 8;
  }
  text((state.profile && state.profile.name) || 'Joueur', 70, H - 62, `700 30px ${F}`, 'rgba(255,255,255,.7)', 'left', 560);
  text('Linkgeek', W - 70, H - 62, `800 34px ${F}`, '#fff', 'right');
}
async function openRecap(key) {
  if (!recapFind(key)) { try { state.stats = await api.getStats(); } catch { /* not available */ } }
  const r = recapFind(key);
  if (!r) return;
  const fresh = recapIsNew(r);
  if (fresh) localStorage.setItem(RECAP_SEEN, r.key);
  playWrapped(recapSlides(r), { label: trPart('Récap du mois'), file: `Linkgeek-recap-${r.key}`, draw: (cv) => drawRecapCard(cv, r).catch(() => {}) });
  if (fresh) document.querySelectorAll('.is-new[data-recap], .rc-new').forEach((el) => (el.matches('.rc-new') ? el.remove() : el.classList.remove('is-new')));
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-recap]'); if (b) return openRecap(b.dataset.recap);
  if (e.target.closest('[data-recaps-all]')) { state.recapsAll = true; render(true); }
});
/** Archive in the overview: the month under way, then the past recaps. */
const RECAPS_SHOWN = 7;
function recapArchive() {
  const info = recapsData(); if (!info) return '';
  const P = window.PlayerType; const now = info.now; const ready = recapDay(now.ready);
  const short = now.ms < now.min;
  const list = state.recapsAll ? info.list : info.list.slice(0, RECAPS_SHOWN);
  const cur = `<div class="rc-tile rc-now"><span class="rc-m" translate="no">${esc(capFirst(ptMonth(now.key, { month: 'long' })))}</span><small>Mois en cours</small>
      <b class="rc-h" translate="no">${esc(recapH(now.ms))}</b><span class="rc-g" translate="no">${moFill(short ? 'Joue au moins 1 h avant le {date} pour avoir ton récap' : 'Récap prêt le {date}', { date: ready })}</span></div>`;
  const tile = (r) => {
    const g = r.games[0]; const G = byId(g.id); const T = r.type && P && P.BY_ID[r.type.id]; const art = G && heroSrc(G);
    return `<button class="rc-tile" data-recap="${r.key}" style="${T ? `--p1:${T.c1};--p2:${T.c2}` : ''}">${art ? `<i class="rc-bg" style="background-image:url('${esc(art)}')"></i>` : ''}
      <span class="rc-m" translate="no">${esc(capFirst(ptMonth(r.key, { month: 'long' })))} <em>${r.key.slice(0, 4)}</em></span>${recapIsNew(r) ? '<span class="rc-new">Nouveau</span>' : ''}${T ? `<span class="rc-t" title="${esc(trPart(T.name))}">${T.art}</span>` : ''}
      <b class="rc-h" translate="no">${esc(recapH(r.total))}</b><span class="rc-g" translate="no">${esc(g.name || trPart('Jeu supprimé'))}</span></button>`;
  };
  return `<section class="panel rc"><div class="sti-head"><h2>Tes récaps du mois</h2><small>Un nouveau récap chaque 1er du mois</small></div>
    <div class="rc-list">${cur}${list.map(tile).join('')}</div>${info.list.length > list.length ? '<button class="ghost mo-more" data-recaps-all>Voir tous les récaps</button>' : ''}</section>`;
}

/* ---- Statistics: one period for the whole page ----
 * « Depuis toujours » keeps Steam's own playtime; the other periods only count the
 * sessions Linkgeek tracked (Steam does not give its history day by day). */
const STATS_PERIODS = [['7', '7 jours'], ['30', '30 jours'], ['year', 'Cette année'], ['all', 'Depuis toujours']];
function statsPeriod() {
  const key = state.statsPeriod || 'all';
  const day0 = new Date(); day0.setHours(0, 0, 0, 0);
  if (key === '7') return { key, from: day0.getTime() - 6 * 86400000, label: '7 derniers jours', days: 7 };
  if (key === '30') return { key, from: day0.getTime() - 29 * 86400000, label: '30 derniers jours', days: 30 };
  if (key === 'year') { const y0 = new Date(day0.getFullYear(), 0, 1).getTime(); return { key, from: y0, label: 'cette année', days: Math.round((day0.getTime() - y0) / 86400000) + 1 }; }
  return { key, from: null, label: 'depuis toujours', days: 30 };
}
/** Sessions cut to the period. */
const clipSessions = (list, from) => list.filter((s) => s.end > from).map((s) => ({ ...s, start: Math.max(s.start, from) }));
/** Records computed in the window, from the sessions of the period. */
function periodRecords(ss, from, newest) {
  let longest = null;
  const perDay = new Map();
  for (const s of ss) {
    if (!longest || s.end - s.start > longest.ms) longest = { ms: s.end - s.start, gameId: s.gameId, at: s.start };
    for (let t = new Date(s.start).setHours(0, 0, 0, 0); t < s.end; t = new Date(t + 36 * 3600000).setHours(0, 0, 0, 0)) {
      const part = Math.min(s.end, new Date(t + 36 * 3600000).setHours(0, 0, 0, 0)) - Math.max(s.start, t);
      if (part > 0) perDay.set(t, (perDay.get(t) || 0) + part);
    }
  }
  const days = [...perDay.keys()].sort((x, y) => x - y);
  let best = 0, run = 0, prev = null;
  for (const t of days) { run = prev !== null && Math.round((t - prev) / 86400000) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = t; }
  const today = new Date().setHours(0, 0, 0, 0);
  let current = 0;
  for (let t = perDay.has(today) ? today : today - 86400000; perDay.has(t); t = new Date(t - 43200000).setHours(0, 0, 0, 0)) current++;
  const [bd, bms] = [...perDay].sort((x, y) => y[1] - x[1])[0] || [];
  return {
    longest: longest && longest.ms >= 60000 ? longest : null,
    streak: { best, current },
    bestDay: bms >= 60000 ? { at: bd, ms: bms } : null,
    newest: newest && newest.at >= from ? newest : null,
    period: true,
  };
}
/** Played time per week since `from` (for « Cette année »). */
function activityWeeks(sessions, from) {
  const w0 = mondayOf(from);
  const n = Math.max(1, Math.ceil((Date.now() - w0) / (7 * 86400000)));
  const weeks = Array.from({ length: n }, (_, i) => ({ at: w0 + i * 7 * 86400000, sec: 0 }));
  for (const s of sessions) {
    const i = Math.floor((mondayOf(s.start) - w0) / (7 * 86400000));
    if (i >= 0 && i < n) weeks[i].sec += (s.end - s.start) / 1000;
  }
  if (!sessions.length) return '<div class="empty" style="padding:34px 20px"><b>Aucune session suivie cette année</b>Chaque partie lancée avec Linkgeek ouvert sera comptée ici.</div>';
  const max = Math.max(...weeks.map((w) => w.sec), 1);
  return `<div class="columns">${weeks.map((w, i) => `
    <div class="col">
      <div class="tip">Semaine du ${fmtDayNum(new Date(w.at))} ·${w.sec ? fmtTime(w.sec) : 'aucune session'}</div>
      <div class="c ${w.sec ? '' : 'zero'}" style="height:${w.sec ? Math.max(4, (w.sec / max) * 100) : 2}%"></div>
      <label>${i % Math.ceil(n / 10) === 0 || i === n - 1 ? new Date(w.at).getDate() + '/' + (new Date(w.at).getMonth() + 1) : '&nbsp;'}</label>
    </div>`).join('')}</div>`;
}

function viewStats() {
  const all = visibleGames();
  if (!all.length) return state.loaded ? emptyLibrary() : loadingView();
  const t = totals(all);
  const st = state.stats || { sessions: [], disks: [] };
  const per = statsPeriod();
  const sess = per.from ? clipSessions(allSessions(), per.from) : allSessions();
  const perGame = {};
  for (const x of sess) perGame[x.gameId] = (perGame[x.gameId] || 0) + (x.end - x.start) / 1000;
  // on a period, every game's playtime = what Linkgeek tracked in it
  const games = per.from ? all.map((g) => ({ ...g, playtimeSec: perGame[g.id] || 0 })) : all;
  const perTime = games.reduce((s, g) => s + g.playtimeSec, 0);
  const played = games.filter((g) => g.playtimeSec > 0);
  const top = [...played].sort((a, b) => b.playtimeSec - a.playtimeSec).slice(0, 10);
  const maxT = top.length ? top[0].playtimeSec : 1;

  // platform breakdown
  const plat = Object.entries(SOURCES).map(([k, v]) => {
    const l = games.filter((g) => g.source === k);
    return { k, ...v, count: l.length, size: l.reduce((a, g) => a + (g.sizeBytes || 0), 0), time: l.reduce((a, g) => a + g.playtimeSec, 0) };
  }).filter((p) => p.count);
  const totalSize = plat.reduce((a, p) => a + p.size, 0) || 1;
  const R = 62; const C = 2 * Math.PI * R; let off = 0;
  const arcs = plat.map((p) => {
    const len = (p.size / totalSize) * C;
    const s = `<circle r="${R}" cx="85" cy="85" stroke="${p.color}" stroke-dasharray="${Math.max(len - 3, 0)} ${C}" stroke-dashoffset="${-off}"></circle>`;
    off += len; return s;
  }).join('');

  // table
  const { key, dir } = state.tableSort;
  const rows = [...games].sort((a, b) => {
    const va = a[key] ?? 0; const vb = b[key] ?? 0;
    return (typeof va === 'string' ? va.localeCompare(vb, 'fr') : va - vb) * dir;
  });
  const th = (k, label, num) => `<th class="${num ? 'num' : ''}" data-tsort="${k}">${label}${key === k ? `<span class="arrow">${dir > 0 ? '↑' : '↓'}</span>` : ''}</th>`;

  const rec = per.from ? periodRecords(sess, per.from, st.records && st.records.newest) : st.records;
  const cat = STATS_CATS.some(([k]) => k === state.statsCat) ? state.statsCat : 'overview';
  const perH = per.from ? ` <small class="per-h">· ${per.label}</small>` : '';
  const donut = () => `<div class="donut-wrap">
          <div class="donut">
            <svg viewBox="0 0 170 170"><circle r="${R}" cx="85" cy="85" stroke="rgba(255,255,255,.05)"></circle>${arcs}</svg>
            <div class="center"><div><b>${fmtSize(t.size)}</b><span>sur le disque</span></div></div>
          </div>
          <div class="legend">
            ${plat.map((p) => `<div class="legend-row"><span class="dot" style="background:${p.color}"></span><div>${esc(p.label)}<small>${p.count} jeu${p.count > 1 ? 'x' : ''} · ${per.from ? (p.time ? fmtHours(p.time) : 'pas joué sur cette période') : OWN_PLAYTIME.has(p.k) ? fmtHours(p.time) : p.time ? `${fmtHours(p.time)} suivies par Linkgeek` : 'pas encore joué avec Linkgeek'}</small></div><span class="v">${fmtSize(p.size)}</span></div>`).join('')}
            <p class="legend-note">Seul Steam fournit son propre temps de jeu. Pour les autres plateformes, Linkgeek compte uniquement les parties lancées pendant qu'il est ouvert.</p>
          </div>
        </div>`;
  const disks = () => (st.disks.length ? st.disks.map((d) => {
    const other = Math.max(d.total - d.free - d.gamesBytes, 0);
    return `<div class="disk">
            <div class="disk-head"><b>Disque ${esc(d.root.replace('\\', ''))}</b><span>${fmtSize(d.free)} libres sur ${fmtSize(d.total)}</span></div>
            <div class="disk-bar"><div class="games" style="width:${(d.gamesBytes / d.total) * 100}%"></div><div class="other" style="width:${(other / d.total) * 100}%"></div></div>
            <div class="disk-legend"><span><i style="background:var(--accent)"></i>Jeux ${fmtSize(d.gamesBytes)}</span><span><i style="background:rgba(255,255,255,.16)"></i>Autres ${fmtSize(other)}</span></div>
          </div>`;
  }).join('') : '<div class="skeleton" style="height:80px"></div>');
  const topList = () => (top.length ? `<div class="bars">${top.map((g) => `
          <div class="bar-row" data-open="${esc(g.id)}">
            ${coverHtml(g, 'thumb')}
            <span class="name" title="${esc(g.name)}">${esc(g.name)}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${(g.playtimeSec / maxT) * 100}%"></div></div>
            <span class="val">${fmtHours(g.playtimeSec)}</span>
          </div>`).join('')}</div>` : `<div class="empty">${per.from ? 'Aucune partie suivie sur cette période.' : 'Aucun temps de jeu enregistré pour le moment.'}</div>`);
  const table = () => `<table>
          <thead><tr>${th('name', 'Jeu')}${th('source', 'Plateforme')}${th('playtimeSec', 'Temps de jeu', 1)}${th('sizeBytes', 'Taille', 1)}${th('lastPlayed', 'Dernière session', 1)}</tr></thead>
          <tbody>${rows.map((g) => `
            <tr data-open="${esc(g.id)}">
              <td><div class="cell-game">${coverHtml(g, 'thumb')}<span>${esc(g.name)}</span></div></td>
              <td><span class="src"><span class="dot ${g.source}"></span>${esc(SOURCES[g.source].label)}</span></td>
              <td class="num ${(per.from || !OWN_PLAYTIME.has(g.source)) && !g.playtimeSec ? 'dim' : ''}">${esc(per.from ? (g.playtimeSec ? fmtTime(g.playtimeSec) : '—') : playLabel(g, '—'))}</td>
              <td class="num">${fmtSize(g.sizeBytes)}</td>
              <td class="num">${esc(fmtAgo(g.lastPlayed))}</td>
            </tr>`).join('')}</tbody>
        </table>`;
  // only the open category is built
  const panes = {
    overview: () => `${insightsCard()}<div class="stx-top">${playerTypeCard()}${genreCard(games, perH)}</div>${statsBento({ per, sess, games, t, played, top, rec, plat, perTime })}${recapArchive()}`,
    time: () => `<div class="stats-grid">
        <div class="panel span-7"><h2>${per.key === '7' ? 'Activité — 7 derniers jours' : per.key === 'year' ? 'Activité — cette année, par semaine' : 'Activité — 30 derniers jours'}</h2>
          ${per.key === 'year' ? activityWeeks(sess, per.from) : activityChart(per.from ? sess : st.sessions, per.key === '7' ? 7 : 30)}</div>
        <div class="panel span-5"><h2>Comparaisons</h2>${comparisonsPanel(allSessions())}</div></div>`,
    habits: () => `${dayPanel(per, perH)}${sess.some((x) => x.end - x.start >= 60000) ? `<div class="panel"><h2>Quand tu joues${perH || ' <small class="per-h">· 12 dernières semaines</small>'}</h2>${per.from ? heatmapPanel(sess, per.days / 7, per.label) : heatmapPanel(allSessions())}</div>` : ''}`,
    games: () => `<div class="panel"><h2>Top 10 — temps de jeu${perH}</h2>${topList()}</div>
      <div class="stats-grid">
        <div class="panel span-7"><h2>Répartition par plateforme</h2>${donut()}</div>
        <div class="panel span-5"><h2>Stockage</h2>${disks()}</div></div>
      <div class="panel" style="padding:10px 10px 4px"><h2 style="padding:10px 12px 0">Tous les jeux${per.from ? ` <small class="per-h">· temps de jeu ${per.label}</small>` : ''}</h2>${table()}</div>`,
    friends: () => `${togetherPane(per, perH)}${communityPanel()}`,
    moments: () => `${momentsNext()}${momentsTimeline(per)}<div class="panel mo-records"><h2>Records${perH}</h2>${statsRecords(rec)}</div>`,
    aim: () => (typeof wuStatsPane === 'function' ? wuStatsPane() : ''),
  };

  return `
  <div class="page stx">
    <div class="page-head"><div><h1>Statistiques</h1><div class="sub">Vue d'ensemble de ta bibliothèque et de ton temps de jeu</div></div>
      <div class="wrap-btns">${wrappedButtons()}</div></div>
    <div class="per-bar"><div class="per-seg" role="tablist" aria-label="Période">${STATS_PERIODS.map(([k, label]) => `<button class="${per.key === k ? 'on' : ''}" data-stats-period="${k}" role="tab" aria-selected="${per.key === k}">${label}</button>`).join('')}</div>
      ${per.from ? '<span class="per-note">Sur une période, seul le temps suivi par Linkgeek est compté : Steam ne donne pas son historique jour par jour.</span>' : ''}</div>
    <div class="stx-wrap">
      <nav class="stx-cats" aria-label="Catégories">${STATS_CATS.map(([k, label]) => `<button class="stx-cat${cat === k ? ' on' : ''}" data-stats-cat="${k}" title="${label}"${cat === k ? ' aria-current="page"' : ''}><span class="stx-cic" aria-hidden="true">${STATS_CAT_IC[k]}</span><span class="stx-cn">${label}</span></button>`).join('')}</nav>
      <div class="stx-main" data-cat="${cat}">${panes[cat]()}</div>
    </div>
  </div>`;
}

/* ---- « Ta journée type »: a 24 h clock of the average playtime (rules in src/dayclock.js) ---- */
let DAY_MEMO = { key: '', d: null };
/** The figures of the clock, kept until the sessions, the period or the game change. */
function dayClockData(sessions, from, game) {
  const last = sessions[sessions.length - 1];
  const key = [from || 0, game || '', sessions.length, last ? Math.floor(last.end / 60000) : 0, new Date().getHours()].join('|');
  if (DAY_MEMO.key !== key) DAY_MEMO = { key, d: DayClock.compute(sessions, { from: from || 0, game }) };
  return DAY_MEMO.d;
}
/** « 21 h » in French, « 21:00 » elsewhere (there, « 21 h » reads as a length of time). */
const dayHour = (h) => ((document.documentElement.lang || 'fr') === 'fr' ? `${h}\u00a0h` : `${h}:00`);
const dayRange = (a, b) => trPart(`${a} h – ${b % 24} h`).replace(/ /g, '\u00a0');
/** « 34 min », « moins d'1 min », « rien »: an average on one day of play. */
const dayAvg = (ms) => (ms < 1000 ? trPart('rien') : ms < 60000 ? trPart("moins d'1 min") : moDur(Math.round(ms / 60000) * 60));
const DC = { c: 160, r0: 70, r1: 128 };
/** One hour of the clock: a ring sector with straight 2 px gaps and rounded outer corners. */
function daySector(h, r) {
  const { c, r0 } = DC; const a0 = (h * 15 * Math.PI) / 180; const a1 = a0 + Math.PI / 12;
  const p = (rad, a) => `${(c + rad * Math.sin(a)).toFixed(2)} ${(c - rad * Math.cos(a)).toFixed(2)}`;
  const g = (rad) => 1.2 / rad; const k = Math.min(4, (r - r0) / 2); const q = g(r) + k / r;
  return `M${p(r0, a0 + g(r0))}L${p(r - k, a0 + g(r - k))}Q${p(r, a0 + g(r))} ${p(r, a0 + q)}A${r} ${r} 0 0 1 ${p(r, a1 - q)}Q${p(r, a1 - g(r))} ${p(r - k, a1 - g(r - k))}L${p(r0, a1 - g(r0))}A${r0} ${r0} 0 0 0 ${p(r0, a0 + g(r0))}Z`;
}
/** The centre of the clock: an hour and its average. */
const dayCentre = (h, ms, peak) => `<small>${esc(trPart(peak ? 'Heure la plus jouée' : 'En moyenne'))}</small><b>${esc(dayRange(h, h + 1))}</b><span>${esc(dayAvg(ms))}</span>`;
/** The clock alone. `d`: what DayClock.compute() gives, or null for an empty dial. */
function dayDial(d) {
  const { c, r0, r1 } = DC; const all = Array.from({ length: 24 }, (_, h) => h);
  const len = (ms) => r0 + Math.max(3, (Math.min(ms, d.scale * 60000) / (d.scale * 60000)) * (r1 - r0));
  const lab = [0, 3, 6, 9, 12, 15, 18, 21].map((h) => { const a = (h * 15 * Math.PI) / 180; const r = 146; return `<text x="${(c + r * Math.sin(a)).toFixed(1)}" y="${(c - r * Math.cos(a) + 4).toFixed(1)}"${h % 6 ? '' : ' class="on"'}>${dayHour(h).replace(':00', '')}</text>`; }).join('');
  const say = (h) => `${dayRange(h, h + 1)}, ${dayAvg(d.hours[h])}`;
  return `<div class="dc-dial" translate="no"${d ? ` data-peak="${d.peak}" tabindex="0" role="slider" aria-label="${esc(trPart('Temps de jeu moyen par heure'))}" aria-valuemin="0" aria-valuemax="23" aria-valuenow="${d.peak}" aria-valuetext="${esc(say(d.peak))}"` : ''}>
    <svg viewBox="0 0 320 320" aria-hidden="true">
      <g class="dc-track">${all.map((h) => `<path d="${daySector(h, r1)}"/>`).join('')}</g>
      ${d ? `<g class="dc-bars">${all.map((h) => (d.hours[h] >= 1000 ? `<path class="${h === d.peak ? 'peak' : ''}" data-b="${h}" d="${daySector(h, len(d.hours[h]))}"/>` : '')).join('')}</g>` : ''}
      <g class="dc-lab">${lab}</g>
      ${d ? `<g class="dc-hit">${all.map((h) => `<path data-dch="${h}" data-ms="${Math.round(d.hours[h])}" data-say="${esc(say(h))}" d="${daySector(h, 158)}"/>`).join('')}</g>` : ''}
    </svg>
    <div class="dc-mid">${d ? dayCentre(d.peak, d.hours[d.peak], true) : ''}</div></div>`;
}
const DAY_PARTS = { morning: 'Matin', day: 'Après-midi', evening: 'Soirée', night: 'Nuit' };
/** The clock and what it says. Also made for the page of one game. `played`: Linkgeek has sessions, but not in this period. */
function dayClock(d, { game = null, played = false } = {}) {
  if (!d) return `<div class="dc dc-none">${dayDial(null)}<p translate="no">${game && played ? moFill('Pas de partie de {game} suivie sur cette période.', { game: game.name }) : esc(trPart(played ? 'Aucune partie suivie sur cette période.' : 'Joue un peu avec Linkgeek ouvert : ta journée type se dessinera ici.'))}</p></div>`;
  return `<div class="dc">${dayDial(d)}
    <div class="dc-side">
      <div class="dc-avg"><b translate="no">${esc(moDur(Math.max(1, Math.round(d.avg / 60000)) * 60))}</b><span>${game ? 'en moyenne, les jours où tu y joues' : 'en moyenne, les jours où tu joues'}</span></div>
      ${d.stretch ? `<p class="dc-say" translate="no">${moFill(game ? '{p} de ton temps sur ce jeu se passe entre {a} et {b}.' : '{p} de ton temps de jeu se passe entre {a} et {b}.', { p: trPart(`${d.stretch.pct} %`).replace(/ /g, '\u00a0'), a: dayHour(d.stretch.from), b: dayHour(d.stretch.to) })}</p>` : '<p class="dc-say">Tu joues à toute heure de la journée.</p>'}
      <ul class="dc-parts">${d.parts.map((p) => `<li${p.pct ? '' : ' class="nil"'}><span>${DAY_PARTS[p.id]}</span><small translate="no">${esc(dayRange(p.from, p.to))}</small><i style="--v:${p.pct}%"></i><b translate="no">${esc(trPart(`${p.pct} %`))}</b></li>`).join('')}</ul>
      <p class="dc-note" translate="no">${moFill(d.few ? 'Encore peu de données ({n}) : ta journée type deviendra plus juste au fil de tes parties.' : 'Moyenne sur {n}.', { n: trPart(`${d.days} jour${d.days > 1 ? 's' : ''} de jeu`) })} ${moFill('Une barre pleine vaut {t}.', { t: trPart(`${d.scale} min`).replace(/ /g, '\u00a0') })}</p>
    </div></div>`;
}
/** The games to choose from: those Linkgeek tracked, the most played first. */
function dayGames(sessions) {
  const ms = {};
  for (const s of sessions) ms[s.gameId] = (ms[s.gameId] || 0) + s.end - s.start;
  return visibleGames().filter((g) => ms[g.id] >= 60000).sort((a, b) => ms[b.id] - ms[a.id]);
}
function dayPanel(per, perH) {
  const all = allSessions(); const games = dayGames(all);
  const game = games.find((g) => g.id === state.dayGame) || null;
  const d = dayClockData(all, per.from, game && game.id);
  const pick = games.length > 1 ? `<label class="dc-pick">${game ? coverHtml(game, 'cover') : ''}<select class="select" data-day-game aria-label="Jeu"><option value="">Tous les jeux</option>${games.map((g) => `<option value="${esc(g.id)}" translate="no"${game === g ? ' selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label>` : '';
  return `<div class="panel dc-panel"><div class="dc-head"><h2>Ta journée type${perH}</h2>${pick}</div>${dayClock(d, { game, played: !!per.from && games.length > 0 })}</div>`;
}
/** Shows one hour in the centre of the clock (null: back to the most played one). */
function dayShow(dial, h) {
  const peak = +dial.dataset.peak; const v = h === null ? peak : h;
  const hit = dial.querySelector(`[data-dch="${v}"]`); if (!hit) return;
  dial.querySelectorAll('.dc-bars path').forEach((p) => p.classList.toggle('on', h !== null && +p.dataset.b === h));
  dial.querySelectorAll('.dc-track path').forEach((p, i) => p.classList.toggle('on', i === h));
  dial.classList.toggle('is-look', h !== null);
  dial.querySelector('.dc-mid').innerHTML = dayCentre(v, +hit.dataset.ms, v === peak);
  dial.setAttribute('aria-valuenow', v); dial.setAttribute('aria-valuetext', hit.dataset.say);
}
document.addEventListener('pointerover', (e) => {
  const dial = e.target.closest && e.target.closest('.dc-dial[data-peak]');
  if (!dial) return;
  const hit = e.target.closest('[data-dch]');
  dayShow(dial, hit ? +hit.dataset.dch : null);
});
document.addEventListener('pointerout', (e) => {
  const dial = e.target.closest && e.target.closest('.dc-dial[data-peak]');
  if (dial && !dial.contains(e.relatedTarget)) dayShow(dial, null);
});
document.addEventListener('focusout', (e) => { if (e.target.matches && e.target.matches('.dc-dial[data-peak]')) dayShow(e.target, null); });
document.addEventListener('keydown', (e) => {
  if (!(e.target.matches && e.target.matches('.dc-dial[data-peak]'))) return;
  const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
  if (!step) return;
  e.preventDefault(); e.stopPropagation();
  dayShow(e.target, (+e.target.getAttribute('aria-valuenow') + step + 24) % 24);
});
document.addEventListener('change', (e) => {
  if (!(e.target.matches && e.target.matches('[data-day-game]'))) return;
  state.dayGame = e.target.value || null;
  render(true);
  const p = document.querySelector('.dc-panel'); if (!p) return;
  p.classList.add('in'); const s = p.querySelector('[data-day-game]'); if (s) s.focus({ preventScroll: true });
});

/* ---- « Le temps joué avec tes amis » (Statistiques > Amis; what is counted: src/together.js) ---- */
/** The friend as known now (photo, nickname), else the name kept with the time played (friend removed, or no connection). */
function tgFriend(uid, name) {
  const f = ((state.friends && state.friends.friends) || []).find((x) => x.uid === uid);
  return f || { uid, name: name || 'Joueur', state: 'offline', gone: true };
}
/** The hidden games stay out of the page, like everywhere else. */
const tgHidden = () => (state.showHidden ? [] : state.games.filter((g) => g.hidden).map((g) => g.id));
const tgView = (o = {}) => Together.view((state.stats && state.stats.shared) || [], { hidden: tgHidden(), ...o });
/**
 * « Toi et la communauté » (src/community.js): my week next to the anonymous figures of the players who take part.
 * Nothing at all when I refused, or when there are not enough players.
 */
function communityPanel() {
  const c = state.stats && state.stats.community; if (!c) return '';
  const w = c.week; const g = c.games;
  const hours = (h) => (h < 1 ? moDur(Math.round(h * 60) * 60) : trPart(`${String(Math.round(h * 10) / 10).replace('.', ',')} h`).replace(/ /g, '\u00a0'));
  const say = !w ? '' : w.pct === null ? (w.now ? "Tu n'as pas encore joué cette semaine" : "Tu n'as pas joué la semaine dernière")
    : w.pct < 10 ? (w.now ? 'Cette semaine, tu as moins joué que la plupart des joueurs Linkgeek' : 'La semaine dernière, tu as moins joué que la plupart des joueurs Linkgeek')
      : (w.now ? 'Tu joues plus que {p} des joueurs Linkgeek cette semaine' : 'Tu as joué plus que {p} des joueurs Linkgeek la semaine dernière');
  const week = w ? `<div class="cm-week"><p class="tg-say" translate="no">${moFill(say, { p: trPart(`${w.pct} %`).replace(/ /g, '\u00a0') })}</p>
      ${w.pct === null ? '' : `<div class="cm-strip" role="img" aria-label="${esc(moFill(say, { p: trPart(`${w.pct} %`) }).replace(/<[^>]+>/g, ''))}">${Array.from({ length: 10 }, (_, i) => `<i class="${i * 10 < w.pct ? 'on' : i * 10 === w.pct ? 'me' : ''}"></i>`).join('')}</div>
      <div class="cm-ends"><span>Moins d'heures</span><span>Plus d'heures</span></div>`}
      <p class="cm-med" translate="no">${moFill(w.pct === null ? 'La moitié des joueurs ont joué plus de {m}.' : 'Toi : {h}. La moitié des joueurs ont joué plus de {m}.', { h: hours(w.mine), m: hours(w.median) })}</p></div>` : '';
  const own = (x) => state.games.find((y) => Community.gameKey(y.name) === Community.gameKey(x.name));
  const row = (x) => { const y = own(x); return `<li class="${x.mine ? 'me' : ''}"><em translate="no">${x.rank}</em>${y ? coverHtml(y, 'thumb') : '<span class="thumb cm-ph" aria-hidden="true"></span>'}<span class="tg-n"><b translate="no">${esc(x.name)}</b>${x.mine ? '<small>Ton jeu le plus joué</small>' : ''}</span><b class="tg-t" translate="no">${esc(trPart(`${x.share} %`))}</b></li>`; };
  const games = g ? `<div class="cm-games"><h3>${g.mine ? (g.mine.rank <= 3 ? 'Ton jeu le plus joué est dans le top 3 de la communauté' : 'Ton jeu le plus joué est dans le top 10 de la communauté') : 'Les jeux préférés de la communauté'}</h3>
      <p class="cm-sub">Part des joueurs dont c'est le jeu le plus joué</p><ol>${g.top.map(row).join('')}</ol></div>` : '';
  return `<div class="panel cm"><h2>Toi et la communauté</h2><div class="cm-in${week && games ? '' : ' one'}">${week}${games}</div>
    <p class="tg-note">Résultats anonymes, calculés une fois par jour à partir d'au moins 30 joueurs qui participent. <button class="link" data-goto-privacy>Changer mon choix dans Confidentialité</button></p></div>`;
}
/** The games I play that this friend plays too (their 40 most played, already on their profile card). */
function tgCommon(f) {
  const played = f.card && f.card.played; if (!played) return [];
  const theirs = new Set((Array.isArray(played) ? played : Object.values(played)).filter((x) => x && x.n).map((x) => dupKey(x.n)));
  return state.games.filter((g) => !g.hidden && g.playtimeSec >= 360 && theirs.has(dupKey(g.name)));
}
const tgFaces = (list) => `<span class="tg-faces">${list.slice(0, 4).map((f) => friendAvatar(f, 'xs')).join('')}${list.length > 4 ? `<em translate="no">+${list.length - 4}</em>` : ''}</span>`;
const TG_GAMES = 8;
function togetherPane(per, perH) {
  const fr = state.friends || {}; const friends = fr.friends || [];
  const every = tgView(); const v = per.from ? tgView({ from: per.from }) : every;
  const note = `<p class="tg-note">Linkgeek compte ce temps seulement quand il est ouvert chez vous deux, dans le même jeu au même moment (pas forcément dans la même partie). Un ami invisible ou qui ne partage pas son activité n'est pas compté. Ces chiffres restent sur ton PC.</p>`;
  if (!every && (!fr.signedIn || !friends.length)) {
    return `<div class="panel stx-empty"><span class="stx-empty-ic" aria-hidden="true">${STATS_CAT_IC.friends}</span>
        <b>Le temps joué avec tes amis</b>
        <p>${fr.signedIn ? 'Ajoute un ami avec son code ami : le temps que vous passez dans le même jeu apparaîtra ici.' : 'Connecte-toi et ajoute tes amis : le temps que vous passez dans le même jeu apparaîtra ici.'}</p>
        <button class="btn-play sm" data-nav="friends">${fr.signedIn ? 'Ajouter un ami' : 'Ouvrir Amis'}</button></div>`;
  }
  const hero = v ? tgHero(v, perH, note) : `<div class="panel tg-hero tg-none"><h2>Le temps joué avec tes amis${perH}</h2>
      <p class="tg-say">${every ? 'Aucune partie avec un ami sur cette période.' : 'Lance un jeu en même temps qu\'un ami : votre temps ensemble apparaîtra ici.'}</p>${note}</div>`;
  return `${hero}${v ? `<div class="tg-row">${tgRanking(v, perH)}${tgDuo(v, perH, every)}</div>` : ''}${tgGames(v, friends)}`;
}
/** « 12 h sur Fortnite avec Lucas », then the three figures. */
function tgHero(v, perH, note) {
  const b = v.best; const f = tgFriend(b.uid, b.name); const g = byId(b.gameId);
  const fig = (val, label) => `<div><b translate="no">${esc(val)}</b><span>${label}</span></div>`;
  return `<div class="panel tg-hero"><h2>Le temps joué avec tes amis${perH}</h2>
    <div class="tg-top"><div class="tg-pair">${g ? coverHtml(g, 'cover') : ''}${friendAvatar(f, 'lg')}</div>
      <p class="tg-say" translate="no">${moFill('{t} sur {game} avec {name}', { t: recapH(b.ms), game: g ? g.name : trPart('Jeu supprimé'), name: f.name })}</p></div>
    <div class="tg-figs">${fig(recapH(v.ms), 'avec tes amis')}${fig(v.days, v.days > 1 ? 'jours joués ensemble' : 'jour joué ensemble')}${fig(v.friends.length, v.friends.length > 1 ? 'coéquipiers' : 'coéquipier')}</div>
    ${note}</div>`;
}
function tgRanking(v, perH) {
  const max = v.friends[0].ms;
  const row = (x, i) => {
    const f = tgFriend(x.uid, x.name); const g = byId(x.games[0].id); const n = tgCommon(f).length;
    const sub = [g ? `<span translate="no">${esc(g.name)}</span>` : '', n ? `<span>${n} ${n > 1 ? 'jeux en commun' : 'jeu en commun'}</span>` : ''].filter(Boolean).join(' · ');
    return `<li><${f.gone ? 'div' : `button data-friend-open="${esc(f.uid)}"`} class="tg-f"><em translate="no">${i + 1}</em>${friendAvatar(f)}
        <span class="tg-n"><b translate="no">${esc(f.name)}</b><small>${sub}</small></span>
        <b class="tg-t" translate="no">${esc(recapH(x.ms))}</b><i style="--v:${Math.max(3, Math.round((x.ms / max) * 100))}%"></i></${f.gone ? 'div' : 'button'}></li>`;
  };
  return `<div class="panel tg-rank"><h2>Tes coéquipiers${perH}</h2><ol>${v.friends.slice(0, 8).map(row).join('')}</ol></div>`;
}
/** The friend with the most different days, not the most hours. */
function tgDuo(v, perH, every) {
  const d = v.duo; const f = d && tgFriend(d.uid, d.name);
  const first = d && ((every.friends.find((x) => x.uid === d.uid) || d).first); // the very first time, not the first of the period
  return `<div class="panel tg-duo"><h2>Ton duo le plus fidèle${perH}</h2>${d ? `<div class="tg-duo-in">${friendAvatar(f, 'xl')}<b translate="no">${esc(f.name)}</b>
      <p translate="no">${moFill('{n} jours joués ensemble', { n: d.days })}</p><small translate="no">${moFill('Première fois le {date}', { date: recapDay(first) })}</small></div>`
    : '<p class="tg-wait">Joue au moins deux jours différents avec le même ami : ton duo apparaîtra ici.</p>'}</div>`;
}
/** The games we both have, those already played together first: ideas for tonight. */
function tgGames(v, friends) {
  const by = new Map();
  for (const f of friends) for (const g of tgCommon(f)) { if (!by.has(g.id)) by.set(g.id, { g, ms: 0, fr: [] }); by.get(g.id).fr.push(f); }
  for (const x of (v && v.games) || []) {
    const g = byId(x.id); if (!g) continue;
    const e = by.get(x.id) || { g, ms: 0, fr: [] }; e.ms = x.ms;
    for (const p of [...x.friends].reverse()) { const f = tgFriend(p.uid, p.name); e.fr = [f, ...e.fr.filter((y) => y.uid !== f.uid)]; }
    by.set(x.id, e);
  }
  const list = [...by.values()].sort((a, b) => b.ms - a.ms || b.fr.length - a.fr.length || b.g.playtimeSec - a.g.playtimeSec);
  if (!list.length) return '';
  const all = state.tgAll || list.length <= TG_GAMES;
  return `<div class="panel tg-games"><h2>Vos jeux en commun</h2><div class="tg-list">${(all ? list : list.slice(0, TG_GAMES)).map((x) => `<button class="tg-g" data-open="${esc(x.g.id)}">${coverHtml(x.g, 'thumb')}
      <span class="tg-n"><b translate="no">${esc(x.g.name)}</b><small>${x.ms ? `<span translate="no">${moFill('{t} ensemble', { t: recapH(x.ms) })}</span>` : 'Pas encore joué ensemble'}</small></span>${tgFaces(x.fr)}</button>`).join('')}</div>
    ${all ? '' : '<button class="ghost mo-more" data-tg-all>Voir tous les jeux en commun</button>'}</div>`;
}
document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-tg-all]')) { state.tgAll = true; render(true); } });

/* ---- The page of one game (from Statistiques and from its sheet; figures: src/gamestats.js) ---- */
/** Opens it, and remembers where « Retour » leads. The sheet and this page lead to each other: never a loop. */
function openGameStats(id) {
  if (state.view === 'game' && state.prevView === 'gamestats' && state.gsId === id) { state.view = 'gamestats'; return render(); }
  state.gsFrom = state.view === 'gamestats' ? state.gsFrom : state.view;
  state.gsId = id; state.gsMore = false;
  return go('gamestats');
}
function closeGameStats() { state.view = state.gsFrom || 'stats'; return render(); }
function openGameSheet(id) {
  if (state.gsFrom === 'game' && state.gameId === id) return closeGameStats();
  return go('game', id);
}
document.addEventListener('click', (e) => {
  const t = e.target.closest && e.target.closest('[data-game-stats],[data-gs-back],[data-gs-sheet],[data-gs-more]'); if (!t) return;
  if (t.dataset.gameStats) openGameStats(t.dataset.gameStats);
  else if (t.dataset.gsBack !== undefined) closeGameStats();
  else if (t.dataset.gsSheet) openGameSheet(t.dataset.gsSheet);
  else { state.gsMore = true; render(true); }
});
const GS_LAST = 6;
const GS_LAST_MAX = 40;
let GS_MEMO = { key: '', v: null };
/** Figures and curve, kept until the sessions, the period or the game change. */
function gameStatsData(sessions, from, game) {
  const last = sessions[sessions.length - 1]; const now = Date.now();
  const key = [from || 0, game, sessions.length, last ? Math.floor(last.end / 60000) : 0, LGTime.dayKey(now)].join('|');
  if (GS_MEMO.key !== key) GS_MEMO = { key, v: { fig: GameStats.compute(sessions, { game, from: from || 0 }), curve: GameStats.curve(sessions, { game, from: from || 0, now }) } };
  return GS_MEMO.v;
}
function viewGameStats() {
  const g = byId(state.gsId);
  if (!g) { state.view = state.gsFrom === 'game' ? 'stats' : state.gsFrom || 'stats'; return VIEWS()[state.view](); }
  const per = statsPeriod(); const all = allSessions(); const mine = all.filter((x) => x.gameId === g.id);
  const { fig, curve } = gameStatsData(all, per.from, g.id);
  const steam = g.source === 'steam' && g.playtimeSec > 0;
  const live = state.running.has(g.id);
  const seen = Math.max(g.lastPlayed || 0, ...mine.slice(-1).map((x) => x.end));
  const sub = [`<span>${esc(g.sourceLabel)}</span>`, live ? '<span class="gs-live">En cours</span>' : seen ? `<span>Dernière session :</span> <span>${esc(fmtAgo(seen))}</span>` : ''].filter(Boolean).join('<i aria-hidden="true"></i>');
  return `
  <div class="page stx gs">
    <button class="ml-back gs-back" data-gs-back>${I.back}${state.gsFrom === 'game' ? 'Fiche du jeu' : 'Statistiques'}</button>
    <header class="gs-head">${coverHtml(g, 'cover')}
      <div class="gs-id"><h1 translate="no">${esc(g.name)}</h1><p class="gs-sub">${sub}</p></div>
      <div class="gs-act">${playButton(g)}${state.gsFrom === 'game' ? '' : `<button class="ghost" data-gs-sheet="${esc(g.id)}">Fiche du jeu</button>`}</div></header>
    <div class="per-bar"><div class="per-seg" role="tablist" aria-label="Période">${STATS_PERIODS.map(([k, label]) => `<button class="${per.key === k ? 'on' : ''}" data-stats-period="${k}" role="tab" aria-selected="${per.key === k}">${label}</button>`).join('')}</div>
      ${per.from && steam ? '<span class="per-note">Sur une période, seul le temps suivi par Linkgeek est compté : Steam ne donne pas son historique jour par jour.</span>' : ''}</div>
    <div class="stx-main in">
      ${gsFigures(g, fig, per, steam)}
      ${gsCurve(curve, per, mine.length)}
      <div class="gs-row"><div class="panel dc-panel"><h2>Tes heures sur ce jeu${per.from ? ` <small class="per-h">· ${per.label}</small>` : ''}</h2>${dayClock(dayClockData(all, per.from, g.id), { game: g, played: mine.length > 0 })}</div>
        ${gsLast(g, mine, per)}</div>
      <div class="gs-row half">${gsMoments(g)}${gsFriends(g)}</div>
    </div>
  </div>`;
}
function gsFigures(g, fig, per, steam) {
  const box = (label, val, note = '') => `<div class="panel gs-fig"><span>${label}</span><b translate="no">${esc(val)}</b><small>${note}</small></div>`;
  const none = '—'; const total = !per.from && steam;
  const tracked = fig ? moDur(fig.ms / 1000) : '';
  return `<div class="gs-figs">
    ${box('Temps de jeu', total ? moDur(g.playtimeSec) : tracked || none, total ? (fig ? `<span translate="no">${moFill('dont {t} suivies par Linkgeek', { t: tracked })}</span>` : 'Donnée par Steam') : fig ? `<span translate="no">${esc(trPart(`${fig.days} jour${fig.days > 1 ? 's' : ''} de jeu`))}</span>` : '')}
    ${box('Sessions', fig ? String(fig.count) : none, fig ? 'suivies par Linkgeek' : '')}
    ${box('Durée moyenne', fig ? moDur(fig.avg / 1000) : none, fig ? 'par session' : '')}
    ${box('Ton record', fig ? moDur(fig.best.ms / 1000) : none, fig ? `<span translate="no">${esc(recapDay(fig.best.at))}</span>` : '')}</div>`;
}
const GS_UNIT = { day: 'Temps de jeu par jour', week: 'Temps de jeu par semaine', month: 'Temps de jeu par mois' };
/** The curve. Its tangents are flat at every point: it never goes above a real value, nor under zero. */
function gsCurve(c, per, any) {
  const head = (t) => `<h2>${t}${per.from ? ` <small class="per-h">· ${per.label}</small>` : ''}</h2>`;
  if (!c) return `<div class="panel gs-curve">${head('Temps de jeu')}<p class="tg-wait">${any ? 'Aucune partie suivie sur cette période.' : 'Lance ce jeu avec Linkgeek ouvert : sa courbe se dessinera ici.'}</p></div>`;
  const lang = document.documentElement.lang || 'fr'; const n = c.points.length;
  const x = (i) => ((i + 0.5) / n) * 1000; const y = (ms) => 200 - (ms / c.top) * 200;
  let line = `M${x(0).toFixed(1)} ${y(c.points[0].ms).toFixed(1)}`;
  for (let i = 1; i < n; i++) { const m = ((x(i - 1) + x(i)) / 2).toFixed(1); line += `C${m} ${y(c.points[i - 1].ms).toFixed(1)} ${m} ${y(c.points[i].ms).toFixed(1)} ${x(i).toFixed(1)} ${y(c.points[i].ms).toFixed(1)}`; }
  const date = (at, o) => { const d = new Date(at + 3 * 3600000).toLocaleDateString(lang, { timeZone: LGTime.TZ, ...o }); return lang === 'fr' && o.day ? d.replace(/(^| )1 /, '$11er ') : d; };
  const short = (at) => (c.unit === 'month' ? date(at, { month: 'short', ...(n > 12 ? { year: '2-digit' } : {}) }) : date(at, { day: 'numeric', month: 'short' }));
  const long = (at) => (c.unit === 'month' ? date(at, { month: 'long', year: 'numeric' }) : c.unit === 'week' ? moFill('Semaine du {d}', { d: date(at, { day: 'numeric', month: 'long' }) }).replace(/<[^>]+>/g, '') : date(at, { weekday: 'long', day: 'numeric', month: 'long' }));
  const every = Math.max(1, Math.ceil(n / 7));
  const val = (ms) => (ms < 1000 ? trPart('Pas joué') : moDur(ms / 1000));
  const pk = c.points[c.peak];
  const cell = (p, i) => `<div class="gs-c${i === c.peak ? ' peak' : ''}${i < n / 4 ? ' l' : i >= n - n / 4 ? ' r' : ''}" style="--y:${((1 - p.ms / c.top) * 100).toFixed(1)}%"><i></i><span class="gs-tip"><b>${esc(val(p.ms))}</b>${esc(long(p.at))}${c.unit !== 'day' && i === n - 1 ? `<em>${esc(trPart(c.unit === 'week' ? 'Semaine en cours' : 'Mois en cours'))}</em>` : ''}</span>${(n - 1 - i) % every ? '' : `<em>${esc(short(p.at))}</em>`}</div>`;
  return `<div class="panel gs-curve">${head(GS_UNIT[c.unit])}
    <div class="gs-plot" translate="no" role="img" aria-label="${esc(`${trPart(GS_UNIT[c.unit])}. ${trPart('Le plus haut :')} ${val(pk.ms)}, ${long(pk.at)}`)}">
      <div class="gs-grid"><span style="top:0">${esc(moDur(c.top / 1000))}</span><span style="top:50%">${esc(moDur(c.top / 2000))}</span><span style="top:100%">0</span></div>
      <div class="gs-area"><svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true"><path class="a" d="${line}L${x(n - 1).toFixed(1)} 200L${x(0).toFixed(1)} 200Z"/><path class="l" d="${line}"/></svg>
        <div class="gs-cells" style="--n:${n}">${c.points.map(cell).join('')}</div></div></div></div>`;
}
/** « lun. 14 déc. », 21:04 – 22:30, 1 h 26 min. */
function gsLast(g, mine, per) {
  const lang = document.documentElement.lang || 'fr';
  const live = state.running.has(g.id);
  const list = mine.filter((x) => !per.from || x.end > per.from).sort((a, b) => b.start - a.start);
  const hm = (t) => new Date(t).toLocaleTimeString(userLoc(), { hour: '2-digit', minute: '2-digit' });
  const year = new Date().getFullYear();
  const row = (x, i) => `<li><b translate="no">${esc(new Date(x.start).toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'short', ...(new Date(x.start).getFullYear() !== year ? { year: 'numeric' } : {}) }))}</b>
      <span>${live && !i ? `<span translate="no">${esc(hm(x.start))}</span> – <span class="gs-live">En cours</span>` : `<span translate="no">${esc(hm(x.start))} – ${esc(hm(x.end))}</span>`}</span><em translate="no">${esc(moDur((x.end - x.start) / 1000))}</em></li>`;
  const shown = state.gsMore ? GS_LAST_MAX : GS_LAST;
  return `<div class="panel gs-last"><h2>Dernières sessions</h2>${list.length ? `<ol>${list.slice(0, shown).map(row).join('')}</ol>${list.length > shown && !state.gsMore ? '<button class="ghost mo-more" data-gs-more>Voir plus de sessions</button>' : ''}` : `<p class="tg-wait">${mine.length ? 'Aucune partie suivie sur cette période.' : 'Tes parties apparaîtront ici avec leur date, leur heure et leur durée.'}</p>`}</div>`;
}
/** Its milestones (« Moments forts »), whatever the period, and the next one. */
function gsMoments(g) {
  const info = state.stats && state.stats.moments; const lang = document.documentElement.lang || 'fr';
  const ok = (x) => x.game === g.id; const dated = info ? info.dated.filter(ok) : []; const old = info ? info.undated.filter(ok) : [];
  const text = (x) => (x.k === 'first' ? moFill(x.real ? 'Premier lancement' : 'Première partie suivie par Linkgeek', {}) : x.k === 'hours' ? moFill('{h} de jeu', { h: moHours(x.h) }) : moFill('Ton record de session, tous jeux confondus : {h}', { h: moDur(x.ms / 1000) }));
  const row = (x) => `<li class="mo-row" data-k="${x.k}">${moChip(x.k)}<span class="mo-t" translate="no">${text(x)}</span><time translate="no">${x.at ? `${x.about ? `${esc(trPart('vers le'))} ` : ''}${esc(new Date(x.at).toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' }))}` : esc(trPart('avant le suivi'))}</time></li>`;
  const next = GameStats.nextCap(g.playtimeSec, Moments.HOURS);
  return `<div class="panel gs-mo mo-tl"><h2>Moments forts sur ce jeu</h2>
    ${next ? `<div class="gs-next"><p translate="no">${moFill('Plus que {left} pour atteindre {goal}', { left: next.left >= 36000 ? moHours(Math.ceil(next.left / 3600)) : moDur(next.left), goal: moHours(next.h) })}</p><i style="--v:${Math.max(2, next.pct)}%"></i></div>` : ''}
    ${dated.length || old.length ? `<ol class="mo-list">${[...dated, ...old].map(row).join('')}</ol>` : '<p class="tg-wait">Tes premiers caps sur ce jeu apparaîtront ici.</p>'}</div>`;
}
/** Friends who play it (their public profile card), with the time played together. */
function gsFriends(g) {
  const fr = state.friends || {}; const v = tgView({ game: g.id });
  const list = new Map(((v && v.friends) || []).map((x) => [x.uid, { f: tgFriend(x.uid, x.name), ms: x.ms }]));
  for (const f of fr.friends || []) if (!list.has(f.uid) && tgCommon(f).some((x) => x.id === g.id)) list.set(f.uid, { f, ms: 0 });
  const rows = [...list.values()].slice(0, 8);
  const row = ({ f, ms }) => { const tag = f.gone ? 'div' : 'button'; return `<li><${tag}${f.gone ? '' : ` data-friend-open="${esc(f.uid)}"`} class="tg-f">${friendAvatar(f)}<span class="tg-n"><b translate="no">${esc(f.name)}</b><small>${ms ? `<span translate="no">${moFill('{t} ensemble', { t: recapH(ms) })}</span>` : 'Pas encore joué ensemble'}</small></span></${tag}></li>`; };
  return `<div class="panel gs-fr"><h2>Tes amis qui y jouent</h2>${rows.length ? `<ol>${rows.map(row).join('')}</ol><button class="ghost mo-more" data-soc-invite="" data-game="${esc(g.id)}">Inviter un ami à jouer</button>`
    : `<p class="tg-wait">${fr.signedIn ? 'Aucun de tes amis ne joue à ce jeu pour le moment.' : 'Connecte-toi pour voir tes amis qui jouent à ce jeu.'}</p>`}</div>`;
}

/** Opens a category of the Statistiques page and brings its top into view. */
function openStatsCat(cat) {
  const changed = state.statsCat !== cat;
  state.statsCat = cat;
  try { localStorage.setItem('lg-stats-cat', cat); } catch { /* ignore */ }
  render(true);
  const m = $('#main'); const w = document.querySelector('.stx-wrap'); const pane = document.querySelector('.stx-main');
  if (changed && pane) { pane.classList.remove('in'); void pane.offsetWidth; pane.classList.add('in'); }
  if (m && w) { const dy = w.getBoundingClientRect().top - m.getBoundingClientRect().top - 12; if (dy < 0) m.scrollTo({ top: m.scrollTop + dy, behavior: 'smooth' }); }
}
/** The categories of the Statistiques page, in the order of the left column. */
const STATS_CATS = [['overview', "Vue d'ensemble"], ['time', 'Temps de jeu'], ['habits', 'Habitudes'], ['games', 'Jeux'], ['friends', 'Amis'], ['moments', 'Moments forts'], ['aim', 'Visée']];
const STATS_CAT_IC = {
  overview: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg>',
  time: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  habits: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01"/></svg>',
  games: '<svg viewBox="0 0 24 24"><path d="M7.5 7.5h9a4.5 4.5 0 0 1 4.5 4.5v1.8a2.8 2.8 0 0 1-5 1.7L14.6 14H9.4L8 15.5a2.8 2.8 0 0 1-5-1.7V12a4.5 4.5 0 0 1 4.5-4.5z"/><path d="M7.5 10.2v3M6 11.7h3M15.5 11h.01M17.5 12.6h.01"/></svg>',
  friends: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0M15.5 5.5a3 3 0 0 1 0 6M17 14.3a5 5 0 0 1 3.5 5.2"/></svg>',
  moments: '<svg viewBox="0 0 24 24"><path d="M5.5 21V4M5.5 4.5h11.5l-2.2 4 2.2 4H5.5"/></svg>',
  aim: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="1.2"/><path d="M12 2.5v4.5M12 17v4.5M2.5 12H7M17 12h4.5"/></svg>',
};
/** Seconds played in n buckets of `size` ms from `from` (for the small curves). */
function sparkData(sessions, from, n, size) {
  const out = new Array(n).fill(0);
  for (const x of sessions) {
    if (x.end <= from) continue;
    for (let i = Math.max(0, Math.floor((x.start - from) / size)); i < n; i++) {
      const a = from + i * size;
      if (a >= x.end) break;
      const part = Math.min(x.end, a + size) - Math.max(x.start, a);
      if (part > 0) out[i] += part / 1000;
    }
  }
  return out;
}
function sparkline(vals) {
  if (!vals.some((v) => v > 0)) return '';
  const max = Math.max(...vals, 1);
  const n = Math.max(vals.length - 1, 1);
  const pts = vals.map((v, i) => `${((i / n) * 100).toFixed(1)},${(28 - (v / max) * 24).toFixed(1)}`).join(' L');
  return `<svg class="sb-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path class="a" d="M0,30 L${pts} L100,30Z"></path><path class="l" d="M${pts}"></path></svg>`;
}
/* ---------------- « Tes analyses de la semaine » (Vue d'ensemble, rules and texts in src/insights.js) ---------------- */
/** The sentences that still hold (a game started again since Monday takes its sentence away). */
function insightsNow() {
  const I = window.Insights; const info = state.stats && state.stats.insights;
  if (!I || !info) return [];
  const shown = new Map(visibleGames().map((g) => [g.id, g]));
  return info.items.filter((it) => I.stillTrue(it, shown.get(it.p.game), info.to, state.running.has(it.p.game)));
}
/** One sentence in the language of the interface, its values in bold. */
function insightText(it) {
  const lang = document.documentElement.lang || 'fr';
  // the month as it is written after a day (Russian: « с марта »), with its year when it is an old one
  const month = (t) => {
    const p = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long' }).formatToParts(new Date(t)).find((x) => x.type === 'month').value;
    return Date.now() - t > 300 * 86400000 ? `${p} ${new Date(t).getFullYear()}` : p;
  };
  const dur = (v) => trPart(fmtTime(v / 1000, '0 h')).replace(/ /g, '\u00a0'); // « 16 h 36 min » never cut at the end of a line
  const val = {
    h: dur, h2: dur,
    game: (v) => (byId(v) || {}).name || '', genre: (v) => trPart(window.PlayerType.GENRES[v].name), month,
    day: (v) => new Date(2024, 0, 7 + v).toLocaleDateString(lang, { weekday: 'long' }), // 7 January 2024 is a Sunday
  };
  return esc(trPart(window.Insights.BY_ID[it.id].text)).replace(/\{(\w+)\}/g, (m, k) => (it.p[k] === undefined ? m : `<b>${esc(val[k] ? val[k](it.p[k]) : it.p[k])}</b>`))
    .replace(/\.<\/b>\./g, '.</b>'); // German « 45 Min. » at the end: one full stop
}
function insightsCard() {
  const I = window.Insights; const info = state.stats && state.stats.insights;
  if (!I || !info) return '';
  const list = insightsNow();
  const head = '<div class="sti-head"><h2>Tes analyses de la semaine</h2><small>Nouvelles phrases chaque lundi</small></div>';
  if (!list.length) {
    return `<section class="panel sti">${head}<p class="sti-none"><span class="stx-cic" aria-hidden="true">${STATS_CAT_IC.habits}</span><span>${info.ready ? 'Rien de marquant à signaler cette semaine.' : 'Tes premières analyses arrivent un lundi, après deux semaines et 5 h de jeu suivies par Linkgeek.'}</span></p></section>`;
  }
  return `<section class="panel sti">${head}<div class="sti-list" data-n="${list.length}">${list.map((it) => {
    const r = I.BY_ID[it.id];
    return `<button class="sti-row" data-insight="${esc(it.id)}" data-k="${r.cat}"><span class="stx-cic" aria-hidden="true">${STATS_CAT_IC[r.cat]}</span><span class="sti-txt" translate="no">${insightText(it)}</span><svg class="sti-go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>`;
  }).join('')}</div></section>`;
}
/** Click on a sentence: its category, on the period it talks about, and the matching block lit for a moment. */
function openInsight(id) {
  const r = window.Insights && window.Insights.BY_ID[id]; const it = r && insightsNow().find((x) => x.id === id);
  if (!it) return;
  state.statsPeriod = r.open.per; // for this visit: the player's own choice of period stays saved
  openStatsCat(r.open.cat);
  const pane = document.querySelector('.stx-main'); if (!pane) return;
  const sel = r.open.focus === 'game' ? `[data-open="${CSS.escape(it.p.game)}"]` : r.open.focus;
  const el = sel ? pane.querySelector(sel) : pane.querySelector('.panel');
  if (!el) return;
  if (sel) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el.classList.add('stx-lit'); setTimeout(() => el.classList.remove('stx-lit'), 1800);
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-insight]'); if (b) openInsight(b.dataset.insight); });

/* ---------------- « Moments forts »: next milestones and timeline (rules and dates in src/moments.js, data from stats:get) ---------------- */
const MO_IC = {
  first: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
  hours: '<svg viewBox="0 0 24 24"><path d="M7 3.5h10M7 20.5h10M8 3.5v3.2c0 2.4 4 3.6 4 5.3s-4 2.9-4 5.3v3.2M16 3.5v3.2c0 2.4-4 3.6-4 5.3s4 2.9 4 5.3v3.2"/></svg>',
  session: '<svg viewBox="0 0 24 24"><path d="M13 3 5.5 13.5H12L11 21l7.5-10.5H12z"/></svg>',
  streak: STATS_CAT_IC.habits,
  level: '<svg viewBox="0 0 24 24"><path d="m6 12 6-6 6 6M6 18.5l6-6 6 6"/></svg>',
  pass: '<svg viewBox="0 0 24 24"><path d="M3.5 8a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4zM14 6v2.5M14 11v2M14 15.5V18"/></svg>',
  trophy: '<svg viewBox="0 0 24 24"><path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0zM7.5 5.5H4.5c0 3 1 4.5 3.2 4.8M16.5 5.5h3c0 3-1 4.5-3.2 4.8M12 13.5V17M8.5 20h7M9.5 20c0-1.7 1-3 2.5-3s2.5 1.3 2.5 3"/></svg>',
};
const moChip = (k) => `<span class="stx-cic" aria-hidden="true">${MO_IC[k]}</span>`;
/** A template in the language of the interface, its values in bold. */
const moFill = (tpl, val) => esc(trPart(tpl)).replace(/\{(\w+)\}/g, (m, k) => (val[k] === undefined ? m : `<b>${esc(val[k])}</b>`));
const moDur = (sec) => trPart(fmtTime(Math.max(60, sec), '0 h')).replace(/ /g, '\u00a0');
const moHours = (h) => trPart(fmtHours(h * 3600)).replace(/[ \u202f]/g, '\u00a0');
/** `mine`: written by the player, for a picture they share. */
function moText(x, mine = false) {
  switch (x.k) {
    case 'first': return moFill(x.real ? 'Premier lancement de {game}' : 'Première partie de {game} suivie par Linkgeek', { game: x.name });
    case 'hours': return moFill('{h} de jeu sur {game}', { h: moHours(x.h), game: x.name });
    case 'session': return moFill(mine ? 'Mon record de session : {h} sur {game}' : 'Ton record de session : {h} sur {game}', { h: moDur(x.ms / 1000), game: x.name });
    case 'streak': return moFill(mine ? 'Ma plus longue série : {n} jours de jeu de suite' : 'Ta plus longue série : {n} jours de jeu de suite', { n: x.n });
    case 'level': return moFill('Niveau {n} atteint', { n: x.n });
    case 'pass': return moFill('Link Pass, saison {s} : palier {n} atteint', { s: x.season, n: x.n });
    default: return moFill('Trophée débloqué : {name}', { name: trPart(x.name) });
  }
}
/** The ones worth a larger line. */
const moBig = (x) => (x.k === 'hours' && x.h >= 500) || x.k === 'trophy' || (['level', 'pass'].includes(x.k) && x.n >= 100);
function momentsNext() {
  const info = state.stats && state.stats.moments;
  if (!info) return '';
  const head = '<div class="sti-head"><h2>Prochaines étapes</h2></div>';
  if (!info.next.length) return `<section class="panel mo-nx">${head}<p class="sti-none">${moChip('hours')}<span>Lance un jeu avec Linkgeek ouvert : tes prochains caps apparaîtront ici.</span></p></section>`;
  const card = (x) => {
    const g = x.game && byId(x.game);
    const one = x.left === 1;
    const txt = x.k === 'hours' ? moFill('Plus que {left} pour atteindre {goal} sur {game}', { left: x.left >= 36000 ? moHours(Math.ceil(x.left / 3600)) : moDur(x.left), goal: moHours(x.h), game: x.name })
      : x.k === 'level' ? moFill('Plus que {left} XP pour atteindre le niveau {n}', { left: x.left.toLocaleString(userLoc()), n: x.n })
        : x.k === 'pass' ? moFill(one ? "Plus qu'un palier pour atteindre le palier {n} du Link Pass" : 'Plus que {left} paliers pour atteindre le palier {n} du Link Pass', { left: x.left, n: x.n })
          : moFill(one ? 'Encore un jour de jeu pour battre ta plus longue série' : 'Encore {left} jours de jeu pour battre ta plus longue série', { left: x.left });
    const ends = x.k === 'hours' ? [moHours(Math.floor(x.value / 3600)), moHours(x.h)]
      : x.k === 'level' ? [`${trPart('Niveau')} ${x.value}`, `${trPart('Niveau')} ${x.n}`]
        : x.k === 'pass' ? [`${trPart('Palier')} ${x.value}`, `${trPart('Palier')} ${x.n}`] : [trPart(`${x.value} jours`), trPart(`${x.goal} jours`)];
    const pct = Math.round(x.pct * 1000) / 10;
    const tag = g ? 'button' : 'div';
    return `<${tag} class="mo-card" data-k="${x.k}"${g ? ` data-open="${esc(g.id)}"` : ''}>
        ${g ? coverHtml(g, 'thumb') : moChip(x.k)}
        <span class="mo-t" translate="no">${txt}</span>
        <span class="mo-g" role="progressbar" aria-label="Progression" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.floor(pct)}"><i style="width:${pct}%"></i></span>
        <span class="mo-e" translate="no"><span>${esc(ends[0])}</span><span>${esc(ends[1])}</span></span>
      </${tag}>`;
  };
  return `<section class="panel mo-nx">${head}<div class="mo-cards" data-n="${info.next.length}">${info.next.map(card).join('')}</div></section>`;
}
const MO_SHOWN = 12;
function momentsTimeline(per) {
  const info = state.stats && state.stats.moments;
  if (!info) return '';
  const lang = document.documentElement.lang || 'fr';
  const list = info.dated.filter((x) => !per.from || x.at >= per.from);
  const undated = per.from ? [] : info.undated;
  const head = `<div class="sti-head"><h2>Ta frise${per.from ? ` <small class="per-h">· ${per.label}</small>` : ''}</h2></div>`;
  if (!list.length && !undated.length) {
    return `<section class="panel mo-tl">${head}<p class="sti-none">${moChip('first')}<span>${per.from ? 'Aucun moment fort sur cette période.' : 'Tes moments forts apparaîtront ici : premiers lancements, caps d\'heures, records, niveaux et trophées rares.'}</span></p></section>`;
  }
  const shown = state.momentsAll ? list : list.slice(0, MO_SHOWN);
  const row = (x) => {
    const g = x.game && byId(x.game); const tag = g ? 'button' : 'div';
    const day = new Date(x.at).toLocaleDateString(lang, { day: 'numeric', month: 'short' });
    return `<li><${tag} class="mo-row${moBig(x) ? ' big' : ''}" data-k="${x.k}"${g ? ` data-open="${esc(g.id)}"` : ''}>${moChip(x.k)}<span class="mo-t" translate="no">${moText(x)}</span>${g ? coverHtml(g, 'thumb') : ''}<time translate="no" datetime="${new Date(x.at).toISOString()}"${x.about ? ' data-about' : ''}>${x.about ? esc(trPart('vers le {date}').replace('{date}', day)) : esc(day)}</time></${tag}></li>`;
  };
  const months = [];
  for (const x of shown) {
    const d = new Date(x.at); const key = `${d.getFullYear()}-${d.getMonth()}`;
    if (!months.length || months[months.length - 1].key !== key) months.push({ key, label: d.toLocaleDateString(lang, { month: 'long', year: 'numeric' }), rows: [] });
    months[months.length - 1].rows.push(x);
  }
  const before = undated.filter((x) => x.k === 'hours'); const lost = undated.filter((x) => x.k !== 'hours');
  const tile = (x) => {
    const g = x.game && byId(x.game); const tag = g ? 'button' : 'div';
    return `<${tag} class="mo-tile" data-k="${x.k}"${g ? ` data-open="${esc(g.id)}"` : ''}>${g ? coverHtml(g, 'thumb') : moChip(x.k)}<span class="mo-t" translate="no">${x.k === 'hours' ? `<b>${esc(moHours(x.h))}</b> ${esc(x.name)}` : moText(x)}</span></${tag}>`;
  };
  return `<section class="panel mo-tl">${head}
      ${list.length ? '' : `<p class="sti-none mo-soon">${moChip('first')}<span>Tes prochains moments forts s'ajouteront ici, avec leur date.</span></p>`}
      ${months.map((m) => `<h3 class="mo-m" translate="no">${esc(m.label)}</h3><ol class="mo-list">${m.rows.map(row).join('')}</ol>`).join('')}
      ${list.length > shown.length ? `<button class="ghost mo-more" data-moments-all>Voir toute la frise</button>` : ''}
      ${before.length ? `<div class="mo-old"><h3 class="mo-m">Atteint avant le suivi Linkgeek</h3><p>Steam donne ton temps de jeu total, mais pas le jour où tu as passé chaque cap.</p><div class="mo-tiles">${before.map(tile).join('')}</div></div>` : ''}
      ${lost.length ? `<div class="mo-old"><h3 class="mo-m">Date non enregistrée</h3><div class="mo-tiles">${lost.map(tile).join('')}</div></div>` : ''}
    </section>`;
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-moments-all]')) { state.momentsAll = true; render(true); } });

/* ---------------- « Ton type de joueur » and « Tes genres » (Vue d'ensemble, rules in src/playertype.js) ---------------- */
/** « décembre 2026 », in the language of the interface. */
// in the language of the interface (userLoc() follows the country, which can be French in an English interface)
const ptMonth = (key, o = { month: 'long', year: 'numeric' }) => { const [y, m] = String(key).split('-').map(Number); return new Date(y, m - 1, 15).toLocaleDateString(document.documentElement.lang || 'fr', o); };
function playerTypeCard() {
  const P = window.PlayerType; const info = state.stats && state.stats.playerType;
  if (!P || !info) return '';
  if (!info.current) {
    const pct = Math.min(100, (info.tracked / info.min) * 100);
    return `<section class="ptc need" style="--p1:#9aa4ff;--p2:#4040e0">
      <div class="ptc-art">${P.MYSTERY}</div>
      <div class="ptc-txt">
        <span class="ptc-k">Ton type de joueur</span>
        <h2 class="ptc-name">Joue encore un peu pour découvrir ton type de joueur</h2>
        <div class="ptc-gauge" role="progressbar" aria-label="Temps suivi" aria-valuemin="0" aria-valuemax="${info.min}" aria-valuenow="${info.tracked}"><i style="width:${pct.toFixed(1)}%"></i></div>
        <small class="ptc-sub"><b>${esc(fmtTime(info.tracked * 3600, '0 h'))}</b> <span>suivies sur</span> <b>${info.min} h</b> <span>· ton type apparaît ici, puis change le 1er de chaque mois</span></small>
      </div></section>`;
  }
  const c = info.current; const T = P.BY_ID[c.type] || P.TYPES[P.TYPES.length - 1];
  const hist = info.history.filter((h) => P.BY_ID[h.type]).slice(0, 4);
  return `<section class="ptc" style="--p1:${T.c1};--p2:${T.c2}">
      <div class="ptc-art">${T.art}</div>
      <div class="ptc-txt">
        <span class="ptc-k"><span>Ton type de joueur</span> · <span translate="no">${esc(ptMonth(info.key))}</span></span>
        <h2 class="ptc-name">${esc(T.name)}</h2>
        <p class="ptc-line">${esc(T.line)}</p>
        <div class="ptc-why">${P.reasons(c.facts).map((r) => `<span>${esc(r)}</span>`).join('')}</div>
        <small class="ptc-sub">${c.basis === 'month' ? `<span>D'après tes parties de</span> <span translate="no">${esc(ptMonth(c.at ? P.monthOf(c.at).prevKey : info.key, { month: 'long' }))}</span>` : '<span>D\'après toutes tes parties suivies</span>'} · <span>nouveau calcul le 1er du mois</span></small>
        <div class="ptc-acts"><button class="ptc-share" data-pt-share><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg><span>Partager</span></button>
          ${hist.length ? `<div class="ptc-hist"><small>Mois précédents</small>${hist.map((h) => { const t = P.BY_ID[h.type]; return `<span class="ptc-h" title="${esc(t.name)}" style="--p1:${t.c1};--p2:${t.c2}"><i>${t.art}</i><span translate="no">${esc(ptMonth(h.key, { month: 'short' }))}</span></span>`; }).join('')}</div>` : ''}
        </div>
      </div></section>`;
}
/** Time per genre on the period (« depuis toujours »: Steam time + time tracked by Linkgeek). */
function genreCard(games, perH) {
  const P = window.PlayerType; if (!P) return '';
  const gen = new Map(games.map((g) => [g.id, g.genres || []]));
  const tm = P.genreTime(games.map((g) => ({ gameId: g.id, ms: g.playtimeSec * 1000 })), (id) => gen.get(id));
  const total = Object.values(tm).reduce((a, b) => a + b, 0);
  const rows = Object.keys(P.GENRES).filter((k) => tm[k] > 0).map((k) => ({ k, name: P.GENRES[k].name, color: P.GENRES[k].color, ms: tm[k] })).sort((a, b) => b.ms - a.ms);
  if (tm.other > 0) rows.push({ k: 'other', name: 'Genre inconnu', color: '#8a8fa3', ms: tm.other });
  const head = `<h2>Tes genres${perH}</h2>`;
  if (!(total >= 60000)) return `<section class="panel stg-panel">${head}<div class="empty">Pas encore de temps de jeu sur cette période.</div></section>`;
  const R = 48, C = 2 * Math.PI * R; let off = 0;
  const arcs = rows.map((r) => { const len = (r.ms / total) * C; const a = `<circle r="${R}" cx="60" cy="60" style="stroke:${r.color}" stroke-dasharray="${Math.max(len - 2.5, 0.01).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"></circle>`; off += len; return a; }).join('');
  const lead = rows.find((r) => r.k !== 'other') || rows[0];
  const pct = (ms) => `${Math.round((ms / total) * 100)} %`;
  return `<section class="panel stg-panel">${head}
      <div class="stg">
        <div class="stg-ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="stg-bg" r="${R}" cx="60" cy="60"></circle>${arcs}</svg>
          <div class="stg-c"><b>${pct(lead.ms)}</b><span>${esc(lead.name)}</span></div></div>
        <div class="stg-list">${rows.map((r) => `<div class="stg-row"><i style="background:${r.color}"></i><span>${esc(r.name)}</span><b>${esc(fmtHours(r.ms / 1000))}</b><em>${pct(r.ms)}</em></div>`).join('')}</div>
      </div>
      ${tm.other / total >= 0.25 ? '<p class="stg-note">Le genre d\'un jeu se corrige sur sa fiche (bloc « Genre »).</p>' : ''}
    </section>`;
}
/** Picture of the player type for the « Partager » button (1080 x 1350, like the stats picture). */
async function drawTypeCard(cv, info) {
  const P = window.PlayerType; const c = info.current; const T = P.BY_ID[c.type];
  const x = cv.getContext('2d'); const W = cv.width, H = cv.height;
  const tr = (s) => trPart(s) || s;
  try { await document.fonts.load('800 80px Outfit'); } catch { /* the system font is used */ }
  const F = 'Outfit, "Segoe UI", sans-serif';
  const bg = x.createLinearGradient(0, 0, W * 0.4, H);
  bg.addColorStop(0, T.c1); bg.addColorStop(0.45, T.c2); bg.addColorStop(1, '#0b0d16');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const gl = x.createRadialGradient(W - 140, 160, 0, W - 140, 160, 620); gl.addColorStop(0, 'rgba(255,255,255,.22)'); gl.addColorStop(1, 'transparent');
  x.fillStyle = gl; x.fillRect(0, 0, W, H);
  // the drawing
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(T.art.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="560" height="560" '));
  try { await img.decode(); x.save(); x.shadowColor = 'rgba(0,0,0,.25)'; x.shadowBlur = 40; x.shadowOffsetY = 18; x.drawImage(img, (W - 560) / 2, 110, 560, 560); x.restore(); } catch { /* no drawing */ }
  const wrap = (s, max) => { const out = []; let line = ''; for (const w of String(s).split(' ')) { const t = line ? `${line} ${w}` : w; if (x.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; } if (line) out.push(line); return out; };
  x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  x.fillStyle = 'rgba(255,255,255,.78)'; x.font = `700 30px ${F}`;
  x.fillText(`${tr('Mon type de joueur')} · ${ptMonth(info.key)}`, W / 2, 760);
  x.fillStyle = '#fff'; x.font = `800 92px ${F}`;
  let y = 860; for (const l of wrap(tr(T.name), W - 140).slice(0, 2)) { x.fillText(l, W / 2, y); y += 98; }
  x.fillStyle = 'rgba(255,255,255,.88)'; x.font = `500 36px ${F}`;
  y += 4; for (const l of wrap(tr(T.line), W - 200).slice(0, 3)) { x.fillText(l, W / 2, y); y += 48; }
  // the reasons, as pills
  x.font = `700 30px ${F}`;
  const pills = P.reasons(c.facts).map((r) => tr(r)); const pw = pills.map((p) => x.measureText(p).width + 56);
  let px = (W - (pw.reduce((a, b) => a + b, 0) + 16 * (pills.length - 1))) / 2; const py = y + 30;
  pills.forEach((p, i) => {
    x.fillStyle = 'rgba(255,255,255,.18)'; x.beginPath(); x.roundRect(px, py, pw[i], 64, 32); x.fill();
    x.fillStyle = '#fff'; x.fillText(p, px + pw[i] / 2, py + 43); px += pw[i] + 16;
  });
  // signature
  const name = (state.profile && state.profile.name) || 'Joueur';
  x.fillStyle = 'rgba(255,255,255,.7)'; x.font = `700 30px ${F}`; x.textAlign = 'left'; x.fillText(name, 70, H - 70);
  x.textAlign = 'right'; x.fillStyle = '#fff'; x.font = `800 34px ${F}`; x.fillText('Linkgeek', W - 70, H - 70);
}
function playerTypeShare() {
  const info = state.stats && state.stats.playerType;
  if (!info || !info.current || !window.PlayerType) return;
  imageModal({ title: 'Partager mon type de joueur', intro: 'Une image de ton type de joueur, prête à partager (format portrait 1080 × 1350).', file: `Linkgeek-type-${info.key}`, draw: (cv) => drawTypeCard(cv, info) });
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-pt-share]')) playerTypeShare(); });

/** The dashboard at the top of the Statistiques page: everything that matters on one screen. */
function statsBento({ per, sess, games, t, played, top, rec, plat, perTime }) {
  const DAY = 86400000;
  const now = Date.now();
  const all = allSessions();
  // hero: total time on the artwork of the most played game
  const lead = top[0] || [...games].sort((x, y) => y.playtimeSec - x.playtimeSec)[0];
  const art = lead && heroSrc(lead);
  const total = per.from ? perTime : t.time;
  const big = fmtHours(total).replace(/\s*h$/, '');
  const days = Math.round(total / 86400);
  const tracked = games.filter((g) => !OWN_PLAYTIME.has(g.source)).reduce((x, g) => x + g.playtimeSec, 0);
  const subs = per.from
    ? [`Suivi par Linkgeek · ${per.label}`]
    : [`${played.length} déjà lancés · ${t.count - played.length} jamais joués`, tracked ? `Steam + ${fmtHours(tracked)} suivies par Linkgeek` : 'Temps Steam · les autres jeux se comptent quand Linkgeek est ouvert'];
  const hero = `<div class="sb-card sb-hero">
      ${art ? `<div class="sb-hero-art" style="background-image:url('${esc(art)}')"></div>` : ''}
      <div class="sb-hero-txt">
        <span class="sb-k">${per.from ? 'Temps de jeu' : 'Temps de jeu total'}</span>
        <div class="sb-big"><b>${esc(big)}</b><i>h</i></div>
        ${days >= 1 ? `<span class="sb-days">≈ ${days} jour${days > 1 ? 's' : ''} non-stop</span>` : ''}
        ${subs.map((x) => `<small>${esc(x)}</small>`).join('')}
        ${lead && lead.playtimeSec > 0 ? `<button class="sb-lead" data-open="${esc(lead.id)}"><span>Ton jeu n°1</span><b>${esc(lead.name)}</b></button>` : ''}
      </div>
    </div>`;
  // this week (rolling 7 days) or, on a period, its sessions
  let second;
  if (per.from) {
    const year = per.key === 'year';
    const n = year ? Math.max(2, Math.ceil((now - mondayOf(per.from)) / (7 * DAY))) : per.days;
    const from = year ? mondayOf(per.from) : new Date(now).setHours(0, 0, 0, 0) - (n - 1) * DAY;
    second = `<button class="sb-card sb-click" data-stats-cat="time">
        <span class="sb-k">Sessions</span><b class="sb-v">${sess.length}</b>
        <small>${esc(sess.length ? `Durée moyenne ${fmtDur((perTime * 1000) / sess.length)}` : 'Aucune session sur cette période')}</small>
        ${sparkline(sparkData(sess, from, n, year ? 7 * DAY : DAY))}</button>`;
  } else {
    const wk = playedBetween(all, now - 7 * DAY, now) / 1000;
    const prev = playedBetween(all, now - 14 * DAY, now - 7 * DAY) / 1000;
    let delta = '<span>Suivi par Linkgeek</span>';
    if (prev >= 60) {
      const pct = Math.round(((wk - prev) / prev) * 100);
      delta = `<span class="cmp-d ${pct > 0 ? 'up' : pct < 0 ? 'down' : ''}">${pct > 0 ? '↑' : pct < 0 ? '↓' : '='} ${Math.abs(pct)} %</span> <span>vs les 7 jours d'avant</span>`;
    } else if (wk >= 60) delta = '<span class="cmp-d up">nouveau</span>';
    second = `<button class="sb-card sb-click" data-stats-cat="time">
        <span class="sb-k">Cette semaine</span><b class="sb-v">${wk >= 60 ? esc(fmtTime(wk)) : '0 h'}</b>
        <small>${delta}</small>
        ${sparkline(sparkData(all, new Date(now).setHours(0, 0, 0, 0) - 6 * DAY, 7, DAY))}</button>`;
  }
  // longest session
  const lg = rec && rec.longest && byId(rec.longest.gameId);
  const record = `<button class="sb-card sb-click" data-stats-cat="moments">
      <span class="sb-k">Session la plus longue</span>
      <b class="sb-v">${rec && rec.longest ? esc(fmtDur(rec.longest.ms)) : '—'}</b>
      <small>${rec && rec.longest ? `<span>${esc(lg ? lg.name : 'Jeu supprimé')}</span> · <span>${esc(new Date(rec.longest.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }))}</span>` : '<span>Pas encore de session suivie</span>'}</small>
    </button>`;
  // platforms by disk space
  const bySize = [...plat].sort((x, y) => y.size - x.size).slice(0, 4);
  const maxSize = Math.max(...bySize.map((p) => p.size), 1);
  const platforms = `<button class="sb-card sb-click" data-stats-cat="games">
      <div class="sb-row"><span class="sb-k">Répartition par plateforme</span><b class="sb-sz">${esc(fmtSize(t.size))}</b></div>
      <div class="sb-plats">${bySize.map((p) => `<div class="sb-pr"><span>${esc(p.label)}</span><div class="sb-bar"><i style="width:${Math.max(2, (p.size / maxSize) * 100)}%;background:${p.color}"></i></div><b>${esc(fmtSize(p.size))}</b></div>`).join('')}</div>
    </button>`;
  // most played games, as covers
  const five = top.slice(0, 5);
  const covers = `<div class="sb-card sb-top">
      <div class="sb-row"><span class="sb-k">Tes jeux les plus joués</span>${top.length ? '<button class="sb-more" data-stats-cat="games">Top 10</button>' : ''}</div>
      ${five.length ? `<div class="sb-covers">${five.map((g) => `<button class="sb-game" data-open="${esc(g.id)}" title="${esc(g.name)}">${coverHtml(g, 'cover')}<span>${esc(fmtHours(g.playtimeSec))}</span></button>`).join('')}${'<i></i>'.repeat(5 - five.length)}</div>`
        : `<div class="sb-empty">${per.from ? 'Aucune partie suivie sur cette période.' : 'Aucun temps de jeu enregistré pour le moment.'}</div>`}
    </div>`;
  // when you play, as a small grid
  const grid = heatGrid(per.from ? sess : all, per.from ? Math.max(1, per.days / 7) : 12);
  const hmax = Math.max(...grid.flat());
  const day = dayClockData(allSessions(), per.from, null); const favH = day ? day.peak : 0; // same hour as the clock of Habitudes
  const heat = `<button class="sb-card sb-click sb-hours" data-stats-cat="habits">
      <span class="sb-k">Quand tu joues</span>
      ${hmax >= 1 ? `<div class="sb-heat">${grid.map((row) => row.map((m) => `<i style="--v:${(m / hmax).toFixed(2)}"></i>`).join('')).join('')}</div>
        <small><span>Heure préférée</span> <b>${favH} h – ${(favH + 1) % 24} h</b></small>`
        : '<div class="sb-empty">Joue un peu avec Linkgeek ouvert : la grille se remplira avec tes horaires de jeu.</div>'}
    </button>`;
  return `<div class="sbento">${hero}${second}${record}${covers}${heat}${platforms}</div>`;
}

/* ---------------- Profile ---------------- */
function avatarHtml(cls, framed = true) {
  const p = state.profile || {};
  const inner = p.avatar
    ? `<img class="${cls}" src="${esc(p.avatar)}" alt="">`
    : `<div class="${cls}">${esc(initials(p.name || 'Joueur'))}</div>`;
  return framed && p.frame ? `<span class="av-frame r-${esc(p.frame)}" title="Contour ${esc(rankName(p.frame))}">${inner}</span>` : inner;
}
// frames sold in the Boutique (names also known here so friends' frames get a label)
const SHOP_FRAME_NAMES = {
  f_braise: 'Braise', f_maree: 'Marée', f_orage: 'Orage', f_phenix: 'Phénix', f_cartouche: 'Cartouche', f_pixel: '8 bits', f_crt: 'Néon CRT', f_boss: 'Boss final',
  f_acier: 'Acier brossé', f_marbre: 'Marbre', f_or: 'Or liquide', f_lune: 'Lune', f_constel: 'Constellation', f_sceau: 'Sceau', f_trounoir: 'Trou noir',
};
const rankName = (key) => (RANKS.find((r) => r.key === key) || {}).name || SHOP_FRAME_NAMES[key] || key;

/* ---- Rank frames: chosen in the "Modifier le profil" window ---- */
const CROWN_LOCK = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

function top5() {
  const ids = (state.profile && state.profile.top5) || [];
  return Array.from({ length: 5 }, (_, i) => (ids[i] ? byId(ids[i]) || null : null));
}

/* ---- Profile page: identity banner, then tabs (same tabs as the Statistiques page) ---- */
const PF_TABS = [['overview', 'Aperçu'], ['ach', 'Succès'], ['titles', 'Titres'], ['games', 'Jeux'], ['stats', 'Stats']];

function top5Section(picks) {
  return `<section class="section">
      <div class="section-head">
        <div><h2>Mes 5 jeux préférés</h2><div class="sub">Clique sur une case pour choisir un jeu · glisse une jaquette pour changer l'ordre</div></div>
      </div>
      <div class="top5">
        ${picks.map((g, i) => g ? `
          <div class="slot filled" data-slot="${i}" draggable="true" title="Changer le jeu n°${i + 1}">
            <div class="rank">${i + 1}</div>
            <button class="slot-clear" data-slot-clear="${i}" title="Retirer ce jeu">✕</button>
            ${coverHtml(g)}
            <div class="slot-info"><b title="${esc(g.name)}">${esc(g.name)}</b><span><span class="dot ${g.source}"></span>${esc(fmtTime(g.playtimeSec, 'Pas encore joué'))}</span></div>
          </div>` : `
          <div class="slot empty" data-slot="${i}" title="Choisir le jeu n°${i + 1}">
            <div class="rank">${i + 1}</div>
            <div class="slot-empty"><span class="plus"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span>Choisir un jeu</div>
          </div>`).join('')}
      </div>
    </section>`;
}

/** Overview, right column: the titles closest to being earned, the records, the social links. */
function titlesGlance() {
  const list = (state.shop && state.shop.titles) || [];
  if (!list.length) { if (!state.shop) loadShop(); return ''; }
  const rank = (t) => (t.equipped ? 0 : t.unlockedAt ? 1 : 2 - t.value / t.goal / 2);
  const shown = [...list].sort((a, b) => rank(a) - rank(b)).slice(0, 4);
  return `<section class="pf-card">
    <header><h3>Titres</h3><button class="link" data-pf-tab="titles"><span>Voir les</span> <span>${list.length}</span></button></header>
    ${shown.map((t) => `<div class="pg-ti ${t.unlockedAt ? 'got' : ''}">
      <span class="title-ic">${TITLE_ICONS[t.icon] || I.trophy}</span>
      <div><b>${esc(t.name)}</b><span>${t.equipped ? 'Affiché sous ton pseudo' : t.unlockedAt ? 'Débloqué' : esc(t.desc)}</span></div>
      ${t.unlockedAt ? '' : `<em><span>${t.value} / ${t.goal}</span></em>`}
    </div>`).join('')}
    <footer><span>${list.filter((t) => t.unlockedAt).length}</span> <span>sur</span> <span>${list.length}</span> <span>titres débloqués</span></footer>
  </section>`;
}

/** What Linkgeek itself measured (its tracked sessions), not the playtime reported by Steam. */
function trackedStats() {
  const per = new Map();
  let total = 0; let count = 0; let longest = null;
  for (const s of allSessions()) {
    const len = s.end - s.start;
    if (!(len > 0)) continue;
    total += len; count++;
    per.set(s.gameId, (per.get(s.gameId) || 0) + len);
    if (!longest || len > longest.ms) longest = { ms: len, gameId: s.gameId, at: s.start };
  }
  const top = [...per].filter(([id]) => byId(id)).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, ms]) => ({ g: byId(id), ms }));
  return { total, count, longest: longest && longest.ms >= 60000 ? longest : null, top };
}
const fmtTracked = (ms) => (ms < 60000 ? '0 h' : ms < 3600000 ? fmtDur(ms) : fmtHours(ms / 1000));

/** Overview, right column: the three tracked figures in short. */
function statsGlance() {
  const t = trackedStats();
  const lg = t.longest && byId(t.longest.gameId);
  const row = (label, value, sub) => `<div class="pg-rec"><span>${label}</span><b title="${esc(value)}">${esc(value)}</b>${sub ? `<small title="${esc(sub)}">${esc(sub)}</small>` : ''}</div>`;
  return `<section class="pf-card">
    <header><h3>Stats</h3><button class="link" data-pf-tab="stats">Tout voir</button></header>
    ${row('Temps de jeu avec Linkgeek', fmtTracked(t.total), '')}
    ${row('Session la plus longue', t.longest ? fmtDur(t.longest.ms) : '—', lg ? lg.name : '')}
    ${row('Jeu le plus joué', t.top[0] ? t.top[0].g.name : '—', t.top[0] ? fmtDur(t.top[0].ms) : '')}
  </section>`;
}

function statsPanel() {
  const t = trackedStats();
  const lg = t.longest && byId(t.longest.gameId);
  const dt = (ms) => new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const card = (icon, label, value, sub, g) => `<div class="rec">
      ${g ? `<div class="rec-bg" style="background-image:url('${esc(heroSrc(g) || '')}')"></div>` : ''}
      <div class="rec-ic">${icon}</div>
      <span class="rec-l">${label}</span>
      <b class="rec-v" title="${esc(value)}">${esc(value)}</b>
      <span class="rec-s">${sub}</span>
    </div>`;
  if (!t.count) return `<section class="section">
    <div class="section-head"><div><h2>Stats</h2><div class="sub">Calculées à partir des sessions suivies par Linkgeek</div></div></div>
    <div class="empty" style="padding:34px 20px"><b>Pas encore de sessions suivies</b>Laisse Linkgeek tourner (il reste dans la barre des tâches) : chaque partie sera enregistrée automatiquement, quel que soit le launcher utilisé.</div>
  </section>`;
  return `<section class="section">
    <div class="section-head"><div><h2>Stats</h2><div class="sub">Calculées à partir des sessions suivies par Linkgeek</div></div></div>
    <div class="records two">
      ${card(I.clock, 'Temps de jeu avec Linkgeek', fmtTracked(t.total), `<span>Sessions suivies</span> <span>${t.count}</span>`, null)}
      ${card(I.bolt, 'Session la plus longue', t.longest ? fmtDur(t.longest.ms) : '—',
        t.longest ? `${esc(lg ? lg.name : 'Jeu supprimé')} · ${dt(t.longest.at)}` : 'Pas encore de session suivie', lg)}
    </div>
  </section>
  <section class="section">
    <div class="section-head"><div><h2>Top 3 des jeux les plus joués</h2></div></div>
    <div class="pst-top3">${t.top.map(({ g, ms }, i) => {
      const pct = Math.max(1, Math.round((ms / t.total) * 100));
      return `<button class="pst-game r${i + 1}" data-open="${esc(g.id)}" title="${esc(g.name)}">
        <div class="pst-cov">${coverHtml(g)}<u>${i + 1}</u></div>
        <div class="pst-info"><b>${esc(g.name)}</b><strong>${fmtDur(ms)}</strong>
          <div class="lv-track"><i style="width:${pct}%"></i></div>
          <small><span>${pct} %</span> <span>du temps suivi</span></small></div>
      </button>`;
    }).join('')}</div>
  </section>`;
}

function socialsCard(p) {
  const has = !!p.twitch || Object.keys(p.links || {}).length > 0 || Object.keys(SOCIALS).some((k) => (p.socials || {})[k]);
  return `<section class="pf-card">
    <header><h3>Réseaux</h3></header>
    ${has ? '' : '<p class="pf-card-hint">Ajoute ton Discord, ta chaîne Twitch ou ton TikTok : tes amis les verront sur ton profil.</p>'}
    ${socialIcons(p.socials, true, p.twitch, p.links || {})}
  </section>`;
}

function achievementsPanel(p) {
  const a = p.ach;
  const pct = a && a.total ? Math.round((a.unlocked / a.total) * 100) : 0;
  return `<section class="pf-card pf-ach">
    <div><h3>Succès débloqués</h3><b class="pf-ach-n"><span>${a ? a.unlocked : '—'}</span><span>/</span><span>${a ? a.total : '—'}</span></b></div>
    <div class="pf-ach-bar"><div class="lv-track"><i class="r-gold" style="width:${pct}%"></i></div><small>${pct} %</small></div>
    <button class="btn-glass sm" data-nav="achievements">Voir tous mes succès</button>
  </section>`;
}

function viewProfile() {
  const p = state.profile || { name: 'Joueur' };
  const games = visibleGames();
  const t = totals(games);
  const picks = top5();
  const banner = picks.find(Boolean) || t.top;
  const streak = (p.records && p.records.streak) || { current: 0, best: 0 };
  const tab = PF_TABS.some(([k]) => k === state.profileTab) ? state.profileTab : 'overview';

  const panels = {
    overview: `<div class="pf-ov">
      <div class="pf-ov-main">${showcaseSection(p.showcase)}${top5Section(picks)}</div>
      <div class="pf-ov-side">${liveCard(p.twitchLive, p.twitch, true)}${ytCard(p.youtubeLive, (p.links || {}).youtube, true)}${epicStatsCard(null, (p.links || {}).epic)}${titlesGlance()}</div>
    </div>
    <div class="pf-ov pf-ov-row">${socialsCard(p)}${statsGlance()}</div>`,
    ach: `${showcaseSection(p.showcase)}${achievementsPanel(p)}`,
    titles: titlesSection(),
    games: top5Section(picks),
    stats: statsPanel(),
  };

  return `
  <div class="page">
    <section class="pf-hero">
      <div class="pf-banner ${p.customBanner ? 'custom' : ''}" style="background-image:url('${esc(p.customBanner || (banner ? heroSrc(banner) || '' : ''))}')"></div>
      <div class="pf-main">
        <button class="pf-avatar ${p.frame ? `framed r-${esc(p.frame)}` : ''}" data-edit-profile title="Modifier le profil">
          ${avatarHtml('pf-avatar-img', false)}
          <span class="pf-avatar-edit">${I.edit}<span>Modifier</span></span>
        </button>
        <div class="pf-id">
          <div class="pf-name-wrap">
            <h1 class="pf-name-txt" title="${esc(p.name)}">${esc(p.name)}</h1>
            ${p.level ? `<button class="pf-badge" data-nav="challenges" title="Voir mes défis">${levelBadge(p.level.level, 'lg')}</button>` : ''}
            <span class="pf-pills">${p.admin ? adminTag() : ''}${p.ultimate ? ultimateBadge() : ''}${founderTag(p, true)}</span>
          </div>
          ${p.title ? `<button class="pf-title" data-edit-profile title="Changer de titre">${titleChip(p.title.name, true)}</button>` : ''}
          ${p.bio ? `<p class="pf-bio" translate="no" title="${esc(p.bio)}">${esc(p.bio)}</p>` : '<button class="pf-bio empty" data-edit-profile>＋ Ajouter une bio</button>'}
        </div>
      </div>
      <div class="pf-side">
      ${memberSince(p)}
      <div class="pf-actions">
        <button class="pf-edit" data-pf-share title="Une image de ton profil à partager sur TikTok, Discord…">${I.image}<span>Partager</span></button>
        <button class="pf-edit" data-pf-preview title="Voir ton profil comme tes amis le voient quand ils cliquent sur toi">${I.eye}<span>Aperçu</span></button>
        <button class="pf-edit" data-edit-profile title="Modifier la photo, le pseudo, le titre, le contour, les réseaux et les jeux préférés">${I.edit}<span>Modifier le profil</span></button>
      </div>
      <div class="pf-stats three">
        <div><b>${fmtHours(t.time)}</b><span>de jeu</span></div>
        <div title="${streak.best ? `Record : ${streak.best} jour${streak.best > 1 ? 's' : ''}` : ''}"><b>${streak.current ? `${streak.current} 🔥` : '0'}</b><span>${streak.current > 1 ? 'jours de série' : 'jour de série'}</span></div>
        <button data-nav="achievements" title="Voir mes succès"><b>${p.ach ? `${p.ach.unlocked}/${p.ach.total}` : '—'}</b><span>succès débloqués</span></button>
      </div>
      </div>
    </section>

    <div class="stabs pf-tabs" role="tablist" aria-label="Profil">${PF_TABS.map(([k, label]) => `<button class="${tab === k ? 'on' : ''}" data-pf-tab="${k}" role="tab" aria-selected="${tab === k}">${label}</button>`).join('')}</div>
    ${panels[tab]}
  </div>`;
}

/* ---- Profile: records, membership, social links ---- */
const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const FOUNDERS = 100;

function memberLine(p) {
  return `${memberSince(p)}
    ${founderTag(p)}`;
}
/** "Member since …" (date of the Linkgeek account, or of the first use on this PC). */
function memberSince(p) {
  const since = p.joinedAt || p.localSince;
  if (!since) return '';
  const d = new Date(since);
  return `<span class="pf-member" title="${p.joinedAt ? 'Date de création de ton compte Linkgeek' : 'Date de ta première utilisation de Linkgeek sur ce PC'}">${I.calendar}Membre depuis ${MONTHS_FR[d.getMonth()]} ${d.getFullYear()}</span>`;
}
/** "Founder #n" badge for the first members (pill = star only, the rest in the tooltip). */
function founderTag(p, pill = false) {
  const since = p.joinedAt || p.localSince;
  if (!since || !(p.member && p.member <= FOUNDERS)) return '';
  const tip = `Fondateur #${p.member} : fait partie des ${FOUNDERS} premiers membres de Linkgeek`;
  return pill ? `<span class="founder pill" title="${tip}">★</span>` : `<span class="founder" title="${tip}">★ Fondateur <i>#${p.member}</i></span>`;
}

const SOCIALS = {
  discord: { label: 'Discord', icon: '<svg viewBox="0 0 24 24"><path d="M19.3 5.3A16.6 16.6 0 0 0 15.2 4l-.5 1a15.4 15.4 0 0 0-5.4 0l-.5-1a16.6 16.6 0 0 0-4.1 1.3C2.1 9.2 1.4 13 1.8 16.7a16.8 16.8 0 0 0 5 2.6l1.1-1.7a10.7 10.7 0 0 1-1.7-.8l.4-.3a11.9 11.9 0 0 0 10.2 0l.4.3c-.5.3-1.1.6-1.7.8l1.1 1.7a16.8 16.8 0 0 0 5-2.6c.5-4.3-.8-8.1-2.3-11.4zM8.7 14.4c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2z"/></svg>',
    url: (v) => (/^\d{17,20}$/.test(v) ? `https://discord.com/users/${v}` : null) },
  twitch: { label: 'Twitch', icon: '<svg viewBox="0 0 24 24"><path d="M4.3 2 3 5.4v13.8h4.7V22h2.6l2.7-2.8h3.9l5.2-5.3V2zm16 11-3 3h-4.7l-2.6 2.6V16H6V3.7h14.3zm-3-6.4h-1.7v5h1.7zm-4.6 0H11v5h1.7z"/></svg>',
    url: (v) => `https://www.twitch.tv/${encodeURIComponent(v)}` },
  tiktok: { label: 'TikTok', icon: '<svg viewBox="0 0 24 24"><path d="M16.6 2h-3.3v13.4a2.9 2.9 0 1 1-2.9-2.9c.3 0 .6 0 .9.1V9.2a6.2 6.2 0 1 0 5.3 6.2V8.6a7.6 7.6 0 0 0 4.4 1.4V6.7a4.4 4.4 0 0 1-4.4-4.4z"/></svg>',
    url: (v) => `https://www.tiktok.com/@${encodeURIComponent(v)}` },
};

/** Small clickable icons. Discord usernames cannot be linked: clicking copies them. */
function socialIcons(socials, editable = false, twitch = null, links = null) {
  const s = socials || {};
  // links (Discord / Epic / YouTube verified, see links-ui.js): the typed Discord shows « non vérifié » until linked
  const chip = twitchChip(twitch, s.twitch) + (links ? linkChips(links, s) : '');
  const icons = chip + Object.entries(SOCIALS).filter(([k]) => s[k] && k !== 'twitch' && !(links && k === 'discord')).map(([k, n]) => {
    const url = n.url(s[k]);
    return url
      ? `<a class="soc ${k}" href="${esc(url)}" target="_blank" title="${n.label} : ${esc(s[k])}">${n.icon}</a>`
      : `<button class="soc ${k}" data-copy-social="${esc(s[k])}" title="${n.label} : ${esc(s[k])} (cliquer pour copier)">${n.icon}</button>`;
  }).join('');
  if (!editable) return icons ? `<span class="socials">${icons}</span>` : '';
  return `<span class="socials">${icons}<button class="soc edit" data-edit-socials title="${icons ? 'Modifier mes réseaux' : 'Ajouter mes réseaux (Discord, Twitch, TikTok)'}">${icons ? I.edit : '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>'}${icons ? '' : '<span>Réseaux</span>'}</button></span>`;
}

/* ---- Profile: 3 achievements on display (chosen in "Modifier le profil") + my 2 best cards ---- */
/** Hours this week on the profile: "3,5 h", "45 min", "0 h". */
function fmtWeekH(ms) {
  if (ms < 60000) return '0 h';
  if (ms < 3600000) return `${Math.round(ms / 60000)} min`;
  return `${String(Math.round(ms / 360000) / 10).replace('.', ',')} h`;
}

/* ---- Profile: titles (they are earned, never bought, so they live here and not in the Boutique) ---- */
function titlesSection() {
  const list = (state.shop && state.shop.titles) || [];
  if (!list.length) { if (!state.shop) loadShop(); return ''; }
  return `<section class="section">
    <div class="section-head"><div><h2>Titres</h2><div class="sub">${list.filter((t) => t.unlockedAt).length} / ${list.length} débloqués · remplis la condition pour en gagner un, puis affiche-le sous ton pseudo</div></div></div>
    <div class="title-grid">${list.map(titleCard).join('')}</div>
  </section>`;
}

function showcaseMedal(s, size = '') {
  return `<div class="sc-trophy ${size}">${trophySvg(troArt(s), s.icon)}</div>`;
}
function showcaseSection(list) {
  const slots = Array.from({ length: 5 }, (_, i) => (list && list[i]) || null);
  return `<section class="section">
    <div class="section-head"><div><h2>Succès en vitrine</h2><div class="sub">Tes succès préférés, visibles par tes amis · à choisir avec « Modifier le profil »</div></div></div>
    <div class="showcase">${slots.map((s, i) => s ? `
      <button class="sc-slot filled ${esc(s.rarity || rarityOfRank(s.tier))}" data-nav="achievements" title="${esc(s.desc || '')}">
        ${showcaseMedal(s, 'lg')}
        <b>${esc(s.name)}</b>
        <span class="sc-tier">${esc(s.tierName || '')}</span>
        ${s.at ? `<small>${fmtDayNum(s.at, true)}</small>` : ''}
      </button>` : `
      <button class="sc-slot empty" data-edit-profile title="Choisir un succès">
        <span class="plus"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span>
        <span>Emplacement ${i + 1}</span>
      </button>`).join('')}</div>
  </section>`;
}

/* ---- Profile: one window to edit everything ---- */
/** The cropped banner (canvas of 1500 × 375, see crop-ui.js) → JPEG small enough to be shared with friends. */
function bannerJpeg(cv) {
  for (const q of [0.82, 0.74, 0.66, 0.58, 0.5, 0.42]) {
    const d = cv.toDataURL('image/jpeg', q);
    if (d.length <= 190000) return d;
  }
  // very detailed picture: a smaller banner
  const c2 = document.createElement('canvas'); c2.width = 1050; c2.height = Math.round(1050 * cv.height / cv.width);
  c2.getContext('2d').drawImage(cv, 0, 0, c2.width, c2.height);
  return c2.toDataURL('image/jpeg', 0.6);
}

async function editProfileModal() {
  if (!state.shop) { try { state.shop = await api.getShop(); } catch { /* titles unavailable */ } }
  try { state.ach = await api.getAchievements(); } catch { /* keep the last list */ }
  const p = state.profile || {};
  const unlockedAch = ((state.ach && state.ach.items) || []).filter((it) => it.tier >= 1)
    .sort((a, b) => (b.kind ? 1 : 0) - (a.kind ? 1 : 0) || b.tier - a.tier || a.name.localeCompare(b.name, 'fr'));
  const curShow = Array.from({ length: 5 }, (_, i) => (p.showcase && p.showcase[i] ? p.showcase[i].key : ''));
  const draft = {
    name: p.name || '',
    title: p.title ? p.title.key : '',
    frame: p.frameChoice || 'auto',
    socials: { ...(p.socials || {}) },
    top5: Array.from({ length: 5 }, (_, i) => (p.top5 && p.top5[i]) || ''),
    show: [...curShow],
  };
  const origTop5 = Array.from({ length: 5 }, (_, i) => (p.top5 && p.top5[i]) || null);
  const root = $('#modal-root');
  // showcase and favourite games: tiles with the real trophy / cover, a picker grid opens on click
  const achByKey = (k) => unlockedAch.find((x) => x.key === k);
  const slotX = (kind, i) => `<button class="ep-slot-x" data-ep-clear="${kind}:${i}" title="Retirer" aria-label="Retirer">✕</button>`;
  const showSlots = () => draft.show.map((k, i) => {
    const it = k && achByKey(k);
    return it
      ? `<div class="ep-slot filled" data-ep-slot="show:${i}" title="Changer le succès ${i + 1}"><div class="sc-trophy">${trophySvg(troArt(it), it.icon)}</div><b>${esc(it.name)}</b>${slotX('show', i)}</div>`
      : `<div class="ep-slot empty" data-ep-slot="show:${i}" title="Choisir un succès"><span class="plus"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span><small>Emplacement ${i + 1}</small></div>`;
  }).join('');
  const topSlots = () => draft.top5.map((id, i) => {
    const g = id && byId(id);
    return g
      ? `<div class="ep-slot game filled" data-ep-slot="top:${i}" title="${esc(g.name)}">${coverHtml(g)}<b>${esc(g.name)}</b>${slotX('top', i)}</div>`
      : `<div class="ep-slot empty" data-ep-slot="top:${i}" title="Choisir un jeu"><span class="plus"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span><small>Choisir un jeu</small></div>`;
  }).join('');
  const refreshSlots = () => { $('#ep-show').innerHTML = showSlots(); $('#ep-top').innerHTML = topSlots(); };
  let pickKind = null; // 'show' | 'top' while the picker grid is open
  const closePick = () => { const ov = root.querySelector('.ep-pickov'); if (ov) ov.remove(); pickKind = null; };
  const openPick = (kind, slot) => {
    pickKind = kind;
    const arr = kind === 'show' ? draft.show : draft.top5;
    const ov = document.createElement('div');
    ov.className = 'ep-pickov';
    ov.innerHTML = `<div class="picker-head"><h2>${kind === 'show' ? 'Choisir un succès' : 'Choisir un jeu'}</h2><button class="ghost icon-only" data-ep-pickback title="Retour">✕</button></div>
      <div class="search picker-search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="ep-pq" placeholder="${kind === 'show' ? 'Rechercher un succès…' : 'Rechercher un jeu…'}" autocomplete="off" spellcheck="false"></div>
      <div class="picker-grid" id="ep-pgrid"></div>`;
    root.querySelector('.ep-modal').appendChild(ov);
    const grid = () => {
      const q = $('#ep-pq').value.trim().toLowerCase();
      if (kind === 'show') {
        const list = unlockedAch.filter((it) => !q || it.name.toLowerCase().includes(q));
        return list.map((it) => {
          const pos = arr.indexOf(it.key);
          return `<button class="pick pick-tro ${pos === slot ? 'current' : ''}" data-ep-pick="${esc(it.key)}" title="${esc(it.name)}"><div class="sc-trophy">${trophySvg(troArt(it), it.icon)}</div>${pos >= 0 ? `<span class="pick-rank">#${pos + 1}</span>` : ''}<b>${esc(it.name)}</b><small>${esc(it.tiers[it.tier - 1].name)}</small></button>`;
        }).join('') || '<div class="empty" style="grid-column:1/-1">Aucun succès trouvé</div>';
      }
      const list = games.filter((g) => !q || g.name.toLowerCase().includes(q)).sort((x, y) => y.playtimeSec - x.playtimeSec || x.name.localeCompare(y.name, 'fr'));
      return list.map((g) => {
        const pos = arr.indexOf(g.id);
        return `<button class="pick ${pos === slot ? 'current' : ''}" data-ep-pick="${esc(g.id)}" title="${esc(g.name)}">${coverHtml(g)}${pos >= 0 ? `<span class="pick-rank">#${pos + 1}</span>` : ''}<b>${esc(g.name)}</b></button>`;
      }).join('') || '<div class="empty" style="grid-column:1/-1">Aucun jeu trouvé</div>';
    };
    ov.dataset.slot = slot;
    $('#ep-pgrid').innerHTML = grid();
    $('#ep-pq').oninput = () => { $('#ep-pgrid').innerHTML = grid(); };
    $('#ep-pq').focus();
  };
  const lv = (p.level && p.level.level) || 1;
  const current = [...RANKS].reverse().find((r) => lv >= r.min);
  const frameKey = (f) => (f === 'none' ? null : f === 'auto' ? current && current.key : f);
  const pic = () => (state.profile.avatar ? `<img src="${esc(state.profile.avatar)}" alt="">` : `<div>${esc(initials(draft.name || 'Joueur'))}</div>`);
  const titles = ((state.shop && state.shop.titles) || []).filter((t) => t.unlockedAt);
  const games = [...visibleGames()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));

  const photoBlock = () => `<div class="ep-photo">
      <span class="ep-pic fp-pic ${frameKey(draft.frame) ? `framed r-${frameKey(draft.frame)}` : ''}">${pic()}</span>
      <div class="ep-photo-btns">
        <button class="ghost" data-ep="photo">${I.image}Changer la photo</button>
        ${state.profile.customAvatar ? '<button class="link" data-ep="photo-reset">Revenir à la photo par défaut</button>' : ''}
        <small>Visible par tes amis. Elle est enregistrée tout de suite.</small>
      </div>
    </div>`;
  const bannerBlock = () => `<div class="ep-banner">
      <div class="ep-ban-prev ${state.profile.customBanner ? '' : 'auto'}" style="${state.profile.customBanner ? `background-image:url('${esc(state.profile.customBanner)}')` : ''}">${state.profile.customBanner ? '' : '<span>Bannière automatique : ton jeu préféré</span>'}</div>
      <div class="ep-photo-btns">
        <button class="ghost" data-ep="banner">${I.image}Choisir une image…</button>
        ${state.profile.customBanner ? '<button class="link" data-ep="banner-reset">Revenir à la bannière automatique</button>' : ''}
        <small>Tu choisis le cadrage et le zoom. Visible par tes amis.</small>
      </div>
    </div>`;
  const shopFrames = ((state.shop && state.shop.frames) || []).filter((f) => f.owned || f.inShop);
  const frameOpts = () => [['auto', 'Automatique', true], ...RANKS.map((r) => [r.key, r.name, lv >= r.min, `Débloqué au niveau ${r.min}`]),
    ...shopFrames.map((f) => [f.id, f.name, f.owned, `En vente aujourd'hui dans la Boutique · ${fmtCoins(f.price)} Geek Coins`, true]), ['none', 'Aucun', true]]
    .map(([k, label, ok, why, bought]) => `<button class="ep-frame ${draft.frame === k ? 'active' : ''} ${ok ? '' : 'locked'} ${bought ? 'shop' : ''}" ${ok ? `data-ep-frame="${k}"` : 'disabled'} title="${esc(ok ? label : why)}">
        <span class="fp-pic ${frameKey(k) ? `framed r-${frameKey(k)}` : ''}">${pic()}${ok ? '' : `<i class="fp-lock">${bought ? COIN : CROWN_LOCK}</i>`}</span><small>${esc(label)}</small></button>`).join('');

  root.innerHTML = `<div class="modal-bg"><div class="modal ep-modal" role="dialog" aria-label="Modifier le profil">
    <div class="ep-head"><h2>${I.edit}Modifier le profil</h2><button class="ep-x" data-ep="cancel" title="Fermer">✕</button></div>
    <div class="ep-body">
      <section class="ep-sec"><h3>Photo de profil</h3><div id="ep-photo">${photoBlock()}</div></section>
      <section class="ep-sec"><h3>Bannière</h3><div id="ep-banner">${bannerBlock()}</div></section>
      <section class="ep-sec"><h3>Pseudo</h3><input id="ep-name" class="ep-input" maxlength="32" value="${esc(draft.name)}" spellcheck="false" autocomplete="off"></section>
      <section class="ep-sec"><h3>Bio</h3><input id="ep-bio" class="ep-input" maxlength="80" value="${esc(p.bio || '')}" placeholder="Une ligne sur toi : ton jeu du moment, ce que tu cherches…" spellcheck="true" autocomplete="off">
        <small class="ep-hint"><span>Affichée sous ton titre, visible par tes amis.</span> <span id="ep-bio-n">${(p.bio || '').length}</span>/80</small></section>
      <section class="ep-sec"><h3>Titre</h3>
        <select id="ep-title" class="ep-input"><option value="">Aucun titre</option>${titles.map((t) => `<option value="${esc(t.key)}" ${draft.title === t.key ? 'selected' : ''}>« ${esc(t.name)} »</option>`).join('')}</select>
        <small class="ep-hint">${titles.length ? 'Affiché sous ton pseudo.' : 'Aucun titre débloqué pour l\'instant : remplis leurs conditions (Profil → Titres).'}</small></section>
      <section class="ep-sec"><h3>Contour de photo</h3><div class="ep-frames" id="ep-frames">${frameOpts()}</div></section>
      <section class="ep-sec"><h3>Réseaux</h3>
        ${Object.entries(SOCIALS).map(([k, n]) => k === 'twitch' ? twitchRow('ep-soc-twitch') : k === 'discord' ? linkRow('discord', 'ep-soc-discord') : `<label class="soc-field"><span class="soc ${k}">${n.icon}</span>
          <input id="ep-soc-${k}" class="ep-input" value="${esc(draft.socials[k] || '')}" placeholder="${k === 'discord' ? 'pseudo ou identifiant' : k === 'twitch' ? 'nom de la chaîne' : '@pseudo'}" spellcheck="false" autocomplete="off"></label>`).join('')}
        ${linkRow('epic')}${linkRow('youtube')}
        <small class="ep-hint">Twitch, Discord, Epic Games et YouTube se lient en un clic et s'affichent avec une coche « vérifié ». TikTok : laisse vide pour retirer.</small></section>
      <section class="ep-sec"><h3>Succès en vitrine</h3>
        <div class="ep-slots" id="ep-show">${showSlots()}</div>
        <small class="ep-hint">${unlockedAch.length ? `Seuls tes succès débloqués sont proposés (${unlockedAch.length}).` : 'Débloque un succès pour pouvoir l\'afficher ici.'}</small></section>
      <section class="ep-sec"><h3>Mes 5 jeux préférés</h3>
        <div class="ep-slots" id="ep-top">${topSlots()}</div>
        <small class="ep-hint">Clique sur une case pour choisir un jeu.</small></section>
    </div>
    <div class="row ep-foot"><button class="ghost" data-ep="cancel">Annuler</button><button class="primary" data-ep="save">Enregistrer</button></div>
  </div></div>`;
  $('#ep-name').focus();
  $('#ep-bio').oninput = () => { $('#ep-bio-n').textContent = $('#ep-bio').value.length; };

  const close = () => { root.innerHTML = ''; root.onclick = null; document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') { if (pickKind) closePick(); else close(); } };
  document.addEventListener('keydown', onKey);
  root.onclick = async (e) => {
    if (e.target.classList.contains('modal-bg')) return close();
    const pk = e.target.closest('[data-ep-pick]');
    if (pk && pickKind) {
      e.stopPropagation(); // the tile is removed below: a global click-outside handler must not see a detached target
      const slot = Number(root.querySelector('.ep-pickov').dataset.slot);
      const arr = pickKind === 'show' ? draft.show : draft.top5;
      const v = pk.dataset.epPick;
      const from = arr.indexOf(v);
      if (from >= 0) arr[from] = arr[slot]; // already placed: swap places
      arr[slot] = v;
      closePick(); refreshSlots();
      return;
    }
    if (e.target.closest('[data-ep-pickback]')) { e.stopPropagation(); return closePick(); }
    const clr = e.target.closest('[data-ep-clear]');
    if (clr) { e.stopPropagation(); const [k, n] = clr.dataset.epClear.split(':'); (k === 'show' ? draft.show : draft.top5)[Number(n)] = ''; refreshSlots(); return; }
    const sl = e.target.closest('[data-ep-slot]');
    if (sl) { const [k, n] = sl.dataset.epSlot.split(':'); return openPick(k, Number(n)); }
    const fr = e.target.closest('[data-ep-frame]');
    if (fr) { draft.frame = fr.dataset.epFrame; $('#ep-frames').innerHTML = frameOpts(); $('#ep-photo').innerHTML = photoBlock(); return; }
    const b = e.target.closest('[data-ep]');
    if (!b) return;
    const a = b.dataset.ep;
    if (a === 'cancel') return close();
    if (a === 'photo' || a === 'photo-reset') {
      try {
        const r = a === 'photo' ? await changePhoto(root.querySelector('.ep-modal')) : await api.resetAvatar();
        if (r) { state.profile = r; $('#ep-photo').innerHTML = photoBlock(); $('#ep-frames').innerHTML = frameOpts(); renderSidebar(); render(true); if (a === 'photo') toast('Photo de profil mise à jour'); }
      } catch (err) { toast(errMsg(err), true); }
      return;
    }
    if (a === 'banner' || a === 'banner-reset') {
      try {
        const r = a === 'banner' ? await changeBanner(root.querySelector('.ep-modal')) : await api.setBanner(null);
        if (!r) return;
        state.profile = r;
        $('#ep-banner').innerHTML = bannerBlock(); render(true);
        toast(a === 'banner' ? 'Bannière changée' : 'Bannière automatique remise');
      } catch (err) { toast(errMsg(err), true); }
      return;
    }
    if (a !== 'save') return;
    b.disabled = true;
    try {
      const name = $('#ep-name').value.trim();
      const title = $('#ep-title').value;
      const socials = Object.fromEntries(Object.keys(SOCIALS).map((k) => [k, $(`#ep-soc-${k}`).value.trim()]));
      const top = draft.top5.map((x) => x || null);
      const seen = new Set();
      const top5 = top.map((id) => (id && !seen.has(id) ? (seen.add(id), id) : null)); // the same game only once
      if (name && name !== p.name) state.profile = await api.setProfileName(name);
      const bio = $('#ep-bio').value.replace(/\s+/g, ' ').trim();
      if (bio !== (p.bio || '')) state.profile = await api.setBio(bio);
      if (draft.frame !== (p.frameChoice || 'auto')) state.profile = await api.setFrame(draft.frame);
      if (title !== (p.title ? p.title.key : '')) { const r = await api.equipTitle(title || null); state.shop = r.shop; state.profile = r.profile; }
      if (JSON.stringify(socials) !== JSON.stringify(Object.fromEntries(Object.keys(SOCIALS).map((k) => [k, (p.socials || {})[k] || ''])))) state.profile = await api.setSocials(socials);
      if (JSON.stringify(top5) !== JSON.stringify(origTop5)) state.profile = await api.setTop5(top5);
      const show = draft.show.map((x) => x || null);
      if (JSON.stringify(show) !== JSON.stringify(curShow.map((x) => x || null))) state.profile = await api.setShowcase(show);
      close();
      renderSidebar(); render(true);
      toast('Profil enregistré');
    } catch (err) { b.disabled = false; toast(errMsg(err), true); }
  };
}

function editSocialsModal() {
  const s = (state.profile && state.profile.socials) || {};
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-bg"><div class="modal soc-modal"><h2>Mes réseaux</h2>
    <p class="set-desc">Tes amis les verront sur ton profil. Laisse vide pour retirer.</p>
    ${Object.entries(SOCIALS).map(([k, n]) => k === 'twitch' ? twitchRow('soc-twitch') : k === 'discord' ? linkRow('discord', 'soc-discord') : `<label class="soc-field"><span class="soc ${k}">${n.icon}</span>
      <input id="soc-${k}" value="${esc(s[k] || '')}" placeholder="${k === 'discord' ? 'pseudo ou identifiant' : k === 'twitch' ? 'nom de la chaîne' : '@pseudo'}" spellcheck="false" autocomplete="off"></label>`).join('')}
    ${linkRow('epic')}${linkRow('youtube')}
    <p class="soc-hint">Twitch, Discord, Epic Games et YouTube se lient en un clic et s'affichent avec une coche « vérifié ». TikTok : laisse vide pour retirer.</p>
    <div class="row"><button class="ghost" data-m="cancel">Annuler</button><button class="primary" data-m="ok">Enregistrer</button></div>
  </div></div>`;
  root.onclick = async (e) => {
    const m = e.target.closest('[data-m]');
    if (e.target.classList.contains('modal-bg') || (m && m.dataset.m === 'cancel')) { root.innerHTML = ''; return; }
    if (!m) return;
    try {
      state.profile = await api.setSocials({ discord: $('#soc-discord').value, twitch: $('#soc-twitch').value, tiktok: $('#soc-tiktok').value });
      root.innerHTML = '';
      toast('Réseaux enregistrés');
      render(true);
    } catch (err) { toast(errMsg(err), true); }
  };
}

function fmtDur(ms) {
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return `${h} h${min % 60 ? ' ' + String(min % 60).padStart(2, '0') : ''}`;
}

async function saveTop5(ids) {
  state.profile = await api.setTop5(ids);
  render(true);
}

function openPicker(slot) {
  const ids = [...((state.profile && state.profile.top5) || [null, null, null, null, null])];
  const root = $('#modal-root');
  const list = () => {
    const q = ($('#picker-q') ? $('#picker-q').value : '').trim().toLowerCase();
    return visibleGames()
      .filter((g) => !q || g.name.toLowerCase().includes(q))
      .sort((a, b) => b.playtimeSec - a.playtimeSec || a.name.localeCompare(b.name, 'fr'));
  };
  const grid = () => list().map((g) => {
    const pos = ids.indexOf(g.id);
    return `<button class="pick ${pos === slot ? 'current' : ''}" data-pick="${esc(g.id)}" title="${esc(g.name)}">
      ${coverHtml(g)}
      ${pos >= 0 ? `<span class="pick-rank">#${pos + 1}</span>` : ''}
      <b>${esc(g.name)}</b>
    </button>`;
  }).join('') || '<div class="empty" style="grid-column:1/-1">Aucun jeu trouvé</div>';

  root.innerHTML = `<div class="modal-bg"><div class="modal picker">
    <div class="picker-head"><h2>Choisir le jeu n°${slot + 1}</h2><button class="ghost icon-only" data-m="cancel">✕</button></div>
    <div class="search picker-search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="picker-q" placeholder="Rechercher un jeu…" autocomplete="off" spellcheck="false"></div>
    <div class="picker-grid" id="picker-grid">${grid()}</div>
  </div></div>`;
  const input = $('#picker-q');
  input.focus();
  input.oninput = () => { $('#picker-grid').innerHTML = grid(); };
  const close = () => { root.innerHTML = ''; document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  root.onclick = async (e) => {
    const pick = e.target.closest('[data-pick]');
    if (pick) {
      const id = pick.dataset.pick;
      const from = ids.indexOf(id);
      if (from >= 0) ids[from] = ids[slot]; // already in top 5: swap places
      ids[slot] = id;
      close();
      return saveTop5(ids);
    }
    if (e.target.closest('[data-m]') || e.target.classList.contains('modal-bg')) close();
  };
}

// Drag & drop to reorder the top 5
let dragSlot = null;
document.addEventListener('dragstart', (e) => {
  const s = e.target.closest && e.target.closest('.slot.filled');
  if (!s) return;
  dragSlot = Number(s.dataset.slot);
  e.dataTransfer.effectAllowed = 'move';
  s.classList.add('dragging');
});
document.addEventListener('dragend', () => {
  dragSlot = null;
  document.querySelectorAll('.slot').forEach((s) => s.classList.remove('dragging', 'drop'));
});
document.addEventListener('dragover', (e) => {
  const s = e.target.closest && e.target.closest('.slot');
  if (!s || dragSlot === null) return;
  e.preventDefault();
  document.querySelectorAll('.slot.drop').forEach((x) => x !== s && x.classList.remove('drop'));
  s.classList.add('drop');
});
document.addEventListener('drop', (e) => {
  const s = e.target.closest && e.target.closest('.slot');
  if (!s || dragSlot === null) return;
  e.preventDefault();
  const to = Number(s.dataset.slot);
  if (to === dragSlot) return;
  const ids = [...state.profile.top5];
  [ids[to], ids[dragSlot]] = [ids[dragSlot], ids[to]];
  saveTop5(ids);
});

/* ---------------- Friends ---------------- */
const STATUS = {
  playing: { label: 'En jeu', cls: 'playing' },
  online: { label: 'En ligne', cls: 'online' },
  dnd: { label: 'Ne pas déranger', cls: 'dnd' },
  away: { label: 'Absent', cls: 'away' },
  offline: { label: 'Hors ligne', cls: 'offline' },
};
/** « Ne pas déranger » wins over « En jeu » (red dot); the game is still shown in the status line. */
const friendState = (f) => (f.state === 'dnd' ? 'dnd' : f.state !== 'offline' && f.game ? 'playing' : (STATUS[f.state] ? f.state : 'offline'));

function fmtSince(ms) {
  if (!ms) return '';
  const min = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  if (min < 1) return "à l'instant";
  if (min < 60) return `depuis ${min} min`;
  const h = Math.floor(min / 60);
  return `depuis ${h} h${min % 60 ? ' ' + String(min % 60).padStart(2, '0') : ''}`;
}

function friendAvatar(f, size = '') {
  const st = STATUS[friendState(f)];
  const inner = f.photo
    ? `<img src="${esc(f.photo)}" alt="" referrerpolicy="no-referrer">`
    : `<span>${esc(initials(f.name))}</span>`;
  return `<div class="f-avatar ${size} ${f.frame ? `framed r-${esc(f.frame)}` : ''}" style="--h:${hue(f.name)}">${inner}<i class="f-dot ${st.cls}" title="${st.label}"></i>${liveBadge(f)}</div>`;
}

function friendCard(f) {
  const s = friendState(f);
  const st = STATUS[s];
  let line;
  if ((s === 'playing' || s === 'dnd') && f.game) line = `<span class="f-status ${s}">Joue à <b>${esc(f.game.name)}</b></span>`;
  else if (s === 'offline') line = `<span class="f-status">${f.lastSeen ? 'Vu ' + esc(fmtAgo(f.lastSeen).toLowerCase()) : 'Hors ligne'}</span>`;
  else line = `<span class="f-status ${st.cls}">${st.label}</span>`;
  return `<div class="f-card ${st.cls} ${f.fav ? 'fav' : ''}" data-friend-open="${esc(f.uid)}" data-fuid="${esc(f.uid)}" draggable="true" tabindex="0" title="Voir le profil de ${esc(f.name)}">
    ${s === 'playing' && f.game.cover ? `<div class="f-game-bg" style="background-image:url('${esc(f.game.cover)}')"></div>` : ''}
    ${friendAvatar(f)}
    <div class="f-info">
      <div class="f-name"><b title="${esc(f.name)}">${esc(f.name)}</b>${levelBadge(f.level || 1, 'xs')}${f.admin ? adminTag() : ''}${f.card && f.card.ach && f.card.ach.ultimate ? ultimateBadge() : ''}</div>
      ${f.nick ? `<small class="f-real" translate="no">${esc(f.realName)}</small>` : ''}
      ${line}
      ${s === 'playing' ? `<small>${esc(SOURCES[f.game.source] ? SOURCES[f.game.source].label : '')}${f.since ? ' · ' + esc(fmtSince(f.since)) : ''}</small>` : ''}
    </div>
    ${s === 'playing' && f.game.cover ? `<img class="f-game" src="${esc(f.game.cover)}" alt="" referrerpolicy="no-referrer">` : ''}
    <button class="f-invite f-chat" data-chat-open="${esc(f.uid)}" title="Envoyer un message à ${esc(f.name)}"><svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.6c-.5.4-1.3 0-1.3-.6V16A2.5 2.5 0 0 1 4 13.5z"/></svg></button>
    <button class="f-invite" data-soc-invite="${esc(f.uid)}" title="Inviter ${esc(f.name)} à jouer">${INVITE_IC}</button>
    <button class="f-invite f-star ${f.fav ? 'on' : ''}" data-friend-fav="${esc(f.uid)}" aria-pressed="${!!f.fav}" title="${f.fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}">${typeof IC_STAR === 'string' ? IC_STAR : ''}</button>
    <button class="f-remove" data-friend-remove="${esc(f.uid)}" data-name="${esc(f.name)}" title="Retirer des amis">✕</button>
  </div>`;
}

function friendsGate(fr) {
  const s = state.settings || {};
  if (fr.status === 'unconfigured' || (fr.configured === false)) {
    return `<div class="f-gate">${FRIENDS_ART}<b>Le mode en ligne n'est pas encore activé</b>
      <p>Pour voir tes amis, Linkgeek a besoin d'un petit serveur gratuit (Firebase) partagé par tous les joueurs. Ça se configure une seule fois.</p>
      <button class="btn-play" data-goto-account>Configurer le mode en ligne</button></div>`;
  }
  if (!fr.signedIn) {
    const ready = s.google && s.google.configured;
    return `<div class="f-gate">${FRIENDS_ART}<b>Connecte-toi pour retrouver tes amis</b>
      <p>Ton compte Google sert d'identité : tes amis t'ajoutent grâce à ton code ami, et voient quand tu es en ligne et à quoi tu joues.</p>
      ${state.signingIn ? '<div class="acc-wait"><span class="spinner"></span><div><b>Termine la connexion dans ton navigateur…</b></div><button class="ghost" data-acc="cancel">Annuler</button></div>'
        : ready ? `<button class="btn-google" data-acc="signin">${GOOGLE_G}Continuer avec Google</button>` : '<button class="btn-play" data-goto-account>Configurer la connexion Google</button>'}
      ${fr.status === 'error' && fr.error ? `<p class="f-err">${esc(fr.error)}</p>` : ''}</div>`;
  }
  return null;
}

/** Friends page tabs: a coloured rounded square with a white glyph (model « F », 2026-12-21). */
const AM_TABS = { list: ['#3b82f6', '<circle cx="9" cy="8" r="3.6"/><path d="M2.6 19.2c.5-3.6 3.1-5.7 6.4-5.7s5.9 2.1 6.4 5.7c.1.5-.3.8-.8.8H3.4c-.5 0-.9-.3-.8-.8z"/><circle cx="16.6" cy="8.6" r="2.9"/><path d="M16.4 13.2c2.8-.1 4.8 1.7 5.1 4.7 0 .4-.3.7-.7.7h-3.6c-.2-2-1-3.9-2.4-5.1.5-.2 1-.3 1.6-.3z"/>'], feed: ['#14b8c9', '<path d="M2.5 13.2h3.6l2.6-6.2c.4-.9 1.7-.9 2 .1l3.5 10 2-4.6c.2-.5.6-.8 1.1-.8h4.2v2.6h-3.4l-2.9 6.6c-.4.9-1.7.9-2-.1l-3.5-9.9-1.6 3.8c-.2.5-.6.8-1.1.8H2.5z"/>'], board: ['#f97316', '<path d="M7 3.5h10c.6 0 1 .4 1 1V5h2.2c.5 0 .8.3.8.8v1.4a4 4 0 0 1-3.6 4 5.5 5.5 0 0 1-4.4 3.6V17h2.5c.6 0 1 .4 1 1v1.5c0 .3-.2.5-.5.5h-8a.5.5 0 0 1-.5-.5V18c0-.6.4-1 1-1H11v-2.2a5.5 5.5 0 0 1-4.4-3.6 4 4 0 0 1-3.6-4V5.8c0-.5.3-.8.8-.8H6v-.5c0-.6.4-1 1-1zm-2.3 3.2v.5c0 .9.6 1.7 1.4 2V6.7zm14.6 0h-1.4v2.5c.8-.3 1.4-1.1 1.4-2z"/>'], duels: ['#f43f5e', '<path d="M3.2 2.5h3.3l9.2 9.2-2.1 2.1-9.2-9.2c-.2-.2-.2-.3-.2-.5V3.2c0-.4.3-.7.7-.7zM20.8 2.5h-3.3l-5.1 5.1 2.1 2.1 5.9-5.9c.2-.2.3-.3.3-.5V3.2c0-.4-.3-.7-.7-.7zM4.4 15.3l1.4-1.4 4.3 4.3-1.4 1.4-1-1-2.1 2.1a1 1 0 0 1-1.4 0l-.4-.4a1 1 0 0 1 0-1.4l2.1-2.1zM19.6 15.3l-1.4-1.4-4.3 4.3 1.4 1.4 1-1 2.1 2.1a1 1 0 0 0 1.4 0l.4-.4a1 1 0 0 0 0-1.4l-2.1-2.1z"/>'], lfg: ['#8b5cf6', '<path d="M7.6 6.5h8.8a5 5 0 0 1 4.9 5.9l-.9 4.6a2.6 2.6 0 0 1-4.5 1.2l-1.8-2H9.9l-1.8 2a2.6 2.6 0 0 1-4.5-1.2l-.9-4.6a5 5 0 0 1 4.9-5.9zM7.6 9.4v1.4H6.2v1.6h1.4v1.4h1.6v-1.4h1.4v-1.6H9.2V9.4zm7.9.6a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm2.2 2.3a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/>'] };
const amTabIcon = (t) => `<span class="am-pp" style="--c:${AM_TABS[t][0]}" aria-hidden="true"><svg viewBox="0 0 24 24">${AM_TABS[t][1]}</svg></span>`;
const FRIENDS_ART = '<div class="f-art"><span style="--h:260"></span><span style="--h:190"></span><span style="--h:320"></span></div>';

function viewFriends() {
  const fr = state.friends;
  const gate = friendsGate(fr);
  const head = (sub) => `<div class="page-head"><div><h1>Amis</h1><div class="sub">${sub}</div></div>
    ${gate ? '' : '<button class="ghost icon-only" data-friends-refresh title="Actualiser"><svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/></svg></button>'}</div>`;
  if (gate) return `<div class="page">${head('Joue avec tes amis et vois ce qu\'ils font')}${gate}</div>`;
  if (!state.social) loadSocial(); // invites, duels, coéquipiers (renderer/social-ui.js)

  const list = fr.friends || [];
  const q = state.friendQuery.trim().toLowerCase();
  const shown = q ? list.filter((f) => f.name.toLowerCase().includes(q) || (f.realName || '').toLowerCase().includes(q)) : list;
  const groups = ['playing', 'online', 'dnd', 'away', 'offline'].map((k) => ({
    k, items: shown.filter((f) => friendState(f) === k).sort((a, b) => a.name.localeCompare(b.name, 'fr')),
  })).filter((g) => g.items.length);
  const onlineCount = list.filter((f) => f.state !== 'offline').length;

  // My own status, computed locally (Amis → status menu: En ligne / Ne pas déranger / Invisible)
  const myGame = state.games.find((g) => state.running.has(g.id));
  const s = state.settings || {};
  const myState = s.invisible ? 'offline' : state.dnd ? 'dnd' : 'online';
  const me = { name: (state.profile && state.profile.name) || 'Moi', photo: state.profile && state.profile.avatar, frame: state.profile && state.profile.frame, state: myState, game: myGame && !s.invisible ? { name: myGame.name } : null, twitch: state.profile && state.profile.twitch, twitchLive: state.profile && state.profile.twitchLive };
  const myLine = s.invisible ? 'Invisible' : state.dnd ? 'Ne pas déranger' : me.game ? `Joue à <b>${esc(me.game.name)}</b>` : 'En ligne';

  // center: a conversation, or one of the sections (Amis, Classement, Duels, Coéquipiers)
  const tab = state.friendsTab || 'list';
  const center = tab === 'chat' ? chatCenter()
    : tab === 'duels' ? `<div class="am-pane">${duelsSection()}</div>`
    : tab === 'lfg' ? `<div class="am-pane">${lfgSection()}</div>`
    : tab === 'feed' && typeof feedPane === 'function' ? `<div class="am-pane">${feedPane()}</div>`
    : tab === 'board' && list.length ? `<div class="am-pane">${leaderboard(list)}</div>`
    : `<div class="am-pane">${friendsHome(list, shown, groups, fr)}</div>`;
  const socS = typeof socState === 'function' ? socState() : {};
  const duelsNew = (socS.duels || []).filter((d) => d.status === 'pending' && d.current && !d.outgoing).length;
  const reqN = (fr.requests || []).length;
  const navBtn = (t, label, sub, n = 0) => `<button class="am-nav ${tab === t ? 'on' : ''}" data-friends-tab="${t}">${amTabIcon(t)}<span class="am-nav-t"><b>${label}</b><small>${sub}</small></span>${n ? `<span class="am-n">${n}</span>` : ''}</button>`;
  // the strip of friends at the top: playing / online first
  const order = { playing: 0, online: 1, dnd: 2, away: 3, offline: 4 };
  const strip = [...list].sort((a, b) => order[friendState(a)] - order[friendState(b)] || a.name.localeCompare(b.name, 'fr'));

  return `<div class="page am">
    <div class="am-me">
      <button class="am-me-av" data-status-menu title="Changer de statut">${friendAvatar(me, 'lg')}</button>
      <div class="am-me-i">
        <div class="f-name"><b>${esc(me.name)}</b>${state.profile && state.profile.level ? levelBadge(state.profile.level.level, 'xs') : ''}</div>
        <button class="am-status ${myState}" data-status-menu title="Changer de statut"><i class="f-dot ${myState}"></i><span>${myLine}</span><svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></button>
      </div>
      <button class="am-code" data-friends-copy title="Copier ton code ami">${esc(fr.code || '····-····')}</button>
      ${state.statusMenu ? `<div class="am-menu">${[['online', 'En ligne', 'Visible par tes amis'], ['dnd', 'Ne pas déranger', 'Rond rouge, notifications d\'amis coupées'], ['invisible', 'Invisible', 'Tes amis te voient hors ligne']].map(([k, l, d]) => `
        <button data-set-status="${k}" class="${(k === 'invisible' ? s.invisible : k === 'dnd' ? !s.invisible && state.dnd : !s.invisible && !state.dnd) ? 'on' : ''}"><i class="f-dot ${k === 'invisible' ? 'offline' : k}"></i><span><b>${l}</b><small>${d}</small></span></button>`).join('')}</div>` : ''}
    </div>
    <div class="am-strip">
      <span class="am-strip-h">Amis · ${onlineCount} en ligne</span>
      <div class="am-strip-l">${strip.map((f) => `<button class="am-sf ${friendState(f)}" data-chat-open="${esc(f.uid)}" title="${esc(f.name)} · ${esc(f.game && f.state !== 'offline' ? 'Joue à ' + f.game.name : STATUS[friendState(f)].label)}">${friendAvatar(f)}<span>${esc(f.name)}</span></button>`).join('')}
        <button class="am-sf add" data-friends-tab="list" data-focus-add title="Ajouter un ami"><span class="am-plus">+</span><span>Ajouter</span></button></div>
      <button class="ghost icon-only am-refresh" data-friends-refresh title="Actualiser"><svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/></svg></button>
    </div>
    <aside class="am-side">
      <nav class="am-navs">
        ${navBtn('list', 'Amis', `<span translate="no">${onlineCount}</span> <span>en ligne</span>`, reqN)}
        ${typeof feedPane === 'function' ? navBtn('feed', 'Activité', 'Ce que font tes amis') : ''}
        ${list.length ? navBtn('board', 'Classement', 'Cette semaine') : ''}
        ${navBtn('duels', 'Duels', duelsNew ? `<span translate="no">${duelsNew}</span> <span>${duelsNew > 1 ? 'défis reçus' : 'défi reçu'}</span>` : 'Défie tes amis', duelsNew)}
        ${navBtn('lfg', 'Coéquipiers', 'Trouve des joueurs')}
      </nav>
      <div class="am-lab"><span>Messages privés</span><button data-group-new title="Créer un groupe">+</button></div>
      <div class="am-dms" id="am-dms">${chatDmList()}</div>
    </aside>
    <section class="am-center" id="am-center">
      ${fr.status === 'error' && fr.error ? `<div class="f-banner">⚠️ ${esc(fr.error)}</div>` : ''}
      ${typeof bannedBanner === 'function' ? bannedBanner() : ''}
      ${center}
    </section>
    <aside class="am-act" id="am-act">${chatAside(list)}</aside>
  </div>`;
}

/** Center of the Friends page when « Amis » is selected: add a friend, requests, invites, the list. */
function friendsHome(list, shown, groups, fr) {
  return `
    <div class="am-lhead">
      <div class="am-lt"><h2>Amis</h2><span><span translate="no">${list.filter((f) => f.state !== 'offline').length}</span> <span>en ligne sur</span> <span translate="no">${list.length}</span></span></div>
      ${list.length ? `<div class="search f-search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="f-q" placeholder="Rechercher un ami…" value="${esc(state.friendQuery)}" autocomplete="off"></div>` : ''}
      <form class="am-addf" id="f-add" title="Demande-lui son code ami (visible dans son onglet Amis).">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><input id="f-code" placeholder="Code ami" maxlength="9" spellcheck="false" autocomplete="off">
        <button class="btn-play sm" type="submit">Ajouter</button>
      </form>
    </div>

    ${invitesBlock()}
    ${(fr.requests || []).length ? `<section class="section">
      <div class="section-head"><h2>Demandes d'ami <span class="pill">${fr.requests.length}</span></h2></div>
      <div class="f-reqs">${fr.requests.map((r) => `
        <div class="f-req panel">
          ${friendAvatar({ ...r, state: 'online' })}
          <div class="f-info"><b>${esc(r.name || 'Joueur')}</b><span class="f-status">veut t'ajouter en ami</span></div>
          <button class="btn-play sm" data-friend-accept="${esc(r.uid)}">Accepter</button>
          <button class="ghost" data-friend-decline="${esc(r.uid)}">Refuser</button>
        </div>`).join('')}</div>
    </section>` : ''}

    <section class="section am-flist">
      ${!list.length ? `<div class="empty"><b>Pas encore d'amis</b>Partage ton code <b class="mono">${esc(fr.code || '')}</b> ou ajoute celui d'un ami ci-dessus.</div>` : ''}
      ${list.length ? amisFriendsList(shown, groups) : ''}
    </section>`;
}

/* ---- Leaderboard between friends ---- */
function currentWeekKey() { return LGTime.weekKey(); }
/** A card's hours this week. A friend's count only if the server could have accepted them (anti-cheat, see src/lgtime.js). */
function cardWeek(c, own) {
  if (!c || c.week !== currentWeekKey()) return 0;
  return own || LGTime.entryOk(c, c.week, 'weekHours') ? Number(c.weekHours) || 0 : 0;
}

function leaderboard(list) {
  const wk = currentWeekKey();
  const myCard = state.myCard || {};
  const me = {
    uid: 'me', me: true, name: (state.profile && state.profile.name) || 'Moi', photo: state.profile && state.profile.avatar, frame: state.profile && state.profile.frame,
    level: (state.profile && state.profile.level && state.profile.level.level) || 1, admin: state.profile && state.profile.admin,
    card: myCard, state: 'online',
  };
  const week = (p) => cardWeek(p.card, p.me);
  const metrics = {
    week: { label: 'Temps de jeu cette semaine', val: week, fmt: (v) => `${String(Math.round(v * 10) / 10).replace('.', ',')} h` },
    level: { label: 'Niveau', val: (p) => p.level || 1, fmt: (v) => `Niveau ${v}` },
    ach: { label: 'Points de succès', val: (p) => (p.card && p.card.ach ? p.card.ach.points : 0), fmt: (v) => `${v.toLocaleString('fr-FR')} pts` },
    total: { label: 'Temps de jeu total', val: (p) => (p.card ? p.card.totalHours || 0 : 0), fmt: (v) => `${Math.round(v).toLocaleString('fr-FR')} h` },
  };
  const m = metrics[state.board] || metrics.week;
  const rows = [me, ...list].map((p) => ({ p, v: m.val(p) })).sort((a, b) => b.v - a.v || a.p.name.localeCompare(b.p.name, 'fr'));
  const max = Math.max(1, ...rows.map((r) => r.v));
  const medals = ['🥇', '🥈', '🥉'];
  return `<section class="section">
    <div class="lb-head">
      <div class="segmented">${Object.entries(metrics).map(([k, x]) => `<button class="${state.board === k ? 'active' : ''}" data-board="${k}">${x.label}</button>`).join('')}</div>
      ${state.board === 'week' ? '<span class="lb-hint">Remis à zéro chaque lundi à 1 h</span>' : ''}
    </div>
    <div class="panel lb">
      ${rows.map((r, i) => `<div class="lb-row ${r.p.me ? 'me' : ''}" ${r.p.me ? '' : `data-friend-open="${esc(r.p.uid)}"`}>
        <span class="lb-rank">${r.v > 0 && i < 3 ? medals[i] : i + 1}</span>
        ${friendAvatar(r.p)}
        <div class="lb-name"><b>${esc(r.p.name)}${r.p.me ? ' <small>(toi)</small>' : ''}</b>${levelBadge(r.p.level || 1, 'xs')}${r.p.admin ? adminTag() : ''}</div>
        <div class="lb-bar"><i style="width:${Math.round((r.v / max) * 100)}%"></i></div>
        <b class="lb-val">${esc(m.fmt(r.v))}</b>
      </div>`).join('')}
    </div>
    <p class="lb-note">Les amis qui ont une ancienne version de Linkgeek apparaissent à 0 tant qu'ils n'ont pas mis à jour.</p>
  </section>`;
}

/* ---- A friend's profile ---- */
/** « Aperçu »: my own profile card, exactly as my friends see it when they click on me. */
async function myProfilePreview() {
  let card = {};
  try { card = await api.getMyCard(); } catch { /* shown without the card */ }
  const p = state.profile || {};
  const playing = state.games.find((g) => state.running.has(g.id));
  const me = {
    uid: 'me', preview: true, name: p.name || 'Joueur', photo: p.avatar || null, frame: p.frame || null,
    level: p.level ? p.level.level : 1, admin: !!p.admin, title: p.title ? p.title.key : null,
    joinedAt: p.joinedAt || null, member: p.member || null,
    state: 'online', game: playing ? { id: playing.id, name: playing.name, source: playing.source } : null,
    since: playing && state.runningSince ? state.runningSince[playing.id] : null,
    card: { ...card, socials: p.socials && Object.keys(p.socials).length ? p.socials : card.socials },
    twitch: p.twitch || null, twitchLive: p.twitchLive || null,
    links: p.links || {}, youtubeLive: p.youtubeLive || null,
  };
  friendProfileModal('me', me);
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-pf-preview]')) myProfilePreview(); });

function friendProfileModal(uid, given = null) {
  const f = given || (state.friends.friends || []).find((x) => x.uid === uid);
  if (!f) return;
  const c = f.card || {};
  const s = friendState(f);
  const rank = rankOf(f.level || 1);
  const wk = currentWeekKey();
  const cover = (g) => g && g.cover
    ? `<img src="${esc(g.cover)}" alt="" referrerpolicy="no-referrer" loading="lazy">`
    : `<span style="--h:${hue((g && g.name) || '?')}">${esc(initials((g && g.name) || '?'))}</span>`;
  const top5 = (c.top5 || []).filter(Boolean);
  // banner: the one shared by their Linkgeek (same as their profile page); for an older Linkgeek,
  // a blurred version of their favourite / most played game's cover; else a colour from their name
  const wide = (typeof f.customBanner === 'string' && f.customBanner.startsWith('data:image/jpeg') ? f.customBanner : null) || (typeof c.banner === 'string' && c.banner.startsWith('https://') ? c.banner : null);
  const tall = !wide && [top5[0] && top5[0].cover, c.top && c.top.cover].find((u) => typeof u === 'string' && u.startsWith('https://'));
  const bannerArt = wide || tall;
  const statusTxt = s === 'playing' ? `Joue à <b>${esc(f.game.name)}</b>${f.since ? ' · ' + esc(fmtSince(f.since)) : ''}` : s === 'offline' ? (f.lastSeen ? 'Vu ' + esc(fmtAgo(f.lastSeen).toLowerCase()) : 'Hors ligne') : STATUS[s].label;
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-bg"><div class="modal fp" style="--h:${hue(f.name)}">
    ${f.preview ? `<div class="fp-preview-tag">${I.eye}<span>Aperçu : c'est ce que voient tes amis en cliquant sur toi</span></div>` : ''}
    <div class="fp-banner ${bannerArt ? (wide ? 'wide' : 'tall') : 'none'}">
      ${bannerArt ? `<img src="${esc(bannerArt)}" alt="" referrerpolicy="no-referrer">` : ''}
      <div class="fp-banner-fade"></div>
    </div>
    <button class="fp-close" data-m="close" title="Fermer">✕</button>
    <div class="fp-head">
      <div class="fp-ava">${friendAvatar(f, 'xl')}</div>
      <div class="fp-id">
        <div class="f-name fp-name"><b>${esc(f.name)}</b>${levelBadge(f.level || 1, 'md')}</div>
        ${c.bio ? `<p class="fp-bio" translate="no">${esc(c.bio)}</p>` : ''}
        <div class="fp-sub">Niveau ${f.level || 1} · ${esc(rank.name)}</div>
      </div>
      <div class="fp-pill ${STATUS[s].cls}"><i></i><span>${statusTxt}</span></div>
    </div>
    <div class="fp-meta">${memberLine({ joinedAt: f.joinedAt, member: f.member })}${f.admin ? adminTag(true) : ''}${c.ach && c.ach.ultimate ? ultimateBadge(true) : ''}${socialIcons(c.socials, false, f.twitch, f.links || {})}</div>
    ${liveCard(f.twitchLive, f.twitch, uid === 'me')}${ytCard(f.youtubeLive, (f.links || {}).youtube, uid === 'me')}${epicStatsCard(uid === 'me' ? null : uid, (f.links || {}).epic)}
    ${f.preview || uid === 'me' ? '' : `<div class="fp-actions"><button class="btn-play sm" data-soc-invite="${esc(uid)}">${INVITE_IC}Inviter à jouer</button><button class="ghost" data-chat-open="${esc(uid)}">💬 Message</button><button class="ghost" data-soc-duel="${esc(uid)}">⚔️ Lancer un duel</button>${f.card ? `<button class="ghost" data-fp-compare="${esc(uid)}">📊 Comparer</button>` : ''}</div>
    <div class="fp-actions fp-safety">${f.note ? `<p class="fp-note"><small>Note privée</small><span translate="no">${esc(f.note)}</span></p>` : ''}<button class="ghost" data-friend-priv="${esc(uid)}">${IC_NOTE}Surnom et note</button><button class="ghost" data-user-report="${esc(uid)}" data-name="${esc(f.realName || f.name)}">${IC_FLAG}Signaler</button><button class="ghost danger" data-user-block="${esc(uid)}" data-name="${esc(f.realName || f.name)}" data-photo="${esc(f.photo || '')}">${IC_BLOCK}Bloquer</button></div>`}
    ${f.card ? `
    <div class="fp-kpis">
      <div><span>Cette semaine</span><b>${String(Math.round(cardWeek(c, uid === 'me') * 10) / 10).replace('.', ',')} h</b></div>
      <div><span>Temps total</span><b>${Math.round(c.totalHours || 0).toLocaleString('fr-FR')} h</b></div>
      <div><span>Jeux</span><b>${c.games || 0}</b></div>
      <div><span>Succès</span><b>${c.ach ? `${c.ach.unlocked}/${c.ach.total}` : '—'}</b><small>${c.ach ? `${c.ach.points.toLocaleString('fr-FR')} pts` : ''}</small></div>
    </div>
    ${c.records ? `<div class="fp-recs">
      <div>${I.bolt}<span>Session la plus longue</span><b>${c.records.longestMin ? fmtDur(c.records.longestMin * 60000) : '—'}</b></div>
      <div>${I.calendar}<span>Série de jours joués</span><b>${c.records.bestStreak || 0} jour${c.records.bestStreak > 1 ? 's' : ''}</b></div>
      <div>${I.trophy}<span>Jeu du mois</span><b title="${esc(c.records.monthGame || '')}">${esc(c.records.monthGame || '—')}</b></div>
    </div>` : ''}
    ${(() => {
      const shows = Object.values(c.showcase || {}).filter(Boolean).slice(0, 5);
      if (!shows.length) return '';
      return `<div class="fp-show">
        <div class="fp-show-part"><span class="fp-show-l">Succès en vitrine</span><div class="fp-show-row">${shows.length ? shows.map((sc) => `<div class="fp-show-it" title="${esc(sc.name)}">${showcaseMedal(sc)}<b>${esc(sc.name)}</b></div>`).join('') : '<p class="fp-empty">Aucun succès en vitrine.</p>'}</div></div>
      </div>`;
    })()}
    ${c.top ? `<div class="fp-top">
      <div class="fp-cover">${cover(c.top)}</div>
      <div><span>Jeu le plus joué</span><b>${esc(c.top.name)}</b><small>${String(c.top.hours).replace('.', ',')} h de jeu</small></div>
    </div>` : ''}
    <h3 class="set-h3">Top 5</h3>
    ${top5.length ? `<div class="fp-top5">${top5.map((g, i) => `<div class="fp-slot"><div class="fp-cover">${cover(g)}<i>${i + 1}</i></div><b title="${esc(g.name)}">${esc(g.name)}</b></div>`).join('')}</div>`
      : '<p class="fp-empty">Pas encore de top 5.</p>'}`
      : `<p class="fp-empty">${esc(f.name)} n'a pas encore partagé son profil : il apparaîtra quand son Linkgeek sera à jour.</p>`}
  </div></div>`;
  root.onclick = (e) => {
    if (e.target.closest('[data-fp-compare]')) return compareModal(f);
    if (e.target.closest('[data-m]') || e.target.classList.contains('modal-bg')) root.innerHTML = '';
  };
}

/* ---- « Comparer » : my numbers next to a friend's, and the games we both play ---- */
async function compareModal(f) {
  let mine = {};
  try { mine = await api.getMyCard(); } catch { /* compared with what the window knows */ }
  const p = state.profile || {};
  const c = f.card || {};
  const wk = currentWeekKey();
  const week = (x, own) => cardWeek(x, own);
  const n1 = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
  const rows = [
    ['Niveau', p.level ? p.level.level : 1, f.level || 1, (v) => String(v)],
    ['Temps de jeu total', Number(mine.totalHours) || 0, Number(c.totalHours) || 0, (v) => `${Math.round(v).toLocaleString('fr-FR')} h`],
    ['Cette semaine', week(mine, true), week(c), (v) => `${n1(v)} h`],
    ['Jeux', Number(mine.games) || 0, Number(c.games) || 0, (v) => String(v)],
    ['Trophées débloqués', mine.ach ? mine.ach.unlocked : 0, c.ach ? c.ach.unlocked : 0, (v) => String(v)],
    ['Points de trophées', mine.ach ? mine.ach.points : 0, c.ach ? c.ach.points : 0, (v) => Number(v).toLocaleString('fr-FR')],
    ['Série en cours', mine.records ? mine.records.streak || 0 : 0, c.records && c.records.streak !== undefined ? c.records.streak : null, (v) => `${v} jour${v > 1 ? 's' : ''}`],
    ['Plus longue série', mine.records ? mine.records.bestStreak || 0 : 0, c.records ? c.records.bestStreak || 0 : 0, (v) => `${v} jour${v > 1 ? 's' : ''}`],
    ['Session la plus longue', mine.records ? mine.records.longestMin || 0 : 0, c.records ? c.records.longestMin || 0 : 0, (v) => (v ? fmtDur(v * 60000) : '—')],
  ];
  let me = 0, them = 0;
  const lines = rows.map(([label, a, b, fmt]) => {
    if (b === null) return `<div class="cmpf-row"><b class="l">${esc(fmt(a))}</b><span>${esc(label)}</span><b class="r dim">—</b></div>`;
    if (a > b) me++; else if (b > a) them++;
    const tot = a + b;
    return `<div class="cmpf-row ${a > b ? 'me' : b > a ? 'them' : ''}">
      <b class="l">${esc(fmt(a))}</b><span>${esc(label)}</span><b class="r">${esc(fmt(b))}</b>
      <div class="cmpf-bar"><i class="l" style="width:${tot ? (a / tot) * 100 : 50}%"></i><i class="r" style="width:${tot ? (b / tot) * 100 : 50}%"></i></div>
    </div>`;
  }).join('');
  // games we both played (names compared without editions and punctuation)
  const theirs = new Map((Array.isArray(c.played) ? c.played : Object.values(c.played || {})).filter((x) => x && x.n).map((x) => [dupKey(x.n), x]));
  const myPlayed = Array.isArray(mine.played) ? mine.played : Object.values(mine.played || {});
  const common = myPlayed.filter((x) => x && theirs.has(dupKey(x.n))).map((x) => ({ name: x.n, a: x.h, b: theirs.get(dupKey(x.n)).h }))
    .sort((x, y) => (y.a + y.b) - (x.a + x.b));
  const maxH = Math.max(1, ...common.map((x) => Math.max(x.a, x.b)));
  const game = (name) => state.games.find((g) => dupKey(g.name) === dupKey(name));
  const verdict = me > them ? `Tu mènes ${me} à ${them}` : them > me ? `${f.name} mène ${them} à ${me}` : `Égalité ${me} partout`;
  const meAv = { name: p.name || 'Joueur', photo: p.avatar || null, frame: p.frame || null, state: 'online' };
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-bg"><div class="modal cmpf">
    <div class="ep-head"><h2>📊 Toi contre ${esc(f.name)}</h2><button class="ep-x" data-cmpf="back" title="Revenir à son profil">✕</button></div>
    <div class="cmpf-vs">
      <div class="cmpf-p">${friendAvatar(meAv, 'lg')}<b>Toi</b></div>
      <div class="cmpf-score"><b>${me}</b><i>–</i><b>${them}</b><small>${esc(verdict)}</small></div>
      <div class="cmpf-p">${friendAvatar(f, 'lg')}<b>${esc(f.name)}</b></div>
    </div>
    <div class="cmpf-rows">${lines}</div>
    <h3 class="set-h3">Jeux en commun${common.length ? ` · ${common.length}` : ''}</h3>
    ${common.length ? `<div class="cmpf-games">${common.slice(0, 12).map((x) => { const g = game(x.name); return `<div class="cmpf-g">
        ${g ? coverHtml(g, 'thumb') : '<span class="cmpf-ph"></span>'}
        <span class="n" title="${esc(x.name)}">${esc(x.name)}</span>
        <div class="cmpf-gb"><i class="l" style="width:${(x.a / maxH) * 100}%"></i></div><b class="l">${n1(x.a)} h</b>
        <div class="cmpf-gb"><i class="r" style="width:${(x.b / maxH) * 100}%"></i></div><b class="r">${n1(x.b)} h</b>
      </div>`; }).join('')}</div>`
      : `<p class="fp-empty">${c.played ? 'Aucun jeu en commun parmi vos jeux les plus joués.' : `Les jeux en commun apparaîtront quand le Linkgeek de ${esc(f.name)} sera à jour.`}</p>`}
  </div></div>`;
  root.onclick = (e) => {
    if (e.target.closest('[data-cmpf]')) return friendProfileModal(f.uid, f.preview ? f : null);
    if (e.target.classList.contains('modal-bg')) root.innerHTML = '';
  };
}

/* ---- Profile card to share (TikTok, Discord…): drawn on a canvas like the stats picture ---- */
/** Loads a picture as a bitmap the canvas can still export (bytes read by main); null when it can't be loaded. */
async function exportableImage(src) {
  if (!src) return null;
  try {
    let blob;
    if (/^data:image\/[\w+.-]+;base64,/.test(src)) blob = new Blob([Uint8Array.from(atob(src.slice(src.indexOf(',') + 1)), (c) => c.charCodeAt(0))]);
    else { const bytes = await api.imageBytes(src); if (!bytes) return null; blob = new Blob([bytes]); }
    return await createImageBitmap(blob);
  } catch { return null; }
}
/** Draws img to cover the rectangle (centre crop). */
function drawCover(x, img, dx, dy, dw, dh) {
  const k = Math.max(dw / img.width, dh / img.height);
  const sw = dw / k, sh = dh / k;
  x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, dx, dy, dw, dh);
}
async function drawProfileCard(cv) {
  const x = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const F = '"Segoe UI", sans-serif';
  // the canvas is not reached by the page translation: translate its words here
  const T = (str) => (typeof linkgeekTr === 'function' ? linkgeekTr(str) || str : str);
  const loc = typeof linkgeekLocale === 'function' ? linkgeekLocale() : 'fr-FR';
  const p = state.profile || {};
  const games = visibleGames();
  const t = totals(games);
  const weekMs = playedBetween(allSessions(), mondayOf(Date.now()), Date.now());
  const streak = (p.records && p.records.streak) || { current: 0, best: 0 };
  const fit = (str, max) => { let n = String(str); while (x.measureText(n).width > max && n.length > 2) n = n.slice(0, -1); return n === String(str) ? n : n.trim() + '…'; };
  const wrap = (str, max, lines) => {
    const out = []; let cur = '';
    for (const w of String(str).split(' ')) {
      const nx = cur ? cur + ' ' + w : w;
      if (x.measureText(nx).width <= max || !cur) cur = nx; else { out.push(cur); cur = w; }
    }
    if (cur) out.push(cur);
    if (out.length > lines) { out.length = lines; out[lines - 1] = fit(out[lines - 1] + '…', max); }
    return out;
  };
  const bg = x.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0d0a22'); bg.addColorStop(1, '#151036');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const grad = x.createLinearGradient(80, 0, W - 80, 0); grad.addColorStop(0, '#5eb0ff'); grad.addColorStop(1, '#0a84ff');
  // banner: my own picture, else the art of my favourite game, else a gradient
  const fav = top5().find(Boolean) || t.top;
  const ban = (await exportableImage(p.customBanner)) || (fav && !p.customBanner ? await exportableImage(heroSrc(fav)) : null);
  const BH = 380;
  if (ban) drawCover(x, ban, 0, 0, W, BH);
  else { const g = x.createLinearGradient(0, 0, W, BH); g.addColorStop(0, '#3b2a8a'); g.addColorStop(1, '#0e5a74'); x.fillStyle = g; x.fillRect(0, 0, W, BH); }
  const fade = x.createLinearGradient(0, 150, 0, BH + 10); fade.addColorStop(0, 'rgba(13,10,34,0)'); fade.addColorStop(1, '#0d0a22');
  x.fillStyle = fade; x.fillRect(0, 150, W, BH - 140);
  // avatar
  const ax = 190, ay = 370, ar = 118;
  x.beginPath(); x.arc(ax, ay, ar + 10, 0, Math.PI * 2); x.fillStyle = grad; x.fill();
  const av = await exportableImage(p.avatar);
  x.save(); x.beginPath(); x.arc(ax, ay, ar, 0, Math.PI * 2); x.clip();
  if (av) drawCover(x, av, ax - ar, ay - ar, ar * 2, ar * 2);
  else { x.fillStyle = '#2a2160'; x.fillRect(ax - ar, ay - ar, ar * 2, ar * 2); x.fillStyle = '#fff'; x.font = `800 96px ${F}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(initials(p.name || 'Joueur'), ax, ay + 4); }
  x.restore();
  x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  const lv = p.level ? p.level.level : 1;
  x.fillStyle = '#fff'; x.font = `800 68px ${F}`; x.fillText(fit(p.name || 'Joueur', W - 420), 345, 405);
  x.fillStyle = grad; x.font = `800 34px ${F}`; x.fillText(fit(T(`Niveau ${lv}${p.level && p.level.rankName ? ` · ${p.level.rankName}` : ''}`), W - 420), 348, 455);
  let y = 560;
  if (p.bio) { x.fillStyle = 'rgba(255,255,255,.8)'; x.font = `italic 500 34px ${F}`; for (const l of wrap(p.bio, W - 160, 2)) { x.fillText(l, 80, y); y += 44; } }
  // 4 numbers
  const tiles = [['Heures de jeu', `${Math.round(t.time / 3600).toLocaleString(loc)} h`], ['Cette semaine', fmtWeekH(weekMs)], ['Série en cours', T(`${streak.current} jour${streak.current > 1 ? 's' : ''}`)], ['Trophées', p.ach ? `${p.ach.unlocked}/${p.ach.total}` : '—']];
  const ty = Math.max(y + 10, 640);
  tiles.forEach(([k, v], i) => {
    const tx = 80 + (i % 2) * 470, yy = ty + Math.floor(i / 2) * 124;
    x.fillStyle = 'rgba(255,255,255,.07)'; x.beginPath(); x.roundRect(tx, yy, 450, 110, 22); x.fill();
    x.fillStyle = 'rgba(255,255,255,.6)'; x.font = `600 25px ${F}`; x.fillText(T(k), tx + 30, yy + 42);
    x.fillStyle = '#fff'; x.font = `800 44px ${F}`; x.fillText(v, tx + 30, yy + 92);
  });
  // favourite games, completed with the most played ones
  const favs = top5().filter(Boolean);
  const list = [...favs, ...[...games].sort((a, b) => b.playtimeSec - a.playtimeSec).filter((g) => !favs.includes(g) && g.playtimeSec > 0)].slice(0, 5);
  const gy = ty + 280;
  x.fillStyle = '#fff'; x.font = `800 36px ${F}`; x.fillText(T(favs.length ? 'Mes jeux préférés' : 'Mes jeux les plus joués'), 80, gy);
  const covers = await Promise.all(list.map((g) => exportableImage(g.cover || heroSrc(g))));
  list.forEach((g, i) => {
    const yy = gy + 22 + i * 60;
    if (yy + 52 > H - 66) return;
    x.fillStyle = 'rgba(255,255,255,.06)'; x.beginPath(); x.roundRect(80, yy, 920, 52, 14); x.fill();
    x.fillStyle = grad; x.font = `900 26px ${F}`; x.fillText(String(i + 1), 100, yy + 35);
    const c = covers[i];
    if (c) { x.save(); x.beginPath(); x.roundRect(134, yy + 5, 32, 42, 6); x.clip(); drawCover(x, c, 134, yy + 5, 32, 42); x.restore(); }
    x.fillStyle = '#fff'; x.font = `600 27px ${F}`; x.fillText(fit(g.name, 620), 182, yy + 35);
    x.fillStyle = 'rgba(255,255,255,.7)'; x.textAlign = 'right'; x.fillText(g.playtimeSec ? `${Math.round(g.playtimeSec / 3600).toLocaleString(loc)} h` : '', 980, yy + 35); x.textAlign = 'left';
  });
  x.fillStyle = 'rgba(255,255,255,.5)'; x.font = `600 26px ${F}`;
  x.fillText(new Date().toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric' }), 80, H - 44);
  x.textAlign = 'right'; x.fillText('linkgeek', W - 80, H - 44); x.textAlign = 'left';
}
async function profileShareModal() {
  const p = state.profile || {};
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-bg"><div class="modal sx-modal">
    <div class="ep-head"><h2>📸 Partager mon profil</h2><button class="ep-x" data-sx="close" title="Fermer">✕</button></div>
    <p class="dup-intro">Une image de ton profil, prête à poster sur TikTok, Discord ou ailleurs (format portrait 1080 × 1350).</p>
    <canvas class="sx-canvas" width="1080" height="1350"></canvas>
    <div class="row"><button class="ghost" data-sx="copy">Copier</button><button class="primary" data-sx="save">Enregistrer l'image</button></div>
  </div></div>`;
  const cv = root.querySelector('.sx-canvas');
  await drawProfileCard(cv);
  root.onclick = async (e) => {
    const b = e.target.closest('[data-sx]');
    if (!b) { if (e.target.classList.contains('modal-bg')) root.innerHTML = ''; return; }
    const act = b.dataset.sx;
    if (act === 'close') { root.innerHTML = ''; return; }
    const url = cv.toDataURL('image/png');
    try {
      if (act === 'save') { const file = await api.saveImage(url, `Linkgeek-profil-${p.name || 'joueur'}`); if (file) toast('Image enregistrée'); }
      if (act === 'copy') { await api.copyImage(url); toast('Image copiée : colle-la où tu veux (Ctrl+V)'); }
    } catch (err) { toast(errMsg(err), true); }
  };
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-pf-share]')) profileShareModal(); });

/* ---- "Mirko vient de lancer Rocket League" ---- */
function friendActivityToast(a) {
  const t = document.createElement('div');
  t.className = 'toast f-toast';
  t.innerHTML = `${a.game.cover ? `<img src="${esc(a.game.cover)}" alt="" referrerpolicy="no-referrer">` : ''}
    <div><b>${esc(a.name)}</b><span>vient de lancer <b>${esc(a.game.name)}</b></span></div>`;
  t.addEventListener('click', () => go('friends'));
  $('#toasts').appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; }, 5200);
  setTimeout(() => t.remove(), 5600);
}

/* ---- Same game installed on two platforms ---- */
/** Name without ™/®, edition words and punctuation: "Cities: Skylines II - PC Edition" = "citiesskylinesii". */
const dupKey = (name) => String(name || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[™®©]/g, '').replace(/\b(pc|windows|xbox|steam|epic|game of the year|goty|definitive|deluxe|standard|complete|for windows( 10)?|edition)\b/g, '')
  .replace(/[^a-z0-9]+/g, '');
function dupIgnored() { try { return JSON.parse(localStorage.getItem('lg-dup-ignored') || '[]'); } catch { return []; } }
/** Groups of 2+ visible copies of the same game, each from a different platform. */
function duplicateGroups() {
  const ignored = new Set(dupIgnored());
  const by = new Map();
  for (const g of state.games.filter((x) => !x.hidden && x.source !== 'manual')) {
    const k = dupKey(g.name);
    if (k.length < 3) continue;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(g);
  }
  return [...by.entries()].filter(([k, l]) => !ignored.has(k) && new Set(l.map((g) => g.source)).size > 1)
    .map(([key, games]) => ({ key, games: [...games].sort((a, b) => (b.playtimeSec || 0) - (a.playtimeSec || 0) || (b.lastPlayed || 0) - (a.lastPlayed || 0)) }));
}
function duplicatesModal() {
  const groups = duplicateGroups();
  const root = $('#modal-root');
  if (!groups.length) { root.innerHTML = ''; return toast('Plus aucun jeu en double 👍'); }
  root.innerHTML = `<div class="modal-bg"><div class="modal dup-modal">
    <div class="ep-head"><h2>${I.layers}Jeux en double</h2><button class="ep-x" data-dup="close" title="Fermer">✕</button></div>
    <p class="dup-intro">Ces jeux sont installés sur plusieurs plateformes. Garde celui que tu utilises : l'autre est masqué de ta bibliothèque, et tu peux le désinstaller pour libérer de la place.</p>
    ${groups.map((gr) => `<div class="dup-group">
      <b class="dup-name">${esc(gr.games[0].name)}</b>
      <div class="dup-list">${gr.games.map((g, i) => `<div class="dup-item ${i === 0 ? 'best' : ''}">
        <span class="dot ${esc(g.source)}"></span>
        <div class="dup-info"><b>${esc((SOURCES[g.source] || {}).label || g.sourceLabel || g.source)}</b><small>${g.playtimeSec ? esc(playLabel(g)) : 'Jamais joué'}${g.lastPlayed ? ` · ${esc(fmtAgo(g.lastPlayed))}` : ''}${g.sizeBytes ? ` · ${fmtSize(g.sizeBytes)}` : ''}</small></div>
        ${i === 0 ? '<span class="dup-reco">Recommandé</span>' : ''}
        <button class="${i === 0 ? 'btn-play sm' : 'ghost sm'}" data-dup-keep="${esc(g.id)}" data-dup-group="${esc(gr.key)}">Garder celui-ci</button>
      </div>`).join('')}</div>
      <button class="link dup-ignore" data-dup-ignore="${esc(gr.key)}">Ce ne sont pas les mêmes jeux / garder les deux</button>
    </div>`).join('')}
  </div></div>`;
  root.onclick = async (e) => {
    const b = e.target.closest('[data-dup],[data-dup-keep],[data-dup-ignore],[data-dup-uninstall]');
    if (!b) { if (e.target.classList.contains('modal-bg')) root.innerHTML = ''; return; }
    const d = b.dataset;
    if (d.dup === 'close') { root.innerHTML = ''; return render(true); }
    if (d.dupIgnore) {
      try { localStorage.setItem('lg-dup-ignored', JSON.stringify([...dupIgnored(), d.dupIgnore])); } catch { /* ignore */ }
      render(true); return duplicatesModal();
    }
    if (d.dupKeep) {
      const gr = duplicateGroups().find((x) => x.key === d.dupGroup);
      const others = gr ? gr.games.filter((g) => g.id !== d.dupKeep) : [];
      for (const o of others) await api.toggleHidden(o.id);
      await reload(); render(true);
      const kept = byId(d.dupKeep);
      // offer to uninstall the copies that were just hidden
      root.innerHTML = `<div class="modal-bg"><div class="modal dup-modal">
        <div class="ep-head"><h2>✓ ${esc(kept ? kept.name : '')} gardé</h2><button class="ep-x" data-dup="close" title="Fermer">✕</button></div>
        <p class="dup-intro">${others.length > 1 ? 'Les autres copies sont masquées' : `La copie ${esc((SOURCES[others[0].source] || {}).label || '')} est masquée`} de ta bibliothèque. Tu peux aussi ${others.length > 1 ? 'les' : 'la'} désinstaller pour libérer de la place.</p>
        <div class="dup-list">${others.map((o) => `<div class="dup-item"><span class="dot ${esc(o.source)}"></span><div class="dup-info"><b>${esc((SOURCES[o.source] || {}).label || o.source)}</b><small>${o.sizeBytes ? fmtSize(o.sizeBytes) : 'taille inconnue'}</small></div><button class="ghost sm danger" data-dup-uninstall="${esc(o.id)}">${I.trash}Désinstaller</button></div>`).join('')}</div>
        <div class="row"><button class="primary" data-dup="next">${duplicateGroups().length ? 'Doublon suivant' : 'Terminé'}</button></div>
      </div></div>`;
      return;
    }
    if (d.dupUninstall) return uninstallFlow(d.dupUninstall, () => duplicatesModal());
    if (d.dup === 'next') return duplicatesModal();
  };
}

document.addEventListener('click', (e) => { if (e.target.closest('[data-dup-open]')) duplicatesModal(); });

/* ---- Uninstall a game from Linkgeek (opens the right uninstaller) ---- */
const UNINSTALL_HOW = {
  steam: (n) => `Steam va ouvrir sa fenêtre de désinstallation pour ${n} : confirme-la dans Steam.`,
  epic: (n) => `Epic Games s'ouvre sur ta bibliothèque : clique sur « … » sous ${n}, puis « Désinstaller ».`,
  program: (n) => `Le programme de désinstallation de ${n} va s'ouvrir : suis ses étapes.`,
  windows: (n) => `Windows s'ouvre sur « Applications installées » : cherche ${n}, clique sur « … » puis « Désinstaller ».`,
};
function uninstallHowFor(g) {
  if (g.source === 'steam' || g.source === 'epic') return g.source;
  return g.uninstall ? 'program' : 'windows';
}
async function uninstallFlow(id, after) {
  const g = byId(id);
  if (!g) return;
  const how = uninstallHowFor(g);
  const ok = await confirmModal(`Désinstaller ${g.name} ?`,
    `${UNINSTALL_HOW[how](g.name)} Ton temps de jeu et tes statistiques sont gardés dans Linkgeek.${g.sizeBytes ? ` Cela libérera environ ${fmtSize(g.sizeBytes)}.` : ''}`,
    'Désinstaller');
  if (!ok) return;
  try {
    await api.uninstallGame(id);
    toast(how === 'steam' ? 'Fenêtre de désinstallation ouverte dans Steam' : how === 'epic' ? 'Bibliothèque Epic Games ouverte' : how === 'program' ? 'Désinstallation lancée' : 'Applications installées de Windows ouvertes');
    if (after) after();
  } catch (e) { toast(errMsg(e), true); }
}

function confirmModal(title, text, okLabel, danger = true) {
  return new Promise((resolve) => {
    const root = $('#modal-root');
    root.innerHTML = `<div class="modal-bg"><div class="modal"><h2>${esc(title)}</h2><p style="color:var(--muted);line-height:1.5">${esc(text)}</p><div class="row"><button class="ghost" data-m="cancel">Annuler</button><button class="primary${danger ? ' danger-fill' : ''}" data-m="ok">${esc(okLabel)}</button></div></div></div>`;
    const close = (v) => { root.innerHTML = ''; resolve(v); };
    root.onclick = (e) => {
      const m = e.target.closest('[data-m]');
      if (m) close(m.dataset.m === 'ok');
      else if (e.target.classList.contains('modal-bg')) close(false);
    };
  });
}

async function friendsClick(t) {
  const d = t.dataset;
  try {
    if (d.gotoAccount !== undefined) { state.settingsTab = 'account'; return go('settings'); }
    if (d.friendsRefresh !== undefined) { t.classList.add('spin'); state.friends = await api.refreshFriends(); return render(true); }
    if (d.friendsCopy !== undefined) { if (await api.copyFriendCode()) toast('Code ami copié !'); return; }
    if (d.friendAccept) { await api.acceptFriend(d.friendAccept); toast('Ami ajouté 🎉'); return; }
    if (d.friendDecline) { await api.declineFriend(d.friendDecline); return; }
    if (d.friendOpen) return friendProfileModal(d.friendOpen);
    if (d.friendsTab) {
      state.friendsTab = d.friendsTab; if (d.friendsTab === 'board') loadMyCard(); if (d.friendsTab === 'duels' || d.friendsTab === 'lfg') loadSocial(true);
      if (state.view !== 'friends') return go('friends');
      render(true);
      if (d.focusAdd !== undefined) { const i = $('#f-code'); if (i) i.focus(); }
      return;
    }
    if (d.board) { state.board = d.board; return render(true); }
    if (d.friendRemove) {
      if (await confirmModal('Retirer cet ami ?', `${d.name} ne sera plus dans ta liste d'amis, et tu disparaîtras de la sienne.`, 'Retirer')) {
        await api.removeFriend(d.friendRemove);
        toast(`${d.name} a été retiré de tes amis`);
      }
    }
  } catch (e) { toast(errMsg(e), true); }
}

async function loadMyCard() {
  try { state.myCard = await api.getMyCard(); if (state.view === 'friends') renderSoon(); } catch { /* ignore */ }
}

/* ---------------- Collections ---------------- */
async function collectionsClick(t) {
  const d = t.dataset;
  try {
    if (d.col) { state.collection = state.collection === d.col ? null : d.col; return render(true); }
    if (d.colNew !== undefined) {
      const name = await promptModal('Nouvelle collection', '');
      if (!name || !name.trim()) return;
      const id = await api.createCollection(name);
      if (d.gid) await api.toggleCollection(id, d.gid);
      await reload();
      toast(`Collection « ${name.trim()} » créée`);
      return render(true);
    }
    if (d.colToggle) {
      const added = await api.toggleCollection(d.colToggle, d.gid);
      await reload();
      toast(added ? `Ajouté à « ${state.collections[d.colToggle].name} »` : `Retiré de « ${state.collections[d.colToggle].name} »`);
      return render(true);
    }
    if (d.colRename) {
      const c = state.collections[d.colRename];
      const name = await promptModal('Renommer la collection', c ? c.name : '');
      if (name && name.trim()) { await api.renameCollection(d.colRename, name); await reload(); render(true); }
      return;
    }
    if (d.colDel) {
      const c = state.collections[d.colDel];
      if (await confirmModal('Supprimer cette collection ?', `« ${c ? c.name : ''} » sera supprimée. Les jeux restent dans ta bibliothèque.`, 'Supprimer')) {
        await api.deleteCollection(d.colDel);
        state.collection = null;
        await reload(); render(true);
      }
    }
  } catch (e) { toast(errMsg(e), true); }
}

document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'f-add') return;
  e.preventDefault();
  const input = $('#f-code');
  const btn = e.target.querySelector('button');
  btn.disabled = true;
  try {
    const r = await api.addFriend(input.value);
    toast(r === 'accepted' ? 'Vous êtes maintenant amis 🎉' : 'Demande d\'ami envoyée');
    input.value = '';
  } catch (err) { toast(errMsg(err), true); } finally { btn.disabled = false; }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'f-code') {
    const v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    e.target.value = v.length > 4 ? v.slice(0, 4) + '-' + v.slice(4) : v;
  }
  if (e.target.id === 'lib-q') {
    // search box of the Bibliothèque page: same filter as the top bar (state.q)
    state.q = e.target.value;
    $('#search').value = state.q;
    const pos = e.target.selectionStart;
    render(true);
    const i = $('#lib-q'); if (i) { i.focus(); i.setSelectionRange(pos, pos); }
  }
  if (e.target.id === 'f-q') {
    state.friendQuery = e.target.value;
    const pos = e.target.selectionStart;
    render(true);
    const i = $('#f-q'); if (i) { i.focus(); i.setSelectionRange(pos, pos); }
  }
});

function onFriendsSnapshot(snap) {
  const prev = state.friends;
  const prevReq = new Set((prev.requests || []).map((r) => r.uid));
  state.friends = snap;
  // my verified Twitch account, my live and my YouTube live (read by the main process with the friends)
  if (state.profile) {
    const p = state.profile;
    const mine = () => JSON.stringify([p.twitch || null, p.twitchLive || null, p.youtubeLive || null]);
    const was = mine();
    if (snap.myTwitchKnown) { p.twitch = snap.myTwitch || null; p.twitchLive = snap.myLive || null; }
    if (snap.myLinksKnown) p.youtubeLive = (snap.myLinks || {}).youtube ? snap.myYtLive || null : null;
    if (was !== mine() && state.view === 'profile') render(true);
  }
  if (prev.status === 'online') {
    for (const r of snap.requests || []) if (!prevReq.has(r.uid) && !state.dnd) toast(`${r.name || 'Quelqu\'un'} veut t'ajouter en ami`);
    // friends who start a game: see friendActivityToast (sent by the main process)
  }
  const typing = document.activeElement && ['f-code', 'f-q', 'pf-name', 'modal-input'].includes(document.activeElement.id);
  if (state.view === 'friends' && !typing) render(true);
  else {
    renderSidebar();
    const w = state.view === 'home' && document.querySelector('.w-friends');
    if (w) w.outerHTML = homeFriendsWidget();
    refreshHomeLive(); // « En live »: only if it changed, never during a drag
  }
}

/* ---------------- Levels & challenges ---------------- */
const DEFAULT_RANKS = [
  { min: 1, key: 'rookie', name: 'Recrue' },
  { min: 5, key: 'bronze', name: 'Bronze' },
  { min: 10, key: 'silver', name: 'Argent' },
  { min: 30, key: 'gold', name: 'Or' },
  { min: 40, key: 'platinum', name: 'Platine' },
  { min: 50, key: 'diamond', name: 'Diamant' },
  { min: 60, key: 'emerald', name: 'Émeraude' },
  { min: 70, key: 'master', name: 'Master' },
];
let RANKS = DEFAULT_RANKS; // can be changed by the admin
const setRanks = (r) => { if (Array.isArray(r) && r.length === DEFAULT_RANKS.length) RANKS = r; };
const rankOf = (level) => [...RANKS].reverse().find((r) => level >= r.min) || RANKS[0];
const signedXp = (n) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toLocaleString('fr-FR')}`;
const CROWN = '<svg viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/></svg>';
const adminTag = (big = false) => `<span class="adm-tag${big ? ' big' : ''}" title="Administrateur de Linkgeek">${CROWN}${big ? 'Admin' : ''}</span>`;

/** Hexagonal rank badge with the level number inside. */
function levelBadge(level, size = '', forceRank = null, locked = false) {
  const r = forceRank || rankOf(level);
  return `<span class="lv-badge ${size} r-${r.key}${locked ? ' locked' : ''}" title="Niveau ${level} · Badge ${esc(r.name)}"><i></i><b>${level}</b></span>`;
}

function levelBar(lv) {
  const pct = lv.max ? 100 : Math.min(100, (lv.into / lv.needed) * 100);
  return `<div class="lv-line ${lv.max ? 'max' : ''}">
    <span class="lv-rank r-${lv.rank}">${esc(lv.rankName)}</span>
    <div class="lv-track"><i class="r-${lv.rank}" style="width:${pct.toFixed(1)}%"></i></div>
    <span class="lv-xp">${lv.max ? 'Niveau maximum' : `${lv.into.toLocaleString('fr-FR')} / ${lv.needed.toLocaleString('fr-FR')} XP`}</span>
  </div>`;
}

const CH_ICONS = {
  ...ACH_ICONS_BASE(),
  target: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/></svg>',
  rocket: '<svg viewBox="0 0 24 24"><path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2M9 15l-3-3c1-4 4.5-8 12-9-1 7.5-5 11-9 12z"/><circle cx="14.5" cy="9.5" r="1.8"/></svg>',
  rewind: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5M12 8v4l3 2"/></svg>',
  check: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="m8 12 3 3 5-6"/></svg>',
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
};
function ACH_ICONS_BASE() { return { pad: I.pad, clock: I.clock, bolt: I.bolt, calendar: I.calendar, star: I.star, play: I.play, image: I.image, trophy: I.trophy }; }

function fmtGoal(v, unit) {
  if (unit !== 'min') return v.toLocaleString('fr-FR');
  if (v < 60) return `${v} min`;
  const h = Math.floor(v / 60); const m = v % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}
function fmtCountdown(ms) {
  const s = Math.max(0, ms - Date.now()) / 1000;
  const d = Math.floor(s / 86400); const h = Math.floor((s % 86400) / 3600); const m = Math.floor((s % 3600) / 60);
  return d ? `${d} j ${h} h` : h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
}

// The banner at the top of Défis is now the Link Pass: passHero() in pass-ui.js.

/** One challenge as a row of a list. */
function chRow(c) {
  const done = !!c.doneAt;
  const pct = Math.min(100, (c.value / c.goal) * 100);
  return `<div class="ch-row${done ? ' done' : ''}">
    <div class="ch-icon">${done ? '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>' : CH_ICONS[c.icon] || ACH_ICONS[c.icon] || I.bolt}</div>
    <div class="ch-row-b"><b>${esc(c.title)}</b><div class="ch-prog"><div class="a-bar"><i style="width:${pct.toFixed(1)}%"></i></div><span>${done ? 'Terminé' : `${fmtGoal(c.value, c.unit)} / ${fmtGoal(c.goal, c.unit)}`}</span></div></div>
    <span class="ch-xp">+${c.xp} XP</span>
  </div>`;
}

function viewChallenges() {
  const c = state.chal;
  const head = `<div class="page-head"><div><h1>Défis</h1><div class="sub">Relève des défis pour gagner de l'XP, monter de niveau et débloquer des badges</div></div></div>`;
  if (!c) return `<div class="page">${head}</div>`;
  const lv = c.level;
  const rank = RANKS.find((r) => r.key === lv.rank) || rankOf(lv.level);
  const d = c.daily.items, w = c.weekly.items;
  const pending = c.onetime.filter((x) => !x.doneAt);
  const doneOnce = c.onetime.filter((x) => x.doneAt);
  const dDone = d.filter((x) => x.doneAt).length;
  const wDone = w.filter((x) => x.doneAt).length;
  const xpDay = d.filter((x) => x.doneAt).reduce((s, x) => s + x.xp, 0);
  const xpDayMax = d.reduce((s, x) => s + x.xp, 0);
  const lvPct = lv.max ? 100 : Math.min(100, (lv.into / lv.needed) * 100);
  const l = state.shop && state.shop.login;
  if (!l && !state.shop) loadShop();
  const streak = l ? l.streak : 0;
  return `<div class="page">
    ${head}
    ${passHero()}
    <div class="ch-kpis">
      <div class="kpi r-${lv.rank}" title="${lv.max ? '' : lv.nextRank ? `Prochain badge : ${esc(lv.nextRank.name)} au niveau ${lv.nextRank.level}` : ''}">
        <div class="label">Niveau · badge ${esc(rank.name)}</div>
        <div class="value ch-kv">${levelBadge(lv.level, 'sm')}Niveau ${lv.level}</div>
        <div class="a-bar"><i style="width:${lvPct.toFixed(1)}%"></i></div>
        ${!lv.max && lv.nextRank ? `<div class="ch-next"><span>Prochain palier</span>${levelBadge(lv.nextRank.level, 'sm', RANKS.find((r) => r.name === lv.nextRank.name) || null)}<b>${esc(lv.nextRank.name)}</b></div>` : ''}
        <div class="hint">${lv.max ? 'Niveau maximum atteint 👑' : `${lv.into.toLocaleString('fr-FR')} / ${lv.needed.toLocaleString('fr-FR')} XP · encore ${(lv.needed - lv.into).toLocaleString('fr-FR')} XP`}</div>
      </div>
      <div class="kpi"><div class="label">${I.bolt}XP gagnée aujourd'hui</div>
        <div class="value">${xpDay} <small class="ch-of">/ ${xpDayMax}</small></div>
        <div class="hint">${dDone} défi${dDone > 1 ? 's' : ''} sur ${d.length} terminé${dDone > 1 ? 's' : ''}</div></div>
      <div class="kpi"><div class="label">${I.calendar}Défis de la semaine</div>
        <div class="value">${wDone} / ${w.length}</div>
        <div class="hint">renouvelés dans ${fmtCountdown(c.weekly.resetsAt)}</div></div>
      <div class="kpi"${l ? ` title="Record : ${l.best || streak} jour${(l.best || streak) > 1 ? 's' : ''}"` : ''}><div class="label">🔥 Série de connexion</div>
        <div class="value">${streak} jour${streak > 1 ? 's' : ''}</div>
        <div class="hint">${!l ? '' : l.claimedToday ? `demain +${l.nextBonus} Geek Coins` : `+${l.nextBonus} Geek Coins aujourd'hui`}</div></div>
    </div>
    <div class="ch-cols">
      <section><div class="ch-h"><h2>Défis du jour</h2><span>${dDone === d.length ? 'Tous terminés 🎉 · ' : ''}nouveaux défis dans ${fmtCountdown(c.daily.resetsAt)}</span></div>
        <div class="panel ch-list">${d.map(chRow).join('')}</div></section>
      <section><div class="ch-h"><h2>Défis de la semaine</h2><span>Renouvelés dans ${fmtCountdown(c.weekly.resetsAt)}</span></div>
        <div class="panel ch-list">${w.map(chRow).join('')}</div></section>
    </div>
    ${pending.length ? `<div class="ch-h"><h2>Premiers pas</h2><span>Défis uniques · ${doneOnce.length} / ${c.onetime.length} terminés</span></div>
    <div class="ch-once">${[...pending, ...doneOnce].map((x) => `<div class="ch-o${x.doneAt ? ' done' : ''}" title="${x.doneAt ? 'Terminé' : `${fmtGoal(x.value, x.unit)} / ${fmtGoal(x.goal, x.unit)}`}">
      <div class="ch-icon">${x.doneAt ? '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>' : CH_ICONS[x.icon] || ACH_ICONS[x.icon] || I.bolt}</div><span>${esc(x.title)}</span><em>+${x.xp}</em></div>`).join('')}</div>` : ''}
  </div>`;
}

async function loadChallenges() {
  try {
    state.chal = await api.getChallenges();
    if (state.view === 'challenges') loadPass();
    if (state.chal) setRanks(state.chal.ranks);
    if (state.chal && state.profile) state.profile.level = state.chal.level;
    if (state.view === 'challenges' || state.view === 'home') renderSoon(); else renderSidebar();
  } catch (e) { console.error(e); }
}

function onChallengesDone(r) {
  if (state.profile) state.profile.level = r.level;
  for (const c of r.completed.slice(0, 4)) {
    if (c.kind === 'wheel' || c.kind === 'pass') continue; // the wheel and the season pass show their own result
    const t = document.createElement('div');
    t.className = 'toast ach ch';
    const label = c.kind === 'admin' ? 'Administrateur' : `Défi ${c.kind === 'daily' ? 'du jour' : c.kind === 'weekly' ? 'de la semaine' : 'unique'} terminé`;
    t.innerHTML = `<span class="ch-toast-xp">${signedXp(c.xp)}<small>XP</small></span><div><small>${label}</small><b>${esc(c.title)}</b></div>`;
    t.addEventListener('click', () => go('challenges'));
    $('#toasts').appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .4s'; }, 5000);
    setTimeout(() => t.remove(), 5500);
  }
  if (r.tokens > 0) coinToast(r.tokens, r.levelUp ? `Niveau ${r.levelUp.to} atteint` : 'Défi terminé');
  const passUp = r.pass && r.pass.to > r.pass.from ? r.pass.to : 0; // season pass tier (pass-ui.js)
  if (passUp && !r.levelUp) passToast(passUp);
  if (passUp || r.completed.some((c) => c.kind === 'pass')) loadPass();
  if (r.levelUp) {
    const u = r.levelUp;
    const t = document.createElement('div');
    t.className = 'toast ach lvup';
    // level and pass tier together: one toast
    t.innerHTML = `${levelBadge(u.to, 'md')}<div><small>${u.rankUp ? 'Nouveau badge et nouveau contour débloqués !' : 'Niveau supérieur !'}</small><b>Niveau ${u.to}${u.rankUp ? ` · ${esc(u.rankName)}` : ''}</b>${passUp ? `<span class="sp-also">Link Pass : palier ${passUp}</span>` : ''}</div>`;
    t.addEventListener('click', () => go('challenges'));
    $('#toasts').appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .4s'; }, 6500);
    setTimeout(() => t.remove(), 7000);
  }
  loadChallenges();
  if (r.tokens) loadShop();
  if (r.levelUp && r.levelUp.rankUp) reload().then(() => render(true)); // new frame
  else if (state.view === 'profile' || state.view === 'friends') render(true);
}

/* ---------------- Boutique ---------------- */
// Geek Coin: hexagonal coin stamped with a "G"
const COIN = '<svg class="coin" viewBox="0 0 24 24" stroke-linejoin="round" stroke-linecap="round"><path d="M12 2.6 20.2 7.3v9.4L12 21.4 3.8 16.7V7.3z"/><path d="M14.7 9.3A3.8 3.8 0 1 0 15.8 12H12.6"/></svg>';
const fmtCoins = (n) => Number(n || 0).toLocaleString('fr-FR');

function coinToast(n, why) {
  const t = document.createElement('div');
  t.className = 'toast coin-toast';
  t.innerHTML = `${COIN}<div><b>${n < 0 ? '−' : '+'}${fmtCoins(Math.abs(n))} Geek Coins</b><span>${esc(why)}</span></div>`;
  t.addEventListener('click', () => go('shop'));
  $('#toasts').appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .4s'; }, 4200);
  setTimeout(() => t.remove(), 4700);
}

async function loadShop() {
  try {
    state.shop = await api.getShop();
    if (state.view === 'shop' || state.view === 'home' || state.view === 'challenges' || state.view === 'profile' || (state.view === 'settings' && (state.settingsTab === 'appearance' || state.settingsTab === 'admin'))) renderSoon(); else renderSidebar();
  } catch (e) { console.error(e); }
}

/** Price paid today: the « Offre du jour » price when the item is today's deal. */
function priceNow(it) {
  const d = state.shop && state.shop.deal;
  return d && !d.owned && d.id === it.id ? d.price : it.price;
}
const priceTag = (it) => (priceNow(it) < it.price
  ? `<s class="old-price">${fmtCoins(it.price)}</s>${COIN}${fmtCoins(priceNow(it))}`
  : `${COIN}${fmtCoins(it.price)}`);
const SHOP_RAR_ORDER = ['legendary', 'epic', 'rare', 'common'];
const rarName = (r) => (((state.shop && state.shop.rarities) || {})[r] || {}).name || '';
/** Every Boutique item (theme or frame) by id. */
function shopItem(id) {
  const s = state.shop;
  return s && (s.themes.find((x) => x.id === id) || s.frames.find((x) => x.id === id));
}
/** My photo inside a frame (r-<id>), for the Boutique cards. */
function framePic(id, cls = '') {
  const p = state.profile || {};
  const pic = p.avatar ? `<img src="${esc(p.avatar)}" alt="">` : `<div>${esc(initials(p.name || 'Joueur'))}</div>`;
  return `<div class="frame-stage ${cls}"><span class="fp-pic framed r-${esc(id)}">${pic}</span></div>`;
}
/** Small theme sample for the collection tiles: background, side bar, a card and the accent. */
function themeSwatch(t) {
  const c = t.c;
  return `<div class="tsw tp-fx-${esc(t.id)}" style="background:${c.bg}"><div class="tsw-glow" style="background:${c.glow}"></div><i style="background:${c.side}"></i><span style="background:${c.card}"><b style="background:${c.accent}"></b></span>${t.rarity === 'epic' || t.rarity === 'legendary' ? '<div class="tp-fx"></div>' : ''}</div>`;
}
const itemArt = (it, cls = '') => (it.kind === 'frame' ? framePic(it.id, cls) : cls === 'sm' ? themeSwatch(it) : themePreview(it));

/** One of today's 10 items: a full-colour card (colour = rarity). A click opens its sheet (shopItemModal). */
function shopTile(it, s, big = false) {
  const price = priceNow(it);
  const deal = price < it.price;
  const cur = state.settings && state.settings.theme;
  const worn = (state.profile || {}).frameChoice;
  const active = it.kind === 'theme' ? cur === it.id : worn === it.id;
  const col = ((s.collections || {})[it.col] || {}).name || '';
  let bar;
  if (it.owned) bar = `<span class="ic-own">✓ ${active ? (it.kind === 'theme' ? 'Appliqué' : 'Équipé') : 'Possédé'}</span>`;
  else bar = `${COIN}${deal ? `<s>${fmtCoins(it.price)}</s>` : ''}<span>${fmtCoins(price)}</span>`;
  return `<button class="ic r-${esc(it.rarity)} ${big ? 'big' : ''} ${it.owned ? 'owned' : ''} ${!it.owned && s.coins < price ? 'poor' : ''}" data-shop-item="${esc(it.id)}">
    ${deal ? `<span class="ic-rib">Offre du jour −${s.deal.pct} %</span>` : ''}
    <span class="ic-art">${it.kind === 'frame' ? framePic(it.id, big ? 'xl' : 'md') : themeSwatch(it)}</span>
    <span class="ic-band"><b>${esc(it.name)}</b><small><span>${it.kind === 'theme' ? 'Thème' : 'Contour'}</span><i>·</i><span>${esc(col)}</span></small></span>
    <span class="ic-bar">${bar}</span>
  </button>`;
}

/** The sheet of one item of the day: big preview, details, Essayer / Acheter (or Appliquer / Équiper). */
function shopItemModal(id) {
  const s = state.shop; const it = shopItem(id);
  if (!s || !it) return;
  const root = $('#modal-root');
  const price = priceNow(it); const deal = price < it.price; const afford = s.coins >= price;
  const cur = state.settings && state.settings.theme;
  const worn = (state.profile || {}).frameChoice;
  const active = it.kind === 'theme' ? cur === it.id : worn === it.id;
  const col = ((s.collections || {})[it.col] || {}).name || '';
  const left = Math.max(0, ((s.today && s.today.endsAt) || 0) - Date.now());
  let acts;
  if (it.owned) {
    acts = active ? `<span class="chip live">✓ ${it.kind === 'theme' ? 'Appliqué' : 'Équipé'}</span>`
      : `<button class="btn-play" ${it.kind === 'theme' ? `data-shop-apply="${esc(it.id)}"` : `data-frame="${esc(it.id)}"`}>${it.kind === 'theme' ? 'Appliquer' : 'Équiper'}</button>`;
  } else if (it.inShop) {
    acts = `${it.kind === 'theme' ? `<button class="btn-glass" data-shop-try="${esc(it.id)}" title="Applique ce thème pendant 30 secondes, sans l'acheter">Essayer</button>` : ''}
      <button class="btn-play ${afford ? '' : 'disabled'}" data-shop-buy="${esc(it.id)}" ${afford ? '' : 'disabled title="Pas assez de Geek Coins"'}>Acheter · ${priceTag(it)}</button>`;
  } else acts = '<span class="chip">Pas en vente</span>';
  root.innerHTML = `<div class="modal-bg"><div class="modal sim r-${esc(it.rarity)}" role="dialog" aria-label="${esc(it.name)}">
    <button class="modal-x sim-x" data-sim-close aria-label="Fermer">✕</button>
    <div class="sim-art">${it.kind === 'frame' ? framePic(it.id, 'xl') : themePreview(it)}${deal ? `<span class="ic-rib">Offre du jour −${s.deal.pct} %</span>` : ''}</div>
    <div class="sim-body">
      <div class="sim-tags"><span class="sim-rar">${esc(rarName(it.rarity))}</span><span>${it.kind === 'theme' ? 'Thème' : 'Contour'}</span><i>·</i><span>${esc(col)}</span></div>
      <h2>${esc(it.name)}</h2>
      <p>${esc(it.desc)}</p>
      ${it.inShop ? `<div class="sim-time"><span>Quitte la Boutique dans</span> <b data-countdown="${(s.today && s.today.endsAt) || 0}">${seasonLeft(left)}</b></div>` : ''}
      ${!it.owned && it.inShop && !afford ? `<div class="sim-miss">Encore ${fmtCoins(price - s.coins)} Geek Coins</div>` : ''}
      <div class="row">${acts}</div>
    </div>
  </div></div>`;
  root.onclick = (e) => {
    if (e.target.closest('[data-sim-close]') || e.target.classList.contains('modal-bg')) { root.innerHTML = ''; return; }
    // the buttons are handled by the page's click handler; Essayer / Appliquer / Équiper close the sheet first
    if (e.target.closest('[data-shop-try],[data-shop-apply],[data-frame]')) root.innerHTML = '';
  };
}

function viewShop() {
  const s = state.shop;
  const head = `<div class="page-head"><div><h1>Boutique</h1><div class="sub">Dépense tes Geek Coins pour personnaliser Linkgeek</div></div></div>`;
  if (!s) return `<div class="page">${head}</div>`;
  const today = (s.today && s.today.ids) || [];
  const items = today.map(shopItem).filter(Boolean);
  // « À la une »: the legendary and one epic; « Du jour »: the 8 others (épique, rares, communs), all the same size
  const order = (it) => SHOP_RAR_ORDER.indexOf(it.rarity);
  const sorted = items.slice().sort((x, y) => order(x) - order(y));
  const feat = sorted.slice(0, 2); const daily = sorted.slice(2);
  const ends = (s.today && s.today.endsAt) || 0;
  const left = Math.max(0, ((s.today && s.today.endsAt) || 0) - Date.now());
  return `<div class="page shop-page">
    ${head}
    ${shopBanner(s)}
    <section class="section sd">
      <div class="section-head"><div><h2>Boutique du jour</h2><div class="sub">10 articles, les mêmes pour tous les joueurs · une nouvelle sélection chaque jour à 1 h</div></div></div>
      <div class="sd-wrap">
        <div class="sd-col"><div class="sd-bar"><b>À la une</b><span><small>Nouveaux articles dans</small> <i data-countdown="${ends}">${seasonLeft(left)}</i></span></div>
          <div class="sd-feat">${feat.map((it) => shopTile(it, s, true)).join('')}</div></div>
        <div class="sd-col"><div class="sd-bar"><b>Du jour</b><span><small>Nouveaux articles dans</small> <i data-countdown="${ends}">${seasonLeft(left)}</i></span></div>
          <div class="sd-daily">${daily.map((it) => shopTile(it, s)).join('')}</div></div>
      </div>
      <div class="sd-legend">${SHOP_RAR_ORDER.slice().reverse().map((r) => `<span class="r-${r}"><i></i>${esc(rarName(r))} · ${fmtCoins((s.rarities[r] || {}).price || 0)} Geek Coins</span>`).join('')}</div>
    </section>
  </div>`;
}

/** Time left, short: « 2 j 4 h », « 3 h 05 min », « 12 min ». */
function seasonLeft(ms) {
  ms = Math.max(0, ms);
  const d = Math.floor(ms / 86400000); const h = Math.floor(ms / 3600000) % 24; const m = Math.floor(ms / 60000) % 60;
  return d ? `${d} j ${h} h` : h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`;
}
/* ---- Shop: daily wheel (1 free spin per day, slices sized by their odds) ---- */
// in: colour near the hub, out: colour at the rim, fill: legend chip
const WHEEL_STYLE = {
  c10: { in: '#3a2c0c', out: '#8a6a1c', fill: '#8a6a1c' },
  x15: { in: '#1d1546', out: '#5a46b8', fill: '#5a46b8' },
  c25: { in: '#5a400a', out: '#d29d22', fill: '#d29d22' },
  x35: { in: '#2b1d70', out: '#8466ff', fill: '#8466ff' },
  c50: { in: '#8a5f06', out: '#ffd85e', fill: '#ffd85e' },
  theme: { in: '#ff2bd6', out: '#22d3ee', fill: 'linear-gradient(135deg,#ff2bd6,#a855f7,#22d3ee)' },
};
const prizeLabel = (p) => (p.kind === 'coins' ? `${p.n} Geek Coins` : p.kind === 'xp' ? `${p.n} XP` : 'Un thème au hasard');

/** Rotating disc: gradient slices sized by their odds, gold separators and pegs,
 *  an icon (coin / XP badge / star) and the amount in each slice. */
function wheelSvg(w, winKey) {
  const R = 100, rad = (d) => (d * Math.PI) / 180;
  const pt = (a, r = R) => [100 + r * Math.sin(rad(a)), 100 - r * Math.cos(rad(a))].map((v) => v.toFixed(2)).join(' ');
  let a = 0;
  const defs = [];
  const seps = [];
  const pegs = [];
  const slices = w.segments.map((p) => {
    const a0 = a, a1 = a + p.pct * 3.6; a = a1;
    const span = a1 - a0, mid = (a0 + a1) / 2;
    const st = WHEEL_STYLE[p.key] || { in: '#222', out: '#555' };
    defs.push(p.kind === 'theme'
      ? `<linearGradient id="wg-${p.key}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff2bd6"/><stop offset=".5" stop-color="#a855f7"/><stop offset="1" stop-color="#22d3ee"/></linearGradient>`
      : `<radialGradient id="wg-${p.key}" cx="100" cy="100" r="100" gradientUnits="userSpaceOnUse"><stop offset=".15" stop-color="${st.in}"/><stop offset="1" stop-color="${st.out}"/></radialGradient>`);
    seps.push(`<path d="M100 100L${pt(a0, 98)}"/>`);
    const [px, py] = pt(a0, 94).split(' ');
    pegs.push(`<circle cx="${px}" cy="${py}" r="2.4"/>`);
    const d = `M100 100 L${pt(a0)} A${R} ${R} 0 ${span > 180 ? 1 : 0} 1 ${pt(a1)} Z`;
    let icon = '';
    if (p.kind === 'coins') icon = `<circle cx="100" cy="${span >= 40 ? 22 : 20}" r="${span >= 40 ? 8 : 6.5}" fill="url(#wg-coin)" stroke="#6b4604" stroke-width="1"/><circle cx="100" cy="${span >= 40 ? 22 : 20}" r="${span >= 40 ? 5 : 4}" fill="none" stroke="rgba(110,70,0,.65)" stroke-width="1"/>`;
    else if (p.kind === 'xp') icon = `<rect x="${span >= 40 ? 89 : 91}" y="${span >= 40 ? 15 : 14}" width="${span >= 40 ? 22 : 18}" height="${span >= 40 ? 13 : 11}" rx="3.5" fill="#efe9ff" stroke="#4b33c4" stroke-width="1"/><text x="100" y="${span >= 40 ? 25 : 22.6}" class="wh-xp">XP</text>`;
    else icon = `<path d="M100 7l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" fill="#fff" stroke="rgba(80,0,90,.5)" stroke-width=".6"/>`;
    const num = p.kind === 'theme' ? '' : `<text x="100" y="${span >= 60 ? 52 : span >= 40 ? 50 : 42}" class="wh-n ${span >= 60 ? 'big' : span < 35 ? 'sm' : ''}">${p.n}</text>`;
    const win = winKey === p.key ? `<path d="${d}" class="wh-win"/>` : '';
    return `<path d="${d}" fill="url(#wg-${p.key})"/>${win}<g transform="rotate(${mid.toFixed(2)} 100 100)">${icon}${num}</g>`;
  }).join('');
  return `<svg viewBox="0 0 200 200" class="wh-svg">
    <defs>${defs.join('')}<linearGradient id="wg-coin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".5" stop-color="#f2b92c"/><stop offset="1" stop-color="#a86d0c"/></linearGradient></defs>
    <circle cx="100" cy="100" r="100" fill="#0c0f16"/>
    ${slices}
    <g stroke="rgba(255,226,150,.75)" stroke-width="1.1">${seps.join('')}</g>
    <g fill="url(#wg-coin)" stroke="#6b4604" stroke-width=".6">${pegs.join('')}</g>
  </svg>`;
}

/** Static frame drawn over the disc: gold ring with blinking bulbs, inner shading and a glass highlight. */
function wheelFrame() {
  const bulbs = Array.from({ length: 24 }, (_, i) => {
    const t = (i * 15 * Math.PI) / 180;
    return `<circle class="wh-bulb ${i % 2 ? 'b2' : ''}" cx="${(150 + 140 * Math.sin(t)).toFixed(1)}" cy="${(150 - 140 * Math.cos(t)).toFixed(1)}" r="3.6"/>`;
  }).join('');
  return `<svg class="wheel-frame" viewBox="0 0 300 300" aria-hidden="true">
    <defs>
      <linearGradient id="wf-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b0"/><stop offset=".3" stop-color="#f2b92c"/><stop offset=".55" stop-color="#8a5a06"/><stop offset=".8" stop-color="#f2c445"/><stop offset="1" stop-color="#ffe58a"/></linearGradient>
      <radialGradient id="wf-shade" cx="150" cy="150" r="131" gradientUnits="userSpaceOnUse"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>
      <linearGradient id="wf-gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    </defs>
    <circle cx="150" cy="150" r="131" fill="url(#wf-shade)"/>
    <ellipse cx="150" cy="92" rx="100" ry="58" fill="url(#wf-gloss)"/>
    <circle cx="150" cy="150" r="140" fill="none" stroke="url(#wf-gold)" stroke-width="18"/>
    <circle cx="150" cy="150" r="149" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="1"/>
    <circle cx="150" cy="150" r="131" fill="none" stroke="rgba(60,35,0,.8)" stroke-width="1.5"/>
    ${bulbs}
  </svg>`;
}
const WHEEL_POINTER = `<svg viewBox="0 0 36 46" aria-hidden="true"><defs>
  <linearGradient id="wp-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b0"/><stop offset=".5" stop-color="#f2b92c"/><stop offset="1" stop-color="#9a6408"/></linearGradient>
  <radialGradient id="wp-r" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#ffb3c2"/><stop offset=".5" stop-color="#ff2e63"/><stop offset="1" stop-color="#8a0024"/></radialGradient></defs>
  <path d="M18 44L4.5 17A14 14 0 1 1 31.5 17Z" fill="url(#wp-g)" stroke="#6b4604" stroke-width="1.2" stroke-linejoin="round"/>
  <circle cx="18" cy="14" r="6.5" fill="url(#wp-r)" stroke="#6b4604" stroke-width="1"/><circle cx="16" cy="12" r="2" fill="#fff" opacity=".8"/></svg>`;

/** Middle angle (0 = top, clockwise) of a prize's slice. */
function wheelMid(w, key) {
  let a = 0;
  for (const p of w.segments) { const span = p.pct * 3.6; if (p.key === key) return a + span / 2; a += span; }
  return 0;
}
/** Top of the Boutique: the wallet and the daily wheel in one banner; the big wheel sticks out of its corner. */
function shopBanner(s) {
  const w = s.wheel;
  const wallet = `<div class="bq-wallet">
        <div class="shop-coin">${COIN}</div>
        <div class="shop-bal"><span>Mes Geek Coins</span><b>${fmtCoins(s.coins)}</b></div>
        <button class="ghost sm" data-nav="challenges">Voir mes défis</button>
      </div>`;
  const earn = `<div class="bq-earn">
        <div><small>Défi terminé</small><b>1 Geek Coin pour ${s.rates.perXp} XP</b></div>
        <div><small>Nouveau niveau</small><b>20 + 5 × le niveau</b></div>
        ${s.login ? `<div><small>Série de connexion</small><b>${s.login.streak} jour${s.login.streak > 1 ? 's' : ''} · ${s.login.claimedToday ? `demain +${s.login.nextBonus}` : `+${s.login.nextBonus} aujourd'hui`}</b></div>` : ''}
      </div>`;
  if (!w) return `<div class="panel bq-top no-wheel"><div class="bq-main"><div class="bq-head">${wallet}</div>${earn}</div></div>`;
  const spinning = !!state.wheelSpinning;
  const left = Math.max(0, w.nextAt - Date.now());
  const last = state.wheelResult || (w.last && dayStr(w.last.at) === dayStr(Date.now()) ? w.last : null);
  // after a restart, show the wheel stopped on today's prize (under the pointer)
  if (state.wheelRot === undefined && last && last.key) state.wheelRot = (360 - wheelMid(w, last.key)) % 360;
  const winKey = !spinning && last ? last.key : null;
  const lastTxt = (p) => (p.kind === 'theme' ? (p.theme ? `le thème ${p.theme.name}` : `${p.duplicate} Geek Coins (tu avais déjà tous les thèmes)`) : prizeLabel(p));
  const ready = w.free && !spinning;
  // spun today: the prize takes the place of the button
  const action = ready ? '<button class="btn-play wheel-go" data-wheel-spin>Tourner la roulette</button>'
    : !spinning && last ? `<div class="wheel-last"><small>Gain d'aujourd'hui</small><b>${esc(lastTxt(last))}</b></div>`
      : `<button class="btn-play wheel-go disabled" disabled>${spinning ? 'La roue tourne…' : 'Déjà tourné aujourd\'hui'}</button>`;
  return `<div class="panel wheel-panel bq-top">
    <div class="bq-main">
      <div class="bq-head">
        ${wallet}
        <div class="wheel-side bq-spin">
          <div class="bq-spin-txt"><h2>Roulette du jour</h2><span class="wheel-hint">${ready ? 'Ton tour gratuit t\'attend' : spinning ? 'Bonne chance !' : `<span>Prochain tour gratuit dans</span> <b data-countdown="${w.nextAt}">${seasonLeft(left)}</b>`}</span></div>
          ${action}
        </div>
      </div>
      ${earn}
      <div class="wheel-odds">${w.segments.map((p) => `<div><i style="background:${(WHEEL_STYLE[p.key] || {}).fill || '#555'}"></i><span>${esc(prizeLabel(p))}</span><b>${p.pct} %</b></div>`).join('')}</div>
      <p class="wheel-note">Si tu as déjà tous les thèmes de la Boutique, le thème est remplacé par ${w.duplicate} Geek Coins.</p>
    </div>
    <div class="wheel-box ${ready ? 'ready' : ''} ${spinning ? 'spinning' : ''} ${winKey ? 'won' : ''}">
      <div class="wheel-rot" style="transform:rotate(${state.wheelRot || 0}deg)">${wheelSvg(w, winKey)}</div>
      ${wheelFrame()}
      <div class="wheel-pointer">${WHEEL_POINTER}</div>
      <div class="wheel-hub">${COIN}</div>
    </div>
  </div>`;
}
const dayStr = (t) => new Date(t).toDateString();

const WHEEL_SPIN_MS = 5000; // main.js pays the XP prize 5.3 s after the spin starts
const wheelEase = (t) => 1 - (1 - t) * (1 - t); // constant braking, like a real wheel: it keeps creeping until it stops
async function spinWheel(btn) {
  if (state.wheelSpinning) return;
  btn.disabled = true;
  let r;
  try { r = await api.spinWheel(); } catch (e) { btn.disabled = false; return toast(errMsg(e), true); }
  // angle of the prize inside the wheel (0 = top, clockwise), a bit away from the slice edges
  const segs = state.shop.wheel.segments;
  let a = 0, theta = 0;
  const pegs = [];
  for (const p of segs) { pegs.push(a); a += p.pct * 3.6; }
  a = 0;
  for (const p of segs) {
    const span = p.pct * 3.6;
    if (p.key === r.prize.key) { theta = a + span * (0.22 + Math.random() * 0.56); break; }
    a += span;
  }
  const from = state.wheelRot || 0;
  const target = from - (from % 360) + 360 * 5 + ((360 - theta) % 360);
  const dur = matchMedia('(prefers-reduced-motion: reduce)').matches ? 700 : WHEEL_SPIN_MS;
  state.wheelSpinning = true;
  const side = $('.wheel-side .wheel-go');
  if (side) { side.textContent = 'La roue tourne…'; side.classList.add('disabled'); }
  const box = $('.wheel-box');
  if (box) {
    box.classList.remove('ready', 'won', 'landed'); box.classList.add('spinning');
    (box.closest('.bq-top') || box).scrollIntoView({ behavior: 'smooth', block: 'center' }); // the banner in view to watch the wheel stop
  }
  // driven frame by frame: the pointer is flicked by each peg that passes under it
  await new Promise((done) => {
    const t0 = performance.now();
    let last = t0, kick = 0, prevRot = from;
    const frame = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      const rot = from + (target - from) * wheelEase(t);
      const dt = Math.min(64, now - last); last = now;
      for (const pg of pegs) if (Math.floor((pg + rot) / 360) > Math.floor((pg + prevRot) / 360)) kick = -18;
      prevRot = rot;
      kick *= Math.pow(0.8, dt / 16);
      state.wheelRot = rot;
      const el = $('.wheel-rot'); if (el) el.style.transform = `rotate(${rot}deg)`;
      const pt = $('.wheel-pointer'); if (pt) pt.style.transform = kick < -0.3 ? `rotate(${kick.toFixed(2)}deg)` : '';
      if (t < 1) requestAnimationFrame(frame); else done();
    };
    requestAnimationFrame(frame);
  });
  // stopped: the slice lights up and the pointer settles at once, then the pop-up
  state.wheelRot = target;
  state.wheelSpinning = false;
  state.wheelResult = r.prize;
  state.shop = r.shop; state.profile = r.profile;
  if (r.challenges) { state.chal = r.challenges; setRanks(r.challenges.ranks); }
  render(true); renderSidebar();
  const nb = $('.wheel-box');
  if (nb) nb.classList.add('landed');
  await new Promise((res) => setTimeout(res, 1000));
  wheelPrizePopup(r.prize);
}

/** Challenges page: where the login streak stands (7 days of bonuses, today highlighted). */
function loginStreakPanel() {
  const l = state.shop && state.shop.login;
  if (!l) { if (!state.shop) loadShop(); return ''; }
  const cur = Math.min(l.streak, 7);
  const days = l.bonuses.map((b, i) => {
    const n = i + 1;
    const cls = n < cur || (n === cur && l.claimedToday) ? 'done' : '';
    const now = n === cur && l.claimedToday ? 'now' : !l.claimedToday && n === Math.min(l.streak + 1, 7) ? 'next' : '';
    return `<div class="ls-day ${cls} ${now}"><small>Jour ${n}${n === 7 ? '+' : ''}</small><b>${b}</b>${COIN}</div>`;
  }).join('');
  const msg = l.streak >= 7
    ? `Bonus maximum : ${l.nextBonus} Geek Coins chaque jour tant que tu reviens.`
    : l.claimedToday ? `Reviens demain pour <b>+${l.nextBonus} Geek Coins</b> (jour ${l.streak + 1}).` : `Ouvre Linkgeek aujourd'hui pour <b>+${l.nextBonus} Geek Coins</b>.`;
  return `<div class="panel ls-panel">
    <div class="ls-panel-head">
      <div class="ls-flame sm">🔥<b>${l.streak}</b></div>
      <div class="ls-panel-txt">
        <span class="lv-kicker">Série de connexion</span>
        <h3>${l.streak ? `${l.streak} jour${l.streak > 1 ? 's' : ''} d'affilée` : 'Pas de série en cours'}</h3>
        <span class="ls-panel-sub">${msg} Rater un jour remet la série à zéro.${l.best ? ` · Record : ${l.best} jour${l.best > 1 ? 's' : ''}` : ''}</span>
      </div>
    </div>
    <div class="ls-days">${days}</div>
  </div>`;
}

/* ---- Login streak: daily bonus for opening Linkgeek several days in a row ---- */
async function claimLoginStreak() {
  let r;
  try { r = await api.claimLogin(); } catch { return; }
  if (r.shop) { state.shop = { ...(state.shop || {}), ...r.shop }; renderSidebar(); if (state.view === 'shop' || state.view === 'home' || state.view === 'challenges') render(true); }
  if (!r.result) return;
  const g = r.result;
  // wait for any other pop-up (onboarding…) to be closed
  const show = () => {
    if ($('#modal-root .modal')) return setTimeout(show, 1500);
    const root = $('#modal-root');
    const days = g.bonuses.map((b, i) => {
      const n = i + 1;
      const cls = n < Math.min(g.streak, 7) ? 'done' : n === Math.min(g.streak, 7) ? 'now' : '';
      return `<div class="ls-day ${cls}"><small>Jour ${n}${n === 7 ? '+' : ''}</small><b>${b}</b>${COIN}</div>`;
    }).join('');
    root.innerHTML = `<div class="modal-bg wp-bg"><div class="modal wp-modal streak">
      <div class="wp-rays"></div>
      <small class="wp-kicker">Série de connexion</small>
      <div class="ls-flame">🔥<b>${g.streak}</b></div>
      <h2>${g.streak === 1 ? (g.broken ? 'Nouvelle série !' : 'Bienvenue !') : `${g.streak} jours d'affilée !`}</h2>
      <b class="wp-big">+${fmtCoins(g.bonus)} Geek Coins</b>
      <div class="ls-days">${days}</div>
      <p>${g.streak >= 7 ? `Tu es au bonus maximum : ${g.bonus} Geek Coins chaque jour tant que tu reviens.` : `Reviens demain pour <b>+${g.nextBonus} Geek Coins</b>. Si tu rates un jour, la série repart du jour 1.`}${g.best > g.streak ? ` Ton record : ${g.best} jours.` : ''}</p>
      <div class="row"><button class="primary" data-ls="ok">Super !</button></div>
    </div></div>`;
    root.onclick = (e) => { if (e.target.closest('[data-ls]') || e.target.classList.contains('modal-bg')) { root.innerHTML = ''; root.onclick = null; } };
  };
  setTimeout(show, 1200);
}
setInterval(() => { if (!document.hidden) claimLoginStreak(); }, 30 * 60000); // past midnight with Linkgeek open

/** Pop-up with the prize just won. */
function wheelPrizePopup(p) {
  const root = $('#modal-root');
  const theme = p.theme && state.shop && state.shop.themes.find((t) => t.id === p.theme.id);
  let art; let big; let sub;
  if (p.kind === 'coins') { art = `<div class="wp-coin">${COIN}</div>`; big = `+${fmtCoins(p.n)} Geek Coins`; sub = 'Ils sont déjà dans ton porte-monnaie : dépense-les dans la Boutique.'; }
  else if (p.kind === 'xp') { art = '<div class="wp-xp">XP</div>'; big = `+${p.n} XP`; sub = 'Ajoutés à ton niveau.'; }
  else if (p.theme) { art = theme ? `<div class="wp-theme">${themePreview(theme)}</div>` : '<div class="wp-xp">★</div>'; big = `Thème ${p.theme.name}`; sub = 'Jackpot ! Le thème est à toi pour toujours.'; }
  else { art = `<div class="wp-coin">${COIN}</div>`; big = `+${fmtCoins(p.duplicate)} Geek Coins`; sub = 'Tu avais déjà tous les thèmes : le jackpot est remplacé par des Geek Coins.'; }
  const confetti = Array.from({ length: 28 }, (_, i) => `<i style="--i:${i};--x:${(Math.random() * 100).toFixed(1)}%;--d:${(Math.random() * 0.6).toFixed(2)}s;--h:${Math.floor(Math.random() * 360)}"></i>`).join('');
  root.innerHTML = `<div class="modal-bg wp-bg"><div class="modal wp-modal ${p.kind === 'theme' ? 'jackpot' : p.kind}">
    <div class="wp-confetti">${confetti}</div>
    <div class="wp-rays"></div>
    <small class="wp-kicker">Roulette du jour</small>
    ${art}
    <h2>${p.kind === 'theme' && p.theme ? 'Jackpot !' : 'Bravo !'}</h2>
    <b class="wp-big">${esc(big)}</b>
    <p>${esc(sub)}</p>
    <div class="row">${p.theme ? `<button class="ghost" data-wp="close">Plus tard</button><button class="primary" data-wp="apply" data-theme-id="${esc(p.theme.id)}">Appliquer le thème</button>` : '<button class="primary" data-wp="close">Super !</button>'}</div>
  </div></div>`;
  root.onclick = async (e) => {
    const b = e.target.closest('[data-wp]');
    if (!b && !e.target.classList.contains('modal-bg')) return;
    root.innerHTML = ''; root.onclick = null;
    if (b && b.dataset.wp === 'apply') {
      try { state.settings = await api.setSettings({ theme: b.dataset.themeId }); applyTheme(state.settings.theme); render(true); } catch (err) { toast(errMsg(err), true); }
    }
  };
}

/* ---- Profile titles ---- */
const TITLE_ICONS = {
  crosshair: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>',
  medal: '<svg viewBox="0 0 24 24"><circle cx="12" cy="15" r="6"/><path d="m8.5 10-3-7h5l1.5 4M15.5 10l3-7h-5L12 7"/><path d="m12 12.5.9 1.8 2 .3-1.4 1.4.3 2-1.8-1-1.8 1 .3-2-1.4-1.4 2-.3z"/></svg>',
  crown: '<svg viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/></svg>',
  tent: '<svg viewBox="0 0 24 24"><path d="M12 3 2 20h20zM12 3v17M8.5 20 12 13l3.5 7"/></svg>',
  map: '<svg viewBox="0 0 24 24"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"/></svg>',
  hammer: '<svg viewBox="0 0 24 24"><path d="m14 5 5 5-3 3-5-5zM13 9 4 18l2 2 9-9M10 7l4-4 5 5"/></svg>',
  wheel: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3v6.5M3.6 15.5 9.7 13M20.4 15.5 14.3 13"/></svg>',
  party: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 14.5a5 5 0 0 0 8 0M9 9.5h.01M15 9.5h.01"/></svg>',
  hourglass: '<svg viewBox="0 0 24 24"><path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/></svg>',
};
/** The equipped title. Shown in two places only, by the owner's choice: the card at the bottom of the menu and the header of my Profil page. */
const titleChip = (name, big = false) => (name ? `<span class="title-chip${big ? ' big' : ''}">« ${esc(name)} »</span>` : '');
/** Title name for a key (friends publish only the key). */
const titleName = (key) => { const t = state.shop && (state.shop.titles || []).find((x) => x.key === key); return t ? t.name : null; };

function titleCard(t) {
  const got = !!t.unlockedAt;
  const pct = Math.round((t.value / t.goal) * 100);
  return `<div class="title-card ${got ? 'got' : ''} ${t.equipped ? 'equipped' : ''}">
    <div class="title-ic">${TITLE_ICONS[t.icon] || I.trophy}</div>
    <div class="title-body">
      <b>${esc(t.name)}</b>
      <span>${esc(t.desc)}</span>
      ${got ? `<small>Débloqué le ${new Date(t.unlockedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</small>`
        : `<div class="a-prog"><div class="a-bar"><i style="width:${pct}%"></i></div><span>${t.value} / ${t.goal}${t.unit === '%' ? ' %' : ''}</span>${t.unit === 'mois' ? '<span class="a-unit">mois</span>' : ''}</div>`}
    </div>
    ${got ? (t.equipped ? '<button class="btn-glass sm" data-title-equip="">Retirer</button>' : `<button class="btn-play sm" data-title-equip="${t.key}">Afficher</button>`) : `<span class="title-lock">${CROWN_LOCK}</span>`}
  </div>`;
}

function titleToast(list) {
  for (const u of list.slice(0, 3)) {
    const t = document.createElement('div');
    t.className = 'toast ach title-toast';
    t.innerHTML = `<span class="a-emoji">🏷️</span><div><small>Nouveau titre débloqué !</small><b>${esc(u.name)}</b><span>${esc(u.desc)}</span></div>`;
    t.addEventListener('click', () => go('profile'));
    $('#toasts').appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .4s'; }, 6000);
    setTimeout(() => t.remove(), 6500);
  }
  loadShop();
}

async function shopClick(t) {
  const d = t.dataset;
  try {
    if (d.titleEquip !== undefined) {
      const r = await api.equipTitle(d.titleEquip || null);
      state.shop = r.shop; state.profile = r.profile;
      toast(d.titleEquip ? `Titre « ${titleName(d.titleEquip)} » affiché sur ton profil` : 'Titre retiré de ton profil');
      return render(true);
    }
    if (d.genre) {
      const g = byId(d.gid);
      const cur = new Set(g.genres || []);
      if (cur.has(d.genre)) cur.delete(d.genre); else cur.add(d.genre);
      await api.setGameGenres(g.id, [...cur]);
      await reload(); loadShop();
      return render(true);
    }
    if (d.genreReset !== undefined) {
      await api.setGameGenres(d.genreReset, null);
      await reload(); loadShop();
      return render(true);
    }
    if (d.shopBuy || d.frameBuy) {
      const it = shopItem(d.shopBuy || d.frameBuy);
      if (!it) return;
      if (!it.inShop) return toast('Cet article n\'est pas en vente aujourd\'hui', true);
      const price = priceNow(it);
      const what = it.kind === 'frame' ? 'contour' : 'thème';
      if (state.shop.coins < price) return toast(`Il te manque ${fmtCoins(price - state.shop.coins)} Geek Coins pour ce ${what}`, true);
      if (!(await confirmModal(`Acheter le ${what} ${it.name} ?`, `Il coûte ${fmtCoins(price)} Geek Coins${price < it.price ? ` au lieu de ${fmtCoins(it.price)} (offre du jour)` : ''}. Il te restera ${fmtCoins(state.shop.coins - price)} Geek Coins. ${it.kind === 'frame' ? 'Il sera équipé tout de suite autour de ta photo de profil.' : 'Le thème sera appliqué tout de suite.'}`, 'Acheter', false))) return;
      const r = await api.buyShop(it.id, true);
      state.shop = r.shop; state.settings = r.settings; state.profile = r.profile;
      if (it.kind === 'theme') { endThemeTrial(false); applyTheme(r.settings.theme); }
      renderSidebar();
      toast(it.kind === 'frame' ? `Contour ${it.name} acheté et équipé 🎉` : `Thème ${it.name} acheté et appliqué 🎉`);
      return render(true);
    }
    if (d.shopApply) {
      endThemeTrial(false);
      state.settings = await api.setSettings({ theme: d.shopApply });
      applyTheme(state.settings.theme);
      return render(true);
    }
    if (d.frame) {
      state.profile = await api.setFrame(d.frame);
      renderSidebar();
      toast(d.frame === 'none' ? 'Contour retiré' : 'Contour mis à jour');
      return render(true);
    }
  } catch (e) { toast(errMsg(e), true); }
}

/* ---------------- Achievements ---------------- */
const ACH_ICONS = {
  duo: '<svg viewBox="0 0 24 24"><circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2.5 19a5.5 5.5 0 0 1 11 0M10.5 19a5.5 5.5 0 0 1 11 0"/></svg>',
  pad: I.pad, clock: I.clock, bolt: I.bolt, calendar: I.calendar, layers: I.layers, disk: I.disk, star: I.star, play: I.play, image: I.image,
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.6-9-9.3C2 7.4 4.2 4.5 7.3 4.5c2 0 3.5 1.1 4.7 2.8 1.2-1.7 2.7-2.8 4.7-2.8 3.1 0 5.3 2.9 4.3 6.2C19.5 15.4 12 20 12 20z"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  crown: '<svg viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/></svg>',
  hourglass: '<svg viewBox="0 0 24 24"><path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9"/></svg>',
  compass: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/></svg>',
  clover: '<svg viewBox="0 0 24 24"><path d="M12 12c-3-3-6-3-6-6a3 3 0 0 1 6 0 3 3 0 0 1 6 0c0 3-3 3-6 6zM12 12c3 3 3 6 6 6a3 3 0 0 0 0-6M12 12c-3 3-3 6-6 6a3 3 0 0 1 0-6M12 12l2 9"/></svg>',
  megaphone: '<svg viewBox="0 0 24 24"><path d="M3 10v4a1 1 0 0 0 1 1h3l6 4V5L7 9H4a1 1 0 0 0-1 1zM17 8a5 5 0 0 1 0 8M19.5 5.5a8.5 8.5 0 0 1 0 13"/></svg>',
  gem: '<svg viewBox="0 0 24 24"><path d="M6 3h12l4 6-10 12L2 9zM2 9h20M9 3 7.5 9 12 21M15 3l1.5 6L12 21"/></svg>',
  secret: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6M12 17h.01"/></svg>',
  grid: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/></svg>',
  people: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2a5 5 0 0 1 6 4.8"/></svg>',
};
const TIER_CLS = ['locked', 'bronze', 'silver', 'gold', 'platinum'];
const TIER_EMOJI = ['', '🥉', '🥈', '🥇', '💎'];

function fmtAch(v, unit) {
  if (unit === 'h') { const h = v / 3600; return `${h < 10 ? (Math.floor(h * 10) / 10).toLocaleString('fr-FR') : Math.floor(h).toLocaleString('fr-FR')} h`; }
  if (unit === 'gb') return `${Math.floor(v / 1024 ** 3).toLocaleString('fr-FR')} Go`;
  return Math.floor(v).toLocaleString('fr-FR');
}

function medal(it, size = '') {
  return `<div class="a-medal ${TIER_CLS[it.tier]} ${size}">${ACH_ICONS[it.icon] || I.trophy}</div>`;
}

function ultimateBadge(big = false) {
  return `<span class="ult-badge${big ? ' big' : ''}" title="Trophée « Linkgeek Ultime » : tous les trophées au rang maximum">${ACH_ICONS.gem}${big ? 'Ultime' : ''}</span>`;
}

/* ---- Trophies page: one rarity per trophy (15 Bronze, 12 Argent, 5 Or, 1 Platine) ----
 * Every trophy is a portrait card (like a game cover) with a cup drawn in the
 * colour of its rarity. Locked ones are greyed with their progress. */
const RARITY = {
  bronze: { name: 'Bronze', pts: 15, rank: 1, sub: 'Les premiers pas', stops: ['#ffd2a6', '#d88a4a', '#8a4a1f'] },
  silver: { name: 'Argent', pts: 30, rank: 2, sub: 'Un vrai investissement', stops: ['#ffffff', '#c9d2de', '#7d8898'] },
  gold: { name: 'Or', pts: 90, rank: 3, sub: 'Pour les plus acharnés', stops: ['#fff1b0', '#f2b92c', '#a86d0c'] },
  platinum: { name: 'Platine', pts: 300, rank: 4, sub: 'Tous les trophées de Linkgeek', stops: ['#f2fbff', '#9fd8ff', '#b9a6ff'] },
};
const RARITY_ORDER = ['platinum', 'gold', 'silver', 'bronze'];
const rarityOfRank = (n) => ['bronze', 'bronze', 'silver', 'gold', 'platinum'][n] || 'bronze';
const COLLECTOR_RANKS = [[0, 'Débutant'], [10, 'Amateur'], [25, 'Chasseur'], [45, 'Expert'], [70, 'Maître'], [90, 'Légende']];

/* Trophy art: sculpted hexagons, no base. Every bevel is a set of flat facets
 * shaded from one light (top-left), so the flat SVG keeps a carved relief.
 * Bronze = plain hexagon · Argent = ring + cut star · Or = + rivets ·
 * Platine = triple nested hexagons, prismatic, set with diamonds ·
 * Secret = the reliquary, an obsidian 12-point star holding a violet gem. */
let TRO_UID = 0;
const TRO_L = [-0.5523, -0.8336];
const TRO_PAL = {
  bronze: ['#4a220a', '#8a4a1f', '#d88a4a', '#ffd2a6', '#fff0e0'],
  silver: ['#3e4757', '#7d8898', '#c9d2de', '#ffffff', '#ffffff'],
  gold: ['#5e3a02', '#a86d0c', '#f2b92c', '#fff1b0', '#fffbe6'],
  platinum: ['#3f5f9c', '#76a6dc', '#a9dcff', '#f2fbff', '#ffffff'],
  secret: ['#05030a', '#140e22', '#2d2248', '#6b58a8', '#b9a6ff'],
};
const TRO_SHEEN = ['#76a6dc', '#ffffff', '#a9dcff', '#c9b8ff', '#ffd3f2'];
const TRO_GEM = ['#ffffff', '#a9dcff', '#c9b8ff', '#ffd3f2', '#e8f6ff'];
const troF = (v) => +v.toFixed(2);
const troRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const troMix = (a, b, t) => { const A = troRgb(a), B = troRgb(b); t = Math.max(0, Math.min(1, t)); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const troShade = (pal, t) => (t < 0.5 ? troMix(pal[1], pal[2], t * 2) : troMix(pal[2], pal[3], (t - 0.5) * 2));
const troLight = (nx, ny) => 0.5 + 0.5 * (nx * TRO_L[0] + ny * TRO_L[1]);
const troPoly = (cx, cy, R, n, rot = 0) => Array.from({ length: n }, (_, i) => { const a = rot - Math.PI / 2 + (i * 2 * Math.PI) / n; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R]; });
const troPts = (P) => P.map((p) => `${troF(p[0])},${troF(p[1])}`).join(' ');
const troPath = (P) => 'M' + P.map((p) => `${troF(p[0])} ${troF(p[1])}`).join('L') + 'Z';
const TRO_PM = (i, t) => troMix(TRO_SHEEN[(i + 2) % 5], t > 0.5 ? '#ffffff' : '#5f86c4', Math.abs(t - 0.5) * 1.3);
const TRO_LIL = (i, t) => troMix('#c9b8ff', t > 0.5 ? '#ffffff' : '#6a58c0', Math.abs(t - 0.5) * 1.4);
const TRO_OBS = (i, t) => troMix('#2d2248', t > 0.5 ? '#8f7fd0' : '#05030a', Math.abs(t - 0.5) * 1.5);
const TRO_FRAME = (i, t) => troMix('#8f84b8', t > 0.5 ? '#f2eeff' : '#2d2248', Math.abs(t - 0.5) * 1.6);

function troDefs(u, pal, sheen) {
  const face = sheen || [pal[3], pal[2], pal[1]];
  return `<defs><linearGradient id="${u}f" x1="0" y1="0" x2="1" y2="1">${face.map((c, i) => `<stop offset="${troF(i / (face.length - 1))}" stop-color="${c}"/>`).join('')}</linearGradient>
    <linearGradient id="${u}k" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${pal[1]}"/><stop offset="1" stop-color="${pal[0]}"/></linearGradient>
    <radialGradient id="${u}r" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="${pal[4]}"/><stop offset=".45" stop-color="${pal[2]}"/><stop offset="1" stop-color="${pal[0]}"/></radialGradient>
    <linearGradient id="${u}s" x1="0" y1="0" x2="1" y2="1"><stop offset=".38" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset=".62" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <filter id="${u}g" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter></defs>`;
}

/** Bevelled polygon: facets between the outer radius and R-b, flat face inside; sunken flips the light. */
function troBevel(cx, cy, R, b, n, rot, pal, u, { sunken = false, face = true, tint } = {}) {
  const k = b / Math.cos(Math.PI / n);
  const P = troPoly(cx, cy, R, n, rot), Q = troPoly(cx, cy, R - k, n, rot);
  let s = '';
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const mx = (P[i][0] + P[j][0]) / 2 - cx, my = (P[i][1] + P[j][1]) / 2 - cy, m = Math.hypot(mx, my);
    let t = troLight(mx / m, my / m); if (sunken) t = 1 - t;
    const c = tint ? tint(i, t) : troShade(pal, t);
    s += `<polygon points="${troPts([P[i], P[j], Q[j], Q[i]])}" fill="${c}" stroke="${c}" stroke-width=".35" stroke-linejoin="round"/>`;
  }
  if (face) s += `<polygon points="${troPts(Q)}" fill="url(#${u}f)"/>`;
  return { svg: s, inner: Q };
}

/** Hexagonal ring: outer bevel, face band, sunken inner bevel and a dark cavity. */
function troRing(cx, cy, R, r, b, rot, pal, u, { tint, cavity } = {}) {
  let s = troBevel(cx, cy, R, b, 6, rot, pal, u, { face: false, tint }).svg;
  s += `<path d="${troPath(troPoly(cx, cy, R - b / Math.cos(Math.PI / 6), 6, rot))}${troPath(troPoly(cx, cy, r, 6, rot))}" fill="url(#${u}f)" fill-rule="evenodd"/>`;
  const h = troBevel(cx, cy, r, b * 0.8, 6, rot, pal, u, { sunken: true, face: false, tint });
  return s + h.svg + (cavity === 'none' ? '' : `<polygon points="${troPts(h.inner)}" fill="${cavity || `url(#${u}k)`}"/>`);
}

/** Cut star: every point split into a lit and a shaded half. */
function troStar(cx, cy, R, r, n, rot, color) {
  const V = Array.from({ length: n * 2 }, (_, i) => { const a = rot - Math.PI / 2 + (i * Math.PI) / n; const rr = i % 2 ? r : R; return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]; });
  let s = '';
  for (let i = 0; i < n * 2; i++) {
    const A = V[i], B = V[(i + 1) % (n * 2)];
    const mx = (A[0] + B[0]) / 2 - cx, my = (A[1] + B[1]) / 2 - cy, m = Math.hypot(mx, my);
    const c = color(i, troLight(mx / m, my / m));
    s += `<polygon points="${troPts([[cx, cy], A, B])}" fill="${c}" stroke="${c}" stroke-width=".3" stroke-linejoin="round"/>`;
  }
  return s;
}

/** Brilliant-cut gem seen from the front. */
function troGem(cx, cy, R, cols, u, table = '#ffffff') {
  const O = troPoly(cx, cy, R, 8, Math.PI / 8), T = troPoly(cx, cy, R * 0.55, 8, 0);
  let s = `<circle cx="${cx}" cy="${cy}" r="${troF(R * 1.15)}" fill="#fff" opacity=".18" filter="url(#${u}g)"/>`;
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8, a = (i * Math.PI) / 4 - Math.PI / 2 + Math.PI / 8, t = troLight(Math.cos(a), Math.sin(a));
    s += `<polygon points="${troPts([O[i], O[j], T[j]])}" fill="${cols[i % cols.length]}" opacity="${troF(0.55 + 0.45 * t)}"/>`;
    s += `<polygon points="${troPts([O[i], T[j], T[i]])}" fill="${cols[(i + 3) % cols.length]}" opacity="${troF(0.5 + 0.5 * (1 - t))}"/>`;
  }
  return s + `<polygon points="${troPts(T)}" fill="${table}" opacity=".88"/><polygon points="${troPts(O)}" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width=".7"/><polygon points="${troPts(T)}" fill="none" stroke="${cols[1]}" stroke-opacity=".7" stroke-width=".5"/>`;
}
const troDia = (x, y, r, c, st = '#76a6dc') => `<path d="M${troF(x)} ${troF(y - r)}L${troF(x + r)} ${troF(y)}L${troF(x)} ${troF(y + r)}L${troF(x - r)} ${troF(y)}Z" fill="${c}" stroke="${st}" stroke-width=".5"/><path d="M${troF(x)} ${troF(y - r)}L${troF(x + r)} ${troF(y)}L${troF(x)} ${troF(y)}Z" fill="#fff" opacity=".6"/>`;
/** Four-point glint; it twinkles when the trophy is won. */
const troGlint = (x, y, s, live, d = 0) => `<g transform="translate(${x} ${y}) scale(${troF(s / 7)})"><path d="M0-7 1.1-1.1 7 0 1.1 1.1 0 7-1.1 1.1-7 0-1.1-1.1Z" fill="#fff" ${live ? `class="tr-spark" style="animation-delay:${d}s"` : ''}/></g>`;
const troQ = (y = 69) => `<text x="60" y="${y}" class="tr-q">?</text>`;

function trophySvg(rarity, icon, locked = false, hidden = false) {
  if (rarity === 'secret') return secretTrophySvg(icon, locked, hidden);
  const rr = TRO_PAL[rarity] ? rarity : 'bronze';
  const live = !locked;
  const u = `tr${++TRO_UID}`;
  const p = TRO_PAL[rr];
  let s = '';
  if (rr === 'bronze') {
    const o = troBevel(60, 60, 46, 6, 6, 0, p, u);
    s += o.svg + troBevel(60, 60, 25, 4, 6, 0, p, u, { sunken: true }).svg + `<path d="${troPath(o.inner)}" fill="url(#${u}s)"/>`;
  } else if (rr === 'silver' || rr === 'gold') {
    s += troRing(60, 60, 46, 31, 6, 0, p, u) + troStar(60, 60, 25, 10.5, 5, 0, (i, t) => troShade(p, t * 0.9 + 0.08));
    if (rr === 'gold') s += troPoly(60, 60, 39, 6, 0).map(([x, y]) => `<circle cx="${troF(x)}" cy="${troF(y)}" r="2.6" fill="url(#${u}r)"/>`).join('') + troGlint(84, 27, 6, live);
  } else {
    s += `<circle cx="60" cy="60" r="52" fill="#a9dcff" opacity=".12" filter="url(#${u}g)"/>`;
    s += troRing(60, 60, 48, 38, 4.5, Math.PI / 6, p, u, { tint: TRO_LIL, cavity: 'none' }) + troRing(60, 60, 48, 38, 4.5, 0, p, u, { tint: TRO_PM, cavity: '#18223f' });
    s += `<polygon points="${troPts(troPoly(60, 60, 35, 6, Math.PI / 6))}" fill="#22325c"/>`;
    s += troRing(60, 60, 32, 23, 3.5, Math.PI / 6, p, u, { tint: TRO_LIL, cavity: '#18223f' }) + troGem(60, 60, 15, TRO_GEM, u);
    s += troPoly(60, 60, 44.5, 6, 0).map(([x, y]) => troDia(x, y, 3.4, '#ffffff')).join('') + troPoly(60, 60, 44.5, 6, Math.PI / 6).map(([x, y]) => troDia(x, y, 3, '#ffd3f2')).join('');
    s += troPoly(60, 60, 29, 6, Math.PI / 6).map(([x, y]) => `<circle cx="${troF(x)}" cy="${troF(y)}" r="1.6" fill="#fff"/>`).join('');
    s += troGlint(52, 52, 7, live) + troGlint(100, 22, 4, live, 1.2);
  }
  return `<svg class="trophy hx ${rr} ${locked ? 'locked' : ''}" viewBox="0 0 120 120" aria-hidden="true">${troDefs(u, p, rr === 'platinum' ? TRO_SHEEN : null)}${s}</svg>`;
}

/** Every secret trophy shares the reliquary: the dark twin of the platinum.
 *  While still hidden, its gem is clouded and shows a question mark. */
const troArt = (it) => (it.secret || it.kind === 'secret' ? 'secret' : it.rarity || rarityOfRank(it.tier));
function secretTrophySvg(icon, locked = false, hidden = false) {
  const u = `tr${++TRO_UID}`;
  const live = !locked;
  const p = TRO_PAL.secret;
  let s = `<circle cx="60" cy="60" r="52" fill="#7c4dff" opacity=".28" filter="url(#${u}g)"/>`;
  s += troStar(60, 60, 54, 41, 12, 0, (i, t) => troMix(['#2d2248', '#3a2d5c', '#241a3c'][Math.floor(i / 2) % 3], t > 0.5 ? '#ffffff' : '#05030a', Math.abs(t - 0.5) * 1.2));
  s += troPoly(60, 60, 50, 12, 0).filter((_, i) => i % 2 === 0).map(([x, y]) => troDia(x, y, 2.4, '#b79cff', '#3a1d8f')).join('');
  s += troRing(60, 60, 41, 30, 4.5, 0, p, u, { tint: TRO_FRAME, cavity: '#0c0818' });
  s += `<circle cx="60" cy="60" r="25" fill="none" stroke="#cbb8ff" stroke-width=".8" stroke-dasharray="1.5 2" opacity=".8"/>`;
  s += hidden ? troGem(60, 60, 20, ['#3a2d5c', '#2d2248', '#5b49a0', '#241a3c', '#4a3a86'], u, '#2d2248') + troQ(68) : troGem(60, 60, 20, ['#e6dcff', '#8f6bff', '#5b2fc4', '#b79cff', '#3a1d8f'], u);
  if (!hidden) s += troGlint(52, 52, 7, live);
  return `<svg class="trophy hx secret ${locked ? 'locked' : ''}" viewBox="0 0 120 120" aria-hidden="true">${troDefs(u, p)}${s}</svg>`;
}

/** One line of the trophy list (PlayStation-style): cup, name and goal, date or progress, points. */
function trophyCard(it) {
  const got = it.tier >= 1;
  const t = it.tiers[0];
  const pct = got ? 100 : Math.max(0, Math.min(100, (it.value / Math.max(1, t.goal)) * 100));
  const near = !got && !it.hidden && pct >= 60;
  return `<div class="tro-row ${it.rarity} ${it.secret ? 'secret' : ''} ${got ? 'got' : 'locked'} ${it.hidden ? 'hidden' : ''} ${near ? 'near' : ''}" title="${esc(t.desc)}">
    <div class="tro-row-art">${trophySvg(troArt(it), it.icon, !got, it.hidden)}</div>
    <div class="tro-row-main">
      <b class="tro-row-name">${esc(it.name)}</b>
      <span class="tro-row-desc">${esc(t.desc)}</span>
      ${!got && !it.hidden ? `<div class="tro-prog"><div class="a-bar"><i class="${it.rarity}" style="width:${pct.toFixed(1)}%"></i></div><span>${fmtAch(it.value, it.unit)} / ${fmtAch(t.goal, it.unit)}</span></div>` : ''}
    </div>
    <div class="tro-row-side">
      ${got ? `<span class="tro-row-when">Obtenu le ${fmtDayNum(t.at, true)}</span>`
        : it.hidden ? '<span class="tro-row-when">Indice : explore Linkgeek…</span>'
          : near ? '<span class="tro-row-when hot">Presque !</span>' : `<span class="tro-row-when">${Math.floor(pct)} %</span>`}
      <span class="tro-row-pts">+${t.points} pts</span>
    </div>
    <div class="tro-row-type" title="${esc(RARITY[it.rarity].name)}">${got ? trophySvg(it.secret ? 'secret' : it.rarity, 'trophy') : `<span class="tro-row-lock">${CROWN_LOCK}</span>`}<small>${it.secret ? 'Secret' : esc(RARITY[it.rarity].name)}</small></div>
  </div>`;
}

function nearCard(it) {
  const t = it.tiers[0];
  const pct = Math.max(0, Math.min(100, (it.value / Math.max(1, t.goal)) * 100));
  return `<div class="tro-near ${it.rarity}">
    <div class="tro-near-art">${trophySvg(it.rarity, it.icon)}</div>
    <div class="tro-near-body">
      <small>${esc(RARITY[it.rarity].name)} · +${t.points} pts</small>
      <b>${esc(it.name)}</b>
      <span>${esc(t.desc)}</span>
      <div class="tro-prog"><div class="a-bar"><i class="${it.rarity}" style="width:${pct.toFixed(1)}%"></i></div><span>${Math.floor(pct)} %</span></div>
      <em>Plus que ${fmtAch(Math.max(0, t.goal - it.value), it.unit)} !</em>
    </div>
  </div>`;
}


const achSwitch = () => `<div class="ach-switch">
  <h1>Succès</h1>
</div>`;

function viewAchievements() {
  const a = state.ach;
  const head = (sub) => `<div class="page-head"><div>${achSwitch('trophies')}<div class="sub">${sub}</div></div></div>`;
  if (!a) return `<div class="page">${head('Chargement…')}</div>`;
  const items = a.items;
  const f = ['all', 'got', 'todo'].includes(state.achFilter) ? state.achFilter : 'all';
  const shown = (it) => f === 'all' || (f === 'got' ? it.tier >= 1 : it.tier < 1);
  const pct = a.points >= a.maxPoints ? 100 : Math.min(99, Math.round((a.points / a.maxPoints) * 100)); // 100 % only when everything is done
  const rankIdx = COLLECTOR_RANKS.reduce((r, [min], i) => (pct >= min ? i : r), 0);
  const nextRank = COLLECTOR_RANKS[rankIdx + 1];
  const ptsToNext = nextRank ? Math.max(0, Math.ceil((nextRank[0] / 100) * a.maxPoints) - a.points) : 0;
  const rankHi = nextRank ? Math.ceil((nextRank[0] / 100) * a.maxPoints) : a.maxPoints;
  const pctOfIt = (it) => (it.value / Math.max(1, it.tiers[0].goal)) * 100;
  const near = items.filter((it) => it.tier < 1 && !it.hidden && it.kind !== 'ultimate').sort((x, y) => pctOfIt(y) - pctOfIt(x)).slice(0, 3);
  const latest = items.filter((it) => it.tier >= 1 && it.tiers[0].at).sort((x, y) => y.tiers[0].at - x.tiers[0].at).slice(0, 6);
  return `<div class="page">
    ${head(`${a.unlocked} / ${a.total} trophées · plus la rareté est haute, plus le défi est difficile`)}
    <div class="rkf">
      <div class="rkf-top">
        <div class="rkf-rank">${trophySvg(['bronze', 'bronze', 'silver', 'gold', 'gold', 'platinum'][rankIdx] || 'bronze', 'trophy')}<b>${esc(COLLECTOR_RANKS[rankIdx][1])}</b></div>
        <div class="rkf-ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="54"/>${pct > 0 ? `<circle class="fg" cx="60" cy="60" r="54" stroke-dasharray="${((pct / 100) * 339.29).toFixed(1)} 339.3"/>` : ''}</svg><b>${pct} %</b></div>
        <div class="rkf-tot"><b>${a.unlocked}</b><span><span>trophées</span><span>sur ${a.total}</span></span></div>
      </div>
      <p class="rkf-line"><span>${nextRank ? `Encore ${ptsToNext.toLocaleString('fr-FR')} pts pour devenir ${esc(nextRank[1])}` : 'Tu as atteint le rang le plus haut'}</span><i>·</i><em><b>${a.points.toLocaleString('fr-FR')}</b><i>/</i>${rankHi.toLocaleString('fr-FR')} pts</em></p>
      <div class="rkf-row">${['bronze', 'silver', 'gold', 'platinum', 'secret'].map((r) => {
        // one column per rarity; secret trophies get their own column, like their own section below
        const its = items.filter((it) => (r === 'secret' ? it.secret : !it.secret && it.rarity === r));
        if (!its.length) return '';
        const got = its.filter((it) => it.tier >= 1).length;
        return `<div class="${got ? '' : 'off'}">${trophySvg(r, r === 'secret' ? 'secret' : 'trophy', !got)}<b>${got}</b><span><span>${r === 'secret' ? 'Secret' : esc(RARITY[r].name)}</span><i>·</i><span>sur ${its.length}</span></span></div>`;
      }).join('')}</div>
    </div>
    ${near.length ? `<section class="section">
      <div class="section-head"><div><h2>🔥 Presque débloqués</h2><div class="sub">Tes trophées les plus proches : fonce !</div></div></div>
      <div class="ach2-nears">${near.map(nearCard).join('')}</div>
    </section>` : ''}
    ${latest.length ? `<section class="section">
      <div class="section-head"><div><h2>Derniers débloqués</h2></div></div>
      <div class="ach2-latest">${latest.map((it) => `<div class="ach2-lt"><div class="tro-mini">${trophySvg(troArt(it), it.icon)}</div><div><b>${esc(it.name)}</b><span>${esc(RARITY[it.rarity].name)} · ${esc(fmtAgo(it.tiers[0].at))}</span></div></div>`).join('')}</div>
    </section>` : ''}
    <div class="a-filters tro-filters">${[['all', 'Tous', items.length], ['got', 'Débloqués', a.unlocked], ['todo', 'À débloquer', a.total - a.unlocked]].map(([k, l, c]) => `<button class="${f === k ? 'active' : ''}" data-ach-filter="${k}">${l}<span class="n">${c}</span></button>`).join('')}</div>
    ${['platinum', 'secret', 'gold', 'silver', 'bronze'].map((r) => {
      // secret trophies get their own section, between Platine and Or
      const inSec = (it) => (r === 'secret' ? it.secret : !it.secret && it.rarity === r);
      const all = items.filter(inSec);
      const list = all.filter(shown).sort((x, y) => (y.tier - x.tier) || (pctOfIt(y) - pctOfIt(x)));
      if (!list.length) return '';
      const title = r === 'secret' ? 'Trophées secrets' : RARITY[r].name;
      const sub = r === 'secret' ? 'Ils se révèlent quand tu les débloques' : `${RARITY[r].sub} · ${RARITY[r].pts} pts chacun`;
      return `<section class="section tro-sec ${r}">
        <div class="tro-head ${r}"><div class="tro-head-ic">${trophySvg(r, r === 'secret' ? 'secret' : 'trophy')}</div><div><h2>${esc(title)}</h2><span>${esc(sub)}</span></div><i>${all.filter((it) => it.tier >= 1).length} / ${all.length}</i></div>
        <div class="tro-list">${list.map(trophyCard).join('')}</div>
      </section>`;
    }).join('')}
    ${a.playedWith.length ? `<section class="section"><div class="section-head"><h2>Tes coéquipiers</h2></div>
      <div class="a-mates">${a.playedWith.map((m) => `<div class="a-mate panel">${friendAvatar({ name: m.name, state: 'offline' })}<div class="f-info"><b>${esc(m.name)}</b><span class="f-status">${esc(m.game)} · ${esc(fmtAgo(m.at))}</span></div></div>`).join('')}</div></section>` : ''}
  </div>`;
}

async function loadAchievements() {
  try {
    state.ach = await api.getAchievements();
    if (state.view === 'achievements' || state.view === 'home') renderSoon(); else renderSidebar();
  } catch (e) { console.error(e); }
}

function achToast(list) {
  for (const u of list.slice(-3)) {
    const t = document.createElement('div');
    const rar = u.rarity || TIER_CLS[u.tier] || 'bronze';
    t.className = `toast ach ${rar}${u.secret ? ' secret' : ''}`;
    const label = u.kind === 'ultimate' ? 'TROPHÉE PLATINE DÉBLOQUÉ !' : u.secret ? 'Trophée secret découvert !' : `Trophée ${esc(u.tierName)} débloqué`;
    t.innerHTML = `<span class="toast-trophy">${trophySvg(u.secret ? 'secret' : rar, u.icon || 'trophy')}</span><div><small>${label}</small><b>${esc(u.name)}</b><span>${esc(u.desc)}</span></div>`;
    t.addEventListener('click', () => go('achievements'));
    $('#toasts').appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .4s'; }, 5600);
    setTimeout(() => t.remove(), 6100);
  }
  if (list.length > 3) toast(`+ ${list.length - 3} autres succès débloqués`);
  loadAchievements();
}

/* ---------------- Settings ---------------- */
const SETTINGS_TABS = [
  ['appearance', 'Apparence', '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor"/></svg>'],
  ['account', 'Compte', '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>'],
  ['general', 'Général', '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="8" cy="18" r="2" fill="currentColor"/></svg>'],
  ['notifications', 'Notifications', '<svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>'],
  ['privacy', 'Confidentialité', '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'],
  ['library', 'Bibliothèque', '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="4" height="16" rx="1"/><rect x="9" y="4" width="4" height="16" rx="1"/><path d="m15.5 5.2 3.9-1 3 15.5-3.9 1z"/></svg>'],
  ['about', 'À propos', '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/></svg>'],
];

const THEMES = [
  { id: 'classic', name: 'Glass', desc: 'Blocs en verre sur un fond de couleurs', c: { bg: 'radial-gradient(120% 90% at 0% 0%, rgba(10,132,255,.6), transparent 60%), radial-gradient(110% 100% at 100% 30%, rgba(126,72,255,.5), transparent 60%), radial-gradient(120% 90% at 45% 110%, rgba(0,200,255,.4), transparent 60%), #05060b', side: 'rgba(255,255,255,.14)', card: 'rgba(255,255,255,.14)', text: '#ffffff', muted: 'rgba(255,255,255,.5)', accent: 'linear-gradient(135deg,#0a84ff,#0a84ff)', glow: 'none' } },
  { id: 'dark', name: 'Sombre', desc: 'Blocs pleins sur fond noir, idéal le soir', c: { bg: '#0a0b0e', side: '#1c1e23', card: '#1c1e23', text: '#ffffff', muted: 'rgba(255,255,255,.45)', accent: 'linear-gradient(135deg,#0a84ff,#0a84ff)', glow: 'none' } },
  { id: 'light', name: 'Clair', desc: 'Blocs blancs nets, pour la journée', c: { bg: '#eceef2', side: '#ffffff', card: '#ffffff', text: '#10131c', muted: '#8c93a3', accent: 'linear-gradient(135deg,#007aff,#007aff)', glow: 'none' } },
];

const GOOGLE_G = '<svg class="g-logo" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

function themePreview(t) {
  const c = t.c;
  return `<div class="tp ${t.rarity ? `tp-${t.rarity} tp-fx-${esc(t.id)}` : ''}" style="background:${c.bg}">
    <div class="tp-glow" style="background:${c.glow}"></div>
    ${t.rarity === 'epic' || t.rarity === 'legendary' ? '<div class="tp-fx"></div>' : ''}
    <div class="tp-side" style="background:${c.side}">
      <i style="background:${c.accent}"></i><i style="background:${c.muted};opacity:.5"></i><i style="background:${c.muted};opacity:.5"></i>
    </div>
    <div class="tp-main">
      <div class="tp-hero" style="background:${c.card}"><span style="background:${c.accent}"></span></div>
      <div class="tp-row">${`<div style="background:${c.card}"></div>`.repeat(4)}</div>
      <div class="tp-line" style="background:${c.text};opacity:.8"></div>
      <div class="tp-line short" style="background:${c.muted}"></div>
    </div>
  </div>`;
}

function toggle(id, on, label, desc) {
  return `<div class="set-row">
    <div><b>${esc(label)}</b><span>${esc(desc)}</span></div>
    <button class="switch ${on ? 'on' : ''}" data-setting="${id}" role="switch" aria-checked="${on}"><i></i></button>
  </div>`;
}

function firebaseDetails(s) {
  const f = s.firebase || {};
  return `<details class="dev" ${f.configured ? '' : 'open'}>
    <summary>Mode en ligne (amis) ${f.configured ? `<span class="ok">✓ activé${f.projectId ? ' · ' + esc(f.projectId) : ''}${f.source === 'file' ? ' (fichier partagé)' : ''}</span>` : '<span class="todo">à configurer</span>'}</summary>
    <p class="set-desc" style="margin:4px 0 12px">Les amis et les statuts passent par un serveur Firebase gratuit. Tous tes amis doivent utiliser <b>le même</b> projet : l'installeur que tu partages l'inclut automatiquement.</p>
    <ol class="steps">
      <li>Va sur la <a href="https://console.firebase.google.com/" target="_blank">console Firebase</a> → <b>Ajouter un projet</b> et choisis <b>ton projet Google Cloud existant</b> (celui de l'ID client ci-dessus).</li>
      <li><b>Authentication</b> → Commencer → active le fournisseur <b>Google</b>.</li>
      <li><b>Realtime Database</b> → Créer une base de données → onglet <b>Règles</b> : remplace tout par les règles de Linkgeek <button class="link inline" data-acc="fb-rules">📋 Copier les règles</button>, puis <b>Publier</b>.</li>
      <li>Paramètres du projet → <b>Ajouter une app Web</b> (&lt;/&gt;) → copie le bloc <span class="mono">firebaseConfig</span> et colle-le ici :</li>
    </ol>
    <textarea id="fb-config" class="fb-config" spellcheck="false" placeholder="const firebaseConfig = {&#10;  apiKey: &quot;AIza…&quot;,&#10;  databaseURL: &quot;https://my-project-default-rtdb.europe-west1.firebasedatabase.app&quot;,&#10;  projectId: &quot;my-project&quot;, …&#10;};"></textarea>
    <div class="set-actions"><button class="ghost primary-soft" data-acc="fb-save">Enregistrer</button>${f.source === 'settings' ? '<button class="ghost danger" data-acc="fb-clear">Effacer</button>' : ''}</div>
    <p class="set-note">Pour que tes amis puissent se connecter, publie aussi ton écran de consentement OAuth (Google Cloud → Écran de consentement → <b>Publier l'application</b>). Les autorisations utilisées (nom, e-mail, photo) ne demandent pas de validation par Google.</p>
  </details>`;
}

/** Normal players with the config bundled in the installer only see a status line, no setup fields. */
function onlineConfigHidden(s) {
  return !(s.admin && s.admin.isAdmin) && (s.google.source === 'file' || (s.firebase && s.firebase.source === 'file'));
}
function onlineStatusLine(s) {
  const ok = s.google.configured && s.firebase && s.firebase.configured;
  return `<div class="set-list online-status"><div class="set-row"><div><b>Mode en ligne</b><span>${ok ? 'Connecté au serveur Linkgeek' : 'Non disponible pour le moment. Réinstalle Linkgeek ou préviens la personne qui te l\'a envoyé.'}</span></div>
    <span class="chip ${ok ? 'live' : 'warn'}">${ok ? '✓ Disponible' : 'Non disponible'}</span></div></div>`;
}
/** Admin: the whole setup stays available, folded under "Options avancées". */
function advancedBlock(inner) {
  return `<details class="dev adv"><summary>Options avancées <span class="todo">admin</span></summary><div class="adv-body">${inner}</div></details>`;
}

/** App icons (Paramètres → Apparence); files in assets/app-icons, same list as APP_ICONS in main.js. */
const APP_ICON_LIST = [
  { id: 'noir', name: 'Défaut noir' }, { id: 'blanc', name: 'Défaut blanc' },
  { id: 'eclipse', name: 'Éclipse' }, { id: 'galaxie', name: 'Galaxie' }, { id: 'pyramides', name: 'Pyramides' }, { id: 'givre', name: 'Givre' },
  { id: 'sable', name: 'Sable' }, { id: 'marbre', name: 'Marbre blanc' }, { id: 'obsidienne', name: 'Obsidienne' },
  { id: 'acier', name: 'Acier brossé' }, { id: 'kintsugi', name: 'Kintsugi' }, { id: 'montagnes', name: 'Montagnes' },
].map((x) => ({ ...x, src: `../assets/app-icons/${x.id}.png` }));
const appIconSrc = () => (APP_ICON_LIST.find((x) => x.id === (state.settings && state.settings.appIcon)) || APP_ICON_LIST[0]).src;
/** The logo at the top left (and on the other app-logo spots) follows the chosen icon. */
function applyBrandIcon() {
  const img = document.querySelector('.titlebar .brand img');
  if (img) img.src = appIconSrc();
}

function settingsSection(s) {
  const tab = state.settingsTab;
  if (tab === 'appearance') {
    const curIcon = s.appIcon || APP_ICON_LIST[0].id;
    return `<h2>Position du menu</h2><p class="set-desc">À gauche avec les noms, ou en bas de la fenêtre avec seulement les icônes, comme la barre des tâches de Windows.</p>
      <div class="navpos">${[['left', 'À gauche'], ['bottom', 'En bas']].map(([k, l]) => `<button class="navpos-card ${(s.navPos || 'left') === k ? 'active' : ''}" data-setting="navPos" data-value="${k}"><span class="navpos-pic ${k}"><i></i></span><span class="navpos-dot"></span><b>${l}</b></button>`).join('')}</div>
      <h2 class="set-h2-next">Icône de l'application</h2><p class="set-desc">L'icône de Linkgeek dans la barre des tâches, la zone de notification et sur tes raccourcis.</p>
      <div class="appicons">${APP_ICON_LIST.map((x) => `<button class="appicon ${curIcon === x.id ? 'active' : ''}" data-app-icon="${x.id}"><img src="${x.src}" alt=""><span>${esc(x.name)}</span></button>`).join('')}</div>
      <h2 class="set-h2-next">Thème de l'application</h2><p class="set-desc">Choisis l'ambiance de Linkgeek. Le changement est immédiat.</p>
      <div class="themes">${[...THEMES, ...((state.shop && state.shop.themes) || []).filter((t) => t.owned)].map((t) => `
        <button class="theme-card ${s.theme === t.id ? 'active' : ''}" data-theme-pick="${t.id}">
          ${themePreview(t)}
          <div class="theme-meta"><span class="radio"></span><div><b>${esc(t.name)}</b><span>${esc(t.desc)}</span></div></div>
        </button>`).join('')}</div>
      ${state.shop && state.shop.themes.some((t) => !t.owned) ? `<div class="set-warn shop-hint">${COIN}<span>Encore ${state.shop.themes.filter((t) => !t.owned).length} thèmes à débloquer avec tes Geek Coins.</span><button class="link" data-nav="shop">Ouvrir la Boutique →</button></div>` : ''}`;
  }
  if (tab === 'account') {
    const a = s.account;
    if (a) {
      return `<h2>Mon compte</h2><p class="set-desc">Ton profil Linkgeek est relié à ton compte Google.</p>
        <div class="acc-card">
          ${a.picture ? `<img class="acc-pic" src="${esc(a.picture)}" alt="" referrerpolicy="no-referrer">` : `<div class="acc-pic">${esc(initials(a.name || a.email || '?'))}</div>`}
          <div class="acc-id"><b>${esc(a.name || 'Compte Google')}</b><span>${esc(a.email || '')}</span><small>${GOOGLE_G} Relié le ${new Date(a.linkedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</small></div>
          <span class="chip live">Connecté</span>
        </div>
        <div class="set-actions">
          <button class="ghost danger" data-acc="signout">Se déconnecter</button>
        </div>
        <p class="set-note">Linkgeek garde ton nom, ton e-mail et ta photo${s.online && s.online.signedIn ? ', ainsi qu\'une clé de session chiffrée pour le mode en ligne' : ''}. Aucun mot de passe n'est conservé.</p>
        ${s.online && s.online.signedIn ? linkedAccountsBlock() : ''}
        ${s.firebase && s.firebase.configured && !(s.online && s.online.signedIn) ? `<div class="set-warn">Le mode en ligne est activé mais ta session n'est pas ouverte. <button class="link" data-acc="signin">Se reconnecter avec Google</button> pour retrouver tes amis.</div>` : ''}
        ${s.online && s.online.signedIn ? `<div class="set-danger">
          <div><b>Supprimer mon compte en ligne</b><span>Efface du serveur ton profil, ton code ami, ton statut, tes amitiés, tes demandes d'ami et tes cadeaux en attente, puis ton compte Firebase. Ton temps de jeu et tes réglages restent sur ce PC.</span></div>
          <button class="ghost danger" data-acc="delete-online">${I.trash}Supprimer</button>
        </div>` : ''}
        <p class="set-note"><a href="https://github.com/unknownxsr/linkgeek/blob/main/CONFIDENTIALITE.md" target="_blank">Politique de confidentialité</a></p>
        ${onlineConfigHidden(s) ? onlineStatusLine(s) : s.admin && s.admin.isAdmin ? advancedBlock(firebaseDetails(s)) : firebaseDetails(s)}`;
    }
    const ready = s.google.configured;
    const hidden = onlineConfigHidden(s);
    return `<h2>Créer mon compte</h2><p class="set-desc">Crée ton compte Linkgeek en un clic avec Google : ton nom et ta photo sont repris automatiquement.</p>
      <div class="acc-hero">
        <div class="acc-hero-txt">
          <b>Ton profil, ton identité</b>
          <ul><li>Connexion sécurisée dans ton navigateur</li><li>Nom et photo de profil importés</li><li>Aucun mot de passe stocké par Linkgeek</li></ul>
        </div>
        ${state.signingIn
          ? `<div class="acc-wait"><span class="spinner"></span><div><b>Termine la connexion dans ton navigateur…</b><span>Choisis ton compte Google puis reviens ici.</span></div><button class="ghost" data-acc="cancel">Annuler</button></div>`
          : `<button class="btn-google" data-acc="signin" ${ready ? '' : 'disabled'}>${GOOGLE_G}Continuer avec Google</button>`}
      </div>
      ${hidden ? onlineStatusLine(s) : `${ready ? '' : '<p class="set-warn">Pour activer la connexion Google, Linkgeek a besoin d\'un identifiant client OAuth (gratuit). Suis les étapes ci-dessous, une seule fois.</p>'}
      <details class="dev" ${ready ? '' : 'open'}>
        <summary>Configuration Google ${ready ? `<span class="ok">✓ configurée${s.google.source === 'file' ? ' (fichier google-oauth.json)' : ''}</span>` : ''}</summary>
        <ol class="steps">
          <li>Ouvre la <a href="https://console.cloud.google.com/apis/credentials" target="_blank">console Google Cloud</a> et crée un projet (ex. « Linkgeek »).</li>
          <li>Dans <b>Écran de consentement OAuth</b>, choisis <b>Externe</b>, renseigne le nom de l'app et ajoute ton adresse Gmail dans <b>Utilisateurs test</b>.</li>
          <li>Dans <b>Identifiants</b> → <b>Créer des identifiants</b> → <b>ID client OAuth</b>, choisis le type <b>Application de bureau</b>.</li>
          <li>Télécharge le fichier JSON proposé, puis importe-le ici :</li>
        </ol>
        <div class="set-actions"><button class="ghost" data-acc="import">${I.folder}Importer le fichier JSON</button></div>
        <div class="or">ou colle les valeurs</div>
        <div class="fields">
          <label>ID client<input id="g-id" placeholder="xxxx.apps.googleusercontent.com" value="${esc(s.google.source === 'settings' ? s.google.clientId : '')}" spellcheck="false" autocomplete="off"></label>
          <label>Code secret du client<input id="g-secret" type="password" placeholder="${s.google.source === 'settings' ? '•••••••• (enregistré)' : 'GOCSPX-…'}" spellcheck="false" autocomplete="off"></label>
        </div>
        <div class="set-actions"><button class="ghost primary-soft" data-acc="save">Enregistrer</button>${s.google.source === 'settings' ? '<button class="ghost danger" data-acc="clear">Effacer</button>' : ''}</div>
      </details>
      ${firebaseDetails(s)}`}`;
  }
  if (tab === 'privacy') { commLoad(); return privacySection(); } // renderer/amis-ui.js
  if (tab === 'notifications') {
    const n = s.notifs || {};
    const row = ([k, icon, label, desc]) => `<div class="set-row"><div class="nt-row"><span class="nt-ic">${icon}</span><div><b>${esc(label)}</b><span>${esc(desc)}</span></div></div>
      <button class="switch ${n[k] !== false ? 'on' : ''}" data-setting="notif" data-type="${k}" role="switch" aria-checked="${n[k] !== false}"><i></i></button></div>`;
    return `<h2>Notifications</h2><p class="set-desc">Choisis ce qui te prévient. Quand Linkgeek n'est pas au premier plan, pendant une partie par exemple, elles s'affichent en haut à droite de l'écran, par-dessus le jeu.</p>
      <h3 class="set-h3">Progression</h3>
      <div class="set-list">${[
        ['trophy', '🏆', 'Trophée débloqué', 'Chaque trophée et titre débloqué, même en pleine partie.'],
        ['challenge', '✅', 'Défi réalisé', 'Un défi du jour, de la semaine ou unique est terminé.'],
        ['level', '⬆️', 'Niveau supérieur', 'Tu passes un niveau (et un nouveau badge de rang).'],
        ['moment', '🚩', 'Moment fort', 'Un cap d\'heures sur un jeu, un record de session ou de jours de suite.'],
        ['recap', '🎁', 'Récap du mois', 'Le 1er du mois, quand ton récap est prêt.'],
      ].map(row).join('')}</div>
      <h3 class="set-h3">Amis</h3>
      <div class="set-list">${[
        ['friendOnline', '🟢', 'Un ami est en ligne', 'Un de tes amis vient d\'ouvrir Linkgeek.'],
        ['friendGame', '🎮', 'Un ami lance un jeu', '« Mirko vient de lancer Rocket League ».'],
        ['friendLive', '🔴', 'Un ami lance un live', 'Un ami qui a lié son compte Twitch commence un live.'],
        ['invite', '📨', 'Invitation à jouer', 'Un ami t\'invite à le rejoindre sur un jeu.'],
        ['message', '💬', 'Messages', 'Un ami t\'envoie un message.'],
        ['duel', '⚔️', 'Duels de la semaine', 'Un ami te défie, accepte ton duel, ou un duel se termine.'],
      ].map(row).join('')}</div>
      <h3 class="set-h3">Boutique</h3>
      <div class="set-list">${[
        ['wheel', '🎡', 'La roue peut être tournée', 'Ton tour gratuit du jour est disponible.'],
      ].map(row).join('')}</div>
      <h3 class="set-h3">Linkgeek</h3>
      <div class="set-list">${[
        ['update', '⬇️', 'Mise à jour du launcher', 'Une nouvelle version de Linkgeek est prête à être installée.'],
      ].map(row).join('')}
        <div class="set-row"><div><b>Tester</b><span>Affiche un exemple en haut à droite de l'écran.</span></div><button class="ghost" data-setting="notiftest">Afficher un exemple</button></div>
      </div>
      <p class="set-note">Les notifications d'amis suivent le mode « Ne pas déranger » (interrupteur soleil / lune en haut, ou Paramètres → Général). Un jeu en plein écran exclusif cache tout ce qui s'affiche par-dessus : choisis le mode « fenêtré sans bordure » dans le jeu pour voir les notifications.</p>`;
  }
  if (tab === 'general') {
    return `<h2>Général</h2><p class="set-desc">Comportement de Linkgeek sur ton PC.</p>
      <div class="set-list">
        ${toggle('startup', s.startup, 'Lancer Linkgeek au démarrage de Windows', 'Démarre discrètement dans la zone de notification pour suivre ton temps de jeu en continu.')}
        ${toggle('closeToTray', s.closeToTray, 'Réduire dans la zone de notification à la fermeture', 'La croix cache la fenêtre au lieu de quitter. Désactivé : fermer quitte Linkgeek (le suivi s\'arrête).')}
        ${toggle('weeklyBoard', s.weeklyBoard, 'Apparaître dans le classement général', 'Ton pseudo, ta photo, ton niveau et tes heures de jeu de la semaine sont visibles par tous les joueurs de Linkgeek sur l\'accueil.')}
        ${toggle('gameMode', s.gameMode, 'Mode « en jeu »', 'Quand un jeu tourne, Linkgeek se réduit et met ses animations en pause pour laisser la mémoire et le processeur au jeu.')}
        <div class="set-row"><div><b>Ne pas déranger</b><span>Coupe les notifications d'amis. « Parties classées » : seulement pendant les jeux que tu as marqués comme tels (page du jeu → « Partie classée »)${(s.dndGames || []).length ? ` · ${s.dndGames.length} jeu${s.dndGames.length > 1 ? 'x' : ''} marqué${s.dndGames.length > 1 ? 's' : ''}` : ''}.</span></div>
          <div class="segmented sm">${[['off', 'Jamais'], ['competitive', 'Parties classées'], ['playing', 'En jeu'], ['always', 'Toujours']].map(([k, l]) => `<button class="${s.dnd === k ? 'active' : ''}" data-setting="dnd" data-value="${k}">${l}</button>`).join('')}</div></div>
        <div class="set-row"><div><b>Langue</b><span>Langue de l'interface de Linkgeek.</span></div>
          <div class="segmented sm lang-pick" translate="no">${[['fr', 'Français'], ['en', 'English'], ['es', 'Español'], ['de', 'Deutsch'], ['ru', 'Русский']].map(([k, l]) => `<button class="${s.language === k ? 'active' : ''}" data-setting="language" data-value="${k}">${l}</button>`).join('')}</div></div>
        <div class="set-row"><div><b>Revoir la présentation</b><span>Les 3 étapes affichées au premier lancement.</span></div><button class="ghost" data-onb="show">Revoir</button></div>
      </div>
      <h3 class="set-h3">Mode TV / manette</h3>
      <div class="set-list">
        <div class="set-row"><div><b>Mode TV</b><span>Une grande interface en plein écran qui se pilote à la manette (ou aux flèches + Entrée), idéale sur une télé. Échap ou B pour revenir.</span></div><button class="ghost" style="white-space:nowrap" data-tv-enter>📺 Passer en mode TV</button></div>
        ${toggle('tvPad', s.tvPad !== false, 'Ouvrir le mode TV avec la manette', 'Appuie sur ☰ (Menu) ou sur le bouton Xbox de ta manette quand Linkgeek est au premier plan.')}
        ${toggle('tvStart', !!s.tvStart, 'Ouvrir Linkgeek en mode TV', 'Linkgeek s\'ouvre directement en plein écran, comme une console. Quand tu quittes un jeu, il revient au premier plan.')}
      </div>
      <h3 class="set-h3">Discord</h3>
      <div class="set-list">
        ${toggle('discord', s.discord.enabled, 'Afficher mon jeu sur Discord', s.discord.clientId ? (s.discord.connected ? 'Connecté à Discord : ton profil affiche le jeu lancé via Linkgeek.' : 'En attente de Discord : ouvre l\'application Discord sur ce PC.') : 'Il faut d\'abord renseigner l\'ID de l\'application Discord ci-dessous.')}
        <div class="set-row col">
          <div><b>ID de l'application Discord</b><span>Crée une application nommée <b>Linkgeek</b> sur le <a href="https://discord.com/developers/applications" target="_blank">portail développeur Discord</a> (bouton « New Application »), puis copie son « Application ID ». Il est inclus dans l'installeur que tu partages.</span></div>
          <div class="f-add-row"><input id="discord-id" placeholder="123456789012345678" value="${esc(s.discord.clientId || '')}" spellcheck="false" autocomplete="off"><button class="ghost primary-soft" data-acc="discord-save">Enregistrer</button></div>
        </div>
      </div>`;
  }
  if (tab === 'library') {
    return `<h2>Bibliothèque</h2><p class="set-desc">Linkgeek détecte automatiquement Steam, Epic Games, Xbox / Game Pass, Microsoft Store, Battle.net, Ubisoft Connect, EA app et GOG.</p>
      <div class="set-list">
        <div class="set-row"><div><b>Rescanner les bibliothèques</b><span>${visibleGames().length} jeux détectés actuellement</span></div><button class="ghost" data-lib="rescan">Rescanner</button></div>
        <div class="set-row"><div><b>Ajouter un jeu manuellement</b><span>Pour un jeu installé hors des plateformes reconnues (.exe ou raccourci)</span></div><button class="ghost" data-add>Ajouter</button></div>
        <div class="set-row"><div><b>Jeux masqués</b><span>${s.hiddenCount ? `${s.hiddenCount} jeu${s.hiddenCount > 1 ? 'x' : ''} masqué${s.hiddenCount > 1 ? 's' : ''}` : 'Aucun jeu masqué'}</span></div><button class="ghost" data-lib="unhide" ${s.hiddenCount ? '' : 'disabled'}>Tout réafficher</button></div>
      </div>`;
  }
  if (tab === 'admin' && s.admin && s.admin.isAdmin) {
    if (state.adminFeedback === undefined && !state.adminFeedbackLoading) { state.adminFeedbackLoading = true; loadAdminFeedback().finally(() => { state.adminFeedbackLoading = false; }); }
    return adminSection(s) + adminReportsBlock() + adminFeedbackBlock(); // + signalements (renderer/amis-ui.js) + messages sent from Paramètres → À propos → Contact
  }
  if (tab === 'dashboard' && s.admin && s.admin.isAdmin) return dashboardSection(s);
  return `<h2>À propos</h2>
    <div class="about">
      <img src="${appIconSrc()}" alt="">
      <div><b>Linkgeek</b><span>Version ${esc(s.version)}</span></div>
    </div>
    <div id="update-box">${updatePanel()}</div>
    ${contactBlock(s)}
    <div class="set-list">
      <div class="set-row"><div><b>Données de l'application</b><span class="mono">${esc(s.dataPath)} · ${fmtSize(s.dataSize)}</span></div><button class="ghost" data-lib="data">${I.folder}Ouvrir</button></div>${dataRows()}
    </div>`;
}

/** Admin picker: one small preview card per Boutique item (theme sample or framed photo) instead of a drop-down list. */
function shopItemPicker() {
  const s = state.shop;
  if (!s) { loadShop(); return '<div class="adm-picker"><div class="adm-sel"><span>Chargement…</span></div></div>'; }
  const R = ['legendary', 'epic', 'rare', 'common'];
  const groups = [
    ...R.map((r) => [`Thèmes · ${rarName(r)}`, 'theme', s.themes.filter((t) => t.rarity === r)]),
    ...R.map((r) => [`Contours · ${rarName(r)}`, 'frame', s.frames.filter((f) => f.rarity === r)]),
  ].filter(([, , l]) => l.length);
  const card = (x, kind) => `<button type="button" class="adm-it ar-${esc(x.rarity)}" data-adm-pick="${esc(x.id)}" title="${esc(x.name)}">
      <span class="adm-it-art">${kind === 'frame' ? framePic(x.id, 'sm') : themeSwatch(x)}</span>
      <b>${esc(x.name)}</b>${x.owned ? '<i class="adm-own" title="Dans ta collection">✓</i>' : ''}
    </button>`;
  const filters = [['all', 'Tous'], ['theme', 'Thèmes'], ['frame', 'Contours']];
  return `<div class="adm-picker">
    <div class="adm-ph">
      <span class="adm-pl">Article de la Boutique</span>
      <div class="segmented sm">${filters.map(([k, l]) => `<button type="button" class="${k === 'all' ? 'active' : ''}" data-adm-filter="${k}">${l}</button>`).join('')}</div>
      <label class="adm-op">Action sur l'article<select id="adm-itemop"><option value="give">Donner</option><option value="remove">Retirer</option></select></label>
    </div>
    <div class="adm-pbody">${groups.map(([label, kind, list]) => `<div class="adm-group" data-kind="${kind}"><div class="adm-gh">${esc(label)}</div><div class="adm-gg">${list.map((x) => card(x, kind)).join('')}</div></div>`).join('')}</div>
    <div class="adm-sel" id="adm-sel"><span>Aucun article choisi</span></div>
    <input type="hidden" id="adm-item" value="">
  </div>`;
}

/** Clicks inside the admin picker: choose / un-choose an item, filter the groups. */
function admPickClick(t) {
  if (t.dataset.admFilter) {
    const f = t.dataset.admFilter;
    t.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === t));
    document.querySelectorAll('.adm-group').forEach((g) => {
      g.hidden = !(f === 'all' || g.dataset.kind === f);
    });
    return;
  }
  const id = t.dataset.admPick;
  const input = $('#adm-item');
  const next = input.value === id ? '' : id;
  input.value = next;
  document.querySelectorAll('.adm-it').forEach((b) => b.classList.toggle('sel', !!next && b.dataset.admPick === next));
  const it = next ? shopItem(next) : null;
  const kind = it && state.shop.frames.some((f) => f.id === it.id) ? 'Contour' : 'Thème';
  $('#adm-sel').innerHTML = it ? `<b>${esc(it.name)}</b> <span>${kind}</span>${it.owned ? ' <span class="adm-owned">✓ <span>Dans ta collection</span></span>' : ''}` : '<span>Aucun article choisi</span>';
}

function adminSection(s) {
  const lv = state.profile && state.profile.level;
  const friends = (state.friends.friends || []).slice().sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const online = s.admin.online;
  return `<h2>Administration</h2>
    <p class="set-desc">Cet onglet n'existe que sur ton compte. Les actions sur les autres joueurs et les rangs sont vérifiées par le serveur : personne d'autre ne peut les faire, même avec une copie modifiée de l'app.</p>
    <div class="adm-who">${adminTag(true)}<div><b>${esc(s.account.email)}</b><span>${online ? '<i class="f-dot online"></i> Connecté au mode en ligne' : '<i class="f-dot offline"></i> Mode en ligne déconnecté : seules les actions sur ton propre profil sont disponibles'}</span></div></div>

    <h3 class="set-h3">Mon profil</h3>
    <div class="set-list">
      <div class="set-row"><div><b>Niveau ${lv ? lv.level : 1} · ${esc(lv ? lv.rankName : '')}</b><span>${lv ? lv.xp.toLocaleString('fr-FR') : 0} XP au total</span></div>${lv ? levelBadge(lv.level, 'md') : ''}</div>
      <div class="set-row"><div><b>Ajouter ou retirer de l'XP</b><span>Montant en XP</span></div>
        <div class="adm-inline"><input id="adm-xp" type="number" min="1" step="50" value="500"><button class="ghost primary-soft" data-adm="xp-add">Ajouter</button><button class="ghost danger" data-adm="xp-remove">Retirer</button></div></div>
      <div class="set-row"><div><b>Fixer mon niveau</b><span>Remplace ton XP par le minimum de ce niveau</span></div>
        <div class="adm-inline"><input id="adm-level" type="number" min="1" max="100" value="${lv ? lv.level : 1}"><button class="ghost primary-soft" data-adm="level">Appliquer</button></div></div>
      <div class="set-row"><div><b>Renouveler mes défis du jour</b><span>Tire 3 nouveaux défis (ceux déjà terminés restent comptés)</span></div><button class="ghost" data-adm="reroll">Renouveler</button></div>
    </div>

    <h3 class="set-h3">Link Pass</h3>
    <div class="set-list">
      ${state.pass ? `<div class="set-row"><div><b>Saison ${state.pass.season} · palier ${state.pass.tier} / ${state.pass.tiers}</b><span>${state.pass.xp.toLocaleString('fr-FR')} XP de passe · ${state.pass.ready} récompense${state.pass.ready > 1 ? 's' : ''} à récupérer · ${state.pass.premium ? 'Link Pass débloqué' : 'ligne payante verrouillée'}</span></div><button class="ghost" data-pass-open>Voir le passe</button></div>` : (loadPass(), '')}
      <div class="set-row"><div><b>Link Pass (ligne payante)</b><span>Le donner ou le retirer pour cette saison, sans dépenser de LinkCoins</span></div>${state.pass && state.pass.premium ? '<button class="ghost danger" data-adm="pass-premium-off">Retirer le Link Pass</button>' : '<button class="ghost primary-soft" data-adm="pass-premium-on">Me donner le Link Pass</button>'}</div>
      <div class="set-row"><div><b>Fixer mon palier</b><span>Remplace ton XP de passe par le début de ce palier (0 à 100)</span></div>
        <div class="adm-inline"><input id="adm-pass-tier" type="number" min="0" max="100" value="${state.pass ? state.pass.tier : 0}"><button class="ghost primary-soft" data-adm="pass-tier">Appliquer</button></div></div>
      <div class="set-row"><div><b>Ajouter ou retirer de l'XP de passe</b><span>Seul le passe change : ni ton niveau ni tes Geek Coins</span></div>
        <div class="adm-inline"><input id="adm-pass-xp" type="number" min="1" step="50" value="250"><button class="ghost primary-soft" data-adm="pass-xp-add">Ajouter</button><button class="ghost danger" data-adm="pass-xp-remove">Retirer</button></div></div>
      <div class="set-row"><div><b>Simuler la fin de saison</b><span>Donne les récompenses atteintes mais pas récupérées, puis repart au palier 0</span></div><button class="ghost" data-adm="pass-end">Simuler</button></div>
      <div class="set-row"><div><b>Remettre la saison à zéro</b><span>Palier 0, sans rien donner (les récompenses déjà récupérées restent à toi)</span></div><button class="ghost danger" data-adm="pass-reset">Remettre à zéro</button></div>
    </div>

    <h3 class="set-h3">Donner une récompense</h3>
    <p class="set-note">XP, niveau, Geek Coins de la Boutique, LinkCoins (pour le Link Pass), succès ou trophées (secrets et ultime compris), articles de la Boutique (thèmes et contours, anciens compris), à toi ou à un joueur. Remplis seulement ce que tu veux donner.</p>
    <div class="adm-grant">
      <label>Destinataire<select id="adm-target">
        <option value="me">Moi (${esc((state.profile && state.profile.name) || 'mon profil')})</option>
        ${online ? friends.map((f) => `<option value="${esc(f.uid)}">${esc(f.name)} · niveau ${f.level || 1}</option>`).join('') : ''}
        ${online ? '<option value="code">Autre joueur (code ami)…</option>' : ''}
      </select></label>
      <label class="dim">Code ami<input id="adm-code" placeholder="ABCD-1234" maxlength="9" spellcheck="false" autocomplete="off"></label>
      <label>XP (négatif pour retirer)<input id="adm-gxp" type="number" step="50" placeholder="0"></label>
      <label>Ou fixer le niveau<input id="adm-glevel" type="number" min="1" max="100" placeholder="facultatif"></label>
      <label>Geek Coins (négatif pour retirer)<input id="adm-gcoins" type="number" step="100" placeholder="0"></label>
      <label>LinkCoins (négatif pour retirer)<input id="adm-glc" type="number" step="100" placeholder="0"></label>
      <label>Succès ou trophée<select id="adm-ach">${achOptions()}</select></label>
      <label>Palier<select id="adm-tier">${tierOptions('')}</select></label>
      ${shopItemPicker()}
      <label class="wide">Message (facultatif, pour un autre joueur)<input id="adm-note" maxlength="80" placeholder="Bravo pour le tournoi !"></label>
      <button class="btn-play sm" data-adm="grant">Donner</button>
    </div>
    <p class="set-note">${online ? 'Un autre joueur reçoit sa récompense dans les secondes qui suivent s\'il est en ligne, sinon à sa prochaine connexion.' : 'Connecte-toi au mode en ligne (onglet Compte) pour récompenser les autres joueurs.'} « Verrouiller » retire un succès et le bloque à ce palier.</p>

    <h3 class="set-h3">Rangs et badges</h3>
    <p class="set-note">Nom et niveau requis de chaque badge. ${online ? 'Appliqué à tous les joueurs.' : 'Appliqué sur ton PC ; envoyé à tous les joueurs à ta prochaine connexion en ligne.'}</p>
    <div class="adm-ranks">${RANKS.map((r, i) => `<div class="adm-rank">
      ${levelBadge(r.min, 'md', r)}
      <input data-rank-name="${i}" value="${esc(r.name)}" maxlength="20">
      <label>Niveau<input data-rank-min="${i}" type="number" min="1" max="100" value="${r.min}" ${i === 0 ? 'disabled' : ''}></label>
    </div>`).join('')}</div>
    <div class="set-actions"><button class="ghost primary-soft" data-adm="ranks-save">Enregistrer les rangs</button><button class="ghost" data-adm="ranks-reset">Rétablir les rangs d'origine</button></div>

    <h3 class="set-h3">Sécurité du serveur</h3>
    <div class="set-list"><div class="set-row"><div><b>Règles Firebase avec ton compte admin</b><span>À recopier dans Firebase → Realtime Database → Règles, puis Publier. Sans elles, le serveur refuse tes actions d'admin.</span></div><button class="ghost" data-acc="fb-rules">📋 Copier les règles</button></div></div>`;
}

/* ---- Admin: dashboard (global numbers, refreshed every 30 s while open) ---- */
const DASH_ICON = '<svg viewBox="0 0 24 24"><path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-4H4zM14 7h6V4h-6z"/></svg>';
const nf = (n) => Number(n || 0).toLocaleString('fr-FR');

async function loadDash() {
  if (state.dashLoading) return;
  state.dashLoading = true;
  try { state.dash = await api.adminStats(); state.dashError = null; } catch (e) { state.dashError = errMsg(e); }
  state.dashLoading = false;
  if (state.view === 'settings' && state.settingsTab === 'dashboard') render(true);
}
setInterval(() => {
  if (state.view === 'settings' && state.settingsTab === 'dashboard' && !document.hidden) loadDash();
}, 30000);

function dashSpark(hist) {
  if (!hist || hist.length < 2) return '<p class="set-note">La courbe se remplit au fil du temps quand Linkgeek est ouvert sur ton PC (un relevé toutes les 5 minutes).</p>';
  const W = 600, Hh = 90, t0 = hist[0].at, t1 = hist[hist.length - 1].at || t0 + 1;
  const max = Math.max(1, ...hist.map((h) => h.n));
  const pts = hist.map((h) => `${((h.at - t0) / Math.max(1, t1 - t0) * W).toFixed(1)},${(Hh - 6 - h.n / max * (Hh - 16)).toFixed(1)}`);
  return `<svg class="dash-spark" viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none">
    <polygon points="0,${Hh} ${pts.join(' ')} ${W},${Hh}" class="area"/><polyline points="${pts.join(' ')}" class="line"/></svg>
    <div class="dash-axis"><span>${new Date(t0).toLocaleTimeString(userLoc(), { hour: '2-digit', minute: '2-digit' })}</span><span>max ${max}</span><span>${new Date(t1).toLocaleTimeString(userLoc(), { hour: '2-digit', minute: '2-digit' })}</span></div>`;
}
function dashBars(list, empty, label = (x) => esc(x.name)) {
  if (!list || !list.length) return `<p class="set-note">${empty}</p>`;
  const max = Math.max(...list.map((x) => x.n));
  return `<div class="dash-bars">${list.map((x) => `<div class="dash-bar"><span class="l">${label(x)}</span><span class="b"><i style="width:${Math.max(4, x.n / max * 100)}%"></i></span><b>${nf(x.n)}</b></div>`).join('')}</div>`;
}

function dashboardSection(s) {
  const d = state.dash;
  if (!s.admin.online) return `<h2>Tableau de bord</h2><p class="set-warn">Connecte-toi au mode en ligne (onglet Compte) pour voir les chiffres de Linkgeek.</p>`;
  if (!d && !state.dashError) { loadDash(); return '<h2>Tableau de bord</h2><div class="skeleton" style="height:320px"></div>'; }
  if (!d) return `<h2>Tableau de bord</h2><p class="set-warn">${esc(state.dashError)}</p><div class="set-actions"><button class="ghost" data-adm="dash-refresh">Réessayer</button></div>`;
  const tile = (v, l, sub = '', cls = '') => `<div class="dash-tile ${cls}"><b>${v}</b><span>${l}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const titleName = (x) => { const t = ((state.shop && state.shop.titles) || []).find((y) => y.key === x.name); return esc(t ? t.name : x.name); };
  return `<div class="dash-head"><div><h2>Tableau de bord</h2><p class="set-desc">Chiffres globaux de Linkgeek, visibles seulement par toi. Mis à jour toutes les 30 secondes.</p></div>
      <button class="ghost" data-adm="dash-refresh" ${state.dashLoading ? 'disabled' : ''}>${state.dashLoading ? 'Actualisation…' : 'Actualiser'}</button></div>
    ${state.dashError ? `<p class="set-warn">${esc(state.dashError)}</p>` : ''}
    <div class="dash-tiles">
      ${tile(`<i class="f-dot online"></i>${nf(d.online.now)}`, 'En ligne maintenant', `${nf(d.online.active)} actifs · ${nf(d.online.away)} absents`, 'live')}
      ${tile(nf(d.online.inGame), 'En jeu', 'lancé via Linkgeek')}
      ${tile(nf(d.online.peakToday), 'Pic du jour', 'relevé sur ce PC')}
      ${tile(nf(d.players.members), 'Joueurs inscrits', `+${nf(d.players.new7)} cette semaine · +${nf(d.players.new30)} en 30 jours`)}
    </div>
    <h3 class="set-h3">En ligne ces dernières 24 h</h3>
    <div class="dash-card">${dashSpark(d.online.history)}</div>
    <h3 class="set-h3">Activité</h3>
    <div class="dash-tiles">
      ${tile(nf(d.activity.active24), 'Actifs sur 24 h')}
      ${tile(nf(d.activity.active7), 'Actifs sur 7 jours')}
      ${tile(nf(d.activity.active30), 'Actifs sur 30 jours')}
      ${tile(d.players.profiles ? Math.round(d.activity.active7 / d.players.profiles * 100) + ' %' : '—', 'Joueurs revenus cette semaine')}
    </div>
    <div class="dash-cols">
      <div><h3 class="set-h3">Joués en ce moment</h3>${dashBars(d.playingNow, 'Personne ne joue via Linkgeek pour l\'instant.')}</div>
      <div><h3 class="set-h3">Jeux préférés des joueurs</h3>${dashBars(d.favorites, 'Pas encore de données.')}</div>
    </div>
    <h3 class="set-h3">Temps de jeu</h3>
    <div class="dash-tiles">
      ${tile(nf(d.play.totalHours) + ' h', 'Au total', 'tous joueurs confondus')}
      ${tile(nf(d.play.weekHours) + ' h', 'Cette semaine')}
      ${tile(nf(d.play.avgGames), 'Jeux par joueur', 'en moyenne')}
      ${tile(nf(d.play.ultimate), 'Trophée ultime', 'joueurs l\'ayant obtenu')}
    </div>
    <div class="dash-cols">
      <div><h3 class="set-h3">Niveaux</h3>
        <div class="dash-mini"><span>Moyenne <b>${String(d.players.avgLevel).replace('.', ',')}</b></span><span>Maximum <b>${nf(d.players.maxLevel)}</b></span><span>Fondateurs <b>${nf(d.players.founders)}</b>/100</span></div>
        ${dashBars(d.players.byRank.filter((r) => r.n).reverse(), 'Aucun joueur.', (r) => `${levelBadge(r.min, 'xs', r)}${esc(r.name)}`)}</div>
      <div><h3 class="set-h3">Communauté</h3>
        <div class="dash-mini"><span>Amitiés <b>${nf(d.friends.pairs)}</b></span><span>Amis par joueur <b>${String(d.friends.avg).replace('.', ',')}</b></span><span>Sans ami <b>${nf(d.friends.lonely)}</b></span><span>Réseaux reliés <b>${nf(d.play.socials)}</b></span></div>
        <h3 class="set-h3 sm">Titres équipés</h3>${dashBars(d.titles, 'Aucun titre équipé.', titleName)}</div>
    </div>
    <p class="set-note">Dernière mise à jour : ${new Date(d.at).toLocaleTimeString(userLoc())}. Seuls des totaux sont affichés : aucun nom ni adresse de joueur. « En ligne » compte les joueurs dont Linkgeek a donné signe de vie depuis moins de 3 minutes.</p>`;
}

/* ---- Admin: trophy pickers ---- */
function achOptions() {
  const c = state.achCatalog;
  if (!c) { loadAchCatalog(); return '<option value="">Chargement…</option>'; }
  const group = (label, list) => (list.length ? `<optgroup label="${label}">${list.map((a) => `<option value="${a.key}">${esc(a.name)}</option>`).join('')}</optgroup>` : '');
  return `<option value="">— Aucun —</option>
    ${group('Succès', c.filter((a) => !a.kind))}
    ${group('Trophées secrets', c.filter((a) => a.kind === 'secret'))}
    ${group('Trophée ultime', c.filter((a) => a.kind === 'ultimate'))}
    ${group('Titres', c.filter((a) => a.kind === 'title'))}`;
}
function tierOptions(key) {
  const a = (state.achCatalog || []).find((x) => x.key === key);
  if (!a) return '<option value="">—</option>';
  const tiers = a.tiers.length === 1 ? ['Débloquer'] : a.tiers;
  return tiers.map((n, i) => `<option value="${i + 1}" ${i === tiers.length - 1 ? 'selected' : ''}>${esc(n)}</option>`).join('') + '<option value="0">Verrouiller (retirer)</option>';
}
async function loadAchCatalog() {
  if (state.achCatalogLoading) return;
  state.achCatalogLoading = true;
  try { state.achCatalog = await api.adminAchCatalog(); if (state.view === 'settings' && state.settingsTab === 'admin') { const sel = $('#adm-ach'); if (sel) sel.innerHTML = achOptions(); } } catch { /* not admin */ }
}
document.addEventListener('change', (e) => {
  if (e.target.id === 'adm-ach') $('#adm-tier').innerHTML = tierOptions(e.target.value);
  if (e.target.id === 'adm-target') { const code = $('#adm-code'); if (code) code.closest('label').classList.toggle('dim', e.target.value !== 'code'); }
});

async function adminClick(t) {
  const a = t.dataset.adm;
  if (a === 'dash-refresh') { state.dashError = null; await loadDash(); return; }
  const num =(sel) => { const v = Number($(sel).value); return Number.isFinite(v) ? v : NaN; };
  const done = async (r, msg) => { if (r && r.profile) state.profile = r.profile; if (r && r.challenges) { state.chal = r.challenges; setRanks(r.challenges.ranks); } state.settings = await api.getSettings(); toast(msg); render(true); };
  t.disabled = true;
  try {
    if (a === 'xp-add' || a === 'xp-remove') {
      const n = Math.abs(num('#adm-xp'));
      if (!n) throw new Error('Indique un montant d\'XP');
      return await done(await api.adminSelfGrant({ xp: a === 'xp-add' ? n : -n }), `${a === 'xp-add' ? '+' : '−'}${n} XP sur ton profil`);
    }
    if (a === 'level') { const l = num('#adm-level'); return await done(await api.adminSelfGrant({ level: l }), `Niveau fixé à ${l}`); }
    if (a === 'reroll') return await done(await api.adminRerollDaily(), 'Nouveaux défis du jour tirés');
    if (a.startsWith('pass-')) {
      const msgs = { 'pass-tier': 'Palier du passe modifié', 'pass-xp-add': 'XP de passe ajoutée', 'pass-xp-remove': 'XP de passe retirée', 'pass-end': 'Fin de saison simulée', 'pass-reset': 'Passe remis à zéro', 'pass-premium-on': 'Link Pass débloqué', 'pass-premium-off': 'Link Pass retiré' };
      const req = a === 'pass-tier' ? { action: 'tier', n: num('#adm-pass-tier') }
        : a === 'pass-xp-add' || a === 'pass-xp-remove' ? { action: 'xp', n: (a === 'pass-xp-add' ? 1 : -1) * Math.abs(num('#adm-pass-xp')) }
          : a.startsWith('pass-premium') ? { action: 'premium', on: a === 'pass-premium-on' }
            : { action: a === 'pass-end' ? 'end' : 'reset' };
      const r = await api.adminPass(req);
      state.pass = r.pass;
      if (r.shop) state.shop = { ...(state.shop || {}), ...r.shop };
      return await done(r, msgs[a]);
    }
    if (a === 'ranks-save' || a === 'ranks-reset') {
      const list = a === 'ranks-reset' ? null : RANKS.map((r, i) => ({ key: r.key, name: $(`[data-rank-name="${i}"]`).value, min: i === 0 ? 1 : Number($(`[data-rank-min="${i}"]`).value) }));
      const r = await api.adminSetRanks(list);
      await done(r, r.remote ? 'Rangs mis à jour pour tous les joueurs' : 'Rangs enregistrés sur ton PC');
      if (r.remoteError) toast('Serveur : ' + r.remoteError + ' — as-tu publié les nouvelles règles ?', true);
      return;
    }
    if (a === 'grant') {
      const target = $('#adm-target').value;
      const g = {
        xp: $('#adm-gxp').value ? num('#adm-gxp') : undefined,
        level: $('#adm-glevel').value ? num('#adm-glevel') : undefined,
        coins: $('#adm-gcoins').value ? num('#adm-gcoins') : undefined,
        linkCoins: $('#adm-glc').value ? num('#adm-glc') : undefined,
        ach: $('#adm-ach').value || undefined,
        tier: $('#adm-ach').value ? Number($('#adm-tier').value) : undefined,
        item: $('#adm-item').value || undefined,
        itemRemove: $('#adm-item').value ? $('#adm-itemop').value === 'remove' : undefined,
      };
      if (!g.xp && !g.level && !g.coins && !g.linkCoins && !g.ach && !g.item) throw new Error('Indique de l\'XP, un niveau, des Geek Coins, des LinkCoins, un succès ou un article');
      const itemName = g.item ? ((shopItem(g.item) || {}).name || g.item) : '';
      const achName = g.ach ? $('#adm-ach').selectedOptions[0].textContent : '';
      const parts = [g.xp ? `${signedXp(g.xp)} XP` : '', g.level ? `niveau ${g.level}` : '', g.coins ? `${g.coins > 0 ? '+' : '−'}${fmtCoins(Math.abs(g.coins))} Geek Coins` : '', g.linkCoins ? `${g.linkCoins > 0 ? '+' : '−'}${fmtCoins(Math.abs(g.linkCoins))} LinkCoins` : '', g.ach ? `${achName} (${$('#adm-tier').selectedOptions[0].textContent})` : '',
        g.item ? `${g.itemRemove ? 'retrait de' : '+'} ${itemName}` : ''].filter(Boolean).join(', ');
      if (target === 'me') {
        const r = await api.adminSelfGrant(g);
        if (r.shop) state.shop = r.shop;
        if (r.themeReset) applyTheme('classic');
        if (g.item || g.linkCoins) renderSidebar();
        loadAchievements();
        await done(r, `Pour toi : ${parts}`);
      } else {
        await api.adminGrant({ uid: target === 'code' ? null : target, code: $('#adm-code').value, ...g, note: $('#adm-note').value.trim() });
        const who = target === 'code' ? $('#adm-code').value.toUpperCase() : $('#adm-target').selectedOptions[0].textContent.split(' · ')[0];
        toast(`Envoyé à ${who} : ${parts} ✓`);
        $('#adm-note').value = '';
      }
    }
  } catch (e) { toast(errMsg(e), true); } finally { t.disabled = false; }
}

function viewSettings() {
  const s = state.settings;
  if (!s) return '<div class="page"><div class="skeleton" style="height:400px"></div></div>';
  const tabs = s.admin && s.admin.isAdmin ? [...SETTINGS_TABS, ['dashboard', 'Tableau de bord', DASH_ICON], ['admin', 'Admin', CROWN]] : SETTINGS_TABS;
  if ((state.settingsTab === 'admin' || state.settingsTab === 'dashboard') && !(s.admin && s.admin.isAdmin)) state.settingsTab = 'appearance';
  return `<div class="page">
    <div class="page-head"><div><h1>Paramètres</h1><div class="sub">Personnalise Linkgeek à ton goût</div></div></div>
    <div class="settings">
      <nav class="set-nav">${tabs.map(([id, label, icon]) => `<button class="${state.settingsTab === id ? 'active' : ''}" data-set-tab="${id}">${icon}${label}${id === 'account' && s.account ? '<span class="dot" style="background:var(--good);margin-left:auto"></span>' : ''}</button>`).join('')}</nav>
      <div class="set-body panel">${settingsSection(s)}</div>
    </div>
  </div>`;
}

function applyTheme(theme) {
  if (state.themeTrial) endThemeTrial(false); // a saved theme always wins over a trial
  setThemeLook(theme);
  try { localStorage.setItem('nexus-theme', theme); } catch { /* ignore */ }
}
/** Menu on the left, or as a bar of icons at the bottom of the window (Paramètres → Apparence). */
function applyNavPos(pos) {
  const root = document.documentElement;
  if (pos === 'bottom') root.dataset.navpos = 'bottom'; else delete root.dataset.navpos;
  try { localStorage.setItem('nexus-navpos', pos === 'bottom' ? 'bottom' : 'left'); } catch { /* ignore */ }
}
/** Shows a theme without saving it (used by applyTheme and by the 30 s trial). */
/** Light themes other than « Clair » (they reuse its contrast fixes). */
const LIGHT_TONE = new Set(['matchday']);
function setThemeLook(theme) {
  const root = document.documentElement;
  if (!theme || theme === 'classic') delete root.dataset.theme;
  else root.dataset.theme = theme;
  if (LIGHT_TONE.has(theme)) root.dataset.tone = 'light'; else delete root.dataset.tone;
  themeFx(theme);
}

/* ---- Boutique: « Essayer » shows a theme everywhere for 30 seconds, then puts mine back ---- */
const TRIAL_MS = 30000;
function tryTheme(id) {
  const s = state.shop;
  const t = s && s.themes.find((x) => x.id === id);
  if (!t) return;
  endThemeTrial(false);
  state.themeTrial = { id, name: t.name, until: Date.now() + TRIAL_MS };
  setThemeLook(id);
  const bar = document.createElement('div');
  bar.id = 'trial-bar';
  bar.innerHTML = `<div class="tb-ring"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15"/><circle class="tb-arc" cx="18" cy="18" r="15"/></svg><b class="tb-left">30</b></div>
    <div class="tb-txt"><small>Essai gratuit</small><b>Thème ${esc(t.name)}</b></div>
    ${t.inShop && !t.owned ? `<button class="btn-play sm" data-trial-buy>${priceTag(t)}</button>` : ''}
    <button class="btn-glass sm" data-trial-stop>Arrêter</button>`;
  document.body.appendChild(bar);
  const tick = () => {
    const tt = state.themeTrial;
    if (!tt) return;
    const left = Math.max(0, tt.until - Date.now());
    bar.querySelector('.tb-left').textContent = Math.ceil(left / 1000);
    bar.querySelector('.tb-arc').style.strokeDashoffset = String(94.25 * (1 - left / TRIAL_MS));
    if (!left) { endThemeTrial(true); toast(`Fin de l'essai du thème ${t.name}`); }
  };
  state.themeTrial.timer = setInterval(tick, 200);
  tick();
  if (state.view === 'shop') render(true);
}
/** Stops the trial; restore = put my saved theme back. */
function endThemeTrial(restore = true) {
  const tt = state.themeTrial;
  if (!tt) return;
  clearInterval(tt.timer);
  state.themeTrial = null;
  const bar = document.getElementById('trial-bar');
  if (bar) bar.remove();
  if (restore) setThemeLook((state.settings && state.settings.theme) || 'classic');
  if (state.view === 'shop') render(true);
}
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-trial-stop]')) return endThemeTrial(true);
  const b = e.target.closest('[data-trial-buy]');
  if (b && state.themeTrial) shopClick({ dataset: { shopBuy: state.themeTrial.id } });
});

/* Countdowns of the Boutique (wheel, daily selection): refreshed every 20 s, new data at 0 */
setInterval(() => {
  if (document.hidden) return;
  let ended = false;
  document.querySelectorAll('[data-countdown]').forEach((el) => {
    const left = Number(el.dataset.countdown) - Date.now();
    if (left <= 0) ended = true; else el.textContent = seasonLeft(left);
  });
  if (ended && state.view === 'shop') loadShop();
}, 20000);

/* ---- Theme effects: the old Boutique themes drew on a canvas here (set aside in archives/themes-v1) ---- */
function themeFx() {}
/* ---- Mode « en jeu » (sent by the main process when a game starts / stops) ---- */
const DND_ICON = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M7.5 12h9"/></svg>';
/* Moon next to the bell: one click = « Ne pas déranger » always on; clicking again restores the previous mode */
const DND_LABELS = { off: 'Jamais', competitive: 'Parties classées', playing: 'En jeu', always: 'Toujours' };
function updateDndMoon() {
  const b = $('#dnd-moon'); if (!b || !state.settings) return;
  const mode = state.settings.dnd || 'competitive';
  const on = mode === 'always';
  b.classList.toggle('on', on);
  b.classList.toggle('auto', !on && !!state.dnd);
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
  b.setAttribute('aria-checked', on ? 'true' : 'false');
  b.title = on ? 'Ne pas déranger : activé (clique pour le couper)'
    : state.dnd ? 'Ne pas déranger : actif pendant ta partie (clique pour le garder toujours)'
      : 'Ne pas déranger : clique pour couper les notifications d\'amis';
}
async function toggleDndMoon() {
  const cur = (state.settings && state.settings.dnd) || 'competitive';
  let next;
  if (cur === 'always') {
    let prev = null; try { prev = localStorage.getItem('lg-dnd-prev'); } catch { /* ignore */ }
    next = prev && prev !== 'always' && DND_LABELS[prev] ? prev : 'competitive';
  } else {
    try { localStorage.setItem('lg-dnd-prev', cur); } catch { /* ignore */ }
    next = 'always';
  }
  state.settings = await api.setSettings({ dnd: next });
  state.dnd = state.settings.dndActive;
  updateDndMoon();
  toast(next === 'always' ? '🌙 Ne pas déranger activé : plus de notifications d\'amis' : `Ne pas déranger coupé (retour au mode « ${DND_LABELS[next]} »)`);
  if (state.view === 'settings') render(true);
}
// Notifications the app has no toast of its own for (friend online, wheel), Linkgeek in front
// title and body are translated one by one (joined, the sentence would match no translation)
const trPart = (s) => (s && typeof linkgeekTr === 'function' ? linkgeekTr(s) : s);
if (api.onNotifyInApp) api.onNotifyInApp((n) => toast(`${n.icon ? `${n.icon} ` : ''}${n.raw ? n.title : trPart(n.title)}${n.body ? ` · ${n.raw ? n.body : trPart(n.body)}` : ''}`, false, ['moment', 'recap'].includes(n.type), n.type === 'moment' ? 'moment-toast' : /^\d{4}-\d{2}$/.test(n.recap || '') ? `recap-toast rk-${n.recap}` : ''));
if (api.onGameMode) api.onGameMode((m) => {
  state.inGame = !!m.on;
  const wasDnd = state.dnd;
  state.dnd = !!m.dnd;
  updateDndMoon();
  if (wasDnd !== state.dnd && state.view === 'friends') render(true); // my status dot in Amis
  document.documentElement.classList.toggle('in-game', state.inGame); // CSS pauses every animation
});


async function loadSettings() {
  state.settings = await api.getSettings();
  window.linkgeekRegion = state.settings.region; // date / time / currency format of the player's country
  applyTheme(state.settings.theme);
  applyNavPos(state.settings.navPos);
  applyBrandIcon();
  applyLanguage(state.settings.language);
  if (state.view === 'settings') render(true);
}

/* ---------------- First launch ---------------- */
const ONB_STEPS = [
  {
    icon: I.layers, title: 'Tous tes jeux au même endroit',
    text: () => {
      const n = visibleGames().length;
      const plats = Object.keys(SOURCES).filter((s) => state.games.some((g) => g.source === s)).map((s) => SOURCES[s].label);
      return `Linkgeek a trouvé <b>${n} jeu${n > 1 ? 'x' : ''}</b>${plats.length ? ` sur ${esc(plats.join(', '))}` : ''}. Il suit ton temps de jeu tout seul, quel que soit le launcher utilisé. Range-les dans des collections comme « En cours » ou « À finir ».`;
    },
  },
  {
    icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>', title: 'Connecte-toi avec Google',
    text: () => 'Ton compte Google sert d\'identité : ton nom et ta photo sont repris, et aucun mot de passe n\'est stocké. C\'est facultatif : sans compte, rien ne quitte ton PC.',
    action: () => (state.settings && state.settings.account ? '<span class="chip live">✓ Déjà connecté</span>' : '<button class="btn-google" data-onb="google">' + GOOGLE_G + 'Continuer avec Google</button>'),
  },
  {
    icon: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2a5 5 0 0 1 6 4.8"/></svg>', title: 'Ajoute tes amis',
    text: () => 'Dans l\'onglet <b>Amis</b>, partage ton <b>code ami</b> (format ABCD-1234) ou entre celui d\'un ami. Vous verrez qui est en ligne, à quoi chacun joue, vos profils et un classement de la semaine.',
  },
];

function showOnboarding(step = 0) {
  state.onbStep = step;
  const s = ONB_STEPS[step];
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-bg onb-bg"><div class="modal onb">
    <div class="onb-art"><img src="${appIconSrc()}" alt=""><span>${s.icon}</span></div>
    <div class="onb-step">Étape ${step + 1} sur ${ONB_STEPS.length}</div>
    <h2>${s.title}</h2>
    <p>${s.text()}</p>
    ${s.action ? `<div class="onb-action">${s.action()}</div>` : ''}
    <div class="onb-dots">${ONB_STEPS.map((_, i) => `<i class="${i === step ? 'on' : ''}"></i>`).join('')}</div>
    <div class="row">
      <button class="ghost" data-onb="${step ? 'prev' : 'skip'}">${step ? 'Retour' : 'Passer'}</button>
      <button class="primary" data-onb="${step < ONB_STEPS.length - 1 ? 'next' : 'done'}">${step < ONB_STEPS.length - 1 ? 'Suivant' : 'C\'est parti !'}</button>
    </div>
  </div></div>`;
  root.onclick = null;
}

async function onboardingClick(t) {
  const a = t.dataset.onb;
  if (a === 'show') return showOnboarding(0);
  if (a === 'next') return showOnboarding(state.onbStep + 1);
  if (a === 'prev') return showOnboarding(state.onbStep - 1);
  if (a === 'google') {
    $('#modal-root').innerHTML = '';
    state.settingsTab = 'account';
    go('settings');
    const b = await new Promise((r) => setTimeout(() => r($('[data-acc="signin"]')), 300));
    if (b && !b.disabled) b.click();
    return;
  }
  if (a === 'skip' || a === 'done') {
    $('#modal-root').innerHTML = '';
    state.settings = await api.setSettings({ onboarded: true });
    if (a === 'done') go('friends');
  }
}

async function maybeOnboard() {
  const s = state.settings;
  if (!s || s.onboarded) return;
  // People who used Linkgeek before this screen existed don't need it
  if (s.account) { state.settings = await api.setSettings({ onboarded: true }); return; }
  if (!$('#modal-root').innerHTML) showOnboarding(0);
}

const errMsg = (e) => String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

async function settingsClick(t) {
  const d = t.dataset;
  try {
    if (d.setTab) { state.settingsTab = d.setTab; return render(true); }
    if (d.appIcon) {
      state.settings = await api.setSettings({ appIcon: d.appIcon });
      applyBrandIcon();
      return render(true);
    }
    if (d.themePick) {
      applyTheme(d.themePick);
      state.settings = await api.setSettings({ theme: d.themePick });
      return render(true);
    }
    if (d.setting === 'notif') {
      const on = !(state.settings.notifs && state.settings.notifs[d.type] !== false);
      state.settings = await api.setSettings({ notif: { type: d.type, on } });
      return render(true);
    }
    if (d.setting === 'navPos') {
      state.settings = await api.setSettings({ navPos: d.value });
      applyNavPos(state.settings.navPos);
      return render(true);
    }
    if (d.setting === 'notiftest') { await api.testNotification(); return; }
    if (d.setting === 'dnd') {
      state.settings = await api.setSettings({ dnd: d.value });
      state.dnd = state.settings.dndActive;
      return render(true);
    }
    if (d.setting === 'language') {
      state.settings = await api.setSettings({ language: d.value });
      applyLanguage(state.settings.language);
      return render(true);
    }
    if (d.setting === 'discord') {
      state.settings = await api.setSettings({ discord: { enabled: !state.settings.discord.enabled } });
      return render(true);
    }
    if (d.setting) {
      state.settings = await api.setSettings({ [d.setting]: !state.settings[d.setting] });
      if (d.setting === 'weeklyBoard') { state.weekly = null; state.weeklyAt = 0; }
      return render(true);
    }
    if (d.lib === 'rescan') return $('#btn-rescan').click();
    if (d.lib === 'unhide') { state.settings = await api.unhideAll(); await reload(); toast('Tous les jeux sont de nouveau visibles'); return render(true); }
    if (d.lib === 'data') return api.openDataFolder();
    if (d.lib === 'export') return await exportData(); // renderer/data-ui.js
    if (d.lib === 'restore') return await restoreData();
    if (d.acc === 'signin') {
      state.signingIn = true; render(true);
      try {
        const r = await api.signInGoogle();
        state.settings = r.settings; state.profile = r.profile;
        state.friends = await api.getFriends();
        toast(`Connecté : bienvenue ${r.settings.account.name || ''} !`);
        if (r.onlineError) toast('Mode en ligne : ' + r.onlineError, true);
      } finally { state.signingIn = false; render(true); }
      return;
    }
    if (d.acc === 'cancel') return api.cancelSignIn();
    if (d.acc === 'signout') { state.settings = await api.signOutGoogle(); await reload(); toast('Compte Google déconnecté'); return render(true); }
    if (d.acc === 'fb-rules') { await api.copyFirebaseRules(); return toast('Règles copiées dans le presse-papiers'); }
    if (d.acc === 'discord-save') {
      state.settings = await api.setSettings({ discord: { clientId: $('#discord-id').value } });
      toast(state.settings.discord.clientId ? 'ID Discord enregistré' : 'ID Discord effacé');
      return render(true);
    }
    if (d.acc === 'delete-online') {
      const ok = await confirmModal('Supprimer ton compte en ligne ?',
        'Ton profil, ton code ami, tes amitiés, tes demandes d\'ami et ton statut seront effacés du serveur, ainsi que ton compte Firebase. Tes amis ne te verront plus. C\'est définitif, mais tu pourras recréer un compte plus tard (avec un nouveau code ami). Ton temps de jeu et tes réglages restent sur ce PC.',
        'Supprimer définitivement');
      if (!ok) return;
      t.disabled = true;
      const r = await api.deleteOnlineAccount();
      state.settings = r.settings;
      state.friends = await api.getFriends();
      await reload();
      toast(r.failed ? `Compte supprimé, mais ${r.failed} élément(s) n'ont pas pu être effacés (règles Firebase à mettre à jour ?)` : 'Ton compte en ligne a été supprimé', !!r.failed);
      return render(true);
    }
    if (d.acc === 'fb-save' || d.acc === 'fb-clear') {
      state.settings = await api.setFirebaseConfig(d.acc === 'fb-clear' ? '' : $('#fb-config').value);
      state.friends = await api.getFriends();
      toast(d.acc === 'fb-clear' ? 'Mode en ligne désactivé' : 'Mode en ligne configuré ✓');
      return render(true);
    }
    if (d.acc === 'import') { const s = await api.importGoogleJson(); if (s) { state.settings = s; toast('Configuration Google importée'); render(true); } return; }
    if (d.acc === 'save' || d.acc === 'clear') {
      const cfg = d.acc === 'clear' ? {} : { clientId: $('#g-id').value, clientSecret: $('#g-secret').value };
      state.settings = await api.setGoogleConfig(cfg);
      toast(d.acc === 'clear' ? 'Configuration effacée' : 'Configuration Google enregistrée');
      return render(true);
    }
  } catch (e) {
    toast(errMsg(e), true);
  }
}

/* ---------------- Render & routing ---------------- */
const VIEWS = () => ({ shop: viewShop, home: viewHome, friends: viewFriends, challenges: viewChallenges, achievements: viewAchievements, library: viewLibrary, stats: viewStats, gamestats: viewGameStats, tracker: () => viewTracker(), competitive: () => viewCompetitive(), game: viewGame, profile: viewProfile, settings: viewSettings });
/** What the page shows now (view + HTML): a background refresh that would draw the same thing does nothing. */
const RENDERED = { view: null, html: '' };
let renderQueued = 0;

/**
 * Redraw after data arrived in the background (stats, Boutique, trophies, news…): grouped into one
 * redraw per frame, and skipped when the page would not change. Navigation and clicks use render().
 */
function renderSoon() {
  if (renderQueued) return;
  renderQueued = requestAnimationFrame(() => {
    renderQueued = 0;
    if (state.view === 'home' && HOME_DRAG.ghost) return renderSidebar();
    if (state.view === 'shop' && state.wheelSpinning) return renderSidebar();
    const html = VIEWS()[state.view]();
    if (RENDERED.view === state.view && RENDERED.html === html) { renderSidebar(); updateDndMoon(); return; }
    render(true, html);
  });
}

function render(keepScroll = false, ready = null) {
  if (renderQueued) { cancelAnimationFrame(renderQueued); renderQueued = 0; }
  const main = $('#main');
  const scroll = main.scrollTop;
  // never redraw the home page while a block is being dragged (it would lose the block)
  if (state.view === 'home' && HOME_DRAG.ghost) { renderSidebar(); return; }
  // never redraw the Boutique while the wheel turns (it would jump to its stop position)
  if (state.view === 'shop' && state.wheelSpinning) { renderSidebar(); return; }
  const html = ready != null ? ready : VIEWS()[state.view]();
  if (typeof chatBeforeRender === 'function') chatBeforeRender(); // keeps the message being typed (renderer/chat-ui.js)
  // the page fades in when it opens, not each time its data is refreshed
  $('#view').classList.toggle('refresh', !!keepScroll && RENDERED.view === state.view);
  $('#view').innerHTML = html;
  RENDERED.view = state.view; RENDERED.html = html;
  document.body.classList.toggle('am-on', state.view === 'friends' && !!document.querySelector('.page.am'));
  if (typeof chatAfterRender === 'function') chatAfterRender();
  renderSidebar();
  updateDndMoon();
  main.scrollTop = keepScroll ? scroll : 0;
  updateStuckBar();
}

/** The library filter bar gets its blurred backdrop only once it sticks to the top. */
function updateStuckBar() {
  const t = document.querySelector('.toolbar');
  if (!t) return;
  const m = $('#main');
  t.classList.toggle('stuck', m.scrollTop > 8 && t.getBoundingClientRect().top <= m.getBoundingClientRect().top + 1);
}
$('#main').addEventListener('scroll', updateStuckBar, { passive: true });
window.addEventListener('resize', updateStuckBar);

function go(view, gameId = null) {
  if (view !== 'home') state.homeEdit = false;
  if (view === 'game') {
    if (state.view !== 'game') state.prevView = state.view;
    state.gameId = gameId;
  }
  state.view = view;
  if (view === 'stats' || view === 'game' || view === 'gamestats') refreshStats();
  if (view === 'settings') loadSettings();
  if (view === 'achievements') loadAchievements();
  if (view === 'shop') loadShop();
  if (view === 'game' && gameId) { state.newsOpen = null; loadNews(gameId); }
  if (view === 'home') { loadRecentNews(); loadAchievements(); loadShop(); loadChallenges(); refreshStats(); if (homeLayout().some((b) => b.id === 'reco' && !b.hidden)) loadReco(); if (!state.weeklyAt || Date.now() - state.weeklyAt > 60000) loadWeekly(); }
  if (view === 'challenges' || view === 'profile') loadChallenges();
  if (view === 'profile') { loadShop(); refreshStats(); } // titles + tracked stats
  if (view === 'friends') loadMyCard();
  if (view === 'competitive') loadCompetitive();
  api.noteVisit(view).catch(() => {}); // secret trophy "Curieux"
  render();
}

async function refreshStats() {
  try {
    state.stats = await api.getStats();
    if (['stats', 'gamestats', 'game', 'home', 'profile'].includes(state.view)) renderSoon();
  } catch (e) { console.error(e); }
}

/** Files loaded after this one (twitch-ui.js, chat-ui.js…) draw parts of the pages: they are all read at this point. */
const pagesReady = new Promise((r) => {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', r, { once: true }); else r();
});
async function reload() {
  // no game before pagesReady: the home page would ask for a block that does not exist yet and stop the start-up
  const [data] = await Promise.all([api.getLibrary(), pagesReady]);
  state.games = data.games;
  state.profile = data.profile;
  if (data.profile) setRanks(data.profile.ranks);
  state.running = new Set(data.running);
  state.collections = data.collections || {};
  if (state.collection && !state.collections[state.collection]) state.collection = null;
  if (data.games.length) state.loaded = true;
}

/* ---------------- Modal ---------------- */
function promptModal(title, value) {
  return new Promise((resolve) => {
    const root = $('#modal-root');
    root.innerHTML = `<div class="modal-bg"><div class="modal"><h2>${esc(title)}</h2><input id="modal-input" value="${esc(value)}"><div class="row"><button class="ghost" data-m="cancel">Annuler</button><button class="primary" data-m="ok">Enregistrer</button></div></div></div>`;
    const input = $('#modal-input'); input.focus(); input.select();
    const close = (v) => { root.innerHTML = ''; resolve(v); };
    root.onclick = (e) => {
      const m = e.target.closest('[data-m]');
      if (m) close(m.dataset.m === 'ok' ? input.value : null);
      else if (e.target.classList.contains('modal-bg')) close(null);
    };
    input.onkeydown = (e) => { if (e.key === 'Enter') close(input.value); if (e.key === 'Escape') close(null); };
  });
}

/* ---------------- Game artworks: every official poster, to pick the cover ---------------- */
async function artworksModal(id) {
  const g = byId(id);
  if (!g) return;
  const root = $('#modal-root');
  const close = () => { root.innerHTML = ''; root.onclick = null; };
  const frame = (body) => `<div class="modal-bg"><div class="modal art-modal">
    <div class="art-head"><div><h2>Jaquette de ${esc(g.name)}</h2><p>Choisis l'affiche à montrer dans ta bibliothèque.</p></div><button class="modal-x" data-art="close" aria-label="Fermer">✕</button></div>
    ${body}
    <div class="row"><button class="ghost" data-art="file">${I.image}Une image de mon PC…</button><button class="ghost" data-art="reset">Jaquette d'origine</button><button class="primary" data-art="close">Terminé</button></div>
  </div></div>`;
  root.innerHTML = frame('<div class="art-wait"><span class="spinner"></span><span>Recherche des affiches…</span></div>');
  let data;
  try { data = await api.gameArtworks(id); } catch (e) { data = { items: [], current: null }; toast(errMsg(e), true); }
  if (!root.querySelector('.art-modal')) return; // closed meanwhile
  const cur = data.current || g.cover;
  const tile = (it) => `<button class="art-it ${it.kind} ${it.url === cur ? 'on' : ''}" data-art-url="${esc(it.url)}" title="${esc(it.label)}"><img src="${esc(it.url)}" alt="" loading="lazy" referrerpolicy="no-referrer"><span>${esc(it.label)}</span></button>`;
  const tall = data.items.filter((x) => x.kind === 'tall'), wide = data.items.filter((x) => x.kind !== 'tall');
  root.innerHTML = frame(data.items.length
    ? `${tall.length ? `<h3 class="art-h">Jaquettes</h3><div class="art-grid tall">${tall.map(tile).join('')}</div>` : ''}
       ${wide.length ? `<h3 class="art-h">Bannières et captures</h3><div class="art-grid wide">${wide.map(tile).join('')}</div>` : ''}`
    : '<div class="art-wait"><span>Aucune affiche officielle trouvée pour ce jeu. Tu peux choisir une image de ton PC.</span></div>');
  root.onclick = async (e) => {
    const b = e.target.closest('[data-art],[data-art-url]');
    if (!b) { if (e.target.classList.contains('modal-bg')) close(); return; }
    try {
      if (b.dataset.artUrl) {
        await api.setCoverUrl(id, b.dataset.artUrl);
        root.querySelectorAll('.art-it.on').forEach((x) => x.classList.remove('on')); b.classList.add('on');
        await reload(); render(true); toast('Jaquette changée');
        return;
      }
      const a2 = b.dataset.art;
      if (a2 === 'close') return close();
      if (a2 === 'reset') { await api.setCoverUrl(id, null); await reload(); render(true); close(); toast('Jaquette d\'origine remise'); return; }
      if (a2 === 'file') { if (await api.setCover(id)) { await reload(); render(true); close(); } }
    } catch (err) { toast(errMsg(err), true); }
  };
}

/* ---------------- Events ---------------- */
async function launch(id) {
  const g = byId(id);
  try {
    await api.launch(id);
    toast(`Lancement de ${g ? g.name : 'du jeu'}…`);
  } catch (e) {
    toast(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true);
  }
}

document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-launch],[data-fav],[data-open],[data-nav],[data-source],[data-back],[data-folder],[data-store],[data-rename],[data-cover],[data-hide],[data-remove],[data-uninstall],[data-dnd-game],[data-toggle-hidden],[data-tsort],[data-add],[data-reset-avatar],[data-slot-clear],[data-slot]');
  const pick = e.target.closest('[data-adm-pick],[data-adm-filter]');
  if (pick) return admPickClick(pick);
  const adm = e.target.closest('[data-adm]');
  if (adm && !adm.disabled) return adminClick(adm);
  const st = e.target.closest('[data-set-tab],[data-app-icon],[data-theme-pick],[data-setting],[data-lib],[data-acc]');
  if (st && !st.disabled) return settingsClick(st);
  const ft = e.target.closest('[data-goto-account],[data-friends-refresh],[data-friends-copy],[data-friend-accept],[data-friend-decline],[data-friend-remove],[data-friend-open],[data-friends-tab],[data-board]');
  if (ft && !ft.closest('#modal-root')) return friendsClick(ft);
  const ct = e.target.closest('[data-col],[data-col-new],[data-col-rename],[data-col-del],[data-col-toggle]');
  if (ct && !ct.closest('#modal-root')) return collectionsClick(ct);
  if (e.target.closest('[data-reco-refresh]')) { if (!state.recoLoading) loadReco(true); return; }
  if (e.target.closest('[data-board-refresh]')) { loadWeekly(); return; }
  const bs = e.target.closest('[data-board-scope]');
  if (bs) {
    if ((state.boardScope || 'world') === bs.dataset.boardScope) return;
    state.boardScope = bs.dataset.boardScope; state.weekly = null; state.weeklyLoading = false;
    render(true); loadWeekly(); return;
  }
  if (e.target.closest('[data-cmp-friends]')) {
    state.cmpFriends = !state.cmpFriends;
    try { localStorage.setItem('linkgeek-cmp-friends', state.cmpFriends ? '1' : '0'); } catch { /* ignore */ }
    return render(true);
  }
  const wb = e.target.closest('[data-wrapped]');
  if (wb && !wb.closest('#modal-root')) return openWrapped(Number(wb.dataset.wrapped));
  const lv = e.target.closest('[data-lib-view]');
  if (lv) { setLibView(lv.dataset.libView); return; }
  const ls = e.target.closest('[data-lib-sort]');
  if (ls) { state.sort = ls.dataset.libSort; render(true); return; }
  const hd = e.target.closest('[data-hero-dot]');
  if (hd) { showHero(Number(hd.dataset.heroDot)); return; }
  const pft = e.target.closest('[data-pf-tab]');
  if (pft) {
    state.profileTab = pft.dataset.pfTab;
    try { localStorage.setItem('lg-profile-tab', state.profileTab); } catch { /* ignore */ }
    render(true);
    return;
  }
  const stc = e.target.closest('[data-stats-cat]');
  if (stc) return openStatsCat(stc.dataset.statsCat);
  const sp = e.target.closest('[data-stats-period]');
  if (sp) { state.statsPeriod = sp.dataset.statsPeriod; try { localStorage.setItem('lg-stats-period', state.statsPeriod); } catch { /* ignore */ } return render(true); }
  const si = e.target.closest('[data-shop-item]');
  if (si) return shopItemModal(si.dataset.shopItem);
  const tr = e.target.closest('[data-shop-try]');
  if (tr) return tryTheme(tr.dataset.shopTry);
  const wsp = e.target.closest('[data-wheel-spin]');
  if (wsp && !wsp.disabled) return spinWheel(wsp);
  const nw = e.target.closest('[data-news-toggle],[data-news-refresh]');
  if (nw) {
    if (nw.dataset.newsToggle) { state.newsOpen = state.newsOpen === nw.dataset.newsToggle ? null : nw.dataset.newsToggle; return render(true); }
    nw.disabled = true; nw.textContent = 'Actualisation…';
    await api.refreshNews(); state.news = {}; return loadRecentNews();
  }
  const sh = e.target.closest('[data-shop-buy],[data-shop-apply],[data-frame],[data-frame-buy],[data-title-equip],[data-genre],[data-genre-reset]');
  if (sh && !sh.disabled) return shopClick(sh);
  const ob = e.target.closest('[data-onb]');
  if (ob) return onboardingClick(ob);
  if (e.target.closest('[data-edit-socials]')) return editSocialsModal();
  const ep = e.target.closest('[data-edit-profile]');
  if (ep && !ep.closest('#modal-root')) return editProfileModal();
  const cs = e.target.closest('[data-copy-social]');
  if (cs) { try { await navigator.clipboard.writeText(cs.dataset.copySocial); toast(`Pseudo Discord copié : ${cs.dataset.copySocial}`); } catch { toast(cs.dataset.copySocial); } return; }
  const af = e.target.closest('[data-ach-filter]');
  if (af) { state.achFilter = af.dataset.achFilter; return render(true); }
  if (!t || t.closest('#modal-root')) return;
  const d = t.dataset;
  if (d.resetAvatar !== undefined) { state.profile = await api.resetAvatar(); return render(true); }
  if (d.slotClear !== undefined) {
    const ids = [...state.profile.top5]; ids[Number(d.slotClear)] = null;
    return saveTop5(ids);
  }
  if (d.slot !== undefined) return openPicker(Number(d.slot));
  if (d.launch) { e.stopPropagation(); return launch(d.launch); }
  if (d.fav) { e.stopPropagation(); await api.toggleFavorite(d.fav); await reload(); return render(true); }
  if (d.open) return t.closest('.page.stx') ? openGameStats(d.open) : go('game', d.open); // in Statistiques: its statistics
  if (d.nav) return go(d.nav);
  if (d.source) { state.source = d.source; return render(true); }
  if (d.back !== undefined) { state.view = state.prevView; return render(); }
  if (d.folder) return api.openFolder(d.folder);
  if (d.store) return api.openStore(d.store);
  if (d.rename) {
    const g = byId(d.rename);
    const name = await promptModal('Renommer le jeu', g.name);
    if (name !== null) { await api.rename(g.id, name); await reload(); render(true); }
    return;
  }
  if (d.cover) return artworksModal(d.cover);
  if (d.hide) {
    const hidden = await api.toggleHidden(d.hide);
    toast(hidden ? 'Jeu masqué de la bibliothèque' : 'Jeu affiché dans la bibliothèque');
    await reload(); return render(true);
  }
  if (d.remove) { await api.removeManual(d.remove); await reload(); state.view = 'library'; return render(); }
  if (d.uninstall) return uninstallFlow(d.uninstall);
  if (d.dndGame) {
    state.settings = await api.setSettings({ dndGame: d.dndGame });
    const on = state.settings.dndGames.includes(d.dndGame);
    toast(on ? `${byId(d.dndGame).name} : pas de notification d'amis pendant tes parties${state.settings.dnd === 'competitive' ? '' : ' (choisis « Parties classées » dans Paramètres → Général)'}` : 'Notifications d\'amis réactivées pour ce jeu');
    return render(true);
  }
  if (d.toggleHidden !== undefined) { state.showHidden = !state.showHidden; return render(true); }
  if (d.add !== undefined) return addGame();
  if (d.tsort) {
    const k = d.tsort;
    state.tableSort = state.tableSort.key === k ? { key: k, dir: -state.tableSort.dir } : { key: k, dir: k === 'name' || k === 'source' ? 1 : -1 };
    return render(true);
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.classList.contains('card')) go('game', e.target.dataset.open);
  if ((e.ctrlKey && e.key.toLowerCase() === 'k') || (e.key === '/' && document.activeElement.tagName !== 'INPUT')) { e.preventDefault(); $('#search').focus(); }
  if (e.key === 'Escape' && state.view === 'game') { state.view = state.prevView; render(); }
  else if (e.key === 'Escape' && state.view === 'gamestats' && !$('#modal-root').innerHTML) closeGameStats();
});

document.addEventListener('change', async (e) => {
  if (e.target.id === 'sort') { state.sort = e.target.value; render(true); }
  if (e.target.id === 'pf-name') {
    state.profile = await api.setProfileName(e.target.value);
    e.target.value = state.profile.name;
    renderSidebar();
    toast('Pseudo enregistré');
  }
});
document.addEventListener('keydown', (e) => {
  if (e.target.id === 'pf-name' && (e.key === 'Enter' || e.key === 'Escape')) e.target.blur();
});

$('#nav').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) go(b.dataset.view);
});

/** Clear the Bibliothèque search (× button or Échap in the box). */
function clearLibSearch() {
  state.q = '';
  $('#search').value = '';
  render(true);
  const i = $('#lib-q'); if (i) i.focus();
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-lib-q-clear]')) clearLibSearch(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && e.target.id === 'lib-q' && state.q) { e.preventDefault(); clearLibSearch(); } });

$('#search').addEventListener('input', (e) => {
  state.q = e.target.value;
  if (state.view !== 'library') { state.view = 'library'; render(); } else render(true);
  $('#search').focus();
});

async function addGame() {
  const id = await api.addManual();
  if (id) { await reload(); toast('Jeu ajouté à ta bibliothèque'); go('game', id); }
}
$('#btn-add')?.addEventListener('click', addGame);

$('#btn-rescan').addEventListener('click', async (e) => {
  const b = e.currentTarget;
  b.classList.add('spin');
  try {
    const data = await api.rescan();
    state.games = data.games; state.profile = data.profile; state.running = new Set(data.running); state.loaded = true;
    render(true);
    toast(`${visibleGames().length} jeux trouvés`);
  } finally { b.classList.remove('spin'); }
});

let changeTimer;
api.onLibraryChanged(() => {
  clearTimeout(changeTimer);
  changeTimer = setTimeout(async () => {
    const first = !state.loaded;
    await reload();
    state.loaded = true;
    if (document.activeElement && ['modal-input', 'pf-name'].includes(document.activeElement.id)) { renderSidebar(); return; }
    if (first) render(); else renderSoon();
    // news may have arrived: refresh the home section (cheap, cached in the main process)
    if (state.view === 'home') loadRecentNews();
    if (state.view === 'game' && state.gameId && !(state.news[state.gameId] && state.news[state.gameId].items.length)) loadNews(state.gameId);
    if (state.view === 'stats' || state.view === 'gamestats') refreshStats();
  }, 250);
});
api.onRunning((ids) => { state.running = new Set(ids); });

/* ---------------- Boot ---------------- */
api.onFriends(onFriendsSnapshot);
api.onAchievements(achToast);
api.onOpenAchievements(() => go('achievements'));
api.onChallenges(onChallengesDone);
api.onOpenChallenges(() => go('challenges'));
api.onFriendActivity(friendActivityToast);
api.onShopCoins((c) => { coinToast(c.n, c.why); loadShop(); });
if (api.onShopItem) api.onShopItem(async (g) => {
  const what = g.kind === 'frame' ? 'Contour' : 'Thème';
  toast(g.remove ? `${what} ${g.name} retiré par ${g.by}` : `🎁 ${what} ${g.name} offert par ${g.by} !`);
  if (g.themeReset) { applyTheme('classic'); state.settings = await api.getSettings(); }
  if (g.kind === 'frame') { const d = await api.getLibrary(); state.profile = d.profile; renderSidebar(); }
  loadShop();
  if (state.view === 'settings' || state.view === 'profile') render(true);
});
api.onOpenShop(() => go('shop'));
api.onTitles((l) => { titleToast(l); reload().then(() => render(true)); });
api.onOpenFriends(() => go('friends'));
// Countdowns and in-progress play time
setInterval(() => { if (state.view === 'challenges') loadChallenges(); }, 60000);

/* ---------------- Updates ----------------
 * State comes from main (src/updater.js): idle · checking · uptodate · downloading ·
 * extracting · ready · installing · error · dev. Shown in Paramètres → À propos,
 * as a pill next to the bell (download progress / "Mettre à jour"), and as a toast when ready. */
const UP_ICON = '<svg viewBox="0 0 24 24"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3"/></svg>';
const fmtMo = (b) => `${(b / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} Mo`;
function updatePanel() {
  const u = state.update || { state: 'idle' };
  const btnCheck = (label = 'Rechercher une mise à jour') => `<button class="ghost" data-update="check">${label}</button>`;
  let icon = UP_ICON, title = '', sub = '', action = '', extra = '', cls = '';
  switch (u.state) {
    case 'dev': title = 'Mises à jour'; sub = 'Disponibles uniquement dans la version installée de Linkgeek.'; break;
    case 'checking': cls = 'busy'; title = 'Recherche d\'une mise à jour…'; sub = `Version actuelle : ${esc(u.current || '')}`; break;
    case 'uptodate': cls = 'ok'; icon = '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>'; title = 'Linkgeek est à jour'; sub = `Version ${esc(u.current || '')}${u.checkedAt ? ` · vérifié ${esc(fmtAgo(u.checkedAt))}` : ''}`; action = btnCheck('Vérifier à nouveau'); break;
    case 'downloading': cls = 'busy'; title = `Téléchargement de la version ${esc(u.version || '')}…`;
      sub = u.total ? `${u.pct || 0} % · ${fmtMo(u.received || 0)} / ${fmtMo(u.total)}` : 'Téléchargement en cours';
      extra = `<div class="up-bar"><i style="width:${Math.max(2, u.pct || 0)}%"></i></div>`; break;
    case 'extracting': cls = 'busy'; title = `Préparation de la version ${esc(u.version || '')}…`; extra = '<div class="up-bar"><i style="width:100%"></i></div>'; break;
    case 'ready': cls = 'ready'; title = `Version ${esc(u.version || '')} prête à être installée`; sub = 'Linkgeek redémarre en quelques secondes. Sinon, elle s\'installera à la prochaine fermeture.';
      action = `<button class="btn-play" data-update="install">${UP_ICON}Redémarrer et mettre à jour</button>`; break;
    case 'installing': cls = 'busy'; title = 'Installation de la mise à jour…'; sub = 'Linkgeek va se fermer puis redémarrer tout seul.'; break;
    case 'error': cls = 'err'; title = 'La mise à jour a échoué'; sub = esc(u.error || 'Erreur inconnue'); action = btnCheck('Réessayer'); break;
    default: title = 'Mises à jour'; sub = `Version actuelle : ${esc(u.current || (state.settings && state.settings.version) || '')} · Linkgeek vérifie tout seul toutes les 6 heures`; action = btnCheck();
  }
  const notes = (u.state === 'ready' || u.state === 'downloading' || u.state === 'extracting') && u.notes && u.notes.trim() && u.notes.trim() !== `Linkgeek ${u.version}`
    ? `<details class="up-notes" ${u.state === 'ready' ? 'open' : ''}><summary>Nouveautés de la version ${esc(u.version)}</summary><div>${esc(u.notes).replace(/\r?\n/g, '<br>')}</div></details>` : '';
  const banner = u.justUpdated ? `<div class="up-banner ok">✓ Linkgeek a été mis à jour en version ${esc(u.justUpdated)}</div>`
    : u.lastError ? `<div class="up-banner err">${esc(u.lastError)}</div>` : '';
  return `${banner}<div class="up-card ${cls}">
    <div class="up-ic">${icon}</div>
    <div class="up-txt"><b>${title}</b><span>${sub}</span>${extra}</div>
    ${action}
  </div>${notes}`;
}
function renderUpdatePill() {
  const p = $('#update-pill');
  if (!p) return;
  const u = state.update || {};
  if (u.state === 'ready') { p.hidden = false; p.className = 'update-pill ready'; p.innerHTML = `${UP_ICON}<span>Mettre à jour</span>`; p.title = `Installer Linkgeek ${u.version} (redémarrage)`; }
  else if (u.state === 'downloading' || u.state === 'extracting') { p.hidden = false; p.className = 'update-pill busy'; p.innerHTML = `${UP_ICON}<span>${u.state === 'extracting' ? '100' : (u.pct || 0)} %</span>`; p.title = `Téléchargement de Linkgeek ${u.version}`; }
  else if (u.state === 'installing') { p.hidden = false; p.className = 'update-pill busy'; p.innerHTML = `${UP_ICON}<span>Installation…</span>`; }
  else p.hidden = true;
}
function onUpdateState(u) {
  state.update = u;
  renderUpdatePill();
  const box = $('#update-box');
  if (box) box.innerHTML = updatePanel();
}
async function installUpdateNow(btn) {
  if (btn) { btn.disabled = true; }
  try { await api.installUpdate(); } catch (e) { toast(errMsg(e), true); if (btn) btn.disabled = false; }
}
document.addEventListener('click', async (e) => {
  const pill = e.target.closest('#update-pill');
  if (pill) {
    if ((state.update || {}).state === 'ready') return installUpdateNow(pill);
    state.settingsTab = 'about'; return go('settings');
  }
  const b = e.target.closest('[data-update]');
  if (!b) return;
  if (b.dataset.update === 'check') { b.disabled = true; try { onUpdateState(await api.checkUpdate()); } catch (err) { toast(errMsg(err), true); b.disabled = false; } }
  if (b.dataset.update === 'install') installUpdateNow(b);
});
if (api.onUpdateState) {
  api.onUpdateState(onUpdateState);
  api.getUpdateStatus().then((s) => { if (s) { onUpdateState(s); if (s.justUpdated) toast(`Linkgeek a été mis à jour en version ${s.justUpdated} ✓`, false, true); if (s.lastError) toast(s.lastError, true); } }).catch(() => {});
}

function updateToast(version) {
  if ($('#update-toast')) return;
  const t = document.createElement('div');
  t.id = 'update-toast';
  t.className = 'toast update';
  t.innerHTML = `<div><b>Mise à jour ${esc(version)} prête</b><span>Redémarre pour l'installer, ça prend quelques secondes.</span></div>
    <button class="btn-play" data-act="install">Redémarrer</button>
    <button class="btn-glass" data-act="later" title="Elle s'installera à la prochaine fermeture">Plus tard</button>`;
  t.addEventListener('click', async (e) => {
    const act = e.target.closest('button') && e.target.closest('button').dataset.act;
    if (act === 'later') t.remove();
    if (act === 'install') { e.target.disabled = true; e.target.textContent = 'Installation…'; t.remove(); await installUpdateNow(); }
  });
  $('#toasts').appendChild(t);
}
if (api.onUpdateReady) {
  api.onUpdateReady(updateToast);
}

(async () => {
  render();
  const [, , fr] = await Promise.all([reload(), loadSettings(), api.getFriends()]);
  state.friends = fr;
  render();
  loadChallenges();
  loadShop();
  loadAchievements();
  refreshStats();
  setTimeout(claimLoginStreak, 2000);
  setTimeout(loadRecentNews, 2500);
  setTimeout(loadReco, 3000);
  api.onReco(() => loadReco());
  // first launch: wait for the first scan so the welcome screen can count the games
  setTimeout(maybeOnboard, state.loaded ? 600 : 4000);
})();
