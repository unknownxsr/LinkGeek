/* Linkgeek — messagerie entre amis (renderer), inside the Amis page (Discord-like):
 *   left: my status + the list of conversations (friends and groups) · top: the strip of friends ·
 *   center: the conversation (Entrée = envoyer, Maj+Entrée = nouvelle ligne) · right: the friend's profile
 *   or the group's members, then the friends playing right now.
 * A group conversation id is 'g:' + gid; a private one is the friend's uid.
 * Loaded after app.js: uses its state and helpers (esc, toast, errMsg, friendAvatar, fmtAgo, render…).
 * The data lives in src/chat.js (main process).
 *
 * Under a message: reactions (click = add / remove, hover = who), the quoted message of a reply (click =
 * jump to it), « (modifié) », « Message supprimé ». On hover / focus, a small toolbar: réagir, répondre,
 * modifier, épingler, supprimer, signaler. Above the text box: « X est en train d'écrire… », the reply in
 * progress, and in a group the list of members while typing « @ ». « Vu » under my last message read by
 * my friend (private conversations).
 */
const CHAT = { with: null, msgs: [], members: null, state: null, loading: false, sending: false, draft: {}, focus: false, stick: true, scroll: {},
  live: null, reply: null, edit: null, editText: '', pick: null, pickMore: false, pinsOpen: false, ment: null, sel: null, typingAt: 0, typingT: null };
const CHAT_IC = '<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.6c-.5.4-1.3 0-1.3-.6V16A2.5 2.5 0 0 1 4 13.5z"/></svg>';
const GROUP_IC = '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5"/><circle cx="17" cy="9" r="2.6"/><path d="M15.5 14.2c2.6.1 4.6 1.7 5.1 4.6"/></svg>';
const svgIc = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const IC_SMILE = svgIc('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c.9 1.2 2.1 1.8 3.5 1.8s2.6-.6 3.5-1.8"/><path d="M9 9.5h.01M15 9.5h.01"/>');
const IC_REPLY = svgIc('<path d="M9 7 4 12l5 5"/><path d="M4 12h9a7 7 0 0 1 7 7"/>');
const IC_EDIT = svgIc('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>');
const IC_PIN = svgIc('<path d="M9 4h6l-1 6 3 3v2H7v-2l3-3z"/><path d="M12 15v6"/>');
const IC_TRASH = svgIc('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>');
const IC_FLAG = svgIc('<path d="M5 21V4"/><path d="M5 5h11l-2 4 2 4H5"/>');
const IC_BELL = svgIc('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>');
const IC_BELL_OFF = svgIc('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/><path d="M4 4l16 16"/>');
const IC_BLOCK = svgIc('<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>');
const IC_CROSS = svgIc('<path d="m6 6 12 12M18 6 6 18"/>');
const IC_NOTE = svgIc('<path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5"/><path d="M8.5 9h7M8.5 12.5h4"/>');
// the frequent reactions, then « Plus »
const EMOJI_QUICK = ['👍', '❤️', '😂', '😮', '😢', '🔥', '🎉', '👏'];
const EMOJI_MORE = ['😀', '😁', '😅', '🤣', '😊', '😍', '😎', '🤔', '😴', '😭', '😡', '🥳', '🤯', '😱', '🙏', '💪', '👀', '👌', '🤝', '👎', '✅', '❌', '💯', '⭐', '🏆', '🎮', '🕹️', '⚔️', '🛡️', '💀', '👑', '🚀', '💎', '🍀', '☕', '🍕', '🎵', '❓', '❗', '💤'];
const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SEND_IC = '<svg viewBox="0 0 24 24"><path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z"/></svg>';

