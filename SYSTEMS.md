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
| 4 | Déplacement et chemins | `core/hex.ts` (A*), `engine.ts#move` | `movement` | done | 2026-12-14 : survol → chemin animé coût 3 ; déplacement 0,2 → 0,0 à travers la rivière (2+1) ; PA 2 → 1, endurance −15. Écart trouvé : la doc disait −5 % par déplacement, le moteur fait −5 % par point de mouvement → wiki/README corrigés. PASS |
| 5 | Combat | `rules/combat.ts` | `combat` | done | 2026-12-14 : 1er essai FAIL — l'aperçu n'expliquait pas les bonus. Corrigé (détail du calcul dans l'aperçu). 2e essai : « Hauteur +1, Encerclement +1, Armure −23 %, Riposte 1 », cible 10 → 5, riposte 1, seconde attaque refusée. PASS |
| 6 | Capacités | `rules/abilities.ts`, `engine.ts#ability` | `tail-strike`, `ambush`, `pounce` | done | 2026-12-14 : Coup de queue 5 dégâts + repoussée sur la lave (2,-1), recharge 3 ; Embuscade : bond au contact, 8 → 3 PV + saignement ; Bond prédateur : aperçu « Meute +20 % », 16 → 9, saignement malgré Cuir épais. Aucune riposte. PASS |
| 7 | Survie | `engine.ts#startTurn/eat/drink/rest` | `survival` | done | 2026-12-14 : fougères 20 → 65 % et +1 PV ; rivière 15 → 65 % ; carcasse 30 → 90 % ; fin de tour → famine −1 PV (4 → 3). Toutes les actions passent par aperçu + confirmation. PASS |
| 8 | Brouillard et camouflage | `rules/fog.ts` | `fog` | done | 2026-12-14 : 38 cases visibles ; Herrerasaurus en forêt à 2 cases caché, révélé au contact ; Ankylosaurus en plaine visible ; ennemi qui saigne à 3,-3 visible (Odeur du sang). PASS |
| 9 | Événements | `data/events.ts`, `engine.ts#startRound` | `events` | done | 2026-12-14 : Éruption annoncée m2 ; fin de tour → l'IA joue, bannière, la lave gagne 2 cases, Ankylosaurus sur la lave 8 → 5 ; Sécheresse annoncée pour m6. PASS |
| 10 | Conditions de victoire | `engine.ts#checkVictory` | `victory-nest`, `victory-domination`, `victory-extinction` | done | 2026-12-14 : attaque du nid à 4 PV → écran « Victoire · Nid détruit » ; capture + fin de tour → domination 21 → victoire ; dernier ennemi éliminé sans cartes → extinction. PASS |
| 11 | IA | `game/ai/ai.ts` | `ai` | done | 2026-12-14 : fin de tour → l'IA difficile joue 6 actions (déploie un Omniraptor peu commun, deux Bonds prédateurs 8 et 5 dégâts) puis rend la main ; console propre. PASS |
| 12 | Audio | `services/audio.ts` | panneau Audio de `/dev` | done | 2026-12-14 : les 25 effets joués depuis /dev sans erreur, AudioContext « running » 48 kHz ; Paramètres : 3 curseurs musique/effets/ambiance. (Écoute réelle à confirmer par un humain : un test automatique ne juge pas le son.) PASS |
| 13 | Contrôles tactiles (mobile) | `pages/match.vue`, `HudHand.vue` | `movement` en 390 × 844, tactile | done | 2026-12-14 : 1er essai FAIL (3 bugs réels) — la fiche du dinosaure couvrait tout le plateau, le panneau Confirmer était caché sous la fiche, la carte sélectionnée cachait les cases de déploiement ; l'éventail de la main débordait. Corrigés : tiroir limité à 42 % et défilable, caméra qui cadre l'unité ou le nid au-dessus du tiroir, tiroir abaissé pendant la confirmation, éventail calculé sur la largeur réelle. 2e essai : les 14 scènes PASS au toucher en 390×844 (glisser-déposer tactile compris) et en 1440×900. PASS |
| 14 | Sauvegarde et reprise | `stores/match.ts#persist/resume` | parcours réel `/match` + rechargement | done | 2026-12-14 : partie IA facile (graine SAVE01), déploiement, ouverture d'une scène /dev (ne touche pas la sauvegarde), rechargement de l'accueil → « Reprendre » → même île, même unité, même énergie, chronique intacte. PASS |
| 15 | Méta : collection, decks, boosters, missions | `stores/profile.ts`, pages | `/boosters`, `/decks` | done | 2026-12-14 : 1er essai FAIL (test : profil absent avant la 1re action, « Booster suivant » ouvre directement) — test corrigé, aucun bug du jeu. Booster gratuit puis payant : +5 cartes, −100 Ambre ; deck dupliqué puis enregistré ; 3 missions. PASS |
| 16 | Wiki | `game/data/wiki.ts`, `pages/wiki.vue` | `/wiki` | done | 2026-12-14 : fiche Omniraptor avec ses 5 cartes ; recherche « lave » → 4 résultats, clic → article. PASS |

Phase 6 (assemblage et playtest complet) : résultats dans `PLAYTEST.md`.
