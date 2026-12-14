<script setup lang="ts">
import { getCard } from '~/game/data/species'
import { RULES } from '~/game/rules/constants'
import type { Axial } from '~/game/core/hex'
import { unitsOf } from '~/game/rules/queries'
import { useMatch } from '~/stores/match'
import { useProfile } from '~/stores/profile'
import { audio } from '~/services/audio'

const props = defineProps<{ hexAtPoint: (x: number, y: number) => Axial | null }>()
const emit = defineEmits<{ dragging: [uid: string | null] }>()
const match = useMatch()
const profile = useProfile()
const me = computed(() => match.me)
const hand = computed(() => me.value?.hand ?? [])
const unitsOnBoard = computed(() => (match.game ? unitsOf(match.game, match.perspective).length : 0))
const noActionsLeft = computed(() => {
  const v = match.view
  if (!v || !me.value) return false
  const anyAp = Object.values(v.units).some(u => u.owner === match.perspective && u.ap > 0)
  const canDeploy = hand.value.some(c => getCard(c.cardId).cost <= me.value!.energy) && unitsOnBoard.value < RULES.maxUnitsOnBoard
  return !anyAp && !canDeploy
})
const spendPreview = computed(() => {
  const uid = match.selectedCardUid ?? drag.uid
  const c = uid ? hand.value.find(h => h.uid === uid) : null
  return c ? getCard(c.cardId).cost : 0
})

// largeur réelle de la zone de main (sur mobile, le bouton Fin du tour occupe une colonne)
const handEl = ref<HTMLDivElement>()
const handWidth = ref(0)
let ro: ResizeObserver | null = null
onMounted(() => { if (!handEl.value) return; ro = new ResizeObserver(e => { handWidth.value = e[0]!.contentRect.width }); ro.observe(handEl.value) })
onBeforeUnmount(() => ro?.disconnect())

function fanStyle(i: number, n: number) {
  const mid = (n - 1) / 2
  const off = i - mid
  const narrow = typeof window !== 'undefined' && window.innerWidth < 900
  const avail = handWidth.value || window.innerWidth - 250
  // 66 px de carte + ~18 px de marge pour la rotation des cartes extrêmes
  const spread = narrow ? Math.max(8, Math.min(34, (avail - 84) / Math.max(n - 1, 1))) : Math.min(84, 600 / Math.max(n, 1))
  return { '--x': `${off * spread}px`, '--r': `${off * 4.2}deg`, '--y': `${Math.abs(off) ** 1.6 * 4}px`, zIndex: i + 1 }
}
const affordable = (cardId: string) => !!me.value && getCard(cardId).cost <= me.value.energy && unitsOnBoard.value < RULES.maxUnitsOnBoard

// ------------------------------------------------------------ drag & drop
const drag = reactive({ uid: null as string | null, cardId: null as string | null, x: 0, y: 0, active: false, sx: 0, sy: 0 })
function onDown(e: PointerEvent, uid: string, cardId: string) {
  if (e.button === 2) return
  drag.uid = uid; drag.cardId = cardId; drag.sx = e.clientX; drag.sy = e.clientY; drag.x = e.clientX; drag.y = e.clientY; drag.active = false
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp, { once: true })
}
function onMove(e: PointerEvent) {
  drag.x = e.clientX; drag.y = e.clientY
  if (!drag.active && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 10) {
    if (!match.isMyTurn) return
    drag.active = true
    emit('dragging', drag.uid)
    audio.play('card')
  }
  if (drag.active) match.hoverHex = props.hexAtPoint(e.clientX, e.clientY)
}
function onUp(e: PointerEvent) {
  window.removeEventListener('pointermove', onMove)
  const uid = drag.uid
  if (drag.active && uid) {
    const h = props.hexAtPoint(e.clientX, e.clientY)
    if (h) match.requestDeploy(uid, h)
  } else if (uid) {
    match.selectCard(uid)
  }
  drag.active = false; drag.uid = null; drag.cardId = null
  emit('dragging', null)
}
function inspect(cardId: string) { match.inspectCardId = cardId }
onBeforeUnmount(() => window.removeEventListener('pointermove', onMove))
</script>

<template>
  <footer v-if="me" class="handbar">
    <div class="me stone">
      <PlayerAvatar emblem="egg" color="#38B982" :size="50" :level="match.game?.config.mode === 'local' ? null : profile.levelInfo.level" />
      <div class="who">
        <strong>{{ me.name }}</strong>
        <EnergyGems :value="me.energy" :max="me.maxEnergy" :preview="spendPreview" />
      </div>
    </div>

    <div ref="handEl" class="hand" :class="{ inactive: !match.isMyTurn }">
      <TransitionGroup name="deal">
        <div v-for="(c, i) in hand" :key="c.uid" class="slot" :data-uid="c.uid" :style="fanStyle(i, hand.length)"
             :class="{ sel: match.selectedCardUid === c.uid, poor: !affordable(c.cardId), dragging: drag.active && drag.uid === c.uid }"
             @pointerdown="onDown($event, c.uid, c.cardId)" @contextmenu.prevent="inspect(c.cardId)" @mouseenter="audio.play('hover')">
          <GameCard :card-id="c.cardId" />
          <span class="cost" :class="{ poor: !affordable(c.cardId) }">{{ getCard(c.cardId).cost }}</span>
        </div>
      </TransitionGroup>
      <div v-if="!hand.length" class="empty-hand">Main vide</div>
    </div>

    <div class="side stone">
      <div class="deck" title="Pioche"><GameIcon name="deck" :size="18" /><b>{{ me.deck.length }}</b><small>pioche</small></div>
      <div class="deck" title="Dinosaures sur le plateau"><GameIcon name="claw" :size="18" /><b>{{ unitsOnBoard }}/{{ RULES.maxUnitsOnBoard }}</b><small>meute</small></div>
      <button class="end btn" :class="{ ready: noActionsLeft && match.isMyTurn }" :disabled="!match.isMyTurn || match.busy" @click="match.endTurn()">
        <span>{{ match.isMyTurn ? 'Fin du tour' : 'Tour adverse' }}</span>
      </button>
    </div>

    <Teleport to="body">
      <div v-if="drag.active && drag.cardId" class="drag-ghost" :style="{ left: drag.x + 'px', top: drag.y + 'px' }"><GameCard :card-id="drag.cardId" /></div>
    </Teleport>
  </footer>
