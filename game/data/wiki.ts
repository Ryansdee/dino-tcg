/**
 * Contenu du wiki intégré au jeu (page /wiki).
 * Les articles « encyclopédie » sont générés depuis la configuration du jeu
 * (espèces, biomes, événements, raretés, constantes) : ils restent toujours à jour.
 * Les articles « guide » sont rédigés ici. Syntaxe : **gras** dans les textes.
 */
import { RULES } from '../rules/constants'
import { SPECIES, PERKS, cardId } from './species'
import { RARITIES } from './rarities'
import { BIOMES } from './biomes'
import { EVENTS } from './events'
import { ECONOMY, ACHIEVEMENTS, AI_RATING } from '../meta/progression'

export type WikiBlock =
  | { p: string }
  | { h: string }
  | { ul: string[] }
  | { ol: string[] }
  | { table: { head: string[]; rows: string[][] } }
  | { tip: string }
  | { formula: string }
  | { cards: string[] }
  | { see: string[] }

export interface WikiArticle {
  id: string
  group: 'guide' | 'encyclopedie' | 'collection'
  title: string
  icon: string
  summary: string
  blocks: WikiBlock[]
}

export const WIKI_GROUPS = [
  { id: 'guide', label: 'Guide du joueur' },
  { id: 'encyclopedie', label: 'Encyclopédie' },
  { id: 'collection', label: 'Collection et progression' },
] as const

const pct = (n: number) => `${Math.round(n * 100)} %`
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)

