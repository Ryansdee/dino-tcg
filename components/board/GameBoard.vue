<script setup lang="ts">
/** The island: SVG tiles in relief, animated biomes, fog of war, camera (pan/zoom/pinch), tokens and FX. */
import gsap from 'gsap'
import { type Axial, hexKey, parseKey, hexEq } from '~/game/core/hex'
import { BIOMES } from '~/game/data/biomes'
import { planPath } from '~/game/engine/engine'
import { reachableHexes, attackOptions, abilityOptions } from '~/game/engine/legal'
import { deployCells, unitAt } from '~/game/rules/queries'
import { concealment } from '~/game/rules/fog'
import { useMatch } from '~/stores/match'
import { fx } from '~/render/animator'
import { HEX_SIZE, TILE_DEPTH, BIOME_ELEVATION, boardBounds, hexCenter, hexPoints, setElevationLookup, skirtPoints } from '~/render/geometry'

const props = defineProps<{ dragCardUid?: string | null }>()
const match = useMatch()
const bounds = boardBounds(14)
const wrap = ref<HTMLDivElement>()
const svg = ref<SVGSVGElement>()

// ---------------------------------------------------------------- camera
const cam = reactive({ x: 0, y: 0, z: 1 })
const camTransform = computed(() => `translate(${cam.x.toFixed(1)} ${cam.y.toFixed(1)}) scale(${cam.z.toFixed(3)})`)
function toSvg(clientX: number, clientY: number) {
  const m = svg.value!.getScreenCTM()!.inverse()
  const p = new DOMPoint(clientX, clientY).matrixTransform(m)
  return { x: p.x, y: p.y }
}
function zoomAt(clientX: number, clientY: number, factor: number) {
  const p = toSvg(clientX, clientY)
  const nz = Math.min(2.6, Math.max(0.75, cam.z * factor))
  const k = nz / cam.z
  cam.x = p.x - (p.x - cam.x) * k
  cam.y = p.y - (p.y - cam.y) * k
  cam.z = nz
}
function zoomButton(f: number) { const r = wrap.value!.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, f) }
function recenter() { gsap.to(cam, { x: 0, y: 0, z: 1, duration: 0.45, ease: 'power2.out' }) }
/** Mobile : la fiche du dinosaure couvre le bas de l'écran ; on cadre l'unité sélectionnée au-dessus. */
const SHEET_BREAKPOINT = 900
watch(() => [match.selectedUnitId, match.selectedCardUid] as const, ([id, cardUid], [prevId, prevCard]) => {
  if (typeof window === 'undefined' || window.innerWidth > SHEET_BREAKPOINT || !wrap.value || !svg.value) return
  const u = id ? match.view?.units[id] : null
  // unité sélectionnée → on la cadre ; carte de la main → on cadre son nid (cases de déploiement)
  const focus = u?.pos ?? (cardUid ? match.me?.nest : null)
  if (!focus) { if (prevId || prevCard) recenter(); return }
  const r = wrap.value.getBoundingClientRect()
  const z = Math.max(cam.z, 1.3)
  const target = toSvg(r.left + r.width / 2, r.top + r.height * 0.3)
  const p = hexCenter(focus)
  gsap.to(cam, { x: target.x - z * p.x, y: target.y - z * p.y, z, duration: 0.4, ease: 'power2.out' })
})
function onWheel(e: WheelEvent) { e.preventDefault(); zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 1 / 1.12) }

