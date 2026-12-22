// Crosshair gallery (src/xhgallery.js) against a small in-memory stand-in for the online database.
const test = require('node:test');
const assert = require('node:assert/strict');
const XH = require('../src/crosshair');
const { Gallery, badName, sortItems, SLOTS } = require('../src/xhgallery');

const parts = (p) => String(p).split('/').filter(Boolean);
function fakeOnline(uid, name = 'Moi', tree = {}) {
  const get = (p) => parts(p).reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), tree);
  const set = (p, v) => {
    const ks = parts(p); let o = tree;
    for (const k of ks.slice(0, -1)) o = o[k] && typeof o[k] === 'object' ? o[k] : (o[k] = {});
    const val = v && typeof v === 'object' ? JSON.parse(JSON.stringify(v), (k, x) => (x && x['.sv'] === 'timestamp' ? tree.now : x)) : v;
    if (val === null || val === undefined) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = val;
  };
  const online = {
    tree, calls: [], session: { uid }, rates: 0, fail: null,
    getIdentity: () => ({ name }),
    async db(method, path, body, query) {
      this.calls.push([method, path]);
      if (this.fail) { const e = this.fail; this.fail = null; throw e; }
      if (method === 'GET') {
        let v = get(path);
        if (query && v && typeof v === 'object') {
          const key = JSON.parse(query.orderBy);
          v = Object.fromEntries(Object.entries(v).sort((a, b) => (a[1][key] || 0) - (b[1][key] || 0)).slice(-query.limitToLast));
        }
        return v === undefined ? null : JSON.parse(JSON.stringify(v));
      }
      if (method === 'PATCH') { for (const [k, v] of Object.entries(body)) set(`${path}/${k}`, v); return null; }
      set(path, method === 'DELETE' ? null : body); return null;
    },
    async rated(kind, updates) { assert.equal(kind, 'xh'); this.rates++; return this.db('PATCH', '', updates); },
  };
  Object.defineProperty(tree, 'now', { value: 1000, writable: true, enumerable: false });
  return online;
}
const V = XH.decode('0;P;c;5;h;0;0l;4;0o;2;0a;1;0f;0;1b;0').v;
const row = (uid, over = {}) => ({ uid, by: 'Autre', name: 'Croix', game: 'valorant', p: XH.pack('valorant', V), slot: '0', at: 500, l: 0, u: 0, ...over });
const ID = (n) => 'Xh' + String(n).padStart(18, '0');

test('names that are not published', () => {
  for (const ok of ['Croix verte', 'TenZ', 'Therapist', 'Scunthorpe', 'Nigeria', 'Snake bite', 'Classique CS', 'sexy dot', 'Vandal SS', 'grape', 'Point 1-4-2']) assert.equal(badName(ok), false, ok);
  for (const bad of ['c0nn4rd', 'F.U.C.K', 'fuuuck you', 'n1gg3r', 'PD', 'Hitler', 'le sexe', 'rape', 'Sal0pe', 'ENCULÉ', 'b!tch']) assert.equal(badName(bad), true, bad);
});

