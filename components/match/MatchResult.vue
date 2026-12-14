<script setup lang="ts">
import { ACHIEVEMENTS } from '~/game/meta/progression'
import { useMatch } from '~/stores/match'
import { useProfile } from '~/stores/profile'

const emit = defineEmits<{ again: []; menu: [] }>()
const match = useMatch()
const profile = useProfile()
const st = computed(() => match.game)
const local = computed(() => st.value?.config.mode === 'local')
const outcome = computed(() => {
  const s = st.value
  if (!s || s.phase !== 'ended') return null
  if (s.winner === 'draw') return 'draw'
  if (local.value) return 'local'
  return s.winner === match.perspective ? 'win' : 'loss'
})
const reasons: Record<string, string> = { nest: 'Nid détruit', domination: 'Domination', extinction: 'Extinction', rounds: 'Départage à la manche limite', surrender: 'Abandon' }
const title = computed(() => outcome.value === 'win' ? 'Victoire' : outcome.value === 'loss' ? 'Défaite' : outcome.value === 'draw' ? 'Égalité' : `${st.value?.players[st.value.winner as 0 | 1]?.name} l'emporte`)
const me = computed(() => st.value?.players[local.value ? 0 : match.perspective])
const ach = computed(() => (match.rewards?.achievements ?? []).map(id => ACHIEVEMENTS.find(a => a.id === id)!).filter(Boolean))
</script>

<template>
  <Transition name="fade">
    <div v-if="outcome" class="result" :class="outcome">
      <div class="glow" />
      <div class="panel stone gold-edge">
        <div class="eyebrow">{{ reasons[st!.winReason ?? ''] ?? '' }} · manche {{ st!.round }}</div>
        <h1>{{ title }}</h1>
        <div class="stats">
          <div><b>{{ me!.kills }}</b><small>éliminations</small></div>
          <div><b>{{ me!.captures }}</b><small>captures</small></div>
          <div><b>{{ me!.domination }}</b><small>domination</small></div>
          <div><b>{{ me!.damageDealt }}</b><small>dégâts</small></div>
        </div>
        <div v-if="match.rewards" class="rewards">
          <span class="amber"><GameIcon name="amber" :size="18" />+{{ match.rewards.amber }} Ambre</span>
          <span><GameIcon name="star" :size="18" />+{{ match.rewards.xp }} XP</span>
          <span v-if="match.rewards.ratingDelta"><GameIcon name="podium" :size="18" />{{ match.rewards.ratingDelta > 0 ? '+' : '' }}{{ match.rewards.ratingDelta }} cote</span>
        </div>
        <div v-if="match.rewards?.levelUp" class="lvlup">Niveau {{ match.rewards.levelUp }} atteint</div>
        <ul v-if="ach.length" class="ach">
          <li v-for="a in ach" :key="a.id"><GameIcon name="trophy" :size="16" /><b>{{ a.name }}</b><small>+{{ a.amber }} Ambre</small></li>
        </ul>
        <div class="lv">
          <small>Niveau {{ profile.levelInfo.level }}</small>
          <div class="bar" style="--c: #D8A84E"><i :style="{ width: (profile.levelInfo.into / profile.levelInfo.needed) * 100 + '%' }" /></div>
        </div>
        <div class="btns">
          <button class="btn" @click="emit('again')"><GameIcon name="play" :size="16" />Rejouer</button>
          <button class="btn ghost" @click="emit('menu')">Menu principal</button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.result { position: absolute; inset: 0; z-index: 80; display: grid; place-items: center; background: #000c; backdrop-filter: blur(4px); padding: 16px }
.glow { position: absolute; inset: 0; pointer-events: none }
.win .glow { background: radial-gradient(circle at 50% 40%, #D8A84E44, transparent 60%) }
.loss .glow { background: radial-gradient(circle at 50% 40%, #C8494944, transparent 60%) }
.panel { position: relative; width: min(560px, 100%); padding: 30px 30px 26px; text-align: center; animation: pop .6s cubic-bezier(.2, 1.3, .4, 1) }
@keyframes pop { from { transform: scale(.85); opacity: 0 } }
h1 { font-size: clamp(58px, 10vw, 96px); margin: 8px 0 18px }
.win h1 { color: #f6d68a; text-shadow: 0 0 40px #D8A84E88 }
.loss h1 { color: #e57b7b }
.stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 18px }
.stats div { padding: 10px 4px; background: #0005; border: 1px solid var(--line) }
.stats b { display: block; font: 800 28px/1 'Barlow Condensed' }
.stats small { font-size: 10px; letter-spacing: .1em; text-transform: uppercase; color: var(--muted) }
.rewards { display: flex; gap: 14px; justify-content: center; flex-wrap: wrap; font: 700 18px 'Barlow Condensed'; letter-spacing: .05em }
.rewards span { display: inline-flex; gap: 6px; align-items: center }
.rewards .amber { color: #f0b84e }
.lvlup { margin-top: 12px; color: var(--gold); font: 800 22px 'Barlow Condensed'; letter-spacing: .2em; text-transform: uppercase; animation: pulse 1.2s infinite }
@keyframes pulse { 50% { opacity: .5 } }
.ach { list-style: none; padding: 0; margin: 14px 0 0; display: flex; flex-direction: column; gap: 6px }
.ach li { display: flex; gap: 8px; align-items: center; justify-content: center; color: var(--gold); font-size: 13px }
.ach b { color: var(--ivory) }
.lv { margin: 18px auto 0; max-width: 300px; display: grid; gap: 5px; font-size: 11px; color: var(--muted) }
.btns { display: flex; gap: 10px; justify-content: center; margin-top: 22px; flex-wrap: wrap }
</style>
