/** Derived values: effective stats, terrain costs, modifiers. Read-only helpers shared by engine, UI and AI. */
import { type Axial, hexKey, hexDistance, neighbors } from '../core/hex'
import { BIOMES } from '../data/biomes'
import { EVENTS, type EventModifiers } from '../data/events'
import { getCard, type PerkId, type CardDef } from '../data/species'
import type { GameState, Unit, PlayerId, Cell } from '../engine/types'
import { RULES } from './constants'

export const cardOf = (u: Unit): CardDef => getCard(u.cardId)
export const hasPerk = (u: Unit, p: PerkId) => cardOf(u).stats.perks.includes(p)
export const isCarnivore = (u: Unit) => cardOf(u).species.diet === 'carnivore'
export const hasStatus = (u: Unit, s: string) => u.statuses.some(x => x.id === s)
export const cellAt = (s: GameState, h: Axial): Cell | undefined => s.cells[hexKey(h)]
export const unitAt = (s: GameState, h: Axial): Unit | undefined => Object.values(s.units).find(u => u.pos.q === h.q && u.pos.r === h.r)
export const unitsOf = (s: GameState, p: PlayerId) => Object.values(s.units).filter(u => u.owner === p)
export const opponent = (p: PlayerId): PlayerId => (p === 0 ? 1 : 0)

export function modifiers(s: GameState): EventModifiers {
  return s.event.active && s.round <= s.event.activeUntil ? EVENTS[s.event.active].modifiers : {}
}

export function effectiveAtk(s: GameState, u: Unit): number {
  const m = modifiers(s)
  let atk = u.atk
  if (u.hunger < RULES.lowThreshold) atk -= u.hunger <= 0 ? 2 : 1
  if (m.carnivoreAtk && isCarnivore(u)) atk += m.carnivoreAtk
  return Math.max(1, atk)
}

export function effectiveSpeed(s: GameState, u: Unit): number {
  const m = modifiers(s)
  let sp = cardOf(u).stats.speed
  if (hasPerk(u, 'agile-predator')) sp += 1
  if (u.thirst < RULES.lowThreshold) sp -= 1
  if (u.stamina < RULES.lowThreshold) sp -= 1
  if (m.speedDelta) sp += m.speedDelta
  if (m.herbivoreSpeed && !isCarnivore(u)) sp += m.herbivoreSpeed
  if (u.stamina <= 0) return 0
  return Math.max(1, sp)
}

export function effectiveVision(s: GameState, u: Unit): number {
  const m = modifiers(s)
  let v = cardOf(u).stats.vision
  if (hasPerk(u, 'tracker')) v += 1
  const c = cellAt(s, u.pos)
  if (c) v += BIOMES[c.biome].vision
  if (m.visionDelta) v += m.visionDelta
  return Math.max(1, v)
}

/** Total damage reduction of a unit (armour, terrain, statuses, auras), capped. */
export function effectiveArmor(s: GameState, u: Unit): number {
  let a = cardOf(u).stats.armor
  const c = cellAt(s, u.pos)
  if (c) a += BIOMES[c.biome].defense
  if (hasStatus(u, 'fortified')) a += RULES.fortifiedArmor
  for (const n of neighbors(u.pos)) {
    const ally = unitAt(s, n)
    if (ally && ally.owner === u.owner && ally.id !== u.id && hasPerk(ally, 'living-fortress')) { a += RULES.fortressAura; break }
  }
  return Math.min(RULES.maxArmor, Math.max(-0.2, a))
}

/** Cost to enter a hex for a given unit (Infinity when blocked). */
export function moveCost(s: GameState, u: Unit, h: Axial, occupancy: (h: Axial) => Unit | undefined = x => unitAt(s, x)): number {
  const c = cellAt(s, h)
  if (!c) return Infinity
  if (c.biome === 'nest' && c.nestOf !== u.owner) return Infinity
  const other = occupancy(h)
  if (other && other.owner !== u.owner) return Infinity
  const m = modifiers(s)
  let cost = BIOMES[c.biome].moveCost
  if (c.biome === 'river' && m.riverCost) cost = m.riverCost
  if (c.biome === 'mountain' && hasPerk(u, 'climber')) cost = 1
  return cost
}

export function canAct(s: GameState, u: Unit): boolean {
  return u.owner === s.current && u.ap > 0 && s.phase === 'playing'
}

export function deployCells(s: GameState, p: PlayerId): Axial[] {
  const nest = s.players[p].nest
  return [nest, ...neighbors(nest)].filter(h => {
    const c = cellAt(s, h)
    return c && c.biome !== 'volcanic' && c.biome !== 'river' && !unitAt(s, h)
  })
}

export function isAdjacent(a: Axial, b: Axial) { return hexDistance(a, b) === 1 }

export function canDrinkAt(s: GameState, h: Axial) {
  return [h, ...neighbors(h)].some(x => cellAt(s, x)?.biome === 'river')
}

export function carcassNear(s: GameState, h: Axial): Cell | undefined {
  return [h, ...neighbors(h)].map(x => cellAt(s, x)).find(c => c?.carcass && c.carcass.charges > 0)
}

export function canEatAt(s: GameState, u: Unit) {
  return isCarnivore(u) ? !!carcassNear(s, u.pos) : cellAt(s, u.pos)?.biome === 'food'
}

export function unitValue(u: Unit) {
  const card = cardOf(u)
  return card.cost * 2 + u.hp + u.atk
}
