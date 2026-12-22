// Labo souris maths: node --test test   (from the project folder)
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/sens');

const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) <= eps, `${a} is not within ${eps} of ${b}`);

test('the factors are the verified ones (changing one must be a decision, not an accident)', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(S.GAMES).map(([k, g]) => [k, g.yaw])),
    { valorant: 0.07, cs2: 0.022, fortnite: 0.005555, apex: 0.022, overwatch: 0.0066, r6: 0.00572957795 });
  near(S.GAMES.r6.yaw, 0.02 * (180 / Math.PI) / 200, 1e-9); // slider × multiplier, in degrees
});

test('cm/360° — reference values', () => {
  near(S.cm360('cs2', 1, 800), 51.95);          // 360 / 0.022 = 16363.6 counts → 20.45 in
  near(S.cm360('cs2', 2, 400), 51.95);
  near(S.cm360('valorant', 0.314, 800), 52.0, 0.02);
  near(S.cm360('apex', 1, 800), 51.95);          // same engine factor as CS2
  near(S.cm360('overwatch', 5, 800), 34.64);
  near(S.cm360('fortnite', 5, 800), 41.15);      // 5 % — published calculators give 41.1–41.2 cm
  near(S.cm360('r6', 50, 800), 3.99);
  near(S.cm360('r6', 10, 400), 39.9, 0.05);
  assert.equal(S.cm360('cs2', 0, 800), null);
  assert.equal(S.cm360('cs2', 1, 0), null);
  assert.equal(S.cm360('nope', 1, 800), null);
});

test('eDPI', () => {
  assert.equal(S.edpi(1.25, 800), 1000);
  assert.equal(S.edpi(0, 800), null);
});

test('conversion between games keeps the same rotation', () => {
  near(S.convert('cs2', 1, 'valorant').exact, 0.022 / 0.07, 1e-9);
  assert.equal(S.convert('cs2', 1, 'valorant').rounded, 0.314);
  assert.equal(S.convert('cs2', 2, 'apex').rounded, 2);          // same factor
  near(S.convert('cs2', 1, 'fortnite').exact, 3.96, 0.005);       // percent: « CS2 1 = Fortnite 3.96 % »
  assert.equal(S.convert('cs2', 1, 'fortnite').rounded, 4);       // the menu moves by 0.1 %
  assert.equal(S.convert('cs2', 1, 'overwatch').rounded, 3.33);
  assert.equal(S.convert('valorant', 0.5, 'cs2').rounded, 1.59);
  assert.equal(S.convert('cs2', 1, 'r6').rounded, 4);             // whole numbers only
  // there and back: exact values give exactly the same cm/360°
  for (const a of Object.keys(S.GAMES)) for (const b of Object.keys(S.GAMES)) {
    const s = a === 'r6' ? 12 : a === 'fortnite' ? 8 : 1.3;
    const c = S.convert(a, s, b);
    near(S.cm360(b, c.exact, 800), S.cm360(a, s, 800), 1e-6);
    near(S.convert(b, c.exact, a).exact, s, 1e-9);
  }
  assert.equal(S.convert('cs2', 0, 'valorant'), null);
  assert.equal(S.convert('cs2', 1, 'nope'), null);
});

test('rounding follows each game\'s menu and range', () => {
  assert.equal(S.roundToStep('valorant', 0.31428), 0.314);
  assert.equal(S.roundToStep('fortnite', 3.96), 4);
  assert.equal(S.roundToStep('fortnite', 7.84), 7.8);
  assert.equal(S.roundToStep('r6', 3.84), 4);
  assert.equal(S.roundToStep('r6', 0.2), 1);       // never below the slider's minimum
  assert.equal(S.roundToStep('r6', 250), 100);
  assert.equal(S.roundToStep('overwatch', 3.3333), 3.33);
  assert.equal(S.roundToStep('cs2', 0.1 + 0.2), 0.3); // no floating-point dust
});

