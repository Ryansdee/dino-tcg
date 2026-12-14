/**
 * GENESIS – Survival Board : authoritative game engine.
 * Framework-free and deterministic: the same seed + the same actions always give the same game.
 * `applyAction` mutates the state passed in and returns visual effects for the renderer.
 * Callers that need immutability (Vue store, previews, AI search) clone first.
 */
import { type Axial, hexKey, hexEq, hexDistance, neighbors, aStar } from '../core/hex'
import { Rng } from '../core/rng'
import { generateBoard } from '../board/generator'
import { EVENTS, EVENT_IDS, type EventId } from '../data/events'
import { getCard } from '../data/species'
import { RARITY } from '../data/rarities'
import { RULES } from '../rules/constants'
import { strikeNest, strikeUnit } from '../rules/combat'
import { bestAmbushLanding, ambushStrike, ambushLandings, canUseAbility, deployedThisTurn, isLeapAbility, pushDestination, tailStrike } from '../rules/abilities'
import { canSeeUnit, updateMemory, visibleCells, redact } from '../rules/fog'
import {
  canDrinkAt, canEatAt, carcassNear, cardOf, cellAt, deployCells, effectiveSpeed, hasPerk, hasStatus,
  isCarnivore, modifiers, moveCost, opponent, unitAt, unitsOf,
} from '../rules/queries'
import type { Action, ActionResult, Difficulty, GameEffect, GameMode, GameState, HandCard, LogEntry, PlayerId, Unit } from './types'

export interface PlayerSetup { name: string; controller: 'human' | 'ai'; difficulty?: Difficulty; deck: string[] }
export interface CreateGameOptions { seed: string; mode: GameMode; fog?: boolean; players: [PlayerSetup, PlayerSetup]; first?: PlayerId; maxRounds?: number }

export function createGame(opts: CreateGameOptions): GameState {
  const { cells } = generateBoard(opts.seed)
  const rng = Rng.from(`${opts.seed}#game`)
  const first = opts.first ?? 0
  const players = opts.players.map((setup, i) => {
    const deck: HandCard[] = rng.shuffle(setup.deck.map((cardId, j) => ({ uid: `p${i}c${j}`, cardId })))
    getCard(setup.deck[0]!) // throws early on invalid deck
    return {
      id: i as PlayerId, name: setup.name, controller: setup.controller, difficulty: setup.difficulty,
      energy: 0, maxEnergy: 0, deck, hand: [], discard: [], domination: 0,
      nest: Object.values(cells).find(c => c.nestOf === i)!, nestHp: RULES.nestHp,
      kills: 0, deployed: 0, captures: 0, damageDealt: 0,
    }
  }) as unknown as GameState['players']
  for (const p of players) { p.nest = { q: p.nest.q, r: p.nest.r }; p.hand = p.deck.splice(0, RULES.startingHand) }
  const firstEvent = rng.pick(EVENT_IDS)
  const s: GameState = {
    version: 1,
    config: { seed: opts.seed, mode: opts.mode, fog: opts.fog ?? true, maxRounds: opts.maxRounds ?? RULES.maxRounds },
    rng: rng.state,
    round: 1, current: first, turnInRound: 0, first, phase: 'playing',
    cells, units: {}, players,
    event: { active: null, activeUntil: 0, next: firstEvent, nextRound: RULES.eventInterval },
    log: [], winner: null, winReason: null, nextId: 1, memory: [{}, {}],
  }
  log(s, null, `L'île s'éveille. Graine ${opts.seed}. ${players[first].name} commence.`, 'info')
  log(s, null, `Prochain événement : ${EVENTS[firstEvent].name} (manche ${RULES.eventInterval}).`, 'event')
  const effects: GameEffect[] = []
  startTurn(s, first, effects)
  return s
}

function log(s: GameState, player: PlayerId | null, text: string, kind: LogEntry['kind'] = 'info') {
  s.log.push({ round: s.round, player, text, kind })
  if (s.log.length > 200) s.log.splice(0, s.log.length - 200)
}

