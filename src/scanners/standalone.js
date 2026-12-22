/**
 * Games installed straight on the PC, without a launcher (Roblox, Riot games, games from an
 * installer, itch.io, a "Games" folder…). Everything is decided on the PC, nothing is sent:
 *   1. Programs of the Windows "Apps installed" list (registry) made by a game company, or whose
 *      folder holds the files of a game engine (Unity, Unreal, Godot, GameMaker…).
 *   2. Sub-folders of X:\Games / X:\Jeux and the itch.io app folder holding a game engine.
 * Covers are looked up later by name (covers.js). Launchers and tools are left out.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { nameFromFolder } = require('./epic');

// Game companies whose programs are games (their launchers / tools are removed by NOT_GAMES)
const GAME_PUBLISHERS = /roblox|riot games|mojang|mihoyo|hoyoverse|cognosphere|kuro games|digital extremes|grinding gear|^ppy\b|battlestate|wargaming|rockstar games|bungie|gaijin|krafton|pearl abyss|smilegate|netease|garena|nexon|ncsoft|gameforge|innersloth|jagex|level infinite|proxima beta|embark studios|square enix|bandai namco|cd projekt|capcom|\bsega\b|konami|paradox interactive|frontier developments|hi-rez|amazon games|playstation pc|sony interactive|warner bros\.? games|2k games|bethesda|activision|devolver|team17|focus entertainment|thq nordic|deep silver|505 games|annapurna|humble games|tinybuild|raw fury|curve games|hooded horse/i;
// Never games: launchers, anti-cheats, tools, runtimes…
const NOT_GAMES = /(launcher|\bclient\b|game ?center|hoyoplay|vanguard|anti-?cheat|easyanticheat|battleye|redistributable|runtime|\bsdk\b|\btools?\b|studio|editor|dedicated server|\bserver\b|benchmark|updater|helper|crash ?handler|driver|overlay|mod ?manager|bakkesmod|social club|uninstall|prerequisites?|directx|vc\+\+|physx)/i;
// Hardware, browsers, development… never looked at (saves disk reads)
const SKIP_PUBLISHERS = /microsoft|nvidia|advanced micro|\bamd\b|intel|realtek|corsair|logitech|razer|steelseries|glorious|wooting|nzxt|\bmsi\b|asus|gigabyte|hp inc|dell|lenovo|google|mozilla|brave|opera|adobe|python|node\.js|git development|github|oracle|valve|discord|spotify|nord security|zoom|apple|dropbox|7-zip|igor pavlov|videolan|obs project|elgato|epic games|blizzard|ubisoft|electronic arts|gog|gyan|jetbrains|docker|notepad\+\+|winrar|rarlab|teamviewer|anydesk|malwarebytes|avast|avg|kaspersky|norton|mcafee|bitdefender|eset|cpuid|techpowerup|rivatuner/i;
// Files that only games ship (engine runtimes, game SDKs)
const ENGINE_FILES = ['unityplayer.dll', 'gameassembly.dll', 'steam_api64.dll', 'steam_api.dll', 'eossdk-win64-shipping.dll', 'bink2w64.dll', 'binkw32.dll', 'binkw64.dll', 'fmod.dll', 'fmod64.dll', 'fmodstudio.dll', 'fmodstudio64.dll', 'data.win', 'galaxy64.dll', 'discord_game_sdk.dll', 'nvngx_dlss.dll', 'game.rgss3a', 'game.rgssad', 'love.dll', 'renpy.exe'];
// Executables that are not the game itself
const NOT_GAME_EXE = /(unins\d*|setup|install|crash|report|redist|prereq|dxsetup|vc_?redist|helper|updater|update|launcherpatcher|uninstall|unitycrashhandler|ue4prereq|dotnet|vcredist|eac|battleye|config|settings)/i;
// Names that need a fix ("Roblox Player for <user>")
const KNOWN = { 'roblox-player': { name: 'Roblox' } };

const PS = `
$ErrorActionPreference='SilentlyContinue'
$keys = 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
@(Get-ItemProperty $keys | Where-Object { $_.DisplayName -and -not $_.SystemComponent -and -not $_.ParentKeyName -and $_.PSChildName -notmatch '^(Steam App|Uplay Install)' -and $_.UninstallString -notmatch 'steam://' } |
  Select-Object PSChildName, DisplayName, Publisher, InstallLocation, DisplayIcon, UninstallString) | ConvertTo-Json -Depth 3 -Compress`;

function readUninstall() {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS], { windowsHide: true, maxBuffer: 1 << 24 }, (err, stdout) => {
      if (err || !stdout.trim()) return resolve([]);
      try { const d = JSON.parse(stdout); resolve(Array.isArray(d) ? d : [d]); } catch { resolve([]); }
    });
  });
}

const cleanPath = (d) => (d ? String(d).trim().replace(/^"|"$/g, '').replace(/,\s*-?\d+$/, '').replace(/^"|"$/g, '').replace(/[\\/]+$/, '') : null);
const isDir = (d) => { try { return !!d && fs.statSync(d).isDirectory(); } catch { return false; } };
const isFile = (f) => { try { return !!f && fs.statSync(f).isFile(); } catch { return false; } };
const squash = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const list = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }); } catch { return []; } };

/** True when the folder (or one of its sub-folders) holds files that only games ship. */
function hasEngine(dir) {
  const top = list(dir);
  const names = new Set(top.map((e) => e.name.toLowerCase()));
  if (ENGINE_FILES.some((f) => names.has(f))) return true;
  if (top.some((e) => e.isFile() && /\.pck$/i.test(e.name))) return true; // Godot
  for (const e of top) {
    if (!e.isDirectory()) continue;
    const n = e.name.toLowerCase();
    if (n === 'engine' && isDir(path.join(dir, e.name, 'Binaries'))) return true; // Unreal
    if (n.endsWith('_data') && (isFile(path.join(dir, e.name, 'globalgamemanagers')) || isDir(path.join(dir, e.name, 'Managed')))) return true; // Unity
    if (isDir(path.join(dir, e.name, 'Content', 'Paks'))) return true; // Unreal project folder
  }
  return false;
}

