/**
 * Shop: themes and profile frames bought with tokens ("Geek Coins").
 * Tokens are earned by completing challenges (1 token per 8 XP) and by reaching
 * new levels (20 + 5 × level). XP gifts from the admin do not give tokens for
 * the challenge part. Everything is stored locally in store.data.shop.
 *
 * Since 2.1 the Boutique sells 10 items a day (4 common, 3 rare, 2 epic, 1 legendary),
 * the same for every player: the selection comes from the date and changes at 1:00
 * (Paris time). Items are grouped in 4 collections. The themes and frames sold before
 * 2.1 are no longer sold: their owners keep them (LEGACY_*).
 */
const RARITIES = {
  common: { name: 'Commun', order: 0, price: 500 },
  rare: { name: 'Rare', order: 1, price: 1000 },
  epic: { name: 'Épique', order: 2, price: 1800 },
  legendary: { name: 'Légendaire', order: 3, price: 3000 },
};
const DAILY_SLOTS = { legendary: 1, epic: 2, rare: 3, common: 4 }; // 10 items, shown in this order
const COLLECTIONS = {
  elements: { name: 'Éléments' },
  arcade: { name: 'Arcade & rétro' },
  matieres: { name: 'Matières précieuses' },
  cosmos: { name: 'Cosmos & arcanes' },
};
const rg = (rgb, a = 0.35) => `radial-gradient(120px 60px at 90% 0%, rgba(${rgb},${a}), transparent)`;
/** c: colours of the little preview drawn in the Boutique (the full look is in styles.css). */
const THEMES = [
  // ---- Éléments
  { id: 'sable', col: 'elements', rarity: 'common', name: 'Sable', desc: 'Dunes au crépuscule, ocre et sable chaud',
    c: { bg: '#2a1428', side: '#26141f', card: '#33202a', text: '#fdf0e2', muted: '#b89578', accent: 'linear-gradient(135deg,#f0a860,#ffd9a8)', glow: rg('232,148,79', 0.5) }, symbol: '#ffd9a8' },
  { id: 'givre', col: 'elements', rarity: 'common', name: 'Givre', desc: 'Bleu glacier et blanc de neige, net et lumineux',
    c: { bg: '#06101a', side: '#0a1624', card: '#14263b', text: '#eef8ff', muted: '#7f9db5', accent: 'linear-gradient(135deg,#8fd3ff,#e6f6ff)', glow: rg('143,211,255', 0.3) }, symbol: '#d6f0ff' },
  { id: 'abysses', col: 'elements', rarity: 'rare', name: 'Abysses', desc: 'Presque noir, points lumineux turquoise qui flottent',
    c: { bg: '#010a12', side: '#010a12', card: '#06182a', text: '#dffbff', muted: '#5f98b0', accent: 'linear-gradient(135deg,#1de9d0,#00b8ff)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(29,233,208,0.35), transparent)' }, symbol: '#00b8ff' },
  { id: 'volcan', col: 'elements', rarity: 'epic', name: 'Volcan', desc: 'Rivières de lave incandescente sur une croûte de roche noire',
    c: { bg: '#0e0605', side: '#0e0605', card: '#241410', text: '#fff0e8', muted: '#b27a64', accent: 'linear-gradient(135deg,#ff5a1f,#ffc23d)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(255,90,31,0.35), transparent)' }, symbol: '#ffc23d' },
  { id: 'pyramides', col: 'elements', rarity: 'legendary', name: 'Pyramides', desc: 'Pyramides sous une lune géante, sable porté par le vent et étoiles qui scintillent',
    c: { bg: '#05060f', side: '#0a0c1c', card: '#161838', text: '#fff6dc', muted: '#a89a80', accent: 'linear-gradient(135deg,#f7e08a,#d9922a)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(245,217,138,0.3), transparent)' }, symbol: '#f5d98a' },
  // ---- Arcade & rétro
  { id: 'bits16', col: 'arcade', rarity: 'common', name: '16 bits', desc: 'Fenêtres bleues à bordure blanche, façon RPG 16 bits',
    c: { bg: '#0a0f3c', side: '#0d1450', card: '#182a86', text: '#ffffff', muted: '#9fb0f0', accent: 'linear-gradient(135deg,#ffd43a,#ffffff)', glow: rg('255,212,58', 0.25) }, symbol: '#ffffff' },
  { id: 'ambre', col: 'arcade', rarity: 'rare', name: 'Écran ambre', desc: 'Terminal noir et ambre, lignes de balayage, blocs à contour',
    c: { bg: '#0c0700', side: '#0c0700', card: '#160e02', text: '#ffc24d', muted: '#9a6d1c', accent: 'linear-gradient(135deg,#ffb000,#ff8a00)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(255,176,0,0.35), transparent)' }, symbol: '#ff8a00' },
  { id: 'vapor', col: 'arcade', rarity: 'rare', name: 'Vaporwave', desc: 'Motifs géométriques roses et turquoise des années 90',
    c: { bg: '#170b2b', side: '#170b2b', card: '#26143f', text: '#fff0fb', muted: '#a380c0', accent: 'linear-gradient(135deg,#ff71ce,#01cdfe)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(255,113,206,0.35), transparent)' }, symbol: '#01cdfe' },
  { id: 'arcade', col: 'arcade', rarity: 'epic', name: 'Borne d\'arcade', desc: 'Pixels cyan, blocs à contour magenta et ombre jaune',
    c: { bg: '#0a0414', side: '#0a0414', card: '#1a0a2e', text: '#fff4fe', muted: '#9a72b8', accent: 'linear-gradient(135deg,#ff2bd6,#00e5ff)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(255,43,214,0.35), transparent)' }, symbol: '#00e5ff' },
  { id: 'glitch', col: 'arcade', rarity: 'epic', name: 'Glitch', desc: 'Tranches colorées décalées, comme une image abîmée',
    c: { bg: '#07080a', side: '#07080a', card: '#14161b', text: '#f2f5f7', muted: '#7d858f', accent: 'linear-gradient(135deg,#ff1f5a,#00f0ff)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(255,31,90,0.35), transparent)' }, symbol: '#00f0ff' },
  // ---- Matières précieuses
  { id: 'cuivre', col: 'matieres', rarity: 'common', name: 'Cuivre', desc: 'Tôle industrielle, blocs à bordure cuivre et ombre dure',
    c: { bg: '#161210', side: '#161210', card: '#2a211c', text: '#fbeee6', muted: '#a98a76', accent: 'linear-gradient(135deg,#d9774a,#f2b38f)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(217,119,74,0.35), transparent)' }, symbol: '#f2b38f' },
  { id: 'jade', col: 'matieres', rarity: 'common', name: 'Jade', desc: 'Verre de jade lisse, reflets doux, blocs translucides',
    c: { bg: '#06231a', side: '#06231a', card: '#0d3326', text: '#ecfff6', muted: '#7ebb9f', accent: 'linear-gradient(135deg,#41d9a2,#bff5dd)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(65,217,162,0.35), transparent)' }, symbol: '#bff5dd' },
  { id: 'obsidienne', col: 'matieres', rarity: 'rare', name: 'Obsidienne', desc: 'Verre noir brisé en facettes violettes',
    c: { bg: '#07060b', side: '#07060b', card: '#1b1728', text: '#f1ecff', muted: '#7d72a0', accent: 'linear-gradient(135deg,#8b6bff,#d4c4ff)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(139,107,255,0.35), transparent)' }, symbol: '#d4c4ff' },
  { id: 'marbre', col: 'matieres', rarity: 'epic', name: 'Marbre blanc', desc: 'Thème clair : marbre blanc veiné de gris, dorures sobres',
    c: { bg: '#f2efe9', side: '#e7e2d8', card: '#ffffff', text: '#2a2620', muted: '#9a917f', accent: 'linear-gradient(135deg,#c8962a,#f2d27a)', glow: 'linear-gradient(130deg, transparent 52%, rgba(120,110,95,.2) 53%, transparent 55%)' }, symbol: '#2a2620', light: true },
  { id: 'matrix', col: 'arcade', rarity: 'legendary', name: 'Matrix', desc: 'Pluie de code sur deux plans, balayage CRT et blocs vert phosphore',
    c: { bg: '#000000', side: '#000000', card: '#061209', text: '#c9ffd9', muted: '#3f8a57', accent: 'linear-gradient(135deg,#00ff66,#00b84a)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(0,255,102,0.3), transparent)' }, symbol: '#7dffad' },
  // ---- Cosmos & arcanes
  { id: 'minuit', col: 'cosmos', rarity: 'common', name: 'Minuit', desc: 'Grande lune pâle sur un ciel bleu nuit étoilé',
    c: { bg: '#060a1a', side: '#060a1a', card: '#14203c', text: '#eef2ff', muted: '#8190bd', accent: 'linear-gradient(135deg,#aab6f0,#e8eeff)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(170,182,240,0.35), transparent)' }, symbol: '#e8eeff' },
  { id: 'astral', col: 'cosmos', rarity: 'rare', name: 'Astral', desc: 'Roue du zodiaque en argent sur nuit violette, blocs en verre',
    c: { bg: '#0a0618', side: '#0a0618', card: '#1a1236', text: '#f0ecff', muted: '#9a90c4', accent: 'linear-gradient(135deg,#c8c0f0,#ffffff)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(200,192,240,0.35), transparent)' }, symbol: '#ffffff' },
  { id: 'comete', col: 'cosmos', rarity: 'rare', name: 'Comète', desc: 'Une grande traînée turquoise traverse la nuit violette',
    c: { bg: '#080617', side: '#080617', card: '#1d1842', text: '#eef0ff', muted: '#7f77b4', accent: 'linear-gradient(135deg,#43e8d8,#8a7dff)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(67,232,216,0.35), transparent)' }, symbol: '#8a7dff' },
  { id: 'eclipse', col: 'cosmos', rarity: 'epic', name: 'Éclipse', desc: 'Disque noir et couronne dorée en haut à droite',
    c: { bg: '#050505', side: '#050505', card: '#1a1a1a', text: '#fff8e8', muted: '#8a806c', accent: 'linear-gradient(135deg,#ffc04d,#ffe7a3)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(255,192,77,0.35), transparent)' }, symbol: '#ffe7a3' },
  { id: 'galaxy', col: 'cosmos', rarity: 'legendary', name: 'Galaxie', desc: 'Galaxie spirale qui tourne, étoiles en profondeur et étoiles filantes',
    c: { bg: '#04020b', side: '#04020b', card: '#130f27', text: '#efeaff', muted: '#8c82b8', accent: 'linear-gradient(135deg,#a855f7,#ec4899 55%,#38bdf8)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(168,85,247,0.4), transparent)' }, symbol: '#38bdf8' },
];
/**
 * Profile picture frames: once bought, chosen like the rank frames ("Modifier le profil")
 * and seen by friends (users/{uid}/frame). Ids start with "f_" so they never clash with rank keys.
 */
