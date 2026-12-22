/* ---------------- Twitch: verified account + « EN LIVE » ----------------
 * The link happens on the server (firebase/functions/twitch.js): the window only shows the code to type
 * on twitch.tv, waits, then shows the verified account. Loaded after app.js (uses state, esc, toast,
 * render, friendAvatar… when it runs).
 */
const TW_IC = '<svg viewBox="0 0 24 24"><path d="M4.3 2 3 5.4v13.8h4.7V22h2.6l2.7-2.8h3.9l5.2-5.3V2zm16 11-3 3h-4.7l-2.6 2.6V16H6V3.7h14.3zm-3-6.4h-1.7v5h1.7zm-4.6 0H11v5h1.7z"/></svg>';
const TW_OK = '<svg viewBox="0 0 24 24"><path d="M12 2 14.4 4.2 17.6 3.9 18.4 7 21.2 8.6 20 11.6 21.2 14.6 18.4 16.2 17.6 19.3 14.4 19 12 21.2 9.6 19 6.4 19.3 5.6 16.2 2.8 14.6 4 11.6 2.8 8.6 5.6 7 6.4 3.9 9.6 4.2z"/><path d="m8.2 11.8 2.6 2.6 5-5.2" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const twUrl = (login) => `https://www.twitch.tv/${encodeURIComponent(login)}`;

/** Error code from the server (src/twitch.js) → sentence for the player. */
function twitchErr(code) {
  return ({
    not_signed_in: 'Connecte-toi d\'abord avec Google (Paramètres → Mon compte) pour lier Twitch.',
    auth: 'Connecte-toi d\'abord avec Google (Paramètres → Mon compte) pour lier Twitch.',
    expired: 'Le code a expiré. Recommence pour en obtenir un nouveau.',
    denied: 'Tu as refusé l\'autorisation sur Twitch. Ton compte n\'a pas été lié.',
    taken: 'Ce compte Twitch est déjà lié à un autre compte Linkgeek.',
    too_many: 'Trop d\'essais d\'un coup. Attends une minute puis réessaie.',
    not_configured: 'Le mode en ligne n\'est pas configuré sur ce PC.',
    network: 'Pas de connexion à Internet. Vérifie ta connexion puis réessaie.',
  })[code] || 'Le serveur Twitch de Linkgeek est indisponible pour le moment. Réessaie plus tard.';
}

/**
 * The Twitch chip on a profile: verified account (purple check), or the name typed by hand before
 * (« non vérifié ») until the player links their account.
 */
function twitchChip(twitch, typed) {
  if (twitch && twitch.login) {
    return `<a class="tw-chip" href="${esc(twUrl(twitch.login))}" target="_blank" title="Twitch : ${esc(twitch.name || twitch.login)} · compte vérifié">${TW_IC}<span translate="no">${esc(twitch.name || twitch.login)}</span><i class="tw-ok" title="Compte vérifié">${TW_OK}</i></a>`;
  }
  if (typed) {
    return `<a class="tw-chip unverified" href="${esc(twUrl(typed))}" target="_blank" title="Twitch : ${esc(typed)} · non vérifié">${TW_IC}<span translate="no">${esc(typed)}</span><em>non vérifié</em></a>`;
  }
  return '';
}

/** « EN LIVE » on an avatar (friend list, home, profile). */
const liveBadge = (f) => (f && ((f.twitchLive && f.twitch) || (f.youtubeLive && f.youtubeLive.live)) ? '<b class="live-badge">EN LIVE</b>' : '');

