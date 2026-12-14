/** Textures procédurales (canvas) des terrains et de la mer : aucun fichier image à charger. */
import * as THREE from 'three'
import { BIOMES, type BiomeId } from '~/game/data/biomes'

function rng(seed: number) {
  let s = seed >>> 0
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

function canvas(size: number) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  return { c, g: c.getContext('2d')! }
}

function finish(c: HTMLCanvasElement, repeat = 1) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat, repeat)
  t.anisotropy = 4
  return t
}

/** Dessus d'une case : couleur du biome, taches, et un motif propre au terrain. */
export function topTexture(biome: BiomeId): THREE.CanvasTexture {
  const S = 256
  const { c, g } = canvas(S)
  const col = BIOMES[biome].colors
  const r = rng(biome.length * 977 + biome.charCodeAt(0))
  const grad = g.createRadialGradient(S * 0.4, S * 0.35, 10, S / 2, S / 2, S * 0.75)
  grad.addColorStop(0, col.accent); grad.addColorStop(0.55, col.top); grad.addColorStop(1, col.side)
  g.fillStyle = grad; g.fillRect(0, 0, S, S)
  // taches de lumière / d'ombre
  for (let i = 0; i < 70; i++) {
    g.globalAlpha = 0.06 + r() * 0.08
    g.fillStyle = r() > 0.5 ? col.accent : col.side
    g.beginPath(); g.arc(r() * S, r() * S, 6 + r() * 26, 0, Math.PI * 2); g.fill()
  }
  g.globalAlpha = 1
  if (biome === 'plain' || biome === 'food' || biome === 'forest') {
    g.strokeStyle = biome === 'food' ? '#d6dc6a' : '#a9c870'; g.lineWidth = 1.4
    for (let i = 0; i < 260; i++) {
      const x = r() * S, y = r() * S
      g.globalAlpha = 0.15 + r() * 0.25
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y - 4 - r() * 6); g.stroke()
    }
  }
  if (biome === 'mountain' || biome === 'nest') {
    g.strokeStyle = '#000'; g.lineWidth = 1.5
    for (let i = 0; i < 26; i++) {
      g.globalAlpha = 0.12 + r() * 0.15
      let x = r() * S, y = r() * S
      g.beginPath(); g.moveTo(x, y)
      for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 30; g.lineTo(x, y) }
      g.stroke()
    }
  }
  if (biome === 'volcanic') {
    for (let i = 0; i < 90; i++) {
      g.globalAlpha = 0.25 + r() * 0.5
      g.fillStyle = r() > 0.6 ? '#ff7a2e' : '#0b0706'
      g.beginPath(); g.arc(r() * S, r() * S, 1 + r() * 2.5, 0, Math.PI * 2); g.fill()
    }
  }
  if (biome === 'strategic') {
    g.globalAlpha = 0.35; g.strokeStyle = '#e8e2cd'; g.lineWidth = 2
    g.beginPath(); g.arc(S / 2, S / 2, S * 0.32, 0, Math.PI * 2); g.stroke()
  }
  g.globalAlpha = 1
  return finish(c)
}

/** Ondulations claires sur fond transparent : rivières (défilement) et mer. */
export function rippleTexture(stroke: string, alpha: number, seed = 3): THREE.CanvasTexture {
  const S = 256
  const { c, g } = canvas(S)
  const r = rng(seed)
  g.strokeStyle = stroke; g.lineWidth = 2
  for (let i = 0; i < 40; i++) {
    const y = r() * S, x = r() * S, w = 20 + r() * 50
    g.globalAlpha = alpha * (0.4 + r() * 0.6)
    g.beginPath(); g.moveTo(x, y)
    g.bezierCurveTo(x + w * 0.3, y - 4, x + w * 0.6, y + 4, x + w, y)
    g.stroke()
  }
  return finish(c)
}

/** Mer : bleu-vert profond avec des reflets. */
export function seaTexture(): THREE.CanvasTexture {
  const S = 512
  const { c, g } = canvas(S)
  g.fillStyle = '#0d3b3c'; g.fillRect(0, 0, S, S)
  const r = rng(11)
  for (let i = 0; i < 160; i++) {
    const y = r() * S, x = r() * S, w = 30 + r() * 80
    g.globalAlpha = 0.08 + r() * 0.18
    g.strokeStyle = r() > 0.3 ? '#3f8f8a' : '#9fd8e0'; g.lineWidth = 1.5 + r() * 1.5
    g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + w * 0.3, y - 5, x + w * 0.6, y + 5, x + w, y); g.stroke()
  }
  return finish(c, 14)
}