// ------------------------------------------------------------------ guide
const guide: WikiArticle[] = [
  {
    id: 'premiers-pas', group: 'guide', title: 'Premiers pas', icon: 'play',
    summary: 'Lancer sa première partie en une minute.',
    blocks: [
      { p: 'GENESIS – Survival Board oppose **deux meutes de dinosaures** sur une île hexagonale. Chaque joueur déploie ses cartes autour de son nid, explore, survit et combat pour prendre le contrôle de l\'île.' },
      { ol: [
        'Lance le **Tutoriel** depuis l\'accueil : 7 étapes guidées et 150 Ambre à la clé.',
        'Enchaîne avec une **Partie rapide** contre l\'IA Normale, avec la *Meute originelle* offerte.',
        'Ouvre ton **booster gratuit du jour** et améliore ton deck dans **Decks**.',
      ] },
      { tip: 'Avant chaque action, un aperçu affiche le résultat exact. Rien n\'est joué tant que tu n\'as pas confirmé.' },
      { see: ['but-du-jeu', 'tour-de-jeu', 'commandes'] },
    ],
  },
  {
    id: 'but-du-jeu', group: 'guide', title: 'But du jeu', icon: 'trophy',
    summary: 'Les trois façons de gagner et le départage.',
    blocks: [
      { p: 'La partie s\'arrête dès qu\'une de ces conditions est remplie :' },
      { table: { head: ['Victoire', 'Condition'], rows: [
        ['Destruction du nid', `Faire tomber à 0 les **${RULES.nestHp} PV** du nid adverse.`],
        ['Domination', `Atteindre **${RULES.dominationToWin} points de domination** en contrôlant les zones stratégiques.`],
        ['Extinction', 'L\'adversaire n\'a plus de dinosaure sur le plateau, ni de carte en main ou dans sa pioche.'],
      ] } },
      { h: `Limite de ${RULES.maxRounds} manches` },
      { p: `Si personne n'a gagné après ${RULES.maxRounds} manches, on départage dans l'ordre :` },
      { ol: ['la domination', 'les PV restants du nid', 'les PV totaux des dinosaures sur le plateau', 'le nombre d\'éliminations'] },
      { see: ['zones-strategiques', 'combat'] },
    ],
  },
  {
    id: 'materiel', group: 'guide', title: 'Plateau, main et énergie', icon: 'cards',
    summary: 'L\'île, le deck, la main, l\'énergie et la meute.',
    blocks: [
      { ul: [
        `**Le plateau** : une île de ${3 * RULES.boardRadius * (RULES.boardRadius + 1) + 1} cases hexagonales, générée à partir d'une graine et **symétrique** : les deux camps ont le même terrain. Ton nid est en bas, celui de l'adversaire en haut.`,
        `**Ton deck** : ${RULES.deckSize} cartes, chacune est un dinosaure à déployer.`,
        `**La main** : ${RULES.startingHand} cartes au départ, 1 carte piochée par tour, ${RULES.maxHand} au maximum. Une carte piochée avec une main pleine est défaussée.`,
        `**L'énergie** : ${RULES.startEnergy} à la manche 1, puis +1 par manche jusqu'à ${RULES.maxEnergy}. Elle est remplie à chaque tour et l'énergie non dépensée est perdue.`,
        `**La meute** : ${RULES.maxUnitsOnBoard} dinosaures au maximum en même temps sur le plateau.`,
      ] },
      { h: 'Lire une carte' },
      { table: { head: ['Élément', 'Signification'], rows: [
        ['Pastille ronde en haut à gauche', '**Attaque**'],
        ['Bouclier en haut à droite', '**Points de vie**'],
        ['Pastille dorée hexagonale (en main)', '**Coût en énergie**'],
        ['Couleur du cadre', 'Rareté'],
      ] } },
      { see: ['raretes', 'construire-un-deck'] },
    ],
  },
  {
    id: 'tour-de-jeu', group: 'guide', title: 'Déroulement d\'un tour', icon: 'round',
    summary: 'Ce qui se passe au début, pendant et à la fin de ton tour.',
    blocks: [
      { p: 'Une **manche** se compose du tour de chaque joueur.' },
      { h: 'Début du tour (automatique)' },
      { ul: [
        'Ton énergie est remplie et tu pioches une carte (sauf le premier joueur à la manche 1).',
        `Chaque dinosaure récupère **${RULES.actionPoints} points d'action** (PA).`,
        `La faim baisse de ${RULES.hungerLossPerTurn} %, l'hydratation de ${RULES.thirstLossPerTurn} %, l'endurance remonte de ${RULES.staminaRegenPerTurn} %.`,
        'La lave, le saignement et les événements font leurs effets. Les temps de recharge diminuent.',
      ] },
      { h: 'Pendant ton tour' },
      { p: 'Déploie des cartes et fais agir chacun de tes dinosaures, dans l\'ordre que tu veux.' },
      { h: 'Fin du tour' },
      { p: 'Chaque zone stratégique que tu contrôles te rapporte **1 point de domination**. C\'est ensuite au tour de l\'adversaire.' },
      { tip: 'Le bouton Fin du tour pulse quand il ne te reste plus rien d\'utile à faire. Raccourci : touche E.' },
      { see: ['actions'] },
    ],
  },
  {
    id: 'actions', group: 'guide', title: 'Les actions', icon: 'energy',
    summary: 'Déployer, se déplacer, attaquer, se nourrir, capturer…',
    blocks: [
      { p: `Toutes les actions d'un dinosaure coûtent **1 PA**. Avec ${RULES.actionPoints} PA, il fait donc ${RULES.actionPoints} actions par tour.` },
      { table: { head: ['Action', 'Effet'], rows: [
        ['Déployer', 'Coûte l\'énergie de la carte. Sur ton nid ou une case adjacente libre (ni rivière ni lave). Le dinosaure peut bouger tout de suite mais **n\'attaque qu\'au tour suivant**, sauf avec *Instinct*.'],
        ['Se déplacer', `Jusqu'à sa vitesse en mouvements. On ne traverse pas les ennemis et on ne s'arrête pas sur un allié. −${RULES.staminaPerMove} % d'endurance par point de mouvement.`],
        ['Attaquer', `Un ennemi ou le nid adverse adjacent. **Une seule attaque par tour.** −${RULES.staminaPerAttack} % d'endurance.`],
        ['Capacité', `Capacité active de l'espèce, recharge de 3 tours. −${RULES.staminaPerAbility} % d'endurance.`],
        ['Se nourrir', `Herbivore sur fougères : +${RULES.eatHerbivore} %. Carnivore sur ou près d'une carcasse : +${RULES.eatCarnivore} %. Rend 1 PV.`],
        ['Boire', `Sur ou à côté d'une rivière : +${RULES.drinkAmount} % d'hydratation.`],
        ['Se reposer', `+${RULES.restStamina} % d'endurance. Rend 1 PV si faim et soif sont au-dessus de ${RULES.lowThreshold} %.`],
        ['Capturer', 'Sur une zone stratégique : elle passe sous ton contrôle, même si l\'adversaire la tenait.'],
      ] } },
      { see: ['combat', 'survie', 'zones-strategiques'] },
    ],
  },
  {
    id: 'combat', group: 'guide', title: 'Le combat', icon: 'swords',
    summary: 'Formule des dégâts, bonus, armure, riposte et mort.',
    blocks: [
      { p: 'Le combat est **déterministe** : aucun dé. L\'aperçu affiché avant de confirmer est toujours exact.' },
      { formula: 'dégâts = (attaque + bonus) × multiplicateur × (1 − armure de la cible)   — minimum 1' },
      { h: 'Bonus d\'attaque' },
      { ul: [
        `**Encerclement** : +${RULES.flankBonusPerAlly} par allié adjacent à la cible (${RULES.maxFlankBonus} au maximum).`,
        `**Hauteur** : +${RULES.highGroundBonus} depuis une montagne contre une cible en contrebas.`,
        `**Forêt** : +${RULES.forestAttackBonus} pour un Herrerasaurus qui attaque depuis une forêt.`,
        '**Nuit** : +1 pour les carnivores.',
        `**Faim** : −1 sous ${RULES.lowThreshold} %, −2 à 0 %.`,
      ] },
      { h: 'Réduction des dégâts' },
      { p: `Armure de l'espèce + terrain de la cible + statut *Fortifié* (+${pct(RULES.fortifiedArmor)}) + aura *Forteresse vivante* (+${pct(RULES.fortressAura)}). Plafond : **${pct(RULES.maxArmor)}**.` },
      { h: 'Riposte' },
      { p: `Une cible qui survit à une attaque normale contre-attaque avec **${pct(RULES.counterRatio)} de son attaque**. Une seule riposte par manche, jamais contre une capacité, jamais si la cible meurt.` },
      { h: 'Attaquer un nid' },
      { p: `Un nid **gardé** (un dinosaure de son propriétaire posé dessus) ne subit que **${pct(RULES.guardedNestFactor)}** des dégâts.` },
      { h: 'Mort et mutation' },
      { ul: [
        `Un dinosaure éliminé laisse une **carcasse** pendant ${RULES.carcassLifetime} manches : de la nourriture pour les carnivores.`,
        `**Mutation** : chaque manche survécue remplit une jauge selon le % imprimé sur la carte. À 100 %, le dinosaure mute une fois : +${RULES.mutationAtk} attaque, +${RULES.mutationHp} PV max.`,
      ] },
      { see: ['statuts', 'terrains', 'avantages'] },
    ],
  },
  {
    id: 'survie', group: 'guide', title: 'La survie', icon: 'hunger',
    summary: 'Faim, hydratation et endurance.',
    blocks: [
      { p: 'Tes dinosaures ont faim et soif. Les négliger les affaiblit, puis les tue.' },
      { table: { head: ['Jauge', 'Évolution', `Sous ${RULES.lowThreshold} %`, 'À 0 %'], rows: [
        ['Faim', `−${RULES.hungerLossPerTurn} % par tour`, '−1 attaque', `−2 attaque, −${RULES.starvationDamage} PV par tour`],
        ['Hydratation', `−${RULES.thirstLossPerTurn} % par tour`, '−1 mouvement', `−${RULES.starvationDamage} PV par tour`],
        ['Endurance', `+${RULES.staminaRegenPerTurn} % par tour, consommée par les actions`, '−1 mouvement', 'ne peut plus bouger'],
      ] } },
      { ul: [
        'Les **herbivores** mangent dans les prairies de fougères (sur la case).',
        'Les **carnivores** mangent les carcasses (sur la case ou à côté).',
        'Tout le monde boit **à côté d\'une rivière**.',
      ] },
      { tip: 'Fais une pause ravitaillement toutes les 3 ou 4 manches, et surveille l\'événement suivant : une Sécheresse double la soif.' },
      { see: ['actions', 'terrains', 'evenements'] },
    ],
  },
  {
    id: 'zones-strategiques', group: 'guide', title: 'Zones stratégiques', icon: 'domination',
    summary: 'Capturer, tenir et gagner par domination.',
    blocks: [
      { p: `L'île compte **${RULES.strategicZones} zones stratégiques** : une au centre et deux sur les flancs, à égale distance des nids.` },
      { ul: [
        'Un dinosaure posé sur une zone peut la **capturer** (1 PA).',
        'À la fin de chacun de tes tours, chaque zone contrôlée rapporte **1 point de domination**.',
        `**${RULES.dominationToWin} points** = victoire.`,
        'Une zone reste à toi même si tu la quittes, jusqu\'à ce qu\'un ennemi la capture.',
        'Tu vois les cases autour de tes zones, même sans dinosaure dessus.',
      ] },
      { tip: 'Une zone prise dès la manche 3 et tenue rapporte énormément sur la durée. Le centre est disputé, les flancs sont plus faciles à défendre.' },
    ],
  },
  {
    id: 'brouillard', group: 'guide', title: 'Le brouillard de guerre', icon: 'hidden',
    summary: 'Ce que tu vois, ce que tu ne vois pas, et le camouflage.',
    blocks: [
      { p: 'Tu ne vois que :' },
      { ul: ['les cases à 2 cases ou moins de ton nid ;', 'ce que voient tes dinosaures (vision 2 ou 3, +1 en montagne) ;', 'les cases autour des zones que tu contrôles.'] },
      { p: 'Les ennemis hors de vue sont invisibles. Certains sont **camouflés** même dans ton champ de vision :' },
      { table: { head: ['Situation', 'Repéré à'], rows: [
        ['Dinosaure en forêt', '2 cases ou moins'],
        ['Herrerasaurus en forêt', 'au contact seulement'],
        ['Grimpeur en montagne', 'au contact seulement'],
        ['Carnivore en plaine pendant la Nuit', '2 cases ou moins'],
      ] } },
      { p: 'Un déplacement peut être **interrompu** par un ennemi caché découvert en chemin.' },
      { tip: 'L\'IA joue avec exactement les mêmes informations que toi : elle ne voit pas à travers le brouillard.' },
    ],
  },
  {
    id: 'construire-un-deck', group: 'guide', title: 'Construire son deck', icon: 'deck',
    summary: 'Règles de construction et conseils.',
    blocks: [
      { ul: [
        `Exactement **${RULES.deckSize} cartes**.`,
        `**${RULES.maxCopies} exemplaires** au maximum de la même carte.`,
        `**${RULES.maxLegendaries} légendaires** au maximum.`,
        'Uniquement des cartes que tu possèdes.',
      ] },
      { p: 'La *Meute originelle* est verrouillée : **duplique-la** pour la modifier. Le deck **actif** est celui qu\'utilise la Partie rapide.' },
      { tip: 'Surveille la courbe de coût : trop de cartes chères et tu ne poses rien pendant les premières manches. Mélanger tanks et assassins rend la meute plus souple.' },
    ],
  },
  {
    id: 'commandes', group: 'guide', title: 'Commandes et interface', icon: 'grid',
    summary: 'Souris, clavier, mobile et menu pause.',
    blocks: [
      { table: { head: ['Commande', 'Effet'], rows: [
        ['Clic sur une carte, puis sur une case brillante', 'Déployer (ou glisser-déposer la carte)'],
        ['Clic sur ton dinosaure', 'Sélection : les cases atteignables s\'allument'],
        ['Clic sur une case', 'Aperçu du chemin et de son coût'],
        ['Second clic ou Entrée', 'Confirmer'],
        ['Clic sur un ennemi adjacent', 'Aperçu de l\'attaque'],
        ['Clic droit', 'Inspecter la carte en grand'],
        ['Échap', 'Annuler'],
        ['E', 'Fin du tour'],
        ['Molette, glisser, pincer', 'Zoom et déplacement de la caméra'],
      ] } },
      { h: 'Écran de jeu' },
      { ul: [
        '**Haut** : adversaire, manche, domination, PV du nid adverse, menu pause.',
        '**Gauche** : événement en cours et à venir, objectifs, chronique.',
        '**Droite** : fiche et actions du dinosaure sélectionné.',
        '**Bas** : ta main, ton énergie, ta pioche, Fin du tour.',
      ] },
      { p: 'Sur mobile : touche pour sélectionner. Le bouton en haut à gauche du plateau ouvre la chronique, la fiche apparaît en bas.' },
      { p: 'La partie est **sauvegardée automatiquement** : « Reprendre » sur l\'accueil.' },
    ],
  },
  {
    id: 'modes', group: 'guide', title: 'Modes de jeu et IA', icon: 'claw',
    summary: 'IA, local, entraînement, tutoriel.',
    blocks: [
      { table: { head: ['Mode', 'Description'], rows: [
        ['Contre l\'IA', 'Trois niveaux, mêmes règles et même brouillard que toi.'],
        ['1 contre 1 local', 'Deux joueurs sur le même appareil, écran de passage entre les tours.'],
        ['Entraînement', 'Choix de la graine de l\'île, brouillard activable ou non.'],
        ['Tutoriel', 'Apprentissage guidé en 7 étapes.'],
      ] } },
      { table: { head: ['IA', 'Comportement', 'Cote'], rows: [
        ['Facile', 'Actions simples, hésitations et erreurs.', `${AI_RATING.easy}`],
        ['Normal', 'Gère la survie, capture les zones, utilise ses capacités.', `${AI_RATING.normal}`],
        ['Difficile', 'Anticipe, priorise ses cibles, combine les capacités, s\'adapte à ton plan.', `${AI_RATING.hard}`],
      ] } },
    ],
  },
  {
    id: 'strategie', group: 'guide', title: 'Conseils de stratégie', icon: 'star',
    summary: 'Dix conseils pour battre l\'IA Difficile.',
    blocks: [
      { ol: [
        '**Ne vide pas ton énergie trop tôt** : deux communes à la manche 1 valent souvent mieux qu\'une carte chère à la manche 3.',
        '**Prends le centre tôt** : chaque manche de contrôle compte.',
        '**Garde ton nid** : un dinosaure posé dessus divise les dégâts par deux.',
        '**Encercle** : chaque allié autour de la cible ajoute +1 dégât.',
        '**Évite les ripostes** avec les capacités : le coup de queue et l\'embuscade n\'en déclenchent jamais.',
        '**Repousse dans la lave** : le coup de queue peut envoyer un ennemi sur une zone volcanique.',
        '**Cache tes Herrerasaurus en forêt** : embuscade, puis retour à couvert.',
        '**Ravitaille régulièrement** : un dinosaure affamé tape moins fort.',
        '**Lis l\'événement suivant** : il est annoncé à l\'avance.',
        '**Les carcasses sont des ressources** : un combat gagné nourrit tes carnivores.',
      ] },
    ],
  },
]