const pointers = new Map<number, { x: number; y: number }>()
let dragStart: { x: number; y: number; cx: number; cy: number } | null = null
let panned = false
let pinchDist = 0
function onPointerDown(e: PointerEvent) {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 1) { dragStart = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y }; panned = false }
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinchDist = Math.hypot(a!.x - b!.x, a!.y - b!.y); panned = true }
}
function onPointerMove(e: PointerEvent) {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()]
    const d = Math.hypot(a!.x - b!.x, a!.y - b!.y)
    if (pinchDist) zoomAt((a!.x + b!.x) / 2, (a!.y + b!.y) / 2, d / pinchDist)
    pinchDist = d
    return
  }
  if (dragStart && pointers.size === 1) {
    const dx = e.clientX - dragStart.x, dy = e.clientY - dragStart.y
    if (!panned && Math.hypot(dx, dy) > 7) { panned = true; wrap.value?.setPointerCapture(e.pointerId) }
    if (panned) {
      const scale = bounds.width / wrap.value!.clientWidth
      const s = Math.max(scale, bounds.height / wrap.value!.clientHeight)
      cam.x = dragStart.cx + dx * s
      cam.y = dragStart.cy + dy * s
      clampCam()
    }
  }
  const h = hexFromEvent(e)
  if (!h || !match.hoverHex || !hexEq(h, match.hoverHex)) match.hoverHex = h
}
function clampCam() {
  const lim = 260 * cam.z
  cam.x = Math.max(-lim, Math.min(lim, cam.x)); cam.y = Math.max(-lim, Math.min(lim, cam.y))
}
function onPointerUp(e: PointerEvent) {
  pointers.delete(e.pointerId)
  if (pointers.size === 0) {
    if (!panned && e.button === 0) { const h = hexFromEvent(e); if (h) match.onHexClick(h) }
    dragStart = null
  }
  if (pointers.size < 2) pinchDist = 0
}
function onContext(e: MouseEvent) {
  e.preventDefault()
  const h = hexFromEvent(e)
  const v = match.view
  if (!h || !v) return
  const u = unitAt(v, h)
  if (u) match.inspectCardId = u.cardId
}
function hexFromEvent(e: { clientX: number; clientY: number }): Axial | null { return hexAtPoint(e.clientX, e.clientY) }
function hexAtPoint(x: number, y: number): Axial | null {
  for (const el of document.elementsFromPoint(x, y)) {
    const k = (el as HTMLElement).dataset?.hex
    if (k) return parseKey(k)
  }
  return null
}
defineExpose({ hexAtPoint })

// ---------------------------------------------------------------- board data
const view = computed(() => match.view)
const elevation = (h: Axial) => BIOME_ELEVATION[view.value?.cells[hexKey(h)]?.biome ?? ''] ?? 0
setElevationLookup(elevation)
onBeforeUnmount(() => setElevationLookup(() => 0))
const cells = computed(() => (view.value ? Object.values(view.value.cells).sort((a, b) => a.r - b.r || a.q - b.q) : []))
const tiles = computed(() => cells.value.map(c => {
  const { x, y } = hexCenter(c)
  return { c, k: hexKey(c), x, y, top: hexPoints(x, y), skirt: skirtPoints(x, y, TILE_DEPTH + elevation(c) + 6), inner: hexPoints(x, y, HEX_SIZE * 0.82) }
}))
const visible = computed(() => match.visible)
const baseY = (t: { c: Axial; y: number }) => t.y + elevation(t.c)
const islandShadow = computed(() => tiles.value.map(t => hexPoints(t.x, baseY(t) + 26, HEX_SIZE * 1.04)))
const shore = computed(() => tiles.value.map(t => hexPoints(t.x, baseY(t) + 12, HEX_SIZE * 1.14)))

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
const pathD = computed(() => previewPath.value?.map((h, i) => { const c = hexCenter(h); return `${i ? 'L' : 'M'}${c.x.toFixed(1)} ${c.y.toFixed(1)}` }).join(' ') ?? '')
const pathEnd = computed(() => (previewPath.value?.length ? hexCenter(previewPath.value[previewPath.value.length - 1]!) : null))
const pathCost = computed(() => (previewPath.value ? reach.value.get(hexKey(previewPath.value[previewPath.value.length - 1]!)) ?? 0 : 0))

const tokens = computed(() => {
  const v = view.value
  if (!v) return []
  return Object.values(v.units).map(u => {
    const o = fx.overrides[u.id]
    const c = o ?? { ...hexCenter(u.pos), lift: 0, scale: 1 }
    const mine = u.owner === match.perspective
    return { u, x: c.x, y: c.y, lift: o?.lift ?? 0, scale: o?.scale ?? 1, mine, concealed: mine && v.config.fog && concealment(v, u) > 0 }
  }).sort((a, b) => a.y - b.y)
})
const ghosts = computed(() => fx.ghosts.filter(g => visible.value.has(hexKey(nearestHex(g.x, g.y)))))
function nearestHex(x: number, y: number): Axial {
  let best = tiles.value[0]?.c ?? { q: 0, r: 0 }, d = Infinity
  for (const t of tiles.value) { const dd = (t.x - x) ** 2 + (t.y - y) ** 2; if (dd < d) { d = dd; best = t.c } }
  return best
}

