# Bot Discord LinkGeek

## Ce qu'il fait
- `/classement` : top 10 de la semaine (les mêmes heures que dans le launcher)
- `/telecharger` : lien de la dernière version
- `/stats` : nombre de joueurs Linkgeek
- Annonce chaque nouvelle version GitHub dans **#mises-à-jour** (vérifie toutes les 10 min)
- Poste le podium de la semaine le **lundi matin** dans **#duels**
- Donne à chaque joueur lié (`/lier`) le rôle de son rang Linkgeek : 👑 Master, 💚 Émeraude, 💎 Diamant, 🔷 Platine, 🥇 Or, 🥈 Argent, 🥉 Bronze, 🌱 Recrue.
  Ces rôles sont « affichés séparément » et le bot les range lui-même juste **sous son propre rôle** (Master en haut).
  Il ne touche jamais aux rôles placés au-dessus du sien, ni à la couleur ou à l'icône d'un rôle de rang.

## Fonctions de communauté (fonctions.js)
- `/equipe` : monte une équipe dans **#cherche-coéquipier** (boutons, fermeture automatique au bout de 3 h)
- `/idee` : idée dans **#suggestions** avec votes · `/bug` : post dans le forum **#entraide**
- `/profil` : rang, niveau et heures · `/aide` : la liste des commandes · `/concours` : tirage au sort (équipe)
- **➕ Créer mon vocal** : chaque joueur a son salon vocal, supprimé quand il est vide
- **#classement** et **#statut** mis à jour toutes les 5 minutes, montées de rang annoncées dans **#général**

## Organiser le serveur (serveur.js)
`/renover` (administrateurs) : « Voir ce qui va changer » ne touche à rien, « Appliquer » fait les changements.
On peut la relancer sans risque. Rien n'est supprimé : les anciens salons vont dans **ARCHIVES**, et l'état d'avant est gardé dans `sauvegarde-serveur.json`.

## Rôles de rang : à vérifier dans Discord
1. Paramètres du serveur → Rôles → le rôle du bot → Permissions : **« Gérer les rôles »** activé.
2. Dans la liste des rôles, le rôle du bot doit être **au-dessus** des rôles de rang. Le bot garde lui-même Modérateur au-dessus des rangs.
Si l'un des deux manque, la fenêtre du bot affiche « ❌ Rôles de rang … » avec ce qu'il faut faire.
Tests : `node --test test/*.test.js` dans ce dossier.

## Installation (une seule fois)
1. **Le jeton Discord** : sur https://discord.com/developers/applications → ton application → **Bot** → **Reset Token** → copie-le.
2. Copie `.env.example` en `.env`, ouvre-le avec le Bloc-notes et colle le jeton après `DISCORD_TOKEN=`.
3. **La clé Firebase** : console Firebase (compte LinkGeek) → ⚙️ **Paramètres du projet** → **Comptes de service** → **Générer une nouvelle clé privée**. Renomme le fichier téléchargé en `cle-firebase.json` et mets-le dans ce dossier.
4. Double-clique sur **Lancer le bot.cmd**. La première fois, il installe ce qu'il faut (1 minute).

Quand la fenêtre affiche « ✅ Connecté », le bot est en ligne. Il le reste tant que la fenêtre est ouverte.

## ⚠️ Sécurité
`.env` et `cle-firebase.json` donnent un accès total à ton bot et à ta base. Ne les envoie à personne. Ils sont exclus de GitHub par `.gitignore`.
