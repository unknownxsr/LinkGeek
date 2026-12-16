/* Linkgeek — messagerie entre amis (renderer), inside the Amis page (Discord-like):
 *   left: my status + the list of conversations (friends and groups) · top: the strip of friends ·
 *   center: the conversation (Entrée = envoyer, Maj+Entrée = nouvelle ligne) · right: the friend's profile
 *   or the group's members, then the friends playing right now.
 * A group conversation id is 'g:' + gid; a private one is the friend's uid.
 * Loaded after app.js: uses its state and helpers (esc, toast, errMsg, friendAvatar, fmtAgo, render…).
 * The data lives in src/chat.js (main process).
 */
const CHAT = { with: null, msgs: [], members: null, state: null, loading: false, sending: false, draft: {}, focus: false, stick: true, scroll: {} };
const CHAT_IC = '<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.6c-.5.4-1.3 0-1.3-.6V16A2.5 2.5 0 0 1 4 13.5z"/></svg>';
const GROUP_IC = '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5"/><circle cx="17" cy="9" r="2.6"/><path d="M15.5 14.2c2.6.1 4.6 1.7 5.1 4.6"/></svg>';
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
    if (c.last) sub = `${c.last.mine ? '<span>Toi : </span>' : c.group && c.last.from ? `<span translate="no">${esc(c.last.from)} : </span>` : ''}<span translate="no">${esc(c.last.text)}</span>`;
    else sub = c.group ? `${c.members.length} membres` : chatStatus(f);
    return `<button class="am-dm ${cur === c.uid ? 'on' : ''} ${c.unread ? 'unread' : ''}" data-chat-open="${esc(c.uid)}">
      ${c.group ? groupAvatar(c) : chatAvatar(f)}
      <span class="am-dm-i"><b translate="${c.group ? 'no' : 'yes'}">${esc(c.name)}</b><small>${sub}</small></span>
      ${c.unread ? '<i class="chp-dot"></i>' : ''}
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
  let head;
  if (c.group) {
    head = `<div class="am-ch-head">${groupAvatar(c, 'md')}<span class="am-who"><b translate="no">${esc(c.name)}</b><span>${c.members.length} membres${c.mine ? ' · tu l\'as créé' : ''}</span></span>
      <span class="am-ch-btns"><button class="ghost" data-group-add="${esc(c.uid)}">➕ Ajouter</button>${c.mine ? `<button class="ghost" data-group-rename="${esc(c.uid)}">✏️ Renommer</button>` : ''}<button class="ghost" data-group-leave="${esc(c.uid)}">🚪 Quitter</button></span></div>`;
  } else {
    const f = chatFriend(c.uid) || c;
    head = `<div class="am-ch-head">${chatAvatar(f)}<span class="am-who"><b>${esc(f.name)}</b>${chatStatus(f)}</span>
      <span class="am-ch-btns"><button class="ghost" data-soc-invite="${esc(c.uid)}">🎮 Inviter</button><button class="ghost" data-soc-duel="${esc(c.uid)}">⚔️ Défier</button><button class="ghost" data-friend-open="${esc(c.uid)}">👤 Profil</button></span></div>`;
  }
  return `<div class="am-chat">${head}
    <div class="am-msgs" id="chat-msgs">${chatMsgsHtml(c)}</div>
    <form class="am-form" id="chat-form">
      <textarea id="chat-input" rows="1" maxlength="${st.max || 500}" placeholder="${c.group ? 'Écris au groupe…' : `Envoyer un message à ${esc(c.name)}`}" spellcheck="true"></textarea>
      <span class="am-count" id="chat-countc"></span>
      <button class="am-send" type="submit" aria-label="Envoyer" title="Envoyer (Entrée)">${SEND_IC}</button>
    </form></div>`;
}

function chatMsgsHtml(c) {
  if (CHAT.loading && !CHAT.msgs.length) return '<div class="am-hello"><span class="spinner"></span></div>';
  if (!CHAT.msgs.length) {
    return `<div class="am-hello">${c.group ? groupAvatar(c, 'lg') : chatAvatar(chatFriend(c.uid) || c, 'lg')}<b translate="no">${esc(c.name)}</b><span>Dis bonjour 👋 Les messages sont gardés 1 semaine.</span></div>`;
  }
  const me = state.profile || {};
  let lastDay = '';
  return CHAT.msgs.map((m, i) => {
    const day = chatDay(m.at);
    const sep = day !== lastDay ? `<div class="chp-day">${esc(day)}</div>` : '';
    const prev = CHAT.msgs[i - 1];
    const who = m.mine ? 'me' : (m.from || c.uid);
    const prevWho = prev ? (prev.mine ? 'me' : (prev.from || c.uid)) : null;
    const head = sep || !prev || prevWho !== who || m.at - prev.at > 5 * 60000;
    lastDay = day;
    let name, av;
    if (m.mine) { name = me.name || 'Moi'; av = myAvatar(); }
    else if (c.group) { const f = chatFriend(m.from); name = f ? f.name : (m.name || 'Joueur'); av = chatAvatar(f || { uid: m.from, name }); }
    else { const f = chatFriend(c.uid) || c; name = f.name; av = chatAvatar(f); }
    return `${sep}<div class="am-msg ${head ? 'head' : ''} ${m.mine ? 'mine' : ''} ${m.pending ? 'pending' : ''}" title="${esc(chatTime(m.at))}">
      ${head ? av : `<small class="am-t">${esc(chatTime(m.at))}</small>`}
      <div class="am-mc">${head ? `<div class="am-mn"><b translate="no">${esc(name)}</b><small>${esc(chatTime(m.at))}</small></div>` : ''}<p translate="no">${esc(m.text)}</p></div>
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
          ${f.title && titleName(f.title) ? titleChip(titleName(f.title)) : ''}
          <div class="am-prof-st">${chatStatus(f)}</div>
          ${since ? `<small class="am-since">Membre depuis ${esc(since)}</small>` : ''}
          ${card.totalHours != null || card.ach || card.games != null ? `<div class="am-kv">
            ${card.totalHours != null ? `<div><b>${esc(fmtHours((Number(card.totalHours) || 0) * 3600))}</b><span>de jeu</span></div>` : ''}
            ${card.ach ? `<div><b>${Number(card.ach.unlocked) || 0}/${Number(card.ach.total) || 0}</b><span>succès</span></div>` : ''}
            ${card.games != null ? `<div><b>${Number(card.games) || 0}</b><span>jeux</span></div>` : ''}</div>` : ''}
          <button class="ghost am-wide" data-friend-open="${esc(f.uid)}">Voir le profil</button>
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
  if (ta && CHAT.with) { CHAT.draft[CHAT.with] = ta.value; CHAT.focus = document.activeElement === ta; }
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
  const ta = document.getElementById('chat-input');
  if (ta) {
    ta.value = CHAT.draft[CHAT.with] || '';
    chatAutosize(ta);
    if (CHAT.focus) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
  }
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
  if (CHAT.with !== id) { CHAT.with = id; CHAT.msgs = []; CHAT.members = null; }
  CHAT.loading = true; CHAT.stick = true; CHAT.focus = true;
  if (state.view !== 'friends') go('friends'); else render(true);
  try {
    const r = await api.chatOpen(id);
    if (CHAT.with !== id) return;
    CHAT.msgs = r.messages; CHAT.members = r.members || null;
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
  const tmp = { id: 'tmp' + Date.now(), mine: true, text, at: Date.now(), pending: true };
  CHAT.msgs.push(tmp);
  CHAT.draft[id] = '';
  ta.value = '';
  CHAT.sending = true; CHAT.stick = true; CHAT.focus = true;
  chatRefresh();
  try {
    const m = await api.chatSend(id, text);
    const i = CHAT.msgs.indexOf(tmp);
    if (i >= 0) CHAT.msgs[i] = m;
  } catch (e) {
    CHAT.msgs = CHAT.msgs.filter((x) => x !== tmp);
    CHAT.draft[id] = text;
    toast(errMsg(e), true);
  }
  CHAT.sending = false;
  if (CHAT.with === id) chatRefresh();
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
  if (e.target.id === 'chat-input' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); chatSend(); return; }
  if (e.key === 'Escape' && state.statusMenu) { state.statusMenu = false; render(true); }
});
document.addEventListener('input', (e) => { if (e.target.id === 'chat-input') { chatAutosize(e.target); if (CHAT.with) CHAT.draft[CHAT.with] = e.target.value; } });

api.onChat((s) => {
  CHAT.state = s;
  chatBadge();
  if (CHAT.with && !s.list.some((c) => c.uid === CHAT.with)) CHAT.with = null; // removed from a group, or no longer friends
  if (state.view === 'friends') render(true);
});
api.onChatMessage((m) => {
  if (state.view === 'friends' && state.friendsTab === 'chat' && CHAT.with === m.from) chatReload();
});
api.getChat().then((s) => { CHAT.state = s; chatBadge(); }).catch(() => {});