const fail = (error: string): ActionResult => ({ ok: false, error, effects: [] })
const unitName = (u: Unit) => cardOf(u).species.name

// ---------------------------------------------------------------- turn flow

function drawCard(s: GameState, p: PlayerId, effects: GameEffect[]) {
  const pl = s.players[p]
  const card = pl.deck.shift()
  if (!card) { effects.push({ kind: 'draw', player: p, cardId: null }); return }
  if (pl.hand.length >= RULES.maxHand) {
    pl.discard.push(card.cardId)
    effects.push({ kind: 'draw', player: p, cardId: card.cardId, burned: true })
    log(s, p, `Main pleine : ${getCard(card.cardId).species.name} est défaussé.`, 'info')
    return
  }
  pl.hand.push(card)
  effects.push({ kind: 'draw', player: p, cardId: card.cardId })
}

function damageUnit(s: GameState, u: Unit, amount: number, source: Extract<GameEffect, { kind: 'damage' }>['source'], effects: GameEffect[]) {
  if (amount <= 0) return
  u.hp -= amount
  effects.push({ kind: 'damage', at: { ...u.pos }, amount, unitId: u.id, source })
}

function processDeaths(s: GameState, effects: GameEffect[], killer?: Unit) {
  for (const u of Object.values(s.units)) {
    if (u.hp > 0) continue
    delete s.units[u.id]
    const cell = cellAt(s, u.pos)!
    if (cell.carcass) { cell.carcass.charges += RULES.carcassCharges; cell.carcass.expires = s.round + RULES.carcassLifetime }
    else cell.carcass = { charges: RULES.carcassCharges, expires: s.round + RULES.carcassLifetime }
    s.players[u.owner].discard.push(u.cardId)
    effects.push({ kind: 'death', unitId: u.id, at: { ...u.pos }, cardId: u.cardId, owner: u.owner })
    if (killer && killer.owner !== u.owner) s.players[killer.owner].kills++
    log(s, u.owner, `${unitName(u)} de ${s.players[u.owner].name} succombe. Une carcasse apparaît.`, 'combat')
  }
}

function startTurn(s: GameState, p: PlayerId, effects: GameEffect[]) {
  s.current = p
  const pl = s.players[p]
  const m = modifiers(s)
  pl.maxEnergy = Math.min(RULES.maxEnergy, RULES.startEnergy + s.round - 1)
  pl.energy = pl.maxEnergy
  effects.push({ kind: 'turn', player: p, round: s.round })
  if (!(s.round === 1 && p === s.first)) drawCard(s, p, effects)

  for (const u of unitsOf(s, p)) {
    u.hasAttacked = false
    u.counterUsed = false
    u.cooldown = Math.max(0, u.cooldown - 1)
    u.ap = RULES.actionPoints
    if (hasStatus(u, 'stunned')) { u.ap -= 1; log(s, p, `${unitName(u)} est étourdi : 1 seul point d'action.`, 'combat') }
    const bleeding = u.statuses.find(x => x.id === 'bleeding')
    u.statuses = u.statuses.filter(x => x.id !== 'stunned' && x.id !== 'fortified' && x.id !== 'revealed')
    if (bleeding) {
      damageUnit(s, u, 1, 'bleed', effects)
      bleeding.turns--
      if (bleeding.turns <= 0) u.statuses = u.statuses.filter(x => x !== bleeding)
    }
    // survival
    u.hunger = Math.max(0, u.hunger - Math.round(RULES.hungerLossPerTurn * (m.hungerLoss ?? 1)))
    u.thirst = Math.max(0, u.thirst - Math.round(RULES.thirstLossPerTurn * (m.thirstLoss ?? 1)))
    u.stamina = Math.min(100, u.stamina + RULES.staminaRegenPerTurn)
    if (u.hunger <= 0) { damageUnit(s, u, RULES.starvationDamage, 'starvation', effects); log(s, p, `${unitName(u)} meurt de faim (-1 PV).`, 'survival') }
    if (u.thirst <= 0) { damageUnit(s, u, RULES.starvationDamage, 'starvation', effects); log(s, p, `${unitName(u)} se déshydrate (-1 PV).`, 'survival') }
    // environment
    const cell = cellAt(s, u.pos)!
    if (cell.biome === 'volcanic') {
      const dmg = m.volcanicDamage ?? RULES.volcanicDamage
      damageUnit(s, u, dmg, 'environment', effects)
      log(s, p, `La lave brûle ${unitName(u)} (-${dmg} PV).`, 'survival')
    }
    if (cell.biome === 'mountain' && m.mountainDamage) damageUnit(s, u, m.mountainDamage, 'environment', effects)
    // deterministic mutation meter (printed mutation % per round survived)
    if (!u.mutated && u.hp > 0) {
      u.mutation += cardOf(u).stats.mutationRate
      if (u.mutation >= 100) {
        u.mutated = true; u.mutation = 100
        u.atk += RULES.mutationAtk; u.maxHp += RULES.mutationHp; u.hp += RULES.mutationHp
        effects.push({ kind: 'mutation', unitId: u.id, at: { ...u.pos } })
        log(s, p, `${unitName(u)} mute : +${RULES.mutationAtk} attaque, +${RULES.mutationHp} PV max.`, 'info')
      }
    }
  }
  processDeaths(s, effects)
  updateMemory(s)
  checkVictory(s, effects)
}

