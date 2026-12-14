/**
 * ============================================================================
 *  GENESIS – Survival Board : configuration centrale des dinosaures
 * ============================================================================
 *  Toutes les caractéristiques jouables sont ici. Pour ajouter une espèce :
 *   1. Déposer ses 5 PNG dans public/cards/<prefix>-<common|uncommon|rare|epic|legend>.png
 *   2. Ajouter une entrée dans SPECIES ci-dessous (copier un bloc existant).
 *   3. Si elle a une nouvelle capacité active, l'implémenter dans game/rules/abilities.ts
 *      (les capacités existantes 'tail-strike' et 'ambush' sont réutilisables).
 *   4. (optionnel) dessiner sa silhouette de jeton dans render/silhouettes.ts (sinon silhouette générique)
 *  Rien d'autre à modifier : collection, boosters, decks, IA et plateau lisent ce fichier.
 *
 *  Lecture des cartes imprimées (analyse visuelle des PNG) :
 *   - pastille ronde en haut à gauche  -> ATTAQUE
 *   - bouclier en haut à droite        -> POINTS DE VIE
 *   - texte : pourcentages d'armure / queue / vitesse / escalade / mutation
 *  Ces valeurs imprimées sont conservées telles quelles dans `printed`, puis
 *  converties en règles de plateau (voir commentaires de chaque champ).
 * ============================================================================
 */
import type { RarityId } from './rarities'
import { RARITIES, RARITY } from './rarities'

export type Diet = 'herbivore' | 'carnivore'
export type AbilityId = 'tail-strike' | 'ambush' | 'pounce'
export type PerkId =
  | 'natural-armor' | 'thick-hide' | 'shell-guard' | 'stunning-tail' | 'living-fortress'
  | 'forest-predator' | 'tracker' | 'bleeding-ambush' | 'instinct' | 'climber' | 'apex'
  | 'pack-hunter' | 'agile-predator' | 'deep-wounds' | 'blood-scent' | 'alpha-predator'

export interface PrintedStats {
  attack: number
  health: number
  /** percentages printed in the card text */
  [k: string]: number
}

export interface TierStats {
  printed: PrintedStats
  /** Attaque (pastille imprimée) */
  atk: number
  /** Points de vie (bouclier imprimé) */
  hp: number
  /** Réduction des dégâts reçus 0..1 */
  armor: number
  /** Points de mouvement par action Déplacer */
  speed: number
  /** Portée de vision en cases */
  vision: number
  /** Endurance maximale (toutes les espèces : 100) */
  stamina: number
  /** Progression du compteur de mutation par manche survécue (en %) */
  mutationRate: number
  /** Multiplicateur (coup de queue) ou bonus fixe (embuscade) de la capacité active */
  abilityPower: number
  /** Portée de la capacité active (cases) */
  abilityRange: number
  perks: PerkId[]
}

export interface SpeciesDef {
  id: string
  name: string
  /** préfixe des fichiers PNG dans public/cards */
  imagePrefix: string
  diet: Diet
  role: string
  flavor: string
  /** clé de silhouette SVG pour les jetons */
  silhouette: 'ankylosaurus' | 'herrerasaurus' | 'omniraptor' | 'generic'
  active: { id: AbilityId; name: string; cooldown: number; description: string }
  passive: { id: PerkId; name: string; description: string }
  tiers: Record<RarityId, TierStats>
}

