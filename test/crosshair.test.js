// Crosshair tests: node --test test   (from the project folder)
// Share codes below are real ones: CS2 vectors from akiver/csgo-sharecode's tests, Valorant codes exported by the game.
const test = require('node:test');
const assert = require('node:assert/strict');
const XH = require('../src/crosshair');
const XHS = require('../src/crosshair-spec');
const { Competitive } = require('../src/competitive');

const VALORANT = [
  '0;P;c;5;h;0;f;0;0t;1;0l;5;0o;1;0a;1;0f;0;1t;3;1l;3;1o;2;1a;0.3;1m;0;1f;0',
  '0;P;c;8;u;2B00FFFF;b;1;f;0;0t;1;0l;2;0o;2;0a;1;0f;0;1b;0',
  '0;P;c;8;u;000000FF;t;3;o;0.08;d;1;b;1;z;3;a;0.57;f;0;0t;1;0o;0;0a;0.7;0f;0;1t;3;1l;3;1v;3;1o;0;1a;0.3;1m;0;1f;0',
  '0;s;1;P;c;7;o;1;d;1;0b;0;1b;0;S;c;5;s;0.64;o;1',
  '0;p;0;c;1;s;1;P;o;1;f;0;m;1;0t;1;0l;3;0a;1;0f;0;1b;0;A;c;7;h;0;d;1;z;3;m;1;0t;3;0l;2;0o;0;0a;0.5;0f;0;1b;0;S;s;0.5;o;1',
  '0;P;h;0;d;1;f;0;0l;4;0v;3;0g;1;0o;0;0a;1;0f;0;1t;0;1l;0;1o;0;1a;0;1m;0;1f;0',
  '0;P;c;5;h;0;f;0;0l;4;0o;2;0a;1;0f;0;1b;0',
  '0',
  // real codes with a Primary, an ADS and / or a Sniper section (prosettings.net, genesy/crosshair-codes, community list)
  '0;p;0;s;1;P;c;5;h;0;d;1;z;1;f;0;m;1;0t;1;0l;2;0o;1;0a;1;0e;0.847;1b;0;A;o;1;d;1;z;3;f;0;s;0;0b;0;1b;0;S;c;0;s;0.7;o;0.7',
  '0;p;0;c;1;s;1;P;c;5;u;00DD00FF;h;0;f;0;m;1;0l;4;0v;3;0o;1;0a;0.317;0f;0;1l;3;1o;1;1a;0.616;1m;0;1f;0;A;c;4;o;0.515;m;1;0t;1;0l;3;0v;3;0o;1;0a;1;0f;0;1b;0;S;c;1;o;1',
  '0;p;0;s;1;P;c;4;u;420690FF;o;1;f;0;0t;1;0l;2;0v;3;0o;2;0a;1;0f;0;1b;0;A;o;1;d;1;0l;0;0o;2;0a;1;1b;0',
  '0;s;1;P;u;000000FF;o;0;d;1;z;1;f;0;0t;1;0l;3;0v;2;0g;1;0o;0;0a;1;0f;0;1b;0;S;c;5;t;000000FF;s;2.204;o;1',
  '0;s;1;P;o;1;d;1;f;0;0b;0;1b;0;S;d;0',
  '0;s;1;P;h;0;d;1;z;1;m;1;0t;1;0l;3;0v;2;0g;1;0o;2;0a;1;0e;0.319;1t;0;1l;0;1o;0;1a;0;1m;0;1e;3;S;s;0.677;o;1',
  '0;s;1;P;u;000000FF;o;1;f;0;0l;3;0a;1;0f;0;1b;0;S;b;1;c;8;t;00008BFF',
  '0;p;0;c;1;s;1;P;c;7;u;7093DBFF;o;0.094;f;0;m;1;0t;1;0l;4;0v;14;0o;0;0a;1;0e;0.214;1t;3;1o;1;1a;1;1m;0;1e;0.206;A;c;8;u;7093DBFF;d;1;b;1;0b;0;1b;0;S;b;1;c;8;t;7093DBFF;s;0.738;o;1',
  '0;s;1;P;c;1;u;000000FF;o;0;d;1;0t;6;0l;1;0v;0;0o;0;0a;1;0m;1;0f;0;0s;0.02;1b;0;S;s;0.762;o;1',
  '0;p;0;c;1;s;1;P;c;8;u;000000FF;h;0;b;1;f;0;m;1;0l;2;0v;3;0o;1;0a;1;0f;0;1b;0;A;c;8;u;000000FF;h;0;b;1;f;0;s;0;0l;3;0o;0;0a;1;0f;0;1b;0;S;c;6;s;0.982',
];

test('Valorant: a real code read then written comes back identical', () => {
  for (const code of VALORANT) {
    const d = XH.decode(code);
    assert.ok(d, code);
    assert.equal(d.game, 'valorant');
    assert.equal(XH.encode('valorant', d.v), code);
    assert.deepEqual(XH.decode(XH.encode('valorant', d.v)).v, d.v);
  }
});

test('Valorant: values, defaults and colours are read correctly', () => {
  const a = XH.decode(VALORANT[0]).v.p;
  assert.deepEqual([a.c, a.h, a.f, a['0t'], a['0l'], a['0o'], a['0a'], a['0f']], [5, 0, 0, 1, 5, 1, 1, 0]);
  assert.deepEqual([a['1b'], a['1t'], a['1l'], a['1o'], a['1a'], a['1m'], a['1f']], [1, 3, 3, 2, 0.3, 0, 0]);
  assert.deepEqual([a.d, a.z, a.a, a.t, a.o], [0, 2, 1, 1, 0.5], 'defaults of the keys left out');
  const s = XH.shape('valorant', XH.decode(VALORANT[0]).v);
  assert.equal(s.color, '#00ffff');
  assert.equal(s.outline, null);
  assert.deepEqual(s.lines, [{ t: 1, lh: 5, lv: 5, o: 1, a: 1 }, { t: 3, lh: 3, lv: 3, o: 2, a: 0.3 }]);
  const custom = XH.shape('valorant', XH.decode(VALORANT[1]).v);
  assert.equal(custom.color, '#2b00ff');
  assert.deepEqual(custom.outline, { t: 1, a: 0.5, color: '#000000' });
  assert.equal(custom.lines.length, 1, 'outer lines hidden');
  const dotOnly = XH.shape('valorant', XH.decode(VALORANT[3]).v);
  assert.deepEqual([dotOnly.color, dotOnly.lines.length, dotOnly.dot], ['#ff0000', 0, { s: 2, a: 1 }]);
  const unlinked = XH.shape('valorant', XH.decode(VALORANT[5]).v);
  assert.deepEqual(unlinked.lines, [{ t: 2, lh: 4, lv: 3, o: 0, a: 1 }], 'vertical length of its own, invisible outer lines dropped');
  const stale = XH.shape('valorant', XH.decode('0;P;c;5;u;420690FF;h;0').v);
  assert.equal(stale.color, '#00ffff', 'a leftover custom colour is ignored when a preset is chosen');
  // the ADS and sniper sections are read into their own values
  const three = XH.decode(VALORANT[4]).v;
  assert.deepEqual([three.a.c, three.a.h, three.a.d, three.a.z, three.a.m, three.a['0t'], three.a['0l'], three.a['0o'], three.a['0a'], three.a['0f'], three.a['1b']], [7, 0, 1, 3, 1, 3, 2, 0, 0.5, 0, 0]);
  assert.deepEqual(three.s, { d: 1, b: 0, c: 7, t: 'FFFFFFFF', s: 0.5, o: 1 }, 'sniper dot: red and 0.75 opacity unless the code says otherwise');
  assert.deepEqual(XH.decode(VALORANT[4]).v.g, { p: 0, c: 1, s: 1 });
});

