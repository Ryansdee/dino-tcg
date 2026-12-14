<script setup lang="ts">
/** A dinosaur pawn: stone disc with team rim, silhouette, rarity gem, health bar and status pips. */
import type { Unit } from '~/game/engine/types'
import { getCard } from '~/game/data/species'
import { RARITY } from '~/game/data/rarities'
import { RULES } from '~/game/rules/constants'
import { SILHOUETTES } from '~/render/silhouettes'

const props = defineProps<{ unit: Unit; x: number; y: number; lift?: number; scale?: number; mine: boolean; selected?: boolean; showAp?: boolean; concealed?: boolean; sun: number; ghost?: boolean }>()
const card = computed(() => getCard(props.unit.cardId))
const sil = computed(() => SILHOUETTES[card.value.species.silhouette] ?? SILHOUETTES.generic!)
const rim = computed(() => (props.mine ? '#38B982' : '#C84949'))
const gem = computed(() => RARITY[card.value.rarity].color)
const hpFrac = computed(() => Math.max(0, props.unit.hp) / props.unit.maxHp)
const hpColor = computed(() => (hpFrac.value > 0.6 ? '#4fd08f' : hpFrac.value > 0.3 ? '#e0b44c' : '#e05252'))
const flip = computed(() => (props.unit.owner === 1 ? -1 : 1))
const statuses = computed(() => {
  const out: { id: string; color: string }[] = []
  for (const s of props.unit.statuses) {
    if (s.id === 'stunned') out.push({ id: 'stun', color: '#e0c84c' })
    if (s.id === 'bleeding') out.push({ id: 'bleed', color: '#e05252' })
    if (s.id === 'fortified') out.push({ id: 'fortified', color: '#7fb6e8' })
  }
  if (props.unit.hunger < RULES.lowThreshold) out.push({ id: 'hunger', color: '#e08a4c' })
  if (props.unit.thirst < RULES.lowThreshold) out.push({ id: 'thirst', color: '#5fb5e8' })
  if (props.unit.mutated) out.push({ id: 'mutation', color: '#D8A84E' })
  return out
})
const legendary = computed(() => card.value.rarity === 'legendary')
const shadowDx = computed(() => Math.cos(props.sun) * 7)
const W = 50
</script>

<template>
  <g class="token" :class="{ selected, mine, concealed, ghost, legendary }" :transform="`translate(${x.toFixed(1)} ${y.toFixed(1)})`">
    <ellipse class="shadow" :cx="shadowDx" :cy="8 + (lift ?? 0) * 0.15" :rx="30 - (lift ?? 0) * 0.15" :ry="12 - (lift ?? 0) * 0.08" />
    <g :transform="`translate(0 ${-(lift ?? 0)}) scale(${scale ?? 1})`">
      <ellipse v-if="selected" class="sel-ring" cx="0" cy="0" rx="36" ry="24" />
      <!-- disc body -->
      <ellipse cx="0" cy="4" rx="28" ry="18" fill="#0b0f0d" />
      <ellipse cx="0" cy="0" rx="28" ry="18" :fill="rim" />
      <ellipse cx="0" cy="-1.5" rx="24.5" ry="15.5" fill="url(#token-stone)" />
      <ellipse cx="0" cy="-1.5" rx="24.5" ry="15.5" fill="none" stroke="#000" stroke-opacity=".5" />
      <ellipse v-if="legendary" cx="0" cy="-1.5" rx="26.5" ry="17" fill="none" stroke="#D8A84E" stroke-width="1.6" class="legend-ring" />
      <!-- standing figure -->
      <g :transform="`translate(0 -15) scale(${0.54 * flip} 0.54) translate(-50 -30)`">
        <path :d="sil.body" fill="#E8E2CD" stroke="#0b0f0d" stroke-width="3" stroke-linejoin="round" />
        <path v-if="sil.details" :d="sil.details" fill="none" stroke="#0b0f0d" stroke-width="2.2" stroke-linecap="round" />
        <circle :cx="sil.eye[0]" :cy="sil.eye[1]" r="1.8" :fill="mine ? '#0b5' : '#c22'" />
      </g>
      <!-- rarity gem -->
      <path :d="`M0 11 4.5 14.5 0 18 -4.5 14.5Z`" :fill="gem" stroke="#000" stroke-width=".8" />
      <!-- health -->
      <g :transform="`translate(${-W / 2} -50)`">
        <rect :width="W" height="6" fill="#000c" stroke="#ffffff22" stroke-width=".6" />
        <rect x=".8" y=".8" :width="W - 1.6" height="4.4" :fill="hpColor" class="hp" :style="{ transform: `scaleX(${hpFrac})` }" />
        <text :x="W + 4" y="5.8" class="hp-num">{{ unit.hp }}</text>
      </g>
      <!-- action points -->
      <g v-if="showAp" transform="translate(0 25)">
        <path v-for="i in RULES.actionPoints" :key="i" :d="`M${(i - 1.5) * 9} -3 l3 3 -3 3 -3 -3Z`" :class="['ap', { on: unit.ap >= i }]" />
      </g>
      <!-- statuses -->
      <g transform="translate(-30 -34)">
        <g v-for="(s, i) in statuses" :key="s.id" :transform="`translate(${i * 11} 0)`">
          <circle r="5" :fill="s.color" stroke="#000" stroke-width=".8" />
        </g>
      </g>
      <g v-if="concealed" transform="translate(26 -34)">
        <circle r="6" fill="#183C2D" stroke="#38B982" stroke-width="1" />
        <path d="M-3 2c0-3 2-5 6-5 0 3-2 5-6 5Z" fill="#38B982" />
      </g>
    </g>
  </g>
</template>

<style scoped>
.token { transition: opacity .3s }
.token.ghost { pointer-events: none }
.shadow { fill: #000; opacity: .42; filter: blur(2px) }
.hp { transform-box: fill-box; transform-origin: left center; transition: transform .6s cubic-bezier(.2, .8, .2, 1), fill .4s }
.hp-num { font: 700 9px 'Barlow Condensed', sans-serif; fill: #E8E2CD; paint-order: stroke; stroke: #000; stroke-width: 2.5px }
.ap { fill: #0008; stroke: #D8A84E88; stroke-width: .8 }
.ap.on { fill: #D8A84E }
.sel-ring { fill: none; stroke: #D8A84E; stroke-width: 2.2; stroke-dasharray: 6 4; animation: spin 6s linear infinite; transform-box: fill-box; transform-origin: center }
.concealed { opacity: .8 }
.legend-ring { animation: glow 2.4s ease-in-out infinite }
@keyframes spin { to { transform: rotate(360deg) } }
@keyframes glow { 50% { stroke-opacity: .3 } }
</style>
