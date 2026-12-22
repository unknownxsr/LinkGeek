/* ---------------- Comptes liés: Discord, Epic Games, YouTube (+ the Twitch row of twitch-ui.js) ----------------
 * The link happens on the server (firebase/functions/links.js): the launcher asks for a sign-in address, main
 * opens it in the browser, the service sends the player back to the server, and this window only waits for the
 * verified account. Loaded after app.js and twitch-ui.js (uses state, api, esc, toast, render, DISCORD_IC, TW_OK…).
 */
const EPIC_IC = '<svg viewBox="0 0 24 24"><path d="M5 2h14a1 1 0 0 1 1 1v14.4a1 1 0 0 1-.6.9L12 22l-7.4-3.7a1 1 0 0 1-.6-.9V3a1 1 0 0 1 1-1z"/><path d="M15 6.5H9.2v8.8H15M9.2 10.9h4.6" fill="none" stroke="#1c1c1e" stroke-width="2" stroke-linejoin="round"/></svg>';
const YT_IC = '<svg viewBox="0 0 24 24"><path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8zM9.8 15.1V8.9l5.8 3.1z"/></svg>';

const LK = {
  discord: {
    name: 'Discord', icon: () => DISCORD_IC, url: (l) => `https://discord.com/users/${l.id}`,
    desc: 'Ton rang Linkgeek devient un rôle sur le serveur Discord, et ton compte s\'affiche avec une coche « vérifié ».',
    perm: 'Linkgeek lit seulement ton identifiant et ton pseudo Discord. Jamais ton e-mail, tes serveurs ni tes messages.',
  },
  epic: {
    name: 'Epic Games', icon: () => EPIC_IC, url: null,
    desc: 'Le Tracker trouve tes stats Fortnite en un clic, et un résumé s\'affiche sur ton profil.',
    perm: 'Linkgeek lit seulement ton identifiant et ton pseudo Epic Games (profil de base). Jamais ton e-mail, tes amis ni tes achats.',
  },
  youtube: {
    name: 'YouTube', icon: () => YT_IC, url: (l) => `https://www.youtube.com/channel/${l.id}`,
    desc: 'Ta chaîne s\'affiche avec une coche « vérifié », et tes amis voient quand tu es en live ou quand tu sors une vidéo.',
    perm: 'Linkgeek lit seulement le nom, la photo et le nombre d\'abonnés de ta chaîne (lecture seule), puis oublie l\'accès.',
  },
};
const LK_PROVIDERS = ['discord', 'epic', 'youtube'];
const lkSigned = () => !!((state.friends && state.friends.signedIn) || (state.settings && state.settings.online && state.settings.online.signedIn));
const lkLinks = () => ((state.profile && state.profile.links) || {});

/** Error code (src/links.js) → sentence for the player. */
function linkErr(code) {
  return ({
    not_signed_in: 'Connecte-toi d\'abord avec Google (Paramètres → Mon compte) pour lier un compte.',
    auth: 'Connecte-toi d\'abord avec Google (Paramètres → Mon compte) pour lier un compte.',
    expired: 'La connexion a pris trop de temps. Recommence.',
    denied: 'Tu as annulé l\'autorisation. Ton compte n\'a pas été lié.',
    taken: 'Ce compte est déjà lié à un autre compte Linkgeek.',
    no_channel: 'Ce compte Google n\'a pas de chaîne YouTube. Choisis le compte Google de ta chaîne.',
    too_many: 'Trop d\'essais d\'un coup. Attends une minute puis réessaie.',
    not_configured: 'Cette liaison sera bientôt disponible.',
    network: 'Pas de connexion à Internet. Vérifie ta connexion puis réessaie.',
  })[code] || 'Le serveur de Linkgeek est indisponible pour le moment. Réessaie plus tard.';
}

/* ---- Which links are switched on (the others show « bientôt disponible ») ---- */
function lkAvailable(p) {
  if (state.linkProviders === undefined) {
    state.linkProviders = null; // loading
    api.linksProviders().then((l) => { state.linkProviders = Array.isArray(l) ? l : []; refreshLinkRows(); }, () => { state.linkProviders = []; refreshLinkRows(); });
  }
  return state.linkProviders === null ? null : state.linkProviders.includes(p);
}

