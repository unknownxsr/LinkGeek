/**
 * Tracker page (like Fortnite Tracker): look up the Fortnite stats of any
 * player by name. Data comes from main (src/fortnite.js → Firebase function).
 * Valorant and Rocket League are shown as "coming soon".
 * Uses the globals of app.js: state, api, esc, render, renderSoon, go, fmtHours.
 */
const TK = {
  game: 'fortnite',
  name: '',
  accountType: 'epic',
  timeWindow: 'lifetime',
  input: 'all',
  loading: false,
  result: null,   // { data, timeWindow, accountType, cachedAt }
  error: null,    // error code from main
  recent: null,
};

const TK_TYPES = [['epic', 'Epic Games'], ['psn', 'PlayStation'], ['xbl', 'Xbox']];
const TK_WINDOWS = [['season', 'Saison actuelle'], ['lifetime', 'Depuis toujours']];
const TK_INPUTS = [['all', 'Tous'], ['keyboardMouse', 'Clavier-souris'], ['gamepad', 'Manette'], ['touch', 'Tactile']];
const TK_MODES = [['solo', 'Solo'], ['duo', 'Duo'], ['squad', 'Escouade'], ['ltm', 'Modes temporaires']];
// best "top" placement each mode keeps (fortnite-api.com fields)
const TK_TOPS = { overall: ['top10', 'Top 10'], solo: ['top10', 'Top 10'], duo: ['top5', 'Top 5'], squad: ['top3', 'Top 3'], ltm: ['top10', 'Top 10'] };

const TK_ERRORS = {
  not_signed_in: 'Connecte-toi avec Google pour utiliser le Tracker.',
  auth: 'Ta session a expiré : reconnecte-toi avec Google.',
  not_configured: 'Le mode en ligne n\'est pas configuré.',
  unavailable: 'Le Tracker n\'est pas encore activé sur le serveur Linkgeek.',
  private: 'Les stats de ce joueur sont privées. Il peut les rendre publiques dans les paramètres de confidentialité de Fortnite.',
  not_found: 'Aucun joueur Fortnite trouvé avec ce pseudo sur cette plateforme.',
  invalid_name: 'Entre un pseudo valide.',
  too_many: 'Trop de recherches d\'affilée : attends une minute.',
  busy: 'Le service de stats est surchargé. Réessaie dans un instant.',
  upstream: 'Le service de stats ne répond pas pour le moment. Réessaie dans un instant.',
  network: 'Pas de connexion au serveur. Vérifie ta connexion Internet.',
};

const tkNum = (v, digits = 0) => Number(v || 0).toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const tkPct = (v) => `${tkNum(v, 1)} %`;

async function loadTrackerRecent() {
  try { TK.recent = await api.trackerRecent(); } catch { TK.recent = []; }
  if (state.view === 'tracker') renderSoon();
}

async function trackerSearch(name) {
  const n = String(name ?? TK.name).trim();
  if (!n || TK.loading) return;
  TK.name = n;
  TK.loading = true; TK.error = null;
  render(true);
  try {
    const r = await api.trackerFortnite({ name: n, accountType: TK.accountType, timeWindow: TK.timeWindow });
    if (r && r.ok) {
      TK.result = r;
      const inputs = Object.keys(r.data.stats || {});
      if (!inputs.includes(TK.input)) TK.input = inputs.includes('all') ? 'all' : inputs[0] || 'all';
      loadTrackerRecent();
    } else {
      TK.error = (r && r.error) || 'upstream';
      TK.result = null;
    }
  } catch {
    TK.error = 'upstream';
    TK.result = null;
  } finally {
    TK.loading = false;
    if (state.view === 'tracker') render(true);
  }
}

