/**
 * Organisation du serveur LinkGeek, appliquée par la commande /renover (réservée aux administrateurs).
 *
 * - Peut être relancée sans risque : ce qui est déjà bon n'est pas touché, rien n'est créé en double.
 * - Rien n'est supprimé : les salons remplacés vont dans la catégorie « ARCHIVES » (visible par l'équipe seulement).
 * - Avant la première modification, l'état du serveur est enregistré dans sauvegarde-serveur.json.
 * - bot.js relit ce fichier à chaque /renover : pas besoin de relancer le bot après une modification ici.
 */
const fs = require('fs');
const path = require('path');
const {
  ChannelType, PermissionFlagsBits: P, OverwriteType, SystemChannelFlagsBitField,
  AutoModerationRuleEventType: Ev, AutoModerationRuleTriggerType: Tr, AutoModerationActionType: Ac, AutoModerationRuleKeywordPresetType: Preset,
  GuildOnboardingMode, GuildOnboardingPromptType,
} = require('discord.js');

const REASON = 'Rénovation du serveur (/renover)';

/* ---------- Le plan ---------- */
const ROLES = [
  { key: 'fortnite', name: '🏗️ Fortnite', color: 0x3ba4ff },
  { key: 'valorant', name: '🎯 Valorant', color: 0xff4655 },
  { key: 'rocket', name: '🚗 Rocket League', color: 0xff8a1f },
  { key: 'notifMaj', name: '🔔 Nouveautés', color: 0 },
  { key: 'notifEvent', name: '🎉 Événements', color: 0 },
  { key: 'notifEquipe', name: '📣 Recherche de joueurs', color: 0 },
];

const CATEGORIES = [
  { key: 'bienvenue', find: 'bienvenue', name: '📌 BIENVENUE' },
  { key: 'communaute', find: 'communauté', name: '💬 COMMUNAUTÉ' },
  { key: 'jouer', find: 'jouer ensemble', name: '🎮 JOUER ENSEMBLE' },
  { key: 'support', find: 'support', name: '🛠️ SUPPORT' },
  { key: 'vocal', find: 'vocal', name: '🔊 VOCAL' },
  { key: 'archives', find: 'archives', name: '🗄️ ARCHIVES', staffOnly: true },
];