const owners = [0, 1] as const
const nestHp = (owner: 0 | 1) => view.value?.players[owner].nestHp ?? 0
const nestCenter = (owner: 0 | 1) => (view.value ? hexCenter(view.value.players[owner].nest) : { x: 0, y: 0 })

// light: shadows drift with the rounds
const sun = ref(-0.6)
watch(() => view.value?.round, r => { if (r) gsap.to(sun, { value: -0.6 + (r % 6) * 0.32, duration: 2 }) }, { immediate: true })
const event = computed(() => (view.value?.event.active && view.value.round <= view.value.event.activeUntil ? view.value.event.active : null))

const ownerColor = (o?: number | null) => (o === undefined || o === null ? '#D8A84E' : o === match.perspective ? '#38B982' : '#C84949')
const fireflies = Array.from({ length: 16 }, (_, i) => ({ left: (i * 61) % 100, top: (i * 37) % 100, d: (i % 7) * 1.3, s: 6 + (i % 5) * 2 }))
const rain = Array.from({ length: 70 }, (_, i) => ({ left: (i * 47) % 100, d: (i % 10) * 0.08, s: 0.5 + (i % 4) * 0.12 }))
</script>

<template>
  <div ref="wrap" class="board-wrap" :class="['ev-' + (event ?? 'none')]" :style="{ transform: fx.shake ? `translate(${(Math.random() - 0.5) * fx.shake}px, ${(Math.random() - 0.5) * fx.shake}px)` : undefined }"
       @wheel="onWheel" @pointerdown="onPointerDown" @pointermove="onPointerMove" @pointerup="onPointerUp" @pointercancel="onPointerUp" @pointerleave="match.hoverHex = null" @contextmenu="onContext">
    <svg ref="svg" class="board-svg" :viewBox="`${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}`" preserveAspectRatio="xMidYMid meet">
      <defs>
        <radialGradient id="sea" cx="50%" cy="48%" r="70%"><stop offset="0" stop-color="#14504f" /><stop offset=".55" stop-color="#0c2f33" /><stop offset="1" stop-color="#050d0e" /></radialGradient>
        <linearGradient id="amber-crystal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe2a0" /><stop offset=".45" stop-color="#e0a440" /><stop offset="1" stop-color="#8a4f12" /></linearGradient>
        <radialGradient id="lava-pool" cx="45%" cy="40%" r="60%"><stop offset="0" stop-color="#ffe08a" /><stop offset=".45" stop-color="#ff7a2e" /><stop offset="1" stop-color="#a3260e" /></radialGradient>
        <radialGradient id="token-stone" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#3a4640" /><stop offset=".7" stop-color="#1a221e" /><stop offset="1" stop-color="#0d1210" /></radialGradient>
        <linearGradient v-for="(b, id) in BIOMES" :id="`top-${id}`" :key="id" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" :stop-color="b.colors.accent" /><stop offset=".55" :stop-color="b.colors.top" /><stop offset="1" :stop-color="b.colors.side" /></linearGradient>
        <linearGradient id="skirt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".15" /><stop offset="1" stop-color="#000" stop-opacity=".65" /></linearGradient>
        <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" /><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .55 0" /><feComposite in2="SourceGraphic" operator="in" /></filter>
        <filter id="soft-shadow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14" /></filter>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        <pattern id="fog-pat" width="90" height="90" patternUnits="userSpaceOnUse"><rect width="90" height="90" fill="#08110d" /><circle cx="20" cy="25" r="22" fill="#1b2a24" opacity=".35" /><circle cx="68" cy="62" r="26" fill="#1b2a24" opacity=".3" /><circle cx="70" cy="12" r="10" fill="#22322b" opacity=".25" /></pattern>
        <pattern id="water-flow" width="40" height="16" patternUnits="userSpaceOnUse"><path d="M0 8c5-4 10 4 20 0s15 4 20 0" stroke="#9fd8e0" stroke-opacity=".35" fill="none" stroke-width="1.2" /><animateTransform attributeName="patternTransform" type="translate" from="0 0" to="40 0" dur="4s" repeatCount="indefinite" /></pattern>
        <pattern id="sea-waves" width="120" height="40" patternUnits="userSpaceOnUse"><path d="M0 20c15-8 30 8 60 0s45 8 60 0" stroke="#3f8f8a" stroke-opacity=".22" fill="none" stroke-width="1.5" /><animateTransform attributeName="patternTransform" type="translate" from="0 0" to="120 6" dur="11s" repeatCount="indefinite" /></pattern>
        <pattern id="grass-tex" width="14" height="10" patternUnits="userSpaceOnUse"><path d="M3 9 4 5M9 8 10 3" stroke="#a9c870" stroke-opacity=".22" stroke-width="1" /></pattern>
        <pattern id="rock-tex" width="18" height="12" patternUnits="userSpaceOnUse"><path d="M0 6 6 3l6 4 6-3" stroke="#000" stroke-opacity=".18" fill="none" /></pattern>
        <pattern id="ash-tex" width="16" height="12" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r=".9" fill="#ff7a2e" opacity=".4" /><circle cx="12" cy="9" r=".7" fill="#000" opacity=".4" /></pattern>
      </defs>

      <rect :x="bounds.minX - 400" :y="bounds.minY - 400" :width="bounds.width + 800" :height="bounds.height + 800" fill="url(#sea)" />
      <rect :x="bounds.minX - 400" :y="bounds.minY - 400" :width="bounds.width + 800" :height="bounds.height + 800" fill="url(#sea-waves)" />

      <g :transform="camTransform">
        <!-- island base -->
        <g filter="url(#soft-shadow)" opacity=".75"><polygon v-for="(p, i) in islandShadow" :key="'s' + i" :points="p" fill="#000" /></g>
        <g class="shore"><polygon v-for="(p, i) in shore" :key="'b' + i" :points="p" fill="#b59a6a" /></g>
        <g opacity=".5"><polygon v-for="(p, i) in shore" :key="'f' + i" :points="p" fill="none" stroke="#e8e2cd" stroke-width="2" class="foam" /></g>

        <!-- tiles -->
        <g v-for="t in tiles" :key="t.k" class="tile" :class="['b-' + t.c.biome, { fogged: !visible.has(t.k) }]">
          <polygon :points="t.skirt" :fill="BIOMES[t.c.biome].colors.side" :data-hex="t.k" />
          <polygon :points="t.skirt" fill="url(#skirt)" />
          <polygon :points="t.top" :fill="`url(#top-${t.c.biome})`" stroke="#00000066" stroke-width="1" :data-hex="t.k" />
          <polygon v-if="t.c.biome === 'plain' || t.c.biome === 'food'" :points="t.top" fill="url(#grass-tex)" />
          <polygon v-if="t.c.biome === 'river'" :points="t.top" fill="url(#water-flow)" />
          <polygon v-if="t.c.biome === 'mountain' || t.c.biome === 'nest'" :points="t.top" fill="url(#rock-tex)" />
          <polygon v-if="t.c.biome === 'volcanic'" :points="t.top" fill="url(#ash-tex)" />
          <polygon :points="t.inner" fill="none" stroke="#ffffff" stroke-opacity=".06" stroke-width="1.5" />
          <polygon v-if="t.c.biome === 'strategic'" :points="t.inner" fill="none" :stroke="ownerColor(t.c.owner)" stroke-width="3" :class="{ 'zone-owned': t.c.owner !== null && t.c.owner !== undefined }" />
          <polygon v-if="t.c.biome === 'nest'" :points="t.inner" fill="none" :stroke="ownerColor(t.c.nestOf)" stroke-width="3" opacity=".8" />
          <BiomeDecor :cell="t.c" :x="t.x" :y="t.y" />
        </g>

        <!-- fog of war -->
        <g class="fog-layer">
          <polygon v-for="t in tiles" v-show="!visible.has(t.k)" :key="'fog' + t.k" :points="hexPoints(t.x, t.y - 1, HEX_SIZE * 1.03)" fill="url(#fog-pat)" opacity=".66" />
        </g>

        <!-- highlights -->
        <g class="hl">
          <polygon v-for="h in deployTargets" :key="'d' + hexKey(h)" :points="hexPoints(hexCenter(h).x, hexCenter(h).y, HEX_SIZE * 0.86)" class="hl-deploy" />
          <polygon v-for="[k] in reach" :key="'r' + k" :points="hexPoints(hexCenter(parseKey(k)).x, hexCenter(parseKey(k)).y, HEX_SIZE * 0.84)" class="hl-reach" />
          <polygon v-if="selected" :points="hexPoints(hexCenter(selected.pos).x, hexCenter(selected.pos).y, HEX_SIZE * 0.92)" class="hl-selected" />
          <polygon v-if="match.hoverHex && match.isMyTurn" :points="hexPoints(hexCenter(match.hoverHex).x, hexCenter(match.hoverHex).y, HEX_SIZE * 0.95)" class="hl-hover" />
          <polygon v-if="match.pending?.hex" :points="hexPoints(hexCenter(match.pending.hex).x, hexCenter(match.pending.hex).y, HEX_SIZE * 0.92)" class="hl-pending" />
        </g>
        <path v-if="pathD" :d="pathD" class="path-line" />
        <g v-if="pathEnd" :transform="`translate(${pathEnd.x} ${pathEnd.y})`" class="path-end">
          <ellipse rx="13" ry="9" />
          <text y="4">{{ pathCost }}</text>
        </g>

        <!-- nests health -->
        <g v-for="o in owners" :key="'nest' + o" :transform="`translate(${nestCenter(o).x - 30} ${nestCenter(o).y + 26})`" class="nest-hp">
          <rect width="60" height="7" fill="#000c" stroke="#ffffff33" stroke-width=".6" />
          <rect x="1" y="1" width="58" height="5" :fill="ownerColor(o)" :style="{ transform: `scaleX(${nestHp(o) / 30})` }" class="nest-fill" />
          <text x="30" y="19" text-anchor="middle">NID {{ nestHp(o) }}</text>
        </g>

        <!-- tokens -->
        <DinoToken v-for="t in tokens" :key="t.u.id" :unit="t.u" :x="t.x" :y="t.y" :lift="t.lift" :scale="t.scale" :mine="t.mine" :selected="match.selectedUnitId === t.u.id" :show-ap="t.mine && match.isMyTurn" :concealed="t.concealed" :sun="sun" />
        <DinoToken v-for="g in ghosts" :key="'g' + g.id" :unit="{ id: g.id, owner: g.owner, cardId: g.cardId, pos: { q: 0, r: 0 }, hp: 0, maxHp: 1, atk: 0, hunger: 100, thirst: 100, stamina: 100, ap: 0, cooldown: 0, deployedRound: 0, hasAttacked: false, counterUsed: false, statuses: [], mutation: 0, mutated: false }"
                   :x="g.x" :y="g.y" :scale="g.scale" :style="{ opacity: g.opacity }" :mine="g.owner === match.perspective" :sun="sun" ghost />

        <!-- target badges -->
        <g v-for="a in attacks" :key="'a' + hexKey(a.at)" :transform="`translate(${hexCenter(a.at).x} ${hexCenter(a.at).y})`" class="target atk">
          <ellipse rx="30" ry="20" class="ring" />
          <g transform="translate(0 -58)">
            <path d="M-20 -11h40v18h-14l-6 6-6-6h-14Z" />
            <text y="3">{{ a.strike.lethal ? 'LETAL' : `-${a.strike.damage}` }}{{ a.strike.counter ? ` / ${a.strike.counter}` : '' }}</text>
          </g>
        </g>
        <g v-for="a in abilities" :key="'ab' + hexKey(a.at)" :transform="`translate(${hexCenter(a.at).x} ${hexCenter(a.at).y})`" class="target abl">
          <ellipse rx="30" ry="20" class="ring" />
          <g transform="translate(0 -58)">
            <path d="M-20 -11h40v18h-14l-6 6-6-6h-14Z" />
            <text y="3">{{ a.strike.lethal ? 'LETAL' : `-${a.strike.damage}` }}</text>
          </g>
        </g>
        <g v-for="a in abilities.filter(x => x.landing)" :key="'land' + hexKey(a.landing!)">
          <polygon :points="hexPoints(hexCenter(a.landing!).x, hexCenter(a.landing!).y, HEX_SIZE * 0.6)" class="hl-landing" />
        </g>

        <!-- fx -->
        <g class="bursts">
          <g v-for="b in fx.bursts" :key="b.id" :transform="`translate(${b.x} ${b.y})`" :class="['burst', 'k-' + b.kind]" :style="{ '--bc': b.color ?? '#E8E2CD' }">
            <ellipse rx="30" ry="20" />
            <ellipse rx="18" ry="12" class="inner" />
          </g>
        </g>
        <g class="floaters">
          <text v-for="f in fx.floaters" :key="f.id" :x="f.x" :y="f.y" :class="['floater', f.kind]">{{ f.text }}</text>
        </g>
      </g>
    </svg>

    <!-- atmosphere -->
    <div class="atmos" aria-hidden="true">
      <span v-for="(f, i) in fireflies" :key="i" class="firefly" :style="{ left: f.left + '%', top: f.top + '%', animationDelay: `-${f.d}s`, animationDuration: `${f.s}s` }" />
      <template v-if="event === 'rain' || event === 'storm'"><span v-for="(r, i) in rain" :key="'r' + i" class="drop" :style="{ left: r.left + '%', animationDelay: `-${r.d}s`, animationDuration: `${r.s}s` }" /></template>
      <div v-if="event === 'fog'" class="mist"><i /><i /><i /></div>
      <div v-if="event === 'storm'" class="lightning" />
      <div v-if="event === 'eruption'" class="embers" />
      <div class="vignette" />
    </div>

    <div class="cam-controls">
      <button class="icon-btn" title="Zoom avant" @click="zoomButton(1.2)"><GameIcon name="zoomIn" /></button>
      <button class="icon-btn" title="Zoom arrière" @click="zoomButton(1 / 1.2)"><GameIcon name="zoomOut" /></button>
      <button class="icon-btn" title="Recentrer" @click="recenter"><GameIcon name="center" /></button>
    </div>
  </div>