export const PERKS: Record<PerkId, { name: string; description: string }> = {
  'natural-armor': { name: 'Armure naturelle', description: 'Réduit les dégâts reçus selon l\'armure (20 % minimum).' },
  'thick-hide': { name: 'Cuir épais', description: 'Immunisé contre le saignement.' },
  'shell-guard': { name: 'Carapace', description: 'Se reposer donne Fortifié : +15 % de réduction jusqu\'au prochain tour.' },
  'stunning-tail': { name: 'Masse sismique', description: 'Le coup de queue étourdit : la cible perd 1 point d\'action au tour suivant.' },
  'living-fortress': { name: 'Forteresse vivante', description: 'Les alliés adjacents subissent 15 % de dégâts en moins. Le coup de queue frappe tous les ennemis adjacents (moitié des dégâts sur les cibles secondaires).' },
  'forest-predator': { name: 'Prédateur forestier', description: 'Camouflé en forêt (visible seulement au contact). +1 attaque depuis une forêt.' },
  'tracker': { name: 'Pisteur', description: '+1 portée de vision.' },
  'bleeding-ambush': { name: 'Griffes lacérantes', description: 'L\'embuscade inflige Saignement : 1 dégât par tour pendant 2 tours.' },
  'instinct': { name: 'Instinct', description: 'Peut attaquer et utiliser sa capacité dès le tour de son déploiement.' },
  'climber': { name: 'Grimpeur', description: 'Les montagnes ne coûtent qu\'1 mouvement et le camouflent aussi.' },
  'apex': { name: 'Apex de la jungle', description: 'Si l\'embuscade élimine sa cible : recharge réinitialisée et +1 point d\'action.' },
  'pack-hunter': { name: 'Instinct de meute', description: 'Augmente les dégâts de 10 % par Omniraptor allié situé dans un rayon de 2 cases, jusqu’à 30 %.' },
  'agile-predator': { name: 'Prédateur agile', description: 'Bénéficie d’un déplacement accru.' },
  'deep-wounds': { name: 'Blessures profondes', description: 'Le bond prédateur inflige un saignement.' },
  'blood-scent': { name: 'Odeur du sang', description: 'Repère les ennemis affectés par un saignement.' },
  'alpha-predator': { name: 'Prédateur alpha', description: 'Renforce l’instinct de meute.' },
}

