/**
 * Niveau de développement (skill game-dev, references/dev-level.md).
 * Une scène minimale par système, chargée directement dans la vraie interface de partie
 * via /dev?scene=<id>. Chaque scène ne met en place que l'état nécessaire au système testé.
 * Ajouter un système = ajouter une entrée dans SCENES.
 */
import { createGame } from '../engine/engine'
import { getCard, cardId } from '../data/species'
import { AI_DECKS, STARTER_DECK } from '../data/decks'
import { NESTS } from '../board/generator'
import { hexKey } from '../core/hex'
import { RULES } from '../rules/constants'
import type { BiomeId } from '../data/biomes'
import type { Difficulty, GameState, PlayerId, Unit } from '../engine/types'

export interface DevScene {
  id: string
  system: string
  title: string
  /** ce qu'il faut faire et observer pour valider le système */
  checks: string[]
  /** état de départ ; `params` vient de l'URL (ex. seed) */
  build: (params: Record<string, string>) => GameState
  difficulty?: Difficulty
}

interface BaseOpts { seed?: string; fog?: boolean; flat?: boolean; hand?: string[]; energy?: number; difficulty?: Difficulty }

function base(o: BaseOpts = {}): GameState {
  const s = createGame({
    seed: o.seed ?? 'DEV001', mode: 'training', fog: o.fog ?? false,
    players: [
      { name: 'Testeur', controller: 'human', deck: STARTER_DECK },
      { name: 'IA de test', controller: 'ai', difficulty: o.difficulty ?? 'normal', deck: AI_DECKS[o.difficulty ?? 'normal'] },
    ],
  })
  if (o.flat !== false) {
    for (const c of Object.values(s.cells)) {
      if (c.biome !== 'nest') { c.biome = 'plain'; c.owner = undefined; c.carcass = null }
    }
    for (const k of ['0,0', '3,0', '-3,0']) { s.cells[k]!.biome = 'strategic'; s.cells[k]!.owner = null }
  }
  if (o.hand) s.players[0].hand = o.hand.map((id, i) => ({ uid: `dev${i}`, cardId: id }))
  if (o.energy !== undefined) { s.players[0].energy = o.energy; s.players[0].maxEnergy = o.energy }
  s.log.push({ round: 1, player: null, text: 'Scène de développement chargée.', kind: 'info' })
  return s
}

function biome(s: GameState, q: number, r: number, b: BiomeId) { s.cells[hexKey({ q, r })]!.biome = b }

function spawn(s: GameState, owner: PlayerId, id: string, q: number, r: number, extra: Partial<Unit> = {}): Unit {
  const c = getCard(id)
  const u: Unit = {
    id: `u${s.nextId++}`, owner, cardId: id, pos: { q, r }, hp: c.stats.hp, maxHp: c.stats.hp, atk: c.stats.atk,
    hunger: 100, thirst: 100, stamina: 100, ap: RULES.actionPoints, cooldown: 0, deployedRound: 0,
    hasAttacked: false, counterUsed: false, statuses: [], mutation: 0, mutated: false, ...extra,
  }
  s.units[u.id] = u
  return u
}

const A = (r: Parameters<typeof cardId>[1] = 'common') => cardId('ankylosaurus', r)
const H = (r: Parameters<typeof cardId>[1] = 'common') => cardId('herrerasaurus', r)
const O = (r: Parameters<typeof cardId>[1] = 'common') => cardId('omniraptor', r)

