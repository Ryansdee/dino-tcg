# Systems

Skill `game-dev`, projet existant : les systèmes déjà codés sont repris ici dans l'ordre des dépendances
et **re-vérifiés un par un dans un vrai navigateur** (Playwright, Chromium) via le niveau de développement
`/dev` (disponible avec `npm run dev`). Script de test : `node tests/dev-scenes.mjs <dossier> <scène>`.

Status : `pending` / `building` / `testing` / `done`. Un système n'est `done` qu'après avoir été vu fonctionner
dans le navigateur (capture + console sans erreur + comportement attendu observé), puis commité.

| # | Système | Code principal | Scène dev | Status | Test notes |
|---|---------|----------------|-----------|--------|------------|
| 1 | Données des cartes (PNG, raretés, espèces) | `game/data/species.ts`, `rarities.ts` | `/collection`, tests unitaires | done | 2026-12-14 : 38 tests Vitest OK (15 PNG présents, raretés 2→6, probabilités) ; /collection affiche 15 cartes, console propre. PASS |
| 2 | Plateau et caméra | `game/board/generator.ts`, `components/board/GameBoard.vue` | `board` | done | 2026-12-14 : 61 cases, symétrie centrale vérifiée, 2 clics « Zoom avant » changent l'écran, graine AUTRE1 ≠ DEV001. PASS |
| 3 | Main et déploiement | `engine.ts#deploy`, `HudHand.vue` | `deploy` | done | 2026-12-14 : clic carte + case (-2,3) + Entrée, puis glisser-déposer sur (-1,3) ; énergie 10 → 6 ; à 5 dinosaures toutes les cartes passent en injouables. PASS |
| 4 | Déplacement et chemins | `core/hex.ts` (A*), `engine.ts#move` | `movement` | pending | |
| 5 | Combat | `rules/combat.ts` | `combat` | pending | |
| 6 | Capacités | `rules/abilities.ts`, `engine.ts#ability` | `tail-strike`, `ambush`, `pounce` | pending | |
| 7 | Survie | `engine.ts#startTurn/eat/drink/rest` | `survival` | pending | |
| 8 | Brouillard et camouflage | `rules/fog.ts` | `fog` | pending | |
| 9 | Événements | `data/events.ts`, `engine.ts#startRound` | `events` | pending | |
| 10 | Conditions de victoire | `engine.ts#checkVictory` | `victory-nest`, `victory-domination`, `victory-extinction` | pending | |
| 11 | IA | `game/ai/ai.ts` | `ai` | pending | |
| 12 | Audio | `services/audio.ts` | panneau Audio de `/dev` | pending | |
| 13 | Contrôles tactiles (mobile) | `pages/match.vue`, `HudHand.vue` | `movement` en 390 × 844, tactile | pending | |
| 14 | Sauvegarde et reprise | `stores/match.ts#persist/resume` | parcours réel `/match` + rechargement | pending | |
| 15 | Méta : collection, decks, boosters, missions | `stores/profile.ts`, pages | `/boosters`, `/decks` | pending | |
| 16 | Wiki | `game/data/wiki.ts`, `pages/wiki.vue` | `/wiki` | pending | |

Phase 6 (assemblage et playtest complet) : résultats dans `PLAYTEST.md`.