/** How long a live has been on: « 45 min », « 1 h 05 » ('' when unknown). */
function liveDur(startedAt) {
  if (!startedAt) return '';
  const min = Math.max(0, Math.round((Date.now() - startedAt) / 60000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}
/** Twitch thumbnail of a live, or null: new picture every 2 min. */
const liveThumb = (live) => (live.thumb ? `${live.thumb}${live.thumb.includes('?') ? '&' : '?'}t=${Math.floor((live.at || Date.now()) / 120000)}` : null);
const viewersText = (n) => `${n.toLocaleString('fr-FR')} spectateur${n > 1 ? 's' : ''}`;

/** The live card on a profile: thumbnail, title, game, viewers, « Regarder sur Twitch ». */
function liveCard(live, twitch, mine = false) {
  if (!live || !twitch) return '';
  const dur = liveDur(live.startedAt);
  const thumb = liveThumb(live);
  return `<div class="tw-live">
    <a class="tw-live-thumb" href="${esc(twUrl(twitch.login))}" target="_blank">${thumb ? `<img src="${esc(thumb)}" alt="" referrerpolicy="no-referrer">` : `<span>${TW_IC}</span>`}<b class="live-badge">EN LIVE</b></a>
    <div class="tw-live-txt">
      <small>${mine ? 'Tu es en live sur Twitch' : 'En live sur Twitch'}${dur ? ` · depuis ${dur}` : ''}</small>
      <b translate="no">${esc(live.title || twitch.name)}</b>
      <span>${live.game ? `<span translate="no">${esc(live.game)}</span> · ` : ''}<span>${viewersText(live.viewers)}</span></span>
      <button class="btn-play sm tw-watch" data-tw-watch="${esc(twitch.login)}">${TW_IC}Regarder sur Twitch</button>
    </div>
  </div>`;
}

/* ---- Accueil: « En live » (maquette « A Vignettes », choisie le 2026-12-22) ---- */
const LIVE_MAX = 6; // more lives than this: « Voir les N autres lives »
const PLAY_IC = '<svg viewBox="0 0 24 24"><path d="M7 4.5v15L19.5 12z"/></svg>';
const VIEWERS_IC = '<svg viewBox="0 0 24 24"><path d="M12 12a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4zm0 2c-4.4 0-8 2.3-8 5.2 0 .8.6 1.3 1.3 1.3h13.4c.7 0 1.3-.5 1.3-1.3 0-2.9-3.6-5.2-8-5.2z"/></svg>';

/**
 * Every live to show: mine first, then my friends' by viewers. YouTube gives no viewer count, so those come last.
 * Someone live on both appears once, with Twitch (it has the game and the viewers).
 */
function homeLives() {
  const p = state.profile || {};
  const live = (f) => {
    if (f.twitchLive && f.twitch) {
      const l = f.twitchLive;
      return { f, on: 'Twitch', title: l.title || f.twitch.name, game: l.game, viewers: l.viewers, dur: liveDur(l.startedAt), thumb: liveThumb(l), watch: `data-tw-watch="${esc(f.twitch.login)}"` };
    }
    const y = f.youtubeLive && f.youtubeLive.live; const yt = (f.links || {}).youtube;
    if (!y || !yt) return null;
    return { f, on: 'YouTube', title: y.title || yt.name, game: '', viewers: null, dur: liveDur(y.startedAt), thumb: `https://i.ytimg.com/vi/${y.v}/mqdefault.jpg`, watch: `data-lk-open="${esc(`https://www.youtube.com/watch?v=${y.v}`)}"` };
  };
  const mine = live({ me: true, name: p.name || 'Joueur', photo: p.avatar || null, frame: p.frame || null, state: 'online', twitch: p.twitch, twitchLive: p.twitchLive, links: p.links, youtubeLive: p.youtubeLive });
  const friends = ((state.friends && state.friends.friends) || []).map(live).filter(Boolean)
    .sort((a, b) => (b.viewers ?? -1) - (a.viewers ?? -1) || a.f.name.localeCompare(b.f.name, 'fr'));
  return mine ? [mine, ...friends] : friends;
}

/** One live. count = lives shown: with 1 or 2, the picture is on the left and the rest on the right. */
function homeLiveTile(l, count) {
  const { f } = l;
  const tw = l.on === 'Twitch';
  const pic = friendAvatar({ ...f, twitchLive: null, youtubeLive: null }, 'sm'); // « EN LIVE » is already on the thumbnail
  const name = `<b class="lv-name"><span translate="no">${esc(f.name)}</span>${f.me ? ' <small>(toi)</small>' : ''}</b>`;
  const where = l.game ? `<span translate="no">${esc(l.game)}</span>` : `<span>Sur ${l.on}</span>`;
  const thumb = `<button class="lv-th" ${l.watch} tabindex="-1" aria-hidden="true"><span class="lv-ph${tw ? '' : ' yt'}">${tw ? TW_IC : YT_IC}</span>${l.thumb ? `<img src="${esc(l.thumb)}" alt="" draggable="false" referrerpolicy="no-referrer">` : ''}
      <b class="live-badge">EN LIVE</b>${l.viewers === null ? '' : `<span class="lv-chip n" title="${viewersText(l.viewers)}">${VIEWERS_IC}${l.viewers.toLocaleString('fr-FR')}</span>`}${l.dur ? `<span class="lv-chip d">${l.dur}</span>` : ''}</button>`;
  const go = (text) => `<button class="btn-play sm lv-go ${tw ? 'tw-watch' : 'yt-watch'}" ${l.watch}>${PLAY_IC}${text}</button>`;
  if (count < 3) {
    const more = count === 1 ? [l.viewers === null ? '' : `<span>${viewersText(l.viewers)}</span>`, l.dur ? `<span>depuis ${l.dur}</span>` : ''] : []; // two lives: already on the picture
    return `<article class="lv wide">${thumb}<div class="lv-tx">
      <div class="lv-who">${pic}${name}</div>
      <strong translate="no">${esc(l.title)}</strong>
      <small>${[where, ...more].filter(Boolean).join(' · ')}</small>
      ${go(`Regarder sur ${l.on}`)}</div></article>`;
  }
  return `<article class="lv">${thumb}<div class="lv-who">${pic}<div class="lv-tx">${name}<span translate="no">${esc(l.title)}</span><small>${where}</small></div>${go('Regarder')}</div></article>`;
}

// a thumbnail that does not load leaves its place to the logo behind it
document.addEventListener('error', (e) => { if (e.target.matches && e.target.matches('.lv-th > img')) e.target.remove(); }, true);

/** Short fingerprint of what the block shows: a background refresh that would draw the same thing does nothing. */
const liveSig = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h.toString(36); };

function homeLiveWidget() {
  const card = (sub, body, cls = '') => homeCard('live', { title: 'En live', sub, cls }, `<div class="lv-b" data-live-sig="${liveSig(sub + cls + body)}">${body}</div>`);
  const invite = (pic, title, text, btn) => `<div class="lv-inv"><div class="lv-th ghosted">${pic}</div><div class="lv-tx"><b>${title}</b><span>${text}</span></div>${btn}</div>`;
  const fr = state.friends;
  if (!fr || fr.status === 'unconfigured' || fr.configured === false || !fr.signedIn) {
    return card('Les lives de tes amis', invite(`<span class="lv-ph">${PLAY_IC}</span>`,
      fr && fr.signedIn === false ? 'Connecte-toi pour voir les lives de tes amis' : 'Mode en ligne non configuré',
      'Ils apparaîtront ici dès qu\'ils démarrent, sur Twitch ou YouTube.', '<button class="btn-play sm" data-goto-account>Se connecter</button>'));
  }
  const p = state.profile || {};
  const lives = homeLives();
  if (!lives.length) {
    const none = 'Aucun ami en live pour l\'instant';
    if (p.twitch) return card(none, '', 'lv-quiet');
    return card(none, invite(`<b class="live-badge">EN LIVE</b>${friendAvatar({ name: p.name || 'Joueur', photo: p.avatar || null, frame: p.frame || null, state: 'online' })}`,
      'Ton live peut s\'afficher ici', 'Connecte Twitch une seule fois : tes amis verront dans Linkgeek quand tu es en live.',
      `<button class="primary tw-link-btn" data-tw-link>${TW_IC}Connecter Twitch</button>`));
  }
  const mine = !!lives[0].f.me; const n = lives.length - (mine ? 1 : 0);
  const friends = `${n} ami${n > 1 ? 's' : ''} en live`;
  const more = lives.length - LIVE_MAX;
  const shown = more > 0 && !state.homeLiveAll ? lives.slice(0, LIVE_MAX) : lives;
  return card(`<span class="lv-on"></span><span>${mine ? (n ? `Toi et ${friends}` : 'Tu es en live') : `${friends} en ce moment`}</span>`,
    `<div class="lv-grid n${Math.min(shown.length, 3)}">${shown.map((l) => homeLiveTile(l, lives.length)).join('')}</div>
    ${more > 0 ? `<div class="lv-more"><button class="ghost sm" data-live-all>${state.homeLiveAll ? 'Réduire' : more > 1 ? `Voir les ${more} autres lives` : 'Voir l\'autre live'}</button></div>` : ''}
    ${p.twitch ? '' : `<div class="lv-too">${TW_IC}<span>Toi aussi, montre tes lives à tes amis</span><button class="ghost sm" data-tw-link>Connecter Twitch</button></div>`}`);
}

/** Re-draws only this block of the home page, when what it shows has changed; never while a block is being dragged. */
function refreshHomeLive() {
  if (state.view !== 'home' || HOME_DRAG.ghost) return;
  const old = document.querySelector('.dash .w-live');
  if (!old) return; // hidden by the player
  const t = document.createElement('template');
  t.innerHTML = homeLiveWidget();
  const next = t.content.firstElementChild;
  const sig = (el) => el.querySelector('[data-live-sig]').dataset.liveSig;
  if (sig(old) === sig(next)) return;
  // the pictures already loaded are kept, so they do not blink
  const had = new Map([...old.querySelectorAll('img')].map((i) => [i.getAttribute('src'), i]));
  next.querySelectorAll('img').forEach((i) => { const k = i.getAttribute('src'); const o = had.get(k); if (o) { had.delete(k); i.replaceWith(o); } });
  old.replaceWith(next);
}

/**
 * The Twitch line in « Modifier le profil → Réseaux », « Mes réseaux » and Paramètres → Mon compte.
 * hiddenId: the hidden input that keeps the old typed name for the existing save code of those windows.
 */
function twitchRow(hiddenId = '') {
  const p = state.profile || {};
  const tw = p.twitch;
  const typed = (p.socials || {}).twitch || '';
  const signed = !!((state.friends && state.friends.signedIn) || (state.settings && state.settings.online && state.settings.online.signedIn));
  const hidden = hiddenId ? `<input type="hidden" id="${hiddenId}" value="${esc(tw ? '' : typed)}">` : '';
  if (tw) {
    return `<div class="tw-row linked">${hidden}
      ${tw.photo ? `<img class="tw-pic" src="${esc(tw.photo)}" alt="" referrerpolicy="no-referrer">` : `<span class="soc twitch">${TW_IC}</span>`}
      <div class="tw-row-txt"><b translate="no">${esc(tw.name)}<i class="tw-ok" title="Compte vérifié">${TW_OK}</i></b><span><span translate="no">twitch.tv/${esc(tw.login)}</span> · <span>compte vérifié</span></span></div>
      <button class="ghost" data-tw-unlink>Délier</button>
    </div>`;
  }
  return `<div class="tw-row">${hidden}
    <span class="soc twitch">${TW_IC}</span>
    <div class="tw-row-txt"><b>Twitch</b>${typed
    ? `<span><span>Ancien pseudo non vérifié</span> <b translate="no">${esc(typed)}</b> · <button class="link" data-tw-forget>Retirer</button></span>`
    : '<span>Prouve que la chaîne est à toi : tes amis verront quand tu es en live.</span>'}</div>
    <button class="primary tw-link-btn" data-tw-link ${signed ? '' : 'disabled title="Connecte-toi d\'abord avec Google (Paramètres → Mon compte) pour lier Twitch."'}>${TW_IC}Connecter Twitch</button>
  </div>`;
}

/** Paramètres → Mon compte. */
function twitchAccountBlock() {
  return `<div class="set-twitch"><div><b>${TW_IC}Compte Twitch</b><span>Lie ta chaîne Twitch : elle apparaît avec une coche « vérifié » sur ton profil, et tes amis voient quand tu es en live. Linkgeek ne garde ni ton e-mail ni aucun accès à ton compte Twitch.</span></div>${twitchRow()}</div>`;
}

/** Re-draws the Twitch rows of the open windows (after link / unlink), keeping what the player typed elsewhere. */
function refreshTwitchRows() {
  document.querySelectorAll('.tw-row').forEach((row) => {
    const h = row.querySelector('input[type=hidden]');
    const t = document.createElement('div');
    t.innerHTML = twitchRow(h ? h.id : '');
    row.replaceWith(t.firstElementChild);
  });
}

/* ---- The link window: code in big, « Ouvrir Twitch », waiting, success ---- */
let twFlow = null; // { timer, alive }

function twLayer(html) {
  let el = document.getElementById('tw-modal');
  if (!el) { el = document.createElement('div'); el.id = 'tw-modal'; document.body.appendChild(el); }
  el.innerHTML = `<div class="modal-bg tw-bg"><div class="modal tw-modal">${html}</div></div>`;
  return el;
}
function twClose() {
  if (twFlow) { clearTimeout(twFlow.timer); twFlow.alive = false; twFlow = null; }
  const el = document.getElementById('tw-modal');
  if (el) el.remove();
}

async function twitchLinkModal() {
  twClose();
  const flow = { alive: true, timer: null };
  twFlow = flow;
  twLayer(`<div class="tw-head">${TW_IC}<h2>Connecter Twitch</h2></div><div class="tw-wait"><span class="spinner"></span><span>Demande d'un code à Twitch…</span></div>
    <div class="row"><button class="ghost" data-tw-m="close">Annuler</button></div>`);
  let r;
  try { r = await api.twitchStart(); } catch { r = { error: 'network' }; }
  if (!flow.alive) return;
  if (!r || r.error) return twFail(r ? r.error : 'upstream');
  const ends = Date.now() + (r.expiresIn || 1800) * 1000;
  const code = String(r.userCode || '');
  twLayer(`<div class="tw-head">${TW_IC}<h2>Connecter Twitch</h2></div>
    <p class="set-desc">1. Clique sur « Ouvrir Twitch » et connecte-toi à ton compte Twitch.<br>2. Vérifie que ce code s'affiche (ou tape-le), puis clique sur « Activer » et autorise Linkgeek.</p>
    <div class="tw-code" translate="no">${esc(code.slice(0, 4))}<i></i>${esc(code.slice(4))}</div>
    <div class="row tw-actions"><button class="ghost" data-tw-copy="${esc(code)}">Copier le code</button><button class="primary" data-tw-open="${esc(r.verifyUrl)}">${TW_IC}Ouvrir Twitch</button></div>
    <div class="tw-wait"><span class="tw-dots"><i></i><i></i><i></i></span><span>En attente de ton autorisation sur Twitch… <small id="tw-left"></small></span></div>
    <p class="tw-note">Linkgeek ne demande aucune permission sur ton compte Twitch : il lit seulement ton nom, ta photo et ton identifiant public.</p>
    <div class="row"><button class="ghost" data-tw-m="close">Annuler</button></div>`);
  const left = () => { const e = document.getElementById('tw-left'); if (e) { const m = Math.max(0, Math.ceil((ends - Date.now()) / 60000)); e.textContent = `(code valable ${m} min)`; } };
  left();
  const tick = async (wait) => {
    flow.timer = setTimeout(async () => {
      if (!flow.alive) return;
      left();
      let p;
      try { p = await api.twitchPoll(); } catch { p = { error: 'network' }; }
      if (!flow.alive) return;
      if (p && p.pending) return tick(Math.max(5, Number(p.interval) || 5) * 1000);
      if (p && p.error === 'network' && Date.now() < ends) return tick(10000); // short outage: keep waiting
      if (!p || p.error) return twFail(p ? p.error : 'upstream');
      state.profile = p.profile || state.profile;
      twSuccess(p.twitch);
    }, wait);
  };
  tick(Math.max(5, Number(r.interval) || 5) * 1000);
}

function twFail(code) {
  twLayer(`<div class="tw-head">${TW_IC}<h2>Connecter Twitch</h2></div>
    <div class="tw-err">⚠️ <span>${esc(twitchErr(code))}</span></div>
    <div class="row"><button class="ghost" data-tw-m="close">Fermer</button>${['expired', 'denied', 'network', 'upstream', 'busy', 'unavailable', 'too_many'].includes(code) ? '<button class="primary" data-tw-m="retry">Recommencer</button>' : ''}</div>`);
}

function twSuccess(tw) {
  if (twFlow) { twFlow.alive = false; twFlow = null; }
  twLayer(`<div class="tw-done">
      ${tw && tw.photo ? `<img src="${esc(tw.photo)}" alt="" referrerpolicy="no-referrer">` : `<span class="soc twitch">${TW_IC}</span>`}
      <h2 translate="no">${esc((tw && tw.name) || 'Twitch')}<i class="tw-ok">${TW_OK}</i></h2>
      <p>Ton compte Twitch est lié ! Il apparaît maintenant avec une coche « vérifié » sur ton profil, et tes amis verront quand tu es en live.</p>
    </div>
    <div class="row"><button class="primary" data-tw-m="close">Super !</button></div>`);
  refreshTwitchRows();
  refreshHomeLive();
  if (state.view === 'profile' || state.view === 'settings') render(true);
}

async function twitchUnlinkFlow() {
  const tw = (state.profile || {}).twitch;
  twLayer(`<h2>Délier Twitch ?</h2>${tw ? `<p class="tw-unlink-who" translate="no">${esc(tw.name)}</p>` : ''}<p class="set-desc">Ton compte Twitch ne sera plus affiché sur ton profil et tes amis ne verront plus tes lives. Tu pourras le lier à nouveau quand tu veux.</p>
    <div class="row"><button class="ghost" data-tw-m="close">Annuler</button><button class="primary danger-fill" data-tw-m="unlink">Délier</button></div>`);
}

document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-tw-link], [data-tw-unlink], [data-tw-forget], [data-tw-m], [data-tw-open], [data-tw-copy], [data-tw-watch], [data-live-all]');
  if (!t) { if (e.target.classList && e.target.classList.contains('tw-bg')) twClose(); return; }
  e.preventDefault(); e.stopPropagation();
  const d = t.dataset;
  if (d.liveAll !== undefined) { state.homeLiveAll = !state.homeLiveAll; return refreshHomeLive(); }
  if (d.twLink !== undefined) return twitchLinkModal();
  if (d.twUnlink !== undefined) return twitchUnlinkFlow();
  if (d.twWatch) return api.twitchOpen(twUrl(d.twWatch));
  if (d.twOpen) return api.twitchOpen(d.twOpen);
  if (d.twCopy) { try { await navigator.clipboard.writeText(d.twCopy); toast('Code copié'); } catch { /* ignore */ } return; }
  if (d.twForget !== undefined) {
    // the old typed name: emptied in the open window (saved with it), or saved right away from Paramètres
    const row = t.closest('.tw-row'); const h = row && row.querySelector('input[type=hidden]');
    if (h) { h.value = ''; const s = row.querySelector('.tw-row-txt span'); if (s) s.textContent = 'Prouve que la chaîne est à toi : tes amis verront quand tu es en live.'; return; }
    const so = { ...((state.profile || {}).socials || {}), twitch: '' };
    try { state.profile = await api.setSocials(so); refreshTwitchRows(); toast('Ancien pseudo Twitch retiré'); } catch (err) { toast(errMsg(err), true); }
    return;
  }
  if (d.twM === 'close') return twClose();
  if (d.twM === 'retry') return twitchLinkModal();
  if (d.twM === 'unlink') {
    t.disabled = true;
    let r;
    try { r = await api.twitchUnlink(); } catch { r = { error: 'network' }; }
    if (!r || r.error) { t.disabled = false; return twFail(r ? r.error : 'upstream'); }
    state.profile = r.profile || state.profile;
    twClose();
    toast('Compte Twitch délié');
    refreshTwitchRows();
    refreshHomeLive();
    if (state.view === 'profile' || state.view === 'settings') render(true);
  }
}, true);

/* ---- A friend goes live: toast kept in the notification centre (the main process checks the settings and « Ne pas déranger ») ---- */
if (window.nexus.onFriendLive) window.nexus.onFriendLive((a) => {
  const t = document.createElement('div');
  t.className = 'toast f-toast tw-toast';
  t.innerHTML = `${a.photo ? `<img class="tw-toast-pic" src="${esc(a.photo)}" alt="" referrerpolicy="no-referrer">` : ''}
    <div><b translate="no">${esc(a.name)}</b><span>est en live sur Twitch</span>${a.game ? `<small translate="no">${esc(a.game)}</small>` : ''}</div>`;
  t.addEventListener('click', () => window.nexus.twitchOpen(twUrl(a.login)));
  $('#toasts').appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; }, 6200);
  setTimeout(() => t.remove(), 6600);
});