export const SPECIES: readonly SpeciesDef[] = [
  {
    id: 'ankylosaurus',
    name: 'Ankylosaurus',
    imagePrefix: 'anky',
    diet: 'herbivore',
    role: 'Tank / Défenseur',
    flavor: 'Built like a fortress, armed with a hammer.',
    silhouette: 'ankylosaurus',
    passive: { id: 'natural-armor', name: 'Armure naturelle', description: 'Réduit les dégâts reçus de 20 % (davantage selon la rareté).' },
    active: { id: 'tail-strike', name: 'Coup de queue', cooldown: 3, description: 'Frappe un ennemi adjacent (attaque × puissance de queue) et le repousse d\'une case si elle est libre. Pas de riposte.' },
    // armure imprimée 30/40/55/70/85 % -> réduction plateau 20/23/27/32/36 % (20 + (imprimé - 30) × 0,3)
    // queue imprimée 20/35/50/75/100 % -> multiplicateur 1,2 / 1,35 / 1,5 / 1,75 / 2
    tiers: {
      common: { printed: { attack: 2, health: 8, armor: 30, tail: 20, mutation: 5 }, atk: 2, hp: 8, armor: 0.20, speed: 2, vision: 2, stamina: 100, mutationRate: 5, abilityPower: 1.2, abilityRange: 1, perks: ['natural-armor'] },
      uncommon: { printed: { attack: 4, health: 10, armor: 40, tail: 35, mutation: 10 }, atk: 4, hp: 10, armor: 0.23, speed: 2, vision: 2, stamina: 100, mutationRate: 10, abilityPower: 1.35, abilityRange: 1, perks: ['natural-armor', 'thick-hide'] },
      rare: { printed: { attack: 4, health: 10, armor: 55, tail: 50, mutation: 20 }, atk: 4, hp: 10, armor: 0.27, speed: 2, vision: 2, stamina: 100, mutationRate: 20, abilityPower: 1.5, abilityRange: 1, perks: ['natural-armor', 'thick-hide', 'shell-guard'] },
      epic: { printed: { attack: 9, health: 16, armor: 70, tail: 75, mutation: 35 }, atk: 9, hp: 16, armor: 0.32, speed: 2, vision: 2, stamina: 100, mutationRate: 35, abilityPower: 1.75, abilityRange: 1, perks: ['natural-armor', 'thick-hide', 'shell-guard', 'stunning-tail'] },
      legendary: { printed: { attack: 9, health: 16, armor: 85, tail: 100, mutation: 50 }, atk: 9, hp: 16, armor: 0.36, speed: 2, vision: 2, stamina: 100, mutationRate: 50, abilityPower: 2, abilityRange: 1, perks: ['natural-armor', 'thick-hide', 'shell-guard', 'stunning-tail', 'living-fortress'] },
    },
  },
  {
  id: 'omniraptor',
  name: 'Omniraptor',
  imagePrefix: 'omni',
  diet: 'carnivore',
  role: 'Chasseur / Prédateur de meute',
  flavor: 'Alone it hunts. Together they dominate.',
  silhouette: 'omniraptor',

  passive: {
    id: 'pack-hunter',
    name: 'Instinct de meute',
    description: 'Augmente les dégâts de 10 % par Omniraptor allié situé dans un rayon de 2 cases, jusqu’à 30 %.'
  },

  active: {
    id: 'pounce',
    name: 'Bond prédateur',
    cooldown: 3,
    description: 'Bondit sur une cible à portée, inflige des dégâts multipliés par la puissance du bond et provoque un saignement pendant 2 tours. Termine son déplacement sur une case libre adjacente à la cible.'
  },

  // Vitesse imprimée : 40/55/70/85/100 %
  // Déplacement plateau : 3/3/4/4/5 cases
  // Bond imprimé : 20/35/50/75/100 %
  // Multiplicateur : 1,2/1,35/1,5/1,75/2
  // Mutation : 5/10/20/35/50 %
  // Saignement : 1 dégât supplémentaire par tour pendant 2 tours
  // Les saignements identiques renouvellent la durée sans se cumuler.

  tiers: {
    common: {
      printed: {
        attack: 3,
        health: 5,
        speed: 40,
        pounce: 20,
        mutation: 5
      },
      atk: 3,
      hp: 5,
      armor: 0.02,
      speed: 3,
      vision: 3,
      stamina: 100,
      mutationRate: 5,
      abilityPower: 1.2,
      abilityRange: 2,
      perks: [
        'pack-hunter'
      ]
    },

    uncommon: {
      printed: {
        attack: 4,
        health: 7,
        speed: 55,
        pounce: 35,
        mutation: 10
      },
      atk: 4,
      hp: 7,
      armor: 0.03,
      speed: 3,
      vision: 3,
      stamina: 100,
      mutationRate: 10,
      abilityPower: 1.35,
      abilityRange: 2,
      perks: [
        'pack-hunter',
        'agile-predator'
      ]
    },

    rare: {
      printed: {
        attack: 6,
        health: 9,
        speed: 70,
        pounce: 50,
        mutation: 20
      },
      atk: 6,
      hp: 9,
      armor: 0.05,
      speed: 4,
      vision: 4,
      stamina: 100,
      mutationRate: 20,
      abilityPower: 1.5,
      abilityRange: 2,
      perks: [
        'pack-hunter',
        'agile-predator',
        'deep-wounds'
      ]
    },

    epic: {
      printed: {
        attack: 8,
        health: 11,
        speed: 85,
        pounce: 75,
        mutation: 35
      },
      atk: 8,
      hp: 11,
      armor: 0.07,
      speed: 4,
      vision: 4,
      stamina: 100,
      mutationRate: 35,
      abilityPower: 1.75,
      abilityRange: 3,
      perks: [
        'pack-hunter',
        'agile-predator',
        'deep-wounds',
        'blood-scent'
      ]
    },

    legendary: {
      printed: {
        attack: 10,
        health: 13,
        speed: 100,
        pounce: 100,
        mutation: 50
      },
      atk: 10,
      hp: 13,
      armor: 0.10,
      speed: 5,
      vision: 5,
      stamina: 100,
      mutationRate: 50,
      abilityPower: 2,
      abilityRange: 3,
      perks: [
        'pack-hunter',
        'agile-predator',
        'deep-wounds',
        'blood-scent',
        'alpha-predator'
      ]
    }
  },
},
  {
    id: 'herrerasaurus',
    name: 'Herrerasaurus',
    imagePrefix: 'herrerra',
    diet: 'carnivore',
    role: 'Assassin / Éclaireur',
    flavor: 'High on the trees you can\'t see me.',
    silhouette: 'herrerasaurus',
    passive: { id: 'forest-predator', name: 'Prédateur forestier', description: 'Camouflé en forêt et +1 attaque depuis une forêt.' },
    active: { id: 'ambush', name: 'Embuscade', cooldown: 3, description: 'Bondit à côté d\'une cible proche et frappe avec un bonus de dégâts. Pas de riposte.' },
    // vitesse imprimée 15/25/35/60/75 % -> 3/3/4/4/5 mouvements
    // escalade imprimée 40/50/60/85/100 % -> portée de bond 2/2/3/3/3, Grimpeur à partir de 85 %
    tiers: {
      common: { printed: { attack: 1, health: 2, speed: 15, climbing: 40, mutation: 5 }, atk: 1, hp: 2, armor: 0, speed: 3, vision: 3, stamina: 100, mutationRate: 5, abilityPower: 2, abilityRange: 2, perks: ['forest-predator'] },
      uncommon: { printed: { attack: 4, health: 4, speed: 25, climbing: 50, mutation: 10 }, atk: 4, hp: 4, armor: 0, speed: 3, vision: 3, stamina: 100, mutationRate: 10, abilityPower: 2, abilityRange: 2, perks: ['forest-predator', 'tracker'] },
      rare: { printed: { attack: 4, health: 4, speed: 35, climbing: 60, mutation: 15 }, atk: 4, hp: 4, armor: 0, speed: 4, vision: 3, stamina: 100, mutationRate: 15, abilityPower: 2, abilityRange: 3, perks: ['forest-predator', 'tracker', 'bleeding-ambush'] },
      epic: { printed: { attack: 4, health: 4, speed: 60, climbing: 85, mutation: 35 }, atk: 4, hp: 4, armor: 0, speed: 4, vision: 3, stamina: 100, mutationRate: 35, abilityPower: 3, abilityRange: 3, perks: ['forest-predator', 'tracker', 'bleeding-ambush', 'instinct', 'climber'] },
      legendary: { printed: { attack: 4, health: 4, speed: 75, climbing: 100, mutation: 50 }, atk: 4, hp: 4, armor: 0, speed: 5, vision: 3, stamina: 100, mutationRate: 50, abilityPower: 3, abilityRange: 3, perks: ['forest-predator', 'tracker', 'bleeding-ambush', 'instinct', 'climber', 'apex'] },
    },
  },
]