</template>

<style scoped>
.handbar { display: grid; grid-template-columns: auto 1fr auto; align-items: end; gap: 10px; padding: 0 10px 8px; position: relative; z-index: 5 }
.me { display: flex; align-items: center; gap: 12px; padding: 10px 16px }
.who strong { display: block; font: 700 18px/1 'Barlow Condensed'; letter-spacing: .06em; text-transform: uppercase; margin-bottom: 5px }
.hand { position: relative; height: 168px; display: flex; justify-content: center }
.hand.inactive .slot { filter: brightness(.7) }
.slot { position: absolute; bottom: -26px; width: 116px; left: calc(50% - 58px); transform: translateX(var(--x)) translateY(var(--y)) rotate(var(--r)); transform-origin: 50% 120%; transition: transform .25s cubic-bezier(.2, .9, .3, 1.2), filter .2s; cursor: grab; touch-action: none }
.slot:hover { transform: translateX(var(--x)) translateY(-92px) rotate(0) scale(1.6); z-index: 50 !important }
.slot.sel { transform: translateX(var(--x)) translateY(-34px) rotate(0) scale(1.08); z-index: 49 !important }
/* une carte sélectionnée ne s'agrandit plus au survol : elle recouvrait les cases de déploiement du nid */
.slot.sel:hover { transform: translateX(var(--x)) translateY(-34px) rotate(0) scale(1.08) }
.slot.sel :deep(.gcard) { box-shadow: 0 0 0 2px #38B982, 0 0 24px #38B98288 }
.slot.poor :deep(.gcard) { filter: saturate(.4) brightness(.75) }
.slot.dragging { opacity: .25 }
.cost { position: absolute; left: -7px; top: -7px; width: 26px; height: 26px; display: grid; place-items: center; font: 800 15px/1 'Barlow Condensed'; color: #1a1408; background: linear-gradient(180deg, #f6d68a, #D8A84E 50%, #9c7330); clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%) }
.cost.poor { background: #4a4434; color: #a99b7a }
.empty-hand { align-self: center; color: var(--muted); font-size: 13px }
.side { display: flex; align-items: center; gap: 14px; padding: 10px 14px }
.deck { display: flex; flex-direction: column; align-items: center; color: var(--gold); line-height: 1 }
.deck b { font: 800 18px 'Barlow Condensed'; color: var(--ivory); margin-top: 3px }
.deck small { font-size: 9px; letter-spacing: .14em; text-transform: uppercase; color: var(--muted) }
.end { min-width: 150px; padding: 16px 20px; font-size: 18px }
.end.ready { animation: ready 1.4s ease-in-out infinite }
@keyframes ready { 50% { filter: brightness(1.3); box-shadow: 0 0 26px #D8A84Eaa } }
.deal-enter-active { transition: transform .5s cubic-bezier(.2, .9, .3, 1.1), opacity .4s }
.deal-enter-from { opacity: 0; transform: translateX(420px) translateY(-40px) rotate(25deg) !important }
.deal-leave-active { transition: transform .3s, opacity .3s; position: absolute }
.deal-leave-to { opacity: 0; transform: translateY(-160px) scale(.6) !important }
.drag-ghost { position: fixed; z-index: 200; width: 110px; translate: -50% -60%; rotate: -4deg; pointer-events: none; filter: drop-shadow(0 18px 24px #000c) }
@media (max-width: 900px) {
  .handbar { grid-template-columns: 1fr auto; padding: 0 6px 6px }
  .me { display: none }
  .hand { height: 112px; min-width: 0 }
  .slot { width: 66px; left: calc(50% - 33px); bottom: -14px }
  .slot:hover { transform: translateX(var(--x)) translateY(-60px) rotate(0) scale(1.6) }
  .slot.sel, .slot.sel:hover { transform: translateX(var(--x)) translateY(-24px) rotate(0) scale(1.05) }
  @media (hover: none) { .slot:hover:not(.sel) { transform: translateX(var(--x)) translateY(var(--y)) rotate(var(--r)) } }
  .side { gap: 8px; padding: 6px 8px }
  .deck:first-child { display: none }
  .end { min-width: 104px; padding: 13px 12px; font-size: 15px }
}
</style>
