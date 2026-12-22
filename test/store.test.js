// library.json and its copies (src/store.js): node --test test   (from the project folder)
// Every test works in its own temporary folder: the player's real data is never read or written.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../src/store');

const NOON = Date.parse('2026-12-23T11:00:00Z'); // 12:00 in Paris
const DAY = 24 * 3600000;

/** A folder like %APPDATA%\Linkgeek, removed at the end of the test. */
function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'linkgeek-store-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  t.mock.method(console, 'error', () => {}); // expected errors: kept out of the test output
  return dir;
}
const at = (dir, ...p) => path.join(dir, ...p);
const put = (file, content) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content)); };
const get = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const files = (dir) => fs.readdirSync(dir).sort();
/** A small library: `sec` seconds played on one game, saved at `savedAt`. */
const lib = (sec, savedAt, more = {}) => ({ tracked: { 'steam:1': { seconds: sec, lastPlayed: 1 } }, sessions: [], settings: { language: 'fr' }, savedAt, ...more });
const played = (d) => d.tracked['steam:1'].seconds;
const open = (dir, time = NOON) => new Store(dir, { now: () => time });
const err = (code) => Object.assign(new Error(code), { code });
/** The disk is full: half of the text is written, then the write fails. */
function fullDisk(t) {
  const real = fs.writeFileSync;
  return t.mock.method(fs, 'writeFileSync', (f, text, ...a) => { real(f, String(text).slice(0, String(text).length / 2), ...a); throw err('ENOSPC'); });
}

/* ---------- reading ---------- */

test('absent file: a first launch, with nothing to report', (t) => {
  const dir = folder(t);
  const s = open(dir);
  assert.deepEqual(s.data.tracked, {});
  assert.equal(s.data.recovery, undefined);
  assert.deepEqual(files(dir), []);
});

test('good file: loaded as it is, a file from an older version too', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), { tracked: { 'steam:1': { seconds: 50 } }, settings: { theme: 'dark' } }); // no sessions, no collections
  const s = open(dir);
  assert.equal(played(s.data), 50);
  assert.equal(s.data.settings.theme, 'dark');
  assert.equal(s.data.settings.closeToTray, true);
  assert.deepEqual(s.data.sessions, []);
  assert.equal(s.data.recovery, undefined);
});

test('very old file, with games only: loaded, not called damaged', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), { manual: [], tracked: { 'steam:1': { seconds: 50 } }, sessions: [], favorites: [] });
  const s = open(dir);
  assert.equal(played(s.data), 50);
  assert.equal(s.data.recovery, undefined);
});

test('good file saved by Notepad (invisible mark at the start): loaded, not called damaged', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), '\uFEFF' + JSON.stringify(lib(50, NOON)));
  assert.equal(played(open(dir).data), 50);
});

for (const [name, content] of [
  ['cut in the middle', JSON.stringify(lib(900, NOON)).slice(0, 60)],
  ['empty', ''],
  ['full of zeros (power cut)', '\0'.repeat(300)],
  ['valid JSON that is not a library', '[1,2,3]'],
  ['valid JSON with a damaged field', JSON.stringify({ ...lib(900, NOON), sessions: null })],
]) {
  test(`damaged file, ${name}: put aside as it was, the most recent copy comes back with its date`, (t) => {
    const dir = folder(t);
    put(at(dir, 'library.json'), content);
    put(at(dir, 'sauvegardes', 'library-2026-12-21.json'), lib(100, NOON - 2 * DAY));
    put(at(dir, 'sauvegardes', 'library-derniere.json'), lib(300, NOON - 60000));
    const s = open(dir);
    assert.equal(played(s.data), 300);
    assert.deepEqual(s.data.recovery, { kind: 'restored', why: 'damaged', date: NOON - 60000, file: 'library.corrompu-2026-12-23.json' });
    assert.equal(fs.readFileSync(at(dir, 'library.corrompu-2026-12-23.json'), 'utf8'), content);
    assert.equal(played(get(at(dir, 'library.json'))), 300); // written again at once, not at the next save
  });
}

test('damaged copies are skipped: the most recent VALID one comes back', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), '');
  put(at(dir, 'sauvegardes', 'library-derniere.json'), JSON.stringify(lib(300, NOON)).slice(0, 40));
  put(at(dir, 'sauvegardes', 'library-2026-12-23.json'), '');
  put(at(dir, 'sauvegardes', 'library-2026-12-22.json'), lib(200, NOON - DAY));
  put(at(dir, 'sauvegardes', 'library-2026-12-21.json'), lib(100, NOON - 2 * DAY));
  const s = open(dir);
  assert.equal(played(s.data), 200);
  assert.equal(s.data.recovery.date, NOON - DAY);
});

