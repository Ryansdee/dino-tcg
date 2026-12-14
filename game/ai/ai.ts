/**
 * Opponent AI. It only ever reads `redact(state, me)` — the same fog of war as a human —
 * and plays through the same `applyAction` rules. One call returns one action.
 *
 *  easy   : greedy on a noisy evaluation, ignores threats, no abilities, frequent slips.
 *  normal : greedy best action, manages survival, captures zones, uses abilities.
 *  hard   : two-action lookahead per dinosaur, threat map (incl. last-seen enemies),
 *           target prioritisation, energy planning, adapts weights to the opponent's plan.
 */
import { type Axial, hexDistance, parseKey } from '../core/hex'
import { Rng } from '../core/rng'
import { applyAction } from '../engine/engine'
import { redact } from '../rules/fog'
import { abilityOptions, attackOptions, reachableHexes, simpleActions } from '../engine/legal'
import { cardOf, cellAt, deployCells, effectiveSpeed, isCarnivore, opponent, unitsOf, effectiveAtk } from '../rules/queries'
import { RULES } from '../rules/constants'
import { getCard } from '../data/species'
import type { Action, Difficulty, GameState, PlayerId, Unit } from '../engine/types'

interface Profile { noise: number; blunder: number; threat: number; lookahead: boolean; abilities: boolean; survival: number; memory: boolean; minGain: number }
const PROFILES: Record<Difficulty, Profile> = {
  easy: { noise: 6, blunder: 0.25, threat: 0, lookahead: false, abilities: false, survival: 0.5, memory: false, minGain: 0.4 },
  normal: { noise: 0.5, blunder: 0, threat: 0.45, lookahead: false, abilities: true, survival: 1, memory: false, minGain: 0.15 },
  hard: { noise: 0, blunder: 0, threat: 1, lookahead: true, abilities: true, survival: 1.2, memory: true, minGain: 0.05 },
}

const simClone = (s: GameState): GameState => structuredClone({ ...s, log: [] })

export function unitWorth(u: Unit) {
  const c = cardOf(u)
  return c.cost * 2.5 + u.atk * 1.4 + u.hp * 1.1
}

interface Weights { zone: number; nest: number; aggression: number; defend: number }

function adaptiveWeights(view: GameState, me: PlayerId, diff: Difficulty): Weights {
  const opp = opponent(me)
  const w: Weights = { zone: 1, nest: 0.25, aggression: 0.2, defend: 0.3 }
  if (diff !== 'hard') return w
  const myDom = view.players[me].domination, oppDom = view.players[opp].domination
  if (oppDom > myDom + 2) w.zone = 1.7                // opponent racing domination: contest zones
  const myNest = view.players[me].nest
  const raiders = Object.values(view.units).filter(u => u.owner === opp && hexDistance(u.pos, myNest) <= 3).length
  if (raiders) w.defend = 1.2 + raiders * 0.4         // opponent rushing the nest: fall back
  const myPower = unitsOf(view, me).reduce((t, u) => t + unitWorth(u), 0)
  const oppPower = Object.values(view.units).filter(u => u.owner === opp).reduce((t, u) => t + unitWorth(u), 0)
  if (myPower > oppPower * 1.4) { w.nest = 0.6; w.aggression = 0.45 } // ahead on board: press
  if (view.players[opp].nestHp < RULES.nestHp * 0.5) w.nest = 1
  return w
}

