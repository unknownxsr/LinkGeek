/**
 * Tracker page (like Fortnite Tracker): look up the Fortnite stats of any
 * player by name. Data comes from main (src/fortnite.js → Firebase function).
 * Valorant and Rocket League are shown as "coming soon".
 * « Classé » (ranks) comes from another service: it loads on its own, and only this section shows its errors.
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
  rk: null,       // ranked mode of the player shown: { id, loading } then { id, data } or { id, error }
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

/** « Mes stats » (or a friend's linked Epic account): search by the verified Epic account id. */
function trackerSearchAccount(acc) {
  if (!acc || !acc.id) return;
  TK.accountId = acc.id;
  TK.accountType = 'epic';
  return trackerSearch(acc.name || TK.name);
}

async function trackerSearch(name) {
  const n = String(name ?? TK.name).trim();
  if (!n || TK.loading) return;
  TK.name = n;
  TK.loading = true; TK.error = null;
  render(true);
  try {
    const q = { name: n, accountType: TK.accountType, timeWindow: TK.timeWindow };
    if (TK.accountId) q.accountId = TK.accountId;
    const r = await api.trackerFortnite(q);
    if (r && r.ok) {
      TK.result = r;
      loadTrackerRanked(r.data.account && r.data.account.id);
      const inputs = Object.keys(r.data.stats || {});
      if (!inputs.includes(TK.input)) TK.input = inputs.includes('all') ? 'all' : inputs[0] || 'all';
      loadTrackerRecent();
    } else {
      TK.error = (r && r.error) || 'upstream';
      TK.result = null; TK.rk = null;
    }
  } catch {
    TK.error = 'upstream';
    TK.result = null; TK.rk = null;
  } finally {
    TK.loading = false;
    if (state.view === 'tracker') render(true);
  }
}

/* ---- « Classé »: ranks of the current season (api-fortnite.com, main: src/fortnite.js → fortniteRanked) ---- */
// name shown, file in assets/ranks, colour behind the badge (some badges are nearly black)
const TKR_RANKS = {
  Bronze: ['Bronze', 'bronze', '#b0611f'], Silver: ['Argent', 'argent', '#6a659f'], Gold: ['Or', 'or', '#9c7510'], Platinum: ['Platine', 'platine', '#1c8a86'],
  Diamond: ['Diamant', 'diamant', '#3b68c9'], Elite: ['Élite', 'elite', '#5c4277'], Champion: ['Champion', 'champion', '#b3411f'], Unreal: ['Unreal', 'unreal', '#1b93b8'],
};
const TKR_ORDER = Object.keys(TKR_RANKS);
const TKR_REST = 'Le reste du Tracker fonctionne normalement.';
const TKR_ERRORS = { // [message, detail, « Réessayer »]
  down: ['Les rangs ne répondent pas pour le moment', TKR_REST, true],
  unavailable: ['Les rangs ne sont pas encore activés sur le serveur Linkgeek', TKR_REST, false],
  private: ['Les rangs de ce joueur ne sont pas visibles', 'Il garde ses stats privées dans Fortnite.', false],
  quota: ['Trop de recherches de rangs aujourd\'hui', 'Les rangs reviennent dans quelques heures. Le reste du Tracker fonctionne normalement.', false],
  too_many: ['Trop de recherches de rangs d\'affilée', 'Réessaie un peu plus tard.', true],
  not_found: ['Aucun rang trouvé pour ce joueur', '', false],
};

/** 'Elite III' → { key: 'Elite', div: 3 }; div 0 without a division (Unreal). Null when the rank is not known. */
function tkrRank(s) {
  const m = String(s || '').match(/^([A-Z][a-z]+)(?: (I{1,3}))?$/);
  return m && TKR_RANKS[m[1]] ? { key: m[1], div: m[2] ? m[2].length : 0 } : null;
}
/** The rank just above, or null at the top. */
function tkrNext(r) {
  if (r.div && r.div < 3) return { key: r.key, div: r.div + 1 };
  const key = TKR_ORDER[TKR_ORDER.indexOf(r.key) + 1];
  return key ? { key, div: key !== 'Unreal' && r.div ? 1 : 0 } : null;
}
const tkrName = (r) => `<span>${TKR_RANKS[r.key][0]}</span>${r.div ? ` <span translate="no">${'I'.repeat(r.div)}</span>` : ''}`;
const tkrBadge = (r) => (r
  ? `<span class="tkr-tile" style="--c:${TKR_RANKS[r.key][2]}"><img src="../assets/ranks/${TKR_RANKS[r.key][1]}${r.key === 'Unreal' ? '' : `-${r.div || 1}`}.webp" alt=""></span>`
  : '<span class="tkr-tile none"><img src="../assets/ranks/non-classe.png" alt=""></span>');

