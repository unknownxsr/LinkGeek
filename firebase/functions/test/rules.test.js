/**
 * The REAL rules of firebase/database.rules.json for the Twitch data, applied by a small evaluator
 * (same idea as the Firebase emulator, without Java): who can read, who can write.
 * Run from firebase/functions:  npm test
 */
const test = require('node:test');
const assert = require('node:assert');

const { makeDb, getAt } = require('./rules-eval');

const me = { uid: 'u1', token: { email: 'player@example.test', email_verified: true } };
const friend = { uid: 'f1', token: { email: 'f@example.test', email_verified: true } };
const stranger = { uid: 'x9', token: { email: 'x@example.test', email_verified: true } };
const admin = { uid: 'ad', token: { email: '__ADMIN_EMAIL__', email_verified: true } };
const LINK = { id: '1234', login: 'zenshyy', name: 'Zenshyy', at: 1 };
const LIVE = { title: 'Ranked', game: 'Fortnite', viewers: 12, startedAt: 1, at: 1 };
const start = () => makeDb({
  friends: { u1: { f1: true }, f1: { u1: true } },
  twitch: { u1: LINK }, twitchLive: { u1: LIVE }, twitchOwners: { 1234: 'u1' }, twitchDevice: { u1: { code: 'DEV', exp: 9, interval: 5, next: 1 } },
});

test('a player cannot write their own Twitch account', () => {
  const db = start();
  assert.equal(db.write('PUT', 'twitch/u1', { ...LINK, login: 'someone_famous' }, me), false);
  assert.equal(db.write('PUT', 'twitch/u1/login', 'someone_famous', me), false);
  assert.equal(db.write('PATCH', 'twitch/u1', { name: 'Fake' }, me), false);
  assert.equal(db.write('PUT', 'twitch/x9', LINK, stranger), false, 'nor create one');
  assert.equal(db.write('PATCH', '', { 'twitch/u1': { ...LINK, id: '1' } }, me), false, 'nor through a multi-path update');
  assert.deepEqual(db.tree.twitch.u1, LINK);
});

test('a player cannot write their own live status', () => {
  const db = start();
  assert.equal(db.write('PUT', 'twitchLive/u1', { ...LIVE, viewers: 99999 }, me), false);
  assert.equal(db.write('PUT', 'twitchLive/u1/viewers', 99999, me), false);
  assert.equal(db.write('PUT', 'twitchLive/x9', LIVE, stranger), false, 'nor pretend to be live');
  assert.deepEqual(db.tree.twitchLive.u1, LIVE);
});

test('nobody touches the index and the codes in progress', () => {
  const db = start();
  for (const who of [me, stranger, admin]) {
    assert.equal(db.write('PUT', 'twitchOwners/1234', who.uid, who), false);
    assert.equal(db.write('DELETE', 'twitchOwners/1234', null, who), false);
    assert.equal(db.write('PUT', 'twitchDevice/u1', { code: 'X' }, who), false);
    assert.equal(db.read('twitchOwners', who), false);
    assert.equal(db.read('twitchOwners/1234', who), false);
    assert.equal(db.read('twitchDevice/u1', who), false, 'the device code stays on the server');
  }
});

test('only the player can delete their own link and live (account deletion), nobody else', () => {
  let db = start();
  assert.equal(db.write('DELETE', 'twitch/u1', null, stranger), false);
  assert.equal(db.write('DELETE', 'twitchLive/u1', null, friend), false);
  assert.equal(db.write('DELETE', 'twitch/u1', null, null), false, 'not signed in');
  assert.equal(db.write('DELETE', 'twitch/u1', null, me), true);
  assert.equal(db.write('DELETE', 'twitchLive/u1', null, me), true);
  db = start();
  assert.equal(db.write('PATCH', '', { 'twitch/u1': null, 'twitchLive/u1': null }, me), true);
});

test('read: the player and their friends, like the public card; not strangers', () => {
  const db = start();
  for (const p of ['twitch/u1', 'twitchLive/u1']) {
    assert.equal(db.read(p, me), true, `${p} by me`);
    assert.equal(db.read(p, friend), true, `${p} by a friend`);
    assert.equal(db.read(p, stranger), false, `${p} by a stranger`);
    assert.equal(db.read(p, null), false, `${p} signed out`);
  }
  assert.equal(db.read('twitch', me), false, 'the whole list: admin only');
  assert.equal(db.read('twitch', admin), true);
  assert.equal(db.read('cards/u1', friend), db.read('twitch/u1', friend), 'same answer as the card');
  assert.equal(db.read('cards/u1', stranger), db.read('twitch/u1', stranger));
});

