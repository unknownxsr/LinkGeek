# Thèmes de la Boutique mis de côté (décembre 2026)

Les 20 thèmes vendus dans la Boutique ont été retirés de Linkgeek le 20 décembre 2026 et rangés ici.
Ils ne sont plus dans l'application installée (ce dossier n'est pas livré avec Linkgeek).

## Contenu
- `themes-liste.js` : la liste (nom, rareté, collection, description, couleurs de l'aperçu). Elle était dans `src/shop.js`.
- `themes-styles-1.css` et `themes-styles-2.css` : les styles de chaque thème. Ils étaient dans `renderer/styles.css`.
- `themes-effets.js` : les fonds animés (Matrix, Pyramides, Galaxie, Éclipse). Ils étaient dans `renderer/app.js`.

## Ce qui reste dans les sauvegardes des joueurs
Les thèmes achetés ne sont pas effacés des sauvegardes : si un thème revient un jour avec le même identifiant, le joueur le possède encore.
Un joueur qui utilisait un de ces thèmes repasse au thème « Classique » au démarrage.

## Pour en remettre un
1. Recopier sa ligne de `themes-liste.js` dans le tableau `THEMES` de `src/shop.js`.
2. Recopier ses règles (`[data-theme="..."]`) des deux fichiers de styles dans `renderer/styles.css`.
3. S'il avait un fond animé, remettre le code de `themes-effets.js` dans `renderer/app.js`.
4. Le thème « Marbre blanc » était un thème clair : remettre `'marbre'` dans `LIGHT_TONE` (`renderer/app.js`).
