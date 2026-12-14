# GENESIS – Survival Board

Deux meutes de dinosaures, une île, et trois façons de gagner.
Jeu de plateau stratégique au tour par tour sur une île hexagonale, avec collection de cartes.
Projet de fans non officiel.

> **Le wiki est aussi dans le jeu** : menu **Wiki** (ou « Règles du jeu et wiki » sur l'accueil, ou depuis le menu pause d'une partie).
> Il contient ce guide, une recherche, et des fiches générées automatiquement depuis les données du jeu : dinosaures, terrains, événements, avantages, statuts, raretés, succès.

- [Démarrer en 1 minute](#démarrer-en-1-minute)
- [But du jeu](#but-du-jeu)
- [Le matériel](#le-matériel)
- [Déroulement d'un tour](#déroulement-dun-tour)
- [Les actions](#les-actions)
- [Le combat](#le-combat)
- [La survie](#la-survie)
- [Le terrain](#le-terrain)
- [Le brouillard de guerre](#le-brouillard-de-guerre)
- [Les événements](#les-événements)
- [Les dinosaures](#les-dinosaures)
- [Construire son deck](#construire-son-deck)
- [Commandes et interface](#commandes-et-interface)
- [Progression, boosters et missions](#progression-boosters-et-missions)
- [Conseils de stratégie](#conseils-de-stratégie)
- [Pour les développeurs](#pour-les-développeurs)

---

## Démarrer en 1 minute

```sh
npm install
npm run dev
```

Ouvre http://localhost:3000.

- **Tutoriel** : 7 étapes guidées, avec 150 Ambre à la clé. Commence par là.
- **Partie rapide** : une partie immédiate contre l'IA en difficulté Normale, avec ton deck actif.
- **Jouer** : choix du mode, de la difficulté et du deck.

Le premier deck, la *Meute originelle*, est offert. Tu peux jouer tout de suite sans rien acheter.

---

## But du jeu

Tu gagnes dès que l'une de ces trois conditions est remplie :

| Victoire | Condition |
|---|---|
| **Destruction du nid** | Faire tomber à 0 les 30 PV du nid adverse. |
| **Domination** | Atteindre **20 points de domination** en contrôlant les zones stratégiques. |
| **Extinction** | L'adversaire n'a plus aucun dinosaure sur le plateau, et plus aucune carte en main ni dans sa pioche. |

**Limite de temps** : si personne n'a gagné après **25 manches**, on départage dans cet ordre :
1. la domination ;
2. les PV restants du nid ;
3. les PV totaux des dinosaures sur le plateau ;
4. le nombre d'éliminations.

---

## Le matériel

- **Le plateau** : une île de **61 cases hexagonales**.
  - Elle est générée à partir d'une *graine* et elle est symétrique : les deux camps ont exactement le même terrain.
  - Ton nid est en bas, celui de l'adversaire en haut.
  - Il y a **3 zones stratégiques** : une au centre et deux sur les flancs.
- **Ton deck** : 12 cartes. Chaque carte est un dinosaure que tu peux déployer.
- **La main** : 4 cartes au départ. Tu pioches 1 carte par tour, avec 7 cartes au maximum en main. Une carte piochée avec une main pleine est défaussée.
- **L'énergie** sert à déployer :
  - 3 à la manche 1, puis +1 à chaque manche, jusqu'à 10 au maximum ;
  - elle est remplie à chaque tour, et l'énergie non dépensée est perdue.
- **La meute** : 5 dinosaures au maximum en même temps sur le plateau.

### Lire une carte

| Élément | Signification |
|---|---|
| Pastille ronde en haut à gauche | **Attaque** |
| Bouclier en haut à droite | **Points de vie** |
| Pastille dorée hexagonale (en main) | **Coût en énergie** |
| Couleur du cadre | Rareté |

| Rareté | Coût | Couleur | Chance en booster |
|---|---|---|---|
| Commune | 2 | gris | 65 % |
| Peu commune | 3 | vert | 22 % |
| Rare | 4 | bleu | 8 % |
| Épique | 5 | violet | 3,5 % |
| Légendaire | 6 | or | 1,5 % |

Clic droit sur une carte ou un dinosaure : la fiche complète s'ouvre (statistiques, capacités, valeurs imprimées).

---

## Déroulement d'un tour

Une **manche** se compose du tour de chaque joueur. Pendant **ton tour** :

1. **Début du tour** (automatique) :
   - ton énergie est remplie et tu pioches une carte (sauf le premier joueur à la manche 1) ;
   - chaque dinosaure récupère **2 points d'action** (PA) ;
   - la faim et la soif baissent, l'endurance remonte ;
   - la lave, le saignement, etc. font leurs dégâts.
2. **Tes actions**, dans l'ordre que tu veux : déployer des cartes, puis faire agir chacun de tes dinosaures avec ses 2 PA.
3. **Fin du tour** :
   - chaque zone stratégique que tu contrôles te rapporte **1 point de domination** ;
   - c'est ensuite au tour de l'adversaire.

Le bouton **Fin du tour** se met à pulser quand il ne te reste plus rien d'utile à faire.

---

## Les actions

Toutes les actions des dinosaures coûtent **1 PA**. Un dinosaure peut donc faire 2 actions par tour.

| Action | Effet |
|---|---|
| **Déployer** (carte) | Coûte l'énergie de la carte. Se pose sur ton nid ou une case adjacente libre (ni rivière ni lave). Le dinosaure peut se déplacer tout de suite, mais **n'attaque qu'au tour suivant**. |
| **Se déplacer** | Parcourt jusqu'à sa *vitesse* en mouvements. Plaine = 1, rivière et montagne = 2. On ne traverse pas les ennemis et on ne s'arrête pas sur un allié. −5 % d'endurance par point de mouvement. |
| **Attaquer** | Frappe un ennemi adjacent ou le nid adverse adjacent. **Une seule attaque par tour** et par dinosaure. −15 % d'endurance. |
| **Capacité** | La capacité active de l'espèce : voir [Les dinosaures](#les-dinosaures). Elle a un temps de recharge de 3 tours. −25 % d'endurance. |
| **Se nourrir** | Herbivore sur une prairie de fougères : +45 % de faim. Carnivore sur ou à côté d'une carcasse : +60 %. Rend aussi 1 PV. |
| **Boire** | Sur ou à côté d'une rivière : +50 % d'hydratation. |
| **Se reposer** | +40 % d'endurance. Rend 1 PV si la faim et la soif sont au-dessus de 25 %. |
| **Capturer** | Sur une zone stratégique : elle passe sous ton contrôle, même si l'adversaire la tenait. |

**Toujours un aperçu avant de valider.** Avant chaque action importante, un panneau affiche le résultat exact : dégâts, riposte, élimination, coût. Tu confirmes ou tu annules.

---

## Le combat

Le combat est **déterministe** : aucun dé, l'aperçu est toujours exact.

```
dégâts = (attaque + bonus) × multiplicateur × (1 − armure de la cible)     (minimum 1)
```

**Les bonus d'attaque :**
- **+1 par allié** adjacent à la cible (encerclement, 2 au maximum) ;
- **+1 depuis une montagne** contre une cible en contrebas ;
- **+1 pour un Herrerasaurus** qui attaque depuis une forêt ;
- **+1 pour les carnivores** pendant la Nuit.

**Les réductions de dégâts :**
- l'armure de l'espèce ;
- le terrain de la cible (montagne +15 %, nid +10 %, zone stratégique +5 %, rivière −10 %) ;
- le statut *Fortifié* (+15 %) ;
- l'aura *Forteresse vivante* (+15 %).
- La réduction totale est plafonnée à 70 %.

**La riposte** : une cible qui survit à une attaque normale contre-attaque avec **la moitié de son attaque**.
- Une seule riposte par manche.
- Jamais contre une capacité.
- Jamais si la cible meurt.

**Le nid** : attaquer un nid gardé (un dinosaure du propriétaire posé dessus) ne fait que **la moitié des dégâts**.

**La mort** : un dinosaure éliminé laisse une **carcasse** pendant 3 manches. C'est de la nourriture pour les carnivores.

**La mutation** : chaque manche survécue remplit une jauge de mutation selon le pourcentage imprimé sur la carte. À 100 %, le dinosaure mute une fois : **+1 attaque et +2 PV max**.

**Les statuts :**

| Statut | Effet |
|---|---|
| Étourdi | Un seul PA au tour suivant. |
| Saignement | 1 dégât par tour pendant 2 tours. |
| Fortifié | +15 % de réduction des dégâts jusqu'à ton prochain tour. |

---

## La survie

Tes dinosaures ont faim et soif. Les négliger les affaiblit, puis les tue.

| Jauge | Évolution | Sous 25 % | À 0 % |
|---|---|---|---|
| **Faim** | −8 % par tour | −1 attaque | −2 attaque et −1 PV par tour |
| **Hydratation** | −10 % par tour | −1 mouvement | −1 PV par tour |
| **Endurance** | +10 % par tour ; les actions la consomment | −1 mouvement | ne peut plus bouger |

Un herbivore mange dans les **prairies de fougères**. Un carnivore mange les **carcasses**, sur sa case ou une case adjacente.
Tout le monde boit à côté d'une **rivière**.

---

## Le terrain

| Biome | Coût de mouvement | Effet |
|---|---|---|
| Plaine | 1 | Aucun. |
| Forêt | 1 | **Camouflage** : vu seulement à 2 cases ou moins (Herrerasaurus : seulement au contact). |
| Rivière | 2 | Permet de boire. −10 % de défense. |
| Montagne | 2 | +15 % de défense, +1 vision, +1 attaque vers le bas. |
| Prairie de fougères | 1 | Les herbivores s'y nourrissent. |
| Zone volcanique | 1 | **2 dégâts** à chaque début de tour passé dessus. |
| Nid | 1 | Point de déploiement. +10 % de défense. |
| Zone stratégique | 1 | À capturer : +1 domination à chaque fin de ton tour. +5 % de défense. |

---

## Le brouillard de guerre

Tu ne vois que :
- les cases à 2 cases ou moins de ton nid ;
- ce que voient tes dinosaures, selon leur vision (2 ou 3 cases, +1 en montagne) ;
- les cases autour des zones que tu contrôles.

Les cases que tu ne vois pas sont assombries. Les ennemis qui y sont restent invisibles, et ceux qui sont camouflés ne se révèlent que si tu es assez proche.
Un déplacement peut être **interrompu** par un ennemi caché découvert en chemin.

**L'IA joue avec exactement les mêmes informations que toi : elle ne triche pas.**

---

## Les événements

**Toutes les 4 manches**, un événement frappe l'île pendant 2 manches.
Il est annoncé à l'avance, dans le panneau de gauche, pour que tu puisses t'y préparer.

| Événement | Effet |
|---|---|
| Pluie tropicale | Pas de perte d'hydratation. Les rivières coûtent 3. La lave ne brûle qu'à 1. |
| Sécheresse | Soif doublée. Les fougères nourrissent moitié moins. |
| Brouillard | Vision −1 pour tous. |
| Tempête | Mouvement −1. La foudre frappe en montagne (1 dégât, plus d'avantage de hauteur). |
| Migration | 2 carcasses apparaissent. Herbivores +1 mouvement. |
| Floraison | 2 plaines deviennent des fougères (définitivement). La faim baisse moitié moins vite. |
| Éruption volcanique | La lave gagne 2 cases et brûle à 3 dégâts. |
| Nuit | Vision −1. Carnivores camouflés en plaine et +1 attaque. |

---

## Les dinosaures

### Ankylosaurus : tank, défenseur, herbivore
Vitesse 2, vision 2. Lent mais presque indestructible. Parfait pour tenir une zone ou garder le nid.

- **Passif : Armure naturelle.** Réduit les dégâts reçus de 20 % à 36 % selon la rareté.
- **Capacité : Coup de queue** (recharge 3). Frappe un ennemi adjacent avec son attaque × la puissance de queue (×1,2 à ×2), sans riposte, et le **repousse** d'une case si elle est libre.

| Rareté | ATQ / PV | Armure | Avantage gagné |
|---|---|---|---|
| Commune | 2 / 8 | 20 % | — |
| Peu commune | 4 / 10 | 23 % | *Cuir épais* : immunisé au saignement |
| Rare | 4 / 10 | 27 % | *Carapace* : se reposer donne Fortifié |
| Épique | 9 / 16 | 32 % | *Masse sismique* : le coup de queue étourdit |
| Légendaire | 9 / 16 | 36 % | *Forteresse vivante* : alliés adjacents −15 % de dégâts ; le coup de queue frappe tous les ennemis adjacents |

### Herrerasaurus : assassin, éclaireur, carnivore
Vitesse 3 à 5, vision 3. Fragile mais rapide et invisible en forêt. Il chasse, harcèle et finit les blessés.

- **Passif : Prédateur forestier.** Camouflé en forêt (visible seulement au contact) et +1 attaque depuis une forêt.
- **Capacité : Embuscade** (recharge 3). **Bondit** à côté d'une cible jusqu'à 2 ou 3 cases et frappe avec +2 ou +3 dégâts, sans riposte.

| Rareté | ATQ / PV | Vitesse | Portée du bond | Avantage gagné |
|---|---|---|---|---|
| Commune | 1 / 2 | 3 | 2 | — |
| Peu commune | 4 / 4 | 3 | 2 | *Pisteur* : +1 vision |
| Rare | 4 / 4 | 4 | 3 | *Griffes lacérantes* : l'embuscade fait saigner |
| Épique | 4 / 4 | 4 | 3 | *Instinct* : attaque dès son déploiement ; *Grimpeur* : montagne à 1 mouvement et camouflage |
| Légendaire | 4 / 4 | 5 | 3 | *Apex* : une embuscade mortelle recharge la capacité et donne +1 PA |

### Omniraptor : chasseur de meute, carnivore
Vitesse 3 à 5 (+1 avec *Prédateur agile*), vision 3 à 5. Dangereux seul, redoutable en groupe.

- **Passif : Instinct de meute.** +10 % de dégâts par Omniraptor allié à 2 cases ou moins (maximum +30 %).
- **Capacité : Bond prédateur** (recharge 3). Bondit à côté d'une cible jusqu'à 2 ou 3 cases, frappe avec son attaque × la puissance du bond (×1,2 à ×2), sans riposte, et lui inflige un **saignement**.

| Rareté | ATQ / PV | Vitesse | Portée du bond | Avantage gagné |
|---|---|---|---|---|
| Commune | 3 / 5 | 3 | 2 | — |
| Peu commune | 4 / 7 | 3 (+1) | 2 | *Prédateur agile* : +1 mouvement |
| Rare | 6 / 9 | 4 (+1) | 2 | *Blessures profondes* : le saignement traverse le *Cuir épais* |
| Épique | 8 / 11 | 4 (+1) | 3 | *Odeur du sang* : les ennemis qui saignent sont visibles partout |
| Légendaire | 10 / 13 | 5 (+1) | 3 | *Prédateur alpha* : instinct de meute à +15 % par allié (maximum +45 %) |

Les autres espèces de l'ancien catalogue sont visibles dans la Collection, sous « Feuille de route ».

---

## Construire son deck

Va dans **Decks**. Les règles :
- exactement **12 cartes** ;
- **3 exemplaires** au maximum de la même carte ;
- **2 légendaires** au maximum ;
- uniquement des cartes que tu possèdes.

La *Meute originelle* est verrouillée : **duplique-la** pour la modifier.
La courbe de coût t'aide à équilibrer : trop de cartes chères et tu ne poses rien pendant les premières manches.
Le deck **actif** est celui qu'utilise « Partie rapide ».

---

## Commandes et interface

| Zone de l'écran | Contenu |
|---|---|
| Haut | Adversaire, manche, domination, PV du nid adverse, menu pause |
| Gauche | Événement en cours et à venir, objectifs, chronique de la partie |
| Centre | Le plateau |
| Droite | Fiche du dinosaure ou de la carte sélectionnée et ses actions |
| Bas | Ta main, ton énergie, ta pioche, le bouton Fin du tour |

| Commande | Effet |
|---|---|
| Clic sur une carte, puis sur une case brillante | Déployer (ou glisser-déposer la carte sur le plateau) |
| Clic sur ton dinosaure | Le sélectionner : les cases atteignables s'allument |
| Clic sur une case | Aperçu du chemin et de son coût ; second clic ou **Entrée** pour confirmer |
| Clic sur un ennemi adjacent | Aperçu de l'attaque, puis confirmation |
| Bouton de capacité | Les cibles possibles s'affichent |
| **Clic droit** | Inspecter la carte en grand |
| **Entrée** / **Échap** | Confirmer / annuler |
| **E** | Fin du tour |
| Molette, glisser, pincer | Zoom et déplacement de la caméra |

**Sur mobile**, on touche pour sélectionner. Le bouton en haut à gauche du plateau ouvre la chronique, et la fiche du dinosaure apparaît en bas.

**Le menu pause** (en haut à droite) donne accès à :
- le volume de la musique, des effets et de l'ambiance ;
- la vitesse d'animation et la confirmation des déplacements ;
- *Quitter (partie sauvegardée)* et *Abandonner*.

**La sauvegarde est automatique** : une partie en cours reprend même après fermeture du navigateur, avec « Reprendre » sur l'accueil.

### Modes de jeu
- **Contre l'IA** :
  - *Facile* : hésite et fait des erreurs ;
  - *Normal* : gère la survie et les zones ;
  - *Difficile* : anticipe, combine ses capacités et s'adapte à ton plan.
- **1 contre 1 local** : deux joueurs sur le même appareil, avec un écran de passage qui cache le plateau entre les tours.
- **Entraînement** : choisis la graine de l'île et active ou désactive le brouillard.
- **Tutoriel** : apprentissage guidé.

---

## Progression, boosters et missions

- **Ambre** : la monnaie du jeu. Tu commences avec 200 Ambre et tu en gagnes à chaque partie, mission ou succès.
- **Boosters** : 5 cartes chacun. **1 booster gratuit par jour**, ensuite 100 Ambre.
- **Recyclage** : au-delà de 3 exemplaires, les doublons se recyclent en Ambre depuis la Collection.
- **XP et niveaux** : gagnés en jouant, davantage en cas de victoire.
- **Missions quotidiennes** : 3 objectifs renouvelés chaque jour. Réclame la récompense une fois l'objectif rempli.
- **Succès** : 12 défis permanents.
- **Cote** : elle monte ou descend selon tes résultats contre l'IA (Facile 950, Normal 1200, Difficile 1450). Le classement est local.
- **Sauvegarde** : Paramètres → exporter ta progression en JSON. La Collection permet aussi d'importer une sauvegarde.

---

## Conseils de stratégie

1. **Ne vide pas ton énergie trop tôt.** Deux communes à la manche 1 valent souvent mieux qu'une carte chère à la manche 3.
2. **Prends le centre tôt.** Une zone tenue dès la manche 3 rapporte beaucoup de domination sur la partie. Les zones de flanc sont plus faciles à défendre.
3. **Garde ton nid.** Un dinosaure posé sur ton nid divise par deux les dégâts qu'il subit.
4. **Encercle.** Chaque allié autour de la cible ajoute +1 dégât, et la riposte ne vise que l'attaquant.
5. **Utilise les capacités pour éviter les ripostes.** Le coup de queue et l'embuscade ne déclenchent jamais de riposte.
6. **Repousse dans la lave.** Le coup de queue peut pousser un ennemi sur une zone volcanique.
7. **Cache tes Herrerasaurus en forêt.** L'adversaire ne les verra qu'au contact. Embuscade, puis retour à couvert.
8. **Pense à la survie toutes les 3 ou 4 manches.** Un dinosaure affamé tape moins fort, et un dinosaure assoiffé se traîne.
9. **Lis l'événement suivant.** Une sécheresse annoncée ? Fais boire tout le monde avant.
10. **Les carcasses sont des ressources** : un combat gagné nourrit tes carnivores.

---

## Pour les développeurs

### Commandes

```sh
npm run dev          # serveur de développement
npm test             # tests unitaires du moteur (Vitest)
npm run typecheck    # vérification TypeScript
npm run generate     # build statique de production → .output/public (Netlify)
npm run preview      # prévisualiser le build
```

Captures Playwright, avec le serveur de dev lancé : `npx playwright install chromium`, puis :
- `node tests/play.mjs <dossier>` : une partie jouée au clic ;
- `node tests/midgame.mjs <dossier>` : un milieu ou une fin de partie ;
- `node tests/booster.mjs <dossier>` : l'ouverture d'un booster ;
- `node tests/shot.mjs <dossier> "/,/collection" 390 844` : n'importe quelles pages, à n'importe quelle taille.

Netlify : `netlify.toml` lance `npm run generate`, publie `.output/public` et redirige vers la SPA.

### Niveau de développement et playtests (skill `game-dev`)

Le projet suit le skill `game-dev` (`.claude/skills/game-dev`) : `GAME_SPEC.md` décrit le jeu, `SYSTEMS.md` liste les 16 systèmes et l'état de leur vérification en navigateur, `PLAYTEST.md` rapporte les parties complètes et les bugs trouvés.

- **`/dev`** (uniquement avec `npm run dev`) : 15 scènes prêtes à l'emploi, une par système (déploiement, déplacement, combat, capacités, survie, brouillard, nuit, victoires, IA…). Un panneau de debug affiche l'état interne et la liste de ce qu'il faut vérifier. Les scènes ne touchent jamais la sauvegarde.
- `node tests/dev-scenes.mjs <dossier> all` : rejoue les 15 scènes avec assertions (ajouter `390 844 touch` pour le mobile tactile).
- `node tests/flows.mjs <dossier> all` : audio, sauvegarde et reprise, boosters/decks/missions, wiki.
- `node tests/playtest.mjs <dossier> normal normal` : une partie complète depuis l'accueil, jouée par l'interface (`easy` / `hard`, et `390 844 touch` pour le mobile).

Les skills `threejs-*` (`.claude/skills`, MIT, cloudai-x/threejs-skills) sont installés pour un éventuel rendu 3D ; le plateau actuel est en SVG.

### Architecture

| Dossier | Rôle |
|---|---|
| `game/core` | Coordonnées axiales, A*, zones atteignables, générateur aléatoire à graine |
| `game/data` | **Configuration centrale** : espèces et cartes (`species.ts`), raretés, biomes, événements, decks |
| `game/board` | Génération procédurale symétrique de l'île |
| `game/rules` | Constantes (`constants.ts` : tous les chiffres du jeu), combat, capacités, brouillard |
| `game/engine` | Moteur pur sans Vue : `createGame`, `applyAction`, actions légales, aperçus |
| `game/ai` | IA 3 niveaux sur la vue filtrée par le brouillard |
| `game/meta` | Progression, Ambre, boosters, missions, succès, cote |
| `game/net` | `AuthoritativeMatch` : serveur autoritaire pour le futur multijoueur |
| `render/` | Géométrie, animations GSAP, silhouettes, tutoriel |
| `services/` | Sauvegarde locale, audio procédural (WebAudio) |
| `stores/` | Pinia : profil, partie, réglages |
| `components/`, `pages/` | Interface |

Sauvegardes dans le localStorage :
- `genesis-profile-v2` : le profil ;
- `genesis-match-v1` : la partie en cours ;
- `genesis-settings-v1` : les réglages.

L'ancienne collection `genesis-collection-png-v1` n'est jamais modifiée : elle a été fusionnée une fois dans le profil.

### Ajouter un nouveau dinosaure

Déposer les PNG **ne suffit pas** : il faut aussi déclarer l'espèce dans un fichier.

1. **Images** : mets les 5 PNG dans `public/cards/`, nommés
   `<prefixe>-common.png`, `-uncommon.png`, `-rare.png`, `-epic.png` et `-legend.png`.
   Elles sont affichées sans recadrage, au format 750 × 1050.
2. **Statistiques** : dans `game/data/species.ts`, copie un bloc du tableau `SPECIES` et adapte-le.
   - `id`, `name`, `imagePrefix`, `diet`, `role`, `passive`, `active` et les 5 `tiers` (attaque, PV, armure, vitesse, vision, avantages).
   - Garde le nom exact de l'ancien catalogue, par exemple `Triceratops` : l'espèce sortira de la feuille de route et les anciennes sauvegardes seront migrées.
3. **Capacité** : réutilise `tail-strike` ou `ambush`.
   Une capacité nouvelle se code dans `game/rules/abilities.ts` et dans `ability()` de `game/engine/engine.ts`.
4. *(Optionnel)* Ajoute une silhouette de jeton dans `render/silhouettes.ts` (sinon une silhouette générique s'affiche) et ajoute l'espèce aux decks de l'IA dans `game/data/decks.ts`.
5. Lance `npm test` (un test vérifie que les 5 images existent), puis `npm run typecheck`.

### Multijoueur (phase 2)

Le moteur est déterministe et sérialisable. `game/net/authority.ts` contient déjà :
- la validation de chaque action ;
- l'envoi à chaque joueur de sa vue filtrée par le brouillard ;
- l'envoi des seuls effets visibles par chacun.

Il reste à brancher un transport (Firebase ou Supabase Realtime, ou un WebSocket) sur l'interface `MatchTransport`.
D'ici là, le mode « En ligne » est affiché comme indisponible.
