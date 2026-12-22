---
name: design-anti-generique
description: À utiliser pour toute interface, page, écran ou visuel : impose une direction précise, des tokens et une vérification du rendu pour éviter le design générique d'IA.
---

# Design non générique

Objectif : produire des interfaces qui ont l'air conçues par un directeur artistique, pas par un template. Ce skill s'applique avant d'écrire la moindre ligne de CSS.

## 1. Avant de coder

1. **Comprendre le contexte** : produit, public, ambiance voulue, contraintes (thèmes existants, variables CSS déjà en place). Si le projet a déjà un style, le respecter et le pousser plus loin plutôt que d'en inventer un autre.
2. **Analyser les références** si l'utilisateur en donne (images, captures, liens) : palette, typographies, composition, motifs signature, niveau de densité. Résumer en 5 lignes maximum.
3. **Nommer une direction précise** (ex. « HUD tactique », « affiche esport », « éditorial premium », « dashboard minimal lime »). Jamais seulement « moderne et épuré ».
4. **Définir les tokens avant le code** :
   - 1 fond, 2 à 3 neutres, 1 accent (2 au maximum), couleurs d'état (succès, alerte, erreur) ;
   - une échelle typographique (ratio 1,25 à 1,333) avec une police display à caractère et une police de texte lisible ;
   - des espacements en base 4/8 ;
   - des rayons cohérents et choisis (pas 16 px partout par réflexe) ;
   - ombres ou lueurs définies une fois, réutilisées.
5. Pour une création visuelle importante, proposer 2 ou 3 directions distinctes avant la version finale.

## 2. Interdits par défaut (sauf demande explicite)

- Dégradé violet → bleu ou rose générique, fond blanc avec des cartes ombrées toutes identiques.
- Inter, Roboto ou Arial partout, une seule graisse.
- Emojis utilisés comme icônes ; icônes de styles ou d'épaisseurs mélangés.
- Hero centré « titre + sous-titre + 2 boutons » par défaut.
- Grilles de cartes identiques sans hiérarchie.
- Glassmorphism et flou partout, ombres grises molles.
- Textes de remplissage (« Lorem ipsum », « Bienvenue sur notre plateforme », « Boost your productivity »).
- Tout arrondi pareil, tout centré, tout de la même taille.
- Effets empilés sans raison (lueur + flou + dégradé + animation sur le même élément).

## 3. Ce qui fait un rendu pro

- **Hiérarchie** : un seul élément héros par écran ; fort contraste d'échelle (titre 3 à 6 fois la taille du texte courant).
- **Typographie** : interlignage serré et letter-spacing légèrement négatif sur les gros titres ; petites capitales espacées pour les labels ; chiffres tabulaires pour les stats.
- **Couleur** : règle 60/30/10 ; l'accent est réservé aux actions et aux infos clés.
- **Grille** : alignements stricts, asymétrie volontaire, bento grids avec des tailles de cartes variées.
- **Contenu réaliste** : vrais noms, vrais chiffres plausibles, vraies images ou jaquettes.
- **Signature** : 1 ou 2 motifs récurrents (coupes en biais, coins de visée, grain, filet fin, numérotation) répétés avec cohérence.
- **Profondeur** : calques, superposition image/texte, voile sombre sous le texte posé sur une image, lumière de la couleur d'accent.
- **États** : survol, focus visible, actif, désactivé, vide, chargement, erreur. Un écran sans état vide ni état de chargement n'est pas fini.
- **Mouvement** : transitions de 150 à 250 ms avec un easing choisi, jamais gratuites ; respecter prefers-reduced-motion.
- **Accessibilité** : contraste AA minimum, cibles cliquables d'au moins 32 px sur desktop.

## 4. Vérifier le rendu

Après chaque écran ou composant important :
1. Faire une capture d'écran du rendu réel (navigateur, Playwright ou capture de la fenêtre de l'app).
2. La comparer à la direction choisie et aux références.
3. Lister les 3 plus gros défauts (hiérarchie, espacements, contraste, cohérence, détails manquants).
4. Corriger, puis recapturer.

Ne jamais déclarer un design terminé sans avoir regardé le rendu.

## 5. Résumé à donner à l'utilisateur

En fin de travail : la direction choisie en une phrase, les tokens principaux, ce qui a été corrigé après vérification, et 1 ou 2 pistes pour aller plus loin.
