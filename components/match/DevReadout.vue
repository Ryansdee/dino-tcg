<script setup lang="ts">
/** Affichage de debug du niveau de développement (dev uniquement) : ce qu'une capture doit montrer pour prouver qu'un système fonctionne. */
import { SCENE_BY_ID } from '~/game/dev/scenarios'
import { useMatch } from '~/stores/match'
import { visibleCells } from '~/game/rules/fog'
import { cardOf, effectiveAtk, effectiveSpeed, effectiveArmor } from '~/game/rules/queries'

const match = useMatch()
const router = useRouter()
const open = ref(typeof window === "undefined" || window.innerWidth >= 760)
const scene = computed(() => (match.devScene ? SCENE_BY_ID[match.devScene] : null))
const g = computed(() => match.game)
const unit = computed(() => (match.selectedUnitId && g.value ? g.value.units[match.selectedUnitId] ?? null : null))
const stats = computed(() => {
  const s = g.value, u = unit.value
  if (!s || !u) return null
  return { name: cardOf(u).species.name, atk: effectiveAtk(s, u), speed: effectiveSpeed(s, u), armor: Math.round(effectiveArmor(s, u) * 100) }
})
const visibleCount = computed(() => (g.value ? visibleCells(g.value, 0).size : 0))
const unitCount = computed(() => {
  const all = Object.values(g.value?.units ?? {})
  return { mine: all.filter(u => u.owner === 0).length, foe: all.filter(u => u.owner === 1).length, foeSeen: Object.values(match.view?.units ?? {}).filter(u => u.owner === 1).length }
})
function reload() { if (match.devScene) router.push({ path: '/dev', query: { scene: match.devScene } }) }
</script>

<template>
  <aside v-if="scene && g" class="dev" :class="{ closed: !open }" data-testid="dev-readout">
    <header>
      <b>DEV · {{ scene.system }}</b>
      <button @click="reload">Recharger</button>
      <button @click="router.push('/dev')">Index</button>
      <button @click="open = !open">{{ open ? '–' : '+' }}</button>
    </header>
    <template v-if="open">
      <div class="title">{{ scene.title }}</div>
      <ol class="checks"><li v-for="c in scene.checks" :key="c">{{ c }}</li></ol>
      <dl>
        <dt>Manche / tour</dt><dd>{{ g.round }} · joueur {{ g.current }} · {{ g.phase }}<template v-if="g.winner !== null"> · gagnant {{ g.winner }} ({{ g.winReason }})</template></dd>
        <dt>Énergie</dt><dd>{{ g.players[0].energy }}/{{ g.players[0].maxEnergy }} · main {{ g.players[0].hand.length }} · pioche {{ g.players[0].deck.length }}</dd>
        <dt>Domination</dt><dd>{{ g.players[0].domination }} – {{ g.players[1].domination }}</dd>
        <dt>Nids (PV)</dt><dd>{{ g.players[0].nestHp }} – {{ g.players[1].nestHp }}</dd>
        <dt>Unités</dt><dd>moi {{ unitCount.mine }} · IA {{ unitCount.foe }} (vues {{ unitCount.foeSeen }}) · cases visibles {{ visibleCount }}</dd>
        <dt>Événement</dt><dd>{{ g.event.active ?? '—' }} · prochain {{ g.event.next }} (m{{ g.event.nextRound }})</dd>
        <template v-if="unit && stats">
          <dt>Sélection</dt><dd>{{ stats.name }} @ {{ unit.pos.q }},{{ unit.pos.r }}</dd>
          <dt>PV / ATQ</dt><dd>{{ unit.hp }}/{{ unit.maxHp }} · atk eff. {{ stats.atk }} · armure {{ stats.armor }} %</dd>
          <dt>PA / vitesse</dt><dd>{{ unit.ap }} · {{ stats.speed }} · recharge {{ unit.cooldown }}</dd>
          <dt>Faim / eau / end.</dt><dd>{{ unit.hunger }} / {{ unit.thirst }} / {{ unit.stamina }}</dd>
          <dt>Statuts</dt><dd>{{ unit.statuses.map(x => `${x.id}(${x.turns})`).join(', ') || '—' }} · mutation {{ unit.mutation }} %</dd>
        </template>
        <template v-if="match.pending">
          <dt>Aperçu</dt><dd>{{ match.pending.title }}</dd>
          <dt>Détail</dt><dd>{{ [...match.pending.lines.map(l => l.text), ...match.pending.notes].join(' · ') }}</dd>
        </template>
      </dl>
      <ul class="log"><li v-for="(l, i) in g.log.slice(-4)" :key="i">{{ l.text }}</li></ul>
    </template>
  </aside>
</template>

<style scoped>
.dev { position: fixed; left: 10px; top: 80px; z-index: 60; width: min(380px, 94vw); max-height: calc(100vh - 260px); overflow-y: auto; background: #050807ee; border: 1px dashed #38B982; color: #cfe9da; font: 11.5px/1.45 ui-monospace, Consolas, monospace; padding: 8px 10px }
.dev.closed { max-height: none }
header { display: flex; gap: 6px; align-items: center }
header b { flex: 1; color: #38B982; letter-spacing: .06em }
header button { background: #183C2D; color: #E8E2CD; border: 1px solid #38B98266; font: inherit; padding: 2px 7px; cursor: pointer }
.title { color: #D8A84E; margin: 6px 0 2px; font-weight: 700 }
.checks { margin: 0 0 6px; padding-left: 18px; color: #b9c9bf }
dl { display: grid; grid-template-columns: 118px 1fr; gap: 1px 8px; margin: 0 }
dt { color: #7fa491 } dd { margin: 0; color: #E8E2CD }
.log { margin: 6px 0 0; padding-left: 14px; color: #9aa79e }
</style>