function tkrCard(m) {
  const r = tkrRank(m.rank);
  const best = r && m.best !== m.rank ? tkrRank(m.best) : null;
  const next = r && m.progress != null ? tkrNext(r) : null;
  const pct = next ? Math.max(0, Math.min(100, Math.round(m.progress * 100))) : 0;
  let sub = '';
  if (!r) sub = m.played ? 'Pas encore de rang cette saison' : 'Aucune partie classée cette saison';
  else if (next) sub = `<span>${pct} %</span> <span>vers</span> ${tkrName(next)}`;
  else if (r.key === 'Unreal' && m.unreal) sub = `<span>Place en Unreal :</span> <span>${tkNum(m.unreal)}</span>`;
  const st = r && m.stats;
  return `<div class="panel tkr-card${r ? '' : ' off'}">
    <div class="tkr-mode"><span translate="no">${esc(m.name)}</span>${best ? `<small><span>Meilleur :</span> ${tkrName(best)}</small>` : ''}</div>
    <div class="tkr-row">${tkrBadge(r)}<div><b>${r ? tkrName(r) : 'Non classé'}</b>${sub ? `<span class="tkr-sub">${sub}</span>` : ''}</div></div>
    ${next ? `<div class="tkr-bar"><i style="width:${pct}%"></i></div>` : ''}
    ${st ? `<div class="tkr-st"><div><span>Victoires</span><b>${tkNum(st.wins)}</b></div><div title="K/D calculé : éliminations divisées par les parties perdues"><span>K/D</span><b>${tkNum(st.kd, 2)}</b></div><div><span>Parties</span><b>${tkNum(st.matches)}</b></div></div>` : ''}
    ${r && m.late ? '<div class="tkr-st late">Victoires et K/D indisponibles pour le moment</div>' : ''}
  </div>`;
}

function tkRanked() {
  const k = TK.rk;
  if (!k) return '';
  let body; let side = '';
  if (k.loading) { side = 'Recherche…'; body = `<div class="tkr-grid" aria-hidden="true">${'<div class="panel tkr-card ghost"></div>'.repeat(3)}</div>`; }
  else if (k.data && k.data.modes.length) {
    if (k.data.since) side = `<span>Saison Battle Royale commencée le</span> <span>${new Date(k.data.since).toLocaleDateString(window.linkgeekLocale ? window.linkgeekLocale() : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</span>`;
    body = `<div class="tkr-grid">${k.data.modes.map(tkrCard).join('')}</div>`;
  } else {
    const [t, d, retry] = TKR_ERRORS[k.data ? 'not_found' : k.error] || TKR_ERRORS.down;
    body = `<div class="panel tkr-err"><div><b>${t}</b>${d ? `<span>${d}</span>` : ''}</div>${retry ? '<button class="ghost sm" data-tk-ranked>Réessayer</button>' : ''}</div>`;
  }
  return `<section class="tkr" id="tk-ranked" aria-busy="${!!k.loading}"><div class="tkr-top"><h2>Classé</h2><span class="tkr-side" role="status">${side}</span></div>${body}</section>`;
}

/** Loads the ranks of an account; the rest of the page does not wait for them. */
async function loadTrackerRanked(accountId) {
  const id = String(accountId || '').toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(id)) { TK.rk = null; return; }
  if (TK.rk && TK.rk.id === id && (TK.rk.loading || (TK.rk.data && Date.now() - TK.rk.at < 120000))) return; // same player, other period
  const mine = TK.rk = { id, loading: true };
  let r = null;
  try { r = await api.trackerRanked({ accountId: id }); } catch { /* shown as an error below */ }
  if (TK.rk !== mine) return; // another player was searched meanwhile
  TK.rk = r && r.ok ? { id, at: Date.now(), data: r } : { id, error: (r && r.error) || 'upstream' };
  tkrDraw();
}
/** Only this section is redrawn: the name being typed and the scroll do not move. */
function tkrDraw() {
  const el = document.getElementById('tk-ranked');
  if (el && state.view === 'tracker') el.outerHTML = tkRanked();
}

