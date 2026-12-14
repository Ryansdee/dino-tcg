# PLAYTEST — GENESIS : Survival Board

Phase 6 du skill `game-dev` (`.claude/skills/game-dev`) — 2026-12-14.

## Méthode

- Parties **complètes** dans Chromium (Playwright), lancées comme un joueur : Accueil → « Affronter une IA » → difficulté → « Lancer la partie ».
- Le « joueur » demande conseil à l'IA (niveau normal, sur **sa** vue : brouillard compris), puis exécute chaque décision **par l'interface** : toucher / cliquer la carte, la case, les boutons d'action, « Confirmer » / Entrée, « Fin du tour ». Une décision que l'interface ne parvient pas à exécuter est comptée comme **échec d'interface**, avec diagnostic (élément sous le doigt, aperçu, erreur).
- Script : `node tests/playtest.mjs <dossier> <difficulté> normal [W H] [touch]` (serveur `npm run dev` lancé).
- Complété par les 15 scènes du niveau de développement (`/dev`, `tests/dev-scenes.mjs`) sur ordinateur **et** au toucher en 390×844, et par les parcours `tests/flows.mjs` (audio, sauvegarde, boosters/decks/missions, wiki).

## Résultats finaux

| Partie | Écran | Durée | Issue | Actions jouées via l'UI | Échecs d'interface | Tour de l'IA (moy / max) | Erreurs console |
| --- | --- | --- | --- | --- | --- | --- | --- |
| IA facile | 390×844, tactile | 9 manches | Victoire · Extinction | 70 | 0 | 1,5 s / 2,9 s | 0 |
| IA normale | 1440×900, souris | 14 manches | Victoire · Domination | 127 | 0 | 1,7 s / 2,9 s | 0 |
| IA difficile | 1440×900, souris | 6 manches | Défaite · Nid détruit | 39 | 0 | 2,1 s / 3,6 s | 0 |

Toutes les actions ont été utilisées au moins une fois : déployer (clic et glisser), déplacer, attaquer, capacités (Coup de queue, Embuscade, Bond prédateur), manger, boire, se reposer, capturer. Les trois conditions de victoire ont été atteintes en jeu réel ou en scène. L'écran de fin (Ambre, XP, cote, niveau, succès) s'affiche correctement sur mobile.

## Bugs trouvés et corrigés pendant les tests

| # | Où | Symptôme | Correction |
| --- | --- | --- | --- |
| 1 | Combat | L'aperçu montrait les dégâts sans expliquer les bonus | Détail du calcul affiché : Hauteur, Encerclement, Meute, Armure, Riposte |
| 2 | Wiki / README | « −5 % d'endurance » par déplacement ; le moteur applique −5 % **par point de mouvement** | Documentation corrigée |
| 3 | Mobile | Sélectionner un dinosaure ouvrait une fiche couvrant **tout** le plateau : impossible de choisir une case | Fiche limitée à 42 % et défilable ; la caméra cadre l'unité au-dessus |
| 4 | Mobile | Le bouton Confirmer était caché sous la fiche (contexte d'empilement du plateau) | La fiche s'abaisse pendant la confirmation |
| 5 | Mobile | Toucher une carte : la fiche cachait les cases de déploiement du nid | La caméra cadre son nid quand une carte est sélectionnée |
| 6 | Mobile | L'éventail de la main débordait de l'écran | Calculé sur la largeur réelle de la zone de main |
| 7 | **Événement Nuit** | L'île devenait **presque noire** (nid et dinosaures invisibles) — fond `#0a1838` en `multiply` | Teinte bleutée claire ; scène `/dev?scene=night` : la nuit doit garder > 55 % de la luminance du jour (mesuré : 59 % ordinateur, 61 % mobile) |
| 8 | Main (ordinateur et tactile) | La carte sélectionnée s'agrandissait au survol (×1,6) et recouvrait les cases du nid ; survol « collant » au toucher | Pas d'agrandissement d'une carte déjà sélectionnée |

## Constats non corrigés (décision de design à prendre)

- **Équilibrage / durée** : l'IA difficile détruit le nid en ~6 manches, et les simulations IA contre IA donnent 8/8 au niveau supérieur (7 à 10 manches). Les niveaux sont bien séparés, mais les parties contre « Difficile » sont courtes. Pistes : nid à 40 PV, ou dégâts réduits contre le nid les 3 premières manches.
- **Main de 7 cartes sur 390 px** : la première carte est un peu rognée au bord gauche (reste touchable).
- **Audio** : les 25 effets se jouent sans erreur et l'AudioContext est actif, mais la qualité du son demande une écoute humaine.

## Rejouer ces tests

```bash
npm run dev                                   # terminal 1
node tests/dev-scenes.mjs shots all           # 15 scènes, ordinateur
node tests/dev-scenes.mjs shots all 390 844 touch   # mobile tactile
node tests/flows.mjs shots all                # audio, sauvegarde, méta, wiki
node tests/playtest.mjs shots normal normal   # une partie complète
```
