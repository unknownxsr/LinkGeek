/* Linkgeek — Compétitif → « Crosshair » : bibliothèque de viseurs, éditeur avec aperçu en direct sur plusieurs fonds,
 * codes de partage Valorant / CS2 (lecture et écriture), fiche « Réglages à recopier dans le jeu » et partage à un ami.
 * Formats and drawing: src/crosshair.js (window.XH). Settings of each game, their in-game names and what a game
 * does not offer: src/crosshair-spec.js (window.XHS). Data: src/competitive.js (api.competitiveCrosshair).
 * Linkgeek never draws a crosshair over a game: the preview lives in this page only.
 * Sliders and number boxes update the preview, the code and the sheet in place (no full redraw, the handle keeps
 * the mouse); switches, colours, selects, sections and tabs redraw the page.
 * The preview is a small bench: wheel = zoom, drag = pan, pixel grid, the game's resolution, « Tir » / « Déplacement »
 * held to see the lines open, Linkgeek's own backgrounds or a screenshot of the player (a file of this PC), a second
 * crosshair next to it, a contrast alert and a colour-vision simulation. Every change goes to a history (Ctrl+Z).
 */
const XU = { mode: 'lib', filter: null, q: '', fav: false, tag: null, view: 'mine', proGame: null, menu: null, rename: null, tagEdit: null, draft: null, bg: 'wall', sec: 'p', tab: 'lines', sheet: false, whys: '', said: null, importOpen: false, importErr: '', confirmDel: null, flash: null, busy: false,
  // the preview: screen pixels per crosshair pixel, pan (CSS px), pixel grid, the game's resolution, colour vision,
  // the crosshair shown next to it ('' | 'saved' | id), the spread shown (0–1) and the buttons held
  z: 8, x: 0, y: 0, grid: true, res: 1080, vision: '', cmp: '', fire: 0, move: 0, hold: { fire: false, move: false }, anim: 0, animT: 0, raf: 0, drag: null, dyn: '',
  split: 56, stageH: 320, // the two zones: width of the left column (% of the row), height of the preview (px)
  free: false, // the left zone is taller than the window: it scrolls with the page instead of staying in view
  hist: [], hi: 0, histOpen: false }; // undo / redo: snapshots of { game, v }, with what changed
const XU_ZOOMS = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32];
// Linkgeek's own backgrounds: [key (CSS class), label, the colours right behind the crosshair — for the contrast check]
const XU_BGS = [['wall', 'Gris', ['#54585f']]];
const XU_VISIONS = [['', 'Vision normale'], ['protan', 'Protanopie (rouge)'], ['deutan', 'Deutéranopie (vert)'], ['tritan', 'Tritanopie (bleu)']];
const XU_PREF = 'lg-xh-editor'; // what the player set in the preview, kept between sessions (localStorage)
const xuClamp = (v, a, b) => Math.min(b, Math.max(a, v));
function xuPrefsLoad() {
  try {
    const o = JSON.parse(localStorage.getItem(XU_PREF) || '{}');
    if (typeof o.grid === 'boolean') XU.grid = o.grid;
    if (XH.SCREENS.some((x) => x[0] === o.res)) XU.res = o.res;
    if (o.vision in XH.VISION) XU.vision = o.vision;
    if (typeof o.bg === 'string' && o.bg.length < 40) XU.bg = o.bg;
    if (o.split >= 35 && o.split <= 70) XU.split = o.split;
    if (o.stageH >= 220 && o.stageH <= 620) XU.stageH = o.stageH;
  } catch { /* first use */ }
}
function xuPrefsSave() { try { localStorage.setItem(XU_PREF, JSON.stringify({ grid: XU.grid, res: XU.res, vision: XU.vision, bg: XU.bg, split: XU.split, stageH: XU.stageH })); } catch { /* ignore */ } }
xuPrefsLoad();
const XU_SWATCHES = ['#00ff00', '#00ffff', '#ffff00', '#ff00ff', '#ff0000', '#ffffff'];
const XU_NOCODE = 'Ce jeu n\'a pas de code de partage : recopie les réglages de la fiche ci-dessous.';
const XU_IC = {
  star: '<svg viewBox="0 0 24 24"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M4 12v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M12 15V4M8 8l4-4 4 4"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>',
  dup: '<svg viewBox="0 0 24 24"><rect x="4" y="8" width="11" height="12" rx="2"/><path d="M9 8V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-3"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M8 5 3.5 9.5 8 14M4 9.5h10a6 6 0 0 1 0 12h-3"/></svg>',
  redo: '<svg viewBox="0 0 24 24"><path d="M16 5l4.5 4.5L16 14M20 9.5H10a6 6 0 0 0 0 12h3"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  grid: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16"/></svg>',
  fit: '<svg viewBox="0 0 24 24"><path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4M12 9.5v5M9.5 12h5"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>',
  text: '<svg viewBox="0 0 24 24"><path d="M5 6h14M12 6v13M9 19h6"/></svg>',
  tag: '<svg viewBox="0 0 24 24"><path d="M4 4h7.5l8.5 8.5-7.5 7.5L4 11.5zM8.5 8.5h.01"/></svg>',
  swap: '<svg viewBox="0 0 24 24"><path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/></svg>',
  flag: '<svg viewBox="0 0 24 24"><path d="M6 21V4M6 5h11.5l-2.2 3.5 2.2 3.5H6"/></svg>',
  pub: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.4 3.8 5.2 3.8 8.5s-1.3 6.1-3.8 8.5c-2.5-2.4-3.8-5.2-3.8-8.5s1.3-6.1 3.8-8.5z"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M19.5 12a7.5 7.5 0 1 1-2.3-5.4M19.5 4.5v4.2h-4.2"/></svg>',
  screen: '<svg viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M9 20h6M12 16.5V20M12 8v5M9.5 10.5h5"/></svg>',
  dice: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3.5"/><path stroke-width="2.6" d="M9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01"/></svg>',
};

// « Bureau »: the crosshair Linkgeek shows itself on the screen (src/xhoverlay.js), listed after the games
const XU_DK_NAMES = { fr: 'Bureau', en: 'Desktop', es: 'Escritorio', de: 'Desktop', ru: 'Рабочий стол' };
const xuDesktop = () => { const n = XU_DK_NAMES[(state.settings && state.settings.language) || 'fr'] || 'Bureau'; return { key: 'desktop', name: n, short: n }; };
const xuGames = () => [...COMP.data.games, xuDesktop()];
const xuGame = (key) => (key === 'desktop' ? xuDesktop() : COMP.data.games.find((g) => g.key === key) || { key, name: key, short: key });
/** What the « Bureau » window shows: { on, id, name, shortcut, shortcutOk } (main.js). */
let XU_OV = { on: false, id: null, name: '', shortcut: '', shortcutOk: true };
const xuOnScreen = (id) => XU_OV.on && XU_OV.id === (id || null);
/** The game's own French names are shown only when Linkgeek itself is in French. */
const xuFr = () => ((state.settings && state.settings.language) || 'fr') === 'fr';
const xuSec = () => (XU.draft && XU.draft.game === 'valorant' ? XU.sec : 'p');
const xuControls = () => XHS.controls(XU.draft.game, xuSec());
const xuFind = (path, kind) => xuControls().find((c) => c.p === path && (!kind || c.kind === kind));
const xuWhys = () => xuControls().map((c) => (XHS.why(XU.draft.game, XU.draft.v, c) ? 1 : 0)).join('');
const xuFirstTab = (game) => (XHS.TABS.find(([k]) => XHS.controls(game, 'p').some((c) => c.tab === k)) || XHS.TABS[0])[0];
const xuDpr = () => window.devicePixelRatio || 1;
const xuNum = (n, d = 1) => Number(n).toLocaleString((state.settings && state.settings.language) || 'fr', { maximumFractionDigits: d });
/** What the preview asks the engine: the game's resolution and, unless `rest`, the spread held (eased). */
const xuOpt = (rest) => { const e = (x) => 1 - (1 - x) * (1 - x); return { h: XU.res, fire: rest ? 0 : e(XU.fire), move: rest ? 0 : e(XU.move) }; };
const xuShapeOf = (x, rest) => XH.shape(x.game, x.v, x.game === 'valorant' && XU.draft.game === 'valorant' ? XU.sec : 'p', xuOpt(rest));
/** The crosshair shown next to the one being edited: its saved version, or another one of the library. */
function xuOther() {
  const d = XU.draft; if (!XU.cmp || !d) return null;
  const x = COMP.data.crosshairs.find((c) => c.id === (XU.cmp === 'saved' ? d.id : XU.cmp));
  return x ? { game: x.game, v: x.v, name: XU.cmp === 'saved' ? null : x.name } : null;
}
const xuUserBg = () => (XU.bg.startsWith('u:') ? (COMP.data.backgrounds || []).find((b) => 'u:' + b.id === XU.bg) || null : null);
const xuBgKey = () => (xuUserBg() || XU_BGS.some((b) => b[0] === XU.bg) ? XU.bg : 'wall');
const xuBgColors = (key) => { const u = key.startsWith('u:') ? (COMP.data.backgrounds || []).find((b) => 'u:' + b.id === key) : null; return u ? [u.c] : (XU_BGS.find((b) => b[0] === key) || XU_BGS[0])[2]; };
/** Half-width of the drawing, in crosshair pixels. */
function xuExtent(s) {
  let e = s.dot ? s.dot.s / 2 : 0;
  if (s.ring) e = Math.max(e, s.ring.r + s.ring.t / 2);
  for (const ln of s.lines) e = Math.max(e, ln.o + Math.max(ln.lh, ln.lv), ln.t / 2);
  return (s.rot ? e * 1.42 : e) + (s.outline ? s.outline.t : 0);
}
function xuPicture(game, v, zoom, max, sec) {
  const s = XH.shape(game, v, sec); if (!s) return '';
  if (!s.lines.length && !s.dot && !s.ring) return '';
  let z = zoom; const ext = xuExtent(s);
  while (z > 1 && ext * z * 2 + 8 > max) z--;
  const box = Math.max(24, Math.min(max, Math.ceil(ext * z * 2 + 8)));
  // the size is forced inline: page styles give every svg of the tool pages an icon size
  return XH.svg(s, box, z).replace('<svg', `<svg style="width:${box}px;height:${box}px;max-width:none;stroke:none"`);
}

/** The largest zoom at which the whole crosshair (and the one next to it) fits in the preview, centred. */
function xuFit() {
  const list = [XU.draft, xuOther()].filter(Boolean).map((x) => xuShapeOf(x, true)).filter(Boolean);
  const ext = Math.max(1, ...list.map(xuExtent)); const room = XU.stageH * 0.62 * xuDpr();
  XU.z = XU_ZOOMS.slice().reverse().find((z) => ext * 2 * z <= room) || 1; XU.x = 0; XU.y = 0;
}