test('Valorant: a code in any order or with needless keys is accepted and tidied, bad ones are refused', () => {
  const d = XH.decode('0;P;0l;4;c;5;h;0;d;0;0o;2;0a;1;0f;0;1b;0;f;0');
  assert.equal(XH.encode('valorant', d.v), '0;P;c;5;h;0;f;0;0l;4;0o;2;0a;1;0f;0;1b;0');
  assert.equal(XH.decode(' "0;P;c;1" ').v.p.c, 1, 'quotes and spaces around a pasted code');
  assert.equal(XH.decode('0;P;0l;99;t;0;0a;7').v.p['0l'], 20, 'values are kept inside the game\'s range');
  for (const bad of ['', '1;P;c;5', '0;P;c', '0;P;c;5;<script>;1', '0;x;1;P;c;5', 'hello', '0;P;P;c;1', null]) assert.equal(XH.decode(bad), null, String(bad));
});

const CS2 = {
  CSvbPubOq37zTGqtsPTP5QTrp5CB4xFXiKRLfzJsm49ZRe: { style: 2, followRecoil: 0, dot: 1, tStyle: 0, outlineMode: 0, r: 255, g: 0, b: 0, a: 255, or: 0, og: 0, ob: 0, oa: 255,
    gap: 0, length: 5, thickness: 1, spreadLimit: 181, splitDistance: 3, innerSplitAlpha: 100, outerSplitAlpha: 35, splitSizeRatio: 0, screenHeight: 768, scopeDotScale: 100, scopeDotUseColor: 0 },
  CSAB6Oby2JUDOrBRy4jRcsR6JOQdhbszKF9GuKQGhKVwAc: { style: 9, followRecoil: 1, dot: 0, tStyle: 1, outlineMode: 2, r: 10, g: 20, b: 30, a: 200, or: 40, og: 50, ob: 60, oa: 128,
    gap: -7, length: 255, thickness: 12, spreadLimit: 64, splitDistance: 127, innerSplitAlpha: 29, outerSplitAlpha: 97, splitSizeRatio: 63, screenHeight: 1440, scopeDotScale: 200, scopeDotUseColor: 1 },
};

test('CS2: codes written by the game are read exactly and written back identical', () => {
  for (const [code, want] of Object.entries(CS2)) {
    const d = XH.decode(code);
    assert.ok(d, code);
    assert.deepEqual([d.game, d.legacy], ['cs2', false]);
    assert.deepEqual(d.v, want);
    assert.equal(XH.encode('cs2', d.v), code);
  }
  for (const code of ['CSoYQNXCQtL5b44fPZKwPPZZCUpsywopyvJW3koh75uFih', 'CSHt3ObzKS3ikGJLRBVrKjPUrhOCikyke53na8cJFtNZKa']) {
    const d = XH.decode(code);
    assert.equal(d.v.scopeDotUseColor, 1);
    assert.equal(XH.encode('cs2', d.v), code);
  }
  assert.equal(XH.decode('CSHt3ObzKS3ikGJLRBVrKjPUrhOCikyke53na8cJFtNZKa').v.scopeDotScale, 55);
});

test('CS2: every crosshair the editor can make survives a round trip', () => {
  let seed = 12345; const rnd = (a, b) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return a + (seed % (b - a + 1)); };
  for (let i = 0; i < 300; i++) {
    const v = {}; for (const [k, [min, max]] of Object.entries(XH.CS_FIELDS)) v[k] = rnd(min, max);
    const code = XH.encode('cs2', v);
    assert.match(code, /^CS[A-HJ-Za-fh-km-z2-9]{44}$/);
    assert.deepEqual(XH.decode(code).v, v);
  }
});

test('CS2: wrong codes are refused', () => {
  for (const bad of [
    'CSGO-L9spZ-ihuov-cyhtE-kxbqa-FkBAA',               // a match code, not a crosshair
    'CSGO-eRqP8-AkrwM-3Wsqh-pKDTh-eAPtQ',               // version 2 never existed
    'CSuZhVyU8icUwjTjopBSVi6ctEbq5GiOXJBRdC6LNLKaFL',   // unknown version
    'CSkSCHQKunGr2yPsJr2U3RTd8ycMA2pEs9jWnxK5KjMmWL',   // wrong checksum
    'CSoQhciXBHZUKAbfexZBeMWFKxkrXL5MLumDLj3JYW4snP',   // screen height 0
    'CSGO-12345-12345-12345-12345-12345',               // letters the format does not use
    'CSvbPubOq37zTGqtsPTP5QTrp5CB4xFXiKRLfzJsm49ZR',    // one character short
  ]) assert.equal(XH.decode(bad), null, bad);
});

test('CS2: the old CSGO-… codes are still read (and flagged as converted)', () => {
  const v4 = XH.decode('CSGO-G8oAC-RyvWc-Hi3CZ-voSwn-QJbfE');
  assert.equal(v4.legacy, true);
  const pick = (v, keys) => keys.map((k) => v[k]);
  assert.deepEqual(pick(v4.v, ['style', 'followRecoil', 'outlineMode', 'dot', 'tStyle', 'r', 'g', 'b', 'a', 'gap', 'length', 'thickness', 'spreadLimit', 'splitDistance', 'innerSplitAlpha', 'outerSplitAlpha', 'splitSizeRatio', 'screenHeight']),
    [8, 0, 1, 1, 0, 124, 57, 57, 255, 25, 7, 20, 181, 3, 100, 35, 0, 768]);
  const v3 = XH.decode('CSGO-MnUCC-89iG7-2cVar-wy7Yn-amCpF').v;
  assert.deepEqual(pick(v3, ['style', 'outlineMode', 'dot', 'r', 'g', 'b', 'a', 'gap', 'length', 'thickness', 'spreadLimit', 'splitDistance', 'innerSplitAlpha', 'outerSplitAlpha', 'splitSizeRatio', 'screenHeight']),
    [6, 1, 1, 252, 15, 192, 255, 4, 8, 3, 255, 7, 100, 45, 30, 1080]);
  // CS:GO-era code: gap -1.3, thickness 1.2, length 4.6, custom colour 175/81/213, alpha 137, dot, T style, outline
  const v1 = XH.decode('CSGO-Cn37R-YE7vo-pLCAL-aURmZ-z6zkG').v;
  assert.deepEqual(pick(v1, ['r', 'g', 'b', 'a', 'dot', 'tStyle', 'outlineMode', 'screenHeight']), [175, 81, 213, 137, 1, 1, 1, 1080]);
  assert.deepEqual(pick(v1, ['thickness', 'length', 'gap']), [3, 10, 6], 'CS:GO units → pixels at 1080p');
  const green = XH.decode('CSGO-LibdP-VCVEd-ESayK-rSivi-2UBtG').v; // colour index 1 = green, alpha switched off
  assert.deepEqual(pick(green, ['r', 'g', 'b', 'a', 'dot']), [50, 250, 50, 200, 0]);
  assert.match(XH.encode('cs2', v1), /^CS[A-Za-z2-9]{44}$/, 'what Linkgeek writes is always the new format');
});