test('damaged file and no valid copy: starts empty, says so, keeps the damaged file', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), '{"tracked":{"steam:1"');
  put(at(dir, 'sauvegardes', 'library-derniere.json'), '');
  const s = open(dir);
  assert.deepEqual(s.data.tracked, {});
  assert.deepEqual(s.data.recovery, { kind: 'lost', why: 'damaged', file: 'library.corrompu-2026-12-23.json' });
  s.flush();
  assert.equal(fs.readFileSync(at(dir, 'library.corrompu-2026-12-23.json'), 'utf8'), '{"tracked":{"steam:1"');
});

test('two damaged files on the same day: both are kept', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), 'first');
  open(dir);
  put(at(dir, 'library.json'), 'second');
  const s = open(dir);
  assert.equal(fs.readFileSync(at(dir, 'library.corrompu-2026-12-23.json'), 'utf8'), 'first');
  assert.equal(fs.readFileSync(at(dir, 'library.corrompu-2026-12-23-2.json'), 'utf8'), 'second');
  assert.equal(s.data.recovery.file, 'library.corrompu-2026-12-23-2.json');
});

test('file gone but copies are there: not a first launch, the copy comes back', (t) => {
  const dir = folder(t);
  put(at(dir, 'sauvegardes', 'library-derniere.json'), lib(300, NOON - 60000));
  assert.equal(Store.hasCopies(dir), true);
  const s = open(dir);
  assert.equal(played(s.data), 300);
  assert.deepEqual(s.data.recovery, { kind: 'restored', why: 'missing', date: NOON - 60000 });
});

test('the message about the copy stays until the player has seen it, even after a restart', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), '');
  put(at(dir, 'sauvegardes', 'library-derniere.json'), lib(300, NOON - 60000));
  open(dir).flush();
  const again = open(dir);
  assert.equal(again.data.recovery.date, NOON - 60000);
  delete again.data.recovery;
  again.flush();
  assert.equal(open(dir).data.recovery, undefined);
});

test('file locked by another program: never overwritten, put aside once it is free', (t) => {
  const dir = folder(t);
  const file = at(dir, 'library.json');
  put(file, lib(900, NOON));
  put(at(dir, 'sauvegardes', 'library-derniere.json'), lib(300, NOON - 60000));
  const read = fs.readFileSync; const rename = fs.renameSync;
  const m1 = t.mock.method(fs, 'readFileSync', (f, ...a) => { if (f === file) throw err('EBUSY'); return read(f, ...a); });
  const m2 = t.mock.method(fs, 'renameSync', (a, b) => { if (a === file || b === file) throw err('EBUSY'); return rename(a, b); });
  const s = open(dir);
  assert.equal(played(s.data), 300);
  s.data.tracked['steam:1'].seconds = 310;
  assert.equal(s.flush(), false);
  m1.mock.restore(); m2.mock.restore();
  assert.equal(played(get(file)), 900);
  assert.equal(s.flush(), true);
  assert.equal(played(get(file)), 310);
  assert.equal(played(get(at(dir, 'library.corrompu-2026-12-23.json'))), 900);
});

test('damaged file after a restore: the data the player had replaced does not come back by itself', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), '');
  put(at(dir, 'sauvegardes', 'library-avant-restauration-2026-12-23-1158.json'), lib(999, NOON - 1000));
  put(at(dir, 'sauvegardes', 'library-derniere.json'), lib(300, NOON - 60000));
  assert.equal(played(open(dir).data), 300);
});

/* ---------- writing and copies ---------- */

test('good file locked for a moment while Linkgeek runs: not called damaged, saved a little later', (t) => {
  const dir = folder(t);
  const file = at(dir, 'library.json');
  put(file, lib(100, NOON - DAY));
  const s = open(dir);
  const read = fs.readFileSync;
  const m = t.mock.method(fs, 'readFileSync', (f, ...a) => { if (f === file) throw err('EBUSY'); return read(f, ...a); });
  s.data.tracked['steam:1'].seconds = 120;
  assert.equal(s.flush(), false);
  m.mock.restore();
  assert.deepEqual(files(dir), ['library.json']);
  assert.equal(s.flush(), true);
  assert.equal(played(get(file)), 120);
});

