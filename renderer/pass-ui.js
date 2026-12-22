/* Link Pass (season pass) — the widget at the top of the Défis page, and the LinkCoins.
 * Data and rules: src/seasonpass.js (main process); LinkCoins: src/shop.js.
 * Two rows per page of 10 tiers: free (top) and paid (bottom, unlocked with 1 000 LinkCoins).
 * Loaded after app.js (uses state, esc, COIN, fmtCoins, toast, …). Strings are French; the
 * English layer (i18n.js) translates them in the DOM. */

const SP_XP = '<span class="sp-xp-ic">XP</span>';
/** LinkCoin: same outlined hexagon as the Geek Coin (COIN in app.js), with the Linkgeek « L » filled inside. */
const LCOIN = '<svg class="lcoin" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path class="lc-hex" d="M12 2.6 20.2 7.3v9.4L12 21.4 3.8 16.7V7.3z"/><rect class="lc-l" x="10.5" y="6.8" width="2.5" height="6.5" rx=".5"/><path class="lc-l" d="M8.9 16.9 11 14.8h5l-2.1 2.1z"/></svg>';
const LP_PER_PAGE = 10;

/** One reward as icon + amount(s). */
function spReward(r, short = false) {
  const parts = [];
  if (r.coins) parts.push(`<span class="sp-rw coins">${COIN}<b>${fmtCoins(r.coins)}</b>${short ? '' : '<small>Geek Coins</small>'}</span>`);
  if (r.xp) parts.push(`<span class="sp-rw xp">${SP_XP}<b>${fmtCoins(r.xp)}</b>${short ? '' : '<small>XP</small>'}</span>`);
  return parts.join('');
}

let spLoading = null; // one request at a time
function loadPass() {
  if (!spLoading) {
    spLoading = api.passGet().then((p) => {
      state.pass = p;
      if (state.view === 'challenges' || (state.view === 'settings' && state.settingsTab === 'admin')) renderSoon();
    }).catch((e) => console.error(e)).finally(() => { spLoading = null; });
  }
  return spLoading;
}

const lpPages = () => Math.ceil(((state.pass && state.pass.tiers) || 100) / LP_PER_PAGE);
/** Page shown: the one of the tier being earned, until the player changes it. */
function lpPage() {
  const p = state.pass;
  if (state.lpPage == null || state.lpSeason !== p.season) {
    state.lpSeason = p.season;
    state.lpPage = Math.min(lpPages() - 1, Math.floor(Math.min(p.tier, p.tiers - 1) / LP_PER_PAGE));
  }
  return Math.max(0, Math.min(lpPages() - 1, state.lpPage));
}

const LP_CHECK = '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const LP_LOCK = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

/** One cell of the grid (r = reward with its state, paid = bottom row). */
function lpCell(r, paid) {
  // colour of the cell: gold = Geek Coins, blue = XP, both = coins + XP (the paid row is always purple)
  const kind = paid ? '' : r.coins && r.xp ? ' k-both' : r.coins ? ' k-gold' : r.xp ? ' k-blue' : '';
  const cls = `lp-c ${r.size} ${r.state}${paid ? ' paid' : ''}${kind}${!paid && r.tier === state.pass.tier + 1 ? ' next' : ''}`;
  const tag = paid ? '' : `<span class="lp-tg">${r.tier}</span>`;
  const mark = r.state === 'claimed' ? `<i class="lp-m ok">${LP_CHECK}</i>` : r.state === 'locked' || (paid && r.state === 'empty' && !state.pass.premium) ? `<i class="lp-m lock">${LP_LOCK}</i>` : '';
  const inner = `${tag}${mark}<span class="lp-r">${r.state === 'empty' ? '<span class="lp-soon">Bientôt</span>' : spReward(r, true)}</span>${r.state === 'ready' ? '<span class="lp-go">Récupérer</span>' : ''}`;
  return r.state === 'ready'
    ? `<button type="button" class="${cls}" data-pass-claim="${r.tier}"${paid ? ' data-paid="1"' : ''} title="Récupérer le palier ${r.tier}">${inner}</button>`
    : `<div class="${cls}">${inner}</div>`;
}