const TK_TOP_LIST = [['top3', 'Top 3'], ['top5', 'Top 5'], ['top6', 'Top 6'], ['top10', 'Top 10'], ['top12', 'Top 12'], ['top25', 'Top 25']];
const TK_MIX = { solo: '#0a84ff', duo: '#64d2ff', squad: '#f2b92c', ltm: '#ff5d8f' };
// one emoji per mode / ranking / input so the page can be read at a glance
const TK_ICON = { solo: '👤', duo: '👥', squad: '🛡️', ltm: '⏳' };
const TK_TOP_ICON = { top3: '🥇', top5: '🥈', top6: '🥉', top10: '🔟', top12: '🏅', top25: '🎖️' };
const TK_INPUT_ICON = { all: '🌐', keyboardMouse: '⌨️', gamepad: '🎮', touch: '📱' };

function tkDate(s) {
  const t = Date.parse(s);
  return t ? new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
}

/** Section title with an emoji badge and a one-line explanation. */
function tkSection(icon, title, hint = '') {
  return `<div class="tk-sec"><span class="tk-ico">${icon}</span><div><h3 class="tk-h3">${title}</h3>${hint ? `<p class="tk-hint">${hint}</p>` : ''}</div></div>`;
}

/** Big headline figure (wins, K/D…): emoji badge, label, big number, detail and a plain-words hint. */
function tkHero(icon, label, value, sub = '', hint = '', cls = '') {
  return `<div class="tk-hero ${cls}"><div class="tk-htop"><span class="tk-ico">${icon}</span><span class="tk-tl">${label}</span></div><b class="tk-hv">${value}</b>${sub ? `<span class="tk-ts">${sub}</span>` : ''}${hint ? `<span class="tk-hh">${hint}</span>` : ''}</div>`;
}

function tkTile(icon, label, value, sub = '', bar = null) {
  return `<div class="tk-tile"><div class="tk-htop"><span class="tk-ico sm">${icon}</span><span class="tk-tl">${label}</span></div><b class="tk-tv">${value}</b>${sub ? `<span class="tk-ts">${sub}</span>` : ''}${bar != null ? `<div class="tk-bar sm"><div style="width:${Math.max(3, Math.min(100, bar))}%"></div></div>` : ''}</div>`;
}

