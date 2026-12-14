# Game Spec — GENESIS – Survival Board

> Écrit selon le skill `game-dev` (`.claude/skills/game-dev`), phase 0 cas 2 : projet existant.
> Les réponses viennent du cahier des charges fourni par l'auteur du projet (pas d'hypothèses ajoutées).
> Toute extension de périmètre doit être ajoutée ici et dans `SYSTEMS.md` avant d'être construite.

## Core loop
Deux meutes de dinosaures s'affrontent au tour par tour sur une île hexagonale de 61 cases sous brouillard de guerre.
À chaque tour, le joueur reçoit de l'énergie et pioche une carte, déploie des dinosaures (ses propres cartes PNG)
autour de son nid, puis dépense 2 points d'action par dinosaure pour se déplacer, attaquer, utiliser une capacité,
se nourrir, boire, se reposer ou capturer une zone. Il doit gérer la faim, la soif et l'endurance de sa meute,
s'adapter aux événements annoncés à l'avance, et gagne en détruisant le nid adverse, en atteignant 20 points de
domination ou en éliminant toute la meute adverse. Hors partie : collection, boosters, création de decks, missions et progression.

## Genre
« Jeu de plateau stratégique au tour par tour + collection de cartes » — stratégie tactique hexagonale / TCG (catégorie « Other » du skill).

## Platform target
Both — desktop (souris/clavier : glisser-déposer, clic droit pour inspecter, raccourcis Entrée/Échap/E)
et tablette/mobile (tap, tiroirs latéraux, panneau du bas). Hébergement statique Netlify.

## Art approach
User-supplied assets : PNG des cartes dans `public/cards/` (jamais modifiés, recadrés ni remplacés),
complétés par du vectoriel SVG original (plateau, jetons, icônes). Direction : jungle / volcanique / ambre premium,
palette #0B100E #183C2D #38B982 #D8A84E #E8E2CD #C84949. Interdits : emojis, UI générique, gradients violets.

## Scope
Full small game — première version entièrement jouable contre l'IA (3 difficultés), avec méta-jeu complet
et passe de polish (animations, audio original).

## Genre-specific answers
- **Plateau** : 61 hexagones, génération procédurale à graine, symétrique ; biomes plaine, forêt, rivière, montagne, nourriture, carcasse, volcanique, nid, zone stratégique ; zoom/déplacement, cases atteignables, aperçu de chemin.
- **Deck** : 12 cartes, 3 exemplaires max, 2 légendaires max, main de départ 4, pioche 1/tour, main max 7, 5 dinosaures max sur le plateau, deck de départ gratuit.
- **Tour** : énergie 3 puis +1/tour jusqu'à 10 ; 2 PA par dinosaure ; un dinosaure déployé n'attaque pas avant le tour suivant (sauf capacité spéciale) ; aperçu avant confirmation.
- **Survie** : faim −8 %/tour, soif −10 %/tour, endurance consommée par les actions, malus sous 25 %, perte de PV à 0 ; carcasse 3 tours à la mort.
- **Combat** : quasi déterministe, bonus de terrain et de position, statuts, ripostes limitées, dégâts flottants, aperçu des dégâts.
- **Victoire** : nid détruit, 20 points de domination, extinction ; 25 manches max avec départage.
- **Événements** : toutes les 4 manches, annoncés à l'avance (pluie, sécheresse, brouillard, tempête, migration, ressources, éruption, nuit).
- **IA** : 3 difficultés réelles, mêmes règles et même brouillard que le joueur.
- **Espèces** : Ankylosaurus (tank), Herrerasaurus (assassin), Omniraptor (chasseur de meute, ajouté par l'auteur) ; configuration centralisée dans `game/data/species.ts`.
- **Méta** : collection, boosters (65 / 22 / 8 / 3,5 / 1,5 %, 5 cartes), decks, niveaux, XP, Ambre, missions quotidiennes, succès, classement, recyclage des doublons, sauvegarde locale avec migration.
- **Stack imposée** : Nuxt 3, Vue 3, TypeScript, Pinia, GSAP, rendu SVG ; moteur indépendant de Vue, prêt pour un serveur autoritaire.

## Explicit non-goals
- Multijoueur en ligne (phase 2 : modèle autoritaire prêt dans `game/net`, transport non branché).
- Moteur de jeu tiers (Phaser, PixiJS…) : la stack existante est conservée, comme le prévoit le skill pour un projet existant.
- Toute modification des PNG originaux des cartes.