function startRound(s: GameState, effects: GameEffect[]) {
  // carcass decay
  for (const c of Object.values(s.cells)) {
    if (c.carcass && c.carcass.expires !== null && c.carcass.expires < s.round) c.carcass = null
  }
  if (s.event.active && s.round > s.event.activeUntil) {
    log(s, null, `${EVENTS[s.event.active].name} prend fin.`, 'event')
    s.event.active = null
  }
  if (s.round === s.event.nextRound) {
    const ev = s.event.next
    s.event.active = ev
    s.event.activeUntil = s.round + EVENTS[ev].duration - 1
    const rng = new Rng(s.rng)
    applyEventTerrain(s, ev, rng, effects)
    const pool = EVENT_IDS.filter(e => e !== ev)
    s.event.next = rng.pick(pool)
    s.event.nextRound = s.round + RULES.eventInterval
    s.rng = rng.state
    effects.push({ kind: 'event', event: ev })
    log(s, null, `Événement : ${EVENTS[ev].name}. ${EVENTS[ev].description}`, 'event')
    log(s, null, `Annoncé : ${EVENTS[s.event.next].name} à la manche ${s.event.nextRound}.`, 'event')
  }
}

function mirror(h: Axial): Axial { return { q: -h.q || 0, r: -h.r || 0 } }

function applyEventTerrain(s: GameState, ev: EventId, rng: Rng, effects: GameEffect[]) {
  const kind = EVENTS[ev].terrain
  if (!kind) return
  const cells = Object.values(s.cells)
  const candidates = cells.filter(c => {
    const m = s.cells[hexKey(mirror(c))]
    if (!m || (c.q === 0 && c.r === 0)) return false
    if (kind === 'spread-lava') return c.biome === 'plain' && m.biome === 'plain' && neighbors(c).some(n => cellAt(s, n)?.biome === 'volcanic') && !unitAt(s, c) && !unitAt(s, m) && !c.carcass
    if (kind === 'spawn-food') return c.biome === 'plain' && m.biome === 'plain' && !c.carcass && !m.carcass
    return c.biome === 'plain' && m.biome === 'plain' && hexDistance(c, { q: 0, r: 0 }) >= 1 && hexDistance(c, { q: 0, r: 0 }) <= 3
  })
  if (!candidates.length) return
  const c = rng.pick(candidates)
  for (const h of [c, mirror(c)]) {
    const cell = s.cells[hexKey(h)]!
    if (kind === 'spread-lava') cell.biome = 'volcanic'
    else if (kind === 'spawn-food') cell.biome = 'food'
    else cell.carcass = { charges: RULES.carcassCharges, expires: s.round + RULES.carcassLifetime }
    effects.push({ kind: 'terrain', at: { q: cell.q, r: cell.r } })
  }
}