const FRAMES = [
  { id: 'f_braise', col: 'elements', rarity: 'common', name: 'Braise', desc: 'Un dégradé de braise rougeoyante' },
  { id: 'f_maree', col: 'elements', rarity: 'rare', name: 'Marée', desc: 'Une eau turquoise qui ondule sans fin' },
  { id: 'f_orage', col: 'elements', rarity: 'epic', name: 'Orage', desc: 'Des éclairs qui tournent et crépitent' },
  { id: 'f_phenix', col: 'elements', rarity: 'legendary', name: 'Phénix', desc: 'Des flammes qui tourbillonnent et des étincelles qui s\'envolent' },
  { id: 'f_cartouche', col: 'arcade', rarity: 'common', name: 'Cartouche', desc: 'Le plastique gris des consoles d\'antan' },
  { id: 'f_pixel', col: 'arcade', rarity: 'rare', name: '8 bits', desc: 'Des coins en pixels et des couleurs qui défilent' },
  { id: 'f_crt', col: 'arcade', rarity: 'epic', name: 'Néon CRT', desc: 'Un double néon magenta et cyan qui grésille' },
  { id: 'f_boss', col: 'arcade', rarity: 'legendary', name: 'Boss final', desc: 'Une bordure en fusion secouée par un glitch RGB' },
  { id: 'f_acier', col: 'matieres', rarity: 'common', name: 'Acier brossé', desc: 'Un métal brossé aux reflets froids' },
  { id: 'f_marbre', col: 'matieres', rarity: 'rare', name: 'Marbre', desc: 'Des veines de marbre qui glissent lentement' },
  { id: 'f_or', col: 'matieres', rarity: 'epic', name: 'Or liquide', desc: 'De l\'or poli parcouru d\'un reflet' },
  { id: 'f_lune', col: 'cosmos', rarity: 'common', name: 'Lune', desc: 'Une pierre lunaire argentée et ses cratères' },
  { id: 'f_constel', col: 'cosmos', rarity: 'rare', name: 'Constellation', desc: 'Un ciel de nuit et des étoiles qui scintillent' },
  { id: 'f_sceau', col: 'cosmos', rarity: 'epic', name: 'Sceau', desc: 'Un anneau runique doré qui tourne lentement' },
  { id: 'f_trounoir', col: 'cosmos', rarity: 'legendary', name: 'Trou noir', desc: 'Un disque d\'accrétion qui tourbillonne autour de ta photo' },
];
for (const it of [...THEMES, ...FRAMES]) it.price = RARITIES[it.rarity].price;

