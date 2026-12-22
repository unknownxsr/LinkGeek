/* Linkgeek — Compétitif → « Labo souris » : fréquence de la souris, DPI réel, calculateur de sensibilité,
 * temps de réaction (historique + classement entre amis) et fréquence réelle de l'écran.
 * Maths and game factors: src/sens.js (window.SENS). Data: src/competitive.js (api.competitiveMouse / Reaction / Board / Display).
 * The page is drawn from the ML state; a test changes ML then calls render(true). While the mouse is locked
 * (DPI test) nothing is redrawn: the lock is on <body>, and only the live counter is touched.
 */
const ML = {
  tab: 'polling',
  poll: { phase: 'idle', result: null, times: [], stop: null, timer: 0 },
  dpi: { phase: 'idle', runs: [], sum: 0, down: false, raw: null, result: null },
  calc: { from: null, sens: '' },
  react: { phase: 'idle', trials: [], last: null, t0: 0, timer: 0, result: null },
  screen: { phase: 'idle', fps: null, info: null },
  board: null, boardLoading: false,
};
const ML_TABS = [['polling', 'Fréquence'], ['dpi', 'DPI réel'], ['calc', 'Calculateur'], ['react', 'Réflexes'], ['screen', 'Écran']];
const ML_DPI_CM = 10;      // length of the slide on the ruler
const ML_DPI_RUNS = 3;
const ML_POLL_MS = 3200;
const ML_IC = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
  warn: '<svg viewBox="0 0 24 24"><path d="M12 3.5 2.5 20h19zM12 10v4.5M12 17.2v.3"/></svg>',
  ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
};

const mlFix = (v, d = 1) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d) : '—');
const mlKv = (label, value, cls = '') => `<div class="ml-kv ${cls}"><span>${label}</span><b translate="no">${value}</b></div>`;
const mlNote = (kind, html) => `<div class="ml-note ${kind}">${kind === 'ok' ? ML_IC.ok : ML_IC.warn}<div>${html}</div></div>`;
const mlBar = (pct) => `<div class="cp-bar ml-bar" role="img">${Array.from({ length: 10 }, (_, i) => `<i class="${i < Math.round(pct / 10) ? 'on' : ''}"></i>`).join('')}</div>`;
/** The DPI the calculator uses: the measured one when there is one, else the announced one. */
function mlDpi() { const d = COMP.data; return d ? (d.mouse.realDpi || d.dpi || null) : null; }

/* ---------- Fréquence de la souris ---------- */
function mlPollPane() {
  const p = ML.poll; const saved = COMP.data.mouse;
  let body;
  if (p.phase === 'run') {
    body = `<div class="ml-zone run"><b>Bouge la souris vite, en cercles</b><span>Mesure en cours…</span><div class="ml-progress"><i></i></div></div>`;
  } else if (p.phase === 'done' && p.result) {
    const r = p.result;
    const verdict = r.stability >= 90 ? mlNote('ok', 'Fréquence très stable.')
      : r.stability >= 70 ? mlNote('ok', 'Fréquence correcte, avec quelques creux.')
        : mlNote('warn', 'Fréquence instable. Essaie un autre port USB (directement sur le PC, pas sur un hub) et ferme les logiciels lourds.');
    body = `<div class="ml-result"><div class="ml-big"><span class="cp-num" translate="no">${r.nominal}</span><span class="cp-unit" translate="no">Hz</span></div>
      <div class="ml-kvs">${mlKv('Fréquence mesurée', `${r.hz} Hz`)}${mlKv('Stabilité', `${r.stability} %`)}</div>${mlBar(r.stability)}${verdict}
      <button class="btn-glass sm" data-ml-poll>Refaire la mesure</button></div>`;
  } else {
    body = `<button class="ml-zone" data-ml-poll><b>${p.phase === 'fail' ? 'Pas assez de mouvement' : 'Clique ici pour lancer la mesure'}</b>
      <span>${p.phase === 'fail' ? 'Recommence en bougeant la souris plus vite, sans t\'arrêter.' : 'Puis bouge la souris vite, en cercles, pendant 3 secondes.'}</span></button>
      ${saved.polling ? `<div class="ml-kvs">${mlKv('Dernière mesure', `${saved.polling} Hz`)}${mlKv('Stabilité', `${saved.stability} %`)}</div>` : ''}`;
  }
  return `<div class="ml-cols"><div class="ml-main">${body}</div>
    <aside class="ml-side"><h3>À quoi ça sert</h3><p>La fréquence, c'est le nombre de fois par seconde où ta souris envoie sa position au PC. Plus elle est haute et stable, plus ton viseur suit ta main.</p>
    <p>Les valeurs courantes sont 125, 500 et 1000 Hz. Elle se règle dans le logiciel de ta souris.</p><p class="ml-fine">Au-dessus de 1000 Hz, la mesure est moins précise.</p></aside></div>`;
}
function mlPollStart() {
  const p = ML.poll;
  if (p.phase === 'run') return;
  p.times = []; p.phase = 'run'; p.result = null;
  const ev = 'onpointerrawupdate' in window ? 'pointerrawupdate' : 'pointermove';
  const on = (e) => {
    if (ev === 'pointermove' && e.getCoalescedEvents) { const c = e.getCoalescedEvents(); if (c.length) { for (const x of c) p.times.push(x.timeStamp); return; } }
    p.times.push(e.timeStamp);
  };
  window.addEventListener(ev, on, { passive: true });
  p.stop = () => window.removeEventListener(ev, on);
  p.timer = setTimeout(() => mlPollFinish(p.times), ML_POLL_MS);
  render(true);
}
function mlPollFinish(times) {
  const p = ML.poll;
  clearTimeout(p.timer); if (p.stop) { p.stop(); p.stop = null; }
  const r = SENS.pollingStats(times);
  if (!r) p.phase = 'fail';
  else { p.result = r; p.phase = 'done'; mlSaveMouse({ polling: r }); }
  if (state.view === 'competitive') render(true);
}

