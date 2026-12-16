# Linkgeek: notes for Claude Code

**The reference project folder is `C:\Users\sacha\Documents\Linkgeek-projet`.** Make every change there.
`E:\Claude Code\Developpement\NexusLauncher` is the old working copy. It is kept in sync but is no longer the reference.

## Token budget (read this first)
Several files are huge, and reading them whole burns the usage limit fast:
`renderer/app.js` (~370 KB), `renderer/styles.css` (~350 KB), `renderer/i18n.js` / `i18n-es.js` / `i18n-de.js` / `i18n-ru.js` (150–190 KB each), `main.js` (~105 KB), `src/online.js` (~42 KB).
- Never Read these files in full. Grep for the function, CSS class, `data-*` attribute or string first, then Read only that range (offset/limit, about 150 lines).
- Translations: to add a string, Grep the nearest existing entry in each i18n file and Edit next to it. Do not open the files whole.
- Do not re-read a file already read in this session unless it changed.
- For broad questions ("where is X handled?"), use an Explore subagent: it returns only the conclusion.
- Keep command output short: filter long logs (`| Select-Object -Last 30`, `Select-String`) instead of printing them whole.
- `node_modules/`, `dist/`, lock files, logs and secrets are blocked in `.claude/settings.json`. Do not work around it.
- Feature details are in `docs/claude-details.md`. Read only the relevant section, when working on that feature.

## What it is
Linkgeek is an Electron 39 game launcher for Windows. The interface is in French, with an English mode. It brings together:
- **Libraries:** Steam, Epic, Xbox/Game Pass, Microsoft Store (older UWP games, identified through the Store catalog), Battle.net, Ubisoft Connect, EA app, GOG and games added by hand.
- **Tracking and progress:** playtime, statistics, achievements (Bronze → Platinum), challenges with XP, levels and badges.
- **Online and social:** friends via Firebase, an admin mode, Discord Rich Presence and automatic updates from GitHub Releases.

## Commands
Node is not always on PATH in the tool shell. In PowerShell, start with:
`$env:Path=[Environment]::GetEnvironmentVariable('Path','Machine')+';'+[Environment]::GetEnvironmentVariable('Path','User')`

- `npm start`: development mode.
- Icons: `assets/icon.png` (512) and `assets/icon.ico` (16 to 256) are generated from `assets/logo-source.png` by `build/make-icons.ps1`. The logo itself (pink 3D L with speed lines, `assets/logo-source.svg`) is drawn into `logo-source.png` by `build/draw-logo.ps1`, which then runs make-icons.
- **Never modify `Linkgeek.exe` after the build** (no rcedit, keep `"signAndEditExecutable": false`): it must stay byte-identical to Electron's `electron.exe`, otherwise Smart App Control blocks it. So the exe keeps Electron's icon; the logo comes from the window `icon` + `app.setAppUserModelId`, and from the shortcuts: `install.ps1` (`icon.ico`) and, for the NSIS installer, `build/installer.nsh` (`nsis.include`, recreates the shortcuts with `resources\app\assets\icon.ico`). Building the NSIS installer locally fails on this PC (electron-builder runs a freshly built unsigned exe, blocked by Smart App Control); it works on GitHub Actions.
- `npm run setup`: builds `dist\Linkgeek-Setup` and `.zip`. This is a folder build plus `install.ps1`, the format used to install on the developer's PC (see below). It bundles `%APPDATA%\Linkgeek\online-config.json`.
- `dist\Linkgeek-Setup\install.ps1 -Silent`: installs into `%LOCALAPPDATA%\Programs\Linkgeek`. Close Linkgeek first.
- `npm run dist`: builds the NSIS `.exe` for GitHub Releases. See PUBLIER.md.

**Smart App Control:** it is active on the developer's PC and blocks unsigned `.exe` files. Install there with `npm run setup` and `install.ps1`, never with the NSIS installer.

## Architecture
- `main.js`: main process. It holds the IPC handlers, the admin logic, the public card (`getCard`), Discord, friend notifications and the updater.
- `preload.js` exposes `window.nexus`, which the renderer calls `api`.
- `renderer/`:
  - `app.js` is vanilla JS. Views are template strings, and clicks go through delegation on `data-*` attributes.
  - The CSP forbids inline handlers.
  - `i18n.js` is the English layer: a French→English dictionary plus regex patterns, applied to the DOM. `i18n-es/de/ru.js` have the same structure: add new strings to their `D` and `P` directly (the old generator script is gone).
  - Amis page (`viewFriends`, classes `am-*`) and messaging (`chat-ui.js`): see `docs/claude-details.md`.
- `src/`:
  - Libraries: `scanners/` (one file per platform), `library.js`, `covers.js`, `tracker.js`.
  - Progress: `achievements.js`, `challenges.js` (XP, levels, ranks). Shop: `shop.js`. Titles: `titles.js` + `genres.js`. Recommendations: `recommend.js`. News: `news.js`.
  - Online and integrations: `online.js`, `chat.js`, `discord.js`, `updater.js`.
  - Tracker (Fortnite stats of any player): `fortnite.js` → Firebase function `fortniteStats` (`firebase/functions/`); page in `renderer/tracker-ui.js`. See `docs/claude-details.md`.
  - Storage: `store.js`, which writes `%APPDATA%\Linkgeek\library.json`.
- `firebase/database.rules.json`:
  - Contains the placeholder `__ADMIN_EMAIL__`. "Copier les règles" replaces it with the admin's email, so the email is never shipped.
  - **Every new field written online must be added to the rules**; otherwise `$other: false` rejects it.

## Conventions
- **New text:** every new interface string in `app.js` must also be added to `renderer/i18n.js`, as an exact entry or as a pattern.
- **Admin identity:** the admin is identified locally by `settings.adminHash` (SHA-256 of the email). The server checks the email in the rules. Never write the email in plain text in the code.
- **Level anti-cheat:** the server only allows one level at a time, at most every 10 min below level 10, then every hour. The exception is the 10 min after an admin gift (`boostAt`). The limit is mirrored in `online.publishLevel`.
- **Privacy:** any new data sent online must be described in `CONFIDENTIALITE.md`. Then regenerate `site/confidentialite.html` from it.

## Testing
Tests are Electron harnesses with a fake Firebase server (REST + SSE). They set the env vars `LINKGEEK_IDP_BASE` / `LINKGEEK_TOKEN_BASE`, a temporary userData, then `require(main.js)`. To check the English mode, call `applyLanguage('en')` and then list the text nodes that are still in French.
