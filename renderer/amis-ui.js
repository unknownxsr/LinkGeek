/* Linkgeek — page Amis, compléments (renderer). Loaded after app.js and chat-ui.js.
 *   - private notes about my friends: surnom, note, favoris (étoile), catégories (src/safety.js) — never
 *     shown to anybody else; the nickname replaces the friend's name everywhere on this PC
 *   - the list of friends: Favoris first, then my categories (collapsible, drag a friend onto one), then the rest
 *   - the activity feed of my friends (src/feed.js), in the Amis page and as a small block on the home page
 *   - Paramètres → Confidentialité: who can write to me / send me a request, activity sharing, blocked players
 *   - blocking and reporting a player, and the reports in Paramètres → Admin
 * Uses app.js helpers (esc, toast, errMsg, friendAvatar, friendCard, friendState, fmtAgo, render, confirmModal,
 * promptModal…) and the icons of chat-ui.js.
 */
const SAFE = { blocked: [], privacy: { dm: 'friends', req: 'all', act: true, types: {} }, priv: { nick: {}, note: {}, fav: {}, cats: {}, catOf: {} }, banned: null, warning: null, catMax: 12 };
const FEED = { items: null, at: 0, loading: false, error: false, pick: null, pickMore: false };
const FEED_FRESH = 2 * 60000; // the feed is read again when it is opened after this long
const IC_STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8z"/></svg>';
const IC_CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const IC_PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
const IC_FEED = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>';
const IC_LOCK = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const REPORT_REASONS = [['harass', 'Harcèlement'], ['shock', 'Contenu choquant'], ['scam', 'Arnaque'], ['spam', 'Spam'], ['other', 'Autre']];
const REASON_LABEL = Object.fromEntries(REPORT_REASONS);
const FEED_KINDS = [['ach', 'Succès débloqués'], ['level', 'Montées de niveau'], ['rank', 'Nouveaux rangs'], ['pass', 'Paliers du Link Pass'], ['game', 'Jeux ajoutés'], ['record', 'Records de session'], ['live', 'Lives Twitch']];

/* ---------------- private notes: applied to the friends as soon as they arrive ---------------- */
function amisDecorate(snap) {
  if (!snap || !Array.isArray(snap.friends)) return snap;
  const p = SAFE.priv;
  for (const f of snap.friends) {
    if (f.realName === undefined) f.realName = f.name;
    f.nick = p.nick[f.uid] || null;
    f.name = f.nick || f.realName;
    f.fav = !!p.fav[f.uid];
    f.cat = p.catOf[f.uid] && p.cats[p.catOf[f.uid]] ? p.catOf[f.uid] : null;
    f.note = p.note[f.uid] || '';
  }
  return snap;
}
{
  // every « state.friends = … » of app.js goes through here
  let cur = amisDecorate(state.friends);
  Object.defineProperty(state, 'friends', { configurable: true, enumerable: true, get: () => cur, set: (v) => { cur = amisDecorate(v); } });
}
function safeSet(s) {
  if (!s) return;
  Object.assign(SAFE, s);
  amisDecorate(state.friends);
  if (SAFE.warning) warningModal();
}