/* ---- Sold before 2.1: kept for their owners, no longer in the daily Boutique ---- */
const LEGACY_THEMES = [
  { id: 'neon', rarity: 'common', name: 'Néon', desc: 'Rose électrique et cyan, ambiance arcade', price: 600,
    c: { bg: '#0b0612', side: '#120a1d', card: '#1d1230', text: '#fbeaff', muted: '#7b5f93', accent: 'linear-gradient(135deg,#ff2bd6,#00e5ff)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(255,43,214,.4), transparent)' }, symbol: '#ffd1f6' },
  { id: 'ocean', rarity: 'common', name: 'Océan', desc: 'Bleu profond et turquoise, calme et lisible', price: 600,
    c: { bg: '#04121c', side: '#071a27', card: '#0d2638', text: '#e6f6ff', muted: '#4f7a92', accent: 'linear-gradient(135deg,#1aa3ff,#2ee6c5)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(26,163,255,.35), transparent)' }, symbol: '#bfe6ff' },
  { id: 'forest', rarity: 'common', name: 'Forêt', desc: 'Verts sombres et lumière dorée', price: 750,
    c: { bg: '#07110b', side: '#0b1910', card: '#13251a', text: '#eafbef', muted: '#5d8068', accent: 'linear-gradient(135deg,#3ddc84,#d4e157)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(61,220,132,.3), transparent)' }, symbol: '#c8f5d6' },
  { id: 'ember', rarity: 'common', name: 'Braise', desc: 'Rouge volcanique et orange incandescent', price: 900,
    c: { bg: '#120706', side: '#1a0b09', card: '#2a1210', text: '#fff0ea', muted: '#8f5f55', accent: 'linear-gradient(135deg,#ff4d2e,#ffb02e)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(255,77,46,.38), transparent)' }, symbol: '#ffd2c4' },
  { id: 'sakura', rarity: 'rare', name: 'Sakura', desc: 'Rose pastel sur nuit violette', price: 1050,
    c: { bg: '#130b12', side: '#1a0f19', card: '#2a1828', text: '#fff0f7', muted: '#93708a', accent: 'linear-gradient(135deg,#ff9ecf,#c39bff)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(255,158,207,.33), transparent)' }, symbol: '#ffd6ea' },
  { id: 'synthwave', rarity: 'rare', name: 'Synthwave', desc: 'Coucher de soleil rétro des années 80', price: 1350,
    c: { bg: '#10061f', side: '#170a2b', card: '#26103f', text: '#fff1e6', muted: '#8a6aa8', accent: 'linear-gradient(135deg,#ff6a3d,#ff2e88 50%,#8a2eff)', glow: 'radial-gradient(140px 70px at 90% 0%, rgba(255,106,61,.4), transparent)' }, symbol: '#ffc9a8' },
  { id: 'royal', rarity: 'rare', name: 'Or royal', desc: 'Noir laqué et feuille d\'or', price: 1800,
    c: { bg: '#080706', side: '#0f0d0a', card: '#1c1812', text: '#fbf3df', muted: '#857a5f', accent: 'linear-gradient(135deg,#f7d774,#c8962a)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(247,215,116,.28), transparent)' }, symbol: '#f7e3a8' },
  { id: 'aurora', rarity: 'rare', name: 'Aurore boréale', desc: 'Voiles verts et violets qui ondulent dans la nuit polaire', price: 1500,
    c: { bg: '#040a12', side: '#07101b', card: '#0d1a29', text: '#e6fbff', muted: '#5f8aa0', accent: 'linear-gradient(135deg,#3dffb5,#7a5cff)', glow: 'radial-gradient(160px 70px at 70% 0%, rgba(61,255,181,.35), transparent), radial-gradient(120px 60px at 95% 10%, rgba(122,92,255,.35), transparent)' }, symbol: '#b6ffe6' },
  { id: 'holo', rarity: 'epic', name: 'Holographique', desc: 'Reflets irisés qui changent de couleur en permanence', price: 3750,
    c: { bg: '#0a0a12', side: '#10101b', card: '#1a1a2b', text: '#f6f5ff', muted: '#8d8bb0', accent: 'linear-gradient(135deg,#ff7ad9,#7af0ff 35%,#b7ff7a 65%,#ffd27a)', glow: 'radial-gradient(150px 70px at 85% 0%, rgba(122,240,255,.35), transparent), radial-gradient(110px 60px at 15% 100%, rgba(255,122,217,.3), transparent)' }, symbol: '#ffffff' },
  { id: 'tempete', rarity: 'legendary', name: 'Tempête', desc: 'Mer déchaînée sous des nuages noirs, pluie battante et éclairs', price: 3000,
    c: { bg: '#070a16', side: '#070a16', card: '#172042', text: '#eef2ff', muted: '#8391c2', accent: 'linear-gradient(135deg,#6f95ff,#dfe8ff)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(143,176,255,0.35), transparent)' }, symbol: '#dfe8ff' },
  { id: 'cristal', rarity: 'legendary', name: 'Cristal', desc: 'Géode d\'améthyste : cristaux géants, reflets irisés et éclats qui scintillent', price: 3000,
    c: { bg: '#080515', side: '#080515', card: '#1d1544', text: '#f6f1ff', muted: '#9a8cc8', accent: 'linear-gradient(135deg,#7be8ff,#b79bff)', glow: 'radial-gradient(120px 60px at 90% 0%, rgba(183,155,255,0.4), transparent)' }, symbol: '#c9b5ff' },
  { id: 'cyber', rarity: 'epic', name: 'Cyberpunk', desc: 'Jaune néon, cyan, scanlines et glitch d\'une ville de 2099', price: 2700,
    c: { bg: '#07070c', side: '#0e0d14', card: '#17151f', text: '#fdf8c8', muted: '#7d7890', accent: 'linear-gradient(135deg,#fcee0a,#00f0ff)', glow: 'radial-gradient(140px 60px at 90% 0%, rgba(252,238,10,.3), transparent)' }, symbol: '#fcee0a' },
];
const LEGACY_FRAMES = [
  { id: 'f_inferno', name: 'Inferno', desc: 'Des flammes qui ondulent et vacillent autour de ta photo' },
  { id: 'f_glacier', name: 'Glacier', desc: 'Glace polie et reflets givrés qui glissent' },
  { id: 'f_prism', name: 'Prisme', desc: 'Un arc-en-ciel qui tourne sans fin' },
  { id: 'f_void', name: 'Néant', desc: 'Une spirale cosmique violette qui pulse lentement' },
];
for (const it of [...LEGACY_THEMES, ...LEGACY_FRAMES]) { it.legacy = true; delete it.price; }
const ALL_THEMES = [...THEMES, ...LEGACY_THEMES];
const ALL_FRAMES = [...FRAMES, ...LEGACY_FRAMES];

