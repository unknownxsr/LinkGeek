/**
 * Finds artwork for games whose launcher gives none or only a square logo (Epic without its
 * catalog, Battle.net, Ubisoft, EA, GOG, Xbox games without a poster, games added by hand,
 * Steam games without a local image), so that every game gets a cover:
 *   1. Steam: the game's own page (Steam games) or the one found by name. The real image paths
 *      come from the public store API: the old fixed paths do not exist for every game.
 *   2. Microsoft Store: found by name, its poster (games that are not on Steam: Fortnite…).
 * Only the game's name (or its Steam id) is sent. Results, "not found" included, are cached.
 */
const CDN = 'https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps';
const ASSETS = 'https://shared.cloudflare.steamstatic.com/store_item_assets/';
const RETRY_MS = 1000 * 60 * 60 * 24 * 7;
const VERSION = 2; // entries before 2 only kept a Steam id (fixed image paths): looked up again once

const norm = (s) => String(s || '').toLowerCase()
  .replace(/[®™©]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
const squash = (s) => norm(s).replace(/ /g, ''); // "Terra Scape" (from a folder name) = "TerraScape"

/** Fixed Steam paths (old cache entries, or when the store API does not answer). */
function art(appid) {
  return {
    cover: `${CDN}/${appid}/library_600x900.jpg`,
    hero: `${CDN}/${appid}/library_hero.jpg`,
    header: `${CDN}/${appid}/header.jpg`,
  };
}

/** The name as written, then without edition / platform words ("Cities: Skylines II - PC Edition" → "Cities: Skylines II"). */
function nameVariants(name) {
  const out = [];
  const add = (s) => { s = String(s || '').replace(/\s+/g, ' ').trim(); if (s.length > 1 && !out.includes(s)) out.push(s); };
  add(name);
  const cut = String(name || '')
    .replace(/[®™©]/g, '')
    .replace(/\s*[([](pc|windows|win64|x64|steam|epic|game pass|microsoft store)[)\]]\s*$/i, '')
    .replace(/\s*[-–—:]\s*(pc|windows)( edition| version)?\s*$/i, '')
    .replace(/\s*[-–—:]?\s*(standard|deluxe|ultimate|gold|complete|definitive|game of the year|goty|premium|digital deluxe|enhanced|anniversary|remastered|director'?s cut)( edition)?\s*$/i, '');
  add(cut);
  return out;
}

async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('http ' + r.status);
  return r.json();
}

/** Steam id of a game found by name, or null. */
async function steamSearchOne(name) {
  const j = await getJson(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(name)}&l=english&cc=US`);
  const items = (j && j.items) || [];
  const want = norm(name);
  const exact = items.find((i) => norm(i.name) === want) || items.find((i) => squash(i.name) === squash(name));
  const close = exact || items.find((i) => norm(i.name).startsWith(want) || want.startsWith(norm(i.name)));
  return close ? close.id : null;
}
async function lookup(name) {
  for (const v of nameVariants(name)) {
    const id = await steamSearchOne(v);
    if (id) return id;
  }
  return null;
}

/** Real image URLs of a Steam game (public store API), or null when Steam does not know it. */
async function steamAssets(appid) {
  const input = { ids: [{ appid: Number(appid) }], context: { language: 'french', country_code: 'FR' }, data_request: { include_assets: true } };
  const j = await getJson(`https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`);
  const it = j && j.response && j.response.store_items && j.response.store_items[0];
  const a = it && it.assets;
  if (!a || !a.asset_url_format) return null;
  const url = (f) => (f ? ASSETS + a.asset_url_format.replace('${FILENAME}', f) : null);
  return {
    cover: url(a.library_capsule_2x || a.library_capsule),
    hero: url(a.library_hero),
    header: url(a.header),
  };
}

/** Microsoft Store game found by name: its product id, or null. */
async function msSearch(name) {
  for (const v of nameVariants(name)) {
    const j = await getJson(`https://displaycatalog.mp.microsoft.com/v7.0/productFamilies/autosuggest?market=FR&languages=fr-FR&productFamilyNames=Games&query=${encodeURIComponent(v)}`);
    const prods = ((j && j.Results) || []).flatMap((r) => r.Products || []).filter((p) => p.ProductId && p.Type === 'Game');
    const want = norm(v);
    const hit = prods.find((p) => norm(p.Title) === want) || prods.find((p) => squash(p.Title) === squash(v))
      || prods.find((p) => nameVariants(p.Title).some((t) => norm(t) === want));
    if (hit) return hit.ProductId;
  }
  return null;
}

/** Images of a Microsoft Store product: poster (2:3), square box art, wide hero, screenshots. */
async function msImages(productId) {
  const j = await getJson(`https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds=${encodeURIComponent(productId)}&market=FR&languages=fr-FR`);
  const p = j && j.Products && j.Products[0];
  const imgs = (p && p.LocalizedProperties && p.LocalizedProperties[0] && p.LocalizedProperties[0].Images) || [];
  const abs = (u) => (u.startsWith('//') ? 'https:' + u : u);
  const pick = (...purposes) => {
    for (const k of purposes) {
      const i = imgs.filter((x) => x.ImagePurpose === k && x.Uri).sort((a, b) => (b.Width || 0) - (a.Width || 0))[0];
      if (i) return abs(i.Uri);
    }
    return null;
  };
  return {
    poster: pick('Poster'),
    box: pick('BoxArt'),
    hero: pick('SuperHeroArt', 'TitledHeroArt'),
    titled: pick('TitledHeroArt'),
    shots: imgs.filter((x) => x.ImagePurpose === 'Screenshot' && x.Uri).slice(0, 8).map((x) => abs(x.Uri)),
  };
}

/** French short description of a Steam game (HTML stripped), or null. */
async function steamDescription(appid) {
  const j = await getJson(`https://store.steampowered.com/api/appdetails?appids=${appid}&l=french&cc=FR&filters=basic`);
  const d = j && j[appid] && j[appid].success && j[appid].data;
  const t = d && (d.short_description || '');
  if (!t) return null;
  return t.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim() || null;
}

/** Steam id of a Steam game. */
const ownAppid = (g) => (g.source === 'steam' ? String(g.id).split(':')[1] : null);
/**
 * Games that need artwork from here: none from their launcher, only a square logo,
 * or a Steam game whose image is not in the local Steam cache (the fixed web path may not exist).
 */
const wantsArt = (g) => g.needsCover || g.source === 'manual' || g.coverStyle === 'square'
  || !g.cover || (g.source === 'steam' && !/^nexus-img:/.test(g.cover));

class Covers {
  constructor(store) { this.store = store; this.busy = false; }

  get cache() { return this.store.data.coverCache || (this.store.data.coverCache = {}); }

  /** Artwork found for a game ({ cover, hero, header, square }), if already known. */
  get(g) {
    const c = this.cache[g.id];
    if (!c) return null;
    if (c.art) return c.art.cover || c.art.hero || c.art.header ? c.art : null;
    return c.appid ? art(c.appid) : null;
  }

  /** Looks up the artwork of one game: Steam first, then the Microsoft Store poster. */
  async resolve(g) {
    const appid = ownAppid(g) || await lookup(g.name);
    let found = {};
    if (appid) {
      try { found = (await steamAssets(appid)) || {}; } catch { found = {}; }
      if (!found.cover && !found.header) found = art(appid); // store API unavailable: fixed paths
    }
    let ms = null;
    // no tall cover on Steam (or not on Steam): the Microsoft Store poster.
    // Xbox games already come with their Microsoft Store images.
    if (!found.cover && g.source !== 'xbox') {
      ms = await msSearch(g.name);
      if (ms) {
        const im = await msImages(ms);
        if (im.poster) found = { ...found, cover: im.poster };
        else if (im.box && !found.header) found = { ...found, cover: im.box, square: true };
        if (!found.hero && im.hero) found.hero = im.hero;
      }
    }
    return {
      appid: appid || null, ms: ms || null, at: Date.now(), v: VERSION,
      art: { cover: found.cover || null, hero: found.hero || null, header: found.header || null, square: !!found.square },
    };
  }

  /** Looks up missing artwork one game at a time; calls onFound when something new arrives. */
  async fill(games, onFound) {
    if (this.busy) return;
    this.busy = true;
    try {
      for (const g of games) {
        if (!wantsArt(g)) continue;
        const c = this.cache[g.id];
        if (c && c.v === VERSION && (c.art.cover || Date.now() - c.at < RETRY_MS)) continue;
        try {
          const r = await this.resolve(g);
          this.cache[g.id] = r;
          this.store.save();
          if (onFound && (r.art.cover || r.art.header)) onFound();
        } catch { /* offline: try again next launch */ }
        await new Promise((res) => setTimeout(res, 400));
      }
    } finally { this.busy = false; }
  }

  /** Extra artworks for the cover picker: the Microsoft Store images of the game, found by name. */
  async msArtworks(g) {
    const c = this.cache[g.id];
    const id = (c && c.ms) || await msSearch(g.name);
    if (!id) return [];
    const im = await msImages(id);
    return [
      [im.poster, 'tall', 'Affiche Microsoft Store'], [im.box, 'tall', 'Jaquette carrée Microsoft Store'],
      [im.hero, 'wide', 'Grande image Microsoft Store'], [im.titled, 'wide', 'Bannière Microsoft Store'],
      ...im.shots.map((u) => [u, 'wide', 'Capture d\'écran']),
    ].filter(([u]) => u);
  }

  get descCache() { return this.store.data.descCache || (this.store.data.descCache = {}); }

  /** Clean description found for a game whose own one was damaged, if already known. */
  description(g) {
    const c = this.descCache[g.id];
    return c && c.text ? c.text : null;
  }

  /**
   * Games whose launcher description is damaged (descBroken, see scanners/epic.js): their
   * French description is taken from the Steam store, found by the game's name. Cached.
   */
  async fillDescriptions(games, onFound) {
    if (this.busyDesc) return;
    this.busyDesc = true;
    try {
      for (const g of games) {
        if (!g.descBroken) continue;
        const c = this.descCache[g.id];
        if (c && (c.text || Date.now() - c.at < RETRY_MS)) continue;
        try {
          const appid = await lookup(g.name);
          const text = appid ? await steamDescription(appid) : null;
          this.descCache[g.id] = { text, appid, at: Date.now() };
          this.store.save();
          if (text && onFound) onFound();
        } catch { /* offline: try again next launch */ }
        await new Promise((r) => setTimeout(r, 400));
      }
    } finally { this.busyDesc = false; }
  }
}

module.exports = { Covers, lookupSteamAppId: lookup };