/* ---------- DPI réel ---------- */
function mlDpiPane() {
  const t = ML.dpi; const d = COMP.data;
  const ruler = `<svg class="ml-ruler" viewBox="0 0 440 74" role="img" aria-label="Règle de 0 à 10 cm">
    <rect x="10" y="30" width="420" height="34" rx="6"/>${Array.from({ length: 21 }, (_, i) => `<path d="M${20 + i * 20} 30v${i % 2 ? 9 : 16}"/>`).join('')}
    ${[0, 5, 10].map((n) => `<text x="${20 + n * 40}" y="60" text-anchor="middle">${n}</text>`).join('')}
    <path class="arrow" d="M24 14h388M404 7l9 7-9 7"/></svg>`;
  let body;
  if (t.phase === 'run') {
    body = `<div class="ml-zone run lock">${ruler}<b>Maintiens le clic gauche, glisse de 0 à 10 cm, puis relâche</b>
      <span class="ml-pass"><span>Passage</span> <span translate="no"><span id="ml-dpi-run">${t.runs.length + 1}</span> / ${ML_DPI_RUNS}</span> <span>· Échap pour arrêter</span></span>
      <span class="ml-live"><span translate="no" id="ml-dpi-live">0</span> <span>points lus</span></span></div>`;
  } else if (t.phase === 'done' && t.result) {
    const gap = SENS.dpiGap(t.result, d.dpi);
    const verdict = gap === null ? mlNote('warn', 'Indique le DPI annoncé de ta souris dans le profil compétitif pour comparer.')
      : Math.abs(gap) <= 3 ? mlNote('ok', 'Ta souris fait bien le DPI annoncé.')
        : Math.abs(gap) <= 8 ? mlNote('ok', 'Léger écart avec le DPI annoncé : c\'est courant, et le calculateur utilise maintenant la valeur réelle.')
          : mlNote('warn', 'Gros écart avec le DPI annoncé. Refais le test en glissant bien droit le long de la règle ; si l\'écart reste, le calculateur utilise la valeur réelle.');
    body = `<div class="ml-result"><div class="ml-big"><span class="cp-num" translate="no">${t.result}</span><span class="cp-unit">DPI réel</span></div>
      <div class="ml-kvs">${mlKv('DPI annoncé', d.dpi || '—')}${mlKv('Écart', gap === null ? '—' : `${gap > 0 ? '+' : ''}${gap} %`)}${mlKv('Passages', t.runs.map((c) => SENS.realDpi(c, ML_DPI_CM)).join(' · '))}</div>
      ${verdict}<button class="btn-glass sm" data-ml-dpi>Refaire le test</button></div>`;
  } else {
    body = `${ruler}<ol class="ml-steps"><li>Pose une règle sur ton tapis et place la souris au repère 0.</li><li>Clique sur « Commencer » : le pointeur disparaît.</li>
      <li>Maintiens le clic gauche, glisse la souris bien droit jusqu'à 10 cm, puis relâche.</li><li>Recommence trois fois : Linkgeek garde la valeur du milieu.</li></ol>
      <button class="btn-play sm" data-ml-dpi>Commencer</button>
      ${d.mouse.realDpi ? `<div class="ml-kvs">${mlKv('Dernière mesure', `${d.mouse.realDpi} DPI`)}${mlKv('DPI annoncé', d.dpi || '—')}</div>` : ''}`;
  }
  const accel = t.raw === false
    ? mlNote('warn', 'Lecture brute indisponible : l\'accélération de Windows (« Améliorer la précision du pointeur ») fausse ce test. Désactive-la avant de mesurer. <button class="ml-link" data-comp-go="pc">Voir l\'Optimisation PC</button>')
    : mlNote('warn', 'L\'accélération de Windows (« Améliorer la précision du pointeur ») fausse la visée, et ce test aussi quand la lecture brute n\'est pas disponible. <button class="ml-link" data-comp-go="pc">Voir l\'Optimisation PC</button>');
  return `<div class="ml-cols"><div class="ml-main">${body}</div>
    <aside class="ml-side"><h3>À quoi ça sert</h3><p>Le DPI, c'est le nombre de points que ta souris envoie quand elle avance de 2,54 cm. Le chiffre écrit sur la boîte n'est pas toujours exact.</p>
    <p>Avec le DPI réel, les distances en cm du calculateur sont justes.</p>${accel}</aside></div>`;
}
async function mlDpiStart() {
  const t = ML.dpi;
  if (t.phase === 'run') return;
  let raw = true;
  try { await document.body.requestPointerLock({ unadjustedMovement: true }); }
  catch { raw = false; try { await document.body.requestPointerLock(); } catch { toast('Impossible de verrouiller la souris', true); return; } }
  t.raw = raw; t.runs = []; t.sum = 0; t.down = false; t.result = null; t.phase = 'run';
  render(true);
}
function mlDpiFinish(runs, raw) {
  const t = ML.dpi;
  const vals = runs.map((c) => SENS.realDpi(c, ML_DPI_CM)).filter(Boolean).sort((a, b) => a - b);
  t.runs = runs.slice(); if (raw !== undefined) t.raw = raw;
  if (document.pointerLockElement) document.exitPointerLock();
  if (!vals.length) { t.phase = 'idle'; } else { t.result = vals[Math.floor(vals.length / 2)]; t.phase = 'done'; mlSaveMouse({ realDpi: t.result }); }
  if (state.view === 'competitive') render(true);
}
document.addEventListener('pointerlockchange', () => {
  const t = ML.dpi;
  if (!document.pointerLockElement && t.phase === 'run') { t.phase = 'idle'; if (state.view === 'competitive') render(true); } // Échap
});
document.addEventListener('mousedown', (e) => { const t = ML.dpi; if (t.phase === 'run' && document.pointerLockElement && e.button === 0) { t.sum = 0; t.down = true; } });
document.addEventListener('mousemove', (e) => {
  const t = ML.dpi;
  if (t.phase !== 'run' || !t.down || !document.pointerLockElement) return;
  t.sum += e.movementX;
  const live = document.getElementById('ml-dpi-live'); if (live) live.textContent = Math.abs(Math.round(t.sum));
});
document.addEventListener('mouseup', (e) => {
  const t = ML.dpi;
  if (t.phase !== 'run' || !t.down || e.button !== 0) return;
  t.down = false;
  if (Math.abs(t.sum) < 150) return; // a click, not a slide
  t.runs.push(Math.abs(t.sum));
  if (t.runs.length >= ML_DPI_RUNS) return mlDpiFinish(t.runs);
  const run = document.getElementById('ml-dpi-run'); if (run) run.textContent = t.runs.length + 1;
  const live = document.getElementById('ml-dpi-live'); if (live) live.textContent = '0';
});

