/**
 * Deterministic combat. No dice: the preview shown to the player is exactly what will happen.
 * damage = max(1, round((ATK + terrain + flank + ability) × multiplier × (1 − armour)))
 */
import { type Axial, hexDistance, neighbors, hexEq } from '../core/hex'
import type { GameState, Unit, PlayerId } from '../engine/types'
import { RULES } from './constants'
import { cardOf, cellAt, effectiveArmor, effectiveAtk, hasPerk, hasStatus, modifiers, unitAt } from './queries'

export interface StrikeBreakdown {
  base: number
  terrain: number
  flank: number
  ability: number
  multiplier: number
  armor: number
  damage: number
  counter: number
  lethal: boolean
  counterLethal: boolean
  notes: string[]
}

export interface StrikeOptions { from?: Axial; abilityBonus?: number; multiplier?: number; isAbility?: boolean }

function flankBonus(s: GameState, attacker: Unit, targetPos: Axial, from: Axial): number {
  let n = 0
  for (const h of neighbors(targetPos)) {
    if (hexEq(h, from)) continue
    const ally = unitAt(s, h)
    if (ally && ally.owner === attacker.owner && ally.id !== attacker.id) n++
  }
  return Math.min(RULES.maxFlankBonus, n * RULES.flankBonusPerAlly)
}

/** Instinct de meute : +10 % de dégâts par Omniraptor allié à 2 cases ou moins (max 30 %). Prédateur alpha : +15 % (max 45 %). */
export function packFactor(s: GameState, attacker: Unit, from: Axial): number {
  if (!hasPerk(attacker, 'pack-hunter')) return 1
  const alpha = hasPerk(attacker, 'alpha-predator')
  const n = Object.values(s.units).filter(u => u.owner === attacker.owner && u.id !== attacker.id && cardOf(u).species.id === cardOf(attacker).species.id && hexDistance(u.pos, from) <= 2).length
  return 1 + Math.min(alpha ? 0.45 : 0.3, n * (alpha ? 0.15 : 0.1))
}

function terrainBonus(s: GameState, attacker: Unit, from: Axial, targetPos: Axial): { bonus: number; notes: string[] } {
  const notes: string[] = []
  let bonus = 0
  const fromCell = cellAt(s, from), toCell = cellAt(s, targetPos)
  if (fromCell?.biome === 'forest' && hasPerk(attacker, 'forest-predator')) { bonus += RULES.forestAttackBonus; notes.push('Prédateur forestier +1') }
  if (fromCell?.biome === 'mountain' && toCell?.biome !== 'mountain' && !modifiers(s).noHighGround) { bonus += RULES.highGroundBonus; notes.push('Hauteur +1') }
  return { bonus, notes }
}

export function strikeUnit(s: GameState, attacker: Unit, target: Unit, opts: StrikeOptions = {}): StrikeBreakdown {
  const from = opts.from ?? attacker.pos
  const base = effectiveAtk(s, attacker)
  const t = terrainBonus(s, attacker, from, target.pos)
  const flank = flankBonus(s, attacker, target.pos, from)
  const ability = opts.abilityBonus ?? 0
  const pack = packFactor(s, attacker, from)
  const multiplier = (opts.multiplier ?? 1) * pack
  const armor = effectiveArmor(s, target)
  const notes = [...t.notes]
  if (pack > 1) notes.push(`Meute +${Math.round((pack - 1) * 100)} %`)
  if (flank) notes.push(`Encerclement +${flank}`)
  if (armor > 0) notes.push(`Armure -${Math.round(armor * 100)} %`)
  if (armor < 0) notes.push(`Cible vulnérable +${Math.round(-armor * 100)} %`)
  const raw = (base + t.bonus + flank + ability) * multiplier
  const damage = Math.max(1, Math.round(raw * (1 - armor)))
  const lethal = damage >= target.hp
  let counter = 0
  const adjacent = hexDistance(from, target.pos) === 1
  if (!opts.isAbility && !lethal && adjacent && !target.counterUsed && !hasStatus(target, 'stunned') && target.stamina > 0) {
    const cRaw = Math.floor(effectiveAtk(s, target) * RULES.counterRatio)
    if (cRaw > 0) counter = Math.max(1, Math.round(cRaw * (1 - effectiveArmor(s, attacker))))
    if (counter) notes.push(`Riposte ${counter}`)
  }
  if (opts.isAbility) notes.push('Pas de riposte')
  return { base, terrain: t.bonus, flank, ability, multiplier, armor, damage, counter, lethal, counterLethal: counter >= attacker.hp, notes }
}

export function nestGuarded(s: GameState, owner: PlayerId) {
  const u = unitAt(s, s.players[owner].nest)
  return !!u && u.owner === owner
}

export function strikeNest(s: GameState, attacker: Unit, owner: PlayerId, opts: StrikeOptions = {}): StrikeBreakdown {
  const from = opts.from ?? attacker.pos
  const base = effectiveAtk(s, attacker)
  const t = terrainBonus(s, attacker, from, s.players[owner].nest)
  const ability = opts.abilityBonus ?? 0
  const pack = packFactor(s, attacker, from)
  const multiplier = (opts.multiplier ?? 1) * pack
  const guarded = nestGuarded(s, owner)
  const notes = [...t.notes]
  if (pack > 1) notes.push(`Meute +${Math.round((pack - 1) * 100)} %`)
  if (guarded) notes.push('Nid gardé : dégâts ÷2')
  let damage = Math.round((base + t.bonus + ability) * multiplier * (guarded ? RULES.guardedNestFactor : 1))
  damage = Math.max(1, damage)
  return { base, terrain: t.bonus, flank: 0, ability, multiplier, armor: 0, damage, counter: 0, lethal: damage >= s.players[owner].nestHp, counterLethal: false, notes }
}