test('each save keeps the version before it as the last good copy', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), lib(100, NOON - DAY));
  const s = open(dir);
  s.data.tracked['steam:1'].seconds = 120;
  assert.equal(s.flush(), true);
  s.data.tracked['steam:1'].seconds = 140;
  s.flush();
  assert.equal(played(get(at(dir, 'library.json'))), 140);
  assert.equal(played(get(at(dir, 'sauvegardes', 'library-derniere.json'))), 120);
});

for (const [name, content] of [['empty', ''], ['cut', '{"tracked":{"st']]) {
  test(`file ${name} while Linkgeek runs: never copied, put aside before the next save`, (t) => {
    const dir = folder(t);
    put(at(dir, 'library.json'), lib(100, NOON - DAY));
    const s = open(dir);
    s.data.tracked['steam:1'].seconds = 120;
    s.flush();
    put(at(dir, 'library.json'), content);
    s.data.tracked['steam:1'].seconds = 140;
    assert.equal(s.flush(), true);
    assert.equal(played(get(at(dir, 'library.json'))), 140);
    assert.equal(played(get(at(dir, 'sauvegardes', 'library-derniere.json'))), 100);
    assert.equal(played(get(at(dir, 'sauvegardes', 'library-2026-12-23.json'))), 100);
    assert.equal(fs.readFileSync(at(dir, 'library.corrompu-2026-12-23.json'), 'utf8'), content);
  });
}

test('one copy a day, 7 days kept, and no other file is ever removed', (t) => {
  const dir = folder(t);
  put(at(dir, 'library-avant-installation-2026-12-01.json'), 'mine');
  put(at(dir, 'library.corrompu-2026-12-01.json'), 'damaged');
  put(at(dir, 'sauvegardes', 'mes-notes.txt'), 'notes');
  put(at(dir, 'library.json'), lib(0, NOON - DAY));
  for (let d = 0; d < 10; d++) {
    const s = open(dir, NOON + d * DAY);
    for (const more of [1, 2]) { s.data.tracked['steam:1'].seconds = d * 10 + more; s.flush(); }
  }
  assert.deepEqual(files(at(dir, 'sauvegardes')), [
    'library-2026-12-26.json', 'library-2026-12-27.json', 'library-2026-12-28.json', 'library-2026-12-29.json',
    'library-2026-12-30.json', 'library-2026-12-31.json', 'library-2027-01-01.json', 'library-derniere.json', 'mes-notes.txt']);
  // the state at the start of that day (= the end of the day before), not changed by the later saves
  assert.equal(played(get(at(dir, 'sauvegardes', 'library-2027-01-01.json'))), 82);
  assert.equal(fs.readFileSync(at(dir, 'library-avant-installation-2026-12-01.json'), 'utf8'), 'mine');
  assert.equal(fs.readFileSync(at(dir, 'library.corrompu-2026-12-01.json'), 'utf8'), 'damaged');
});

test('a new day starts while Linkgeek stays open: it gets its copy too', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), lib(5, NOON - DAY));
  let time = NOON;
  const s = new Store(dir, { now: () => time });
  s.flush();
  time = Date.parse('2026-12-23T23:30:00Z'); // 0:30 in Paris: still the Linkgeek day of the 23rd
  s.flush();
  assert.equal(fs.existsSync(at(dir, 'sauvegardes', 'library-2026-12-24.json')), false);
  time = Date.parse('2026-12-24T00:30:00Z'); // 1:30
  s.flush();
  assert.equal(fs.existsSync(at(dir, 'sauvegardes', 'library-2026-12-24.json')), true);
});

test('the text is forced onto the disk before the rename', (t) => {
  const dir = folder(t);
  const s = open(dir);
  const steps = []; const names = new Map();
  const { openSync, fsyncSync, closeSync, renameSync } = fs;
  t.mock.method(fs, 'openSync', (f, ...a) => { const fd = openSync(f, ...a); names.set(fd, f); return fd; });
  t.mock.method(fs, 'fsyncSync', (fd) => { steps.push('fsync ' + path.basename(names.get(fd)) + ' ' + fs.fstatSync(fd).size); return fsyncSync(fd); });
  t.mock.method(fs, 'closeSync', (fd) => closeSync(fd));
  t.mock.method(fs, 'renameSync', (a, b) => { steps.push('rename ' + path.basename(a) + ' > ' + path.basename(b)); return renameSync(a, b); });
  s.flush();
  const size = fs.statSync(at(dir, 'library.json')).size;
  assert.deepEqual(steps, [`fsync library.json.tmp ${size}`, 'rename library.json.tmp > library.json']);
});

/* ---------- full disk ---------- */

