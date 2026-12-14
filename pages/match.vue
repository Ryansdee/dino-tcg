<script setup lang="ts">
import type { Axial } from '~/game/core/hex'
import type { Difficulty, GameMode } from '~/game/engine/types'
import { useMatch } from '~/stores/match'
import { useProfile } from '~/stores/profile'
import { useSettings } from '~/stores/settings'

definePageMeta({ layout: false })
const route = useRoute()
const router = useRouter()
const match = useMatch()
const profile = useProfile()
const settings = useSettings()
const board = ref<{ hexAtPoint: (x: number, y: number) => Axial | null }>()
const dragUid = ref<string | null>(null)
const menuOpen = ref(false)
const leftOpen = ref(false)
const confirmQuit = ref(false)

function startFromQuery() {
  const q = route.query
  if (q.resume || (!q.mode && match.hasSave)) { if (match.resume()) return }
  const mode = (String(q.mode ?? 'ai') as GameMode)
  match.start({
    mode: ['ai', 'local', 'training', 'tutorial'].includes(mode) ? mode : 'ai',
    difficulty: (['easy', 'normal', 'hard'].includes(String(q.difficulty)) ? q.difficulty : 'normal') as Difficulty,
    seed: q.seed ? String(q.seed).toUpperCase().slice(0, 12) : undefined,
    fog: q.fog !== '0',
  })
  router.replace({ query: {} })
}
onMounted(() => {
  if (!match.game) startFromQuery()
  // test hook (dev builds only): lets Playwright drive the match
  if (import.meta.dev) {
    const w = window as unknown as { __match: typeof match; __ai?: unknown }
    w.__match = match
    // playtest automatisé : le « joueur » demande conseil à l'IA puis agit via l'interface
    void import('~/game/ai/ai').then(m => { w.__ai = { decide: (diff: Difficulty) => m.decideAction(match.game!, match.perspective, diff).action } })
  }
})
onBeforeUnmount(() => { match.paused = false; match.leave() })

const hexAtPoint = (x: number, y: number) => board.value?.hexAtPoint(x, y) ?? null
// plateau 3D (three.js) chargé à la demande ; repli automatique sur le SVG sans WebGL
const Board3D = defineAsyncComponent(() => import('~/components/board/Board3D.vue'))
const no3d = ref(false)
const use3d = computed(() => settings.board3d && !no3d.value)
function on3dUnsupported(reason: string) { console.warn('[plateau 3D] indisponible, repli 2D :', reason); no3d.value = true }
const hasSelection = computed(() => !!match.selectedUnitId || !!match.selectedCardUid)
function again() {
  if (match.devScene) { router.push({ path: '/dev', query: { scene: match.devScene } }); return }
  const s = match.setup
  match.abandonSave()
  if (s) match.start({ ...s, seed: undefined })
}
function toMenu() { router.push(match.devScene ? '/dev' : '/') }
const devMode = import.meta.dev
async function surrender() { confirmQuit.value = false; menuOpen.value = false; await match.surrender() }
watch(menuOpen, v => { match.paused = v })
const modeLabel = computed(() => ({ ai: 'Contre l\'IA', local: '1 contre 1 local', training: 'Entraînement', tutorial: 'Tutoriel', online: 'En ligne' })[match.game?.config.mode ?? 'ai'])
</script>

