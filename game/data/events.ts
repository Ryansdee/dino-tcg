/** Environmental events — every EVENT_INTERVAL rounds, announced one cycle in advance. */
export type EventId = 'rain' | 'drought' | 'fog' | 'storm' | 'migration' | 'bloom' | 'eruption' | 'night'

export interface EventModifiers {
  thirstLoss?: number          // multiplier on thirst loss
  hungerLoss?: number
  visionDelta?: number
  speedDelta?: number
  riverCost?: number           // override river move cost
  volcanicDamage?: number      // override volcanic damage
  foodYield?: number           // multiplier on eating
  herbivoreSpeed?: number
  carnivoreAtk?: number
  nightCamouflage?: boolean    // carnivores hidden on plains beyond 2 hexes
  noHighGround?: boolean
  mountainDamage?: number
}

export interface EventDef {
  id: EventId
  name: string
  short: string
  description: string
  /** number of rounds the modifiers last */
  duration: number
  modifiers: EventModifiers
  /** one-shot board change applied when the event starts */
  terrain?: 'spawn-carcasses' | 'spawn-food' | 'spread-lava'
}

export const EVENTS: Record<EventId, EventDef> = {
  rain: { id: 'rain', name: 'Pluie tropicale', short: 'Pas de soif, rivières en crue', description: 'Aucune perte d\'hydratation. Les rivières coûtent 3 mouvements. Les zones volcaniques ne brûlent qu\'à 1 dégât.', duration: 2, modifiers: { thirstLoss: 0, riverCost: 3, volcanicDamage: 1 } },
  drought: { id: 'drought', name: 'Sécheresse', short: 'Soif doublée, fougères maigres', description: 'Perte d\'hydratation doublée. Se nourrir dans les fougères rapporte moitié moins.', duration: 2, modifiers: { thirstLoss: 2, foodYield: 0.5 } },
  fog: { id: 'fog', name: 'Brouillard', short: 'Vision -1', description: 'La vision de chaque dinosaure est réduite d\'une case. Idéal pour les approches furtives.', duration: 2, modifiers: { visionDelta: -1 } },
  storm: { id: 'storm', name: 'Tempête', short: 'Mouvement -1, foudre en montagne', description: 'Mouvement réduit de 1. Les dinosaures en montagne subissent 1 dégât et perdent l\'avantage de hauteur.', duration: 2, modifiers: { speedDelta: -1, noHighGround: true, mountainDamage: 1 } },
  migration: { id: 'migration', name: 'Migration', short: 'Carcasses, herbivores +1 mouvement', description: 'Un troupeau traverse l\'île : deux carcasses apparaissent et les herbivores gagnent +1 mouvement.', duration: 2, modifiers: { herbivoreSpeed: 1 }, terrain: 'spawn-carcasses' },
  bloom: { id: 'bloom', name: 'Floraison', short: 'Nouvelles fougères', description: 'Deux plaines deviennent des prairies de fougères de façon permanente. La faim diminue moitié moins vite.', duration: 2, modifiers: { hungerLoss: 0.5 }, terrain: 'spawn-food' },
  eruption: { id: 'eruption', name: 'Éruption volcanique', short: 'La lave s\'étend', description: 'La lave gagne deux cases et brûle à 3 dégâts pendant l\'éruption.', duration: 2, modifiers: { volcanicDamage: 3 }, terrain: 'spread-lava' },
  night: { id: 'night', name: 'Nuit', short: 'Vision -1, carnivores furtifs', description: 'Vision -1. Les carnivores sont camouflés en plaine et gagnent +1 attaque.', duration: 2, modifiers: { visionDelta: -1, nightCamouflage: true, carnivoreAtk: 1 } },
}

export const EVENT_IDS = Object.keys(EVENTS) as EventId[]
