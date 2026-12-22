/* Linkgeek — Compétitif → « Optimisation PC »: the check-up (16 points in 5 categories) shown by category, « Corriger » /
 * « Annuler », « Tout corriger » (after showing the exact list), « En direct » and the « Mode compétition ».
 * Decisions: src/pcopt.js. Windows access: src/pcsys.js. Nothing changes without a click here; everything stays on this PC.
 * Layout « B1 »: the score bar, the points to fix as cards (what each brings back), then « Déjà bon » and « À vérifier toi-même ».
 * Numbers and names sit in their own translate="no" elements so the sentences around them stay whole for the dictionary.
 */
const PCO = { shown: null, flash: null, data: null, loading: false, error: '', busy: null, wait: false, cat: 'overview', open: new Set(), live: null, hogs: null, timer: null, tick: 0, usage: null };

/* ---------------- texts ---------------- */
const PCO_TEXT = {
  refresh: ['Fréquence des écrans', 'Un écran réglé sous sa fréquence maximale affiche moins d\'images par seconde que ce qu\'il peut.'],
  accel: ['Accélération de la souris', 'Avec l\'accélération, le viseur va plus loin quand ton geste est rapide. Sans elle, le même geste donne toujours le même mouvement. Dans Windows, ce réglage s\'appelle « Améliorer la précision du pointeur ».'],
  gamemode: ['Mode Jeu de Windows', 'Le Mode Jeu donne la priorité au jeu et évite les installations de mises à jour pendant que tu joues.'],
  power: ['Mode d\'alimentation', 'Un mode économe peut ralentir le processeur pour consommer moins. « Performances élevées » le laisse à pleine puissance.'],
  hags: ['Planification GPU à accélération matérielle', 'L\'effet de ce réglage dépend de la carte graphique et du jeu : il n\'y a pas de bon choix pour tout le monde. Linkgeek l\'affiche seulement.'],
  recording: ['Enregistrement en arrière-plan', 'Quand il est activé, la Game Bar de Windows enregistre ton jeu en continu, ce qui consomme des ressources.'],
  gpu: ['Pilote de la carte graphique', 'Un pilote récent corrige des bugs et améliore souvent les performances. Linkgeek ne télécharge et n\'installe rien : le bouton ouvre le site officiel du fabricant.'],
  disk: ['Espace libre sur le disque des jeux', 'Un disque presque plein ralentit les mises à jour des jeux et peut causer des saccades. Garde au moins 20 Go et 10 % de libre.'],
  ram: ['Vitesse de la mémoire', 'Les barrettes de mémoire tournent souvent moins vite que prévu tant que leur profil n\'est pas activé dans le BIOS. Linkgeek compare leur vitesse prévue et leur vitesse réelle, et te dit quoi faire : il ne touche jamais au BIOS.'],
  gpupref: ['Carte graphique utilisée par les jeux', 'Sur un PC avec deux cartes graphiques, Windows peut faire tourner un jeu sur la carte intégrée, bien moins puissante. Linkgeek lit ce réglage et ouvre la bonne page de Windows.'],
  gputemp: ['Température de la carte graphique', 'Une carte trop chaude ralentit pour se protéger. La valeur vient de l\'outil officiel de NVIDIA ; sans lui, Linkgeek n\'affiche rien plutôt que d\'inventer.'],
  hdd: ['Jeux sur un disque dur classique', 'Un disque dur classique (HDD) charge les cartes et les textures bien plus lentement qu\'un SSD, ce qui donne des chargements longs et des saccades.'],
  windowed: ['Optimisations pour les jeux en mode fenêtré', 'Ce réglage de Windows 11 réduit la latence des jeux en fenêtré et en plein écran fenêtré. Linkgeek le lit seulement.'],
  dnd: ['Ne pas déranger pendant le jeu', 'Windows peut couper les notifications automatiquement quand tu joues, pour qu\'aucune fenêtre ne vienne te gêner en pleine partie.'],
  update: ['Windows Update', 'Une mise à jour qui s\'installe utilise le disque et le processeur pendant que tu joues.'],
  startup: ['Applis lancées au démarrage', 'Chaque appli lancée avec Windows garde de la mémoire et du processeur, même quand tu ne t\'en sers pas.'],
};
const PCO_CATS = {
  overview: ['Vue d\'ensemble', '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg>'],
  hw: ['Composants', '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/></svg>'],
  screen: ['Écran', '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12.5" rx="2"/><path d="M9 20.5h6M12 16.5v4"/></svg>'],
  mouse: ['Souris', '<svg viewBox="0 0 24 24"><rect x="6.5" y="3" width="11" height="18" rx="5.5"/><path d="M12 3v6"/></svg>'],
  win: ['Windows', '<svg viewBox="0 0 24 24"><path d="M4 5.5l7-1v7H4zM13 4.2l7-1.2v8.5h-7zM4 13.5h7v6.5l-7-1zM13 13.5h7V21l-7-1.2z"/></svg>'],
  storage: ['Stockage', '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="6" rx="1.8"/><rect x="3.5" y="13" width="17" height="6" rx="1.8"/><path d="M7 8h.01M7 16h.01"/></svg>'],
  live: ['En direct', '<svg viewBox="0 0 24 24"><path d="M3 12h4l2.5-6 5 12 2.5-6h4"/></svg>'],
};
const PCO_ORDER = ['overview', 'hw', 'screen', 'mouse', 'win', 'storage', 'live'];
const PCO_IMPACT = { 3: 'Élevé', 2: 'Moyen', 1: 'Faible' };
const PCO_DIFF = { click: '1 clic', windows: 'Réglage Windows', bios: 'BIOS', site: 'Site du fabricant', launcher: 'Dans le lanceur' };
const PCO_VENDOR = { nvidia: 'Site de NVIDIA', amd: 'Site d\'AMD', intel: 'Site d\'Intel' };
const PCO_IC = {
  ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  warn: '<svg viewBox="0 0 24 24"><path d="M12 6v8M12 17.5v.5"/></svg>',
  info: '<svg viewBox="0 0 24 24"><path d="M12 11v7M12 6.5V7"/></svg>',
  unknown: '<svg viewBox="0 0 24 24"><path d="M9 9.5a3 3 0 1 1 4.4 2.6c-.9.5-1.4 1.1-1.4 2.2M12 17.5v.5"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="M8 10l4 4 4-4"/></svg>',
  run: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
  bolt: '<svg viewBox="0 0 24 24"><path d="M13 3L5 14h6l-1 7 8-11h-6z"/></svg>',
};
const pcoNo = (t) => `<span translate="no">${esc(String(t))}</span>`;
// sizes stay translatable: the dictionary turns « Go / Mo » into « GB / MB » in English
const pcoSz = (t) => `<span>${esc(String(t))}</span>`;
const pcoDate = (iso) => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
const pcoGo = (b) => (b >= 1024 ** 4 ? `${(b / 1024 ** 4).toFixed(1).replace('.', ',')} To` : b < 1024 ** 3 ? '< 1 Go' : `${Math.round(b / 1024 ** 3)} Go`);
const pcoCpu = (v) => (v < 1 ? '< 1 %' : `${String(v).replace('.', ',')} %`);
const pcoPl = (n, one, many) => `${pcoNo(n)} <span>${n > 1 ? many : one}</span>`;

