---
name: web-editorial-bold
description: À utiliser pour un site vitrine, une landing page ou une page de lancement qui doit marquer : typographie géante, mise en page éditoriale, peu d'éléments.
---

# Site éditorial à fort impact

Style des sites de studios et des pages de lancement remarquées : la typographie fait le design. Peu d'éléments, chacun énorme et précis. À combiner avec design-anti-generique s'il est présent.

## Principes

- **La typo est l'image** : titres de 80 à 200 px (clamp() pour s'adapter), capitales ou bas de casse serrés, interlignage 0,85 à 1.
- **Peu de couleurs** : noir et blanc, plus un seul accent (ou une seule photo forte) par section.
- **Grille éditoriale** : 12 colonnes, textes courts alignés sur des colonnes précises, beaucoup d'espace vide assumé.
- **Rythme** : alternance de sections pleines (un mot géant, une image plein écran) et de sections calmes (texte court, chiffres clés).
- **Détails de magazine** : numéros de section (01, 02…), petites légendes en capitales espacées, filets fins, années et lieux.

## Sections types d'une page de lancement

1. Ouverture : nom du produit géant + une phrase + un seul bouton.
2. Visuel produit mis en scène (voir presentation-mockups s'il est présent).
3. 3 arguments maximum, chacun avec un mot fort et une phrase.
4. Chiffres clés en très grand (joueurs, jeux supportés, notes).
5. Preuve sociale : avis réels, logos de communautés, captures.
6. Appel à l'action final, aussi fort que l'ouverture.
7. Pied de page sobre.

## Mouvement

- Apparitions au défilement discrètes (opacité + 20 px), titres qui se révèlent ligne par ligne.
- Défilement horizontal ou texte qui défile en boucle (marquee) en touche ponctuelle.
- Respecter prefers-reduced-motion ; rien ne doit gêner la lecture.

## Technique

- Polices chargées proprement (font-display: swap), une display marquante + une police de texte.
- Images optimisées (WebP/AVIF, tailles adaptées), page rapide.
- Responsive pensé dès le départ : la typo géante doit rester lisible et ne pas déborder sur mobile.
- Accessibilité : contraste, titres hiérarchisés (h1, h2…), textes alternatifs.

## Interdits

- Hero générique « titre + sous-titre + 2 boutons + illustration 3D ».
- Sections toutes construites pareil (icône + titre + texte en 3 colonnes à répétition).
- Plus d'un accent de couleur par section.
- Textes longs : chaque phrase doit tenir en une ligne ou deux.

## Vérification

Capturer la page en 1440 px et en 390 px de large, vérifier que la typo géante reste lisible et que chaque section a un seul message clair, puis corriger.
