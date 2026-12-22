/* Linkgeek — crosshairs (Compétitif → Crosshair): the ONLY place that knows the share-code formats.
 * Loaded by main (require) and by the window (window.XH). Pure functions, no I/O.
 * The labels, in-game names and « which setting exists in which game » live in src/crosshair-spec.js (window.XHS).
 *
 * A crosshair is { game, v }: `v` holds the game's own values, so a code read then written comes back unchanged.
 *   - Valorant  v = { g: {p,c,s}, p: {…}, x: {…}, a: {…}, ax: {…}, s: {…}, sx: {…} }
 *       Profile code "0;p;0;s;1;P;c;5;…;A;…;S;…": ';' separated, first token "0", bare P / A / S open the Primary,
 *       ADS and Sniper sections (always in that order), pairs before P are global, a key equal to its default is
 *       left out. `x`, `ax`, `sx` keep the keys Linkgeek does not know, per section, so they come back intact.
 *       Riot publishes no spec. Keys, ranges, defaults, the order the game writes them and what it leaves out were
 *       cross-checked on 2026-12-20 in six open-source parsers (@valapi/crosshair, LilyBergonzat/Crosshair,
 *       genesy/crosshair-codes, idoraz1/ValTrainer, RasyidMF/valorant_crosshair_parsing and a real settings dump)
 *       and against 1,170 real exported codes (test/crosshair.test.js keeps a sample).
 *       Global: p = the ADS crosshair copies the primary one, c = « Override All Primary Crosshairs With My Primary
 *       Crosshair », s = « Use Advanced Options ». The game writes A only with p;0 and s;1, and S only with s;1.
 *   - CS2       v = the fields of the "CS…" code the game writes since the update of 30/09/2026 (1.41.8.8): 44
 *       characters, 32 bytes, values in whole pixels at `screenHeight`. Layout and test vectors: akiver/csgo-sharecode
 *       ≥ 7.0.1 (src/crosshair.ts, doc/code_layout.md), checked again on 2026-12-20 against the game's own files
 *       (SteamDatabase/GameTracking-CS2). The older "CSGO-xxxxx-…" codes (18 bytes, versions 1, 3 and 4) are READ and
 *       converted — CS2 answers « Invalid or old crosshair code » — and never written.
 *   - Overwatch, Apex Legends, Rainbow Six Siege, Fortnite: no share code. v = ONLY the options the game's own
 *       menu offers (sources in docs/claude-details.md), to be copied by hand:
 *         overwatch { type, acc, color, thick, rot, len, gap, op, oop, othick, oshift, dsize, dop, scale }
 *         apex      { r, g, b }                 (reticle colour is the only setting)
 *         r6        { color, op, cross, dot }   (weapon sight colour and opacity, hip-fire lines and dot on/off)
 *         fortnite  { ret, spread, recoil }     (Epic: « Custom crosshairs are not supported in Fortnite »)
 *       Blizzard and Ubisoft publish no slider bounds: the ranges below are the values seen in guides, not a spec.
 *       Crosshairs saved before this (one "generic" shape for every such game) are converted when they are read.
 * The preview (shape / svg) is Linkgeek's own drawing at 1080p: 1 Valorant unit = 1 px (two community renderers
 * agree, no official source); for CS2 the gap is drawn as the distance from the centre to each line (not verified
 * in game). `approx` marks a drawing whose real size is not documented (Overwatch, the Valorant sniper dot),
 * `sample` a picture that only shows the colour (Apex, R6, Fortnite), `partial` a shape Linkgeek cannot draw.
 * Movement and firing error are not drawn.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.XH = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const NAME_MAX = 24;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const num = (v) => { if (v === null || v === undefined || v === '') return null; const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
  const int = (v, a, b, d) => { const n = num(v); return n === null ? d : clamp(Math.round(n), a, b); };
  const dec = (v, a, b, d) => { const n = num(v); return n === null ? d : Math.round(clamp(n, a, b) * 1000) / 1000; };
  const bool = (v, d) => (v === true || v === 1 || v === '1' ? 1 : v === false || v === 0 || v === '0' ? 0 : d);
  const hex2 = (n) => ('0' + clamp(Math.round(n), 0, 255).toString(16)).slice(-2);
  const cleanHex = (v) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(v || '')); return m ? '#' + m[1].toLowerCase() : null; };
  const rgbOf = (hex) => { const h = cleanHex(hex) || '#ffffff'; return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; };
  const cleanName = (s) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f:\[\]|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
  // tags of the library: a few short words per crosshair, the same word kept once whatever its capitals
  const TAG_MAX = 5; const TAG_LEN = 16;
  const cleanTags = (list) => {
    const out = []; const seen = new Set();
    for (const t of Array.isArray(list) ? list : []) {
      const s = typeof t === 'string' ? t.replace(/[\u0000-\u001f\u007f:\[\]|,#]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, TAG_LEN).trim() : '';
      if (!s || seen.has(s.toLowerCase())) continue;
      seen.add(s.toLowerCase()); out.push(s); if (out.length >= TAG_MAX) break;
    }
    return out;
  };
  /** Index of the colour of `list` ([name, frName, hex]) closest to `hex`. */
  const nearest = (list, hex) => {
    const [r, g, b] = rgbOf(hex); let best = 0; let bd = Infinity;
    list.forEach((c, i) => { const [x, y, z] = rgbOf(c[2]); const d = (r - x) ** 2 + (g - y) ** 2 + (b - z) ** 2; if (d < bd) { bd = d; best = i; } });
    return best;
  };

  const FORMATS = ['valorant', 'cs2', 'overwatch', 'apex', 'r6', 'fortnite', 'desktop'];
  const formatOf = (game) => (FORMATS.includes(game) ? game : null);
  const hasCode = (game) => game === 'valorant' || game === 'cs2';

  /* ---------------- Valorant ---------------- */
  // key: [type, min, max, default] — in the order the game writes them (the same set for Primary and ADS)
  const V_KEYS = [
    ['c', 'i', 0, 8, 0], ['u', 'h', 0, 0, 'FFFFFFFF'], ['h', 'b', 0, 1, 1], ['t', 'i', 1, 6, 1], ['o', 'd', 0, 1, 0.5],
    ['d', 'b', 0, 1, 0], ['b', 'b', 0, 1, 0], ['z', 'i', 1, 6, 2], ['a', 'd', 0, 1, 1], ['f', 'b', 0, 1, 1], ['s', 'b', 0, 1, 1], ['m', 'b', 0, 1, 0],
    ['0b', 'b', 0, 1, 1], ['0t', 'i', 0, 10, 2], ['0l', 'i', 0, 20, 6], ['0v', 'i', 0, 20, 6], ['0g', 'b', 0, 1, 0], ['0o', 'i', 0, 20, 3],
    ['0a', 'd', 0, 1, 0.8], ['0m', 'b', 0, 1, 0], ['0f', 'b', 0, 1, 1], ['0s', 'd', 0, 3, 1], ['0e', 'd', 0, 3, 1],
    ['1b', 'b', 0, 1, 1], ['1t', 'i', 0, 10, 2], ['1l', 'i', 0, 10, 2], ['1v', 'i', 0, 10, 2], ['1g', 'b', 0, 1, 0], ['1o', 'i', 0, 40, 10],
    ['1a', 'd', 0, 1, 0.35], ['1m', 'b', 0, 1, 1], ['1f', 'b', 0, 1, 1], ['1s', 'd', 0, 3, 1], ['1e', 'd', 0, 3, 1],
  ];
  const V_GLOBAL = [['p', 'b', 0, 1, 1], ['c', 'b', 0, 1, 0], ['s', 'b', 0, 1, 0]];
  // sniper scope centre dot: shown, custom colour, colour, custom colour value, thickness, opacity
  const V_SNIPER = [['d', 'b', 0, 1, 1], ['b', 'b', 0, 1, 0], ['c', 'i', 0, 8, 7], ['t', 'h', 0, 0, 'FFFFFFFF'], ['s', 'd', 0, 4, 1], ['o', 'd', 0, 1, 0.75]];
  const V_COLORS = ['#ffffff', '#00ff00', '#7fff00', '#dfff00', '#ffff00', '#00ffff', '#ff00ff', '#ff0000']; // index 8 = custom
  const V_COLOR_NAMES = ['White', 'Green', 'Yellow Green', 'Green Yellow', 'Yellow', 'Cyan', 'Pink', 'Red', 'Custom'];
  const vVal = (spec, raw) => {
    const [, type, min, max, def] = spec;
    if (type === 'h') { const m = /^([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(String(raw == null ? '' : raw)); return m ? (m[1] + (m[2] || 'FF')).toUpperCase() : def; }
    if (type === 'b') return bool(raw, def);
    if (type === 'i') return int(raw, min, max, def);
    return dec(raw, min, max, def);
  };
  const vFill = (specs, src) => { const o = {}; for (const s of specs) o[s[0]] = vVal(s, src ? src[s[0]] : undefined); return o; };
  const V_XKEY = /^[0-9a-z]{1,3}$/; const V_XVAL = /^[0-9A-Za-z.]{1,12}$/;
  const vExtra = (src, specs) => {
    const x = {};
    if (src && typeof src === 'object') for (const k of Object.keys(src).slice(0, 12)) if (V_XKEY.test(k) && !specs.some((s) => s[0] === k) && V_XVAL.test(String(src[k]))) x[k] = String(src[k]);
    return x;
  };
  /** What the game leaves out of a Primary / ADS section because the switch above it is off. */
  const vSkip = (o, k) => {
    if (k === 't' || k === 'o') return !o.h;
    if (k === 'z' || k === 'a') return !o.d;
    const m = /^([01])([a-z])$/.exec(k); if (!m || m[2] === 'b') return false;
    if (!o[m[1] + 'b']) return true;
    return m[2] === 's' ? !o[m[1] + 'm'] : m[2] === 'e' ? !o[m[1] + 'f'] : false;
  };
  const vSkipSniper = (o, k) => k !== 'd' && !o.d;
  /** Tokens after the leading "0" → raw sections, or null when the text is not a profile code. */
  function vParse(t) {
    const out = { g: {}, p: {}, x: {}, a: {}, ax: {}, s: {}, sx: {} };
    let rank = 0; let sec = 'g'; let i = 1;
    while (i < t.length) {
      const k = t[i];
      if (k === 'P' || k === 'A' || k === 'S') { const r = ' PAS'.indexOf(k); if (r <= rank) return null; rank = r; sec = k; i++; continue; }
      if (i + 1 >= t.length) return null; // a key without its value
      const val = t[i + 1]; i += 2;
      if (sec === 'g') { if (!V_GLOBAL.some((s) => s[0] === k)) return null; out.g[k] = val; continue; }
      const specs = sec === 'S' ? V_SNIPER : V_KEYS; const known = sec === 'P' ? out.p : sec === 'A' ? out.a : out.s; const extra = sec === 'P' ? out.x : sec === 'A' ? out.ax : out.sx;
      if (specs.some((s) => s[0] === k)) known[k] = val;
      else if (V_XKEY.test(k)) extra[k] = val;
      else return null;
    }
    return out;
  }
  function cleanValorant(v) {
    if (!v || typeof v !== 'object') return null;
    let { a, ax, s, sx } = v;
    // crosshairs saved before the ADS and sniper sections were editable kept them as the text `tail`
    if (typeof v.tail === 'string' && v.tail && v.tail.length <= 320 && !a && !s) { const old = vParse(['0', ...v.tail.split(';')]); if (old) ({ a, ax, s, sx } = old); }
    return { g: vFill(V_GLOBAL, v.g), p: vFill(V_KEYS, v.p), x: vExtra(v.x, V_KEYS), a: vFill(V_KEYS, a), ax: vExtra(ax, V_KEYS), s: vFill(V_SNIPER, s), sx: vExtra(sx, V_SNIPER) };
  }
  function decodeValorant(code) {
    const t = String(code || '').trim().split(';');
    if (t[0] !== '0' || t.length > 400 || t.some((s) => !/^[0-9A-Za-z.]{1,12}$/.test(s))) return null;
    const raw = vParse(t);
    return raw ? cleanValorant(raw) : null;
  }
  /** `short` = the primary section only (a chat message has a size limit). */
  function encodeValorant(v0, short) {
    const v = cleanValorant(v0); if (!v) return null;
    const out = ['0'];
    for (const s of V_GLOBAL) if (v.g[s[0]] !== s[4]) out.push(s[0], String(v.g[s[0]]));
    const body = (o, extra, specs, skip) => {
      const b = [];
      for (const s of specs) if (o[s[0]] !== s[4] && !skip(o, s[0])) b.push(s[0], String(o[s[0]]));
      for (const k of Object.keys(extra)) b.push(k, extra[k]);
      return b;
    };
    const add = (letter, b) => { if (b.length) out.push(letter, ...b); };
    add('P', body(v.p, v.x, V_KEYS, vSkip));
    if (!short && v.g.s === 1) {
      if (v.g.p === 0) add('A', body(v.a, v.ax, V_KEYS, vSkip));
      add('S', body(v.s, v.sx, V_SNIPER, vSkipSniper));
    }
    return out.join(';');
  }
  /* ---------------- the preview: game resolution and spread ---------------- */
  // the screens the preview can show: [lines, label, columns]
  const SCREENS = [[1080, '1080p', 1920], [1440, '1440p', 2560], [2160, '4K', 3840]];
  // How far the lines open in the preview while « Tir » / « Déplacement » is held, in pixels on a 1080-line screen,
  // for a multiplier of 1. ILLUSTRATIVE: no game publishes these distances and they depend on the weapon — the page says so.
  const SPREAD = { fire: 6, move: 8 };
  /** opt = { h: lines of the game's screen, fire: 0–1, move: 0–1 } → the same, checked. */
  const viewOf = (o) => ({ h: o && SCREENS.some((s) => s[0] === o.h) ? o.h : 1080, fire: clamp(Number(o && o.fire) || 0, 0, 1), move: clamp(Number(o && o.move) || 0, 0, 1) });

  /** Which values the game really uses for a section: the ADS one is the primary unless « advanced » + « no copy ». */
  const vAdsOwn = (v) => v.g.s === 1 && v.g.p === 0;
  // Valorant counts in pixels at every resolution (guides and players' reports; Riot does not document it): no scaling.
  function shapeValorant(v, sec, w) {
    if (sec === 's') {
      const s = v.s; const custom = s.c === 8 || s.b === 1;
      return { color: custom ? '#' + s.t.slice(0, 6).toLowerCase() : V_COLORS[s.c] || V_COLORS[7], lines: [],
        dot: s.d && s.o && s.s ? { s: Math.max(1, Math.round(s.s * 4)), a: s.o, round: true } : null, outline: null, tStyle: false, approx: true };
    }
    const p = sec === 'a' && vAdsOwn(v) ? v.a : v.p; const custom = p.c === 8 || p.b === 1;
    const lines = [];
    for (const n of ['0', '1']) {
      if (!p[n + 'b'] || !p[n + 't'] || !p[n + 'a']) continue;
      const lh = p[n + 'l']; const lv = p[n + 'g'] ? p[n + 'v'] : lh;
      const open = Math.round((p[n + 'm'] ? w.move * SPREAD.move * p[n + 's'] : 0) + (p[n + 'f'] ? w.fire * SPREAD.fire * p[n + 'e'] : 0));
      // « Fade Crosshair With Firing Error »: the top line fades while firing (guides)
      if (lh || lv) lines.push({ t: p[n + 't'], lh, lv, o: p[n + 'o'] + open, a: p[n + 'a'], ...(v.p.f && w.fire ? { ta: 1 - 0.8 * w.fire } : {}) });
    }
    return { color: custom ? '#' + p.u.slice(0, 6).toLowerCase() : V_COLORS[p.c] || V_COLORS[0], lines,
      dot: p.d && p.a ? { s: p.z, a: p.a } : null, outline: p.h && p.o ? { t: p.t, a: p.o, color: '#000000' } : null, tStyle: false };
  }

  /* ---------------- CS2 ---------------- */
  const DICT = 'ABCDEFGHJKLMNOPQRSTUVWXYZabcdefhijkmnopqrstuvwxyz23456789';
  const CS_RE = new RegExp(`^CS[${DICT}]{44}$`); const CSGO_RE = new RegExp(`^CSGO(-?[${DICT}]{5}){5}$`);
  function charsToBytes(chars, n) {
    let big = 0n;
    for (const ch of Array.from(chars).reverse()) big = big * 57n + BigInt(DICT.indexOf(ch));
    const hex = big.toString(16).padStart(n * 2, '0');
    if (hex.length > n * 2) return null;
    const bytes = []; for (let i = 0; i < hex.length; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16));
    return bytes;
  }
  function bytesToChars(bytes, count) {
    let total = BigInt('0x' + bytes.map((b) => ('0' + (b & 0xff).toString(16)).slice(-2)).join(''));
    let s = '';
    for (let i = 0; i < count; i++) { s += DICT[Number(total % 57n)]; total /= 57n; }
    return s;
  }
  const checksumOk = (b) => b[0] === b.slice(1).reduce((a, x) => a + x, 0) % 256;
  // field: [min, max, default] — the defaults are the game's own (its console variables)
  const CS_FIELDS = {
    style: [0, 9, 7], followRecoil: [0, 1, 1], dot: [0, 1, 0], tStyle: [0, 1, 0], outlineMode: [0, 2, 1],
    r: [0, 255, 0], g: [0, 255, 255], b: [0, 255, 0], a: [0, 255, 255], or: [0, 255, 0], og: [0, 255, 0], ob: [0, 255, 0], oa: [0, 255, 255],
    thickness: [0, 32, 2], gap: [-3840, 3840, 4], length: [0, 255, 8], spreadLimit: [0, 255, 255], splitDistance: [0, 127, 3],
    innerSplitAlpha: [0, 100, 0], outerSplitAlpha: [30, 100, 100], splitSizeRatio: [0, 100, 100], // hundredths
    screenHeight: [240, 65535, 1080], scopeDotScale: [10, 200, 100], scopeDotUseColor: [0, 1, 0],
  };
  /** The styles whose shape Linkgeek draws (crosses and the dot); circles, squares and quadrants are not. */
  const CS_DRAWN = [0, 2, 4, 5, 6];
  function cleanCs2(v) {
    if (!v || typeof v !== 'object') return null;
    const o = {};
    for (const k of Object.keys(CS_FIELDS)) { const [min, max, def] = CS_FIELDS[k]; o[k] = int(typeof v[k] === 'boolean' ? Number(v[k]) : v[k], min, max, def); }
    return o;
  }
  function decodeCs2New(code) {
    const b = charsToBytes(code.slice(2), 32);
    if (!b || !checksumOk(b) || b[1] !== 1) return null;
    const h = b[2] | (b[3] << 8); if (!h) return null;
    const bits = (b[18] | (b[19] << 8) | (b[20] << 16) | (b[21] << 24)) >>> 0;
    return cleanCs2({
      screenHeight: Math.max(h, 240), style: b[4] & 0x1f, followRecoil: (b[4] >> 5) & 1, dot: (b[4] >> 6) & 1, tStyle: (b[4] >> 7) & 1,
      r: b[5], g: b[6], b: b[7], a: b[8], or: b[9], og: b[10], ob: b[11], oa: b[12],
      thickness: b[13] & 0x3f, outlineMode: b[13] >>> 6, gap: ((b[14] | (b[15] << 8)) << 16) >> 16, length: b[16], spreadLimit: b[17],
      splitDistance: bits & 0x7f, innerSplitAlpha: (bits >>> 7) & 0x7f, outerSplitAlpha: Math.min((bits >>> 14) & 0x7f, 70) + 30,
      splitSizeRatio: (bits >>> 21) & 0x7f, scopeDotUseColor: (bits >>> 28) & 1, scopeDotScale: b[22] + 10,
    });
  }
  function encodeCs2(v0) {
    const v = cleanCs2(v0); if (!v) return null;
    const bits = (v.splitDistance | (v.innerSplitAlpha << 7) | ((v.outerSplitAlpha - 30) << 14) | (v.splitSizeRatio << 21) | (v.scopeDotUseColor << 28)) >>> 0;
    const b = new Array(32).fill(0);
    b[1] = 1; b[2] = v.screenHeight & 0xff; b[3] = v.screenHeight >> 8;
    b[4] = v.style | (v.followRecoil << 5) | (v.dot << 6) | (v.tStyle << 7);
    b[5] = v.r; b[6] = v.g; b[7] = v.b; b[8] = v.a; b[9] = v.or; b[10] = v.og; b[11] = v.ob; b[12] = v.oa;
    b[13] = v.thickness | (v.outlineMode << 6);
    b[14] = v.gap & 0xff; b[15] = (v.gap >> 8) & 0xff; b[16] = v.length; b[17] = v.spreadLimit;
    b[18] = bits & 0xff; b[19] = (bits >>> 8) & 0xff; b[20] = (bits >>> 16) & 0xff; b[21] = (bits >>> 24) & 0xff;
    b[22] = v.scopeDotScale - 10;
    b[0] = b.reduce((a, x) => a + x, 0) & 0xff;
    return 'CS' + bytesToChars(b, 44);
  }
  const CSGO_COLORS = [[250, 50, 50], [50, 250, 50], [250, 250, 50], [50, 50, 250], [50, 250, 250]]; // cl_crosshaircolor 0–4; 5 = custom
  // what an old code did not carry, in today's fields
  const CSGO_REST = { spreadLimit: 181, or: 0, og: 0, ob: 0, oa: 255, scopeDotScale: 100, scopeDotUseColor: 0 };
  /** Old "CSGO-…" crosshair codes → today's values. Versions 3 and 4 are already in pixels; version 1 (CS:GO units,
   *  drawn on a 480-line grid) is converted to pixels at 1080p, which is an approximation. */
  function decodeCsgoLegacy(code) {
    const b = charsToBytes(code.replace(/CSGO|-/g, ''), 18);
    if (!b || !checksumOk(b)) return null;
    const ver = b[1];
    if (ver === 3 || ver === 4) {
      const bits = (b[10] | (b[11] << 8) | (b[12] << 16) | (b[13] << 24)) >>> 0;
      const h = b[14] | (b[15] << 8); if (!h) return null;
      return cleanCs2({ ...CSGO_REST, screenHeight: Math.max(h, 240), style: b[2] & 0xf, followRecoil: (b[2] >> 4) & 1, dot: (b[2] >> 6) & 1, tStyle: (b[2] >> 7) & 1,
        outlineMode: ver === 3 ? (b[2] >> 5) & 1 : Math.min((bits >>> 28) & 3, 2), r: b[3], g: b[4], b: b[5], a: b[6], gap: b[7], length: b[8], spreadLimit: b[9],
        splitDistance: bits & 0x7f, innerSplitAlpha: ((bits >>> 7) & 0x1f) * 5, outerSplitAlpha: (((bits >>> 12) & 0xf) + 6) * 5,
        splitSizeRatio: (bits >>> 16) & 0x7f, thickness: (bits >>> 23) & 0x1f });
    }
    if (ver !== 1) return null;
    const i8 = (n) => (n << 24) >> 24; const k = 1080 / 480;
    const color = b[10] & 7; const rgb = color < 5 ? CSGO_COLORS[color] : [b[4], b[5], b[6]];
    const style = (b[13] & 0xf) >> 1; const useAlpha = (b[13] >> 6) & 1;
    return cleanCs2({ ...CSGO_REST, screenHeight: 1080, style: style === 4 || style === 1 ? 4 : style >= 2 ? 2 : 0, followRecoil: (b[8] >> 7) & 1,
      dot: (b[13] >> 4) & 1, tStyle: (b[13] >> 7) & 1, outlineMode: (b[10] >> 3) & 1, r: rgb[0], g: rgb[1], b: rgb[2], a: useAlpha ? b[7] : 200,
      thickness: Math.max(1, Math.round((b[12] / 10) * k)), length: Math.round((b[14] / 10) * k), gap: Math.round((4 + i8(b[2]) / 10) * k),
      splitDistance: b[8] & 7, innerSplitAlpha: (b[10] >> 4) * 10, outerSplitAlpha: Math.max(30, (b[11] & 0xf) * 10), splitSizeRatio: (b[11] >> 4) * 10 });
  }
  // styles whose lines open when firing / when moving (their names in the game say « Dynamic »; 5 reacts to shots only)
  const CS_FIRE = [0, 1, 2, 5, 7]; const CS_MOVE = [0, 1, 2, 7];
  function shapeCs2(v, w) {
    const k = w.h / v.screenHeight; const px = (n) => Math.round(n * k);
    const t = Math.max(1, px(v.thickness)); const l = px(v.length); const a = v.a / 255;
    const open = Math.round(((CS_FIRE.includes(v.style) ? w.fire * SPREAD.fire : 0) + (CS_MOVE.includes(v.style) ? w.move * SPREAD.move : 0)) * (w.h / 1080));
    const gap = Math.max(-l, px(v.gap)); const lines = [];
    if (v.style !== 6 && l && a) {
      const split = px(v.splitDistance);
      if (v.style === 2 && open > split) {
        // « Dynamic Cross (Classic) »: past the split distance an inner part stays behind and the outer part goes on
        const outer = Math.floor(l * (v.splitSizeRatio / 100)); const inner = l - outer;
        if (inner && v.innerSplitAlpha) lines.push({ t, lh: inner, lv: inner, o: gap + split, a: a * (v.innerSplitAlpha / 100) });
        if (outer) lines.push({ t, lh: outer, lv: outer, o: gap + open + inner, a: a * (v.outerSplitAlpha / 100) });
      } else lines.push({ t, lh: l, lv: l, o: gap + open, a });
    }
    const dot = (v.dot || v.style === 6) && a ? { s: t, a } : null;
    return { color: '#' + hex2(v.r) + hex2(v.g) + hex2(v.b), lines, dot,
      outline: v.outlineMode && v.oa ? { t: 1, a: v.oa / 255, color: '#' + hex2(v.or) + hex2(v.og) + hex2(v.ob) } : null, tStyle: !!v.tStyle, partial: !CS_DRAWN.includes(v.style) };
  }

  /* ---------------- games without a share code ---------------- */
  // [name in the game (English), name in Blizzard's / Ubisoft's French patch notes or null, colour drawn in the preview]
  // Overwatch: the full colour list is not published; these are the names found in Blizzard's notes and in guides.
  const OW_COLORS = [['White', null, '#ffffff'], ['Green', null, '#00ff00'], ['Cyan', null, '#00ffff'], ['Gold', null, '#ffd700'], ['Violet', null, '#8f00ff'],
    ['Purple', null, '#a020f0'], ['Magenta', null, '#ff00ff'], ['Light Blue', null, '#7fc8ff'], ['Brown', 'Marron', '#8b5a2b'], ['Dark Red', 'Rouge foncé', '#a00000'],
    ['Light Red', 'Rouge clair', '#ff6b6b'], ['Light Purple', 'Violet clair', '#c9a0ff'], ['Gray', 'Gris', '#9a9a9a'], ['Teal', 'Bleu canard', '#008080']];
  const OW_TYPES = [['Default', null], ['Circle', null], ['Crosshairs', null], ['Circle and Crosshairs', null], ['Dot', null],
    ['Square', 'Carré'], ['Box', 'Encadré'], ['Line', 'Ligne'], ['Triwing', 'Trois branches'], ['Falloff', 'Atténuation']];
  const OW_DRAWN = [1, 2, 3, 4];
  // field: [min, max, default, decimals] — bounds seen in guides, Blizzard publishes none
  const OW_FIELDS = { type: [0, 9, 2, 0], acc: [0, 1, 1, 0], color: [0, OW_COLORS.length - 1, 1, 0], thick: [1, 15, 1, 1], rot: [0, 360, 0, 0], len: [0, 50, 10, 0], gap: [0, 100, 8, 0],
    op: [0, 100, 100, 0], oop: [0, 100, 50, 0], othick: [0, 10, 1, 1], oshift: [0, 10, 1, 1], dsize: [0, 10, 0, 1], dop: [0, 100, 100, 0], scale: [0, 1, 1, 0] };
  // R6: the 12 « Weapon Sight Colors » (names from one guide of February 2026; Ubisoft says « 12 colors »)
  const R6_COLORS = [['Default', 'Par défaut', '#ff2a2a'], ['Light Blue', null, '#7fd4ff'], ['Blue', null, '#2a6bff'], ['Turquoise', null, '#30d5c8'], ['Light Green', null, '#90ee90'],
    ['Green', null, '#00c000'], ['Yellow', null, '#ffe600'], ['Light Orange', null, '#ffb347'], ['Orange', null, '#ff7a00'], ['Pink', null, '#ff69b4'], ['White', null, '#ffffff'], ['Black', null, '#000000']];
  const R6_FIELDS = { color: [0, R6_COLORS.length - 1, 0, 0], op: [20, 100, 100, 0], cross: [0, 1, 1, 0], dot: [0, 1, 1, 0] };
  const APEX_FIELDS = { r: [0, 255, 0, 0], g: [0, 255, 255, 0], b: [0, 255, 255, 0] };
  const FN_FIELDS = { ret: [0, 1, 1, 0], spread: [0, 1, 0, 0], recoil: [0, 1, 0, 0] };
  // « Bureau »: Linkgeek draws this one itself, on the screen, in the screen's own pixels (no game menu behind it)
  const DK_TYPES = [['Cross', 'Croix'], ['Dot', 'Point'], ['Circle', 'Cercle'], ['Circle and cross', 'Cercle et croix']];
  const DK_FIELDS = { type: [0, 3, 0, 0], r: [0, 255, 0, 0], g: [0, 255, 255, 0], b: [0, 255, 0, 0], op: [0, 100, 100, 0], thick: [1, 20, 2, 0], len: [0, 80, 6, 0],
    gap: [-10, 80, 3, 0], tstyle: [0, 1, 0, 0], rot: [0, 90, 0, 0], ring: [2, 80, 10, 0], dot: [0, 1, 0, 0], dsize: [1, 20, 2, 0], dround: [0, 1, 0, 0], dop: [0, 100, 100, 0],
    ol: [0, 1, 1, 0], othick: [1, 6, 1, 0], oop: [0, 100, 100, 0], or: [0, 255, 0, 0], og: [0, 255, 0, 0], ob: [0, 255, 0, 0], dx: [-400, 400, 0, 0], dy: [-400, 400, 0, 0] };
  const OTHER = { overwatch: OW_FIELDS, apex: APEX_FIELDS, r6: R6_FIELDS, fortnite: FN_FIELDS, desktop: DK_FIELDS };
  const fill = (fields, v) => {
    const o = {};
    for (const k of Object.keys(fields)) {
      const [min, max, def, d] = fields[k]; const n = num(typeof v[k] === 'boolean' ? Number(v[k]) : v[k]);
      o[k] = n === null ? def : d ? Math.round(clamp(n, min, max) * 10) / 10 : clamp(Math.round(n), min, max);
    }
    return o;
  };
  /** The single shape every such game shared before: { color, a, t, l, o, dot, dotSize, outline, outlineT, tStyle }. */
  const isOld = (v) => !!cleanHex(v.color) || 'dotSize' in v || 'outlineT' in v; // a colour written #rrggbb: today's values hold an index
  function fromOld(game, v) {
    const color = cleanHex(v.color) || '#00ff00'; const a = dec(v.a, 0, 1, 1); const l = int(v.l, 0, 60, 8); const dot = bool(v.dot, 0);
    if (game === 'overwatch') {
      return { type: l ? 2 : 4, color: nearest(OW_COLORS, color), thick: int(v.t, 1, 20, 2), len: l, gap: int(v.o, 0, 60, 4) * 2, op: Math.round(a * 100),
        oop: bool(v.outline, 1) ? 100 : 0, othick: int(v.outlineT, 1, 6, 1), dsize: dot || !l ? int(v.dotSize, 1, 20, 2) : 0, dop: Math.round(a * 100) };
    }
    if (game === 'apex') { const [r, g, b] = rgbOf(color); return { r, g, b }; }
    if (game === 'r6') return { color: nearest(R6_COLORS, color), op: Math.round(a * 100) };
    if (game === 'desktop') {
      const [r, g, b] = rgbOf(color); const [or, og, ob] = rgbOf(cleanHex(v.outlineColor) || '#000000');
      return { type: l ? 0 : 1, r, g, b, op: Math.round(a * 100), thick: int(v.t, 1, 20, 2), len: l, gap: int(v.o, -10, 80, 3), tstyle: bool(v.tStyle, 0),
        dot: dot || !l ? 1 : 0, dsize: int(v.dotSize, 1, 20, 2), dop: Math.round(a * 100), ol: bool(v.outline, 0), othick: int(v.outlineT, 1, 6, 1), or, og, ob };
    }
    return {};
  }
  function cleanOther(game, v) {
    if (!v || typeof v !== 'object') return null;
    return fill(OTHER[game], isOld(v) ? fromOld(game, v) : v);
  }
  // a small cross that only carries the colour: these games draw their own reticle
  const sampleCross = (color, a) => ({ color, lines: [{ t: 2, lh: 8, lv: 8, o: 4, a }], dot: null, outline: null, tStyle: false, sample: true });
  function shapeDesktop(v) {
    const a = v.op / 100; const cross = v.type === 0 || v.type === 3; const ring = v.type === 2 || v.type === 3;
    const dot = v.type === 1 || v.dot;
    return { color: '#' + hex2(v.r) + hex2(v.g) + hex2(v.b), lines: cross && v.len && a ? [{ t: v.thick, lh: v.len, lv: v.len, o: v.gap, a }] : [],
      ring: ring && a ? { r: v.ring, t: v.thick, a } : null,
      dot: dot && v.dop ? { s: v.type === 1 ? Math.max(v.dsize, 1) : v.dsize, a: v.dop / 100, round: !!v.dround } : null,
      outline: v.ol && v.oop ? { t: v.othick, a: v.oop / 100, color: '#' + hex2(v.or) + hex2(v.og) + hex2(v.ob) } : null, tStyle: cross && !!v.tstyle, rot: v.rot || 0 };
  }
  function shapeOther(game, v, w) {
    if (game === 'desktop') return shapeDesktop(v);
    if (game === 'apex') return sampleCross('#' + hex2(v.r) + hex2(v.g) + hex2(v.b), 1);
    if (game === 'r6') return { color: R6_COLORS[v.color][2], lines: [], dot: { s: 4, a: v.op / 100, round: true }, outline: null, tStyle: false, sample: true };
    if (game === 'fortnite') return v.ret ? sampleCross('#ffffff', 1) : { color: '#ffffff', lines: [], dot: null, outline: null, tStyle: false, sample: true };
    // « Scale with Resolution »: on, the reticle grows with the screen; off, it stays in pixels
    const k = v.scale ? w.h / 1080 : 1; const px = (n) => Math.round(n * k);
    const a = v.op / 100; const t = Math.max(1, px(v.thick)); const cross = v.type === 2 || v.type === 3; const ring = v.type === 1 || v.type === 3;
    const gap = px(v.gap / 2) + (v.acc ? Math.round(w.fire * SPREAD.fire * (w.h / 1080)) : 0); const len = px(v.len); // « Show Accuracy »: opens while firing
    return { color: OW_COLORS[v.color][2], lines: cross && len && a ? [{ t, lh: len, lv: len, o: gap, a }] : [],
      ring: ring && a ? { r: Math.max(2, gap + t), t, a } : null,
      dot: v.dsize && v.dop ? { s: Math.max(1, px(v.dsize)), a: v.dop / 100, round: true } : null,
      outline: v.oop ? { t: Math.max(1, px(v.othick)), a: v.oop / 100, color: '#000000' } : null, tStyle: false, rot: v.rot, approx: true, partial: !OW_DRAWN.includes(v.type) };
  }

  /* ---------------- common ---------------- */
  function clean(game, v) { const f = formatOf(game); return !f ? null : f === 'valorant' ? cleanValorant(v) : f === 'cs2' ? cleanCs2(v) : cleanOther(f, v); }
  /** What to draw, in pixels of the game's screen. `sec` (Valorant only): 'p' primary, 'a' aiming down sights, 's' sniper
   *  scope dot. `opt` = { h: 1080 | 1440 | 2160 (the game's resolution), fire: 0–1, move: 0–1 (spread shown while held) }. */
  function shape(game, v0, sec, opt) {
    const v = clean(game, v0); if (!v) return null; const w = viewOf(opt);
    return game === 'valorant' ? shapeValorant(v, sec || 'p', w) : game === 'cs2' ? shapeCs2(v, w) : shapeOther(game, v, w);
  }
  /** Does this crosshair open when firing / when moving? { fire, move } — what the two « hold » buttons of the preview can show. */
  function dynamic(game, v0, sec) {
    const v = clean(game, v0); const no = { fire: false, move: false }; if (!v) return no;
    if (game === 'valorant') {
      if (sec === 's') return no;
      const p = sec === 'a' && vAdsOwn(v) ? v.a : v.p; const on = (n, sw, mul) => !!(p[n + 'b'] && p[n + sw] && p[n + mul]);
      return { fire: on('0', 'f', 'e') || on('1', 'f', 'e') || !!v.p.f, move: on('0', 'm', 's') || on('1', 'm', 's') };
    }
    if (game === 'cs2') return { fire: CS_FIRE.includes(v.style), move: CS_MOVE.includes(v.style) };
    if (game === 'overwatch') return { fire: !!v.acc, move: false };
    return no;
  }

  /* ---------------- is it visible on this background? ---------------- */
  const lin = (c) => { const x = c / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const luminance = (hex) => { const [r, g, b] = rgbOf(hex); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
  /** WCAG contrast ratio of two colours: 1 (the same) to 21 (black on white). */
  const contrast = (a, b) => { const x = luminance(a); const y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const over = (fg, a, bg) => { const f = rgbOf(fg); const b = rgbOf(bg); return '#' + f.map((c, i) => hex2(c * a + b[i] * (1 - a))).join(''); };
  // Colour-vision simulation: the usual simplified 3×3 matrices, applied to sRGB values. An approximation, said as such.
  const VISION = { protan: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758], deutan: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7], tritan: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525] };
  /** A colour as someone with this colour vision sees it ('protan' | 'deutan' | 'tritan'; anything else: unchanged). */
  const seenAs = (hex, kind) => {
    const m = VISION[kind]; const [r, g, b] = rgbOf(hex); if (!m) return '#' + hex2(r) + hex2(g) + hex2(b);
    return '#' + [0, 3, 6].map((i) => hex2(m[i] * r + m[i + 1] * g + m[i + 2] * b)).join('');
  };
  const VISIBLE = 3; // WCAG 2.1, 1.4.11: a graphic that must be seen needs at least 3:1 against what is next to it
  /** How a drawn crosshair (a `shape`) stands out on a background colour: { ratio, ok, by } — `by` is 'outline' when its
   *  own colour is too close to the background and only a solid outline keeps it readable. null: nothing is drawn. */
  function visibility(s, bg, kind) {
    if (!s) return null;
    const a = Math.max(0, ...s.lines.map((l) => l.a), s.dot ? s.dot.a : 0, s.ring ? s.ring.a : 0); if (!a) return null;
    const ratio = contrast(seenAs(over(s.color, a, bg), kind), seenAs(bg, kind));
    const edge = s.outline && s.outline.a >= 0.5 ? contrast(seenAs(s.color, kind), seenAs(s.outline.color, kind)) : 0;
    return { ratio: Math.round(ratio * 10) / 10, ok: ratio >= VISIBLE || edge >= VISIBLE, by: ratio >= VISIBLE ? 'color' : edge >= VISIBLE ? 'outline' : null };
  }
  /** The share code the game imports, or null for a game that has none. */
  function encode(game, v) { return game === 'valorant' ? encodeValorant(v) : game === 'cs2' ? encodeCs2(v) : null; }
  /** Reads a pasted code: { game: 'valorant' | 'cs2', v, legacy } or null. */
  function decode(text) {
    const code = String(text || '').trim().replace(/^["'`\s]+|["'`\s]+$/g, '');
    if (!code || code.length > 600) return null;
    if (CS_RE.test(code)) { const v = decodeCs2New(code); return v ? { game: 'cs2', v, legacy: false } : null; }
    if (CSGO_RE.test(code)) { const v = decodeCsgoLegacy(code); return v ? { game: 'cs2', v, legacy: true } : null; }
    if (/^0(;|$)/.test(code)) { const v = decodeValorant(code); return v ? { game: 'valorant', v, legacy: false } : null; }
    return null;
  }
  /** A starting crosshair for a game: a small static green cross where the game lets you draw one. */
  function defaults(game) {
    if (game === 'valorant') return cleanValorant({ p: { c: 1, h: 1, f: 0, '0t': 2, '0l': 6, '0o': 3, '0a': 1, '0f': 0, '1b': 0 } });
    if (game === 'cs2') return cleanCs2({ style: 4, followRecoil: 0, outlineMode: 0 });
    return clean(game, {});
  }
  /** Carries a crosshair to another game: same look (colour, main lines, dot, outline) as far as that game allows. */
  function convert(from, v, to) {
    if (!formatOf(to)) return null;
    if (from === to) return clean(to, v);
    return fromShape(shape(from, v), to);
  }
  /** The crosshair of game `to` that draws the shape `s` (pixels on a 1080-line screen), as closely as that game allows. */
  function fromShape(s, to) {
    if (!s || !formatOf(to)) return null;
    const ln = s.lines[0] || null; const rgb = rgbOf(s.color);
    if (to === 'valorant') {
      const named = V_COLORS.indexOf(s.color); // one of the game's own colours when it is exactly that one
      return cleanValorant({ p: { ...(named >= 0 ? { c: named } : { c: 8, b: 1, u: s.color.slice(1) + 'FF' }), h: s.outline ? 1 : 0, t: s.outline ? s.outline.t : 1, o: s.outline ? s.outline.a : 0.5,
        d: s.dot ? 1 : 0, z: s.dot ? s.dot.s : 2, a: s.dot ? s.dot.a : 1, f: 0, '0b': ln ? 1 : 0, '0t': ln ? ln.t : 2, '0l': ln ? ln.lh : 6, '0o': ln ? Math.max(0, ln.o) : 3,
        '0a': ln ? ln.a : 1, '0f': 0, '1b': 0 } });
    }
    const alpha = ln ? ln.a : s.dot ? s.dot.a : 1;
    if (to === 'cs2') {
      return cleanCs2({ style: ln ? 4 : 6, followRecoil: 0, r: rgb[0], g: rgb[1], b: rgb[2], a: Math.round(alpha * 255), thickness: ln ? ln.t : s.dot ? s.dot.s : 2, length: ln ? ln.lh : 0,
        gap: ln ? ln.o : 0, dot: s.dot ? 1 : 0, tStyle: s.tStyle ? 1 : 0, outlineMode: s.outline ? 1 : 0 });
    }
    if (to === 'desktop') {
      const oc = rgbOf((s.outline && cleanHex(s.outline.color)) || '#000000');
      return clean(to, { type: ln ? (s.ring ? 3 : 0) : s.ring ? 2 : 1, r: rgb[0], g: rgb[1], b: rgb[2], op: Math.round(alpha * 100), thick: ln ? ln.t : s.ring ? s.ring.t : 2, len: ln ? ln.lh : 0,
        gap: ln ? ln.o : 3, tstyle: s.tStyle ? 1 : 0, rot: s.rot || 0, ring: s.ring ? Math.round(s.ring.r) : 10, dot: s.dot ? 1 : 0, dsize: s.dot ? Math.round(s.dot.s) : 2, dround: s.dot && s.dot.round ? 1 : 0,
        dop: s.dot ? Math.round(s.dot.a * 100) : 100, ol: s.outline ? 1 : 0, othick: s.outline ? Math.round(s.outline.t) : 1, oop: s.outline ? Math.round(s.outline.a * 100) : 100, or: oc[0], og: oc[1], ob: oc[2] });
    }
    return clean(to, { color: s.color, a: alpha, t: ln ? ln.t : 2, l: ln ? ln.lh : 0, o: ln ? Math.max(0, ln.o) : 0, dot: s.dot ? 1 : 0, dotSize: s.dot ? s.dot.s : 2,
      outline: s.outline ? 1 : 0, outlineT: s.outline ? s.outline.t : 1, tStyle: s.tStyle ? 1 : 0 });
  }

  /**
   * A conversion and what it could not carry: { v, lost: [codes] }. Valorant and CS2 do not draw their crosshairs the
   * same way, so this is approximate by nature — the page always says so and lists `lost`:
   *   outer (second line group) · errors (opens when firing / moving) · sections (ADS and sniper crosshairs) ·
   *   outlineThick · vlen (separate vertical length) · dotSize · shape (a form Linkgeek does not draw) ·
   *   dynamic · tstyle · recoil · outlineHalf · outlineColor · overlap (negative gap) · limited (the game offers less).
   */
  function convertInfo(from, v0, to) {
    const v = clean(from, v0); const out = convert(from, v, to);
    if (!v || !out) return null;
    const lost = []; const add = (k, on) => { if (on && !lost.includes(k)) lost.push(k); };
    if (from !== to) {
      const s = shape(from, v) || { lines: [] }; const dyn = dynamic(from, v, 'p');
      if (from === 'valorant') {
        add('outer', s.lines.length > 1); add('errors', dyn.fire || dyn.move);
        add('sections', vAdsOwn(v) || JSON.stringify(v.s) !== JSON.stringify(defaults('valorant').s));
        add('vlen', !!s.lines[0] && s.lines[0].lv !== s.lines[0].lh);
        add('outlineThick', to === 'cs2' && !!s.outline && s.outline.t > 1);
        add('dotSize', to === 'cs2' && !!s.dot && !!s.lines[0] && s.dot.s !== s.lines[0].t);
      }
      if (from === 'cs2') {
        add('shape', !CS_DRAWN.includes(v.style)); add('dynamic', dyn.fire || dyn.move);
        add('tstyle', !!v.tStyle && to !== 'cs2'); add('recoil', !!v.followRecoil);
        add('outlineHalf', v.outlineMode === 2); add('outlineColor', v.outlineMode > 0 && (v.or || v.og || v.ob) > 0);
        add('overlap', !!s.lines[0] && s.lines[0].o < 0);
      }
      add('limited', to !== 'valorant' && to !== 'cs2');
    }
    return { v: out, lost };
  }

  /* ---------------- « Surprends-moi » ---------------- */
  // colours that read on most maps; the shapes are the families players really use (dot, small cross, classic, plus, wide gap, T)
  const LOOK_COLORS = ['#00ff00', '#00ffff', '#ff00ff', '#ffff00', '#ffffff', '#ff0000', '#7fff00', '#ff8800', '#ff6ec7', '#40e0d0'];
  const LOOKS = ['dot', 'small', 'small', 'classic', 'classic', 'plus', 'wide', 'tee'];
  /** A crosshair drawn at random for `game` (`rnd` = Math.random by default; pass a seeded one to get the same again). */
  function random(game, rnd = Math.random) {
    if (!formatOf(game)) return null;
    const pick = (a) => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))];
    const n = (min, max) => min + Math.min(max - min, Math.floor(rnd() * (max - min + 1)));
    const kind = pick(LOOKS); const color = pick(LOOK_COLORS);
    const line = (t, l, o) => ({ t, lh: l, lv: l, o, a: 1 });
    const ln = kind === 'dot' ? null : kind === 'small' ? line(n(1, 2), n(2, 4), n(1, 2)) : kind === 'classic' ? line(2, n(5, 7), n(2, 4))
      : kind === 'plus' ? line(n(1, 2), n(3, 6), 0) : kind === 'wide' ? line(n(1, 2), n(3, 5), n(4, 6)) : line(2, n(4, 6), n(2, 3));
    const dotted = rnd() < 0.4; const outlined = rnd() < 0.7;
    const dot = kind === 'dot' ? { s: n(2, 4), a: 1 } : (kind === 'wide' || kind === 'small') && dotted ? { s: ln.t, a: 1 } : null;
    return fromShape({ color, lines: ln ? [ln] : [], dot, outline: outlined ? { t: 1, a: 1, color: '#000000' } : null, tStyle: kind === 'tee' }, game);
  }

  /** The crosshair as an SVG picture: `box` screen pixels wide, each crosshair pixel drawn `zoom` pixels wide. */
  function svg(s, box = 96, zoom = 2, cls = '') {
    if (!s) return '';
    const c = box / 2; const z = zoom; const rects = []; const rounds = [];
    const arm = (x, y, w, h, a) => { if (w > 0 && h > 0) rects.push([x, y, w, h, a]); };
    for (const ln of s.lines) {
      const t = ln.t * z; const o = ln.o * z; const lh = ln.lh * z; const lv = ln.lv * z;
      arm(c + o, c - t / 2, lh, t, ln.a); arm(c - o - lh, c - t / 2, lh, t, ln.a);
      arm(c - t / 2, c + o, t, lv, ln.a); if (!s.tStyle) arm(c - t / 2, c - o - lv, t, lv, ln.a * (ln.ta === undefined ? 1 : ln.ta));
    }
    if (s.ring) rounds.push([s.ring.r * z, s.ring.t * z, s.ring.a]);
    if (s.dot && s.dot.round) rounds.push([(s.dot.s * z) / 2, 0, s.dot.a]);
    else if (s.dot) arm(c - (s.dot.s * z) / 2, c - (s.dot.s * z) / 2, s.dot.s * z, s.dot.s * z, s.dot.a);
    const n = (v) => Math.round(v * 100) / 100;
    const e = s.outline ? s.outline.t * z : 0;
    const round = ([r, w, a], color, grow) => (w
      ? `<circle cx="${c}" cy="${c}" r="${n(r)}" fill="none" stroke="${color}" stroke-width="${n(w + 2 * grow)}" stroke-opacity="${n(a)}"/>`
      : `<circle cx="${c}" cy="${c}" r="${n(r + grow)}" fill="${color}" fill-opacity="${n(a)}"/>`);
    const ol = s.outline ? rects.map(([x, y, w, h]) => `<rect x="${n(x - e)}" y="${n(y - e)}" width="${n(w + 2 * e)}" height="${n(h + 2 * e)}" fill="${s.outline.color}" fill-opacity="${n(s.outline.a)}"/>`).join('')
      + rounds.map((r) => round([r[0], r[1], s.outline.a], s.outline.color, e)).join('') : '';
    const body = rects.map(([x, y, w, h, a]) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${s.color}" fill-opacity="${n(a)}"/>`).join('') + rounds.map((r) => round(r, s.color, 0)).join('');
    const inner = s.rot ? `<g transform="rotate(${n(s.rot)} ${c} ${c})">${ol}${body}</g>` : ol + body;
    return `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 ${box} ${box}" width="${box}" height="${box}" shape-rendering="${rounds.length || s.rot ? 'geometricPrecision' : 'crispEdges'}" aria-hidden="true">${inner}</svg>`;
  }

  /** Half-width of a drawing, in crosshair pixels. */
  function extent(s) {
    let e = s.dot ? s.dot.s / 2 : 0;
    if (s.ring) e = Math.max(e, s.ring.r + s.ring.t / 2);
    for (const ln of s.lines) e = Math.max(e, ln.o + Math.max(ln.lh, ln.lv), ln.t / 2);
    return (s.rot ? e * 1.42 : e) + (s.outline ? s.outline.t : 0);
  }
  /** A picture to export: a standalone SVG on a transparent square of `size` pixels, the crosshair as large as a whole zoom allows
   *  (every crosshair pixel stays a sharp square). null when Linkgeek does not draw this crosshair (the game draws its own reticle). */
  function exportSvg(game, v, size = 512, sec) {
    const s = shape(game, v, sec); if (!s || s.sample || (!s.lines.length && !s.dot && !s.ring)) return null;
    const box = Math.max(64, Math.min(2048, Math.round(Number(size) || 512)));
    const zoom = Math.max(1, Math.floor((box * 0.8) / (2 * Math.max(1, extent(s)))));
    return { svg: svg(s, box, zoom).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"').replace(' aria-hidden="true"', ''), box, zoom };
  }

  /* ---------------- sharing in the Linkgeek chat ---------------- */
  // One chat message, whole text: [[viseur:<game>:<name>:<payload>]] — payload = the game's share code, or for a game
  // without one its values in a fixed order after a short tag (o1 Overwatch, a1 Apex, r1 R6, f1 Fortnite).
  // "g1;…" is the payload of messages sent before each game had its own values: still read.
  const TOKEN_RE = /^\[\[viseur:([a-z0-9]{2,12}):([^:\[\]|\n]{1,24}):([0-9A-Za-z.;#-]{1,420})\]\]$/;
  const TOKEN_MAX = 480;
  const TAGS = { overwatch: 'o1', apex: 'a1', r6: 'r1', fortnite: 'f1', desktop: 'd1' };
  function token(name, game, v0) {
    const v = clean(game, v0); const nm = cleanName(name); if (!v || !nm) return null;
    const payload = hasCode(game) ? encode(game, v) : [TAGS[game], ...Object.keys(OTHER[game]).map((k) => v[k])].join(';');
    const fits = (t) => t.length <= TOKEN_MAX && TOKEN_RE.test(t);
    let text = `[[viseur:${game}:${nm}:${payload}]]`;
    if (!fits(text) && game === 'valorant') text = `[[viseur:${game}:${nm}:${encodeValorant(v, true)}]]`; // without the ADS / sniper sections
    return fits(text) ? text : null;
  }
  function parseToken(text) {
    const m = TOKEN_RE.exec(String(text || '').trim()); if (!m) return null;
    const game = m[1]; const name = cleanName(m[2]);
    if (!name || !formatOf(game)) return null;
    if (hasCode(game)) { const d = decode(m[3]); return d && d.game === game ? { game, name, v: d.v } : null; }
    const p = m[3].split(';');
    if (p[0] === 'g1') {
      if (p.length !== 11 || !cleanHex(p[1])) return null;
      const v = clean(game, { color: '#' + p[1], a: p[2], t: p[3], l: p[4], o: p[5], dot: p[6], dotSize: p[7], outline: p[8], outlineT: p[9], tStyle: p[10] });
      return v ? { game, name, v } : null;
    }
    const keys = Object.keys(OTHER[game]);
    if (p[0] !== TAGS[game] || p.length !== keys.length + 1 || p.slice(1).some((x) => num(x) === null)) return null;
    const src = {}; keys.forEach((k, i) => { src[k] = p[i + 1]; });
    return { game, name, v: clean(game, src) };
  }

  /** The payload alone (what the gallery stores) and back: the share code, or the values of a game without one. */
  const pack = (game, v) => { const t = formatOf(game) ? token('x', game, v) : null; return t ? t.slice(('[[viseur:' + game + ':x:').length, -2) : null; };
  const unpack = (game, p) => { const r = formatOf(game) ? parseToken('[[viseur:' + game + ':x:' + String(p) + ']]') : null; return r ? r.v : null; };

  return { DK_TYPES, DK_FIELDS, exportSvg, extent, pack, unpack, TAG_MAX, TAG_LEN, cleanTags, convertInfo, random, NAME_MAX, FORMATS, V_KEYS, V_GLOBAL, V_SNIPER, V_COLORS, V_COLOR_NAMES, CS_FIELDS, CS_DRAWN, OW_COLORS, OW_TYPES, OW_DRAWN, OW_FIELDS, R6_COLORS, R6_FIELDS, APEX_FIELDS, FN_FIELDS, TOKEN_MAX,
    SCREENS, SPREAD, VISION, VISIBLE,
    cleanName, cleanHex, formatOf, hasCode, clean, shape, dynamic, encode, decode, defaults, convert, svg, token, parseToken, contrast, seenAs, visibility };
});
