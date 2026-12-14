/** Board projection: pointy-top hexes, slightly squashed vertically for a tabletop/isometric look. */
import { type Axial, hexagonOfRadius } from '~/game/core/hex'
import { RULES } from '~/game/rules/constants'

export const HEX_SIZE = 50
export const ISO = 0.68          // vertical squash
export const TILE_DEPTH = 13     // visible thickness of a tile

/** Terrain relief (px). The board registers a lookup so every layer (tiles, tokens, FX) agrees. */
let elevationOf: (h: Axial) => number = () => 0
export function setElevationLookup(fn: (h: Axial) => number) { elevationOf = fn }
export const BIOME_ELEVATION: Record<string, number> = { mountain: 11, forest: 3, volcanic: 2, river: -5, nest: 1, strategic: 4 }

export function hexCenter(h: Axial): { x: number; y: number } {
  return { x: HEX_SIZE * Math.sqrt(3) * (h.q + h.r / 2), y: HEX_SIZE * 1.5 * h.r * ISO - elevationOf(h) }
}

/** Corner i of a pointy-top hex (i = 0 is upper-right), already squashed. */
export function corner(cx: number, cy: number, i: number, size = HEX_SIZE) {
  const a = (Math.PI / 180) * (60 * i - 30)
  return { x: cx + size * Math.cos(a), y: cy + size * Math.sin(a) * ISO }
}

export function hexPoints(cx: number, cy: number, size = HEX_SIZE): string {
  return Array.from({ length: 6 }, (_, i) => corner(cx, cy, i, size)).map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
}

/** Side skirt of a tile: right-upper, right-lower, bottom, left-lower, left-upper corners extruded down. */
export function skirtPoints(cx: number, cy: number, depth = TILE_DEPTH, size = HEX_SIZE): string {
  const top = [0, 1, 2, 3].map(i => corner(cx, cy, i, size))
  const bottom = [...top].reverse().map(p => ({ x: p.x, y: p.y + depth }))
  return [...top, ...bottom].map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
}

export const BOARD_HEXES = hexagonOfRadius(RULES.boardRadius)

export function boardBounds(margin = 80) {
  const pts = BOARD_HEXES.map(hexCenter)
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y)
  const minX = Math.min(...xs) - HEX_SIZE - margin, maxX = Math.max(...xs) + HEX_SIZE + margin
  const minY = Math.min(...ys) - HEX_SIZE - margin, maxY = Math.max(...ys) + HEX_SIZE + TILE_DEPTH + margin
  return { minX, minY, width: maxX - minX, height: maxY - minY }
}
