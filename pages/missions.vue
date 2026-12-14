<script setup lang="ts">
import { ACHIEVEMENTS } from '~/game/meta/progression'
import { useProfile } from '~/stores/profile'
import { audio } from '~/services/audio'

const profile = useProfile()
onMounted(() => profile.rolloverMissions())
const missions = computed(() => profile.todaysMissions.map(m => ({ ...m, progress: profile.missions.progress[m.id] ?? 0, claimed: profile.missions.claimed.includes(m.id) })))
const reset = computed(() => {
  const now = new Date(), t = new Date(now); t.setHours(24, 0, 0, 0)
  const h = Math.floor((t.getTime() - now.getTime()) / 3600000)
  return `${h} h ${Math.floor(((t.getTime() - now.getTime()) % 3600000) / 60000)} min`
})
function claim(id: string) { if (profile.claimMission(id)) audio.play('amber') }
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <div class="eyebrow">Renouvelées dans {{ reset }}</div>
        <h1>Missions</h1>
      </div>
    </div>

    <div class="missions">
      <div v-for="m in missions" :key="m.id" class="m stone" :class="{ done: m.progress >= m.goal, claimed: m.claimed }">
        <GameIcon name="target" :size="28" />
        <div class="body">
          <b>{{ m.label }}</b>
          <div class="bar" style="--c: #38B982"><i :style="{ width: (m.progress / m.goal) * 100 + '%' }" /></div>
          <small>{{ m.progress }}/{{ m.goal }} · +{{ m.amber }} Ambre · +{{ m.xp }} XP</small>
        </div>
        <button v-if="!m.claimed" class="btn small" :disabled="m.progress < m.goal" @click="claim(m.id)">Réclamer</button>
        <span v-else class="ok"><GameIcon name="check" :size="18" />Réclamée</span>
      </div>
    </div>

    <div class="page-head ach-head">
      <div>
        <div class="eyebrow">{{ profile.achievements.length }}/{{ ACHIEVEMENTS.length }} débloqués</div>
        <h1>Succès</h1>
      </div>
    </div>
    <div class="achs">
      <div v-for="a in ACHIEVEMENTS" :key="a.id" class="a stone" :class="{ on: profile.achievements.includes(a.id) }">
        <GameIcon :name="profile.achievements.includes(a.id) ? 'trophy' : 'lock'" :size="24" />
        <div><b>{{ a.name }}</b><p>{{ a.description }}</p><small v-if="a.amber">+{{ a.amber }} Ambre</small></div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.missions { display: flex; flex-direction: column; gap: 10px; max-width: 820px }
.m { display: flex; align-items: center; gap: 16px; padding: 16px 18px; color: var(--gold) }
.m .body { flex: 1; display: flex; flex-direction: column; gap: 6px }
.m b { font: 700 19px 'Barlow Condensed'; letter-spacing: .06em; text-transform: uppercase; color: var(--ivory) }
.m small { color: var(--muted); font-size: 12px }
.m.done:not(.claimed) { box-shadow: inset 3px 0 0 #38B982, 0 14px 34px #0009 }
.m.claimed { opacity: .6 }
.ok { display: inline-flex; gap: 6px; align-items: center; color: #38B982; font-size: 13px }
.ach-head { margin-top: 50px }
.achs { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px }
.a { display: flex; gap: 12px; padding: 14px; color: var(--muted); opacity: .6 }
.a.on { opacity: 1; color: var(--gold) }
.a b { font: 700 17px 'Barlow Condensed'; letter-spacing: .06em; text-transform: uppercase; color: var(--ivory) }
.a p { margin: 2px 0; font-size: 12.5px; color: #c9cdbf }
.a small { color: #f0b84e; font-size: 11.5px }
</style>