/* ---------- Discord / Epic / YouTube links (links.js) ---------- */
const DC = { id: '111122223333444455', name: 'zenshyy', at: 1 };
const EP = { id: '9626f441055349ce8cb7d7d5a483eaa2', name: 'Krnbry', at: 1 };
const YT = { id: 'UC' + 'a'.repeat(22), name: 'Chaîne', photo: 'https://yt3.ggpht.com/p.jpg', subs: 10, at: 1 };
const startLinks = () => makeDb({
  friends: { u1: { f1: true }, f1: { u1: true } },
  discord: { u1: DC }, epic: { u1: EP }, youtube: { u1: YT }, youtubeLive: { u1: { video: { v: 'abcdefghijk', title: 'V', at: 1 }, at: 1 } }, epicStats: { u1: { wins: 3, at: 1 } },
  discordOwners: { [DC.id]: 'u1' }, epicOwners: { [EP.id]: 'u1' }, youtubeOwners: { [YT.id]: 'u1' },
  linkStates: { ['a'.repeat(48)]: { uid: 'u1', p: 'discord', st: 'wait', exp: 9 } }, linkPending: { u1: { discord: 'a'.repeat(48) } },
});
const LINKED = ['discord', 'epic', 'youtube', 'youtubeLive', 'epicStats'];

test('links: a player cannot write a linked account (or its stats, or a live) themselves', () => {
  const db = startLinks();
  for (const p of LINKED) {
    assert.equal(db.write('PUT', `${p}/u1`, { id: '1', name: 'Famous', at: 1 }, me), false, `${p}: replace`);
    assert.equal(db.write('PUT', `${p}/u1/name`, 'Famous', me), false, `${p}: one field`);
    assert.equal(db.write('PATCH', `${p}/u1`, { id: '2' }, me), false, `${p}: patch`);
    assert.equal(db.write('PUT', `${p}/x9`, { id: '1' }, stranger), false, `${p}: create`);
    assert.equal(db.write('PATCH', '', { [`${p}/u1`]: { id: '3' } }, me), false, `${p}: multi-path`);
  }
  assert.deepEqual(db.tree.discord.u1, DC);
  assert.deepEqual(db.tree.epic.u1, EP);
  assert.deepEqual(db.tree.youtube.u1, YT);
});

test('links: nobody reads or touches the indexes and the sign-ins in progress', () => {
  const db = startLinks();
  for (const who of [me, friend, stranger, admin]) {
    for (const p of ['discordOwners', 'epicOwners', 'youtubeOwners', 'linkStates', 'linkPending']) {
      assert.equal(db.read(p, who), false, `${p} read`);
      assert.equal(db.write('PUT', `${p}/k`, who.uid, who), false, `${p} write`);
    }
    assert.equal(db.read(`linkStates/${'a'.repeat(48)}`, who), false, 'a state never leaves the server');
    assert.equal(db.write('DELETE', `discordOwners/${DC.id}`, null, who), false);
  }
});

test('links: read by the player and their friends (like the public card), delete by the player only', () => {
  let db = startLinks();
  for (const p of LINKED) {
    assert.equal(db.read(`${p}/u1`, me), true, `${p} by me`);
    assert.equal(db.read(`${p}/u1`, friend), true, `${p} by a friend`);
    assert.equal(db.read(`${p}/u1`, stranger), false, `${p} by a stranger`);
    assert.equal(db.read(`${p}/u1`, null), false, `${p} signed out`);
    assert.equal(db.read(p, me), false, `${p}: the whole list is admin only`);
    assert.equal(db.read(p, admin), true);
    assert.equal(db.write('DELETE', `${p}/u1`, null, friend), false);
    assert.equal(db.write('DELETE', `${p}/u1`, null, me), true, `${p}: account deletion`);
  }
  db = startLinks();
  assert.equal(db.write('PATCH', '', Object.fromEntries(LINKED.map((p) => [`${p}/u1`, null])), me), true);
});

/* ---------- Page Amis: messages, « qui peut m'écrire », blocages, anti-spam, signalements, notes privées ---------- */
const T = 1800000000000; // « now » is frozen during these tests (the rules compare timestamps with it)
const frozen = (fn) => () => { const real = Date.now; Date.now = () => T; try { fn(); } finally { Date.now = real; } };
const MID = 'm0000000000001';
const GMID = 'g0000000000001';
const RID = 'Rep0rt00000000000001';
const cidOf = (a, b) => [a, b].sort().join('_');
const startAmis = (extra = {}) => makeDb({
  users: { u1: { name: 'Moi' }, f1: { name: 'Ami' }, x9: { name: 'Inconnu' } },
  friends: { u1: { f1: true }, f1: { u1: true } },
  chats: { f1_u1: { [MID]: { from: 'u1', to: 'f1', text: 'salut', at: T - 1000 } } },
  groups: { g1: { name: 'Squad', owner: 'u1', members: { u1: true, f1: true, x9: true } } },
  gchats: { g1: { [GMID]: { from: 'f1', name: 'Ami', text: 'yo', at: T - 1000 } } },
  ...extra,
});
/** What the app does: the message and my anti-spam counter in ONE multi-path update. */
const nextRate = (db, uid, kind, ms) => { const c = getAt(db.tree, `rate/${uid}/${kind}`); return c && c.w > T - ms ? { w: c.w, n: c.n + 1 } : { w: T - 1500, n: 1 }; };
const sendMsg = (db, who, to, mid = 'm0000000000002') => db.write('PATCH', '', {
  [`chats/${cidOf(who.uid, to)}/${mid}`]: { from: who.uid, to, text: 'coucou', at: T },
  [`rate/${who.uid}/msg`]: nextRate(db, who.uid, 'msg', 60000),
}, who);
const sendReq = (db, who, to, via) => db.write('PATCH', '', {
  [`requests/${to}/${who.uid}`]: { name: 'Joueur', at: T, ...(via ? { via } : {}) },
  [`rate/${who.uid}/req`]: nextRate(db, who.uid, 'req', 3600000),
}, who);