/* ---------- Calculateur ---------- */
function mlCalcRows() {
  const d = COMP.data; const dpi = mlDpi(); const c = ML.calc;
  const from = d.games.find((g) => g.key === c.from);
  const sens = Number(String(c.sens).replace(',', '.'));
  const valid = from && sens > 0 && sens <= 1000;
  return d.games.map((g) => {
    const unit = SENS.GAMES[g.key].unit;
    const conv = valid && g.key !== from.key ? SENS.convert(from.key, sens, g.key) : null;
    const shown = g.key === c.from ? (valid ? sens : null) : (conv ? conv.rounded : g.sens);
    const cm = shown ? SENS.cm360(g.key, shown, dpi) : null;
    const e = shown ? SENS.edpi(shown, dpi) : null;
    const same = conv && g.sens === conv.rounded;
    return `<div class="ml-crow${g.key === c.from ? ' src' : ''}">
      <b translate="no">${esc(g.short)}</b>
      <span class="ml-cval" translate="no">${shown ? `${shown}${unit ? ' ' + unit : ''}` : '—'}</span>
      <span translate="no">${e ? Math.round(e) : '—'}</span>
      <span translate="no">${cm ? mlFix(cm) + ' cm' : '—'}</span>
      ${g.key === c.from ? '<span class="ml-ctag">Jeu de départ</span>'
        : conv ? (same ? '<span class="ml-ctag ok">Dans ton profil</span>' : `<button class="btn-glass sm" data-ml-apply="${g.key}" data-ml-sens="${conv.rounded}">Appliquer</button>`)
          : `<span class="ml-ctag">${g.sens ? 'Ton réglage' : ''}</span>`}
    </div>`;
  }).join('');
}
function mlCalcPane() {
  const d = COMP.data; const c = ML.calc; const dpi = mlDpi();
  if (!c.from || !d.games.some((g) => g.key === c.from)) {
    const first = d.games.find((g) => g.sens) || d.games[0];
    c.from = first.key; c.sens = first.sens ? String(first.sens) : '';
  }
  if (!dpi) return `<div class="ml-empty"><b>Il manque le DPI de ta souris</b><p>Indique-le dans le profil compétitif, ou mesure-le dans l'onglet « DPI réel ».</p><button class="btn-glass sm" data-comp-back>Ouvrir le profil compétitif</button></div>`;
  return `<div class="ml-cols"><div class="ml-main">
      <div class="ml-cform">
        <label><span class="cp-lbl">Jeu de départ</span><select class="select" data-ml-from>${d.games.map((g) => `<option value="${g.key}"${g.key === c.from ? ' selected' : ''} translate="no">${esc(g.name)}</option>`).join('')}</select></label>
        <label><span class="cp-lbl">Sensibilité dans ce jeu</span><input class="ep-input cp-in" inputmode="decimal" autocomplete="off" maxlength="10" placeholder="—" data-ml-sens-in value="${esc(c.sens)}"></label>
        <div class="ml-cdpi"><span class="cp-lbl">${d.mouse.realDpi ? 'DPI réel' : 'DPI annoncé'}</span><b translate="no">${dpi}</b></div>
      </div>
      <div class="ml-ctable"><div class="ml-crow hd"><span>Jeu</span><span>Sensibilité</span><span>eDPI</span><span>Pour 360°</span><span></span></div><div id="ml-crows">${mlCalcRows()}</div></div>
    </div>
    <aside class="ml-side"><h3>Comment lire</h3><dl class="ml-dl"><dt>Pour 360°</dt><dd>La distance que ta souris parcourt pour un tour complet. Même distance = même visée, quel que soit le jeu.</dd>
    <dt translate="no">eDPI</dt><dd>Le DPI multiplié par la sensibilité. Il ne se compare qu'à l'intérieur d'un même jeu.</dd></dl>
    <p class="ml-fine">La sensibilité est arrondie à ce que le menu de chaque jeu accepte. Fortnite s'écrit en pourcentage. Rainbow Six Siege : valable avec le multiplicateur par défaut (0.02).</p></aside></div>`;
}

