/**
 * Hexagonal grid utilities — axial coordinates (q, r), pointy-top orientation.
 * Pure functions, no framework dependency.
 */
export interface Axial { q: number; r: number }

export const DIRECTIONS: readonly Axial[] = [
  { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 },
  { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 },
]

export const hexKey = (h: Axial): string => `${h.q},${h.r}`
export const parseKey = (k: string): Axial => { const [q, r] = k.split(',').map(Number); return { q: q!, r: r! } }
export const hexEq = (a: Axial, b: Axial) => a.q === b.q && a.r === b.r
export const hexAdd = (a: Axial, b: Axial): Axial => ({ q: a.q + b.q, r: a.r + b.r })
export const hexSub = (a: Axial, b: Axial): Axial => ({ q: a.q - b.q, r: a.r - b.r })
export const hexNeg = (a: Axial): Axial => ({ q: -a.q || 0, r: -a.r || 0 })
export const hexDistance = (a: Axial, b: Axial) => {
  const dq = a.q - b.q, dr = a.r - b.r
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2
}
export const hexLength = (a: Axial) => hexDistance(a, { q: 0, r: 0 })
export const neighbors = (h: Axial): Axial[] => DIRECTIONS.map(d => hexAdd(h, d))

/** All hexes of a hexagon-shaped map of given radius (radius 4 => 61 hexes). */
export function hexagonOfRadius(radius: number): Axial[] {
  const out: Axial[] = []
  for (let q = -radius; q <= radius; q++) {
    const r1 = Math.max(-radius, -q - radius), r2 = Math.min(radius, -q + radius)
    for (let r = r1; r <= r2; r++) out.push({ q, r })
  }
  return out
}

export function hexesWithin(center: Axial, range: number): Axial[] {
  const out: Axial[] = []
  for (let dq = -range; dq <= range; dq++) {
    for (let dr = Math.max(-range, -dq - range); dr <= Math.min(range, -dq + range); dr++) out.push({ q: center.q + dq, r: center.r + dr })
  }
  return out
}

/** Direction index from a to adjacent b, or -1. */
export function directionTo(a: Axial, b: Axial): number {
  const d = hexSub(b, a)
  return DIRECTIONS.findIndex(x => x.q === d.q && x.r === d.r)
}

/** Pixel position of hex centre for a pointy-top layout (before any isometric squash). */
export function hexToPixel(h: Axial, size: number): { x: number; y: number } {
  return { x: size * Math.sqrt(3) * (h.q + h.r / 2), y: size * 1.5 * h.r }
}

export interface PathResult { path: Axial[]; cost: number }

/**
 * A* pathfinding on the hex grid.
 * @param cost returns the cost to ENTER a hex, or Infinity if blocked.
 * @param maxCost optional budget; paths over budget are rejected.
 */
export function aStar(start: Axial, goal: Axial, cost: (h: Axial) => number, maxCost = Infinity): PathResult | null {
  const startK = hexKey(start), goalK = hexKey(goal)
  if (startK === goalK) return { path: [start], cost: 0 }
  const open: { k: string; f: number }[] = [{ k: startK, f: hexDistance(start, goal) }]
  const g = new Map<string, number>([[startK, 0]])
  const came = new Map<string, string>()
  const closed = new Set<string>()
  while (open.length) {
    let bi = 0
    for (let i = 1; i < open.length; i++) if (open[i]!.f < open[bi]!.f) bi = i
    const cur = open.splice(bi, 1)[0]!
    if (cur.k === goalK) {
      const path: Axial[] = [parseKey(goalK)]
      let k = goalK
      while (came.has(k)) { k = came.get(k)!; path.unshift(parseKey(k)) }
      return { path, cost: g.get(goalK)! }
    }
    if (closed.has(cur.k)) continue
    closed.add(cur.k)
    const ch = parseKey(cur.k)
    for (const n of neighbors(ch)) {
      const nk = hexKey(n)
      if (closed.has(nk)) continue
      const c = cost(n)
      if (!Number.isFinite(c)) continue
      const ng = g.get(cur.k)! + c
      if (ng > maxCost) continue
      if (ng < (g.get(nk) ?? Infinity)) {
        g.set(nk, ng); came.set(nk, cur.k)
        open.push({ k: nk, f: ng + hexDistance(n, goal) })
      }
    }
  }
  return null
}

/** Dijkstra flood fill: every hex reachable within budget, with its cheapest cost. */
export function reachable(start: Axial, budget: number, cost: (h: Axial) => number, canStop: (h: Axial) => boolean = () => true): Map<string, number> {
  const best = new Map<string, number>([[hexKey(start), 0]])
  const frontier: { h: Axial; c: number }[] = [{ h: start, c: 0 }]
  while (frontier.length) {
    frontier.sort((a, b) => a.c - b.c)
    const { h, c } = frontier.shift()!
    if (c > (best.get(hexKey(h)) ?? Infinity)) continue
    for (const n of neighbors(h)) {
      const step = cost(n)
      if (!Number.isFinite(step)) continue
      const nc = c + step
      if (nc > budget) continue
      const k = hexKey(n)
      if (nc < (best.get(k) ?? Infinity)) { best.set(k, nc); frontier.push({ h: n, c: nc }) }
    }
  }
  best.delete(hexKey(start))
  for (const k of [...best.keys()]) if (!canStop(parseKey(k))) best.delete(k)
  return best
}