/* ---------- bibliothèque ---------- */
/* ---------- bibliothèque : recherche, dossiers par jeu, favoris, étiquettes, viseurs de pros ---------- */
const xuNorm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const xuTags = (x) => (Array.isArray(x.tags) ? x.tags : []);
const xuWords = () => xuNorm(XU.q).split(/\s+/).filter(Boolean);
/** Valorant ↔ CS2: the only pair Linkgeek converts from a card (both have a share code). */
const xuOtherGame = (game) => (game === 'valorant' ? 'cs2' : game === 'cs2' ? 'valorant' : null);
/** The crosshairs shown: the game's folder, the favourites, the tag picked and the words typed (name, tag or game). */
function xuShown(all) {
  const words = xuWords();
  return all.filter((x) => {
    const g = xuGame(x.game);
    if (XU.filter && x.game !== XU.filter) return false;
    if (XU.fav && g.crosshair !== x.id) return false;
    if (XU.tag && !xuTags(x).some((t) => xuNorm(t) === xuNorm(XU.tag))) return false;
    const hay = xuNorm([x.name, g.name, g.short, ...xuTags(x)].join(' '));
    return words.every((w) => hay.includes(w));
  });
}
function xuCard(x) {
  const g = xuGame(x.game); const fav = g.crosshair === x.id; const code = XH.encode(x.game, x.v);
  const pic = xuPicture(x.game, x.v, 5, 124);
  const del = XU.confirmDel === x.id; const tags = xuTags(x); const other = xuOtherGame(x.game); const open = XU.menu === x.id;
  const act = (attr, label, ic) => `<button data-${attr}="${x.id}" title="${label}" aria-label="${label}">${ic}</button>`;
  const name = XU.rename === x.id
    ? `<input class="ep-input xh-rename" id="xh-rename" maxlength="${XH.NAME_MAX}" autocomplete="off" spellcheck="false" value="${esc(x.name)}" aria-label="Nom du viseur" translate="no">`
    : `<b translate="no" title="${esc(x.name)}">${esc(x.name)}</b>`;
  const tagRow = XU.tagEdit === x.id
    ? `<div class="xh-tags edit">${tags.map((t, i) => `<span class="xh-tg" translate="no">${esc(t)}<button data-xh-tagdel="${i}" title="Retirer cette étiquette" aria-label="Retirer cette étiquette">${XU_IC.x}</button></span>`).join('')}
        ${tags.length < XH.TAG_MAX ? `<input class="ep-input xh-tagin" id="xh-tagin" maxlength="${XH.TAG_LEN}" autocomplete="off" spellcheck="false" placeholder="Nouvelle étiquette" aria-label="Nouvelle étiquette" translate="no">` : '<small>5 étiquettes au maximum</small>'}
        <button class="xh-tagok" data-xh-tagdone>OK</button></div>`
    : tags.length ? `<div class="xh-tags">${tags.map((t) => `<button class="xh-tg${XU.tag && xuNorm(XU.tag) === xuNorm(t) ? ' on' : ''}" data-xh-tag="${esc(t)}" title="Voir les viseurs avec cette étiquette" translate="no">${esc(t)}</button>`).join('')}</div>` : '';
  const menu = open ? `<div class="xh-menu" role="menu">
      <button role="menuitem" data-xh-rename="${x.id}">${XU_IC.text}<span>Renommer</span></button>
      <button role="menuitem" data-xh-tagedit="${x.id}">${XU_IC.tag}<span>Étiquettes</span></button>
      <button role="menuitem" data-xh-dup="${x.id}">${XU_IC.dup}<span>Dupliquer</span></button>
      <button role="menuitem" data-xh-pub="${x.id}">${XU_IC.pub}<span>Publier dans la galerie</span></button>
      ${XH.exportSvg(x.game, x.v) ? `<button role="menuitem" data-xh-export="png" data-id="${x.id}">${XU_IC.share}<span>Exporter en PNG</span></button><button role="menuitem" data-xh-export="svg" data-id="${x.id}">${XU_IC.share}<span>Exporter en SVG</span></button>` : ''}
      ${x.game !== 'desktop' && XH.exportSvg(x.game, x.v) ? `<button role="menuitem" data-xh-todesk="${x.id}">${XU_IC.screen}<span>Créer un viseur Bureau</span></button>` : ''}
      ${other ? `<button role="menuitem" data-xh-conv="${x.id}">${XU_IC.swap}<span><span>Convertir pour</span> <span translate="no">${esc(xuGame(other).short)}</span></span></button>` : ''}
    </div>` : '';
  return `<article class="xh-card${XU.flash === x.id ? ' flash' : ''}${open ? ' open' : ''}">
    <button class="xh-thumb xh-bg wall" data-xh-edit="${x.id}" title="Modifier" aria-label="Modifier">${pic || '<span class="xh-void">Vide</span>'}</button>
    <div class="xh-meta">${name}<small translate="no">${esc(g.name)}</small></div>
    ${x.game === 'desktop' ? '' : `<button class="xh-fav${fav ? ' on' : ''}" data-xh-fav="${x.id}" aria-pressed="${fav}" title="${fav ? 'Retirer des favoris' : 'Mettre en favori pour ce jeu'}" aria-label="${fav ? 'Retirer des favoris' : 'Mettre en favori pour ce jeu'}">${XU_IC.star}</button>`}
    ${tagRow}
    <div class="xh-acts">${x.game === 'desktop' ? `<button class="xh-scr${xuOnScreen(x.id) ? ' on' : ''}" data-xh-screen="${x.id}" aria-pressed="${xuOnScreen(x.id)}" title="${xuOnScreen(x.id) ? 'Masquer de l\'écran' : 'Afficher sur l\'écran'}" aria-label="${xuOnScreen(x.id) ? 'Masquer de l\'écran' : 'Afficher sur l\'écran'}">${XU_IC.screen}</button>` : ''}${code ? act('xh-copy', 'Copier le code', XU_IC.copy) : ''}${act('xh-share', 'Partager à un ami', XU_IC.share)}${act('xh-edit', 'Modifier', XU_IC.edit)}<button class="xh-more" data-xh-menu="${x.id}" aria-haspopup="menu" aria-expanded="${open}" title="Plus d'actions" aria-label="Plus d'actions">${XU_IC.more}</button>
      ${del ? `<button class="xh-del sure" data-xh-del="${x.id}">Supprimer ?</button>` : `<button class="xh-del" data-xh-del="${x.id}" title="Supprimer" aria-label="Supprimer">${XU_IC.trash}</button>`}${menu}</div>
  </article>`;
}
const xuDay = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString((state.settings && state.settings.language) || 'fr', { day: 'numeric', month: 'short', year: 'numeric' });
/** A pro player's crosshair: whose it is, where it was read and when that page was last updated. */
function xuProCard(p) {
  const g = xuGame(p.game);
  return `<article class="xh-card xh-pro">
    <button class="xh-thumb xh-bg wall" data-xh-prouse="${p.id}" title="Utiliser ce viseur" aria-label="Utiliser ce viseur">${xuPicture(p.game, p.v, 5, 124)}</button>
    <div class="xh-meta"><b translate="no">${esc(p.player)}</b><small translate="no">${esc(g.name)}</small></div>
    <p class="xh-src"><span class="xh-srcl"><span>Source :</span> <a href="${esc(p.url)}" target="_blank" rel="noopener" translate="no">${esc(XHP.SOURCE.name)}</a></span>
      <span class="xh-srcd"><span>Page mise à jour le</span> <span translate="no">${esc(xuDay(p.updated))}</span></span>
      ${p.written ? '<span class="xh-wr" title="La page publie les réglages, pas le code : Linkgeek a écrit ce code à partir de ces réglages.">Code écrit par Linkgeek</span>' : ''}</p>
    <div class="xh-acts"><button class="xh-use" data-xh-prouse="${p.id}">Utiliser</button><button data-xh-procopy="${p.id}" title="Copier le code" aria-label="Copier le code">${XU_IC.copy}</button></div>
  </article>`;
}
/** What changes while typing in the search box: the tag bar and the grid (the box itself keeps the keyboard). */
function xuLibBody() {
  const none = `<section class="panel"><div class="xh-empty"><b>Aucun viseur ne correspond</b><p>Essaie un autre mot, ou retire un filtre.</p><button class="btn-glass sm" data-xh-clear>Effacer les filtres</button></div></section>`;
  if (XU.view === 'comm') return xgBody(none);
  if (XU.view === 'pros') {
    const words = xuWords();
    const list = XHP.LIST.filter((p) => (!XU.proGame || p.game === XU.proGame) && words.every((w) => xuNorm(p.player + ' ' + xuGame(p.game).name + ' ' + xuGame(p.game).short).includes(w)));
    return `<div class="ml-note xh-pronote">${ML_IC.warn}<div><span>Source de tous ces viseurs :</span> <a href="${esc(XHP.SOURCE.players)}" target="_blank" rel="noopener" translate="no">${esc(XHP.SOURCE.name)}</a><span>, pages relevées le</span> <span translate="no">${esc(xuDay(XHP.CHECKED))}</span>.
      <span>Ce n'est pas une déclaration des joueurs, et les pros changent souvent de viseur : la date de chaque page est indiquée sur sa carte.</span></div></div>
      ${list.length ? `<div class="xh-grid">${list.map(xuProCard).join('')}</div>` : none}`;
  }
  const all = COMP.data.crosshairs.slice().sort((a, b) => b.at - a.at);
  const counts = {}; for (const x of all) for (const t of xuTags(x)) { const k = xuNorm(t); (counts[k] = counts[k] || { t, n: 0 }).n++; }
  if (XU.tag && !counts[xuNorm(XU.tag)]) XU.tag = null;
  const tags = Object.values(counts).sort((a, b) => b.n - a.n || a.t.localeCompare(b.t)).slice(0, 14);
  const list = xuShown(all);
  const tagBar = tags.length ? `<div class="xh-tagbar"><span class="cp-lbl">Étiquettes</span>${tags.map((c) => `<button class="xh-tg${XU.tag && xuNorm(XU.tag) === xuNorm(c.t) ? ' on' : ''}" data-xh-tag="${esc(c.t)}" aria-pressed="${!!XU.tag && xuNorm(XU.tag) === xuNorm(c.t)}" translate="no">${esc(c.t)} <small>${c.n}</small></button>`).join('')}</div>` : '';
  const empty = !all.length
    ? `<section class="panel"><div class="xh-empty"><b>Aucun viseur pour l'instant</b><p>Crée ton premier viseur ou importe le code de celui que tu utilises déjà.</p></div></section>`
    : XU.fav || XU.tag || xuWords().length ? none
      : `<section class="panel"><div class="xh-empty"><b>Aucun viseur pour ce jeu</b><p>Crée-en un, ou importe un code.</p></div></section>`;
  return `${tagBar}${list.length ? `<div class="xh-grid">${list.map(xuCard).join('')}</div>` : empty}`;
}
function xuLibPaint() { const n = document.getElementById('xh-libbody'); if (n) { n.innerHTML = xuLibBody(); RENDERED.html = ''; } }
function xuLibrary() {
  const d = COMP.data; const all = d.crosshairs; const pros = XU.view === 'pros'; const comm = XU.view === 'comm';
  const gal = xgItems(); const galOn = comm && xgOnline() && !!(XG.data && XG.data.online);
  const favs = all.filter((x) => xuGame(x.game).crosshair === x.id).length;
  const chip = (attr, cur, key, label, n) => `<button class="${cur === key ? 'active' : ''}" ${attr}="${key || ''}"><span${key ? ' translate="no"' : ''}>${label}</span>${n ? ` <small translate="no">${n}</small>` : ''}</button>`;
  const imp = XU.importOpen ? `<div class="xh-import"><label class="cp-lbl" for="xh-import-in">Code de viseur Valorant ou CS2</label>
      <div class="xh-import-r"><input id="xh-import-in" class="ep-input" autocomplete="off" spellcheck="false" maxlength="600" placeholder="0;P;c;5;h;0;…" translate="no">
      <button class="btn-play sm" data-xh-import-go>Importer</button></div>
      ${XU.importErr ? `<p class="xh-err">${XU.importErr}</p>` : '<p class="ml-fine">Colle le code copié depuis le jeu ou reçu d\'un ami. Les anciens codes CS:GO sont convertis.</p>'}</div>` : '';
  const proGames = d.games.filter((g) => XHP.LIST.some((p) => p.game === g.key));
  const chips = comm
    ? chip('data-xh-galgame', XG.game, null, 'Tous', gal.length) + xuGames().filter((g) => XG.game === g.key || gal.some((x) => x.game === g.key)).map((g) => chip('data-xh-galgame', XG.game, g.key, esc(g.short), gal.filter((x) => x.game === g.key).length)).join('')
    : pros
    ? chip('data-xh-progame', XU.proGame, null, 'Tous', XHP.LIST.length) + proGames.map((g) => chip('data-xh-progame', XU.proGame, g.key, esc(g.short), XHP.LIST.filter((p) => p.game === g.key).length)).join('')
    : chip('data-xh-filter', XU.filter, null, 'Tous', all.length) + xuGames().map((g) => chip('data-xh-filter', XU.filter, g.key, esc(g.short), all.filter((x) => x.game === g.key).length)).join('');
  return `<div class="page cp ml xh">
    <div class="page-head"><div><button class="ml-back" data-comp-back>${ML_IC.back}Compétitif</button><h1>Crosshair</h1><div class="sub">Crée ton viseur, garde tes préférés et colle le code dans ton jeu.</div></div>
      <div class="xh-top"><button class="btn-glass sm" data-xh-import-open aria-expanded="${XU.importOpen}">Importer un code</button><button class="btn-glass sm" data-xh-lucky title="Un viseur tiré au hasard, à retoucher ensuite">${XU_IC.dice}Surprends-moi</button><button class="btn-play sm" data-xh-new>Nouveau viseur</button></div></div>
    ${imp}
    <div class="xh-viewrow"><div class="segmented ml-tabs xh-views" role="tablist"><button role="tab" aria-selected="${!pros && !comm}" class="${pros || comm ? '' : 'active'}" data-xh-view="mine"><span>Ma bibliothèque</span>${all.length ? ` <small translate="no">${all.length}</small>` : ''}</button><button role="tab" aria-selected="${comm}" class="${comm ? 'active' : ''}" data-xh-view="comm"><span>Communauté</span>${gal.length ? ` <small translate="no">${gal.length}</small>` : ''}</button><button role="tab" aria-selected="${pros}" class="${pros ? 'active' : ''}" data-xh-view="pros"><span>Viseurs de pros</span> <small translate="no">${XHP.LIST.length}</small></button></div>${galOn ? `<div class="segmented xh-sort" role="group" aria-label="Tri">${XG_SORTS.map(([k, l]) => `<button class="${XG.sort === k ? 'active' : ''}" aria-pressed="${XG.sort === k}" data-xh-galsort="${k}">${l}</button>`).join('')}</div>` : ''}</div>
    <div class="xh-toolbar">
      <label class="xh-search">${XU_IC.search}<input type="search" id="xh-q" class="ep-input" autocomplete="off" spellcheck="false" maxlength="40" value="${esc(XU.q)}" placeholder="${comm ? 'Rechercher un viseur, un joueur, un jeu' : pros ? 'Rechercher un joueur ou un jeu' : 'Rechercher un nom, une étiquette, un jeu'}" aria-label="${comm ? 'Rechercher un viseur, un joueur, un jeu' : pros ? 'Rechercher un joueur ou un jeu' : 'Rechercher un nom, une étiquette, un jeu'}"></label>
      <div class="segmented xh-filter" role="group" aria-label="Jeu">${chips}</div>
      ${!galOn ? '' : `<button class="xh-favf xh-minef" data-xh-galmine aria-pressed="${XG.mine}" title="Ne montrer que les viseurs que tu as publiés"><span>Mes publications</span> <small translate="no">${XG.data.slots.used} / ${XG.data.slots.max}</small></button>
        <button class="xh-favf xh-reload" data-xh-galload title="Actualiser la galerie" aria-label="Actualiser la galerie">${XU_IC.refresh}</button>`}
      ${pros || comm ? '' : `<button class="xh-favf" data-xh-favf aria-pressed="${XU.fav}" title="Ne montrer que le viseur favori de chaque jeu">${XU_IC.star}<span>Favoris</span>${favs ? ` <small translate="no">${favs}</small>` : ''}</button>`}
    </div>
    <div id="xh-copiedbox">${xuCopiedHtml()}</div>
    <div id="xh-libbody">${xuLibBody()}</div>
    ${comm ? '<p class="ml-fine xh-foot"><span>Viseurs publiés par les joueurs. « Utiliser » ouvre le viseur dans l\'éditeur : tu l\'enregistres, puis tu colles son code dans ton jeu.</span></p>'
      : `<p class="ml-fine xh-foot"><span>Tes viseurs restent sur ce PC. Seuls les viseurs Bureau s'affichent sur l'écran, et seulement quand tu le demandes.</span> <span translate="no">${all.length} / ${d.crosshairMax}</span></p>`}
  </div>`;
}