/* ---------- Réflexes ---------- */
function mlBoardHtml() {
  const b = ML.board;
  if (!b) return '<p class="ml-fine">Chargement…</p>';
  if (!b.online) return '<p class="ml-fine">Connecte-toi pour comparer ton temps avec celui de tes amis.</p>';
  if (!b.rows.length) return '<p class="ml-fine">Personne n\'a encore fait le test. Lance-toi !</p>';
  return `<ol class="ml-board">${b.rows.slice(0, 10).map((r, i) => `<li class="${r.me ? 'me' : ''}"><span class="ml-rank" translate="no">${i + 1}</span>
    ${r.me ? '<b>Toi</b>' : `<b translate="no">${esc(r.name || '')}</b>`}<span class="ml-ms" translate="no">${r.ms} ms</span></li>`).join('')}</ol>
    ${b.rows.length === 1 && b.rows[0].me ? '<p class="ml-fine">Aucun ami n\'a encore fait le test.</p>' : ''}`;
}
function mlReactPane() {
  const r = ML.react; const saved = COMP.data.mouse.reaction; const n = SENS.REACTION_TRIALS;
  const dots = `<div class="ml-dots">${Array.from({ length: n }, (_, i) => `<i class="${i < r.trials.length ? 'on' : ''}">${i < r.trials.length ? `<span translate="no">${r.trials[i]}</span>` : ''}</i>`).join('')}</div>`;
  let zone;
  if (r.phase === 'wait') zone = `<button class="ml-zone wait" data-ml-react><b>Attends le vert…</b></button>`;
  else if (r.phase === 'go') zone = `<button class="ml-zone go" data-ml-react><b>Clique !</b></button>`;
  else if (r.phase === 'early') zone = `<button class="ml-zone early" data-ml-react><b>Trop tôt !</b><span>Clique pour refaire cet essai.</span></button>`;
  else if (r.phase === 'slow') zone = `<button class="ml-zone early" data-ml-react><b>Trop lent</b><span>Clique pour refaire cet essai.</span></button>`;
  else if (r.phase === 'shown') zone = `<button class="ml-zone" data-ml-react><span class="ml-big"><span class="cp-num" translate="no">${r.last}</span><span class="cp-unit" translate="no">ms</span></span><span>Clique pour l'essai suivant.</span></button>`;
  else if (r.phase === 'done' && r.result) {
    zone = `<div class="ml-result"><div class="ml-big"><span class="cp-num" translate="no">${r.result.avg}</span><span class="cp-unit">ms en moyenne</span></div>
      <div class="ml-kvs">${mlKv('Meilleur essai', `${r.result.best} ms`)}${mlKv('Ton record (moyenne)', saved.bestAvg ? `${saved.bestAvg} ms` : '—')}</div>
      ${r.result.record ? mlNote('ok', 'Nouveau record personnel !') : ''}<button class="btn-play sm" data-ml-react>Rejouer</button></div>`;
  } else zone = `<button class="ml-zone" data-ml-react><b>Clique ici pour commencer</b><span>Cinq essais. Clique dès que la zone passe au vert.</span></button>`;
  const hist = saved.history.length
    ? (() => { const max = Math.max(...saved.history.map((h) => h.avg)); const min = Math.min(...saved.history.map((h) => h.avg));
      return `<div class="ml-hist" role="img" aria-label="Historique des moyennes">${saved.history.map((h) => `<i style="height:${Math.round(30 + 70 * (max === min ? .5 : (h.avg - min) / (max - min)))}%" title="${h.avg} ms" translate="no"></i>`).join('')}</div><p class="ml-fine ml-cap">Plus la barre est basse, plus tu as été rapide.</p>
      <div class="ml-kvs">${mlKv('Tests faits', saved.count)}${mlKv('Record', `${saved.bestAvg} ms`)}${mlKv('Meilleur essai', `${saved.best} ms`)}</div>`; })()
    : '<p class="ml-fine">Ton historique apparaîtra ici après ton premier test.</p>';
  return `<div class="ml-cols"><div class="ml-main">${zone}${r.phase !== 'done' ? dots : ''}
      <p class="ml-fine">Le résultat inclut le délai de ton écran et de ta souris. Autour de 200 à 250 ms, c'est un bon temps.</p></div>
    <aside class="ml-side"><h3>Ton historique</h3>${hist}<h3>Classement entre amis</h3><div id="ml-board">${mlBoardHtml()}</div></aside></div>`;
}
function mlLoadBoard(force) {
  if (ML.boardLoading) return;
  ML.boardLoading = true;
  api.competitiveBoard(!!force).then((b) => { ML.board = b; }).catch(() => { ML.board = { online: false, rows: [] }; })
    .finally(() => { ML.boardLoading = false; if (state.view === 'competitive' && COMP.tool === 'mouse' && ML.tab === 'react') renderSoon(); });
}
function mlReactArm() {
  const r = ML.react;
  clearTimeout(r.timer);
  r.phase = 'wait'; render(true);
  r.timer = setTimeout(() => {
    if (r.phase !== 'wait') return;
    r.phase = 'go'; render(true);
    // the clock starts when the green frame is really on screen
    requestAnimationFrame(() => requestAnimationFrame(() => { r.t0 = performance.now(); }));
    r.t0 = performance.now() + 16;
  }, 1500 + Math.random() * 2500);
}
function mlReactClick(e) {
  const r = ML.react;
  if (r.phase === 'wait') { clearTimeout(r.timer); r.phase = 'early'; return render(true); }
  if (r.phase === 'go') {
    const ms = Math.round((e && e.timeStamp ? e.timeStamp : performance.now()) - r.t0);
    if (ms < SENS.REACTION_MIN) { r.phase = 'early'; return render(true); }
    if (ms > SENS.REACTION_MAX) { r.phase = 'slow'; return render(true); }
    r.trials.push(ms); r.last = ms;
    if (r.trials.length >= SENS.REACTION_TRIALS) return mlReactFinish(r.trials);
    r.phase = 'shown'; return render(true);
  }
  if (r.phase === 'idle' || r.phase === 'done') { r.trials = []; r.result = null; }
  mlReactArm();
}
async function mlReactFinish(trials) {
  const r = ML.react;
  clearTimeout(r.timer);
  r.trials = trials.slice();
  let res;
  try { res = await api.competitiveReaction(trials); } catch { res = { error: 'Enregistrement impossible' }; }
  if (!res || res.error) { toast((res && res.error) || 'Enregistrement impossible', true); r.phase = 'idle'; r.trials = []; }
  else { COMP.data = res.state; r.result = res.result; r.phase = 'done'; mlLoadBoard(true); }
  if (state.view === 'competitive') render(true);
}