const T_ = ChannelType;
/** find : le nom sans l'emoji. was : ancien nom à reprendre. lock : lecture seule (le bot écrit). */
const CHANNELS = [
  { find: 'bienvenue', name: '👋・bienvenue', cat: 'bienvenue', type: T_.GuildText, lock: true, topic: 'Commence ici : ce qu\'est LinkGeek et où aller. / Start here.' },
  { find: 'règles', name: '📜・règles', cat: 'bienvenue', type: T_.GuildText, lock: true },
  { find: 'guide', name: '📖・guide', cat: 'bienvenue', type: T_.GuildText, lock: true },
  { find: 'annonces', name: '📢・annonces', cat: 'bienvenue', type: T_.GuildAnnouncement, lock: true, topic: 'Les grandes nouvelles de LinkGeek. Clique sur « Suivre » pour les recevoir sur ton serveur.' },
  { find: 'mises-à-jour', name: '🆕・mises-à-jour', cat: 'bienvenue', type: T_.GuildAnnouncement, lock: true, topic: 'Chaque nouvelle version du launcher, annoncée automatiquement.' },
  { find: 'télécharger', name: '⬇️・télécharger', cat: 'bienvenue', type: T_.GuildText, lock: true },
  { find: 'statut', name: '🟢・statut', cat: 'bienvenue', type: T_.GuildText, lock: true, topic: 'État des services Linkgeek, vérifié toutes les 5 minutes. / Live service status.' },

  { find: 'général', name: '🙋・général', cat: 'communaute', type: T_.GuildText, topic: 'Parle de tout : tes jeux, ta journée, LinkGeek. Tape / pour voir les commandes.' },
  { find: 'classement', name: '🏆・classement', cat: 'communaute', type: T_.GuildText, lock: true, topic: 'Le top de la semaine et les membres par rang, mis à jour en direct.' },
  { find: 'lier-son-compte', name: '🔗・lier-son-compte', cat: 'communaute', type: T_.GuildText },
  { find: 'captures-et-cartes', was: 'captures', name: '📸・captures-et-cartes', cat: 'communaute', type: T_.GuildText, topic: 'Tes plus belles captures, tes clips et tes meilleures cartes à collectionner.' },

  { find: 'cherche-coéquipier', name: '🔎・cherche-coéquipier', cat: 'jouer', type: T_.GuildText, topic: 'Tape /equipe pour monter une équipe en 10 secondes. Tu peux aussi partager ton code ami Linkgeek ici.' },
  { find: 'duels', name: '⚔️・duels', cat: 'jouer', type: T_.GuildText, topic: 'Lance un défi à quelqu\'un. Les résultats de la semaine tombent ici le lundi.' },
  { find: 'fortnite', name: '🏗️・fortnite', cat: 'jouer', type: T_.GuildText, optional: true, topic: 'Tout sur Fortnite : skins, stats, équipes, nouveautés.' },
  { find: 'valorant', name: '🎯・valorant', cat: 'jouer', type: T_.GuildText, optional: true, topic: 'Tout sur Valorant : agents, viseurs, rangs, équipes.' },
  { find: 'rocket-league', name: '🚗・rocket-league', cat: 'jouer', type: T_.GuildText, optional: true, topic: 'Tout sur Rocket League : clips, rangs, équipes.' },

  {
    find: 'entraide', name: '🛟・entraide', cat: 'support', type: T_.GuildForum,
    topic: '**Une question ou un bug ?** Ouvre un post avec un titre clair et choisis une étiquette.\n\n'
      + 'Pour un bug, indique : ce que tu faisais, ce qui s\'est passé, ta version de Linkgeek et une capture si possible. Plus simple : tape `/bug` n\'importe où.\n\n'
      + '🇬🇧 English is welcome here: pick the **English** tag.',
    tags: [{ name: 'Question', emoji: '❓' }, { name: 'Bug', emoji: '🐛' }, { name: 'English', emoji: '🇬🇧' }, { name: 'Résolu', emoji: '✅', moderated: true }],
  },
  { find: 'suggestions', name: '💡・suggestions', cat: 'support', type: T_.GuildText, topic: 'Tape /idee pour proposer une amélioration : tout le monde peut voter.' },

  { find: 'créer mon vocal', name: '➕ Créer mon vocal', cat: 'vocal', type: T_.GuildVoice },
  { find: 'pause (afk)', name: '💤 Pause (AFK)', cat: 'vocal', type: T_.GuildVoice, mute: true },
];
/** Salons vides remplacés par un autre : rangés dans ARCHIVES, jamais supprimés. */
const ARCHIVE = ['codes-amis', 'cartes-à-collectionner', 'aide', 'bugs', 'english-help'];

const DESCRIPTION = 'La communauté officielle de Linkgeek, le launcher gratuit qui réunit tous tes jeux PC : équipes, duels, classement, cartes et entraide. 🇬🇧 The home of Linkgeek, the free launcher for all your PC games.';

const NEEDED = [
  [P.ManageGuild, 'Gérer le serveur'], [P.ManageChannels, 'Gérer les salons'], [P.ManageRoles, 'Gérer les rôles'],
  [P.CreateGuildExpressions, 'Créer des expressions'], [P.ManageMessages, 'Gérer les messages'], [P.MoveMembers, 'Déplacer des membres'],
  [P.ModerateMembers, 'Exclure temporairement des membres'], [P.MentionEveryone, 'Mentionner @everyone, @here et tous les rôles'],
];

/* ---------- Outils ---------- */
/** « 📸・captures » → « captures », « 💬 COMMUNAUTÉ » → « communauté ». */
const bare = (name) => String(name || '').replace(/^[^\p{L}\p{N}]+/u, '').trim().toLowerCase();
const isMod = (r) => bare(r.name) === 'modérateur';

