<script setup lang="ts">
import { useSettings } from '~/stores/settings'
import { audio } from '~/services/audio'

const s = useSettings()
const rows = [
  { key: 'music', label: 'Musique', icon: 'music' },
  { key: 'sfx', label: 'Effets sonores', icon: 'volume' },
  { key: 'ambience', label: 'Ambiance jungle', icon: 'leaf' },
] as const
function set(key: 'music' | 'sfx' | 'ambience', v: number) {
  s[key] = v
  s.persist()
  if (key === 'sfx') audio.play('click')
}
</script>

<template>
  <div class="audio">
    <label v-for="r in rows" :key="r.key">
      <GameIcon :name="r.icon" :size="18" />
      <span>{{ r.label }}</span>
      <input type="range" min="0" max="1" step="0.05" :value="s[r.key]" @input="set(r.key, Number(($event.target as HTMLInputElement).value))">
      <b>{{ Math.round(s[r.key] * 100) }}</b>
    </label>
  </div>
</template>

<style scoped>
.audio { display: flex; flex-direction: column; gap: 12px }
label { display: grid; grid-template-columns: 20px 130px 1fr 34px; gap: 10px; align-items: center; color: var(--gold); font-size: 14px }
label span { color: var(--ivory) }
label b { font: 700 15px 'Barlow Condensed'; text-align: right; color: var(--ivory) }
@media (max-width: 520px) { label { grid-template-columns: 20px 1fr 90px 30px } }
</style>
