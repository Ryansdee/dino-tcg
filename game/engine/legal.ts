/** Legal moves and action previews, computed on a player's fogged view. Used by the UI and the AI. */
import { type Axial, hexDistance, reachable as flood, parseKey } from '../core/hex'
import { RULES } from '../rules/constants'
import { strikeNest, strikeUnit, type StrikeBreakdown } from '../rules/combat'
import { abilityTargets, bestAmbushLanding, canUseAbility, tailStrike } from '../rules/abilities'
import { canDrinkAt, canEatAt, cardOf, cellAt, effectiveSpeed, moveCost, unitAt, isCarnivore, modifiers, hasPerk } from '../rules/queries'
import { canSeeUnit } from '../rules/fog'
import { applyAction, canAttack } from './engine'
import type { Action, GameState, PlayerId, Target, Unit } from './types'
import { getCard } from '../data/species'

export function reachableHexes(view: GameState, u: Unit): Map<string, number> {
  if (u.ap < 1 || u.stamina <= 0) return new Map()
  return flood(u.pos, effectiveSpeed(view, u), h => moveCost(view, u, h), h => !unitAt(view, h))
}

export interface AttackOption { target: Target; at: Axial; strike: StrikeBreakdown }

export function attackOptions(view: GameState, u: Unit): AttackOption[] {
  if (canAttack(view, u)) return []
  const out: AttackOption[] = []
  for (const t of Object.values(view.units)) {
    if (t.owner === u.owner || hexDistance(t.pos, u.pos) !== 1 || !canSeeUnit(view, u.owner, t)) continue
    out.push({ target: { kind: 'unit', unitId: t.id }, at: t.pos, strike: strikeUnit(view, u, t) })
  }
  const opp = (u.owner === 0 ? 1 : 0) as PlayerId
  const nest = view.players[opp].nest
  if (hexDistance(u.pos, nest) === 1) out.push({ target: { kind: 'nest', player: opp }, at: nest, strike: strikeNest(view, u, opp) })
  return out
}

export interface AbilityOption { target: Target; at: Axial; landing?: Axial; strike: StrikeBreakdown }

export function abilityOptions(view: GameState, u: Unit): AbilityOption[] {
  if (canUseAbility(view, u)) return []
  const id = cardOf(u).species.active.id
  return abilityTargets(view, u).flatMap(t => {
    if (id === 'ambush' || id === 'pounce') {
      const best = bestAmbushLanding(view, u, t)
      return best ? [{ target: { kind: 'unit', unitId: t.id } as Target, at: t.pos, landing: best.landing, strike: best.strike }] : []
    }
    return [{ target: { kind: 'unit', unitId: t.id } as Target, at: t.pos, strike: tailStrike(view, u, t) }]
  })
}

export interface SimpleAction { type: 'eat' | 'drink' | 'rest' | 'capture'; available: boolean; reason?: string; preview: string }

export function simpleActions(view: GameState, u: Unit): SimpleAction[] {
  const noAp = u.ap < 1 ? 'Plus de points d\'action' : undefined
  const cell = cellAt(view, u.pos)!
  const eatAmount = isCarnivore(u) ? RULES.eatCarnivore : Math.round(RULES.eatHerbivore * (modifiers(view).foodYield ?? 1))
  const eatOk = canEatAt(view, u)
  const drinkOk = canDrinkAt(view, u.pos)
  const capOk = cell.biome === 'strategic' && cell.owner !== u.owner
  const healRest = u.hp < u.maxHp && u.hunger > RULES.lowThreshold && u.thirst > RULES.lowThreshold
  return [
    { type: 'eat', available: !noAp && eatOk && u.hunger < 100, reason: noAp ?? (!eatOk ? (isCarnivore(u) ? 'Aucune carcasse adjacente' : 'Hors d\'une prairie de fougères') : u.hunger >= 100 ? 'Rassasié' : undefined), preview: `Faim ${u.hunger} % → ${Math.min(100, u.hunger + eatAmount)} %${u.hp < u.maxHp ? ', +1 PV' : ''}` },
    { type: 'drink', available: !noAp && drinkOk && u.thirst < 100, reason: noAp ?? (!drinkOk ? 'Aucune rivière adjacente' : u.thirst >= 100 ? 'Désaltéré' : undefined), preview: `Hydratation ${u.thirst} % → ${Math.min(100, u.thirst + RULES.drinkAmount)} %` },
    { type: 'rest', available: !noAp, reason: noAp, preview: `Endurance ${u.stamina} % → ${Math.min(100, u.stamina + RULES.restStamina)} %${healRest ? ', +1 PV' : ''}${hasPerk(u, 'shell-guard') ? ', Fortifié' : ''}` },
    { type: 'capture', available: !noAp && capOk, reason: noAp ?? (cell.biome !== 'strategic' ? 'Pas sur une zone stratégique' : cell.owner === u.owner ? 'Déjà contrôlée' : undefined), preview: 'Zone sous votre contrôle : +1 domination par fin de tour' },
  ]
}

