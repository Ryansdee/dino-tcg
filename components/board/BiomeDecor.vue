<script setup lang="ts">
/** Hand-made SVG decoration for one tile, varied deterministically from its coordinates. */
import type { Cell } from '~/game/engine/types'

const props = defineProps<{ cell: Cell; x: number; y: number }>()
const seed = computed(() => (((props.cell.q * 73856093) ^ (props.cell.r * 19349663)) >>> 0))
const rnd = (i: number) => {
  let t = (seed.value + i * 0x6d2b79f5) >>> 0
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const spots = computed(() => {
  const n = props.cell.biome === 'forest' ? 3 : props.cell.biome === 'plain' ? 4 : props.cell.biome === 'food' ? 4 : 2
  const base = [[-17, -4], [14, -7], [0, 8], [-6, -13], [20, 6], [-20, 8]]
  return Array.from({ length: n }, (_, i) => ({ x: base[i]![0]! + (rnd(i) - 0.5) * 8, y: base[i]![1]! + (rnd(i + 9) - 0.5) * 5, s: 0.8 + rnd(i + 3) * 0.45, d: rnd(i + 5) * 3 }))
    .sort((a, b) => a.y - b.y)
})
</script>

<template>
  <g class="decor" :transform="`translate(${x.toFixed(1)} ${y.toFixed(1)})`">
    <template v-if="cell.biome === 'forest'">
      <g v-for="(p, i) in spots" :key="i" :transform="`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${p.s.toFixed(2)})`">
        <ellipse cx="2" cy="2" rx="11" ry="4" fill="#000" opacity=".35" />
        <rect x="-1.4" y="-6" width="2.8" height="8" fill="#3b2a1a" />
        <g class="sway" :style="{ animationDelay: `-${p.d.toFixed(2)}s` }">
          <path d="M0-30 11-12 6-12 14-2H-14l8-10h-5Z" fill="#1d4a2b" />
          <path d="M0-30 11-12 6-12 14-2H0Z" fill="#163a22" />
          <path d="M0-30-5-21 0-22Z" fill="#3e7d4a" />
          <path d="M-6-12-10-6" stroke="#3e7d4a" stroke-width="1.2" />
        </g>
      </g>
    </template>
    <template v-else-if="cell.biome === 'plain'">
      <g v-for="(p, i) in spots" :key="i" class="sway-soft" :style="{ animationDelay: `-${p.d.toFixed(2)}s` }" :transform="`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${p.s.toFixed(2)})`">
        <path d="M-3 0c0-4-1-6-3-8M0 0c0-5 0-7 1-10M3 0c0-4 1-6 4-7" stroke="#9fbf5e" stroke-width="1.3" fill="none" stroke-linecap="round" />
      </g>
    </template>
    <template v-else-if="cell.biome === 'food'">
      <g v-for="(p, i) in spots" :key="i" class="sway-soft" :style="{ animationDelay: `-${p.d.toFixed(2)}s` }" :transform="`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${p.s.toFixed(2)})`">
        <path d="M0 0C-2-6-1-12 4-17" stroke="#d3dc6a" stroke-width="1.4" fill="none" />
        <path d="M-1-4-6-6M-1-8-6-10M1-11-3-15M0-4 4-7M1-8 5-11M2-12 6-14" stroke="#c4cf4a" stroke-width="1.6" stroke-linecap="round" />
        <path d="M0 0C3-5 7-8 11-8" stroke="#a9b83a" stroke-width="1.2" fill="none" />
      </g>
      <circle cx="-8" cy="6" r="1.8" fill="#e6b84a" /><circle cx="10" cy="-2" r="1.5" fill="#e6b84a" />
    </template>
    <template v-else-if="cell.biome === 'mountain'">
      <g transform="translate(-6 4)">
        <path d="M-16 4-2-24 12 4Z" fill="#8d8576" />
        <path d="M-2-24 12 4H-1Z" fill="#5d574d" />
        <path d="M-2-24-7-14-3-16 0-13 3-17Z" fill="#E8E2CD" opacity=".85" />
      </g>
      <g transform="translate(14 8)">
        <path d="M-11 4-1-15 9 4Z" fill="#7a7366" />
        <path d="M-1-15 9 4H0Z" fill="#4e493f" />
      </g>
    </template>
    <template v-else-if="cell.biome === 'river'">
      <path class="ripple" d="M-24-4c6-3 10 3 16 0s10 3 16 0 8 1 12 0" stroke="#bfe6ec" stroke-opacity=".55" stroke-width="1.3" fill="none" />
      <path class="ripple r2" d="M-18 8c6-3 10 3 16 0s10 3 16 0" stroke="#bfe6ec" stroke-opacity=".4" stroke-width="1.1" fill="none" />
      <ellipse cx="18" cy="-10" rx="4" ry="2" fill="#5a6b4a" /><ellipse cx="-22" cy="10" rx="3" ry="1.6" fill="#5a6b4a" />
    </template>
    <template v-else-if="cell.biome === 'volcanic'">
      <ellipse cx="0" cy="2" rx="22" ry="12" fill="#1a0f0c" />
      <ellipse cx="0" cy="1" rx="17" ry="9" fill="#3a1a10" />
      <ellipse class="crack" cx="0" cy="1" rx="13" ry="6.5" fill="url(#lava-pool)" />
      <path class="crack" d="M-13 1-22-3M12 3 21 7M4-5 8-10M-6 6-9 11" stroke="#ff8a3a" stroke-width="1.6" stroke-linecap="round" />
      <path d="M-24 6l4-3 3 3ZM18-6l3-3 3 3Z" fill="#2b211d" />
      <circle class="smoke" cx="-2" cy="-6" r="5" fill="#6b5f58" />
      <circle class="smoke s2" cx="4" cy="-8" r="4" fill="#6b5f58" />
    </template>
    <template v-else-if="cell.biome === 'nest'">
      <ellipse cx="0" cy="2" rx="22" ry="12" fill="none" stroke="#5a4127" stroke-width="5" />
      <ellipse cx="0" cy="2" rx="22" ry="12" fill="none" stroke="#8a6a43" stroke-width="2" stroke-dasharray="5 3" />
      <ellipse cx="0" cy="3" rx="16" ry="8" fill="#3d2c1a" />
      <g v-for="(e, i) in [[-7, 0], [6, -1], [0, 4]]" :key="i" :transform="`translate(${e[0]} ${e[1]})`">
        <ellipse cx="0" cy="-3" rx="5" ry="6.5" fill="#efe7d2" stroke="#9c8f72" stroke-width=".6" />
        <circle cx="-1.5" cy="-5" r=".9" fill="#a5876a" /><circle cx="1.6" cy="-2" r=".7" fill="#a5876a" />
      </g>
    </template>
    <template v-else-if="cell.biome === 'strategic'">
      <path d="M-24 4-12-6H12L24 4 12 13H-12Z" fill="#2a332c" stroke="#5f6b60" stroke-width="1" />
      <g class="crystal">
        <path d="M0-34 8-16 4 4H-4l-4-20Z" fill="url(#amber-crystal)" stroke="#5a3a10" stroke-width=".8" />
        <path d="M0-34 4 4H-4Z" fill="#fff" opacity=".18" />
      </g>
      <path d="M-14-4-10-20-6-4Z" fill="url(#amber-crystal)" opacity=".85" />
      <path d="M8-2 12-14 16-2Z" fill="url(#amber-crystal)" opacity=".8" />
    </template>
    <g v-if="cell.carcass" transform="translate(10 4)">
      <path d="M-12 0h22" stroke="#e8e2cd" stroke-width="2.4" stroke-linecap="round" />
      <path v-for="i in 4" :key="i" :d="`M${-10 + i * 4.5} 0c-2-5 1-9 5-10`" stroke="#e8e2cd" stroke-width="1.8" fill="none" stroke-linecap="round" />
      <circle cx="13" cy="-1" r="3" fill="#e8e2cd" />
      <circle cx="-12" cy="10" r="4" fill="#5a1b1b" opacity=".6" />
    </g>
  </g>
</template>

<style scoped>
.decor { pointer-events: none }
.sway { transform-box: fill-box; transform-origin: 50% 100%; animation: sway 5s ease-in-out infinite }
.sway-soft { transform-box: fill-box; transform-origin: 50% 100%; animation: sway 3.6s ease-in-out infinite }
.ripple { animation: ripple 3.2s ease-in-out infinite }
.ripple.r2 { animation-delay: -1.6s }
.crack { animation: lava 2.6s ease-in-out infinite }
.smoke { opacity: 0; animation: smoke 4s ease-out infinite; transform-box: fill-box; transform-origin: center }
.smoke.s2 { animation-delay: -2s }
.crystal { animation: hover 3.4s ease-in-out infinite }
@keyframes sway { 0%, 100% { transform: rotate(-2.5deg) } 50% { transform: rotate(2.5deg) } }
@keyframes ripple { 0%, 100% { transform: translateX(-2px); opacity: .4 } 50% { transform: translateX(3px); opacity: 1 } }
@keyframes lava { 0%, 100% { opacity: .55 } 50% { opacity: 1 } }
@keyframes smoke { 0% { opacity: 0; transform: translateY(0) scale(.6) } 25% { opacity: .5 } 100% { opacity: 0; transform: translateY(-26px) scale(1.8) } }
@keyframes hover { 50% { transform: translateY(-2.5px) } }
</style>
