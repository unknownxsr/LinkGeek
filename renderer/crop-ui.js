/**
 * « Recadrer »: the profile photo or the banner just picked, moved and zoomed under a fixed frame before it
 * is saved. Opens over « Modifier le profil ». The maths are in src/crop.js.
 */
const CROP_KINDS = {
  // photo: rounded square on my profile, circle for my friends
  avatar: { title: 'Recadrer la photo', ok: 'Utiliser cette photo', stage: 380, w: 512, h: 512, frame: (w, h) => [h - 36, h - 36], radius: 0.25,
    hint: 'Le carré arrondi est ta page Profil, le cercle est ce que voient tes amis.' },
  // banner: the shape of the profile page (4:1)
  banner: { title: 'Recadrer la bannière', ok: 'Utiliser cette bannière', stage: 250, w: 1500, h: 375, frame: (w) => [w - 36, (w - 36) / 4], radius: 0.09,
    hint: 'Chez tes amis, les bords gauche et droit peuvent être un peu coupés.' },
};

/** → { canvas } (the crop), { keep: true } (animated picture kept whole) or null (cancelled). */
async function cropPicture(kind, bytes, host) {
  const K = CROP_KINDS[kind];
  let bmp;
  try { bmp = await createImageBitmap(new Blob([bytes])); } catch { throw new Error('Cette image ne peut pas être lue. Essaie avec une autre.'); }
  // a lighter copy to draw while moving; the saved picture always comes from the original
  const big = Math.max(bmp.width, bmp.height);
  const view = big > 2400 ? await createImageBitmap(bmp, { resizeWidth: Math.max(1, Math.round(bmp.width * 2400 / big)), resizeHeight: Math.max(1, Math.round(bmp.height * 2400 / big)), resizeQuality: 'high' }) : bmp;
  const anim = kind === 'avatar' && Crop.animated(bytes);

  const ov = document.createElement('div');
  ov.className = 'ep-crop'; // while it is there, styles.css hides the rest of the window
  ov.innerHTML = `<div class="picker-head"><h2>${K.title}</h2><button class="ghost icon-only" data-crop="cancel" title="Annuler" aria-label="Annuler">✕</button></div>
    <div class="crop-stage" style="--h:${K.stage}px" tabindex="0" role="group" aria-label="Image à recadrer : flèches du clavier pour la déplacer, + et − pour zoomer"><canvas></canvas></div>
    <div class="crop-zoom">
      <button class="ghost icon-only" data-crop="out" title="Dézoomer" aria-label="Dézoomer"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button>
      <input type="range" class="xh-range" min="0" max="100" step="1" value="0" aria-label="Zoom">
      <button class="ghost icon-only" data-crop="in" title="Zoomer" aria-label="Zoomer"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>
      <button class="ghost" data-crop="reset">Recentrer</button>
    </div>
    <p class="crop-hint"><span>Fais glisser l'image pour la déplacer, et utilise la molette ou la barre pour zoomer.</span> <span>${K.hint}</span></p>
    ${anim ? '<p class="crop-hint anim">Ton image est animée. Recadrée, elle devient fixe.</p>' : ''}
    <div class="row crop-foot"><button class="ghost" data-crop="cancel">Annuler</button>${anim ? '<button class="ghost" data-crop="keep">Garder l\'animation sans recadrer</button>' : ''}<button class="primary" data-crop="ok">${K.ok}</button></div>`;
  host.appendChild(ov);

  const stage = ov.querySelector('.crop-stage');
  const cv = ov.querySelector('canvas');
  const g = cv.getContext('2d');
  const range = ov.querySelector('.xh-range');
  let s = null;

  const draw = () => {
    const W = stage.clientWidth, H = stage.clientHeight, dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const k = Crop.scaleOf(s);
    const x = (W - s.fw) / 2, y = (H - s.fh) / 2;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.imageSmoothingQuality = 'high';
    g.drawImage(view, W / 2 - s.cx * k, H / 2 - s.cy * k, s.iw * k, s.ih * k);
    // everything outside the frame is darker
    g.beginPath(); g.rect(0, 0, W, H); g.roundRect(x, y, s.fw, s.fh, s.fh * K.radius);
    g.fillStyle = 'rgba(8, 10, 14, .62)'; g.fill('evenodd');
    g.lineWidth = 2; g.strokeStyle = '#fff';
    g.beginPath(); g.roundRect(x, y, s.fw, s.fh, s.fh * K.radius); g.stroke();
    if (kind === 'avatar') {
      g.lineWidth = 1.5; g.strokeStyle = 'rgba(255, 255, 255, .75)'; g.setLineDash([5, 5]);
      g.beginPath(); g.arc(W / 2, H / 2, s.fw / 2 - 2, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    }
    range.value = Math.round(Math.log(s.z) / Math.log(Crop.MAX_ZOOM) * 100);
  };
  const set = (n) => { s = n; draw(); };
  const size = () => {
    if (!stage.clientWidth) return;
    const [fw, fh] = K.frame(stage.clientWidth, stage.clientHeight);
    set(s ? Crop.clamp({ ...s, fw, fh }) : Crop.start(bmp.width, bmp.height, fw, fh));
  };
  size();
  const ro = new ResizeObserver(size);
  ro.observe(stage);
  stage.focus();

  let last = null; // the pointer while dragging
  stage.onpointerdown = (e) => { if (e.button !== 0) return; last = [e.clientX, e.clientY]; stage.setPointerCapture(e.pointerId); stage.classList.add('drag'); };
  stage.onpointermove = (e) => { if (!last) return; set(Crop.move(s, e.clientX - last[0], e.clientY - last[1])); last = [e.clientX, e.clientY]; };
  stage.onpointerup = stage.onpointercancel = () => { last = null; stage.classList.remove('drag'); };
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    const d = Math.max(-120, Math.min(120, e.deltaY));
    set(Crop.zoomTo(s, s.z * Math.exp(-d * 0.0016), e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2));
  }, { passive: false });
  range.oninput = () => set(Crop.zoomTo(s, Crop.MAX_ZOOM ** (range.value / 100)));

  const result = () => {
    const out = document.createElement('canvas'); out.width = K.w; out.height = K.h;
    const o = out.getContext('2d');
    const r = Crop.rect(s);
    o.imageSmoothingQuality = 'high';
    o.drawImage(bmp, r.x, r.y, r.w, r.h, 0, 0, K.w, K.h);
    return out;
  };

  return new Promise((resolve) => {
    const bg = host.closest('.modal-bg');
    const finish = (v) => {
      ro.disconnect();
      document.removeEventListener('keydown', onKey, true);
      bg.removeEventListener('click', guard, true);
      ov.remove();
      if (view !== bmp) view.close();
      bmp.close();
      resolve(v);
    };
    // a drag released outside, or a click beside: never closes the profile window behind
    const guard = (e) => { if (!ov.contains(e.target)) { e.stopPropagation(); e.preventDefault(); } };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); return finish(null); }
      if (e.target !== stage) return;
      const step = { ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }[e.key];
      if (step) set(Crop.move(s, ...step));
      else if (e.key === '+' || e.key === '=') set(Crop.zoomTo(s, s.z * 1.1));
      else if (e.key === '-') set(Crop.zoomTo(s, s.z / 1.1));
      else return;
      e.preventDefault(); e.stopPropagation();
    };
    bg.addEventListener('click', guard, true);
    document.addEventListener('keydown', onKey, true);
    ov.onclick = (e) => {
      const b = e.target.closest('[data-crop]');
      if (!b) return;
      e.stopPropagation(); // the button may be gone: a global click-outside handler must not see it
      const a = b.dataset.crop;
      if (a === 'in') set(Crop.zoomTo(s, s.z * 1.2));
      else if (a === 'out') set(Crop.zoomTo(s, s.z / 1.2));
      else if (a === 'reset') set(Crop.start(s.iw, s.ih, s.fw, s.fh));
      else if (a === 'ok') finish({ canvas: result() });
      else finish(a === 'keep' ? { keep: true } : null);
    };
  });
}

/** Pick, crop and save my photo → my profile, or null (cancelled). */
async function changePhoto(host) {
  const f = await api.pickAvatar();
  const r = f && await cropPicture('avatar', f.bytes, host);
  if (!r) return null;
  if (r.keep) return api.setAvatar(null);
  const blob = await new Promise((ok) => r.canvas.toBlob(ok, 'image/webp', 0.92)); // WebP: small, keeps the transparency
  return api.setAvatar(new Uint8Array(await blob.arrayBuffer()));
}

/** Pick, crop and save my banner → my profile, or null (cancelled). */
async function changeBanner(host) {
  const f = await api.pickBanner();
  const r = f && await cropPicture('banner', f.bytes, host);
  return r ? api.setBanner(bannerJpeg(r.canvas)) : null;
}