/* ---------- Écran ---------- */
function mlScreenPane() {
  const s = ML.screen; const saved = COMP.data.mouse;
  let body;
  if (s.phase === 'run') body = `<div class="ml-zone run"><b>Mesure en cours…</b><span>Ne touche à rien pendant 2 secondes.</span><div class="ml-progress short"><i></i></div></div>`;
  else if (s.phase === 'done' && s.fps) {
    const cur = s.info && s.info.current; const max = s.info && s.info.max;
    const low = max && Math.max(cur || 0, s.fps) < max - 3;
    const slow = !low && cur && s.fps < cur - 5;
    const verdict = low ? mlNote('warn', 'Ton écran n\'est pas réglé à sa fréquence maximale : tu perds des images. <button class="ml-link" data-comp-go="pc">Voir l\'Optimisation PC</button>')
      : slow ? mlNote('warn', 'Linkgeek affiche moins d\'images que le réglage de l\'écran : PC chargé ou mode économie d\'énergie. <button class="ml-link" data-comp-go="pc">Voir l\'Optimisation PC</button>')
        : mlNote('ok', max ? 'Ton écran tourne à sa fréquence maximale.' : 'Ton écran affiche bien la fréquence réglée dans Windows.');
    body = `<div class="ml-result"><div class="ml-big"><span class="cp-num" translate="no">${s.fps}</span><span class="cp-unit">images par seconde</span></div>
      <div class="ml-kvs">${mlKv('Réglage Windows de cet écran', cur ? `${cur} Hz` : '—')}${mlKv('Maximum annoncé par la carte graphique', max ? `${max} Hz` : '—')}</div>
      ${verdict}<button class="btn-glass sm" data-ml-screen>Refaire la mesure</button></div>`;
  } else {
    body = `<button class="ml-zone" data-ml-screen><b>Clique ici pour mesurer</b><span>Linkgeek compte les images affichées pendant 2 secondes, sur l'écran où se trouve cette fenêtre.</span></button>
      ${saved.screenHz ? `<div class="ml-kvs">${mlKv('Dernière mesure (images par seconde)', saved.screenHz)}</div>` : ''}`;
  }
  return `<div class="ml-cols"><div class="ml-main">${body}</div>
    <aside class="ml-side"><h3>À quoi ça sert</h3><p>Un écran 144 Hz réglé sur 60 Hz n'affiche que 60 images par seconde : c'est une erreur très courante après un branchement ou une mise à jour.</p>
    <p>Ce test mesure ce que ton écran affiche vraiment, et le compare à ce qu'il peut faire.</p></aside></div>`;
}
function mlScreenStart() {
  const s = ML.screen;
  if (s.phase === 'run') return;
  s.phase = 'run'; s.fps = null; render(true);
  const times = []; const t0 = performance.now();
  const info = api.competitiveDisplay().catch(() => null);
  const tick = (now) => { times.push(now); if (now - t0 < 2000) requestAnimationFrame(tick); else info.then((i) => mlScreenFinish(times, i)); };
  requestAnimationFrame(tick);
}
function mlScreenFinish(times, info) {
  const s = ML.screen;
  s.fps = SENS.frameRate(times); s.info = info || null; s.phase = s.fps ? 'done' : 'idle';
  if (s.fps) mlSaveMouse({ screenHz: s.fps });
  if (state.view === 'competitive') render(true);
}