async function backup(guild, file) {
  if (fs.existsSync(file)) return false;
  const onboarding = await guild.fetchOnboarding().catch(() => null);
  const data = {
    at: new Date().toISOString(), name: guild.name, description: guild.description,
    systemChannelId: guild.systemChannelId, systemChannelFlags: Number(guild.systemChannelFlags?.bitfield ?? 0), afkChannelId: guild.afkChannelId,
    roles: [...guild.roles.cache.values()].map((r) => ({ id: r.id, name: r.name, position: r.position, permissions: String(r.permissions?.bitfield ?? '') })),
    channels: [...guild.channels.cache.values()].filter((c) => !c.isThread?.()).map((c) => ({
      id: c.id, name: c.name, type: c.type, parentId: c.parentId, position: c.rawPosition, topic: c.topic || null,
      overwrites: [...(c.permissionOverwrites?.cache.values() || [])].map((o) => ({ id: o.id, type: o.type, allow: String(o.allow.bitfield), deny: String(o.deny.bitfield) })),
    })),
    onboarding: onboarding && {
      enabled: onboarding.enabled, mode: onboarding.mode, defaultChannels: [...onboarding.defaultChannels.keys()],
      prompts: [...onboarding.prompts.values()].map((p) => ({ title: p.title, singleSelect: p.singleSelect, required: p.required, options: [...p.options.values()].map((o) => ({ title: o.title, description: o.description, roles: [...o.roles.keys()], channels: [...o.channels.keys()] })) })),
    },
  };
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
  return true;
}