/* ---------------- the list of friends: favourites, categories, the rest ---------------- */
function amisFriendsList(shown, groups) {
  const p = SAFE.priv;
  const order = { playing: 0, online: 1, dnd: 2, away: 3, offline: 4 };
  const sort = (l) => [...l].sort((a, b) => order[friendState(a)] - order[friendState(b)] || a.name.localeCompare(b.name, 'fr'));
  const favs = sort(shown.filter((f) => f.fav));
  const cats = Object.entries(p.cats).sort((a, b) => (a[1].o || 0) - (b[1].o || 0));
  const inCat = (id) => sort(shown.filter((f) => !f.fav && f.cat === id));
  const rest = (l) => l.filter((f) => !f.fav && !f.cat);
  const head = `<div class="fc-bar"><button class="ghost sm" data-cat-new>${IC_PLUS}Nouvelle catégorie</button>${cats.length ? '<span>Glisse un ami sur une catégorie pour le ranger.</span>' : '<span>Range tes amis dans tes propres catégories : « Potes FPS », « IRL »… Toi seul les vois.</span>'}</div>`;
  const favHtml = favs.length ? `<div class="f-group"><div class="f-group-title fc-fav">${IC_STAR}Favoris<span>${favs.length}</span></div><div class="f-grid">${favs.map(friendCard).join('')}</div></div>` : '';
  const catHtml = cats.map(([id, c]) => {
    const items = inCat(id);
    return `<div class="f-group fc-cat ${c.shut ? 'shut' : ''}" data-cat-drop="${esc(id)}">
      <div class="f-group-title"><button class="fc-tog" data-cat-toggle="${esc(id)}" aria-expanded="${!c.shut}" title="${c.shut ? 'Déplier' : 'Replier'}">${IC_CHEV}<b translate="no">${esc(c.name)}</b><span>${items.length}</span></button>
        <button class="fc-ic" data-cat-rename="${esc(id)}" title="Renommer la catégorie" aria-label="Renommer la catégorie">${IC_EDIT}</button><button class="fc-ic danger" data-cat-delete="${esc(id)}" data-name="${esc(c.name)}" title="Supprimer la catégorie" aria-label="Supprimer la catégorie">${IC_TRASH}</button></div>
      ${c.shut ? '' : items.length ? `<div class="f-grid">${items.map(friendCard).join('')}</div>` : '<div class="fc-drop">Glisse un ami ici</div>'}</div>`;
  }).join('');
  const others = groups.map((g) => ({ ...g, items: rest(g.items) })).filter((g) => g.items.length);
  const restHtml = `<div class="fc-rest" data-cat-drop="">${others.map((g) => `
    <div class="f-group"><div class="f-group-title"><i class="f-dot ${STATUS[g.k].cls}"></i>${STATUS[g.k].label}<span>${g.items.length}</span></div>
      <div class="f-grid">${g.items.map(friendCard).join('')}</div></div>`).join('')}</div>`;
  return head + favHtml + catHtml + restHtml;
}

