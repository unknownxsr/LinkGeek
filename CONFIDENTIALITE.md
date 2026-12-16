# Politique de confidentialité de Linkgeek

*Dernière mise à jour : 15 décembre 2026*

Linkgeek est un launcher de jeux gratuit pour Windows, développé par Zenshyy, une personne qui édite l'application à titre personnel. Cette page explique quelles données Linkgeek utilise, pourquoi, où elles sont stockées et comment les faire supprimer.

## En résumé

- **Sans compte Google, rien ne quitte ton PC.** Ta bibliothèque, ton temps de jeu, tes statistiques, tes succès, tes défis et ton niveau restent sur ton ordinateur.
- **Avec le mode en ligne (connexion Google),** seules les infos nécessaires au système d'amis sont envoyées : ton pseudo, ta photo, ton code ami, ton niveau, ton statut, le jeu en cours et une carte de profil visible par tes amis, plus ce que tu choisis de partager (messages à tes amis et à tes groupes, invitations, duels, statut « Recherche un coéquipier », messages au Contact), ainsi que les pseudos que tu recherches dans le Tracker.
- **Tu peux supprimer ton compte en ligne toi-même**, en un clic, depuis Paramètres → Compte.
- **Ces données ne sont jamais vendues ni partagées** à des fins publicitaires, et Linkgeek ne contient aucun traqueur ni aucune publicité.

## 1. Données qui restent sur ton ordinateur

Linkgeek analyse tes jeux installés (Steam, Epic Games, Xbox / Game Pass, Microsoft Store, Battle.net, Ubisoft Connect, EA app, GOG, les jeux installés sans launcher comme Roblox, et les jeux ajoutés à la main) et enregistre localement :

- la liste de tes jeux, leurs jaquettes, tes favoris, tes collections et les jeux masqués ;
- ton temps de jeu, tes sessions, tes succès, tes défis, ton XP et ton niveau ;
- tes Geek Coins de la Boutique, les thèmes et contours de photo achetés ;
- ton profil local (pseudo, avatar, top 5) et tes réglages.

Ces données sont stockées dans le dossier `%APPDATA%\Linkgeek` de ton PC. **Elles ne sont envoyées à personne**, sauf ce qui est décrit aux sections 3 à 6. Tu peux les supprimer à tout moment en effaçant ce dossier.

## 2. Connexion avec Google (facultative)

La connexion se fait dans ton navigateur, directement sur la page de Google : **Linkgeek ne voit jamais ton mot de passe.** Linkgeek demande uniquement les autorisations de base `openid`, `email` et `profile`, et récupère :

- ton identifiant Google, ton adresse e-mail, ton nom et ta photo de profil.

Le jeton d'accès Google est **révoqué immédiatement** après la lecture de ton profil. Ton nom, ton e-mail et ta photo sont gardés sur ton PC pour afficher ton compte dans l'application.

## 3. Données envoyées en ligne (mode en ligne et amis)

Si tu te connectes avec Google, Linkgeek utilise **Google Firebase** (Authentication et Realtime Database) pour faire fonctionner le système d'amis. Sont alors stockés en ligne :