test('messages: nobody edits or deletes the message of somebody else', frozen(() => {
  const db = startAmis();
  const p = `chats/f1_u1/${MID}`;
  assert.equal(db.write('PATCH', p, { text: 'pirate', edited: T }, friend), false, 'my friend cannot change my text');
  assert.equal(db.write('PUT', p, { from: 'f1', to: 'u1', text: 'pirate', at: T }, friend), false, 'nor replace the message');
  assert.equal(db.write('PATCH', p, { text: '', del: true }, friend), false, 'nor mark it as deleted');
  assert.equal(db.write('DELETE', p, null, friend), false, 'nor erase it');
  assert.equal(db.write('DELETE', 'chats/f1_u1', null, friend), false, 'nor erase the whole conversation');
  assert.equal(db.read('chats/f1_u1', stranger), false, 'a stranger does not read our conversation');
  assert.equal(db.write('PATCH', p, { text: 'pirate', edited: T }, stranger), false);
  assert.equal(db.write('PUT', `${p}/r/👍/x9`, true, stranger), false, 'a stranger cannot react in it');
  assert.equal(db.tree.chats.f1_u1[MID].text, 'salut');
  // the author
  assert.equal(db.write('PATCH', p, { from: 'f1' }, me), false, 'the author cannot change who wrote it');
  assert.equal(db.write('PATCH', p, { text: 'salut !', edited: T }, me), true, 'the author edits');
  assert.equal(db.write('PATCH', p, { text: '', del: true, edited: null }, me), true, 'the author deletes (« Message supprimé »)');
  // reactions: each one under their own name
  assert.equal(db.write('PUT', `${p}/r/👍/f1`, true, friend), true, 'my friend reacts');
  assert.equal(db.write('PUT', `${p}/r/👍/u1`, true, friend), false, 'but not in my name');
  assert.equal(db.write('PUT', `${p}/r/🔥/f1`, true, me), false, 'and I cannot add a reaction in theirs, even under my own message');
}));

test('groups: the creator may delete a message of the group, never rewrite it; a member can do neither', frozen(() => {
  const db = startAmis();
  const p = `gchats/g1/${GMID}`;
  assert.equal(db.write('PATCH', p, { text: 'réécrit par le créateur' }, me), false, 'the creator does not put words in a member\'s mouth');
  assert.equal(db.write('PATCH', p, { text: '', del: true }, stranger), false, 'another member cannot delete it');
  assert.equal(db.write('DELETE', p, null, stranger), false);
  assert.equal(db.read('gchats/g1', { uid: 'zz', token: {} }), false, 'not a member: no reading');
  assert.equal(db.write('PATCH', p, { text: '', del: true }, me), true, 'the creator deletes in their group');
  assert.equal(db.tree.gchats.g1[GMID].from, 'f1');
}));

test('blocked: a blocked player cannot write, ask, invite or see the presence', frozen(() => {
  const db = startAmis({ blocks: { u1: { f1: true } }, presence: { u1: { state: 'online', lastSeen: T } } });
  assert.equal(sendMsg(db, friend, 'u1'), false, 'no message, even though we are still friends in the database');
  assert.equal(db.write('PUT', 'inbox/u1/f1', { name: 'Ami', last: 'coucou', at: T }, friend), false, 'no inbox entry (notification)');
  assert.equal(sendReq(db, friend, 'u1'), false, 'no friend request');
  assert.equal(db.write('PUT', 'invites/u1/f1', { name: 'Ami', game: 'CS2', at: T }, friend), false, 'no game invite');
  assert.equal(db.read('presence/u1', friend), false, 'no presence');
  assert.equal(db.read('blocks/u1', friend), false, 'and the list of who I blocked is mine');
  assert.equal(db.write('DELETE', 'blocks/u1/f1', null, friend), false, 'they cannot unblock themselves');
  // once unblocked, everything works again
  assert.equal(db.write('DELETE', 'blocks/u1/f1', null, me), true);
  assert.equal(sendMsg(db, friend, 'u1'), true);
  assert.equal(db.read('presence/u1', friend), true);
}));

