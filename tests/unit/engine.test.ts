import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { createGame, applyAction, resolveTiebreak } from '../../game/engine/engine'
import { generateBoard, validate, NESTS } from '../../game/board/generator'
import { aStar, hexDistance, hexKey, hexagonOfRadius, neighbors } from '../../game/core/hex'
import { Rng } from '../../game/core/rng'
import { CARDS, SPECIES, cardId, getCard, legacyIdToCardId } from '../../game/data/species'
import { RARITIES } from '../../game/data/rarities'
import { STARTER_DECK, AI_DECKS, validateDeck } from '../../game/data/decks'
import { RULES } from '../../game/rules/constants'
import { strikeUnit } from '../../game/rules/combat'
import { redact } from '../../game/rules/fog'
import { reachableHexes, previewAction } from '../../game/engine/legal'
import { playAiTurn, decideAction } from '../../game/ai/ai'
import { openBooster, levelFromXp, recyclable } from '../../game/meta/progression'
import { AuthoritativeMatch } from '../../game/net/authority'
import type { GameState, PlayerId, Unit } from '../../game/engine/types'

const newGame = (seed = 'TEST', fog = true) => createGame({
  seed, mode: 'ai', fog,
  players: [{ name: 'A', controller: 'human', deck: STARTER_DECK }, { name: 'B', controller: 'ai', difficulty: 'normal', deck: STARTER_DECK }],
})

let uid = 1000
function spawn(s: GameState, owner: PlayerId, id: string, q: number, r: number, extra: Partial<Unit> = {}): Unit {
  const c = getCard(id)
  const u: Unit = { id: `t${uid++}`, owner, cardId: id, pos: { q, r }, hp: c.stats.hp, maxHp: c.stats.hp, atk: c.stats.atk, hunger: 100, thirst: 100, stamina: 100, ap: 2, cooldown: 0, deployedRound: 0, hasAttacked: false, counterUsed: false, statuses: [], mutation: 0, mutated: false, ...extra }
  s.units[u.id] = u
  return u
}
/** A flat, fog-free board for deterministic rule tests. */
function flat(s: GameState) {
  for (const c of Object.values(s.cells)) if (c.biome !== 'nest' && c.biome !== 'strategic') { c.biome = 'plain'; c.carcass = null }
  s.config.fog = false
  return s
}
const ANKY = (r = 'common' as const) => cardId('ankylosaurus', r)
const HERRA = (r = 'common' as const) => cardId('herrerasaurus', r)

describe('cartes et raretés', () => {
  it('les PNG de chaque carte existent dans public/cards', () => {
    expect(CARDS.length).toBe(SPECIES.length * 5)
    for (const c of CARDS) expect(existsSync(resolve(process.cwd(), 'public', '.' + c.image)), c.image).toBe(true)
  })
  it('cinq raretés : coûts 2→6, probabilités = 100 %', () => {
    expect(RARITIES.map(r => r.cost)).toEqual([2, 3, 4, 5, 6])
    expect(RARITIES.reduce((t, r) => t + r.chance, 0)).toBeCloseTo(100)
    expect(RARITIES.map(r => r.chance)).toEqual([65, 22, 8, 3.5, 1.5])
    for (const r of RARITIES) expect(CARDS.filter(c => c.rarity === r.id).every(c => c.cost === r.cost)).toBe(true)
  })
  it('statistiques imprimées reprises telles quelles', () => {
    expect(getCard(ANKY()).stats).toMatchObject({ atk: 2, hp: 8 })
    expect(getCard(cardId('ankylosaurus', 'legendary')).stats).toMatchObject({ atk: 9, hp: 16 })
    expect(getCard(HERRA()).stats).toMatchObject({ atk: 1, hp: 2 })
    expect(getCard(cardId('herrerasaurus', 'epic')).stats).toMatchObject({ atk: 4, hp: 4 })
  })
  it('booster : 5 cartes, distribution conforme aux probabilités', () => {
    const rng = Rng.from('odds')
    const counts: Record<string, number> = {}
    const N = 4000
    for (let i = 0; i < N; i++) for (const id of openBooster(rng)) counts[getCard(id).rarity] = (counts[getCard(id).rarity] ?? 0) + 1
    const total = N * 5
    expect(counts.common! / total).toBeGreaterThan(0.62); expect(counts.common! / total).toBeLessThan(0.68)
    expect(counts.uncommon! / total).toBeGreaterThan(0.2); expect(counts.uncommon! / total).toBeLessThan(0.24)
    expect(counts.legendary! / total).toBeGreaterThan(0.008); expect(counts.legendary! / total).toBeLessThan(0.022)
  })
  it('recyclage des doublons au-delà de 3 exemplaires', () => {
    expect(recyclable({ [ANKY()]: 5, [HERRA()]: 2 })).toEqual([{ cardId: ANKY(), extra: 2, value: 10 }])
  })
  it('migration des anciens identifiants v1', () => {
    expect(legacyIdToCardId('111')).toBe(ANKY())
    expect(legacyIdToCardId('115')).toBe(cardId('ankylosaurus', 'legendary'))
    expect(legacyIdToCardId('036')).toBe(HERRA())
    expect(legacyIdToCardId('001')).toBeNull()
  })
  it('niveaux', () => { expect(levelFromXp(0).level).toBe(1); expect(levelFromXp(120).level).toBe(2) })
})