test('preview: the picture follows the values', () => {
  const s = XH.shape('cs2', XH.decode('CSvbPubOq37zTGqtsPTP5QTrp5CB4xFXiKRLfzJsm49ZRe').v);
  assert.equal(s.color, '#ff0000');
  assert.deepEqual(s.lines, [{ t: 1, lh: 7, lv: 7, o: 0, a: 1 }], '5 px at 768 lines is 7 px at 1080');
  assert.deepEqual(s.dot, { s: 1, a: 1 });
  const svg = XH.svg(XH.shape('valorant', XH.defaults('valorant')), 96, 2);
  assert.equal((svg.match(/<rect/g) || []).length, 8, 'four lines and their four outlines');
  assert.ok(svg.includes('fill="#00ff00"'));
  const t = XH.svg(XH.shape('cs2', { ...XH.defaults('cs2'), tStyle: 1 }), 96, 2);
  assert.equal((t.match(/<rect/g) || []).length, 3, 'T style has no top line');
  assert.equal(XH.svg(null), '');
});

test('carrying a crosshair to another game keeps its look', () => {
  const val = XH.decode('0;P;c;8;u;FF8800FF;h;0;d;1;b;1;z;3;f;0;0t;3;0l;7;0o;4;0a;1;0f;0;1b;0').v;
  const cs = XH.convert('valorant', val, 'cs2');
  assert.deepEqual([cs.r, cs.g, cs.b, cs.a, cs.thickness, cs.length, cs.gap, cs.dot, cs.outlineMode, cs.style, cs.screenHeight], [255, 136, 0, 255, 3, 7, 4, 1, 0, 4, 1080]);
  const a = XH.shape('valorant', val); const b = XH.shape('cs2', cs);
  assert.deepEqual([b.color, b.lines], [a.color, a.lines]);
  const back = XH.convert('cs2', cs, 'valorant');
  assert.deepEqual(XH.shape('valorant', back).lines, a.lines);
  const gen = XH.convert('valorant', val, 'overwatch');
  assert.deepEqual([gen.type, XH.OW_COLORS[gen.color][0], gen.thick, gen.len, gen.gap, gen.dsize, gen.oop], [2, 'Gold', 3, 7, 8, 3, 0], 'only what Overwatch offers: a named colour, a gap counted across the centre');
  assert.deepEqual(XH.convert('valorant', val, 'apex'), { r: 255, g: 136, b: 0 }, 'Apex keeps the colour, nothing else');
  assert.equal(XH.encode('overwatch', gen), null, 'no share code for that game');
  assert.deepEqual(XH.convert('cs2', cs, 'cs2'), cs);
});

test('sharing in the chat: the message carries the crosshair, nothing else gets through', () => {
  for (const [game, v] of [['valorant', XH.decode(VALORANT[2]).v], ['cs2', XH.decode('CSAB6Oby2JUDOrBRy4jRcsR6JOQdhbszKF9GuKQGhKVwAc').v], ['valorant', XH.decode(VALORANT[4]).v], ['apex', XH.clean('apex', { color: '#12abEF', t: 3, l: 9, o: 2, dot: 1, a: 0.6 })],
    ['overwatch', XH.clean('overwatch', { type: 3, thick: 2.5, len: 12, gap: 14, color: 2, dsize: 4.5, rot: 45 })], ['r6', XH.clean('r6', { color: 4, op: 60, cross: 0 })], ['fortnite', XH.clean('fortnite', { spread: 1 })]]) {
    const text = XH.token('Mon viseur', game, v);
    assert.ok(text && text.length <= 500, game);
    const p = XH.parseToken(text);
    assert.deepEqual([p.game, p.name], [game, 'Mon viseur']);
    assert.deepEqual(p.v, v);
  }
  assert.equal(XH.parseToken(XH.token('a:b[c]|d', 'cs2', XH.defaults('cs2'))).name, 'a b c d', 'the name cannot break the message');
  const long = XH.decode(VALORANT[4]).v; // every key away from its default: the longest primary section there is
  for (const [k, type, min, max, def] of XH.V_KEYS) long.p[k] = type === 'b' ? 1 - def : type === 'h' ? '12AB34FF' : type === 'i' ? (def === max ? min : max) : 0.123;
  for (const k of ['h', 'd', '0b', '1b', '0m', '0f', '1m', '1f']) long.p[k] = 1; // every switch on, so that every value below it is written
  long.a = { ...long.p }; long.ax = {}; for (const k of 'abcdefghijkl') long.ax['z' + k] = '123456789012';
  assert.ok(XH.encode('valorant', long).length > 480);
  assert.ok(XH.parseToken(XH.token('Nom de vingt-quatre lett', 'valorant', { ...long, ax: {} })).v.a['0t'] === 10, 'two full sections still fit in one message');
  const short = XH.parseToken(XH.token('x', 'valorant', long));
  assert.ok(!XH.encode('valorant', short.v).includes(';A;'), 'too long for one message: sent without the ADS and sniper parts');
  assert.deepEqual(short.v.p, XH.clean('valorant', long).p);
  for (const bad of ['salut', '[[viseur:cs2:x:nope]]', '[[viseur:cs2:x:0;P;c;5]]', '[[viseur:valorant::0;P;c;5]]', 'regarde [[viseur:cs2:x:CSvbPubOq37zTGqtsPTP5QTrp5CB4xFXiKRLfzJsm49ZRe]]',
    '[[viseur:apex:x:g1;zzzzzz;1;2;8;4;0;2;1;1;0]]', '[[viseur:apex:x:<img>]]', '[[viseur:apex:x:a1;1;2]]', '[[viseur:apex:x:o1;1;2;3]]', '[[viseur:r6:x:r1;a;b;c;d]]']) assert.equal(XH.parseToken(bad), null, bad);
  assert.deepEqual(XH.parseToken('[[viseur:apex:Ancien:g1;ff0000;1;2;8;4;0;2;1;1;0]]').v, { r: 255, g: 0, b: 0 }, 'a message sent before each game had its own values is still read');
  assert.equal(XH.token('', 'cs2', XH.defaults('cs2')), null);
});

test('library: save, rename, duplicate, favourite per game, delete', () => {
  const store = { data: { settings: {} }, save() {} };
  const c = new Competitive({ store });
  const id = c.crosshairSave({ name: '  Point   vert ', game: 'valorant', v: XH.defaults('valorant') });
  assert.match(id, /^[a-z0-9]{6,24}$/);
  assert.equal(c.state([]).crosshairs[0].name, 'Point vert');
  assert.equal(c.state([]).tools.crosshair.count, 1);
  c.crosshairSave({ id, name: 'Croix', game: 'valorant', v: XH.decode(VALORANT[0]).v });
  assert.equal(c.state([]).crosshairs.length, 1);
  assert.equal(XH.encode('valorant', c.state([]).crosshairs[0].v), VALORANT[0]);
  const copy = c.crosshairDuplicate(id);
  assert.deepEqual(c.state([]).crosshairs.map((x) => x.name), ['Croix', 'Croix (copie)']);
  c.crosshairFavourite(id);
  assert.equal(c.state([]).games.find((g) => g.key === 'valorant').crosshair, id);
  assert.throws(() => c.set({ game: { key: 'cs2', crosshair: id } }), 'a Valorant crosshair cannot be the CS2 favourite');
  c.crosshairFavourite(copy);
  assert.equal(c.state([]).games.find((g) => g.key === 'valorant').crosshair, copy, 'one favourite per game');
  c.crosshairSave({ id: copy, name: 'Pour CS2', game: 'cs2', v: XH.convert('valorant', XH.defaults('valorant'), 'cs2') });
  assert.equal(c.state([]).games.find((g) => g.key === 'valorant').crosshair, null, 'moved to another game: no longer that game\'s favourite');
  c.crosshairFavourite(id);
  c.crosshairDelete(id);
  assert.equal(c.state([]).games.find((g) => g.key === 'valorant').crosshair, null);
  assert.deepEqual(c.state([]).crosshairs.map((x) => x.name), ['Pour CS2']);
  for (const bad of [{ name: '', game: 'cs2', v: {} }, { name: 'x', game: 'tetris', v: {} }, { name: 'x', game: 'cs2', v: null }, { id: 'zzzzzzzz', name: 'x', game: 'cs2', v: {} }, null]) assert.throws(() => c.crosshairSave(bad));
  assert.throws(() => c.crosshairDelete('zzzzzzzz'));
  for (let i = 0; i < 59; i++) c.crosshairSave({ name: 'n' + i, game: 'apex', v: {} });
  assert.throws(() => c.crosshairSave({ name: 'trop', game: 'apex', v: {} }), /pleine/);
});