test('« qui peut m\'écrire »: applied by the server, cannot be bypassed', frozen(() => {
  // default: friends only
  let db = startAmis();
  assert.equal(sendMsg(db, friend, 'u1'), true, 'a friend writes');
  assert.equal(sendMsg(db, stranger, 'u1'), false, 'a stranger does not');
  assert.equal(db.write('PUT', 'inbox/u1/x9', { name: 'Inconnu', last: 'coucou', at: T }, stranger), false);
  assert.equal(db.write('PUT', 'privacy/u1/dm', 'all', stranger), false, 'and cannot change my choice');
  // everybody
  db = startAmis({ privacy: { u1: { dm: 'all' } } });
  assert.equal(sendMsg(db, stranger, 'u1'), true);
  // nobody
  db = startAmis({ privacy: { u1: { dm: 'none' } } });
  assert.equal(sendMsg(db, friend, 'u1'), false, 'nobody: not even a friend');
  assert.equal(db.write('PUT', 'inbox/u1/f1', { name: 'Ami', last: 'coucou', at: T }, friend), false);
  // a message cannot be written in the name of somebody else, or in a conversation that is not mine
  db = startAmis();
  assert.equal(db.write('PATCH', '', { 'chats/f1_u1/m0000000000003': { from: 'u1', to: 'f1', text: 'faux', at: T }, 'rate/f1/msg': { w: T - 1500, n: 1 } }, friend), false);
  assert.equal(db.write('PATCH', '', { 'chats/f1_u1/m0000000000003': { from: 'x9', to: 'u1', text: 'intrus', at: T }, 'rate/x9/msg': { w: T - 1500, n: 1 } }, stranger), false);
}));

test('friend requests: everybody / friends of friends / nobody', frozen(() => {
  let db = startAmis();
  assert.equal(sendReq(db, stranger, 'u1'), true, 'default: everybody');
  db = startAmis({ privacy: { u1: { req: 'none' } } });
  assert.equal(sendReq(db, stranger, 'u1'), false, 'nobody');
  db = startAmis({ privacy: { u1: { req: 'fof' } } });
  assert.equal(sendReq(db, stranger, 'u1'), false, 'no friend in common');
  assert.equal(sendReq(db, stranger, 'u1', 'f1'), false, 'naming my friend is not enough: f1 is not THEIR friend');
  db = startAmis({ privacy: { u1: { req: 'fof' } }, friends: { u1: { f1: true }, f1: { u1: true, x9: true }, x9: { f1: true } } });
  assert.equal(sendReq(db, stranger, 'u1', 'f1'), true, 'a real friend in common');
  assert.equal(db.read('friends/f1/u1', stranger), true, 'they may check that ONE name…');
  assert.equal(db.read('friends/u1', stranger), false, '…not read my list of friends');
}));

test('anti-spam: 30 messages a minute and 20 friend requests an hour, counted by the server', frozen(() => {
  const db = startAmis();
  assert.equal(db.write('PUT', 'chats/f1_u1/m0000000000009', { from: 'u1', to: 'f1', text: 'sans compteur', at: T }, me), false, 'a message without the counter is refused');
  for (let i = 0; i < 30; i++) assert.equal(sendMsg(db, me, 'f1', 'm1' + String(i).padStart(12, '0')), true, `message ${i + 1}`);
  assert.equal(sendMsg(db, me, 'f1', 'm2000000000000'), false, 'the 31st in the same minute is refused');
  assert.equal(db.write('PUT', 'rate/u1/msg', { w: T - 1000, n: 1 }, me), false, 'the counter cannot be reset');
  assert.equal(db.write('DELETE', 'rate/u1/msg', null, me), false, 'nor deleted while the minute is running');
  assert.equal(db.write('PUT', 'rate/u1/msg', { w: T - 1500, n: 1 }, friend), false, 'and nobody else touches it');
  assert.equal(db.tree.rate.u1.msg.n, 30);
  // requests
  const d2 = makeDb({ users: { x9: { name: 'Inconnu' } } });
  for (let i = 0; i < 20; i++) assert.equal(sendReq(d2, stranger, 'p' + i), true, `request ${i + 1}`);
  assert.equal(sendReq(d2, stranger, 'p20'), false, 'the 21st in the same hour is refused');
}));

test('reports: sent by a player, read by the admin only', frozen(() => {
  const db = startAmis();
  const rep = { uid: 'u1', name: 'Moi', target: 'x9', targetName: 'Inconnu', reason: 'harass', note: 'insultes', msg: { text: 'message signalé', at: T - 5000, conv: 'u1_x9', id: MID }, at: T };
  assert.equal(db.write('PUT', `reports/${RID}`, { ...rep, uid: 'f1' }, me), false, 'not in the name of somebody else');
  assert.equal(db.write('PUT', `reports/${RID}`, { ...rep, status: 'banned' }, me), false, 'a player cannot decide the sanction');
  assert.equal(db.write('PUT', `reports/${RID}`, { ...rep, reason: 'vengeance' }, me), false, 'only the listed reasons');
  assert.equal(db.write('PUT', `reports/${RID}`, rep, me), true);
  for (const who of [friend, stranger, null]) {
    assert.equal(db.read('reports', who), false, 'the list');
    assert.equal(db.read(`reports/${RID}`, who), false, 'one report');
    assert.equal(db.read(`reports/${RID}/note`, who), false);
  }
  assert.equal(db.read(`reports/${RID}`, stranger), false, 'the reported player does not learn who reported them');
  assert.equal(db.write('PUT', `reports/${RID}`, { ...rep, uid: 'x9', target: 'u1' }, stranger), false, 'an existing report is not overwritten');
  assert.equal(db.write('DELETE', `reports/${RID}`, null, stranger), false);
  assert.equal(db.read('reports', admin), true);
  // sanctions: admin only
  assert.equal(db.write('PUT', 'banned/x9', { at: T, reason: 'harass' }, me), false, 'a player cannot suspend another');
  assert.equal(db.write('PUT', 'warnings/x9/W0000000000000000001', { reason: 'harass', at: T }, me), false);
  assert.equal(db.write('PATCH', `reports/${RID}`, { status: 'banned' }, admin), true);
  assert.equal(db.write('PUT', 'banned/x9', { at: T, reason: 'harass' }, admin), true);
  assert.equal(db.read('banned/x9', stranger), true, 'the suspended player sees their own state');
  assert.equal(db.read('banned', stranger), false, 'not the list');
  assert.equal(db.write('DELETE', 'banned/x9', null, stranger), false, 'and cannot lift it');
  // suspended: no more messages, even to somebody who accepts everybody
  const d2 = startAmis({ privacy: { u1: { dm: 'all' } }, banned: { x9: { at: T - 10 } } });
  assert.equal(sendMsg(d2, stranger, 'u1'), false);
  assert.equal(sendReq(d2, stranger, 'u1'), false);
}));