/* ---------- page ---------- */
function mlSaveMouse(patch) {
  api.competitiveMouse(patch).then((res) => { if (res && res.state) COMP.data = res.state; }).catch(() => {});
}
function viewMouseLab() {
  const pane = ML.tab === 'dpi' ? mlDpiPane() : ML.tab === 'calc' ? mlCalcPane() : ML.tab === 'react' ? mlReactPane() : ML.tab === 'screen' ? mlScreenPane() : mlPollPane();
  return `<div class="page cp ml">
    <div class="page-head"><div><button class="ml-back" data-comp-back>${ML_IC.back}Compétitif</button><h1>Labo souris</h1><div class="sub">Vérifie ta souris, ton écran et tes réflexes, puis accorde ta sensibilité entre tes jeux.</div></div></div>
    <div class="segmented ml-tabs" role="tablist">${ML_TABS.map(([k, l]) => `<button role="tab" aria-selected="${ML.tab === k}" class="${ML.tab === k ? 'active' : ''}" data-ml-tab="${k}">${l}</button>`).join('')}</div>
    <section class="panel ml-pane" data-ml-pane="${ML.tab}">${pane}</section>
  </div>`;
}
/** Leaves a running test cleanly (tab change, page change). */
function mlStopTests() {
  const p = ML.poll; if (p.phase === 'run') { clearTimeout(p.timer); if (p.stop) p.stop(); p.stop = null; p.phase = 'idle'; }
  const r = ML.react; if (['wait', 'go', 'early', 'slow', 'shown'].includes(r.phase)) { clearTimeout(r.timer); r.phase = 'idle'; r.trials = []; }
  if (ML.dpi.phase === 'run') { ML.dpi.phase = 'idle'; if (document.pointerLockElement) document.exitPointerLock(); }
}

