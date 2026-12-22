// node --test test/serveur.test.js : /renover sur un faux serveur copié du vrai, et les fonctions de communauté.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { Collection, ChannelType: C, PermissionsBitField, PermissionFlagsBits: P } = require('discord.js');
const { renover, bare, ARCHIVE } = require('../serveur');
const { makeFonctions, COMMANDS, teamToggle, voteToggle, draw } = require('../fonctions');

function fake({ perms = Object.values(P).reduce((a, b) => a | b, 0n) } = {}) {
  let n = 1000; const id = () => String(n++); const log = [];
  const col = () => new Collection();
  const ow = (list = []) => { const cache = col(); for (const o of list) cache.set(o.id, { id: o.id, type: o.type, allow: new PermissionsBitField(o.allow || []), deny: new PermissionsBitField(o.deny || []) });
    return { cache, async edit(t, o) { const c = cache.get(t) || { id: t, allow: new PermissionsBitField(), deny: new PermissionsBitField() }; for (const [k, v] of Object.entries(o)) { c.allow = c.allow.remove(P[k]); c.deny = c.deny.remove(P[k]); if (v) c.allow = c.allow.add(P[k]); else c.deny = c.deny.add(P[k]); } cache.set(t, c); log.push('ow'); } }; };
  const guild = { id: 'G', name: 'LinkGeek', description: 'x', systemChannelId: null, afkChannelId: null, log };
  const channels = col(); const roles = col(); const rules = col(); const emo = col();
  const mkCh = (o) => {
    const c = { id: id(), name: o.name, type: o.type, topic: o.topic || null, parentId: o.parent || null, rawPosition: n, permissionOverwrites: ow(o.permissionOverwrites), availableTags: (o.availableTags || []).map((t) => ({ ...t, id: id() })), sent: [],
      get parent() { return channels.get(c.parentId) || null; }, url: 'https://discord.com/channels/1/' + n,
      isThread: () => false,
      async edit(e) { log.push('edit'); if (e.name) c.name = e.name; if (e.topic) c.topic = e.topic; if (e.parent) c.parentId = e.parent; return c; },
      async setType(t) { log.push('type'); c.type = t; return c; }, async setParent(p) { log.push('parent'); c.parentId = p; return c; },
      async send(m) { const x = { id: id(), ...m, url: 'u', async edit(y) { Object.assign(x, y); return x; } }; c.sent.push(x); return x; },
      messages: { async fetch(i) { const m = c.sent.find((x) => x.id === i); if (!m) throw new Error('?'); return m; } } };
    channels.set(c.id, c); return c;
  };
  const mkRole = (name, x) => { const r = { id: x || id(), name, position: n, permissions: new PermissionsBitField() }; roles.set(r.id, r); return r; };
  const everyone = mkRole('@everyone', 'G');
  for (const r of ['👑 Fondateur', 'LinkGeek', '👑 Master', '🌱 Recrue', '🛡️ Modérateur', '🧪 Testeur', '🎮 Joueur', '🇫🇷 Français', '🇬🇧 English']) mkRole(r);
  const tree = { '📌 BIENVENUE': ['👋・bienvenue', '📜・règles', '📖・guide', '📢・annonces', '🆕・mises-à-jour', '⬇️・télécharger'], '💬 COMMUNAUTÉ': ['🙋・général', '🤝・codes-amis', '🔗・lier-son-compte', '📸・captures', '🃏・cartes-à-collectionner'], '🇬🇧 ENGLISH': ['💬・english-chat', '❓・english-help'], '🎮 JOUER ENSEMBLE': ['🔎・cherche-coéquipier', '⚔️・duels'], '🛠️ SUPPORT': ['❓・aide', '🐛・bugs', '💡・suggestions'], '🔊 VOCAL': [], '🧪 TESTEURS': ['🧪・tests-beta'], '🛡️ STAFF': ['🔒・modération'] };
  for (const [cat, list] of Object.entries(tree)) { const p = mkCh({ name: cat, type: C.GuildCategory }); for (const c of list) mkCh({ name: c, type: C.GuildText, parent: p.id }); }
  mkCh({ name: 'Général', type: C.GuildVoice }); channels.sort((a, b) => (b.name === 'Général') - (a.name === 'Général')); // comme sur le vrai serveur : le vocal est trouvé en premier
  for (const [t, name] of [[5, 'Block Mention Spam'], [3, 'Block Suspected Spam Content'], [4, 'Block Commonly Flagged Words']]) { const x = id(); rules.set(x, { id: x, name, triggerType: t, enabled: false }); }
  let onb = { enabled: true, mode: 0, defaultChannels: col(), prompts: col() };
  Object.assign(guild, {
    roles: { cache: roles, everyone, async fetch() { return roles; }, async create(o) { log.push('role'); return mkRole(o.name); } },
    channels: { cache: channels, async fetch() { return channels; }, async create(o) { log.push('create'); assert.ok((o.topic || '').length <= (o.type === C.GuildForum ? 4096 : 1024)); return mkCh(o); } },
    members: { me: { id: 'BOT', permissions: { has: (b) => (perms & b) === b } } },
    autoModerationRules: { async fetch() { return rules; }, async create(o) { log.push('automod'); for (const a of o.actions) assert.ok((a.metadata.customMessage || '').length <= 150); const r = { id: id(), ...o }; rules.set(r.id, r); return r; }, async edit(i, o) { log.push('automod'); assert.ok(!('triggerType' in o)); Object.assign(rules.get(i), o); } },
    rules,
    emojis: { cache: emo, async fetch() { return emo; }, async create(o) { log.push('emoji'); emo.set(o.name, o); } },
    async fetchOnboarding() { return onb; },
    async editOnboarding(o) { log.push('onboarding'); guild.lastOnboarding = o; const ps = col(); o.prompts.forEach((p, i) => ps.set(String(i), { ...p, options: col() })); const dc = col(); for (const x of o.defaultChannels) dc.set(x, 1); onb = { enabled: o.enabled, mode: o.mode, defaultChannels: dc, prompts: ps }; },
    async edit(o) { log.push('guild'); if (o.description) { assert.ok(o.description.length <= 300); guild.description = o.description; } if (o.systemChannel) guild.systemChannelId = o.systemChannel; if (o.afkChannel) guild.afkChannelId = o.afkChannel; },
  });
  guild.ch = (x) => channels.find((c) => c.type !== C.GuildCategory && c.name !== 'Général' && bare(c.name) === x) || channels.find((c) => bare(c.name) === x);
  return guild;
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'lg-'));
const quiet = () => ({ dir: tmp(), log: () => {} });