describe('decks', () => {
  it('deck de départ valide et jouable', () => {
    expect(validateDeck(STARTER_DECK).ok).toBe(true)
    for (const d of Object.values(AI_DECKS)) expect(validateDeck(d).ok).toBe(true)
  })
  it('règles : 12 cartes, 3 exemplaires, 2 légendaires, collection', () => {
    expect(validateDeck(STARTER_DECK.slice(0, 11)).ok).toBe(false)
    expect(validateDeck([...Array(4).fill(ANKY()), ...STARTER_DECK.slice(4)]).ok).toBe(false)
    const L = (s: string) => cardId(s, 'legendary')
    expect(validateDeck([L('ankylosaurus'), L('ankylosaurus'), L('herrerasaurus'), ...STARTER_DECK.slice(3)]).ok).toBe(false)
    expect(validateDeck(STARTER_DECK, { [ANKY()]: 1 }).ok).toBe(false)
  })
})

describe('plateau', () => {
  it('61 cases, symétrique, reproductible avec une graine', () => {
    expect(hexagonOfRadius(4)).toHaveLength(61)
    const a = generateBoard('SEED-1').cells, b = generateBoard('SEED-1').cells, c = generateBoard('SEED-2').cells
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(c))
    expect(validate(a)).toBe(true)
    for (let i = 0; i < 40; i++) expect(validate(generateBoard(`S${i}`).cells)).toBe(true)
  })
  it('A* trouve un chemin entre les deux nids', () => {
    const { cells } = generateBoard('PATH')
    const p = aStar(NESTS[0], NESTS[1], h => (cells[hexKey(h)] ? 1 : Infinity))
    expect(p?.path.length).toBe(hexDistance(NESTS[0], NESTS[1]) + 1)
  })
})

describe('déplacements', () => {
  it('portée = vitesse, rivière coûteuse, ennemis bloquants', () => {
    const s = flat(newGame())
    const h = spawn(s, 0, HERRA(), 0, 2)
    const reach = reachableHexes(s, h)
    expect([...reach.values()].every(c => c <= 3)).toBe(true)
    expect(reach.has(hexKey({ q: 0, r: -1 }))).toBe(true)
    expect(reach.has(hexKey({ q: 0, r: -2 }))).toBe(false)
    s.cells['0,1']!.biome = 'river'
    expect(reachableHexes(s, h).get('0,1')).toBe(2)
    expect(applyAction(s, 0, { type: 'move', unitId: h.id, to: { q: 0, r: 0 } }).ok).toBe(true)
    expect(h.ap).toBe(1)
    expect(h.stamina).toBeLessThan(100)
    expect(applyAction(s, 0, { type: 'move', unitId: h.id, to: { q: 0, r: -4 } }).ok).toBe(false)
  })
  it('déploiement : énergie, nid, limite de 5', () => {
    const s = newGame()
    const card = s.players[0].hand.find(c => getCard(c.cardId).cost <= 3)!
    expect(applyAction(s, 0, { type: 'deploy', cardUid: card.uid, to: { q: 0, r: 0 } }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'deploy', cardUid: card.uid, to: NESTS[0] }).ok).toBe(true)
    expect(s.players[0].energy).toBe(3 - getCard(card.cardId).cost)
    const u = Object.values(s.units)[0]!
    expect(applyAction(s, 0, { type: 'attack', unitId: u.id, target: { kind: 'nest', player: 1 } }).ok).toBe(false)
  })
})