/* ---------------- one point = one compact row ---------------- */
/** The short state shown on the row. */
function pcoValue(it) {
  if (it.id === 'gputemp' && it.status === 'unknown') return '<span>Non disponible</span>';
  if (it.status === 'unknown' && it.id !== 'hags') return '<span>Inconnu</span>';
  switch (it.id) {
    case 'refresh': return `<span>${it.status === 'ok' ? 'Au maximum' : 'Sous le maximum'}</span>`;
    case 'accel': return `<span>${it.on ? 'Activée' : 'Désactivée'}</span>`;
    case 'gamemode': case 'recording': return `<span>${it.on ? 'Activé' : 'Désactivé'}</span>`;
    case 'hags': return `<span>${it.on === null ? 'Inconnu' : it.on ? 'Activée' : 'Désactivée'}</span>`;
    case 'power': return pcoNo(it.name || '');
    case 'gpu': return `<span>${it.status === 'warn' ? 'Pilote ancien' : 'À titre d\'information'}</span>`;
    case 'disk': return `<span>${it.status === 'ok' ? 'Assez de place' : 'Presque plein'}</span>`;
    case 'ram': return it.status === 'warn' ? `${pcoNo(`${it.actual} / ${it.rated} MT/s`)}` : `${pcoNo(`${it.actual} MT/s`)}${it.base ? ' <span>· vitesse de base</span>' : ''}`;
    case 'gpupref': return it.single ? '<span>Une seule carte graphique</span>' : it.status === 'ok' ? '<span>Carte dédiée</span>' : pcoPl(it.games.length, 'jeu sur la carte intégrée', 'jeux sur la carte intégrée');
    case 'gputemp': return pcoNo(`${it.temp} °C`);
    case 'hdd': return it.status === 'ok' ? '<span>Tous sur SSD</span>' : pcoPl(it.count, 'jeu sur un HDD', 'jeux sur un HDD');
    case 'windowed': return `<span>${it.na ? 'Windows 11 uniquement' : it.on === true ? 'Activées' : it.on === false ? 'Désactivées' : 'Réglage par défaut'}</span>`;
    case 'dnd': return '<span>À vérifier dans Windows</span>';
    case 'update': return `<span>${it.busy ? 'Installation en cours' : it.reboot ? 'Redémarrage en attente' : 'Rien en cours'}</span>`;
    case 'startup': return it.heavy ? pcoPl(it.heavy, 'appli lourde', 'applis lourdes') : pcoPl(it.count, 'appli', 'applis');
    default: return '';
  }
}
/** The measured details, one chip per screen / card / disk / game. */
function pcoDetail(it) {
  const chips = (arr) => (arr.length ? `<div class="pco-chips">${arr.join('')}</div>` : '');
  if (it.id === 'refresh') return chips(it.screens.map((s) => `<span class="pco-chip${s.low ? ' low' : ''}"><span>Écran</span> ${pcoNo(s.n)} <b translate="no">${s.low ? `${s.hz} → ${s.max} Hz` : `${s.hz} Hz`}</b></span>`));
  if (it.id === 'gpu') return chips(it.gpus.map((g) => `<span class="pco-chip${g.old ? ' low' : ''}"><b translate="no">${esc(g.name)}</b>${g.version ? ` <span>version</span> ${pcoNo(g.version)}` : ''}${g.date ? ` <span>du</span> ${pcoNo(pcoDate(g.date))}` : ''}</span>`));
  if (it.id === 'disk') return chips(it.disks.map((d) => `<span class="pco-chip${d.low ? ' low' : ''}"><b translate="no">${d.drive}</b> ${pcoSz(d.freeGb + ' / ' + d.sizeGb + ' Go')} <span>libres</span></span>`));
  if (it.id === 'gpupref' || it.id === 'hdd') return chips((it.games || []).map((g) => `<span class="pco-chip low"><b translate="no">${esc(g)}</b></span>`));
  if (it.id === 'ram' && it.status !== 'unknown') return chips([`<span class="pco-chip"><span>Prévue</span> <b translate="no">${it.rated} MT/s</b></span>`, `<span class="pco-chip${it.status === 'warn' ? ' low' : ''}"><span>Réelle</span> <b translate="no">${it.actual} MT/s</b></span>`]);
  if (it.id === 'startup') return chips(it.apps.map((a) => `<span class="pco-chip${a.mb >= 400 ? ' low' : ''}"><b translate="no">${esc(a.label)}</b>${a.mb === null ? ' <span>fermée</span>' : ` ${pcoSz(a.mb + ' Mo')}`}</span>`));
  return '';
}
function pcoNotes(it) {
  const out = [];
  if (it.id === 'power' && it.laptop) out.push('Sur un PC portable, « Performances élevées » vide la batterie plus vite : garde-le pour quand tu es branché sur secteur.');
  if (it.id === 'power' && it.custom) out.push('Tu utilises un mode personnalisé : Linkgeek n\'y touche pas.');
  if ((it.id === 'gamemode' || it.id === 'recording') && it.status === 'warn') out.push('Windows ne laisse pas une appli changer ce réglage : le bouton ouvre la bonne page, à toi de basculer l\'interrupteur.');
  if (it.id === 'disk' && it.disks.length && !it.games) out.push('Aucun jeu compétitif trouvé : c\'est le disque de Windows qui est vérifié.');
  if (it.id === 'ram' && it.status === 'warn') out.push('Pour retrouver la vitesse prévue : redémarre le PC, entre dans le BIOS (souvent avec la touche Suppr ou F2 au démarrage) et active le profil XMP sur un processeur Intel, ou EXPO sur un processeur AMD. Enregistre, puis redémarre.');
  if (it.id === 'ram' && it.base) out.push('Tes barrettes tournent à la vitesse de base de leur type. Si leur boîte annonce plus (par exemple 6000 MT/s), active le profil XMP (Intel) ou EXPO (AMD) dans le BIOS.');
  if (it.id === 'ram' && it.status !== 'unknown') out.push('Linkgeek ne touche jamais au BIOS : c\'est un conseil, à faire toi-même.');
  if (it.id === 'gpupref' && it.status === 'warn') out.push('Dans « Paramètres graphiques » de Windows, choisis « Hautes performances » pour ces jeux.');
  if (it.id === 'gpupref' && it.laptop) out.push('Sur batterie, un PC portable bride souvent sa carte graphique : branche-le pour jouer. Linkgeek te prévient quand tu lances un jeu sur batterie.');
  if (it.id === 'gputemp' && it.status === 'warn') out.push('Au-dessus de 85 °C, la carte ralentit pour se protéger. Dépoussière le PC et vérifie que l\'air circule bien dans le boîtier.');
  if (it.id === 'gputemp' && it.status === 'unknown') out.push(it.nvidia ? 'L\'outil officiel de NVIDIA (nvidia-smi) n\'a pas répondu.' : 'Windows ne donne pas la température des cartes AMD et Intel : Linkgeek ne l\'invente pas.');
  if (it.id === 'gputemp' && it.status === 'ok') out.push('Mesurée pendant le check-up : regarde « En direct » pendant une partie pour la voir monter.');
  if (it.id === 'hdd' && it.status === 'warn') out.push('Déplace ces jeux vers un SSD depuis leur lanceur. Sur Steam : clic droit sur le jeu → Propriétés → Fichiers installés → Déplacer le dossier d\'installation.');
  if (it.id === 'windowed' && it.on !== true && !it.na) out.push('Dans « Paramètres graphiques », active « Optimisations pour les jeux en mode fenêtré ».');
  if (it.id === 'dnd') out.push('Windows ne permet pas à une appli de lire ce réglage. Dans Notifications, ouvre « Activer Ne pas déranger automatiquement » et coche « Quand je joue à un jeu ».');
  if (it.id === 'update' && it.busy) out.push('Attends la fin de l\'installation avant une partie classée.');
  if (it.id === 'update' && it.reboot) out.push('Redémarre ton PC avant de jouer pour terminer les mises à jour.');
  if (it.id === 'startup') out.push('Désactive celles dont tu n\'as pas besoin dans Paramètres → Applications → Démarrage. La mémoire indiquée est celle qu\'elles utilisent en ce moment.');
  if (it.status === 'unknown' && !['hags', 'gputemp', 'ram'].includes(it.id)) out.push('Windows n\'a pas répondu pour ce point.');
  return out.map((t) => `<p class="pco-note">${t}</p>`).join('');
}
function pcoActions(it) {
  const dis = PCO.busy !== null ? ' disabled' : '';
  const out = [];
  if (it.action === 'fix') out.push(`<button class="btn-play sm" data-pco-fix="${it.id}"${dis}>${PCO.busy === 'fix:' + it.id ? 'Correction…' : 'Corriger'}</button>`);
  if (it.undo) out.push(`<button class="btn-glass sm" data-pco-undo="${it.id}"${dis}>${PCO.busy === 'undo:' + it.id ? 'Annulation…' : 'Annuler'}</button>`);
  if (it.action === 'open') out.push(`<button class="btn-glass sm" data-pco-open="${it.id}">Ouvrir le réglage</button>`);
  if (it.action === 'link') for (const v of [...new Set(it.gpus.map((g) => g.vendor).filter(Boolean))]) out.push(`<button class="btn-glass sm" data-pco-open="${v}">${PCO_VENDOR[v]}</button>`);
  return `<div class="pcx-acts">${out.join('')}</div>`;
}
/* ---------------- B1 blocks: cards to fix, then lists ---------------- */
const pcoSvg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
// one drawing per point, so a list reads at a glance
const PCO_PIC = {
  gpu: '<rect x="3" y="7" width="18" height="10" rx="2"/><circle cx="9" cy="12" r="2.6"/><path d="M15 10.5h3M15 13.5h3M7 17v3M11 17v3"/>',
  ram: '<rect x="3" y="8" width="18" height="8" rx="1.5"/><path d="M7.5 11v2M12 11v2M16.5 11v2M6 16v2.5M18 16v2.5"/>',
  gpupref: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 17v3M11 17v3M9 10l2.5 2L9 14M13.5 14H16"/>',
  gputemp: '<path d="M12 4a2 2 0 0 1 2 2v7.6a4 4 0 1 1-4 0V6a2 2 0 0 1 2-2z"/><path d="M12 10v6"/>',
  refresh: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M9 21h6M12 17v4M7 12l2.5-3 2.5 4 2-2 3 2"/>',
  accel: '<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M12 7v3"/>',
  gamemode: '<rect x="3" y="8" width="18" height="9.5" rx="4.7"/><path d="M8.5 11v3.5M6.8 12.7h3.4M15 11.6h.01M17 13.8h.01"/>',
  power: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
  recording: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/>',
  update: '<path d="M20 11a8 8 0 0 0-14.6-4M5 4v3.5h3.5M4 13a8 8 0 0 0 14.6 4M19 20v-3.5h-3.5"/>',
  startup: '<path d="M12 4v8M7.2 7.2a7 7 0 1 0 9.6 0"/>',
  hags: '<path d="M12 4l8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4"/>',
  windowed: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9.5h18"/>',
  dnd: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>',
  hdd: '<rect x="4" y="5" width="16" height="6" rx="2"/><rect x="4" y="13" width="16" height="6" rx="2"/><path d="M8 8h.01M8 16h.01"/>',
  disk: '<circle cx="12" cy="12" r="8.5"/><path d="M12 12V3.5M12 12l6.2 5.6"/>',
};
/** The point's drawing in a dark case, its state as a small dot in the corner (a tick when it is good). */
const pcoPic = (it, big) => `<span class="pcx-pic ${it.status}${big ? ' big' : ''}">${pcoSvg(PCO_PIC[it.id] || '')}</span>`;
const pcoImp = (n) => `<span class="pcx-im"><span class="pcx-im-m" aria-hidden="true">${[1, 2, 3].map((k) => `<i${k <= n ? ' class="on"' : ''}></i>`).join('')}</span>${PCO_IMPACT[n]}</span>`;
/** How many points of the score fixing it brings back (its impact out of every judged point). */
const pcoGain = (it, d) => (d.score.all ? Math.round((100 * it.impact) / d.score.all) : 0);
const pcoGainB = (it, d) => { const g = pcoGain(it, d); return `<span class="pcx-gain"><b translate="no">+${g}</b><small>${g > 1 ? 'points' : 'point'}</small></span>`; };
const PCO_RANK = { warn: 0, unknown: 1, info: 2, ok: 3 };
const pcoSort = (items) => items.slice().sort((a, b) => PCO_RANK[a.status] - PCO_RANK[b.status] || b.impact - a.impact);
/** A point to fix: what it brings, why, where it is set, its buttons; « Voir les détails » shows the measures and the how-to. */
function pcoCard(it, d, wide) {
  const [title, why] = PCO_TEXT[it.id]; const open = PCO.open.has(it.id); const more = pcoDetail(it) + pcoNotes(it);
  const name = `<div class="pcx-cname">${pcoPic(it, true)}<div><h4>${title}</h4><div class="pcx-cval">${pcoValue(it)}</div></div></div>`;
  const det = more ? `<button class="pcx-more-b" data-pcx-toggle="${it.id}" aria-expanded="${open}">${open ? 'Masquer les détails' : 'Voir les détails'}</button><div class="pcx-cmore">${more}</div>` : '';
  const where = it.diff ? `<div class="pcx-where">${PCO_DIFF[it.diff]}</div>` : '';
  return wide
    ? `<article class="pcx-card wide${open ? ' open' : ''}" id="pcx-${it.id}"><div class="pcx-ctop">${pcoGainB(it, d)}${pcoImp(it.impact)}</div><div class="pcx-cbody">${name}<p class="pcx-why">${why}</p>${det}</div><div class="pcx-cend">${where}${pcoActions(it)}</div></article>`
    : `<article class="pcx-card${open ? ' open' : ''}" id="pcx-${it.id}"><div class="pcx-ctop">${pcoGainB(it, d)}${pcoImp(it.impact)}</div>${name}<p class="pcx-why">${why}</p>${det}${where}${pcoActions(it)}</article>`;
}
/** A point that needs nothing (or can only be read): one line; a click shows why, the measures and its buttons (« Annuler » after a fix). */
function pcoLine(it) {
  const [title, why] = PCO_TEXT[it.id]; const open = PCO.open.has(it.id);
  return `<div class="pcx-line${open ? ' open' : ''}${PCO.flash === it.id ? ' flash' : ''}" id="pcx-${it.id}">
    <button class="pcx-lhead" data-pcx-toggle="${it.id}" aria-expanded="${open}">${pcoPic(it)}<b>${title}</b><span class="pcx-lval">${pcoValue(it)}</span></button>
    <div class="pcx-lmore"><div><p class="pco-why">${why}</p>${pcoDetail(it)}${pcoNotes(it)}${pcoActions(it)}</div></div></div>`;
}
/** The three groups of a page: À corriger (cards), Déjà bon and À vérifier toi-même (lists). Empty groups are left out. */
function pcoGroups(items, d, empty) {
  const warn = pcoSort(items.filter((i) => i.status === 'warn')); const ok = items.filter((i) => i.status === 'ok').sort((a, b) => b.impact - a.impact);
  const rest = pcoSort(items.filter((i) => i.status === 'info' || i.status === 'unknown'));
  const h = (t, n) => `<h3 class="pcx-h">${t} ${pcoNo(n)}</h3>`;
  const cards = warn.length === 1 ? pcoCard(warn[0], d, true) : `<div class="pcx-cards n${Math.min(warn.length, 3)}">${warn.map((i) => pcoCard(i, d)).join('')}</div>`;
  const list = (l) => `<section class="panel pcx-list${l.length === 1 ? ' one' : ''}">${l.map(pcoLine).join('')}</section>`;
  return (warn.length ? h('À corriger', warn.length) + cards : empty || '')
    + (ok.length ? h('Déjà bon', ok.length) + list(ok) : '')
    + (rest.length ? h('À vérifier toi-même', rest.length) + list(rest) : '');
}