function endTurn(s: GameState, effects: GameEffect[]) {
  const p = s.current
  const zones = Object.values(s.cells).filter(c => c.biome === 'strategic' && c.owner === p).length
  if (zones) {
    s.players[p].domination += zones
    effects.push({ kind: 'domination', player: p, amount: zones })
    log(s, p, `${s.players[p].name} gagne ${zones} point(s) de domination (${s.players[p].domination}/${RULES.dominationToWin}).`, 'capture')
  }
  checkVictory(s, effects)
  if (s.phase === 'ended') return
  const next = opponent(p)
  if (next === s.first) {
    s.round++
    if (s.round > s.config.maxRounds) { resolveTiebreak(s, effects); return }
    startRound(s, effects)
  }
  s.turnInRound = next === s.first ? 0 : 1
  startTurn(s, next, effects)
}

export function resolveTiebreak(s: GameState, effects: GameEffect[]) {
  const [a, b] = s.players
  const hp = (p: PlayerId) => unitsOf(s, p).reduce((t, u) => t + u.hp, 0)
  const keys: [number, number][] = [[a.domination, b.domination], [a.nestHp, b.nestHp], [hp(0), hp(1)], [a.kills, b.kills]]
  let winner: PlayerId | 'draw' = 'draw'
  for (const [x, y] of keys) { if (x !== y) { winner = x > y ? 0 : 1; break } }
  s.round = s.config.maxRounds
  end(s, winner, 'rounds', effects)
}

function end(s: GameState, winner: PlayerId | 'draw', reason: NonNullable<GameState['winReason']>, effects: GameEffect[]) {
  if (s.phase === 'ended') return
  s.phase = 'ended'
  s.winner = winner
  s.winReason = reason
  const labels = { nest: 'nid adverse détruit', domination: `${RULES.dominationToWin} points de domination`, extinction: 'extinction de la meute adverse', rounds: `départage après ${s.config.maxRounds} manches`, surrender: 'abandon' }
  effects.push({ kind: 'victory', winner, reason })
  log(s, winner === 'draw' ? null : winner, winner === 'draw' ? `Égalité parfaite (${labels[reason]}).` : `${s.players[winner].name} remporte la partie : ${labels[reason]}.`, 'victory')
}

export function canStillDeploy(s: GameState, p: PlayerId) {
  const pl = s.players[p]
  return pl.hand.length > 0 || pl.deck.length > 0
}

export function checkVictory(s: GameState, effects: GameEffect[]) {
  if (s.phase === 'ended') return
  for (const p of [0, 1] as PlayerId[]) {
    if (s.players[p].nestHp <= 0) return end(s, opponent(p), 'nest', effects)
  }
  for (const p of [0, 1] as PlayerId[]) {
    if (s.players[p].domination >= RULES.dominationToWin) return end(s, p, 'domination', effects)
  }
  const extinct = ([0, 1] as PlayerId[]).filter(p => unitsOf(s, p).length === 0 && !canStillDeploy(s, p))
  if (extinct.length === 2) return end(s, 'draw', 'extinction', effects)
  if (extinct.length === 1) return end(s, opponent(extinct[0]!), 'extinction', effects)
}

// ---------------------------------------------------------------- actions

export function applyAction(s: GameState, p: PlayerId, a: Action): ActionResult {
  if (s.phase !== 'playing') return fail('La partie est terminée.')
  if (a.type === 'surrender') { const e: GameEffect[] = []; end(s, opponent(p), 'surrender', e); return { ok: true, effects: e } }
  if (p !== s.current) return fail('Ce n\'est pas votre tour.')
  const effects: GameEffect[] = []
  let res: ActionResult
  switch (a.type) {
    case 'endTurn': endTurn(s, effects); return { ok: true, effects }
    case 'deploy': res = deploy(s, p, a.cardUid, a.to, effects); break
    default: {
      const u = s.units[a.unitId]
      if (!u || u.owner !== p) return fail('Dinosaure introuvable.')
      if (u.ap < 1) return fail('Plus de points d\'action pour ce dinosaure.')
      switch (a.type) {
        case 'move': res = move(s, u, a.to, effects, a.path); break
        case 'attack': res = attack(s, u, a.target, effects); break
        case 'ability': res = ability(s, u, a.target, effects, a.landing); break
        case 'eat': res = eat(s, u, effects); break
        case 'drink': res = drink(s, u, effects); break
        case 'rest': res = rest(s, u, effects); break
        case 'capture': res = capture(s, u, effects); break
        default: return fail('Action inconnue.')
      }
    }
  }
  if (res.ok) { updateMemory(s); checkVictory(s, effects) }
  return { ...res, effects }
}