// ------------------------------------------------------------------ encyclopédie (générée)
const speciesArticles: WikiArticle[] = SPECIES.map(s => ({
  id: `espece-${s.id}`, group: 'encyclopedie', title: s.name, icon: s.diet === 'carnivore' ? 'claw' : 'leaf',
  summary: `${s.role} · ${s.diet === 'carnivore' ? 'Carnivore' : 'Herbivore'}`,
  blocks: [
    { cards: RARITIES.map(r => cardId(s.id, r.id)) },
    { p: `*« ${s.flavor} »*` },
    { table: { head: ['Rôle', 'Régime', 'Passif', 'Capacité'], rows: [[s.role, s.diet === 'carnivore' ? 'Carnivore' : 'Herbivore', s.passive.name, `${s.active.name} (recharge ${s.active.cooldown})`]] } },
    { h: `Passif : ${s.passive.name}` },
    { p: s.passive.description },
    { h: `Capacité : ${s.active.name}` },
    { p: s.active.description },
    { h: 'Statistiques par rareté' },
    { table: {
      head: ['Rareté', 'Coût', 'ATQ', 'PV', 'Armure', 'Vitesse', 'Vision', s.active.id === 'tail-strike' ? 'Queue' : s.active.id === 'pounce' ? 'Bond prédateur' : 'Bond', 'Mutation'],
      rows: RARITIES.map(r => {
        const t = s.tiers[r.id]
        return [r.name, `${r.cost}`, `${t.atk}`, `${t.hp}`, pct(t.armor), `${t.speed}`, `${t.vision}`,
          s.active.id === 'tail-strike' ? `×${t.abilityPower}` : s.active.id === 'pounce' ? `${t.abilityRange} cases, ×${t.abilityPower}` : `${t.abilityRange} cases, +${t.abilityPower}`, `${t.mutationRate} %/manche`]
      }),
    } },
    { h: 'Avantages débloqués' },
    { ul: RARITIES.map((r, i) => {
      const prev = i ? s.tiers[RARITIES[i - 1]!.id].perks : []
      const gained = s.tiers[r.id].perks.filter(p => !prev.includes(p))
      return `**${r.name}** : ${gained.length ? gained.map(p => `${PERKS[p].name} (${PERKS[p].description})`).join(' ; ') : '—'}`
    }) },
    { see: ['avantages', 'combat'] },
  ],
}))