document.addEventListener('click', (e) => {
  const tab = e.target.closest('[data-ml-tab]');
  if (tab) { mlStopTests(); ML.tab = tab.dataset.mlTab; if (ML.tab === 'react') mlLoadBoard(); return render(true); }
  if (e.target.closest('[data-ml-poll]')) return mlPollStart();
  if (e.target.closest('[data-ml-dpi]')) return mlDpiStart();
  if (e.target.closest('[data-ml-screen]')) return mlScreenStart();
  const apply = e.target.closest('[data-ml-apply]');
  if (apply) {
    api.competitiveSet({ game: { key: apply.dataset.mlApply, sens: apply.dataset.mlSens } }).then((res) => {
      if (!res || res.error) return toast((res && res.error) || 'Enregistrement impossible', true);
      COMP.data = res.state; toast('Sensibilité enregistrée dans ton profil'); render(true);
    });
  }
});
// the reaction zone answers on press, not on release: a click would add the time the button stays down
document.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !e.target.closest || !e.target.closest('[data-ml-react]')) return;
  mlReactClick(e);
});
document.addEventListener('keydown', (e) => { // keyboard: Entrée / Espace on the zone
  if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-ml-react]')) { e.preventDefault(); mlReactClick(e); }
});
document.addEventListener('input', (e) => {
  if (!e.target.matches || !e.target.matches('[data-ml-sens-in]')) return;
  ML.calc.sens = e.target.value;
  const rows = document.getElementById('ml-crows'); if (rows) { rows.innerHTML = mlCalcRows(); RENDERED.html = ''; }
});
document.addEventListener('change', (e) => {
  if (!e.target.matches || !e.target.matches('[data-ml-from]')) return;
  const g = COMP.data.games.find((x) => x.key === e.target.value);
  ML.calc.from = g.key; ML.calc.sens = g.sens ? String(g.sens) : '';
  render(true);
});