/* ---------- galerie de la communauté (en ligne — src/xhgallery.js) ---------- */
// data: undefined = not read yet · null = could not be read · else { online, me, admin, items, slots }
const XG = { data: undefined, loading: false, sort: 'trend', game: null, mine: false, order: null, busy: {}, flash: null, beat: null };
const XG_SORTS = [['trend', 'Tendances'], ['top', 'Populaires'], ['new', 'Récents']];
const xgOnline = () => !!(state.friends && state.friends.signedIn);
const xgItems = () => (XG.data && XG.data.items) || [];
const xgOnComm = () => state.view === 'competitive' && COMP.tool === 'crosshair' && XU.mode === 'lib' && XU.view === 'comm';
/** Redraws the page and gives the search box its keyboard back. */
function xgRender() {
  const a = document.activeElement; const q = a && a.id === 'xh-q' ? [a.selectionStart, a.selectionEnd] : null;
  render(true);
  if (q) { const n = document.getElementById('xh-q'); if (n) { n.focus(); try { n.setSelectionRange(q[0], q[1]); } catch { /* not a text field */ } } }
}
function xgApply(res) {
  if (res && res.error) { toast(res.error, true); if (res.state) XG.data = res.state; return false; }
  if (res) XG.data = res;
  return !!res;
}
async function xgLoad(force) {
  if (XG.loading) return; XG.loading = true;
  let res; try { res = await api.competitiveGallery('list', { force: !!force }); } catch { res = null; }
  XG.loading = false;
  if (!res || res.error) { if (!XG.data || force) XG.data = null; } else { XG.data = res; XG.order = null; }
  if (xgOnComm()) xgRender();
}
/** The order of the cards is fixed when the list is read or the sort changes: a « J'aime » must not move a card under the pointer. */
function xgOrder() {
  const items = xgItems();
  if (!XG.order) {
    const by = XG.sort === 'new' ? (a, b) => b.at - a.at : XG.sort === 'top' ? (a, b) => b.likes - a.likes || b.uses - a.uses || b.at - a.at : (a, b) => b.trend - a.trend || b.at - a.at;
    XG.order = items.slice().sort(by).map((x) => x.id);
  }
  const pos = new Map(XG.order.map((id, i) => [id, i]));
  const at = (x) => (pos.has(x.id) ? pos.get(x.id) : -1);
  return items.slice().sort((a, b) => at(a) - at(b) || b.at - a.at);
}
function xgShown() {
  const words = xuWords();
  return xgOrder().filter((x) => (!XG.game || x.game === XG.game) && (!XG.mine || x.mine)
    && words.every((w) => xuNorm([x.name, x.by, xuGame(x.game).name, xuGame(x.game).short].join(' ')).includes(w)));
}
function xgCard(x) {
  const g = xuGame(x.game); const code = XH.encode(x.game, x.v); const sure = XU.confirmDel === 'g:' + x.id; const canDel = x.mine || !!(XG.data && XG.data.admin);
  const likeLbl = x.liked ? 'Retirer mon J\'aime' : 'J\'aime';
  return `<article class="xh-card xh-gal${x.mine ? ' mine' : ''}${XG.flash === x.id ? ' flash' : ''}">
    <button class="xh-thumb xh-bg wall" data-xh-galuse="${x.id}" title="Utiliser ce viseur" aria-label="Utiliser ce viseur">${xuPicture(x.game, x.v, 5, 124) || '<span class="xh-void">Vide</span>'}</button>
    <div class="xh-meta"><b translate="no" title="${esc(x.name)}">${esc(x.name)}</b><small translate="no">${esc(g.name)}</small></div>
    <button class="xh-like${x.liked ? ' on' : ''}${XG.beat === x.id ? ' beat' : ''}" data-xh-like="${x.id}" aria-pressed="${x.liked}" title="${likeLbl}" aria-label="${likeLbl}">${XU_IC.heart}<span translate="no">${x.likes}</span></button>
    <p class="xh-src xh-by"><span class="xh-srcl"><span>par</span> <b translate="no">${esc(x.by)}</b>${x.mine ? ' <span class="xh-you">Toi</span>' : ''}</span>
      <span class="xh-srcd">${x.uses ? `<span translate="no">${x.uses}</span> <span>${x.uses > 1 ? 'utilisations' : 'utilisation'}</span>` : '<span>Jamais utilisé</span>'}<i aria-hidden="true">·</i><span>${esc(fmtAgo(x.at))}</span></span></p>
    <div class="xh-acts"><button class="xh-use" data-xh-galuse="${x.id}">Utiliser</button>${code ? `<button data-xh-galcopy="${x.id}" title="Copier le code" aria-label="Copier le code">${XU_IC.copy}</button>` : ''}<span class="xh-sp"></span>
      ${x.mine ? '' : `<button class="xh-flag" data-xh-galreport="${x.id}" title="Signaler ce viseur" aria-label="Signaler ce viseur">${XU_IC.flag}</button>`}
      ${!canDel ? '' : sure ? `<button class="xh-del sure" data-xh-galdel="${x.id}">Retirer ?</button>` : `<button class="xh-del" data-xh-galdel="${x.id}" title="Retirer de la galerie" aria-label="Retirer de la galerie">${XU_IC.trash}</button>`}</div>
  </article>`;
}
function xgBody(none) {
  const panel = (b, p, more) => `<section class="panel"><div class="xh-empty"><b>${b}</b><p>${p}</p>${more || ''}</div></section>`;
  const how = 'Ouvre le menu « Plus d\'actions » d\'un viseur de ta bibliothèque, puis choisis « Publier dans la galerie ».';
  if (!xgOnline()) return panel('La galerie est en ligne', 'Connecte-toi au mode en ligne pour voir les viseurs de la communauté et publier les tiens.');
  if (XG.data === undefined) return '<p class="set-note xh-wait">Chargement…</p>';
  if (XG.data === null || !XG.data.online) return panel('Impossible de charger la galerie', 'Vérifie ta connexion, puis réessaie.', '<button class="btn-glass sm" data-xh-galload>Réessayer</button>');
  const all = xgItems(); const list = xgShown();
  if (!all.length) return panel('La galerie est encore vide', how);
  if (!list.length) return XG.mine && !XG.game && !xuWords().length ? panel('Tu n\'as encore rien publié', how) : none;
  return `<div class="xh-grid">${list.map(xgCard).join('')}</div>`;
}
/** The like is shown at once, then corrected by what the server answers. */
async function xgLike(id) {
  const x = xgItems().find((i) => i.id === id); if (!x || XG.busy[id]) return;
  XG.busy[id] = true; const on = !x.liked;
  const paint = () => { if (!xgOnComm()) return; const had = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.xhLike === id; xuLibPaint(); if (had) { const b = document.querySelector(`[data-xh-like="${id}"]`); if (b) b.focus(); } };
  x.liked = on; x.likes = Math.max(0, x.likes + (on ? 1 : -1)); XG.beat = on ? id : null; paint(); XG.beat = null;
  let res; try { res = await api.competitiveGallery('like', { id, on }); } catch { res = { error: 'Action impossible' }; }
  delete XG.busy[id];
  if (!xgApply(res) && !(res && res.state)) { x.liked = !on; x.likes = Math.max(0, x.likes + (on ? -1 : 1)); }
  paint();
}
/** « Utiliser »: the crosshair opens in the editor as a new one (to save, then to paste in the game); counted once per player. */
function xgUse(id) {
  const x = xgItems().find((i) => i.id === id); if (!x) return;
  if (!x.mine && !x.used) api.competitiveGallery('use', { id }).then((r) => { if (r && !r.error) XG.data = r; }, () => {});
  xuStart({ id: null, name: x.name, game: x.game, v: XH.clean(x.game, x.v), legacy: false, tags: XH.cleanTags([x.by]) });
}
function xgCopy(id) {
  const x = xgItems().find((i) => i.id === id); const code = x && XH.encode(x.game, x.v); if (!code) return;
  navigator.clipboard.writeText(code).then(() => xuCopied(x.game, x.name), () => toast('Copie impossible', true));
}
async function xgRemove(id) {
  let res; try { res = await api.competitiveGallery('remove', { id }); } catch { res = { error: 'Action impossible' }; }
  if (xgApply(res)) toast('Viseur retiré de la galerie');
  render(true);
}
function xgReport(id) {
  const x = xgItems().find((i) => i.id === id); if (!x || typeof reportModal !== 'function') return;
  reportModal({ target: x.uid, targetName: x.by, xh: { id: x.id, name: x.name } });
}
/** Before publishing: what becomes public, and how many of the ten places are taken. */
function xgPublishModal(id) {
  const x = COMP.data.crosshairs.find((c) => c.id === id); if (!x) return;
  const root = document.getElementById('modal-root'); const on = xgOnline();
  const slots = () => (XG.data && XG.data.online ? `<span translate="no">${XG.data.slots.used} / ${XG.data.slots.max}</span> <span>viseurs publiés</span>` : '');
  root.innerHTML = `<div class="modal-bg"><div class="modal xh-share xh-pub" role="dialog" aria-label="Publier dans la galerie">
    <div class="ep-head"><h2>Publier dans la galerie</h2><button class="ep-x" data-xh-close title="Fermer" aria-label="Fermer">✕</button></div>
    <div class="xh-share-x"><span class="xh-chat-pv xh-bg wall">${xuPicture(x.game, x.v, 2, 56)}</span><div><b translate="no">${esc(x.name)}</b><small translate="no">${esc(xuGame(x.game).name)}</small></div></div>
    ${on ? `<ul class="xh-publist"><li>Tous les joueurs connectés à Linkgeek pourront voir ce viseur, l'aimer et l'utiliser.</li><li>Ton pseudo, le nom du viseur et ses réglages deviennent publics. Tes étiquettes restent sur ce PC.</li><li>Tu peux le retirer de la galerie quand tu veux.</li></ul>
      <p class="ml-fine xh-pubslots" id="xh-pubslots">${slots()}</p>
      <div class="row"><button class="ghost" data-xh-close>Annuler</button><button class="primary" data-xh-pubgo>Publier</button></div>`
    : '<p class="xh-nofr">Connecte-toi au mode en ligne pour publier un viseur dans la galerie.</p>'}
  </div></div>`;
  const close = () => { root.innerHTML = ''; root.onclick = null; };
  root.onclick = async (e) => {
    if (e.target.closest('[data-xh-close]') || e.target.classList.contains('modal-bg')) return close();
    const go = e.target.closest('[data-xh-pubgo]'); if (!go || go.disabled) return;
    go.disabled = true;
    let res; try { res = await api.competitiveGallery('publish', { name: x.name, game: x.game, v: x.v }); } catch { res = { error: 'Publication impossible' }; }
    if (!xgApply(res)) { go.disabled = false; const n = document.getElementById('xh-pubslots'); if (n) n.innerHTML = slots(); return; }
    close(); toast('Viseur publié dans la galerie');
    XG.order = null; XG.sort = 'new'; XG.game = null; XG.mine = false; XU.q = ''; XU.view = 'comm'; XU.menu = null;
    const last = xgItems().filter((i) => i.mine).sort((a, b) => b.at - a.at)[0]; XG.flash = last ? last.id : null; setTimeout(() => { XG.flash = null; }, 2500);
    render(true);
  };
  if (on) xgLoad(false).then(() => { const n = document.getElementById('xh-pubslots'); if (n) n.innerHTML = slots(); });
}

/* ---------- bibliothèque : actions (menu d'une carte, renommer, étiquettes, hasard, conversion, pros) ---------- */
function xuMenuClose() {
  if (!XU.menu) return; XU.menu = null;
  const m = document.querySelector('.xh-menu'); if (!m) return;
  const c = m.closest('.xh-card'); const b = c && c.querySelector('[data-xh-menu]');
  if (c) c.classList.remove('open'); if (b) b.setAttribute('aria-expanded', 'false');
  m.remove(); RENDERED.html = '';
}
/** The new name is saved and put back in place WITHOUT redrawing the page: a click that took the keyboard away must still land. */
async function xuRenameCommit(cancel) {
  const id = XU.rename; if (!id) return; XU.rename = null;
  const i = document.getElementById('xh-rename'); const x = COMP.data.crosshairs.find((c) => c.id === id);
  const name = XH.cleanName(i ? i.value : ''); let shown = x ? x.name : '';
  if (!cancel && x && name && name !== x.name) { if (await xuCall('rename', { id, name }, 'Viseur renommé')) shown = name; } else if (!cancel && x && !name) toast('Donne un nom à ton viseur', true);
  if (i && i.isConnected) { const b = document.createElement('b'); b.setAttribute('translate', 'no'); b.title = shown; b.textContent = shown; i.replaceWith(b); RENDERED.html = ''; }
}
async function xuTagAdd(refocus) {
  const i = document.getElementById('xh-tagin'); const id = XU.tagEdit; const x = id && COMP.data.crosshairs.find((c) => c.id === id);
  const t = i ? XH.cleanTags([i.value])[0] : null;
  if (x && t) { const next = XH.cleanTags([...xuTags(x), t]); if (next.length !== xuTags(x).length) await xuCall('tags', { id, tags: next }); }
  if (refocus) { render(true); const n = document.getElementById('xh-tagin'); if (n) n.focus(); }
}
/** « Surprends-moi »: a game whose crosshair Linkgeek draws (the folder shown, else the first one of the player's games). */
function xuLucky() {
  const drawn = (k) => !(XH.shape(k, XH.defaults(k)) || { sample: true }).sample;
  const games = COMP.data.games.filter((g) => drawn(g.key));
  const game = (games.find((g) => g.key === XU.filter) || games.find((g) => g.gameId) || games[0] || COMP.data.games[0]).key;
  xuStart({ id: null, name: '', game, v: XH.random(game), legacy: false, lucky: true });
}
function xuReroll() {
  const d = XU.draft; if (!d) return;
  xuFlush(); d.conv = null; d.v = XH.random(d.game); xuFit(); xuCommit(['Nouveau tirage'], undefined, false); render(true);
}
function xuConvert(id) {
  const x = COMP.data.crosshairs.find((c) => c.id === id); const to = x && xuOtherGame(x.game); if (!to) return;
  const r = XH.convertInfo(x.game, x.v, to); if (!r) return toast('Conversion impossible', true);
  const short = xuGame(to).short;
  xuStart({ id: null, name: XH.cleanName(x.name.slice(0, XH.NAME_MAX - short.length - 3) + ' (' + short + ')'), game: to, v: r.v, legacy: false, tags: xuTags(x), conv: { from: x.game, to, lost: r.lost } });
}
function xuProUse(id) {
  const p = XHP.LIST.find((q) => q.id === id); if (!p) return;
  xuStart({ id: null, name: XH.cleanName(p.player), game: p.game, v: XH.clean(p.game, p.v), legacy: false, tags: ['Pro'] });
}
function xuProCopy(id) {
  const p = XHP.LIST.find((q) => q.id === id); if (!p) return;
  navigator.clipboard.writeText(p.code).then(() => xuCopied(p.game, p.player), () => toast('Copie impossible', true));
}
// what a conversion could not carry over (the codes come from XH.convertInfo)
const XU_LOST = { outer: 'Lignes extérieures', errors: 'Ouverture au tir et en déplacement', sections: 'Viseurs de visée (ADS) et de sniper', vlen: 'Longueur verticale séparée',
  outlineThick: 'Épaisseur du contour', dotSize: 'Taille du point central', shape: 'Forme du viseur (cercle, carré…)', dynamic: 'Mouvement du viseur (il devient fixe)', tstyle: 'Style en T',
  recoil: 'Suivi du recul', outlineHalf: 'Demi-contours', outlineColor: 'Couleur du contour', overlap: 'Lignes qui se croisent (écart négatif)', limited: 'Réglages que ce jeu ne propose pas' };
/** The warning shown as long as the draft is the result of a conversion (it goes away when the history leaves that game). */
function xuConvHtml() {
  const d = XU.draft; const c = d && d.conv; if (!c || c.to !== d.game) return '';
  return `<div class="ml-note warn xh-conv">${ML_IC.warn}<div><b>Conversion approximative</b> <span class="xh-convfrom"><span>depuis</span> <span translate="no">${esc(xuGame(c.from).name)}</span></span>
    <p>Les deux jeux ne dessinent pas leurs viseurs de la même façon : le résultat s'en approche, sans être identique. Compare l'aperçu avant d'enregistrer.</p>
    ${c.lost.length ? `<div class="xh-lost"><span class="cp-lbl">Non repris</span>${c.lost.map((k) => `<span class="xh-lostk">${XU_LOST[k] || k}</span>`).join('')}</div>` : ''}</div></div>`;
}