test('private notes (surnom, note, favoris, catégories): readable and writable by their owner only', frozen(() => {
  const db = startAmis();
  const priv = { nick: { f1: 'Lulu' }, note: { f1: 'Rencontré sur CS2' }, fav: { f1: true }, cats: { cabc1234: { name: 'Potes FPS', o: 1 } }, catOf: { f1: 'cabc1234' } };
  assert.equal(db.write('PUT', 'private/u1', priv, me), true);
  for (const who of [friend, stranger, admin, null]) {
    assert.equal(db.read('private/u1', who), false, 'the whole node');
    assert.equal(db.read('private/u1/note/f1', who), false, 'the note about them');
    assert.equal(db.read('private/u1/nick/f1', who), false, 'the nickname I gave them');
    assert.equal(db.read('private', who), false);
  }
  assert.equal(db.write('PUT', 'private/u1/note/f1', 'modifiée par un autre', friend), false);
  assert.equal(db.write('DELETE', 'private/u1', null, friend), false);
  assert.equal(db.read('private/u1', me), true);
  assert.equal(db.write('PUT', 'private/u1/note/f1', 'x'.repeat(301), me), false, '300 characters at most');
  assert.equal(db.tree.private.u1.note.f1, 'Rencontré sur CS2');
}));

test('activity feed: written by its owner, read by friends unless sharing is off or they are blocked', frozen(() => {
  const ev = { t: 'level', at: T, n: 12 };
  let db = startAmis();
  assert.equal(db.write('PUT', 'feed/u1/e0000000000001', ev, friend), false, 'nobody publishes in my name');
  assert.equal(db.write('PUT', 'feed/u1/e0000000000001', { ...ev, t: 'pub' }, me), false, 'only the listed kinds');
  assert.equal(db.write('PUT', 'feed/u1/e0000000000001', ev, me), true);
  assert.equal(db.read('feed/u1', friend), true);
  assert.equal(db.read('feed/u1', stranger), false);
  db = startAmis({ privacy: { u1: { act: false } }, feed: { u1: { e0000000000001: ev } } });
  assert.equal(db.read('feed/u1', friend), false, 'sharing turned off');
  db = startAmis({ blocks: { u1: { f1: true } }, feed: { u1: { e0000000000001: ev } } });
  assert.equal(db.read('feed/u1', friend), false, 'blocked');
}));

test('Compétitif — warm-up ranking: one capped score per exercise, mine only, read by friends', frozen(() => {
  const ok = { score: 4800, acc: 80, at: T };
  let db = startAmis();
  assert.equal(db.write('PUT', 'aim/u1/ex/cibles', ok, friend), false, 'nobody publishes in my name');
  assert.equal(db.write('PUT', 'aim/u1/ex/cibles', { ...ok, score: 15001 }, me), false, 'above what the exercise allows');
  assert.equal(db.write('PUT', 'aim/u1/ex/suivi', { ...ok, score: 10001 }, me), false);
  assert.equal(db.write('PUT', 'aim/u1/ex/stop', { ...ok, score: 6001 }, me), false);
  assert.equal(db.write('PUT', 'aim/u1/ex/cibles', { ...ok, score: 0 }, me), false);
  assert.equal(db.write('PUT', 'aim/u1/ex/cibles', { ...ok, score: -5 }, me), false);
  assert.equal(db.write('PUT', 'aim/u1/ex/cibles', { ...ok, score: 4800.5 }, me), false, 'whole points');
  assert.equal(db.write('PUT', 'aim/u1/ex/cibles', { ...ok, score: '4800' }, me), false);
  assert.equal(db.write('PUT', 'aim/u1/ex/cibles', { ...ok, acc: 101 }, me), false);
  assert.equal(db.write('PUT', 'aim/u1/ex/cibles', { ...ok, at: T + 3600000 }, me), false, 'not dated in the future');
  assert.equal(db.write('PUT', 'aim/u1/ex/cibles', { ...ok, extra: 1 }, me), false);
  assert.equal(db.write('PUT', 'aim/u1/ex/cibles', { score: 4800 }, me), false, 'all three fields');
  assert.equal(db.write('PUT', 'aim/u1/ex/autre', ok, me), false, 'only the three exercises');
  assert.equal(db.write('PUT', 'aim/u1/ex/cibles', ok, me), true);
  assert.equal(db.write('PUT', 'aim/u1/ex/suivi', { score: 10000, acc: 100, at: T }, me), true);
  assert.equal(db.write('PUT', 'aim/u1/ex/stop', { score: 6000, acc: 100, at: T }, me), true);
  assert.equal(db.read('aim/u1/ex/cibles', friend), true);
  assert.equal(db.read('aim/u1/ex/cibles', stranger), false);
  assert.equal(db.write('DELETE', 'aim/u1/ex/cibles', null, friend), false);
  assert.equal(db.write('DELETE', 'aim/u1', null, me), true, 'account deletion');
  db = startAmis({ privacy: { u1: { act: false } }, aim: { u1: { ex: { cibles: ok } } } });
  assert.equal(db.read('aim/u1/ex/cibles', friend), false, 'sharing turned off');
  db = startAmis({ blocks: { u1: { f1: true } }, aim: { u1: { ex: { cibles: ok } } } });
  assert.equal(db.read('aim/u1/ex/cibles', friend), false, 'blocked');
  db = startAmis({ banned: { u1: { at: T - 10 } } });
  assert.equal(db.write('PUT', 'aim/u1/ex/cibles', ok, me), false, 'suspended players do not publish');
}));

