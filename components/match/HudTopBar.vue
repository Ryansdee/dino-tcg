<script setup lang="ts">
import { RULES } from '~/game/rules/constants'
import { useMatch } from '~/stores/match'

const emit = defineEmits<{ menu: [] }>()
const match = useMatch()
const foe = computed(() => match.foe)
const st = computed(() => match.game)
const foeColor = '#C84949'
const diffLabel = computed(() => {
  const d = foe.value?.difficulty
  return foe.value?.controller === 'human' ? 'Joueur local' : d === 'easy' ? 'IA · Facile' : d === 'hard' ? 'IA · Difficile' : 'IA · Normal'
})
const foeUnits = computed(() => (match.view ? Object.values(match.view.units).filter(u => u.owner !== match.perspective).length : 0))
</script>

<template>
  <header v-if="st && foe" class="topbar">
    <div class="foe stone">
      <PlayerAvatar emblem="claw" :color="foeColor" :size="46" />
      <div class="who">
        <strong>{{ foe.name }}</strong>
        <small>{{ diffLabel }}<span v-if="match.aiThinking" class="thinking"> · réfléchit<i>.</i><i>.</i><i>.</i></span></small>
      </div>
      <div class="sep" />
      <EnergyGems :value="foe.energy" :max="foe.maxEnergy" compact />
      <div class="stat" title="Cartes en main / pioche"><GameIcon name="cards" :size="17" /><b>{{ foe.hand.length }}</b><small>/{{ foe.deck.length }}</small></div>
      <div class="stat" title="Dinosaures visibles"><GameIcon name="claw" :size="17" /><b>{{ foeUnits }}</b></div>
    </div>

    <div class="center stone gold-edge">
      <div class="dom mine" title="Votre domination">
        <GameIcon name="domination" :size="16" />
        <b>{{ match.me?.domination ?? 0 }}</b>
      </div>
      <div class="round">
        <small>Manche</small>
        <b>{{ st.round }}<span>/{{ st.config.maxRounds }}</span></b>
      </div>
      <div class="dom foe-dom" title="Domination adverse">
        <b>{{ foe.domination }}</b>
        <GameIcon name="domination" :size="16" />
      </div>
      <div class="dom-track"><i class="m" :style="{ width: ((match.me?.domination ?? 0) / RULES.dominationToWin) * 50 + '%' }" /><i class="f" :style="{ width: (foe.domination / RULES.dominationToWin) * 50 + '%' }" /></div>
    </div>

    <div class="right stone">
      <div class="nest" title="Nid adverse">
        <GameIcon name="nest" :size="20" />
        <div>
          <small>Nid adverse</small>
          <div class="bar" style="--c: #C84949; width: 110px"><i :style="{ width: (foe.nestHp / RULES.nestHp) * 100 + '%' }" /></div>
        </div>
        <b>{{ foe.nestHp }}</b>
      </div>
      <button class="icon-btn" title="Menu" @click="emit('menu')"><GameIcon name="menu" /></button>
    </div>
  </header>
</template>

<style scoped>
.topbar { display: grid; grid-template-columns: 1fr auto 1fr; gap: 10px; align-items: stretch; padding: 8px 10px 0 }
.stone { display: flex; align-items: center; gap: 12px; padding: 7px 14px }
.foe { justify-self: start; min-width: 0 }
.who { display: flex; flex-direction: column; min-width: 0 }
.who strong { font: 700 18px/1 'Barlow Condensed'; letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
.who small { color: var(--muted); font-size: 11px; white-space: nowrap }
.thinking { color: var(--gold) }
.thinking i { font-style: normal; animation: dot 1.2s infinite }
.thinking i:nth-child(2) { animation-delay: .2s } .thinking i:nth-child(3) { animation-delay: .4s }
@keyframes dot { 50% { opacity: 0 } }
.sep { width: 1px; align-self: stretch; background: var(--line) }
.stat { display: flex; align-items: center; gap: 5px; color: var(--muted) }
.stat b { font: 700 18px 'Barlow Condensed'; color: var(--ivory) }
.stat small { color: var(--muted) }
.center { position: relative; gap: 18px; padding: 6px 22px 12px; justify-content: center }
.round { display: flex; flex-direction: column; align-items: center; line-height: 1 }
.round small { font-size: 9px; letter-spacing: .25em; text-transform: uppercase; color: var(--gold) }
.round b { font: 800 30px/1 'Barlow Condensed'; color: var(--ivory) }
.round b span { font-size: 15px; color: var(--muted) }
.dom { display: flex; align-items: center; gap: 6px; font: 800 24px 'Barlow Condensed' }
.dom.mine { color: #38B982 } .dom.foe-dom { color: #C84949 }
.dom-track { position: absolute; left: 14px; right: 14px; bottom: 5px; height: 3px; background: #000a; display: flex; justify-content: space-between }
.dom-track i { display: block; height: 100%; transition: width .6s }
.dom-track .m { background: #38B982 } .dom-track .f { background: #C84949 }
.right { justify-self: end; gap: 14px }
.nest { display: flex; align-items: center; gap: 9px; color: #C84949 }
.nest small { display: block; font-size: 10px; letter-spacing: .14em; text-transform: uppercase; color: var(--muted); margin-bottom: 3px }
.nest b { font: 800 22px 'Barlow Condensed'; color: var(--ivory) }
@media (max-width: 900px) {
  .topbar { grid-template-columns: 1fr auto; padding: 6px 6px 0; gap: 6px }
  .center { grid-column: 1 / -1; order: -1; padding: 4px 14px 9px }
  .foe .stat, .foe .sep, .foe :deep(.gems svg) { display: none }
  .stone { padding: 5px 9px; gap: 8px }
  .nest small, .nest .bar { display: none }
}
</style>