export const SPECIES_BY_ID: Record<string, SpeciesDef> = Object.fromEntries(SPECIES.map(s => [s.id, s]))

export interface CardDef {
  /** identifiant stable : `${speciesId}-${rarity}` */
  id: string
  species: SpeciesDef
  rarity: RarityId
  cost: number
  image: string
  stats: TierStats
}

export const cardId = (speciesId: string, rarity: RarityId) => `${speciesId}-${rarity}`

export const CARDS: readonly CardDef[] = SPECIES.flatMap(species => RARITIES.map(r => ({
  id: cardId(species.id, r.id),
  species,
  rarity: r.id,
  cost: r.cost,
  image: `/cards/${species.imagePrefix}-${r.fileSlug}.png`,
  stats: species.tiers[r.id],
})))

export const CARD_BY_ID: Record<string, CardDef> = Object.fromEntries(CARDS.map(c => [c.id, c]))

export function getCard(id: string): CardDef {
  const c = CARD_BY_ID[id]
  if (!c) throw new Error(`Carte inconnue : ${id}`)
  return c
}

export const rarityOf = (id: string) => RARITY[getCard(id).rarity]

/**
 * Feuille de route : espèces prévues dans la collection d'origine (catalogue de 23 espèces),
 * avec leurs liens Canva conservés. Elles deviendront jouables dès que leurs PNG
 * et leur entrée SPECIES seront ajoutés.
 */
const canvaLinks = ['gthvbi7qdpconyt', 'lvyjnldavz9brcc', 'x6swi3peqn31sg2', 'awvhaxnfk5xmx9z', 'ipw9tbnoqwssqzo', '19te4sgs1p2fbgu', '18aoqlf0tbuqpzo', 'ul3bjwefuyio1ux', 'ucmgg7mdysudan0', '3ihnbcvdtjigbgt', 's2st294wtnwclwn', 'x73l153l54v6mjl']
const legacySpecies = ['Carnotaurus', 'Omniraptor', 'Deinosuchus', 'Stegosaurus', 'Ceratosaurus', 'Troodon', 'Dilophosaurus', 'Herrerasaurus', 'Pteranodon', 'Dryosaurus', 'Tenontosaurus', 'Hypsilophodon', 'Pachycephalosaurus', 'Maiasaura', 'Diabloceratops', 'Triceratops', 'Beipiaosaurus', 'Gallimimus', 'Kentrosaurus', 'Austroraptor', 'Allosaurus', 'Tyrannosaurus', 'Ankylosaurus']
export const ROADMAP_SPECIES = legacySpecies
  .map((name, i) => ({ name, canva: canvaLinks[i] ? `https://canva.link/${canvaLinks[i]}` : null }))
  .filter(s => !SPECIES.some(p => p.name === s.name))

/** Identifiants de l'ancien catalogue (v1) -> nouvelles cartes, pour migrer les sauvegardes. */
export function legacyIdToCardId(legacyId: string): string | null {
  const n = parseInt(legacyId, 10)
  if (!Number.isFinite(n) || n < 1) return null
  const speciesIndex = Math.floor((n - 1) / 5), rarityIndex = (n - 1) % 5
  const name = legacySpecies[speciesIndex]
  const sp = SPECIES.find(s => s.name === name)
  const r = RARITIES[rarityIndex]
  return sp && r ? cardId(sp.id, r.id) : null
}
