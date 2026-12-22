/* Linkgeek — Compétitif → « Échauffement » (Aim Trainer).
 * The page (daily gauge, aim rank, the three exercises, friends ranking) and the fullscreen 3D trainer.
 * Rules, scores, gauge and ranks: src/aim.js (window.AIM). Data: src/competitive.js through api.competitiveAim.
 * 3D: Three.js, a local file (renderer/vendor/three), loaded only when an exercise starts.
 * The trainer is its own fullscreen screen inside Linkgeek: nothing is ever drawn over a game.
 */
const WU = { game: null, ex: 'cibles', boards: {}, three: null, run: null };

const WU_EX = {
  cibles: { what: 'Vitesse et précision', desc: 'Trois cibles sur le mur. Touches-en le plus possible, sans tirer à côté.', how: 'Clique sur les cibles. Chaque tir raté fait baisser ton score.' },
  suivi: { what: 'Suivi de cible', desc: 'Une cible qui bouge sans arrêt. Garde ton viseur dessus, sans cliquer.', how: 'Pas besoin de cliquer : garde simplement ton viseur sur la cible.' },
  stop: { what: 'Réaction', desc: 'La cible glisse puis s\'arrête net. Tire dès qu\'elle s\'arrête, pas avant.', how: 'Attends que la cible s\'arrête et change de couleur, puis tire le plus vite possible.' },
};
const WU_IC = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/></svg>',
  done: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
};

/* ---------------- the page ---------------- */
function wuGame() {
  const d = COMP.data;
  return d.games.find((g) => g.key === WU.game) || d.games.find((g) => g.gameId) || d.games[0];
}
/** What the trainer copies from the profile for this game: sensitivity, field of view, favourite crosshair. */
function wuSetup(g) {
  const d = COMP.data;
  const s = AIM.degPerCount(window.SENS, g.key, g.sens);
  const cm = s.fromProfile && d.dpi ? window.SENS.cm360(g.key, g.sens, d.dpi) : null;
  const x = g.crosshair ? d.crosshairs.find((c) => c.id === g.crosshair) : null;
  return { deg: s.deg, fromProfile: s.fromProfile, cm, fov: AIM.FOV[g.key] || 103, vfov: AIM.vfov(g.key), xh: x || null };
}
function wuOpen(game) {
  if (game) WU.game = game;
  COMP.tool = 'warmup'; COMP.focus = null;
  wuLoadBoard(WU.ex, false);
}
function wuLoadBoard(ex, force) {
  api.competitiveAim('board', { ex, force: !!force })
    .then((b) => { WU.boards[ex] = b && Array.isArray(b.rows) ? b : { online: false, rows: [] }; })
    .catch(() => { WU.boards[ex] = { online: false, rows: [] }; })
    .finally(() => { const el = document.getElementById('wu-board'); if (el && WU.ex === ex) el.innerHTML = wuBoardHtml(); });
}
function wuBoardHtml() {
  const b = WU.boards[WU.ex];
  if (!b) return '<p class="ml-fine">Chargement…</p>';
  if (!b.rows.length) return `<p class="ml-fine">${b.online ? 'Personne n\'a encore de score sur cet exercice. Lance-toi !' : 'Connecte-toi pour comparer ton score avec celui de tes amis.'}</p>`;
  return `<ol class="ml-board">${b.rows.slice(0, 10).map((r, i) => `<li class="${r.me ? 'me' : ''}"><span class="ml-rank" translate="no">${i + 1}</span>
    ${r.me ? '<b>Toi</b>' : `<b translate="no">${esc(r.name || '')}</b>`}<span class="ml-ms" translate="no">${r.score}</span></li>`).join('')}</ol>
    ${!b.online ? '<p class="ml-fine">Connecte-toi pour comparer ton score avec celui de tes amis.</p>' : b.rows.length === 1 && b.rows[0].me ? '<p class="ml-fine">Aucun ami n\'a encore de score sur cet exercice.</p>' : ''}`;
}
function wuBar(pct) {
  const on = Math.round(pct / 10);
  return `<div class="cp-bar wu-bar${pct >= 100 ? ' full' : ''}" role="img" aria-label="Échauffement du jour">${Array.from({ length: 10 }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}</div>`;
}
function wuRankHtml(rank) {
  const span = rank.next === null ? 1 : (rank.rating - rank.min) / (rank.next - rank.min);
  return `<div class="wu-rk">${AIM.insignia(rank.index, 64)}
    <div class="wu-rk-t"><span class="cp-lbl">Rang de visée</span><b>${rank.name}</b>
      <div class="wu-prog"><i style="width:${Math.round(Math.max(0, Math.min(1, span)) * 100)}%"></i></div>
      ${rank.next === null ? '<small>Rang le plus haut atteint</small>' : `<small><span>Niveau de visée</span> <span translate="no">${rank.rating} / ${rank.next}</span></small>`}
    </div></div>`;
}
function wuSetupHtml(g, set) {
  const sens = set.fromProfile
    ? `<span class="wu-chip"><span>Sensibilité</span> <b translate="no">${esc(String(g.sens))}</b></span>${set.cm ? `<span class="wu-chip"><span>Tour complet</span> <b translate="no">${set.cm.toFixed(1)} cm</b></span>` : ''}`
    : '<span class="wu-chip warn"><span>Sensibilité moyenne</span></span>';
  return `<div class="wu-chips">${sens}<span class="wu-chip"><span>Champ de vision</span> <b translate="no">${Math.round(set.fov)}°</b></span>
    <span class="wu-chip">${set.xh && typeof xuPicture === 'function' ? `<span class="xh-mini xh-bg wall">${xuPicture(set.xh.game, set.xh.v, 1, 30)}</span><b translate="no">${esc(set.xh.name)}</b>` : '<span>Viseur par défaut</span>'}</span></div>
    ${set.fromProfile ? '' : `<p class="ml-fine">Indique ta sensibilité pour ce jeu dans le profil compétitif : l'échauffement aura alors exactement la même visée que le jeu.</p>`}`;
}

