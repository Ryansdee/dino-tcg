<script setup lang="ts">
/**
 * Plateau 3D (three.js). Même contrat que GameBoard (SVG) : prop dragCardUid, expose hexAtPoint.
 * La scène est dans render/three/island.ts ; ici : liaison avec le store, souris/tactile,
 * et un calque HTML projeté (barres de vie, badges, textes flottants, ancres [data-hex]).
 */
import { type Axial, hexKey, parseKey, hexEq } from '~/game/core/hex'
import { planPath } from '~/game/engine/engine'
import { reachableHexes, attackOptions, abilityOptions } from '~/game/engine/legal'
import { deployCells, unitAt } from '~/game/rules/queries'
import { concealment } from '~/game/rules/fog'
import { RULES } from '~/game/rules/constants'
import { useMatch } from '~/stores/match'
import { useSettings } from '~/stores/settings'
import { fx } from '~/render/animator'
import { BIOME_ELEVATION, hexCenter, setElevationLookup } from '~/render/geometry'
import { Island3D, type Highlight, type UnitDraw } from '~/render/three/island'
import { axialToWorld, fxToWorld } from '~/render/three/coords'
import gsap from 'gsap'

const props = defineProps<{ dragCardUid?: string | null }>()
const emit = defineEmits<{ unsupported: [reason: string] }>()
const match = useMatch()
const settings = useSettings()
const wrap = ref<HTMLDivElement>()
const host = ref<HTMLDivElement>()
const overlay = ref<HTMLDivElement>()
let island: Island3D | null = null

// ---------------------------------------------------------------- état du jeu (comme GameBoard)
const view = computed(() => match.view)
const elevationPx = (h: Axial) => BIOME_ELEVATION[view.value?.cells[hexKey(h)]?.biome ?? ''] ?? 0
setElevationLookup(elevationPx) // l'animateur calcule ses positions avec le relief
const cells = computed(() => (view.value ? Object.values(view.value.cells) : []))
const cellKeys = computed(() => cells.value.map(c => hexKey(c)))
const visible = computed(() => match.visible)
const selected = computed(() => (match.selectedUnitId && view.value ? view.value.units[match.selectedUnitId] : undefined))
const mySelected = computed(() => (selected.value && selected.value.owner === match.perspective && match.isMyTurn ? selected.value : undefined))
const reach = computed(() => (mySelected.value && view.value && !match.abilityMode ? reachableHexes(view.value, mySelected.value) : new Map<string, number>()))
const attacks = computed(() => (mySelected.value && view.value && !match.abilityMode ? attackOptions(view.value, mySelected.value) : []))
const abilities = computed(() => (mySelected.value && view.value && match.abilityMode ? abilityOptions(view.value, mySelected.value) : []))
const deployTargets = computed(() => {
  const uid = props.dragCardUid ?? match.selectedCardUid
  if (!uid || !view.value || !match.isMyTurn) return []
  return deployCells(view.value, match.perspective)
})
const previewPath = computed<Axial[] | null>(() => {
  const p = match.pending
  if (p?.action.type === 'move') return p.action.path ?? null
  const h = match.hoverHex
  if (!h || !mySelected.value || !view.value || !reach.value.has(hexKey(h))) return null
  return planPath(view.value, mySelected.value, h)?.path ?? null
})
const pathEnd = computed(() => (previewPath.value?.length ? previewPath.value[previewPath.value.length - 1]! : null))
const pathCost = computed(() => (pathEnd.value ? reach.value.get(hexKey(pathEnd.value)) ?? 0 : 0))
const event = computed(() => (view.value?.event.active && view.value.round <= view.value.event.activeUntil ? view.value.event.active : null))
const owners = [0, 1] as const
const nestOf = (o: 0 | 1) => view.value?.players[o].nest
const nestHp = (o: 0 | 1) => view.value?.players[o].nestHp ?? 0