/** The Link Pass widget at the top of Défis. */
function passHero() {
  const p = state.pass;
  if (!p) { loadPass(); return '<div class="lp lp-loading"></div>'; }
  const page = lpPage();
  const from = page * LP_PER_PAGE;
  const free = p.rewards.slice(from, from + LP_PER_PAGE);
  const paid = p.paid.slice(from, from + LP_PER_PAGE);
  const pct = p.max ? 100 : Math.min(100, (p.into / p.perTier) * 100);
  const when = p.upcoming ? `<span>Commence dans ${p.startsIn} jour${p.startsIn > 1 ? 's' : ''}</span>`
    : `<span>Fin de la saison : ${p.daysLeft} jour${p.daysLeft > 1 ? 's' : ''}</span>`;
  const lcNow = (state.shop && state.shop.linkCoins) || 0;
  return `<div class="lp${p.premium ? ' owned' : ''}">
    <div class="lp-head">
      <span class="lp-wm" aria-hidden="true">Saison ${p.season}</span>
      <div class="lp-title"><h2>Link Pass</h2><div class="lp-chip"><span>Saison ${p.season}</span>${when}</div></div>
      <div class="lp-lv">
        <div class="lp-tier"><small>Palier</small><b>${p.tier}</b></div>
        <div class="lp-xp">
          <div class="lp-xp-top"><span>${p.max ? 'Passe terminé' : `${p.into} / ${p.perTier} XP`}</span>${p.max ? '' : `<span class="lp-to">▸ ${p.tier + 1}</span>`}</div>
          <div class="a-bar"><i style="width:${pct.toFixed(1)}%"></i></div>
        </div>
      </div>
      <div class="lp-pager">
        <button type="button" class="lp-arrow" data-lp-page="-1" ${page ? '' : 'disabled'} title="Page précédente">‹</button>
        <span>Page ${page + 1} / ${lpPages()}</span>
        <button type="button" class="lp-arrow" data-lp-page="1" ${page < lpPages() - 1 ? '' : 'disabled'} title="Page suivante">›</button>
      </div>
    </div>
    <div class="lp-grid${paid.every((r) => r.state === 'empty') ? ' nopaid' : ''}" style="--lp-n:${free.length}">
      <div class="lp-side lp-free"><b>Gratuit</b><span>Pour tous</span></div>
      ${free.map((r) => lpCell(r, false)).join('')}
      <div class="lp-side lp-paid">${p.premium
        ? `<b>Link Pass</b><span class="lp-own">${LP_CHECK}Débloqué</span>`
        : `<b>Link Pass</b><button type="button" class="lp-buy" data-pass-buy>${LCOIN}<span>${fmtCoins(p.price)}</span></button><span class="lp-have">Tu as ${fmtCoins(lcNow)} LinkCoins</span>`}</div>
      ${paid.map((r) => lpCell(r, true)).join('')}
    </div>
    <div class="lp-foot">
      <p><b>Comment avancer :</b> <span>termine tes défis ci-dessous (100 XP de défi = 1 palier).</span> <span>À la fin de la saison, les récompenses atteintes mais pas récupérées te sont données automatiquement.</span></p>
      ${p.ready ? `<button class="btn-play sm" data-pass-all><span>Tout récupérer</span><span class="sp-count">${p.ready}</span></button>`
        : p.upcoming ? '<span class="sp-hint">L\'XP de tes défis comptera dès le début de la saison.</span>' : ''}
    </div>
  </div>`;
}

/** Small "+35" that flies up from a cell. */
function spFly(cell, r) {
  if (!cell || !r || !(r.coins || r.xp)) return;
  const box = cell.getBoundingClientRect();
  const f = document.createElement('div');
  f.className = 'sp-fly';
  f.innerHTML = spReward(r, true);
  f.style.left = `${box.left + box.width / 2}px`;
  f.style.top = `${box.top + 10}px`;
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 1300);
}

function spAfter(out) {
  state.pass = out.pass;
  if (state.shop) { state.shop.coins = out.coins; state.shop.linkCoins = out.linkCoins; }
  renderSidebar();
  if (state.view === 'challenges') render(true);
}
const spErr = (e) => toast(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true);

let spBusy = false;
async function spClaim(cell) {
  if (spBusy) return;
  spBusy = true;
  try {
    cell.classList.add('claiming');
    const out = await api.passClaim(Number(cell.dataset.passClaim), cell.dataset.paid === '1');
    spFly(cell, out.res);
    await new Promise((res) => setTimeout(res, 380));
    spAfter(out);
  } catch (e) { spErr(e); cell.classList.remove('claiming'); }
  spBusy = false;
}

async function spClaimAll() {
  if (spBusy) return;
  spBusy = true;
  try {
    const cells = [...document.querySelectorAll('.lp-grid .lp-c.ready')];
    cells.forEach((c, i) => setTimeout(() => c.classList.add('claiming'), Math.min(i * 40, 400)));
    const out = await api.passClaimAll();
    const all = (c) => (c.dataset.paid === '1' ? out.pass.paid : out.pass.rewards)[Number(c.dataset.passClaim) - 1];
    cells.slice(0, 6).forEach((c, i) => setTimeout(() => spFly(c, all(c)), i * 70));
    await new Promise((res) => setTimeout(res, 420));
    spAfter(out);
    if (out.res.coins) coinToast(out.res.coins, 'Link Pass');
  } catch (e) { spErr(e); }
  spBusy = false;
}