<template>
  <div class="match" :class="{ 'has-sel': hasSelection, 'has-pending': !!match.pending }">
    <HudTopBar @menu="menuOpen = true" />

    <div class="main">
      <div class="col-left" :class="{ open: leftOpen }"><HudLeft /></div>
      <div class="col-board">
        <Board3D v-if="use3d" ref="board" :drag-card-uid="dragUid" @unsupported="on3dUnsupported" />
        <GameBoard v-else ref="board" :drag-card-uid="dragUid" />
        <button class="icon-btn left-toggle" title="Événements et chronique" @click="leftOpen = !leftOpen"><GameIcon name="log" /></button>
        <MatchConfirm />
        <MatchBanner />
        <TutorialCoach />
      </div>
      <div class="col-right"><HudInspector /><button v-if="hasSelection" class="icon-btn sheet-close" @click="match.clearSelection()"><GameIcon name="close" /></button></div>
    </div>

    <HudHand :hex-at-point="hexAtPoint" @dragging="dragUid = $event" />

    <CardInspectModal :card-id="match.inspectCardId" @close="match.inspectCardId = null" />

    <Transition name="fade">
      <div v-if="match.handoff" class="handoff">
        <div class="stone gold-edge box">
          <GameIcon name="egg" :size="40" />
          <h2>Au tour de {{ match.me?.name }}</h2>
          <p>Passez l'appareil. Le plateau reste caché pour préserver le brouillard de guerre.</p>
          <button class="btn big" @click="match.acceptHandoff()">Je suis prêt</button>
        </div>
      </div>
    </Transition>

    <Transition name="fade">
      <div v-if="menuOpen" class="pause" @click.self="menuOpen = false">
        <div class="stone gold-edge box">
          <div class="eyebrow">{{ modeLabel }} · graine {{ match.game?.config.seed }}</div>
          <h2>Pause</h2>
          <AudioSettings />
          <label class="check"><input v-model="settings.confirmMoves" type="checkbox" @change="settings.persist()"> Demander confirmation des déplacements</label>
          <label class="check"><input v-model="settings.board3d" type="checkbox" @change="settings.persist()"> Plateau en 3D</label>
          <p v-if="no3d" class="warn3d">La 3D n'est pas disponible sur cet appareil (WebGL) : plateau 2D utilisé.</p>
          <label class="speed">Vitesse d'animation
            <select v-model.number="settings.animationSpeed" class="field" @change="settings.persist()"><option :value="0.75">Lente</option><option :value="1">Normale</option><option :value="1.6">Rapide</option><option :value="2.5">Très rapide</option></select>
          </label>
          <div class="btns">
            <button class="btn" @click="menuOpen = false">Reprendre</button>
            <NuxtLink to="/wiki" class="btn ghost">Règles du jeu (wiki)</NuxtLink>
            <button class="btn ghost" @click="toMenu">Quitter (partie sauvegardée)</button>
            <button v-if="!confirmQuit" class="btn ghost" :disabled="match.game?.phase !== 'playing'" @click="confirmQuit = true">Abandonner</button>
            <button v-else class="btn danger" @click="surrender">Confirmer l'abandon</button>
          </div>
        </div>
      </div>
    </Transition>

    <DevReadout v-if="devMode && match.devScene" />

    <MatchResult @again="again" @menu="toMenu" />
  </div>
</template>

<style scoped>
.match { position: fixed; inset: 0; display: grid; grid-template-rows: auto 1fr auto; background: radial-gradient(ellipse at 50% 40%, #0f2420, #050807 75%); overflow: clip; user-select: none }
.main { position: relative; display: grid; grid-template-columns: minmax(230px, 270px) 1fr minmax(280px, 330px); gap: 8px; padding: 8px 10px 0; min-height: 0 }
.col-left, .col-right { min-height: 0; position: relative }
.col-board { position: relative; min-height: 0; clip-path: var(--chamfer); border: 1px solid #D8A84E2a; box-shadow: inset 0 0 60px #000 }
.left-toggle, .sheet-close { display: none }
.handoff, .pause { position: fixed; inset: 0; z-index: 120; display: grid; place-items: center; background: #030605f2; padding: 16px }
.pause { background: #000b; backdrop-filter: blur(5px) }
.box { width: min(480px, 100%); padding: 28px; display: flex; flex-direction: column; gap: 14px; text-align: left }
.handoff .box { align-items: center; text-align: center; color: var(--gold) }
.handoff h2, .pause h2 { font-size: 44px; color: var(--ivory) }
.handoff p { color: #c9cdbf; margin: 0 }
.check, .speed { display: flex; gap: 10px; align-items: center; font-size: 14px }
.speed { justify-content: space-between }
.btns { display: flex; flex-direction: column; gap: 8px; margin-top: 6px }
.warn3d { margin: 0; font-size: 12px; color: #e0b44c }
@media (max-width: 1180px) { .main { grid-template-columns: 200px 1fr 250px } }
@media (max-width: 900px) {
  .main { grid-template-columns: 1fr; padding: 6px 6px 0; overflow: hidden }
  .col-left { position: absolute; z-index: 25; left: 6px; top: 6px; bottom: 0; width: min(300px, 86vw); transform: translateX(-110%); transition: transform .3s }
  .col-left.open { transform: none }
  .left-toggle { display: grid; position: absolute; left: 10px; top: 10px; z-index: 26 }
  .col-right { position: absolute; z-index: 24; left: 6px; right: 6px; bottom: 0; height: 42%; display: flex; flex-direction: column; transform: translateY(110%); transition: transform .3s }
  .col-right > :deep(.insp) { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain }
  .has-sel:not(.has-pending) .col-right { transform: none }
  .sheet-close { display: grid; position: absolute; right: 8px; top: 8px; z-index: 2 }
}
</style>