test('full disk: the file and its copy stay whole, the failure is told once, the next save works', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), lib(100, NOON - DAY));
  const s = open(dir);
  s.data.tracked['steam:1'].seconds = 120; s.flush();
  const told = []; s.onFail = (e) => told.push(e.code);
  const full = fullDisk(t);
  s.data.tracked['steam:1'].seconds = 140;
  assert.equal(s.flush(), false);
  assert.equal(s.flush(), false);
  assert.deepEqual(told, ['ENOSPC']);
  assert.equal(played(get(at(dir, 'library.json'))), 120);
  assert.equal(played(get(at(dir, 'sauvegardes', 'library-derniere.json'))), 100);
  assert.deepEqual(files(dir), ['library.json', 'sauvegardes']); // no half-written file left behind
  full.mock.restore();
  assert.equal(s.flush(), true);
  assert.equal(played(get(at(dir, 'library.json'))), 140);
});

test('full disk noticed only when the text is forced onto the disk: same protection', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), lib(100, NOON - DAY));
  const s = open(dir);
  t.mock.method(fs, 'fsyncSync', () => { throw err('ENOSPC'); });
  s.data.tracked['steam:1'].seconds = 140;
  assert.equal(s.flush(), false);
  assert.equal(played(get(at(dir, 'library.json'))), 100);
  assert.equal(fs.existsSync(at(dir, 'library.json.tmp')), false);
});

test('full disk AND damaged file: the copy is used, nothing is lost, the damaged file is still there', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), 'damaged');
  put(at(dir, 'sauvegardes', 'library-derniere.json'), lib(300, NOON - 60000));
  const full = fullDisk(t);
  assert.equal(played(open(dir).data), 300);
  full.mock.restore();
  const s = open(dir); // next launch, with room again
  assert.equal(played(s.data), 300);
  assert.equal(played(get(at(dir, 'library.json'))), 300);
  assert.equal(fs.readFileSync(at(dir, 'library.corrompu-2026-12-23.json'), 'utf8'), 'damaged');
});

test('no room for the copy only: the save itself still works', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), lib(100, NOON - DAY));
  const s = open(dir);
  const openSync = fs.openSync;
  t.mock.method(fs, 'openSync', (f, ...a) => { if (String(f).includes('sauvegardes')) throw err('ENOSPC'); return openSync(f, ...a); });
  s.data.tracked['steam:1'].seconds = 140;
  assert.equal(s.flush(), true);
  assert.equal(played(get(at(dir, 'library.json'))), 140);
});

/* ---------- Paramètres: Exporter mes données, Restaurer une sauvegarde ---------- */

const PC = {
  scanCache: { games: [{ id: 'steam:1', installDir: 'D:\\Jeux' }] }, // games installed on this PC
  account: { id: 'g1', email: 'player@example.com', name: 'Player' }, onlineSession: 'enc:abc', membership: { member: true, joinedAt: 5 },
  profile: { name: 'Zed', twitch: { login: 'zedtwitch' }, links: { discord: { name: 'zeddiscord' } }, avatar: 'C:\\Users\\zed\\avatar.webp', avatarV: 3 },
  friendAvatars: { u1: { data: 'x' } }, friendBanners: { u1: { data: 'y' } },
  settings: { language: 'fr', theme: 'dark', google: { clientId: 'id', clientSecret: 'enc:zzz' }, firebase: { databaseURL: 'https://mine.example' }, adminHash: 'abc' },
};

test('export: playtime and settings, but no account, session, secret or friends\' pictures', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), lib(100, NOON - DAY, PC));
  const out = at(dir, 'ailleurs.json');
  open(dir).exportTo(out);
  const text = fs.readFileSync(out, 'utf8');
  for (const secret of ['player@example.com', 'enc:', 'mine.example', 'adminHash', 'friendAvatars', 'friendBanners', 'membership', 'zedtwitch', 'zeddiscord', 'Users', 'Jeux']) assert.equal(text.includes(secret), false, secret);
  assert.equal(played(get(out)), 100);
  assert.equal(get(out).settings.theme, 'dark');
  assert.equal(get(out).profile.name, 'Zed');
  assert.equal(get(out).savedAt, NOON);
});

test('the list of copies: most recent first, damaged ones left out, with what each contains', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), lib(400, NOON - 1000));
  put(at(dir, 'sauvegardes', 'library-2026-12-21.json'), { ...lib(100, NOON - 2 * DAY), tracked: { a: { seconds: 60 }, b: { seconds: 40 } } });
  put(at(dir, 'sauvegardes', 'library-2026-12-22.json'), '');
  put(at(dir, 'sauvegardes', 'library-derniere.json'), lib(300, NOON - 60000));
  const l = open(dir).copies().filter((c) => c.id !== 'library-2026-12-23.json');
  assert.deepEqual(l.map(({ id, kind, date, games, seconds }) => ({ id, kind, date, games, seconds })), [
    { id: 'library-derniere.json', kind: 'last', date: NOON - 60000, games: 1, seconds: 300 },
    { id: 'library-2026-12-21.json', kind: 'day', date: NOON - 2 * DAY, games: 2, seconds: 100 },
  ]);
  assert.ok(l[0].size > 50);
});