function deploy(s: GameState, p: PlayerId, uid: string, to: Axial, effects: GameEffect[]): ActionResult {
  const pl = s.players[p]
  const idx = pl.hand.findIndex(c => c.uid === uid)
  if (idx < 0) return fail('Carte absente de la main.')
  const card = getCard(pl.hand[idx]!.cardId)
  if (pl.energy < card.cost) return fail(`Énergie insuffisante (${card.cost} requis).`)
  if (unitsOf(s, p).length >= RULES.maxUnitsOnBoard) return fail(`Maximum ${RULES.maxUnitsOnBoard} dinosaures sur le plateau.`)
  if (!deployCells(s, p).some(h => hexEq(h, to))) return fail('Déploiement possible uniquement sur votre nid ou autour.')
  pl.hand.splice(idx, 1)
  pl.energy -= card.cost
  pl.deployed++
  const u: Unit = {
    id: `u${s.nextId++}`, owner: p, cardId: card.id, pos: { q: to.q, r: to.r },
    hp: card.stats.hp, maxHp: card.stats.hp, atk: card.stats.atk,
    hunger: 100, thirst: 100, stamina: card.stats.stamina,
    ap: RULES.actionPoints, cooldown: 0, deployedRound: s.round, hasAttacked: false, counterUsed: false,
    statuses: [], mutation: 0, mutated: false,
  }
  s.units[u.id] = u
  effects.push({ kind: 'deploy', unitId: u.id, cardId: card.id, at: { ...to }, owner: p })
  log(s, p, `${pl.name} déploie ${card.species.name} ${RARITY[card.rarity].name.toLowerCase()} (${card.cost} énergie).`, 'deploy')
  return { ok: true, effects }
}

/** Occupancy as known by `viewer` (hidden enemies are invisible to the path planner). */
export function knownOccupancy(s: GameState, viewer: PlayerId) {
  const cells = visibleCells(s, viewer)
  return (h: Axial) => { const o = unitAt(s, h); return o && canSeeUnit(s, viewer, o, cells) ? o : undefined }
}

/** Path from the mover's own (fogged) point of view. */
export function planPath(s: GameState, u: Unit, to: Axial, occ = knownOccupancy(s, u.owner)): { path: Axial[]; cost: number } | null {
  if (occ(to)) return null
  return aStar(u.pos, to, h => moveCost(s, u, h, occ), effectiveSpeed(s, u))
}

function move(s: GameState, u: Unit, to: Axial, effects: GameEffect[], given?: Axial[]): ActionResult {
  if (u.stamina <= 0) return fail('Épuisé : reposez-vous.')
  const occ = knownOccupancy(s, u.owner)
  const plan = given && validPath(s, u, given, occ) ? { path: given } : planPath(s, u, to, occ)
  if (!plan) return fail('Destination hors de portée.')
  // walk the real board: a hidden enemy interrupts the move
  const walked: Axial[] = [plan.path[0]!]
  let interrupted = false
  let spent = 0
  for (let i = 1; i < plan.path.length; i++) {
    const h = plan.path[i]!
    const o = unitAt(s, h)
    if (o && o.owner !== u.owner) { interrupted = true; o.statuses.push({ id: 'revealed', turns: 1 }); break }
    spent += moveCost(s, u, h, () => undefined)
    walked.push(h)
  }
  // cannot stop on an ally: step back
  while (walked.length > 1) {
    const last = walked[walked.length - 1]!
    const o = unitAt(s, last)
    if (!o || o.id === u.id) break
    walked.pop()
  }
  const dest = walked[walked.length - 1]!
  if (walked.length <= 1 && !interrupted) return fail('Déplacement impossible.')
  u.pos = { q: dest.q, r: dest.r }
  u.ap -= 1
  u.stamina = Math.max(0, u.stamina - spent * RULES.staminaPerMove)
  effects.push({ kind: 'move', unitId: u.id, path: walked.map(h => ({ q: h.q, r: h.r })), interrupted })
  if (interrupted) log(s, u.owner, `${unitName(u)} tombe sur un ennemi caché et s'arrête net !`, 'combat')
  return { ok: true, effects }
}

