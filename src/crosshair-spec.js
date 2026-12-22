/* Linkgeek — crosshair settings, game by game (Compétitif → Crosshair). Loaded after src/crosshair.js, by the
 * window (window.XHS) and by the tests. Pure data and functions, no I/O.
 *
 * For every game: the settings its own menu offers, each with Linkgeek's label (French, translated by the i18n
 * dictionary) and the EXACT name the game shows (`ig` English, `igFr` French when it was read first-hand — the UI
 * never translates those). It drives the editor's form and the sheet « Réglages à recopier dans le jeu », and says
 * why a setting has no effect (greyed) or does not exist in that game (FEATURES / HAS).
 *
 * Sources, checked on 2026-12-20 (details in docs/claude-details.md):
 *   Valorant  — English names: genesy/crosshair-codes, ggrecon.com crosshair guide, Riot patch notes 3.03 / 5.04.
 *               French: only « Utiliser les options avancées » and the tab names come from Riot's own notes.
 *   CS2       — names in both languages and the rows shown per style: the game's own files (SteamDatabase/GameTracking-CS2).
 *   Overwatch — Blizzard's notes and guides; no slider bounds are published, no French names verified.
 *   Apex Legends, Rainbow Six Siege, Fortnite — EA, Ubisoft and Epic help pages. Epic: « Custom crosshairs are not
 *               supported in Fortnite ».
 * Nothing here is guessed: a setting whose values could not be verified is listed in EXTRA (« set it in the game »).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./crosshair'));
  else root.XHS = factory(root.XH);
})(typeof self !== 'undefined' ? self : this, function (XH) {
  // « Contour » alone already means a profile frame in the i18n dictionaries (Boutique): the soft hyphen, invisible
  // on screen, gives the crosshair's word its own entry ("Outline")
  const OUTLINE = 'Contour\u00AD';
  const TABS = [['lines', 'Lignes'], ['dot', 'Point central'], ['outline', OUTLINE], ['fx', 'Effets'], ['color', 'Couleur']];
  // Valorant sections: [key, Linkgeek's label, tab name in the game (English), tab name in Riot's French notes]
  const SECTIONS = [['p', 'Principal', 'Primary', 'Principal'], ['a', 'Visée', 'Aim Down Sights', 'Viseur'], ['s', 'Sniper', 'Sniper Scope', 'Lunette de sniper']];

  // unit: '' as stored · 'c' stored in hundredths, shown divided by 100 · '%' · 'px' · '°'
  const R = (p, tab, grp, label, ig, igFr, min, max, step, unit, more) => ({ p, tab, grp, label, ig, igFr: igFr || null, kind: 'range', min, max, step, unit: unit || '', ...(more || {}) });
  const T = (p, tab, grp, label, ig, igFr, more) => ({ p, tab, grp, label, ig, igFr: igFr || null, kind: 'toggle', ...(more || {}) });
  const S = (p, tab, grp, label, ig, igFr, opts, more) => ({ p, tab, grp, label, ig, igFr: igFr || null, kind: 'select', opts, ...(more || {}) });
  const C = (p, tab, grp, label, ig, igFr, mode, more) => ({ p, tab, grp, label, ig, igFr: igFr || null, kind: 'color', mode, ...(more || {}) });

  /* ---------------- Valorant ---------------- */
  const CHAIN = 'Icône de chaîne, à droite de la longueur';
  const SECOND = 'Deuxième curseur de la même ligne';
  const vLines = (s, n, grp, name, lMax, oMax) => [
    T(`${s}.${n}b`, 'lines', grp, 'Afficher', `Show ${name} Lines`),
    R(`${s}.${n}a`, 'lines', grp, 'Opacité', `${name} Line Opacity`, null, 0, 1, 0.01),
    R(`${s}.${n}l`, 'lines', grp, 'Longueur', `${name} Line Length`, null, 0, lMax, 1),
    T(`${s}.${n}g`, 'lines', grp, 'Longueur verticale séparée', `${name} Line Length`, null, { hint: CHAIN, sheet: false }),
    R(`${s}.${n}v`, 'lines', grp, 'Longueur verticale', `${name} Line Length`, null, 0, lMax, 1, '', { hint: SECOND }),
    R(`${s}.${n}t`, 'lines', grp, 'Épaisseur', `${name} Line Thickness`, null, 0, 10, 1),
    R(`${s}.${n}o`, 'lines', grp, 'Écart', `${name} Line Offset`, null, 0, oMax, 1),
  ];
  const vFx = (s, n, grp) => [
    T(`${s}.${n}m`, 'fx', grp, 'Erreur de déplacement', 'Movement Error'),
    R(`${s}.${n}s`, 'fx', grp, 'Multiplicateur de déplacement', 'Movement Error Multiplier', null, 0, 3, 0.01),
    T(`${s}.${n}f`, 'fx', grp, 'Erreur de tir', 'Firing Error'),
    R(`${s}.${n}e`, 'fx', grp, 'Multiplicateur de tir', 'Firing Error Multiplier', null, 0, 3, 0.01),
  ];
  const ADV = T('g.s', 'fx', 'Général', 'Options avancées', 'Use Advanced Options', 'Utiliser les options avancées');
  const vSection = (s) => [
    C(`${s}.c`, 'color', 'Couleur', 'Couleur du viseur', 'Crosshair Color', null, 'val'),
    T(`${s}.h`, 'outline', OUTLINE, OUTLINE, 'Outlines'),
    R(`${s}.o`, 'outline', OUTLINE, 'Opacité', 'Outline Opacity', null, 0, 1, 0.01),
    R(`${s}.t`, 'outline', OUTLINE, 'Épaisseur', 'Outline Thickness', null, 1, 6, 1),
    T(`${s}.d`, 'dot', 'Point central', 'Point central', 'Center Dot'),
    R(`${s}.a`, 'dot', 'Point central', 'Opacité', 'Center Dot Opacity', null, 0, 1, 0.01),
    R(`${s}.z`, 'dot', 'Point central', 'Épaisseur', 'Center Dot Thickness', null, 1, 6, 1),
    ...vLines(s, '0', 'Lignes intérieures', 'Inner', 20, 20), ...vLines(s, '1', 'Lignes extérieures', 'Outer', 10, 40),
    ...vFx(s, '0', 'Lignes intérieures'), ...vFx(s, '1', 'Lignes extérieures'),
    T(`${s}.m`, 'fx', 'Général', 'Garder l\'écart du viseur pendant le tir', 'Override Firing Error Offset With Crosshair Offset'),
  ];
  const VALORANT = {
    p: [...vSection('p'),
      T('p.f', 'fx', 'Général', 'Fondu du viseur pendant le tir', 'Fade Crosshair With Firing Error'),
      T('p.s', 'fx', 'Général', 'Voir le viseur du joueur observé', 'Show Spectated Player\'s Crosshair'),
      T('g.c', 'fx', 'Général', 'Même viseur pour toutes les armes principales', 'Override All Primary Crosshairs With My Primary Crosshair'),
      ADV],
    a: [{ ...ADV, tab: 'top' }, T('g.p', 'top', 'Général', 'Copier le viseur principal', 'Copy Primary Crosshair'), ...vSection('a')],
    s: [{ ...ADV, tab: 'top' },
      T('s.d', 'dot', 'Point de la lunette', 'Point central', 'Center Dot'),
      R('s.s', 'dot', 'Point de la lunette', 'Épaisseur', 'Center Dot Thickness', null, 0, 4, 0.01),
      R('s.o', 'dot', 'Point de la lunette', 'Opacité', 'Center Dot Opacity', null, 0, 1, 0.01),
      C('s.c', 'color', 'Couleur', 'Couleur du point', 'Center Dot Color', null, 'vals')],
  };

  /* ---------------- CS2 ---------------- */
  const CS_STYLES = [[0, 'Dynamic Cross', 'Croix dynamique'], [1, 'Dynamic Circle', 'Cercle dynamique'], [2, 'Dynamic Cross (Classic)', 'Croix dynamique (classique)'],
    [3, 'Static Circle', 'Cercle statique'], [4, 'Static Cross', 'Croix statique'], [5, 'Dynamic Cross (Legacy/Shot Feedback)', 'Croix dynamique (ancienne/réactive aux tirs)'],
    [6, 'Dot Only', 'Point uniquement'], [7, 'Dynamic Quadrant', 'Quadrant dynamique'], [8, 'Static Square', 'Carré statique'], [9, 'Static Quadrant', 'Quadrant statique']];
  // the rows CS2's menu shows for each style (the others are hidden there)
  const CS_ROWS = { 0: ['dot', 'gap', 'length', 'tStyle', 'spreadLimit'], 1: ['dot', 'spreadLimit'],
    2: ['dot', 'gap', 'length', 'tStyle', 'splitDistance', 'innerSplitAlpha', 'outerSplitAlpha', 'splitSizeRatio'], 3: ['dot', 'gap'],
    4: ['dot', 'gap', 'length', 'tStyle'], 5: ['dot', 'gap', 'length', 'tStyle'], 6: [], 7: ['dot', 'gap', 'length', 'tStyle', 'spreadLimit'], 8: ['dot', 'gap'], 9: ['dot', 'gap', 'splitSizeRatio'] };
  const CS_BY_STYLE = ['dot', 'gap', 'length', 'tStyle', 'spreadLimit', 'splitDistance', 'innerSplitAlpha', 'outerSplitAlpha', 'splitSizeRatio'];
  const CS_COL = ['Color and Transparency', 'Couleur et transparence']; const CS_OCOL = ['Outline Color and Transparency', 'Couleur et transparence du contour'];
  const ALPHA = 'Curseur A (0 à 255)';
  const CS2 = [
    S('style', 'lines', 'Forme', 'Style', 'Style', 'Style', CS_STYLES),
    R('thickness', 'lines', 'Lignes', 'Épaisseur', 'Thickness', 'Épaisseur', 0, 32, 1, 'px'),
    R('length', 'lines', 'Lignes', 'Longueur', 'Length', 'Longueur', 0, 128, 1, 'px'),
    R('gap', 'lines', 'Lignes', 'Écart', 'Gap', 'Écart', -10, 128, 1, 'px'),
    T('tStyle', 'lines', 'Lignes', 'Style en T (sans ligne du haut)', 'T Style', 'Style T'),
    R('screenHeight', 'lines', 'Code', 'Hauteur d\'écran du code', null, null, 240, 2160, 1, 'px', { hint: 'Pas dans le menu : le jeu écrit sa propre hauteur d\'écran dans le code.' }),
    T('dot', 'dot', 'Point central', 'Point central', 'Center Dot', 'Point central'),
    T('scopeDotUseColor', 'dot', 'Lunette', 'Point de lunette de la couleur du viseur', 'Use crosshair color for scope dot', 'Utiliser la couleur du viseur pour le point lumineux de la lunette'),
    R('scopeDotScale', 'dot', 'Lunette', 'Taille du point de lunette', 'Scope dot scale', 'Échelle du point lumineux', 10, 200, 1, 'c'),
    S('outlineMode', 'outline', OUTLINE, OUTLINE, 'Outline', 'Contour', [[0, 'No Outline', 'Sans contour'], [1, 'Full Outline', 'Contours pleins'], [2, 'Half Outline', 'Demi-contours']]),
    C('or', 'outline', OUTLINE, 'Couleur du contour', CS_OCOL[0], CS_OCOL[1], 'rgb', { keys: ['or', 'og', 'ob'] }),
    R('oa', 'outline', OUTLINE, 'Opacité du contour', CS_OCOL[0], CS_OCOL[1], 0, 255, 1, '', { hint: ALPHA }),
    T('followRecoil', 'fx', 'Mouvement', 'Suivre le recul', 'Follow Recoil', 'Suivre le recul'),
    R('spreadLimit', 'fx', 'Mouvement', 'Limite de dispersion', 'Dynamic Spread Limit', 'Limite de dispersion dynamique', 0, 255, 1),
    R('splitDistance', 'fx', 'Séparation', 'Distance de séparation', 'Split Distance', 'Distance d\'éloignement', 0, 127, 1),
    R('innerSplitAlpha', 'fx', 'Séparation', 'Opacité intérieure', 'Inner Split Alpha', 'Transparence intérieure séparée', 0, 100, 1, 'c'),
    R('outerSplitAlpha', 'fx', 'Séparation', 'Opacité extérieure', 'Outer Split Alpha', 'Transparence extérieure séparée', 30, 100, 1, 'c'),
    R('splitSizeRatio', 'fx', 'Séparation', 'Taille de la séparation', 'Split Size Ratio', 'Ratio de l\'écart', 0, 100, 1, 'c'),
    C('r', 'color', 'Couleur', 'Couleur', CS_COL[0], CS_COL[1], 'rgb', { keys: ['r', 'g', 'b'] }),
    R('a', 'color', 'Couleur', 'Opacité', CS_COL[0], CS_COL[1], 0, 255, 1, '', { hint: ALPHA }),
  ];

  /* ---------------- games without a share code ---------------- */
  const named = (list) => list.map((c, i) => [i, c[0], c[1], c[2]]);
  const OVERWATCH = [
    S('type', 'lines', 'Forme', 'Type', 'Type', null, XH.OW_TYPES.map((t, i) => [i, t[0], t[1]])),
    T('acc', 'lines', 'Forme', 'Afficher la précision', 'Show Accuracy'),
    R('thick', 'lines', 'Lignes', 'Épaisseur', 'Thickness', null, 1, 15, 0.1),
    R('len', 'lines', 'Lignes', 'Longueur', 'Crosshair Length', null, 0, 50, 1),
    R('gap', 'lines', 'Lignes', 'Écart', 'Center Gap', null, 0, 100, 1),
    R('rot', 'lines', 'Lignes', 'Rotation', 'Rotation', null, 0, 360, 1, '°'),
    R('op', 'lines', 'Lignes', 'Opacité', 'Opacity', null, 0, 100, 1, '%'),
    T('scale', 'lines', 'Lignes', 'Adapter à la résolution', 'Scale with Resolution'),
    R('dsize', 'dot', 'Point central', 'Taille', 'Dot Size', null, 0, 10, 0.1, '', { hint: 'La taille 0 masque le point.' }),
    R('dop', 'dot', 'Point central', 'Opacité', 'Dot Opacity', null, 0, 100, 1, '%'),
    R('oop', 'outline', OUTLINE, 'Opacité', 'Outline Opacity', null, 0, 100, 1, '%'),
    R('othick', 'outline', OUTLINE, 'Épaisseur', 'Outline Thickness', null, 0, 10, 0.1),
    R('oshift', 'outline', OUTLINE, 'Décalage', 'Outline Shift', null, 0, 10, 0.1),
    S('color', 'color', 'Couleur', 'Couleur', 'Color', null, named(XH.OW_COLORS), { palette: true }),
  ];
  const APEX = [
    C('r', 'color', 'Couleur', 'Couleur du réticule', 'Reticle', null, 'rgb', { keys: ['r', 'g', 'b'], formOnly: true }),
    R('r', 'color', 'Couleur', 'Rouge', 'R', null, 0, 255, 1), R('g', 'color', 'Couleur', 'Vert', 'G', null, 0, 255, 1), R('b', 'color', 'Couleur', 'Bleu', 'B', null, 0, 255, 1),
  ];
  const R6_AREA = 'Interface Options › HUD Elements › Reticle Area';
  const R6 = [
    S('color', 'color', 'Couleur', 'Couleur des viseurs', 'Weapon Sight Colors', 'Couleurs des viseurs des armes', named(XH.R6_COLORS), { palette: true }),
    R('op', 'color', 'Couleur', 'Opacité du réticule', 'Reticle Opacity', null, 20, 100, 1, '%'),
    T('cross', 'lines', 'Tir à la hanche', 'Réticule de tir à la hanche', 'Crosshairs', null, { at: R6_AREA }),
    T('dot', 'lines', 'Tir à la hanche', 'Réticule de l\'agent', 'Operator Reticle', null, { at: R6_AREA }),
  ];
  const FORTNITE = [
    T('ret', 'lines', 'Réticule', 'Afficher le réticule', 'Reticle', 'Réticule'),
    T('spread', 'fx', 'Mode Ballistic', 'Afficher la dispersion', 'Show Spread (First Person)', 'Afficher la dispersion (première personne)'),
    T('recoil', 'fx', 'Mode Ballistic', 'Afficher le recul', 'Show Recoil (First Person)', 'Afficher le recul (première personne)'),
  ];
  /* ---------------- « Bureau »: drawn by Linkgeek on the screen, no game menu (no game names: ig null) ---------------- */
  const POS = 'Position à l\'écran'; const POS_HINT = 'En pixels de l\'écran, à partir du centre.';
  const DESKTOP = [
    S('type', 'lines', 'Forme', 'Forme', null, null, XH.DK_TYPES.map((t, i) => [i, t[0], t[1]])),
    R('thick', 'lines', 'Lignes', 'Épaisseur', null, null, 1, 20, 1, 'px'),
    R('len', 'lines', 'Lignes', 'Longueur', null, null, 0, 80, 1, 'px'),
    R('gap', 'lines', 'Lignes', 'Écart', null, null, -10, 80, 1, 'px'),
    T('tstyle', 'lines', 'Lignes', 'Style en T (sans ligne du haut)', null, null),
    R('ring', 'lines', 'Cercle', 'Rayon du cercle', null, null, 2, 80, 1, 'px'),
    R('rot', 'lines', 'Forme', 'Rotation', null, null, 0, 90, 1, '°'),
    R('op', 'lines', 'Forme', 'Opacité', null, null, 0, 100, 1, '%'),
    R('dx', 'lines', POS, 'Décalage horizontal', null, null, -400, 400, 1, 'px', { hint: POS_HINT }),
    R('dy', 'lines', POS, 'Décalage vertical', null, null, -400, 400, 1, 'px', { hint: POS_HINT }),
    T('dot', 'dot', 'Point central', 'Point central', null, null),
    R('dsize', 'dot', 'Point central', 'Taille', null, null, 1, 20, 1, 'px'),
    T('dround', 'dot', 'Point central', 'Point rond', null, null),
    R('dop', 'dot', 'Point central', 'Opacité', null, null, 0, 100, 1, '%'),
    T('ol', 'outline', OUTLINE, OUTLINE, null, null),
    R('othick', 'outline', OUTLINE, 'Épaisseur', null, null, 1, 6, 1, 'px'),
    R('oop', 'outline', OUTLINE, 'Opacité', null, null, 0, 100, 1, '%'),
    C('or', 'outline', OUTLINE, 'Couleur du contour', null, null, 'rgb', { keys: ['or', 'og', 'ob'] }),
    C('r', 'color', 'Couleur', 'Couleur', null, null, 'rgb', { keys: ['r', 'g', 'b'] }),
  ];
  const GAMES = { cs2: CS2, overwatch: OVERWATCH, apex: APEX, r6: R6, fortnite: FORTNITE, desktop: DESKTOP };

  /** The settings of a game, in the order of its menu. `sec` (Valorant only): 'p', 'a' or 's'. */
  function controls(game, sec) { return game === 'valorant' ? VALORANT[sec] || VALORANT.p : GAMES[game] || []; }
  const get = (v, path) => { const i = path.indexOf('.'); return i < 0 ? v[path] : (v[path.slice(0, i)] || {})[path.slice(i + 1)]; };
  /** Changes one value and returns the tidied crosshair. Turning « Copy Primary Crosshair » off turns the advanced
   *  options on: the game only keeps an ADS crosshair of its own with them. */
  function set(game, v0, path, value) {
    const v = JSON.parse(JSON.stringify(v0)); const i = path.indexOf('.');
    if (i < 0) v[path] = value; else v[path.slice(0, i)][path.slice(i + 1)] = value;
    if (game === 'valorant' && path === 'g.p' && !value) v.g.s = 1;
    return XH.clean(game, v);
  }
  /** The colour a colour setting shows, as #rrggbb. */
  function color(v, c) {
    if (c.mode === 'rgb') return '#' + c.keys.map((k) => ('0' + Number(v[k]).toString(16)).slice(-2)).join('');
    const o = v[c.p[0]]; const hex = c.mode === 'vals' ? o.t : o.u;
    return o.c === 8 || o.b === 1 ? '#' + hex.slice(0, 6).toLowerCase() : XH.V_COLORS[o.c];
  }
  function setColor(game, v0, c, hex) {
    const h = XH.cleanHex(hex); if (!h) return XH.clean(game, v0);
    const v = JSON.parse(JSON.stringify(v0));
    if (c.mode === 'rgb') c.keys.forEach((k, i) => { v[k] = parseInt(h.slice(1 + i * 2, 3 + i * 2), 16); });
    else {
      const i = XH.V_COLORS.indexOf(h); const custom = c.mode === 'vals' ? 't' : 'u';
      Object.assign(v[c.p[0]], i >= 0 ? { c: i, b: 0 } : { c: 8, b: 1, [custom]: h.slice(1).toUpperCase() + 'FF' });
    }
    return XH.clean(game, v);
  }
  /** The ADS crosshair takes the values of the primary one (the two switches Valorant has no ADS control for stay). */
  function copyPrimary(v0) { const v = XH.clean('valorant', v0); v.a = { ...v.p, f: v.a.f, s: v.a.s }; return XH.clean('valorant', v); }

  /** Puts the settings of one tab (`tab` null: the whole section) back to those of a new crosshair. The switches at the
   *  top of a Valorant section (advanced options, copy of the primary) are left as they are. */
  function reset(game, v0, sec, tab) {
    const def = XH.defaults(game); let v = XH.clean(game, v0); if (!v || !def) return v;
    for (const c of controls(game, sec)) {
      if (c.tab === 'top' || c.p.startsWith('g.') || (tab && c.tab !== tab)) continue;
      v = c.kind === 'color' ? setColor(game, v, c, color(def, c)) : set(game, v, c.p, get(def, c.p));
    }
    return v;
  }

  const W = {
    adv: 'Active d\'abord les options avancées.', copy: 'La visée copie le viseur principal.', scope: 'Le point de la lunette est masqué.',
    outline: 'Le contour est désactivé.', dot: 'Le point central est désactivé.', lines: 'Ces lignes sont masquées.', move: 'L\'erreur de déplacement est désactivée.',
    fire: 'L\'erreur de tir est désactivée.', linked: 'La longueur verticale suit la longueur horizontale.', style: 'Le menu de CS2 ne montre pas ce réglage pour ce style.',
    dot0: 'Le point central est masqué (taille 0).',
    ring: 'Choisis une forme avec un cercle.', cross: 'Choisis une forme avec une croix.', dotOnly: 'La forme « Point » montre toujours le point.',
  };
  /** Why a setting has no effect with the current values (a French sentence), or null when it does. */
  function why(game, v, c) {
    const p = c.p;
    if (game === 'valorant') {
      const [sec, k] = p.split('.');
      if (sec === 'g') return k === 'p' && !v.g.s ? W.adv : null;
      if (!v.g.s && sec !== 'p') return W.adv;
      if (sec === 'a' && v.g.p) return W.copy;
      const o = v[sec];
      if (sec === 's') return k !== 'd' && !o.d ? W.scope : null;
      if ((k === 't' || k === 'o') && !o.h) return W.outline;
      if ((k === 'z' || k === 'a') && !o.d) return W.dot;
      const m = /^([01])([a-z])$/.exec(k); if (!m || m[2] === 'b') return null;
      if (!o[m[1] + 'b']) return W.lines;
      if (m[2] === 's' && !o[m[1] + 'm']) return W.move;
      if (m[2] === 'e' && !o[m[1] + 'f']) return W.fire;
      if (m[2] === 'v' && !o[m[1] + 'g']) return W.linked;
      return null;
    }
    if (game === 'cs2') {
      if ((p === 'or' || p === 'oa') && !v.outlineMode) return W.outline;
      return CS_BY_STYLE.includes(p) && !CS_ROWS[v.style].includes(p) ? W.style : null;
    }
    if (game === 'overwatch' && p === 'dop' && !v.dsize) return W.dot0;
    if (game === 'desktop') {
      const cross = v.type === 0 || v.type === 3; const ring = v.type === 2 || v.type === 3;
      if (p === 'ring') return ring ? null : W.ring;
      if (p === 'len' || p === 'gap' || p === 'tstyle') return cross ? null : W.cross;
      if (p === 'thick') return cross || ring ? null : W.cross;
      if (p === 'dot') return v.type === 1 ? W.dotOnly : null;
      if ((p === 'dsize' || p === 'dround' || p === 'dop') && !v.dot && v.type !== 1) return W.dot;
      if ((p === 'othick' || p === 'oop' || p === 'or') && !v.ol) return W.outline;
    }
    return null;
  }
  /** The one reason that greys a whole Valorant section (ADS, sniper), or null. */
  const lock = (game, v, sec) => (game !== 'valorant' || sec === 'p' ? null : !v.g.s ? W.adv : sec === 'a' && v.g.p ? W.copy : null);
  /** The name the game shows for a setting (French when verified and asked for), or null when it is not in its menu. */
  function name(game, v, c, fr) {
    if (game === 'cs2' && c.p === 'splitSizeRatio' && v.style === 9) return fr ? 'Taille du quadrant' : 'Quadrant Size';
    return fr && c.igFr ? c.igFr : c.ig;
  }
  const trim = (n) => String(Math.round(n * 1000) / 1000);
  /** A stored number as the game shows it. */
  const shown = (c, n) => (c.unit === 'c' ? trim(n / 100) : trim(n));
  /** The value to enter in the game, as text: the game's own words for a choice, plain numbers otherwise. */
  function value(game, v, c, fr) {
    const x = get(v, c.p);
    if (c.kind === 'toggle') return x ? 'Activé' : 'Désactivé';
    if (c.kind === 'select') { const o = c.opts.find((q) => q[0] === x) || c.opts[0]; return fr && o[2] ? o[2] : o[1]; }
    if (c.kind === 'color') {
      if (c.mode === 'rgb') return c.keys.map((k, i) => 'RGB'[i] + ' ' + v[k]).join(' · ');
      const o = v[c.p[0]]; const custom = o.c === 8 || o.b === 1;
      return custom ? color(v, c).toUpperCase() : XH.V_COLOR_NAMES[o.c];
    }
    return shown(c, x) + (c.unit === '%' ? ' %' : c.unit === '°' ? '°' : '');
  }

  /* ---------------- what a game does not offer ---------------- */
  const FEATURES = [['shape', 'lines', 'Forme du viseur (croix, cercle, point…)'], ['thick', 'lines', 'Épaisseur des lignes'], ['len', 'lines', 'Longueur des lignes'],
    ['gap', 'lines', 'Écart au centre'], ['lop', 'lines', 'Opacité des lignes'], ['outer', 'lines', 'Deuxième jeu de lignes'], ['vlen', 'lines', 'Longueur verticale séparée'],
    ['tstyle', 'lines', 'Style en T (sans ligne du haut)'], ['dot', 'dot', 'Point central'], ['dsize', 'dot', 'Taille du point'], ['dop', 'dot', 'Opacité du point'],
    ['ol', 'outline', OUTLINE], ['othick', 'outline', 'Épaisseur du contour'], ['oop', 'outline', 'Opacité du contour'], ['ocol', 'outline', 'Couleur du contour'],
    ['move', 'fx', 'Erreur de déplacement'], ['fire', 'fx', 'Erreur de tir'], ['recoil', 'fx', 'Suivi du recul'], ['rgb', 'color', 'Couleur libre']];
  const HAS = {
    valorant: 'thick len gap lop outer vlen dot dsize dop ol othick oop move fire rgb',
    cs2: 'shape thick len gap lop tstyle dot ol oop ocol recoil rgb',
    overwatch: 'shape thick len gap lop dot dsize dop ol othick oop ocol fire',
    apex: 'rgb', r6: 'lop ol ocol', fortnite: 'fire recoil',
    desktop: 'shape thick len gap lop tstyle dot dsize dop ol othick oop ocol rgb',
  };
  const NONE = 'Ce jeu ne propose pas ce réglage.';
  const NA = {
    valorant: { ocol: 'Dans Valorant, le contour est toujours noir.' },
    cs2: { move: 'Dans CS2, c\'est le style choisi qui rend le viseur fixe ou dynamique.', fire: 'Dans CS2, c\'est le style choisi qui rend le viseur fixe ou dynamique.' },
    overwatch: { rgb: 'Overwatch propose une liste de couleurs, pas de couleur libre.' },
    apex: { '*': 'Apex Legends ne permet de changer que la couleur du réticule.' },
    r6: { rgb: 'Rainbow Six Siege propose une palette fixe, pas de couleur libre.', '*': 'Rainbow Six Siege ne permet pas de changer la forme ni la taille des viseurs.' },
    fortnite: { '*': 'Epic Games : « Les réticules personnalisés ne sont pas disponibles dans Fortnite. »' },
    desktop: { '*': 'Le viseur Bureau est un dessin fixe : il ne bouge pas quand tu tires ou te déplaces.' },
  };
  /** The usual crosshair settings this game does NOT have: [{ tab, label, why }]. */
  function missing(game) {
    const has = (HAS[game] || '').split(' '); const na = NA[game] || {};
    return FEATURES.filter((f) => !has.includes(f[0])).map((f) => ({ tab: f[1], label: f[2], why: na[f[0]] || na['*'] || NONE }));
  }
  // settings the game has but whose values Linkgeek could not verify: [tab, name in the game]
  const EXTRA = { overwatch: [['dot', 'Dot Type'], ['outline', 'Outline Color']], r6: [['outline', 'Reticle Outline'], ['outline', 'Reticle Outline Color']] };
  const EXTRA_WHY = 'Ce réglage existe dans le jeu, mais ses valeurs n\'ont pas pu être vérifiées : choisis-le directement dans le jeu.';
  const extra = (game) => (EXTRA[game] || []).map(([tab, ig]) => ({ tab, ig, why: EXTRA_WHY }));

  /* ---------------- where, and the sheet to copy ---------------- */
  // where to paste the code (French sentences), or the menu path of a game without code: [English, French or null]
  const WHERE = {
    valorant: 'Dans Valorant : Paramètres → Réticule → Général, puis « Importer un code de profil ». Colle le code et valide.',
    cs2: 'Dans CS2 : Paramètres → onglet « Viseur et lunettes » → « Partager ou importer ». Colle le code puis clique sur « Importer ».',
    desktop: 'Ce viseur ne se colle pas dans un jeu : Linkgeek l\'affiche lui-même au centre de ton écran, au-dessus des jeux en fenêtré et en plein écran fenêtré.',
  };
  const PATHS = {
    valorant: ['Settings › Crosshair', 'Paramètres › Réticule'], cs2: ['Settings › Crosshair', 'Paramètres › Viseur et lunettes'],
    overwatch: ['Options › Heroes › All Heroes › General › Reticle › Advanced', null], apex: ['Settings › Gameplay › Reticle › Customize', null],
    r6: ['Options › Interface Options › HUD Colors › Weapon Sight Colors', 'Options › Options d\'interface › Couleurs de l\'ATH › Couleurs des viseurs des armes'],
    fortnite: ['Settings › Game UI › Reticle & Damage Feedback', 'Paramètres › Interface de jeu › Réticule'],
  };
  const NOTES = {
    valorant: ['Les noms des réglages sont en anglais : leurs noms français dans le jeu n\'ont pas pu être vérifiés.'],
    cs2: ['Les valeurs sont en pixels, pour la hauteur d\'écran du code.'],
    overwatch: ['Blizzard ne publie pas les limites de ses curseurs : si le jeu refuse une valeur, prends la plus proche.', 'Les noms sont en anglais : leurs noms français dans le jeu n\'ont pas pu être vérifiés.', 'Le réglage se fait par héros, ou pour tous les héros à la fois.'],
    apex: ['Le jeu remplace les couleurs trop sombres par une couleur plus visible.'],
    r6: ['Les noms des couleurs viennent d\'un seul guide : la palette affichée dans le jeu fait foi.', 'Ubisoft ne publie pas les limites du curseur d\'opacité.'],
    fortnite: ['Les deux réglages du mode Ballistic ne concernent que la vue à la première personne.'],
  };
  const path = (game, fr) => { const p = PATHS[game]; return p ? (fr && p[1]) || p[0] : ''; };
  /** « Réglages à recopier dans le jeu »: every setting that counts, with the game's own name and the value to enter.
   *  Settings without effect (hidden by the game, or switched off above) are left out. */
  function sheet(game, v0, fr) {
    if (game === 'desktop') return null; // nothing to copy by hand: Linkgeek shows it
    const v = XH.clean(game, v0); if (!v) return null;
    const rows = (list) => {
      const seen = new Set(); const out = [];
      for (const c of list) {
        const key = c.p + c.kind; if (seen.has(key) || c.formOnly || c.sheet === false || !c.ig || why(game, v, c)) continue; seen.add(key);
        out.push({ p: c.p, grp: c.grp, label: c.label, name: name(game, v, c, fr), hint: c.hint || null, at: c.at || null, value: value(game, v, c, fr), text: c.kind === 'toggle' });
      }
      return out;
    };
    const sections = game === 'valorant'
      ? SECTIONS.map(([k, label, ig, igFr]) => ({ key: k, label, name: fr ? igFr : ig, rows: rows(VALORANT[k].filter((c) => k === 'p' || c.p !== 'g.s')) }))
      : [{ key: 'all', label: null, name: null, rows: rows(controls(game)) }];
    return { path: path(game, fr), sections, notes: NOTES[game] || [], extra: extra(game), code: XH.encode(game, v) };
  }

  return { TABS, SECTIONS, CS_STYLES, CS_ROWS, FEATURES, WHERE, controls, get, set, color, setColor, copyPrimary, reset, why, lock, name, shown, value, missing, extra, path, sheet };
});
