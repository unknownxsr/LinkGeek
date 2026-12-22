// Crop and zoom of the profile photo and banner (src/crop.js): node --test test   (from the project folder)
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/crop');

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.01, `${msg || ''} ${a} ≠ ${b}`);
const nearRect = (r, x, y, w, h) => { near(r.x, x, 'x'); near(r.y, y, 'y'); near(r.w, w, 'w'); near(r.h, h, 'h'); };

test('at the start: the whole height or width, centred, like the old automatic crop', () => {
  nearRect(C.rect(C.start(1600, 1000, 250, 250)), 300, 0, 1000, 1000);
  nearRect(C.rect(C.start(1000, 1600, 250, 250)), 0, 300, 1000, 1000);
  nearRect(C.rect(C.start(1600, 1000, 560, 140)), 0, 300, 1600, 400);
});

test('dragging moves the picture with the pointer and never shows an empty border', () => {
  const s = C.start(1600, 1000, 250, 250); // 1 screen pixel = 4 pixels of the picture
  nearRect(C.rect(C.move(s, 50, 0)), 100, 0, 1000, 1000);
  nearRect(C.rect(C.move(s, 5000, 5000)), 0, 0, 1000, 1000);
  nearRect(C.rect(C.move(s, -5000, -5000)), 600, 0, 1000, 1000);
});

test('zoom: limits, and the point under the pointer stays still', () => {
  const s = C.start(1600, 1000, 250, 250);
  nearRect(C.rect(C.zoomTo(s, 2)), 550, 250, 500, 500);
  assert.equal(C.zoomTo(s, 0.2).z, 1);
  assert.equal(C.zoomTo(s, 99).z, C.MAX_ZOOM);
  assert.equal(C.zoomTo(s, NaN).z, 1);
  const at = (st, px, py) => [st.cx + px / C.scaleOf(st), st.cy + py / C.scaleOf(st)];
  const before = at(s, 60, -40);
  const after = at(C.zoomTo(s, 3, 60, -40), 60, -40);
  near(before[0], after[0]); near(before[1], after[1]);
});

test('zooming out again near an edge stays inside the picture', () => {
  let s = C.move(C.zoomTo(C.start(1600, 1000, 250, 250), 5), -9999, -9999);
  s = C.zoomTo(s, 1);
  nearRect(C.rect(s), 600, 0, 1000, 1000);
});

test('any picture, any gesture: the crop has the shape of the frame and stays in the picture', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 300; n++) {
    const [fw, fh] = n % 2 ? [264, 264] : [560, 140];
    let s = C.start(1 + Math.floor(rnd() * 6000), 1 + Math.floor(rnd() * 6000), fw, fh);
    for (let i = 0; i < 12; i++) s = rnd() < 0.5 ? C.move(s, (rnd() - 0.5) * 900, (rnd() - 0.5) * 900) : C.zoomTo(s, rnd() * 7, (rnd() - 0.5) * fw, (rnd() - 0.5) * fh);
    const r = C.rect(s);
    assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= s.iw + 1e-6 && r.y + r.h <= s.ih + 1e-6, JSON.stringify({ s, r }));
    assert.ok(Math.abs(r.w / r.h - fw / fh) < 1e-6, 'shape');
  }
});

test('the window was resized: same place, same zoom', () => {
  const s = C.zoomTo(C.start(1600, 1000, 560, 140), 2, 80, 10);
  const a = C.rect(s);
  const b = C.rect(C.clamp({ ...s, fw: 480, fh: 120 }));
  nearRect(b, a.x, a.y, a.w, a.h);
});

test('animated pictures are recognised', () => {
  const head = [...Buffer.from('GIF89a'), 1, 0, 1, 0, 0, 0, 0];
  const frame = [0x21, 0xf9, 4, 0, 10, 0, 0, 0, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0];
  assert.equal(C.animated(Uint8Array.from([...head, ...frame, 0x3b])), false);
  assert.equal(C.animated(Uint8Array.from([...head, ...frame, ...frame, 0x3b])), true);
  const webp = (flags) => Uint8Array.from([...Buffer.from('RIFF'), 0, 0, 0, 0, ...Buffer.from('WEBPVP8X'), 10, 0, 0, 0, flags, 0, 0, 0]);
  assert.equal(C.animated(webp(0x10)), false);
  assert.equal(C.animated(webp(0x12)), true);
  const png = (type) => Uint8Array.from([0x89, ...Buffer.from('PNG'), 13, 10, 26, 10, 0, 0, 0, 2, ...Buffer.from('IHDR'), 0, 0, 0, 0, 0, 0, 0, 0, 0, 8, ...Buffer.from(type), 0, 0, 0, 0]);
  assert.equal(C.animated(png('IDAT')), false);
  assert.equal(C.animated(png('acTL')), true);
  assert.equal(C.animated(Uint8Array.from([0xff, 0xd8, 0xff])), false);
  assert.equal(C.animated(new Uint8Array(0)), false);
});
