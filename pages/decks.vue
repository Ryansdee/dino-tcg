<script setup lang="ts">
import { CARDS, getCard } from '~/game/data/species'
import { RARITY } from '~/game/data/rarities'
import { RULES } from '~/game/rules/constants'
import { validateDeck } from '~/game/data/decks'
import { useProfile, type Deck } from '~/stores/profile'
import { audio } from '~/services/audio'

const profile = useProfile()
const editing = ref<Deck>(structuredClone(toRaw(profile.activeDeck)))
const saved = ref('')
const issues = computed(() => validateDeck(editing.value.cards, profile.collection))
const counts = computed(() => {
  const m: Record<string, number> = {}
  for (const id of editing.value.cards) m[id] = (m[id] ?? 0) + 1
  return m
})
const sorted = computed(() => [...new Set(editing.value.cards)].sort((a, b) => getCard(a).cost - getCard(b).cost || a.localeCompare(b)))
const curve = computed(() => [2, 3, 4, 5, 6].map(c => ({ c, n: editing.value.cards.filter(id => getCard(id).cost === c).length })))
const curveMax = computed(() => Math.max(1, ...curve.value.map(c => c.n)))
const diet = computed(() => ({ carn: editing.value.cards.filter(id => getCard(id).species.diet === 'carnivore').length, herb: editing.value.cards.filter(id => getCard(id).species.diet === 'herbivore').length }))
const legends = computed(() => editing.value.cards.filter(id => getCard(id).rarity === 'legendary').length)

function canAdd(id: string) {
  return editing.value.cards.length < RULES.deckSize && (counts.value[id] ?? 0) < Math.min(RULES.maxCopies, profile.collection[id] ?? 0)
    && !(getCard(id).rarity === 'legendary' && legends.value >= RULES.maxLegendaries) && !editing.value.locked
}
function add(id: string) { if (canAdd(id)) { editing.value.cards.push(id); audio.play('card') } }
function removeOne(id: string) { if (editing.value.locked) return; const i = editing.value.cards.lastIndexOf(id); if (i >= 0) { editing.value.cards.splice(i, 1); audio.play('deal') } }
function select(d: Deck) { editing.value = structuredClone(toRaw(d)) }
function newDeck() { editing.value = { id: `deck-${Date.now()}`, name: `Meute ${profile.decks.length}`, cards: [] } }
function duplicate() { editing.value = { id: `deck-${Date.now()}`, name: `${editing.value.name} (copie)`, cards: [...editing.value.cards] } }
function save() {
  if (editing.value.locked) return
  profile.saveDeck(structuredClone(toRaw(editing.value)))
  if (issues.value.ok) profile.setActiveDeck(editing.value.id)
  saved.value = issues.value.ok ? 'Deck enregistré et activé.' : 'Brouillon enregistré (incomplet, non jouable).'
  audio.play('click')
  setTimeout(() => (saved.value = ''), 2500)
}
function del() { profile.deleteDeck(editing.value.id); select(profile.activeDeck) }
const owned = (id: string) => profile.collection[id] ?? 0
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <div class="eyebrow">Atelier de meute</div>
        <h1>Decks</h1>
        <p class="muted">{{ RULES.deckSize }} cartes · {{ RULES.maxCopies }} exemplaires max · {{ RULES.maxLegendaries }} légendaires max</p>
      </div>
      <div class="decklist">
        <button v-for="d in profile.decks" :key="d.id" class="dk" :class="{ on: d.id === editing.id, active: d.id === profile.activeDeckId }" @click="select(d)">
          <GameIcon :name="d.locked ? 'lock' : 'deck'" :size="15" />{{ d.name }}<small v-if="d.id === profile.activeDeckId">actif</small>
        </button>
        <button class="dk add" @click="newDeck"><GameIcon name="plus" :size="15" />Nouveau</button>
      </div>
    </div>

    <div class="builder">
      <section class="pool">
        <div class="eyebrow">Votre collection · cliquez pour ajouter</div>
        <div class="grid-cards small">
          <button v-for="c in CARDS" :key="c.id" class="pc" :disabled="!canAdd(c.id)" @click="add(c.id)">
            <GameCard :card-id="c.id" :count="owned(c.id)" :dim="!owned(c.id)" />
            <span class="in" v-if="counts[c.id]">{{ counts[c.id] }} dans le deck</span>
          </button>
        </div>
      </section>

      <section class="deck stone gold-edge">
        <input v-model="editing.name" class="field name" :disabled="editing.locked" maxlength="28">
        <p v-if="editing.locked" class="muted lockmsg">Deck de départ offert : dupliquez-le pour le modifier.</p>
        <div class="meta">
          <span><b>{{ editing.cards.length }}</b>/{{ RULES.deckSize }} cartes</span>
          <span><GameIcon name="claw" :size="14" />{{ diet.carn }} carnivores</span>
          <span><GameIcon name="leaf" :size="14" />{{ diet.herb }} herbivores</span>
        </div>
        <div class="curve">
          <div v-for="c in curve" :key="c.c" class="cv"><i :style="{ height: (c.n / curveMax) * 44 + 'px' }" /><em>{{ c.n || '' }}</em><small>{{ c.c }}</small></div>
        </div>
        <ul class="lines">
          <li v-for="id in sorted" :key="id" :style="{ '--c': RARITY[getCard(id).rarity].color }" @click="removeOne(id)">
            <span class="cost">{{ getCard(id).cost }}</span>
            <span class="nm">{{ getCard(id).species.name }}<small>{{ RARITY[getCard(id).rarity].name }}</small></span>
            <b>×{{ counts[id] }}</b>
            <GameIcon v-if="!editing.locked" name="minus" :size="14" />
          </li>
          <li v-if="!editing.cards.length" class="none">Deck vide</li>
        </ul>
        <ul v-if="!issues.ok" class="issues"><li v-for="e in issues.errors" :key="e">{{ e }}</li></ul>
        <div class="btns">
          <button class="btn" :disabled="editing.locked" @click="save"><GameIcon name="check" :size="16" />Enregistrer</button>
          <button class="btn ghost" @click="duplicate">Dupliquer</button>
          <button v-if="!editing.locked && profile.decks.some(d => d.id === editing.id)" class="btn ghost" @click="del">Supprimer</button>
        </div>
        <p v-if="saved" class="saved">{{ saved }}</p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.decklist { display: flex; gap: 6px; flex-wrap: wrap }