/** Surnom, note, catégorie and favourite of one friend (all private). */
function friendPrivModal(uid) {
  const f = ((state.friends && state.friends.friends) || []).find((x) => x.uid === uid);
  if (!f) return;
  const p = SAFE.priv;
  const cats = Object.entries(p.cats).sort((a, b) => (a[1].o || 0) - (b[1].o || 0));
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-bg"><div class="modal pv-modal" role="dialog" aria-label="Surnom et note">
    <h2>${IC_NOTE}Surnom et note</h2>
    <p class="pv-hint">${IC_LOCK}<span>Visible par toi seul.</span> <b translate="no">${esc(f.realName)}</b> <span>ne voit rien de tout ça.</span></p>
    <label class="pv-f"><span>Surnom</span><input id="pv-nick" maxlength="40" autocomplete="off" placeholder="Comme tu veux l'appeler" value="${esc(f.nick || '')}"></label>
    <label class="pv-f"><span>Note</span><textarea id="pv-note" maxlength="300" rows="4" placeholder="Un pense-bête sur cet ami…">${esc(f.note || '')}</textarea></label>
    <label class="pv-f"><span>Catégorie</span><select id="pv-cat"><option value="">Aucune</option>${cats.map(([id, c]) => `<option value="${esc(id)}" ${f.cat === id ? 'selected' : ''} translate="no">${esc(c.name)}</option>`).join('')}</select></label>
    <label class="pv-check"><input type="checkbox" id="pv-fav" ${f.fav ? 'checked' : ''}><span>Ami favori (affiché en haut de la liste)</span></label>
    <div class="row"><button class="ghost" data-m="cancel">Annuler</button><button class="primary" data-m="ok">Enregistrer</button></div>
  </div></div>`;
  const close = () => { root.innerHTML = ''; root.onclick = null; };
  root.onclick = async (e) => {
    const m = e.target.closest('[data-m]');
    if (!m) { if (e.target.classList.contains('modal-bg')) close(); return; }
    if (m.dataset.m !== 'ok') return close();
    try {
      safeSet(await api.safetyFriend(uid, { nick: $('#pv-nick').value, note: $('#pv-note').value, cat: $('#pv-cat').value || null, fav: $('#pv-fav').checked }));
      close(); toast('Enregistré'); render(true);
    } catch (err) { toast(errMsg(err), true); }
  };
  const first = $('#pv-nick'); if (first) first.focus();
}

/* ---------------- blocking and reporting ---------------- */
async function blockUser(uid, name, photo) {
  if (!await confirmModal(`Bloquer ${name} ?`, 'Ce joueur ne pourra plus t\'écrire, t\'inviter ni voir si tu es en ligne, et tu ne verras plus ses messages. Il sera retiré de tes amis. Tu pourras le débloquer dans Paramètres → Confidentialité.', 'Bloquer')) return;
  try {
    safeSet(await api.safetyBlock(uid, name, photo || null));
    $('#modal-root').innerHTML = '';
    if (typeof CHAT !== 'undefined' && CHAT.with === uid) CHAT.with = null;
    toast('Joueur bloqué');
    render(true);
  } catch (err) { toast(errMsg(err), true); }
}
/** r: { target, targetName, msg? { text, at, conv, id } } */
function reportModal(r) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-bg"><div class="modal pv-modal" role="dialog" aria-label="Signaler">
    <h2>${IC_FLAG}Signaler</h2>
    <p class="pv-hint"><span>Tu signales</span> <b translate="no">${esc(r.targetName || 'Joueur')}</b><span>. Seul l'administrateur de Linkgeek lit les signalements.</span></p>
    ${r.msg ? `<blockquote class="pv-quote" translate="no">${esc(r.msg.text)}</blockquote>` : ''}
    ${r.xh ? `<blockquote class="pv-quote"><span>Viseur de la galerie :</span> <b translate="no">${esc(r.xh.name)}</b></blockquote>` : ''}
    <div class="pv-reasons" role="radiogroup" aria-label="Motif">${REPORT_REASONS.map(([k, l], i) => `<label><input type="radio" name="pv-reason" value="${k}" ${(r.xh ? k === 'shock' : i === 0) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    <label class="pv-f"><span>Commentaire (facultatif)</span><textarea id="pv-rnote" maxlength="500" rows="3" placeholder="Explique ce qui s'est passé"></textarea></label>
    <div class="row"><button class="ghost" data-m="cancel">Annuler</button><button class="primary" data-m="ok">Envoyer le signalement</button></div>
  </div></div>`;
  const close = () => { root.innerHTML = ''; root.onclick = null; };
  root.onclick = async (e) => {
    const m = e.target.closest('[data-m]');
    if (!m) { if (e.target.classList.contains('modal-bg')) close(); return; }
    if (m.dataset.m !== 'ok') return close();
    m.disabled = true;
    try {
      const reason = (root.querySelector('input[name="pv-reason"]:checked') || {}).value;
      await api.safetyReport({ target: r.target, targetName: r.targetName, reason, note: $('#pv-rnote').value, msg: r.msg || null, xh: r.xh || null });
      close(); toast('Signalement envoyé. Merci.');
    } catch (err) { m.disabled = false; toast(errMsg(err), true); }
  };
}
/** A warning written by the administrator: shown until « J'ai compris ». */
function warningModal() {
  const root = $('#modal-root');
  if (!root || root.innerHTML) return;
  const w = SAFE.warning;
  root.innerHTML = `<div class="modal-bg"><div class="modal pv-modal" role="alertdialog" aria-label="Avertissement">
    <h2>${IC_FLAG}Avertissement</h2>
    <p class="pv-hint"><span>Un de tes messages ou ton comportement a été signalé et vérifié par l'administrateur de Linkgeek. Motif :</span> <b>${REASON_LABEL[w.reason] || 'Autre'}</b></p>
    <p class="pv-hint"><span>Merci de rester correct avec les autres joueurs. En cas de récidive, ton accès au mode en ligne peut être suspendu.</span></p>
    <div class="row"><button class="primary" data-m="ok">J'ai compris</button></div>
  </div></div>`;
  root.onclick = async (e) => {
    if (!e.target.closest('[data-m]')) return;
    root.innerHTML = ''; root.onclick = null;
    try { safeSet(await api.safetyWarnSeen()); } catch { SAFE.warning = null; }
  };
}
function bannedBanner() {
  return SAFE.banned ? `<div class="f-banner pv-ban">${IC_BLOCK}<span>Ton accès au mode en ligne est suspendu par l'administrateur : tes messages, demandes d'ami et ton statut ne sont plus envoyés.</span></div>` : '';
}

/* ---------------- Paramètres → Confidentialité ---------------- */
/** « Participer aux statistiques de la communauté » (src/community.js). */
const COMM = { on: true, pending: false };
const commLoad = () => api.communityGet().then((x) => { const was = COMM.on; Object.assign(COMM, x); if (was !== COMM.on && state.view === 'settings') render(true); }).catch(() => {});
commLoad();
function privacySection() {
  const pv = SAFE.privacy;
  const seg = (key, opts) => `<div class="pv-seg" role="radiogroup">${opts.map(([v, l]) => `<button role="radio" aria-checked="${pv[key] === v}" class="${pv[key] === v ? 'on' : ''}" data-privacy="${key}" data-value="${v}">${l}</button>`).join('')}</div>`;
  const sw = (on, attrs, label) => `<button class="switch ${on ? 'on' : ''}" ${attrs} role="switch" aria-checked="${!!on}" aria-label="${label}"><i></i></button>`;
  return `<h2>Confidentialité</h2><p class="set-desc">Choisis qui peut te contacter et ce que tes amis voient de toi. Ces choix sont appliqués par le serveur, pas seulement par l'application.</p>
    <div class="set-list">
      <div class="set-row pv-row"><div><b>Qui peut m'écrire</b><span>Les messages privés. Un joueur bloqué ne peut jamais t'écrire.</span></div>${seg('dm', [['all', 'Tout le monde'], ['friends', 'Amis seulement'], ['none', 'Personne']])}</div>
      <div class="set-row pv-row"><div><b>Qui peut m'envoyer une demande d'ami</b><span>« Amis d'amis » : seulement les joueurs qui ont un ami en commun avec toi.</span></div>${seg('req', [['all', 'Tout le monde'], ['fof', 'Amis d\'amis'], ['none', 'Personne']])}</div>
    </div>
    <h3 class="set-h3">Fil d'activité</h3>
    <div class="set-list">
      <div class="set-row"><div><b>Partager mon activité avec mes amis</b><span>Tes succès, niveaux, nouveaux jeux… apparaissent dans leur fil d'activité.</span></div>${sw(pv.act, 'data-privacy="act"', 'Partager mon activité avec mes amis')}</div>
      ${pv.act ? FEED_KINDS.map(([k, l]) => `<div class="set-row pv-sub"><div><b>${l}</b></div>${sw(pv.types[k] !== false, `data-privacy-type="${k}"`, l)}</div>`).join('') : ''}
    </div>
    <h3 class="set-h3">Statistiques de la communauté</h3>
    <div class="set-list">
      <div class="set-row"><div><b>Participer aux statistiques de la communauté</b><span>Une fois par jour, le serveur compte tes heures de la semaine et ton jeu le plus joué avec ceux des autres joueurs, pour des résultats anonymes : jamais ton nom, et rien en dessous de 30 joueurs. Si tu refuses, tu n'es plus compté et la comparaison disparaît de tes statistiques.</span></div>${sw(COMM.on, 'data-community', 'Participer aux statistiques de la communauté')}</div>
      ${COMM.pending ? '<p class="set-note">Ton choix sera envoyé au serveur à ta prochaine connexion.</p>' : ''}
    </div>
    <h3 class="set-h3">Joueurs bloqués</h3>
    <div class="set-list">${SAFE.blocked.length ? SAFE.blocked.map((b) => `<div class="set-row"><div class="pv-who">${chatAvatar({ uid: b.uid, name: b.name, photo: b.photo })}<div><b translate="no">${esc(b.name)}</b><span>${esc(fmtAgo(b.at))}</span></div></div><button class="ghost" data-user-unblock="${esc(b.uid)}">Débloquer</button></div>`).join('')
      : '<p class="set-note">Tu n\'as bloqué personne. Pour bloquer un joueur : son profil, la conversation, ou sa carte dans la liste d\'amis.</p>'}</div>`;
}

/* ---------------- Paramètres → Admin: reports ---------------- */
function adminReportsBlock() {
  const d = state.adminReports;
  if (d === undefined && !state.adminReportsLoading) { state.adminReportsLoading = true; loadAdminReports().finally(() => { state.adminReportsLoading = false; }); }
  const list = d && d.reports;
  const item = (r) => `<div class="panel fb-item rp-item ${r.status ? 'done' : ''}">
    <div class="fb-head"><b><span translate="no">${esc(r.targetName)}</span></b><span class="rp-tag">${REASON_LABEL[r.reason] || 'Autre'}</span>${r.status ? `<span class="rp-tag st">${r.status === 'banned' ? 'Accès bloqué' : r.status === 'removed' ? 'Viseur retiré' : 'Averti'}</span>` : ''}<small>${esc(fmtAgo(r.at))}</small></div>
    <p class="rp-by"><span>Signalé par</span> <b translate="no">${esc(r.name)}</b></p>
    ${r.msg ? `<blockquote class="pv-quote" translate="no">${esc(r.msg.text)}</blockquote>` : ''}
    ${r.xh ? `<p class="rp-by"><span>Viseur de la galerie :</span> <b translate="no">${esc(r.xh.name)}</b></p>` : ''}
    ${r.note ? `<p translate="no">${esc(r.note)}</p>` : ''}
    <div class="rp-acts">${r.xh && r.status !== 'removed' ? `<button class="ghost sm" data-report-act="remove" data-id="${esc(r.id)}">Retirer de la galerie</button>` : ''}<button class="ghost sm" data-report-act="ignore" data-id="${esc(r.id)}">Ignorer</button><button class="ghost sm" data-report-act="warn" data-id="${esc(r.id)}">Avertir</button><button class="ghost danger sm" data-report-act="ban" data-id="${esc(r.id)}" data-name="${esc(r.targetName)}">Bloquer l'accès en ligne</button></div>
  </div>`;
  return `<h3 class="set-h3">Signalements</h3>
    <div class="fb-list">${d === undefined ? '<p class="set-note">Chargement…</p>'
      : d === null ? '<p class="set-note">Impossible de charger les signalements (mode en ligne déconnecté, ou règles Firebase pas encore republiées).</p>'
        : !list.length ? '<p class="set-note">Aucun signalement pour l\'instant.</p>' : list.map(item).join('')}</div>
    ${d && d.banned.length ? `<h3 class="set-h3">Accès en ligne bloqués</h3><div class="set-list">${d.banned.map((b) => `<div class="set-row"><div><b translate="no">${esc(b.name)}</b><span>${REASON_LABEL[b.reason] || 'Autre'} · ${esc(fmtAgo(b.at))}</span></div><button class="ghost" data-report-unban="${esc(b.uid)}">Rétablir l'accès</button></div>`).join('')}</div>` : ''}
    <button class="link" data-report-load>Actualiser les signalements</button>`;
}
async function loadAdminReports() {
  try { state.adminReports = await api.adminReports(); } catch { state.adminReports = null; }
  if (state.view === 'settings' && state.settingsTab === 'admin') render(true);
}

/* ---------------- activity feed ---------------- */
function feedDuration(min) { const h = Math.floor(min / 60), m = min % 60; return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`; }
/** One event as a sentence. The names are separate elements so the fixed words can be translated. */
function feedLine(it) {
  const f = ((state.friends && state.friends.friends) || []).find((x) => x.uid === it.uid);
  const who = `<b translate="no">${esc(f ? f.name : it.name)}</b>`;
  const a = it.a ? `<b translate="no">${esc(it.a)}</b>` : '';
  const n = Number(it.n) || 0;
  switch (it.t) {
    case 'ach': return n > 1 ? `${who} <span>a débloqué ${n} succès, dont</span> ${a}` : `${who} <span>a débloqué le succès</span> ${a}`;
    case 'level': return `${who} <span>est passé niveau ${n}</span>`;
    case 'rank': return `${who} <span>a atteint le rang</span> ${a}`;
    case 'pass': return `${who} <span>a atteint le palier ${n} du Link Pass</span>`;
    case 'game': return n > 1 ? `${who} <span>a ajouté ${n} jeux, dont</span> ${a}` : `${who} <span>a ajouté un jeu à sa bibliothèque :</span> ${a}`;
    case 'record': return `${who} <span>a battu son record de session :</span> <b translate="no">${esc(feedDuration(n))}</b>${it.a ? ` <span translate="no">(${esc(it.a)})</span>` : ''}`;
    case 'live': return a ? `${who} <span>est en live sur Twitch :</span> ${a}` : `${who} <span>est en live sur Twitch</span>`;
    default: return who;
  }
}
function feedItemHtml(it, compact = false) {
  const f = ((state.friends && state.friends.friends) || []).find((x) => x.uid === it.uid) || { uid: it.uid, name: it.name, photo: it.photo, frame: it.frame, state: 'offline' };
  const key = `${it.uid}/${it.id}`;
  if (compact) return `<button class="w-row fd-mini" data-friends-feed>${friendAvatar(f, 'sm')}<div class="w-txt"><span class="fd-p">${feedLine(it)}</span><small>${esc(fmtAgo(it.at))}</small></div></button>`;
  const btn = (e) => `<button data-feed-react="${esc(e)}" data-key="${esc(key)}" translate="no">${e}</button>`;
  const pick = FEED.pick === key ? `<div class="am-pick fd-pick" role="dialog" aria-label="Choisir une réaction"><div class="am-pick-q">${EMOJI_QUICK.map(btn).join('')}<button class="am-pick-more" data-feed-more aria-expanded="${FEED.pickMore}">${FEED.pickMore ? 'Moins' : 'Plus'}</button></div>${FEED.pickMore ? `<div class="am-pick-g">${EMOJI_MORE.map(btn).join('')}</div>` : ''}</div>` : '';
  return `<article class="fd-it ${FEED.pick === key ? 'picking' : ''}">
    <button class="fd-av" data-friend-open="${esc(it.uid)}" title="Voir le profil">${friendAvatar(f)}</button>
    <div class="fd-b"><p class="fd-p">${feedLine(it)}</p><small>${esc(fmtAgo(it.at))}</small>
      <div class="am-rx">${it.reacts.map((r) => `<button class="am-r ${r.mine ? 'on' : ''}" data-feed-react="${esc(r.e)}" data-key="${esc(key)}" title="${esc(r.who.join(', '))}" aria-pressed="${!!r.mine}"><span translate="no">${esc(r.e)}</span><b>${r.n}</b></button>`).join('')}<button class="am-r add" data-feed-pick="${esc(key)}" title="Ajouter une réaction" aria-label="Ajouter une réaction">${IC_SMILE}</button></div>
      ${pick}</div>
    ${it.img ? `<img class="fd-img" src="${esc(it.img)}" alt="" referrerpolicy="no-referrer" loading="lazy">` : ''}
  </article>`;
}
function feedPane() {
  if ((FEED.items === null || Date.now() - FEED.at > FEED_FRESH) && !FEED.loading) loadFeed();
  const refresh = `<button class="ghost icon-only ${FEED.loading ? 'spin' : ''}" data-feed-refresh title="Actualiser"><svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/></svg></button>`;
  let body;
  if (FEED.items === null) body = FEED.error ? '<div class="empty"><b>Impossible de charger le fil</b>Vérifie ta connexion, puis clique sur Actualiser.</div>' : '<div class="fd-list">' + '<div class="fd-it fd-skel"><i></i><div><i></i><i></i></div></div>'.repeat(4) + '</div>';
  else if (!FEED.items.length) body = '<div class="empty"><b>Rien pour l\'instant</b>Les succès, niveaux, nouveaux jeux et lives de tes amis apparaîtront ici.</div>';
  else body = `<div class="fd-list">${FEED.items.map((it) => feedItemHtml(it)).join('')}</div>`;
  return `<section class="section fd"><div class="section-head"><h2>Activité des amis</h2>${refresh}</div>
    <p class="fd-note">${SAFE.privacy.act ? 'Tes amis voient aussi ton activité.' : 'Tu ne partages pas ton activité.'} <button class="link" data-goto-privacy>Régler dans Paramètres → Confidentialité</button></p>
    ${body}</section>`;
}
/** The small block of the home page (inside the Amis widget): the 2 latest events. */
function feedHomeBlock() {
  if (!FEED.loading && Date.now() - FEED.at > FEED_FRESH && state.friends && state.friends.signedIn) loadFeed();
  if (FEED.items === null) return '';
  if (!FEED.items.length) return '';
  return `<div class="fd-home"><div class="fd-home-h">Activité récente</div>${FEED.items.slice(0, 2).map((it) => feedItemHtml(it, true)).join('')}</div>`;
}
async function loadFeed(force = false) {
  if (FEED.loading) return;
  FEED.loading = true; FEED.at = Date.now();
  try { FEED.items = (await api.getFeed(force)).items; FEED.error = false; } catch { FEED.error = true; }
  FEED.loading = false;
  if ((state.view === 'friends' && state.friendsTab === 'feed') || state.view === 'home') render(true);
}
async function feedReact(key, emoji) {
  const [uid, id] = key.split('/');
  const it = (FEED.items || []).find((x) => x.uid === uid && x.id === id);
  if (!it) return;
  const cur = it.reacts.find((r) => r.e === emoji);
  FEED.pick = null; FEED.pickMore = false;
  try { FEED.items = (await api.feedReact(uid, id, emoji, !(cur && cur.mine))).items; } catch (err) { toast(errMsg(err), true); }
  render(true);
}

