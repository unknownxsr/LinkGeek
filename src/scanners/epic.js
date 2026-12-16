const fs = require('fs');
const path = require('path');

const EPIC_DATA = 'C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data';

function readCatalog() {
  // catcache.bin = base64-encoded JSON array of catalog items (with key art URLs)
  const map = {};
  try {
    const b64 = fs.readFileSync(path.join(EPIC_DATA, 'Catalog', 'catcache.bin'), 'utf8');
    const items = JSON.parse(Buffer.from(b64.trim(), 'base64').toString('utf8'));
    for (const it of items) if (it && it.id) map[it.id] = it;
  } catch { /* ignore */ }
  return map;
}

function pickImage(item, types, w, h) {
  if (!item || !Array.isArray(item.keyImages)) return null;
  for (const t of types) {
    const img = item.keyImages.find((k) => k.type === t);
    if (img && img.url) {
      const q = w ? `?w=${w}${h ? '&h=' + h : ''}&resize=1` : '';
      return encodeURI(img.url) + q;
    }
  }
  return null;
}

/**
 * Epic's local catalog cache sometimes stores accented letters as "?" ("r?uni", "c?ur",
 * "D?couvrez"): the text is damaged at the source and cannot be repaired. Such a description
 * is dropped and flagged (descBroken) so a clean one can be looked up elsewhere (covers.js).
 */
const BROKEN_TEXT = /[A-Za-z]\?+[A-Za-z]/; // "r?uni", "d??vasion"
function description(item) {
  const d = item && typeof item.description === 'string' && item.description !== item.title ? item.description.trim() : '';
  if (!d) return { description: null };
  if (BROKEN_TEXT.test(d)) return { description: null, descBroken: true };
  return { description: d };
}

/* ---------- games found from their own folder (.egstore) ----------
 * When the Epic Games Launcher is uninstalled (or its data folder is gone), the installed games
 * stay on disk with a `.egstore` folder holding the build manifest (binary, zlib). It gives the
 * AppName, the executable and its arguments; the display name comes from the folder name. */
const EGS_MAGIC = 0x44BEC00C;
function readManifestMeta(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(41);
    fs.readSync(fd, head, 0, 41, 0);
    if (head.readUInt32LE(0) !== EGS_MAGIC) return null;
    const headerSize = head.readUInt32LE(4), compressed = head.readUInt32LE(12), storedAs = head.readUInt8(36);
    // only the beginning of the data is needed (the meta block); a compressed stream is inflated in full
    const raw = Buffer.alloc(Math.min(compressed, 64 * 1024 * 1024));
    fs.readSync(fd, raw, 0, raw.length, headerSize);
    const d = storedAs & 1 ? require('zlib').inflateSync(raw) : raw;
    let o = 0;
    const i32 = () => { const v = d.readInt32LE(o); o += 4; return v; };
    const str = () => {
      const n = i32();
      if (!n) return '';
      if (n < 0) { const s = d.slice(o, o - n * 2).toString('utf16le'); o += -n * 2; return s.replace(/\0+$/, ''); }
      const s = d.slice(o, o + n).toString('utf8'); o += n; return s.replace(/\0+$/, '');
    };
    o += 4; o += 1; o += 4; o += 1; o += 4; // meta size, data version, feature level, is file data, app id
    const appName = str(), build = str(), launchExe = str(), launchCmd = str();
    return { appName, build, launchExe, launchCmd };
  } finally { fs.closeSync(fd); }
}

/** "ElectricianSimulatorAfEUa" → "Electrician Simulator", "Borderlands3" → "Borderlands 3". */
function nameFromFolder(dir) {
  let s = path.basename(dir);
  // Epic adds a random 5-letter suffix when the folder name is already taken ("AfEUa")
  const tail = s.slice(-5);
  if (s.length > 9 && /^[A-Za-z]{5}$/.test(tail) && (tail.match(/[A-Z]/g) || []).length >= 2 && /[a-z]/.test(tail)) s = s.slice(0, -5);
  return s.replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2').replace(/([0-9])([A-Za-z])/g, '$1 $2').replace(/[_]+/g, ' ').trim() || path.basename(dir);
}

/** Same id as the Epic launcher's manifests, so playtime and settings are kept ("CatnipStable2" → "Catnip"). */
function baseAppName(a) {
  if (/^[0-9a-f]{32}$/i.test(a)) return a;
  const b = a.replace(/(Staging|Stable\d*|ReleaseBuilds|Release|Live)$/, '');
  return b.length >= 3 ? b : a;
}

const launcherInstalled = () => ['C:\\Program Files (x86)\\Epic Games\\Launcher\\Portal\\Binaries\\Win64\\EpicGamesLauncher.exe', 'C:\\Program Files\\Epic Games\\Launcher\\Portal\\Binaries\\Win64\\EpicGamesLauncher.exe']
  .some((p) => { try { return fs.existsSync(p); } catch { return false; } });