/* ---------- Application ---------- */
/** dry = true : ne modifie rien, renvoie seulement la liste de ce qui changerait. */
async function renover(guild, { dry = false, dir = __dirname, log = console.log } = {}) {
  const done = []; const errors = [];
  const say = (s) => { done.push(s); log((dry ? '🔍 ' : '🔧 ') + s); };
  /** Une étape ratée est notée, les autres continuent. */
  const step = async (label, fn) => {
    try { if (!dry) await fn(); say(label); return true; } catch (e) { errors.push(`${label} : ${e.message}`); log(`❌ ${label} : ${e.message}`); return false; }
  };

  const me = guild.members.me || await guild.members.fetchMe();
  const missing = NEEDED.filter(([bit]) => !me.permissions.has(bit)).map(([, n]) => n);
  if (missing.length) return { done, errors: [`Il manque au rôle du bot : ${missing.join(', ')}. Paramètres du serveur → Rôles → LinkGeek → Permissions.`], missing };

  await guild.roles.fetch(); await guild.channels.fetch();
  if (!dry && await backup(guild, path.join(dir, 'sauvegarde-serveur.json'))) say('Sauvegarde de l\'ancien serveur enregistrée');

  const everyone = guild.roles.everyone;
  const modRole = guild.roles.cache.find(isMod);
  const staff = [...guild.roles.cache.values()].filter((r) => isMod(r) || bare(r.name) === 'fondateur');

  /* Rôles */
  const roles = {};
  for (const r of ROLES) {
    roles[r.key] = guild.roles.cache.find((x) => bare(x.name) === bare(r.name));
    if (roles[r.key]) continue;
    await step(`Rôle ${r.name}`, async () => {
      roles[r.key] = await guild.roles.create({ name: r.name, colors: { primaryColor: r.color }, permissions: [], hoist: false, mentionable: false, reason: REASON });
    });
  }

  /* Catégories */
  const cats = {};
  for (const c of CATEGORIES) {
    cats[c.key] = guild.channels.cache.find((x) => x.type === T_.GuildCategory && bare(x.name) === c.find);
    if (cats[c.key]) continue;
    await step(`Catégorie ${c.name}`, async () => {
      const permissionOverwrites = c.staffOnly ? [
        { id: me.id, type: OverwriteType.Member, allow: [P.ViewChannel, P.SendMessages, P.ManageChannels] },
        { id: everyone.id, type: OverwriteType.Role, deny: [P.ViewChannel] },
        ...staff.map((r) => ({ id: r.id, type: OverwriteType.Role, allow: [P.ViewChannel] })),
      ] : [];
      cats[c.key] = await guild.channels.create({ name: c.name, type: T_.GuildCategory, permissionOverwrites, reason: REASON });
    });
  }

  /* Salons */
  const chans = {};
  // même genre de salon seulement : le vocal « Général » n'est pas le salon texte « 🙋・général »
  const family = (t) => (t === T_.GuildVoice ? 'vocal' : t === T_.GuildForum ? 'forum' : t === T_.GuildText || t === T_.GuildAnnouncement ? 'texte' : null);
  const lookup = (name, type = T_.GuildText) => guild.channels.cache.find((x) => family(x.type) === family(type) && bare(x.name) === name);
  for (const c of CHANNELS) {
    let ch = lookup(c.find, c.type) || (c.was && lookup(c.was, c.type));
    const parent = cats[c.cat];
    if (!ch) {
      const ok = await step(`Salon ${c.name}`, async () => {
        const permissionOverwrites = [];
        if (c.lock || c.mute) {
          permissionOverwrites.push({ id: me.id, type: OverwriteType.Member, allow: [P.ViewChannel, P.SendMessages, P.EmbedLinks] });
          permissionOverwrites.push({ id: everyone.id, type: OverwriteType.Role, deny: c.mute ? [P.Speak] : [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads] });
        }
        ch = await guild.channels.create({
          name: c.name, type: c.type, parent: parent?.id, topic: c.topic, permissionOverwrites, reason: REASON,
          ...(c.tags ? { availableTags: c.tags.map((t) => ({ name: t.name, moderated: !!t.moderated, emoji: { id: null, name: t.emoji } })) } : {}),
        });
      });
      if (ok) chans[c.find] = ch;
      continue;
    }
    chans[c.find] = ch;
    const edit = {};
    if (ch.name !== c.name) edit.name = c.name;
    if (c.topic && ch.topic !== c.topic) edit.topic = c.topic;
    if (parent && ch.parentId !== parent.id) { edit.parent = parent.id; edit.lockPermissions = false; }
    if (Object.keys(edit).length) await step(`${c.name} : ${[edit.name && 'renommé', edit.topic && 'description ajoutée', edit.parent && 'déplacé'].filter(Boolean).join(', ')}`, () => ch.edit({ ...edit, reason: REASON }));
    if (c.type === T_.GuildAnnouncement && ch.type === T_.GuildText) await step(`${c.name} : devient un salon d'annonces que les autres serveurs peuvent suivre`, async () => { chans[c.find] = await ch.setType(T_.GuildAnnouncement, REASON); });
    if (c.lock) {
      const o = ch.permissionOverwrites.cache.get(everyone.id);
      if (!o || !o.deny.has(P.SendMessages)) {
        await step(`${c.name} : lecture seule`, async () => {
          await ch.permissionOverwrites.edit(me.id, { ViewChannel: true, SendMessages: true, EmbedLinks: true }, { reason: REASON }); // le bot d'abord, sinon il se bloque lui-même
          await ch.permissionOverwrites.edit(everyone.id, { SendMessages: false }, { reason: REASON });
        });
      }
    }
  }

  /* Archives */
  for (const name of ARCHIVE) {
    const ch = lookup(name);
    if (!ch || (cats.archives && ch.parentId === cats.archives.id)) continue;
    await step(`#${ch.name} rangé dans les archives`, async () => {
      if (!cats.archives) throw new Error('catégorie ARCHIVES absente');
      await ch.setParent(cats.archives.id, { lockPermissions: true, reason: REASON });
    });
  }

  /* Réglages du serveur */
  const general = chans['général']; const afk = chans['pause (afk)'];
  const F = SystemChannelFlagsBitField.Flags;
  const g = {};
  if (guild.description !== DESCRIPTION) g.description = DESCRIPTION;
  if (general && guild.systemChannelId !== general.id) { g.systemChannel = general.id; g.systemChannelFlags = [F.SuppressGuildReminderNotifications]; }
  if (dry ? !guild.afkChannelId : afk && guild.afkChannelId !== afk.id) { g.afkChannel = afk?.id; g.afkTimeout = 900; }
  if (Object.keys(g).length) {
    await step(`Réglages : ${[g.description && 'description bilingue', g.systemChannel && 'arrivées et boosts annoncés dans #général', 'afkTimeout' in g && 'salon AFK après 15 min'].filter(Boolean).join(', ')}`, () => guild.edit({ ...g, reason: REASON }));
  }

  await automod(guild, { step, modRole });
  await emojis(guild, { step, dir });
  await onboarding(guild, { step, roles, chans, dry });
  return { done, errors, missing: [] };
}

