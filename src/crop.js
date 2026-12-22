/**
 * Crop and zoom of a picture (profile photo and banner): the maths only. Used by the window
 * (renderer/crop-ui.js) and the tests.
 *
 * A fixed frame (fw × fh, screen pixels) over a picture (iw × ih, its own pixels). `cx, cy` is the point of
 * the picture shown at the centre of the frame, `z` the zoom: at 1 the picture just covers the frame, so
 * the frame never shows an empty border.
 */
(function (root) {
  'use strict';
  const MAX_ZOOM = 5;

  /** Screen pixels for one pixel of the picture. */
  const scaleOf = (s) => Math.max(s.fw / s.iw, s.fh / s.ih) * s.z;

  function clamp(s) {
    const z = Math.min(MAX_ZOOM, Math.max(1, Number(s.z) || 1));
    const k = scaleOf({ ...s, z });
    const inside = (v, half, size) => Math.max(half, Math.min(size - half, v));
    return { ...s, z, cx: inside(s.cx, s.fw / k / 2, s.iw), cy: inside(s.cy, s.fh / k / 2, s.ih) };
  }

  const start = (iw, ih, fw, fh) => clamp({ iw, ih, fw, fh, z: 1, cx: iw / 2, cy: ih / 2 });

  /** The picture follows the pointer: dx, dy in screen pixels. */
  function move(s, dx, dy) {
    const k = scaleOf(s);
    return clamp({ ...s, cx: s.cx - dx / k, cy: s.cy - dy / k });
  }

  /** Zoom keeping still the point under the pointer (px, py: screen pixels from the centre of the frame). */
  function zoomTo(s, z, px = 0, py = 0) {
    const n = Math.min(MAX_ZOOM, Math.max(1, Number(z) || 1));
    const a = scaleOf(s);
    const b = scaleOf({ ...s, z: n });
    return clamp({ ...s, z: n, cx: s.cx + px / a - px / b, cy: s.cy + py / a - py / b });
  }

  /** The part of the picture inside the frame, in pixels of the picture. */
  function rect(s) {
    const k = scaleOf(s);
    const w = Math.min(s.iw, s.fw / k);
    const h = Math.min(s.ih, s.fh / k);
    return { x: Math.max(0, Math.min(s.iw - w, s.cx - w / 2)), y: Math.max(0, Math.min(s.ih - h, s.cy - h / 2)), w, h };
  }

  /** Animated GIF, WebP or PNG? A crop is a still picture: the player must be told. */
  function animated(b) {
    const txt = (i, n) => String.fromCharCode(...b.slice(i, i + n));
    if (txt(0, 4) === 'GIF8') {
      let frames = 0;
      for (let i = 13; i < b.length - 8; i++) {
        // graphic control extension, then an image or another extension: one per frame
        if (b[i] === 0x21 && b[i + 1] === 0xf9 && b[i + 2] === 4 && b[i + 7] === 0 && (b[i + 8] === 0x2c || b[i + 8] === 0x21) && ++frames > 1) return true;
      }
      return false;
    }
    if (txt(0, 4) === 'RIFF' && txt(8, 8) === 'WEBPVP8X') return !!(b[20] & 2);
    if (txt(1, 3) === 'PNG') {
      for (let i = 8; i + 8 <= b.length;) {
        const type = txt(i + 4, 4);
        if (type === 'acTL') return true;
        if (type === 'IDAT') return false;
        i += 12 + (((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0);
      }
    }
    return false;
  }

  const api = { MAX_ZOOM, scaleOf, clamp, start, move, zoomTo, rect, animated };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Crop = api;
})(typeof window !== 'undefined' ? window : globalThis);