/** Static evaluation from `me`'s point of view. */
export function evaluate(view: GameState, me: PlayerId, prof: Profile, w: Weights, memoryUnits: { pos: Axial; cardId: string }[] = []): number {
  const opp = opponent(me)
  if (view.phase === 'ended') return view.winner === me ? 10000 : view.winner === 'draw' ? 0 : -10000
  const P = view.players
  let score = (P[me].domination - P[opp].domination) * 5
  score += (P[me].nestHp - P[opp].nestHp) * 2
  const zones = Object.values(view.cells).filter(c => c.biome === 'strategic')
  for (const z of zones) score += z.owner === me ? 9 * w.zone : z.owner === opp ? -7 * w.zone : 0
  const enemies = Object.values(view.units).filter(u => u.owner === opp)
  const mine = unitsOf(view, me)
  for (const e of enemies) score -= unitWorth(e)
  const oppNest = P[opp].nest, myNest = P[me].nest
  const threats = [
    ...enemies.map(e => ({ pos: e.pos, atk: effectiveAtk(view, e) + 2, reach: effectiveSpeed(view, e) + 1 })),
    ...(prof.memory ? memoryUnits.map(m => ({ pos: m.pos, atk: getCard(m.cardId).stats.atk + 2, reach: getCard(m.cardId).stats.speed + 1 })) : []),
  ]
  const raiders = enemies.filter(e => hexDistance(e.pos, myNest) <= 2).length
  for (const u of mine) {
    const worth = unitWorth(u)
    score += worth
    // survival (progressive penalty, steep below the danger threshold)
    const sv = prof.survival
    score -= sv * ((100 - u.hunger) * 0.03 + Math.max(0, 35 - u.hunger) * 0.25)
    score -= sv * ((100 - u.thirst) * 0.03 + Math.max(0, 35 - u.thirst) * 0.25)
    score -= Math.max(0, 30 - u.stamina) * 0.06
    // need-driven positioning
    if (u.hunger < 50) {
      const d = nearestDist(view, u.pos, c => isCarnivore(u) ? !!c.carcass : c.biome === 'food')
      score -= d * (50 - u.hunger) * 0.03 * sv
    }
    if (u.thirst < 50) {
      const d = nearestDist(view, u.pos, c => c.biome === 'river')
      score -= Math.max(0, d - 1) * (50 - u.thirst) * 0.03 * sv
    }
    // objectives
    const fast = cardOf(u).stats.speed >= 3
    const dz = nearestDist(view, u.pos, c => c.biome === 'strategic' && c.owner !== me)
    if (Number.isFinite(dz)) score -= dz * (fast ? 0.9 : 0.45) * w.zone
    const ownZoneGuard = zones.some(z => z.owner === me && hexDistance(z, u.pos) <= 1)
    if (ownZoneGuard && !fast) score += 1.2 * w.zone
    score -= hexDistance(u.pos, oppNest) * w.nest
    if (raiders) score -= hexDistance(u.pos, myNest) * w.defend * 0.6
    // terrain comfort
    const cell = cellAt(view, u.pos)!
    if (cell.biome === 'volcanic') score -= 6
    if (cell.biome === 'forest' && isCarnivore(u)) score += 0.8
    if (cell.biome === 'mountain') score += 0.4
    // threat map
    if (prof.threat) {
      let incoming = 0
      for (const t of threats) if (hexDistance(t.pos, u.pos) <= t.reach) incoming += t.atk * (1 - cardOf(u).stats.armor)
      if (incoming >= u.hp) score -= worth * 0.45 * prof.threat
      else score -= incoming * 0.25 * prof.threat
    }
    // aggression: being next to weak enemies
    for (const e of enemies) if (hexDistance(e.pos, u.pos) === 1) score += w.aggression * (effectiveAtk(view, u) >= e.hp ? 3 : 1)
  }
  return score
}

function nearestDist(view: GameState, from: Axial, pred: (c: GameState['cells'][string]) => boolean): number {
  let best = Infinity
  for (const c of Object.values(view.cells)) if (pred(c)) best = Math.min(best, hexDistance(c, from))
  return best
}

function candidateActions(view: GameState, u: Unit, prof: Profile, limitMoves = 40): Action[] {
  const out: Action[] = []
  for (const a of attackOptions(view, u)) out.push({ type: 'attack', unitId: u.id, target: a.target })
  if (prof.abilities) for (const a of abilityOptions(view, u)) out.push({ type: 'ability', unitId: u.id, target: a.target, landing: a.landing })
  for (const sa of simpleActions(view, u)) if (sa.available) out.push({ type: sa.type, unitId: u.id })
  const moves = [...reachableHexes(view, u).keys()]
  for (const k of moves.slice(0, limitMoves)) out.push({ type: 'move', unitId: u.id, to: parseKey(k) })
  return out
}

