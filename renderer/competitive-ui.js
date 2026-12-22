/* Linkgeek — page « Compétitif » (outils pour les FPS) et profil compétitif.
 * Data: src/competitive.js through api.competitiveGet / api.competitiveSet. Everything stays on this PC.
 * The four tools (Labo souris, Crosshair, Optimisation PC, Échauffement) are added one by one; until a tool
 * exists its card shows « Bientôt » and only its summary.
 */
const COMP = { data: null, loading: false, error: false, focus: null, game: null, focusTimer: 0, tool: null };

const COMP_IC = {
  mouse: '<svg viewBox="0 0 24 24"><rect x="6.5" y="2.5" width="11" height="19" rx="5.5"/><path d="M12 6.5v4"/></svg>',
  crosshair: '<svg viewBox="0 0 24 24"><path d="M12 2.5v6M12 15.5v6M2.5 12h6M15.5 12h6"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>',
  pc: '<svg viewBox="0 0 24 24"><rect x="2.5" y="4" width="19" height="12.5" rx="2"/><path d="M8.5 20.5h7M12 16.5v4M7 11.5l3-3 2.5 2.5L17 7"/></svg>',
  warmup: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>',
  open: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
};

const COMP_TOOLS = [
  { id: 'mouse', name: 'Labo souris', tag: 'Souris et réflexes', size: 'w7', ready: true },
  { id: 'crosshair', name: 'Crosshair', tag: 'Éditeur de viseur', size: 'w5', ready: true },
  { id: 'pc', name: 'Optimisation PC', tag: 'Réglages Windows', size: 'w5', ready: true },
  { id: 'warmup', name: 'Échauffement', tag: 'Aim Trainer', size: 'w7', ready: true },
];
const COMP_DPI_PICKS = [400, 800, 1600, 3200];
const COMP_RES = ['1920x1080', '2560x1440', '1728x1080', '1440x1080', '1280x960', '1024x768'];

function loadCompetitive() {
  if (COMP.loading) return;
  COMP.loading = true;
  api.competitiveGet()
    .then((d) => { COMP.data = d; COMP.error = false; })
    .catch(() => { COMP.error = true; })
    .finally(() => { COMP.loading = false; if (state.view === 'competitive' || state.view === 'game' || state.view === 'stats') renderSoon(); });
}

/** What a card says: { num, unit, line } (the number is drawn big, the rest small). */
function compSummary(id, d) {
  const t = d.tools;
  if (id === 'mouse') {
    const rt = d.mouse.reaction.bestAvg;
    const hz = t.mouse.polling ? `<span translate="no">${t.mouse.polling} Hz${rt ? ` · ${rt} ms` : ''}</span>` : rt ? `<span translate="no">${rt} ms</span>` : 'Fréquence non mesurée';
    if (t.mouse.realDpi) return { num: t.mouse.realDpi, unit: 'DPI réel', line: hz };
    if (d.dpi) return { num: d.dpi, unit: 'DPI annoncé', line: 'Pas encore vérifié' };
    return { num: '—', unit: 'DPI', line: 'Indique ton DPI dans le profil ci-dessous' };
  }
  if (id === 'crosshair') {
    const n = t.crosshair.count;
    return { num: n, unit: n > 1 ? 'viseurs' : 'viseur', line: n ? 'Dans ta bibliothèque de viseurs' : 'Aucun viseur enregistré' };
  }
  if (id === 'pc') {
    const n = t.pc.issues;
    if (n === null) return { num: '—', unit: 'réglages', line: 'Check-up pas encore fait' };
    return { num: n, unit: n > 1 ? 'réglages à corriger' : 'réglage à corriger', line: n ? 'Ton PC peut être mieux réglé' : 'Tout est bien réglé' };
  }
  const pct = t.warmup.pct;
  const on = Math.round(pct / 10);
  return { num: pct, unit: '%', line: 'Échauffement du jour',
    bar: `<div class="cp-bar" role="img" aria-label="Échauffement du jour">${Array.from({ length: 10 }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}</div>` };
}