/** One stat inside a mode card. */
function tkStat(icon, label, value, sub = '') {
  return `<div class="tk-st"><span class="tk-sl"><span class="tk-se">${icon}</span><span>${label}</span></span><b>${value}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
}

/** Card for one game mode: every figure fortnite-api.com gives for it, each with a label. */
function tkModeCard(key, label, m, bestKd) {
  const [topKey, topLabel] = TK_TOPS[key];
  const per = m.matches ? m.minutesPlayed / m.matches : 0;
  return `<div class="panel tk-mc" style="--mc:${TK_MIX[key]}">
    <div class="tk-mchead">
      <span class="tk-mico">${TK_ICON[key]}</span>
      <div class="tk-mtitle"><b>${label}</b><span><span>${tkNum(m.matches)}</span> <span>parties</span></span></div>
      ${bestKd ? '<span class="tk-badge"><span>⭐</span> <span>Meilleur K/D</span></span>' : ''}
    </div>
    <div class="tk-mgrid">
      ${tkStat('🏆', 'Victoires', tkNum(m.wins), `<span>${tkPct(m.winRate)}</span> <span>de victoires</span>`)}
      ${tkStat('⚔️', 'K/D', tkNum(m.kd, 2), m.deaths != null ? `<span>${tkNum(m.deaths)}</span> <span>morts</span>` : '')}
      ${tkStat('🎯', 'Éliminations', tkNum(m.kills), `<span>${tkNum(m.killsPerMatch, 2)}</span> <span>par partie</span>`)}
      ${tkStat('🏅', 'Meilleur classement', m[topKey] != null ? tkNum(m[topKey]) : '—', m[topKey] != null ? `<span>${topLabel}</span>` : '')}
      ${tkStat('⏱️', 'Temps de jeu', m.minutesPlayed ? fmtHours(m.minutesPlayed * 60) : '—', per >= 1 ? `<span>${tkNum(per, 0)}</span> <span>min / partie</span>` : '')}
    </div>
  </div>`;
}

function tkResult() {
  const r = TK.result;
  const d = r.data;
  const stats = d.stats || {};
  const inputs = TK_INPUTS.filter(([k]) => stats[k]);
  const s = stats[TK.input] || stats.all || {};
  const o = s.overall;
  const bp = d.battlePass;
  const type = (TK_TYPES.find(([k]) => k === r.accountType) || TK_TYPES[0])[1];
  const head = `<div class="panel tk-player">
    <div class="tk-avatar">${esc((d.account.name || '?').charAt(0).toUpperCase())}</div>
    <div class="tk-pinfo">
      <b class="tk-pname" translate="no">${esc(d.account.name)}</b>
      <span class="tk-pmeta"><span class="tk-chip"><span>🕹️</span><span>${type}</span></span><span class="tk-chip"><span>${r.timeWindow === 'season' ? '🗓️' : '♾️'}</span><span>${r.timeWindow === 'season' ? 'Saison actuelle' : 'Depuis toujours'}</span></span>${o && o.lastModified && tkDate(o.lastModified) ? `<span class="tk-chip"><span>🕒</span><span>Dernière partie</span> <span>${tkDate(o.lastModified)}</span></span>` : ''}</span>
    </div>
    ${bp ? `<div class="tk-bp"><span><span>🎟️</span> <span>Passe de combat</span></span><b>Niveau <i>${tkNum(bp.level)}</i></b><div class="tk-bar"><div style="width:${Math.max(0, Math.min(100, bp.progress))}%"></div></div></div>` : ''}
  </div>`;
  if (!o) {
    return `${head}<div class="empty tk-empty"><b>Aucune partie sur cette période</b>Essaie « Depuis toujours » ou une autre plateforme.</div>`;
  }
  const modeKeys = TK_MODES.filter(([k]) => s[k]);
  const tops = TK_TOP_LIST.filter(([k]) => o[k] > 0);
  const maxTop = Math.max(1, ...tops.map(([k]) => o[k]));
  const mixTotal = modeKeys.reduce((n, [k]) => n + (s[k].matches || 0), 0);
  const mix = mixTotal ? `<div class="panel tk-mix">
      <div class="tk-mixhead"><b><span>🍰</span> <span>Répartition des parties</span></b></div>
      <div class="tk-mixbar">${modeKeys.map(([k, l]) => `<i style="width:${(s[k].matches / mixTotal) * 100}%;background:${TK_MIX[k]}" title="${esc(l)}"></i>`).join('')}</div>
      <div class="tk-mixleg">${modeKeys.map(([k, l]) => `<span><i style="background:${TK_MIX[k]}"></i>${l} <b>${tkNum((s[k].matches / mixTotal) * 100, 0)} %</b></span>`).join('')}</div>
    </div>` : '';
  // "At a glance": the three things a player cares about, in plain words
  const bestKd = modeKeys.length > 1 ? modeKeys.reduce((a, b) => (s[b[0]].kd > s[a[0]].kd ? b : a))[0] : null;
  const played = modeKeys.length > 1 ? modeKeys.reduce((a, b) => (s[b[0]].matches > s[a[0]].matches ? b : a)) : null;
  const rated = modeKeys.filter(([k]) => s[k].matches >= 20);
  const bestWin = rated.length > 1 ? rated.reduce((a, b) => (s[b[0]].winRate > s[a[0]].winRate ? b : a)) : null;
  const insights = [
    o.wins ? `<div class="tk-ins"><span class="tk-ie">🍀</span><div><span>Une victoire toutes les</span> <b>${tkNum(o.matches / o.wins, 0)}</b> <span>parties</span></div></div>` : '',
    played ? `<div class="tk-ins"><span class="tk-ie">🎮</span><div><span>Mode le plus joué</span> <b>${played[1]}</b></div></div>` : '',
    bestWin ? `<div class="tk-ins"><span class="tk-ie">👑</span><div><span>Meilleur taux de victoire</span> <b>${bestWin[1]}</b> <em>${tkPct(s[bestWin[0]].winRate)}</em></div></div>` : '',
  ].filter(Boolean);
  const perfTiles = [
    o.score ? tkTile('💯', 'Score', tkNum(o.score), o.scorePerMatch ? `<span>${tkNum(o.scorePerMatch, 1)}</span> <span>par partie</span>` : '') : '',
    o.playersOutlived ? tkTile('🛡️', 'Joueurs survécus', tkNum(o.playersOutlived), o.matches ? `<span>${tkNum(o.playersOutlived / o.matches, 1)}</span> <span>par partie</span>` : '') : '',
    o.deaths != null ? tkTile('💀', 'Morts', tkNum(o.deaths), o.matches ? `<span>${tkNum(o.deaths / o.matches, 2)}</span> <span>par partie</span>` : '') : '',
    o.minutesPlayed ? tkTile('⏱️', 'Temps de jeu', fmtHours(o.minutesPlayed * 60), o.matches ? `<span>${tkNum(o.minutesPlayed / o.matches, 0)}</span> <span>min / partie</span>` : '') : '',
  ].join('');
  return `${head}
    ${inputs.length > 1 ? `<div class="segmented sm tk-inputs">${inputs.map(([k, l]) => `<button class="${TK.input === k ? 'active' : ''}" data-tk-input="${k}"><span class="tk-be">${TK_INPUT_ICON[k] || ''}</span><span>${l}</span></button>`).join('')}</div>` : ''}
    ${insights.length ? `<div class="tk-insights">${insights.join('')}</div>` : ''}
    <div class="tk-heroes">
      ${tkHero('🏆', 'Victoires', tkNum(o.wins), `<span>${tkPct(o.winRate)}</span> <span>de victoires</span>`, 'Parties terminées à la 1re place', 'win')}
      ${tkHero('⚔️', 'K/D', tkNum(o.kd, 2), `<span>${tkNum(o.deaths)}</span> <span>morts</span>`, 'Éliminations pour chaque mort', 'kd')}
      ${tkHero('🎯', 'Éliminations', tkNum(o.kills), `<span>${tkNum(o.killsPerMatch, 2)}</span> <span>par partie</span>`, 'Joueurs éliminés au total', 'kills')}
      ${tkHero('🎮', 'Parties', tkNum(o.matches), o.minutesPlayed ? `<span>${fmtHours(o.minutesPlayed * 60)}</span> <span>de jeu</span>` : '', 'Parties jouées au total', 'games')}
    </div>
    ${tops.length ? `${tkSection('🏅', 'Classements', 'Combien de fois tu as fini parmi les meilleurs')}
    <div class="tk-tiles">${tops.map(([k, l]) => tkTile(TK_TOP_ICON[k], l, tkNum(o[k]), o.matches ? `<span>${tkPct((o[k] / o.matches) * 100)}</span> <span>des parties</span>` : '', (o[k] / maxTop) * 100)).join('')}</div>` : ''}
    ${perfTiles ? `${tkSection('📈', 'Performance', 'Le détail de ton style de jeu')}
    <div class="tk-tiles">${perfTiles}</div>` : ''}
    ${modeKeys.length ? `${tkSection('🎲', 'Par mode de jeu', 'Tes résultats pour chaque façon de jouer')}
    <div class="tk-mcards">${modeKeys.map(([k, l]) => tkModeCard(k, l, s[k], k === bestKd)).join('')}</div>
    ${modeKeys.length > 1 ? mix : ''}` : ''}`;
}

function viewTracker() {
  if (TK.recent === null) { TK.recent = []; loadTrackerRecent(); }
  const games = `<div class="segmented tk-games">
    <button class="active" data-tk-game="fortnite">Fortnite</button>
    <button disabled title="Bientôt disponible">Valorant <span class="tk-soon">Bientôt</span></button>
    <button disabled title="Bientôt disponible">Rocket League <span class="tk-soon">Bientôt</span></button>
  </div>`;
  const form = `<form class="panel tk-form" id="tk-form">
    <div class="tk-frow">
      <input class="ep-input" id="tk-name" placeholder="Pseudo Fortnite" maxlength="64" spellcheck="false" autocomplete="off" value="${esc(TK.name)}">
      <select class="select" id="tk-type" aria-label="Plateforme">${TK_TYPES.map(([k, l]) => `<option value="${k}"${TK.accountType === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <button class="btn-play sm" type="submit"${TK.loading ? ' disabled' : ''}>${TK.loading ? 'Recherche…' : 'Rechercher'}</button>
    </div>
    <div class="tk-fopts">
      <div class="segmented sm">${TK_WINDOWS.map(([k, l]) => `<button type="button" class="${TK.timeWindow === k ? 'active' : ''}" data-tk-window="${k}">${l}</button>`).join('')}</div>
      ${TK.recent && TK.recent.length ? `<div class="tk-recent"><span>Récents :</span>${TK.recent.map((x, i) => `<button type="button" class="tk-chip tk-rchip" data-tk-recent="${i}" translate="no">${esc(x.name)}</button>`).join('')}<button type="button" class="tk-clear" data-tk-clear title="Effacer les recherches récentes">Effacer</button></div>` : ''}
    </div>
  </form>`;
  let body = '';
  if (TK.loading && !TK.result) body = '<div class="empty tk-empty"><b>Recherche…</b></div>';
  else if (TK.error) {
    const needSettings = ['not_signed_in', 'auth', 'not_configured'].includes(TK.error);
    body = `<div class="empty tk-empty tk-err"><b>${TK_ERRORS[TK.error] || TK_ERRORS.upstream}</b>${needSettings ? '<br><button class="btn-play sm" data-tk-settings>Ouvrir les paramètres</button>' : ''}</div>`;
  } else if (TK.result) body = tkResult();
  else {
    body = `<div class="empty tk-empty"><b>Cherche un joueur</b>Tape son pseudo Epic, PlayStation ou Xbox pour voir ses victoires, son K/D, ses meilleurs classements et ses stats par mode.<br>Ses stats doivent être publiques dans Fortnite.</div>`;
  }
  return `<div class="page tk-page${TK.loading ? ' tk-busy' : ''}">
    <div class="page-head"><div><h1>Tracker</h1><div class="sub">Les stats de n'importe quel joueur, comme sur Fortnite Tracker</div></div></div>
    ${games}
    ${form}
    ${body}
    <div class="tk-foot">Données : fortnite-api.com · Linkgeek n'est pas affilié à Epic Games.</div>
  </div>`;
}

document.addEventListener('submit', (e) => {
  if (e.target.id !== 'tk-form') return;
  e.preventDefault();
  const i = document.getElementById('tk-name');
  trackerSearch(i ? i.value : TK.name);
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'tk-type') TK.accountType = e.target.value;
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'tk-name') TK.name = e.target.value; // kept when the page redraws
});

document.addEventListener('click', (e) => {
  if (state.view !== 'tracker') return;
  const w = e.target.closest('[data-tk-window]');
  if (w) {
    TK.timeWindow = w.dataset.tkWindow;
    if (TK.result || TK.error) trackerSearch(); else render(true);
    return;
  }
  const inp = e.target.closest('[data-tk-input]');
  if (inp) { TK.input = inp.dataset.tkInput; render(true); return; }
  const rc = e.target.closest('[data-tk-recent]');
  if (rc) {
    const x = (TK.recent || [])[Number(rc.dataset.tkRecent)];
    if (x) { TK.accountType = x.accountType; trackerSearch(x.name); }
    return;
  }
  if (e.target.closest('[data-tk-clear]')) {
    api.trackerClearRecent().then((r) => { TK.recent = r || []; render(true); }).catch(() => {});
    return;
  }
  if (e.target.closest('[data-tk-settings]')) go('settings');
});