test('Valorant: the three sections are edited and written the way the game writes them', () => {
  const v = XH.defaults('valorant');
  assert.equal(XH.encode('valorant', v), '0;P;c;1;f;0;0a;1;0f;0;1b;0', 'nothing but the primary section by default');
  // an ADS crosshair of its own needs « Copy Primary Crosshair » off, which turns the advanced options on
  let w = XHS.set('valorant', v, 'g.p', 0);
  assert.deepEqual(w.g, { p: 0, c: 0, s: 1 });
  w = XHS.set('valorant', w, 'a.0l', 3); w = XHS.set('valorant', w, 's.o', 1); w = XHS.set('valorant', w, 's.s', 0.5);
  assert.equal(XH.encode('valorant', w), '0;p;0;s;1;P;c;1;f;0;0a;1;0f;0;1b;0;A;0l;3;S;s;0.5;o;1');
  assert.deepEqual(XH.decode(XH.encode('valorant', w)).v, w);
  // the sections stay in the crosshair but leave the code when the game would not use them
  assert.equal(XH.encode('valorant', XHS.set('valorant', w, 'g.p', 1)), '0;s;1;P;c;1;f;0;0a;1;0f;0;1b;0;S;s;0.5;o;1');
  assert.equal(XH.encode('valorant', XHS.set('valorant', w, 'g.s', 0)), '0;p;0;P;c;1;f;0;0a;1;0f;0;1b;0');
  assert.equal(XH.encode('valorant', XHS.set('valorant', w, 's.d', 0)), '0;p;0;s;1;P;c;1;f;0;0a;1;0f;0;1b;0;A;0l;3;S;d;0', 'a hidden sniper dot writes nothing else');
  // « copier le principal »
  const copied = XHS.copyPrimary(XHS.set('valorant', w, 'p.0t', 5));
  assert.deepEqual([copied.a['0t'], copied.a.c, copied.a['0l']], [5, 1, 6]);
  // the picture follows the section
  assert.deepEqual(XH.shape('valorant', w, 'a').lines[0].lh, 3);
  assert.deepEqual(XH.shape('valorant', XHS.set('valorant', w, 'g.p', 1), 'a').lines[0].lh, 6, 'ADS copies the primary');
  const scope = XH.shape('valorant', XH.decode(VALORANT[14]).v, 's');
  assert.deepEqual([scope.color, scope.lines.length, scope.dot.round, scope.approx], ['#00008b', 0, true, true]);
  assert.equal(XH.shape('valorant', XH.decode(VALORANT[12]).v, 's').dot, null);
});

test('Valorant: unknown keys stay where they were, crosshairs saved before keep their ADS and sniper parts', () => {
  const code = '0;s;1;P;c;1;zz;5;0b;0;1b;0;S;o;1;q9;2';
  const d = XH.decode(code);
  assert.deepEqual([d.v.x, d.v.sx], [{ zz: '5' }, { q9: '2' }]);
  assert.equal(XH.encode('valorant', XHS.set('valorant', d.v, 'p.d', 1)), '0;s;1;P;c;1;d;1;0b;0;1b;0;zz;5;S;o;1;q9;2');
  const old = { g: { p: 0, c: 1, s: 1 }, p: XH.decode(VALORANT[4]).v.p, x: {}, tail: 'A;c;7;h;0;d;1;z;3;m;1;0t;3;0l;2;0o;0;0a;0.5;0f;0;1b;0;S;s;0.5;o;1' };
  assert.equal(XH.encode('valorant', old), VALORANT[4]);
  assert.equal(XH.decode('0;P;c;1;A;c;2;P;c;3'), null, 'sections out of order');
  assert.equal(XH.decode('0;P;c;1;S;o'), null);
});

test('every setting of a game: its name in the game, greyed when it has no effect, missing ones explained', () => {
  for (const game of XH.FORMATS) {
    const v = XH.defaults(game);
    for (const sec of game === 'valorant' ? ['p', 'a', 's'] : ['p']) {
      for (const c of XHS.controls(game, sec)) {
        assert.notEqual(XHS.get(v, c.p), undefined, game + ' ' + c.p);
        assert.ok(c.label && (c.ig || c.hint || game === 'desktop'), game + ' ' + c.p + ': a label, and the name in the game or why there is none (Bureau: no game menu)');
        assert.equal(typeof XHS.value(game, v, c, true), 'string');
      }
    }
    if (game !== 'desktop') assert.ok(XHS.path(game, false)); // Bureau: no game menu
    for (const m of XHS.missing(game)) assert.ok(m.why.length > 20 && XHS.TABS.some((t) => t[0] === m.tab));
  }
  // Valorant
  const val = XH.defaults('valorant'); const ctl = (g, p, sec, kind) => XHS.controls(g, sec).find((c) => c.p === p && (!kind || c.kind === kind));
  assert.match(XHS.why('valorant', val, ctl('valorant', 'a.0t', 'a')), /options avancées/);
  assert.match(XHS.why('valorant', XHS.set('valorant', val, 'g.s', 1), ctl('valorant', 'a.0t', 'a')), /copie le viseur principal/);
  assert.equal(XHS.why('valorant', XHS.set('valorant', val, 'g.p', 0), ctl('valorant', 'a.0t', 'a')), null);
  assert.match(XHS.why('valorant', val, ctl('valorant', 'p.1t', 'p')), /masquées/, 'outer lines are off in the starting crosshair');
  assert.match(XHS.why('valorant', val, ctl('valorant', 'p.0v', 'p')), /suit la longueur horizontale/);
  assert.equal(ctl('valorant', 'p.0e', 'p').ig, 'Firing Error Multiplier');
  assert.equal(XHS.name('valorant', val, ctl('valorant', 'g.s', 'p'), true), 'Utiliser les options avancées');
  assert.deepEqual(XHS.missing('valorant').map((m) => m.label), ['Forme du viseur (croix, cercle, point…)', 'Style en T (sans ligne du haut)', 'Couleur du contour', 'Suivi du recul']);
  const red = XHS.setColor('valorant', val, ctl('valorant', 'p.c', 'p'), '#ff0000');
  assert.deepEqual([red.p.c, red.p.b, XHS.value('valorant', red, ctl('valorant', 'p.c', 'p'), true)], [7, 0, 'Red']);
  const orange = XHS.setColor('valorant', val, ctl('valorant', 'p.c', 'p'), '#ff8800');
  assert.deepEqual([orange.p.c, orange.p.b, orange.p.u, XHS.color(orange, ctl('valorant', 'p.c', 'p'))], [8, 1, 'FF8800FF', '#ff8800']);
  // CS2: the rows its menu hides for a style
  const cs = XH.defaults('cs2');
  assert.equal(XHS.why('cs2', cs, ctl('cs2', 'length')), null);
  assert.match(XHS.why('cs2', cs, ctl('cs2', 'splitDistance')), /pour ce style/);
  assert.equal(XHS.why('cs2', { ...cs, style: 2 }, ctl('cs2', 'splitDistance')), null);
  assert.match(XHS.why('cs2', { ...cs, style: 6 }, ctl('cs2', 'gap')), /pour ce style/);
  assert.match(XHS.why('cs2', cs, ctl('cs2', 'oa')), /contour est désactivé/);
  assert.deepEqual([XHS.name('cs2', { ...cs, style: 9 }, ctl('cs2', 'splitSizeRatio'), true), XHS.name('cs2', cs, ctl('cs2', 'splitSizeRatio'), false)], ['Taille du quadrant', 'Split Size Ratio']);
  assert.equal(XHS.value('cs2', cs, ctl('cs2', 'style'), true), 'Croix statique');
  assert.equal(XHS.value('cs2', cs, ctl('cs2', 'style'), false), 'Static Cross');
  assert.equal(XHS.value('cs2', cs, ctl('cs2', 'scopeDotScale'), true), '1', 'stored in hundredths, shown as the game shows it');
  assert.deepEqual(XH.CS_FIELDS.style.slice(0, 2), [0, 9]);
  for (const st of XHS.CS_STYLES) assert.ok(Array.isArray(XHS.CS_ROWS[st[0]]));
});