</template>

<style scoped>
.board-wrap { position: relative; width: 100%; height: 100%; overflow: hidden; touch-action: none; cursor: grab; background: #050d0e }
.board-wrap:active { cursor: grabbing }
.board-svg { width: 100%; height: 100%; display: block }
.tile polygon { vector-effect: non-scaling-stroke }
.foam { animation: foam 5s ease-in-out infinite }
@keyframes foam { 50% { stroke-opacity: .25 } }
.zone-owned { filter: url(#glow); animation: pulse 2.4s ease-in-out infinite }
@keyframes pulse { 50% { stroke-opacity: .45 } }
.fog-layer polygon { pointer-events: none }
.tile.fogged :deep(.decor) { opacity: .55 }
.hl polygon { pointer-events: none }
.hl-reach { fill: #38B98226; stroke: #38B982aa; stroke-width: 1.5; stroke-dasharray: 5 4 }
.hl-deploy { fill: #38B98233; stroke: #7be0b2; stroke-width: 2; animation: blink 1.1s ease-in-out infinite }
.hl-selected { fill: none; stroke: #D8A84E; stroke-width: 2.5 }
.hl-hover { fill: #E8E2CD12; stroke: #E8E2CD88; stroke-width: 1.5 }
.hl-pending { fill: #D8A84E22; stroke: #D8A84E; stroke-width: 3; animation: blink .9s ease-in-out infinite }
.hl-landing { fill: #D8A84E33; stroke: #D8A84E; stroke-dasharray: 3 3; pointer-events: none }
@keyframes blink { 50% { opacity: .45 } }
.path-line { fill: none; stroke: #D8A84E; stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 2 10; animation: march .6s linear infinite; filter: drop-shadow(0 2px 2px #000); pointer-events: none }
@keyframes march { to { stroke-dashoffset: -12 } }
.path-end { pointer-events: none }
.path-end ellipse { fill: #0B100E; stroke: #D8A84E; stroke-width: 2 }
.path-end text { fill: #D8A84E; font: 800 13px 'Barlow Condensed'; text-anchor: middle }
.nest-hp { pointer-events: none }
.nest-hp text { fill: #E8E2CD; font: 700 10px 'Barlow Condensed'; letter-spacing: .1em; paint-order: stroke; stroke: #000; stroke-width: 3px }
.nest-fill { transform-box: fill-box; transform-origin: left; transition: transform .6s }
.target { pointer-events: none }
.target .ring { fill: none; stroke-width: 2.5; animation: blink 1s ease-in-out infinite }
.target.atk .ring { stroke: #C84949 }
.target.abl .ring { stroke: #D8A84E }
.target path { fill: #0B100Ef0; stroke-width: 1.2 }
.target.atk path { stroke: #C84949 }
.target.abl path { stroke: #D8A84E }
.target text { fill: #E8E2CD; font: 800 12px 'Barlow Condensed'; text-anchor: middle; letter-spacing: .04em }
.burst { pointer-events: none }
.burst ellipse { fill: none; stroke: var(--bc); stroke-width: 3; animation: ring .8s ease-out forwards; transform-box: fill-box; transform-origin: center }
.burst .inner { animation-delay: .08s }
.burst.k-impact ellipse { stroke: #ffd38a }
.burst.k-nest ellipse { stroke: #C84949 }
.burst.k-capture ellipse { stroke-width: 5; animation-duration: 1.2s }
.burst.k-deploy ellipse { stroke-width: 4 }
.burst.k-terrain ellipse { stroke: #ff7a2e }
@keyframes ring { from { transform: scale(.3); opacity: 1 } to { transform: scale(1.8); opacity: 0 } }
.floater { font: 800 22px 'Barlow Condensed'; text-anchor: middle; paint-order: stroke; stroke: #000; stroke-width: 4px; pointer-events: none; animation: float 1.4s ease-out forwards }
.floater.damage { fill: #ff6b5b }
.floater.crit { fill: #ffcf5b; font-size: 30px }
.floater.heal { fill: #6be0a2 }
.floater.info { fill: #D8A84E; font-size: 17px }
.floater.status { fill: #E8E2CD; font-size: 15px }
@keyframes float { 0% { transform: translateY(8px); opacity: 0 } 15% { opacity: 1 } 100% { transform: translateY(-40px); opacity: 0 } }

.atmos { position: absolute; inset: 0; pointer-events: none; overflow: hidden }
.firefly { position: absolute; width: 3px; height: 3px; border-radius: 50%; background: #ffe7a0; box-shadow: 0 0 8px 2px #ffd36a88; opacity: 0; animation: firefly linear infinite }
@keyframes firefly { 0% { opacity: 0; transform: translate(0, 0) } 20% { opacity: .8 } 50% { transform: translate(30px, -40px) } 80% { opacity: .6 } 100% { opacity: 0; transform: translate(-10px, -90px) } }
.drop { position: absolute; top: -10%; width: 1px; height: 60px; background: linear-gradient(transparent, #bfe6ecaa); animation: rain linear infinite }
@keyframes rain { to { transform: translate(-80px, 120vh) } }
.mist i { position: absolute; width: 70%; height: 50%; border-radius: 50%; background: radial-gradient(#cfd8d2, transparent 65%); opacity: .2; filter: blur(30px); animation: drift 26s ease-in-out infinite alternate }
.mist i:nth-child(1) { left: -10%; top: 10% } .mist i:nth-child(2) { right: -15%; top: 40%; animation-delay: -9s } .mist i:nth-child(3) { left: 20%; bottom: -15%; animation-delay: -17s }
@keyframes drift { to { transform: translateX(18%) } }
.lightning { position: absolute; inset: 0; background: #e8f2ff; opacity: 0; animation: flash 7s infinite }
@keyframes flash { 0%, 90%, 94%, 100% { opacity: 0 } 91%, 95% { opacity: .35 } }
.embers { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 120%, #ff5a1a33, transparent 60%); animation: lava 3s ease-in-out infinite }
@keyframes lava { 50% { opacity: .5 } }
/* nuit : teinte bleutée lisible (l'ancien fond #0a1838 en multiply rendait l'île presque noire) */
.ev-night .vignette { background: radial-gradient(ellipse at 50% 50%, transparent 40%, #020814b0 100%), #a9bce8 }
.ev-night .vignette { mix-blend-mode: multiply }
.vignette { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 50%, transparent 55%, #000a 100%) }
.ev-drought .board-svg { filter: saturate(.7) sepia(.25) }
.ev-night .board-svg { filter: brightness(.9) saturate(.85) hue-rotate(10deg) }
.cam-controls { position: absolute; right: 12px; bottom: 12px; display: flex; flex-direction: column; gap: 6px }
</style>
