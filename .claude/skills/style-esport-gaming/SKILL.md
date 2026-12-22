---
name: style-esport-gaming
description: À utiliser pour une interface, un visuel ou une page au style esport ou gaming (launcher, tournoi, stats, classement, profil joueur, affiche, overlay).
---

# Style esport et gaming

Langage visuel inspiré des identités esport actuelles (affiches de tournoi, branding d'équipes, visuels d'arène) : agressif, très contrasté, typographie énorme, une seule couleur d'accent qui claque. À combiner avec le skill design-anti-generique s'il est présent.

Ne jamais reproduire le logo, le nom ou l'identité d'une vraie équipe ou d'un vrai tournoi : s'en inspirer uniquement pour l'énergie et les principes.

## Palette

- Fond quasi noir (#0A0A0C à #121214), ou au contraire une couleur saturée en aplat pleine page (jaune #FFE500, rouge #FF1E2D) pour les écrans « affiche ».
- **Un seul accent fluo** par écran : vert acide (#B6FF00, #39FF14), rouge, cyan (#00E5FF) ou magenta (#FF2BD6). Pas d'arc-en-ciel.
- Texte en blanc pur sur fond sombre, gris à 60 % pour le secondaire.
- Couleurs de rang ou de tier (bronze, argent, or, diamant…) réservées aux badges de rang.
- Si l'app a des thèmes, passer par ses variables CSS au lieu de coder les couleurs en dur.

## Typographie

- **Display** condensée ou carrée : Anton, Bebas Neue, Oswald, Barlow Condensed (700 à 900), Saira Condensed, Chakra Petch, Rajdhani. Orbitron seulement en petite touche.
- **Texte** : Barlow, Manrope ou Space Grotesk.
- Gros titres en capitales, interlignage 0,85 à 0,95, letter-spacing légèrement négatif ; oblique ou italique pour l'effet de vitesse.
- Titres en contour (-webkit-text-stroke) superposés à des titres pleins pour la profondeur.
- Chiffres tabulaires et énormes pour les stats (K/D, heures, victoires, rang).
- Petits labels techniques en capitales espacées : « SAISON 01 », « 03 / 10 », « LIVE », « RANK #12 ».

## Formes et motifs signature

- Coupes à 45° sur les coins des cartes et boutons (clip-path: polygon).
- Barres obliques, chevrons, flèches « >>> ».
- Coins de visée (corner brackets) autour des éléments mis en avant, réticules, grilles techniques fines.
- Numérotation et codes : « 01 », « S1 · EP 03 », « #001 ».
- Barres de progression segmentées (crans), jauges façon HUD.
- Choisir 2 ou 3 de ces motifs et les répéter partout, plutôt que tous les utiliser une fois.

## Textures et lumière

- Grain léger (SVG noise ou image en overlay à 4 à 8 % d'opacité).
- Scanlines discrètes (repeating-linear-gradient) sur les zones « écran ».
- Halftone ou trame sur les visuels affiche.
- Lueur de la couleur d'accent (box-shadow, text-shadow, drop-shadow) sur les éléments actifs uniquement.
- Glitch ou décalage RGB en touche ponctuelle (survol, transition), jamais en continu.

## Composition

- Logique d'affiche : un visuel (personnage, jaquette, render 3D) qui déborde de son cadre, texte géant derrière ou devant le sujet, diagonales fortes.
- Contraste d'échelle extrême : un titre énorme, tout le reste petit et précis.
- Les infos s'organisent comme un HUD autour du sujet (coins, marges, bas de cadre).
- Toujours un voile ou un dégradé sombre sous un texte posé sur une image.

## Composants gaming

- **Carte de jeu** : jaquette plein cadre, dégradé noir en bas, titre en display, petite info (temps joué, plateforme) en label technique, survol avec léger zoom et lueur d'accent.
- **Profil joueur** : bannière large, avatar avec contour de rang, niveau en gros chiffre, badges.
- **Classement** : podium pour le top 3 (or, argent, bronze), lignes avec rang en gros chiffres, mise en avant de la ligne du joueur.
- **Stats** : grands chiffres + petite évolution (▲ +12 %), graphiques épurés de la couleur d'accent.
- **Live** : pastille rouge « LIVE » qui pulse doucement.
- **Passe de saison / progression** : piste horizontale de paliers, paliers majeurs plus grands, état verrouillé / atteint / récupéré lisible au premier coup d'œil.

## Mouvement

- Nerveux et rapide : 120 à 200 ms, easing sec (cubic-bezier(0.2, 0.8, 0.2, 1)).
- Entrées en glissement ou en skew léger, compteurs de chiffres qui défilent, barres qui se remplissent.
- Pas de rebonds mous ni d'animations lentes. Respecter prefers-reduced-motion.

## Pièges à éviter

- Tout en néon : illisible et cheap. Le néon est un accent, pas un fond.
- Orbitron ou police « futuriste » partout.
- Trop d'effets en même temps sur le même élément.
- Texte peu contrasté posé directement sur une image.
- Copier l'identité d'une vraie équipe ou d'un vrai tournoi.

## Vérification

Capturer le rendu, puis vérifier : un seul accent ? titre assez énorme ? motifs signature répétés avec cohérence ? texte lisible partout ? Corriger avant de livrer.
