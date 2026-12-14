<script setup lang="ts">
import { CARDS, ROADMAP_SPECIES, SPECIES } from '~/game/data/species'
import { RARITIES, RARITY } from '~/game/data/rarities'
import { RULES } from '~/game/rules/constants'
import { useProfile } from '~/stores/profile'
import { downloadJson } from '~/services/persistence'
import { audio } from '~/services/audio'

const profile = useProfile()
const query = ref('')
const rarity = ref('')
const species = ref('')
const onlyOwned = ref(false)
const inspect = ref<string | null>(null)
const flash = ref('')
const filtered = computed(() => CARDS.filter(c =>
  (!onlyOwned.value || (profile.collection[c.id] ?? 0) > 0)
  && (!rarity.value || c.rarity === rarity.value)
  && (!species.value || c.species.id === species.value)
  && c.species.name.toLowerCase().includes(query.value.toLowerCase())))
const recyclableTotal = computed(() => profile.recyclableCards.reduce((t, r) => t + r.value, 0))
function recycle() {
  const g = profile.recycleDuplicates()
  if (g) { audio.play('amber'); say(`+${g} Ambre obtenus en recyclant les doublons.`) }
}
function exportSave() { downloadJson('genesis-sauvegarde.json', profile.$state) }
const fileInput = ref<HTMLInputElement>()
async function importSave(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  try { say(profile.importSave(JSON.parse(await f.text())) ? 'Sauvegarde importée.' : 'Fichier non reconnu.') } catch { say('Fichier illisible.') }
}
function say(t: string) { flash.value = t; setTimeout(() => (flash.value = ''), 3000) }
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <div class="eyebrow">Archives Genesis</div>
        <h1>Collection</h1>
        <p class="muted">{{ profile.uniqueOwned }} cartes uniques sur {{ CARDS.length }} jouables · {{ profile.totalOwned }} exemplaires</p>
      </div>
      <div class="tools">
        <button class="btn small" :disabled="!recyclableTotal" :title="`Recycle les exemplaires au-delà de ${RULES.maxCopies}`" @click="recycle"><GameIcon name="recycle" :size="16" />Recycler les doublons{{ recyclableTotal ? ` (+${recyclableTotal})` : '' }}</button>
        <button class="btn ghost small" @click="exportSave"><GameIcon name="download" :size="16" />Exporter JSON</button>
        <button class="btn ghost small" @click="fileInput?.click()"><GameIcon name="upload" :size="16" />Importer</button>
        <input ref="fileInput" type="file" accept="application/json" hidden @change="importSave">
      </div>
    </div>
    <Transition name="fade"><p v-if="flash" class="flash">{{ flash }}</p></Transition>

    <div class="filters">
      <input v-model="query" class="field" placeholder="Rechercher une espèce…">
      <select v-model="species" class="field"><option value="">Toutes les espèces</option><option v-for="s in SPECIES" :key="s.id" :value="s.id">{{ s.name }}</option></select>
      <select v-model="rarity" class="field"><option value="">Toutes les raretés</option><option v-for="r in RARITIES" :key="r.id" :value="r.id">{{ r.name }}</option></select>
      <label class="check"><input v-model="onlyOwned" type="checkbox"> Possédées uniquement</label>
    </div>

    <div v-if="!filtered.length" class="empty stone">Aucune carte à afficher. <NuxtLink to="/boosters" class="btn small">Ouvrir un booster</NuxtLink></div>
    <div class="grid-cards">
      <button v-for="c in filtered" :key="c.id" class="cell" @click="inspect = c.id; audio.play('card')">
        <GameCard :card-id="c.id" :count="profile.collection[c.id] ?? 0" :dim="!(profile.collection[c.id] ?? 0)" />
        <span class="label"><i :style="{ background: RARITY[c.rarity].color }" />{{ RARITY[c.rarity].name }} · coût {{ c.cost }}</span>
      </button>
    </div>

    <section class="rar">
      <div class="eyebrow">Raretés et boosters</div>
      <div class="rlist">
        <div v-for="r in RARITIES" :key="r.id" class="r stone" :style="{ '--c': r.color }">
          <svg viewBox="0 0 12 18" width="16"><path d="M6 1 11 7 6 17 1 7Z" :fill="r.color" /></svg>
          <b>{{ r.name }}</b><small>{{ r.chance }} % par carte · coût {{ r.cost }} · recyclage {{ r.recycleValue }}</small>
        </div>
      </div>
    </section>

    <section class="roadmap">
      <div class="eyebrow">Espèces à venir</div>
      <p class="muted">Ces espèces du catalogue d'origine deviendront jouables dès l'ajout de leurs illustrations.</p>
      <div class="species">
        <component :is="s.canva ? 'a' : 'span'" v-for="s in ROADMAP_SPECIES" :key="s.name" class="sp" :href="s.canva ?? undefined" target="_blank" rel="noopener">
          {{ s.name }}<small v-if="s.canva">Design Canva</small>
        </component>
      </div>
    </section>

    <CardInspectModal :card-id="inspect" :owned="inspect ? profile.collection[inspect] ?? 0 : 0" @close="inspect = null" />
  </div>
</template>

<style scoped>
.tools { display: flex; gap: 8px; flex-wrap: wrap }
.flash { color: #6be0a2; margin: -10px 0 16px }
.filters { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 24px; align-items: center }
.filters input.field { flex: 1; min-width: 200px }
.check { display: flex; gap: 8px; align-items: center; font-size: 14px }
.cell { background: none; border: 0; padding: 0; text-align: left; transition: transform .25s }
.cell:hover { transform: translateY(-6px) }
.label { display: flex; gap: 6px; align-items: center; margin-top: 8px; font-size: 12px; color: var(--muted) }
.label i { width: 8px; height: 8px; transform: rotate(45deg) }
.empty { padding: 24px; display: flex; gap: 14px; align-items: center; margin-bottom: 20px }
.rar, .roadmap { margin-top: 50px }
.rlist { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; margin-top: 12px }
.r { padding: 14px; display: flex; flex-direction: column; gap: 6px; border-top: 2px solid var(--c) }
.r b { font: 700 18px 'Barlow Condensed'; text-transform: uppercase; letter-spacing: .08em; color: var(--c) }
.r small { font-size: 11.5px; color: var(--muted) }
.species { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px }
.sp { display: inline-flex; flex-direction: column; padding: 8px 12px; background: #0008; border: 1px solid var(--line); font: 700 15px 'Barlow Condensed'; letter-spacing: .06em; text-transform: uppercase; color: var(--ivory); clip-path: var(--chamfer-sm) }
.sp small { font: 500 10px 'DM Sans'; letter-spacing: 0; text-transform: none; color: var(--gold) }
a.sp:hover { border-color: var(--gold) }
@media (max-width: 800px) { .rlist { grid-template-columns: repeat(2, 1fr) } }
</style>
