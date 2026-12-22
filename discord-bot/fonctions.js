/**
 * Fonctions de communauté du bot LinkGeek :
 *  - /equipe    : monte une équipe (boutons Je viens / Je pars / Fermer), prévient les joueurs du jeu
 *  - /idee      : propose une idée dans #suggestions, tout le monde vote
 *  - /bug       : signale un bug, ouvre un post dans le forum #entraide
 *  - /profil    : carte d'un joueur lié (rang, niveau, heures de la semaine)
 *  - /concours  : tirage au sort (équipe seulement)
 *  - Vocaux     : rejoindre « Créer mon vocal » crée ton salon, supprimé quand il est vide
 *  - Panneaux   : #classement et #statut mis à jour en direct, #bienvenue
 *  - Montées de rang annoncées dans #général
 *
 * makeFonctions(ctx) reçoit de bot.js : client, db, state, saveState, upsert, findChannel, COLOR, T, en, LGTime,
 * leaderboard, weekKey, rankTable, rankFor, latestRelease, RELEASES.
 */
const crypto = require('crypto');
const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, ModalBuilder, PermissionFlagsBits: P,
  TextInputBuilder, TextInputStyle, OverwriteType,
} = require('discord.js');
const { bare } = require('./serveur');
const { RANK_EMOJI, RANK_COLORS } = require('./ranks');

const EPHEMERAL = 64;
const TEAM_TTL = 3 * 3600 * 1000;
const TEAM_COOLDOWN = 10 * 60 * 1000;
const GAMES = [
  { value: 'fortnite', name: 'Fortnite', role: 'fortnite', emoji: '🏗️', color: 0x3ba4ff },
  { value: 'valorant', name: 'Valorant', role: 'valorant', emoji: '🎯', color: 0xff4655 },
  { value: 'rocket', name: 'Rocket League', role: 'rocket league', emoji: '🚗', color: 0xff8a1f },
  { value: 'autre', name: 'Autre jeu', role: null, emoji: '🎮', color: 0xe63ef5 },
];
const NOBODY = { parse: [] }; // un message du bot ne notifie personne, sauf quand c'est voulu

/* ---------- Règles pures (testées) ---------- */
/** Ajoute ou retire un joueur. Renvoie le nouvel état et ce qui s'est passé. */
function teamToggle(team, userId, action) {
  const players = [...team.players];
  const inside = players.includes(userId);
  if (action === 'join') {
    if (inside) return { team, result: 'already' };
    if (players.length >= team.size) return { team, result: 'full' };
    players.push(userId);
    return { team: { ...team, players }, result: players.length >= team.size ? 'complete' : 'joined' };
  }
  if (userId === team.owner) return { team, result: 'owner' };
  if (!inside) return { team, result: 'absent' };
  return { team: { ...team, players: players.filter((p) => p !== userId) }, result: 'left' };
}
/** Un vote par personne : revoter pareil annule, voter l'inverse remplace. */
function voteToggle(votes, userId, side) {
  const other = side === 'up' ? 'down' : 'up';
  const had = votes[side].includes(userId);
  return { [side]: had ? votes[side].filter((x) => x !== userId) : [...votes[side], userId], [other]: votes[other].filter((x) => x !== userId) };
}
/** Tirage au sort sans doublon, avec le générateur sûr de Node. */
function draw(entries, n) {
  const pool = [...new Set(entries)]; const out = [];
  while (pool.length && out.length < n) out.push(pool.splice(crypto.randomInt(pool.length), 1)[0]);
  return out;
}

