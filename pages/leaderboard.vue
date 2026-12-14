<script setup lang="ts">
import { LADDER_RIVALS } from '~/game/meta/progression'
import { useProfile } from '~/stores/profile'

const profile = useProfile()
const rows = computed(() => [...LADDER_RIVALS.map(r => ({ ...r, me: false })), { name: profile.name, rating: profile.rating, emblem: 'egg', me: true }].sort((a, b) => b.rating - a.rating))
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <div class="eyebrow">Saison 01 · classement local</div>
        <h1>Classement</h1>
        <p class="muted">Votre cote évolue à chaque partie contre l'IA (Facile 950, Normal 1200, Difficile 1450). Le classement en ligne arrivera avec le multijoueur.</p>
      </div>
    </div>
    <ol class="ladder">
      <li v-for="(r, i) in rows" :key="r.name" class="stone" :class="{ me: r.me, top: i < 3 }">
        <span class="rank">{{ i + 1 }}</span>
        <PlayerAvatar :emblem="r.emblem" :size="40" :color="r.me ? '#38B982' : i < 3 ? '#D8A84E' : '#9AA79E'" />
        <b>{{ r.name }}</b>
        <span class="rt">{{ r.rating }}</span>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.ladder { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 6px; max-width: 720px }
.ladder li { display: grid; grid-template-columns: 40px 40px 1fr auto; gap: 14px; align-items: center; padding: 10px 16px }
.rank { font: 800 26px 'Barlow Condensed'; color: var(--muted); text-align: center }
.top .rank { color: var(--gold) }
.ladder b { font: 700 19px 'Barlow Condensed'; letter-spacing: .06em; text-transform: uppercase }
.rt { font: 800 22px 'Barlow Condensed'; color: var(--ivory) }
.me { box-shadow: inset 3px 0 0 #38B982, 0 14px 34px #0009 }
.me b { color: #6be0a2 }
</style>
