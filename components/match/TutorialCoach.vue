<script setup lang="ts">
import { TUTORIAL_STEPS } from '~/render/tutorial'
import { useMatch } from '~/stores/match'

const match = useMatch()
const step = computed(() => match.tutorial)
</script>

<template>
  <Transition name="rise">
    <div v-if="step && !match.game?.winner" :key="match.tutorialStep" class="coach stone gold-edge" :class="'at-' + (step.anchor ?? 'board')">
      <div class="top">
        <span class="eyebrow">Tutoriel · {{ match.tutorialStep + 1 }}/{{ TUTORIAL_STEPS.length }}</span>
        <button class="skip" @click="match.skipTutorial()">Passer</button>
      </div>
      <h3>{{ step.title }}</h3>
      <p>{{ step.text }}</p>
      <button v-if="!step.until" class="btn small emerald" @click="match.nextTutorial()">Continuer</button>
      <div v-else class="wait"><GameIcon name="target" :size="15" /> En attente de votre action…</div>
    </div>
  </Transition>
</template>

<style scoped>
.coach { position: absolute; z-index: 35; width: min(360px, 92vw); padding: 14px 16px 16px; left: 50%; top: 96px; translate: -50% 0 }
.coach.at-hand, .coach.at-endturn { top: auto; bottom: 180px }
.coach.at-endturn { left: auto; right: 16px; translate: 0 0 }
.coach.at-inspector { left: auto; right: 360px; translate: 0 0; top: 120px }
.coach.at-left { left: 300px; translate: 0 0; top: 120px }
.top { display: flex; justify-content: space-between; align-items: center }
.skip { background: none; border: 0; color: var(--muted); font-size: 12px; text-decoration: underline }
h3 { font-size: 24px; margin: 8px 0 6px; color: var(--gold) }
p { font-size: 13.5px; line-height: 1.5; color: #dcdccd; margin: 0 0 12px }
.wait { display: flex; gap: 7px; align-items: center; font-size: 12px; color: #6be0a2; animation: pulse 1.6s infinite }
@keyframes pulse { 50% { opacity: .5 } }
@media (max-width: 1100px) { .coach, .coach.at-inspector, .coach.at-left, .coach.at-endturn { left: 50%; right: auto; translate: -50% 0; top: 90px; bottom: auto } }
</style>