// Tops counted by fortnite-api.com: two for each mode, never the same ones (none for the temporary modes)
const TK_MODE_TOPS = { solo: [10, 25], duo: [5, 12], squad: [3, 6] };
const TK_MIX = { solo: '#0a84ff', duo: '#64d2ff', squad: '#f2b92c', ltm: '#ff5d8f' };
// Icons of the page: solid drawings like the menu of the app, one icon = one meaning (styles: .tki in styles.css).
// .tk2 = second, lighter tone; .tkl = drawn with a line; .tkr = rounded corners.
const TKI = {
  trophy: '<g class="tk2"><path class="tkl" stroke-width="1.8" d="M5 5.6H3.2v1.2a3.6 3.6 0 0 0 2.5 3.5M19 5.6h1.8v1.2a3.6 3.6 0 0 1-2.5 3.5"/></g><path d="M7.2 3h9.6a.8.8 0 0 1 .8.8v5.4a5.6 5.6 0 0 1-4.3 5.4V17h2.5a1.6 1.6 0 0 1 1.6 1.6V20a1 1 0 0 1-1 1H7.6a1 1 0 0 1-1-1v-1.4A1.6 1.6 0 0 1 8.2 17h2.5v-2.4a5.6 5.6 0 0 1-4.3-5.4V3.8a.8.8 0 0 1 .8-.8z"/>',
  swords: '<g class="tk2"><path transform="translate(12 12) rotate(45)" d="M0-13.2 1.7-10.8V-2.6h-3.4v-8.2zM-1.7 2.6h3.4v1.6h-3.4zM-3.5 4.2h7a1.1 1.1 0 0 1 0 2.2H1.3V9.3a1.8 1.8 0 1 1-2.6 0V6.4h-2.2a1.1 1.1 0 0 1 0-2.2z"/></g><path transform="translate(12 12) rotate(-45)" d="M0-13.2 1.7-10.8V4.2h-3.4v-15zM-3.5 4.2h7a1.1 1.1 0 0 1 0 2.2H1.3V9.3a1.8 1.8 0 1 1-2.6 0V6.4h-2.2a1.1 1.1 0 0 1 0-2.2z"/>',
  crosshair: '<g class="tk2"><path d="M9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0z"/></g><path d="M3.6 12a8.4 8.4 0 1 0 16.8 0a8.4 8.4 0 1 0 -16.8 0zM6.4 12a5.6 5.6 0 1 0 11.2 0a5.6 5.6 0 1 0 -11.2 0z"/><path class="tkl" stroke-width="2.6" d="M12 2v4.2M12 17.8V22M2 12h4.2M17.8 12H22"/>',
  games: '<path d="M7.4 6.2h9.2a5.4 5.4 0 0 1 5.3 4.4l.9 4.9a3 3 0 0 1-5.3 2.4l-1.6-2H8.1l-1.6 2a3 3 0 0 1-5.3-2.4l.9-4.9a5.4 5.4 0 0 1 5.3-4.4zM7.2 8.7v1.6H5.6v1.5h1.6v1.6h1.5v-1.6h1.6v-1.5H8.7V8.7zM13.85 12.3a1.15 1.15 0 1 0 2.3 0a1.15 1.15 0 1 0 -2.3 0zM16.45 9.8a1.15 1.15 0 1 0 2.3 0a1.15 1.15 0 1 0 -2.3 0z"/>',
  award: '<g class="tk2"><path d="M7.2 15.4 5.8 21.2a.6.6 0 0 0 .9.7L12 19l5.3 2.9a.6.6 0 0 0 .9-.7l-1.4-5.8a8.3 8.3 0 0 1-9.6 0z"/></g><path d="M5.4 8.8a6.6 6.6 0 1 0 13.2 0a6.6 6.6 0 1 0 -13.2 0zM12 4.9L13.03 7.38L15.71 7.59L13.66 9.34L14.29 11.96L12 10.55L9.71 11.96L10.34 9.34L8.29 7.59L10.97 7.38z"/>',
  trend: '<g class="tk2"><path d="M3 19.2l5.8-5.6 4 4 7.9-7.9v9.5a1.8 1.8 0 0 1-1.8 1.8H4.3A1.3 1.3 0 0 1 3 19.7z"/></g><path class="tkl" stroke-width="2.8" d="M3.2 14.6l5.6-5.6 4 4 7-7M14.6 5.2h6v6"/>',
  modes: '<g class="tk2"><path d="M14.9 3.2h3.9a2 2 0 0 1 2 2v3.9a2 2 0 0 1-2 2h-3.9a2 2 0 0 1-2-2V5.2a2 2 0 0 1 2-2zM5.2 12.9h3.9a2 2 0 0 1 2 2v3.9a2 2 0 0 1-2 2H5.2a2 2 0 0 1-2-2v-3.9a2 2 0 0 1 2-2z"/></g><path d="M5.2 3.2h3.9a2 2 0 0 1 2 2v3.9a2 2 0 0 1-2 2H5.2a2 2 0 0 1-2-2V5.2a2 2 0 0 1 2-2zM14.9 12.9h3.9a2 2 0 0 1 2 2v3.9a2 2 0 0 1-2 2h-3.9a2 2 0 0 1-2-2v-3.9a2 2 0 0 1 2-2z"/>',
  star: '<path class="tkr" stroke-width="1.8" d="M12 3.5L14.53 9.22L20.75 9.86L16.09 14.03L17.41 20.14L12 17L6.59 20.14L7.91 14.03L3.25 9.86L9.47 9.22z"/>',
  shield: '<path d="M11.4 2.3a1.7 1.7 0 0 1 1.2 0l6.8 2.5a1.7 1.7 0 0 1 1.1 1.6v4.9c0 5-3.3 8.5-7.9 10.4a1.6 1.6 0 0 1-1.2 0c-4.6-1.9-7.9-5.4-7.9-10.4V6.4a1.7 1.7 0 0 1 1.1-1.6zM7.7 11.9l3.5 3.5 5.7-5.7-1.7-1.7-4 4-1.8-1.8z"/>',
  skull: '<path d="M12 2.5a8.7 8.7 0 0 0-5.6 15.3v2a1.7 1.7 0 0 0 1.7 1.7h1.3v-2.3h1.7v2.3h1.8v-2.3h1.7v2.3h1.3a1.7 1.7 0 0 0 1.7-1.7v-2A8.7 8.7 0 0 0 12 2.5zM6.7 11.3a2 2 0 1 0 4 0a2 2 0 1 0 -4 0zM13.3 11.3a2 2 0 1 0 4 0a2 2 0 1 0 -4 0z"/>',
  clock: '<path d="M2.7 12a9.3 9.3 0 1 0 18.6 0a9.3 9.3 0 1 0 -18.6 0zM10.8 6.6v6l4.2 2.7 1.2-1.9-3-1.9V6.6z"/>',
  crown: '<g class="tk2"><path d="M5.2 18.7h13.6a1 1 0 0 1 1 1v.5a1 1 0 0 1-1 1H5.2a1 1 0 0 1-1-1v-.5a1 1 0 0 1 1-1z"/></g><path class="tkr" stroke-width="1.6" d="M3.2 7.1l4.7 3.3L12 4.1l4.1 6.3 4.7-3.3-1.6 9.2H4.8z"/>',
  pie: '<g class="tk2"><path d="M13 2.9a.9.9 0 0 1 1-.9 8.7 8.7 0 0 1 8 8 .9.9 0 0 1-.9 1H14a1 1 0 0 1-1-1z"/></g><path d="M10.3 4.4a.9.9 0 0 0-1.1-.9A9 9 0 1 0 20.5 14.8a.9.9 0 0 0-.9-1.1h-8.3a1 1 0 0 1-1-1z"/>',
  ticket: '<path d="M4.2 5h15.6A1.9 1.9 0 0 1 21.7 6.9v2.3a.7.7 0 0 1-.5.7 2.2 2.2 0 0 0 0 4.2.7.7 0 0 1 .5.7v2.3a1.9 1.9 0 0 1-1.9 1.9H4.2a1.9 1.9 0 0 1-1.9-1.9v-2.3a.7.7 0 0 1 .5-.7 2.2 2.2 0 0 0 0-4.2.7.7 0 0 1-.5-.7V6.9A1.9 1.9 0 0 1 4.2 5zM13.7 7.3v2.3h1.7V7.3zM13.7 10.9v2.3h1.7v-2.3zM13.7 14.5v2.3h1.7v-2.3z"/>',
  platform: '<g class="tk2"><path d="M10 17h4v2.2h2a1 1 0 0 1 0 2.1H8a1 1 0 0 1 0-2.1h2z"/></g><path d="M4.7 3.5h14.6a2.4 2.4 0 0 1 2.4 2.4v8.7a2.4 2.4 0 0 1-2.4 2.4H4.7a2.4 2.4 0 0 1-2.4-2.4V5.9a2.4 2.4 0 0 1 2.4-2.4z"/>',
  season: '<g class="tk2"><path d="M7 2.4a1.1 1.1 0 0 1 2.2 0v1.7h5.6V2.4a1.1 1.1 0 0 1 2.2 0v1.7h1.3a2.5 2.5 0 0 1 2.5 2.5V9H3.2V6.6a2.5 2.5 0 0 1 2.5-2.5H7z"/></g><path d="M3.2 10.8h17.6v7.8a2.5 2.5 0 0 1-2.5 2.5H5.7a2.5 2.5 0 0 1-2.5-2.5zM7 13.3v2.4h2.4v-2.4z"/>',
  always: '<path class="tkl" stroke-width="2.9" d="M12 12c-1.9-2.7-3.7-4-5.7-4a4 4 0 1 0 0 8c2 0 3.8-1.3 5.7-4zm0 0c1.9 2.7 3.7 4 5.7 4a4 4 0 0 0 0-8c-2 0-3.8 1.3-5.7 4z"/>',
  solo: '<path d="M7.5 7.4a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0zM3.9 20.6a8.1 6.9 0 0 1 16.2 0v.4a.8.8 0 0 1-.8.8H4.7a.8.8 0 0 1-.8-.8z"/>',
  duo: '<g class="tk2"><path d="M14.2 11.3a3.7 3.7 0 1 0 0-6.7 5.9 5.9 0 0 1 0 6.7zM17.5 21h4a.8.8 0 0 0 .8-.8 6.3 6.3 0 0 0-7.2-6.2 8.6 8.6 0 0 1 2.4 6z"/></g><path d="M4.7 8a3.9 3.9 0 1 0 7.8 0a3.9 3.9 0 1 0 -7.8 0zM1.7 19.9a6.9 6.5 0 0 1 13.8 0v.3a.8.8 0 0 1-.8.8H2.5a.8.8 0 0 1-.8-.8z"/>',
  squad: '<g class="tk2"><path d="M5.3 4a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0 -4.6 0zM14.1 4a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0 -4.6 0zM3.5 10.7a4.1 3.5 0 0 1 8.2 0zM12.3 10.7a4.1 3.5 0 0 1 8.2 0z"/></g><path d="M5.1 14.6a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0zM13.9 14.6a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0zM3.2 21.5a4.4 3.6 0 0 1 8.8 0zM12 21.5a4.4 3.6 0 0 1 8.8 0z"/>',
  ltm: '<path d="M6.2 2.3h11.6a1.2 1.2 0 0 1 0 2.4h-.4v1.9a5 5 0 0 1-2 4L13.5 12l1.9 1.4a5 5 0 0 1 2 4v1.9h.4a1.2 1.2 0 0 1 0 2.4H6.2a1.2 1.2 0 0 1 0-2.4h.4v-1.9a5 5 0 0 1 2-4L10.5 12 8.6 10.6a5 5 0 0 1-2-4V4.7h-.4a1.2 1.2 0 0 1 0-2.4zM12 14.6l-2.1 1.6a2.5 2.5 0 0 0-1 2v.6h6.2v-.6a2.5 2.5 0 0 0-1-2z"/>',
  all: '<g class="tk2"><path d="M9 3.1a9.3 9.3 0 0 0-6.2 7.5h3.7A15.5 15.5 0 0 1 9 3.1zM15 3.1a15.5 15.5 0 0 1 2.5 7.5h3.7A9.3 9.3 0 0 0 15 3.1zM2.8 13.4A9.3 9.3 0 0 0 9 20.9a15.5 15.5 0 0 1-2.5-7.5zM17.5 13.4a15.5 15.5 0 0 1-2.5 7.5 9.3 9.3 0 0 0 6.2-7.5z"/></g><path d="M12 2.7c1.8 1.9 3 4.7 3.3 7.9H8.7C9 7.4 10.2 4.6 12 2.7zM8.7 13.4h6.6c-.3 3.2-1.5 6-3.3 7.9-1.8-1.9-3-4.7-3.3-7.9z"/>',
  keyboardMouse: '<path d="M4.2 5.5h15.6a2.3 2.3 0 0 1 2.3 2.3v8.4a2.3 2.3 0 0 1-2.3 2.3H4.2a2.3 2.3 0 0 1-2.3-2.3V7.8a2.3 2.3 0 0 1 2.3-2.3zM5.2 8.6v2.2h2.2V8.6zM9.1 8.6v2.2h2.2V8.6zM13 8.6v2.2h2.2V8.6zM16.8 8.6v2.2H19V8.6zM7.6 13.2v2.2h8.8v-2.2z"/>',
  gamepad: '<path d="M9.9 2.7h4.2a1.4 1.4 0 0 1 1.4 1.4v4.4h4.4a1.4 1.4 0 0 1 1.4 1.4v4.2a1.4 1.4 0 0 1-1.4 1.4h-4.4v4.4a1.4 1.4 0 0 1-1.4 1.4H9.9a1.4 1.4 0 0 1-1.4-1.4v-4.4H4.1a1.4 1.4 0 0 1-1.4-1.4V9.9a1.4 1.4 0 0 1 1.4-1.4h4.4V4.1a1.4 1.4 0 0 1 1.4-1.4zM10.3 12a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0z"/>',
  touch: '<path d="M8.5 1.9h7a2.5 2.5 0 0 1 2.5 2.5v15.2a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 6 19.6V4.4a2.5 2.5 0 0 1 2.5-2.5zM10.5 18v1.8h3V18z"/>',
};
const tkI = (k) => (TKI[k] ? `<svg class="tki" viewBox="0 0 24 24" aria-hidden="true">${TKI[k]}</svg>` : '');

