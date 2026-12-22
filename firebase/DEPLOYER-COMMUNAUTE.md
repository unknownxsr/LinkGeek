# Activer « Toi et la communauté » (à faire une seule fois)

Dans Statistiques > Amis, chaque joueur peut se comparer aux autres de façon anonyme
(« Tu joues plus que 70 % des joueurs Linkgeek cette semaine »). Une fonction fait le calcul
une fois par jour sur ton serveur Firebase. Tant que les étapes 1 et 2 ne sont pas faites,
le bloc n'apparaît pas et le reste de Linkgeek marche normalement.

Ce qui est déjà fait : le forfait Blaze et l'outil Firebase (`firebase login`, `firebase use`).
Si ce n'est pas le cas, suis d'abord les étapes 2 et 3 de DEPLOYER-TRACKER.md. Il n'y a aucun secret à enregistrer.

## 1. Publier les règles de la base de données
1. Dans Linkgeek : Paramètres → **Admin** → « Règles Firebase avec ton compte admin » → **Copier les règles**.
2. Console Firebase → Realtime Database → **Règles** → remplace tout par ce que tu viens de copier → **Publier**.

Les nouvelles règles ajoutent `community` : chaque joueur n'écrit que son propre choix (oui ou non),
et seul le serveur écrit les résultats.

## 2. Déployer la fonction (PowerShell)
```powershell
cd "$HOME\Documents\Linkgeek-projet\firebase\functions"
npm test
cd ..
firebase deploy --only functions:communityStats
```
- `npm test` doit afficher « fail 0 ».
- Le déploiement crée `communityStats` en europe-west1. Elle se lance seule chaque nuit à 0 h 50 (heure de Paris).

## 3. Vérifier
Google Cloud → **Cloud Scheduler** → la ligne `communityStats` → menu « ⋮ » → **Forcer l'exécution**.
Puis, dans Firebase → Fonctions → Journaux, une ligne indique par exemple :
`communityStats: 12 players, week no, 0 games`.

**C'est normal de ne rien voir au début.** Il faut 30 joueurs qui participent (avec la nouvelle version de Linkgeek)
et qui ont joué dans la semaine. En dessous, le serveur ne publie aucun chiffre, pour que personne ne soit reconnaissable.

## Coût
Une exécution par jour et une tâche Cloud Scheduler (3 gratuites par compte de facturation, sinon 0,10 $ par mois).
La vérification des lives (Twitch et YouTube) en utilise déjà une : cela fait 2 en tout.