/** Folders that may hold Epic games: the default ones, the parents of the known games, and folders named "Epic" on every drive. */
function epicRoots(knownDirs) {
  const roots = new Set();
  for (const d of knownDirs) if (d) roots.add(path.dirname(d));
  for (let c = 67; c <= 90; c++) { // C: → Z:
    const drive = String.fromCharCode(c) + ':\\';
    let top = [];
    try { top = fs.readdirSync(drive, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch { continue; }
    for (const n of top) {
      if (/epic/i.test(n)) roots.add(path.join(drive, n));
      if (/^(games|jeux|program files|program files \(x86\))$/i.test(n)) {
        try { for (const e of fs.readdirSync(path.join(drive, n), { withFileTypes: true })) if (e.isDirectory() && /epic/i.test(e.name)) roots.add(path.join(drive, n, e.name)); } catch { /* no access */ }
      }
    }
  }
  return [...roots];
}

function scanEgstore(knownDirs) {
  const games = [];
  const seen = new Set(knownDirs.map((d) => path.resolve(d).toLowerCase()));
  const viaLauncher = launcherInstalled();
  for (const root of epicRoots(knownDirs)) {
    let dirs = [];
    try { dirs = fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(root, e.name)); } catch { continue; }
    for (const dir of dirs) {
      if (seen.has(path.resolve(dir).toLowerCase())) continue;
      const eg = path.join(dir, '.egstore');
      let files = [];
      try { files = fs.readdirSync(eg).filter((f) => f.toLowerCase().endsWith('.manifest')); } catch { continue; }
      let meta = null;
      for (const f of files) {
        try { const m = readManifestMeta(path.join(eg, f)); if (m && m.launchExe) { meta = m; break; } } catch { /* damaged */ }
      }
      if (!meta || !meta.appName) continue;
      seen.add(path.resolve(dir).toLowerCase());
      const exe = path.join(dir, meta.launchExe.replace(/\//g, '\\'));
      const app = baseAppName(meta.appName);
      games.push({
        id: 'epic:' + app,
        source: 'epic',
        sourceLabel: 'Epic Games',
        name: nameFromFolder(dir),
        installDir: dir,
        exePath: fs.existsSync(exe) ? exe : null,
        sizeBytes: null,
        platformPlaytimeSec: 0,
        lastPlayed: 0,
        cover: null, hero: null, logo: null,
        needsCover: true, // no Epic catalog here: artwork looked up by name (covers.js)
        // through the Epic launcher when it is there (sign-in, cloud saves), else the game's own executable
        launch: viaLauncher ? { type: 'url', url: `com.epicgames.launcher://apps/${encodeURIComponent(meta.appName)}?action=launch&silent=true` }
          : { type: 'exe', path: exe, args: meta.launchCmd ? meta.launchCmd.trim().split(/\s+/).filter(Boolean) : [] },
        description: null,
      });
    }
  }
  return games;
}

function scanEpic() {
  const fromLauncher = scanEpicManifests();
  let extra = [];
  try { extra = scanEgstore(fromLauncher.map((g) => g.installDir)); } catch { /* ignore */ }
  const ids = new Set(fromLauncher.map((g) => g.id));
  return [...fromLauncher, ...extra.filter((g) => !ids.has(g.id))];
}

/** Games listed by the Epic Games Launcher itself (ProgramData\Epic\EpicGamesLauncher\Data\Manifests). */
function scanEpicManifests() {
  const dir = path.join(EPIC_DATA, 'Manifests');
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.item')); } catch { return []; }
  const catalog = readCatalog();
  const games = [];

  for (const f of files) {
    let m;
    try { m = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8').replace(/^\uFEFF/, '')); } catch { continue; }
    const cats = m.AppCategories || [];
    if (!cats.includes('games')) continue;
    if (m.MainGameAppName && m.MainGameAppName !== m.AppName) continue; // DLC
    if (m.bIsIncompleteInstall) continue;

    const item = catalog[m.CatalogItemId];
    const launchId = `${m.CatalogNamespace}%3A${m.CatalogItemId}%3A${m.AppName}`;
    games.push({
      id: 'epic:' + m.AppName,
      source: 'epic',
      sourceLabel: 'Epic Games',
      name: m.DisplayName || (item && item.title) || m.AppName,
      installDir: m.InstallLocation,
      exePath: m.LaunchExecutable ? path.join(m.InstallLocation, m.LaunchExecutable) : null,
      sizeBytes: m.InstallSize || null,
      platformPlaytimeSec: 0,
      lastPlayed: 0,
      cover: pickImage(item, ['DieselGameBoxTall', 'OfferImageTall', 'Thumbnail'], 600, 800),
      hero: pickImage(item, ['DieselGameBox', 'OfferImageWide', 'DieselStoreFrontWide'], 1920),
      logo: pickImage(item, ['DieselGameBoxLogo'], 600),
      launch: { type: 'url', url: `com.epicgames.launcher://apps/${launchId}?action=launch&silent=true` },
      publisher: item && item.developer,
      ...description(item),
    });
  }
  return games;
}

module.exports = { scanEpic, readManifestMeta, nameFromFolder, baseAppName };
