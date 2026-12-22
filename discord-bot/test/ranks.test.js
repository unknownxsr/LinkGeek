// node --test test/  (dans discord-bot) : les rôles de rang sur un faux serveur Discord.
const test = require('node:test');
const assert = require('node:assert');
const { PermissionFlagsBits } = require('discord.js');
const { syncRankRoles, roleName, RankRoleError } = require('../ranks');

const RANKS = [
  { min: 1, key: 'rookie', name: 'Recrue' }, { min: 5, key: 'bronze', name: 'Bronze' }, { min: 10, key: 'silver', name: 'Argent' },
  { min: 30, key: 'gold', name: 'Or' }, { min: 40, key: 'platinum', name: 'Platine' }, { min: 50, key: 'diamond', name: 'Diamant' },
  { min: 60, key: 'emerald', name: 'Émeraude' }, { min: 70, key: 'master', name: 'Master' },
];
const ORDER = ['👑 Master', '💚 Émeraude', '💎 Diamant', '🔷 Platine', '🥇 Or', '🥈 Argent', '🥉 Bronze', '🌱 Recrue'];

/** A guild whose roles behave like discord.js: position = place from the bottom (0 = @everyone). */
function fakeGuild(names, { bot = 'Linkgeek Bot', manage = true } = {}) {
  const calls = { create: 0, edit: 0, setPositions: 0 };
  const list = []; // bottom → top
  let next = 100;
  const cache = new Map();
  const guild = { id: 'G', name: 'Serveur test', calls };
  const mk = (data) => {
    const role = {
      id: data.id || String(next++), name: data.name, hoist: !!data.hoist, managed: !!data.managed, icon: data.icon || null, color: data.color || 0,
      get position() { return list.indexOf(role); },
      comparePositionTo(o) { return list.indexOf(role) - list.indexOf(o); },
      async edit(ch) {
        if (role.comparePositionTo(guild.members.me.roles.highest) >= 0) throw Object.assign(new Error('Missing Permissions'), { code: 50013 });
        calls.edit++;
        for (const k of ['name', 'hoist', 'icon', 'color']) if (k in ch) role[k] = ch[k];
        return role;
      },
    };
    cache.set(role.id, role);
    return role;
  };
  list.push(mk({ id: 'G', name: '@everyone' }));
  for (const n of names) list.push(mk(typeof n === 'string' ? { name: n } : n)); // given bottom → top
  const botRole = list.find((r) => r.name === bot);
  cache.find = (fn) => [...cache.values()].find(fn);
  guild.roles = {
    cache,
    async fetch() { return cache; },
    async create(o) {
      calls.create++;
      const role = mk({ name: o.name, hoist: o.hoist, color: o.colors && o.colors.primaryColor });
      list.splice(1, 0, role); // Discord puts a new role at position 1
      return role;
    },
    async setPositions(moves) {
      calls.setPositions++;
      const top = botRole.position;
      for (const m of moves) if (m.position >= top || cache.get(m.role).position >= top) throw Object.assign(new Error('Missing Permissions'), { code: 50013 });
      const target = new Map(list.map((r) => [r.id, r.position]));
      for (const m of moves) target.set(m.role, m.position);
      list.sort((a, b) => target.get(a.id) - target.get(b.id) || 0);
    },
  };
  guild.members = { me: { permissions: { has: (p) => p !== PermissionFlagsBits.ManageRoles || manage }, roles: { get highest() { return botRole; } } } };
  guild.top = () => [...list].reverse().map((r) => r.name);
  guild.byName = (n) => list.find((r) => r.name === n);
  return guild;
}
const quiet = { defaults: RANKS, log: () => {} };

test('rôles existants : emoji, affichés séparément, rangés sous le bot, rien au-dessus touché, icône et couleur gardées', async () => {
  // du bas vers le haut, dans le désordre, deux rôles de rang au milieu d'autres rôles
  const g = fakeGuild(['Recrue', 'Membres', { name: 'Or', icon: 'icone-or', color: 0x123456 }, 'Bronze', 'Master', 'Argent', 'Platine', 'Diamant', 'Émeraude',
    'Linkgeek Bot', 'Modos', 'Admin', 'Fondateur']);
  const before = { Fondateur: g.byName('Fondateur').position, Admin: g.byName('Admin').position, Modos: g.byName('Modos').position, bot: g.byName('Linkgeek Bot').position };
  const ids = {};
  const roles = await syncRankRoles(g, RANKS, ids, quiet);
  assert.deepStrictEqual(g.top(), ['Fondateur', 'Admin', 'Modos', 'Linkgeek Bot', ...ORDER, 'Membres', '@everyone']);
  assert.deepStrictEqual({ Fondateur: g.byName('Fondateur').position, Admin: g.byName('Admin').position, Modos: g.byName('Modos').position, bot: g.byName('Linkgeek Bot').position }, before);
  for (const n of ORDER) assert.strictEqual(g.byName(n).hoist, true, n);
  assert.strictEqual(g.byName('🥇 Or').icon, 'icone-or');
  assert.strictEqual(g.byName('🥇 Or').color, 0x123456);
  assert.strictEqual(g.calls.create, 0, 'aucun doublon créé');
  assert.strictEqual(Object.keys(ids).length, 8);
  assert.strictEqual(roles.gold.name, '🥇 Or');
});