function tkDate(s) {
  const t = Date.parse(s);
  return t ? new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
}

/** Section title with an icon and a one-line explanation. */
function tkSection(icon, title, hint = '') {
  return `<div class="tk-sec"><span class="tk-ico">${tkI(icon)}</span><div><h3 class="tk-h3">${title}</h3>${hint ? `<p class="tk-hint">${hint}</p>` : ''}</div></div>`;
}

/** Big headline figure (wins, K/D…): icon, label, big number, detail and a plain-words hint. */
function tkHero(icon, label, value, sub = '', hint = '', cls = '') {
  return `<div class="tk-hero ${cls}"><div class="tk-htop"><span class="tk-ico">${tkI(icon)}</span><span class="tk-tl">${label}</span></div><b class="tk-hv">${value}</b>${sub ? `<span class="tk-ts">${sub}</span>` : ''}${hint ? `<span class="tk-hh">${hint}</span>` : ''}</div>`;
}

function tkTile(icon, label, value, sub = '') {
  return `<div class="tk-tile"><div class="tk-htop"><span class="tk-ico sm">${tkI(icon)}</span><span class="tk-tl">${label}</span></div><b class="tk-tv">${value}</b>${sub ? `<span class="tk-ts">${sub}</span>` : ''}</div>`;
}

