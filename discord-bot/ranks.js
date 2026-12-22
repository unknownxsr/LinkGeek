/**
 * Rôles de rang Linkgeek sur le serveur Discord (utilisé par bot.js, testé par test/ranks.test.js).
 *
 * - Un rôle par rang, avec un emoji devant le nom (« 👑 Master »…), « affiché séparément » (hoist).
 * - Les rôles sont retrouvés par leur id (etat.json), sinon par leur nom avec ou sans emoji,
 *   donc les anciens rôles « Or », « Bronze »… sont repris et renommés, pas recréés.
 * - Rangés du plus haut au plus bas SOUS le rôle du bot, et sous les rôles d'équipe (Modérateur) placés plus bas que lui. Les rôles au-dessus du rôle du bot
 *   (fondateur, admin, modos) ne sont jamais touchés.
 * - Seuls le nom et « affiché séparément » sont modifiés : la couleur et l'icône d'un rôle existant restent.
 */
const { PermissionFlagsBits } = require('discord.js');

const RANK_EMOJI = { master: '👑', emerald: '💚', diamond: '💎', platinum: '🔷', gold: '🥇', silver: '🥈', bronze: '🥉', rookie: '🌱' };
const RANK_COLORS = { rookie: 0x9aa4b2, bronze: 0xcd7f32, silver: 0xc8d2de, gold: 0xf2b92c, platinum: 0x9fd8ff, diamond: 0x5ad1ff, emerald: 0x3ddc84, master: 0xe63ef5 };
const REASON = 'Rang Linkgeek';

/** Le nom sans ce qu'il y a devant la première lettre ou le premier chiffre (« 🥇 Or » → « Or »). */
const bare = (name) => String(name || '').replace(/^[^\p{L}\p{N}]+/u, '').trim().toLowerCase();

/** Le nom du rôle sur Discord : l'emoji du rang + le nom de config/ranks (pas deux emojis si l'admin en a déjà mis un). */
function roleName(rank) {
  const name = String(rank.name || '').trim();
  const emoji = RANK_EMOJI[rank.key];
  if (!emoji || !/^[\p{L}\p{N}]/u.test(name)) return name;
  return `${emoji} ${name}`;
}

/** Un rôle d'équipe : il porte un droit de modération, ou il s'appelle « Modérateur », « Modos », « Staff », « Admin »… */
const STAFF_PERMS = [PermissionFlagsBits.KickMembers, PermissionFlagsBits.BanMembers, PermissionFlagsBits.ModerateMembers, PermissionFlagsBits.ManageMessages];
const isStaff = (role) => /^(mod[ée]|modos?\b|staff|admin)/.test(bare(role.name)) || !!(role.permissions && role.permissions.any && role.permissions.any(STAFF_PERMS));

class RankRoleError extends Error {}

const howToPermission = (guild) => `[${guild.name}] Le bot n'a pas la permission « Gérer les rôles ».\n`
  + '   → Discord : Paramètres du serveur → Rôles → le rôle du bot → Permissions → active « Gérer les rôles », puis Enregistrer.';
const howToPosition = (guild, top, list) => `[${guild.name}] Le rôle du bot « ${top.name} » est trop bas : il doit être AU-DESSUS des rôles de rang (${list}).\n`
  + `   → Discord : Paramètres du serveur → Rôles → fais glisser « ${top.name} » au-dessus de ces rôles (et en dessous de tes rôles fondateur, admin et modos), puis Enregistrer.`;

/** Une erreur 50013 de Discord (« Missing Permissions ») devient une explication en français. */
function explain(e, guild, top) {
  if (e instanceof RankRoleError) return e;
  if (e && (e.code === 50013 || /Missing Permissions/i.test(e.message || ''))) {
    return new RankRoleError(`[${guild.name}] Discord a refusé de modifier un rôle de rang (« Missing Permissions »).\n`
      + `   → Vérifie que le rôle du bot « ${top ? top.name : '?'} » a « Gérer les rôles » et qu'il est AU-DESSUS de tous les rôles de rang.`);
  }
  return e;
}