/* ---- Chips on a profile: verified account (check), or the Discord name typed by hand (« non vérifié ») ---- */
function linkChip(p, link, typed) {
  const m = LK[p];
  if (link && link.id) {
    const inner = `${m.icon()}<span translate="no">${esc(link.name)}</span><i class="tw-ok" title="Compte vérifié">${TW_OK}</i>`;
    const title = `${m.name} : ${esc(link.name)} · compte vérifié`;
    return m.url ? `<button class="lk-chip ${p}" data-lk-open="${esc(m.url(link))}" title="${title}">${inner}</button>` : `<span class="lk-chip ${p}" title="${title}">${inner}</span>`;
  }
  if (typed) return `<button class="lk-chip ${p} unverified" data-copy-social="${esc(typed)}" title="${m.name} : ${esc(typed)} · non vérifié">${m.icon()}<span translate="no">${esc(typed)}</span><em>non vérifié</em></button>`;
  return '';
}
/** All the verified chips of a player (Discord, Epic, YouTube), Discord typed name included. */
const linkChips = (links, socials) => LK_PROVIDERS.map((p) => linkChip(p, (links || {})[p], p === 'discord' ? (socials || {}).discord : '')).join('');

/* ---- YouTube on a profile: « EN LIVE » or « Nouvelle vidéo » ---- */
function ytCard(yl, yt, mine = false) {
  if (!yl || !yt || !(yl.live || yl.video)) return '';
  const v = yl.live || yl.video;
  const url = `https://www.youtube.com/watch?v=${v.v}`;
  return `<div class="tw-live yt-live">
    <button class="tw-live-thumb" data-lk-open="${esc(url)}"><img src="https://i.ytimg.com/vi/${esc(v.v)}/mqdefault.jpg" alt="" referrerpolicy="no-referrer">${yl.live ? '<b class="live-badge">EN LIVE</b>' : '<b class="live-badge yt-new">Nouvelle vidéo</b>'}</button>
    <div class="tw-live-txt">
      <small>${yl.live ? (mine ? 'Tu es en live sur YouTube' : 'En live sur YouTube') : (mine ? 'Ta dernière vidéo YouTube' : 'Nouvelle vidéo sur YouTube')}</small>
      <b translate="no">${esc(v.title || yt.name)}</b>
      <span translate="no">${esc(yt.name)}</span>
      <button class="btn-play sm yt-watch" data-lk-open="${esc(url)}">${YT_IC}${yl.live ? 'Regarder sur YouTube' : 'Voir la vidéo'}</button>
    </div>
  </div>`;
}

/* ---- Fortnite summary of a linked Epic account (profile and friend's profile) ---- */
state.epicStats = state.epicStats || {};
function epicStatsCard(uid, epic) {
  if (!epic || !epic.id) return '';
  const key = uid || 'me';
  const c = state.epicStats[key];
  if (!c || (c.id !== epic.id) || (c.at && Date.now() - c.at > 30 * 60 * 1000 && !c.loading)) loadEpicStats(key, epic);
  return `<section class="pf-card lk-fn" data-lk-fn="${esc(key)}">${epicStatsInner(key, epic)}</section>`;
}
function epicStatsInner(key, epic) {
  const c = state.epicStats[key] || {};
  const s = c.stats;
  const head = `<header><h3>${EPIC_IC}Fortnite</h3><small translate="no">${esc(epic.name)}</small></header>`;
  const btn = `<button class="btn-glass sm" data-lk-tracker="${esc(key)}">Voir dans le Tracker</button>`;
  if (c.loading && !s) return `${head}<p class="pf-card-hint">Chargement des stats…</p>`;
  if (!s) return `${head}<p class="pf-card-hint">${c.error === 'private' ? 'Stats privées dans Fortnite.' : 'Stats Fortnite indisponibles pour le moment.'}</p>${btn}`;
  const n = (v, d = 0) => Number(v || 0).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  return `${head}<div class="lk-fn-grid">
      <div><b>${n(s.wins)}</b><span>Victoires</span></div>
      <div><b>${n(s.kd, 2)}</b><span>K/D</span></div>
      <div><b>${n(s.winRate, 1)} %</b><span>Taux de victoire</span></div>
      <div><b>${n(s.kills)}</b><span>Éliminations</span></div>
    </div><small class="lk-fn-sub">${n(s.matches)} parties · depuis toujours</small>${btn}`;
}
async function loadEpicStats(key, epic) {
  state.epicStats[key] = { ...(state.epicStats[key] || {}), id: epic.id, loading: true };
  let r;
  try { r = await api.linksEpicStats(key); } catch { r = { error: 'network' }; }
  state.epicStats[key] = r && r.ok ? { id: epic.id, stats: r.stats, at: Date.now() } : { id: epic.id, error: (r && r.error) || 'upstream', at: Date.now() };
  document.querySelectorAll(`[data-lk-fn="${CSS.escape(key)}"]`).forEach((el) => { el.innerHTML = epicStatsInner(key, epic); });
}