/** One stat inside a mode card. */
function tkStat(icon, label, value, sub = '') {
  return `<div class="tk-st"><span class="tk-sl"><span class="tk-se">${tkI(icon)}</span><span>${label}</span></span><b>${value}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
}

/** Tops of a mode that the stats really hold: a missing one is left out, never shown as 0. */
const tkTopsOf = (key, m) => (TK_MODE_TOPS[key] || []).filter((n) => m['top' + n] != null);

/** « Classements »: the two Tops of a mode, next to the matches played in this mode (a Top only exists in its own mode). */
function tkTopCard(key, label, m) {
  return `<div class="panel tkt-card">
    <div class="tk-mchead"><span class="tk-mico">${tkI(key)}</span><div class="tk-mtitle"><b>${label}</b><span><span>${tkNum(m.matches)}</span> <span>parties</span></span></div></div>
    <div class="tkt-g">${tkTopsOf(key, m).map((n) => {
    const v = m['top' + n]; const pct = Math.min(100, (v / m.matches) * 100); const every = v ? Math.round(m.matches / v) : 0;
    const sub = !v ? 'Pas encore' : every > 1 ? `1 partie sur ${tkNum(every)}` : `<span>${tkPct(pct)}</span> <span>des parties</span>`;
    return `<div><span class="tkt-l">Top ${n}</span><b>${tkNum(v)}</b><span class="tkt-s">${sub}</span><div class="tkt-b"><i style="width:${pct.toFixed(1)}%"></i></div></div>`;
  }).join('')}</div>
  </div>`;
}

/** Card for one game mode: every figure fortnite-api.com gives for it, each with a label. */
function tkModeCard(key, label, m, bestKd) {
  const [topKey, topLabel] = TK_TOPS[key];
  const per = m.matches ? m.minutesPlayed / m.matches : 0;
  return `<div class="panel tk-mc" style="--mc:${TK_MIX[key]}">
    <div class="tk-mchead">
      <span class="tk-mico">${tkI(key)}</span>
      <div class="tk-mtitle"><b>${label}</b><span><span>${tkNum(m.matches)}</span> <span>parties</span></span></div>
      ${bestKd ? `<span class="tk-badge">${tkI('swords')}<span>Meilleur K/D</span></span>` : ''}
    </div>
    <div class="tk-mgrid">
      ${tkStat('trophy', 'Victoires', tkNum(m.wins), `<span>${tkPct(m.winRate)}</span> <span>de victoires</span>`)}
      ${tkStat('swords', 'K/D', tkNum(m.kd, 2), m.deaths != null ? `<span>${tkNum(m.deaths)}</span> <span>morts</span>` : '')}
      ${tkStat('crosshair', 'Éliminations', tkNum(m.kills), `<span>${tkNum(m.killsPerMatch, 2)}</span> <span>par partie</span>`)}
      ${tkStat('award', 'Meilleur classement', m[topKey] != null ? tkNum(m[topKey]) : '—', m[topKey] != null ? `<span>${topLabel}</span>` : '')}
      ${tkStat('clock', 'Temps de jeu', m.minutesPlayed ? fmtHours(m.minutesPlayed * 60) : '—', per >= 1 ? `<span>${tkNum(per, 0)}</span> <span>min / partie</span>` : '')}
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
      <span class="tk-pmeta"><span class="tk-chip"><span>${tkI('platform')}</span><span>${type}</span></span><span class="tk-chip"><span>${tkI(r.timeWindow === 'season' ? 'season' : 'always')}</span><span>${r.timeWindow === 'season' ? 'Saison actuelle' : 'Depuis toujours'}</span></span>${o && o.lastModified && tkDate(o.lastModified) ? `<span class="tk-chip"><span>${tkI('clock')}</span><span>Dernière partie</span> <span>${tkDate(o.lastModified)}</span></span>` : ''}</span>
    </div>
    ${bp ? `<div class="tk-bp"><span>${tkI('ticket')}<span>Passe de combat</span></span><b>Niveau <i>${tkNum(bp.level)}</i></b><div class="tk-bar"><div style="width:${Math.max(0, Math.min(100, bp.progress))}%"></div></div></div>` : ''}
  </div>`;
  if (!o) {
    return `${head}${tkRanked()}<div class="empty tk-empty"><b>Aucune partie sur cette période</b>Essaie « Depuis toujours » ou une autre plateforme.</div>`;
  }
  const modeKeys = TK_MODES.filter(([k]) => s[k]);
  const topModes = modeKeys.filter(([k]) => s[k].matches > 0 && tkTopsOf(k, s[k]).length);
  const mixTotal = modeKeys.reduce((n, [k]) => n + (s[k].matches || 0), 0);
  const mix = mixTotal ? `<div class="panel tk-mix">
      <div class="tk-mixhead"><b>${tkI('pie')}<span>Répartition des parties</span></b></div>
      <div class="tk-mixbar">${modeKeys.map(([k, l]) => `<i style="width:${(s[k].matches / mixTotal) * 100}%;background:${TK_MIX[k]}" title="${esc(l)}"></i>`).join('')}</div>
      <div class="tk-mixleg">${modeKeys.map(([k, l]) => `<span><i style="background:${TK_MIX[k]}"></i>${l} <b>${tkNum((s[k].matches / mixTotal) * 100, 0)} %</b></span>`).join('')}</div>
    </div>` : '';
  // "At a glance": the three things a player cares about, in plain words
  const bestKd = modeKeys.length > 1 ? modeKeys.reduce((a, b) => (s[b[0]].kd > s[a[0]].kd ? b : a))[0] : null;
  const played = modeKeys.length > 1 ? modeKeys.reduce((a, b) => (s[b[0]].matches > s[a[0]].matches ? b : a)) : null;
  const rated = modeKeys.filter(([k]) => s[k].matches >= 20);
  const bestWin = rated.length > 1 ? rated.reduce((a, b) => (s[b[0]].winRate > s[a[0]].winRate ? b : a)) : null;
  const insights = [
    o.wins ? `<div class="tk-ins"><span class="tk-ie">${tkI('trophy')}</span><div><span>Une victoire toutes les</span> <b>${tkNum(o.matches / o.wins, 0)}</b> <span>parties</span></div></div>` : '',
    played ? `<div class="tk-ins"><span class="tk-ie">${tkI('games')}</span><div><span>Mode le plus joué</span> <b>${played[1]}</b></div></div>` : '',
    bestWin ? `<div class="tk-ins"><span class="tk-ie">${tkI('crown')}</span><div><span>Meilleur taux de victoire</span> <b>${bestWin[1]}</b> <em>${tkPct(s[bestWin[0]].winRate)}</em></div></div>` : '',
  ].filter(Boolean);
  const perfTiles = [
    o.score ? tkTile('star', 'Score', tkNum(o.score), o.scorePerMatch ? `<span>${tkNum(o.scorePerMatch, 1)}</span> <span>par partie</span>` : '') : '',
    o.playersOutlived ? tkTile('shield', 'Joueurs survécus', tkNum(o.playersOutlived), o.matches ? `<span>${tkNum(o.playersOutlived / o.matches, 1)}</span> <span>par partie</span>` : '') : '',
    o.deaths != null ? tkTile('skull', 'Morts', tkNum(o.deaths), o.matches ? `<span>${tkNum(o.deaths / o.matches, 2)}</span> <span>par partie</span>` : '') : '',
    o.minutesPlayed ? tkTile('clock', 'Temps de jeu', fmtHours(o.minutesPlayed * 60), o.matches ? `<span>${tkNum(o.minutesPlayed / o.matches, 0)}</span> <span>min / partie</span>` : '') : '',
  ].join('');
  return `${head}
    ${tkRanked()}
    ${inputs.length > 1 ? `<div class="segmented sm tk-inputs">${inputs.map(([k, l]) => `<button class="${TK.input === k ? 'active' : ''}" data-tk-input="${k}"><span class="tk-be">${tkI(k)}</span><span>${l}</span></button>`).join('')}</div>` : ''}
    ${insights.length ? `<div class="tk-insights">${insights.join('')}</div>` : ''}
    <div class="tk-heroes">
      ${tkHero('trophy', 'Victoires', tkNum(o.wins), `<span>${tkPct(o.winRate)}</span> <span>de victoires</span>`, 'Parties terminées à la 1re place', 'win')}
      ${tkHero('swords', 'K/D', tkNum(o.kd, 2), `<span>${tkNum(o.deaths)}</span> <span>morts</span>`, 'Éliminations pour chaque mort', 'kd')}
      ${tkHero('crosshair', 'Éliminations', tkNum(o.kills), `<span>${tkNum(o.killsPerMatch, 2)}</span> <span>par partie</span>`, 'Joueurs éliminés au total', 'kills')}
      ${tkHero('games', 'Parties', tkNum(o.matches), o.minutesPlayed ? `<span>${fmtHours(o.minutesPlayed * 60)}</span> <span>de jeu</span>` : '', 'Parties jouées au total', 'games')}
    </div>
    ${topModes.length ? `${tkSection('award', 'Classements', 'Combien de fois tu as fini parmi les meilleurs, mode par mode')}
    <div class="tkt">${topModes.map(([k, l]) => tkTopCard(k, l, s[k])).join('')}</div>` : ''}
    ${perfTiles ? `${tkSection('trend', 'Performance', 'Le détail de ton style de jeu')}
    <div class="tk-tiles">${perfTiles}</div>` : ''}
    ${modeKeys.length ? `${tkSection('modes', 'Par mode de jeu', 'Tes résultats pour chaque façon de jouer')}
    <div class="tk-mcards">${modeKeys.map(([k, l]) => tkModeCard(k, l, s[k], k === bestKd)).join('')}</div>
    ${modeKeys.length > 1 ? mix : ''}` : ''}`;
}

function viewTracker() {
  if (TK.recent === null) { TK.recent = []; loadTrackerRecent(); }
  const myEpic = state.profile && state.profile.links && state.profile.links.epic;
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
      <button class="btn-glass sm tk-me" type="button" data-tk-me title="${myEpic ? 'Ton compte Epic Games vérifié' : 'Lie ton compte Epic Games pour trouver tes stats en un clic'}">${typeof EPIC_IC !== 'undefined' ? EPIC_IC : ''}Mes stats</button>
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
    <div class="tk-foot"><span>Données : fortnite-api.com · Linkgeek n'est pas affilié à Epic Games.</span> <span>Rangs : api-fortnite.com.</span>
      <p translate="no" lang="en">Portions of the materials used are trademarks and/or copyrighted works of Epic Games, Inc. All rights reserved by Epic. This material is not official and is not endorsed by Epic.</p></div>
  </div>`;
}

document.addEventListener('submit', (e) => {
  if (e.target.id !== 'tk-form') return;
  e.preventDefault();
  const i = document.getElementById('tk-name');
  TK.accountId = null; // a typed name: search by name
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
    if (x) { TK.accountId = null; TK.accountType = x.accountType; trackerSearch(x.name); }
    return;
  }
  if (e.target.closest('[data-tk-me]')) {
    const ep = state.profile && state.profile.links && state.profile.links.epic;
    if (ep) trackerSearchAccount(ep);
    else if (typeof linkModal === 'function') linkModal('epic');
    return;
  }
  if (e.target.closest('[data-tk-clear]')) {
    api.trackerClearRecent().then((r) => { TK.recent = r || []; render(true); }).catch(() => {});
    return;
  }
  if (e.target.closest('[data-tk-ranked]')) { const id = TK.rk && TK.rk.id; if (id) { loadTrackerRanked(id); tkrDraw(); } return; }
  if (e.target.closest('[data-tk-settings]')) go('settings');
});
