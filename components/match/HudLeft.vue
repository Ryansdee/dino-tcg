<script setup lang="ts">
import { EVENTS } from '~/game/data/events'
import { RULES } from '~/game/rules/constants'
import { canStillDeploy } from '~/game/engine/engine'
import { useMatch } from '~/stores/match'

const match = useMatch()
const st = computed(() => match.game)
const evIcon: Record<string, string> = { rain: 'rain', drought: 'sun', fog: 'fog', storm: 'storm', migration: 'herd', bloom: 'bloom', eruption: 'volcano', night: 'moon' }
const active = computed(() => (st.value?.event.active && st.value.round <= st.value.event.activeUntil ? EVENTS[st.value.event.active] : null))
const next = computed(() => (st.value ? EVENTS[st.value.event.next] : null))
const inRounds = computed(() => (st.value ? st.value.event.nextRound - st.value.round : 0))
const foeUnits = computed(() => (match.view ? Object.values(match.view.units).filter(u => u.owner !== match.perspective).length : 0))
const foeCanDeploy = computed(() => (st.value ? canStillDeploy(st.value, match.perspective === 0 ? 1 : 0) : true))
const zones = computed(() => (st.value ? Object.values(st.value.cells).filter(c => c.biome === 'strategic') : []))
const logBox = ref<HTMLElement>()
const logs = computed(() => (st.value?.log ?? []).slice(-60))
watch(() => logs.value.length, () => nextTick(() => { if (logBox.value) logBox.value.scrollTop = logBox.value.scrollHeight }))
const tone = (p: number | null) => (p === null ? 'neutral' : p === match.perspective ? 'mine' : 'foe')
</script>

<template>
  <aside v-if="st" class="left">
    <section class="stone ev">
      <div class="eyebrow">Événement</div>
      <div v-if="active" class="ev-card active">
        <GameIcon :name="evIcon[active.id]!" :size="30" />
        <div><strong>{{ active.name }}</strong><p>{{ active.description }}</p><small>Jusqu'à la manche {{ st.event.activeUntil }}</small></div>
      </div>
      <div v-else class="calm muted">Ciel calme sur l'île.</div>
      <div v-if="next" class="ev-card next">
        <GameIcon :name="evIcon[next.id]!" :size="22" />
        <div><strong>{{ next.name }}</strong><small>dans {{ inRounds }} manche{{ inRounds > 1 ? 's' : '' }} · {{ next.short }}</small></div>
      </div>
    </section>

    <section class="stone obj">
      <div class="eyebrow">Objectifs</div>
      <div class="o">
        <GameIcon name="nest" :size="18" />
        <span>Détruire le nid</span>
        <div class="bar" style="--c: #C84949"><i :style="{ width: (1 - (match.foe?.nestHp ?? 0) / RULES.nestHp) * 100 + '%' }" /></div>
        <b>{{ match.foe?.nestHp }}</b>
      </div>
      <div class="o">
        <GameIcon name="domination" :size="18" />
        <span>Domination</span>
        <div class="bar" style="--c: #38B982"><i :style="{ width: ((match.me?.domination ?? 0) / RULES.dominationToWin) * 100 + '%' }" /></div>
        <b>{{ match.me?.domination }}/{{ RULES.dominationToWin }}</b>
      </div>
      <div class="o">
        <GameIcon name="skull" :size="18" />
        <span>Extinction</span>
        <small class="muted">{{ foeUnits }} visible{{ foeUnits > 1 ? 's' : '' }} · {{ foeCanDeploy ? 'renforts restants' : 'plus de renforts' }}</small>
      </div>
      <div class="zones">
        <span v-for="z in zones" :key="z.q + ',' + z.r" class="z" :class="z.owner === null || z.owner === undefined ? 'free' : z.owner === match.perspective ? 'mine' : 'foe'" :title="z.owner === null || z.owner === undefined ? 'Zone libre' : z.owner === match.perspective ? 'Zone contrôlée' : 'Zone adverse'"><GameIcon name="domination" :size="14" /></span>
        <small class="muted">+1 domination par zone à chaque fin de tour</small>
      </div>
    </section>

    <section class="stone log">
      <div class="eyebrow">Chronique</div>
      <ol ref="logBox">
        <li v-for="(l, i) in logs" :key="i" :class="[l.kind, tone(l.player)]"><span class="r">{{ l.round }}</span>{{ l.text }}</li>
      </ol>
    </section>
  </aside>
</template>

<style scoped>
.left { display: flex; flex-direction: column; gap: 8px; min-height: 0; height: 100% }
section { padding: 12px 13px }
.eyebrow { margin-bottom: 9px; font-size: 10px }
.ev-card { display: flex; gap: 10px; align-items: flex-start }
.ev-card.active { color: #f0c26a }
.ev-card strong { display: block; font: 700 17px/1.1 'Barlow Condensed'; text-transform: uppercase; letter-spacing: .05em; color: var(--ivory) }
.ev-card p { margin: 3px 0; font-size: 12px; line-height: 1.35; color: #c9cdbf }
.ev-card small { font-size: 11px; color: var(--muted) }
.ev-card.next { margin-top: 10px; padding-top: 10px; border-top: 1px dashed var(--line); color: var(--muted) }
.ev-card.next strong { font-size: 14px }
.calm { font-size: 12px }
.o { display: grid; grid-template-columns: 18px 1fr 64px auto; align-items: center; gap: 8px; font-size: 12.5px; margin-bottom: 8px; color: var(--ivory) }
.o > :first-child { color: var(--gold) }
.o .bar { height: 5px }
.o b { font: 700 14px 'Barlow Condensed'; min-width: 32px; text-align: right }
.o small { grid-column: span 2; font-size: 11px }
.zones { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; margin-top: 4px }
.zones small { width: 100%; font-size: 10.5px; margin-top: 3px }
.z { display: grid; place-items: center; width: 24px; height: 24px; clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%); background: #2a332c; color: #D8A84E }
.z.mine { background: #38B982; color: #04140c } .z.foe { background: #C84949; color: #1b0505 }
.log { flex: 1; min-height: 120px; display: flex; flex-direction: column }
.log ol { list-style: none; margin: 0; padding: 0 4px 0 0; overflow-y: auto; flex: 1; font-size: 12px; line-height: 1.4 }
.log li { padding: 4px 0 4px 8px; border-left: 2px solid #ffffff14; margin-bottom: 2px; color: #c9cdbf }
.log li .r { display: inline-block; min-width: 18px; color: var(--muted); font: 700 11px 'Barlow Condensed' }
.log li.mine { border-left-color: #38B98288 } .log li.foe { border-left-color: #C8494988 }
.log li.event { color: #f0c26a } .log li.victory { color: var(--gold); font-weight: 700 }
.log li.combat.foe { color: #e8b0a8 }
</style>