/**
 * Crée, renomme, affiche séparément et range les rôles de rang. Renvoie { [key]: Role }.
 * ids : { [key]: roleId } (gardé par bot.js dans etat.json), mis à jour ici.
 * defaults : la table de rangs par défaut, pour retrouver un rôle après un renommage dans config/ranks.
 */
async function syncRankRoles(guild, ranks, ids, { defaults = [], log = console.log } = {}) {
  const me = guild.members.me || await guild.members.fetchMe();
  if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) throw new RankRoleError(howToPermission(guild));
  await guild.roles.fetch();
  const top = me.roles.highest;
  if (!top || top.id === guild.id) throw new RankRoleError(howToPosition(guild, { name: 'aucun rôle' }, 'tous'));

  // 1. Retrouver les rôles existants (sans rien modifier)
  const found = {};
  const used = new Set();
  for (const r of ranks) {
    const want = roleName(r);
    const names = new Set([r.name, ...defaults.filter((d) => d.key === r.key).map((d) => d.name)].map(bare));
    let role = ids[r.key] && guild.roles.cache.get(ids[r.key]);
    if (!role) role = guild.roles.cache.find((x) => !used.has(x.id) && x.id !== guild.id && !x.managed && (x.name === want || names.has(bare(x.name))));
    if (role) { found[r.key] = role; used.add(role.id); }
  }
  const tooHigh = Object.values(found).filter((role) => role.comparePositionTo(top) >= 0);
  if (tooHigh.length) throw new RankRoleError(howToPosition(guild, top, tooHigh.map((x) => `« ${x.name} »`).join(', ')));

  try {
    // 2. Créer ceux qui manquent, renommer et « afficher séparément » les autres
    const roles = {};
    for (const r of ranks) {
      const want = roleName(r);
      let role = found[r.key];
      if (!role) {
        role = await guild.roles.create({ name: want, colors: { primaryColor: RANK_COLORS[r.key] || 0x99aab5 }, hoist: true, mentionable: false, reason: REASON });
        log(`🏷️ Rôle créé : ${want}`);
      } else if (role.name !== want || !role.hoist) {
        const changes = {};
        if (role.name !== want) changes.name = want;
        if (!role.hoist) changes.hoist = true;
        role = await role.edit({ ...changes, reason: REASON }); // ni la couleur ni l'icône
        log(`🏷️ Rôle mis à jour : ${want}${changes.hoist ? ' (affiché séparément)' : ''}`);
      }
      ids[r.key] = role.id;
      roles[r.key] = role;
    }

    // 3. Les ranger juste sous le rôle du bot : Master en haut, Recrue en bas
    await guild.roles.fetch();
    const sorted = [...guild.roles.cache.values()].filter((x) => x.id !== guild.id).sort((a, b) => b.comparePositionTo(a));
    const below = sorted.slice(sorted.findIndex((x) => x.id === top.id) + 1); // seulement les rôles sous celui du bot
    const rankIds = new Set(Object.values(roles).map((x) => x.id));
    const order = [...ranks].sort((a, b) => b.min - a.min).map((r) => guild.roles.cache.get(roles[r.key].id) || roles[r.key]);
    // l'équipe reste AU-DESSUS des rangs : sinon un modérateur ne peut rien faire contre un membre qui a un rang
    const others = below.filter((x) => !rankIds.has(x.id));
    const wanted = [...others.filter(isStaff), ...order, ...others.filter((x) => !isStaff(x))];
    if (wanted.some((x, i) => !below[i] || x.id !== below[i].id)) {
      const n = wanted.length; // les rôles sous le bot occupent les places 1 … n (0 = @everyone)
      // l'ordre complet des rôles sous le bot (jamais ceux au-dessus) : le résultat ne dépend pas des positions en double de Discord
      await guild.roles.setPositions(wanted.map((role, i) => ({ role: role.id, position: n - i })));
      log(`↕️ Rôles de rang rangés sous « ${top.name} » (${order.map((x) => x.name).join(' > ')})`);
    }
    return roles;
  } catch (e) {
    throw explain(e, guild, top);
  }
}

module.exports = { RANK_EMOJI, RANK_COLORS, roleName, bare, isStaff, syncRankRoles, RankRoleError };
