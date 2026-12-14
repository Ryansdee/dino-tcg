<script setup lang="ts">
import { fx } from '~/render/animator'
import { useMatch } from '~/stores/match'
import { getCard } from '~/game/data/species'

const match = useMatch()
</script>

<template>
  <Transition name="banner">
    <div v-if="fx.banner" class="banner" :class="fx.banner.tone">
      <div class="band">
        <h2>{{ fx.banner.title }}</h2>
        <p v-if="fx.banner.sub">{{ fx.banner.sub }}</p>
      </div>
    </div>
  </Transition>
  <Transition name="fade">
    <div v-if="fx.legendary" class="legend">
      <div class="rays" />
      <div class="card"><GameCard :card-id="fx.legendary" /></div>
      <h2>Légendaire</h2>
      <p>{{ getCard(fx.legendary).species.name }} entre sur l'île</p>
    </div>
  </Transition>
  <Transition name="fade">
    <div v-if="match.error" class="toast">{{ match.error }}</div>
  </Transition>
</template>

<style scoped>
.banner { position: absolute; inset: 0; display: grid; place-items: center; pointer-events: none; z-index: 40 }
.band { width: 100%; padding: 18px 0 16px; text-align: center; background: linear-gradient(90deg, transparent, #0B100Ee8 20%, #0B100Ee8 80%, transparent); border-block: 1px solid #D8A84E55 }
.band h2 { font-size: clamp(40px, 6vw, 70px); color: var(--ivory); letter-spacing: .08em; text-shadow: 0 4px 20px #000 }
.band p { margin: 4px 0 0; font: 600 13px 'DM Sans'; letter-spacing: .3em; text-transform: uppercase; color: var(--gold) }
.enemy .band { border-color: #C8494977 } .enemy .band p { color: #e57b7b }
.event .band { border-color: #f0b84e } .event .band h2 { color: #f0c26a }
.banner-enter-active { transition: opacity .3s } .banner-leave-active { transition: opacity .35s }
.banner-enter-active .band { animation: slide .5s cubic-bezier(.2, .9, .3, 1) }
.banner-enter-from, .banner-leave-to { opacity: 0 }
@keyframes slide { from { transform: scaleY(0) } to { transform: scaleY(1) } }
.legend { position: absolute; inset: 0; z-index: 60; display: flex; flex-direction: column; align-items: center; justify-content: center; background: radial-gradient(circle, #3a2a0acc, #000e 70%); pointer-events: none }
.rays { position: absolute; width: 140vmax; height: 140vmax; background: repeating-conic-gradient(from 0deg, #D8A84E22 0 6deg, transparent 6deg 18deg); animation: spin 14s linear infinite; mask-image: radial-gradient(circle, #000 10%, transparent 55%) }
.legend .card { width: min(260px, 50vw); animation: pop .9s cubic-bezier(.2, 1.4, .4, 1) both; filter: drop-shadow(0 0 40px #D8A84Ecc) }
.legend h2 { margin-top: 22px; font-size: clamp(36px, 6vw, 64px); color: #f6d68a; letter-spacing: .3em; text-shadow: 0 0 30px #D8A84E }
.legend p { color: var(--ivory); letter-spacing: .2em; text-transform: uppercase; font-size: 13px }
@keyframes spin { to { transform: rotate(360deg) } }
@keyframes pop { from { transform: scale(.3) rotateY(180deg); opacity: 0 } to { transform: scale(1) rotateY(0) } }
.toast { position: absolute; left: 50%; top: 92px; translate: -50% 0; z-index: 45; padding: 10px 18px; background: #2a0f0fee; border: 1px solid #C84949; color: #ffd5d0; font-size: 13.5px; clip-path: var(--chamfer-sm) }
</style>