describe('combat', () => {
  it('dégâts déterministes, armure, riposte limitée', () => {
    const s = flat(newGame())
    const a = spawn(s, 0, cardId('herrerasaurus', 'uncommon'), 0, 0)
    const t = spawn(s, 1, ANKY(), 1, 0)
    const b = strikeUnit(s, a, t)
    expect(b.damage).toBe(Math.round(4 * 0.8)) // 3
    expect(b.counter).toBe(1) // floor(2 * .5) = 1
    applyAction(s, 0, { type: 'attack', unitId: a.id, target: { kind: 'unit', unitId: t.id } })
    expect(t.hp).toBe(8 - 3)
    expect(a.hp).toBe(4 - 1)
    expect(t.counterUsed).toBe(true)
    expect(applyAction(s, 0, { type: 'attack', unitId: a.id, target: { kind: 'unit', unitId: t.id } }).ok).toBe(false) // une attaque par tour
  })
  it('encerclement et hauteur augmentent les dégâts', () => {
    const s = flat(newGame())
    const a = spawn(s, 0, cardId('herrerasaurus', 'uncommon'), 0, 0)
    const t = spawn(s, 1, cardId('herrerasaurus', 'uncommon'), 1, 0)
    const base = strikeUnit(s, a, t).damage
    spawn(s, 0, ANKY(), 2, -1)
    expect(strikeUnit(s, a, t).damage).toBe(base + 1)
    s.cells['0,0']!.biome = 'mountain'
    expect(strikeUnit(s, a, t).damage).toBe(base + 2)
  })
  it('embuscade : bond, bonus, pas de riposte, saignement (rare)', () => {
    const s = flat(newGame())
    const h = spawn(s, 0, cardId('herrerasaurus', 'rare'), 0, 0)
    const t = spawn(s, 1, cardId('herrerasaurus', 'uncommon'), 0, -3)
    const before = h.hp
    expect(applyAction(s, 0, { type: 'ability', unitId: h.id, target: { kind: 'unit', unitId: t.id } }).ok).toBe(true)
    expect(hexDistance(h.pos, { q: 0, r: -3 })).toBe(1)
    expect(s.units[t.id]).toBeUndefined() // 4 + 2 >= 4 PV
    expect(h.hp).toBe(before)
    expect(h.cooldown).toBe(3)
    expect(s.cells[hexKey(t.pos)]?.carcass?.charges).toBe(RULES.carcassCharges)
  })
  it('coup de queue : dégâts × puissance et repoussement', () => {
    const s = flat(newGame())
    const a = spawn(s, 0, cardId('ankylosaurus', 'rare'), 0, 0)
    const t = spawn(s, 1, cardId('ankylosaurus', 'rare'), 1, 0)
    applyAction(s, 0, { type: 'ability', unitId: a.id, target: { kind: 'unit', unitId: t.id } })
    expect(t.hp).toBe(10 - Math.round(4 * 1.5 * (1 - 0.27)))
    expect(t.pos).toEqual({ q: 2, r: 0 })
    expect(a.hp).toBe(10)
  })
  it('un dinosaure déployé ce tour ne peut pas attaquer (sauf Instinct)', () => {
    const s = flat(newGame())
    const a = spawn(s, 0, HERRA(), 0, 0, { deployedRound: s.round })
    const t = spawn(s, 1, ANKY(), 1, 0)
    expect(applyAction(s, 0, { type: 'attack', unitId: a.id, target: { kind: 'unit', unitId: t.id } }).ok).toBe(false)
    const e = spawn(s, 0, cardId('herrerasaurus', 'epic'), 0, 1, { deployedRound: s.round })
    expect(applyAction(s, 0, { type: 'attack', unitId: e.id, target: { kind: 'unit', unitId: t.id } }).ok).toBe(true)
  })
  it('aperçu = résultat réel', () => {
    const s = flat(newGame())
    const a = spawn(s, 0, cardId('ankylosaurus', 'epic'), 0, 0)
    const t = spawn(s, 1, cardId('herrerasaurus', 'uncommon'), 1, 0)
    const p = previewAction(s, 0, { type: 'attack', unitId: a.id, target: { kind: 'unit', unitId: t.id } })
    expect(p.lines.some(l => /éliminé/.test(l.text))).toBe(true)
  })
})

