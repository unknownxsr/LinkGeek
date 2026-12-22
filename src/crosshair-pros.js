/* Linkgeek — crosshairs of professional players (Compétitif → Crosshair → « Viseurs de pros »). Loaded after
 * src/crosshair.js, by the window (window.XHP) and by the tests. Pure data, no I/O, nothing fetched at run time.
 *
 * RULE: an entry is added only when it can be opened and checked at its source. Never from memory, never from a
 * comment, a video title or a « best crosshairs » list. When a source no longer shows it, remove the entry.
 *
 * Source of every entry below: prosettings.net, the player's own page (`url`), read on CHECKED. `updated` is the
 * « Last updated » date printed on that page. It is a reference site kept by its community: not a statement by the
 * player, and pros change crosshairs often — the page says both.
 *   Valorant — the page prints the share code: it is kept as it is and must come back identical from XH.encode.
 *   CS2      — the page prints the settings table (pixels at the player's screen height), not a share code: the
 *              values are kept as printed and Linkgeek writes the code. Split alphas and ratios are printed 0–1
 *              (kept here in hundredths, like the code). A player whose page uses the older table layout is left out.
 * The players' names only say whose settings these are: no picture, no team, nothing else about them.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./crosshair'));
  else root.XHP = factory(root.XH);
})(typeof self !== 'undefined' ? self : this, function (XH) {
  const SOURCE = { name: 'prosettings.net', players: 'https://prosettings.net/players/' };
  const CHECKED = '2026-12-20';
  // the rows every CS2 table of the source shows with the same value (Static Cross, no dot, no T, no recoil…)
  const cs = (o) => ({ style: 4, followRecoil: 0, dot: 0, tStyle: 0, outlineMode: 0, or: 0, og: 0, ob: 0, oa: 255, a: 255, splitDistance: 3,
    innerSplitAlpha: 0, outerSplitAlpha: 100, splitSizeRatio: 100, scopeDotScale: 100, scopeDotUseColor: 0, ...o });
  // [page slug, name as the page writes it, game, share code or settings, « Last updated » of the page]
  const RAW = [
    ['tenz', 'TenZ', 'valorant', '0;s;1;P;c;5;o;0;0l;4;0o;0;0a;1;0f;0;1b;0;S;c;5;s;0.7;o;1', '2026-12-14'],
    ['demon1', 'Demon1', 'valorant', '0;p;0;s;1;P;o;1;f;0;0t;1;0l;3;0o;2;0a;1;0f;0;1b;0;A;o;1;0t;1;0l;3;0o;2;0a;1;0f;0;1b;0;S;c;1;o;1', '2026-11-30'],
    ['aspas', 'aspas', 'valorant', '0;P;h;0;0l;4;0o;0;0a;1;0f;0;1b;0', '2026-12-14'],
    ['yay', 'yay', 'valorant', '0;s;1;P;o;1;d;1;z;1;0b;0;1b;0;S;o;1', '2026-12-14'],
    ['derke', 'Derke', 'valorant', '0;P;o;1;0t;1;0l;4;0o;2;0a;1;0f;0;1t;0;1l;1;1o;0;1a;1;1m;0;1f;0', '2026-12-14'],
    ['chronicle', 'Chronicle', 'valorant', '0;P;h;0;f;0;0t;1;0l;4;0o;0;0a;1;0f;0;1b;0', '2026-12-09'],
    ['less', 'Less', 'valorant', '0;s;1;P;o;1;d;1;f;0;0l;2;0o;0;0a;1;0f;0;1b;0', '2026-05-11'],
    ['zekken', 'Zekken', 'valorant', '0;s;1;P;c;1;t;2;o;1;d;1;0b;0;1b;0;S;b;1;c;8;s;0.823', '2026-12-07'],
    ['leo', 'Leo', 'valorant', '0;P;h;0;0l;3;0o;0;0a;1;0f;0;1b;0', '2026-03-11'],
    ['alfajer', 'Alfajer', 'valorant', '0;p;0;s;1;P;h;0;f;0;0l;2;0o;2;0a;1;0f;0;1b;0;A;c;5;o;1;d;1;0b;0;1b;0;S;s;0.628;o;1', '2026-11-30'],
    ['s1mple', 's1mple', 'cs2', cs({ length: 2, thickness: 2, gap: 1, r: 0, g: 255, b: 255, spreadLimit: 170, screenHeight: 960 }), '2026-12-20'],
    ['niko', 'NiKo', 'cs2', cs({ length: 2, thickness: 3, gap: 2, r: 0, g: 255, b: 145, spreadLimit: 227, screenHeight: 960 }), '2026-12-16'],
    ['zywoo', 'ZywOo', 'cs2', cs({ length: 2, thickness: 2, gap: 2, r: 218, g: 234, b: 123, a: 220, splitDistance: 2, spreadLimit: 181, screenHeight: 768 }), '2026-12-15'],
    ['m0nesy', 'm0NESY', 'cs2', cs({ length: 2, thickness: 1, gap: 1, r: 0, g: 255, b: 255, spreadLimit: 227, screenHeight: 960 }), '2026-12-11'],
    ['donk', 'donk', 'cs2', cs({ length: 2, thickness: 2, gap: 1, r: 255, g: 255, b: 0, innerSplitAlpha: 10, spreadLimit: 227, screenHeight: 960 }), '2026-12-11'],
    ['ropz', 'ropz', 'cs2', cs({ length: 4, thickness: 1, gap: 2, r: 0, g: 255, b: 0, spreadLimit: 255, screenHeight: 1080 }), '2026-12-15'],
    ['device', 'device', 'cs2', cs({ length: 2, thickness: 2, gap: 1, r: 0, g: 255, b: 255, spreadLimit: 227, screenHeight: 960 }), '2026-12-06'],
    ['twistzz', 'Twistzz', 'cs2', cs({ length: 2, thickness: 2, gap: 1, r: 0, g: 255, b: 255, spreadLimit: 213, screenHeight: 900 }), '2026-11-28'],
    ['frozen', 'Frozen', 'cs2', cs({ length: 2, thickness: 2, gap: 1, r: 0, g: 255, b: 0, outlineMode: 2, oa: 150, spreadLimit: 227, screenHeight: 960 }), '2026-12-07'],
  ];
  /** [{ id, player, game, v, code, written (true: Linkgeek wrote the code from the settings), url, updated }] */
  const LIST = RAW.map(([slug, player, game, src, updated]) => {
    const fromCode = typeof src === 'string'; const read = fromCode ? XH.decode(src) : null;
    const v = fromCode ? (read && read.game === game ? read.v : null) : XH.clean(game, src);
    const code = v ? XH.encode(game, v) : null;
    return v && code && (!fromCode || code === src) ? { id: 'pro-' + slug, player, game, v, code, written: !fromCode, url: SOURCE.players + slug + '/', updated } : null;
  }).filter(Boolean);
  return { SOURCE, CHECKED, LIST, RAW };
});
