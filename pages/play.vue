<script setup lang="ts">
import { validateDeck } from '~/game/data/decks'
import type { Difficulty } from '~/game/engine/types'
import { AI_RATING } from '~/game/meta/progression'
import { useProfile } from '~/stores/profile'
import { useMatch } from '~/stores/match'
import { audio } from '~/services/audio'

const route = useRoute()
const router = useRouter()
const profile = useProfile()
const match = useMatch()
type Tab = 'ai' | 'local' | 'training' | 'tutorial'
const tab = ref<Tab>((['ai', 'local', 'training', 'tutorial'].includes(String(route.query.tab)) ? route.query.tab : 'ai') as Tab)
const difficulty = ref<Difficulty>('normal')
const deckId = ref(profile.activeDeckId)
const deck2Id = ref(profile.activeDeckId)
const seed = ref('')
const fog = ref(true)
const validDecks = computed(() => profile.decks.filter(d => validateDeck(d.cards, profile.collection).ok))

const diffs = [
  { id: 'easy', name: 'Facile', text: 'Actions simples, hésitations et erreurs. Idéal pour apprendre.', icon: 'leaf' },
  { id: 'normal', name: 'Normal', text: 'Gère sa survie, capture les zones et utilise ses capacités.', icon: 'claw' },
  { id: 'hard', name: 'Difficile', text: 'Anticipe, priorise ses cibles, combine les capacités et s\'adapte à votre plan.', icon: 'skull' },
] as const

const modes = [
  { id: 'ai', name: 'Contre l\'IA', icon: 'claw' },
  { id: 'local', name: '1 contre 1 local', icon: 'user' },
  { id: 'training', name: 'Entraînement', icon: 'target' },
  { id: 'tutorial', name: 'Tutoriel', icon: 'info' },
] as const

function launch() {
  audio.play('click')
  const deck = profile.decks.find(d => d.id === deckId.value)?.cards
  match.abandonSave()
  const base = { mode: tab.value, difficulty: difficulty.value, deck }
  if (tab.value === 'local') match.start({ ...base, opponentDeck: profile.decks.find(d => d.id === deck2Id.value)?.cards })
  else if (tab.value === 'training') match.start({ ...base, seed: seed.value.trim().toUpperCase() || undefined, fog: fog.value })
  else match.start(base)
  profile.setActiveDeck(deckId.value)
  router.push('/match')
}
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <div class="eyebrow">Nouvelle partie</div>
        <h1>Jouer</h1>
      </div>
      <p class="muted">Parties de 10 à 20 minutes · 25 manches maximum</p>
    </div>

    <div class="layout">
      <aside class="modes">
        <button v-for="m in modes" :key="m.id" class="mode stone" :class="{ on: tab === m.id }" @click="tab = m.id; audio.play('click')">
          <GameIcon :name="m.icon" :size="22" /><b>{{ m.name }}</b>
        </button>
        <div class="mode stone off" title="Disponible dans la phase 2">
          <GameIcon name="podium" :size="22" /><b>En ligne</b><small>Phase 2 · pas encore disponible</small>
        </div>
      </aside>

      <section class="setup stone">
        <template v-if="tab === 'ai'">
          <h2>Choisissez votre adversaire</h2>
          <div class="diffs">
            <button v-for="d in diffs" :key="d.id" class="diff" :class="{ on: difficulty === d.id }" @click="difficulty = d.id; audio.play('click')">
              <GameIcon :name="d.icon" :size="30" />
              <b>{{ d.name }}</b>
              <p>{{ d.text }}</p>
              <small>Cote {{ AI_RATING[d.id] }}</small>
            </button>
          </div>
        </template>
        <template v-else-if="tab === 'local'">
          <h2>Duel sur le même appareil</h2>
          <p class="muted">Chaque joueur voit son propre brouillard de guerre ; un écran de passage cache le plateau entre les tours.</p>
          <label class="row">Deck du joueur 2
            <select v-model="deck2Id" class="field"><option v-for="d in validDecks" :key="d.id" :value="d.id">{{ d.name }}</option></select>
          </label>
        </template>
        <template v-else-if="tab === 'training'">
          <h2>Entraînement libre</h2>
          <p class="muted">Rejouez une île précise grâce à sa graine, testez sans brouillard. Pas d'Ambre ni de cote, un peu d'expérience.</p>
          <label class="row">Graine de l'île <input v-model="seed" class="field" maxlength="12" placeholder="Aléatoire"></label>
          <label class="row">Difficulté
            <select v-model="difficulty" class="field"><option v-for="d in diffs" :key="d.id" :value="d.id">{{ d.name }}</option></select>
          </label>
          <label class="check"><input v-model="fog" type="checkbox"> Brouillard de guerre</label>
        </template>
        <template v-else>
          <h2>Tutoriel interactif</h2>
          <p class="muted">Une partie guidée contre l'IA facile : déploiement, déplacement, capture, survie et combat. Récompense de 150 Ambre la première fois.</p>
        </template>

        <label v-if="tab !== 'tutorial'" class="row">Votre deck
          <select v-model="deckId" class="field"><option v-for="d in validDecks" :key="d.id" :value="d.id">{{ d.name }}</option></select>
        </label>
        <button class="btn big launch" @click="launch"><GameIcon name="play" :size="20" />Lancer la partie</button>
      </section>
    </div>
  </div>
</template>

<style scoped>
.layout { display: grid; grid-template-columns: 260px 1fr; gap: 18px }
.modes { display: flex; flex-direction: column; gap: 8px }
.mode { display: flex; align-items: center; gap: 12px; padding: 16px; border: 0; color: var(--gold); text-align: left; flex-wrap: wrap }
.mode b { font: 700 19px 'Barlow Condensed'; letter-spacing: .08em; text-transform: uppercase; color: var(--ivory) }
.mode.on { box-shadow: inset 3px 0 0 var(--gold), 0 14px 34px #0009 }
.mode.off { opacity: .45; cursor: not-allowed }
.mode.off small { width: 100%; font-size: 11px; color: var(--muted) }
.setup { padding: 26px; display: flex; flex-direction: column; gap: 16px }
.setup h2 { font-size: 34px }
.diffs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px }
.diff { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 18px; background: #0006; border: 1px solid var(--line); color: var(--gold); text-align: left; clip-path: var(--chamfer); transition: border-color .2s, background .2s }
.diff b { font: 700 24px 'Barlow Condensed'; letter-spacing: .1em; text-transform: uppercase; color: var(--ivory) }
.diff p { margin: 0; font-size: 13px; color: #c9cdbf }
.diff small { color: var(--muted) }
.diff.on { border-color: var(--gold); background: #D8A84E14 }
.row { display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--muted); max-width: 360px }
.check { display: flex; gap: 8px; align-items: center }
.launch { align-self: flex-start; margin-top: 8px }
@media (max-width: 800px) { .layout { grid-template-columns: 1fr } .modes { flex-direction: row; flex-wrap: wrap } .mode { flex: 1 1 140px } .diffs { grid-template-columns: 1fr } }
</style>
