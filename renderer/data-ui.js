/* ---------------- Saved data: export, restore, and the message shown when a copy had to be used ----------------
 * Paramètres → À propos → « Exporter mes données » and « Restaurer une sauvegarde ». The files are handled by
 * src/store.js; this window only shows the list, asks for a confirmation and tells what happened.
 * Loaded after app.js (uses state, api, $, esc, toast, errMsg, fmtTime, userLoc).
 */
/** Date and time in the words of the interface: German in France has no format of its own, userLoc() would write the month in French. */
const dtLoc = () => { const l = document.documentElement.lang || 'fr'; return userLoc().startsWith(l) ? userLoc() : l === 'en' ? 'en-GB' : l; };
const dtDate = (ms) => new Date(ms).toLocaleString(dtLoc(), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** The two rows of Paramètres → À propos. */
const dataRows = () => `
      <div class="set-row"><div><b>Exporter mes données</b><span>Enregistre ton temps de jeu, tes succès et tes réglages dans un fichier, sans ton compte Google</span></div><button class="ghost" data-lib="export">Exporter</button></div>
      <div class="set-row"><div><b>Restaurer une sauvegarde</b><span>Reviens à une copie faite par Linkgeek ces derniers jours, ou à un fichier exporté</span></div><button class="ghost" data-lib="restore">Restaurer</button></div>`;

/** What a save contains, as one line: its date, the games, the playtime. */
function dataLine(c) {
  const tag = c.name ? `<em translate="no">${esc(c.name)}</em>` : `<em>${{ last: 'Dernière version', day: 'Copie du jour', before: 'Avant une restauration' }[c.kind]}</em>`;
  return `<span class="dt-t"><b translate="no">${esc(dtDate(c.date))}</b><small><span>${c.games} ${c.games > 1 ? 'jeux suivis' : 'jeu suivi'}</span><i></i><span>${fmtTime(c.seconds, '0 min')}</span></small></span>${tag}`;
}

/** Shows a window in the usual place; resolves with the data-dt of the button clicked (null: closed). */
function dataModal(html) {
  return new Promise((resolve) => {
    const root = $('#modal-root');
    root.innerHTML = `<div class="modal-bg"><div class="modal dt">${html}</div></div>`;
    root.onclick = (e) => {
      const b = e.target.closest('[data-dt]');
      if (!b && !e.target.classList.contains('modal-bg')) return;
      root.innerHTML = '';
      resolve(b && b.dataset.dt !== 'no' ? b.dataset.dt : null);
    };
  });
}

async function exportData() {
  const r = await api.exportData();
  if (r.path) toast('Données exportées. Garde ce fichier pour toi.', false, true);
}

async function restoreData() {
  const copies = await api.dataCopies();
  const id = await dataModal(`<h2>Restaurer une sauvegarde</h2>
    <p>Choisis celle à remettre en place. Tes données actuelles seront gardées de côté.</p>
    ${copies.length ? `<div class="dt-list">${copies.map((c) => `<button class="dt-row" data-dt="${esc(c.id)}">${dataLine(c)}</button>`).join('')}</div>`
    : '<p class="dt-none">Aucune copie pour le moment : Linkgeek en fait une chaque jour où tu l\'utilises.</p>'}
    <div class="row"><button class="ghost" data-dt="file">Choisir un fichier…</button><button class="ghost" data-dt="no">Annuler</button></div>`);
  if (!id) return;
  const save = id === 'file' ? await api.pickSave() : copies.find((c) => c.id === id);
  if (!save) return; // no file picked
  const ok = await dataModal(`<h2>Remettre cette sauvegarde ?</h2>
    <div class="dt-row">${dataLine(save)}</div>
    <p>Ton temps de jeu, tes succès, tes Geek Coins et tes réglages reviendront à ce moment-là. Ton compte reste connecté.</p>
    <p>Tes données actuelles ne sont pas perdues : tu les retrouveras dans la liste des sauvegardes. Linkgeek va redémarrer.</p>
    ${id === 'file' ? '<p>Ne restaure qu\'un fichier que tu as exporté toi-même.</p>' : ''}
    <div class="row"><button class="ghost" data-dt="no">Annuler</button><button class="primary" data-dt="yes">Restaurer</button></div>`);
  if (!ok) return;
  await api.restoreData(id);
  const root = $('#modal-root');
  root.onclick = null;
  root.innerHTML = '<div class="modal-bg"><div class="modal dt"><h2>Sauvegarde restaurée</h2><p>Linkgeek redémarre…</p></div></div>';
}

/** At start: library.json could not be read (or was gone). Shown until the player has answered. */
async function dataNotice(n) {
  const file = n.file ? `<p>Le fichier abîmé est gardé dans le dossier de Linkgeek, sous ce nom :</p><p class="dt-file" translate="no">${esc(n.file)}</p>` : '';
  const a = await dataModal(n.kind === 'restored' ? `<h2>Tes données ont été restaurées</h2>
    <p>${n.why === 'missing' ? 'Ton fichier de données avait disparu.' : 'Ton fichier de données était illisible.'} <span>Linkgeek a remis la copie valide la plus récente :</span></p>
    <div class="dt-row"><span class="dt-t"><b translate="no">${esc(dtDate(n.date))}</b></span></div>
    <p>Ce que tu as fait après cette date peut manquer.</p>${file}
    <div class="row"><button class="ghost" data-dt="folder">Ouvrir le dossier</button><button class="primary" data-dt="yes">J'ai compris</button></div>`
    : `<h2>Tes données n'ont pas pu être lues</h2>
    <p>Ton fichier de données était illisible, et Linkgeek n'a trouvé aucune copie valide. Il repart de zéro.</p>${file}
    <p>Si tu as déjà exporté tes données, tu peux les remettre maintenant.</p>
    <div class="row"><button class="ghost" data-dt="restore">Restaurer une sauvegarde</button><button class="primary" data-dt="yes">J'ai compris</button></div>`);
  if (!a) return dataNotice(n); // a click next to the window does not count as an answer
  await api.dataNotice(true);
  if (a === 'folder') api.openDataFolder();
  if (a === 'restore') await restoreData().catch((e) => toast(errMsg(e), true));
  maybeOnboard(); // the welcome screen waited behind this one
}

const dataSaveFailed = (x) => toast(x.full ? 'Le disque est plein : Linkgeek ne peut plus enregistrer tes données. Libère un peu de place.'
  : 'Linkgeek n\'arrive pas à enregistrer tes données. Il réessaie toutes les 30 secondes.', true, true);

api.onDataSaveFailed(dataSaveFailed);
(async () => {
  const n = await api.dataNotice();
  while (!state.settings) await new Promise((r) => setTimeout(r, 100)); // the language, for the dates
  if (n.failed) dataSaveFailed(n.failed);
  if (n.recovery) dataNotice(n.recovery);
})();
