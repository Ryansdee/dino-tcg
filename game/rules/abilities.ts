/** Active abilities: targeting rules and damage previews. Resolution lives in engine.ts. */
import { type Axial, hexDistance, neighbors, hexAdd, hexSub, hexKey } from '../core/hex'
import type { GameState, Unit } from '../engine/types'
import { RULES } from './constants'
import { strikeUnit, type StrikeBreakdown } from './combat'
import { cardOf, cellAt, unitAt, hasStatus } from './queries'
import { canSeeUnit, visibleCells } from './fog'

export function deployedThisTurn(s: GameState, u: Unit) {
  return u.deployedRound === s.round && u.owner === s.current
}

export function canUseAbility(s: GameState, u: Unit): string | null {
  if (u.ap < 1) return 'Plus de points d\'action'
  if (u.cooldown > 0) return `Recharge : ${u.cooldown} tour(s)`
  if (u.stamina < RULES.staminaPerAbility) return 'Endurance insuffisante'
  if (deployedThisTurn(s, u) && !cardOf(u).stats.perks.includes('instinct')) return 'Vient d\'être déployé'
  return null
}

/** Free landing hexes for an ambush on `target`. */
export function ambushLandings(s: GameState, u: Unit, target: Unit): Axial[] {
  const range = cardOf(u).stats.abilityRange
  return neighbors(target.pos).filter(h => {
    const c = cellAt(s, h)
    if (!c) return false
    if (c.biome === 'nest' && c.nestOf !== u.owner) return false
    const occ = unitAt(s, h)
    if (occ && occ.id !== u.id) return false
    return hexDistance(u.pos, h) <= range
  })
}

export function bestAmbushLanding(s: GameState, u: Unit, target: Unit): { landing: Axial; strike: StrikeBreakdown } | null {
  let best: { landing: Axial; strike: StrikeBreakdown } | null = null
  for (const h of ambushLandings(s, u, target)) {
    const strike = ambushStrike(s, u, target, h)
    const score = strike.damage * 10 - hexDistance(u.pos, h)
    const bestScore = best ? best.strike.damage * 10 - hexDistance(u.pos, best.landing) : -Infinity
    if (score > bestScore) best = { landing: h, strike }
  }
  return best
}

/** Leaping abilities (ambush, pounce) land next to the target before striking. */
export const isLeapAbility = (id: string) => id === 'ambush' || id === 'pounce'

export function ambushStrike(s: GameState, u: Unit, target: Unit, landing: Axial): StrikeBreakdown {
  // simulate the attacker standing on the landing hex for flank/terrain/pack computation
  const moved = { ...u, pos: landing }
  const tmp: GameState = { ...s, units: { ...s.units, [u.id]: moved } }
  const card = cardOf(u)
  // Embuscade : bonus fixe de dégâts. Bond prédateur : multiplicateur.
  return card.species.active.id === 'pounce'
    ? strikeUnit(tmp, moved, target, { from: landing, multiplier: card.stats.abilityPower, isAbility: true })
    : strikeUnit(tmp, moved, target, { from: landing, abilityBonus: card.stats.abilityPower, isAbility: true })
}

export function tailStrike(s: GameState, u: Unit, target: Unit): StrikeBreakdown {
  return strikeUnit(s, u, target, { multiplier: cardOf(u).stats.abilityPower, isAbility: true })
}

export function pushDestination(s: GameState, from: Axial, target: Unit): Axial | null {
  const dir = hexSub(target.pos, from)
  const dest = hexAdd(target.pos, dir)
  const c = s.cells[hexKey(dest)]
  if (!c || unitAt(s, dest)) return null
  if (c.biome === 'nest' && c.nestOf !== target.owner) return null
  return dest
}

/** Enemy units that are legal ability targets for `u`, as seen by its owner. */
export function abilityTargets(s: GameState, u: Unit): Unit[] {
  const ability = cardOf(u).species.active.id
  const cells = visibleCells(s, u.owner)
  const enemies = Object.values(s.units).filter(t => t.owner !== u.owner && canSeeUnit(s, u.owner, t, cells))
  if (ability === 'tail-strike') return enemies.filter(t => hexDistance(t.pos, u.pos) === 1)
  if (isLeapAbility(ability)) return enemies.filter(t => hexDistance(t.pos, u.pos) <= cardOf(u).stats.abilityRange + 1 && ambushLandings(s, u, t).length > 0)
  return []
}

export function isStunned(u: Unit) { return hasStatus(u, 'stunned') }