test('deuxième passage : rien ne bouge (pas d’appel à Discord inutile)', async () => {
  const g = fakeGuild(['Membres', 'Linkgeek Bot', 'Admin']);
  const ids = {};
  await syncRankRoles(g, RANKS, ids, quiet);
  assert.deepStrictEqual(g.top(), ['Admin', 'Linkgeek Bot', ...ORDER, 'Membres', '@everyone']);
  assert.strictEqual(g.calls.create, 8);
  const c = { ...g.calls };
  await syncRankRoles(g, RANKS, ids, quiet);
  assert.deepStrictEqual(g.calls, c);
});

test('nouveau serveur : les 8 rôles sont créés avec emoji, couleur et affichés séparément', async () => {
  const g = fakeGuild(['Linkgeek Bot']);
  await syncRankRoles(g, RANKS, {}, quiet);
  assert.deepStrictEqual(g.top(), ['Linkgeek Bot', ...ORDER, '@everyone']);
  assert.strictEqual(g.byName('👑 Master').color, 0xe63ef5);
  assert.ok(ORDER.every((n) => g.byName(n).hoist));
});

test('renommage depuis config/ranks : le rôle est renommé, pas recréé (avec ou sans etat.json)', async () => {
  const renamed = RANKS.map((r) => (r.key === 'gold' ? { ...r, name: 'Gold' } : r));
  const g = fakeGuild(['Linkgeek Bot']);
  const ids = {};
  await syncRankRoles(g, RANKS, ids, quiet);
  await syncRankRoles(g, renamed, ids, quiet);
  assert.ok(g.byName('🥇 Gold'));
  assert.strictEqual(g.calls.create, 8);
  // etat.json perdu : retrouvé par le nom par défaut, avec emoji
  const g2 = fakeGuild(['🥇 Or', 'Linkgeek Bot']);
  await syncRankRoles(g2, renamed, {}, quiet);
  assert.ok(g2.byName('🥇 Gold'));
  assert.strictEqual(g2.calls.create, 7);
});

test('un emoji déjà mis par l’admin n’est pas doublé', () => {
  assert.strictEqual(roleName({ key: 'gold', name: '⭐ Or' }), '⭐ Or');
  assert.strictEqual(roleName({ key: 'gold', name: 'Or' }), '🥇 Or');
  assert.strictEqual(roleName({ key: 'autre', name: 'Or' }), 'Or');
});

test('sans « Gérer les rôles » : message clair, rien n’est modifié', async () => {
  const g = fakeGuild(['Or', 'Linkgeek Bot'], { manage: false });
  await assert.rejects(syncRankRoles(g, RANKS, {}, quiet), (e) => e instanceof RankRoleError && /Gérer les rôles/.test(e.message));
  assert.deepStrictEqual(g.calls, { create: 0, edit: 0, setPositions: 0 });
});

test('rôle du bot trop bas : message clair qui nomme les rôles, rien n’est modifié', async () => {
  const g = fakeGuild(['Recrue', 'Linkgeek Bot', 'Master', 'Admin']);
  await assert.rejects(syncRankRoles(g, RANKS, {}, quiet), (e) => e instanceof RankRoleError && /trop bas/.test(e.message) && /« Master »/.test(e.message) && /Linkgeek Bot/.test(e.message));
  assert.deepStrictEqual(g.calls, { create: 0, edit: 0, setPositions: 0 });
});

test('refus de Discord (50013) : expliqué en français', async () => {
  const g = fakeGuild(['Linkgeek Bot']);
  g.roles.create = async () => { throw Object.assign(new Error('Missing Permissions'), { code: 50013 }); };
  await assert.rejects(syncRankRoles(g, RANKS, {}, quiet), (e) => e instanceof RankRoleError && /Missing Permissions/.test(e.message) && /AU-DESSUS/.test(e.message));
});

test('Modérateur placé plus bas que le bot : remis au-dessus des rangs, et il y reste', async () => {
  const g = fakeGuild(['Joueur', '🛡️ Modérateur', ...[...ORDER].reverse(), 'Linkgeek Bot', 'Fondateur']);
  const ids = {};
  await syncRankRoles(g, RANKS, ids, quiet);
  assert.deepStrictEqual(g.top(), ['Fondateur', 'Linkgeek Bot', '🛡️ Modérateur', ...ORDER, 'Joueur', '@everyone']);
  const c = { ...g.calls };
  await syncRankRoles(g, RANKS, ids, quiet);
  assert.deepStrictEqual(g.calls, c);
});