const encyclopedia: WikiArticle[] = [
  ...speciesArticles,
  {
    id: 'terrains', group: 'encyclopedie', title: 'Terrains', icon: 'mountain',
    summary: 'Les biomes de l\'île et leurs effets.',
    blocks: [
      { table: { head: ['Biome', 'Mouvement', 'Défense', 'Vision', 'Effet'], rows: Object.values(BIOMES).map(b => [
        b.name, `${b.moveCost}`, b.defense ? signed(Math.round(b.defense * 100)) + ' %' : '—', b.vision ? signed(b.vision) : '—', b.description,
      ]) } },
      { p: 'Le terrain de la **cible** compte pour la défense. Une **carcasse** peut apparaître sur n\'importe quelle case.' },
      { see: ['brouillard', 'survie'] },
    ],
  },
  {
    id: 'evenements', group: 'encyclopedie', title: 'Événements', icon: 'storm',
    summary: `Un événement toutes les ${RULES.eventInterval} manches, annoncé à l'avance.`,
    blocks: [
      { p: `**Toutes les ${RULES.eventInterval} manches**, un événement frappe l'île. Il est annoncé dans le panneau de gauche plusieurs manches à l'avance.` },
      { table: { head: ['Événement', 'Durée', 'Effet'], rows: Object.values(EVENTS).map(e => [e.name, `${e.duration} manches`, e.description]) } },
    ],
  },
  {
    id: 'avantages', group: 'encyclopedie', title: 'Avantages', icon: 'sparkle',
    summary: 'Tous les effets passifs débloqués par rareté.',
    blocks: [
      { table: { head: ['Avantage', 'Effet', 'Espèce (rareté)'], rows: Object.entries(PERKS).map(([id, p]) => {
        const owners = SPECIES.flatMap(s => {
          const first = RARITIES.find(r => s.tiers[r.id].perks.includes(id as never))
          return first ? [`${s.name} (${first.name.toLowerCase()})`] : []
        })
        return [p.name, p.description, owners.join(', ')]
      }) } },
    ],
  },
  {
    id: 'statuts', group: 'encyclopedie', title: 'Statuts', icon: 'stun',
    summary: 'Étourdi, saignement, fortifié.',
    blocks: [
      { table: { head: ['Statut', 'Effet', 'Source'], rows: [
        ['Étourdi', 'Un seul PA au tour suivant.', 'Coup de queue avec *Masse sismique*'],
        ['Saignement', '1 dégât par tour pendant 2 tours. Ne se cumule pas : un nouveau saignement renouvelle la durée.', 'Embuscade avec *Griffes lacérantes*, Bond prédateur. Bloqué par *Cuir épais*, sauf *Blessures profondes*. Repéré partout par *Odeur du sang*.'],
        ['Fortifié', `+${pct(RULES.fortifiedArmor)} de réduction des dégâts jusqu'à ton prochain tour.`, 'Se reposer avec *Carapace*'],
      ] } },
    ],
  },
  {
    id: 'glossaire', group: 'encyclopedie', title: 'Glossaire', icon: 'info',
    summary: 'Les termes du jeu en une ligne.',
    blocks: [
      { table: { head: ['Terme', 'Définition'], rows: [
        ['Manche', 'Le tour des deux joueurs.'],
        ['PA', `Point d'action. Chaque dinosaure en a ${RULES.actionPoints} par tour.`],
        ['Énergie', 'Ressource pour déployer des cartes.'],
        ['Domination', 'Points gagnés grâce aux zones stratégiques.'],
        ['Riposte', 'Contre-attaque automatique d\'une cible qui survit.'],
        ['Recharge', 'Nombre de tours avant de réutiliser une capacité.'],
        ['Carcasse', 'Reste d\'un dinosaure mort : nourriture pour les carnivores.'],
        ['Mutation', 'Amélioration permanente quand la jauge atteint 100 %.'],
        ['Graine', 'Code qui génère l\'île. Même graine = même île.'],
        ['Camouflage', 'Invisible tant qu\'aucun ennemi n\'est assez proche.'],
      ] } },
    ],
  },
]

