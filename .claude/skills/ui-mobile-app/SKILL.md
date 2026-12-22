---
name: ui-mobile-app
description: À utiliser pour concevoir des écrans d'application mobile (iOS ou Android) ou une version mobile d'un produit : navigation, cartes, gestes, états, style des apps primées.
---

# UI d'application mobile

Principes des apps mobiles les plus soignées (fintech, santé, recettes, événements, maison connectée). À combiner avec design-anti-generique s'il est présent.

## Cadre

- Concevoir en 390 × 844 (iPhone récent) ; vérifier aussi en 360 × 800 (Android courant).
- Respecter les zones sûres : encoche / Dynamic Island en haut, barre d'accueil en bas (34 px).
- Zone du pouce : les actions principales en bas de l'écran, jamais seulement en haut.
- Cibles tactiles d'au moins 44 × 44 px, 8 px minimum entre deux cibles.

## Structure d'un écran

- **Un seul sujet par écran** : un gros chiffre (solde, score, calories), une grande image (plat, lieu, produit) ou une liste, pas les trois au même niveau.
- En-tête simple : salutation ou titre de page, avatar ou bouton d'action à droite.
- Barre de navigation en bas : 3 à 5 onglets, icône + label court, onglet actif évident (pastille, couleur d'accent, icône pleine).
- Bouton d'action principal flottant ou pleine largeur en bas, dans la couleur d'accent.
- Feuilles modales (bottom sheets) plutôt que des pages pour les actions rapides.

## Style visuel

- Grandes cartes très arrondies (20 à 28 px), cartes « héros » en couleur d'accent pleine ou avec photo plein cadre.
- Fond doux et neutre (blanc cassé, gris très clair, ou noir profond en mode sombre), un accent franc.
- Gros titres (28 à 34 px, graisse forte) ; texte courant 15 à 17 px ; labels 12 à 13 px.
- Pastilles (chips) pour filtrer, horizontales et défilables.
- Photos réelles, jamais de blocs gris ; icônes d'un seul set, même épaisseur.
- Graphiques compacts : barres arrondies, anneaux de progression, sparklines.

## Interactions

- Retours visuels immédiats sur chaque tap (léger enfoncement, changement de couleur).
- Transitions courtes (200 à 300 ms) ; les éléments partagés glissent d'un écran à l'autre.
- Gestes standards : glisser pour revenir, tirer pour rafraîchir, glisser une ligne pour l'action rapide.
- Retours haptiques suggérés sur les validations importantes.

## États obligatoires

Chargement (squelettes), vide (illustration simple + action), erreur (message + réessayer), hors ligne, clavier ouvert (le champ actif reste visible), texte agrandi (accessibilité).

## Livrable

Présenter les écrans dans un enchaînement logique (accueil → détail → action → confirmation), avec les mêmes composants réutilisés partout. Capturer le rendu en taille réelle et vérifier lisibilité, zone du pouce et cohérence avant de livrer.