.dk { display: inline-flex; align-items: center; gap: 7px; padding: 8px 12px; background: #0009; border: 1px solid var(--line); color: var(--ivory); font: 700 14px 'Barlow Condensed'; letter-spacing: .06em; text-transform: uppercase; clip-path: var(--chamfer-sm) }
.dk.on { border-color: var(--gold); color: var(--gold) }
.dk small { font: 600 9px 'DM Sans'; color: #38B982; letter-spacing: .1em }
.dk.add { color: var(--gold) }
.builder { display: grid; grid-template-columns: 1fr 360px; gap: 22px; align-items: start }
.grid-cards.small { grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 16px; margin-top: 12px }
.pc { background: none; border: 0; padding: 0; position: relative; transition: transform .2s }
.pc:hover:not(:disabled) { transform: translateY(-5px) }
.pc:disabled { cursor: not-allowed; opacity: .7 }
.in { display: block; margin-top: 6px; font-size: 11px; color: #38B982 }
.deck { position: sticky; top: 80px; padding: 18px; display: flex; flex-direction: column; gap: 12px }
.name { font: 700 22px 'Barlow Condensed'; letter-spacing: .06em; text-transform: uppercase }
.lockmsg { margin: 0; font-size: 12px }
.meta { display: flex; gap: 12px; flex-wrap: wrap; font-size: 12.5px; color: var(--muted) }
.meta span { display: inline-flex; gap: 5px; align-items: center }
.meta b { color: var(--ivory); font-size: 15px }
.curve { display: flex; gap: 8px; align-items: flex-end; height: 80px; overflow: hidden; margin-top: 6px; padding: 0 4px; border-bottom: 1px solid var(--line) }
.cv { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 3px }
.cv i { width: 100%; background: linear-gradient(#f0cd7d, #9c7330); transition: height .3s }
.cv small { font-size: 11px; color: var(--muted) }
.cv em { font: 700 11px 'Barlow Condensed'; font-style: normal; color: var(--ivory); order: -1 }
.lines { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; max-height: 360px; overflow-y: auto }
.lines li { display: grid; grid-template-columns: 26px 1fr auto 16px; gap: 9px; align-items: center; padding: 7px 9px; background: #0007; border-left: 3px solid var(--c); cursor: pointer; color: var(--muted) }
.lines li:hover { background: #C8494922 }
.lines .cost { font: 800 16px 'Barlow Condensed'; color: #f0c26a; text-align: center }
.lines .nm { display: flex; flex-direction: column; color: var(--ivory); font: 700 15px 'Barlow Condensed'; letter-spacing: .05em; text-transform: uppercase }
.lines .nm small { font: 500 11px 'DM Sans'; text-transform: none; letter-spacing: 0; color: var(--c) }
.lines b { color: var(--ivory) }
.lines .none { display: block; border: 0; cursor: default; text-align: center }
.issues { margin: 0; padding-left: 16px; color: #ef8a80; font-size: 12.5px }
.btns { display: flex; gap: 8px; flex-wrap: wrap }
.saved { color: #6be0a2; font-size: 13px; margin: 0 }
@media (max-width: 900px) { .builder { grid-template-columns: 1fr } .deck { position: static; order: -1 } }
</style>