/** « Débloquer le Link Pass » for 1 000 LinkCoins, with a confirmation. */
function spBuy() {
  const p = state.pass;
  const have = (state.shop && state.shop.linkCoins) || 0;
  const miss = Math.max(0, p.price - have);
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-bg"><div class="modal lp-buy-modal">
    <div class="lp-buy-ic">${LCOIN}</div>
    <h2>Débloquer le Link Pass</h2>
    <p>La ligne payante de la saison ${p.season} se débloque pour ${fmtCoins(p.price)} LinkCoins. Les paliers déjà atteints deviennent récupérables tout de suite.</p>
    <div class="lp-buy-bal"><span>Tes LinkCoins</span><b>${LCOIN}${fmtCoins(have)}</b></div>
    ${miss ? `<p class="set-warn">Il te manque ${fmtCoins(miss)} LinkCoins</p>` : ''}
    <div class="lp-buy-act"><button class="ghost" data-m="cancel">Annuler</button><button class="btn-play sm" data-m="buy" ${miss ? 'disabled' : ''}>${LCOIN}<span>Débloquer · ${fmtCoins(p.price)}</span></button></div>
  </div></div>`;
  const close = () => { root.innerHTML = ''; document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  root.onclick = async (e) => {
    const b = e.target.closest('[data-m]');
    if (b && b.dataset.m === 'buy') {
      b.disabled = true;
      try {
        const out = await api.passBuy();
        close();
        spAfter(out);
        const row = document.querySelector('.lp');
        if (row) row.classList.add('just-owned');
        toast('Link Pass débloqué !');
      } catch (err) { spErr(err); b.disabled = false; }
      return;
    }
    if (b || e.target.classList.contains('modal-bg')) close();
  };
}

/** Toast « Palier X atteint » (merged into the level-up toast when both come together, see onChallengesDone). */
function passToast(to) {
  const t = document.createElement('div');
  t.className = 'toast ach sp-toast';
  t.innerHTML = `<span class="sp-toast-n"><small>Palier</small>${to}</span><div><small>Link Pass</small><b>Palier ${to} atteint !</b><span>Récupère ta récompense</span></div>`;
  t.addEventListener('click', () => { state.lpPage = null; go('challenges'); });
  $('#toasts').appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .4s'; }, 6000);
  setTimeout(() => t.remove(), 6500);
}

/** End of a season: what was given automatically. */
function onPassSeasonEnd(s) {
  if (s && ((s.tiers && s.tiers.length) || (s.paidTiers && s.paidTiers.length))) {
    const t = document.createElement('div');
    t.className = 'toast ach sp-toast';
    t.innerHTML = `<span class="sp-toast-n">🎟️</span><div><small>Fin de la saison ${s.season}</small><b>${[s.coins ? `+${fmtCoins(s.coins)} Geek Coins` : '', s.xp ? `+${fmtCoins(s.xp)} XP` : ''].filter(Boolean).join(' · ')}</b><span>Récompenses non récupérées données automatiquement</span></div>`;
    $('#toasts').appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .4s'; }, 9000);
    setTimeout(() => t.remove(), 9500);
  }
  state.lpPage = null;
  loadPass();
  loadShop();
}

/** LinkCoins counter in the top bar, left of the Geek Coins (called from renderSidebar). */
function renderLinkCoins() {
  const el = document.getElementById('tb-lc');
  if (!el) return;
  el.hidden = !state.shop;
  if (!state.shop) return;
  const n = state.shop.linkCoins || 0;
  el.innerHTML = `${LCOIN}<b>${fmtCoins(n)}</b>`;
  el.title = `${fmtCoins(n)} LinkCoins`;
}
function linkCoinToast(c) {
  const t = document.createElement('div');
  t.className = 'toast coin-toast lc-toast';
  t.innerHTML = `${LCOIN}<div><b>${c.n < 0 ? '−' : '+'}${fmtCoins(Math.abs(c.n))} LinkCoins</b><span>${esc(c.why)}</span></div>`;
  $('#toasts').appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .4s'; }, 4200);
  setTimeout(() => t.remove(), 4700);
}

api.onPassSeasonEnd(onPassSeasonEnd);
api.onPassChanged(loadPass);
api.onLinkCoins((c) => { linkCoinToast(c); loadShop(); });

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-pass-open]') || e.target.closest('#tb-lc')) { state.lpPage = null; go('challenges'); return; }
  const pg = e.target.closest('[data-lp-page]');
  if (pg) { state.lpPage = lpPage() + Number(pg.dataset.lpPage); render(true); return; }
  const one = e.target.closest('[data-pass-claim]');
  if (one) { spClaim(one); return; }
  if (e.target.closest('[data-pass-all]')) { spClaimAll(); return; }
  if (e.target.closest('[data-pass-buy]')) spBuy();
});
// mouse wheel over the grid turns the pages
document.addEventListener('wheel', (e) => {
  const g = e.target.closest('.lp-grid');
  if (!g || Math.abs(e.deltaY) < 20 || spBusy) return;
  const next = Math.max(0, Math.min(lpPages() - 1, lpPage() + (e.deltaY > 0 ? 1 : -1)));
  if (next === lpPage()) return;
  e.preventDefault();
  const now = Date.now();
  if (now - (state.lpWheelAt || 0) < 350) return;
  state.lpWheelAt = now;
  state.lpPage = next;
  render(true);
}, { passive: false });