export const SCENES: DevScene[] = [
  {
    id: 'board', system: 'Plateau et caméra', title: 'Génération de l\'île',
    checks: ['61 cases, île symétrique autour du centre', 'Molette / boutons : zoom ; glisser : déplacement ; bouton centre : recadrer', 'Changer la graine (?seed=XYZ) donne une autre île, la même graine redonne la même'],
    build: p => base({ seed: p.seed || 'DEV001', flat: false, fog: false }),
  },
  {
    id: 'deploy', system: 'Main et déploiement', title: 'Déployer des cartes',
    checks: ['Clic sur une carte : cases de déploiement en surbrillance autour du nid', 'Confirmer : énergie débitée, jeton posé avec animation', 'Glisser-déposer une carte sur le plateau fonctionne', `Limite de ${RULES.maxUnitsOnBoard} dinosaures : la dernière carte devient injouable`],
    build: () => {
      const s = base({ hand: [A(), H(), O(), A('uncommon'), H('rare'), O('epic')], energy: 10 })
      spawn(s, 0, A(), -1, 2); spawn(s, 0, H(), 0, 2); spawn(s, 0, A(), -3, 2)
      return s
    },
  },
  {
    id: 'movement', system: 'Déplacement et chemins', title: 'Se déplacer',
    checks: ['Sélectionner l\'Herrerasaurus : cases atteignables (vitesse 3)', 'La rivière coûte 2, la montagne 2 : la portée se réduit à travers', 'Survol : chemin animé avec son coût ; clic puis Entrée : déplacement animé, −1 PA, −5 % d\'endurance par point de mouvement', 'Impossible de traverser l\'ennemi'],
    build: () => {
      const s = base()
      for (const [q, r] of [[0, 1], [1, 1], [-1, 1]] as const) biome(s, q, r, 'river')
      biome(s, 1, 0, 'mountain'); biome(s, 2, 0, 'mountain')
      spawn(s, 0, H(), 0, 2)
      spawn(s, 1, A(), -1, 0)
      return s
    },
  },
  {
    id: 'combat', system: 'Combat', title: 'Attaque, encerclement, riposte',
    checks: ['Sélectionner l\'Ankylosaurus peu commun puis cliquer l\'ennemi adjacent', 'Aperçu : dégâts avec Encerclement +1 (allié adjacent à la cible) et Hauteur +1 (montagne)', 'Confirmer : dégâts flottants, barre de PV animée, riposte de 50 % de l\'attaque', 'Une seconde attaque du même dinosaure est refusée'],
    build: () => {
      const s = base()
      biome(s, 0, 1, 'mountain')
      spawn(s, 0, A('uncommon'), 0, 1)
      spawn(s, 0, H(), 2, 0)
      spawn(s, 1, A('uncommon'), 1, 0)
      return s
    },
  },
  {
    id: 'tail-strike', system: 'Capacités', title: 'Coup de queue (Ankylosaurus)',
    checks: ['Sélectionner l\'Ankylosaurus rare, bouton Coup de queue, cible adjacente', 'Dégâts = attaque × 1,5, pas de riposte', 'La cible est repoussée d\'une case… sur la lave', 'Recharge 3 tours affichée'],
    build: () => {
      const s = base()
      biome(s, 2, -1, 'volcanic')
      spawn(s, 0, A('rare'), 0, 1)
      spawn(s, 1, A(), 1, 0)
      return s
    },
  },
  {
    id: 'ambush', system: 'Capacités', title: 'Embuscade (Herrerasaurus)',
    checks: ['Herrerasaurus rare caché en forêt', 'Embuscade sur la cible à 3 cases : bond animé, +2 dégâts, pas de riposte', 'Griffes lacérantes : la cible saigne'],
    build: () => {
      const s = base()
      biome(s, 0, 1, 'forest'); biome(s, 1, 1, 'forest')
      spawn(s, 0, H('rare'), 0, 1)
      spawn(s, 1, A(), 0, -2)
      return s
    },
  },
  {
    id: 'pounce', system: 'Capacités', title: 'Bond prédateur et meute (Omniraptor)',
    checks: ['Omniraptor rare avec 2 Omniraptors alliés proches : aperçu « Meute + 10 à 20 % » selon la case d\'atterrissage', 'Bond prédateur sur l\'Ankylosaurus légendaire : bond animé, dégâts × 1,5 × meute', 'Blessures profondes : saignement malgré le Cuir épais'],
    build: () => {
      const s = base()
      spawn(s, 0, O('rare'), 0, 1)
      spawn(s, 0, O(), -1, 1); spawn(s, 0, O(), 1, 0)
      spawn(s, 1, A('legendary'), 0, -2)
      return s
    },
  },
  {
    id: 'survival', system: 'Survie', title: 'Faim, soif, endurance',
    checks: ['Ankylosaurus affamé sur des fougères : Se nourrir +45 % et +1 PV', 'Herrerasaurus assoiffé près de la rivière : Boire +50 %', 'Omniraptor près d\'une carcasse : Se nourrir +60 %', 'Herrerasaurus à 0 % de faim : −1 PV au prochain tour, −2 attaque affiché'],
    build: () => {
      const s = base()
      biome(s, -1, 2, 'food'); biome(s, 1, 1, 'river')
      spawn(s, 0, A(), -1, 2, { hunger: 20, hp: 6 })
      spawn(s, 0, H(), 1, 2, { thirst: 15, stamina: 20 })
      spawn(s, 0, O(), -2, 1, { hunger: 30 })
      s.cells['-3,1']!.carcass = { charges: 2, expires: 4 }
      spawn(s, 0, H('uncommon'), 2, 1, { hunger: 0 })
      return s
    },
  },
  {
    id: 'fog', system: 'Brouillard et camouflage', title: 'Brouillard de guerre',
    checks: ['Cases hors vision assombries', 'Herrerasaurus ennemi en forêt à 2 cases : invisible ; s\'approcher au contact le révèle', 'Ankylosaurus ennemi en plaine visible dès qu\'il est dans la vision', 'Un ennemi qui saigne est visible partout grâce à l\'Odeur du sang (Omniraptor épique)'],
    build: () => {
      const s = base({ fog: true })
      biome(s, -1, 0, 'forest'); biome(s, 0, 0, 'forest')
      spawn(s, 0, H(), -1, 2)
      spawn(s, 0, O('epic'), -3, 3)
      spawn(s, 1, H('uncommon'), -1, 0)
      spawn(s, 1, A(), 1, 1)
      spawn(s, 1, H(), 3, -3, { statuses: [{ id: 'bleeding', turns: 2 }] })
      return s
    },
  },
  {
    id: 'events', system: 'Événements', title: 'Éruption au prochain tour',
    checks: ['Panneau gauche : Éruption annoncée pour la manche 2', 'Finir le tour (E) : l\'IA joue puis la bannière d\'événement apparaît', 'La lave gagne des cases ; un dinosaure sur la lave prend 3 dégâts'],
    build: () => {
      const s = base()
      biome(s, 1, 1, 'volcanic'); biome(s, -1, -1, 'volcanic')
      s.event.next = 'eruption'; s.event.nextRound = 2
      spawn(s, 0, A(), 1, 1)
      return s
    },
  },
  {
    id: 'night', system: 'Événements', title: 'Nuit active (lisibilité)',
    checks: ['Le plateau est teinté de bleu mais reste lisible : nid, cases et dinosaures bien visibles', 'Vision −1 : moins de cases visibles qu\'en plein jour', 'Le carnivore en plaine est camouflé de nuit'],
    build: () => {
      const s = base({ seed: 'DEVNIGHT', flat: false, fog: true })
      s.event.active = 'night'; s.event.activeUntil = 99
      spawn(s, 0, A(), -1, 3); spawn(s, 0, H(), 0, 1); spawn(s, 0, O('rare'), 1, 1)
      spawn(s, 1, H(), 0, -1)
      return s
    },
  },
  {
    id: 'victory-nest', system: 'Conditions de victoire', title: 'Victoire : destruction du nid',
    checks: [`Le nid adverse n'a plus que 4 PV`, 'Attaquer le nid avec l\'Ankylosaurus épique adjacent', 'Écran de victoire « Nid détruit »'],
    build: () => {
      const s = base()
      s.players[1].nestHp = 4
      spawn(s, 0, A('epic'), NESTS[1].q, NESTS[1].r + 1)
      return s
    },
  },
  {
    id: 'victory-domination', system: 'Conditions de victoire', title: 'Victoire : domination',
    checks: [`Domination à ${RULES.dominationToWin - 1}, une zone déjà contrôlée`, 'Capturer la zone centrale puis finir le tour', 'Écran de victoire « Domination »'],
    build: () => {
      const s = base()
      s.players[0].domination = RULES.dominationToWin - 1
      s.cells['-3,0']!.owner = 0
      spawn(s, 0, H(), 0, 0)
      return s
    },
  },
  {
    id: 'victory-extinction', system: 'Conditions de victoire', title: 'Victoire : extinction',
    checks: ['L\'adversaire n\'a plus de cartes et un seul dinosaure blessé', 'L\'éliminer', 'Écran de victoire « Extinction »'],
    build: () => {
      const s = base()
      s.players[1].hand = []; s.players[1].deck = []
      spawn(s, 0, A('epic'), 0, 1)
      spawn(s, 1, H(), 1, 0, { hp: 1 })
      return s
    },
  },
  {
    id: 'ai', system: 'IA', title: 'Tour de l\'IA difficile',
    checks: ['Finir le tour : l\'IA difficile joue avec les mêmes règles', 'Elle déploie, attaque, utilise ses capacités, puis rend la main', 'Aucune action ne cible un dinosaure qu\'elle ne voit pas'],
    difficulty: 'hard',
    build: () => {
      const s = base({ difficulty: 'hard', fog: true, flat: false, seed: 'DEVAI1' })
      s.players[1].energy = 8
      spawn(s, 0, A(), -1, 1); spawn(s, 0, H(), 0, 1)
      spawn(s, 1, O('rare'), 0, -1); spawn(s, 1, O(), 1, -1); spawn(s, 1, A('uncommon'), -1, -1)
      return s
    },
  },
]

export const SCENE_BY_ID: Record<string, DevScene> = Object.fromEntries(SCENES.map(x => [x.id, x]))
