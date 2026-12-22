# Activer Twitch (compte vérifié + « EN LIVE ») (à faire une seule fois)

Le lien Twitch passe par 4 fonctions sur ton serveur Firebase. Elles gardent le secret
de l'application Twitch. Tant qu'elles ne sont pas déployées, le bouton « Connecter Twitch »
affiche « Le serveur Twitch de Linkgeek est indisponible pour le moment ».

Ce qui est déjà fait : le forfait Blaze, l'outil Firebase (`firebase login`, `firebase use`)
et le secret `TWITCH_CLIENT_SECRET` (`firebase functions:secrets:set`). Si ce n'est pas le cas,
suis d'abord les étapes 2 à 4 de DEPLOYER-TRACKER.md.

## 1. Vérifier l'application Twitch
1. Va sur https://dev.twitch.tv/console/apps et ouvre l'application de Linkgeek.
2. **Type de client : « Confidentiel »**. C'est obligatoire : le serveur a besoin du secret pour savoir qui est en live.
3. L'identifiant client doit être `m2thbvbhzdjcxzi05dto51rct43hm0` (il est écrit dans `functions/twitch.js`).

## 2. Déployer les fonctions (PowerShell)
```powershell
cd "$HOME\Documents\Linkgeek-projet\firebase\functions"
npm install
npm test
cd ..
firebase deploy --only functions
```
- `npm test` doit afficher « pass 18 » et « fail 0 ».
- Si Firebase demande d'**activer l'API Cloud Scheduler** (ou « Cloud Scheduler API »), réponds **oui** (`Y`).
  C'est elle qui lance la vérification des lives toutes les 2 minutes.
- Le déploiement crée `twitchLinkStart`, `twitchLinkPoll`, `twitchUnlink` et `twitchLiveCheck`
  (et met à jour `fortniteStats`), tous en europe-west1.

## 3. Copier les nouvelles règles de la base de données
1. Dans Linkgeek : Paramètres → **Admin** → « Règles Firebase avec ton compte admin » → **Copier les règles**
   (le bouton remplace `__ADMIN_EMAIL__` par ton e-mail).
2. Console Firebase → Realtime Database → **Règles** → remplace tout par ce que tu viens de copier → **Publier**.

Les nouvelles règles ajoutent `twitch`, `twitchLive`, `twitchOwners` et `twitchDevice` :
seul le serveur peut les écrire ; un joueur et ses amis peuvent lire son compte Twitch et son live.

## 4. Tester
1. Lance Linkgeek (`npm start` à la racine du projet), connecte-toi avec Google.
2. Paramètres → Compte → **Connecter Twitch** → Ouvrir Twitch → Activer.
3. Lance un live sur Twitch : au bout de 2 minutes au plus, ton profil affiche « EN LIVE ».

## 5. Publier
Publie une nouvelle version (voir PUBLIER.md) pour que tes amis aient le bouton Twitch et le badge « EN LIVE ».

## Coût
Dans la partie gratuite de Google Cloud pour un petit launcher : environ 21 600 vérifications par mois
(2 millions gratuites), 1 tâche Cloud Scheduler (3 gratuites par compte de facturation, sinon 0,10 $ par mois)
et quelques centaines de Mo de base de données par mois (10 Go gratuits).