test('the sheet to copy by hand lists what counts, with the game\'s own words', () => {
  const ow = XHS.sheet('overwatch', XH.clean('overwatch', { type: 3, thick: 2.5, len: 12, gap: 14, color: 13, dsize: 0 }), true);
  const row = (sh, name) => sh.sections[0].rows.find((r) => r.name === name);
  assert.equal(ow.code, null);
  assert.deepEqual([row(ow, 'Type').value, row(ow, 'Thickness').value, row(ow, 'Center Gap').value, row(ow, 'Color').value, row(ow, 'Opacity').value], ['Circle and Crosshairs', '2.5', '14', 'Bleu canard', '100 %']);
  assert.equal(row(ow, 'Dot Opacity'), undefined, 'a dot of size 0 is hidden: its opacity is not listed');
  assert.deepEqual(ow.extra.map((x) => x.ig), ['Dot Type', 'Outline Color']);
  assert.equal(row(XHS.sheet('overwatch', XH.defaults('overwatch'), false), 'Color').value, 'Green');
  const apex = XHS.sheet('apex', { r: 12, g: 200, b: 255 }, true);
  assert.deepEqual(apex.sections[0].rows.map((r) => [r.name, r.value]), [['R', '12'], ['G', '200'], ['B', '255']]);
  assert.equal(XHS.missing('apex').length, XHS.FEATURES.length - 1, 'Apex: the colour and nothing else');
  const fn = XHS.sheet('fortnite', XH.defaults('fortnite'), true);
  assert.deepEqual(fn.sections[0].rows.map((r) => r.name), ['Réticule', 'Afficher la dispersion (première personne)', 'Afficher le recul (première personne)']);
  assert.match(XHS.missing('fortnite')[0].why, /Epic Games/);
  const r6 = XHS.sheet('r6', XH.clean('r6', { color: 3, op: 60 }), false);
  assert.deepEqual([row(r6, 'Weapon Sight Colors').value, row(r6, 'Reticle Opacity').value], ['Turquoise', '60 %']);
  const cs = XHS.sheet('cs2', XH.decode('CSAB6Oby2JUDOrBRy4jRcsR6JOQdhbszKF9GuKQGhKVwAc').v, true);
  assert.ok(cs.code.startsWith('CS'));
  assert.deepEqual([row(cs, 'Style').value, row(cs, 'Écart').value, row(cs, 'Taille du quadrant').value, row(cs, 'Contour').value], ['Quadrant statique', '-7', '0.63', 'Demi-contours']);
  assert.equal(row(cs, 'Longueur'), undefined, 'CS2 hides the length for this style');
  const val = XHS.sheet('valorant', XH.decode(VALORANT[8]).v, false);
  assert.deepEqual(val.sections.map((s) => [s.name, s.rows.length > 0]), [['Primary', true], ['Aim Down Sights', true], ['Sniper Scope', true]]);
  assert.deepEqual(val.sections[2].rows.map((r) => [r.name, r.value]), [['Center Dot', 'Activé'], ['Center Dot Thickness', '0.7'], ['Center Dot Opacity', '0.7'], ['Center Dot Color', 'White']]);
  assert.equal(XHS.sheet('valorant', XH.defaults('valorant'), false).sections[1].rows.length, 0, 'no ADS crosshair of its own: nothing to copy there');
});

test('games without a share code keep only what their menu offers', () => {
  assert.deepEqual(XH.clean('apex', { r: 999, g: -5, b: 'x', thickness: 4 }), { r: 255, g: 0, b: 255 });
  assert.deepEqual(XH.clean('fortnite', { ret: 0, spread: 1, color: 5 }), { ret: 0, spread: 1, recoil: 0 });
  assert.deepEqual(XH.clean('r6', { color: 99, op: 5 }), { color: 11, op: 20, cross: 1, dot: 1 });
  const ow = XH.clean('overwatch', { thick: 2.26, rot: 400, type: 44 });
  assert.deepEqual([ow.thick, ow.rot, ow.type], [2.3, 360, 9]);
  // crosshairs saved when these games shared one generic shape
  const old = { color: '#00ffff', a: 0.8, t: 2, l: 6, o: 3, dot: 1, dotSize: 2, outline: 1, outlineT: 1, tStyle: 0 };
  assert.deepEqual(XH.clean('apex', old), { r: 0, g: 255, b: 255 });
  const ow2 = XH.clean('overwatch', old);
  assert.deepEqual([ow2.type, XH.OW_COLORS[ow2.color][0], ow2.len, ow2.gap, ow2.op, ow2.dsize, ow2.oop], [2, 'Cyan', 6, 6, 80, 2, 100]);
  assert.equal(XH.clean('tetris', {}), null);
  // the picture
  const ring = XH.shape('overwatch', XH.clean('overwatch', { type: 3, gap: 20, thick: 2, len: 8 }));
  assert.deepEqual([ring.ring, ring.lines.length, ring.approx, ring.partial], [{ r: 12, t: 2, a: 1 }, 1, true, false]);
  assert.ok(XH.svg(ring, 96, 2).includes('<circle'));
  assert.equal(XH.shape('overwatch', XH.clean('overwatch', { type: 8 })).partial, true, 'a shape Linkgeek does not draw');
  assert.equal(XH.shape('apex', { r: 255, g: 0, b: 0 }).sample, true);
  assert.equal(XH.shape('fortnite', { ret: 0 }).lines.length, 0);
  assert.equal(XH.shape('cs2', { ...XH.defaults('cs2'), style: 7 }).partial, true);
});

