/**
 * Procedural, seeded, point-symmetric island generation.
 * Every feature placed at (q, r) is mirrored at (-q, -r), so both players get
 * exactly the same resources, distances and choke points.
 */
import { type Axial, hexagonOfRadius, hexKey, hexDistance, hexLength, hexNeg, neighbors, aStar } from '../core/hex'
import { Rng } from '../core/rng'
import type { Cell, PlayerId } from '../engine/types'
import type { BiomeId } from '../data/biomes'
import { BIOMES } from '../data/biomes'
import { RULES } from '../rules/constants'

export const NESTS: [Axial, Axial] = [{ q: -2, r: 4 }, { q: 2, r: -4 }]

export interface GeneratedBoard { cells: Record<string, Cell>; attempts: number }

export function generateBoard(seed: string): GeneratedBoard {
  for (let attempt = 0; attempt < 40; attempt++) {
    const rng = Rng.from(`${seed}#${attempt}`)
    const cells = tryGenerate(rng)
    if (cells && validate(cells)) return { cells, attempts: attempt + 1 }
  }
  // Extremely unlikely fallback: a plain symmetric board is always valid.
  const rng = Rng.from(seed)
  return { cells: tryGenerate(rng, true)!, attempts: -1 }
}

function tryGenerate(rng: Rng, minimal = false): Record<string, Cell> | null {
  const radius = RULES.boardRadius
  const all = hexagonOfRadius(radius)
  const cells: Record<string, Cell> = {}
  for (const h of all) cells[hexKey(h)] = { q: h.q, r: h.r, biome: 'plain' }
  const get = (h: Axial) => cells[hexKey(h)]
  const reserved = new Set<string>()
  const reserve = (h: Axial) => { reserved.add(hexKey(h)); reserved.add(hexKey(hexNeg(h))) }
  const setPair = (h: Axial, biome: BiomeId) => {
    for (const x of [h, hexNeg(h)]) { const c = get(x); if (c) c.biome = biome }
    reserve(h)
  }
  const free = (h: Axial) => !!get(h) && !reserved.has(hexKey(h)) && hexLength(h) > 0

  // Nests and their surroundings
  NESTS.forEach((n, i) => {
    const c = get(n)!; c.biome = 'nest'; c.nestOf = i as PlayerId
    reserved.add(hexKey(n))
    for (const nb of neighbors(n)) if (get(nb)) reserved.add(hexKey(nb))
  })

  // Strategic zones: centre + one mirrored flank pair
  const centre = get({ q: 0, r: 0 })!; centre.biome = 'strategic'; centre.owner = null; reserved.add('0,0')
  const flankCandidates = all.filter(h => hexLength(h) === 3 && Math.abs(hexDistance(h, NESTS[0]) - hexDistance(h, NESTS[1])) <= 2 && free(h) && h.q > 0)
  const flank = rng.pick(flankCandidates)
  setPair(flank, 'strategic'); get(flank)!.owner = null; get(hexNeg(flank))!.owner = null
  for (const nb of neighbors({ q: 0, r: 0 })) reserved.add(hexKey(nb)) // keep centre approachable

  if (minimal) return cells

  // River: walk from an outer flank towards the centre, mirrored to cross the island
  const startCandidates = all.filter(h => hexLength(h) === radius && free(h) && Math.abs(hexDistance(h, NESTS[0]) - hexDistance(h, NESTS[1])) <= 2)
  let cur = rng.pick(startCandidates)
  const river: Axial[] = [cur]
  for (let i = 0; i < 6 && hexLength(cur) > 2; i++) {
    const opts = neighbors(cur).filter(n => get(n) && hexLength(n) < hexLength(cur) && free(n) && !river.some(x => x.q === n.q && x.r === n.r))
    if (!opts.length) break
    cur = rng.pick(opts)
    river.push(cur)
  }
  for (const h of river) setPair(h, 'river')

  // Mountains: two mirrored ridges of 2
  placeClusters(rng, all, free, setPair, 'mountain', 2, 2, h => hexLength(h) >= 2)
  // Forests: three mirrored groves of 2-3 (one near each nest for early cover)
  placeClusters(rng, all, free, setPair, 'forest', 1, 3, h => hexDistance(h, NESTS[0]) >= 2 && hexDistance(h, NESTS[0]) <= 4)
  placeClusters(rng, all, free, setPair, 'forest', 2, 2, h => hexLength(h) >= 1)
  // Food: three mirrored fern meadows, within reach of each nest
  for (let i = 0; i < 3; i++) {
    const opts = all.filter(h => free(h) && hexDistance(h, NESTS[0]) >= 2 && hexDistance(h, NESTS[0]) <= 5)
    if (!opts.length) return null
    setPair(rng.pick(opts), 'food')
  }
  // Volcanic vents near the outer edge, away from nests
  const lavaOpts = all.filter(h => free(h) && hexLength(h) >= 3 && hexDistance(h, NESTS[0]) >= 3 && hexDistance(h, NESTS[1]) >= 3)
  if (lavaOpts.length) setPair(rng.pick(lavaOpts), 'volcanic')
  // Initial carcasses (on plains) so carnivores have food from turn 1
  for (let i = 0; i < 2; i++) {
    const opts = all.filter(h => free(h) && get(h)!.biome === 'plain' && hexDistance(h, NESTS[0]) >= 2 && hexDistance(h, NESTS[0]) <= 4)
    if (!opts.length) return null
    const h = rng.pick(opts)
    for (const x of [h, hexNeg(h)]) get(x)!.carcass = { charges: RULES.initialCarcassCharges, expires: null }
    reserve(h)
  }
  return cells
}

function placeClusters(rng: Rng, all: Axial[], free: (h: Axial) => boolean, setPair: (h: Axial, b: BiomeId) => void, biome: BiomeId, count: number, size: number, where: (h: Axial) => boolean) {
  for (let i = 0; i < count; i++) {
    const opts = all.filter(h => free(h) && where(h))
    if (!opts.length) return
    let h = rng.pick(opts)
    setPair(h, biome)
    for (let s = 1; s < size; s++) {
      const next = neighbors(h).filter(n => free(n))
      if (!next.length) break
      h = rng.pick(next)
      setPair(h, biome)
    }
  }
}

/** Fairness checks: symmetric, 61 cells, nests connected, resources reachable on both sides. */
export function validate(cells: Record<string, Cell>): boolean {
  const list = Object.values(cells)
  if (list.length !== 61) return false
  for (const c of list) {
    const m = cells[hexKey(hexNeg(c))]
    if (!m || m.biome !== c.biome || !!m.carcass !== !!c.carcass) return false
  }
  const cost = (h: Axial) => { const c = cells[hexKey(h)]; return c ? BIOMES[c.biome].moveCost : Infinity }
  const path = aStar(NESTS[0], NESTS[1], cost)
  if (!path || path.cost > 14) return false
  for (const nest of NESTS) {
    const near = (pred: (c: Cell) => boolean) => list.some(c => pred(c) && hexDistance(c, nest) <= 5)
    if (!near(c => c.biome === 'food') || !near(c => !!c.carcass) || !near(c => c.biome === 'river')) return false
  }
  return list.filter(c => c.biome === 'strategic').length === RULES.strategicZones
}
