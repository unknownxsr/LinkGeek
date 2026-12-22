# Activer le Tracker Fortnite (à faire une seule fois)

Le Tracker passe par une petite fonction sur ton serveur Firebase, qui garde la clé
de fortnite-api.com secrète. Tant qu'elle n'est pas déployée, la page Tracker affiche
« Le Tracker n'est pas encore activé sur le serveur Linkgeek ».

## 1. Créer ta clé fortnite-api.com (gratuit)
1. Va sur https://dash.fortnite-api.com et connecte-toi.
2. Ouvre la page de ton compte et copie ta **clé d'API** (une suite de lettres et de chiffres avec des tirets).
3. Garde-la pour l'étape 5. Ne la colle jamais dans le code de Linkgeek.

## 2. Passer ton projet Firebase au forfait Blaze
1. Va sur https://console.firebase.google.com et ouvre le projet de Linkgeek.
2. En bas à gauche, clique sur **Mettre à niveau** et choisis **Blaze** (paiement à l'usage, carte bancaire demandée).
3. Conseil : dans Google Cloud, crée une **alerte de budget à 1 €** (Facturation → Budgets et alertes).
   Pour un petit launcher, l'usage reste dans la partie gratuite.

## 3. Installer l'outil Firebase (PowerShell)
```powershell
$env:Path=[Environment]::GetEnvironmentVariable('Path','Machine')+';'+[Environment]::GetEnvironmentVariable('Path','User')
npm install -g firebase-tools
firebase login
```

## 4. Préparer la fonction
```powershell
cd "$HOME\Documents\Linkgeek-projet\firebase\functions"
npm install
cd ..
firebase use --add
```
Pour `firebase use --add`, choisis ton projet Linkgeek dans la liste, puis tape `default` comme nom.

## 5. Enregistrer la clé secrète
```powershell
firebase functions:secrets:set FORTNITE_API_KEY
```
Colle ta clé fortnite-api.com quand c'est demandé, puis Entrée.

## 6. Déployer
```powershell
firebase deploy --only functions
```
`--only functions` ne touche pas aux règles de la base de données.

## 7. Tester
Lance Linkgeek (`npm start` à la racine du projet), connecte-toi avec Google, ouvre **Tracker** et cherche un pseudo.

Ensuite, publie une nouvelle version (voir PUBLIER.md) pour que tes amis aient la page Tracker.

---

# Activer les rangs (section « Classé »)

Les rangs viennent d'un autre service, **api-fortnite.com** (à ne pas confondre avec fortnite-api.com).
Tant que la fonction n'est pas déployée, seule la section « Classé » affiche
« Les rangs ne sont pas encore activés sur le serveur Linkgeek ». Le reste du Tracker marche.

## 1. Enregistrer la clé secrète
```powershell
cd "$HOME\Documents\Linkgeek-projet\firebase"
firebase functions:secrets:set API_FORTNITE_COM_KEY
```
Colle ta clé api-fortnite.com quand c'est demandé (rien ne s'affiche, c'est normal), puis Entrée.

## 2. Déployer seulement cette fonction
```powershell
firebase deploy --only functions:fortniteRanked
```
Les autres fonctions et les règles de la base ne changent pas.

## 3. Tester
Ouvre **Tracker** et cherche ton pseudo : la section « Classé » s'affiche sous ton nom.

## Bon à savoir
- Offre gratuite : 10 000 requêtes par jour. Linkgeek s'arrête à 8 000 (`DAILY_MAX` dans `functions/ranked.js`).
- En cas de souci : `firebase functions:log --only fortniteRanked` (« answered 401 » = clé refusée).
- Clé refusée : la saisie de Firebase est invisible et ne contrôle rien, une clé mal collée est donc enregistrée quand même.
  Recommence l'étape 1 avec la clé de api-fortnite.com (pas celle de fortnite-api.com), puis **refais l'étape 2** : sans elle, la fonction garde l'ancienne clé.
- Leurs conditions interdisent de garder un historique des rangs sans accord écrit.