/**
 * One line of « Comptes liés » (Paramètres → Mon compte, Modifier le profil, Mes réseaux).
 * hiddenId (Discord only): the hidden input that keeps the old typed name for the existing save code.
 */
function linkRow(p, hiddenId = '') {
  const m = LK[p];
  const l = lkLinks()[p];
  const typed = p === 'discord' ? (((state.profile || {}).socials || {}).discord || '') : '';
  const hidden = hiddenId ? `<input type="hidden" id="${hiddenId}" value="${esc(l ? '' : typed)}">` : '';
  if (l) {
    const sub = p === 'youtube' && l.subs != null ? `<span>${Number(l.subs).toLocaleString('fr-FR')} abonnés</span> · <span>compte vérifié</span>` : '<span>compte vérifié</span>';
    return `<div class="lk-row ${p} linked" data-lk-row="${p}">${hidden}
      ${l.photo ? `<img class="tw-pic" src="${esc(l.photo)}" alt="" referrerpolicy="no-referrer">` : `<span class="soc ${p}">${m.icon()}</span>`}
      <div class="tw-row-txt"><b translate="no">${esc(l.name)}<i class="tw-ok" title="Compte vérifié">${TW_OK}</i></b><span>${sub}</span></div>
      <button class="ghost" data-lk-unlink="${p}">Délier</button>
    </div>`;
  }
  const av = lkAvailable(p);
  const signed = lkSigned();
  if (p === 'discord' && av === false && hiddenId) {
    // linking not switched on yet: the old typed name stays editable
    return `<div class="lk-row discord typed" data-lk-row="discord"><label class="soc-field"><span class="soc discord">${m.icon()}</span>
      <input id="${hiddenId}" value="${esc(typed)}" placeholder="pseudo ou identifiant" spellcheck="false" autocomplete="off"></label></div>`;
  }
  const btn = av === false
    ? '<button class="ghost lk-soon" disabled>Bientôt disponible</button>'
    : `<button class="primary lk-link-btn ${p}" data-lk-link="${p}" ${signed ? '' : 'disabled title="Connecte-toi d\'abord avec Google (Paramètres → Mon compte) pour lier un compte."'}>${m.icon()}<span>Connecter ${m.name}</span></button>`;
  return `<div class="lk-row ${p}" data-lk-row="${p}">${hidden}
    <span class="soc ${p}">${m.icon()}</span>
    <div class="tw-row-txt"><b>${m.name}</b>${typed
    ? `<span><span>Ancien pseudo non vérifié</span> <b translate="no">${esc(typed)}</b> · <button class="link" data-lk-forget="${p}">Retirer</button></span>`
    : `<span>${m.desc}</span>`}
    ${p === 'discord' && av !== false ? `<label class="lk-join"><input type="checkbox" data-lk-join ${state.lkJoin === false ? '' : 'checked'}><span>Rejoindre le serveur Discord LinkGeek</span></label>` : ''}</div>
    ${btn}
  </div>`;
}

/** The whole « Comptes liés » list: Twitch (twitch-ui.js), Discord, Epic Games, YouTube. */
function linkedRows(prefix = '') {
  return twitchRow(prefix ? `${prefix}twitch` : '') + linkRow('discord', prefix ? `${prefix}discord` : '') + linkRow('epic') + linkRow('youtube');
}

/** Paramètres → Mon compte. The old /lier code stays available for those who prefer it. */
function linkedAccountsBlock() {
  return `<div class="set-links">
    <div><b>Comptes liés</b><span>Prouve que ces comptes sont à toi : ils s'affichent avec une coche « vérifié » sur ton profil. Linkgeek ne garde jamais tes mots de passe ni aucun accès à ces comptes.</span></div>
    ${linkedRows()}
    ${lkLinks().discord ? '' : `<details class="lk-old"><summary>Autre méthode pour Discord : la commande /lier</summary>${typeof discordLinkBlock === 'function' ? discordLinkBlock() : ''}</details>`}
  </div>`;
}

/** Re-draws the « Comptes liés » rows of the open windows (after link / unlink), keeping what was typed elsewhere. */
function refreshLinkRows() {
  document.querySelectorAll('.lk-row').forEach((row) => {
    const h = row.querySelector('input[id]');
    const t = document.createElement('div');
    t.innerHTML = linkRow(row.dataset.lkRow, h ? h.id : '');
    const next = t.firstElementChild;
    const nh = h && next.querySelector('input[id]');
    if (nh && !lkLinks()[row.dataset.lkRow]) nh.value = h.value; // keeps what was typed / removed in the open window
    row.replaceWith(next);
  });
}