async function automod(guild, { step, modRole }) {
  const rules = [...(await guild.autoModerationRules.fetch()).values()];
  const alert = guild.channels.cache.find((c) => c.type === T_.GuildText && bare(c.name) === 'modération');
  const block = (customMessage) => ({ type: Ac.BlockMessage, metadata: { customMessage } });
  const warn = alert ? [{ type: Ac.SendAlertMessage, metadata: { channel: alert.id } }] : [];
  const mute = (s) => ({ type: Ac.Timeout, metadata: { durationSeconds: s } });
  const exemptRoles = modRole ? [modRole.id] : [];
  // une règle active est laissée telle quelle ; une règle présente mais désactivée (Discord en crée d'office) est réglée puis activée
  const has = (type, name) => rules.some((r) => r.enabled && r.triggerType === type && (!name || r.name === name));
  const add = (o) => {
    const off = rules.find((r) => !r.enabled && r.triggerType === o.triggerType && (o.triggerType !== Tr.Keyword || r.name === o.name));
    if (!off) return step(`AutoMod : ${o.name}`, () => guild.autoModerationRules.create({ eventType: Ev.MessageSend, enabled: true, exemptRoles, reason: REASON, ...o }));
    const { triggerType, eventType, ...rest } = o;
    return step(`AutoMod : ${o.name} (activé)`, () => guild.autoModerationRules.edit(off.id, { ...rest, enabled: true, exemptRoles, reason: REASON }));
  };

  if (!has(Tr.MentionSpam)) await add({ name: 'Trop de mentions', triggerType: Tr.MentionSpam, triggerMetadata: { mentionTotalLimit: 6, mentionRaidProtectionEnabled: true }, actions: [block('Trop de mentions dans un seul message.'), ...warn, mute(600)] });
  if (!has(Tr.Spam)) await add({ name: 'Spam', triggerType: Tr.Spam, actions: [block('Ce message ressemble à du spam.'), ...warn] });
  if (!has(Tr.KeywordPreset)) await add({ name: 'Insultes et contenu choquant', triggerType: Tr.KeywordPreset, triggerMetadata: { presets: [Preset.SexualContent, Preset.Slurs] }, actions: [block('Ce message ne respecte pas le règlement (règles 1 et 4).'), ...warn] });
  if (!has(Tr.Keyword, 'Publicité pour d\'autres serveurs')) await add({ name: 'Publicité pour d\'autres serveurs', triggerType: Tr.Keyword, triggerMetadata: { keywordFilter: ['*discord.gg/*', '*discord.com/invite/*', '*discordapp.com/invite/*'] }, actions: [block('Pas de publicité sans l\'accord d\'un modérateur (règle 3).'), ...warn] });
  if (!has(Tr.Keyword, 'Arnaques')) await add({ name: 'Arnaques', triggerType: Tr.Keyword, triggerMetadata: { keywordFilter: ['*free nitro*', '*nitro gratuit*', '*nitro for free*', '*free steam gift*', '*free vbucks*', '*vbucks gratuit*'] }, actions: [block('Ce message ressemble à une arnaque.'), ...warn, mute(3600)] });
  if (!has(Tr.MemberProfile)) await add({ name: 'Faux membres de l\'équipe', eventType: Ev.MemberUpdate, triggerType: Tr.MemberProfile, triggerMetadata: { keywordFilter: ['*linkgeek staff*', '*staff linkgeek*', '*linkgeek support*', '*support linkgeek*', '*linkgeek officiel*', '*discord.gg*'] }, actions: [{ type: Ac.BlockMemberInteraction, metadata: {} }, ...warn] });
}