/* ---------- éditeur : aperçu (zoom, déplacement, grille de pixels, comparaison), code, fiche ---------- */
/** One crosshair on the stage: the screenshot behind it, the picture, the pixel grid over it. */
function xuLayerHtml(x, tag) {
  const s = xuShapeOf(x, false); const zc = XU.z / xuDpr(); const ub = xuUserBg(); const n = (v) => Math.round(v * 100) / 100;
  let pic = '';
  if (s && (s.lines.length || s.dot || s.ring)) {
    const box = n((Math.ceil(xuExtent(s) * XU.z) * 2 + 8) / xuDpr()); // a whole, even number of screen pixels
    // the size is forced inline: page styles give every svg of the tool pages an icon size
    pic = XH.svg(s, box, zc).replace('<svg', `<svg style="width:${box}px;height:${box}px;max-width:none;stroke:none;left:${XU.x}px;top:${XU.y}px"`);
  }
  // an imported screenshot stands for the whole game screen: its height is the resolution chosen
  const k = ub ? (XU.res / ub.h) * zc : 0;
  const shot = ub ? `<i class="xh-shot${k > 1.5 ? ' px' : ''}" style="background-image:url('${esc(ub.url)}');background-size:${n(ub.w * k)}px ${n(ub.h * k)}px;background-position:calc(50% + ${XU.x}px) calc(50% + ${XU.y}px)"></i>` : '';
  // pixel grid: one cell per pixel of the game's screen, lined up with the edges of the first thing drawn
  const t = s ? (s.lines[0] ? s.lines[0].t : s.dot ? s.dot.s : 0) : 0; const off = Math.round(t) % 2 ? zc / 2 : 0;
  const grid = XU.grid && XU.z >= 4 ? `<i class="xh-gridl" style="background-size:${n(zc)}px ${n(zc)}px;background-position:calc(50% + ${n(XU.x + off + zc / 2)}px) calc(50% + ${n(XU.y + off + zc / 2)}px)"></i>` : '';
  return `<div class="xh-half">${shot}${pic || '<span class="xh-void">Rien à afficher : active les lignes ou le point central.</span>'}${grid}${tag}</div>`;
}
function xuStageInner() {
  const d = XU.draft; const other = xuOther();
  const tag = (html) => `<span class="xh-tag">${html}</span>`;
  const halves = other ? xuLayerHtml(d, tag('<span>Actuel</span>')) + xuLayerHtml(other, tag(other.name ? `<span translate="no">${esc(other.name)}</span>` : '<span>Enregistré</span>')) : xuLayerHtml(d, '');
  const s = xuShapeOf(d, true); const e = s && !s.sample && (s.lines.length || s.dot || s.ring) ? Math.round(xuExtent(s) * 2) : 0;
  const read = e ? `<span class="xh-read"><b translate="no">${e} px</b><span translate="no">${xuNum((e / XU.res) * 100, 2)} %</span><span>de la hauteur de l'écran</span></span>` : '';
  return `${halves}<i class="xh-hud"></i><span class="xh-how">Molette : zoom · Glisser : déplacer · Double-clic : recentrer</span>${read}<span class="xh-zl" translate="no">×${XU.z}</span>`;
}
/** Redraws the preview only (zoom, pan, spread held): the rest of the page does not move. */
function xuPaint() {
  const st = document.getElementById('xh-stage'); if (!st || !XU.draft) return;
  st.innerHTML = xuStageInner();
  document.querySelectorAll('[data-xh-z]').forEach((b) => { b.disabled = XU.z === XU_ZOOMS[b.dataset.xhZ === '1' ? XU_ZOOMS.length - 1 : 0]; });
  RENDERED.html = '';
}
function xuPaintSoon() { if (!XU.raf) XU.raf = requestAnimationFrame(() => { XU.raf = 0; xuPaint(); }); }
/** One step in or out, keeping the point (cx, cy) — measured from the centre of the preview — where it is. */
function xuZoomBy(dir, cx, cy) {
  const i = XU_ZOOMS.indexOf(XU.z); const j = xuClamp((i < 0 ? 5 : i) + dir, 0, XU_ZOOMS.length - 1); if (XU_ZOOMS[j] === XU.z) return;
  const k = XU_ZOOMS[j] / XU.z; const snap = (v) => Math.round(v * xuDpr()) / xuDpr();
  XU.x = snap(cx - (cx - XU.x) * k); XU.y = snap(cy - (cy - XU.y) * k); XU.z = XU_ZOOMS[j]; xuPaint();
}
function xuTilesHtml() {
  const d = XU.draft; const sec = xuSec(); const pic = xuPicture(d.game, d.v, 1, 84, sec); const s = XH.shape(d.game, d.v, sec); const cur = xuBgKey();
  const low = (cols) => d.game !== 'fortnite' && cols.some((c) => { const r = XH.visibility(s, c, XU.vision); return r && !r.ok; });
  const tile = (key, label, cols, style) => `<button class="xh-tile xh-bg ${key.startsWith('u:') ? 'shot' : key}${cur === key ? ' on' : ''}${low(cols) ? ' low' : ''}" data-xh-bg="${key}"${style} title="${label}" aria-label="${label}" aria-pressed="${cur === key}">${pic}</button>`;
  const own = COMP.data.backgrounds || [];
  return XU_BGS.map(([k, label, cols]) => tile(k, label, cols, '')).join('')
    + own.map((b) => `<span class="xh-tilew">${tile('u:' + b.id, 'Capture importée', [b.c], ` style="background-image:url('${esc(b.url)}')"`)}<button class="xh-tiledel" data-xh-bgdel="${b.id}" title="Supprimer ce fond" aria-label="Supprimer ce fond">${XU_IC.x}</button></span>`).join('')
    + (own.length < (COMP.data.backgroundMax || 0) ? `<button class="xh-tile xh-add" data-xh-bgadd title="Importer une capture d'écran" aria-label="Importer une capture d'écran">${XU_IC.plus}</button>` : '');
}
/** « Tir » / « Déplacement » held, colour vision, the crosshair to compare with. */
function xuToolsHtml() {
  const d = XU.draft; const dyn = XH.dynamic(d.game, d.v, xuSec()); XU.dyn = JSON.stringify(dyn);
  const hold = (k, label, how) => `<button class="btn-glass sm xh-hold${XU.hold[k] ? ' on' : ''}" data-xh-hold="${k}" aria-pressed="${XU.hold[k]}" title="${how}"${dyn[k] ? '' : ' disabled'}>${label}</button>`;
  const others = COMP.data.crosshairs.filter((x) => x.id !== d.id).sort((a, b) => (b.game === d.game) - (a.game === d.game) || b.at - a.at);
  return `<div class="xh-tools">
      <div class="xh-holds"><span class="cp-lbl">Maintenir pour voir</span><div>${hold('fire', 'Tir', 'Maintiens le bouton ou la touche Espace')}${hold('move', 'Déplacement', 'Maintiens le bouton ou Maj + Espace')}</div></div>
      <label><span class="cp-lbl">Vision des couleurs</span><select class="select" data-xh-vision>${XU_VISIONS.map(([k, l]) => `<option value="${k}"${XU.vision === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label><span class="cp-lbl">Comparer avec</span><select class="select" data-xh-cmp><option value="">Aucun viseur</option>${d.id ? `<option value="saved"${XU.cmp === 'saved' ? ' selected' : ''}>Version enregistrée</option>` : ''}${others.map((x) => `<option value="${x.id}"${XU.cmp === x.id ? ' selected' : ''} translate="no">${esc(x.name)} · ${esc(xuGame(x.game).short)}</option>`).join('')}</select></label>
    </div>
    <p class="ml-fine">${dyn.fire || dyn.move ? 'Écartement indicatif : dans le jeu, il dépend de l\'arme. Raccourcis : Espace pour le tir, Maj + Espace pour le déplacement.' : 'Ce viseur reste fixe quand tu tires ou te déplaces.'}</p>`;
}
/** Says when the crosshair is hard to see on the background shown, or on another one (3:1 at least: WCAG, graphics). */
function xuAlertHtml() {
  const d = XU.draft; const s = xuShapeOf(d, true); if (!s || d.game === 'fortnite') return '';
  const seen = (cols) => cols.map((c) => XH.visibility(s, c, XU.vision)).filter(Boolean);
  const key = xuBgKey(); const here = seen(xuBgColors(key)); if (!here.length) return '';
  const bad = here.some((r) => !r.ok); const worst = here.reduce((a, b) => (b.ratio < a.ratio ? b : a));
  const others = XU_BGS.filter(([k, , cols]) => k !== key && seen(cols).some((r) => !r.ok));
  if (!bad && !others.length) return '';
  const edged = !!(s.outline && s.outline.a >= 0.5);
  const tip = !edged && XHS.controls(d.game, xuSec()).some((c) => c.tab === 'outline') ? 'Active le contour ou choisis une autre couleur.' : edged ? 'Le contour ne suffit pas ici : choisis une autre couleur.' : 'Choisis une autre couleur.';
  return `<div class="xh-alert${bad ? '' : ' soft'}" role="status">${ML_IC.warn}<div>
    ${bad ? `<p><b>Peu visible sur ce fond</b> <span class="xh-ratio"><span>Contraste</span> <b translate="no">${xuNum(worst.ratio)} : 1</b> <span>(3 : 1 conseillé)</span></span></p><p>${tip}</p>` : ''}
    ${others.length ? `<p><span>${bad ? 'Aussi peu visible sur :' : 'Peu visible sur :'}</span> ${others.map(([, label]) => `<span>${label}</span>`).join(', ')}</p>` : ''}
    ${XU.vision ? '<p>Calculé pour la vision des couleurs choisie.</p>' : ''}</div></div>`;
}
const XU_RES_NOTE = {
  valorant: 'Valorant compte en pixels à toutes les résolutions : sur un écran plus fin, le viseur paraît plus petit. C\'est ce que rapportent les guides ; Riot ne le précise pas.',
  cs2: 'CS2 recalcule le viseur pour la hauteur de l\'écran : il garde la même taille à l\'œil.',
  desktop: 'Le viseur Bureau est dessiné en pixels de ton écran : la résolution du jeu ne le change pas.',
};
/** What the preview shows and what it cannot show for this crosshair, said plainly. */
function xuNoteHtml() {
  const d = XU.draft; const s = xuShapeOf(d, true) || {};
  const more = s.sample ? 'Ce jeu dessine son propre réticule : l\'aperçu montre seulement la couleur choisie.'
    : s.partial ? 'Linkgeek ne sait pas dessiner cette forme : l\'aperçu montre seulement les lignes et le point.'
      : s.approx ? 'Aperçu indicatif : la taille exacte dans le jeu n\'est pas documentée.' : '';
  const res = s.sample ? '' : d.game === 'overwatch' ? (d.v.scale ? 'Overwatch agrandit le viseur avec la résolution (« Scale with Resolution » activé).' : 'Overwatch garde le viseur en pixels (« Scale with Resolution » désactivé).') : XU_RES_NOTE[d.game] || '';
  const first = d.game === 'desktop' ? 'Linkgeek affiche ce viseur sur ton écran seulement quand tu cliques sur « Afficher sur l\'écran » ou utilises le raccourci.' : 'C\'est une image dans Linkgeek : rien n\'est affiché par-dessus ton jeu.';
  return `<p class="ml-fine">${first}</p>${res ? `<p class="ml-fine">${res}</p>` : ''}${more ? `<p class="ml-fine xh-flag">${more}</p>` : ''}${XU.vision ? '<p class="ml-fine">La vision des couleurs est une simulation approximative.</p>' : ''}`;
}
function xuCodeHtml() {
  const d = XU.draft; const code = XH.encode(d.game, d.v); const pic = XH.exportSvg(d.game, d.v, 512, d.game === 'valorant' ? XU.sec : undefined);
  return `${code ? `<div class="xh-code"><code id="xh-code" translate="no">${esc(code)}</code><button class="btn-glass sm" data-xh-copy="draft">${XU_IC.copy}Copier le code</button></div>` : ''}
    ${d.game === 'desktop' ? xuScreenHtml(d) : `<p class="ml-fine xh-where">${XHS.WHERE[d.game] || XU_NOCODE}</p>`}
    ${pic ? `<div class="xh-export"><span class="cp-lbl">Exporter l'image</span><button class="btn-glass sm" data-xh-export="png" data-id="draft" title="Image PNG, fond transparent">PNG</button><button class="btn-glass sm" data-xh-export="svg" data-id="draft" title="Image vectorielle SVG, fond transparent">SVG</button><small><span>Fond transparent</span> · <span translate="no">${pic.box} × ${pic.box}</span></small></div>` : ''}`;
}
/** After a copy: the code is in the clipboard, and the page says where to paste it in the game. */
function xuCopied(game, name) {
  toast('Code copié');
  if (XU.mode === 'edit') { const w = document.querySelector('.xh-where'); if (w) { w.classList.remove('lit'); void w.offsetWidth; w.classList.add('lit'); } return; }
  XU.copied = { game, name }; const n = document.getElementById('xh-copiedbox'); if (n) { n.innerHTML = xuCopiedHtml(); RENDERED.html = ''; }
}
function xuCopiedHtml() {
  const c = XU.copied; if (!c || !XHS.WHERE[c.game]) return '';
  return `<div class="ml-note xh-copied" role="status">${XU_IC.copy}<div><b><span>Code copié :</span> <span translate="no">${esc(c.name)}</span></b><p>${XHS.WHERE[c.game]}</p></div><button class="xh-ib" data-xh-copiedx title="Fermer" aria-label="Fermer">${XU_IC.x}</button></div>`;
}
/** The crosshair as a picture file (transparent): the SVG comes from src/crosshair.js, the PNG is that SVG drawn on a canvas. */
async function xuExport(kind, x, sec) {
  const pic = XH.exportSvg(x.game, x.v, 512, sec);
  if (!pic) return toast('Ce viseur ne peut pas être exporté en image', true);
  let data = pic.svg;
  if (kind === 'png') {
    try {
      data = await new Promise((ok, ko) => {
        const img = new Image();
        img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = pic.box; c.getContext('2d').drawImage(img, 0, 0, pic.box, pic.box); ok(c.toDataURL('image/png')); };
        img.onerror = () => ko(new Error('image'));
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(pic.svg);
      });
    } catch { return toast('Export impossible', true); }
  }
  let res; try { res = await api.competitiveExport(kind, data, XH.cleanName(x.name) || 'viseur'); } catch { res = { error: 'Export impossible' }; }
  if (res && res.error) return toast(res.error, true);
  if (res && res.path) toast('Image enregistrée');
}
function xuSheetHtml() {
  const d = XU.draft; const sh = XHS.sheet(d.game, d.v, xuFr()); if (!sh) return '';
  const open = !sh.code || XU.sheet;
  const row = (r) => `<div class="xh-sh-r"><dt><b translate="no">${esc(r.name)}</b><small>${r.grp === r.label ? `<span>${r.label}</span>` : `<span>${r.grp}</span> · <span>${r.label}</span>`}</small>${r.hint ? `<small>${r.hint}</small>` : ''}${r.at ? `<small class="xh-at" translate="no">${esc(r.at)}</small>` : ''}</dt>
    <dd${r.text ? '' : ' translate="no"'}>${esc(r.value)}</dd></div>`;
  const secs = sh.sections.filter((s) => s.rows.length).map((s) => `<div class="xh-sh-sec">${s.label ? `<h3><span>${s.label}</span><span class="xh-ig" translate="no">${esc(s.name)}</span></h3>` : ''}
    <dl class="xh-sh-grid">${s.rows.filter((r) => r.name).map(row).join('')}</dl></div>`).join('');
  const extra = sh.extra.length ? `<div class="xh-sh-sec"><h3><span>À régler dans le jeu</span></h3>
    <dl class="xh-sh-grid">${sh.extra.map((x) => `<div class="xh-sh-r"><dt><b translate="no">${esc(x.ig)}</b></dt><dd class="na">—</dd></div>`).join('')}</dl><p class="ml-fine">${sh.extra[0].why}</p></div>` : '';
  return `<header class="xh-sh-h"><div><h2>Réglages à recopier dans le jeu</h2>
      <p class="xh-path"><span>Dans le jeu :</span> <b translate="no">${esc(sh.path)}</b></p></div>
      ${sh.code ? `<button class="btn-glass sm" data-xh-sheet aria-expanded="${open}">${open ? 'Masquer la fiche' : 'Afficher la fiche'}</button>` : ''}</header>
    ${sh.code && !open ? '<p class="ml-fine">Le code suffit pour ce jeu. La fiche sert si tu préfères régler le viseur à la main.</p>' : ''}
    ${open ? `${secs}${extra}<ul class="xh-notes">${sh.notes.map((n) => `<li>${n}</li>`).join('')}</ul>` : ''}`;
}

/* ---------- éditeur : formulaire ---------- */
function xuHead(c) {
  const d = XU.draft; const n = XHS.name(d.game, d.v, c, xuFr());
  return `<div class="xh-rl"><span class="xh-lb">${c.label}</span>${n ? `<span class="xh-ig" translate="no">${esc(n)}</span>` : ''}</div>
    ${c.hint ? `<small class="xh-hint">${c.hint}</small>` : ''}${c.at ? `<small class="xh-hint xh-at" translate="no">${esc(c.at)}</small>` : ''}`;
}
// `XU.said`: the reason just written above, in the same block — it is not repeated under every greyed setting
const xuWhy = (off) => { if (!off || off === XU.said) return ''; XU.said = off; return `<p class="xh-why">${off}</p>`; };
function xuRange(c, off) {
  const v = XHS.get(XU.draft.v, c.p); const lo = Math.min(c.min, v); const hi = Math.max(c.max, v); const k = c.unit === 'c' ? 100 : 1;
  const unit = c.unit === '%' ? '%' : c.unit === 'px' ? 'px' : c.unit === '°' ? '°' : '';
  return `<div class="xh-ctl${off ? ' off' : ''}">${xuHead(c)}
    <div class="xh-rc"><input type="range" class="xh-range" min="${lo}" max="${hi}" step="${c.step}" value="${v}" data-xh-set="${c.p}" aria-label="${c.label}"${off ? ' disabled' : ''}>
      <span class="xh-numw"><input type="number" class="xh-num" step="${c.step / k}" value="${XHS.shown(c, v)}" data-xh-num="${c.p}" aria-label="${c.label}" translate="no"${off ? ' disabled' : ''}>${unit ? `<i translate="no">${unit}</i>` : ''}</span></div>
    ${xuWhy(off)}</div>`;
}
function xuToggle(c, off) {
  const on = !!XHS.get(XU.draft.v, c.p);
  return `<div class="xh-ctl tog${off ? ' off' : ''}"><div class="xh-tl">${xuHead(c)}</div>
    <button class="switch ${on ? 'on' : ''}" data-xh-sw="${c.p}" role="switch" aria-checked="${on}" aria-label="${c.label}"${off ? ' disabled' : ''}><i></i></button>${xuWhy(off)}</div>`;
}
function xuSelect(c, off) {
  const v = XHS.get(XU.draft.v, c.p); const fr = xuFr(); const nm = (o) => esc(fr && o[2] ? o[2] : o[1]); const dis = off ? ' disabled' : '';
  let body;
  if (c.palette) {
    const cur = c.opts.find((o) => o[0] === v) || c.opts[0];
    body = `<div class="xh-colors">${c.opts.map((o) => `<button class="xh-sw${o[0] === v ? ' on' : ''}" data-xh-pal="${c.p}" data-v="${o[0]}" style="background:${o[3]}" title="${nm(o)}" aria-label="${nm(o)}" aria-pressed="${o[0] === v}" translate="no"${dis}></button>`).join('')}
      <output class="xh-cv" translate="no">${nm(cur)}</output></div>`;
  } else if (c.opts.length <= 3) {
    body = `<div class="segmented xh-seg">${c.opts.map((o) => `<button class="${o[0] === v ? 'active' : ''}" data-xh-seg="${c.p}" data-v="${o[0]}" translate="no"${dis}>${nm(o)}</button>`).join('')}</div>`;
  } else {
    body = `<select class="select xh-sel" data-xh-sel="${c.p}" aria-label="${c.label}" translate="no"${dis}>${c.opts.map((o) => `<option value="${o[0]}"${o[0] === v ? ' selected' : ''}>${nm(o)}</option>`).join('')}</select>`;
  }
  return `<div class="xh-ctl${off ? ' off' : ''}">${xuHead(c)}${body}${xuWhy(off)}</div>`;
}
function xuColorCtl(c, off) {
  const d = XU.draft; const col = XHS.color(d.v, c); const dis = off ? ' disabled' : '';
  const presets = c.mode === 'rgb' ? XU_SWATCHES : XH.V_COLORS;
  const title = (h, i) => (c.mode === 'rgb' ? h : XH.V_COLOR_NAMES[i]);
  return `<div class="xh-ctl${off ? ' off' : ''}">${xuHead(c)}
    <div class="xh-colors">${presets.map((h, i) => `<button class="xh-sw${h === col ? ' on' : ''}" data-xh-color="${h}" data-c="${c.p}" style="background:${h}" title="${title(h, i)}" aria-label="${title(h, i)}" aria-pressed="${h === col}" translate="no"${dis}></button>`).join('')}
      <label class="xh-custom${presets.includes(col) ? '' : ' on'}"><input type="color" value="${col}" data-xh-custom="${c.p}" aria-label="Couleur personnalisée"${dis}><span>Autre</span></label>
      <input class="ep-input xh-hex" maxlength="7" value="${col.toUpperCase()}" data-xh-hex="${c.p}" spellcheck="false" autocomplete="off" aria-label="Code couleur" translate="no"${dis}>
      ${c.mode === 'rgb' ? '' : `<output class="xh-cv" translate="no">${esc(XHS.value(d.game, d.v, c, xuFr()))}</output>`}</div>
    ${xuWhy(off)}</div>`;
}
function xuControl(c) {
  const off = XHS.why(XU.draft.game, XU.draft.v, c);
  return c.kind === 'range' ? xuRange(c, off) : c.kind === 'toggle' ? xuToggle(c, off) : c.kind === 'select' ? xuSelect(c, off) : xuColorCtl(c, off);
}
/** The controls of one tab, grouped as in the game's menu. */
function xuGroups(list, lock) {
  const groups = [];
  for (const c of list) { let g = groups.find((x) => x.h === c.grp); if (!g) groups.push((g = { h: c.grp, list: [] })); g.list.push(c); }
  return groups.map((g) => { XU.said = lock; return `<section class="xh-group"><header><h3>${g.h}</h3></header>${g.list.map(xuControl).join('')}</section>`; }).join('');
}
/** What this game does not offer in a tab: greyed, each with its reason. */
function xuAbsent(tab) {
  const d = XU.draft; const miss = XHS.missing(d.game).filter((m) => m.tab === tab); const extra = XHS.extra(d.game).filter((x) => x.tab === tab);
  const reasons = []; for (const m of miss) { let r = reasons.find((x) => x.why === m.why); if (!r) reasons.push((r = { why: m.why, labels: [] })); r.labels.push(m.label); }
  return `${extra.length ? `<section class="xh-group xh-na"><header><h3>À régler dans le jeu</h3></header><ul>${extra.map((x) => `<li translate="no">${esc(x.ig)}</li>`).join('')}</ul><p class="xh-why">${extra[0].why}</p></section>` : ''}
    ${reasons.map((r) => `<section class="xh-group xh-na"><header><h3>Absent de ce jeu</h3></header><ul>${r.labels.map((l) => `<li>${l}</li>`).join('')}</ul><p class="xh-why">${r.why}</p></section>`).join('')}`;
}
function xuForm() {
  const d = XU.draft; const sec = xuSec(); const all = xuControls(); const val = d.game === 'valorant';
  const top = all.filter((c) => c.tab === 'top');
  const own = val && d.v.g.s === 1 && d.v.g.p === 0; const lock = XHS.lock(d.game, d.v, sec);
  XU.said = null;
  const secs = val ? `<div class="segmented xh-secs" role="tablist" aria-label="Viseur">${XHS.SECTIONS.map(([k, label, ig, igFr]) => `<button class="${sec === k ? 'active' : ''}" data-xh-sec="${k}" role="tab" aria-selected="${sec === k}"><span>${label}</span>${(xuFr() ? igFr : ig) === label ? '' : `<small translate="no">${esc(xuFr() ? igFr : ig)}</small>`}</button>`).join('')}</div>` : '';
  const topHtml = top.length ? `<section class="xh-group xh-topg">${top.map(xuControl).join('')}
      ${sec === 'a' ? `<button class="btn-glass sm xh-copyp" data-xh-copyp${own ? '' : ' disabled'}>Recopier les valeurs du viseur principal</button>` : ''}${lock && XU.said !== lock ? `<p class="xh-why">${lock}</p>` : ''}</section>` : '';
  const reset = `<button class="btn-glass sm xh-reset" data-xh-reset${lock ? ' disabled' : ''}>Remettre les valeurs de départ</button>`;
  if (sec === 's') return `${secs}${topHtml}${xuGroups(all.filter((c) => c.tab !== 'top'), lock)}${reset}`;
  const tabs = `<div class="segmented xh-tabs" role="tablist" aria-label="Réglages">${XHS.TABS.map(([k, label]) => `<button class="${XU.tab === k ? 'active' : ''}${all.some((c) => c.tab === k) ? '' : ' none'}" data-xh-tab="${k}" role="tab" aria-selected="${XU.tab === k}">${label}</button>`).join('')}</div>`;
  return `${secs}${topHtml}${tabs}<div class="xh-pane" role="tabpanel">${xuGroups(all.filter((c) => c.tab === XU.tab), lock)}${all.some((c) => c.tab === XU.tab) ? reset : ''}${xuAbsent(XU.tab)}</div>`;
}
/** The left zone stays in view while the settings scroll, but only when it fits in the window. */
function xuStick() {
  const l = document.querySelector('.xh-left'); if (!l) return;
  let sc = l.parentElement; while (sc && sc !== document.body && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
  const free = l.offsetHeight > (sc && sc !== document.body ? sc.clientHeight : window.innerHeight) - 8;
  if (free !== XU.free) { XU.free = free; l.classList.toggle('free', free); RENDERED.html = ''; }
}
/** Undo, redo and the list of what changed (the newest first). */
function xuHistHtml() {
  const n = XU.hist.length;
  const item = (h, i) => `<button class="${i === XU.hi ? 'cur' : i > XU.hi ? 'undone' : ''}" data-xh-go="${i}" role="menuitem"><span class="xh-hp">${h.parts.map((t) => `<span>${t}</span>`).join('<i>›</i>')}</span>${h.value === undefined ? '' : `<b${h.text ? '' : ' translate="no"'}>${esc(h.value)}</b>`}</button>`;
  return `<div class="xh-hist">
    <button class="xh-ib" data-xh-undo title="Annuler la modification (Ctrl+Z)" aria-label="Annuler la modification (Ctrl+Z)"${XU.hi > 0 ? '' : ' disabled'}>${XU_IC.undo}</button>
    <button class="xh-ib" data-xh-redo title="Rétablir la modification (Ctrl+Maj+Z)" aria-label="Rétablir la modification (Ctrl+Maj+Z)"${XU.hi < n - 1 ? '' : ' disabled'}>${XU_IC.redo}</button>
    <button class="xh-ib" data-xh-histopen aria-expanded="${XU.histOpen}" title="Historique des modifications" aria-label="Historique des modifications">${XU_IC.clock}${n > 1 ? `<small translate="no">${XU.hi} / ${n - 1}</small>` : ''}</button>
    ${XU.histOpen ? `<div class="xh-histpop" role="menu" aria-label="Historique des modifications"><h3>Historique</h3><div class="xh-histlist">${XU.hist.map(item).reverse().join('')}</div></div>` : ''}
  </div>`;
}
function xuEditor() {
  const d = XU.draft; const sample = !!(XH.shape(d.game, d.v) || {}).sample;
  XU.whys = xuWhys(); requestAnimationFrame(xuStick);
  const filters = Object.keys(XH.VISION).map((k) => { const m = XH.VISION[k]; return `<filter id="xh-cb-${k}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${m[0]} ${m[1]} ${m[2]} 0 0 ${m[3]} ${m[4]} ${m[5]} 0 0 ${m[6]} ${m[7]} ${m[8]} 0 0 0 0 0 1 0"/></filter>`; }).join('');
  return `<div class="page cp ml xh">
    <svg aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0"><defs>${filters}</defs></svg>
    <div class="page-head"><div><button class="ml-back" data-xh-cancel>${ML_IC.back}Crosshair</button><h1>${d.id ? 'Modifier le viseur' : 'Nouveau viseur'}</h1></div>
      <div class="xh-top"><div id="xh-histbox">${xuHistHtml()}</div>${d.lucky ? `<button class="btn-glass sm" data-xh-reroll title="Tirer un autre viseur au hasard">${XU_IC.dice}Autre tirage</button>` : ''}<button class="btn-glass sm" data-xh-cancel>Annuler</button><button class="btn-play sm" data-xh-save>Enregistrer</button></div></div>
    ${d.legacy ? `<div class="ml-note warn">${ML_IC.warn}<div>Ancien code CS:GO converti : CS2 ne l'accepte plus. Vérifie l'aperçu, puis utilise le nouveau code ci-dessous.</div></div>` : ''}
    ${xuConvHtml()}
    <div class="xh-edit" id="xh-edit" style="--xh-split:${XU.split}%">
      <section class="panel xh-left${XU.free ? ' free' : ''}">
        <div class="xh-bar">
          <div class="xh-barl"><span class="cp-lbl">Résolution du jeu</span><div class="segmented xh-res" role="group" aria-label="Résolution du jeu"${sample ? ' title="Ce jeu dessine son propre réticule : la résolution ne change pas l\'aperçu."' : ''}>${XH.SCREENS.map(([h, label, w]) => `<button class="${XU.res === h ? 'active' : ''}" data-xh-res="${h}" aria-pressed="${XU.res === h}" title="${w} × ${h}" translate="no"${sample ? ' disabled' : ''}>${label}</button>`).join('')}</div></div>
          <div class="xh-zoomc">
            <button class="xh-ib${XU.grid ? ' on' : ''}" data-xh-grid aria-pressed="${XU.grid}" title="Grille de pixels (à partir du zoom ×4)" aria-label="Grille de pixels (à partir du zoom ×4)">${XU_IC.grid}</button>
            <button class="xh-ib" data-xh-z="-1" title="Zoom arrière" aria-label="Zoom arrière"${XU.z === XU_ZOOMS[0] ? ' disabled' : ''}>${XU_IC.minus}</button>
            <button class="xh-ib" data-xh-z="1" title="Zoom avant" aria-label="Zoom avant"${XU.z === XU_ZOOMS[XU_ZOOMS.length - 1] ? ' disabled' : ''}>${XU_IC.plus}</button>
            <button class="xh-ib" data-xh-fit title="Recentrer et ajuster" aria-label="Recentrer et ajuster">${XU_IC.fit}</button>
          </div>
        </div>
        <div class="xh-stage xh-bg ${xuUserBg() ? 'shot' : xuBgKey()}${xuOther() ? ' xh-two' : ''}" id="xh-stage" tabindex="0" role="group" aria-label="Aperçu du viseur" style="height:${XU.stageH}px${XU.vision ? `;filter:url(#xh-cb-${XU.vision})` : ''}">${xuStageInner()}</div>
        <div class="xh-grip row" data-xh-grip="stage" role="separator" aria-orientation="horizontal" tabindex="0" title="Glisse pour changer la hauteur de l'aperçu" aria-label="Glisse pour changer la hauteur de l'aperçu"><i></i></div>
        <div class="xh-tiles" id="xh-tiles">${xuTilesHtml()}</div><input type="file" id="xh-bgfile" accept="image/png,image/jpeg,image/webp" hidden>
        <div id="xh-toolsbox">${xuToolsHtml()}</div>
        <div id="xh-alert">${xuAlertHtml()}</div>
        <div id="xh-codebox">${xuCodeHtml()}</div>
        <div id="xh-note">${xuNoteHtml()}</div>
      </section>
      <div class="xh-grip col" data-xh-grip="split" role="separator" aria-orientation="vertical" tabindex="0" title="Glisse pour changer la largeur de l'aperçu" aria-label="Glisse pour changer la largeur de l'aperçu"><i></i></div>
      <section class="panel xh-right">
        <div class="xh-idrow">
          <label><span class="cp-lbl">Nom</span><input class="ep-input" id="xh-name" maxlength="${XH.NAME_MAX}" autocomplete="off" spellcheck="false" placeholder="Mon viseur" value="${esc(d.name)}" translate="no"></label>
          <label><span class="cp-lbl">Jeu</span><select class="select" data-xh-game>${xuGames().map((g) => `<option value="${g.key}"${g.key === d.game ? ' selected' : ''} translate="no">${esc(g.name)}</option>`).join('')}</select></label>
        </div>
        ${xuForm()}
      </section>
    </div>
    ${d.game === 'desktop' ? '' : `<section class="panel xh-sheet" id="xh-sheetbox">${xuSheetHtml()}</section>`}
  </div>`;
}
function viewCrosshair() { return XU.mode === 'edit' && XU.draft ? xuEditor() : xuLibrary(); }
/** Sliders and number boxes: refresh the picture, the code and the sheet without redrawing the controls. */
function xuLive() {
  const put = (id, html) => { const n = document.getElementById(id); if (n) n.innerHTML = html; };
  xuPaint(); put('xh-tiles', xuTilesHtml()); put('xh-note', xuNoteHtml()); put('xh-alert', xuAlertHtml()); put('xh-codebox', xuCodeHtml()); put('xh-sheetbox', xuSheetHtml());
  if (JSON.stringify(XH.dynamic(XU.draft.game, XU.draft.v, xuSec())) !== XU.dyn) put('xh-toolsbox', xuToolsHtml());
  xuScreenLive();
  RENDERED.html = '';
}

/* ---------- historique : annuler, rétablir ---------- */
/** Records the crosshair as it is now (nothing when it did not change). `parts` = where (French labels), `value` = the new value. */
function xuCommit(parts, value, text) {
  const d = XU.draft; const snap = JSON.stringify({ game: d.game, v: d.v });
  if (XU.hist[XU.hi] && XU.hist[XU.hi].snap === snap) return;
  XU.hist.length = XU.hi + 1; XU.hist.push({ snap, parts, value, text: !!text, conv: d.conv || null });
  if (XU.hist.length > 80) XU.hist.shift();
  XU.hi = XU.hist.length - 1; xuHistPaint();
}
const xuSecLabel = () => (XU.draft.game === 'valorant' ? [XHS.SECTIONS.find((x) => x[0] === xuSec())[1]] : []);
function xuCommitCtl(c) { const d = XU.draft; if (c) xuCommit([...xuSecLabel(), ...(c.grp === c.label ? [] : [c.grp]), c.label], XHS.value(d.game, d.v, c, xuFr()), c.kind === 'toggle'); }
function xuHistPaint() { const n = document.getElementById('xh-histbox'); if (n) { n.innerHTML = xuHistHtml(); RENDERED.html = ''; } }
/** A value typed but not yet confirmed (number box still focused) is recorded before moving in the history. */
function xuFlush() { xuCommit([...xuSecLabel(), 'Modification']); }
function xuGo(i) {
  if (!(i >= 0 && i < XU.hist.length) || i === XU.hi) return;
  const d = XU.draft; const o = JSON.parse(XU.hist[i].snap); const other = o.game !== d.game;
  XU.hi = i; d.game = o.game; d.v = o.v; d.conv = XU.hist[i].conv || null; XU.histOpen = false; // the warning belongs to the step it was made at
  if (other) { XU.sec = 'p'; XU.tab = xuFirstTab(d.game); }
  render(true);
}
function xuStep(dir) { xuFlush(); xuGo(XU.hi + dir); }

/* ---------- aperçu : écartement maintenu, fond importé ---------- */
/** « Tir » / « Déplacement » pressed or released: the lines open in 120 ms and close in 200 ms. */
function xuHold(k, on) {
  if (XU.hold[k] === on) return; XU.hold[k] = on;
  document.querySelectorAll(`[data-xh-hold="${k}"]`).forEach((b) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { XU.fire = XU.hold.fire ? 1 : 0; XU.move = XU.hold.move ? 1 : 0; return xuPaint(); }
  if (XU.anim) return;
  XU.animT = performance.now();
  const tick = (now) => {
    const dt = Math.min(50, now - XU.animT); XU.animT = now;
    const go = (cur, held) => (held ? Math.min(1, cur + dt / 120) : Math.max(0, cur - dt / 200));
    const f = go(XU.fire, XU.hold.fire); const m = go(XU.move, XU.hold.move); const moved = f !== XU.fire || m !== XU.move;
    XU.fire = f; XU.move = m; if (moved) xuPaint();
    XU.anim = XU.draft && moved ? requestAnimationFrame(tick) : 0;
  };
  XU.anim = requestAnimationFrame(tick);
}
function xuRelease() { xuHold('fire', false); xuHold('move', false); }
/** A screenshot becomes a background of the preview: shrunk to 2560×1440 at most, kept as a file on this PC only. */
async function xuImportBg(file) {
  if (!file) return;
  let bmp; try { bmp = await createImageBitmap(file); } catch { return toast('Image illisible', true); }
  const k = Math.min(1, 2560 / bmp.width, 1440 / bmp.height); const w = Math.round(bmp.width * k); const h = Math.round(bmp.height * k);
  if (w < 64 || h < 64) return toast('Image trop petite', true);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.drawImage(bmp, 0, 0, w, h); if (bmp.close) bmp.close();
  // the colour right behind the crosshair, for the contrast check
  const n = 40; const px = g.getImageData(Math.round(w / 2 - n / 2), Math.round(h / 2 - n / 2), n, n).data; const sum = [0, 0, 0];
  for (let i = 0; i < px.length; i += 4) { sum[0] += px[i]; sum[1] += px[i + 1]; sum[2] += px[i + 2]; }
  const c = '#' + sum.map((x) => ('0' + Math.round(x / (n * n)).toString(16)).slice(-2)).join('');
  let data = cv.toDataURL('image/jpeg', 0.88); if (data.length > 3.9e6) data = cv.toDataURL('image/jpeg', 0.7);
  const res = await xuCall('bgAdd', { data, w, h, c }, 'Fond ajouté');
  if (res) { XU.bg = 'u:' + res.id; xuPrefsSave(); render(true); }
}
/** Full redraw that gives the keyboard focus back to the control that had it. */
function xuRedraw() {
  setTimeout(() => {
    const a = document.activeElement; let sel = null;
    if (a && a.dataset) for (const k of ['xhSet', 'xhNum', 'xhHex', 'xhSel', 'xhSw', 'xhCustom']) if (a.dataset[k]) { sel = `[data-${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}="${a.dataset[k]}"]`; break; }
    render(true);
    if (sel) { const n = document.querySelector(sel); if (n) n.focus(); }
  }, 0);
}

/* ---------- actions ---------- */
function xuOpen(game) { XU.copied = null; XU.mode = 'lib'; XU.draft = null; XU.filter = game || null; XU.q = ''; XU.fav = false; XU.tag = null; XU.view = 'mine'; XU.proGame = null; XU.menu = null; XU.rename = null; XU.tagEdit = null; XU.importOpen = false; XU.importErr = ''; XU.confirmDel = null; }
function xuStart(draft) {
  XU.menu = null; XU.rename = null; XU.tagEdit = null; XU.copied = null;
  XU.draft = draft; XU.mode = 'edit'; XU.sec = 'p'; XU.tab = xuFirstTab(draft.game); XU.sheet = false; XU.confirmDel = null;
  XU.cmp = ''; XU.fire = 0; XU.move = 0; XU.hold = { fire: false, move: false }; XU.histOpen = false;
  XU.hist = [{ snap: JSON.stringify({ game: draft.game, v: draft.v }), parts: ['Départ'], value: undefined, text: false, conv: draft.conv || null }]; XU.hi = 0;
  xuFit(); render(true);
}
function xuLeave() { xuScreenRevert(); XU.mode = 'lib'; XU.draft = null; XU.hold = { fire: false, move: false }; XU.fire = 0; XU.move = 0; XU.drag = null; XU.histOpen = false; }
function xuNew() {
  const game = XU.filter || (COMP.data.games.find((g) => g.gameId) || COMP.data.games[0]).key;
  xuStart({ id: null, name: '', game, v: XH.defaults(game), legacy: false });
}
function xuEdit(id) {
  const x = COMP.data.crosshairs.find((c) => c.id === id); if (!x) return;
  xuStart({ id: x.id, name: x.name, game: x.game, v: XH.clean(x.game, x.v), legacy: false });
}
async function xuCall(op, payload, okMsg) {
  if (XU.busy) return null; XU.busy = true;
  let res; try { res = await api.competitiveCrosshair(op, payload); } catch { res = { error: 'Enregistrement impossible' }; }
  XU.busy = false;
  if (!res || res.error) { toast((res && res.error) || 'Enregistrement impossible', true); return null; }
  COMP.data = res.state; if (okMsg) toast(okMsg);
  return res;
}
async function xuSave() {
  const d = XU.draft; const name = XH.cleanName(d.name);
  if (!name) { toast('Donne un nom à ton viseur', true); const i = document.getElementById('xh-name'); if (i) i.focus(); return; }
  const shown = d.game === 'desktop' && !d.id && xuOnScreen(null);
  const res = await xuCall('save', { id: d.id, name, game: d.game, v: d.v, ...(!d.id && d.tags && d.tags.length ? { tags: d.tags } : {}) }, 'Viseur enregistré');
  if (!res) return;
  if (shown) xuOvApply(await api.competitiveOverlay('show', { id: res.id, name, v: d.v }).catch(() => null)); // the new crosshair on screen keeps its place
  xuLeave(); XU.flash = res.id; if (XU.filter && XU.filter !== d.game) XU.filter = d.game;
  XU.view = 'mine'; XU.q = ''; XU.fav = false; XU.tag = null;
  render(true); setTimeout(() => { XU.flash = null; }, 2500);
}
function xuCopy(id) {
  const x = id === 'draft' ? XU.draft : COMP.data.crosshairs.find((c) => c.id === id); if (!x) return;
  const code = XH.encode(x.game, x.v); if (!code) return;
  navigator.clipboard.writeText(code).then(() => xuCopied(x.game, x.name), () => toast('Copie impossible', true));
}
function xuImport() {
  const inp = document.getElementById('xh-import-in'); const d = XH.decode(inp ? inp.value : '');
  if (!d) { XU.importErr = 'Ce code n\'est pas reconnu. Colle un code de viseur Valorant ou CS2 complet.'; render(true); const i = document.getElementById('xh-import-in'); if (i) { i.value = inp ? inp.value : ''; i.focus(); } return; }
  XU.importOpen = false; XU.importErr = '';
  xuStart({ id: null, name: '', game: d.game, v: d.v, legacy: d.legacy });
}
function xuShareModal(id) {
  const x = COMP.data.crosshairs.find((c) => c.id === id); if (!x) return;
  const friends = ((state.friends && state.friends.friends) || []).slice().sort((a, b) => (a.state === 'offline') - (b.state === 'offline') || String(a.name).localeCompare(String(b.name)));
  const root = document.getElementById('modal-root');
  root.innerHTML = `<div class="modal-bg"><div class="modal xh-share" role="dialog" aria-label="Partager ce viseur">
    <div class="ep-head"><h2>Partager ce viseur</h2><button class="ep-x" data-xh-close title="Fermer" aria-label="Fermer">✕</button></div>
    <div class="xh-share-x"><span class="xh-chat-pv xh-bg wall">${xuPicture(x.game, x.v, 2, 56)}</span><div><b translate="no">${esc(x.name)}</b><small translate="no">${esc(xuGame(x.game).name)}</small></div></div>
    ${friends.length ? `<p class="ml-fine">Ton ami le reçoit dans la messagerie et peut l'ajouter à sa bibliothèque en un clic.</p>
      <div class="xh-friends">${friends.map((f) => `<button class="xh-fr" data-xh-friend="${esc(f.uid)}">${friendAvatar(f)}<b translate="no">${esc(f.name)}</b><span>Envoyer</span></button>`).join('')}</div>`
      : '<p class="xh-nofr">Connecte-toi et ajoute des amis pour partager un viseur dans la messagerie.</p>'}
  </div></div>`;
  root.onclick = async (e) => {
    if (e.target.closest('[data-xh-close]') || e.target.classList.contains('modal-bg')) { root.innerHTML = ''; root.onclick = null; return; }
    const fr = e.target.closest('[data-xh-friend]'); if (!fr || fr.disabled) return;
    const text = XH.token(x.name, x.game, x.v); if (!text) return toast('Ce viseur ne peut pas être partagé', true);
    fr.disabled = true;
    try { await api.chatSend(fr.dataset.xhFriend, text, {}); root.innerHTML = ''; root.onclick = null; toast('Viseur envoyé'); }
    catch (err) { fr.disabled = false; toast(typeof errMsg === 'function' ? errMsg(err) : 'Envoi impossible', true); }
  };
}
/** The card shown in the chat instead of the raw message. `mine` = sent by me (no import button). */
function xhChatCard(text, mine) {
  const t = XH.parseToken(text); if (!t) return '';
  const names = { valorant: 'Valorant', cs2: 'Counter-Strike 2', fortnite: 'Fortnite', apex: 'Apex Legends', overwatch: 'Overwatch 2', r6: 'Rainbow Six Siege' };
  names.desktop = xuDesktop().name;
  if (!names[t.game]) return '';
  const code = XH.encode(t.game, t.v); const tk = esc(text);
  const acts = `${mine ? '' : `<button class="xh-chat-go" data-xh-card="${tk}" title="Ajouter à ma bibliothèque">Importer</button>`}${code ? `<button class="xh-chat-cp" data-xh-cardcopy="${tk}" title="Copier le code pour le coller dans le jeu">${XU_IC.copy}<span>Copier le code</span></button>` : ''}`;
  return `<div class="xh-chat${mine ? ' mine' : ''}"><span class="xh-chat-pv xh-bg wall">${xuPicture(t.game, t.v, 3, 84) || '<span class="xh-void">Vide</span>'}</span>
    <span class="xh-chat-b"><span class="xh-chat-t"><small>Viseur partagé</small><b translate="no">${esc(t.name)}</b><small translate="no">${names[t.game]}</small></span>${acts ? `<span class="xh-chat-acts">${acts}</span>` : ''}</span></div>`;
}
/** What lists and quotes show for such a message. */
function xhChatPlain(text) { const t = typeof text === 'string' && text.startsWith('[[viseur:') ? XH.parseToken(text) : null; return t ? '⌖ ' + t.name : text; }
async function xuImportFromChat(text) {
  const t = XH.parseToken(text); if (!t) return toast('Ce viseur ne peut pas être lu', true);
  if (!COMP.data) { try { COMP.data = await api.competitiveGet(); } catch { return toast('Enregistrement impossible', true); } }
  const res = await xuCall('save', { name: t.name, game: t.game, v: t.v }, 'Viseur ajouté à ta bibliothèque');
  if (!res) return;
  xuOpen(t.game); XU.flash = res.id; COMP.tool = 'crosshair'; setTimeout(() => { XU.flash = null; }, 2500);
  if (state.view === 'competitive') render(true); else go('competitive');
}

document.addEventListener('click', async (e) => {
  const cc = e.target.closest('[data-xh-cardcopy]');
  if (cc) { const k = XH.parseToken(cc.dataset.xhCardcopy); const code = k && XH.encode(k.game, k.v); if (code) navigator.clipboard.writeText(code).then(() => toast('Code copié'), () => toast('Copie impossible', true)); return; }
  const card = e.target.closest('[data-xh-card]');
  if (card) return xuImportFromChat(card.dataset.xhCard);
  if (state.view !== 'competitive' || COMP.tool !== 'crosshair') return;
  const t = (sel) => e.target.closest(sel);
  let el;
  if (XU.mode === 'lib') {
    if ((el = t('[data-xh-menu]'))) { const id = el.dataset.xhMenu; XU.menu = XU.menu === id ? null : id; XU.confirmDel = null; XU.rename = null; return render(true); }
    xuMenuClose(); // any other click closes the card's menu (its own buttons are read below)
    if ((el = t('[data-xh-view]'))) { const v = el.dataset.xhView; XU.view = v === 'pros' || v === 'comm' ? v : 'mine'; XU.copied = null; XU.confirmDel = null; XU.tagEdit = null; if (XU.view === 'comm' && xgOnline()) xgLoad(false); return render(true); }
    if ((el = t('[data-xh-galsort]'))) { XG.sort = el.dataset.xhGalsort; XG.order = null; XU.confirmDel = null; return render(true); }
    if ((el = t('[data-xh-galgame]'))) { XG.game = el.dataset.xhGalgame || null; return render(true); }
    if (t('[data-xh-galmine]')) { XG.mine = !XG.mine; return render(true); }
    if (t('[data-xh-galload]')) { XG.data = undefined; render(true); return xgLoad(true); }
    if ((el = t('[data-xh-like]'))) return xgLike(el.dataset.xhLike);
    if ((el = t('[data-xh-galuse]'))) return xgUse(el.dataset.xhGaluse);
    if ((el = t('[data-xh-galcopy]'))) return xgCopy(el.dataset.xhGalcopy);
    if ((el = t('[data-xh-galreport]'))) return xgReport(el.dataset.xhGalreport);
    if ((el = t('[data-xh-galdel]'))) { const k = 'g:' + el.dataset.xhGaldel; if (XU.confirmDel !== k) { XU.confirmDel = k; return render(true); } XU.confirmDel = null; return xgRemove(el.dataset.xhGaldel); }
    if ((el = t('[data-xh-pub]'))) return xgPublishModal(el.dataset.xhPub);
    if (t('[data-xh-lucky]')) return xuLucky();
    if ((el = t('[data-xh-progame]'))) { XU.proGame = el.dataset.xhProgame || null; return render(true); }
    if (t('[data-xh-favf]')) { XU.fav = !XU.fav; return render(true); }
    if ((el = t('[data-xh-tag]'))) { const tg = el.dataset.xhTag; XU.tag = XU.tag && xuNorm(XU.tag) === xuNorm(tg) ? null : tg; return render(true); }
    if (t('[data-xh-clear]')) { XU.q = ''; XU.fav = false; XU.tag = null; XU.filter = null; XU.proGame = null; XG.game = null; XG.mine = false; return render(true); }
    if ((el = t('[data-xh-rename]'))) { XU.rename = el.dataset.xhRename; XU.tagEdit = null; render(true); const i = document.getElementById('xh-rename'); if (i) { i.focus(); i.select(); } return; }
    if ((el = t('[data-xh-tagedit]'))) { XU.tagEdit = el.dataset.xhTagedit; XU.rename = null; render(true); const i = document.getElementById('xh-tagin'); if (i) i.focus(); return; }
    if (t('[data-xh-tagdone]')) { await xuTagAdd(false); XU.tagEdit = null; return render(true); }
    if ((el = t('[data-xh-tagdel]'))) {
      const x = COMP.data.crosshairs.find((c) => c.id === XU.tagEdit); if (!x) return;
      await xuCall('tags', { id: x.id, tags: xuTags(x).filter((_, i) => i !== Number(el.dataset.xhTagdel)) });
      render(true); const i = document.getElementById('xh-tagin'); if (i) i.focus(); return;
    }
    if ((el = t('[data-xh-conv]'))) return xuConvert(el.dataset.xhConv);
    if ((el = t('[data-xh-todesk]'))) return xuToDesktop(el.dataset.xhTodesk);
    if ((el = t('[data-xh-prouse]'))) return xuProUse(el.dataset.xhProuse);
    if ((el = t('[data-xh-procopy]'))) return xuProCopy(el.dataset.xhProcopy);
  }  if (t('[data-xh-new]')) return xuNew();
  if (t('[data-xh-import-open]')) { XU.importOpen = !XU.importOpen; XU.importErr = ''; render(true); const i = document.getElementById('xh-import-in'); if (i) i.focus(); return; }
  if (t('[data-xh-import-go]')) return xuImport();
  if ((el = t('[data-xh-filter]'))) { XU.filter = el.dataset.xhFilter || null; XU.confirmDel = null; return render(true); }
  if (t('[data-xh-copiedx]')) { XU.copied = null; const n = document.getElementById('xh-copiedbox'); if (n) { n.innerHTML = ''; RENDERED.html = ''; } return; }
  if ((el = t('[data-xh-export]'))) { const x = el.dataset.id === 'draft' ? XU.draft : COMP.data.crosshairs.find((c) => c.id === el.dataset.id); if (x) return xuExport(el.dataset.xhExport, x, el.dataset.id === 'draft' && x.game === 'valorant' ? XU.sec : undefined); return; }
  if ((el = t('[data-xh-screen]'))) return xuScreen(el.dataset.xhScreen);
  if ((el = t('[data-xh-copy]'))) return xuCopy(el.dataset.xhCopy);
  if ((el = t('[data-xh-share]'))) return xuShareModal(el.dataset.xhShare);
  if ((el = t('[data-xh-dup]'))) { const r = await xuCall('duplicate', { id: el.dataset.xhDup }, 'Viseur dupliqué'); if (r) { XU.flash = r.id; render(true); setTimeout(() => { XU.flash = null; }, 2500); } return; }
  if ((el = t('[data-xh-fav]'))) { const on = el.getAttribute('aria-pressed') !== 'true'; if (await xuCall('favourite', { id: el.dataset.xhFav, on })) render(true); return; }
  if ((el = t('[data-xh-del]'))) {
    if (XU.confirmDel !== el.dataset.xhDel) { XU.confirmDel = el.dataset.xhDel; return render(true); }
    XU.confirmDel = null; if (await xuCall('delete', { id: el.dataset.xhDel }, 'Viseur supprimé')) render(true); return;
  }
  if ((el = t('[data-xh-edit]'))) return xuEdit(el.dataset.xhEdit);
  const d = XU.draft; if (!d) return;
  if (XU.histOpen && !t('.xh-hist')) { XU.histOpen = false; xuHistPaint(); }
  if (t('[data-xh-reroll]')) return xuReroll();
  if (t('[data-xh-cancel]')) { xuLeave(); return render(true); }
  if (t('[data-xh-undo]')) return xuStep(-1);
  if (t('[data-xh-redo]')) return xuStep(1);
  if (t('[data-xh-histopen]')) { XU.histOpen = !XU.histOpen; return xuHistPaint(); }
  if ((el = t('[data-xh-go]'))) { const i = Number(el.dataset.xhGo); XU.histOpen = false; xuFlush(); xuHistPaint(); return xuGo(i); }
  if (t('[data-xh-save]')) return xuSave();
  if ((el = t('[data-xh-bgdel]'))) { const id = el.dataset.xhBgdel; if (await xuCall('bgDelete', { id }, 'Fond supprimé')) { if (XU.bg === 'u:' + id) { XU.bg = 'wall'; xuPrefsSave(); } render(true); } return; }
  if (t('[data-xh-bgadd]')) { const f = document.getElementById('xh-bgfile'); if (f) { f.value = ''; f.click(); } return; }
  if ((el = t('[data-xh-bg]'))) { XU.bg = el.dataset.xhBg; xuPrefsSave(); return render(true); }
  if ((el = t('[data-xh-res]'))) { if (el.disabled) return; XU.res = Number(el.dataset.xhRes); xuPrefsSave(); return render(true); }
  if (t('[data-xh-grid]')) { XU.grid = !XU.grid; xuPrefsSave(); return render(true); }
  if ((el = t('[data-xh-z]'))) return xuZoomBy(Number(el.dataset.xhZ), 0, 0);
  if (t('[data-xh-fit]')) { xuFit(); return xuPaint(); }
  if ((el = t('[data-xh-reset]'))) {
    if (el.disabled) return; const sec = xuSec(); const tab = sec === 's' ? null : XU.tab;
    d.v = XHS.reset(d.game, d.v, sec, tab);
    xuCommit([...xuSecLabel(), ...(tab ? [XHS.TABS.find((x) => x[0] === tab)[1]] : [])], 'Valeurs de départ', true); toast('Valeurs de départ remises');
    return render(true);
  }
  if ((el = t('[data-xh-sec]'))) { XU.sec = el.dataset.xhSec; return render(true); }
  if ((el = t('[data-xh-tab]'))) { XU.tab = el.dataset.xhTab; return render(true); }
  if (t('[data-xh-sheet]')) { XU.sheet = !XU.sheet; return render(true); }
  if ((el = t('[data-xh-copyp]'))) { if (el.disabled) return; d.v = XHS.copyPrimary(d.v); xuCommit(xuSecLabel(), 'Viseur principal recopié', true); toast('Valeurs du viseur principal recopiées'); return render(true); }
  if ((el = t('[data-xh-sw]'))) { if (el.disabled) return; d.v = XHS.set(d.game, d.v, el.dataset.xhSw, XHS.get(d.v, el.dataset.xhSw) ? 0 : 1); xuCommitCtl(xuFind(el.dataset.xhSw, 'toggle')); return xuRedraw(); }
  if ((el = t('[data-xh-seg]'))) { if (el.disabled) return; d.v = XHS.set(d.game, d.v, el.dataset.xhSeg, Number(el.dataset.v)); xuCommitCtl(xuFind(el.dataset.xhSeg, 'select')); return render(true); }
  if ((el = t('[data-xh-pal]'))) { if (el.disabled) return; d.v = XHS.set(d.game, d.v, el.dataset.xhPal, Number(el.dataset.v)); xuCommitCtl(xuFind(el.dataset.xhPal, 'select')); return render(true); }
  if ((el = t('[data-xh-color]'))) { const c = xuFind(el.dataset.c, 'color'); if (!c || el.disabled) return; d.v = XHS.setColor(d.game, d.v, c, el.dataset.xhColor); xuCommitCtl(c); return render(true); }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'xh-q' && XU.mode === 'lib') { XU.q = e.target.value; return xuLibPaint(); }
  const el = e.target; const d = XU.draft; if (!el.matches || !d || COMP.tool !== 'crosshair') return;
  if (el.id === 'xh-name') { d.name = el.value; return; }
  const box = el.closest('.xh-ctl');
  if (el.matches('[data-xh-set]')) {
    const c = xuFind(el.dataset.xhSet, 'range'); if (!c) return;
    d.v = XHS.set(d.game, d.v, c.p, Number(el.value));
    const n = box && box.querySelector('[data-xh-num]'); if (n) n.value = XHS.shown(c, XHS.get(d.v, c.p));
    return xuLive();
  }
  if (el.matches('[data-xh-num]')) {
    const c = xuFind(el.dataset.xhNum, 'range'); const n = el.value === '' ? NaN : Number(String(el.value).replace(',', '.'));
    if (!c || !Number.isFinite(n)) return;
    d.v = XHS.set(d.game, d.v, c.p, c.unit === 'c' ? Math.round(n * 100) : n);
    const r = box && box.querySelector('[data-xh-set]'); if (r) { const v = XHS.get(d.v, c.p); r.min = Math.min(Number(r.min), v); r.max = Math.max(Number(r.max), v); r.value = v; }
    return xuLive();
  }
  if (el.matches('[data-xh-custom], [data-xh-hex]')) {
    const c = xuFind(el.dataset.xhCustom || el.dataset.xhHex, 'color'); const hex = XH.cleanHex(el.value);
    if (!c || !hex) return;
    d.v = XHS.setColor(d.game, d.v, c, hex);
    if (box) {
      box.querySelectorAll('.xh-sw.on').forEach((b) => b.classList.remove('on'));
      const lab = box.querySelector('.xh-custom'); if (lab) lab.classList.add('on');
      const other = box.querySelector(el.matches('[data-xh-hex]') ? '[data-xh-custom]' : '[data-xh-hex]'); if (other) other.value = other.type === 'color' ? hex : hex.toUpperCase();
      const out = box.querySelector('.xh-cv'); if (out) out.textContent = XHS.value(d.game, d.v, c, xuFr());
    }
    return xuLive();
  }
});
document.addEventListener('change', (e) => {
  const el = e.target; const d = XU.draft; if (!el.matches || !d || COMP.tool !== 'crosshair') return;
  if (el.id === 'xh-bgfile') return xuImportBg(el.files && el.files[0]);
  if (el.matches('[data-xh-vision]')) { XU.vision = el.value in XH.VISION ? el.value : ''; xuPrefsSave(); return render(true); }
  if (el.matches('[data-xh-cmp]')) { XU.cmp = el.value; xuFit(); return render(true); }
  if (el.matches('[data-xh-game]')) {
    const from = d.game; const r = XH.convertInfo(from, d.v, el.value); const v = r && r.v;
    if (v) { d.game = el.value; d.v = v; d.legacy = false; if (from !== d.game) d.conv = { from, to: d.game, lost: r.lost }; XU.sec = 'p'; XU.tab = xuFirstTab(d.game); xuFit(); xuCommit(['Jeu'], xuGame(d.game).name, false); }
    return render(true);
  }
  if (el.matches('[data-xh-sel]')) { d.v = XHS.set(d.game, d.v, el.dataset.xhSel, Number(el.value)); xuCommitCtl(xuFind(el.dataset.xhSel, 'select')); return xuRedraw(); }
  if (el.matches('[data-xh-custom], [data-xh-hex]')) { xuCommitCtl(xuFind(el.dataset.xhCustom || el.dataset.xhHex, 'color')); return xuRedraw(); }
  if (el.matches('[data-xh-num]')) { const c = xuFind(el.dataset.xhNum, 'range'); if (c) el.value = XHS.shown(c, XHS.get(d.v, c.p)); }
  if (el.matches('[data-xh-num], [data-xh-set]')) xuCommitCtl(xuFind(el.dataset.xhNum || el.dataset.xhSet, 'range'));
  // a value that greys or frees another setting (a dot of size 0…): redraw the form
  if (el.matches('[data-xh-num], [data-xh-set]') && xuWhys() !== XU.whys) xuRedraw();
});
const xuEditing = () => state.view === 'competitive' && COMP.tool === 'crosshair' && XU.mode === 'edit' && !!XU.draft;
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'xh-import-in') { e.preventDefault(); return xuImport(); }
  if (XU.mode === 'lib' && COMP.tool === 'crosshair' && state.view === 'competitive') {
    if (e.target.id === 'xh-rename') { if (e.key === 'Enter') { e.preventDefault(); xuRenameCommit(false); } else if (e.key === 'Escape') xuRenameCommit(true); return; }
    if (e.target.id === 'xh-tagin') {
      if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); xuTagAdd(true); } else if (e.key === 'Escape') { XU.tagEdit = null; render(true); }
      return;
    }
    if (e.key === 'Escape' && XU.menu) return xuMenuClose();
  }
  if (!xuEditing()) return;
  const a = document.activeElement; const onStage = !!a && a.id === 'xh-stage';
  // Ctrl+Z / Ctrl+Maj+Z (or Ctrl+Y): the crosshair's history — a text field keeps its own undo
  if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[zy]$/i.test(e.key)) {
    if (a && a.matches && a.matches('#xh-name, [data-xh-hex]')) return;
    e.preventDefault(); return xuStep(e.shiftKey || /y/i.test(e.key) ? 1 : -1);
  }
  if (e.key === 'Escape' && XU.histOpen) { XU.histOpen = false; return xuHistPaint(); }
  // Space held = « Tir », Maj + Espace = « Déplacement » (not while a field, a switch or a button has the keyboard)
  if (e.code === 'Space') {
    const holdBtn = a && a.matches && a.matches('[data-xh-hold]') ? a.dataset.xhHold : null;
    if (!(holdBtn || !a || a === document.body || onStage || (a.matches && a.matches('input[type=range]')))) return;
    e.preventDefault(); if (e.repeat) return;
    const k = holdBtn || (e.shiftKey ? 'move' : 'fire');
    if (XH.dynamic(XU.draft.game, XU.draft.v, xuSec())[k]) xuHold(k, true);
    return;
  }
  const grip = a && a.dataset && a.dataset.xhGrip;
  if (grip && /^Arrow/.test(e.key)) {
    e.preventDefault(); const up = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
    if (grip === 'stage') { XU.stageH = xuClamp(XU.stageH + up * 20, 220, 620); document.getElementById('xh-stage').style.height = XU.stageH + 'px'; }
    else { XU.split = xuClamp(XU.split + up * 2, 35, 70); document.getElementById('xh-edit').style.setProperty('--xh-split', XU.split + '%'); }
    xuPrefsSave(); RENDERED.html = ''; return;
  }
  if (!onStage) return;
  const step = ((e.shiftKey ? 10 : 1) * XU.z) / xuDpr(); const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (mv) { e.preventDefault(); XU.x = xuClamp(XU.x + mv[0] * step, -a.clientWidth / 2, a.clientWidth / 2); XU.y = xuClamp(XU.y + mv[1] * step, -a.clientHeight / 2, a.clientHeight / 2); return xuPaint(); }
  if (e.key === '+' || e.key === '=') { e.preventDefault(); return xuZoomBy(1, 0, 0); }
  if (e.key === '-') { e.preventDefault(); return xuZoomBy(-1, 0, 0); }
  if (e.key === '0') { e.preventDefault(); xuFit(); xuPaint(); }
});
document.addEventListener('keyup', (e) => { if (e.code === 'Space' && (XU.hold.fire || XU.hold.move)) xuRelease(); });
window.addEventListener('blur', () => { if (XU.hold.fire || XU.hold.move) xuRelease(); });
// wheel over the preview: zoom on the point under the mouse
document.addEventListener('wheel', (e) => {
  const st = e.target.closest ? e.target.closest('#xh-stage') : null; if (!st || !xuEditing() || !e.deltaY) return;
  e.preventDefault();
  const r = (e.target.closest('.xh-half') || st).getBoundingClientRect();
  xuZoomBy(e.deltaY < 0 ? 1 : -1, e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
}, { passive: false });
document.addEventListener('dblclick', (e) => { if (xuEditing() && e.target.closest && e.target.closest('#xh-stage')) { xuFit(); xuPaint(); } });
// drag: pan the preview, resize a zone, hold « Tir » / « Déplacement »
const xuCapture = (n, e) => { try { n.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ } };
document.addEventListener('pointerdown', (e) => {
  if (!xuEditing() || e.button !== 0 || !e.target.closest) return;
  const hold = e.target.closest('[data-xh-hold]');
  if (hold) { if (!hold.disabled) { xuCapture(hold, e); xuHold(hold.dataset.xhHold, true); } return; }
  const grip = e.target.closest('[data-xh-grip]');
  if (grip) { e.preventDefault(); xuCapture(grip, e); grip.classList.add('on'); XU.drag = { kind: grip.dataset.xhGrip, y: e.clientY, h: XU.stageH }; return; }
  const st = e.target.closest('#xh-stage');
  if (st) { xuCapture(st, e); st.classList.add('drag'); XU.drag = { kind: 'pan', x: e.clientX, y: e.clientY, ox: XU.x, oy: XU.y }; }
});
document.addEventListener('pointermove', (e) => {
  const g = XU.drag; if (!g || !XU.draft) return;
  const st = document.getElementById('xh-stage'); if (!st) return;
  if (g.kind === 'pan') {
    const snap = (v) => Math.round(v * xuDpr()) / xuDpr();
    XU.x = xuClamp(snap(g.ox + e.clientX - g.x), -st.clientWidth / 2, st.clientWidth / 2); XU.y = xuClamp(snap(g.oy + e.clientY - g.y), -st.clientHeight / 2, st.clientHeight / 2);
    xuPaintSoon();
  } else if (g.kind === 'stage') {
    XU.stageH = xuClamp(Math.round(g.h + e.clientY - g.y), 220, 620); st.style.height = XU.stageH + 'px';
  } else {
    const ed = document.getElementById('xh-edit'); const b = ed.getBoundingClientRect();
    XU.split = xuClamp(Math.round(((e.clientX - b.left) / b.width) * 1000) / 10, 35, 70); ed.style.setProperty('--xh-split', XU.split + '%');
  }
});
const xuPointerEnd = () => {
  if (XU.hold.fire || XU.hold.move) xuRelease();
  const g = XU.drag; if (!g) return; XU.drag = null;
  document.querySelectorAll('.xh-grip.on').forEach((n) => n.classList.remove('on'));
  const st = document.getElementById('xh-stage'); if (st) st.classList.remove('drag');
  if (g.kind !== 'pan') { xuPrefsSave(); xuStick(); }
  RENDERED.html = '';
};
window.addEventListener('resize', () => { if (XU.mode === 'edit' && XU.draft) xuStick(); });
document.addEventListener('pointerup', xuPointerEnd);
document.addEventListener('pointercancel', xuPointerEnd);

// the name field of a card loses the keyboard: the new name is kept
document.addEventListener('focusout', (e) => { if (e.target && e.target.id === 'xh-rename' && XU.rename) xuRenameCommit(false); });

/* ---------- « Bureau » : le viseur affiché sur l'écran (src/xhoverlay.js) ---------- */
function xuScreenHtml(d) {
  const on = xuOnScreen(d.id); const other = XU_OV.on && !on;
  return `<div class="xh-screen${on ? ' on' : ''}" id="xh-screenbox">
      <div class="xh-screen-t"><b>${on ? 'Affiché sur ton écran' : 'Viseur Bureau'}</b>
        <p>${XHS.WHERE.desktop}</p>
        <p class="ml-fine"><span>Raccourci pour l'afficher ou le masquer, même en jeu :</span> <kbd>Ctrl + Maj + X</kbd></p>
        ${XU_OV.shortcutOk ? '' : '<p class="ml-fine xh-flag">Raccourci indisponible : une autre application l\'utilise déjà.</p>'}
        ${other ? '<p class="ml-fine">Un autre viseur est affiché : celui-ci le remplacera.</p>' : ''}</div>
      <button class="${on ? 'btn-glass' : 'btn-play'} sm" data-xh-screen="draft" aria-pressed="${on}">${XU_IC.screen}${on ? 'Masquer de l\'écran' : 'Afficher sur l\'écran'}</button>
    </div>`;
}
/** The state main.js sends back: buttons follow it (also after the shortcut). */
function xuOvApply(st) {
  if (!st || st.error) { if (st && st.error) toast(st.error, true); return; }
  XU_OV = st;
  if (state.view !== 'competitive' || COMP.tool !== 'crosshair') return;
  if (XU.mode === 'edit' && XU.draft) { const n = document.getElementById('xh-codebox'); if (n) n.innerHTML = xuCodeHtml(); }
  else { const n = document.getElementById('xh-libbody'); if (n) n.innerHTML = xuLibBody(); }
  RENDERED.html = '';
}
/** The first time: what it does, where it works, and the rules of the games. */
function xuScreenWarn() {
  try { if (localStorage.getItem('lg-xh-screen-ok') === '1') return Promise.resolve(true); } catch { /* ask */ }
  return new Promise((done) => {
    const root = document.getElementById('modal-root');
    root.innerHTML = `<div class="modal-bg"><div class="modal xh-share xh-scrwarn" role="dialog" aria-label="Afficher le viseur sur l'écran">
      <div class="ep-head"><h2>Afficher le viseur sur l'écran</h2><button class="ep-x" data-xh-close title="Fermer" aria-label="Fermer">✕</button></div>
      <ul class="xh-publist">
        <li>Le viseur s'affiche au centre de ton écran, au-dessus de toutes les fenêtres, jeux compris. Les clics passent à travers.</li>
        <li>Dans le jeu, choisis le mode « Plein écran fenêtré » ou « Fenêtré » : en plein écran exclusif, Windows le cache.</li>
        <li>Certains jeux, FACEIT et les tournois interdisent les viseurs ajoutés par une autre application : vérifie leurs règles avant de jouer.</li>
        <li><span>Raccourci pour l'afficher ou le masquer, même en jeu :</span> <kbd>Ctrl + Maj + X</kbd></li>
      </ul>
      <div class="row"><button class="ghost" data-xh-close>Annuler</button><button class="primary" data-xh-scrok>Afficher</button></div>
    </div></div>`;
    const close = (ok) => { root.innerHTML = ''; root.onclick = null; done(ok); };
    root.onclick = (e) => {
      if (e.target.closest('[data-xh-scrok]')) { try { localStorage.setItem('lg-xh-screen-ok', '1'); } catch { /* asked again next time */ } return close(true); }
      if (e.target.closest('[data-xh-close]') || e.target.classList.contains('modal-bg')) close(false);
    };
  });
}
/** Shows or hides a « Bureau » crosshair: 'draft' = the one in the editor, else a crosshair of the library. */
async function xuScreen(which) {
  const x = which === 'draft' ? XU.draft : COMP.data.crosshairs.find((c) => c.id === which); if (!x || x.game !== 'desktop') return;
  const id = which === 'draft' ? x.id || null : x.id;
  if (xuOnScreen(id)) return xuOvApply(await api.competitiveOverlay('hide').catch(() => null));
  if (!(await xuScreenWarn())) return;
  const st = await api.competitiveOverlay('show', { id, name: XH.cleanName(x.name) || 'Bureau', v: x.v }).catch(() => ({ error: 'Affichage impossible' }));
  xuOvApply(st); if (st && !st.error) toast('Viseur affiché sur l\'écran');
}
let XU_OV_T = 0;
/** While the crosshair being edited is on screen, the screen follows the sliders. */
function xuScreenLive() {
  const d = XU.draft; if (!d || d.game !== 'desktop' || !xuOnScreen(d.id)) return;
  clearTimeout(XU_OV_T); XU_OV_T = setTimeout(() => { if (XU.draft) api.competitiveOverlay('update', { id: XU.draft.id || null, v: XU.draft.v }).catch(() => {}); }, 40);
}
/** Leaving the editor without saving: the screen shows the saved crosshair again. */
function xuScreenRevert() {
  const d = XU.draft; if (!d || d.game !== 'desktop' || !d.id || !xuOnScreen(d.id)) return;
  const x = COMP.data.crosshairs.find((c) => c.id === d.id); if (x) api.competitiveOverlay('update', { id: x.id, v: x.v }).catch(() => {});
}
/** A crosshair of a game drawn again as a « Bureau » one (a copy: the original stays). */
async function xuToDesktop(id) {
  const x = COMP.data.crosshairs.find((c) => c.id === id); if (!x) return; XU.menu = null;
  const v = XH.convert(x.game, x.v, 'desktop'); if (!v) return toast('Conversion impossible', true);
  const res = await xuCall('save', { name: x.name, game: 'desktop', v, tags: xuTags(x) }, 'Viseur Bureau créé');
  if (!res) return render(true);
  XU.filter = 'desktop'; XU.view = 'mine'; XU.flash = res.id; render(true); setTimeout(() => { XU.flash = null; }, 2500);
}
if (api.competitiveOverlay) {
  api.competitiveOverlay('state').then((st) => { if (st && !st.error) XU_OV = st; }).catch(() => {});
  api.onCompetitiveOverlay((st) => xuOvApply(st));
}