test('the payload of a published crosshair is the one shared in the chat, for every game', () => {
  for (const game of XH.FORMATS) {
    const v = XH.clean(game, XH.defaults(game)); const p = XH.pack(game, v);
    assert.match(p, /^[0-9A-Za-z.;#-]{1,420}$/, game);
    assert.deepEqual(XH.unpack(game, p), v, game);
  }
  assert.equal(XH.unpack('valorant', '<script>'), null);
  assert.equal(XH.unpack('cs2', XH.pack('valorant', V)), null, 'a code of another game is refused');
  assert.equal(XH.pack('minecraft', V), null);
});

test('publishing: cleaned, filtered, counted against the anti-spam limit and the ten places', async () => {
  const online = fakeOnline('u1'); const g = new Gallery({ online, now: () => online.tree.now });
  await assert.rejects(g.publish({ name: '  ', game: 'valorant', v: V }), /Donne un nom/);
  await assert.rejects(g.publish({ name: 'fuck', game: 'valorant', v: V }), /ne peut pas être publié/);
  await assert.rejects(g.publish({ name: 'Croix', game: 'minecraft', v: V }), /Jeu inconnu/);
  assert.equal(online.rates, 0, 'nothing was sent');
  const id = await g.publish({ name: ' Croix [duel] ', game: 'valorant', v: V });
  const saved = online.tree.xhair.items[id];
  assert.deepEqual(saved, { uid: 'u1', by: 'Moi', name: XH.cleanName(' Croix [duel] '), game: 'valorant', p: XH.pack('valorant', V), slot: '0', at: 1000, l: 0, u: 0 });
  assert.equal(online.tree.xhair.by.u1['0'], id);
  await assert.rejects(g.publish({ name: 'Encore', game: 'valorant', v: V }), /déjà publié/);
  let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280; // nine more, all different
  for (let i = 1; i < SLOTS;) { try { await g.publish({ name: 'N' + i, game: 'cs2', v: XH.random('cs2', rnd) }); i++; } catch (e) { assert.match(e.message, /déjà publié/); } }
  const view = g.view();
  assert.deepEqual(view.slots, { used: 10, max: 10 });
  assert.equal(view.items.length, 10); assert.ok(view.items.every((x) => x.mine));
  await assert.rejects(g.publish({ name: 'Onze', game: 'overwatch', v: XH.defaults('overwatch') }), /déjà 10 viseurs/);
  // a pseudo that does not pass is not shown either
  const o2 = fakeOnline('u2', 'connard'); const g2 = new Gallery({ online: o2 });
  await assert.rejects(g2.publish({ name: 'Croix', game: 'valorant', v: V }), /pseudo/);
  // signed out
  const g3 = new Gallery({ online: { session: null } });
  await assert.rejects(g3.publish({ name: 'Croix', game: 'valorant', v: V }), /Connecte-toi/);
  assert.deepEqual(await g3.list(), { online: false, me: null, admin: false, items: [], slots: { used: 0, max: 10 } });
});

test('reading: what is unreadable, badly named or from a blocked player is not shown', async () => {
  const online = fakeOnline('u1', 'Moi', { xhair: {
    items: {
      [ID(1)]: row('a1', { name: 'Bonne', l: 3, u: 7, at: 900 }),
      [ID(2)]: row('a1', { name: 'fuck off' }),
      [ID(3)]: row('a2', { by: 'salope' }),
      [ID(4)]: row('a3', { p: 'pas un code' }),
      [ID(5)]: row('bl', { name: 'Bloqué' }),
      [ID(6)]: row('a4', { game: 'tetris' }),
      [ID(7)]: row('u1', { name: 'Le mien', slot: '2' }),
      'pas-un-id': row('a5'),
    },
    likes: { u1: { [ID(1)]: true } }, used: { u1: { [ID(1)]: true } }, by: { u1: { 2: ID(7), 5: ID(99) } },
  } });
  const g = new Gallery({ online, isBlocked: (u) => u === 'bl', now: () => 1000 });
  const v = await g.list();
  assert.deepEqual(v.items.map((x) => x.name).sort(), ['Bonne', 'Le mien']);
  const it = v.items.find((x) => x.name === 'Bonne');
  assert.deepEqual({ likes: it.likes, uses: it.uses, liked: it.liked, used: it.used, mine: it.mine, by: it.by }, { likes: 3, uses: 7, liked: true, used: true, mine: false, by: 'Autre' });
  assert.deepEqual(it.v, V); assert.ok(it.trend > 0);
  assert.deepEqual(v.slots, { used: 1, max: 10 }, 'a slot whose crosshair is gone is free');
  // kept 30 seconds
  const n = online.calls.length; await g.list(); assert.equal(online.calls.length, n);
  await g.list(true); assert.ok(online.calls.length > n);
  // the administrator sees the crosshairs of blocked players too (to remove them)
  const ga = new Gallery({ online, isBlocked: (u) => u === 'bl', isAdmin: () => true });
  assert.ok((await ga.list()).items.some((x) => x.name === 'Bloqué'));
});

test('« J\'aime » and « Utiliser »: one write with my mark, counted once', async () => {
  const online = fakeOnline('u1', 'Moi', { xhair: { items: { [ID(1)]: row('a1', { l: 4, u: 2 }), [ID(2)]: row('u1', { slot: '0' }) }, by: { u1: { 0: ID(2) } } } });
  const g = new Gallery({ online }); await g.list();
  await g.like(ID(1), true);
  assert.equal(online.tree.xhair.items[ID(1)].l, 5); assert.equal(online.tree.xhair.likes.u1[ID(1)], true);
  const calls = online.calls.length; await g.like(ID(1), true); assert.equal(online.calls.length, calls, 'already liked: nothing sent');
  assert.equal(g.view().items.find((x) => x.id === ID(1)).liked, true);
  await g.like(ID(1), false);
  assert.equal(online.tree.xhair.items[ID(1)].l, 4); assert.equal(online.tree.xhair.likes.u1[ID(1)], undefined);
  // somebody liked in between: the write is refused once, read again and sent again
  online.tree.xhair.items[ID(1)].l = 9; const denied = new Error('refusé'); denied.denied = true;
  const real = online.db; let first = true;
  online.db = async function (m, p, b, q) { if (m === 'PATCH' && first) { first = false; throw denied; } return real.call(this, m, p, b, q); };
  await g.like(ID(1), true); assert.equal(online.tree.xhair.items[ID(1)].l, 10);
  online.db = real;
  // uses
  assert.equal(await g.use(ID(1)), true); assert.equal(online.tree.xhair.items[ID(1)].u, 3);
  assert.equal(await g.use(ID(1)), false, 'once per player'); assert.equal(online.tree.xhair.items[ID(1)].u, 3);
  assert.equal(await g.use(ID(2)), false, 'not my own'); assert.equal(online.tree.xhair.items[ID(2)].u, 0);
  // a crosshair that left the gallery
  delete online.tree.xhair.items[ID(1)];
  await assert.rejects(g.like(ID(1), false), /plus dans la galerie/);
  assert.equal(g.view().items.some((x) => x.id === ID(1)), false);
  await assert.rejects(g.like('nope', true), /introuvable/);
});

test('removing: mine with its place, any for the administrator, nothing else', async () => {
  const tree = { xhair: { items: { [ID(1)]: row('a1'), [ID(2)]: row('u1', { slot: '4' }) }, by: { u1: { 4: ID(2) } } } };
  const online = fakeOnline('u1', 'Moi', tree); const g = new Gallery({ online }); await g.list();
  await assert.rejects(g.remove(ID(1)), /tes propres viseurs/);
  await g.remove(ID(2));
  assert.equal(tree.xhair.items[ID(2)], undefined); assert.deepEqual(tree.xhair.by.u1, {});
  assert.deepEqual(g.view().slots, { used: 0, max: 10 });
  const ga = new Gallery({ online, isAdmin: () => true }); await ga.list();
  await ga.remove(ID(1)); assert.deepEqual(tree.xhair.items, {});
});

test('sorts: recent, most liked, trending (likes and uses, worth less with age)', () => {
  const H = 3600000; const now = 100 * H;
  const items = [
    { id: 'old-star', at: now - 90 * H, likes: 40, uses: 30 },
    { id: 'fresh', at: now - 1 * H, likes: 6, uses: 4 },
    { id: 'new', at: now, likes: 0, uses: 0 },
    { id: 'mid', at: now - 20 * H, likes: 10, uses: 2 },
  ];
  assert.deepEqual(sortItems(items, 'new', now).map((x) => x.id), ['new', 'fresh', 'mid', 'old-star']);
  assert.deepEqual(sortItems(items, 'top', now).map((x) => x.id), ['old-star', 'mid', 'fresh', 'new']);
  assert.deepEqual(sortItems(items, 'trend', now).map((x) => x.id), ['fresh', 'mid', 'old-star', 'new']);
});

test('account deletion: my crosshairs leave the gallery, then my lists', async () => {
  const tree = { xhair: { items: { [ID(1)]: row('a1'), [ID(2)]: row('u1', { slot: '1' }), [ID(3)]: row('u1', { slot: '7' }) }, by: { u1: { 1: ID(2), 7: ID(3) } }, likes: { u1: { [ID(1)]: true } } } };
  const online = fakeOnline('u1', 'Moi', tree); const g = new Gallery({ online });
  await g.deleteMine();
  assert.deepEqual(Object.keys(tree.xhair.items), [ID(1)]);
  assert.deepEqual(g.lateDeletePaths(), ['xhair/by/u1', 'xhair/likes/u1', 'xhair/used/u1', 'rate/u1/xh']);
});