function validPath(s: GameState, u: Unit, path: Axial[], occ: (h: Axial) => Unit | undefined): boolean {
  if (path.length < 2 || !hexEq(path[0]!, u.pos)) return false
  let cost = 0
  for (let i = 1; i < path.length; i++) {
    if (hexDistance(path[i - 1]!, path[i]!) !== 1) return false
    cost += moveCost(s, u, path[i]!, occ)
  }
  return cost <= effectiveSpeed(s, u) && !occ(path[path.length - 1]!)
}

export function canAttack(s: GameState, u: Unit): string | null {
  if (u.ap < 1) return 'Plus de points d\'action'
  if (u.hasAttacked) return 'A déjà attaqué ce tour'
  if (u.stamina < RULES.staminaPerAttack / 3) return 'Trop épuisé pour attaquer'
  if (deployedThisTurn(s, u) && !hasPerk(u, 'instinct')) return 'Vient d\'être déployé (attaque au prochain tour)'
  return null
}

function attack(s: GameState, u: Unit, target: Extract<Action, { type: 'attack' }>['target'], effects: GameEffect[]): ActionResult {
  const why = canAttack(s, u)
  if (why) return fail(why)
  if (target.kind === 'nest') {
    if (target.player === u.owner) return fail('Impossible d\'attaquer son propre nid.')
    const nest = s.players[target.player].nest
    if (hexDistance(u.pos, nest) !== 1) return fail('Le nid doit être adjacent.')
    const b = strikeNest(s, u, target.player)
    s.players[target.player].nestHp = Math.max(0, s.players[target.player].nestHp - b.damage)
    s.players[u.owner].damageDealt += b.damage
    effects.push({ kind: 'attack', unitId: u.id, at: { ...u.pos }, targetAt: { ...nest } })
    effects.push({ kind: 'damage', at: { ...nest }, amount: b.damage, nestOf: target.player, source: 'attack' })
    log(s, u.owner, `${unitName(u)} saccage le nid adverse (-${b.damage}, reste ${s.players[target.player].nestHp}).`, 'combat')
  } else if (target.kind === 'unit') {
    const t = s.units[target.unitId]
    if (!t || t.owner === u.owner) return fail('Cible invalide.')
    if (!canSeeUnit(s, u.owner, t)) return fail('Cible invisible.')
    if (hexDistance(u.pos, t.pos) !== 1) return fail('La cible doit être adjacente.')
    const b = strikeUnit(s, u, t)
    effects.push({ kind: 'attack', unitId: u.id, at: { ...u.pos }, targetAt: { ...t.pos } })
    damageUnit(s, t, b.damage, 'attack', effects)
    s.players[u.owner].damageDealt += b.damage
    log(s, u.owner, `${unitName(u)} attaque ${unitName(t)} : ${b.damage} dégâts.`, 'combat')
    if (b.counter && t.hp > 0) {
      t.counterUsed = true
      damageUnit(s, u, b.counter, 'counter', effects)
      log(s, t.owner, `${unitName(t)} riposte : ${b.counter} dégâts.`, 'combat')
    }
    processDeaths(s, effects, u)
  } else return fail('Cible invalide.')
  u.ap -= 1
  u.hasAttacked = true
  u.stamina = Math.max(0, u.stamina - RULES.staminaPerAttack)
  if (s.units[u.id]) u.statuses = [...u.statuses.filter(x => x.id !== 'revealed'), { id: 'revealed', turns: 1 }]
  return { ok: true, effects }
}