/* ---------- editor, part 2: resolution, spread held, contrast, reset, imported backgrounds ---------- */
test('preview at a resolution: Valorant stays in pixels, CS2 and Overwatch (when asked) follow the screen', () => {
  assert.deepEqual(XH.SCREENS.map((s) => s[0]), [1080, 1440, 2160]);
  const val = XH.defaults('valorant');
  assert.deepEqual(XH.shape('valorant', val, 'p', { h: 2160 }), XH.shape('valorant', val, 'p'), 'the same pixels at 4K');
  const cs = XH.defaults('cs2');
  assert.deepEqual(XH.shape('cs2', cs, 'p').lines, [{ t: 2, lh: 8, lv: 8, o: 4, a: 1 }]);
  assert.deepEqual(XH.shape('cs2', cs, 'p', { h: 2160 }).lines, [{ t: 4, lh: 16, lv: 16, o: 8, a: 1 }], 'twice the lines at twice the height');
  const ow = XH.defaults('overwatch');
  assert.deepEqual(XH.shape('overwatch', { ...ow, scale: 1 }, 'p', { h: 2160 }).lines, [{ t: 2, lh: 20, lv: 20, o: 8, a: 1 }]);
  assert.deepEqual(XH.shape('overwatch', { ...ow, scale: 0 }, 'p', { h: 2160 }).lines, XH.shape('overwatch', ow, 'p').lines, '« Scale with Resolution » off: pixels');
});

test('spread held: the lines open only when the crosshair asks for it', () => {
  const val = XH.defaults('valorant');
  assert.deepEqual(XH.dynamic('valorant', val, 'p'), { fire: false, move: false });
  assert.deepEqual(XH.shape('valorant', val, 'p', { fire: 1, move: 1 }), XH.shape('valorant', val, 'p'), 'a fixed crosshair does not move');
  const firing = XHS.set('valorant', val, 'p.0f', 1);
  assert.deepEqual(XH.dynamic('valorant', firing, 'p'), { fire: true, move: false });
  assert.equal(XH.shape('valorant', firing, 'p', { fire: 1 }).lines[0].o, 9, 'offset 3 + the firing error');
  assert.equal(XH.shape('valorant', firing, 'p', { fire: 0.5 }).lines[0].o, 6, 'half way while the button goes down');
  assert.equal(XH.shape('valorant', firing, 'p', { move: 1 }).lines[0].o, 3, 'moving changes nothing here');
  const fading = XH.shape('valorant', XHS.set('valorant', firing, 'p.f', 1), 'p', { fire: 1 }).lines[0];
  assert.ok(fading.ta > 0.15 && fading.ta < 0.25, '« Fade Crosshair With Firing Error » fades the top line');
  assert.ok(!('ta' in XH.shape('valorant', firing, 'p', { fire: 1 }).lines[0]));
  assert.deepEqual(XH.dynamic('cs2', XH.defaults('cs2')), { fire: false, move: false }, 'CS2 static style');
  const classic = { ...XH.defaults('cs2'), style: 2 };
  assert.deepEqual(XH.dynamic('cs2', classic), { fire: true, move: true });
  assert.ok(XH.shape('cs2', classic, 'p', { fire: 1 }).lines[0].o > XH.shape('cs2', classic, 'p').lines[0].o);
  assert.deepEqual(XH.dynamic('apex', XH.defaults('apex')), { fire: false, move: false });
});

test('contrast alert: colour against the background, the outline counts, colour vision changes the answer', () => {
  assert.equal(XH.contrast('#ffffff', '#000000'), 21);
  assert.equal(XH.contrast('#777777', '#777777'), 1);
  assert.equal(XH.seenAs('#00ff00', ''), '#00ff00');
  assert.equal(XH.seenAs('#00ff00', 'deutan'), '#604d4d');
  const green = XHS.set('valorant', XHS.set('valorant', XH.defaults('valorant'), 'p.h', 0), 'p.c', 1);
  const bare = XH.shape('valorant', green, 'p');
  assert.deepEqual(XH.visibility(bare, '#4f9a47', ''), { ratio: 2.5, ok: false, by: null }, 'green on grass');
  assert.deepEqual(XH.visibility(XH.shape('valorant', XHS.set('valorant', green, 'p.h', 1), 'p'), '#4f9a47', ''), { ratio: 2.5, ok: true, by: 'outline' });
  assert.deepEqual(XH.visibility(bare, '#3d424b', ''), { ratio: 7.4, ok: true, by: 'color' }, 'green on a dark wall');
  assert.equal(XH.visibility(bare, '#3d424b', 'deutan').ok, false, 'the same green seen with deuteranopia');
  assert.equal(XH.visibility(XH.shape('valorant', XHS.set('valorant', XH.defaults('valorant'), 'p.0b', 0), 'p'), '#000000', ''), null, 'nothing drawn: nothing to say');
  assert.equal(XH.visibility(null, '#000000', ''), null);
});

test('reset: one tab or one section goes back to the starting crosshair, the rest stays', () => {
  const start = XH.defaults('valorant');
  const mine = XHS.set('valorant', XHS.set('valorant', XHS.set('valorant', start, 'p.0l', 12), 'p.c', 5), 'g.s', 1);
  const lines = XHS.reset('valorant', mine, 'p', 'lines');
  assert.equal(lines.p['0l'], start.p['0l']); assert.equal(lines.p.c, 5, 'the colour tab is not touched');
  assert.equal(lines.g.s, 1, 'the general switches are not touched');
  const colour = XHS.reset('valorant', mine, 'p', 'color');
  assert.equal(colour.p.c, start.p.c); assert.equal(colour.p['0l'], 12);
  assert.equal(mine.p['0l'], 12, 'the crosshair given is not changed');
  const sniper = XHS.reset('valorant', XHS.set('valorant', start, 's.o', 0.2), 's', null);
  assert.deepEqual(sniper.s, start.s);
  assert.equal(XH.encode('valorant', XHS.reset('valorant', XHS.reset('valorant', mine, 'p', 'lines'), 'p', 'color')), XH.encode('valorant', XHS.set('valorant', start, 'g.s', 1)));
  const cs = { ...XH.defaults('cs2'), size: 9, gap: -4 };
  assert.equal(XH.encode('cs2', XHS.reset('cs2', cs, 'p', 'lines')), XH.encode('cs2', XH.defaults('cs2')));
});

