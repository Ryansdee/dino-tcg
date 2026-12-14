<script setup lang="ts">
import { useProfile } from '~/stores/profile'

const profile = useProfile()
const modeName: Record<string, string> = { ai: 'Contre l\'IA', local: 'Local', training: 'Entraînement', tutorial: 'Tutoriel' }
const diffName: Record<string, string> = { easy: 'facile', normal: 'normale', hard: 'difficile' }
const reasonName: Record<string, string> = { nest: 'nid détruit', domination: 'domination', extinction: 'extinction', rounds: 'départage', surrender: 'abandon' }
const fmt = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
const tiles = computed(() => [
  { k: 'Parties', v: profile.stats.played },
  { k: 'Victoires', v: profile.stats.wins },
  { k: 'Défaites', v: profile.stats.losses },
  { k: 'Taux de victoire', v: `${profile.winRate} %` },
  { k: 'Éliminations', v: profile.stats.kills },
  { k: 'Captures', v: profile.stats.captures },
  { k: 'Boosters ouverts', v: profile.stats.boostersOpened },
  { k: 'Cote', v: profile.rating },
])
</script>

<template>
  <div class="page">
    <div class="head stone gold-edge">
      <PlayerAvatar emblem="egg" :size="92" :level="profile.levelInfo.level" />
      <div class="id">
        <div class="eyebrow">Survivant depuis le {{ new Date(profile.createdAt).toLocaleDateString('fr-FR') }}</div>
        <h1>{{ profile.name }}</h1>
        <div class="lv">
          <span>Niveau {{ profile.levelInfo.level }}</span>
          <div class="bar" style="--c: #D8A84E"><i :style="{ width: (profile.levelInfo.into / profile.levelInfo.needed) * 100 + '%' }" /></div>
          <small>{{ profile.levelInfo.into }}/{{ profile.levelInfo.needed }} XP</small>
        </div>
      </div>
      <div class="amber"><GameIcon name="amber" :size="26" /><b>{{ profile.amber }}</b><small>Ambre</small></div>
    </div>

    <div class="tiles">
      <div v-for="t in tiles" :key="t.k" class="t stone"><b>{{ t.v }}</b><small>{{ t.k }}</small></div>
    </div>

    <h2 class="sec">Historique</h2>
    <div v-if="!profile.history.length" class="muted">Aucune partie pour l'instant.</div>
    <table v-else class="hist">
      <thead><tr><th>Date</th><th>Mode</th><th>Résultat</th><th>Manches</th><th>Gains</th></tr></thead>
      <tbody>
        <tr v-for="(h, i) in profile.history" :key="i" :class="h.result">
          <td>{{ fmt(h.date) }}</td>
          <td>{{ modeName[h.mode] ?? h.mode }}{{ h.difficulty && h.mode === 'ai' ? ` · ${diffName[h.difficulty]}` : '' }}</td>
          <td class="res">{{ h.result === 'win' ? 'Victoire' : h.result === 'loss' ? 'Défaite' : 'Égalité' }}<small v-if="h.reason"> · {{ reasonName[h.reason] }}</small></td>
          <td>{{ h.rounds }}</td>
          <td>+{{ h.amber }} Ambre · +{{ h.xp }} XP<small v-if="h.rating"> · {{ h.rating > 0 ? '+' : '' }}{{ h.rating }}</small></td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.head { display: flex; align-items: center; gap: 24px; padding: 24px; flex-wrap: wrap }
.id { flex: 1; min-width: 240px }
.id h1 { font-size: clamp(40px, 6vw, 64px); margin: 6px 0 10px }
.lv { display: grid; grid-template-columns: auto 1fr auto; gap: 10px; align-items: center; max-width: 420px; font-size: 13px }
.lv small { color: var(--muted) }
.amber { display: flex; flex-direction: column; align-items: center; color: #f0b84e }
.amber b { font: 800 34px/1 'Barlow Condensed' }
.amber small { color: var(--muted); font-size: 11px; letter-spacing: .14em; text-transform: uppercase }
.tiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 16px }
.t { padding: 16px; display: flex; flex-direction: column }
.t b { font: 800 34px/1 'Barlow Condensed'; color: var(--ivory) }
.t small { font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: var(--muted); margin-top: 4px }
.sec { font-size: 32px; margin: 40px 0 14px }
.hist { width: 100%; border-collapse: collapse; font-size: 13.5px }
.hist th { text-align: left; font: 700 11px 'DM Sans'; letter-spacing: .14em; text-transform: uppercase; color: var(--gold); padding: 8px; border-bottom: 1px solid var(--line-strong) }
.hist td { padding: 9px 8px; border-bottom: 1px solid var(--line); color: #c9cdbf }
.hist small { color: var(--muted) }
.hist .win .res { color: #6be0a2 } .hist .loss .res { color: #ef8a80 }
@media (max-width: 760px) { .tiles { grid-template-columns: repeat(2, 1fr) } .hist th:nth-child(4), .hist td:nth-child(4) { display: none } }
</style>