/* ---------------- the visual at the top of each category ---------------- */
/** The score: big number, a bar where each point to fix is its own outlined slot, graduated 0 to 100. */
function pcoHead(d) {
  const sc = d.score; const warn = d.items.filter((i) => i.status === 'warn').sort((a, b) => b.impact - a.impact);
  if (sc.value === null) return '<section class="panel pcx-head"><div class="pcx-hline"><b translate="no">–</b><h2>Score non disponible</h2></div><p class="pcx-fine">Windows n\'a répondu pour aucun point vérifiable.</p></section>';
  const from = PCO.shown; PCO.shown = sc.value;
  const k = from === null || from === undefined ? 0 : Math.min(1, from / Math.max(1, sc.value)); // the bar grows from the last score shown
  const msg = warn.length ? `${pcoNo(warn.length)} <span>${warn.length > 1 ? 'réglages te séparent de 100.' : 'réglage te sépare de 100.'}</span>` : '<span>Tout est bien réglé.</span>';
  if (from !== sc.value) setTimeout(() => pcoCount(from || 0, sc.value), 0);
  return `<section class="panel pcx-head"><div class="pcx-hline"><b><span id="pcx-score" translate="no">${from !== sc.value ? from || 0 : sc.value}</span><i translate="no">/100</i></b><h2>${msg}</h2></div>
    <div class="pcx-trk${from !== sc.value ? ' grow' : ''}" style="--k:${k.toFixed(3)}"><i style="flex:${sc.ok}"></i>${warn.map((w) => `<i class="todo" style="flex:${w.impact}" title="${PCO_TEXT[w.id][0]}"></i>`).join('')}</div>
    <div class="pcx-grad" aria-hidden="true">${[0, 25, 50, 75, 100].map((n) => `<span><i translate="no">${n}</i></span>`).join('')}</div>
    <div class="pcx-scale"><span>${pcoNo(sc.ok)} <span>points acquis sur</span> ${pcoNo(sc.all)}</span>${warn.length ? `<span><b translate="no">+${100 - sc.value}</b> <span>avec les corrections ci-dessous</span></span>` : ''}</div></section>`;
}
/** The score counts up to its new value (after a fix, or the first time the page shows it). */
function pcoCount(from, to) {
  const el = document.getElementById('pcx-score'); if (!el) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || from === to) { el.textContent = to; return; }
  const t0 = performance.now(); const dur = 650;
  const step = (t) => { const p = Math.min(1, (t - t0) / dur); const e = 1 - (1 - p) ** 3; el.textContent = Math.round(from + (to - from) * e); if (p < 1 && el.isConnected) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function pcoOverview(d) {
  return pcoHead(d) + pcoGroups(d.items, d, '<div class="panel pcx-empty"><b>Rien à corriger</b><p>Tous les points vérifiés sont bien réglés.</p></div>') + pcoMode(d.mode);
}
/** Composants: one strip with the card games use, the processor and the memory. */
function pcoHw(d) {
  // the card games use: the one the temperature comes from, else NVIDIA, else a card that is not the processor's built-in chip
  const hw = d.hw; const tn = hw.temp && hw.temp.name ? hw.temp.name.toLowerCase() : '';
  const g = (tn && hw.gpus.find((x) => x.name && x.name.toLowerCase() === tn)) || hw.gpus.find((x) => x.vendor === 'nvidia')
    || hw.gpus.find((x) => !/\(TM\) Graphics$|^Intel\(R\) (UHD|Iris|HD) Graphics|^AMD Radeon\(TM\) Graphics$/i.test(x.name || '')) || hw.gpus[0];
  const na = '<span class="pcx-na">Non disponible</span>';
  const col = (k, name, sub) => `<div><small>${k}</small>${name ? `<b translate="no">${esc(name)}</b>` : `<b>${na}</b>`}<span>${sub || ''}</span></div>`;
  const gpu = g ? col('Carte graphique', g.name, [g.version ? `<span>Pilote</span> ${pcoNo(g.version)}` : '', hw.temp ? pcoNo(hw.temp.temp + ' °C') : '<span>Température non disponible</span>'].filter(Boolean).join(' · ')) : col('Carte graphique', null);
  const c = hw.cpu;
  const cpu = c ? col('Processeur', c.name, `${pcoPl(c.cores, 'cœur', 'cœurs')}, ${pcoPl(c.threads, 'thread', 'threads')}${c.mhz ? ', ' + pcoNo((c.mhz / 1000).toFixed(2).replace('.', ',') + ' GHz') : ''}`) : col('Processeur', null);
  const r = hw.ram;
  const ram = r ? `<div><small>Mémoire</small><b>${pcoSz(r.gb + ' Go')}${r.type ? ' ' + pcoNo(r.type) : ''}</b><span>${pcoPl(r.sticks, 'barrette', 'barrettes')}${r.actual ? ', ' + pcoNo(r.actual + ' MT/s') : ''}</span></div>` : col('Mémoire', null);
  return `<section class="panel pcx-hero pcx-fiche">${gpu}${cpu}${ram}</section>`;
}
function pcoScreens(d) {
  if (!d.displays.length) return '<section class="panel pcx-hero pcx-empty"><b>Écrans non disponibles</b><p>Windows n\'a pas répondu pour les écrans.</p></section>';
  const k = 132 / Math.max(...d.displays.map((s) => s.height));
  return `<section class="panel pcx-hero pcx-screens">${d.displays.map((s) => {
    const low = s.hz < s.max - 1;
    return `<figure class="${low ? 'low' : ''}"><div class="pcx-mon" style="width:${Math.round(s.width * k)}px;height:${Math.round(s.height * k)}px"><b translate="no">${s.hz} Hz</b>${low ? `<small><span>jusqu'à</span> ${pcoNo(s.max + ' Hz')}</small>` : ''}</div><i aria-hidden="true"></i>
      <figcaption><span>Écran</span> ${pcoNo(s.n)} · ${pcoNo(`${s.width} × ${s.height}`)}${s.label ? `<small translate="no">${esc(s.label)}</small>` : ''}</figcaption></figure>`;
  }).join('')}</section>`;
}
function pcoMouseArt(d) {
  const on = d.mouse ? d.mouse.accel : null;
  return `<section class="panel pcx-hero pcx-mouse">
    <svg class="pcx-mouse-ic" viewBox="0 0 80 120" aria-hidden="true"><rect x="8" y="6" width="64" height="108" rx="32"/><path d="M40 6v38M8 44h64"/><rect x="36" y="18" width="8" height="16" rx="4" class="wheel"/></svg>
    <div class="pcx-curve"><svg viewBox="0 0 200 120" aria-hidden="true"><path d="M10 110H190M10 110V10" class="ax"/>
      <path d="M10 110L190 20" class="lin${on === false ? ' on' : ''}"/><path d="M10 110C90 108 150 80 190 8" class="acc${on ? ' on' : ''}"/></svg>
      <div class="pcx-legend"><span class="lin${on === false ? ' on' : ''}"><i></i>Sans accélération : le même geste, le même mouvement</span><span class="acc${on ? ' on' : ''}"><i></i>Avec accélération : un geste rapide va plus loin</span></div></div>
    <div class="pcx-mouse-st ${on === null ? 'unknown' : on ? 'warn' : 'ok'}"><small>Accélération</small><b>${on === null ? 'Inconnue' : on ? 'Activée' : 'Désactivée'}</b></div>
  </section>`;
}
function pcoSwitches(d) {
  const ids = ['gamemode', 'power', 'recording', 'hags', 'windowed', 'dnd', 'update', 'startup'];
  return `<section class="panel pcx-hero pcx-switches">${ids.map((id) => {
    const it = d.items.find((i) => i.id === id); if (!it) return '';
    const sw = ['gamemode', 'recording', 'hags', 'windowed'].includes(id) ? (it.on === true ? 'on' : it.on === false ? 'off' : 'na') : 'na';
    return `<button class="pcx-sw ${it.status}" data-pcx-goto="${id}"><span class="pcx-sw-t">${PCO_TEXT[id][0]}</span><span class="pcx-sw-v">${pcoValue(it)}</span><i class="pcx-tog ${sw}" aria-hidden="true"></i></button>`;
  }).join('')}</section>`;
}
// Stockage: each drive in 4 parts (Système, Applications, Jeux, Autres), measured when the category opens
const PCO_PARTS = [['system', 'Système'], ['apps', 'Applications'], ['games', 'Jeux'], ['other', 'Autres']];
function pcoDisks(d) {
  if (!d.storage.length) return '<section class="panel pcx-hero pcx-empty"><b>Disques non disponibles</b><p>Windows n\'a pas répondu pour les disques.</p></section>';
  const use = Array.isArray(PCO.usage) ? PCO.usage : null;
  return `<section class="panel pcx-hero pcx-disks">${d.storage.map((k) => {
    const head = `<header><b translate="no">${k.drive}</b>${k.media ? `<span class="pcx-media ${k.media.toLowerCase()}" translate="no">${k.media}</span>` : '<span class="pcx-media">Type inconnu</span>'}
        <small>${pcoSz(pcoGo(k.free))} <span>libres sur</span> ${pcoSz(pcoGo(k.size))}</small></header>`;
    const u = use && use.find((x) => x.drive === k.drive);
    if (!u) return `<div class="pcx-disk">${head}<div class="pcx-bar pcx-skel"></div><div class="pcx-leg"><span>${PCO.usage === 'error' ? 'Non disponible' : 'Calcul de la place utilisée…'}</span></div></div>`;
    const pc = (v) => `${Math.max(0, (100 * v) / u.size).toFixed(2)}%`;
    const parts = PCO_PARTS.filter(([id]) => u[id] > 0 || id === 'games');
    return `<div class="pcx-disk">${head}
      <div class="pcx-bar">${parts.map(([id, name]) => `<i class="${id}" style="width:${pc(u[id])}" title="${name}"></i>`).join('')}</div>
      <div class="pcx-leg">${parts.map(([id, name]) => `<span class="${id}"><i></i><b>${name}</b>${pcoSz(pcoGo(u[id]))}${id === 'games' && u.count ? ` <small>(${pcoPl(u.count, 'jeu', 'jeux')})</small>` : ''}</span>`).join('')}
        <span class="free"><i></i><b>Libre</b>${pcoSz(pcoGo(u.free))}</span></div></div>`;
  }).join('')}
    <p class="pcx-fine">Système = dossier Windows et ses fichiers de pagination et de veille · Applications = taille déclarée par chaque programme installé · Jeux = les jeux de ta bibliothèque · Autres = tout le reste (documents, téléchargements…).</p></section>`;
}
async function pcoUsageLoad(fresh) {
  if (PCO.usage === 'loading') return;
  PCO.usage = 'loading';
  let r; try { r = await api.pcUsage(!!fresh); } catch { r = null; }
  PCO.usage = r && Array.isArray(r.drives) ? r.drives : 'error';
  if (pcoShown() && PCO.cat === 'storage') render(true);
}
/* « En direct »: three gauges + the programs using the most, read every 2 s only while this category is on screen */
function pcoGauge(id, label, v, max, text, warnAt) {
  const r = 46; const c = 2 * Math.PI * r * 0.75; const p = v === null ? 0 : Math.min(1, v / max);
  return `<div class="pcx-gauge${v !== null && warnAt && v >= warnAt ? ' hot' : ''}${v === null ? ' na' : ''}" id="pcx-g-${id}">
    <svg viewBox="0 0 110 110" aria-hidden="true"><circle cx="55" cy="55" r="${r}" class="trk" stroke-dasharray="${c.toFixed(1)} 999"/><circle cx="55" cy="55" r="${r}" class="val" stroke-dasharray="${(c * p).toFixed(1)} 999"/></svg>
    <b>${v === null ? '–' : text}</b><small>${label}</small></div>`;
}
function pcoGauges() {
  const l = PCO.live;
  const cpu = l && l.cpu !== null ? l.cpu : null;
  const mem = l ? Math.round((100 * l.mem.used) / l.mem.total) : null;
  const t = l && l.gpu ? Math.round(l.gpu.temp) : null;
  return pcoGauge('cpu', 'Processeur', cpu, 100, `${cpu} %`, 90)
    + pcoGauge('mem', 'Mémoire', mem, 100, l ? `${mem} %<em>${(l.mem.used / 1024 ** 3).toFixed(1).replace('.', ',')} / ${Math.round(l.mem.total / 1024 ** 3)} Go</em>` : '', 90)
    + pcoGauge('gpu', l && !l.gpu ? 'Carte graphique · non disponible' : 'Carte graphique', t, 100, `${t} °C`, 85);
}
function pcoHogs() {
  if (PCO.hogs === null) return '<div class="pcx-rows">' + '<div class="pcx-skel row"></div>'.repeat(4) + '</div>';
  if (!PCO.hogs.length) return '<div class="panel pcx-empty"><b>Aucune appli à proposer</b><p>Les lanceurs, les jeux, Windows et Linkgeek ne sont jamais proposés.</p></div>';
  const busy = PCO.busy !== null ? ' disabled' : '';
  return `<div class="pcx-rows">${PCO.hogs.map((a) => `<div class="pcx-row hog"><div class="pcx-rhead static"><span class="pcx-name" translate="no">${esc(a.label)}</span>
      <span class="pcx-val">${pcoNo(pcoCpu(a.cpu))} <span>processeur</span> · ${pcoSz(a.mb + ' Mo')}</span></div>
      <div class="pcx-acts"><button class="btn-glass sm" data-pcx-close="${esc(a.path)}"${busy}>${PCO.busy === 'close:' + a.path ? 'Fermeture…' : 'Fermer'}</button>
      ${a.chosen ? '<span class="pcx-diff">Dans le Mode compétition</span>' : `<button class="btn-glass sm" data-pcx-add="${esc(a.path)}" data-label="${esc(a.label)}">Ajouter au Mode compétition</button>`}</div></div>`).join('')}</div>`;
}
function pcoLive() {
  return `<section class="panel pcx-hero pcx-live"><div class="pcx-gauges" id="pcx-gauges">${pcoGauges()}</div>
      <p class="pcx-fine"><span class="pcx-pulse" aria-hidden="true"></span>Mis à jour toutes les 2 secondes, seulement quand cette page est ouverte.</p></section>
    <h3 class="pcx-h">Applis gourmandes en ce moment</h3>
    <div id="pcx-hogs">${pcoHogs()}</div>
    <p class="pcx-fine">« Fermer » ferme l'appli tout de suite, même si un travail n'y est pas enregistré. Les lanceurs, les jeux, Windows et Linkgeek ne sont jamais proposés.</p>`;
}
function pcoMode(m) {
  const chips = m.apps.map((a) => `<span class="pco-app"><b translate="no">${esc(a.label)}</b><button data-pco-rm="${esc(a.path)}" title="Retirer" aria-label="Retirer">${PCO_IC.x}</button></span>`).join('');
  return `<section class="panel pco-mode">
    <header><div><h2>Mode compétition</h2><p>Quand tu lances un jeu compétitif, Linkgeek ferme les applis que tu as choisies, puis les rouvre quand tu quittes le jeu.</p></div>
      <button class="switch ${m.on ? 'on' : ''}" data-pco-mode role="switch" aria-checked="${m.on}" aria-label="Mode compétition"><i></i></button></header>
    <div class="pco-apps">${chips || '<span class="pco-none">Aucune appli choisie : rien ne sera fermé.</span>'}
      <button class="btn-glass sm" data-pco-pick>Choisir des applis</button></div>
    <p class="ml-fine">Seules ces applis sont concernées, jamais d'office. Elles sont fermées même si un travail n'y est pas enregistré : ne choisis que des applis où tu ne risques rien, comme un navigateur ou un lecteur de musique. La fermeture a lieu dans les 20 secondes qui suivent le lancement du jeu.</p>
  </section>`;
}

/* ---------------- the page ---------------- */
function pcoNav(d) {
  return `<nav class="pcx-cats" aria-label="Catégories">${PCO_ORDER.map((id) => {
    const c = d && d.cats.find((x) => x.id === id); const [name, ic] = PCO_CATS[id];
    const st = !d ? 'load' : id === 'overview' ? (d.issues ? 'warn' : 'ok') : id === 'live' ? 'live' : c.state;
    const n = !d ? 0 : id === 'overview' ? d.issues : c ? c.warn : 0;
    return `<button class="pcx-cat${PCO.cat === id ? ' on' : ''}" data-pcx-cat="${id}"${!d ? ' disabled' : ''}><span class="pcx-cic">${ic}</span><span class="pcx-cn">${name}</span>
      ${n ? `<span class="pcx-n" translate="no">${n}</span>` : ''}<i class="pcx-dot ${st}" aria-hidden="true"></i></button>`;
  }).join('')}</nav>`;
}
function pcoSkeleton() {
  return `<div class="pcx-skel hero"></div><div class="pcx-rows">${'<div class="pcx-skel row"></div>'.repeat(5)}</div>`;
}
function pcoBody(d) {
  const of = (cat) => pcoGroups(d.items.filter((i) => i.cat === cat), d);
  switch (PCO.cat) {
    case 'hw': return pcoHw(d) + of('hw');
    case 'screen': return pcoScreens(d) + of('screen');
    case 'mouse': return pcoMouseArt(d) + of('mouse');
    case 'win': return pcoSwitches(d) + of('win');
    case 'storage': return pcoDisks(d) + of('storage');
    case 'live': return pcoLive();
    default: return pcoOverview(d);
  }
}
function viewPcOpt() {
  const d = PCO.data; const n = d ? d.plan.length : 0;
  const right = `<div class="xh-top">
      <button class="btn-glass sm" data-pco-run${PCO.loading || PCO.busy ? ' disabled' : ''}>${PCO_IC.run}${PCO.loading ? 'Analyse…' : 'Relancer le check-up'}</button>
      <button class="btn-play sm" data-pcx-all${!n || PCO.busy || PCO.loading ? ' disabled' : ''}>${PCO_IC.bolt}Tout corriger${n ? ` ${pcoNo('(' + n + ')')}` : ''}</button></div>`;
  const head = `<div class="page-head"><div><button class="ml-back" data-comp-back>${ML_IC.back}Compétitif</button><h1>Optimisation PC</h1><div class="sub">Un check-up de tes réglages Windows pour jouer. Rien ne change sans ton clic.</div></div>${right}</div>`;
  let main;
  if (!d && PCO.error) main = `<section class="panel pcx-empty"><b>Le check-up n'a pas pu se faire</b><p>${PCO.error}</p><button class="btn-play sm" data-pco-run>Réessayer</button></section>`;
  else if (!d) main = `<p class="pcx-fine pcx-reading"><span class="pcx-pulse" aria-hidden="true"></span>Analyse de ton PC… Linkgeek lit tes réglages Windows, rien n'est modifié.</p>${pcoSkeleton()}`;
  else main = pcoBody(d);
  return `<div class="page cp ml pco pcx">${head}
    <div class="pcx-wrap">${pcoNav(d)}<div class="pcx-main" data-cat="${PCO.cat}">${main}</div></div>
    <p class="pcx-trust">Chaque correction peut être annulée à l'identique · aucun droit administrateur · aucun fichier de jeu touché · tout reste sur ce PC</p>
  </div>`;
}

/* ---------------- actions ---------------- */
function pcoSet(res) {
  if (!res || res.error) { toast((res && res.error) || 'Action impossible', true); return false; }
  PCO.data = res.state; PCO.error = '';
  if (COMP.data && COMP.data.tools && COMP.data.tools.pc) COMP.data.tools.pc.issues = res.state.issues;
  return true;
}
const pcoShown = () => state.view === 'competitive' && COMP.tool === 'pc';
async function pcoLoad(fresh) {
  if (PCO.loading) return;
  PCO.loading = true; if (pcoShown()) render(true);
  let res; try { res = await api.pcState(fresh); } catch { res = { error: 'Windows n\'a pas répondu' }; }
  PCO.loading = false;
  if (!res || res.error) { if (!PCO.data) PCO.error = (res && res.error) || 'Windows n\'a pas répondu'; else toast(res.error, true); } else pcoSet(res);
  if (pcoShown()) render(true);
}
function pcoOpen() { PCO.shown = null; PCO.flash = null; PCO.data = null; PCO.error = ''; PCO.busy = null; PCO.wait = false; PCO.cat = 'overview'; PCO.usage = null; PCO.open.clear(); pcoLiveStop(); pcoLoad(true); }
async function pcoAct(kind, id) {
  if (PCO.busy) return;
  PCO.busy = `${kind}:${id}`; render(true);
  let res; try { res = await (kind === 'fix' ? api.pcFix(id) : api.pcUndo(id)); } catch { res = { error: 'Action impossible' }; }
  PCO.busy = null;
  const ok = pcoSet(res);
  if (ok) toast(kind === 'fix' ? 'Réglage corrigé' : 'Ancien réglage remis');
  if (ok && kind === 'fix') { PCO.open.add(id); PCO.flash = id; }
  if (pcoShown()) render(true);
  PCO.flash = null;
}
/** « Tout corriger »: the exact list first, then the player confirms. */
function pcoAll() {
  const plan = PCO.data ? PCO.data.plan : []; if (!plan.length) return;
  const line = (p) => p.id === 'refresh' ? `<li><span>Écran</span> ${pcoNo(p.n)} <span>: fréquence</span> ${pcoNo(`${p.from} → ${p.to}`)}</li>`
    : p.id === 'accel' ? '<li>Souris : accélération désactivée</li>'
    : `<li><span>Mode d'alimentation :</span> ${pcoNo(`${p.from} → ${p.to}`)}</li>`;
  const root = document.getElementById('modal-root');
  root.innerHTML = `<div class="modal-bg"><div class="modal pcx-confirm" role="dialog" aria-label="Tout corriger">
    <div class="ep-head"><h2>Tout corriger</h2><button class="ep-x" data-pcx-no title="Fermer" aria-label="Fermer">✕</button></div>
    <p>Linkgeek va changer exactement ceci :</p><ul>${plan.map(line).join('')}</ul>
    <p class="ml-fine">Les anciennes valeurs sont gardées sur ce PC : le bouton « Annuler » de chaque point les remet à l'identique. Les réglages qui se changent dans Windows ne sont pas touchés.</p>
    <div class="pcx-confirm-b"><button class="btn-glass" data-pcx-no>Garder comme avant</button><button class="btn-play" data-pcx-yes>Appliquer ces changements</button></div>
  </div></div>`;
  root.onclick = async (e) => {
    if (e.target.closest('[data-pcx-no]') || e.target.classList.contains('modal-bg')) { root.innerHTML = ''; root.onclick = null; return; }
    if (!e.target.closest('[data-pcx-yes]')) return;
    root.innerHTML = ''; root.onclick = null;
    PCO.busy = 'all'; render(true);
    let res; try { res = await api.pcFixAll(); } catch { res = { error: 'Action impossible' }; }
    PCO.busy = null;
    if (pcoSet(res)) toast(res.failed && res.failed.length ? 'Certains réglages ont été refusés par Windows' : 'Réglages corrigés', !!(res.failed && res.failed.length));
    if (pcoShown()) render(true);
  };
}
async function pcoPick() {
  const root = document.getElementById('modal-root');
  const draw = (apps) => {
    root.innerHTML = `<div class="modal-bg"><div class="modal pco-pick" role="dialog" aria-label="Choisir des applis">
      <div class="ep-head"><h2>Choisir des applis</h2><button class="ep-x" data-pco-close title="Fermer" aria-label="Fermer">✕</button></div>
      <p class="ml-fine">Voici les applis ouvertes en ce moment. Les lanceurs de jeux, les jeux et Windows ne sont pas proposés.</p>
      ${apps === null ? '<p class="pco-none">Recherche des applis ouvertes…</p>' : apps.length
        ? `<div class="pco-picklist">${apps.map((a) => `<label class="pco-pickrow"><span><b translate="no">${esc(a.label)}</b><small translate="no">${esc(a.path)}</small></span>
            <button class="switch ${a.chosen ? 'on' : ''}" data-pco-app="${esc(a.path)}" data-label="${esc(a.label)}" role="switch" aria-checked="${a.chosen}" aria-label="${esc(a.label)}"><i></i></button></label>`).join('')}</div>`
        : '<p class="pco-none">Aucune appli à proposer. Ouvre l\'appli que tu veux fermer pendant tes parties, puis reviens ici.</p>'}
    </div></div>`;
  };
  draw(null);
  let apps = []; try { apps = (await api.pcApps()).apps || []; } catch {}
  if (!root.querySelector('.pco-pick')) return;
  draw(apps);
  root.onclick = async (e) => {
    if (e.target.closest('[data-pco-close]') || e.target.classList.contains('modal-bg')) { root.innerHTML = ''; root.onclick = null; if (pcoShown()) render(true); return; }
    const sw = e.target.closest('[data-pco-app]'); if (!sw) return;
    e.preventDefault();
    const on = sw.getAttribute('aria-checked') !== 'true';
    let res; try { res = await api.pcMode(on ? { add: { path: sw.dataset.pcoApp, label: sw.dataset.label } } : { remove: sw.dataset.pcoApp }); } catch { res = { error: 'Action impossible' }; }
    if (!pcoSet(res)) return;
    sw.classList.toggle('on', on); sw.setAttribute('aria-checked', String(on));
  };
}

/* « En direct »: polled every 2 s, and only while the category is on screen */
const pcoLiveShown = () => pcoShown() && PCO.cat === 'live' && PCO.data;
function pcoLiveStop() { if (PCO.timer) { clearInterval(PCO.timer); PCO.timer = null; } }
async function pcoLiveTick() {
  if (!pcoLiveShown()) return pcoLiveStop();
  const n = PCO.tick++;
  try { const r = await api.pcLive(); PCO.live = r && r.live; } catch { /* keep the last reading */ }
  const g = document.getElementById('pcx-gauges'); if (g && pcoLiveShown()) g.innerHTML = pcoGauges();
  if (n % 3 === 0 && !PCO.busy) { // the programs list every 6 s: it asks Windows a little more
    let apps = PCO.hogs; try { apps = (await api.pcHogs()).apps || []; } catch {}
    if (!pcoLiveShown()) return;
    PCO.hogs = apps; const h = document.getElementById('pcx-hogs'); if (h) h.innerHTML = pcoHogs();
  }
}
function pcoLiveStart() { if (PCO.timer) return; PCO.tick = 0; pcoLiveTick(); PCO.timer = setInterval(pcoLiveTick, 2000); }

function pcoCat(id) {
  if (!PCO_CATS[id] || !PCO.data) return;
  PCO.cat = id; pcoLiveStop();
  if (id === 'live') { PCO.live = null; PCO.hogs = null; }
  render(true);
  const m = document.querySelector('.pcx-main'); if (m) { m.classList.remove('in'); void m.offsetWidth; m.classList.add('in'); }
  if (id === 'live') pcoLiveStart();
  if (id === 'storage' && !Array.isArray(PCO.usage)) pcoUsageLoad(false);
}

document.addEventListener('click', async (e) => {
  if (!pcoShown()) return;
  const t = (sel) => e.target.closest(sel);
  let el;
  if (t('[data-pco-run]')) { if (!PCO.data) return pcoOpen(); PCO.usage = null; await pcoLoad(true); if (PCO.cat === 'storage') pcoUsageLoad(true); return; }
  if ((el = t('[data-pcx-cat]'))) return pcoCat(el.dataset.pcxCat);
  if ((el = t('[data-pcx-toggle]'))) {
    const id = el.dataset.pcxToggle; const row = el.closest('.pcx-line, .pcx-card');
    if (PCO.open.has(id)) PCO.open.delete(id); else PCO.open.add(id);
    const on = PCO.open.has(id);
    if (row) { row.classList.toggle('open', on); el.setAttribute('aria-expanded', String(on)); if (el.classList.contains('pcx-more-b')) el.textContent = on ? 'Masquer les détails' : 'Voir les détails'; }
    return;
  }
  if ((el = t('[data-pcx-goto]'))) {
    const id = el.dataset.pcxGoto; PCO.open.add(id);
    const row = document.getElementById('pcx-' + id);
    if (row) { row.classList.add('open'); const b = row.querySelector('[data-pcx-toggle]'); if (b) b.setAttribute('aria-expanded', 'true'); row.scrollIntoView({ behavior: 'smooth', block: 'center' }); row.classList.remove('flash'); void row.offsetWidth; row.classList.add('flash'); }
    return;
  }
  if (t('[data-pcx-all]')) return pcoAll();
  if ((el = t('[data-pco-fix]'))) return pcoAct('fix', el.dataset.pcoFix);
  if ((el = t('[data-pco-undo]'))) return pcoAct('undo', el.dataset.pcoUndo);
  if ((el = t('[data-pco-open]'))) { if (!/^(nvidia|amd|intel)$/.test(el.dataset.pcoOpen)) PCO.wait = true; api.pcOpen(el.dataset.pcoOpen); return; }
  if ((el = t('[data-pcx-close]'))) {
    if (PCO.busy) return;
    const p = el.dataset.pcxClose; PCO.busy = 'close:' + p; const h = document.getElementById('pcx-hogs'); if (h) h.innerHTML = pcoHogs();
    let res; try { res = await api.pcClose(p); } catch { res = { error: 'Action impossible' }; }
    PCO.busy = null;
    if (res && res.ok) { toast('Appli fermée'); PCO.hogs = (PCO.hogs || []).filter((a) => a.path !== p); } else toast((res && res.error) || 'Action impossible', true);
    const h2 = document.getElementById('pcx-hogs'); if (h2) h2.innerHTML = pcoHogs();
    return;
  }
  if ((el = t('[data-pcx-add]'))) {
    let res; try { res = await api.pcMode({ add: { path: el.dataset.pcxAdd, label: el.dataset.label } }); } catch { res = { error: 'Action impossible' }; }
    if (!pcoSet(res)) return;
    toast('Ajoutée au Mode compétition');
    PCO.hogs = (PCO.hogs || []).map((a) => (a.path === el.dataset.pcxAdd ? { ...a, chosen: true } : a));
    const h = document.getElementById('pcx-hogs'); if (h) h.innerHTML = pcoHogs();
    return;
  }
  if (t('[data-pco-pick]')) return pcoPick();
  if (t('[data-pco-mode]')) { let res; try { res = await api.pcMode({ on: !PCO.data.mode.on }); } catch { res = { error: 'Action impossible' }; } if (pcoSet(res)) render(true); return; }
  if ((el = t('[data-pco-rm]'))) { let res; try { res = await api.pcMode({ remove: el.dataset.pcoRm }); } catch { res = { error: 'Action impossible' }; } if (pcoSet(res)) render(true); }
});
// back from the Windows settings: read the PC again, so the row shows what the player just changed
window.addEventListener('focus', () => { if (PCO.wait && pcoShown() && PCO.data) { PCO.wait = false; pcoLoad(true); } });
if (api.onPcMode) {
  api.onPcMode((d) => {
    if (d && d.closed) toast('Mode compétition : applis fermées');
    else if (d && d.reopened) toast('Mode compétition : applis rouvertes');
  });
}
if (api.onPcBattery) api.onPcBattery(() => toast('Ton PC portable est sur batterie : branche-le pour jouer à pleine puissance.', true));