test('Compétitif — reaction ranking: only plausible scores, mine only, read by friends', frozen(() => {
  const ok = { ms: 245, best: 231, at: T };
  let db = startAmis();
  assert.equal(db.write('PUT', 'aim/u1/reaction', ok, friend), false, 'nobody publishes in my name');
  assert.equal(db.write('PUT', 'aim/u1/reaction', { ...ok, ms: 90, best: 90 }, me), false, 'an average under 120 ms is not human');
  assert.equal(db.write('PUT', 'aim/u1/reaction', { ...ok, best: 60 }, me), false, 'a single time under 100 ms is a guess');
  assert.equal(db.write('PUT', 'aim/u1/reaction', { ...ok, best: 300 }, me), false, 'the best time cannot be slower than the average');
  assert.equal(db.write('PUT', 'aim/u1/reaction', { ...ok, ms: 5000 }, me), false);
  assert.equal(db.write('PUT', 'aim/u1/reaction', { ...ok, ms: 245.5 }, me), false, 'whole milliseconds');
  assert.equal(db.write('PUT', 'aim/u1/reaction', { ...ok, ms: '245' }, me), false);
  assert.equal(db.write('PUT', 'aim/u1/reaction', { ...ok, at: T + 3600000 }, me), false, 'not dated in the future');
  assert.equal(db.write('PUT', 'aim/u1/reaction', { ...ok, extra: 1 }, me), false);
  assert.equal(db.write('PUT', 'aim/u1/other', { x: 1 }, me), false);
  assert.equal(db.write('PUT', 'aim/u1/reaction', ok, me), true);
  assert.equal(db.read('aim/u1', friend), true);
  assert.equal(db.read('aim/u1/reaction', friend), true);
  assert.equal(db.read('aim/u1', stranger), false);
  assert.equal(db.read('aim', friend), false, 'not the whole list');
  assert.equal(db.write('DELETE', 'aim/u1', null, friend), false);
  assert.equal(db.write('DELETE', 'aim/u1', null, me), true, 'account deletion');
  db = startAmis({ privacy: { u1: { act: false } }, aim: { u1: { reaction: ok } } });
  assert.equal(db.read('aim/u1', friend), false, 'sharing turned off');
  db = startAmis({ blocks: { u1: { f1: true } }, aim: { u1: { reaction: ok } } });
  assert.equal(db.read('aim/u1', friend), false, 'blocked');
  db = startAmis({ banned: { u1: { at: T - 10 } } });
  assert.equal(db.write('PUT', 'aim/u1/reaction', ok, me), false, 'suspended players do not publish');
}));

/* ---------------- Compétitif — crosshair gallery (xhair/…) ---------------- */
const XID = (n) => 'Xh' + String(n).padStart(18, '0');
const xhItem = (who, slot, over = {}) => ({ uid: who.uid, by: 'Moi', name: 'Croix', game: 'valorant', p: '0;P;c;5;h;0;0l;4;0o;2;0a;1;0f;0;1b;0', slot: String(slot), at: T, l: 0, u: 0, ...over });
const xhPublish = (db, who, id, slot, over = {}, extra = {}) => db.write('PATCH', '', {
  [`xhair/items/${id}`]: xhItem(who, slot, over), [`xhair/by/${who.uid}/${slot}`]: id, [`rate/${who.uid}/xh`]: nextRate(db, who.uid, 'xh', 3600000), ...extra,
}, who);
const xhLike = (db, who, id, d = 1) => db.write('PATCH', '', { [`xhair/items/${id}/l`]: ((db.tree.xhair.items[id] || {}).l || 0) + d, [`xhair/likes/${who.uid}/${id}`]: d > 0 ? true : null }, who);
const xhUse = (db, who, id) => db.write('PATCH', '', { [`xhair/items/${id}/u`]: ((db.tree.xhair.items[id] || {}).u || 0) + 1, [`xhair/used/${who.uid}/${id}`]: true }, who);

