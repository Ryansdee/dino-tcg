/** Fog of war. The AI and every human player only ever see `redact(state, player)`. */
import { hexKey, hexesWithin, hexDistance } from '../core/hex'
import type { GameState, PlayerId, Unit } from '../engine/types'
import { cellAt, effectiveVision, hasPerk, hasStatus, isCarnivore, modifiers, unitsOf, opponent } from './queries'

export function visibleCells(s: GameState, p: PlayerId): Set<string> {
  const out = new Set<string>()
  if (!s.config.fog) { for (const k of Object.keys(s.cells)) out.add(k); return out }
  const add = (center: { q: number; r: number }, range: number) => {
    for (const h of hexesWithin(center, range)) { const k = hexKey(h); if (s.cells[k]) out.add(k) }
  }
  add(s.players[p].nest, 2)
  for (const u of unitsOf(s, p)) add(u.pos, effectiveVision(s, u))
  for (const c of Object.values(s.cells)) if (c.biome === 'strategic' && c.owner === p) add(c, 1)
  return out
}

/** Distance under which a concealed unit is spotted anyway. 0 = not concealed. */
export function concealment(s: GameState, u: Unit): number {
  if (hasStatus(u, 'revealed')) return 0
  const c = cellAt(s, u.pos)
  if (!c) return 0
  if (c.biome === 'forest') return hasPerk(u, 'forest-predator') ? 1 : 2
  if (c.biome === 'mountain' && hasPerk(u, 'climber')) return 1
  if (modifiers(s).nightCamouflage && isCarnivore(u) && c.biome === 'plain') return 2
  return 0
}

export function canSeeUnit(s: GameState, viewer: PlayerId, u: Unit, cells = visibleCells(s, viewer)): boolean {
  if (u.owner === viewer || !s.config.fog) return true
  // Odeur du sang : les ennemis qui saignent sont repérés partout, camouflage compris
  if (hasStatus(u, 'bleeding') && unitsOf(s, viewer).some(v => hasPerk(v, 'blood-scent'))) return true
  if (!cells.has(hexKey(u.pos))) return false
  const conceal = concealment(s, u)
  if (!conceal) return true
  return unitsOf(s, viewer).some(v => hexDistance(v.pos, u.pos) <= conceal)
}

/**
 * The state as seen by `viewer`: hidden enemy units are removed, the opponent's
 * hand and both decks are masked. Safe to send to a client or to the AI.
 */
export function redact(s: GameState, viewer: PlayerId): GameState {
  const v: GameState = structuredClone(s)
  const cells = visibleCells(s, viewer)
  for (const u of Object.values(s.units)) if (!canSeeUnit(s, viewer, u, cells)) delete v.units[u.id]
  const opp = opponent(viewer)
  v.players[opp].hand = v.players[opp].hand.map((_, i) => ({ uid: `hidden-${i}`, cardId: 'hidden' }))
  v.players[opp].deck = v.players[opp].deck.map((_, i) => ({ uid: `hidden-d${i}`, cardId: 'hidden' }))
  v.players[viewer].deck = v.players[viewer].deck.map((_, i) => ({ uid: `own-d${i}`, cardId: 'hidden' }))
  v.memory = [viewer === 0 ? v.memory[0] : {}, viewer === 1 ? v.memory[1] : {}]
  return v
}

/** Update fog memory after any change: remember last seen position of enemy units. */
export function updateMemory(s: GameState) {
  for (const p of [0, 1] as PlayerId[]) {
    const cells = visibleCells(s, p)
    const mem = s.memory[p]
    for (const u of Object.values(s.units)) {
      if (u.owner === p) continue
      if (canSeeUnit(s, p, u, cells)) mem[u.id] = { pos: { ...u.pos }, cardId: u.cardId, round: s.round }
    }
    for (const id of Object.keys(mem)) {
      const m = mem[id]!
      if (!s.units[id]) { delete mem[id]; continue }
      // last known position is now visible and the unit is not there anymore -> forget
      if (cells.has(hexKey(m.pos)) && !canSeeUnit(s, p, s.units[id]!, cells)) delete mem[id]
    }
  }
}