function viewWarmup() {
  const d = COMP.data; const w = d.warmup; const g = wuGame(); const set = wuSetup(g);
  const ready = w.pct >= 100;
  const launch = g.gameId
    ? `<button class="${ready ? 'btn-play' : 'btn-glass'} sm" data-wu-launch="${esc(g.gameId)}"><span>Lancer</span> <span translate="no">${esc(g.short)}</span></button>`
    : '<span class="ml-fine">Ce jeu n\'est pas dans ta bibliothèque.</span>';
  const cards = AIM.EX_IDS.map((ex) => {
    const E = AIM.EXERCISES[ex]; const b = w.best[ex]; const done = w.doneToday.includes(ex);
    return `<section class="panel wu-ex${done ? ' done' : ''}" data-wu-ex="${ex}">
      <div class="wu-ex-h"><span class="cp-tag">${WU_EX[ex].what}</span><h2>${E.name}</h2>
        ${done ? `<span class="wu-tick">${WU_IC.done}<span>Fait aujourd'hui</span></span>` : ''}</div>
      <p>${WU_EX[ex].desc}</p>
      <div class="wu-ex-f">
        <div class="wu-best"><span class="cp-lbl">Meilleur score</span><b translate="no" class="${b ? '' : 'none'}">${b ? b.score : '—'}</b></div>
        <div class="wu-best"><span class="cp-lbl">Durée</span><b translate="no">${E.dur} s</b></div>
        <button class="btn-play sm" data-wu-play="${ex}">${WU_IC.play}<span>Jouer</span></button>
      </div>
    </section>`;
  }).join('');
  return `<div class="page cp ml wu">
    <div class="page-head"><div><button class="ml-back" data-comp-back>${ML_IC.back}Compétitif</button><h1>Échauffement</h1><div class="sub">Quelques minutes de visée avant de lancer ta partie, avec ta sensibilité et ton viseur.</div></div></div>
    <div class="wu-top">
      <section class="panel wu-day${ready ? ' ready' : ''}">
        <span class="cp-lbl">Échauffement du jour</span>
        <div class="wu-pct"><b translate="no">${w.pct}</b><span translate="no">%</span></div>
        ${wuBar(w.pct)}
        <p>${ready ? 'Tu es échauffé. Bonne partie !' : w.runsToday ? 'Continue : fais les trois exercices pour être prêt.' : 'Fais les trois exercices pour être prêt à jouer.'}</p>
        <div class="wu-day-f">${launch}</div>
      </section>
      <section class="panel wu-rank">${wuRankHtml(w.rank)}
        <p class="ml-fine">Ton rang vient de ton meilleur score dans chacun des trois exercices.</p></section>
    </div>
    <section class="panel wu-set">
      <div class="wu-set-h"><span class="cp-lbl">Je m'échauffe pour</span>
        <div class="segmented wu-games">${d.games.map((x) => `<button class="${x.key === g.key ? 'active' : ''}" data-wu-game="${x.key}" translate="no">${esc(x.short)}</button>`).join('')}</div></div>
      ${wuSetupHtml(g, set)}
    </section>
    <div class="wu-grid">
      <div class="wu-exs">${cards}</div>
      <aside class="panel wu-side"><h3>Classement entre amis</h3>
        <div class="segmented wu-tabs">${AIM.EX_IDS.map((ex) => `<button class="${WU.ex === ex ? 'active' : ''}" data-wu-tab="${ex}">${AIM.EXERCISES[ex].name}</button>`).join('')}</div>
        <div id="wu-board">${wuBoardHtml()}</div></aside>
    </div>
  </div>`;
}

/** The progress curve shown in Statistiques → Visée. */
function wuStatsPane() {
  if (!COMP.data) { if (!COMP.error) loadCompetitive(); return '<div class="panel"><h2>Progression de ta visée</h2><p class="ml-fine">Chargement…</p></div>'; }
  const w = COMP.data.warmup;
  const charts = AIM.EX_IDS.map((ex) => {
    const pts = w.history.filter((h) => h.ex === ex).slice(-40); const b = w.best[ex];
    let body = '<p class="ml-fine">Pas encore de partie sur cet exercice.</p>';
    if (pts.length) {
      const W = 300; const H = 96; const max = Math.max(...pts.map((p) => p.score), 1);
      const xy = pts.map((p, i) => [pts.length === 1 ? W / 2 : 6 + (i / (pts.length - 1)) * (W - 12), H - 8 - (p.score / max) * (H - 18)]);
      body = `<svg class="wu-curve" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Progression">
        <path d="M0 ${H - 8}H${W}" class="base"/>
        ${xy.length > 1 ? `<path d="M${xy.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}" class="line"/>` : ''}
        ${xy.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i === xy.length - 1 ? 3.4 : 2}" class="${i === xy.length - 1 ? 'last' : ''}"/>`).join('')}</svg>
        <div class="wu-curve-f"><span><span>Dernier</span> <b translate="no">${pts[pts.length - 1].score}</b></span><span><span>Meilleur</span> <b translate="no">${b ? b.score : max}</b></span><span><span>Essais</span> <b translate="no">${w.history.filter((h) => h.ex === ex).length}</b></span></div>`;
    }
    return `<div class="panel span-4 wu-stat"><h2>${AIM.EXERCISES[ex].name}</h2>${body}</div>`;
  }).join('');
  return `<div class="stats-grid">
      <div class="panel span-12 wu-stat-top">${wuRankHtml(w.rank)}
        <div class="wu-stat-n"><b translate="no">${w.total}</b><span>${w.total > 1 ? 'exercices de visée faits' : 'exercice de visée fait'}</span></div>
        <button class="btn-glass sm" data-comp-go="warmup">Ouvrir l'échauffement</button></div>
      ${charts}</div>`;
}

/* ---------------- the fullscreen trainer ---------------- */
const WU_DEFAULT_XH = '<svg viewBox="0 0 24 24" style="width:24px;height:24px;max-width:none;stroke:none"><path d="M11 3h2v6h-2zM11 15h2v6h-2zM3 11h6v2H3zM15 11h6v2h-6z" fill="#3dff8a"/></svg>';
const wuRand = (a, b) => a + Math.random() * (b - a);
const WU_ZONE = { z: -12, x: 5.4, y0: 0.9, y1: 4.3, eye: 1.6 };

function wuCssColor(name, fallback) {
  const v = getComputedStyle(document.body).getPropertyValue(name).trim();
  return /^#[0-9a-f]{3,8}$/i.test(v) || /^rgb/i.test(v) ? v : fallback;
}

/** Builds the overlay and waits for the first click. */
async function wuPlay(ex) {
  if (WU.run || !AIM.EXERCISES[ex] || !COMP.data) return;
  WU.run = { ex, state: 'loading' }; // taken at once: a second click does nothing
  let THREE = WU.three;
  if (!THREE) {
    try { THREE = WU.three = await import('./vendor/three/three.module.js'); }
    catch { WU.run = null; toast('Impossible de charger l\'affichage 3D', true); return; }
  }
  const g = wuGame(); const set = wuSetup(g); const E = AIM.EXERCISES[ex];
  const el = document.createElement('div');
  el.className = 'aim-fs cp'; el.id = 'aim-fs'; el.tabIndex = -1;
  el.innerHTML = `<canvas class="aim-cv"></canvas>
    <div class="aim-xh" id="aim-xh" aria-hidden="true">${set.xh && typeof xuPicture === 'function' ? xuPicture(set.xh.game, set.xh.v, 1, 220) : WU_DEFAULT_XH}</div>
    <div class="aim-hud" id="aim-hud">
      <div class="aim-h"><span class="aim-k">Score</span><b id="aim-score" translate="no">0</b></div>
      <div class="aim-h c"><span class="aim-k">Temps</span><b id="aim-time" translate="no">${E.dur}</b></div>
      <div class="aim-h r"><span class="aim-k">Précision</span><b id="aim-acc" translate="no">—</b></div>
    </div>
    <div class="aim-fps"><b id="aim-fps" translate="no">0</b><span translate="no">FPS</span></div>
    <div class="aim-flash" id="aim-flash" role="status"></div>
    <div class="aim-msg" id="aim-msg"></div>`;
  document.body.appendChild(el);
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: el.querySelector('canvas'), antialias: true, powerPreference: 'high-performance' }); }
  catch { el.remove(); WU.run = null; toast('Impossible de démarrer l\'affichage 3D sur ce PC', true); return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const colors = { accent: wuCssColor('--accent', '#0a84ff'), good: wuCssColor('--good', '#30d158'), live: wuCssColor('--manual', '#ffb020') };
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0c11);
  scene.fog = new THREE.Fog(0x0a0c11, 16, 44);
  const camera = new THREE.PerspectiveCamera(set.vfov, 16 / 9, 0.1, 80);
  camera.rotation.order = 'YXZ'; camera.position.set(0, WU_ZONE.eye, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x20242e, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(3, 8, 6); scene.add(sun);
  // the room: a floor and three walls with a faint grid drawn here (no image file)
  const grid = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#12151c'; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = 'rgba(255,255,255,.085)'; x.lineWidth = 2; x.strokeRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    return t;
  })();
  const wallMat = (rx, ry) => { const t = grid.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return new THREE.MeshBasicMaterial({ map: t }); };
  const disposables = [grid];
  const plane = (w, h, rx, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat(rx, ry)); disposables.push(m.geometry, m.material, m.material.map); scene.add(m); return m; };
  const floor = plane(40, 40, 20, 20); floor.rotation.x = -Math.PI / 2;
  const back = plane(40, 14, 20, 7); back.position.set(0, 7, WU_ZONE.z - 1.2);
  const left = plane(40, 14, 20, 7); left.position.set(-14, 7, -6); left.rotation.y = Math.PI / 2;
  const right = plane(40, 14, 20, 7); right.position.set(14, 7, -6); right.rotation.y = -Math.PI / 2;
  const ballGeo = new THREE.SphereGeometry(1, 32, 20); disposables.push(ballGeo);
  const mkBall = (r) => {
    const mat = new THREE.MeshStandardMaterial({ color: colors.accent, roughness: 0.45, metalness: 0, emissive: colors.accent, emissiveIntensity: 0.35 });
    const m = new THREE.Mesh(ballGeo, mat); m.scale.setScalar(r); m.userData.r = r; disposables.push(mat); scene.add(m); return m;
  };
  const paint = (m, c) => { m.material.color.set(c); m.material.emissive.set(c); };

  const run = WU.run = {
    ex, el, renderer, scene, camera, THREE, set, game: g, state: 'ready', yaw: 0, pitch: 0, rawInput: true,
    t0: 0, elapsed: 0, last: 0, frames: 0, fpsAt: 0, abortAt: 0, result: null, balls: [], disposables,
    s: { hits: 0, shots: 0, gaps: [], lastHit: 0, on: 0, total: 0, times: [], shown: 0 },
  };

  /* --- exercises --- */
  const place = (m, others) => {
    for (let k = 0; k < 30; k++) {
      const x = wuRand(-WU_ZONE.x, WU_ZONE.x); const y = wuRand(WU_ZONE.y0, WU_ZONE.y1);
      if (others.every((o) => Math.hypot(o.position.x - x, o.position.y - y) > 1.7) && Math.hypot(m.position.x - x, m.position.y - y) > 1.2) { m.position.set(x, y, WU_ZONE.z); return; }
    }
    m.position.set(wuRand(-WU_ZONE.x, WU_ZONE.x), wuRand(WU_ZONE.y0, WU_ZONE.y1), WU_ZONE.z);
  };
  const aimed = (m) => { // is the centre of the screen on this ball?
    const cp = Math.cos(run.pitch);
    const dx = -Math.sin(run.yaw) * cp; const dy = Math.sin(run.pitch); const dz = -Math.cos(run.yaw) * cp;
    const tx = m.position.x; const ty = m.position.y - WU_ZONE.eye; const tz = m.position.z;
    const along = tx * dx + ty * dy + tz * dz;
    return along > 0 && tx * tx + ty * ty + tz * tz - along * along <= m.userData.r * m.userData.r;
  };
  const flash = (text, cls) => { const f = el.querySelector('#aim-flash'); f.textContent = text; f.className = `aim-flash on ${cls || ''}`; clearTimeout(run.flashT); run.flashT = setTimeout(() => { f.className = 'aim-flash'; }, 520); };
  const setup = {
    cibles() { for (let i = 0; i < 3; i++) { const b = mkBall(0.42); b.position.set(99, 99, 0); run.balls.push(b); } run.balls.forEach((b, i) => place(b, run.balls.slice(0, i))); },
    suivi() { const b = mkBall(0.5); b.position.set(0, 2.4, WU_ZONE.z); b.userData.v = [3, 0.6]; b.userData.goal = [3, 0.6]; b.userData.turn = 0; run.balls.push(b); },
    stop() { const b = mkBall(0.46); run.balls.push(b); next.stop(b, 0); },
  };
  const next = {
    stop(b, now) {
      b.position.set(wuRand(-WU_ZONE.x + 1, WU_ZONE.x - 1), wuRand(WU_ZONE.y0 + 0.4, WU_ZONE.y1 - 0.4), WU_ZONE.z);
      const a = wuRand(-0.5, 0.5) + (Math.random() < 0.5 ? 0 : Math.PI); const sp = wuRand(3, 5);
      b.userData.v = [Math.cos(a) * sp, Math.sin(a) * sp]; b.userData.phase = 'move'; b.userData.until = now + wuRand(550, 1300); paint(b, colors.accent);
    },
  };
  const bounce = (b, dt) => {
    const v = b.userData.v; b.position.x += v[0] * dt; b.position.y += v[1] * dt;
    if (b.position.x > WU_ZONE.x) { b.position.x = WU_ZONE.x; v[0] = -Math.abs(v[0]); if (b.userData.goal) b.userData.goal[0] = -Math.abs(b.userData.goal[0]); }
    if (b.position.x < -WU_ZONE.x) { b.position.x = -WU_ZONE.x; v[0] = Math.abs(v[0]); if (b.userData.goal) b.userData.goal[0] = Math.abs(b.userData.goal[0]); }
    if (b.position.y > WU_ZONE.y1) { b.position.y = WU_ZONE.y1; v[1] = -Math.abs(v[1]); if (b.userData.goal) b.userData.goal[1] = -Math.abs(b.userData.goal[1]); }
    if (b.position.y < WU_ZONE.y0) { b.position.y = WU_ZONE.y0; v[1] = Math.abs(v[1]); if (b.userData.goal) b.userData.goal[1] = Math.abs(b.userData.goal[1]); }
  };
  const tick = {
    cibles() {},
    suivi(now, dt, real) {
      const b = run.balls[0]; const u = b.userData;
      if (now >= u.turn) { const a = wuRand(0, Math.PI * 2); const sp = wuRand(2.2, 4.4); u.goal = [Math.cos(a) * sp, Math.sin(a) * sp * 0.55]; u.turn = now + wuRand(600, 1400); }
      const k = Math.min(1, dt * 5); u.v[0] += (u.goal[0] - u.v[0]) * k; u.v[1] += (u.goal[1] - u.v[1]) * k;
      bounce(b, dt);
      const on = aimed(b);
      run.s.total += real; if (on) run.s.on += real;
      if (on !== u.on) { u.on = on; paint(b, on ? colors.good : colors.accent); }
    },
    stop(now, dt) {
      const b = run.balls[0]; const u = b.userData;
      if (u.phase === 'move') {
        bounce(b, dt);
        if (now >= u.until) { u.phase = 'live'; u.stopAt = now; run.s.shown++; paint(b, colors.live); }
      } else if (now - u.stopAt > AIM.RT_MAX) { flash('Trop tard', 'bad'); next.stop(b, now); }
    },
  };
  const fire = {
    cibles(now) {
      const s = run.s; s.shots++;
      const b = run.balls.find(aimed);
      if (!b) return;
      s.hits++; if (s.lastHit) s.gaps.push(now - s.lastHit); s.lastHit = now;
      place(b, run.balls.filter((o) => o !== b));
    },
    suivi() {},
    stop(now) {
      const b = run.balls[0]; const u = b.userData;
      if (u.phase !== 'live') { flash('Trop tôt', 'bad'); return; }
      if (!aimed(b)) return;
      const rt = now - u.stopAt;
      if (rt < AIM.RT_MIN) { flash('Trop tôt', 'bad'); return; }
      run.s.times.push(rt); flash(`${Math.round(rt)} ms`, 'ok'); next.stop(b, now);
    },
  };
  const live = () => { // score and accuracy shown while playing (the kept score is computed again by src/aim.js)
    const s = run.s;
    if (ex === 'cibles') return [s.shots ? Math.round(s.hits * 100 * (s.hits / s.shots)) : 0, s.shots ? Math.round(s.hits / s.shots * 100) : null];
    if (ex === 'suivi') return [s.total ? Math.round(s.on / s.total * 10000) : 0, s.total ? Math.round(s.on / s.total * 100) : null];
    return [s.times.reduce((a, t) => a + AIM.stopPoints(t), 0), s.shown ? Math.round(s.times.length / s.shown * 100) : null];
  };
  const raw = () => {
    const s = run.s;
    if (ex === 'cibles') return { hits: s.hits, shots: s.shots, gaps: s.gaps.slice(0, 400).map((x) => Math.round(x)) };
    if (ex === 'suivi') return { on: Math.round(s.on), total: Math.round(s.total) };
    return { times: s.times.map((x) => Math.round(x)), shown: s.shown };
  };
  Object.assign(run, { fire: (now) => fire[ex](now), raw, live, restart: (now) => next.stop(run.balls[0], now) });

  /* --- screen --- */
  const $id = (id) => el.querySelector('#' + id);
  const resize = () => {
    const w = el.clientWidth || window.innerWidth; const h = el.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    $id('aim-xh').style.transform = `translate(-50%, -50%) scale(${(h / 1080).toFixed(3)})`; // crosshair sizes are pixels at 1080p
  };
  run.resize = resize;
  const msg = (html) => { const m = $id('aim-msg'); m.innerHTML = html; m.classList.toggle('on', !!html); };
  run.msg = msg;
  const frame = () => {
    const now = performance.now(); const real = run.last ? now - run.last : 0; run.last = now;
    const dt = Math.min(real, 50) / 1000;
    run.frames++;
    if (now - run.fpsAt >= 500) { $id('aim-fps').textContent = String(Math.round(run.frames * 1000 / (now - run.fpsAt))); run.frames = 0; run.fpsAt = now; }
    if (run.state === 'count') {
      const left = 3 - (now - run.t0) / 1000;
      const n = Math.ceil(left);
      if (n !== run.countN) { run.countN = n; if (n > 0) msg(`<div class="aim-count" translate="no">${n}</div>`); }
      if (left <= 0) wuBegin(now);
    } else if (run.state === 'play') {
      run.elapsed = now - run.t0;
      tick[ex](now, dt, real);
      const [score, acc] = live();
      $id('aim-score').textContent = String(score);
      $id('aim-acc').textContent = acc === null ? '—' : `${acc} %`;
      $id('aim-time').textContent = String(Math.max(0, Math.ceil(E.dur - run.elapsed / 1000)));
      if (run.elapsed >= E.dur * 1000) wuEnd();
    }
    camera.rotation.set(run.pitch, run.yaw, 0);
    renderer.render(scene, camera);
  };
  setup[ex]();
  resize();
  renderer.setAnimationLoop(frame);
  wuReadyScreen();
  window.addEventListener('resize', resize);
  document.addEventListener('pointerlockchange', wuLockChange);
  document.addEventListener('mousemove', wuMove);
  document.addEventListener('mousedown', wuDown, true);
  document.addEventListener('keydown', wuKey, true);
  try { el.focus({ preventScroll: true }); } catch {}
}

function wuReadyScreen() {
  const run = WU.run; const E = AIM.EXERCISES[run.ex]; const set = run.set;
  run.state = 'ready';
  run.msg(`<div class="aim-card">
    <span class="aim-k">${WU_EX[run.ex].what}</span><h2>${E.name}</h2>
    <p>${WU_EX[run.ex].how}</p>
    <div class="aim-meta"><span><span>Durée</span> <b translate="no">${E.dur} s</b></span><span><span>Jeu</span> <b translate="no">${esc(run.game.short)}</b></span>
      <span>${set.fromProfile ? `<span>Sensibilité</span> <b translate="no">${esc(String(run.game.sens))}</b>` : '<span>Sensibilité moyenne</span>'}</span></div>
    <div class="aim-btns"><button class="btn-play" data-aim-go>${WU_IC.play}<span>Commencer</span></button><button class="btn-glass" data-aim-quit>Retour</button></div>
    <small>La souris est capturée pendant l'exercice. Appuie sur Échap pour arrêter.</small>
  </div>`);
}

/** The click on « Commencer »: capture the mouse (raw input when Windows allows it), go fullscreen, count down. */
async function wuGo() {
  const run = WU.run; if (!run || (run.state !== 'ready' && run.state !== 'aborted' && run.state !== 'done')) return;
  if (run.state !== 'ready') wuResetRun();
  run.state = 'locking';
  run.rawInput = true;
  try { await run.el.requestPointerLock({ unadjustedMovement: true }); }
  catch { run.rawInput = false; try { await run.el.requestPointerLock(); } catch { run.state = 'ready'; toast('Impossible de capturer la souris', true); return; } }
  if (!document.fullscreenElement) { try { await run.el.requestFullscreen(); } catch {} }
  run.resize();
  run.yaw = 0; run.pitch = 0;
  run.msg(''); run.countN = 0; run.t0 = performance.now(); run.state = 'count';
}
function wuResetRun() {
  const run = WU.run;
  Object.assign(run.s, { hits: 0, shots: 0, gaps: [], lastHit: 0, on: 0, total: 0, times: [], shown: 0 });
  run.elapsed = 0; run.result = null;
  run.el.querySelector('#aim-score').textContent = '0'; run.el.querySelector('#aim-acc').textContent = '—';
  run.el.querySelector('#aim-time').textContent = String(AIM.EXERCISES[run.ex].dur);
}
function wuBegin(now) {
  const run = WU.run;
  run.msg(''); run.t0 = now; run.elapsed = 0; run.state = 'play';
  if (run.ex === 'stop') run.restart(now); // new run
  if (run.ex === 'suivi') run.balls[0].userData.turn = 0;
  run.started = api.competitiveAim('start', { ex: run.ex }).catch(() => null);
}
async function wuEnd() {
  const run = WU.run; if (!run || run.state !== 'play') return;
  run.state = 'saving';
  if (document.pointerLockElement) document.exitPointerLock();
  run.msg('<div class="aim-card"><p>Calcul du score…</p></div>');
  await run.started;
  let r = null;
  try { r = await api.competitiveAim('finish', { ex: run.ex, raw: run.raw() }); } catch { r = null; }
  if (WU.run !== run) return;
  if (r && r.state) COMP.data = r.state;
  run.state = 'done';
  if (!r || r.error || !r.result) {
    run.msg(`<div class="aim-card"><h2>Score non enregistré</h2><p>${r && r.error ? esc(r.error) : 'Une erreur est survenue.'}</p>
      <div class="aim-btns"><button class="btn-play" data-aim-go>Rejouer</button><button class="btn-glass" data-aim-quit>Retour</button></div></div>`);
    return;
  }
  delete WU.boards[run.ex];
  wuResultScreen(r.result);
}
function wuResultScreen(res) {
  const run = WU.run; const E = AIM.EXERCISES[run.ex]; const w = COMP.data.warmup; const g = run.game;
  const todo = AIM.EX_IDS.find((x) => !w.doneToday.includes(x));
  const stats = [`<span><span>Précision</span> <b translate="no">${res.acc} %</b></span>`];
  if (res.rt) stats.push(`<span><span>${run.ex === 'stop' ? 'Temps de réaction' : 'Temps entre deux touches'}</span> <b translate="no">${res.rt} ms</b></span>`);
  if (run.ex !== 'suivi') stats.push(`<span><span>Cibles touchées</span> <b translate="no">${res.hits}</b></span>`);
  run.msg(`<div class="aim-card res">
    <span class="aim-k">${E.name}</span>
    <div class="aim-big"><b translate="no">${res.score}</b><span>points</span></div>
    ${res.record ? '<div class="aim-rec">Nouveau record</div>' : ''}
    <div class="aim-meta">${stats.join('')}</div>
    <div class="aim-day"><div class="aim-day-h"><span class="aim-k">Échauffement du jour</span><b translate="no">${res.pct} %</b></div>${wuBar(res.pct)}
      ${res.pct >= 100 ? '<p>Tu es échauffé. Bonne partie !</p>' : ''}</div>
    <div class="aim-rk${res.rankUp ? ' up' : ''}">${AIM.insignia(res.rank.index, 56)}<div><span class="aim-k">${res.rankUp ? 'Rang supérieur !' : 'Rang de visée'}</span><b>${res.rank.name}</b></div></div>
    <div class="aim-btns">
      ${res.pct >= 100 && g.gameId ? `<button class="btn-play" data-aim-launch="${esc(g.gameId)}"><span>Lancer</span> <span translate="no">${esc(g.short)}</span></button>` : ''}
      ${todo && todo !== run.ex ? `<button class="${res.pct >= 100 && g.gameId ? 'btn-glass' : 'btn-play'}" data-aim-next="${todo}"><span>Exercice suivant :</span> <span>${AIM.EXERCISES[todo].name}</span></button>` : ''}
      <button class="btn-glass" data-aim-go>Rejouer</button><button class="btn-glass" data-aim-quit>Retour</button>
    </div>
  </div>`);
}
function wuLockChange() {
  const run = WU.run; if (!run) return;
  if (document.pointerLockElement === run.el) return;
  if (run.state === 'count' || run.state === 'play') {
    run.state = 'aborted'; run.abortAt = performance.now();
    run.msg(`<div class="aim-card"><h2>Exercice interrompu</h2><p>La souris a été libérée avant la fin : ce passage ne compte pas.</p>
      <div class="aim-btns"><button class="btn-play" data-aim-go>Recommencer</button><button class="btn-glass" data-aim-quit>Retour</button></div></div>`);
  }
}
function wuMove(e) {
  const run = WU.run; if (!run || (run.state !== 'play' && run.state !== 'count') || document.pointerLockElement !== run.el) return;
  wuTurn(e.movementX, e.movementY);
}
/** Mouse counts → view angle, with the same degrees per count as the game. */
function wuTurn(dx, dy) {
  const run = WU.run; const k = run.set.deg * Math.PI / 180;
  run.yaw -= dx * k;
  run.pitch = Math.max(-1.55, Math.min(1.55, run.pitch - dy * k));
}
function wuDown(e) {
  const run = WU.run; if (!run) return;
  if (run.state === 'play' && document.pointerLockElement === run.el && e.button === 0) { e.preventDefault(); run.fire(performance.now()); }
}
function wuKey(e) {
  const run = WU.run; if (!run) return;
  if (run.state === 'count' || run.state === 'play') { e.stopPropagation(); if (e.key !== 'Escape') e.preventDefault(); return; } // no app shortcut while aiming
  if (e.key === 'Escape') {
    e.preventDefault(); e.stopPropagation();
    if (run.state === 'ready' || run.state === 'done' || (run.state === 'aborted' && performance.now() - run.abortAt > 400)) wuQuit();
  } else if ((e.key === 'Enter' || e.key === ' ') && run.state === 'ready' && !(e.target && e.target.closest && e.target.closest('button'))) { e.preventDefault(); wuGo(); }
}
/** Leaves the trainer and frees everything it took (mouse, fullscreen, graphics memory). */
function wuQuit() {
  const run = WU.run; if (!run) return;
  WU.run = null;
  window.removeEventListener('resize', run.resize);
  document.removeEventListener('pointerlockchange', wuLockChange);
  document.removeEventListener('mousemove', wuMove);
  document.removeEventListener('mousedown', wuDown, true);
  document.removeEventListener('keydown', wuKey, true);
  clearTimeout(run.flashT);
  if (document.pointerLockElement) document.exitPointerLock();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (run.renderer) {
    run.renderer.setAnimationLoop(null);
    for (const d of run.disposables) { try { d.dispose(); } catch {} }
    run.renderer.dispose(); run.renderer.forceContextLoss();
  }
  run.el.remove();
  if (COMP.tool === 'warmup') wuLoadBoard(WU.ex, true);
  if (typeof loadCompetitive === 'function') loadCompetitive();
  render(true);
}

document.addEventListener('click', (e) => {
  const run = WU.run;
  if (run && run.el) {
    if (e.target.closest('[data-aim-go]')) { wuGo(); return; }
    if (e.target.closest('[data-aim-quit]')) { wuQuit(); return; }
    const nx = e.target.closest('[data-aim-next]');
    if (nx) { const ex = nx.dataset.aimNext; wuQuit(); WU.ex = ex; wuPlay(ex); return; }
    const la = e.target.closest('[data-aim-launch]');
    if (la) { const id = la.dataset.aimLaunch; wuQuit(); launch(id); return; }
    return;
  }
  const play = e.target.closest('[data-wu-play]');
  if (play) { WU.ex = play.dataset.wuPlay; wuPlay(WU.ex); return; }
  const game = e.target.closest('[data-wu-game]');
  if (game) { WU.game = game.dataset.wuGame; render(true); return; }
  const tab = e.target.closest('[data-wu-tab]');
  if (tab) { WU.ex = tab.dataset.wuTab; if (!WU.boards[WU.ex]) wuLoadBoard(WU.ex, false); render(true); return; }
  const la = e.target.closest('[data-wu-launch]');
  if (la) launch(la.dataset.wuLaunch);
});