function compCards(d) {
  return COMP_TOOLS.map((t) => {
    const s = compSummary(t.id, d);
    return `<button class="panel cp-card ${t.size}${COMP.focus === t.id ? ' focus' : ''}" data-comp-tool="${t.id}">
      <span class="cp-side" aria-hidden="true">${COMP_IC[t.id]}</span>
      <span class="cp-body">
      <span class="cp-top">
        <span class="cp-ttl"><span class="cp-tag">${t.tag}</span><span class="cp-name">${t.name}</span></span>
        ${t.ready ? '' : '<span class="cp-soon">Bientôt</span>'}
      </span>
      <span class="cp-val"><span class="cp-num${s.num === '—' ? ' none' : ''}" translate="no">${s.num}</span><span class="cp-unit">${s.unit}</span></span>
      ${s.bar || ''}
      <span class="cp-line">${s.line}</span>
      </span>
    </button>`;
  }).join('');
}

/** The favourite crosshair of a game in the profile: its picture and name, or a way to pick one. */
function compFav(g) {
  const x = g.crosshair && COMP.data.crosshairs.find((c) => c.id === g.crosshair);
  if (!x || typeof xuPicture !== 'function') return `<button class="cp-favb none" data-comp-go="crosshair" data-comp-game="${g.key}">Choisir un viseur</button>`;
  return `<button class="cp-favb" data-comp-go="crosshair" data-comp-game="${g.key}" title="Ouvrir mes viseurs"><span class="xh-mini xh-bg wall">${xuPicture(x.game, x.v, 1, 30)}</span><b translate="no">${esc(x.name)}</b></button>`;
}
function compRow(g) {
  const hl = COMP.game === g.key ? ' hl' : '';
  const cover = g.cover
    ? `<span class="cp-cover" style="background-image:url('${esc(g.cover)}')"></span>`
    : `<span class="cp-cover" translate="no">${esc(g.short.slice(0, 1))}</span>`;
  return `<div class="cp-row${hl}" data-comp-row="${g.key}">
    <div class="cp-game">${cover}
      <div class="cp-gn"><b id="cp-g-${g.key}" translate="no">${esc(g.name)}</b>${g.gameId ? '<small class="in">Dans ta bibliothèque</small>' : '<small>Pas dans ta bibliothèque</small>'}</div>
    </div>
    <input class="ep-input cp-in" inputmode="decimal" autocomplete="off" spellcheck="false" maxlength="10" placeholder="—" data-comp-field="sens" data-comp-key="${g.key}" aria-labelledby="cp-h-sens cp-g-${g.key}" value="${g.sens === null ? '' : esc(String(g.sens))}">
    <input class="ep-input cp-in" autocomplete="off" spellcheck="false" maxlength="11" list="cp-res-list" placeholder="${esc(compNativeRes())}" data-comp-field="res" data-comp-key="${g.key}" aria-labelledby="cp-h-res cp-g-${g.key}" value="${esc(g.res || '')}">
    ${compFav(g)}
    ${g.gameId ? `<button class="cp-open" data-comp-open="${esc(g.gameId)}" title="Ouvrir la fiche du jeu" aria-label="Ouvrir la fiche du jeu">${COMP_IC.open}</button>` : '<span></span>'}
  </div>`;
}

/** The screen's real resolution, used as the example in the « Résolution » fields. */
function compNativeRes() {
  const r = window.devicePixelRatio || 1;
  return `${Math.round(screen.width * r)}x${Math.round(screen.height * r)}`;
}