/* ---------------- events ---------------- */
document.addEventListener('click', async (e) => {
  const t = (sel) => e.target.closest(sel);
  let el;
  if ((el = t('[data-friend-fav]'))) {
    e.stopPropagation(); e.preventDefault();
    const f = ((state.friends && state.friends.friends) || []).find((x) => x.uid === el.dataset.friendFav);
    try { safeSet(await api.safetyFriend(el.dataset.friendFav, { fav: !(f && f.fav) })); render(true); } catch (err) { toast(errMsg(err), true); }
    return;
  }
  if ((el = t('[data-friend-priv]'))) { e.stopPropagation(); e.preventDefault(); friendPrivModal(el.dataset.friendPriv); return; }
  if ((el = t('[data-user-block]'))) { e.stopPropagation(); e.preventDefault(); blockUser(el.dataset.userBlock, el.dataset.name || 'Joueur', el.dataset.photo || null); return; }
  if ((el = t('[data-user-report]'))) { e.stopPropagation(); e.preventDefault(); reportModal({ target: el.dataset.userReport, targetName: el.dataset.name || 'Joueur' }); return; }
  if ((el = t('[data-user-unblock]'))) {
    e.stopPropagation();
    try { safeSet(await api.safetyUnblock(el.dataset.userUnblock)); toast('Joueur débloqué'); render(true); } catch (err) { toast(errMsg(err), true); }
    return;
  }
  if (t('[data-cat-new]')) {
    e.stopPropagation();
    const name = await promptModal('Nouvelle catégorie', '');
    if (name == null || !name.trim()) return;
    try { safeSet((await api.safetyCatCreate(name)).state); render(true); } catch (err) { toast(errMsg(err), true); }
    return;
  }
  if ((el = t('[data-cat-toggle]'))) { e.stopPropagation(); try { safeSet(await api.safetyCatToggle(el.dataset.catToggle)); render(true); } catch (err) { toast(errMsg(err), true); } return; }
  if ((el = t('[data-cat-rename]'))) {
    e.stopPropagation();
    const c = SAFE.priv.cats[el.dataset.catRename];
    const name = await promptModal('Renommer la catégorie', c ? c.name : '');
    if (name == null || !name.trim()) return;
    try { safeSet(await api.safetyCatRename(el.dataset.catRename, name)); render(true); } catch (err) { toast(errMsg(err), true); }
    return;
  }
  if ((el = t('[data-cat-delete]'))) {
    e.stopPropagation();
    if (!await confirmModal('Supprimer la catégorie ?', `Les amis de « ${el.dataset.name} » restent dans ta liste, sans catégorie.`, 'Supprimer')) return;
    try { safeSet(await api.safetyCatDelete(el.dataset.catDelete)); render(true); } catch (err) { toast(errMsg(err), true); }
    return;
  }
  if ((el = t('[data-privacy]'))) {
    e.stopPropagation();
    const k = el.dataset.privacy;
    try { safeSet(await api.safetyPrivacy(k === 'act' ? { act: !SAFE.privacy.act } : { [k]: el.dataset.value })); } catch (err) { toast(errMsg(err), true); }
    render(true);
    return;
  }
  if (t('[data-community]')) {
    e.stopPropagation();
    try { Object.assign(COMM, await api.communitySet(!COMM.on)); if (state.stats) state.stats.community = null; } catch (err) { toast(errMsg(err), true); }
    render(true);
    return;
  }
  if ((el = t('[data-privacy-type]'))) {
    e.stopPropagation();
    const k = el.dataset.privacyType;
    try { safeSet(await api.safetyPrivacy({ type: { id: k, on: SAFE.privacy.types[k] === false } })); } catch (err) { toast(errMsg(err), true); }
    render(true);
    return;
  }
  if (t('[data-goto-privacy]')) { e.stopPropagation(); state.settingsTab = 'privacy'; go('settings'); return; }
  if (t('[data-friends-feed]')) { e.stopPropagation(); state.friendsTab = 'feed'; if (state.view !== 'friends') go('friends'); else render(true); return; }
  if (t('[data-feed-refresh]')) { e.stopPropagation(); FEED.items = FEED.items || null; loadFeed(true); render(true); return; }
  if ((el = t('[data-feed-pick]'))) { e.stopPropagation(); FEED.pick = FEED.pick === el.dataset.feedPick ? null : el.dataset.feedPick; FEED.pickMore = false; render(true); return; }
  if (t('[data-feed-more]')) { e.stopPropagation(); FEED.pickMore = !FEED.pickMore; render(true); return; }
  if ((el = t('[data-feed-react]'))) { e.stopPropagation(); feedReact(el.dataset.key, el.dataset.feedReact); return; }
  if (FEED.pick && !t('.fd-pick')) { FEED.pick = null; FEED.pickMore = false; if (state.view === 'friends') render(true); }
  if ((el = t('[data-report-act]'))) {
    e.stopPropagation();
    const act = el.dataset.reportAct;
    if (act === 'ban' && !await confirmModal(`Bloquer l'accès en ligne de ${el.dataset.name} ?`, 'Ses messages, demandes d\'ami, statut et activité seront refusés par le serveur jusqu\'à ce que tu rétablisses son accès.', 'Bloquer l\'accès')) return;
    try { state.adminReports = await api.adminReportAction(el.dataset.id, act); toast(act === 'ignore' ? 'Signalement ignoré' : act === 'warn' ? 'Avertissement envoyé' : act === 'remove' ? 'Viseur retiré de la galerie' : 'Accès en ligne bloqué'); } catch (err) { toast(errMsg(err), true); }
    render(true);
    return;
  }
  if ((el = t('[data-report-unban]'))) {
    e.stopPropagation();
    try { state.adminReports = await api.adminUnban(el.dataset.reportUnban); toast('Accès rétabli'); } catch (err) { toast(errMsg(err), true); }
    render(true);
    return;
  }
  if (t('[data-report-load]')) { e.stopPropagation(); state.adminReports = undefined; render(true); }
}, true);

