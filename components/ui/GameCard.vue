<script setup lang="ts">
/** Displays an original card PNG untouched (full image, native 750×1050 ratio) with a rarity aura. */
import { CARD_BY_ID } from '~/game/data/species'
import { RARITY } from '~/game/data/rarities'

const props = withDefaults(defineProps<{ cardId?: string | null; hidden?: boolean; count?: number; dim?: boolean; glow?: boolean; badge?: string }>(), { cardId: null, hidden: false, count: 0, dim: false, glow: true, badge: '' })
const card = computed(() => (props.cardId ? CARD_BY_ID[props.cardId] : undefined))
const rarity = computed(() => (card.value ? RARITY[card.value.rarity] : null))
const failed = ref(false)
watch(() => props.cardId, () => { failed.value = false })
</script>

<template>
  <div class="gcard" :class="[{ hidden: hidden || !card, dim, glow }, card ? 'r-' + card.rarity : '']" :style="{ '--rc': rarity?.color ?? '#D8A84E' }">
    <template v-if="!hidden && card">
      <img v-if="!failed" :src="card.image" :alt="`${card.species.name} — ${rarity!.name}`" draggable="false" loading="lazy" decoding="async" @error="failed = true">
      <div v-else class="missing"><GameIcon name="egg" :size="36" /><strong>{{ card.species.name }}</strong><small>{{ rarity!.name }}</small></div>
      <span v-if="card.rarity === 'legendary'" class="shine" />
      <span v-if="count" class="count">×{{ count }}</span>
      <span v-if="badge" class="badge">{{ badge }}</span>
    </template>
    <template v-else>
      <div class="back">
        <svg viewBox="0 0 100 140" aria-hidden="true">
          <defs>
            <pattern id="cb-scales" width="10" height="9" patternUnits="userSpaceOnUse"><path d="M0 9a5 5 0 0 1 10 0" fill="none" stroke="#D8A84E" stroke-opacity=".14" /></pattern>
          </defs>
          <rect width="100" height="140" fill="url(#cb-scales)" />
          <path d="M50 22 76 37v30L50 82 24 67V37Z" fill="none" stroke="#D8A84E" stroke-width="1.6" />
          <path d="M58 44a11 11 0 1 0 2 13h-8v-4.5h13.5a15.5 15.5 0 1 1-4-12.7Z" fill="#D8A84E" />
          <text x="50" y="104" text-anchor="middle" fill="#E8E2CD" font-family="Barlow Condensed" font-weight="700" font-size="13" letter-spacing="3">GENESIS</text>
          <text x="50" y="116" text-anchor="middle" fill="#D8A84E" font-family="DM Sans" font-size="5" letter-spacing="1.5">SURVIVAL BOARD</text>
        </svg>
      </div>
    </template>
  </div>
</template>

<style scoped>
.gcard { position: relative; aspect-ratio: 750 / 1050; width: 100%; border-radius: 4.5% / 3.2%; background: #070a09; isolation: isolate; transition: transform .25s, box-shadow .25s, filter .25s; user-select: none }
.gcard.glow { box-shadow: 0 0 0 1px color-mix(in srgb, var(--rc), transparent 50%), 0 10px 24px #000a }
.gcard.r-epic.glow { box-shadow: 0 0 0 1px var(--rc), 0 0 18px color-mix(in srgb, var(--rc), transparent 55%), 0 10px 24px #000a }
.gcard.r-legendary.glow { box-shadow: 0 0 0 1px var(--rc), 0 0 26px color-mix(in srgb, var(--rc), transparent 35%), 0 10px 24px #000a }
.gcard img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; border-radius: inherit; pointer-events: none }
.gcard.dim { filter: grayscale(.85) brightness(.55) }
.shine { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; background: linear-gradient(115deg, transparent 35%, #fff3 47%, #ffe7a855 50%, transparent 62%); background-size: 260% 100%; mix-blend-mode: screen; animation: sweep 4.5s ease-in-out infinite }
@keyframes sweep { 0%, 35% { background-position: 130% 0 } 75%, 100% { background-position: -40% 0 } }
.count { position: absolute; right: 6%; bottom: 4%; background: #0B100Ee6; border: 1px solid #D8A84E88; color: #E8E2CD; font: 700 .8em 'Barlow Condensed', sans-serif; padding: .15em .5em; clip-path: polygon(6px 0, 100% 0, 100% 100%, 0 100%, 0 6px) }
.badge { position: absolute; left: 50%; top: -0.6em; translate: -50% 0; background: #38B982; color: #06140d; font: 800 .65em 'Barlow Condensed', sans-serif; letter-spacing: .12em; padding: .2em .6em; white-space: nowrap }
.back { position: absolute; inset: 0; border-radius: inherit; border: 1px solid #D8A84E55; background: radial-gradient(ellipse at 50% 35%, #1d3a2b, #0d1a13 60%, #070b09); overflow: hidden }
.back svg { width: 100%; height: 100% }
.missing { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 6px; color: #D8A84E; border: 1px solid #D8A84E44; border-radius: inherit; font-family: 'Barlow Condensed' }
.missing small { color: #9ba9a1 }
</style>