test('crosshair gallery: published by its author only, complete, in a free slot, with the anti-spam counter', frozen(() => {
  const db = startAmis();
  assert.equal(xhPublish(db, me, XID(1), 0), true);
  assert.equal(db.read('xhair/items', stranger), true, 'every signed-in player browses the gallery');
  assert.equal(db.read('xhair/items', null), false);
  assert.equal(db.read('xhair/by/u1', friend), false, 'my slots are mine');
  assert.equal(db.write('PATCH', '', { [`xhair/items/${XID(2)}`]: xhItem(me, 1), [`xhair/by/u1/1`]: XID(2) }, me), false, 'no anti-spam counter');
  assert.equal(db.write('PATCH', '', { [`xhair/items/${XID(2)}`]: xhItem(me, 1), [`rate/u1/xh`]: nextRate(db, 'u1', 'xh', 3600000) }, me), false, 'no slot');
  assert.equal(xhPublish(db, me, XID(2), 0), false, 'slot 0 is taken');
  assert.equal(xhPublish(db, me, XID(2), 'a'), false, 'a slot is a digit');
  assert.equal(xhPublish(db, me, XID(2), 10), false, 'ten slots, 0 to 9');
  assert.equal(xhPublish(db, me, 'short', 1), false, 'the id is 20 letters and digits');
  assert.equal(xhPublish(db, friend, XID(2), 1, { uid: 'u1' }), false, 'not in somebody else\'s name');
  for (const [k, v] of [['l', 5], ['u', 3], ['at', T - 5], ['game', 'minecraft'], ['p', '<script>'], ['p', 'a'.repeat(421)], ['name', 'x'.repeat(25)], ['name', ''], ['by', 'y'.repeat(41)], ['extra', 1]]) {
    assert.equal(xhPublish(db, me, XID(2), 1, { [k]: v }), false, `refused: ${k} = ${String(v).slice(0, 12)}`);
  }
  const partial = xhItem(me, 1); delete partial.game;
  assert.equal(db.write('PATCH', '', { [`xhair/items/${XID(2)}`]: partial, 'xhair/by/u1/1': XID(2), 'rate/u1/xh': nextRate(db, 'u1', 'xh', 3600000) }, me), false, 'incomplete');
  assert.equal(xhPublish(db, me, XID(2), 1, { game: 'cs2', p: 'CSUyBmKsvnUffbDXZTmd9GxnFxzmKaO6VAvnEphKt6jQfJ' }), true);
  // what is published does not change afterwards
  assert.equal(db.write('PUT', `xhair/items/${XID(1)}/name`, 'Autre', me), false);
  assert.equal(db.write('PUT', `xhair/items/${XID(1)}`, xhItem(me, 0, { name: 'Autre' }), me), false);
  assert.equal(db.write('PUT', `xhair/items/${XID(1)}/l`, 99, me), false, 'nor its own likes');
  // a banned player publishes nothing
  const d2 = startAmis({ banned: { x9: { at: T } } });
  assert.equal(xhPublish(d2, stranger, XID(1), 0), false);
}));

test('crosshair gallery: ten per player, a slot is free again only when its crosshair is gone, ten publications an hour', frozen(() => {
  const db = startAmis();
  for (let i = 0; i < 10; i++) assert.equal(xhPublish(db, me, XID(i), i), true, `publication ${i + 1}`);
  assert.equal(xhPublish(db, me, XID(10), 3), false, 'an eleventh has no slot');
  assert.equal(db.write('DELETE', 'xhair/by/u1/3', null, me), false, 'a slot cannot be emptied while its crosshair is there');
  assert.equal(db.write('PUT', 'xhair/by/u1/3', XID(4), me), false, 'nor pointed elsewhere');
  assert.equal(db.write('DELETE', 'xhair/by/u1', null, me), false);
  assert.equal(db.write('DELETE', `xhair/items/${XID(3)}`, null, friend), false, 'only the author removes it');
  assert.equal(db.write('PATCH', '', { [`xhair/items/${XID(3)}`]: null, 'xhair/by/u1/3': null }, me), true, 'removed with its slot');
  assert.equal(xhPublish(db, me, XID(10), 3), false, 'but ten publications were made this hour');
  assert.equal(db.tree.rate.u1.xh.n, 10);
  assert.equal(db.write('PUT', 'rate/u1/xh', { w: T - 1000, n: 1 }, me), false, 'the counter cannot be reset');
  // a crosshair removed by the administrator leaves a stale slot: the author can use it again
  const d2 = startAmis();
  assert.equal(xhPublish(d2, me, XID(1), 0), true);
  assert.equal(d2.write('DELETE', `xhair/items/${XID(1)}`, null, admin), true, 'the administrator removes any crosshair');
  assert.equal(d2.write('PUT', `xhair/items/${XID(1)}`, xhItem(admin, 0), admin), false, 'but publishes like everybody else');
  assert.equal(xhPublish(d2, me, XID(2), 0), true, 'the slot is free again');
  assert.equal(d2.tree.xhair.by.u1['0'], XID(2));
}));