const COMMANDS = (en) => [
  { name: 'equipe', description: 'Trouve des coéquipiers en 10 secondes', description_localizations: en('Find teammates in 10 seconds'), options: [
    { type: 3, name: 'jeu', description: 'À quel jeu ?', description_localizations: en('Which game?'), required: true, choices: GAMES.map(({ name, value }) => ({ name, value })) },
    { type: 4, name: 'joueurs', description: 'Taille de l\'équipe, toi compris', description_localizations: en('Team size, including you'), required: true, min_value: 2, max_value: 10 },
    { type: 3, name: 'message', description: 'Mode, rang, ambiance…', description_localizations: en('Mode, rank, mood…'), max_length: 150 },
  ] },
  { name: 'idee', description: 'Propose une idée pour Linkgeek, tout le monde vote', description_localizations: en('Suggest an idea for Linkgeek, everyone votes') },
  { name: 'bug', description: 'Signale un bug de Linkgeek', description_localizations: en('Report a Linkgeek bug') },
  { name: 'profil', description: 'Le rang et les heures d\'un joueur Linkgeek', description_localizations: en('A Linkgeek player\'s rank and hours'), options: [
    { type: 6, name: 'membre', description: 'Toi si tu laisses vide', description_localizations: en('Leave empty for yourself') },
  ] },
  { name: 'aide', description: 'Toutes les commandes du serveur', description_localizations: en('All the server commands') },
  { name: 'concours', description: 'Lance un tirage au sort (équipe)', default_member_permissions: String(P.ManageMessages), options: [
    { type: 3, name: 'lot', description: 'Ce qu\'on gagne', required: true, max_length: 150 },
    { type: 4, name: 'heures', description: 'Durée en heures', required: true, min_value: 1, max_value: 720 },
    { type: 4, name: 'gagnants', description: 'Nombre de gagnants (1 par défaut)', min_value: 1, max_value: 20 },
  ] },
];

