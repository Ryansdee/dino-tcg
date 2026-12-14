<script setup lang="ts">
import { getCard, PERKS } from '~/game/data/species'
import { RARITY } from '~/game/data/rarities'

const props = defineProps<{ cardId: string | null; owned?: number }>()
const emit = defineEmits<{ close: [] }>()
const card = computed(() => (props.cardId ? getCard(props.cardId) : null))
const printed = computed(() => {
  const p = card.value?.stats.printed
  if (!p) return []
  const names: Record<string, string> = { attack: 'Attaque', health: 'Vie', armor: 'Armure %', tail: 'Queue %', speed: 'Vitesse %', climbing: 'Escalade %', pounce: 'Bond %', mutation: 'Mutation %' }
  return Object.entries(p).map(([k, v]) => ({ k: names[k] ?? k, v }))
})
function onKey(e: KeyboardEvent) { if (e.key === 'Escape') emit('close') }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="card" class="overlay" @click.self="emit('close')">
        <div class="modal stone gold-edge" role="dialog" aria-modal="true">
          <button class="icon-btn close" aria-label="Fermer" @click="emit('close')"><GameIcon name="close" /></button>
          <div class="art"><GameCard :card-id="card.id" /></div>
          <div class="info">
            <div class="eyebrow" :style="{ color: RARITY[card.rarity].color }">{{ RARITY[card.rarity].name }} · coût {{ card.cost }}</div>
            <h2>{{ card.species.name }}</h2>
            <p class="muted">{{ card.species.role }} · {{ card.species.diet === 'carnivore' ? 'Carnivore' : 'Herbivore' }}</p>
            <div class="stats">
              <span><GameIcon name="attack" :size="15" />{{ card.stats.atk }} ATQ</span>
              <span><GameIcon name="hp" :size="15" />{{ card.stats.hp }} PV</span>
              <span><GameIcon name="armor" :size="15" />{{ Math.round(card.stats.armor * 100) }} % DEF</span>
              <span><GameIcon name="speed" :size="15" />{{ card.stats.speed }} VIT</span>
              <span><GameIcon name="vision" :size="15" />{{ card.stats.vision + (card.stats.perks.includes('tracker') ? 1 : 0) }} VIS</span>
              <span><GameIcon name="sparkle" :size="15" />{{ card.stats.mutationRate }} %/tour mut.</span>
            </div>
            <h3>Capacités</h3>
            <p><b>{{ card.species.passive.name }}</b> — {{ card.species.passive.description }}</p>
            <p><b>{{ card.species.active.name }}</b> (recharge {{ card.species.active.cooldown }}) — {{ card.species.active.description }}</p>
            <p v-for="p in card.stats.perks.filter(x => x !== card!.species.passive.id)" :key="p"><b>{{ PERKS[p].name }}</b> — {{ PERKS[p].description }}</p>
            <h3>Valeurs imprimées</h3>
            <div class="printed"><span v-for="p in printed" :key="p.k">{{ p.k }} <b>{{ p.v }}</b></span></div>
            <p v-if="owned !== undefined" class="muted">Exemplaires possédés : {{ owned }}</p>
            <a class="btn ghost small" :href="card.image" :download="card.image.split('/').pop()"><GameIcon name="download" :size="15" />Télécharger la carte</a>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; z-index: 300; display: grid; place-items: center; padding: 16px; background: #000c; backdrop-filter: blur(6px) }
.modal { display: grid; grid-template-columns: minmax(200px, 320px) minmax(0, 420px); gap: 26px; padding: 26px; max-height: 92vh; overflow-y: auto }
.close { position: absolute; right: 12px; top: 12px; z-index: 2 }
.info h2 { font-size: 44px; margin: 6px 0 2px }
.info h3 { font-size: 16px; color: var(--gold); letter-spacing: .14em; margin: 16px 0 6px }
.info p { font-size: 13px; color: #c9cdbf; margin: 4px 0 }
.info p b { color: var(--ivory) }
.stats { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px }
.stats span { display: inline-flex; gap: 5px; align-items: center; padding: 5px 9px; background: #0006; border: 1px solid var(--line); font: 700 14px 'Barlow Condensed'; color: var(--ivory) }
.stats :deep(.gicon) { color: var(--gold) }
.printed { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12px; color: var(--muted) }
.printed b { color: var(--ivory) }
.btn { margin-top: 14px }
@media (max-width: 720px) { .modal { grid-template-columns: 1fr; justify-items: center } .art { width: 220px } }
</style>
