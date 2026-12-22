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
- **Never start the installed Linkgeek from the Claude desktop app's own shells** (Bash or PowerShell tools): there `%APPDATA%\Linkgeek` is a private, older copy, so Linkgeek opens with the wrong data. Start it, and read the real `library.json`, from the Terminal panel (`run_in_terminal`) only.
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
  - Progress: `achievements.js`, `challenges.js` (XP, levels, ranks). Link Pass (season pass, free + paid rows): `seasonpass.js` (UI in `renderer/pass-ui.js`). Shop and the two currencies (Geek Coins, LinkCoins): `shop.js`. Titles: `titles.js` + `genres.js`. Recommendations: `recommend.js`. News: `news.js`.
  - Online and integrations: `online.js`, `chat.js`, `discord.js`, `updater.js`.
  - Tracker (Fortnite stats of any player): `fortnite.js` → Firebase function `fortniteStats` (`firebase/functions/`); page in `renderer/tracker-ui.js`. Ranks (« Classé »): `fortniteRanked` (`ranked.js`, another service: api-fortnite.com). See `docs/claude-details.md`.
  - Twitch (verified account + « EN LIVE »): `twitch.js` → Firebase functions `twitchLink*` and `twitchLiveCheck` (`firebase/functions/twitch.js`); UI in `renderer/twitch-ui.js`. See `docs/claude-details.md`.
  - Discord / Epic Games / YouTube verified accounts: `links.js` → Firebase functions `link*` and `epicStats` (`firebase/functions/links.js`, on/off in `links-config.js`); UI « Comptes liés » in `renderer/links-ui.js`. See `docs/claude-details.md`.
  - Compétitif (FPS tools): `competitive.js` (games list, « profil compétitif », lab measurements, friends ranking in `aim/{uid}`), `sens.js` (the only place for sensitivity factors and maths), `crosshair.js` (the only place for crosshair share-code formats, drawing, conversion, the random draw and the chat token), `crosshair-pros.js` (pro players' crosshairs: add an entry ONLY when it is read at its source page, never from memory — a test checks each one re-encodes) with `crosshair-spec.js` (the only place for the settings of each game, their in-game names and what a game does not offer; nothing unverified goes in), `aim.js` (the only place for the aim-trainer exercises, score caps, daily gauge and aim ranks — the caps are repeated in the Firebase rules), `pcopt.js` (PC check-up, fix/undo, Mode compétition) with `pcsys.js` (the only file that reads or changes Windows settings — documented interfaces only, no registry write, no admin rights); UI in `renderer/competitive-ui.js`, `renderer/crosshair-ui.js`, `renderer/pcopt-ui.js` and `renderer/mouselab-ui.js`. See `docs/claude-details.md`.
  - Crosshair community gallery (the only crosshair feature that goes online): `xhgallery.js` (`xhair/…` in Firebase: publish, like, use, remove; the name filter `badName` is the only place for refused names); UI in `renderer/crosshair-ui.js` (`XG`, `xg*`). See `docs/claude-details.md`.
  - Crosshair « Bureau »: `xhoverlay.js` is the only window that draws a crosshair over the games (`renderer/xhoverlay.html`), shown only on the player's click or shortcut (Ctrl + Shift + X), never automatically; every other crosshair stays a code or values to copy into the game.
  - Storage: `store.js`, the only file that writes `%APPDATA%\Linkgeek\library.json` and its copies (`sauvegardes/`). Export / restore UI: `renderer/data-ui.js`. See « Saved data » in `docs/claude-details.md`.
- `firebase/database.rules.json`:
  - Contains the placeholder `__ADMIN_EMAIL__`. "Copier les règles" replaces it with the admin's email, so the email is never shipped.
  - **Every new field written online must be added to the rules**; otherwise `$other: false` rejects it.

## Conventions
- **New text:** every new interface string in `app.js` must also be added to `renderer/i18n.js`, as an exact entry or as a pattern.
- **Admin identity:** the admin is identified locally by `settings.adminHash` (SHA-256 of the email). The server checks the email in the rules. Never write the email in plain text in the code.
- **Saved data:** never overwrite a `library.json` that cannot be read, and never write it without `store.js` (fsync + rename + copies). A new field that belongs to the account or holds a secret goes in the `OWN…` lists of `store.js`, so that it is neither exported nor brought in by a restored file.
- **Level anti-cheat:** the server only allows one level at a time, at most every 10 min below level 10, then every hour. The exception is the 10 min after an admin gift (`boostAt`). The limit is mirrored in `online.publishLevel`.
- **Linkgeek day:** every daily or weekly reset happens at 1:00 Paris time (week: Monday 1:00). Always use `src/lgtime.js` (`LGTime`), never a new midnight calculation. See `docs/claude-details.md`.
- **Weekly hours anti-cheat:** `weekly/…/hours` and `cards/…/weekHours` are capped by the rules (real time elapsed, with `at` = server time) and filtered by readers (`LGTime.entryOk`). The limit is mirrored in the app (`LGTime.capHours`).
- **Old Boutique items:** the old themes and frames (`LEGACY_IDS`, including the 14 themes dropped in the December 2026 review) are removed for everyone; never bring them back. New themes: commons = colours only, rares a little worked, epics more detailed (see `docs/claude-details.md`).
- **Twitch:** the client secret lives only in the Firebase secret `TWITCH_CLIENT_SECRET`, and the player's Twitch token is never stored. `twitch/*` and `twitchLive/*` are written only by the functions.
- **Linked accounts (Discord, Epic, YouTube):** secrets only in Firebase secrets (`DISCORD_CLIENT_SECRET`, `DISCORD_BOT_TOKEN`, `EPIC_CLIENT_SECRET`, `YOUTUBE_CLIENT_SECRET`, `YOUTUBE_API_KEY`); the OAuth return goes to the server (`linkReturn`), never to the app; the player's access token is revoked and never stored. `discord`, `epic`, `youtube`, `youtubeLive`, `epicStats` are written only by the functions (and the bot for `discord`). Never change the main Google sign-in for YouTube.
- **Fortnite ranks:** key only in the Firebase secret `API_FORTNITE_COM_KEY`. Never save a rank anywhere (their terms forbid a history), and keep the disclaimer under the Tracker (Epic's badges).
- **Link Pass (season pass):** dates, tier cost, the price (`PASS_PRICE`, LinkCoins) and the two reward tables live in `src/seasonpass.js` (constants at the top, `buildRewards` = free row, `buildPremium` = paid row, empty for now). LinkCoins are a second currency in `shop.js` (`addLink` / `spendLink`); for now only the admin gives them. Pass XP comes only from challenge XP (`passXpFrom`: kinds daily/weekly/onetime); XP paid by the pass has kind `'pass'`, which gives no Geek Coins in `shop.reward` and never feeds the pass. See `docs/claude-details.md`.
- **Community figures:** `community/stats` is written only by the function `communityStats` and holds anonymous totals only (never a name, an id or a list; nothing under 30 players, no game under 5). `firebase/functions/lgtime.js` must stay identical to `src/lgtime.js`. See `docs/claude-details.md`.
- **Privacy:** any new data sent online must be described in `CONFIDENTIALITE.md`. Then regenerate `site/confidentialite.html` from it.

## Testing
- Unit tests without Electron (season pass, XP, Geek Coins): `node --test test` from the project folder.
Tests are Electron harnesses with a fake Firebase server (REST + SSE). They set the env vars `LINKGEEK_IDP_BASE` / `LINKGEEK_TOKEN_BASE`, a temporary userData, then `require(main.js)`. To check the English mode, call `applyLanguage('en')` and then list the text nodes that are still in French.