test('imported backgrounds: a JPEG kept as a file of the data folder, checked, limited to 8, deleted with its file', () => {
  const fs = require('fs'); const os = require('os'); const path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lg-xh-'));
  try {
    const store = { data: { settings: {} }, saves: 0, save() { this.saves++; } };
    const c = new Competitive({ store, dir, now: () => 1234 });
    const jpeg = (n = 400) => 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(n, 7)]).toString('base64');
    assert.deepEqual(c.state([]).backgrounds, []); assert.equal(c.state([]).backgroundMax, 8);
    const id = c.backgroundAdd({ data: jpeg(), w: 1920, h: 1080, c: '#AABBCC' });
    assert.match(id, /^[a-z0-9]{6,24}$/);
    const file = path.join(dir, 'crosshair-backgrounds', id + '.jpg');
    assert.equal(fs.readFileSync(file).length, 404);
    const [b] = c.state([]).backgrounds;
    assert.deepEqual([b.id, b.w, b.h, b.c], [id, 1920, 1080, '#aabbcc']);
    assert.ok(b.url.startsWith('nexus-img://local/?p=') && decodeURIComponent(b.url.split('?p=')[1].split('&')[0]) === file, 'shown through the app\'s own picture protocol');
    assert.deepEqual(store.data.competitive.xhBgs, [{ id, w: 1920, h: 1080, c: '#aabbcc', at: 1234 }], 'the list holds no picture, only where it is');
    // what is refused
    assert.throws(() => c.backgroundAdd({ data: 'data:image/png;base64,AAAA', w: 100, h: 100 }), /illisible/);
    assert.throws(() => c.backgroundAdd({ data: 'data:image/jpeg;base64,' + Buffer.alloc(400, 1).toString('base64'), w: 100, h: 100 }), /illisible/, 'not a JPEG inside');
    assert.throws(() => c.backgroundAdd({ data: jpeg(), w: 9000, h: 100 }), /illisible/);
    assert.throws(() => c.backgroundAdd({ data: jpeg(), w: 100, h: 20 }), /illisible/);
    assert.throws(() => c.backgroundAdd({ data: jpeg(3 * 1024 * 1024 + 10), w: 100, h: 100 }), /illisible/, 'more than 3 MB');
    assert.throws(() => c.backgroundAdd({ data: jpeg() + '../x', w: 100, h: 100 }), /illisible/);
    assert.throws(() => c.backgroundAdd(null), /illisible/);
    assert.throws(() => new Competitive({ store: { data: { settings: {} }, save() {} } }).backgroundAdd({ data: jpeg(), w: 100, h: 100 }), /impossible/, 'no data folder');
    assert.equal(fs.readdirSync(path.join(dir, 'crosshair-backgrounds')).length, 1, 'nothing refused was written');
    for (let i = 0; i < 7; i++) c.backgroundAdd({ data: jpeg(), w: 640, h: 360 });
    assert.equal(c.state([]).backgrounds.length, 8);
    assert.equal(c.state([]).backgrounds[1].c, '#808080', 'no colour given: a middle grey');
    assert.throws(() => c.backgroundAdd({ data: jpeg(), w: 640, h: 360 }), /déjà 8/);
    // a file removed by hand is no longer offered
    fs.unlinkSync(path.join(dir, 'crosshair-backgrounds', c.state([]).backgrounds[7].id + '.jpg'));
    assert.equal(c.state([]).backgrounds.length, 7);
    c.backgroundDelete(id);
    assert.ok(!fs.existsSync(file)); assert.ok(!c.state([]).backgrounds.some((x) => x.id === id));
    assert.throws(() => c.backgroundDelete(id), /inconnu/);
    assert.throws(() => c.backgroundDelete('../../x'), /inconnu/);
    // a damaged list does not break the page
    store.data.competitive.xhBgs = [null, { id: '../evil', w: 1, h: 1 }, 'x'];
    assert.deepEqual(c.state([]).backgrounds, []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* ---------------- editor, part 3: library tags, « Surprends-moi », conversion report, pro crosshairs ---------------- */
test('library: tags are short, unique and limited; renaming keeps the crosshair and its date', () => {
  assert.deepEqual(XH.cleanTags(['  Entry ', 'entry', 'AWP|x', 'a,b', '', 5, 'un très très long mot ici', 'x', 'y', 'z']), ['Entry', 'AWP x', 'a b', 'un très très lon', 'x']);
  assert.deepEqual(XH.cleanTags('pro'), []); assert.deepEqual(XH.cleanTags(null), []);
  let t = 1000;
  const store = { data: { settings: {} }, save() {} };
  const c = new Competitive({ store, now: () => t });
  const v = XH.decode(VALORANT[0]).v;
  const id = c.crosshairSave({ name: 'Croix', game: 'valorant', v, tags: ['Duel', 'duel', 'Vert'] });
  const one = () => c.state([]).crosshairs.find((x) => x.id === id);
  assert.deepEqual(one().tags, ['Duel', 'Vert']);
  const at = one().at;
  c.crosshairRename(id, '  Ma [croix]  ');
  assert.deepEqual([one().name, one().at], ['Ma croix', at], 'a new name, the same crosshair and date');
  assert.throws(() => c.crosshairRename(id, ' : '), /Donne un nom/); assert.throws(() => c.crosshairRename('nope99', 'x'), /inconnu/);
  c.crosshairTags(id, ['Entry', 'A', 'B', 'C', 'D', 'E']);
  assert.deepEqual(one().tags, ['Entry', 'A', 'B', 'C', 'D']);
  c.crosshairSave({ id, name: 'Croix', game: 'valorant', v });
  assert.deepEqual(one().tags, ['Entry', 'A', 'B', 'C', 'D'], 'saving from the editor keeps the tags');
  const copy = c.crosshairDuplicate(id);
  assert.deepEqual(c.state([]).crosshairs.find((x) => x.id === copy).tags, one().tags, 'a copy keeps them too');
  c.crosshairTags(id, null); assert.deepEqual(one().tags, []);
  assert.throws(() => c.crosshairTags('nope99', ['a']), /inconnu/);
  // a crosshair saved before tags existed
  store.data.competitive.crosshairs.push({ id: 'old123', name: 'Vieux', game: 'cs2', v: XH.defaults('cs2'), at: 1 });
  assert.deepEqual(c.state([]).crosshairs.find((x) => x.id === 'old123').tags, []);
});

test('« Surprends-moi »: a valid, visible crosshair of the game asked, the same again with the same draw', () => {
  const seeded = (n) => () => { n = (n * 1103515245 + 12345) & 0x7fffffff; return n / 0x7fffffff; };
  for (const game of ['valorant', 'cs2']) {
    const seen = new Set();
    for (let i = 1; i <= 60; i++) {
      const v = XH.random(game, seeded(i)); const code = XH.encode(game, v);
      assert.ok(code, game + ' has a share code');
      const back = XH.decode(code);
      assert.equal(back.game, game); assert.equal(XH.encode(game, back.v), code); assert.deepEqual(XH.shape(game, back.v), XH.shape(game, v), 'the code gives the same crosshair back');
      const s = XH.shape(game, v);
      assert.ok(s.lines.length || s.dot, 'something is drawn');
      assert.match(s.color, /^#[0-9a-f]{6}$/);
      for (const l of s.lines) assert.ok(l.t >= 1 && l.t <= 3 && l.lh >= 2 && l.lh <= 8 && l.o >= 0 && l.o <= 6 && l.a === 1, JSON.stringify(l));
      assert.deepEqual(XH.random(game, seeded(i)), v, 'same draw, same crosshair');
      seen.add(code);
    }
    assert.ok(seen.size > 25, game + ': the draws differ (' + seen.size + ')');
  }
  assert.ok(XH.random('overwatch', seeded(3))); assert.deepEqual(Object.keys(XH.random('apex', seeded(3))).sort(), ['b', 'g', 'r']);
  assert.equal(XH.random('nope'), null);
});

test('conversion report: says what the other game cannot carry, and nothing when all of it is carried', () => {
  const plain = XH.decode('0;P;c;5;h;0;f;0;0l;4;0o;2;0a;1;0f;0;1b;0').v;
  const r = XH.convertInfo('valorant', plain, 'cs2');
  assert.deepEqual(r.lost, []); assert.deepEqual(r.v, XH.convert('valorant', plain, 'cs2'));
  assert.equal(XH.shape('cs2', r.v).color, '#00ffff');
  const back = XH.convertInfo('cs2', r.v, 'valorant');
  assert.deepEqual(back.lost, []);
  assert.equal(XH.encode('valorant', back.v), '0;P;c;5;h;0;f;0;0l;4;0o;2;0a;1;0f;0;1b;0', 'a named colour of the game comes back as that colour, not as a custom one');
  const rich = XH.decode('0;p;0;s;1;P;o;1;t;3;f;0;0t;1;0l;3;0v;5;0g;1;0o;2;0a;1;0f;1;1b;1;1l;2;A;o;1;0t;1;0l;3;0o;2;0a;1;0f;0;1b;0;S;c;1;o;1').v;
  assert.deepEqual(XH.convertInfo('valorant', rich, 'cs2').lost, ['outer', 'errors', 'sections', 'vlen', 'outlineThick']);
  const cs = { ...XH.defaults('cs2'), style: 2, tStyle: 1, followRecoil: 1, outlineMode: 2, or: 255, gap: -3 };
  assert.deepEqual(XH.convertInfo('cs2', cs, 'valorant').lost, ['dynamic', 'tstyle', 'recoil', 'outlineHalf', 'outlineColor', 'overlap']);
  assert.deepEqual(XH.convertInfo('cs2', { ...XH.defaults('cs2'), style: 1 }, 'valorant').lost.slice(0, 1), ['shape'], 'a circle is not drawn by Linkgeek');
  assert.deepEqual(XH.convertInfo('valorant', plain, 'apex').lost, ['limited']);
  assert.deepEqual(XH.convertInfo('cs2', XH.defaults('cs2'), 'cs2').lost, [], 'the same game: nothing to say');
  assert.equal(XH.convertInfo('valorant', plain, 'nope'), null); assert.equal(XH.convertInfo('nope', plain, 'cs2'), null);
});

test('pro crosshairs: every entry reads in Linkgeek, comes back as its own code and names its source page', () => {
  const XHP = require('../src/crosshair-pros');
  assert.equal(XHP.LIST.length, XHP.RAW.length, 'no entry was dropped: each one decodes and re-encodes');
  assert.ok(XHP.LIST.length >= 15);
  assert.match(XHP.CHECKED, /^\d{4}-\d{2}-\d{2}$/);
  const ids = new Set();
  for (const p of XHP.LIST) {
    assert.ok(['valorant', 'cs2'].includes(p.game)); assert.ok(!ids.has(p.id)); ids.add(p.id);
    assert.match(p.url, /^https:\/\/prosettings\.net\/players\/[a-z0-9]+\/$/);
    assert.match(p.updated, /^\d{4}-\d{2}-\d{2}$/); assert.ok(p.updated <= XHP.CHECKED, 'read after the page was updated');
    assert.equal(XH.cleanName(p.player), p.player, 'the name fits a crosshair name');
    const d = XH.decode(p.code);
    assert.equal(d.game, p.game); assert.deepEqual(d.v, p.v); assert.equal(XH.encode(d.game, d.v), p.code);
    assert.equal(p.written, p.game === 'cs2', 'Valorant: the code of the page; CS2: written from the settings of the page');
    const s = XH.shape(p.game, p.v);
    assert.ok(s.lines.length || s.dot, p.player + ' draws something');
  }
  // Valorant codes are kept exactly as the source prints them
  for (const [, , game, src] of XHP.RAW) if (game === 'valorant') assert.ok(XHP.LIST.some((p) => p.code === src));
  // CS2: the printed pixels are the ones the game's own code holds
  const niko = XHP.LIST.find((p) => p.id === 'pro-niko').v;
  assert.deepEqual([niko.style, niko.length, niko.thickness, niko.gap, niko.r, niko.g, niko.b, niko.screenHeight, niko.dot, niko.tStyle], [4, 2, 3, 2, 0, 255, 145, 960, 0, 0]);
});

test('export: a standalone transparent SVG, sharp at a whole zoom, only for crosshairs Linkgeek draws', () => {
  const v = XH.decode('0;P;c;1;h;0;f;0;0l;4;0o;2;0a;1;0f;0;1b;0').v;
  const pic = XH.exportSvg('valorant', v);
  assert.equal(pic.box, 512); assert.ok(Number.isInteger(pic.zoom) && pic.zoom >= 1);
  assert.match(pic.svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^<>]*>(?:<(?:g|rect|circle)\b[^<>]*>|<\/g>)*<\/svg>$/, 'only shapes: no script, no link, no text');
  assert.match(pic.svg, /viewBox="0 0 512 512" width="512" height="512"/);
  assert.ok(!/<rect[^>]*width="512"/.test(pic.svg), 'no background: the picture is transparent');
  assert.ok(XH.extent(XH.shape('valorant', v)) * pic.zoom * 2 <= 512, 'the whole crosshair is inside the picture');
  assert.ok((pic.svg.match(/<rect/g) || []).length >= 4, 'the four lines are drawn');
  // another size, and the sniper section of Valorant
  assert.equal(XH.exportSvg('valorant', v, 256).box, 256);
  assert.equal(XH.exportSvg('valorant', v, 99999).box, 2048);
  const sn = XH.decode('0;s;1;P;c;5;o;1;d;1;z;3;0b;0;1b;0;S;c;5;s;0.7;o;1').v;
  assert.match(XH.exportSvg('valorant', sn, 512, 's').svg, /<circle/);
  // every game Linkgeek draws exports; the games that draw their own reticle do not
  for (const game of XH.FORMATS) {
    const sample = !!(XH.shape(game, XH.defaults(game)) || {}).sample;
    assert.equal(!!XH.exportSvg(game, XH.defaults(game)), !sample, game);
  }
});

test('« Bureau »: drawn by Linkgeek in screen pixels, carried to and from the games, shared in the chat, never a code or a sheet', () => {
  const d = XH.defaults('desktop');
  const s = XH.shape('desktop', d);
  assert.deepEqual(s.lines, [{ t: 2, lh: 6, lv: 6, o: 3, a: 1 }]); assert.equal(s.color, '#00ff00'); assert.ok(s.outline);
  assert.equal(XH.encode('desktop', d), null); assert.equal(XHS.sheet('desktop', d, true), null);
  assert.deepEqual(XH.dynamic('desktop', d), { fire: false, move: false });
  // shapes: dot only, circle, circle and cross, rotation, offset kept, values bounded
  assert.equal(XH.shape('desktop', { ...d, type: 1 }).lines.length, 0); assert.ok(XH.shape('desktop', { ...d, type: 1 }).dot);
  assert.ok(XH.shape('desktop', { ...d, type: 2 }).ring); assert.equal(XH.shape('desktop', { ...d, type: 2 }).lines.length, 0);
  const both = XH.shape('desktop', { ...d, type: 3, rot: 45 }); assert.ok(both.ring && both.lines.length && both.rot === 45);
  const c = XH.clean('desktop', { ...d, dx: 9999, thick: -4, r: 300 }); assert.equal(c.dx, 400); assert.equal(c.thick, 1); assert.equal(c.r, 255);
  // from a Valorant code and back to CS2: the look is kept
  const val = XH.decode('0;P;c;1;h;0;f;0;0l;4;0o;2;0a;1;0f;0;1b;0').v;
  assert.deepEqual(XH.shape('desktop', XH.convert('valorant', val, 'desktop')).lines, [{ t: 2, lh: 4, lv: 4, o: 2, a: 1 }]);
  assert.equal(XH.convert('desktop', d, 'cs2').length, 6);
  // the chat token carries every value
  const t = XH.token('Mon bureau', 'desktop', { ...d, dx: -12, type: 3 });
  assert.deepEqual(XH.parseToken(t).v, XH.clean('desktop', { ...d, dx: -12, type: 3 }));
  assert.equal(XH.unpack('desktop', XH.pack('desktop', d)).len, 6);
  // the form: greyed settings say why
  const why = (p, v) => XHS.why('desktop', v, XHS.controls('desktop').find((x) => x.p === p));
  assert.ok(why('ring', d)); assert.equal(why('ring', { ...d, type: 2 }), null); assert.ok(why('len', { ...d, type: 2 })); assert.ok(why('dsize', d)); assert.ok(why('oop', { ...d, ol: 0 }));
});
