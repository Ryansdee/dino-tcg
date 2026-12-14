<script setup lang="ts">
import gsap from 'gsap'
import { RARITIES, RARITY } from '~/game/data/rarities'
import { getCard } from '~/game/data/species'
import { ECONOMY } from '~/game/meta/progression'
import { useProfile, type PackResult } from '~/stores/profile'
import { audio } from '~/services/audio'

const profile = useProfile()
const pack = ref<PackResult | null>(null)
const revealed = ref<number[]>([])
const opening = ref(false)
const packEl = ref<HTMLElement>()
const flareRarity = ref<string | null>(null)
const canOpen = computed(() => profile.freeBoosterAvailable || profile.amber >= ECONOMY.boosterPrice)

async function open() {
  if (opening.value || !canOpen.value) return
  opening.value = true
  pack.value = null; revealed.value = []
  audio.play('booster')
  if (packEl.value) {
    await gsap.timeline()
      .to(packEl.value, { rotation: -3, x: -4, duration: 0.06, repeat: 9, yoyo: true, ease: 'none' })
      .to(packEl.value, { scale: 1.12, duration: 0.18, ease: 'power2.out' })
      .to(packEl.value, { scale: 0.2, opacity: 0, rotation: 8, duration: 0.3, ease: 'power3.in' })
  }
  pack.value = profile.buyBooster()
  opening.value = false
  await nextTick()
  gsap.fromTo('.pack-grid .pc', { y: -200, opacity: 0, rotation: () => gsap.utils.random(-25, 25), scale: 0.6 }, { y: 0, opacity: 1, rotation: 0, scale: 1, duration: 0.55, stagger: 0.09, ease: 'back.out(1.6)', onStart: () => audio.play('deal') })
}
function reveal(i: number) {
  if (!pack.value || revealed.value.includes(i)) return
  revealed.value.push(i)
  const r = getCard(pack.value.cards[i]!).rarity
  audio.play(r === 'legendary' ? 'legendary' : 'reveal')
  if (r === 'legendary' || r === 'epic') { flareRarity.value = r; setTimeout(() => (flareRarity.value = null), 1600) }
}
function revealAll() { pack.value?.cards.forEach((_, i) => setTimeout(() => reveal(i), i * 160)) }
function reset() { pack.value = null; revealed.value = []; if (packEl.value) gsap.set(packEl.value, { clearProps: 'all' }) }
</script>

<template>
  <div class="page booster">
    <div class="page-head">
      <div>
        <div class="eyebrow">Édition 01 · 5 cartes par booster</div>
        <h1>Boosters</h1>
      </div>
      <div class="price stone">
        <template v-if="profile.freeBoosterAvailable"><GameIcon name="sparkle" :size="18" /><b>Booster quotidien offert</b></template>
        <template v-else><GameIcon name="amber" :size="18" /><b>{{ ECONOMY.boosterPrice }} Ambre</b><small>vous avez {{ profile.amber }}</small></template>
      </div>
    </div>

    <div class="stage">
      <div v-if="!pack" ref="packEl" class="pack" :class="{ opening }" @click="open">
        <div class="foil" />
        <svg viewBox="0 0 64 64" width="90"><path d="M32 3 57 17.5v29L32 61 7 46.5v-29Z" fill="#0B100E" stroke="#D8A84E" stroke-width="2.4" /><path d="M41 22a12 12 0 1 0 2 15h-9v-5h15a17 17 0 1 1-4-14Z" fill="#D8A84E" /></svg>
        <strong>GENESIS</strong>
        <small>Survival Board · 5 cartes</small>
      </div>
      <div v-else class="pack-grid">
        <button v-for="(c, i) in pack.cards" :key="i" class="pc" :class="{ rev: revealed.includes(i), ['r-' + getCard(c).rarity]: revealed.includes(i) }" @click="reveal(i)">
          <div class="flip">
            <div class="face back"><GameCard hidden /></div>
            <div class="face front"><GameCard :card-id="c" :badge="pack.newCards.includes(c) && revealed.includes(i) ? 'NOUVEAU' : ''" /></div>
          </div>
          <span v-if="revealed.includes(i)" class="rn" :style="{ color: RARITY[getCard(c).rarity].color }">{{ RARITY[getCard(c).rarity].name }}</span>
        </button>
      </div>
      <div v-if="flareRarity" class="flare" :class="flareRarity" />
    </div>

    <div class="actions">
      <button v-if="!pack" class="btn big" :disabled="!canOpen || opening" @click="open"><GameIcon name="pack" :size="20" />{{ opening ? 'Ouverture…' : 'Ouvrir le booster' }}</button>
      <template v-else>
        <button v-if="revealed.length < pack.cards.length" class="btn ghost" @click="revealAll">Tout révéler</button>
        <button class="btn" :disabled="!canOpen" @click="reset(); open()">Booster suivant</button>
        <button class="btn ghost" @click="reset">Fermer</button>
      </template>
      <p v-if="!canOpen" class="muted">Pas assez d'Ambre : jouez des parties et accomplissez des missions.</p>
    </div>

    <div class="odds">
      <span v-for="r in RARITIES" :key="r.id" :style="{ color: r.color }">{{ r.name }} {{ r.chance }} %</span>
    </div>
  </div>