function makeFonctions(ctx) {
  const { client, db, state, saveState, upsert, findChannel, COLOR, T, LGTime, leaderboard, weekKey, rankTable, rankFor, latestRelease, RELEASES } = ctx;
  for (const k of ['teams', 'votes', 'concours', 'vocaux', 'teamAt', 'rankSeen']) state[k] = state[k] || {};
  const row = (...b) => new ActionRowBuilder().addComponents(...b);
  const btn = (id, label, style, emoji) => { const b = new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style); if (emoji) b.setEmoji(emoji); return b; };
  const roleNamed = (guild, name) => guild.roles.cache.find((r) => bare(r.name) === name);
  const forum = (guild) => guild.channels.cache.find((c) => c.type === ChannelType.GuildForum && bare(c.name) === 'entraide');
  /** L'écusson du rang ajouté par /renover (:rang_or:), sinon l'emoji simple. */
  const ICON = { rookie: 'recrue', bronze: 'bronze', silver: 'argent', gold: 'or', platinum: 'platine', diamond: 'diamant', emerald: 'emeraude', master: 'master' };
  const icon = (guild, key) => { const e = guild.emojis?.cache.find((x) => x.name === `rang_${ICON[key]}` && x.id); return e ? `<:${e.name}:${e.id}>` : RANK_EMOJI[key] || ''; };
  const hours = (h) => `${String(Math.round(h * 10) / 10).replace('.', ',')} h`;

  /* ---------- /equipe ---------- */
  const teamView = (t, closed = false) => {
    const g = GAMES.find((x) => x.value === t.game) || GAMES[3];
    const full = t.players.length >= t.size;
    const slots = [...t.players.map((p, i) => `${i === 0 ? '👑' : '✅'} <@${p}>`), ...Array(Math.max(0, t.size - t.players.length)).fill('▫️ *place libre*')];
    const e = new EmbedBuilder().setColor(closed ? 0x55575d : full ? 0x3ddc84 : g.color)
      .setTitle(`${g.emoji} ${g.name} · ${closed ? 'équipe fermée' : full ? 'équipe complète !' : `${t.size - t.players.length} place${t.size - t.players.length > 1 ? 's' : ''} / spot${t.size - t.players.length > 1 ? 's' : ''}`}`)
      .setDescription(`${t.note ? `> ${t.note.replace(/\n/g, ' ')}\n\n` : ''}${slots.join('\n')}`)
      .setFooter({ text: closed ? 'Tape /equipe pour en monter une autre' : 'Se ferme toute seule au bout de 3 h' });
    return { embeds: [e], allowedMentions: NOBODY, components: closed ? [] : [row(
      btn('eq:join', 'Je viens / Join', ButtonStyle.Success, '🎮').setDisabled(full), btn('eq:leave', 'Je pars / Leave', ButtonStyle.Secondary), btn('eq:close', 'Fermer / Close', ButtonStyle.Danger),
    )] };
  };
  async function cmdEquipe(i) {
    const last = state.teamAt[i.user.id] || 0;
    if (Date.now() - last < TEAM_COOLDOWN) return i.reply({ flags: EPHEMERAL, content: T(i, `Tu as déjà lancé une recherche. Tu pourras recommencer <t:${Math.ceil((last + TEAM_COOLDOWN) / 1000)}:R>.`, `You already started a search. You can try again <t:${Math.ceil((last + TEAM_COOLDOWN) / 1000)}:R>.`) });
    await i.deferReply({ flags: EPHEMERAL });
    const ch = findChannel(i.guild, 'cherche-coéquipier');
    if (!ch) return i.editReply('❌ Salon cherche-coéquipier introuvable.');
    const team = { game: i.options.getString('jeu'), size: i.options.getInteger('joueurs'), note: i.options.getString('message') || '', owner: i.user.id, players: [i.user.id], channel: ch.id, at: Date.now() };
    // prévient seulement ceux qui ont choisi « Recherche de joueurs »
    const ping = roleNamed(i.guild, 'recherche de joueurs');
    const m = await ch.send({ ...teamView(team), content: ping ? `<@&${ping.id}>` : undefined, allowedMentions: ping ? { roles: [ping.id] } : NOBODY });
    state.teams[m.id] = team; state.teamAt[i.user.id] = Date.now(); saveState();
    return i.editReply(T(i, `✅ C'est parti : ${m.url}`, `✅ Here we go: ${m.url}`));
  }
  async function teamButton(i, action) {
    const t = state.teams[i.message.id];
    if (!t) return i.update({ components: [] });
    if (action === 'close') {
      if (i.user.id !== t.owner && !i.memberPermissions?.has(P.ManageMessages)) return i.reply({ flags: EPHEMERAL, content: T(i, 'Seul le créateur peut fermer l\'équipe.', 'Only the creator can close the team.') });
      delete state.teams[i.message.id]; saveState();
      return i.update({ content: '', ...teamView(t, true) });
    }
    const { team, result } = teamToggle(t, i.user.id, action);
    const no = { already: ['Tu es déjà dans l\'équipe.', 'You are already in the team.'], full: ['L\'équipe est complète.', 'The team is full.'], owner: ['C\'est ton équipe : utilise « Fermer ».', 'This is your team: use "Close".'], absent: ['Tu n\'es pas dans cette équipe.', 'You are not in this team.'] }[result];
    if (no) return i.reply({ flags: EPHEMERAL, content: T(i, ...no) });
    state.teams[i.message.id] = team; saveState();
    await i.update(teamView(team));
    if (result === 'complete') await i.followUp({ content: `✅ Équipe complète / Team complete: ${team.players.map((p) => `<@${p}>`).join(' ')}`, allowedMentions: { users: team.players } });
  }
  async function sweepTeams() {
    for (const [id, t] of Object.entries(state.teams)) {
      if (Date.now() - t.at < TEAM_TTL) continue;
      delete state.teams[id]; saveState();
      const ch = client.channels.cache.get(t.channel);
      const m = ch && await ch.messages.fetch(id).catch(() => null);
      if (m) await m.edit({ content: '', ...teamView(t, true) }).catch(() => {});
    }
    for (const [u, at] of Object.entries(state.teamAt)) if (Date.now() - at > TEAM_COOLDOWN) delete state.teamAt[u];
  }

  /* ---------- /idee et /bug ---------- */
  const field = (id, label, style, o = {}) => row(Object.assign(new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(o.required !== false).setMaxLength(o.max || 100)));
  const ideaModal = (i) => new ModalBuilder().setCustomId('idee').setTitle(T(i, 'Ton idée pour Linkgeek', 'Your idea for Linkgeek')).addComponents(
    field('titre', T(i, 'Ton idée en une phrase', 'Your idea in one sentence'), TextInputStyle.Short), field('detail', T(i, 'Explique un peu plus', 'Tell us more'), TextInputStyle.Paragraph, { required: false, max: 1500 }));
  const bugModal = (i) => new ModalBuilder().setCustomId('bug').setTitle(T(i, 'Signaler un bug', 'Report a bug')).addComponents(
    field('titre', T(i, 'Le problème en une phrase', 'The problem in one sentence'), TextInputStyle.Short, { max: 90 }), field('detail', T(i, 'Que faisais-tu ? Que s\'est-il passé ?', 'What were you doing? What happened?'), TextInputStyle.Paragraph, { max: 1500 }),
    field('version', T(i, 'Version de Linkgeek (si tu la connais)', 'Linkgeek version (if you know it)'), TextInputStyle.Short, { required: false, max: 20 }));
  const voteRow = (v) => row(btn('vote:up', String(v.up.length), ButtonStyle.Success, '👍'), btn('vote:down', String(v.down.length), ButtonStyle.Secondary, '👎'));
  async function modal(i) {
    await i.deferReply({ flags: EPHEMERAL });
    const get = (id) => { try { return i.fields.getTextInputValue(id).trim(); } catch { return ''; } };
    if (i.customId === 'idee') {
      const ch = findChannel(i.guild, 'suggestions');
      if (!ch) return i.editReply('❌ Salon suggestions introuvable.');
      const v = { up: [], down: [] };
      const e = new EmbedBuilder().setColor(COLOR).setTitle(`💡 ${get('titre')}`).setAuthor({ name: i.member?.displayName || i.user.username, iconURL: i.user.displayAvatarURL() });
      if (get('detail')) e.setDescription(get('detail'));
      const m = await ch.send({ embeds: [e], components: [voteRow(v)], allowedMentions: NOBODY });
      state.votes[m.id] = v; saveState();
      return i.editReply(T(i, `✅ Merci ! Ton idée est en ligne : ${m.url}`, `✅ Thanks! Your idea is live: ${m.url}`));
    }
    const f = forum(i.guild);
    if (!f) return i.editReply('❌ Forum entraide introuvable.');
    const tags = f.availableTags.filter((t) => t.name === 'Bug' || (t.name === 'English' && !String(i.locale).startsWith('fr'))).map((t) => t.id);
    const e = new EmbedBuilder().setColor(0xffb020).setDescription(get('detail')).addFields({ name: 'Version', value: get('version') || '?', inline: true }, { name: 'Par / By', value: `<@${i.user.id}>`, inline: true });
    const th = await f.threads.create({ name: `🐛 ${get('titre')}`.slice(0, 100), appliedTags: tags, message: { embeds: [e], allowedMentions: NOBODY } });
    await th.members.add(i.user.id).catch(() => {});
    return i.editReply(T(i, `✅ Bug signalé, merci ! Tu peux ajouter une capture ici : ${th.url}`, `✅ Bug reported, thanks! You can add a screenshot here: ${th.url}`));
  }
  async function voteButton(i, side) {
    const v = voteToggle(state.votes[i.message.id] || { up: [], down: [] }, i.user.id, side);
    state.votes[i.message.id] = v; saveState();
    return i.update({ components: [voteRow(v)] });
  }

  /* ---------- /profil et /aide ---------- */
  async function cmdProfil(i) {
    const user = i.options.getUser('membre') || i.user;
    await i.deferReply();
    const uid = Object.entries(state.linked || {}).find(([, id]) => id === user.id)?.[0];
    if (!uid) {
      const ch = findChannel(i.guild, 'lier-son-compte');
      const where = ch ? `<#${ch.id}>` : '#lier-son-compte';
      return i.editReply({ allowedMentions: NOBODY, content: user.id === i.user.id ? T(i, `Ton compte Linkgeek n'est pas encore lié. Ça prend 10 secondes : ${where}`, `Your Linkgeek account is not linked yet. It takes 10 seconds: ${where}`) : T(i, `<@${user.id}> n'a pas encore lié son compte Linkgeek.`, `<@${user.id}> has not linked their Linkgeek account yet.`) });
    }
    const w = weekKey();
    const [lv, wk, ranks] = await Promise.all([db.ref(`users/${uid}/level`).get(), db.ref(`weekly/${w}/${uid}`).get(), rankTable()]);
    const level = Number(lv.val()) || 1; const rank = rankFor(level, ranks); const next = ranks.find((r) => r.min > level);
    const v = wk.val(); const h = v && v.hours > 0 && LGTime.entryOk(v, w) ? v.hours : 0;
    const from = rank.min; const pct = next ? Math.max(0, Math.min(1, (level - from) / (next.min - from))) : 1;
    const bar = '▰'.repeat(Math.round(pct * 10)) + '▱'.repeat(10 - Math.round(pct * 10));
    const e = new EmbedBuilder().setColor(RANK_COLORS[rank.key] || COLOR).setAuthor({ name: user.displayName || user.username, iconURL: user.displayAvatarURL() })
      .setTitle(`${icon(i.guild, rank.key)} ${rank.name}`.trim())
      .setDescription(`${bar}\n${next ? T(i, `Prochain rang : **${next.name}** au niveau ${next.min}`, `Next rank: **${next.name}** at level ${next.min}`) : T(i, 'Rang maximum atteint 👑', 'Highest rank reached 👑')}`)
      .addFields({ name: T(i, 'Niveau', 'Level'), value: String(level), inline: true }, { name: T(i, 'Cette semaine', 'This week'), value: hours(h), inline: true });
    return i.editReply({ embeds: [e] });
  }
  const cmdAide = (i) => i.reply({ flags: EPHEMERAL, embeds: [new EmbedBuilder().setColor(COLOR).setTitle(T(i, 'Les commandes du serveur', 'Server commands')).setDescription(T(i,
    '🎮 `/equipe` trouve des coéquipiers\n👤 `/profil` ton rang et tes heures\n🏆 `/classement` le top de la semaine\n💡 `/idee` propose une idée, tout le monde vote\n🐛 `/bug` signale un problème\n🔗 `/lier` ton rang devient un rôle\n⬇️ `/telecharger` la dernière version\n📊 `/stats` le nombre de joueurs\n\n➕ Rejoins **Créer mon vocal** pour avoir ton propre salon.',
    '🎮 `/equipe` find teammates\n👤 `/profil` your rank and hours\n🏆 `/classement` weekly top 10\n💡 `/idee` suggest an idea, everyone votes\n🐛 `/bug` report a problem\n🔗 `/lier` your rank becomes a role\n⬇️ `/telecharger` latest version\n📊 `/stats` number of players\n\n➕ Join **Créer mon vocal** to get your own voice channel.'))] });

  /* ---------- /concours ---------- */
  const giveView = (g, winners) => ({ allowedMentions: NOBODY, embeds: [new EmbedBuilder().setColor(winners ? 0x55575d : COLOR).setTitle(`🎁 ${g.prize}`)
    .setDescription(winners ? (winners.length ? `Gagné par / Won by ${winners.map((w) => `<@${w}>`).join(', ')}` : 'Personne n\'a participé. / Nobody entered.') : `Clique pour participer. / Click to enter.\nTirage / Draw: <t:${Math.floor(g.end / 1000)}:R>`)
    .setFooter({ text: `${g.entries.length} participant${g.entries.length > 1 ? 's' : ''} · ${g.winners} gagnant${g.winners > 1 ? 's' : ''}` })],
  components: winners ? [] : [row(btn('give', 'Participer / Enter', ButtonStyle.Primary, '🎉'))] });
  async function cmdConcours(i) {
    if (!i.memberPermissions?.has(P.ManageMessages)) return i.reply({ flags: EPHEMERAL, content: 'Réservé à l\'équipe.' });
    await i.deferReply({ flags: EPHEMERAL });
    const g = { prize: i.options.getString('lot'), end: Date.now() + i.options.getInteger('heures') * 3600000, winners: i.options.getInteger('gagnants') || 1, entries: [], channel: i.channelId };
    const m = await i.channel.send(giveView(g));
    state.concours[m.id] = g; saveState();
    return i.editReply('✅ Concours lancé.');
  }
  async function giveButton(i) {
    const g = state.concours[i.message.id];
    if (!g || Date.now() >= g.end) return i.reply({ flags: EPHEMERAL, content: T(i, 'Ce concours est terminé.', 'This giveaway is over.') });
    if (g.entries.includes(i.user.id)) return i.reply({ flags: EPHEMERAL, content: T(i, 'Tu participes déjà, bonne chance !', 'You already entered, good luck!') });
    g.entries.push(i.user.id); saveState();
    return i.update(giveView(g));
  }
  async function sweepGiveaways() {
    for (const [id, g] of Object.entries(state.concours)) {
      if (Date.now() < g.end) continue;
      const ch = client.channels.cache.get(g.channel);
      const m = ch && await ch.messages.fetch(id).catch(() => null);
      delete state.concours[id]; saveState(); // avant l'annonce : jamais deux tirages
      if (!m) continue;
      const win = draw(g.entries, g.winners);
      await m.edit(giveView(g, win)).catch(() => {});
      if (win.length) await m.reply({ content: `🎉 ${win.map((w) => `<@${w}>`).join(' ')} : **${g.prize}** !`, allowedMentions: { users: win } }).catch(() => {});
    }
  }

  /* ---------- Vocaux temporaires ---------- */
  async function voice(before, after) {
    try {
      const left = before.channel;
      if (left && left.id !== after.channelId && state.vocaux[left.id] && left.members.size === 0) {
        delete state.vocaux[left.id]; saveState();
        await left.delete('Vocal temporaire vide').catch(() => {});
      }
      const hub = after.channel;
      if (!hub || hub.id === before.channelId || bare(hub.name) !== 'créer mon vocal') return;
      const m = after.member;
      const ch = await after.guild.channels.create({
        name: `🎧 ${m.displayName}`.slice(0, 100), type: ChannelType.GuildVoice, parent: hub.parentId, reason: 'Vocal temporaire',
        permissionOverwrites: [{ id: m.id, type: OverwriteType.Member, allow: [P.ViewChannel, P.Connect, P.ManageChannels] }, { id: client.user.id, type: OverwriteType.Member, allow: [P.ViewChannel, P.Connect, P.ManageChannels, P.MoveMembers] }],
      });
      state.vocaux[ch.id] = m.id; saveState();
      await m.voice.setChannel(ch).catch(async () => { delete state.vocaux[ch.id]; saveState(); await ch.delete().catch(() => {}); }); // parti entre-temps
    } catch (e) { console.error('Vocal temporaire :', e.message); }
  }
  /** Au démarrage : les vocaux temporaires restés vides pendant que le bot était éteint. */
  async function cleanVoice() {
    for (const id of Object.keys(state.vocaux)) {
      const ch = client.channels.cache.get(id);
      if (ch && ch.members.size) continue;
      delete state.vocaux[id]; saveState();
      if (ch) await ch.delete('Vocal temporaire vide').catch(() => {});
    }
  }

  /* ---------- Panneaux en direct ---------- */
  const linkBtn = (ch, label, emoji) => new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(ch.url).setLabel(label).setEmoji(emoji);
  function welcomeView(guild) {
    const c = (n) => { const x = findChannel(guild, n); return x ? `<#${x.id}>` : `#${n}`; };
    const f = forum(guild); const help = f ? `<#${f.id}>` : '#entraide';
    const embeds = [
      new EmbedBuilder().setColor(COLOR).setTitle('Bienvenue sur LinkGeek').setDescription(
        'Linkgeek réunit tous tes jeux PC dans un seul launcher gratuit. Ici, tu trouves des coéquipiers, tu compares ton temps de jeu et tu donnes ton avis sur la suite.\n\n'
        + `**Pour bien démarrer**\n⬇️ Installe Linkgeek : ${c('télécharger')}\n🔗 Lie ton compte, ton rang devient un rôle : ${c('lier-son-compte')}\n🔎 Tape \`/equipe\` pour trouver des joueurs : ${c('cherche-coéquipier')}\n🙋 Passe dire bonjour : ${c('général')}\n\n`
        + `Une question ou un bug ? ${help}`),
      new EmbedBuilder().setColor(COLOR).setTitle('🇬🇧 Welcome to LinkGeek').setDescription(
        'Linkgeek brings all your PC games together in one free launcher. Here you can find teammates, compare your playtime and help shape what comes next.\n\n'
        + `**Get started**\n⬇️ Install Linkgeek: ${c('télécharger')}\n🔗 Link your account, your rank becomes a role: ${c('lier-son-compte')}\n🔎 Type \`/equipe\` to find players: ${c('cherche-coéquipier')}\n💬 Say hi: ${c('english-chat')} (pick English in **Channels & Roles**)\n\n`
        + `A question or a bug? ${help}`),
    ];
    const b = [['télécharger', 'Télécharger / Download', '⬇️'], ['lier-son-compte', 'Lier mon compte / Link', '🔗'], ['règles', 'Règles / Rules', '📜']].map(([n, l, e]) => { const x = findChannel(guild, n); return x && linkBtn(x, l, e); }).filter(Boolean);
    return { embeds, components: b.length ? [row(...b)] : [], allowedMentions: NOBODY };
  }
  /** Les membres liés, du rang le plus haut au plus bas. */
  function ranksText(guild, ranks) {
    const seen = Object.values(state.rankSeen).filter((x) => x && x.here);
    if (!seen.length) return 'Lie ton compte pour apparaître ici. / Link your account to appear here.';
    return [...ranks].sort((a, b) => b.min - a.min).map((r) => {
      const who = seen.filter((x) => x.key === r.key).sort((a, b) => b.level - a.level);
      return who.length ? `${icon(guild, r.key)} **${r.name}**\n${who.slice(0, 15).map((x) => `<@${x.id}> · niv. ${x.level}`).join('\n')}${who.length > 15 ? `\n+ ${who.length - 15}` : ''}` : null;
    }).filter(Boolean).join('\n\n').slice(0, 4000);
  }
  async function boardView(guild) {
    const w = weekKey(); const rows = await leaderboard(w); const ranks = await rankTable();
    const medals = ['🥇', '🥈', '🥉'];
    return { allowedMentions: NOBODY, embeds: [
      new EmbedBuilder().setColor(COLOR).setTitle('🏆 Top de la semaine / Weekly top').setDescription(rows.length ? rows.map((r, i) => `${medals[i] || `**${i + 1}.**`} ${r.name} · **${hours(r.hours)}** · niv. ${r.level}`).join('\n') : 'La première place est libre : lance un jeu avec Linkgeek.\nFirst place is up for grabs: start a game with Linkgeek.'),
      new EmbedBuilder().setColor(RANK_COLORS.master).setTitle('👑 Les membres par rang / Members by rank').setDescription(ranksText(guild, ranks)).setFooter({ text: 'Le top repart à zéro chaque lundi, les rangs restent · mis à jour' }).setTimestamp(new Date()),
    ] };
  }
  async function statusView() {
    const timed = async (fn) => { const t = Date.now(); try { const v = await Promise.race([fn(), new Promise((_, no) => { setTimeout(() => no(new Error('délai dépassé')), 8000).unref(); })]); return { ok: true, ms: Date.now() - t, v }; } catch { return { ok: false }; } };
    const [base, rel] = await Promise.all([timed(async () => (await db.ref('meta/memberCount').get()).val()), timed(latestRelease)]);
    const line = (r, name) => `${r.ok ? '🟢' : '🔴'} **${name}** · ${r.ok ? `en ligne / online (${r.ms} ms)` : 'indisponible / down'}`;
    const all = base.ok && rel.ok;
    const e = new EmbedBuilder().setColor(all ? 0x3ddc84 : 0xff4d4d).setTitle(all ? '🟢 Tout fonctionne / All systems go' : '🔴 Un service a un souci / Something is down')
      .setDescription(`${line(base, 'Comptes, amis et classement')}\n${line(rel, 'Téléchargement et mises à jour')}\n🟢 **Bot Discord** · en ligne / online\n\nDernière vérification / Last check: <t:${Math.floor(Date.now() / 1000)}:R>`);
    if (rel.ok) e.addFields({ name: 'Version', value: `[${rel.v.tag_name}](${RELEASES})`, inline: true });
    if (base.ok && base.v) e.addFields({ name: 'Joueurs / Players', value: String(base.v), inline: true });
    return { embeds: [e] };
  }
  async function panels() {
    const jobs = [['bienvenue', 'welcome', (g) => welcomeView(g)], ['classement', 'board', boardView], ['statut', 'status', statusView]];
    for (const guild of client.guilds.cache.values()) for (const [name, key, view] of jobs) {
      const ch = findChannel(guild, name);
      if (ch) await (async () => upsert(guild, key, ch, await view(guild)))().catch((e) => console.error(`Panneau ${name} :`, e.message));
    }
  }

  /* ---------- Montées de rang ---------- */
  /** Appelé par bot.js pour chaque compte lié : garde le rang pour #classement, annonce une montée. */
  async function onRank(guild, uid, id, { level, rank, absent }) {
    const old = state.rankSeen[uid];
    state.rankSeen[uid] = { id, key: rank.key, min: rank.min, level, here: !absent };
    if (absent || !old || !(rank.min > old.min)) return; // premier passage ou pas de montée
    const ch = findChannel(guild, 'général');
    if (ch) await ch.send({ embeds: [new EmbedBuilder().setColor(RANK_COLORS[rank.key] || COLOR).setDescription(`${icon(guild, rank.key)} <@${id}> passe **${rank.name}** (niveau ${level}). Bravo !`)], allowedMentions: NOBODY }).catch(() => {});
  }
  function keepRanks(uids) { for (const u of Object.keys(state.rankSeen)) if (!uids.has(u)) delete state.rankSeen[u]; }

  /* ---------- Aiguillage ---------- */
  /** true si l'interaction a été prise en charge ici. */
  async function handle(i) {
    if (i.isChatInputCommand()) {
      const c = { equipe: cmdEquipe, profil: cmdProfil, aide: cmdAide, concours: cmdConcours, idee: (x) => x.showModal(ideaModal(x)), bug: (x) => x.showModal(bugModal(x)) }[i.commandName];
      if (!c) return false;
      await c(i); return true;
    }
    if (i.isModalSubmit() && (i.customId === 'idee' || i.customId === 'bug')) { await modal(i); return true; }
    if (i.isButton()) {
      const [k, a] = i.customId.split(':');
      if (k === 'eq') { await teamButton(i, a); return true; }
      if (k === 'vote') { await voteButton(i, a); return true; }
      if (k === 'give') { await giveButton(i); return true; }
    }
    return false;
  }
  function start() {
    client.on('voiceStateUpdate', voice);
    const run = (fn, name) => fn().catch((e) => console.error(`${name} :`, e.message));
    run(cleanVoice, 'Vocaux'); run(panels, 'Panneaux');
    setInterval(() => run(panels, 'Panneaux'), 5 * 60 * 1000);
    setInterval(() => { run(sweepTeams, 'Équipes'); run(sweepGiveaways, 'Concours'); }, 60 * 1000);
  }
  return { handle, start, panels, onRank, keepRanks, voice, sweepTeams, sweepGiveaways, welcomeView };
}

module.exports = { makeFonctions, COMMANDS, teamToggle, voteToggle, draw };
