/**
 * Plateau 3D : passage entre coordonnées axiales, monde three.js et coordonnées 2D de l'animateur.
 * Hexagones « pointe en haut » de rayon 1 ; la rangée r avance vers +Z (vers la caméra du joueur 0).
 */
import type { Axial } from '~/game/core/hex'
import type { BiomeId } from '~/game/data/biomes'
import { HEX_SIZE, ISO } from '~/render/geometry'

export const SQ3 = Math.sqrt(3)
/** Altitude du dessus de chaque terrain (unités monde). */
export const TOP: Record<BiomeId, number> = { plain: 0.3, food: 0.32, forest: 0.34, river: 0.12, mountain: 0.6, volcanic: 0.28, nest: 0.36, strategic: 0.42 }
/** Le socle des cases descend jusque-là. */
export const BOTTOM = -0.55

export function axialToWorld(h: Axial): { x: number; z: number } {
  return { x: SQ3 * (h.q + h.r / 2), z: 1.5 * h.r }
}

export function worldToAxial(x: number, z: number): Axial {
  const r = z / 1.5
  const q = x / SQ3 - r / 2
  // arrondi cubique
  let rq = Math.round(q), rr = Math.round(r)
  const rs = Math.round(-q - r)
  const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - (-q - r))
  if (dq > dr && dq > ds) rq = -rr - rs
  else if (dr > ds) rr = -rq - rs
  return { q: rq || 0, r: rr || 0 }
}

/**
 * L'animateur (render/animator.ts) travaille dans le repère 2D du plateau SVG : x, y en pixels,
 * y écrasé (ISO) et décalé par le relief. On inverse cette projection.
 */
export function fxToWorld(x: number, y: number, elevationPx: (h: Axial) => number): { x: number; z: number } {
  const wx = x / HEX_SIZE
  const guess = worldToAxial(wx, y / (HEX_SIZE * ISO))
  return { x: wx, z: (y + elevationPx(guess)) / (HEX_SIZE * ISO) }
}

/** Petit hachage déterministe pour placer les décors toujours au même endroit. */
export function hash(q: number, r: number, salt = 0): number {
  let h = (q * 374761393 + r * 668265263 + salt * 2147483647) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}