function viewCompetitive() {
  const head = (extra = '') => `<div class="page-head"><div><h1>Compétitif</h1><div class="sub">Tes outils pour les FPS : souris, viseur, réglages du PC et échauffement.</div></div>${extra}</div>`;
  if (!COMP.data) {
    if (!COMP.error) loadCompetitive();
    return `<div class="page cp">${head()}${COMP.error
      ? '<div class="panel cp-state"><b>Impossible de charger ton profil compétitif.</b><button class="btn-glass sm" data-comp-retry>Réessayer</button></div>'
      : '<div class="cp-grid" aria-busy="true"><div class="panel cp-card w7 sk"></div><div class="panel cp-card w5 sk"></div><div class="panel cp-card w5 sk"></div><div class="panel cp-card w7 sk"></div></div>'}</div>`;
  }
  if (COMP.tool === 'mouse' && typeof viewMouseLab === 'function') return viewMouseLab();
  if (COMP.tool === 'crosshair' && typeof viewCrosshair === 'function') return viewCrosshair();
  if (COMP.tool === 'pc' && typeof viewPcOpt === 'function') return viewPcOpt();
  if (COMP.tool === 'warmup' && typeof viewWarmup === 'function') return viewWarmup();
  const d = COMP.data;
  const owned = d.games.filter((g) => g.gameId).length;
  const count = `<div class="cp-count"><b translate="no">${owned}</b><span>${owned > 1 ? 'jeux compétitifs dans ta bibliothèque' : 'jeu compétitif dans ta bibliothèque'}</span></div>`;
  return `<div class="page cp">
    ${head(count)}
    <div class="cp-grid" id="cp-cards">${compCards(d)}</div>
    <section class="panel cp-prof">
      <div class="cp-prof-head">
        <div><h2>Profil compétitif</h2><div class="sub">Rempli une fois, réutilisé par les quatre outils. Il reste sur ce PC.</div></div>
        <span class="cp-saved" id="cp-saved" role="status" aria-live="polite"></span>
      </div>
      <div class="cp-dpi">
        <label class="cp-dpi-f"><span class="cp-lbl">DPI de ta souris</span>
          <input class="ep-input cp-in" inputmode="numeric" autocomplete="off" maxlength="5" placeholder="800" data-comp-field="dpi" value="${d.dpi === null ? '' : d.dpi}"></label>
        <div class="cp-dpi-h">
          <p>C'est le réglage de ta souris, souvent 400, 800 ou 1600. Le Labo souris pourra vérifier la vraie valeur.</p>
          <div class="cp-picks">${COMP_DPI_PICKS.map((v) => `<button class="${d.dpi === v ? 'on' : ''}" data-comp-dpi="${v}" translate="no">${v}</button>`).join('')}</div>
        </div>
      </div>
      <div class="cp-rows">
        <div class="cp-row hd"><span>Jeu</span><span id="cp-h-sens">Sensibilité</span><span id="cp-h-res">Résolution</span><span>Viseur favori</span><span></span></div>
        ${d.games.map(compRow).join('')}
      </div>
      <datalist id="cp-res-list">${COMP_RES.map((r) => `<option value="${r}"></option>`).join('')}</datalist>
    </section>
  </div>`;
}

/** Shortcuts on the page of a competitive game (« S'échauffer », « Mon viseur »). */
function compGameActions(g) {
  const key = COMP.data && g ? COMP.data.byGame[g.id] : null;
  if (!key) return '';
  return `<button class="btn-glass cp-act" data-comp-go="warmup" data-comp-game="${key}">${COMP_IC.warmup}S'échauffer</button>
    <button class="btn-glass cp-act" data-comp-go="crosshair" data-comp-game="${key}">${COMP_IC.crosshair}Mon viseur</button>`;
}

function compSaved(text) {
  const el = document.getElementById('cp-saved');
  if (!el) return;
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(compSaved.t);
  compSaved.t = setTimeout(() => el.classList.remove('show'), 1600);
}