/* ---- The link window: the browser opens, waiting (animated), success / translated errors ---- */
let lkFlow = null; // { state, timer, alive }

function lkLayer(html, p = lkFlow && lkFlow.p) {
  let el = document.getElementById('lk-modal');
  if (!el) { el = document.createElement('div'); el.id = 'lk-modal'; document.body.appendChild(el); }
  el.innerHTML = `<div class="modal-bg lk-bg"><div class="modal tw-modal lk-modal ${p || ''}">${html}</div></div>`;
  return el;
}
function lkClose() {
  if (lkFlow) { clearTimeout(lkFlow.timer); lkFlow.alive = false; lkFlow = null; }
  const el = document.getElementById('lk-modal');
  if (el) el.remove();
}
const lkHead = (p) => `<div class="tw-head lk-head ${p}">${LK[p].icon()}<h2>Connecter ${LK[p].name}</h2></div>`;

async function linkModal(p) {
  if (!LK[p]) return;
  lkClose();
  const flow = { alive: true, timer: null, p };
  lkFlow = flow;
  lkLayer(`${lkHead(p)}<div class="tw-wait"><span class="spinner"></span><span>Préparation de la connexion…</span></div>
    <div class="row"><button class="ghost" data-lk-m="close">Annuler</button></div>`);
  let r;
  try { r = await api.linksStart(p, { join: state.lkJoin !== false }); } catch { r = { error: 'network' }; }
  if (!flow.alive) return;
  if (!r || r.error) return lkFail(p, r ? r.error : 'upstream');
  flow.state = r.state;
  const ends = Date.now() + (r.expiresIn || 600) * 1000;
  lkLayer(`${lkHead(p)}
    <p class="set-desc">Une page ${esc(LK[p].name)} vient de s'ouvrir dans ton navigateur. Connecte-toi et autorise Linkgeek, puis reviens ici : la fenêtre se met à jour toute seule.</p>
    <div class="tw-wait lk-wait"><span class="tw-dots"><i></i><i></i><i></i></span><span>En attente de la connexion… <small id="lk-left"></small></span></div>
    <p class="tw-note">${LK[p].perm}</p>
    <div class="row tw-actions"><button class="ghost" data-lk-m="close">Annuler</button><button class="primary lk-link-btn ${p}" data-lk-m="reopen">${LK[p].icon()}<span>Rouvrir la page</span></button></div>`);
  const left = () => { const e = document.getElementById('lk-left'); if (e) e.textContent = `(encore ${Math.max(0, Math.ceil((ends - Date.now()) / 60000))} min)`; };
  left();
  const tick = (wait) => {
    flow.timer = setTimeout(async () => {
      if (!flow.alive) return;
      left();
      let q;
      try { q = await api.linksPoll(flow.state); } catch { q = { error: 'network' }; }
      if (!flow.alive) return;
      if (q && q.pending) return tick(Date.now() < ends ? 2500 : 0);
      if (q && q.error === 'network' && Date.now() < ends) return tick(6000); // short outage: keep waiting
      if (!q || q.error) return lkFail(p, q ? q.error : 'upstream');
      state.profile = q.profile || state.profile;
      lkSuccess(p, q.link, q.joined);
    }, wait);
  };
  tick(2500);
}

function lkFail(p, code) {
  if (lkFlow) { clearTimeout(lkFlow.timer); lkFlow.alive = false; }
  lkLayer(`${lkHead(p)}
    <div class="tw-err">⚠️ <span>${esc(linkErr(code))}</span></div>
    <div class="row"><button class="ghost" data-lk-m="close">Fermer</button>${['expired', 'denied', 'network', 'upstream', 'busy', 'unavailable', 'too_many', 'no_channel'].includes(code) ? `<button class="primary" data-lk-m="retry" data-lk-p="${p}">Recommencer</button>` : ''}</div>`, p);
}