test('Rainbow Six: another multiplier changes the result exactly', () => {
  near(S.cm360('r6', 50, 800, 0.01), 2 * S.cm360('r6', 50, 800), 1e-9);
  near(S.convert('r6', 50, 'cs2', 0.01).exact, S.convert('r6', 25, 'cs2').exact, 1e-9);
});

test('a cm/360° target gives the sensitivity to type', () => {
  near(S.sensForCm360('cs2', 51.95, 800).exact, 1, 0.001);
  assert.equal(S.sensForCm360('valorant', 40, 800).rounded, 0.408);
  near(S.cm360('valorant', S.sensForCm360('valorant', 40, 800).exact, 800), 40, 1e-9);
  assert.equal(S.sensForCm360('cs2', 0, 800), null);
});

test('real DPI from a 10 cm slide', () => {
  assert.equal(S.realDpi(3150, 10), 800);     // 10 cm = 3.937 in
  assert.equal(S.realDpi(-3150, 10), 800);    // sliding to the left counts the same
  assert.equal(S.realDpi(3197, 10), 812);
  assert.equal(S.realDpi(0, 10), null);
  assert.equal(S.dpiGap(812, 800), 1.5);
  assert.equal(S.dpiGap(760, 800), -5);
  assert.equal(S.dpiGap(800, null), null);
});

test('polling rate from raw event times', () => {
  const steady = (hz, ms) => Array.from({ length: Math.round(ms * hz / 1000) }, (_, i) => i * 1000 / hz);
  for (const hz of [125, 500, 1000]) {
    const r = S.pollingStats(steady(hz, 3000));
    assert.equal(r.nominal, hz);
    near(r.hz, hz, hz * 0.05);
    assert.ok(r.stability >= 95, `stability ${r.stability}`);
  }
  // a 1000 Hz mouse that moves slowly half of the time still reads 1000 Hz: slow is not unstable
  const mixed = [...steady(1000, 1500), ...steady(300, 1500).map((x) => x + 1500)];
  const m = S.pollingStats(mixed);
  assert.equal(m.nominal, 1000);
  assert.ok(m.stability >= 95);
  // a mouse that keeps dropping to 700 Hz is unstable
  const shaky = [];
  for (let i = 0; i < 30; i++) shaky.push(...steady(i % 2 ? 700 : 1000, 100).map((x) => x + i * 100));
  const u = S.pollingStats(shaky);
  assert.equal(u.nominal, 1000);
  assert.ok(u.stability < 80, `stability ${u.stability}`);
  // pauses do not count
  const paused = [...steady(1000, 800), ...steady(1000, 800).map((x) => x + 3000)];
  assert.equal(S.pollingStats(paused).nominal, 1000);
  assert.equal(S.pollingStats(steady(1000, 30)), null); // not enough movement
  assert.equal(S.pollingStats([]), null);
});

test('reaction test: five plausible trials or nothing', () => {
  assert.deepEqual(S.reactionStats([250, 230, 270, 240, 260]), { avg: 250, best: 230, trials: [250, 230, 270, 240, 260] });
  assert.equal(S.reactionStats([250, 230, 270, 240]), null);        // four trials
  assert.equal(S.reactionStats([250, 230, 270, 240, 60]), null);    // a guess, not a reaction
  assert.equal(S.reactionStats([250, 230, 270, 240, 5000]), null);
  assert.equal(S.reactionStats('x'), null);
});

test('frame rate from animation frames', () => {
  const frames = (hz, n) => Array.from({ length: n }, (_, i) => i * 1000 / hz);
  assert.equal(S.frameRate(frames(60, 120)), 60);
  assert.equal(S.frameRate(frames(144, 300)), 144);
  const hiccup = frames(144, 300); hiccup[150] += 40; // one slow frame does not change the answer
  assert.equal(S.frameRate(hiccup.sort((a, b) => a - b)), 144);
  assert.equal(S.frameRate(frames(60, 10)), null);
});