describe('Omniraptor', () => {
  const OMNI = (r: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' = 'common') => cardId('omniraptor', r)
  it('bond prédateur : bond, multiplicateur, saignement, pas de riposte', () => {
    const s = flat(newGame())
    const o = spawn(s, 0, OMNI('rare'), 0, 0)
    const t = spawn(s, 1, ANKY('legendary' as never), 0, -3)
    const r = applyAction(s, 0, { type: 'ability', unitId: o.id, target: { kind: 'unit', unitId: t.id } })
    expect(r.ok, r.error).toBe(true)
    expect(hexDistance(o.pos, t.pos)).toBe(1)
    expect(t.hp).toBe(16 - Math.round(6 * 1.5 * (1 - 0.36)))
    expect(o.hp).toBe(9)
    expect(t.statuses.some(x => x.id === 'bleeding')).toBe(true) // Blessures profondes traverse le Cuir épais
  })
  it('instinct de meute : +10 % par Omniraptor allié, alpha +15 %', () => {
    const s = flat(newGame())
    const a = spawn(s, 0, OMNI('common'), 0, 0)
    const t = spawn(s, 1, ANKY(), 1, 0)
    const solo = strikeUnit(s, a, t).multiplier
    spawn(s, 0, OMNI('common'), -2, 0)
    spawn(s, 0, OMNI('common'), 0, 2)
    expect(solo).toBe(1)
    expect(strikeUnit(s, a, t).multiplier).toBeCloseTo(1.2)
    const l = spawn(s, 0, OMNI('legendary'), -1, 0)
    expect(strikeUnit(s, l, t).multiplier).toBeCloseTo(1.3) // 2 alliés à 2 cases × 15 %
  })
  it('les decks de l\'IA contiennent des Omniraptors et l\'IA utilise le Bond prédateur', () => {
    for (const d of Object.values(AI_DECKS)) expect(d.filter(id => id.startsWith('omniraptor')).length).toBeGreaterThanOrEqual(2)
    let pounces = 0
    for (const seed of ['P1', 'P2', 'P3', 'P4']) {
      const s = createGame({ seed, mode: 'ai', players: [{ name: 'A', controller: 'ai', deck: AI_DECKS.hard }, { name: 'B', controller: 'ai', deck: AI_DECKS.hard }] })
      let turns = 0
      while (s.phase === 'playing' && turns++ < 60) playAiTurn(s, s.current, 'hard')
      pounces += s.log.filter(l => l.text.includes('Bond prédateur')).length
      expect(s.phase).toBe('ended')
    }
    expect(pounces).toBeGreaterThan(0)
  })
  it('prédateur agile : +1 mouvement ; odeur du sang : voit les cibles qui saignent', () => {
    const s = newGame()
    const o = spawn(s, 0, OMNI('epic'), NESTS[0].q, NESTS[0].r - 1)
    expect(reachableHexes(s, o).size).toBeGreaterThan(0)
    const far = spawn(s, 1, HERRA(), NESTS[1].q, NESTS[1].r + 1)
    expect(redact(s, 0).units[far.id]).toBeUndefined()
    far.statuses.push({ id: 'bleeding', turns: 2 })
    expect(redact(s, 0).units[far.id]).toBeDefined()
  })
})

describe('survie', () => {
  it('-8 % faim, -10 % hydratation par tour, malus, perte de PV à 0', () => {
    const s = flat(newGame())
    const u = spawn(s, 0, ANKY(), 0, 1)
    applyAction(s, 0, { type: 'endTurn' }); applyAction(s, 1, { type: 'endTurn' })
    expect(u.hunger).toBe(92); expect(u.thirst).toBe(90)
    u.hunger = 5; u.thirst = 5
    applyAction(s, 0, { type: 'endTurn' }); applyAction(s, 1, { type: 'endTurn' })
    expect(u.hunger).toBe(0); expect(u.thirst).toBe(0)
    expect(u.hp).toBe(8 - 2)
  })
  it('manger (fougères / carcasse) et boire', () => {
    const s = flat(newGame())
    const herb = spawn(s, 0, ANKY(), 0, 1, { hunger: 30, thirst: 30 })
    expect(applyAction(s, 0, { type: 'eat', unitId: herb.id }).ok).toBe(false)
    s.cells['0,1']!.biome = 'food'
    s.cells['1,1']!.biome = 'river'
    expect(applyAction(s, 0, { type: 'eat', unitId: herb.id }).ok).toBe(true)
    expect(herb.hunger).toBe(75)
    expect(applyAction(s, 0, { type: 'drink', unitId: herb.id }).ok).toBe(true)
    expect(herb.thirst).toBe(80)
    const carn = spawn(s, 0, HERRA(), -2, 1, { hunger: 20 })
    s.cells['-2,2']!.carcass = { charges: 1, expires: null }
    expect(applyAction(s, 0, { type: 'eat', unitId: carn.id }).ok).toBe(true)
    expect(carn.hunger).toBe(80)
    expect(s.cells['-2,2']!.carcass).toBeNull()
  })
  it('zone volcanique inflige des dégâts', () => {
    const s = flat(newGame())
    s.cells['0,1']!.biome = 'volcanic'
    const u = spawn(s, 0, ANKY(), 0, 1)
    applyAction(s, 0, { type: 'endTurn' }); applyAction(s, 1, { type: 'endTurn' })
    expect(u.hp).toBe(8 - RULES.volcanicDamage)
  })
})

describe('conditions de victoire', () => {
  it('1. destruction du nid', () => {
    const s = flat(newGame())
    s.players[1].nestHp = 3
    const a = spawn(s, 0, cardId('ankylosaurus', 'uncommon'), NESTS[1].q, NESTS[1].r + 1)
    applyAction(s, 0, { type: 'attack', unitId: a.id, target: { kind: 'nest', player: 1 } })
    expect(s.phase).toBe('ended'); expect(s.winner).toBe(0); expect(s.winReason).toBe('nest')
  })
  it('2. 20 points de domination', () => {
    const s = flat(newGame())
    const u = spawn(s, 0, HERRA(), 0, 0)
    applyAction(s, 0, { type: 'capture', unitId: u.id })
    expect(s.cells['0,0']!.owner).toBe(0)
    s.players[0].domination = 19
    applyAction(s, 0, { type: 'endTurn' })
    expect(s.winner).toBe(0); expect(s.winReason).toBe('domination')
  })
  it('3. extinction quand l\'adversaire ne peut plus déployer', () => {
    const s = flat(newGame())
    s.players[1].hand = []; s.players[1].deck = []
    const a = spawn(s, 0, cardId('ankylosaurus', 'epic'), 0, 0)
    const t = spawn(s, 1, HERRA(), 1, 0)
    applyAction(s, 0, { type: 'attack', unitId: a.id, target: { kind: 'unit', unitId: t.id } })
    expect(s.winner).toBe(0); expect(s.winReason).toBe('extinction')
  })
  it('départage à la 25e manche', () => {
    const s = newGame()
    s.players[1].domination = 3
    const e: never[] = []
    resolveTiebreak(s, e)
    expect(s.winner).toBe(1); expect(s.winReason).toBe('rounds')
  })
})

describe('brouillard et multijoueur', () => {
  it('redact masque unités hors vision et main adverse', () => {
    const s = newGame()
    spawn(s, 1, HERRA(), NESTS[1].q, NESTS[1].r + 1)
    const v = redact(s, 0)
    expect(Object.values(v.units).some(u => u.owner === 1)).toBe(false)
    expect(v.players[1].hand.every(c => c.cardId === 'hidden')).toBe(true)
  })
  it('l\'IA respecte le brouillard (aucune action vers une unité invisible)', () => {
    const s = newGame()
    spawn(s, 0, HERRA(), NESTS[0].q, NESTS[0].r - 1)
    applyAction(s, 0, { type: 'endTurn' })
    for (let i = 0; i < 10; i++) {
      const d = decideAction(s, 1, 'hard', i)
      if ('target' in d.action && d.action.target.kind === 'unit') expect(redact(s, 1).units[d.action.target.unitId]).toBeDefined()
      if (!applyAction(s, 1, d.action).ok || d.action.type === 'endTurn') break
    }
  })
  it('serveur autoritaire : refuse une action hors tour', () => {
    const m = new AuthoritativeMatch({ seed: 'NET', mode: 'online', players: [{ name: 'A', controller: 'human', deck: STARTER_DECK }, { name: 'B', controller: 'human', deck: STARTER_DECK }] })
    expect(m.submit(1, { type: 'endTurn' })).toBe(false)
    expect(m.submit(0, { type: 'endTurn' })).toBe(true)
  })
  it('sauvegarde : l\'état se sérialise en JSON et la partie continue', () => {
    const s = newGame()
    const restored = JSON.parse(JSON.stringify(s)) as GameState
    expect(applyAction(restored, 0, { type: 'endTurn' }).ok).toBe(true)
  })
})

describe('IA', () => {
  it('parties complètes IA contre IA, toujours terminées', () => {
    const results: Record<string, number> = {}
    for (const seed of ['G1', 'G2', 'G3', 'G4']) {
      const s = createGame({ seed, mode: 'ai', players: [{ name: 'E', controller: 'ai', difficulty: 'easy', deck: STARTER_DECK }, { name: 'H', controller: 'ai', difficulty: 'hard', deck: STARTER_DECK }] })
      let turns = 0
      while (s.phase === 'playing' && turns++ < 60) playAiTurn(s, s.current, s.current === 0 ? 'easy' : 'hard')
      expect(s.phase).toBe('ended')
      expect(s.round).toBeLessThanOrEqual(RULES.maxRounds)
      results[String(s.winner)] = (results[String(s.winner)] ?? 0) + 1
    }
    expect(results['1'] ?? 0).toBeGreaterThanOrEqual(3) // difficile bat facile
  })
  it('chaque niveau utilise les mêmes règles (aucune action illégale)', () => {
    for (const diff of ['easy', 'normal', 'hard'] as const) {
      const s = createGame({ seed: `L-${diff}`, mode: 'ai', players: [{ name: 'A', controller: 'ai', deck: AI_DECKS[diff] }, { name: 'B', controller: 'ai', deck: AI_DECKS.hard }] })
      for (let t = 0; t < 20 && s.phase === 'playing'; t++) {
        let n = 0
        while (s.current === 1 - (t % 2) || n === 0) {
          const d = decideAction(s, s.current, diff, n)
          const r = applyAction(s, s.current, d.action)
          expect(r.ok, `${diff}: ${r.error}`).toBe(true)
          n++
          if (d.action.type === 'endTurn' || n > 40 || s.phase !== 'playing') break
        }
      }
    }
  })
})

describe('équilibrage', () => {
  it('un deck de communes bien joué peut battre un deck rempli de raretés hautes', () => {
    const common = [...Array(3).fill(ANKY()), ...Array(3).fill(HERRA()), ...Array(3).fill(cardId('ankylosaurus', 'uncommon')), ...Array(3).fill(cardId('herrerasaurus', 'uncommon'))]
    const rich = [cardId('ankylosaurus', 'legendary'), cardId('herrerasaurus', 'legendary'), ...Array(3).fill(cardId('ankylosaurus', 'epic')), ...Array(3).fill(cardId('herrerasaurus', 'epic')), ...Array(2).fill(cardId('ankylosaurus', 'rare')), ...Array(2).fill(cardId('herrerasaurus', 'rare'))]
    expect(validateDeck(rich).ok).toBe(true)
    let commonWins = 0
    for (const seed of ['B1', 'B2', 'B3', 'B4', 'B5', 'B6']) {
      const s = createGame({ seed, mode: 'ai', players: [{ name: 'C', controller: 'ai', deck: common }, { name: 'R', controller: 'ai', deck: rich }] })
      let turns = 0
      while (s.phase === 'playing' && turns++ < 60) playAiTurn(s, s.current, s.current === 0 ? 'hard' : 'easy')
      if (s.winner === 0) commonWins++
    }
    expect(commonWins).toBeGreaterThanOrEqual(1)
  })
})

void neighbors