test('restore: the data comes back, the account and the connection of this PC stay', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), lib(400, NOON - 1000, PC));
  const other = at(dir, 'recu.json');
  put(other, lib(777, NOON - 5 * DAY, { account: { id: 'g2', email: 'other@example.com' }, onlineSession: 'enc:other', profile: { name: 'Old name', links: { epic: { name: 'x' } }, avatar: 'C:\\Users\\zed\\Documents\\cv.docx' }, settings: { theme: 'light', firebase: { databaseURL: 'https://evil.example' }, adminHash: 'evil' } }));
  const s = open(dir);
  s.restore(other);
  // the app still runs a moment with the old data in memory: it must not write it back
  s.data.tracked['steam:1'].seconds = 401; s.save(); s.flush();
  const now = open(dir).data;
  assert.equal(played(now), 777);
  assert.equal(now.settings.theme, 'light');
  assert.deepEqual(now.account, PC.account);
  assert.equal(now.onlineSession, 'enc:abc');
  assert.deepEqual(now.membership, PC.membership);
  assert.deepEqual(now.scanCache, PC.scanCache);
  assert.deepEqual(now.settings.firebase, PC.settings.firebase);
  assert.deepEqual(now.settings.google, PC.settings.google);
  assert.equal(now.settings.adminHash, 'abc');
  assert.deepEqual(now.profile, { ...PC.profile, name: 'Old name' }); // the picture too: Linkgeek deletes that file when another one is chosen
});

test('restore on a PC without an account: nobody\'s account is brought in', (t) => {
  const dir = folder(t);
  const other = at(dir, 'recu.json');
  put(other, lib(777, NOON, PC));
  open(dir).restore(other);
  const now = open(dir).data;
  assert.equal(played(now), 777);
  assert.equal(now.account, null);
  assert.equal(now.onlineSession, undefined);
  assert.equal(now.settings.adminHash, undefined);
});

test('restore can be undone: the data it replaces is kept, the 3 last times', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), lib(400, NOON - 1000));
  put(at(dir, 'recu.json'), lib(777, NOON - 5 * DAY));
  for (let i = 0; i < 5; i++) {
    const s = open(dir, NOON + i * 60000);
    s.data.tracked['steam:1'].seconds = 400 + i; // not saved yet: it counts too
    s.restore(at(dir, 'recu.json'));
  }
  const before = open(dir).copies().filter((c) => c.kind === 'before');
  assert.deepEqual(before.map((c) => c.seconds), [404, 403, 402]);
  open(dir).restore(before[0].id);
  assert.equal(played(open(dir).data), 404);
});

test('restore refuses a damaged file, another file or a name outside the copies, and changes nothing', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), lib(400, NOON - 1000));
  const s = open(dir);
  for (const content of ['', '{"tracked":', '{"hello":1}', '[]']) {
    put(at(dir, 'recu.json'), content);
    assert.throws(() => s.restore(at(dir, 'recu.json')), /sauvegarde de Linkgeek/);
  }
  assert.throws(() => s.restore('../library.json'), /sauvegarde/);
  assert.throws(() => s.restore('library-2020-01-01.json'), /sauvegarde/);
  assert.equal(played(get(at(dir, 'library.json'))), 400);
  s.data.tracked['steam:1'].seconds = 410;
  assert.equal(s.flush(), true); // still saving normally
  assert.equal(played(get(at(dir, 'library.json'))), 410);
});

test('restore with a full disk: an error, nothing changed, Linkgeek goes on saving', (t) => {
  const dir = folder(t);
  put(at(dir, 'library.json'), lib(400, NOON - 1000));
  put(at(dir, 'recu.json'), lib(777, NOON));
  const s = open(dir);
  const full = fullDisk(t);
  assert.throws(() => s.restore(at(dir, 'recu.json')), { code: 'ENOSPC' });
  full.mock.restore();
  assert.equal(played(get(at(dir, 'library.json'))), 400);
  s.data.tracked['steam:1'].seconds = 410;
  assert.equal(s.flush(), true);
  assert.equal(played(get(at(dir, 'library.json'))), 410);
});