test('crosshair gallery: one « J\'aime » and one use per player, counted by the server', frozen(() => {
  const db = startAmis();
  assert.equal(xhPublish(db, me, XID(1), 0), true);
  assert.equal(db.write('PUT', `xhair/items/${XID(1)}/l`, 1, friend), false, 'no like without my mark');
  assert.equal(db.write('PUT', `xhair/likes/f1/${XID(1)}`, true, friend), false, 'no mark without the count');
  assert.equal(xhLike(db, friend, XID(1)), true);
  assert.equal(xhLike(db, friend, XID(1)), false, 'not twice');
  assert.equal(db.write('PATCH', '', { [`xhair/items/${XID(1)}/l`]: 3, [`xhair/likes/x9/${XID(1)}`]: true }, stranger), false, 'one at a time');
  assert.equal(db.write('PATCH', '', { [`xhair/items/${XID(1)}/l`]: 2, [`xhair/likes/f1/${XID(1)}`]: true }, stranger), false, 'not with somebody else\'s mark');
  assert.equal(xhLike(db, stranger, XID(1)), true);
  assert.equal(db.tree.xhair.items[XID(1)].l, 2);
  assert.equal(db.read('xhair/likes/f1', friend), true); assert.equal(db.read('xhair/likes/f1', stranger), false, 'what I like is private');
  assert.equal(db.write('DELETE', `xhair/likes/f1/${XID(1)}`, null, friend), false, 'the mark does not go without the count');
  assert.equal(db.write('PUT', `xhair/items/${XID(1)}/l`, 1, me), false, 'nobody lowers the count without having liked');
  assert.equal(xhLike(db, friend, XID(1), -1), true, 'I take my like back');
  assert.equal(db.tree.xhair.items[XID(1)].l, 1);
  assert.equal(xhLike(db, friend, XID(1), -1), false);
  assert.equal(xhLike(db, friend, 'Xh000000000000000099'), false, 'no like for a crosshair that does not exist');
  // uses
  assert.equal(xhUse(db, friend, XID(1)), true);
  assert.equal(xhUse(db, friend, XID(1)), false, 'counted once per player');
  assert.equal(db.write('DELETE', `xhair/used/f1/${XID(1)}`, null, friend), false, 'the mark stays while the crosshair is there');
  assert.equal(db.write('PUT', `xhair/items/${XID(1)}/u`, 7, friend), false);
  assert.equal(db.tree.xhair.items[XID(1)].u, 1);
  // a banned player neither likes nor counts
  const d2 = startAmis({ banned: { x9: { at: T } } });
  assert.equal(xhPublish(d2, me, XID(1), 0), true);
  assert.equal(xhLike(d2, stranger, XID(1)), false); assert.equal(xhUse(d2, stranger, XID(1)), false);
  // once the crosshair is gone, the marks can go
  assert.equal(db.write('PATCH', '', { [`xhair/items/${XID(1)}`]: null, 'xhair/by/u1/0': null }, me), true);
  assert.equal(db.write('DELETE', `xhair/likes/x9/${XID(1)}`, null, stranger), true);
  assert.equal(db.write('DELETE', `xhair/used/f1/${XID(1)}`, null, friend), true);
  // account deletion: the lists go once the profile is gone
  assert.equal(xhPublish(db, friend, XID(5), 0), true); assert.equal(xhLike(db, stranger, XID(5)), true);
  assert.equal(db.write('DELETE', 'xhair/likes/x9', null, stranger), false, 'not while the profile exists');
  assert.equal(db.write('DELETE', 'users/x9', null, stranger), true);
  assert.equal(db.write('DELETE', 'xhair/likes/x9', null, stranger), true);
  assert.equal(db.write('DELETE', 'xhair/likes/f1', null, stranger), false);
}));

test('crosshair gallery: a report names the crosshair, the administrator marks it removed', frozen(() => {
  const db = startAmis();
  assert.equal(xhPublish(db, me, XID(1), 0), true);
  const rep = { uid: 'x9', name: 'Inconnu', target: 'u1', targetName: 'Moi', reason: 'shock', at: T, xh: { id: XID(1), name: 'Croix' } };
  assert.equal(db.write('PUT', `reports/${RID}`, rep, stranger), true);
  assert.equal(db.write('PUT', 'reports/Rep0rt00000000000002', { ...rep, xh: { id: 'nope', name: 'Croix' } }, stranger), false);
  assert.equal(db.write('PUT', 'reports/Rep0rt00000000000002', { ...rep, xh: { id: XID(1), name: 'Croix', more: 1 } }, stranger), false);
  assert.equal(db.read('reports', stranger), false); assert.equal(db.read('reports', admin), true);
  assert.equal(db.write('PUT', `reports/${RID}/status`, 'removed', stranger), false);
  assert.equal(db.write('DELETE', `xhair/items/${XID(1)}`, null, admin), true);
  assert.equal(db.write('PUT', `reports/${RID}/status`, 'removed', admin), true);
}));
