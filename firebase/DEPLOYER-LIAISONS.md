# Activer les comptes liés Discord, Epic Games et YouTube (à faire une seule fois par service)

Les trois liaisons passent par des fonctions de ton serveur Firebase (europe-west1). Elles gardent
les secrets des applications : **aucun secret ni jeton n'arrive sur le PC d'un joueur**, et le jeton
d'accès du joueur est révoqué dès que son compte est vérifié (il n'est jamais enregistré).

Une seule adresse de retour sert pour les trois services :

```
https://europe-west1-linkgeek-edff5.cloudfunctions.net/linkReturn
```

Tant qu'un service n'est pas activé, son bouton affiche « Bientôt disponible » dans Linkgeek.
Un service est activé quand **son identifiant client est écrit dans `functions/links-config.js`**
et que **ses secrets sont enregistrés**. Un service sans identifiant client n'est pas déployé :
`firebase deploy` ne te demande donc pas ses secrets.

Ce qui est déjà fait : le forfait Blaze, l'outil Firebase (`firebase login`, `firebase use`),
Cloud Scheduler (activé pour Twitch) et l'identifiant client Discord dans `links-config.js`.

---

## A. Discord (déjà prêt dans le code)

1. Va sur https://discord.com/developers/applications et ouvre l'application de Linkgeek
   (identifiant client `1571118137384894535`).
2. **OAuth2 → Redirects → Add Redirect** : colle l'adresse de retour ci-dessus → **Save Changes**.
3. **OAuth2 → Client Secret → Reset Secret**, copie-le, puis dans PowerShell :
   ```powershell
   cd "$HOME\Documents\Linkgeek-projet\firebase"
   firebase functions:secrets:set DISCORD_CLIENT_SECRET
   ```
   Colle le secret quand on te le demande (il ne s'affiche pas, c'est normal).
4. Le jeton du bot sert à ajouter le joueur au serveur (case « Rejoindre le serveur Discord LinkGeek ») :
   ```powershell
   firebase functions:secrets:set DISCORD_BOT_TOKEN
   ```
   Colle le jeton du bot (le même que celui du dossier `discord-bot`). Discord exige que **le bot
   appartienne à la même application** que l'identifiant client, et qu'il ait la permission
   **Créer une invitation** sur le serveur. Sinon, le compte est quand même lié, mais le joueur
   n'est pas ajouté au serveur.
5. Relance le bot Discord (« Arreter le bot.cmd » puis « Lancer le bot.cmd ») : il écoute maintenant
   les liaisons et donne le rôle de rang en quelques secondes, et le salon « lier-son-compte »
   explique le nouveau bouton (`/lier` marche toujours).

## B. Epic Games

1. Va sur https://dev.epicgames.com/portal et connecte-toi. Crée une **organisation** si tu n'en as pas.
2. **Créer un produit** (nom : Linkgeek).
3. **Paramètres du produit → Clients → Ajouter un client**. Choisis une politique de client qui permet
   la connexion des joueurs (le portail propose « GameClient » : vérifie sur la page que la connexion
   de comptes Epic est cochée). Note l'**identifiant client** et le **secret client**.
4. **Epic Account Services → Créer une application** :
   - **Marque** : nom « Linkgeek », site web, adresse de la politique de confidentialité
     (`site/confidentialite.html` une fois en ligne), logo.
   - **Autorisations** : laisse seulement **Profil de base** (Basic Profile). Rien d'autre.
   - **Clients liés** : choisis le client de l'étape 3 et colle l'adresse de retour comme
     **Redirect URL**.
5. Dans `firebase/functions/links-config.js`, remplace `epic: { clientId: null }` par
   `epic: { clientId: 'l-identifiant-client' }`.
6. Le secret :
   ```powershell
   firebase functions:secrets:set EPIC_CLIENT_SECRET
   ```
7. **Avant la validation de la marque (« brand review ») par Epic, seuls les membres de ton
   organisation Epic peuvent se connecter.** Pour tester, ajoute ton compte Epic dans
   Organisation → Membres. Quand tout marche, envoie la demande de validation depuis l'application
   Epic Account Services (quelques jours).

## C. YouTube

