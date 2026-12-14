# GENESIS – Survival Board

Jeu de plateau stratégique au tour par tour sur une île hexagonale, avec collection de cartes.
Projet de fans non officiel. Nuxt 3 · Vue 3 · TypeScript · Pinia · GSAP · rendu SVG. Node 22 recommandé.

## Commandes

```sh
npm install
npm run dev          # http://localhost:3000 → « Partie rapide » lance tout de suite une partie contre l'IA
npm test             # tests unitaires du moteur (Vitest)
npm run typecheck    # vérification TypeScript (Vue + moteur)
npm run generate     # build statique de production → .output/public (Netlify)
npm run preview      # prévisualiser le build
```

Captures Playwright (serveur de dev lancé) : `npx playwright install chromium` puis
`node tests/play.mjs <dossier>` (partie jouée au clic), `node tests/midgame.mjs <dossier>` (milieu/fin de partie),
`node tests/booster.mjs <dossier>`, `node tests/shot.mjs <dossier> "/,/collection" 390 844` (n'importe quelles pages/taille).

Netlify : `netlify.toml` inchangé (`npm run generate`, publication de `.output/public`, redirection SPA).

## Architecture

| Dossier | Rôle |
|---|---|
| `game/core` | coordonnées axiales, A*, zones atteignables, RNG à graine |
| `game/data` | **configuration centrale** : espèces/cartes (`species.ts`), raretés, biomes, événements, decks |
| `game/board` | génération procédurale symétrique de l'île (61 cases) |
| `game/rules` | constantes, combat, capacités, brouillard de guerre, requêtes |
| `game/engine` | moteur pur (aucune dépendance Vue) : `createGame`, `applyAction`, actions légales et aperçus |
| `game/ai` | IA 3 niveaux, mêmes règles, ne voit que la vue filtrée par le brouillard |
| `game/meta` | progression, XP, Ambre, boosters, missions, succès, cote |
| `game/net` | `AuthoritativeMatch` : modèle serveur autoritaire pour le futur multijoueur |
| `render/` | géométrie isométrique, animations (GSAP), silhouettes, tutoriel |
| `services/` | sauvegarde locale, audio procédural (WebAudio, aucun fichier externe) |
| `stores/` | Pinia : profil, partie, réglages |
| `components/`, `pages/` | interface |

Sauvegardes (localStorage) : `genesis-profile-v2`, `genesis-match-v1` (partie en cours, reprise après rafraîchissement),
`genesis-settings-v1`. L'ancienne collection `genesis-collection-png-v1` n'est jamais modifiée : elle est fusionnée
une fois dans le nouveau profil.

## Ajouter un nouveau dinosaure

Déposer les PNG **ne suffit pas** : le jeu a besoin des statistiques de plateau, qui sont dans un seul fichier.

1. **Images** — mettre les 5 PNG dans `public/cards/` en respectant ce nommage (préfixe libre, sans espace) :
   `<prefixe>-common.png`, `<prefixe>-uncommon.png`, `<prefixe>-rare.png`, `<prefixe>-epic.png`, `<prefixe>-legend.png`.
   Les images sont affichées telles quelles (jamais recadrées) au format 750 × 1050.
2. **Statistiques** — dans `game/data/species.ts`, copier un bloc du tableau `SPECIES` et adapter :
   `id`, `name` (identique au nom de l'ancien catalogue pour le retirer de la feuille de route et migrer
   les anciennes sauvegardes), `imagePrefix`, `diet` (`herbivore`/`carnivore`), `role`, `passive`, `active`,
   et les 5 `tiers` (attaque = pastille ronde, PV = bouclier, armure, vitesse, vision, avantages…).
3. **Capacité active** — réutiliser `tail-strike` (coup de queue) ou `ambush` (embuscade). Une capacité
   inédite se code dans `game/rules/abilities.ts` et `game/engine/engine.ts` (fonction `ability`), puis
   s'ajoute au type `AbilityId`.
4. *(optionnel)* silhouette du jeton dans `render/silhouettes.ts` (sinon silhouette générique) ;
   l'ajouter aux decks de l'IA dans `game/data/decks.ts`.

Collection, boosters, création de decks, inspection, plateau et IA lisent automatiquement cette configuration.
Vérifier avec `npm test` (le test « PNG » contrôle que les 5 images de chaque espèce existent) puis `npm run typecheck`.

## Multijoueur (phase 2)

Le moteur est déterministe et sérialisable. `game/net/authority.ts` contient déjà la logique serveur :
validation de chaque action, envoi à chaque joueur de sa vue filtrée (brouillard) et des seuls effets visibles.
Il reste à brancher un transport (Firebase/Supabase Realtime ou WebSocket) à l'interface `MatchTransport`.
Le bouton « En ligne » est affiché comme indisponible tant que ce n'est pas fait.