/* drag a friend card onto a category (or back onto the rest of the list) */
document.addEventListener('dragstart', (e) => {
  const card = e.target.closest && e.target.closest('.f-card[data-fuid]');
  if (!card) return;
  e.dataTransfer.setData('text/linkgeek-friend', card.dataset.fuid);
  e.dataTransfer.effectAllowed = 'move';
  document.body.classList.add('fc-dragging');
});
document.addEventListener('dragend', () => { document.body.classList.remove('fc-dragging'); document.querySelectorAll('.fc-over').forEach((x) => x.classList.remove('fc-over')); });
document.addEventListener('dragover', (e) => {
  const zone = e.target.closest && e.target.closest('[data-cat-drop]');
  if (!zone || ![...e.dataTransfer.types].includes('text/linkgeek-friend')) return;
  e.preventDefault();
  document.querySelectorAll('.fc-over').forEach((x) => { if (x !== zone) x.classList.remove('fc-over'); });
  zone.classList.add('fc-over');
});
document.addEventListener('drop', async (e) => {
  const zone = e.target.closest && e.target.closest('[data-cat-drop]');
  const uid = e.dataTransfer && e.dataTransfer.getData('text/linkgeek-friend');
  if (!zone || !uid) return;
  e.preventDefault();
  document.body.classList.remove('fc-dragging');
  try { safeSet(await api.safetyFriend(uid, { cat: zone.dataset.catDrop || null })); render(true); } catch (err) { toast(errMsg(err), true); }
});

api.onSafety((s) => { safeSet(s); if (state.view === 'friends' || state.view === 'settings') render(true); });
api.getSafety().then((s) => { safeSet(s); if (state.view === 'friends' || state.view === 'home') render(true); }).catch(() => {});