const unitLabels = computed(() => {
  const v = view.value
  if (!v) return []
  return Object.values(v.units).map(u => {
    const mine = u.owner === match.perspective
    const st: string[] = []
    for (const s of u.statuses) { if (s.id === 'stunned') st.push('#e0c84c'); if (s.id === 'bleeding') st.push('#e05252'); if (s.id === 'fortified') st.push('#7fb6e8') }
    if (u.hunger < RULES.lowThreshold) st.push('#e08a4c')
    if (u.thirst < RULES.lowThreshold) st.push('#5fb5e8')
    if (u.mutated) st.push('#D8A84E')
    const frac = Math.max(0, u.hp) / u.maxHp
    return { id: u.id, mine, hp: u.hp, frac, color: frac > 0.6 ? '#4fd08f' : frac > 0.3 ? '#e0b44c' : '#e05252', ap: mine && match.isMyTurn ? u.ap : -1, statuses: st }
  })
})
const badges = computed(() => [
  ...attacks.value.map(a => ({ k: hexKey(a.at), kind: 'atk', text: (a.strike.lethal ? 'LÉTAL' : `-${a.strike.damage}`) + (a.strike.counter ? ` / ${a.strike.counter}` : '') })),
  ...abilities.value.map(a => ({ k: hexKey(a.at), kind: 'abl', text: a.strike.lethal ? 'LÉTAL' : `-${a.strike.damage}` })),
])
const floaters = computed(() => fx.floaters.map(f => {
  const w = fxToWorld(f.x, f.y + 30, elevationPx)
  return { ...f, wx: w.x, wz: w.z }
}))

// ---------------------------------------------------------------- liaison scène
function highlights(): Highlight[] {
  const out: Highlight[] = []
  for (const h of deployTargets.value) out.push({ h, kind: 'deploy' })
  for (const [k] of reach.value) out.push({ h: parseKey(k), kind: 'reach' })
  for (const a of attacks.value) out.push({ h: a.at, kind: 'attack' })
  for (const a of abilities.value) { out.push({ h: a.at, kind: 'ability' }); if (a.landing) out.push({ h: a.landing, kind: 'landing' }) }
  if (selected.value) out.push({ h: selected.value.pos, kind: 'selected' })
  if (match.hoverHex && match.isMyTurn) out.push({ h: match.hoverHex, kind: 'hover' })
  if (match.pending?.hex) out.push({ h: match.pending.hex, kind: 'pending' })
  return out
}

function unitDraws(): UnitDraw[] {
  const v = view.value
  if (!v) return []
  const out: UnitDraw[] = []
  for (const u of Object.values(v.units)) {
    const mine = u.owner === match.perspective
    const o = fx.overrides[u.id]
    const base = axialToWorld(u.pos)
    let x = base.x, z = base.z, lift = 0
    if (o) {
      const c = hexCenter(u.pos)
      if (Math.abs(o.x - c.x) < 0.5 && o.y < c.y - 2) lift = (c.y - o.y) / 40 // chute du déploiement
      else { const w = fxToWorld(o.x, o.y, elevationPx); x = w.x; z = w.z }
      lift += o.lift / 40
    }
    out.push({ id: u.id, cardId: u.cardId, owner: u.owner, x, z, lift, scale: o?.scale ?? 1, mine, selected: match.selectedUnitId === u.id, concealed: mine && v.config.fog && concealment(v, u) > 0, opacity: 1, ghost: false })
  }
  for (const g of fx.ghosts) {
    const w = fxToWorld(g.x, g.y, elevationPx)
    out.push({ id: g.id, cardId: g.cardId, owner: g.owner, x: w.x, z: w.z, lift: 0, scale: g.scale, mine: g.owner === match.perspective, selected: false, concealed: false, opacity: g.opacity, ghost: true })
  }
  return out
}

