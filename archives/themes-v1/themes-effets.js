// Effets animés des anciens thèmes Matrix, Pyramides, Galaxie et Éclipse (extrait de renderer/app.js).
/* ---- Epic theme effects drawn on a canvas behind the app ----
 * Legendary themes: Matrix (code rain on two layers), Pyramides (wind-blown sand, twinkling stars), Galaxie (stars in depth, shooting stars).
 * The epic Éclipse (solar dust) has one too.
 * Capped at ~30 fps, paused while Linkgeek is hidden, off with "reduce motion". */
const FX = { kind: null, canvas: null, raf: 0, last: 0, w: 0, h: 0, dpr: 1, data: null };
function themeFx(theme) {
  const kind = ['matrix', 'pyramides', 'galaxy', 'eclipse'].includes(theme) ? theme : null;
  if (FX.kind === kind) return;
  cancelAnimationFrame(FX.raf);
  if (FX.canvas) { FX.canvas.remove(); FX.canvas = null; }
  FX.kind = kind;
  if (!kind || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas');
  c.id = 'theme-fx';
  document.body.prepend(c);
  FX.canvas = c;
  fxResize();
  FX.raf = requestAnimationFrame(fxFrame);
}
function fxResize() {
  const c = FX.canvas;
  if (!c) return;
  FX.dpr = Math.min(window.devicePixelRatio || 1, 2);
  FX.w = innerWidth; FX.h = innerHeight;
  c.width = FX.w * FX.dpr; c.height = FX.h * FX.dpr;
  const ctx = c.getContext('2d');
  ctx.setTransform(FX.dpr, 0, 0, FX.dpr, 0, 0);
  if (FX.kind === 'matrix') {
    const glyphs = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン0123456789'.split('');
    const mk = (size, step, lenMin, lenMax, vMin, vMax, alpha) => {
      const cols = [];
      for (let x = Math.random() * step; x < FX.w; x += step) cols.push({ x, size, seed: (Math.random() * 1000) | 0, y: Math.random() * (FX.h / size), v: vMin + Math.random() * (vMax - vMin), len: lenMin + ((Math.random() * (lenMax - lenMin)) | 0), alpha });
      return cols;
    };
    FX.data = { glyphs, layers: [mk(12, 20, 8, 14, 0.12, 0.26, 0.5), mk(18, 28, 12, 22, 0.28, 0.55, 1)] };
  } else if (FX.kind === 'pyramides') {
    const n = Math.round((FX.w * FX.h) / 5500);
    FX.data = { sand: Array.from({ length: n }, () => ({ x: Math.random() * FX.w, y: FX.h * (0.45 + Math.random() * 0.55), v: 1.2 + Math.random() * 3.6, r: 0.5 + Math.random() * 1.2, p: Math.random() * Math.PI * 2, a: 0.15 + Math.random() * 0.45 })), stars: Array.from({ length: Math.round(FX.w / 14) }, () => ({ x: Math.random() * FX.w, y: Math.random() * FX.h * 0.5, r: 0.6 + Math.random() * 1.1, p: Math.random() * Math.PI * 2 })), shoots: [], nextShoot: performance.now() + 3000 };
  } else if (FX.kind === 'eclipse') {
    const n = Math.round((FX.w * FX.h) / 7000);
    FX.data = { cx: FX.w * 0.84, cy: FX.h * 0.18, dust: Array.from({ length: n }, () => ({ ang: Math.random() * Math.PI * 2, d: Math.random(), v: 0.0006 + Math.random() * 0.0016, r: Math.random() * 1.3 + 0.3, p: Math.random() * 6.28 })) };
  } else {
    const mkStars = (k, rMin, rMax, sMin, sMax) => Array.from({ length: Math.round((FX.w * FX.h) / k) }, () => ({ x: Math.random() * FX.w, y: Math.random() * FX.h, r: rMin + Math.random() * (rMax - rMin), s: sMin + Math.random() * (sMax - sMin), p: Math.random() * Math.PI * 2, hue: [270, 320, 200, 0, 0][Math.floor(Math.random() * 5)] }));
    FX.data = { far: mkStars(9000, 0.3, 0.7, 0.01, 0.03), mid: mkStars(16000, 0.6, 1.1, 0.04, 0.08), near: mkStars(60000, 1.1, 1.9, 0.12, 0.22), shoots: [], nextShoot: performance.now() + 2500 };
  }
}
window.addEventListener('resize', () => { if (FX.canvas) fxResize(); });

function fxFrame(t) {
  FX.raf = requestAnimationFrame(fxFrame);
  if (document.hidden || state.inGame || t - FX.last < (FX.kind === 'matrix' ? 50 : 33)) return;
  FX.last = t;
  const ctx = FX.canvas.getContext('2d');
  const d = FX.data;
  if (FX.kind === 'matrix') {
    ctx.clearRect(0, 0, FX.w, FX.h);
    d.layers.forEach((cols, li) => {
      ctx.font = `${cols[0] ? cols[0].size : 14}px Consolas, monospace`;
      for (const c of cols) {
        c.y += c.v;
        const head = Math.floor(c.y);
        if (head * c.size > FX.h + c.len * c.size) { c.y = -Math.random() * c.len * 2; c.v = (li ? 0.28 : 0.12) + Math.random() * (li ? 0.27 : 0.14); }
        for (let k = 0; k < c.len; k++) {
          const row = head - k; if (row < 0) continue;
          const flick = ((row * 13 + c.seed) & 3) === 0 ? Math.floor(t / 160) : 0;
          const g = d.glyphs[(c.seed + row * 7 + flick) % d.glyphs.length];
          const f = 1 - k / c.len;
          ctx.fillStyle = k === 0 ? `rgba(225, 255, 235, ${c.alpha})` : k === 1 ? `rgba(130, 255, 175, ${c.alpha * 0.9})` : `rgba(0, 255, 102, ${c.alpha * f * f * 0.85})`;
          ctx.fillText(g, c.x, row * c.size);
        }
      }
    });
  } else if (FX.kind === 'pyramides') {
    ctx.clearRect(0, 0, FX.w, FX.h);
    for (const s of d.stars) { ctx.fillStyle = `rgba(255, 244, 220, ${0.25 + 0.75 * Math.abs(Math.sin(t / 1100 + s.p))})`; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill(); }
    for (const p of d.sand) {
      p.x += p.v; p.y += Math.sin(t / 700 + p.p) * 0.35;
      if (p.x > FX.w + 4) { p.x = -4; p.y = FX.h * (0.45 + Math.random() * 0.55); }
      ctx.fillStyle = `rgba(245, 217, 138, ${p.a})`; ctx.fillRect(p.x, p.y, p.r * 2.4, p.r);
    }
    if (t > d.nextShoot) { d.shoots.push({ x: FX.w * (0.3 + Math.random() * 0.7), y: Math.random() * FX.h * 0.3, life: 0 }); d.nextShoot = t + 4000 + Math.random() * 6000; }
    d.shoots = d.shoots.filter((sh) => {
      sh.life += 1; const x = sh.x - sh.life * 14; const y = sh.y + sh.life * 5;
      const gr = ctx.createLinearGradient(x, y, x + 130, y - 46);
      gr.addColorStop(0, 'rgba(255, 255, 255, 0.95)'); gr.addColorStop(1, 'rgba(255, 230, 170, 0)');
      ctx.strokeStyle = gr; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 130, y - 46); ctx.stroke();
      return sh.life <= 40;
    });
  } else if (FX.kind === 'eclipse') {
    ctx.clearRect(0, 0, FX.w, FX.h);
    const R = Math.min(FX.w, FX.h) * 0.1; const max = Math.hypot(FX.w, FX.h) * 0.6;
    for (const p of d.dust) {
      p.d += p.v; p.ang += 0.0007;
      if (p.d > 1) { p.d = 0; p.ang = Math.random() * Math.PI * 2; }
      const dist = R * 1.1 + p.d * max;
      const x = d.cx + Math.cos(p.ang) * dist; const y = d.cy + Math.sin(p.ang) * dist;
      const al = (1 - p.d) * (0.45 + 0.4 * Math.abs(Math.sin(t / 1200 + p.p)));
      ctx.fillStyle = `rgba(255, ${190 + ((p.p * 10) | 0) % 50}, 110, ${al})`;
      ctx.beginPath(); ctx.arc(x, y, p.r, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    ctx.clearRect(0, 0, FX.w, FX.h);
    for (const [layer, spark] of [[d.far, false], [d.mid, false], [d.near, true]]) {
      for (const s of layer) {
        s.x -= s.s; if (s.x < -3) { s.x = FX.w + 3; s.y = Math.random() * FX.h; }
        const a = 0.4 + 0.6 * Math.abs(Math.sin(t / 1400 + s.p));
        ctx.fillStyle = s.hue ? `hsla(${s.hue}, 90%, 86%, ${a})` : `rgba(255, 255, 255, ${a})`;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
        if (spark && a > 0.93) { ctx.strokeStyle = `rgba(255, 255, 255, ${(a - 0.93) * 8})`; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(s.x - 5, s.y); ctx.lineTo(s.x + 5, s.y); ctx.moveTo(s.x, s.y - 5); ctx.lineTo(s.x, s.y + 5); ctx.stroke(); }
      }
    }
    if (t > d.nextShoot) { d.shoots.push({ x: FX.w * (0.25 + Math.random() * 0.75), y: Math.random() * FX.h * 0.45, life: 0, h: [270, 320, 200][Math.floor(Math.random() * 3)] }); d.nextShoot = t + 2200 + Math.random() * 4800; }
    d.shoots = d.shoots.filter((sh) => {
      sh.life += 1;
      const x = sh.x - sh.life * 15; const y = sh.y + sh.life * 6.5;
      const g = ctx.createLinearGradient(x, y, x + 150, y - 65);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.95)'); g.addColorStop(0.3, `hsla(${sh.h}, 95%, 75%, 0.55)`); g.addColorStop(1, `hsla(${sh.h}, 95%, 70%, 0)`);
      ctx.strokeStyle = g; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 150, y - 65); ctx.stroke();
      return sh.life <= 45;
    });
  }
}