1. Va sur https://console.cloud.google.com et choisis le projet **linkgeek-edff5**
   (c'est le même projet que Firebase).
2. **API et services → Bibliothèque → YouTube Data API v3 → Activer.**
3. **Google Auth Platform → Accès aux données → Ajouter des champs d'application** : coche
   `.../auth/youtube.readonly` → Enregistrer.
   La connexion Google principale de Linkgeek ne change pas : elle ne demande jamais ce champ.
   Il n'est demandé qu'au joueur qui clique sur « Connecter YouTube ».
4. **Google Auth Platform → Clients → Créer un client** :
   - Type : **Application Web**, nom : « Linkgeek YouTube ».
   - **URI de redirection autorisés** : colle l'adresse de retour ci-dessus.
   - Crée, puis note l'**ID client** et le **code secret du client**.
5. **API et services → Identifiants → Créer des identifiants → Clé API**. Clique sur la clé →
   **Restrictions de l'API → Restreindre la clé → YouTube Data API v3** → Enregistrer.
6. Dans `firebase/functions/links-config.js`, remplace `youtube: { clientId: null }` par
   `youtube: { clientId: 'l-id-client.apps.googleusercontent.com' }`.
7. Les deux secrets :
   ```powershell
   firebase functions:secrets:set YOUTUBE_CLIENT_SECRET
   firebase functions:secrets:set YOUTUBE_API_KEY
   ```
8. **Validation Google.** `youtube.readonly` est un champ « sensible ». Tant que Google ne l'a pas
   validé, les joueurs voient l'écran « Google n'a pas validé cette application » (ils peuvent
   continuer avec « Paramètres avancés »), et **100 comptes au plus** peuvent l'autoriser.
   Pour la demande : Google Auth Platform → **Centre de validation** → page d'accueil du site,
   politique de confidentialité, explication (« afficher la chaîne vérifiée du joueur et son statut
   de live à ses amis »), et une courte vidéo qui montre le bouton « Connecter YouTube » et l'écran
   d'autorisation. Compte quelques jours à quelques semaines.

**Quota YouTube** (10 000 unités par jour gratuites) : 1 unité par liaison, puis toutes les 6 minutes
1 unité par lot de 50 vidéos récentes (moins de 7 jours) des chaînes liées. Les flux RSS des chaînes
sont gratuits. Pour 50 chaînes qui publient souvent : 240 à 480 unités par jour (moins de 5 % du quota).
Aucune recherche (`search.list`, 100 unités) n'est utilisée.

---

## D. Déployer (après chaque service activé)

```powershell
cd "$HOME\Documents\Linkgeek-projet\firebase\functions"
npm install
npm test
cd ..
firebase deploy --only functions
```
- `npm test` doit afficher « fail 0 ».
- Le déploiement crée ou met à jour `linkProviders`, `linkStart`, `linkPoll`, `linkUnlink`,
  `linkReturn` (et `epicStats` quand Epic est activé), tous en europe-west1.

## E. Copier les nouvelles règles de la base de données (une seule fois)
1. Dans Linkgeek : Paramètres → **Admin** → « Règles Firebase avec ton compte admin » → **Copier les règles**.
2. Console Firebase → Realtime Database → **Règles** → remplace tout par ce que tu viens de copier → **Publier**.

Les nouvelles règles ajoutent `epic`, `epicStats`, `youtube`, `youtubeLive` et changent `discord` :
seul le serveur (ou le bot) peut les écrire ; un joueur et ses amis peuvent les lire ; un joueur peut
seulement effacer les siens. `discordOwners`, `epicOwners`, `youtubeOwners`, `linkStates` et
`linkPending` ne sont lisibles par personne.

## F. Tester
1. Lance Linkgeek (`npm start` à la racine du projet), connecte-toi avec Google.
2. Paramètres → Mon compte → Comptes liés → **Connecter Discord** (puis Epic Games, YouTube).
3. Le navigateur s'ouvre, tu autorises, la fenêtre de Linkgeek affiche « lié » avec la coche.
4. Epic : Tracker → **Mes stats**. À vérifier au premier essai : fortnite-api.com doit trouver
   le compte par son identifiant (sinon Linkgeek cherche par le nom affiché).

## G. Publier
Publie une nouvelle version (voir PUBLIER.md) pour que tout le monde ait la section « Comptes liés ».
