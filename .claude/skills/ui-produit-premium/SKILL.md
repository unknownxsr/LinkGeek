---
name: ui-produit-premium
description: À utiliser pour des écrans d'application, dashboards, pages de réglages ou SaaS qui doivent avoir l'air haut de gamme : hiérarchie, bento grids, data viz, états.
---

# UI produit premium

Principes des interfaces d'app et de SaaS les plus soignées (style des meilleurs projets UI/UX actuels) : beaucoup d'air, typographie forte, un accent franc, des données mises en scène. À combiner avec design-anti-generique s'il est présent, et avec le style propre au projet (thèmes, variables CSS).

## Structure

- **Une action principale par écran**, visible immédiatement. Les actions secondaires sont plus discrètes (bouton fantôme, lien, menu).
- **Bento grid** pour les tableaux de bord : cartes de tailles différentes, une carte « héros » plus grande, parfois en couleur d'accent pleine.
- Grille stricte, espacements en base 8 (8, 16, 24, 32, 48, 64). Les sections respirent ; la densité monte seulement dans les tableaux et listes.
- Navigation claire : l'élément actif est évident (fond, barre d'accent, graisse).

## Typographie

- Gros chiffres pour les KPI (48 à 80 px), avec un petit label gris au-dessus et une évolution à côté (▲ +12 %).
- Contraste de graisses (300 contre 600/700) plutôt que de couleurs.
- Titres de section courts et affirmés ; labels en petite taille, gris, parfois en capitales espacées.
- Une police à personnalité pour les titres et les chiffres, une police neutre et lisible pour le texte.

## Couleur et matière

- Fond neutre maîtrisé : blanc cassé (#F5F5F2) ou noir profond (#0B0B0D) ; en sombre, créer l'élévation par la luminosité des surfaces, pas par des ombres.
- Un accent franc (lime, vert, orange, rouge, bleu électrique) utilisé en aplat sur peu d'éléments.
- Bordures de 1 px subtiles plutôt que des ombres lourdes ; une ombre douce et large seulement pour ce qui flotte (menus, modales).
- Rayons cohérents : par exemple 20 px pour les grandes cartes, 12 px pour les petites, 999 px pour les pastilles.
- Vraies images, jaquettes, avatars : jamais de blocs gris vides dans un rendu final.

## Données

- Graphiques épurés : pas de grilles lourdes, labels posés directement sur les courbes, une seule série en couleur d'accent, le reste en gris.
- Petits graphiques (sparklines) dans les cartes de KPI.
- Tableaux : lignes aérées, chiffres alignés à droite en chiffres tabulaires, survol de ligne discret.

## Icônes et détails

- Un seul set d'icônes (Lucide ou Phosphor), même épaisseur et même taille partout. Jamais d'emojis en guise d'icônes.
- Tags et pastilles pour les statuts, couleurs d'état cohérentes.
- Micro-interactions : survol, pression, transitions de 150 à 200 ms, squelettes de chargement.

## États obligatoires

Pour chaque écran : état normal, vide (avec un message utile et une action), chargement (squelette), erreur (message clair + réessayer), et contenu très long (texte qui déborde, 1 000 éléments).

## Checklist avant de livrer

- [ ] On comprend en 3 secondes ce qui est le plus important.
- [ ] Une seule action principale.
- [ ] Espacements réguliers, alignements nets.
- [ ] Un seul accent, utilisé avec parcimonie.
- [ ] Icônes homogènes, aucun emoji-icône.
- [ ] Contenu réaliste.
- [ ] Tous les états existent.
- [ ] Contraste AA, focus clavier visible.
- [ ] Rendu capturé et vérifié, défauts corrigés.