/** The game's own executable in its folder: the one named like the game, else the biggest. */
function mainExe(dir, name, hint) {
  if (hint && /\.exe$/i.test(hint) && isFile(hint) && !NOT_GAME_EXE.test(path.basename(hint))
    && path.dirname(hint).toLowerCase().startsWith(dir.toLowerCase())) return hint;
  const exes = list(dir).filter((e) => e.isFile() && /\.exe$/i.test(e.name) && !NOT_GAME_EXE.test(e.name))
    .map((e) => { const p = path.join(dir, e.name); let size = 0; try { size = fs.statSync(p).size; } catch { /* ignore */ } return { p, n: e.name, size }; });
  if (!exes.length) return null;
  const want = squash(name);
  const named = exes.find((x) => { const s = squash(x.n.replace(/\.exe$/i, '')); return s && (want.includes(s) || s.includes(want)); });
  return (named || exes.sort((a, b) => b.size - a.size)[0]).p;
}

/** Display name without "for <user>", versions or "(x64)". */
function cleanName(n) {
  return String(n || '').replace(/\s+for\s+\S+\s*$/i, '').replace(/\s*\((x64|x86|64-bit|32-bit)\)\s*$/i, '')
    .replace(/\s+v?\d+(\.\d+){1,3}\s*$/i, '').replace(/\s+version\s+[\d.]+\s*$/i, '').trim();
}

const base = (o) => ({
  source: 'pc', sourceLabel: 'Jeu PC', sizeBytes: null, platformPlaytimeSec: 0, lastPlayed: 0,
  cover: null, hero: null, logo: null, needsCover: true, ...o,
});

/** 1. The Windows list of installed programs. */
function fromRegistry(entries) {
  const games = [];
  for (const u of entries) {
    const key = String(u.PSChildName || '');
    const pub = String(u.Publisher || '');
    const known = KNOWN[key.toLowerCase()];
    const rawName = String(u.DisplayName || '');
    if (!known && (NOT_GAMES.test(rawName) || SKIP_PUBLISHERS.test(pub))) continue;
    const name = (known && known.name) || cleanName(rawName);
    if (!name) continue;
    const uninstall = u.UninstallString || null;

    // Riot games (League of Legends, VALORANT…): started through the Riot Client
    const riot = String(uninstall || '').match(/^"?(.*?RiotClientServices\.exe)"?\s+--uninstall-product=(\S+)(?:\s+--uninstall-patchline=(\S+))?/i);
    if (riot && isFile(riot[1])) {
      const dir = cleanPath(u.InstallLocation);
      games.push(base({
        id: 'pc:' + key.replace(/[^\w.-]/g, ''), name, publisher: pub || null, installDir: isDir(dir) ? dir : null, exePath: null, uninstall,
        launch: { type: 'exe', path: riot[1], args: [`--launch-product=${riot[2]}`, `--launch-patchline=${riot[3] || 'live'}`] },
      }));
      continue;
    }

    const icon = cleanPath(u.DisplayIcon);
    let dir = cleanPath(u.InstallLocation);
    if (!isDir(dir) && isFile(icon)) dir = path.dirname(icon);
    if (!isDir(dir) || dir.length <= 3) continue; // never a whole drive
    if (!GAME_PUBLISHERS.test(pub) && !hasEngine(dir)) continue;
    const exe = mainExe(dir, name, icon);
    if (!exe) continue;
    // Roblox changes its folder at each update: the parent folder keeps the playtime tracking right
    const trackDir = /\\Roblox\\Versions\\version-[^\\]+$/i.test(dir) ? path.dirname(dir) : dir;
    games.push(base({
      id: 'pc:' + key.replace(/[^\w.-]/g, ''), name, publisher: pub || null, installDir: trackDir, exePath: exe, uninstall,
      launch: { type: 'exe', path: exe, args: [] },
    }));
  }
  return games;
}

/** 2. X:\Games, X:\Jeux and the itch.io app folder: each sub-folder holding a game engine. */
function fromFolders() {
  const roots = [];
  for (const L of 'CDEFGHIJ') {
    for (const f of ['Games', 'Jeux']) roots.push(`${L}:\\${f}`);
  }
  if (process.env.APPDATA) roots.push(path.join(process.env.APPDATA, 'itch', 'apps'));
  if (process.env.USERPROFILE) roots.push(path.join(process.env.USERPROFILE, 'Games'));
  const games = [];
  for (const root of roots) {
    if (!isDir(root)) continue;
    for (const e of list(root)) {
      if (!e.isDirectory()) continue;
      const dir = path.join(root, e.name);
      if (!hasEngine(dir)) continue;
      const name = nameFromFolder(dir);
      const exe = mainExe(dir, name, null);
      if (!exe) continue;
      const id = 'pc:dir-' + crypto.createHash('sha1').update(dir.toLowerCase()).digest('hex').slice(0, 12);
      games.push(base({ id, name, installDir: dir, exePath: exe, launch: { type: 'exe', path: exe, args: [] } }));
    }
  }
  return games;
}

async function scanStandalone() {
  const games = [...fromRegistry(await readUninstall()), ...fromFolders()];
  // one copy per folder
  const seen = new Set();
  return games.filter((g) => {
    const k = (g.installDir || g.id).toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

module.exports = { scanStandalone, hasEngine, cleanName };