export interface PreviewLine { text: string; tone: 'good' | 'bad' | 'neutral' }

/** Simulate an action on a clone of the player's view and describe every consequence. */
export function previewAction(view: GameState, p: PlayerId, action: Action): { ok: boolean; error?: string; lines: PreviewLine[] } {
  const sim = structuredClone(view)
  const res = applyAction(sim, p, action)
  if (!res.ok) return { ok: false, error: res.error, lines: [] }
  const lines: PreviewLine[] = []
  const name = (u: { cardId: string }) => getCard(u.cardId).species.name
  for (const before of Object.values(view.units)) {
    const after = sim.units[before.id]
    const mine = before.owner === p
    if (!after) { lines.push({ text: `${name(before)} ${mine ? 'allié' : 'ennemi'} éliminé`, tone: mine ? 'bad' : 'good' }); continue }
    if (after.hp !== before.hp) lines.push({ text: `${name(before)} ${mine ? '' : 'ennemi '}PV ${before.hp} → ${after.hp}`, tone: (after.hp < before.hp) === mine ? 'bad' : 'good' })
    if (after.pos.q !== before.pos.q || after.pos.r !== before.pos.r) {
      if (!mine) lines.push({ text: `${name(before)} repoussé`, tone: 'good' })
    }
    if (mine && after.stamina !== before.stamina) lines.push({ text: `Endurance ${before.stamina} % → ${after.stamina} %`, tone: after.stamina < before.stamina ? 'neutral' : 'good' })
    if (mine && after.hunger !== before.hunger) lines.push({ text: `Faim ${before.hunger} % → ${after.hunger} %`, tone: 'good' })
    if (mine && after.thirst !== before.thirst) lines.push({ text: `Hydratation ${before.thirst} % → ${after.thirst} %`, tone: 'good' })
    for (const st of after.statuses) if (!before.statuses.some(x => x.id === st.id) && st.id !== 'revealed') lines.push({ text: `${name(before)} : ${STATUS_LABEL[st.id]}`, tone: mine ? 'good' : 'good' })
    if (mine && 'unitId' in action && action.unitId === before.id && after.ap >= before.ap) lines.push({ text: 'Point d\'action récupéré', tone: 'good' })
  }
  for (const pl of [0, 1] as PlayerId[]) {
    if (sim.players[pl].nestHp !== view.players[pl].nestHp) lines.push({ text: `Nid ${pl === p ? 'allié' : 'adverse'} ${view.players[pl].nestHp} → ${sim.players[pl].nestHp}`, tone: pl === p ? 'bad' : 'good' })
  }
  const capturedCells = Object.values(sim.cells).filter(c => c.biome === 'strategic' && c.owner === p && view.cells[`${c.q},${c.r}`]?.owner !== p)
  if (capturedCells.length) lines.push({ text: 'Zone stratégique capturée', tone: 'good' })
  if (sim.phase === 'ended' && view.phase !== 'ended') lines.push({ text: sim.winner === p ? 'VICTOIRE' : sim.winner === 'draw' ? 'Égalité' : 'Défaite', tone: sim.winner === p ? 'good' : 'bad' })
  return { ok: true, lines }
}

export const STATUS_LABEL: Record<string, string> = {
  stunned: 'Étourdi', bleeding: 'Saignement', fortified: 'Fortifié', revealed: 'Repéré',
}

export function keyToHex(k: string) { return parseKey(k) }