/** Saves one field of the profile, then refreshes the cards without redrawing the form (the caret stays). */
async function compSave(input, patch) {
  let res;
  try { res = await api.competitiveSet(patch); } catch { res = { error: 'Enregistrement impossible' }; }
  if (!res || res.error) {
    if (input) input.setAttribute('aria-invalid', 'true');
    toast((res && res.error) || 'Enregistrement impossible', true);
    return false;
  }
  COMP.data = res.state;
  if (input) { input.removeAttribute('aria-invalid'); input.classList.add('ok'); setTimeout(() => input.classList.remove('ok'), 1200); }
  const cards = document.getElementById('cp-cards');
  if (cards && state.view === 'competitive') {
    cards.innerHTML = compCards(COMP.data);
    document.querySelectorAll('[data-comp-dpi]').forEach((b) => b.classList.toggle('on', Number(b.dataset.compDpi) === COMP.data.dpi));
    RENDERED.html = ''; // the page changed outside render(): the next background refresh must redraw
  }
  compSaved('Enregistré');
  return true;
}

document.addEventListener('click', (e) => {
  const tool = e.target.closest('[data-comp-tool]');
  if (tool) {
    const t = COMP_TOOLS.find((x) => x.id === tool.dataset.compTool);
    if (t && t.ready) { COMP.tool = t.id; COMP.focus = null; if (t.id === 'crosshair' && typeof xuOpen === 'function') xuOpen(null); if (t.id === 'pc' && typeof pcoOpen === 'function') pcoOpen(); if (t.id === 'warmup' && typeof wuOpen === 'function') wuOpen(null); render(); } else if (t) toast(t.soon);
    return;
  }
  if (e.target.closest('[data-comp-back]')) { if (typeof mlStopTests === 'function') mlStopTests(); COMP.tool = null; render(); return; }
  const goTo = e.target.closest('[data-comp-go]');
  if (goTo) {
    if (typeof mlStopTests === 'function') mlStopTests();
    if (goTo.dataset.compGo === 'crosshair' && typeof xuOpen === 'function') {
      xuOpen(goTo.dataset.compGame || null); COMP.tool = 'crosshair'; COMP.focus = null;
      if (state.view === 'competitive') render(true); else go('competitive');
      return;
    }
    if (goTo.dataset.compGo === 'warmup' && typeof wuOpen === 'function') {
      wuOpen(goTo.dataset.compGame || null);
      if (state.view === 'competitive') render(true); else go('competitive');
      return;
    }
    COMP.tool = null; COMP.focus = goTo.dataset.compGo; COMP.game = goTo.dataset.compGame || null;
    clearTimeout(COMP.focusTimer);
    COMP.focusTimer = setTimeout(() => { COMP.focus = null; COMP.game = null; if (state.view === 'competitive') renderSoon(); }, 4000);
    go('competitive');
    return;
  }
  const open = e.target.closest('[data-comp-open]');
  if (open) { go('game', open.dataset.compOpen); return; }
  const pick = e.target.closest('[data-comp-dpi]');
  if (pick) {
    const input = document.querySelector('[data-comp-field="dpi"]');
    if (input) input.value = pick.dataset.compDpi;
    compSave(input, { dpi: pick.dataset.compDpi });
    return;
  }
  if (e.target.closest('[data-comp-retry]')) { COMP.error = false; loadCompetitive(); render(true); }
});

document.addEventListener('change', (e) => {
  const input = e.target.closest && e.target.closest('[data-comp-field]');
  if (!input) return;
  const field = input.dataset.compField;
  const value = input.value.trim();
  if (field === 'dpi') compSave(input, { dpi: value });
  else compSave(input, { game: { key: input.dataset.compKey, [field]: value } });
});

// the game pages need to know which games are competitive: load once at start, again when the library changes
loadCompetitive();
api.onLibraryChanged(() => loadCompetitive());

// the menu entry always opens the Compétitif home; leaving the page stops a running test
document.addEventListener('click', (e) => {
  const nav = e.target.closest('#nav [data-view], #profile, [data-back]');
  if (!nav) return;
  if (typeof mlStopTests === 'function') mlStopTests();
  COMP.tool = null;
}, true);