function lkSuccess(p, link, joined) {
  if (lkFlow) { lkFlow.alive = false; lkFlow = null; }
  const m = LK[p];
  const text = {
    discord: 'Ton compte Discord est lié ! Ton rôle de rang arrive sur le serveur dans quelques secondes.',
    epic: 'Ton compte Epic Games est lié ! Clique sur « Mes stats » dans le Tracker pour voir tes stats Fortnite.',
    youtube: 'Ta chaîne YouTube est liée ! Tes amis verront quand tu es en live ou quand tu sors une vidéo.',
  }[p];
  lkLayer(`<div class="tw-done">
      ${link && link.photo ? `<img src="${esc(link.photo)}" alt="" referrerpolicy="no-referrer">` : `<span class="soc ${p}">${m.icon()}</span>`}
      <h2 translate="no">${esc((link && link.name) || m.name)}<i class="tw-ok">${TW_OK}</i></h2>
      <p>${text}</p>${p === 'discord' && joined ? '<p class="tw-note">Tu as aussi rejoint le serveur Discord LinkGeek.</p>' : ''}
    </div>
    <div class="row"><button class="primary" data-lk-m="close">Super !</button></div>`, p);
  refreshLinkRows();
  refreshHomeLive(); // YouTube lives on the home page (twitch-ui.js)
  if (state.view === 'profile' || state.view === 'settings' || state.view === 'tracker') render(true);
}

function linkUnlinkFlow(p) {
  const l = lkLinks()[p];
  const what = {
    discord: 'Ton compte Discord ne sera plus affiché sur ton profil et ton rôle de rang sera retiré du serveur.',
    epic: 'Ton compte Epic Games et ton résumé Fortnite ne seront plus affichés sur ton profil.',
    youtube: 'Ta chaîne ne sera plus affichée sur ton profil et tes amis ne verront plus tes lives ni tes vidéos.',
  }[p];
  lkLayer(`<h2>Délier ${LK[p].name} ?</h2>${l ? `<p class="tw-unlink-who" translate="no">${esc(l.name)}</p>` : ''}<p class="set-desc"><span>${what}</span> <span>Tu pourras le lier à nouveau quand tu veux.</span></p>
    <div class="row"><button class="ghost" data-lk-m="close">Annuler</button><button class="primary danger-fill" data-lk-m="unlink" data-lk-p="${p}">Délier</button></div>`, p);
}

document.addEventListener('change', (e) => {
  if (e.target.matches && e.target.matches('[data-lk-join]')) state.lkJoin = !!e.target.checked;
});

document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-lk-link], [data-lk-unlink], [data-lk-forget], [data-lk-m], [data-lk-open], [data-lk-tracker]');
  if (!t) { if (e.target.classList && e.target.classList.contains('lk-bg')) lkClose(); return; }
  e.preventDefault(); e.stopPropagation();
  const d = t.dataset;
  if (d.lkLink) return linkModal(d.lkLink);
  if (d.lkUnlink) return linkUnlinkFlow(d.lkUnlink);
  if (d.lkOpen) return api.linksOpen(d.lkOpen);
  if (d.lkTracker) {
    const key = d.lkTracker;
    const fr = ((state.friends && state.friends.friends) || []).find((f) => f.uid === key);
    const ep = key === 'me' ? lkLinks().epic : fr && fr.links && fr.links.epic;
    $('#modal-root').innerHTML = '';
    go('tracker');
    if (ep && typeof trackerSearchAccount === 'function') trackerSearchAccount(ep);
    return;
  }
  if (d.lkForget) {
    // the old typed Discord name: emptied in the open window (saved with it), or saved right away from Paramètres
    const row = t.closest('.lk-row'); const h = row && row.querySelector('input[type=hidden]');
    if (h) { h.value = ''; const s = row.querySelector('.tw-row-txt > span'); if (s) s.textContent = LK[d.lkForget].desc; return; }
    const so = { ...((state.profile || {}).socials || {}), [d.lkForget]: '' };
    try { state.profile = await api.setSocials(so); refreshLinkRows(); toast('Ancien pseudo retiré'); } catch (err) { toast(errMsg(err), true); }
    return;
  }
  if (d.lkM === 'close') return lkClose();
  if (d.lkM === 'reopen') { if (lkFlow && lkFlow.state) api.linksReopen(lkFlow.state); return; }
  if (d.lkM === 'retry') return linkModal(d.lkP);
  if (d.lkM === 'unlink') {
    const p = d.lkP;
    t.disabled = true;
    let r;
    try { r = await api.linksUnlink(p); } catch { r = { error: 'network' }; }
    if (!r || r.error) { t.disabled = false; return lkFail(p, r ? r.error : 'upstream'); }
    state.profile = r.profile || state.profile;
    delete state.epicStats.me;
    lkClose();
    toast(`Compte ${LK[p].name} délié`);
    refreshLinkRows();
    refreshHomeLive();
    if (state.view === 'profile' || state.view === 'settings') render(true);
  }
}, true);
