/**
 * « Ton type de joueur » (page Statistiques, Vue d'ensemble): the rules and the texts, all in this file.
 *
 * To change a type, edit TYPES below: its rule (`when`), its name, its sentence, its colours and its drawing.
 * To change a threshold, edit LIMITS. The types are tested from top to bottom: the first whose rule is true wins.
 *
 * Used by main.js (the type is computed once a month and kept in the history) and by the window
 * (display, « Partager » image). Only the sessions tracked by Linkgeek are used: Steam gives no day-by-day history.
 * Hours of the day are read on the player's own clock; the month changes on the 1st at 1:00 Paris time (LGTime).
 */
(function (root) {
  const LG = typeof module !== 'undefined' && module.exports ? require('./lgtime') : root.LGTime;
  const H = 3600000;

  /** Below this much tracked time, no type yet (« Joue encore un peu… » with a gauge). */
  const MIN_HOURS = 5;

  /** Thresholds of the rules (shares are 0 to 1, durations in minutes). */
  const LIMITS = {
    genre: 0.5, // a genre is « yours » from half of your time
    fpsNight: 0.4, // Tacticien nocturne: FPS + at least this share at night
    weekendStrong: 0.7, // Guerrier du week-end
    nightStrong: 0.55, // Oiseau de nuit
    marathon: 180, // Marathonien: average session of 3 h or more
    oneGame: 0.75, // Fidèle au poste: one game takes this share
    morning: 0.35, // Lève-tôt
    flash: 40, // Joueur éclair: average session of 40 min or less
    explorerGames: 6, // Explorateur curieux: at least 6 games played 30 min or more…
    explorerTop: 0.35, // …and none above this share
    longSession: 90, // « longues sessions » in the summary line
  };

  /** Genres known by src/genres.js, with their name and colour on the page. */
  const GENRES = {
    fps: { name: 'Tir', short: 'FPS', color: '#ff5a6e' },
    survival: { name: 'Survie', short: 'Survie', color: '#ff9a4d' },
    adventure: { name: 'Aventure / RPG', short: 'Aventure et RPG', color: '#8b5cff' },
    builder: { name: 'Gestion / Simulation', short: 'Gestion et simulation', color: '#2fa8ff' },
    racing: { name: 'Course / Sport', short: 'Course et sport', color: '#ff4fb8' },
  };

  /** Moments of the day, on the player's clock: [first hour, last hour + 1). */
  const SLOTS = { morning: [6, 12], day: [12, 18], evening: [18, 22], night: [22, 30] };
  const SLOT_TEXT = { morning: 'Surtout le matin', day: "Surtout l'après-midi", evening: 'Surtout le soir', night: 'Surtout après 22 h' };

  // drawings: white lines on the type's colours (viewBox 160 x 160)
  const ART = (inner) => `<svg viewBox="0 0 160 160" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  const STARS = (pts) => `<g fill="#fff" stroke="none" opacity=".7">${pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>`;

  /**
   * The types, tested from top to bottom. `when(f)` reads the facts of facts() below:
   * f.genre (dominant genre or null), f.genres (share per genre), f.slots (share per moment of the day),
   * f.weekend (share of Saturday + Sunday), f.avgMin (average session), f.games (games played 30 min or more),
   * f.topShare (share of the most played game).
   */
  const TYPES = [
    { id: 'tacticien', name: 'Tacticien nocturne', line: 'Quand la maison dort, tu montes en grade.', c1: '#7d86ff', c2: '#2b1f8f',
      when: (f) => f.genre === 'fps' && f.slots.night >= LIMITS.fpsNight,
      art: ART(`<circle cx="76" cy="88" r="42" stroke-opacity=".9"/><circle cx="76" cy="88" r="18" stroke-opacity=".55"/><path d="M76 34v20M76 122v20M22 88h20M110 88h20"/><circle cx="76" cy="88" r="4.5" fill="#fff" stroke="none"/><path d="M128 18a15 15 0 1 0 14 22a12 12 0 0 1-14-22z" fill="#fff" stroke="none"/>${STARS([[28, 28, 2.6], [46, 16, 1.8], [146, 70, 2.2], [112, 30, 1.6]])}`) },
    { id: 'weekend', name: 'Guerrier du week-end', line: 'La semaine pour le reste, le week-end pour jouer.', c1: '#f59ad8', c2: '#a8247a',
      when: (f) => f.weekend >= LIMITS.weekendStrong,
      art: ART(`<rect x="22" y="38" width="116" height="96" rx="16"/><path d="M22 64h116M52 24v24M108 24v24"/><g fill="#fff" stroke="none" opacity=".45"><circle cx="40" cy="84" r="4"/><circle cx="58" cy="84" r="4"/><circle cx="76" cy="84" r="4"/><circle cx="40" cy="108" r="4"/><circle cx="58" cy="108" r="4"/><circle cx="76" cy="108" r="4"/></g><rect x="92" y="74" width="34" height="48" rx="9" fill="#fff" stroke="none"/>`) },
    { id: 'nuit', name: 'Oiseau de nuit', line: 'Tes meilleures parties commencent quand les autres dorment.', c1: '#8f9bff', c2: '#33268f',
      when: (f) => f.slots.night >= LIMITS.nightStrong,
      art: ART(`<path d="M50 126V82a30 30 0 0 1 60 0v44"/><path d="M52 64l-6-22 22 12M108 64l6-22-22 12"/><circle cx="67" cy="84" r="11"/><circle cx="93" cy="84" r="11"/><circle cx="67" cy="84" r="4" fill="#fff" stroke="none"/><circle cx="93" cy="84" r="4" fill="#fff" stroke="none"/><path d="M75 99l5 7 5-7"/><path d="M26 128h108" stroke-opacity=".6"/><path d="M134 20a11 11 0 1 0 11 15a9 9 0 0 1-11-15z" fill="#fff" stroke="none"/>${STARS([[24, 34, 2.2], [40, 20, 1.6]])}`) },
    { id: 'marathon', name: 'Marathonien', line: 'Tu lances une partie… et tu relèves la tête trois heures plus tard.', c1: '#6cb2ff', c2: '#1f4fe0',
      when: (f) => f.avgMin >= LIMITS.marathon,
      art: ART(`<circle cx="80" cy="92" r="44"/><path d="M80 48V32M66 28h28M118 60l9-9"/><path d="M80 92V64"/><path d="M80 92l18 12" stroke-opacity=".7"/><path d="M80 58a34 34 0 1 1-33 42" stroke-opacity=".45" stroke-dasharray="1 10"/>`) },
    { id: 'tireur', name: "Tireur d'élite", line: 'Viser, tirer, recommencer : la précision est ton terrain de jeu.', c1: '#ff8a7a', c2: '#d42a20',
      when: (f) => f.genre === 'fps',
      art: ART(`<circle cx="80" cy="80" r="52" stroke-opacity=".35"/><circle cx="80" cy="80" r="35" stroke-opacity=".65"/><circle cx="80" cy="80" r="18"/><circle cx="80" cy="80" r="6" fill="#fff" stroke="none"/><path d="M80 14v22M80 124v22M14 80h22M124 80h22"/><g fill="#fff" stroke="none" opacity=".8"><circle cx="92" cy="70" r="3"/><circle cx="70" cy="92" r="3"/></g>`) },
    { id: 'survivant', name: 'Survivant acharné', line: 'Faim, froid, monstres : rien ne t\'arrête.', c1: '#ffa36b', c2: '#d8480c',
      when: (f) => f.genre === 'survival',
      art: ART(`<path d="M16 126L62 52l46 74z"/><path d="M62 52v74M48 126l14-26 14 26" stroke-opacity=".75"/><path d="M128 126c-12 0-19-8-19-17 0-10 8-15 10-25 6 5 9 10 9 15 3-3 4-6 4-10 8 6 13 13 13 20 0 9-6 17-17 17z" fill="#fff" stroke="none"/><path d="M10 136h140" stroke-opacity=".5"/>${STARS([[120, 30, 2.4], [140, 50, 1.8], [96, 22, 1.6]])}`) },
    { id: 'aventurier', name: 'Aventurier au long cours', line: 'Une quête de plus, et encore une autre.', c1: '#c6a6ff', c2: '#6a2fe8',
      when: (f) => f.genre === 'adventure',
      art: ART(`<path d="M22 48l38-13 40 13 38-13v86l-38 13-40-13-38 13z"/><path d="M60 35v86M100 48v86" stroke-opacity=".45"/><path d="M38 104c12-4 16-18 30-20s18 8 30 2 10-20 22-24" stroke-dasharray="2 10" stroke-opacity=".95"/><path d="M114 50l12 12M126 50l-12 12"/>`) },
    { id: 'architecte', name: 'Architecte patient', line: 'Tu construis, tu optimises, et tout finit par tourner.', c1: '#7fd4ff', c2: '#0a74e8',
      when: (f) => f.genre === 'builder',
      art: ART(`<rect x="24" y="96" width="34" height="34" rx="5"/><rect x="58" y="96" width="34" height="34" rx="5" stroke-opacity=".7"/><rect x="41" y="62" width="34" height="34" rx="5" fill="#fff" fill-opacity=".28"/><path d="M124 130V26M124 26H74M124 42l-16-16M86 26v22"/><rect x="78" y="48" width="16" height="11" rx="2" fill="#fff" stroke="none"/><path d="M110 130h28" stroke-opacity=".6"/>`) },
    { id: 'pilote', name: 'As du volant', line: 'La ligne d\'arrivée t\'appelle, au volant comme sur le terrain.', c1: '#ff8fa6', c2: '#e0173f',
      when: (f) => f.genre === 'racing',
      art: ART(`<circle cx="90" cy="82" r="44"/><circle cx="90" cy="82" r="11" fill="#fff" stroke="none"/><path d="M50 74c13-4 26-6 40-6s27 2 40 6M90 93v32"/><path d="M14 58h24M6 82h26M14 106h24" stroke-opacity=".6"/>`) },
    { id: 'fidele', name: 'Fidèle au poste', line: 'Un jeu te suffit : tu en connais chaque recoin.', c1: '#ff9cc0', c2: '#cf2f68',
      when: (f) => f.topShare >= LIMITS.oneGame,
      art: ART(`<path d="M46 60h68a26 26 0 0 1 26 26v8a18 18 0 0 1-31 13l-9-11H60l-9 11a18 18 0 0 1-31-13v-8a26 26 0 0 1 26-26z"/><path d="M80 100c-11-7-17-12-17-20a8.5 8.5 0 0 1 17-3a8.5 8.5 0 0 1 17 3c0 8-6 13-17 20z" fill="#fff" stroke="none"/><path d="M42 80v14M35 87h14" stroke-opacity=".8"/><circle cx="116" cy="82" r="3.5" fill="#fff" stroke="none"/><circle cx="126" cy="92" r="3.5" fill="#fff" stroke="none"/><path d="M80 24v12M74 30h12" stroke-opacity=".6"/>`) },
    { id: 'levetot', name: 'Lève-tôt', line: 'Une partie avec le café : tu joues avant tout le monde.', c1: '#ffb38a', c2: '#f0562b',
      when: (f) => f.slots.morning >= LIMITS.morning,
      art: ART(`<path d="M18 112h124"/><path d="M42 112a38 38 0 0 1 76 0" fill="#fff" fill-opacity=".28"/><path d="M80 52V34M42 66L30 54M118 66l12-12M24 92H10M150 92h-14" stroke-opacity=".85"/><path d="M40 130h80" stroke-opacity=".5"/>`) },
    { id: 'eclair', name: 'Joueur éclair', line: 'Des parties courtes et intenses, glissées entre deux choses.', c1: '#8be0ff', c2: '#1d5fe6',
      when: (f) => f.avgMin <= LIMITS.flash,
      art: ART(`<path d="M94 16L44 88h32l-12 56 52-76H84z" fill="#fff" stroke="none"/><path d="M126 40l12-7M130 64h14M30 104l-12 7M26 82H12" stroke-opacity=".7"/>`) },
    { id: 'explorateur', name: 'Explorateur curieux', line: 'Toujours un nouveau jeu à essayer.', c1: '#b39cff', c2: '#4f2de0',
      when: (f) => f.games >= LIMITS.explorerGames && f.topShare <= LIMITS.explorerTop,
      art: ART(`<path d="M28 100l76-40 10 20-76 40z"/><path d="M104 60l12-7 10 20-12 7"/><path d="M62 108l-14 32M70 104l14 36"/><circle cx="40" cy="42" r="13" fill="#fff" stroke="none"/><path d="M18 52c10-10 32-22 46-18" stroke-opacity=".7"/>${STARS([[122, 26, 2.6], [140, 44, 1.8], [100, 20, 1.6], [146, 112, 2.2]])}`) },
    { id: 'polyvalent', name: 'Touche-à-tout', line: 'Un peu de tout, à toute heure : impossible de te mettre dans une case.', c1: '#9aa4ff', c2: '#4040e0',
      when: () => true,
      art: ART(`<rect x="22" y="72" width="50" height="50" rx="11"/><g fill="#fff" stroke="none"><circle cx="36" cy="86" r="4.5"/><circle cx="47" cy="97" r="4.5"/><circle cx="58" cy="108" r="4.5"/></g><circle cx="112" cy="56" r="22" stroke-opacity=".85"/><path d="M98 134l20-34 20 34z" fill="#fff" fill-opacity=".3"/>${STARS([[30, 34, 2.4], [60, 22, 1.8]])}`) },
  ];
  const BY_ID = Object.fromEntries(TYPES.map((t) => [t.id, t]));

  /** Drawing shown while there is not enough data yet. */
  const MYSTERY = ART(`<circle cx="80" cy="80" r="50" stroke-opacity=".35" stroke-dasharray="2 12"/><path d="M62 64a18 18 0 1 1 26 16c-6 3-8 7-8 13" /><circle cx="80" cy="112" r="4.5" fill="#fff" stroke="none"/>`);

  /**
   * Facts of the sessions between from and to (ms), used by the rules.
   * sessions: [{ gameId, start, end }]; genreOf(gameId) → array of genre keys (src/genres.js).
   */
  function facts(sessions, genreOf, from = 0, to = Infinity) {
    const perGame = new Map();
    const genres = {};
    const slots = { morning: 0, day: 0, evening: 0, night: 0 };
    let total = 0, count = 0, weekend = 0;
    for (const s of sessions || []) {
      const a = Math.max(s.start, from), b = Math.min(s.end, to);
      if (!(b - a >= 60000)) continue;
      const ms = b - a;
      total += ms; count++;
      perGame.set(s.gameId, (perGame.get(s.gameId) || 0) + ms);
      const gs = (genreOf(s.gameId) || []).filter((k) => GENRES[k]);
      for (const k of gs.length ? gs : ['other']) genres[k] = (genres[k] || 0) + ms / (gs.length || 1);
      // hour by hour on the player's clock: moment of the day and weekend
      for (let t = a; t < b;) {
        const d = new Date(t);
        const next = Math.min(b, new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime());
        const part = next - t, h = d.getHours(), day = d.getDay();
        const slot = h >= 6 && h < 12 ? 'morning' : h >= 12 && h < 18 ? 'day' : h >= 18 && h < 22 ? 'evening' : 'night';
        slots[slot] += part;
        if (day === 0 || day === 6) weekend += part;
        t = next > t ? next : t + H;
      }
    }
    const share = (x) => (total ? Math.round((x / total) * 1000) / 1000 : 0);
    const gShare = Object.fromEntries(Object.entries(genres).map(([k, v]) => [k, share(v)]));
    const known = Object.keys(GENRES).filter((k) => gShare[k]).sort((x, y) => gShare[y] - gShare[x]);
    const top = [...perGame].sort((x, y) => y[1] - x[1])[0];
    const slotShares = Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, share(v)]));
    return {
      hours: Math.round((total / H) * 10) / 10,
      sessions: count,
      avgMin: count ? Math.round(total / count / 60000) : 0,
      games: [...perGame.values()].filter((v) => v >= 30 * 60000).length,
      top: top ? top[0] : null,
      topShare: top ? share(top[1]) : 0,
      genre: known[0] && gShare[known[0]] >= LIMITS.genre ? known[0] : null,
      genres: gShare,
      slot: Object.keys(slotShares).sort((x, y) => slotShares[y] - slotShares[x])[0],
      slots: slotShares,
      weekend: share(weekend),
    };
  }

  /** The type of these facts: the first rule that is true. */
  function pick(f) { return TYPES.find((t) => t.when(f)) || TYPES[TYPES.length - 1]; }

  /** The short reasons shown under the type (« FPS, surtout après 22 h, longues sessions »), as separate phrases. */
  function reasons(f) {
    const out = [f.genre ? GENRES[f.genre].short : 'Jeux variés'];
    if (f.slots[f.slot] >= 0.35) out.push(SLOT_TEXT[f.slot]);
    if (f.weekend >= 0.55) out.push('Surtout le week-end');
    out.push(f.avgMin >= LIMITS.longSession ? 'Longues sessions' : f.avgMin <= LIMITS.flash ? 'Sessions courtes' : 'Sessions moyennes');
    return out.slice(0, 3);
  }

  /** Time per genre, from [{ gameId, ms }]: a game in two genres counts half in each; games without a genre go in 'other'. */
  function genreTime(items, genreOf) {
    const out = {};
    for (const { gameId, ms } of items) {
      if (!(ms > 0)) continue;
      const gs = (genreOf(gameId) || []).filter((k) => GENRES[k]);
      for (const k of gs.length ? gs : ['other']) out[k] = (out[k] || 0) + ms / (gs.length || 1);
    }
    return out;
  }

  /** The Linkgeek month of t (it starts on the 1st at 1:00 Paris): its key « YYYY-MM », its start and the previous month's. */
  function monthOf(t = Date.now()) {
    const m = LG.monthStart(t);
    const prev = LG.monthStart(m.start - 1);
    const key = (x) => `${x.year}-${String(x.month + 1).padStart(2, '0')}`;
    return { key: key(m), start: m.start, prevKey: key(prev), prevStart: prev.start };
  }

  /**
   * The type to show this month, computed once: from last month's sessions, or from all of them while last month
   * has less than MIN_HOURS (a new player). history = { 'YYYY-MM': { type, facts, basis, at } }, changed in place.
   * Returns true when it added this month's entry (the caller saves).
   */
  function ensureMonth(history, sessions, genreOf, t = Date.now()) {
    const m = monthOf(t);
    if (history[m.key]) return false;
    let f = facts(sessions, genreOf, m.prevStart, m.start), basis = 'month';
    if (f.hours < MIN_HOURS) { f = facts(sessions, genreOf, 0, t); basis = 'all'; }
    if (f.hours < MIN_HOURS) return false;
    history[m.key] = { type: pick(f).id, facts: f, basis, at: t };
    for (const k of Object.keys(history).sort().slice(0, -24)) delete history[k]; // two years are kept
    return true;
  }

  const api = { MIN_HOURS, LIMITS, GENRES, SLOTS, TYPES, BY_ID, MYSTERY, facts, pick, reasons, genreTime, monthOf, ensureMonth };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PlayerType = api;
})(typeof window !== 'undefined' ? window : globalThis);