const isGroupId = (id) => typeof id === 'string' && id.startsWith('g:');
function chatConv(id) { return (CHAT.state && CHAT.state.list.find((x) => x.uid === id)) || null; }
function chatFriend(uid) {
  const f = ((state.friends && state.friends.friends) || []).find((x) => x.uid === uid);
  if (f) return f;
  const c = chatConv(uid);
  return c && !c.group ? { uid, name: c.name, photo: c.photo, state: c.state || 'offline' } : null;
}
function chatAvatar(f, cls = '') {
  if (f && typeof friendAvatar === 'function' && ((state.friends && state.friends.friends) || []).some((x) => x.uid === f.uid)) return friendAvatar(f, cls);
  const n = f && f.name ? f.name : '?';
  if (f && f.photo) return `<span class="ch-av ${cls}"><img src="${esc(f.photo)}" alt="" referrerpolicy="no-referrer"></span>`;
  return `<span class="ch-av ${cls}" style="--h:${hue(n)}">${esc(initials(n))}</span>`;
}
function groupAvatar(c, cls = '') { return `<span class="grp-av ${cls}" style="--h:${hue((c && c.name) || 'g')}">${GROUP_IC}</span>`; }
function myAvatar(cls = '') {
  const p = state.profile || {};
  return chatAvatar({ uid: 'me', name: p.name || 'Moi', photo: p.avatar || null }, cls);
}
const chatTime = (t) => new Date(t).toLocaleTimeString(typeof linkgeekLocale === 'function' ? linkgeekLocale() : 'fr-FR', { hour: '2-digit', minute: '2-digit' });
function chatDay(t) {
  const d = new Date(t), now = new Date();
  const same = (a, b) => a.toDateString() === b.toDateString();
  if (same(d, now)) return "Aujourd'hui";
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (same(d, y)) return 'Hier';
  return d.toLocaleDateString(typeof linkgeekLocale === 'function' ? linkgeekLocale() : 'fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}
function chatStatus(f) {
  if (!f) return '';
  const s = typeof friendState === 'function' ? friendState(f) : f.state;
  if ((s === 'playing' || s === 'dnd') && f.game) return `<span class="${s}">Joue à <b translate="no">${esc(f.game.name)}</b></span>`;
  return `<span class="${esc(s)}">${esc((STATUS[s] || STATUS.offline).label)}</span>`;
}

/* ---------------- top bar button + badge ---------------- */
function chatBadge() {
  const b = document.getElementById('chat-count');
  if (!b) return;
  const n = CHAT.state ? CHAT.state.unread : 0;
  b.textContent = n > 9 ? '9+' : n || '';
  b.classList.toggle('on', n > 0);
}

/* ---------------- Amis page: left list of conversations ---------------- */
function chatDmList() {
  const st = CHAT.state;
  if (!st) return '<div class="am-empty"><span class="spinner"></span></div>';
  if (!st.list.length) return '<div class="am-empty">Ajoute des amis avec leur code ami pour leur écrire.</div>';
  const cur = state.friendsTab === 'chat' ? CHAT.with : null;
  return st.list.map((c) => {
    const f = c.group ? null : (chatFriend(c.uid) || c);
    let sub;
    if (c.last) sub = `${c.last.mine ? '<span>Toi : </span>' : c.group && c.last.from ? `<span translate="no">${esc(c.last.from)} : </span>` : ''}<span translate="no">${esc(typeof xhChatPlain === 'function' ? xhChatPlain(c.last.text) : c.last.text)}</span>`;
    else sub = c.group ? `${c.members.length} membres` : chatStatus(f);
    return `<button class="am-dm ${cur === c.uid ? 'on' : ''} ${c.unread ? 'unread' : ''}" data-chat-open="${esc(c.uid)}">
      ${c.group ? groupAvatar(c) : chatAvatar(f)}
      <span class="am-dm-i"><b translate="no">${esc(c.group ? c.name : (f && f.name) || c.name)}</b><small>${sub}</small></span>
      ${c.muted ? `<i class="am-dm-mute" title="En sourdine">${IC_BELL_OFF}</i>` : ''}${c.unread ? '<i class="chp-dot"></i>' : ''}
    </button>`;
  }).join('');
}

/* ---------------- Amis page: the conversation ---------------- */
function chatCenter() {
  const st = CHAT.state;
  if (!st || !st.signedIn) return '<div class="am-hello"><span class="spinner"></span></div>';
  const c = CHAT.with ? chatConv(CHAT.with) : null;
  if (!CHAT.with || !c) {
    return `<div class="am-hello">${CHAT_IC}<b>Tes messages</b><span>Choisis une discussion à gauche, ou clique sur un ami en haut pour lui écrire.</span>
      <button class="btn-play sm" data-group-new>${GROUP_IC}Créer un groupe</button></div>`;
  }
  const live = chatLive();
  const pinBtn = `<button class="ghost am-ic ${CHAT.pinsOpen ? 'on' : ''}" data-chat-pins title="Messages épinglés" aria-expanded="${CHAT.pinsOpen}">${IC_PIN}${live.pins.length ? `<b>${live.pins.length}</b>` : ''}</button>`;
  const muteBtn = `<button class="ghost am-ic ${c.muted ? 'on' : ''}" data-chat-mute="${esc(c.uid)}" title="${c.muted ? 'Réactiver les notifications' : 'Mettre en sourdine'}" aria-pressed="${!!c.muted}">${c.muted ? IC_BELL_OFF : IC_BELL}</button>`;
  let head;
  if (c.group) {
    head = `<div class="am-ch-head">${groupAvatar(c, 'md')}<span class="am-who"><b translate="no">${esc(c.name)}</b><span>${c.members.length} membres${c.mine ? ' · tu l\'as créé' : ''}</span></span>
      <span class="am-ch-btns">${pinBtn}${muteBtn}<button class="ghost" data-group-add="${esc(c.uid)}">➕ Ajouter</button>${c.mine ? `<button class="ghost" data-group-rename="${esc(c.uid)}">✏️ Renommer</button>` : ''}<button class="ghost" data-group-leave="${esc(c.uid)}">🚪 Quitter</button></span></div>`;
  } else {
    const f = chatFriend(c.uid) || c;
    head = `<div class="am-ch-head">${chatAvatar(f)}<span class="am-who"><b translate="no">${esc(f.name)}</b>${c.stranger ? '<span>Pas dans tes amis</span>' : chatStatus(f)}</span>
      <span class="am-ch-btns">${pinBtn}${muteBtn}${c.stranger ? '' : `<button class="ghost" data-soc-invite="${esc(c.uid)}">🎮 Inviter</button><button class="ghost" data-soc-duel="${esc(c.uid)}">⚔️ Défier</button><button class="ghost" data-friend-open="${esc(c.uid)}">👤 Profil</button>`}</span></div>`;
  }
  const reply = CHAT.reply ? `<div class="am-replybar"><span class="am-replybar-l">Réponse à</span><b translate="no">${esc(CHAT.reply.name)}</b><span class="am-replybar-t" translate="no">${esc(typeof xhChatPlain === 'function' ? xhChatPlain(CHAT.reply.text) : CHAT.reply.text)}</span><button type="button" class="am-x2" data-reply-cancel title="Annuler la réponse" aria-label="Annuler la réponse">${IC_CROSS}</button></div>` : '';
  return `<div class="am-chat">${head}${CHAT.pinsOpen ? chatPinsHtml(c, live) : ''}
    <div class="am-msgs" id="chat-msgs">${chatMsgsHtml(c)}</div>
    <div class="am-typing" id="chat-typing" aria-live="polite">${chatTypingHtml()}</div>
    ${reply}
    <form class="am-form ${CHAT.reply ? 'has-reply' : ''}" id="chat-form">
      <div class="am-ment" id="chat-ment" role="listbox" aria-label="Mentionner un membre" hidden></div>
      <textarea id="chat-input" rows="1" maxlength="${st.max || 500}" placeholder="${c.group ? 'Écris au groupe… (@ pour mentionner)' : `Envoyer un message à ${esc((chatFriend(c.uid) || c).name)}`}" spellcheck="true"></textarea>
      <span class="am-count" id="chat-countc"></span>
      <button class="am-send" type="submit" aria-label="Envoyer" title="Envoyer (Entrée)">${SEND_IC}</button>
    </form></div>`;
}

/** Live data of the open conversation (src/chat.js liveState): who is typing, « vu », pinned messages. */
function chatLive() {
  const l = CHAT.live && CHAT.live.conv === CHAT.with ? CHAT.live : null;
  return l || { conv: CHAT.with, typing: [], seen: 0, pins: [], canPin: false };
}
function chatTypingHtml() {
  const who = chatLive().typing.filter((t) => t.until > Date.now());
  if (!who.length) return '';
  const names = who.slice(0, 2).map((t) => { const f = chatFriend(t.uid); return `<b translate="no">${esc(f ? f.name : t.name)}</b>`; });
  const dots = '<i class="am-dots" aria-hidden="true"><i></i><i></i><i></i></i>';
  if (who.length === 1) return `${dots}${names[0]}<span>est en train d'écrire…</span>`;
  if (who.length === 2) return `${dots}${names[0]}<span>et</span>${names[1]}<span>sont en train d'écrire…</span>`;
  return `${dots}<span>Plusieurs personnes sont en train d'écrire…</span>`;
}
/** Only the « écrit… » line changes: no full render (the text box keeps its caret). */
function chatTypingUpdate() {
  const el = document.getElementById('chat-typing');
  if (el) el.innerHTML = chatTypingHtml();
  clearTimeout(CHAT.typingT);
  const next = chatLive().typing.map((t) => t.until - Date.now()).filter((ms) => ms > 0);
  if (next.length) CHAT.typingT = setTimeout(chatTypingUpdate, Math.min(...next) + 60);
}
function chatPinsHtml(c, live) {
  const max = (CHAT.state && CHAT.state.pinMax) || 20;
  const rows = live.pins.map((p) => `<div class="am-pin"><button class="am-pin-b" data-msg-jump="${esc(p.id)}" title="Aller au message"><b translate="no">${esc(p.name)}</b><small>${esc(chatDay(p.at))} · ${esc(chatTime(p.at))}</small><span translate="no">${esc(p.text)}</span></button>
    ${live.canPin ? `<button class="am-x2" data-msg-pin="${esc(p.id)}" data-on="0" title="Retirer des épinglés" aria-label="Retirer des épinglés">${IC_CROSS}</button>` : ''}</div>`).join('');
  return `<div class="am-pins" role="dialog" aria-label="Messages épinglés"><div class="am-pins-h"><b>Épinglés</b><small>${live.pins.length}/${max}</small></div>
    ${rows || `<div class="am-empty">${live.canPin ? 'Aucun message épinglé. Survole un message et clique sur l\'épingle.' : 'Aucun message épinglé. Seul le créateur du groupe peut épingler.'}</div>`}</div>`;
}

/** Text of a message: escaped, with the @mentions of a group highlighted. */
function chatTextHtml(m) {
  const h = esc(m.text);
  if (!m.mentions || !m.mentions.length) return h;
  const names = [...m.mentions].sort((a, b) => b.length - a.length).map((n) => escRe(esc('@' + n)));
  return h.replace(new RegExp('(' + names.join('|') + ')', 'gi'), '<mark class="am-at">$1</mark>');
}
function chatPickHtml(id) {
  const btn = (e) => `<button data-react="${esc(e)}" data-mid="${esc(id)}" translate="no">${e}</button>`;
  return `<div class="am-pick" role="dialog" aria-label="Choisir une réaction"><div class="am-pick-q">${EMOJI_QUICK.map(btn).join('')}<button class="am-pick-more" data-pick-more aria-expanded="${CHAT.pickMore}">${CHAT.pickMore ? 'Moins' : 'Plus'}</button></div>
    ${CHAT.pickMore ? `<div class="am-pick-g">${EMOJI_MORE.map(btn).join('')}</div>` : ''}</div>`;
}

function chatMsgsHtml(c) {
  if (CHAT.loading && !CHAT.msgs.length) return '<div class="am-hello"><span class="spinner"></span></div>';
  if (!CHAT.msgs.length) {
    return `<div class="am-hello">${c.group ? groupAvatar(c, 'lg') : chatAvatar(chatFriend(c.uid) || c, 'lg')}<b translate="no">${esc(c.name)}</b><span>Dis bonjour 👋 Les messages sont gardés 1 semaine.</span></div>`;
  }
  const me = state.profile || {};
  const live = chatLive();
  const pinned = new Set(live.pins.map((p) => p.id));
  // « Vu »: under my last message that my friend has read
  const seenMsg = !c.group && live.seen ? [...CHAT.msgs].reverse().find((m) => m.mine && !m.pending && !m.del && m.at <= live.seen) : null;
  const lastTheirs = [...CHAT.msgs].reverse().find((m) => !m.mine);
  const showSeen = seenMsg && (!lastTheirs || lastTheirs.at < seenMsg.at) ? seenMsg.id : null;
  let lastDay = '';
  return CHAT.msgs.map((m, i) => {
    const day = chatDay(m.at);
    const sep = day !== lastDay ? `<div class="chp-day">${esc(day)}</div>` : '';
    const prev = CHAT.msgs[i - 1];
    const who = m.mine ? 'me' : (m.from || c.uid);
    const prevWho = prev ? (prev.mine ? 'me' : (prev.from || c.uid)) : null;
    const head = sep || !prev || prevWho !== who || m.at - prev.at > 5 * 60000 || !!m.re;
    lastDay = day;
    let name, av;
    if (m.mine) { name = me.name || 'Moi'; av = myAvatar(); }
    else if (c.group) { const f = chatFriend(m.from); name = f ? f.name : (m.name || 'Joueur'); av = chatAvatar(f || { uid: m.from, name }); }
    else { const f = chatFriend(c.uid) || c; name = f.name; av = chatAvatar(f); }
    const id = esc(m.id);
    const plain = m.pending || m.del || m.blocked;
    const xh = !plain && CHAT.edit !== m.id && typeof xhChatCard === 'function' ? xhChatCard(m.text, m.mine) : '';
    let body;
    if (m.blocked) body = '<p class="am-del">Message d\'un joueur bloqué</p>';
    else if (m.del) body = '<p class="am-del">Message supprimé</p>';
    else if (CHAT.edit === m.id) body = `<div class="am-edit"><textarea id="chat-edit" rows="1" maxlength="${(CHAT.state && CHAT.state.max) || 500}" aria-label="Modifier le message"></textarea><small>Entrée pour enregistrer · Échap pour annuler</small></div>`;
    else if (xh) body = xh;
    else body = `<p><span translate="no">${chatTextHtml(m)}</span>${m.edited ? ' <small class="am-ed">(modifié)</small>' : ''}</p>`;
    const quote = m.re && !plain ? `<button class="am-re" data-msg-jump="${esc(m.re.id)}" title="Aller au message d'origine"><b translate="no">${esc(m.re.name)}</b><span translate="no">${esc(typeof xhChatPlain === 'function' ? xhChatPlain(m.re.text) : m.re.text)}</span></button>` : '';
    const rx = !plain && m.reacts && m.reacts.length ? `<div class="am-rx">${m.reacts.map((r) => `<button class="am-r ${r.mine ? 'on' : ''}" data-react="${esc(r.e)}" data-mid="${id}" title="${esc(r.who.join(', '))}" aria-pressed="${!!r.mine}"><span translate="no">${esc(r.e)}</span><b>${r.n}</b></button>`).join('')}<button class="am-r add" data-msg-react="${id}" title="Ajouter une réaction" aria-label="Ajouter une réaction">${IC_SMILE}</button></div>` : '';
    const canDel = m.mine || (c.group && c.mine);
    const tool = (attr, label, ic, cls = '') => `<button class="${cls}" ${attr}="${id}" title="${label}" aria-label="${label}">${ic}</button>`;
    const tools = plain || CHAT.edit === m.id ? '' : `<div class="am-tools" role="toolbar" aria-label="Actions du message">
      ${tool('data-msg-react', 'Ajouter une réaction', IC_SMILE)}${tool('data-msg-reply', 'Répondre', IC_REPLY)}${m.mine && !xh ? tool('data-msg-edit', 'Modifier', IC_EDIT) : ''}${live.canPin ? tool('data-msg-pin', pinned.has(m.id) ? 'Retirer des épinglés' : 'Épingler', IC_PIN, pinned.has(m.id) ? 'on' : '') : ''}${canDel ? tool('data-msg-del', 'Supprimer', IC_TRASH, 'danger') : ''}${m.mine ? '' : tool('data-msg-report', 'Signaler', IC_FLAG)}</div>`;
    return `${sep}<div class="am-msg ${head ? 'head' : ''} ${m.mine ? 'mine' : ''} ${m.pending ? 'pending' : ''} ${m.mentionMe ? 'mention' : ''} ${CHAT.pick === m.id ? 'picking' : ''} ${CHAT.flash && CHAT.flash.id === m.id && CHAT.flash.until > Date.now() ? 'flash' : ''}" id="m-${id}" data-at="${esc(chatTime(m.at))}">
      ${head ? av : `<small class="am-t">${esc(chatTime(m.at))}</small>`}
      <div class="am-mc">${quote}${head ? `<div class="am-mn"><b translate="no">${esc(name)}</b><small>${esc(chatTime(m.at))}</small>${pinned.has(m.id) ? `<i class="am-pinned" title="Message épinglé">${IC_PIN}</i>` : ''}</div>` : ''}${body}${rx}${showSeen === m.id ? '<small class="am-seen">Vu</small>' : ''}</div>
      ${tools}${CHAT.pick === m.id ? chatPickHtml(m.id) : ''}
    </div>`;
  }).join('');
}

/* ---------------- Amis page: right column ---------------- */
function chatAside(list) {
  let top = '';
  const c = state.friendsTab === 'chat' && CHAT.with ? chatConv(CHAT.with) : null;
  if (c && c.group) {
    top = `<div class="am-box"><div class="am-box-h">Membres · ${c.members.length}</div>
      ${c.members.map((m) => `<div class="am-mem">${m.me ? myAvatar() : chatAvatar(m)}<span><b translate="no">${esc(m.name)}${m.uid === c.owner ? ' <i title="Créateur du groupe">👑</i>' : ''}</b>${m.me ? '<small>Toi</small>' : m.friend ? `<small>${chatStatus(m)}</small>` : '<small>Pas dans tes amis</small>'}</span>
        ${!m.me && !m.friend ? `<button class="am-x" data-chat-meet="${esc(m.uid)}" data-name="${esc(m.name)}" data-photo="${esc(m.photo || '')}" title="Envoyer un message">${CHAT_IC}</button>` : ''}
        ${c.mine && !m.me ? `<button class="am-x" data-group-kick="${esc(m.uid)}" data-gid="${esc(c.uid)}" data-name="${esc(m.name)}" title="Retirer du groupe">✕</button>` : ''}</div>`).join('')}
      <button class="ghost am-wide" data-group-add="${esc(c.uid)}">➕ Ajouter des amis</button></div>`;
  } else if (c) {
    const f = chatFriend(c.uid);
    if (f) {
      const card = f.card || {};
      const ban = f.customBanner || card.banner || (f.game && f.game.cover) || null;
      const since = f.joinedAt ? new Date(f.joinedAt).toLocaleDateString(typeof linkgeekLocale === 'function' ? linkgeekLocale() : 'fr-FR', { month: 'long', year: 'numeric' }) : '';
      top = `<div class="am-box am-prof">
        <div class="am-ban" style="${ban ? `background-image:url('${esc(ban)}')` : `--h:${hue(f.name)}`}"></div>
        <div class="am-prof-b">${friendAvatar(f, 'xl')}
          <div class="f-name"><b>${esc(f.name)}</b>${levelBadge(f.level || 1, 'xs')}${f.admin ? adminTag() : ''}</div>
          <div class="am-prof-st">${chatStatus(f)}</div>
          ${since ? `<small class="am-since">Membre depuis ${esc(since)}</small>` : ''}
          ${card.totalHours != null || card.ach || card.games != null ? `<div class="am-kv">
            ${card.totalHours != null ? `<div><b>${esc(fmtHours((Number(card.totalHours) || 0) * 3600))}</b><span>de jeu</span></div>` : ''}
            ${card.ach ? `<div><b>${Number(card.ach.unlocked) || 0}/${Number(card.ach.total) || 0}</b><span>succès</span></div>` : ''}
            ${card.games != null ? `<div><b>${Number(card.games) || 0}</b><span>jeux</span></div>` : ''}</div>` : ''}
          ${f.note ? `<div class="am-note"><small>Note privée</small><p translate="no">${esc(f.note)}</p></div>` : ''}
          <button class="ghost am-wide" data-friend-open="${esc(f.uid)}">Voir le profil</button>
          <div class="am-prof-acts"><button class="ghost" data-friend-priv="${esc(f.uid)}">${IC_NOTE}Surnom et note</button><button class="ghost" data-user-report="${esc(f.uid)}" data-name="${esc(f.realName || f.name)}">${IC_FLAG}Signaler</button><button class="ghost danger" data-user-block="${esc(f.uid)}" data-name="${esc(f.realName || f.name)}" data-photo="${esc(f.photo || '')}">${IC_BLOCK}Bloquer</button></div>
        </div></div>`;
    } else {
      // a player who is not my friend (they wrote to me, or a member of one of my groups)
      top = `<div class="am-box am-prof"><div class="am-ban" style="--h:${hue(c.name)}"></div>
        <div class="am-prof-b">${chatAvatar(c, 'xl')}<div class="f-name"><b translate="no">${esc(c.name)}</b></div><div class="am-prof-st"><span>Pas dans tes amis</span></div>
          <div class="am-prof-acts"><button class="ghost" data-user-report="${esc(c.uid)}" data-name="${esc(c.name)}">${IC_FLAG}Signaler</button><button class="ghost danger" data-user-block="${esc(c.uid)}" data-name="${esc(c.name)}" data-photo="${esc(c.photo || '')}">${IC_BLOCK}Bloquer</button></div>
        </div></div>`;
    }
  }
  const playing = (list || []).filter((f) => f.game && f.state !== 'offline').sort((a, b) => (a.since || 0) - (b.since || 0));
  return `${top}
    <div class="am-lab"><span>En jeu maintenant</span></div>
    ${playing.length ? playing.map((f) => `<button class="am-play" data-chat-open="${esc(f.uid)}">
      <span class="am-play-t">${friendAvatar(f)}<span><b>${esc(f.name)}</b><small>${esc(f.since ? fmtSince(f.since) : '')}</small></span></span>
      <span class="am-play-g">${f.game.cover ? `<img src="${esc(f.game.cover)}" alt="" referrerpolicy="no-referrer">` : '<i></i>'}<span><b translate="no">${esc(f.game.name)}</b><small>${esc(SOURCES[f.game.source] ? SOURCES[f.game.source].label : '')}</small></span></span>
    </button>`).join('') : '<div class="am-empty">Aucun ami ne joue en ce moment.</div>'}`;
}

/* ---------------- keeping the page state across re-renders ---------------- */
const KEEP_SCROLL = ['#chat-msgs', '#am-dms', '#am-act', '.am-pane', '.am-strip-l'];
function chatBeforeRender() {
  if (state.view !== 'friends') return;
  const ta = document.getElementById('chat-input');
  if (ta && CHAT.with) { CHAT.draft[CHAT.with] = ta.value; CHAT.focus = document.activeElement === ta; CHAT.sel = CHAT.focus ? [ta.selectionStart, ta.selectionEnd] : null; }
  const ed = document.getElementById('chat-edit');
  if (ed) CHAT.editText = ed.value;
  const box = document.getElementById('chat-msgs');
  CHAT.stick = !box || box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  CHAT.scroll = {};
  for (const sel of KEEP_SCROLL) { const el = document.querySelector(sel); if (el) CHAT.scroll[sel] = [el.scrollTop, el.scrollLeft]; }
}
function chatAfterRender() {
  if (state.view !== 'friends') return;
  for (const sel of KEEP_SCROLL) { const el = document.querySelector(sel); const v = CHAT.scroll[sel]; if (el && v) { el.scrollTop = v[0]; el.scrollLeft = v[1]; } }
  const box = document.getElementById('chat-msgs');
  if (box && CHAT.stick) box.scrollTop = box.scrollHeight;
  // the reaction picker opens upwards when it would leave the list
  const pk = box && box.querySelector('.am-pick');
  if (pk && pk.getBoundingClientRect().bottom > box.getBoundingClientRect().bottom - 4) pk.classList.add('up');
  const ta = document.getElementById('chat-input');
  if (ta) {
    ta.value = CHAT.draft[CHAT.with] || '';
    chatAutosize(ta);
    if (CHAT.focus && !CHAT.edit) { ta.focus(); const [a, b] = CHAT.sel || [ta.value.length, ta.value.length]; ta.setSelectionRange(Math.min(a, ta.value.length), Math.min(b, ta.value.length)); }
    if (CHAT.ment && document.activeElement === ta) chatMentionUpdate(ta); // the @ list survives a redraw
  }
  const ed = document.getElementById('chat-edit');
  if (ed) { ed.value = CHAT.editText; ed.style.height = 'auto'; ed.style.height = Math.min(160, ed.scrollHeight) + 'px'; ed.focus(); ed.setSelectionRange(ed.value.length, ed.value.length); }
  chatTypingUpdate();
}
function chatRefresh() { if (state.view === 'friends') render(true); }
function chatAutosize(ta) {
  ta.style.height = 'auto';
  ta.style.height = Math.min(160, ta.scrollHeight) + 'px';
  const c = document.getElementById('chat-countc');
  const max = (CHAT.state && CHAT.state.max) || 500;
  if (c) { const left = max - ta.value.length; c.textContent = left < 60 ? `${left}` : ''; }
}

/* ---------------- opening / sending ---------------- */
async function chatOpenConv(id) {
  state.friendsTab = 'chat';
  if (CHAT.with !== id) { CHAT.with = id; CHAT.msgs = []; CHAT.members = null; CHAT.live = null; CHAT.reply = null; CHAT.edit = null; CHAT.pick = null; CHAT.pinsOpen = false; CHAT.ment = null; }
  CHAT.loading = true; CHAT.stick = true; CHAT.focus = true;
  if (state.view !== 'friends') go('friends'); else render(true);
  try {
    const r = await api.chatOpen(id);
    if (CHAT.with !== id) return;
    CHAT.msgs = r.messages; CHAT.members = r.members || null; CHAT.live = r.live || CHAT.live;
  } catch (e) { toast(errMsg(e), true); }
  CHAT.loading = false;
  CHAT.stick = true;
  if (CHAT.with === id) chatRefresh();
}
/** The 💬 button of the top bar (and older callers): the Amis page, on the last conversation. */
async function chatOpenPanel(id) {
  if (!CHAT.state) { try { CHAT.state = await api.getChat(); } catch { /* offline */ } }
  if (id) return chatOpenConv(id);
  const unread = CHAT.state && CHAT.state.list.find((c) => c.unread);
  const last = CHAT.with || (unread && unread.uid) || (CHAT.state && CHAT.state.list.find((c) => c.last) || {}).uid;
  if (last) return chatOpenConv(last);
  state.friendsTab = 'chat';
  if (state.view !== 'friends') go('friends'); else render(true);
}
async function chatReload() {
  if (!CHAT.with) return;
  const id = CHAT.with;
  try {
    const r = await api.chatOpen(id);
    if (CHAT.with !== id) return;
    const pending = CHAT.msgs.filter((m) => m.pending);
    CHAT.msgs = [...r.messages, ...pending];
    CHAT.members = r.members || null;
    if (r.live) CHAT.live = r.live;
    if (CHAT.edit && !r.messages.some((m) => m.id === CHAT.edit && !m.del)) CHAT.edit = null;
    chatRefresh();
  } catch { /* keep what is shown */ }
}
function chatClose() {
  CHAT.with = null;
  api.chatClose().catch(() => {});
}
async function chatSend() {
  const ta = document.getElementById('chat-input');
  if (!ta || !CHAT.with || CHAT.sending) return;
  const text = ta.value.trim();
  if (!text) return;
  const id = CHAT.with;
  const re = CHAT.reply;
  const tmp = { id: 'tmp' + Date.now(), mine: true, text, at: Date.now(), pending: true };
  CHAT.msgs.push(tmp);
  CHAT.reply = null; CHAT.ment = null;
  CHAT.draft[id] = '';
  ta.value = '';
  CHAT.sending = true; CHAT.stick = true; CHAT.focus = true;
  chatRefresh();
  try {
    const m = await api.chatSend(id, text, { re: re ? re.id : null });
    const i = CHAT.msgs.indexOf(tmp);
    if (i >= 0) CHAT.msgs[i] = m;
  } catch (e) {
    CHAT.msgs = CHAT.msgs.filter((x) => x !== tmp);
    CHAT.draft[id] = text;
    CHAT.reply = re;
    toast(errMsg(e), true);
  }
  CHAT.sending = false;
  if (CHAT.with === id) chatRefresh();
}

/* ---------------- reactions, replies, edit, delete, pins ---------------- */
function chatMsg(id) { return CHAT.msgs.find((m) => m.id === id) || null; }
function chatMsgName(m) {
  if (m.mine) return (state.profile && state.profile.name) || 'Moi';
  const f = chatFriend(m.from);
  return f ? (f.realName || f.name) : (m.name || 'Joueur');
}
async function chatReact(mid, emoji) {
  const m = chatMsg(mid);
  if (!m || !CHAT.with) return;
  const cur = (m.reacts || []).find((r) => r.e === emoji);
  const on = !(cur && cur.mine);
  // shown at once, then confirmed by the server
  m.reacts = m.reacts || [];
  if (on) { if (cur) { cur.n++; cur.mine = true; cur.who = ['Toi', ...cur.who]; } else m.reacts.push({ e: emoji, n: 1, mine: true, who: ['Toi'] }); }
  else { cur.n--; cur.mine = false; cur.who = cur.who.filter((w) => w !== 'Toi'); m.reacts = m.reacts.filter((r) => r.n > 0); }
  CHAT.pick = null; CHAT.pickMore = false;
  chatRefresh();
  try { await api.chatReact(CHAT.with, mid, emoji, on); } catch (e) { toast(errMsg(e), true); chatReload(); }
}
function chatJump(mid) {
  const el = document.getElementById('m-' + mid);
  if (!el) { toast('Ce message est trop ancien pour être affiché', true); return; }
  CHAT.pinsOpen = false;
  const open = document.querySelector('.am-pins');
  if (open) open.remove();
  el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  CHAT.flash = { id: mid, until: Date.now() + 1300 }; // kept if the list is redrawn meanwhile
  el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
}
async function chatEditSave() {
  const ed = document.getElementById('chat-edit');
  const mid = CHAT.edit;
  if (!ed || !mid) return;
  const text = ed.value.trim();
  const m = chatMsg(mid);
  if (!text) { toast('Écris un message', true); return; }
  CHAT.edit = null;
  if (m && text !== m.text) {
    const old = m.text; m.text = text; m.edited = true;
    chatRefresh();
    try { await api.chatEdit(CHAT.with, mid, text); chatReload(); } catch (e) { m.text = old; toast(errMsg(e), true); chatRefresh(); }
  } else chatRefresh();
}
/** The list of members shown while typing « @… » in a group. */
function chatMentionUpdate(ta) {
  const box = document.getElementById('chat-ment');
  const c = CHAT.with ? chatConv(CHAT.with) : null;
  const hide = () => { CHAT.ment = null; if (box) { box.hidden = true; box.innerHTML = ''; } };
  if (!box || !c || !c.group) return hide();
  const before = ta.value.slice(0, ta.selectionStart);
  const hit = /(^|\s)@([^\s@]{0,30})$/.exec(before);
  if (!hit) return hide();
  const q = hit[2].toLowerCase();
  const items = c.members.filter((m) => !m.me && m.name && m.name.toLowerCase().includes(q)).sort((a, b) => Number(b.name.toLowerCase().startsWith(q)) - Number(a.name.toLowerCase().startsWith(q))).slice(0, 6);
  if (!items.length) return hide();
  const idx = CHAT.ment ? Math.min(CHAT.ment.idx, items.length - 1) : 0;
  CHAT.ment = { start: before.length - hit[2].length - 1, items, idx };
  box.hidden = false;
  box.innerHTML = items.map((m, i) => `<button type="button" role="option" aria-selected="${i === idx}" class="${i === idx ? 'on' : ''}" data-ment="${i}">${chatAvatar(m)}<b translate="no">${esc(m.name)}</b></button>`).join('');
}
function chatMentionPick(i) {
  const ta = document.getElementById('chat-input');
  const mt = CHAT.ment;
  if (!ta || !mt || !mt.items[i]) return;
  const end = ta.selectionStart;
  const ins = '@' + mt.items[i].name + ' ';
  ta.value = ta.value.slice(0, mt.start) + ins + ta.value.slice(end);
  const pos = mt.start + ins.length;
  ta.focus(); ta.setSelectionRange(pos, pos);
  CHAT.draft[CHAT.with] = ta.value;
  chatMentionUpdate(ta);
  chatAutosize(ta);
}

/* ---------------- my status (Amis → my card) ---------------- */
async function setMyStatus(k) {
  const s = state.settings || {};
  const cur = s.dnd || 'competitive';
  let prev = null; try { prev = localStorage.getItem('lg-dnd-prev'); } catch { /* ignore */ }
  const calm = cur === 'always' ? (prev && prev !== 'always' ? prev : 'competitive') : cur;
  let patch;
  if (k === 'dnd') { if (cur !== 'always') { try { localStorage.setItem('lg-dnd-prev', cur); } catch { /* ignore */ } } patch = { invisible: false, dnd: 'always' }; }
  else if (k === 'invisible') patch = { invisible: true, dnd: calm };
  else patch = { invisible: false, dnd: calm };
  state.statusMenu = false;
  try {
    state.settings = await api.setSettings(patch);
    state.dnd = state.settings.dndActive;
    if (typeof updateDndMoon === 'function') updateDndMoon();
  } catch (e) { toast(errMsg(e), true); }
  render(true);
}

/* ---------------- groups ---------------- */
function groupModal(gid) {
  const friends = ((state.friends && state.friends.friends) || []).slice().sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const c = gid ? chatConv(gid) : null;
  const inGroup = new Set(c ? c.members.map((m) => m.uid) : []);
  const pick = friends.filter((f) => !inGroup.has(f.uid));
  const max = ((CHAT.state && CHAT.state.groupMax) || 10) - (c ? c.members.length : 1);
  const root = $('#modal-root');
  if (!pick.length) { toast(c ? 'Tous tes amis sont déjà dans ce groupe' : 'Ajoute d\'abord des amis pour créer un groupe', true); return; }
  root.innerHTML = `<div class="modal-bg"><div class="modal grp-modal">
    <h2>${GROUP_IC}${c ? 'Ajouter au groupe' : 'Créer un groupe'}</h2>
    ${c ? '' : '<input id="grp-name" maxlength="40" placeholder="Nom du groupe (facultatif)" autocomplete="off">'}
    <p class="grp-hint">Choisis jusqu'à ${max} ami${max > 1 ? 's' : ''}.</p>
    <div class="grp-list">${pick.map((f) => `<label class="grp-row">${friendAvatar(f)}<span><b>${esc(f.name)}</b><small>${chatStatus(f)}</small></span><input type="checkbox" value="${esc(f.uid)}"></label>`).join('')}</div>
    <div class="row"><button class="ghost" data-m="cancel">Annuler</button><button class="primary" data-m="ok">${c ? 'Ajouter' : 'Créer le groupe'}</button></div>
  </div></div>`;
  const close = () => { root.innerHTML = ''; root.onclick = null; root.onchange = null; };
  root.onchange = () => {
    const boxes = [...root.querySelectorAll('.grp-list input')];
    const n = boxes.filter((b) => b.checked).length;
    boxes.forEach((b) => { b.disabled = !b.checked && n >= max; });
  };
  root.onclick = async (e) => {
    const m = e.target.closest('[data-m]');
    if (!m) { if (e.target.classList.contains('modal-bg')) close(); return; }
    if (m.dataset.m !== 'ok') return close();
    const uids = [...root.querySelectorAll('.grp-list input:checked')].map((b) => b.value);
    if (!uids.length) { toast('Choisis au moins un ami', true); return; }
    m.disabled = true;
    try {
      if (c) { await api.chatGroupAdd(c.uid, uids); close(); toast('Ajouté au groupe'); chatReload(); }
      else {
        const name = (($('#grp-name') || {}).value || '').trim();
        const id = await api.chatGroupCreate(name, uids);
        close(); toast('Groupe créé 🎉');
        CHAT.state = await api.getChat().catch(() => CHAT.state);
        chatOpenConv(id);
      }
    } catch (err) { m.disabled = false; toast(errMsg(err), true); }
  };
}

/* ---------------- events ---------------- */
document.addEventListener('click', async (e) => {
  if (e.target.closest('#chat-btn')) { chatOpenPanel(); return; }
  if (state.statusMenu && !e.target.closest('.am-menu,[data-status-menu]')) { state.statusMenu = false; render(true); }
  // messages: reactions, reply, edit, pin, delete, report
  const pk = e.target.closest('[data-msg-react]');
  if (pk) { e.stopPropagation(); const id = pk.dataset.msgReact; CHAT.pick = CHAT.pick === id ? null : id; CHAT.pickMore = false; chatRefresh(); return; }
  if (e.target.closest('[data-pick-more]')) { e.stopPropagation(); CHAT.pickMore = !CHAT.pickMore; chatRefresh(); return; }
  const rc = e.target.closest('[data-react][data-mid]');
  if (rc) { e.stopPropagation(); chatReact(rc.dataset.mid, rc.dataset.react); return; }
  if (CHAT.pick && !e.target.closest('.am-pick')) { CHAT.pick = null; CHAT.pickMore = false; chatRefresh(); }
  const rp = e.target.closest('[data-msg-reply]');
  if (rp) {
    e.stopPropagation();
    const m = chatMsg(rp.dataset.msgReply);
    if (m) { CHAT.reply = { id: m.id, name: m.mine ? ((state.profile && state.profile.name) || 'Moi') : ((chatFriend(m.from || CHAT.with) || {}).name || m.name || 'Joueur'), text: m.text.replace(/\s+/g, ' ').slice(0, 80) }; CHAT.focus = true; CHAT.edit = null; chatRefresh(); }
    return;
  }
  if (e.target.closest('[data-reply-cancel]')) { e.stopPropagation(); CHAT.reply = null; CHAT.focus = true; chatRefresh(); return; }
  const ed = e.target.closest('[data-msg-edit]');
  if (ed) { e.stopPropagation(); const m = chatMsg(ed.dataset.msgEdit); if (m) { CHAT.edit = m.id; CHAT.editText = m.text; chatRefresh(); } return; }
  const jp = e.target.closest('[data-msg-jump]');
  if (jp) { e.stopPropagation(); chatJump(jp.dataset.msgJump); return; }
  const pn = e.target.closest('[data-msg-pin]');
  if (pn) {
    e.stopPropagation();
    const mid = pn.dataset.msgPin;
    const on = pn.dataset.on ? pn.dataset.on === '1' : !chatLive().pins.some((p) => p.id === mid);
    try { await api.chatPin(CHAT.with, mid, on); toast(on ? 'Message épinglé' : 'Retiré des épinglés'); } catch (err) { toast(errMsg(err), true); }
    return;
  }
  const dl = e.target.closest('[data-msg-del]');
  if (dl) {
    e.stopPropagation();
    const m = chatMsg(dl.dataset.msgDel);
    if (!m || !await confirmModal('Supprimer ce message ?', m.mine ? 'Il sera remplacé par « Message supprimé » pour tout le monde.' : 'Tu as créé ce groupe : le message sera remplacé par « Message supprimé » pour tout le monde.', 'Supprimer')) return;
    try { await api.chatDelete(CHAT.with, m.id); chatReload(); } catch (err) { toast(errMsg(err), true); }
    return;
  }
  const rpt = e.target.closest('[data-msg-report]');
  if (rpt) {
    e.stopPropagation();
    const m = chatMsg(rpt.dataset.msgReport);
    if (m && typeof reportModal === 'function') reportModal({ target: m.from || CHAT.with, targetName: chatMsgName(m), msg: { text: m.text, at: m.at, conv: CHAT.with, id: m.id } });
    return;
  }
  if (e.target.closest('[data-chat-pins]')) { e.stopPropagation(); CHAT.pinsOpen = !CHAT.pinsOpen; chatRefresh(); return; }
  if (CHAT.pinsOpen && !e.target.closest('.am-pins')) { CHAT.pinsOpen = false; chatRefresh(); }
  const mu = e.target.closest('[data-chat-mute]');
  if (mu) {
    e.stopPropagation();
    const c = chatConv(mu.dataset.chatMute);
    try { CHAT.state = await api.chatMute(mu.dataset.chatMute, !(c && c.muted)); toast(c && c.muted ? 'Notifications réactivées' : 'Discussion en sourdine'); chatBadge(); chatRefresh(); } catch (err) { toast(errMsg(err), true); }
    return;
  }
  const mt = e.target.closest('[data-chat-meet]');
  if (mt) {
    e.stopPropagation();
    try { CHAT.state = await api.chatMeet(mt.dataset.chatMeet, mt.dataset.name, mt.dataset.photo || null); chatOpenConv(mt.dataset.chatMeet); } catch (err) { toast(errMsg(err), true); }
    return;
  }
  const mp = e.target.closest('[data-ment]');
  if (mp) { e.stopPropagation(); e.preventDefault(); chatMentionPick(Number(mp.dataset.ment)); return; }
  const o = e.target.closest('[data-chat-open]');
  if (o) {
    e.stopPropagation(); e.preventDefault();
    if (o.closest('#modal-root')) { $('#modal-root').innerHTML = ''; }
    chatOpenConv(o.dataset.chatOpen);
    return;
  }
  if (e.target.closest('[data-status-menu]')) { e.stopPropagation(); state.statusMenu = !state.statusMenu; render(true); return; }
  const st = e.target.closest('[data-set-status]');
  if (st) { e.stopPropagation(); setMyStatus(st.dataset.setStatus); return; }
  if (e.target.closest('[data-group-new]')) { e.stopPropagation(); groupModal(null); return; }
  const ga = e.target.closest('[data-group-add]');
  if (ga) { e.stopPropagation(); groupModal(ga.dataset.groupAdd); return; }
  const gr = e.target.closest('[data-group-rename]');
  if (gr) {
    e.stopPropagation();
    const c = chatConv(gr.dataset.groupRename);
    const name = await promptModal('Renommer le groupe', c ? c.name : '');
    if (name == null) return;
    try { await api.chatGroupRename(gr.dataset.groupRename, name); } catch (err) { toast(errMsg(err), true); }
    return;
  }
  const gl = e.target.closest('[data-group-leave]');
  if (gl) {
    e.stopPropagation();
    const c = chatConv(gl.dataset.groupLeave);
    if (!await confirmModal('Quitter le groupe ?', `Tu ne verras plus les messages de « ${c ? c.name : 'ce groupe'} ». Un membre pourra te rajouter.`, 'Quitter')) return;
    try { await api.chatGroupLeave(gl.dataset.groupLeave); CHAT.with = null; state.friendsTab = 'chat'; toast('Tu as quitté le groupe'); render(true); } catch (err) { toast(errMsg(err), true); }
    return;
  }
  const gk = e.target.closest('[data-group-kick]');
  if (gk) {
    e.stopPropagation();
    if (!await confirmModal('Retirer du groupe ?', `${gk.dataset.name} ne verra plus les messages du groupe.`, 'Retirer')) return;
    try { await api.chatGroupRemove(gk.dataset.gid, gk.dataset.groupKick); chatReload(); } catch (err) { toast(errMsg(err), true); }
  }
}, true);
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'chat-form') return;
  e.preventDefault();
  chatSend();
});
document.addEventListener('keydown', (e) => {
  if (e.target.id === 'chat-input' && CHAT.ment && !e.isComposing) {
    // the list of members opened by « @ »
    const n = CHAT.ment.items.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); CHAT.ment.idx = (CHAT.ment.idx + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; chatMentionUpdate(e.target); return; }
    if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); chatMentionPick(CHAT.ment.idx); return; }
    if (e.key === 'Escape') { e.preventDefault(); CHAT.ment = null; const b = document.getElementById('chat-ment'); if (b) b.hidden = true; return; }
  }
  if (e.target.id === 'chat-input' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); chatSend(); return; }
  if (e.target.id === 'chat-edit' && !e.isComposing) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); chatEditSave(); return; }
    if (e.key === 'Escape') { e.preventDefault(); CHAT.edit = null; CHAT.focus = true; chatRefresh(); return; }
  }
  if (e.key === 'Escape' && state.view === 'friends' && (CHAT.pick || CHAT.pinsOpen || CHAT.reply)) {
    if (CHAT.pick) { CHAT.pick = null; CHAT.pickMore = false; } else if (CHAT.pinsOpen) CHAT.pinsOpen = false; else CHAT.reply = null;
    chatRefresh(); return;
  }
  if (e.key === 'Escape' && state.statusMenu) { state.statusMenu = false; render(true); }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'chat-edit') { e.target.style.height = 'auto'; e.target.style.height = Math.min(160, e.target.scrollHeight) + 'px'; return; }
  if (e.target.id !== 'chat-input') return;
  chatAutosize(e.target);
  if (CHAT.with) CHAT.draft[CHAT.with] = e.target.value;
  chatMentionUpdate(e.target);
  // « écrit… »: at most one signal every 3 s, and only while there is text (never one per key)
  if (CHAT.with && e.target.value.trim() && Date.now() - CHAT.typingAt > 3000) { CHAT.typingAt = Date.now(); api.chatTyping(CHAT.with).catch(() => {}); }
});

api.onChat((s) => {
  CHAT.state = s;
  chatBadge();
  if (CHAT.with && !s.list.some((c) => c.uid === CHAT.with)) CHAT.with = null; // removed from a group, or no longer friends
  if (state.view === 'friends') render(true);
});
api.onChatMessage((m) => {
  if (state.view === 'friends' && state.friendsTab === 'chat' && CHAT.with === m.from) chatReload();
});
api.onChatLive((st) => {
  if (!st || st.conv !== CHAT.with) return;
  const old = chatLive();
  CHAT.live = st;
  const same = old.seen === st.seen && old.canPin === st.canPin && JSON.stringify(old.pins) === JSON.stringify(st.pins);
  if (same) chatTypingUpdate(); // only « écrit… » changed
  else chatRefresh();
});
api.getChat().then((s) => { CHAT.state = s; chatBadge(); }).catch(() => {});