</template>

<style scoped>
.booster { text-align: center }
.page-head { text-align: left }
.price { display: flex; align-items: center; gap: 8px; padding: 10px 16px; color: #f0b84e }
.price b { font: 700 18px 'Barlow Condensed'; letter-spacing: .06em; text-transform: uppercase; color: var(--ivory) }
.price small { color: var(--muted) }
.stage { position: relative; min-height: 400px; display: grid; place-items: center }
.pack { position: relative; width: 220px; height: 340px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; cursor: pointer; background: linear-gradient(115deg, #0e2116, #2d4a35 45%, #13261b); border: 2px solid #D8A84E; clip-path: polygon(0 4%, 6% 0, 12% 4%, 18% 0, 24% 4%, 30% 0, 36% 4%, 42% 0, 48% 4%, 54% 0, 60% 4%, 66% 0, 72% 4%, 78% 0, 84% 4%, 90% 0, 96% 4%, 100% 0, 100% 100%, 0 100%); box-shadow: 0 30px 70px #000c; animation: bob 3s ease-in-out infinite; overflow: hidden }
.pack strong { font: 800 38px 'Barlow Condensed'; letter-spacing: .2em; color: #f6d68a }
.pack small { font-size: 11px; letter-spacing: .2em; text-transform: uppercase; color: var(--ivory) }
.foil { position: absolute; inset: 0; background: linear-gradient(115deg, transparent 30%, #ffffff22 45%, #D8A84E33 50%, transparent 65%); background-size: 250% 100%; animation: foil 3.5s ease-in-out infinite }
@keyframes foil { 0% { background-position: 120% 0 } 100% { background-position: -60% 0 } }
@keyframes bob { 50% { transform: translateY(-10px) rotate(-1deg) } }
.pack-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 190px)); gap: 18px; width: 100% ; justify-content: center }
.pc { background: none; border: 0; padding: 0; perspective: 900px; cursor: pointer }
.flip { position: relative; aspect-ratio: 750 / 1050; transform-style: preserve-3d; transition: transform .7s cubic-bezier(.2, .9, .3, 1.1) }
.pc:hover:not(.rev) .flip { transform: translateY(-6px) rotateY(10deg) }
.pc.rev .flip { transform: rotateY(180deg) }
.face { position: absolute; inset: 0; backface-visibility: hidden }
.front { transform: rotateY(180deg) }
.pc.r-legendary .front { filter: drop-shadow(0 0 22px #D8A84E) }
.pc.r-epic .front { filter: drop-shadow(0 0 16px #9B6BDA) }
.rn { display: block; margin-top: 10px; font: 700 15px 'Barlow Condensed'; letter-spacing: .14em; text-transform: uppercase }
.flare { position: absolute; inset: -20%; pointer-events: none; animation: flare 1.6s ease-out forwards }
.flare.legendary { background: radial-gradient(circle, #D8A84E88, transparent 55%) }
.flare.epic { background: radial-gradient(circle, #9B6BDA66, transparent 55%) }
@keyframes flare { from { opacity: 1; transform: scale(.6) } to { opacity: 0; transform: scale(1.4) } }
.actions { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; margin-top: 28px; align-items: center }
.actions p { width: 100% }
.odds { display: flex; gap: 18px; justify-content: center; flex-wrap: wrap; margin-top: 30px; font: 700 14px 'Barlow Condensed'; letter-spacing: .1em; text-transform: uppercase }
@media (max-width: 800px) { .pack-grid { grid-template-columns: repeat(3, 1fr) } }
</style>