function ability(s: GameState, u: Unit, target: Extract<Action, { type: 'ability' }>['target'], effects: GameEffect[], landing?: Axial): ActionResult {
  const why = canUseAbility(s, u)
  if (why) return fail(why)
  if (target.kind !== 'unit') return fail('Cible invalide.')
  const t = s.units[target.unitId]
  if (!t || t.owner === u.owner) return fail('Cible invalide.')
  if (!canSeeUnit(s, u.owner, t)) return fail('Cible invisible.')
  const card = cardOf(u)
  const abilityId = card.species.active.id
  if (abilityId === 'tail-strike') {
    if (hexDistance(u.pos, t.pos) !== 1) return fail('La cible doit être adjacente.')
    const b = tailStrike(s, u, t)
    effects.push({ kind: 'ability', unitId: u.id, ability: abilityId, at: { ...u.pos }, targetAt: { ...t.pos } })
    const secondaries = hasPerk(u, 'living-fortress') ? neighbors(u.pos).map(h => unitAt(s, h)).filter((x): x is Unit => !!x && x.owner !== u.owner && x.id !== t.id) : []
    damageUnit(s, t, b.damage, 'ability', effects)
    s.players[u.owner].damageDealt += b.damage
    log(s, u.owner, `${unitName(u)} : Coup de queue sur ${unitName(t)}, ${b.damage} dégâts.`, 'combat')
    for (const x of secondaries) {
      const d = Math.max(1, Math.round(tailStrike(s, u, x).damage / 2))
      damageUnit(s, x, d, 'ability', effects)
      s.players[u.owner].damageDealt += d
    }
    if (t.hp > 0) {
      if (hasPerk(u, 'stunning-tail')) { t.statuses.push({ id: 'stunned', turns: 1 }); effects.push({ kind: 'status', unitId: t.id, status: 'stunned', at: { ...t.pos } }) }
      const dest = pushDestination(s, u.pos, t)
      if (dest) { effects.push({ kind: 'push', unitId: t.id, from: { ...t.pos }, to: dest }); t.pos = dest }
    }
    processDeaths(s, effects, u)
  } else if (isLeapAbility(abilityId)) {
    if (hexDistance(u.pos, t.pos) > card.stats.abilityRange + 1) return fail('Cible trop éloignée.')
    let land = landing && ambushLandings(s, u, t).some(h => hexEq(h, landing)) ? landing : bestAmbushLanding(s, u, t)?.landing
    if (!land) return fail('Aucune case pour bondir.')
    land = { q: land.q, r: land.r }
    const b = ambushStrike(s, u, t, land)
    effects.push({ kind: 'leap', unitId: u.id, from: { ...u.pos }, to: land })
    u.pos = land
    effects.push({ kind: 'ability', unitId: u.id, ability: abilityId, at: { ...land }, targetAt: { ...t.pos } })
    damageUnit(s, t, b.damage, 'ability', effects)
    s.players[u.owner].damageDealt += b.damage
    log(s, u.owner, `${unitName(u)} : ${card.species.active.name} sur ${unitName(t)}, ${b.damage} dégâts.`, 'combat')
    // Embuscade : saignement avec Griffes lacérantes. Bond prédateur : toujours ; Blessures profondes traverse le Cuir épais.
    const bleeds = abilityId === 'pounce' ? (!hasPerk(t, 'thick-hide') || hasPerk(u, 'deep-wounds')) : (hasPerk(u, 'bleeding-ambush') && !hasPerk(t, 'thick-hide'))
    if (t.hp > 0 && bleeds) {
      t.statuses = [...t.statuses.filter(x => x.id !== 'bleeding'), { id: 'bleeding', turns: 2 }]
      effects.push({ kind: 'status', unitId: t.id, status: 'bleeding', at: { ...t.pos } })
    }
    const killed = t.hp <= 0
    processDeaths(s, effects, u)
    if (killed && hasPerk(u, 'apex')) {
      u.cooldown = -1 // becomes 0 below
      u.ap += 1
      log(s, u.owner, `${unitName(u)} Apex : la chasse continue !`, 'combat')
    }
  } else return fail('Capacité inconnue.')
  u.ap -= 1
  u.cooldown = u.cooldown === -1 ? 0 : card.species.active.cooldown
  u.stamina = Math.max(0, u.stamina - RULES.staminaPerAbility)
  u.statuses = [...u.statuses.filter(x => x.id !== 'revealed'), { id: 'revealed', turns: 1 }]
  return { ok: true, effects }
}