async function emojis(guild, { step, dir }) {
  const d = path.join(dir, 'emojis');
  if (!fs.existsSync(d)) return;
  await guild.emojis.fetch();
  for (const f of fs.readdirSync(d).filter((x) => x.endsWith('.png'))) {
    const name = f.slice(0, -4);
    if (guild.emojis.cache.find((e) => e.name === name)) continue;
    await step(`Émoji :${name}:`, () => guild.emojis.create({ attachment: path.join(d, f), name, reason: REASON }));
  }
}

async function onboarding(guild, { step, roles, chans, dry }) {
  const cur = await guild.fetchOnboarding().catch(() => null);
  const Q = ['À quoi joues-tu ? / What do you play?', 'Quelle langue parles-tu ? / Which language do you speak?', 'Que veux-tu recevoir ? / What do you want to hear about?'];
  if (cur && cur.enabled && [...cur.prompts.values()].map((p) => p.title).join('|') === Q.join('|')) return;
  const role = (name) => guild.roles.cache.find((r) => bare(r.name) === name);
  const english = guild.channels.cache.find((c) => bare(c.name) === 'english-chat');
  // les emojis drapeaux sont des indicateurs régionaux : bare() garde le nom, pas le drapeau
  const fr = role('français') || guild.roles.cache.find((r) => /français/i.test(r.name));
  const en = role('english') || guild.roles.cache.find((r) => /english/i.test(r.name));
  const joueur = role('joueur');
  const ids = (...x) => x.filter(Boolean).map((o) => o.id);
  const opt = (title, description, emoji, r, c = []) => ({ title, description, emoji, roles: r, channels: c });

  await step('Accueil : 3 questions (jeux, langue, notifications)', async () => {
    const lost = ['fortnite', 'valorant', 'rocket-league'].filter((n) => !chans[n]);
    if (lost.length || !fr || !en) throw new Error(`il manque ${[...lost, !fr && 'rôle Français', !en && 'rôle English'].filter(Boolean).join(', ')}`);
    const hidden = new Set([...ARCHIVE.map((n) => guild.channels.cache.find((c) => bare(c.name) === n)?.id), chans.fortnite.id, chans.valorant.id, chans['rocket-league'].id].filter(Boolean));
    const defaults = [...new Set([...CHANNELS.filter((c) => !c.optional && c.type !== T_.GuildVoice).map((c) => chans[c.find]?.id), ...(cur ? cur.defaultChannels.keys() : [])])].filter((id) => id && !hidden.has(id));
    const base = { type: GuildOnboardingPromptType.MultipleChoice, singleSelect: false, inOnboarding: true };
    await guild.editOnboarding({
      enabled: true, mode: GuildOnboardingMode.OnboardingDefault, defaultChannels: defaults, reason: REASON,
      prompts: [
        { ...base, title: Q[0], required: true, options: [
          opt('Fortnite', 'Ouvre le salon Fortnite', '🏗️', ids(roles.fortnite, joueur), ids(chans.fortnite)),
          opt('Valorant', 'Ouvre le salon Valorant', '🎯', ids(roles.valorant, joueur), ids(chans.valorant)),
          opt('Rocket League', 'Ouvre le salon Rocket League', '🚗', ids(roles.rocket, joueur), ids(chans['rocket-league'])),
          opt('Autres jeux / Other games', 'Je joue à autre chose', '🎮', ids(joueur), ids(chans['général'])),
        ] },
        { ...base, title: Q[1], required: true, options: [
          opt('Français', 'Je parle français', '🇫🇷', ids(fr)),
          opt('English', 'Opens the English chat', '🇬🇧', ids(en), ids(english)),
        ] },
        { ...base, title: Q[2], required: false, options: [
          opt('Nouveautés Linkgeek', 'Nouvelles versions / Updates', '🔔', ids(roles.notifMaj)),
          opt('Événements', 'Soirées, concours / Events', '🎉', ids(roles.notifEvent)),
          opt('Recherche de joueurs', 'Quand quelqu\'un monte une équipe / LFG', '📣', ids(roles.notifEquipe)),
        ] },
      ].map((p) => ({ ...p, options: p.options.map((o) => ({ ...o, description: o.description.slice(0, 100) })) })),
    });
  });
}

module.exports = { renover, bare, ROLES, CHANNELS, ARCHIVE, NEEDED, DESCRIPTION };