// ------------------------------------------------------------------ collection
const collection: WikiArticle[] = [
  {
    id: 'raretes', group: 'collection', title: 'Raretés', icon: 'crown',
    summary: 'Coûts, probabilités et valeur de recyclage.',
    blocks: [
      { table: { head: ['Rareté', 'Coût', 'Chance en booster', 'Recyclage'], rows: RARITIES.map(r => [r.name, `${r.cost} énergie`, `${r.chance} %`, `${r.recycleValue} Ambre`]) } },
      { p: 'Une carte plus rare est plus forte mais coûte plus cher : un deck de communes bien joué peut battre un deck de légendaires.' },
    ],
  },
  {
    id: 'progression', group: 'collection', title: 'Ambre, boosters et progression', icon: 'amber',
    summary: 'Gagner de l\'Ambre, ouvrir des boosters, monter de niveau.',
    blocks: [
      { ul: [
        `**Ambre** : la monnaie du jeu. Tu commences avec ${ECONOMY.startingAmber}. On en gagne en jouant, avec les missions et les succès.`,
        `**Boosters** : ${ECONOMY.boosterSize} cartes. **1 gratuit par jour**, ensuite ${ECONOMY.boosterPrice} Ambre.`,
        `**Recyclage** : au-delà de ${RULES.maxCopies} exemplaires, les doublons se recyclent en Ambre depuis la Collection.`,
        '**XP et niveaux** : gagnés à chaque partie, davantage en cas de victoire.',
        '**Missions quotidiennes** : 3 objectifs renouvelés chaque jour, à réclamer une fois remplis.',
        '**Cote** : évolue selon tes résultats contre l\'IA. Le classement est local pour l\'instant.',
        '**Sauvegarde** : automatique. Paramètres permet d\'exporter ta progression, la Collection de l\'importer.',
      ] },
    ],
  },
  {
    id: 'succes', group: 'collection', title: 'Succès', icon: 'trophy',
    summary: `${ACHIEVEMENTS.length} défis permanents.`,
    blocks: [
      { table: { head: ['Succès', 'Condition', 'Récompense'], rows: ACHIEVEMENTS.map(a => [a.name, a.description, a.amber ? `${a.amber} Ambre` : '—']) } },
    ],
  },
]

export const WIKI: WikiArticle[] = [...guide, ...encyclopedia, ...collection]
export const WIKI_BY_ID: Record<string, WikiArticle> = Object.fromEntries(WIKI.map(a => [a.id, a]))

/** Texte brut d'un article, pour la recherche. */
export function articleText(a: WikiArticle): string {
  const parts: string[] = [a.title, a.summary]
  for (const b of a.blocks) {
    if ('p' in b) parts.push(b.p)
    else if ('h' in b) parts.push(b.h)
    else if ('ul' in b) parts.push(...b.ul)
    else if ('ol' in b) parts.push(...b.ol)
    else if ('tip' in b) parts.push(b.tip)
    else if ('formula' in b) parts.push(b.formula)
    else if ('table' in b) parts.push(...b.table.head, ...b.table.rows.flat())
  }
  return parts.join(' ').replace(/[*]/g, '')
}

export const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