function eat(s: GameState, u: Unit, effects: GameEffect[]): ActionResult {
  if (!canEatAt(s, u)) return fail(isCarnivore(u) ? 'Aucune carcasse à portée.' : 'Il faut être sur une prairie de fougères.')
  if (u.hunger >= 100) return fail('Déjà rassasié.')
  if (isCarnivore(u)) {
    const c = carcassNear(s, u.pos)!
    c.carcass!.charges--
    if (c.carcass!.charges <= 0) c.carcass = null
    u.hunger = Math.min(100, u.hunger + RULES.eatCarnivore)
  } else {
    u.hunger = Math.min(100, u.hunger + Math.round(RULES.eatHerbivore * (modifiers(s).foodYield ?? 1)))
  }
  if (u.hp < u.maxHp) { u.hp++; effects.push({ kind: 'heal', at: { ...u.pos }, amount: 1, unitId: u.id }) }
  u.ap -= 1
  effects.push({ kind: 'survival', unitId: u.id, what: 'eat', at: { ...u.pos } })
  log(s, u.owner, `${unitName(u)} se nourrit (faim ${u.hunger} %).`, 'survival')
  return { ok: true, effects }
}

function drink(s: GameState, u: Unit, effects: GameEffect[]): ActionResult {
  if (!canDrinkAt(s, u.pos)) return fail('Aucune rivière à portée.')
  if (u.thirst >= 100) return fail('Déjà désaltéré.')
  u.thirst = Math.min(100, u.thirst + RULES.drinkAmount)
  u.ap -= 1
  effects.push({ kind: 'survival', unitId: u.id, what: 'drink', at: { ...u.pos } })
  log(s, u.owner, `${unitName(u)} s'abreuve (hydratation ${u.thirst} %).`, 'survival')
  return { ok: true, effects }
}

function rest(s: GameState, u: Unit, effects: GameEffect[]): ActionResult {
  u.stamina = Math.min(100, u.stamina + RULES.restStamina)
  if (u.hp < u.maxHp && u.hunger > RULES.lowThreshold && u.thirst > RULES.lowThreshold) { u.hp++; effects.push({ kind: 'heal', at: { ...u.pos }, amount: 1, unitId: u.id }) }
  if (hasPerk(u, 'shell-guard')) u.statuses = [...u.statuses.filter(x => x.id !== 'fortified'), { id: 'fortified', turns: 1 }]
  u.ap -= 1
  effects.push({ kind: 'survival', unitId: u.id, what: 'rest', at: { ...u.pos } })
  log(s, u.owner, `${unitName(u)} se repose (endurance ${u.stamina} %).`, 'survival')
  return { ok: true, effects }
}

function capture(s: GameState, u: Unit, effects: GameEffect[]): ActionResult {
  const c = cellAt(s, u.pos)
  if (!c || c.biome !== 'strategic') return fail('Il faut se tenir sur une zone stratégique.')
  if (c.owner === u.owner) return fail('Zone déjà contrôlée.')
  c.owner = u.owner
  u.ap -= 1
  s.players[u.owner].captures++
  effects.push({ kind: 'capture', at: { q: c.q, r: c.r }, player: u.owner })
  log(s, u.owner, `${s.players[u.owner].name} capture une zone stratégique.`, 'capture')
  return { ok: true, effects }
}

export { visibleCells, redact }