function deployChoice(view: GameState, me: PlayerId, diff: Difficulty, rng: Rng): Action | null {
  const pl = view.players[me]
  if (unitsOf(view, me).length >= RULES.maxUnitsOnBoard) return null
  const cells = deployCells(view, me)
  if (!cells.length) return null
  const affordable = pl.hand.filter(h => getCard(h.cardId).cost <= pl.energy)
  if (!affordable.length) return null
  let pick = affordable[0]!
  if (diff === 'easy') pick = rng.pick(affordable)
  else {
    const opp = opponent(me)
    const enemyCarn = Object.values(view.units).filter(u => u.owner === opp && isCarnivore(u)).length
    const myCarn = unitsOf(view, me).filter(isCarnivore).length
    const myHerb = unitsOf(view, me).length - myCarn
    const score = (cardId: string) => {
      const c = getCard(cardId)
      let s = c.cost * 2 + c.stats.atk + c.stats.hp * 0.5
      if (diff === 'hard') {
        if (c.species.diet === 'carnivore' && myCarn <= myHerb) s += 3        // keep a balanced pack
        if (c.species.diet === 'herbivore' && enemyCarn > myHerb) s += 4      // wall against raptors
      }
      return s
    }
    pick = [...affordable].sort((a, b) => score(b.cardId) - score(a.cardId))[0]!
    // hard: hold energy for a big card next turn if the board is already healthy
    if (diff === 'hard') {
      const nextMax = Math.min(RULES.maxEnergy, pl.maxEnergy + 1)
      const big = pl.hand.find(h => getCard(h.cardId).cost > pl.energy && getCard(h.cardId).cost <= nextMax && getCard(h.cardId).cost >= 5)
      if (big && unitsOf(view, me).length >= 3 && getCard(pick.cardId).cost <= 2) return null
    }
  }
  const card = getCard(pick.cardId)
  const zones = Object.values(view.cells).filter(c => c.biome === 'strategic' && c.owner !== me)
  const target = card.species.diet === 'carnivore' && zones.length ? zones : [{ ...view.players[opponent(me)].nest }]
  const cell = diff === 'easy' ? rng.pick(cells) : [...cells].sort((a, b) => Math.min(...target.map(t => hexDistance(a, t))) - Math.min(...target.map(t => hexDistance(b, t))))[0]!
  return { type: 'deploy', cardUid: pick.uid, to: cell }
}

export interface AiDecision { action: Action; reason: string }

export function decideAction(state: GameState, me: PlayerId, diff: Difficulty, salt = 0): AiDecision {
  const endTurn: AiDecision = { action: { type: 'endTurn' }, reason: 'fin' }
  if (state.phase !== 'playing' || state.current !== me) return endTurn
  const prof = PROFILES[diff]
  const rng = Rng.from(`${state.config.seed}|${state.round}|${state.nextId}|${salt}|${Object.keys(state.units).length}`)
  const view = redact(state, me)
  view.log = []
  const memoryUnits = prof.memory ? Object.entries(state.memory[me]).filter(([id]) => !view.units[id]).map(([, m]) => m) : []
  const w = adaptiveWeights(view, me, diff)
  const evalOf = (s: GameState) => evaluate(s, me, prof, w, memoryUnits)

  // 1. deployment (as many as sensible)
  const dep = deployChoice(view, me, diff, rng)
  if (dep) return { action: dep, reason: 'déploiement' }

  const base = evalOf(view)
  let best: { action: Action; score: number } | null = null
  const units = unitsOf(view, me).filter(u => u.ap > 0)
  for (const u of units) {
    if (diff === 'easy' && rng.chance(0.15)) continue
    for (const a of candidateActions(view, u, prof)) {
      const sim = simClone(view)
      const r = applyAction(sim, me, a)
      if (!r.ok) continue
      let score = evalOf(sim)
      if (prof.lookahead) {
        // best follow-up for the same unit (move→attack, ambush→attack, attack→retreat…)
        const su = sim.units[u.id]
        if (su && su.ap > 0) {
          let follow = score
          const moveLimit = a.type === 'move' ? 0 : 25
          for (const b of candidateActions(sim, su, prof, moveLimit)) {
            const sim2 = simClone(sim)
            if (!applyAction(sim2, me, b).ok) continue
            follow = Math.max(follow, evalOf(sim2))
          }
          score = score * 0.35 + follow * 0.65
        }
      }
      if (prof.noise) score += (rng.next() - 0.5) * prof.noise
      if (!best || score > best.score) best = { action: a, score }
    }
  }
  if (!best || best.score - base < prof.minGain) return endTurn
  if (prof.blunder && rng.chance(prof.blunder)) {
    const u = rng.pick(units)
    const opts = candidateActions(view, u, prof).filter(a => a.type === 'move' || a.type === 'rest')
    if (opts.length) return { action: rng.pick(opts), reason: 'hésitation' }
  }
  return { action: best.action, reason: 'meilleure option' }
}

/** Play an entire AI turn synchronously (tests, simulations, server). */
export function playAiTurn(state: GameState, me: PlayerId, diff: Difficulty, onAction?: (a: Action) => void): number {
  let n = 0
  while (state.phase === 'playing' && state.current === me && n < 40) {
    const { action } = decideAction(state, me, diff, n)
    const res = applyAction(state, me, action)
    onAction?.(action)
    n++
    if (!res.ok) { applyAction(state, me, { type: 'endTurn' }); break }
    if (action.type === 'endTurn') break
  }
  if (state.phase === 'playing' && state.current === me) applyAction(state, me, { type: 'endTurn' })
  return n
}