test('« voir » ne modifie rien', async () => {
  const g = fake(); const r = await renover(g, { ...quiet(), dry: true });
  assert.deepStrictEqual(r.errors, []); assert.ok(r.done.length > 20); assert.deepStrictEqual(g.log, []);
});
test('« appliquer » : tout est en place, rien n’est perdu, sauvegarde écrite', async () => {
  const g = fake(); const before = [...g.channels.cache.keys()]; const o = quiet(); const r = await renover(g, o);
  assert.deepStrictEqual(r.errors, []);
  for (const id of before) assert.ok(g.channels.cache.has(id), 'aucun salon supprimé');
  const voc = g.channels.cache.find((c) => c.name === 'Général'); assert.ok(voc && voc.type === C.GuildVoice && !voc.topic, 'vocal Général intact');
  assert.strictEqual(g.systemChannelId, g.channels.cache.find((c) => c.type === C.GuildText && bare(c.name) === 'général').id);
  assert.strictEqual(g.rules.size, 6); assert.ok([...g.rules.values()].every((x) => x.enabled), 'toutes les règles AutoMod actives');
  for (const a of ARCHIVE) assert.match(g.ch(a).parent.name, /ARCHIVES/);
  assert.strictEqual(g.ch('entraide').type, C.GuildForum); assert.strictEqual(g.ch('annonces').type, C.GuildAnnouncement);
  assert.ok(g.ch('captures-et-cartes')); assert.ok(!g.ch('captures'));
  assert.ok(g.ch('classement').permissionOverwrites.cache.get('G').deny.has(P.SendMessages));
  assert.ok(g.ch('archives').permissionOverwrites.cache.get('G').deny.has(P.ViewChannel));
  assert.ok(fs.existsSync(path.join(o.dir, 'sauvegarde-serveur.json')));
  // règles de Discord : 7 salons par défaut au moins, dont 5 où tout le monde peut écrire ; ni archives, ni salons à la carte
  const def = g.lastOnboarding.defaultChannels.map((i) => g.channels.cache.get(i));
  const open = def.filter((c) => !c.permissionOverwrites.cache.get('G')?.deny.has(P.SendMessages));
  assert.ok(def.length >= 7 && open.length >= 5, `${def.length}/${open.length}`);
  assert.ok(!def.some((c) => ARCHIVE.includes(bare(c.name)) || bare(c.name) === 'fortnite'));
  for (const p of g.lastOnboarding.prompts) { assert.ok(p.title.length <= 100); for (const x of p.options) { assert.ok(x.title.length <= 50); assert.ok(x.roles.length + x.channels.length > 0); } }
});
test('relancer ne change plus rien', async () => {
  const g = fake(); const o = quiet(); await renover(g, o); g.log.length = 0; const r = await renover(g, o);
  assert.deepStrictEqual(r.done, []); assert.deepStrictEqual(r.errors, []); assert.deepStrictEqual(g.log, []);
});
test('permission manquante : message clair, rien n’est touché', async () => {
  const all = Object.values(P).reduce((a, b) => a | b, 0n); const g = fake({ perms: all & ~P.ManageGuild }); const r = await renover(g, quiet());
  assert.match(r.errors[0], /Gérer le serveur/); assert.deepStrictEqual(g.log, []);
});
test('équipes, votes, tirage', () => {
  let t = { owner: 'a', players: ['a'], size: 2 };
  assert.strictEqual(teamToggle(t, 'a', 'join').result, 'already'); assert.strictEqual(teamToggle(t, 'a', 'leave').result, 'owner');
  let r = teamToggle(t, 'b', 'join'); assert.strictEqual(r.result, 'complete'); assert.strictEqual(teamToggle(r.team, 'c', 'join').result, 'full');
  assert.deepStrictEqual(teamToggle(r.team, 'b', 'leave').team.players, ['a']);
  let v = voteToggle({ up: [], down: [] }, 'a', 'up'); v = voteToggle(v, 'a', 'down'); assert.deepStrictEqual(v, { up: [], down: ['a'] }); assert.deepStrictEqual(voteToggle(v, 'a', 'down'), { up: [], down: [] });
  const w = draw(['a', 'b', 'c', 'a'], 5); assert.strictEqual(w.length, 3); assert.strictEqual(new Set(w).size, 3);
});
test('commandes : longueurs acceptées par Discord', () => {
  for (const c of COMMANDS((t) => ({ 'en-US': t }))) { assert.match(c.name, /^[a-z]{1,32}$/); for (const x of [c, ...(c.options || [])]) for (const d of [x.description, ...Object.values(x.description_localizations || {})]) assert.ok(d.length <= 100); }
});
test('parcours : /equipe, boutons, /idee, /bug, /profil, panneaux, montée de rang, concours', async () => {
  const g = fake(); await renover(g, quiet());
  g.ch('entraide').threads = { made: [], async create(o) { this.made.push(o); return { url: 'post', members: { add: async () => {} } }; } };
  const state = { linked: { U1: '1' } }; const DB = { 'users/U1/level': 45, 'weekly/W/U1': { hours: 3.5 }, 'meta/memberCount': 12 };
  const RANKS = [{ min: 1, key: 'rookie', name: 'Recrue' }, { min: 40, key: 'platinum', name: 'Platine' }, { min: 50, key: 'diamond', name: 'Diamant' }];
  const client = { user: { id: 'BOT' }, guilds: { cache: new Map([['G', g]]) }, channels: { cache: g.channels.cache }, on() {} };
  const findChannel = (guild, p) => guild.channels.cache.find((c) => (c.type === 0 || c.type === 5) && !/ARCHIVES/.test(c.parent?.name) && c.name.includes(p));
  const upsert = async (guild, key, ch, m) => { const k = 'm' + key; const old = ch.sent.find((x) => x.id === state[k]); if (old) await old.edit(m); else state[k] = (await ch.send(m)).id; };
  const f = makeFonctions({ client, db: { ref: (p) => ({ get: async () => ({ val: () => DB[p] ?? null }) }) }, state, saveState() {}, upsert, findChannel, COLOR: 0xe63ef5, T: (i, fr) => fr, LGTime: { entryOk: () => true }, leaderboard: async () => [{ name: 'A', level: 45, hours: 3.5 }], weekKey: () => 'W', rankTable: async () => RANKS, rankFor: (l) => [...RANKS].reverse().find((r) => l >= r.min), latestRelease: async () => ({ tag_name: 'v9' }), RELEASES: 'https://x.y' });
  const user = (id) => ({ id, username: 'u' + id, displayAvatarURL: () => 'https://x.y/a.png' });
  const base = (id, kind, x = {}) => { const out = []; const j = (m) => { for (const e of m.embeds || []) if (e.toJSON) e.toJSON(); for (const c of m.components || []) if (c.toJSON) c.toJSON(); out.push(m); return m; };
    return { out, guild: g, user: user(id), locale: 'fr', channelId: g.ch('général').id, channel: g.ch('général'), memberPermissions: { has: () => true }, isChatInputCommand: () => kind === 'cmd', isModalSubmit: () => kind === 'modal', isButton: () => kind === 'btn', deferReply: async () => {}, editReply: async (m) => j(typeof m === 'string' ? { content: m } : m), reply: async (m) => j(m), update: async (m) => j(m), followUp: async (m) => j(m), showModal: async (m) => { m.toJSON(); out.push(m); }, options: { getString: (k) => x[k] ?? null, getInteger: (k) => x[k] ?? null, getUser: () => null }, fields: { getTextInputValue: (k) => x[k] || '' }, ...x }; };
  let i = base('1', 'cmd', { commandName: 'equipe', jeu: 'fortnite', joueurs: 2 }); assert.ok(await f.handle(i)); assert.match(i.out[0].content, /C'est parti/);
  const team = g.ch('cherche-coéquipier').sent[0]; assert.match(team.content, /<@&/); assert.strictEqual(team.allowedMentions.roles.length, 1);
  i = base('1', 'cmd', { commandName: 'equipe', jeu: 'fortnite', joueurs: 2 }); await f.handle(i); assert.match(i.out[0].content, /déjà lancé/);
  i = base('2', 'btn', { customId: 'eq:join', message: team }); await f.handle(i); assert.match(i.out[1].content, /complète/);
  i = base('1', 'btn', { customId: 'eq:close', message: team }); await f.handle(i); assert.strictEqual(i.out[0].components.length, 0);
  for (const n of ['idee', 'bug', 'aide', 'profil']) { i = base('1', 'cmd', { commandName: n }); assert.ok(await f.handle(i), n); assert.ok(i.out.length, n); if (n === 'profil') assert.match(JSON.stringify(i.out[0].embeds[0]), /Platine.*Diamant.*3,5 h/); }
  i = base('1', 'modal', { customId: 'idee', titre: 'Test' }); await f.handle(i); const idea = g.ch('suggestions').sent[0];
  i = base('2', 'btn', { customId: 'vote:up', message: idea }); await f.handle(i); assert.match(JSON.stringify(i.out[0].components), /"label":"1"/);
  i = base('1', 'modal', { customId: 'bug', titre: 'Crash', detail: 'x' }); await f.handle(i); assert.strictEqual(g.ch('entraide').threads.made[0].appliedTags.length, 1);
  i = base('1', 'cmd', { commandName: 'concours', lot: 'Thème', heures: 1 }); await f.handle(i); const give = g.ch('général').sent[0];
  i = base('2', 'btn', { customId: 'give', message: give }); await f.handle(i); state.concours[give.id].end = 0; give.reply = async (m) => { give.won = m; }; await f.sweepGiveaways(); assert.match(give.won.content, /<@2>/); assert.ok(!state.concours[give.id]);
  const R = (k) => RANKS.find((r) => r.key === k);
  await f.onRank(g, 'U1', '1', { level: 45, rank: R('platinum') }); assert.strictEqual(g.ch('général').sent.length, 1);
  await f.onRank(g, 'U1', '1', { level: 50, rank: R('diamond') }); assert.strictEqual(g.ch('général').sent.length, 2);
  await f.panels(); await f.panels(); for (const c of ['bienvenue', 'classement', 'statut']) assert.strictEqual(g.ch(c).sent.length, 1, c);
  for (const e of g.ch('statut').sent[0].embeds) assert.match(JSON.stringify(e.toJSON()), /Tout fonctionne/);
  assert.ok(!(await f.handle(base('1', 'cmd', { commandName: 'stats' }))));
});