| Donnée | Pourquoi | Qui peut la voir |
|---|---|---|
| Ton compte Firebase (identifiant, e-mail Google) | Te connecter | Personne d'autre (seulement l'administrateur du projet Firebase) |
| Ton pseudo, ta photo, ton code ami | T'afficher dans la liste d'amis et les demandes d'ami | Les joueurs connectés à Linkgeek |
| Si tu as choisi ta propre photo de profil dans Linkgeek : une petite copie (128 × 128 pixels, JPEG) | La montrer à tes amis à la place de ta photo Google | Les joueurs connectés à Linkgeek. **Effacée du serveur** si tu reviens à la photo par défaut ou supprimes ton compte en ligne |
| Si tu as choisi ta propre bannière de profil dans Linkgeek : une copie de l'image (1500 × 500 pixels au plus, JPEG) | La montrer à tes amis en haut de ton profil, à la place de la bannière automatique | Les joueurs connectés à Linkgeek. Elle est effacée du serveur quand tu reviens à la bannière automatique ou que tu supprimes ton compte en ligne |
| Ton niveau, la date de son dernier changement, le contour de photo et le titre choisis | Afficher ton badge de niveau et ton contour ; limiter la triche (le serveur n'accepte qu'une montée de niveau à la fois) | Les joueurs connectés à Linkgeek |
| Ton statut (en ligne, absent, ne pas déranger, hors ligne ; en « Invisible », tes amis te voient hors ligne et ne voient pas ton jeu) et le jeu en cours (nom, plateforme, image) | Montrer à tes amis à quoi tu joues, et les prévenir quand tu lances un jeu | **Tes amis uniquement** |
| La date de création de ton compte et ton numéro de membre (dans l'ordre d'inscription) | Afficher « Membre depuis » et le badge « Fondateur » des 100 premiers membres | Les joueurs connectés à Linkgeek |
| Ta carte de profil : ton top 5 (noms et images des jeux), l'image de ta bannière (celle de ton jeu n° 1 ou de ton jeu le plus joué), ton jeu le plus joué et son temps de jeu, ton nombre de jeux, ton temps de jeu total et celui de la semaine, ton nombre de succès et de points (et si tu as le trophée ultime), tes records (session la plus longue, plus longue série de jours joués, série en cours, jeu du mois), ta bio (une ligne de 80 caractères au plus, si tu en écris une), tes 40 jeux les plus joués (nom et heures de jeu, pour la comparaison entre amis), les 3 succès que tu as choisi de mettre en vitrine (nom, palier, icône) et les pseudos Discord, Twitch et TikTok que tu as choisi d'ajouter | Afficher ton profil quand un ami clique sur toi, le classement entre amis et la comparaison « Toi contre … » (chiffres côte à côte et jeux en commun) | **Tes amis uniquement** |
| Ton entrée au classement général de la semaine : pseudo, photo Google, contour, titre, niveau, heures de jeu du lundi au dimanche (une entrée par semaine) et ton pays (le code à 2 lettres de la région de Windows, ex. « FR ») | Afficher le top 10 des joueurs de la semaine sur l'accueil, au niveau mondial et pour ton pays | **Tous les joueurs connectés.** Tu peux t'en retirer à tout moment : Paramètres → Général → « Apparaître dans le classement général » (ton entrée de la semaine est alors effacée) |
| Si tu lies ton compte Discord : un code temporaire (valable 15 minutes), puis ton identifiant et ton nom d'utilisateur Discord | Te donner sur le serveur Discord de Linkgeek le rôle de ton rang (Bronze, Or…), mis à jour selon ton niveau | Toi et le bot du serveur Discord de Linkgeek. Tu peux délier ton compte à tout moment (Paramètres → Compte, ou /delier sur Discord) : le lien et ton rôle de rang sont retirés |
| Tes demandes d'ami et ta liste d'amis | Gérer tes amis | Toi (et la personne concernée par une demande) |
| Les cadeaux envoyés par l'administrateur de Linkgeek (XP, niveau, Geek Coins, succès, articles de la Boutique ; message, nom de l'expéditeur, date) | Te les remettre | Toi. **Ils sont effacés du serveur dès que ton Linkgeek les reçoit.** |
| Tes messages privés avec un ami (messagerie) : le texte, ton identifiant, celui de l'ami et la date, plus un aperçu du dernier message avec ton pseudo et ta photo Google | Les remettre à ton ami et le prévenir qu'il a un nouveau message | **Toi et cet ami uniquement** (seuls deux amis peuvent s'écrire). Les messages sont effacés au bout de 7 jours, et toute la conversation est effacée si l'un de vous supprime son compte en ligne |
| Tes discussions de groupe (jusqu'à 10 membres, créées entre amis) : le nom du groupe, la liste des membres et son créateur ; pour chaque message, le texte, ton identifiant, ton pseudo et la date, plus un aperçu du dernier message | Les remettre aux membres du groupe et les prévenir qu'il y a un nouveau message | **Les membres du groupe uniquement.** Un membre peut ajouter ses amis ; le créateur peut renommer le groupe ou retirer quelqu'un. Les messages sont effacés au bout de 7 jours, et tu disparais du groupe si tu le quittes ou si tu supprimes ton compte en ligne |
| Les invitations à jouer que tu envoies à un ami : ton pseudo, ta photo Google, le nom du jeu et la date | Le prévenir que tu l'invites à jouer | **L'ami invité uniquement.** Effacées dès qu'il répond, et ignorées au bout de 30 minutes |
| Tes duels de la semaine : ton pseudo et celui de ton ami, le type de duel (temps de jeu sur un jeu, nombre de défis), le nom du jeu, la mise, la semaine, l'état du duel et vos deux scores (minutes jouées à ce jeu ou nombre de défis réalisés) | Faire le duel et désigner le gagnant | **Toi et l'ami défié uniquement.** Les Geek Coins misés restent sur ton PC |
| Ton statut « Recherche un coéquipier », si tu l'actives : pseudo, photo Google, niveau, le jeu choisi et ton petit mot | Permettre à des joueurs qui ne sont pas encore tes amis de t'ajouter pour jouer ensemble | **Tous les joueurs connectés.** Il disparaît au bout de 24 h, quand tu cliques sur « Arrêter » ou quand tu supprimes ton compte en ligne |
| Les messages envoyés depuis Paramètres → À propos → Contact : ton message, ton pseudo, ton identifiant de compte, la version de Linkgeek et la date | Permettre à l'éditeur de lire tes retours et de te répondre | **L'administrateur de Linkgeek uniquement.** Il les supprime une fois traités |
| Le parrainage : le joueur qui t'a invité (son identifiant) si tu as entré son code, et la liste des joueurs que tu as invités | Savoir qui t'a fait découvrir Linkgeek | Toi (et le parrain, qui sait que tu as utilisé son code) |

Linkgeek garde une connexion ouverte avec la base de données pendant que tu es connecté, pour que les changements (amis en ligne, jeux lancés) arrivent en temps réel. Aucune donnée supplémentaire n'est envoyée pour cela.

La base de données est hébergée dans **l'Union européenne (Belgique, région europe-west1)**. Les règles de sécurité de la base empêchent un joueur de lire ou de modifier les données d'un autre en dehors de ce qui est décrit dans le tableau.

**Le rôle d'administrateur :** un seul compte (celui de l'éditeur) peut envoyer ou retirer de l'XP, un niveau, des Geek Coins, des succès, des articles de la Boutique à un joueur, modifier la table des rangs et afficher un badge « Admin ». Pour suivre la santé du service, son Linkgeek peut aussi lire les profils publics, les statuts, les cartes de profil et les listes d'amis de tous les joueurs, afin de calculer des **statistiques globales** (nombre de joueurs en ligne, actifs, nouveaux inscrits, temps de jeu total, jeux les plus joués, répartition des niveaux, nombre d'amitiés). Le tableau de bord n'affiche que ces totaux et des noms de jeux, jamais le nom, l'e-mail ou les réseaux d'un joueur, et rien n'est conservé à part l'historique du nombre de joueurs en ligne, sur le PC de l'administrateur, pendant 7 jours. La table des rangs (noms des badges et niveaux requis) ne contient aucune donnée personnelle.

**Base légale :** ces données sont traitées parce que tu as choisi d'activer le mode en ligne (exécution du service que tu demandes, article 6.1.b du RGPD).

**Durée de conservation :** tes données en ligne sont gardées tant que ton compte existe. Quand tu supprimes ton compte en ligne, elles sont effacées immédiatement (voir section 7).

**Le Tracker (stats Fortnite) :** quand tu cherches un joueur dans la page Tracker, Linkgeek envoie à une fonction du serveur Linkgeek (Google Cloud Functions, région europe-west1, Belgique) **le pseudo recherché, la plateforme (Epic, PlayStation ou Xbox) et la période** (saison ou depuis toujours), avec le jeton de ta session Google pour prouver que la demande vient d'un joueur connecté. Le serveur interroge ensuite le service **fortnite-api.com**, qui renvoie les statistiques publiques de ce joueur. Aucune autre donnée n'est envoyée : ni ta bibliothèque, ni ton temps de jeu, ni ton adresse e-mail. Le serveur garde la réponse en mémoire 5 minutes au plus pour éviter les demandes en double, sans l'enregistrer dans la base de données. Tes dernières recherches (8 au plus) sont gardées **sur ton PC** uniquement, et tu peux les effacer depuis la page Tracker. Seules les stats qu'un joueur a rendues publiques dans Fortnite peuvent s'afficher.

## 4. Discord (facultatif)

Si tu actives « Afficher mon jeu sur Discord » et que l'application Discord est ouverte sur ton PC, Linkgeek lui transmet **localement** le nom et l'image du jeu en cours, ainsi que l'heure de début. Discord les affiche alors sur ton profil, à tes contacts Discord, selon tes réglages Discord. Linkgeek n'envoie rien à Discord par Internet ; c'est l'application Discord qui le fait, selon sa propre politique de confidentialité. Tu peux désactiver cette option à tout moment dans Paramètres → Général.

## 5. Mises à jour automatiques

Linkgeek vérifie régulièrement s'il existe une nouvelle version sur **GitHub** (github.com), où les versions sont publiées. Cette vérification n'envoie aucune donnée personnelle : seulement une requête technique classique (adresse IP, version de Windows), comme pour n'importe quelle page web.

## 6. Images des jeux

Pour afficher les jaquettes, Linkgeek charge des images depuis les serveurs des boutiques (par exemple Steam). Pour les jeux dont le launcher ne fournit pas d'affiche (Epic Games, Battle.net, Ubisoft Connect, EA app, GOG, certains jeux Xbox, jeux installés sans launcher, jeux ajoutés à la main), Linkgeek **envoie le nom du jeu** à la recherche du magasin Steam pour trouver son affiche, puis, si le jeu n'y est pas, à la recherche du **Microsoft Store**. Pour un jeu Steam dont l'image n'est pas sur ton PC, il demande ses images au magasin Steam avec **l'identifiant Steam du jeu**. Il fait de même pour les jeux Epic Games dont la description enregistrée par Epic est abîmée (lettres accentuées remplacées par des « ? »), afin d'afficher leur description en français. Ces serveurs reçoivent une requête technique classique (adresse IP), comme quand tu visites leur site. Aucune information sur toi n'est jointe.

Pour trouver les jeux installés sans launcher (Roblox, jeux installés depuis leur propre installateur, itch.io, dossiers « Games » ou « Jeux »), Linkgeek lit **sur ton PC** la liste Windows des programmes installés et regarde si leur dossier contient les fichiers d'un moteur de jeu. Cette liste n'est ni enregistrée ni envoyée : seuls les jeux reconnus sont ajoutés à ta bibliothèque.

Pour les jeux du **Microsoft Store** qui ne sont pas des jeux Xbox / Game Pass (anciens jeux UWP), Linkgeek doit savoir quelles applications installées sont des jeux. Pour chaque application du Microsoft Store installée sur ton PC (hors applications Windows et composants système), il envoie **le nom technique de l'application** (« PackageFamilyName », par exemple `Microsoft.MicrosoftSolitaireCollection_8wekyb3d8bbwe`) au **catalogue public du Microsoft Store** (displaycatalog.mp.microsoft.com). Le catalogue répond si c'est un jeu, avec son titre et ses images. La réponse est gardée sur ton PC : chaque application n'est interrogée **qu'une seule fois**. Rien d'autre n'est envoyé (ni compte Microsoft, ni temps de jeu).

Pour afficher les nouveautés de tes jeux Steam (notes de mise à jour, annonces), Linkgeek interroge l'**API publique des actualités Steam** avec **l'identifiant Steam du jeu**, au plus une fois toutes les 3 heures par jeu. Rien d'autre n'est envoyé.

Pour la section « Recommandés pour toi », Linkgeek calcule **sur ton PC** ton profil de joueur (tes genres préférés d'après ton temps de jeu). Il demande ensuite à **SteamSpy** la liste des jeux populaires de ces genres (seul le nom du genre est envoyé, par exemple « Survival »), puis au **magasin Steam** leur prix actuel (seuls les identifiants Steam des jeux proposés sont envoyés). Ton profil, ta bibliothèque et ton temps de jeu ne quittent pas ton PC.

Pour la « Valeur de ta bibliothèque » (page Statistiques), Linkgeek demande au **magasin Steam** le prix public de tes jeux Steam : seuls leurs identifiants Steam sont envoyés, sans compte ni temps de jeu. Les prix sont gardés 7 jours sur ton PC ; le calcul de la valeur et du coût par heure se fait sur ton PC. Le « Linkgeek Wrapped » (récap du mois ou de l'année) est lui aussi calculé sur ton PC, et son image n'est enregistrée ou copiée que si tu le demandes.

Pour les titres de profil (« Pro du FPS », « Survivant »…), Linkgeek doit connaître le genre des jeux auxquels tu as joué. Il envoie pour cela **l'identifiant Steam de ces jeux** au service public **SteamSpy** (steamspy.com), qui renvoie leurs étiquettes (tir, survie, RPG…). Seul l'identifiant du jeu est envoyé, jamais ton nom, ton compte ou ton temps de jeu. Tu peux aussi corriger le genre d'un jeu à la main sur sa page.

## 7. Tes droits

Conformément au RGPD, tu peux à tout moment **consulter, corriger ou supprimer** tes données, t'opposer à leur traitement ou demander à en recevoir une copie.

- **Arrêter le mode en ligne :** Paramètres → Compte → « Se déconnecter ».
- **Supprimer ton compte en ligne et toutes tes données en ligne :** Paramètres → Compte → « Supprimer mon compte en ligne ». Linkgeek efface du serveur ton profil, ton niveau, ton code ami, ton statut, ta carte de profil, ta bannière perso, tes amitiés (des deux côtés), tes demandes d'ami, tes cadeaux et invitations en attente, ton statut « Recherche un coéquipier », la liste de tes duels, ton parrainage, tes conversations avec tes amis et ta place dans tes groupes de discussion, puis ton compte Firebase. Les duels déjà joués restent visibles par l'ami concerné, et les messages envoyés au Contact sont effacés par l'administrateur sur simple demande. Si tu ne peux plus ouvrir Linkgeek, écris à **linkgeek.contact@gmail.com** depuis l'adresse de ton compte Google, en indiquant ton code ami : la suppression est faite sous 30 jours.
- **Supprimer tes données locales :** désinstalle Linkgeek, puis supprime le dossier `%APPDATA%\Linkgeek`.

Si tu estimes que tes droits ne sont pas respectés, tu peux adresser une réclamation à la **CNIL** (www.cnil.fr).

## 8. Mineurs

Le mode en ligne utilise un compte Google. Il est donc soumis à l'âge minimum fixé par Google pour avoir un compte (en France, 15 ans sans autorisation des parents).

## 9. Modifications

Cette politique peut évoluer avec l'application. La date en haut de la page indique la dernière mise à jour. En cas de changement important, il sera signalé dans les notes de version.

## Contact

Zenshyy, **linkgeek.contact@gmail.com**