/** Place chaque élément du calque HTML sur sa projection (appelé à chaque image). */
function layout() {
  if (!island || !overlay.value) return
  for (const el of overlay.value.children as HTMLCollectionOf<HTMLElement>) {
    let p: { x: number; y: number } | null = null
    const d = el.dataset
    if (d.unit) { const t = island.unitTop(d.unit); p = t && island.project(t.x, t.y, t.z) }
    else if (d.hex || d.at) {
      const h = parseKey((d.hex ?? d.at)!), w = axialToWorld(h)
      p = island.project(w.x, island.topAt(h) + Number(d.dy ?? 0), w.z + Number(d.dz ?? 0))
    } else if (d.wx) p = island.project(Number(d.wx), Number(d.wy), Number(d.wz))
    if (p) { el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`; el.style.visibility = '' }
    else el.style.visibility = 'hidden'
  }
}

function onFrame() {
  if (!island) return
  const t = performance.now() / 1000
  island.setUnits(unitDraws(), t)
  island.setBursts(fx.bursts.map(b => { const w = fxToWorld(b.x, b.y, elevationPx); return { id: b.id, x: w.x, z: w.z, kind: b.kind, color: b.color } }), t)
  if (fx.shake > 0.05) island.shake(fx.shake)
  layout()
}

// ---------------------------------------------------------------- souris / tactile
const pointers = new Map<number, { x: number; y: number }>()
let down: { x: number; y: number; button: number; multi: boolean } | null = null
function onPointerDown(e: PointerEvent) {
  if ((e.target as HTMLElement).closest('.cam-controls')) return
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 1) down = { x: e.clientX, y: e.clientY, button: e.button, multi: false }
  else if (down) down.multi = true
}
function onPointerMove(e: PointerEvent) {
  if (!island) return
  const h = island.pick(e.clientX, e.clientY)
  if (!h || !match.hoverHex || !hexEq(h, match.hoverHex)) match.hoverHex = h
}
function onPointerUp(e: PointerEvent) {
  pointers.delete(e.pointerId)
  if (!down || (e.target as HTMLElement).closest('.cam-controls')) { if (!pointers.size) down = null; return }
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y)
  if (pointers.size === 0) {
    if (!down.multi && moved < 8 && down.button === 0 && island) { const h = island.pick(e.clientX, e.clientY); if (h) match.onHexClick(h) }
    down = null
  }
}
function onContext(e: MouseEvent) {
  e.preventDefault()
  const h = island?.pick(e.clientX, e.clientY)
  const v = match.view
  if (!h || !v || (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8)) return // clic droit glissé = rotation
  const u = unitAt(v, h)
  if (u) match.inspectCardId = u.cardId
}
function hexAtPoint(x: number, y: number): Axial | null { return island?.pick(x, y) ?? null }
defineExpose({ hexAtPoint })

// ---------------------------------------------------------------- cycle de vie
const SHEET_BREAKPOINT = 900
let ro: ResizeObserver | null = null
onMounted(() => {
  const narrow = window.innerWidth <= SHEET_BREAKPOINT || matchMedia('(pointer: coarse)').matches
  try {
    island = new Island3D(host.value!, { lowPower: narrow })
  } catch (err) {
    emit('unsupported', String((err as Error)?.message ?? err))
    return
  }
  island.onFrame = onFrame
  island.setReducedMotion(settings.reducedMotion)
  ro = new ResizeObserver(() => island?.resize())
  ro.observe(wrap.value!)
  watchEffect(() => { if (island && cells.value.length) island.setBoard(cells.value, visible.value) })
  watchEffect(() => island?.setHighlights(highlights()))
  watchEffect(() => island?.setPath(previewPath.value))
  watchEffect(() => island?.setEvent(event.value))
  watchEffect(() => island?.setPerspective(match.perspective))
  watch(() => view.value?.round, r => { if (r && island) { const o = { v: -0.6 + ((r - 1) % 6) * 0.32 }; gsap.to(o, { v: -0.6 + (r % 6) * 0.32, duration: 2, onUpdate: () => island?.setSun(o.v) }) } }, { immediate: true })
  watch(() => settings.reducedMotion, v => island?.setReducedMotion(v))
  if (import.meta.dev) (window as unknown as { __board3d: unknown }).__board3d = { stats: () => island?.stats(), pick: hexAtPoint, zoom: (f: number) => island?.zoom(f), focus: (q: number, r: number) => island?.focus({ q, r }, 0.45), rotate: (a: number) => island?.rotate(a), project: (q: number, r: number) => { const w = axialToWorld({ q, r }); return island?.project(w.x, island.topAt({ q, r }), w.z) } }
})
onBeforeUnmount(() => {
  ro?.disconnect()
  island?.dispose()
  island = null
  setElevationLookup(() => 0)
})

/** Mobile : la fiche couvre le bas ; on décale le rendu et on cadre l'unité (ou le nid pour une carte). */
watch(() => [match.selectedUnitId, match.selectedCardUid] as const, ([id, cardUid], [prevId, prevCard]) => {
  if (!island || window.innerWidth > SHEET_BREAKPOINT) return
  const u = id ? view.value?.units[id] : null
  const focus = u?.pos ?? (cardUid ? match.me?.nest : null)
  if (!focus) { if (prevId || prevCard) { island.setViewShift(0); island.recenter() } return }
  island.setViewShift(0.21)
  island.focus(focus, 0.8)
})
</script>

<template>
  <div ref="wrap" class="board-wrap b3d" :class="['ev-' + (event ?? 'none')]"
       @pointerdown="onPointerDown" @pointermove="onPointerMove" @pointerup="onPointerUp" @pointercancel="onPointerUp" @pointerleave="match.hoverHex = null" @contextmenu="onContext">
    <div ref="host" class="host" />

    <!-- calque HTML projeté sur la scène -->
    <div ref="overlay" class="overlay" aria-hidden="true">
      <i v-for="k in cellKeys" :key="'a' + k" class="anchor" :data-hex="k" />
      <div v-for="o in owners" v-show="nestOf(o)" :key="'n' + o" class="nest-hp" :data-at="nestOf(o) ? hexKey(nestOf(o)!) : '0,0'" data-dy="0" data-dz="0.78">
        <span class="bar"><i :style="{ width: (nestHp(o) / 30) * 100 + '%', background: o === match.perspective ? '#38B982' : '#C84949' }" /></span>NID {{ nestHp(o) }}
      </div>
      <div v-for="u in unitLabels" :key="'u' + u.id" class="ulabel" :class="{ foe: !u.mine }" :data-unit="u.id">
        <span class="hp"><i :style="{ width: u.frac * 100 + '%', background: u.color }" /></span>
        <b>{{ u.hp }}</b>
        <span v-if="u.ap >= 0" class="ap"><i v-for="n in RULES.actionPoints" :key="n" :class="{ on: u.ap >= n }" /></span>
        <span v-if="u.statuses.length" class="st"><i v-for="(c, i) in u.statuses" :key="i" :style="{ background: c }" /></span>
      </div>
      <div v-for="b in badges" :key="'b' + b.kind + b.k" class="badge" :class="b.kind" :data-at="b.k" data-dy="1.15">{{ b.text }}</div>
      <div v-if="pathEnd" class="path-end" :data-at="hexKey(pathEnd)" data-dy="0.2">{{ pathCost }}</div>
      <div v-for="f in floaters" :key="'f' + f.id" class="floater-wrap" :data-wx="f.wx" data-wy="1.25" :data-wz="f.wz"><span class="floater" :class="f.kind">{{ f.text }}</span></div>
    </div>

    <div class="atmos" aria-hidden="true">
      <template v-if="event === 'rain' || event === 'storm'"><span v-for="i in 70" :key="'r' + i" class="drop" :style="{ left: (i * 47) % 100 + '%', animationDelay: `-${(i % 10) * 0.08}s`, animationDuration: `${0.5 + (i % 4) * 0.12}s` }" /></template>
      <template v-if="event === 'night'"><span v-for="i in 16" :key="'ff' + i" class="firefly" :style="{ left: (i * 61) % 100 + '%', top: (i * 37) % 100 + '%', animationDelay: `-${(i % 7) * 1.3}s`, animationDuration: `${6 + (i % 5) * 2}s` }" /></template>
      <div v-if="event === 'fog'" class="mist"><i /><i /><i /></div>
      <div v-if="event === 'eruption'" class="embers" />
      <div class="vignette" />
    </div>

    <div class="cam-controls">
      <button class="icon-btn" title="Zoom avant" @click="island?.zoom(1.25)"><GameIcon name="zoomIn" /></button>
      <button class="icon-btn" title="Zoom arrière" @click="island?.zoom(1 / 1.25)"><GameIcon name="zoomOut" /></button>
      <button class="icon-btn" title="Tourner la vue" @click="island?.rotate(Math.PI / 3)"><GameIcon name="rotate" /></button>
      <button class="icon-btn" title="Recentrer" @click="island?.recenter()"><GameIcon name="center" /></button>
    </div>
  </div>
</template>

<style scoped>
.board-wrap { position: relative; width: 100%; height: 100%; overflow: hidden; touch-action: none; cursor: grab; background: #050d0e }
.board-wrap:active { cursor: grabbing }
.host { position: absolute; inset: 0 }
.host :deep(canvas) { display: block; width: 100%; height: 100% }
.overlay { position: absolute; inset: 0; pointer-events: none }
.overlay > * { position: absolute; left: 0; top: 0; will-change: transform }
.anchor { width: 4px; height: 4px; margin: -2px 0 0 -2px }
.ulabel { display: flex; align-items: center; gap: 4px; translate: -50% -100%; padding: 2px 5px; background: #0b100ecc; border: 1px solid #38B98266; border-radius: 3px; font: 800 11px 'Barlow Condensed'; color: #E8E2CD; white-space: nowrap }
.ulabel.foe { border-color: #C8494966 }
.ulabel .hp { width: 34px; height: 5px; background: #000a; border-radius: 2px; overflow: hidden }
.ulabel .hp i, .nest-hp .bar i { display: block; height: 100%; transition: width .5s }
.ulabel .ap, .ulabel .st { display: flex; gap: 2px }
.ulabel .ap i { width: 6px; height: 6px; rotate: 45deg; border: 1px solid #D8A84E; background: transparent }
.ulabel .ap i.on { background: #D8A84E }
.ulabel .st i { width: 6px; height: 6px; border-radius: 50% }
.nest-hp { translate: -50% 0; display: flex; align-items: center; gap: 5px; font: 700 10px 'Barlow Condensed'; letter-spacing: .1em; color: #E8E2CD; text-shadow: 0 1px 2px #000 }
.nest-hp .bar { width: 48px; height: 6px; background: #000c; border: 1px solid #ffffff33 }
.badge { translate: -50% -100%; padding: 2px 8px; background: #0B100Ef0; border: 1.5px solid #C84949; font: 800 13px 'Barlow Condensed'; color: #E8E2CD; letter-spacing: .04em; white-space: nowrap; animation: blink 1s ease-in-out infinite }
.badge.abl { border-color: #D8A84E }
.path-end { translate: -50% -50%; min-width: 22px; padding: 1px 6px; text-align: center; background: #0B100E; border: 2px solid #D8A84E; border-radius: 10px; color: #D8A84E; font: 800 13px 'Barlow Condensed' }
.floater-wrap { translate: -50% -50% }
.floater { display: block; font: 800 22px 'Barlow Condensed'; -webkit-text-stroke: 1px #000; text-shadow: 0 2px 3px #000; animation: float 1.4s ease-out forwards }
.floater.damage { color: #ff6b5b }
.floater.crit { color: #ffcf5b; font-size: 30px }
.floater.heal { color: #6be0a2 }
.floater.info { color: #D8A84E; font-size: 17px }
.floater.status { color: #E8E2CD; font-size: 15px }
@keyframes float { 0% { transform: translateY(8px); opacity: 0 } 15% { opacity: 1 } 100% { transform: translateY(-40px); opacity: 0 } }
@keyframes blink { 50% { opacity: .55 } }

.atmos { position: absolute; inset: 0; pointer-events: none; overflow: hidden }
.firefly { position: absolute; width: 3px; height: 3px; border-radius: 50%; background: #ffe7a0; box-shadow: 0 0 8px 2px #ffd36a88; opacity: 0; animation: firefly linear infinite }
@keyframes firefly { 0% { opacity: 0; transform: translate(0, 0) } 20% { opacity: .8 } 50% { transform: translate(30px, -40px) } 80% { opacity: .6 } 100% { opacity: 0; transform: translate(-10px, -90px) } }
.drop { position: absolute; top: -10%; width: 1px; height: 60px; background: linear-gradient(transparent, #bfe6ecaa); animation: rain linear infinite }
@keyframes rain { to { transform: translate(-80px, 120vh) } }
.mist i { position: absolute; width: 70%; height: 50%; border-radius: 50%; background: radial-gradient(#cfd8d2, transparent 65%); opacity: .18; filter: blur(30px); animation: drift 26s ease-in-out infinite alternate }
.mist i:nth-child(1) { left: -10%; top: 10% } .mist i:nth-child(2) { right: -15%; top: 40%; animation-delay: -9s } .mist i:nth-child(3) { left: 20%; bottom: -15%; animation-delay: -17s }
@keyframes drift { to { transform: translateX(18%) } }
.embers { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 120%, #ff5a1a33, transparent 60%); animation: lava 3s ease-in-out infinite }
@keyframes lava { 50% { opacity: .5 } }
.vignette { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 50%, transparent 55%, #000a 100%) }
.cam-controls { position: absolute; right: 12px; bottom: 12px; display: flex; flex-direction: column; gap: 6px }
:global(.reduced-motion) .floater, :global(.reduced-motion) .badge { animation: none }
</style>