const nowMs = () => Number(process.env.LINKGEEK_TEST_NOW) || Date.now(); // tests can fake the date

/* ---- Daily Boutique: same 10 items for everyone, new ones every day at 1:00 (Paris time) ---- */
const SHOP_TZ = 'Europe/Paris';
const ROTATE_HOUR = 1;
const tzFmt = new Intl.DateTimeFormat('en-GB', { timeZone: SHOP_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function tzParts(t) {
  const p = Object.fromEntries(tzFmt.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute };
}
const tzOffset = (t) => { const p = tzParts(t); return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - Math.floor(t / 60000) * 60000; };
/** The Boutique day (YYYY-MM-DD): the Paris date one hour earlier, so it turns at 1:00. */
function shopDay(t = nowMs()) {
  const p = tzParts(t - ROTATE_HOUR * 3600000);
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}
/** When the next Boutique opens (timestamp of the next 1:00 in Paris). */
function nextRotation(t = nowMs()) {
  const [y, m, d] = shopDay(t).split('-').map(Number);
  const wall = Date.UTC(y, m - 1, d + 1, ROTATE_HOUR, 0);
  let at = wall - tzOffset(t);
  at = wall - tzOffset(at); // summer / winter time
  return at;
}
const prevDay = (day) => { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10); };
/** Small seeded random generator: the same day gives the same Boutique on every PC. */
function seeded(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h += 0x6d2b79f5; let x = h; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
/** The ids on sale on a given day: 1 legendary, 2 epic, 3 rare, 4 common; yesterday's items come back last. */
function dailyIds(day, avoidYesterday = true) {
  const rnd = seeded(`linkgeek-shop-${day}`);
  const before = avoidYesterday ? new Set(dailyIds(prevDay(day), false)) : new Set();
  const out = [];
  for (const [rar, n] of Object.entries(DAILY_SLOTS)) {
    const pool = [...THEMES, ...FRAMES].filter((it) => it.rarity === rar).map((it) => ({ id: it.id, k: rnd() + (before.has(it.id) ? 1 : 0) }));
    pool.sort((a, b) => a.k - b.k);
    out.push(...pool.slice(0, n).map((x) => x.id));
  }
  return out;
}

/**
 * Daily wheel: one free spin per day (local midnight). Weights are percentages,
 * from the most likely prize to the rarest. A theme won when every theme is
 * already owned is paid as THEME_DUPLICATE tokens instead.
 */
const WHEEL = [
  // keys kept from the first economy (they style the slices); amounts lowered in 1.8.1
  { key: 'c10', kind: 'coins', n: 5, w: 35 },
  { key: 'x15', kind: 'xp', n: 15, w: 25 },
  { key: 'c25', kind: 'coins', n: 10, w: 18 },
  { key: 'x35', kind: 'xp', n: 35, w: 12 },
  { key: 'c50', kind: 'coins', n: 25, w: 8 },
  { key: 'theme', kind: 'theme', n: 1, w: 2 },
];
const THEME_ODDS = { common: 60, rare: 28, epic: 10, legendary: 2 }; // wheel "random theme" prize
const THEME_DUPLICATE = 150;
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/**
 * Login streak: opening Linkgeek on consecutive days gives a growing token bonus
 * (day 1 → 10 … day 7 and after → 50). Missing a day starts again at day 1.
 */
const STREAK_BONUS = [10, 15, 20, 25, 30, 35, 50];
const streakBonus = (n) => STREAK_BONUS[Math.min(Math.max(n, 1), STREAK_BONUS.length) - 1];

/**
 * Offre du jour: one of today's 10 items the player does not own, at -30 % until the
 * Boutique changes. Picked at the first look of the day and kept in store.data.shop.deal,
 * so it does not change after a restart or a purchase.
 */
const DEAL_PCT = 30;
const dealPrice = (price) => Math.max(5, Math.round((price * (100 - DEAL_PCT)) / 100 / 5) * 5);

const XP_PER_TOKEN = 8;
const tokensForXp = (xp) => Math.max(0, Math.round(xp / XP_PER_TOKEN));
const tokensForLevel = (lv) => 20 + 5 * lv;

const findItem = (id) => {
  const t = ALL_THEMES.find((x) => x.id === id);
  if (t) return { ...t, kind: 'theme' };
  const f = ALL_FRAMES.find((x) => x.id === id);
  return f ? { ...f, kind: 'frame' } : null;
};

class Shop {
  /** legacyOk: who may see and use the old items (sold before 2.1). Set by main.js to the admin check. */
  constructor(store) { this.store = store; this.legacyOk = () => true; }

  /** False for an old item when this account may not see it. */
  visible(it) { return !(it && it.legacy) || this.legacyOk(); }

  get data() {
    const d = this.store.data;
    if (!d.shop || typeof d.shop !== 'object') d.shop = {};
    const s = d.shop;
    s.coins = Number(s.coins) || 0;
    s.owned = Array.isArray(s.owned) ? s.owned : [];
    s.frames = Array.isArray(s.frames) ? s.frames : []; // bought profile frames
    s.log = Array.isArray(s.log) ? s.log : [];   // [{ at, n, why }]
    return s;
  }

  owns(id) { return this.data.owned.includes(id) && this.visible(ALL_THEMES.find((t) => t.id === id)); }
  ownsItem(it) { return it.kind === 'frame' ? this.data.frames.includes(it.id) : this.data.owned.includes(it.id); }

  /** Today's Boutique: { day, endsAt, ids }. */
  today(now = nowMs()) {
    const day = shopDay(now);
    return { day, endsAt: nextRotation(now), ids: dailyIds(day) };
  }

  /** Today's deal ({ id, kind, name, price, was, pct, endsAt, owned }) or null. */
  deal(now = nowMs()) {
    const s = this.data;
    const { day, endsAt, ids } = this.today(now);
    if (!s.deal || s.deal.day !== day) {
      const pool = ids.filter((id) => !this.ownsItem(findItem(id)));
      s.deal = { day, id: pool.length ? pool[require('crypto').randomInt(pool.length)] : null };
      this.store.save();
    }
    const it = s.deal.id && findItem(s.deal.id);
    if (!it || !ids.includes(it.id)) return null;
    return {
      id: it.id, kind: it.kind, name: it.name, desc: it.desc, rarity: it.rarity,
      price: dealPrice(it.price), was: it.price, pct: DEAL_PCT, endsAt, owned: this.ownsItem(it),
    };
  }

  /** Price paid today for an item: the deal price if it is today's deal. */
  priceOf(it, now = nowMs()) {
    const d = this.data.deal;
    return d && d.day === shopDay(now) && d.id === it.id ? dealPrice(it.price) : it.price;
  }

  ownedFrames() { return this.data.frames.filter((id) => ALL_FRAMES.some((f) => f.id === id && this.visible(f))); }

  /** Buys one of today's items (theme or frame). Returns the item. */
  buy(id) {
    const it = findItem(String(id));
    if (!it) throw new Error('Article introuvable');
    const s = this.data;
    if (this.ownsItem(it)) throw new Error(it.kind === 'frame' ? 'Tu possèdes déjà ce contour' : 'Tu possèdes déjà ce thème');
    if (it.legacy || !this.today().ids.includes(it.id)) throw new Error('Cet article n\'est pas en vente aujourd\'hui');
    const price = this.priceOf(it);
    if (s.coins < price) throw new Error(`Il te manque ${price - s.coins} Geek Coins`);
    s.coins -= price;
    (it.kind === 'frame' ? s.frames : s.owned).push(it.id);
    s.log.unshift({ at: Date.now(), n: -price, why: `Achat : ${it.kind === 'frame' ? 'contour' : 'thème'} ${it.name}${price < it.price ? ' (offre du jour)' : ''}` });
    s.log = s.log.slice(0, 40);
    this.store.save();
    return it;
  }
  buyFrame(id) { return this.buy(id); }

  add(n, why) {
    if (!n) return 0;
    const s = this.data;
    s.coins += n;
    s.log.unshift({ at: Date.now(), n, why: String(why).slice(0, 120) });
    s.log = s.log.slice(0, 40);
    this.store.save();
    return n;
  }

  /** First launch with the shop: tokens for every level already reached. */
  init(level) {
    const s = this.data;
    if (s.maxLevelPaid !== undefined) return 0;
    let n = 0;
    for (let lv = 2; lv <= level; lv++) n += tokensForLevel(lv);
    s.maxLevelPaid = level;
    return this.add(n, `Bonus d'ouverture de la Boutique (niveaux 2 à ${level})`);
  }

  /** Called with each challenge result (see Challenges.onComplete). Returns tokens earned. */
  reward(r) {
    const s = this.data;
    let total = 0;
    for (const c of r.completed || []) {
      if (c.kind === 'admin' || c.kind === 'wheel' || !(c.xp > 0)) continue;
      total += this.add(tokensForXp(c.xp), `Défi : ${c.title}`);
    }
    if (r.levelUp) {
      const from = Math.max(s.maxLevelPaid || 1, r.levelUp.from);
      for (let lv = from + 1; lv <= r.levelUp.to; lv++) total += this.add(tokensForLevel(lv), `Niveau ${lv} atteint`);
      s.maxLevelPaid = Math.max(s.maxLevelPaid || 1, r.levelUp.to);
      this.store.save();
    }
    return total;
  }

  /** Where the login streak stands (without changing it). */
  loginInfo(now = Date.now()) {
    const l = this.data.login || {};
    const today = dayKey(now);
    const yesterday = dayKey(new Date(now).setDate(new Date(now).getDate() - 1));
    const alive = l.day === today || l.day === yesterday;
    const streak = alive ? l.streak || 0 : 0;
    const claimed = l.day === today;
    return { streak, best: l.best || 0, claimedToday: claimed, nextBonus: streakBonus(claimed ? streak + 1 : streak + 1), bonuses: STREAK_BONUS };
  }

  /** First opening of the day: extends (or restarts) the streak and pays its bonus. null if already done today. */
  claimLogin(now = Date.now()) {
    const s = this.data;
    const l = s.login || {};
    const today = dayKey(now);
    if (l.day === today || (l.at && l.at > now + 3600000)) return null; // already today / clock set back
    const yesterday = dayKey(new Date(now).setDate(new Date(now).getDate() - 1));
    const streak = l.day === yesterday ? (l.streak || 0) + 1 : 1;
    const bonus = streakBonus(streak);
    s.login = { day: today, at: now, streak, best: Math.max(l.best || 0, streak) };
    this.add(bonus, `Série de connexion : jour ${streak}`);
    return { streak, bonus, best: s.login.best, broken: !!l.day && l.day !== yesterday && (l.streak || 0) > 1, nextBonus: streakBonus(streak + 1), bonuses: STREAK_BONUS };
  }

  /** Every item the admin can give or take back: themes and frames, old ones included. */
  catalog() {
    const plural = { common: 'communs', rare: 'rares', epic: 'épiques', legendary: 'légendaires' };
    return [
      ...THEMES.map((t) => ({ id: t.id, kind: 'theme', name: t.name, group: `Thèmes ${plural[t.rarity]}` })),
      ...FRAMES.map((f) => ({ id: f.id, kind: 'frame', name: f.name, group: `Contours ${plural[f.rarity]}` })),
      ...LEGACY_THEMES.map((t) => ({ id: t.id, kind: 'theme', name: t.name, group: 'Anciens thèmes (plus en vente)' })),
      ...LEGACY_FRAMES.map((f) => ({ id: f.id, kind: 'frame', name: f.name, group: 'Anciens contours (plus en vente)' })),
    ].map((x) => ({ ...x, owned: x.kind === 'frame' ? this.data.frames.includes(x.id) : this.data.owned.includes(x.id) }));
  }

  /** Admin: gives (remove = false) or takes back an item, without tokens. Returns the item. */
  grantItem(id, remove = false) {
    const it = this.catalog().find((x) => x.id === id);
    if (!it) throw new Error('Article de la Boutique inconnu');
    const s = this.data;
    const list = it.kind === 'frame' ? s.frames : s.owned;
    const i = list.indexOf(id);
    if (remove) { if (i >= 0) list.splice(i, 1); } else if (i < 0) list.push(id);
    this.store.save();
    return it;
  }

  /** Wheel state for the window: segments, whether today's free spin is still available. */
  wheel(now = Date.now()) {
    const w = this.data.wheel || {};
    const next = new Date(now); next.setHours(24, 0, 0, 0);
    return {
      segments: WHEEL.map(({ key, kind, n, w: pct }) => ({ key, kind, n, pct })),
      free: w.day !== dayKey(now) && !(w.at > now), // clock set back: wait
      nextAt: next.getTime(),
      last: w.last || null,
      duplicate: THEME_DUPLICATE,
      spins: w.spins || 0,
    };
  }

  /**
   * Spends today's free spin. Coins and themes are applied here; XP is returned
   * for the caller to add (it goes through the challenges / levels engine).
   */
  spin(now = Date.now()) {
    const s = this.data;
    if (!this.wheel(now).free) throw new Error('Tu as déjà tourné la roulette aujourd\'hui. Reviens demain !');
    const { randomInt } = require('crypto');
    let r = randomInt(100);
    let prize = WHEEL[0];
    for (const p of WHEEL) { if (r < p.w) { prize = p; break; } r -= p.w; }
    const out = { key: prize.key, kind: prize.kind, n: prize.n };
    if (prize.kind === 'coins') this.add(prize.n, `Roulette : ${prize.n} Geek Coins`);
    if (prize.kind === 'theme') {
      const left = THEMES.filter((t) => !s.owned.includes(t.id));
      if (left.length) {
        // rarity first (among rarities still missing), then a theme of it
        const groups = Object.entries(THEME_ODDS).map(([rr, w]) => ({ w, list: left.filter((t) => t.rarity === rr) })).filter((g) => g.list.length);
        let roll = randomInt(groups.reduce((a, g) => a + g.w, 0));
        const g = groups.find((x) => (roll -= x.w) < 0) || groups[0];
        const t = g.list[randomInt(g.list.length)];
        s.owned.push(t.id);
        s.log.unshift({ at: now, n: 0, why: `Roulette : thème ${t.name} gagné` });
        s.log = s.log.slice(0, 40);
        out.theme = { id: t.id, name: t.name };
      } else {
        this.add(THEME_DUPLICATE, 'Roulette : thème (tous déjà possédés) remplacé par des Geek Coins');
        out.duplicate = THEME_DUPLICATE;
      }
    }
    s.wheel = { day: dayKey(now), at: now, last: { ...out, at: now }, spins: ((s.wheel && s.wheel.spins) || 0) + 1, pendingXp: prize.kind === 'xp' ? prize.n : 0 };
    this.store.save();
    return out;
  }

  list(level = 1) {
    const s = this.data;
    const today = this.today();
    const onSale = new Set(today.ids);
    const mark = (it, kind) => ({ ...it, kind, owned: kind === 'frame' ? s.frames.includes(it.id) : s.owned.includes(it.id), inShop: onSale.has(it.id) });
    return {
      coins: s.coins,
      level,
      // every theme and frame; the old ones only for the admin (settings and profile list the owned ones)
      themes: ALL_THEMES.filter((t) => this.visible(t)).map((t) => mark(t, 'theme')),
      frames: ALL_FRAMES.filter((f) => this.visible(f)).map((f) => mark(f, 'frame')),
      today: { day: today.day, endsAt: today.endsAt, ids: today.ids },
      collections: COLLECTIONS,
      counts: { themes: THEMES.length, frames: FRAMES.length },
      now: nowMs(),
      rarities: RARITIES,
      themeOdds: THEME_ODDS,
      log: s.log.slice(0, 15),
      rates: { perXp: XP_PER_TOKEN, level: tokensForLevel(0), perLevel: 5 },
      wheel: this.wheel(),
      login: this.loginInfo(),
      deal: this.deal(),
    };
  }
}

module.exports = { Shop, SHOP_THEMES: ALL_THEMES, SHOP_FRAMES: ALL_FRAMES, shopDay, nextRotation, dailyIds, tokensForXp, tokensForLevel };
