/**
 * Île en 3D (three.js, WebGLRenderer). Classe autonome, sans Vue : le composant Board3D lui
 * passe l'état (cases, unités, surbrillances…) et lit les projections pour son calque HTML.
 * Pratiques des skills threejs-* : setAnimationLoop + Timer, PCFShadowMap, InstancedMesh pour
 * les décors, liste explicite d'objets pour le raycasting, dispose complet.
 */
import * as THREE from 'three'
import { MapControls } from 'three/addons/controls/MapControls.js'
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import gsap from 'gsap'
import { type Axial, hexKey } from '~/game/core/hex'
import { BIOMES, type BiomeId } from '~/game/data/biomes'
import type { Cell, PlayerId } from '~/game/engine/types'
import type { EventId } from '~/game/data/events'
import { getCard } from '~/game/data/species'
import { RARITY } from '~/game/data/rarities'
import { SILHOUETTES } from '~/render/silhouettes'
import { BOTTOM, TOP, axialToWorld, hash, worldToAxial } from './coords'
import { rippleTexture, seaTexture, topTexture } from './textures'

export type HighlightKind = 'deploy' | 'reach' | 'selected' | 'hover' | 'pending' | 'landing' | 'attack' | 'ability'
export interface Highlight { h: Axial; kind: HighlightKind }
export interface UnitDraw {
  id: string; cardId: string; owner: PlayerId
  x: number; z: number; lift: number; scale: number
  mine: boolean; selected: boolean; concealed: boolean; opacity: number; ghost: boolean
}
export interface BurstDraw { id: number; x: number; z: number; kind: string; color?: string }

const MINE = new THREE.Color('#38B982'), FOE = new THREE.Color('#C84949'), NEUTRAL = new THREE.Color('#D8A84E')
const HL_STYLE: Record<HighlightKind, { color: string; fill: number; ring: number; size: number; blink?: boolean }> = {
  deploy: { color: '#7be0b2', fill: 0.28, ring: 0.95, size: 0.86, blink: true },
  reach: { color: '#38B982', fill: 0.16, ring: 0.6, size: 0.84 },
  selected: { color: '#D8A84E', fill: 0.0, ring: 1, size: 0.93 },
  hover: { color: '#E8E2CD', fill: 0.08, ring: 0.6, size: 0.95 },
  pending: { color: '#D8A84E', fill: 0.22, ring: 1, size: 0.92, blink: true },
  landing: { color: '#D8A84E', fill: 0.3, ring: 0.9, size: 0.6 },
  attack: { color: '#e05252', fill: 0.18, ring: 1, size: 0.9, blink: true },
  ability: { color: '#e0b44c', fill: 0.18, ring: 1, size: 0.9, blink: true },
}

/** Hexagone plat « pointe vers ±Z » (cercle à 6 segments tourné de 30°). */
function flatHex(radius: number) { return new THREE.CircleGeometry(radius, 6, Math.PI / 6).rotateX(-Math.PI / 2) }
function flatHexRing(inner: number, outer: number) { return new THREE.RingGeometry(inner, outer, 6, 1, Math.PI / 6).rotateX(-Math.PI / 2) }

interface InstLayer { mesh: THREE.InstancedMesh; keys: string[]; colors: THREE.Color[] }
interface UnitObj { group: THREE.Group; figure: THREE.Mesh; figMat: THREE.MeshStandardMaterial; rim: THREE.Mesh; proxy: THREE.Mesh; owner: PlayerId; cardId: string }

export class Island3D {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200)
  readonly controls: MapControls
  private timer = new THREE.Timer()
  private raycaster = new THREE.Raycaster()
  private container: HTMLElement
  private lowPower: boolean
  private reducedMotion = false

  // lumières
  private hemi = new THREE.HemisphereLight('#d4e8ff', '#3a2f1e', 1.1)
  private sun = new THREE.DirectionalLight('#fff1d6', 2.6)
  private rim = new THREE.DirectionalLight('#7fb3c8', 0.55)
  private sunAngle = -0.6
  private event: EventId | null = null
  private flash = 0

  // terrain
  private board = new THREE.Group()
  /** une InstancedMesh par terrain ; l'index d'instance d'une case est dans tileIndex */
  private tileList: THREE.InstancedMesh[] = []
  private tileIndex = new Map<string, { mesh: THREE.InstancedMesh; i: number }>()
  private boardGeos: THREE.BufferGeometry[] = []
  private cells = new Map<string, Cell>()
  private signature = ''
  private materials = new Map<string, THREE.Material[]>()
  private textures: THREE.Texture[] = []
  private geometries = new Map<string, THREE.BufferGeometry>()
  private layers: InstLayer[] = []
  private zoneRings = new Map<string, THREE.Mesh>()
  private crystals: THREE.Mesh[] = []
  private lavaMat!: THREE.MeshStandardMaterial
  private waterTex!: THREE.Texture
  private seaTex!: THREE.Texture
  private carcassGroup = new THREE.Group()
  private carcassSig = ''
  private visible = new Set<string>()

  // dynamique
  private hlGroup = new THREE.Group()
  private hlPool: { fill: THREE.Mesh; ring: THREE.Mesh }[] = []
  private hlMats = new Map<HighlightKind, { fill: THREE.MeshBasicMaterial; ring: THREE.MeshBasicMaterial }>()
  private path: THREE.Mesh | null = null
  private pathMat = new THREE.MeshBasicMaterial({ color: '#D8A84E', transparent: true, opacity: 0.9, depthWrite: false })
  private units = new Map<string, UnitObj>()
  private unitProxies: THREE.Mesh[] = []
  private figGeo = new Map<string, THREE.BufferGeometry>()
  private selRing: THREE.Mesh
  private bursts = new Map<number, { mesh: THREE.Mesh; born: number }>()
  private burstGeo = new THREE.RingGeometry(0.55, 0.75, 32).rotateX(-Math.PI / 2)

  // caméra
  private home = { pos: new THREE.Vector3(), target: new THREE.Vector3() }
  private shakeOffset = new THREE.Vector3()
  private viewShift = 0
  private perspective: PlayerId = 0
  onFrame: (() => void) | null = null

  constructor(container: HTMLElement, opts: { lowPower: boolean }) {
    this.container = container
    this.lowPower = opts.lowPower
    this.renderer = new THREE.WebGLRenderer({ antialias: !opts.lowPower, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, opts.lowPower ? 1.5 : 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.domElement.className = 'island-canvas'
    container.appendChild(this.renderer.domElement)

    this.scene.background = new THREE.Color('#071413')
    this.scene.fog = new THREE.Fog('#071413', 30, 60)

    this.sun.castShadow = true
    const sc = this.sun.shadow.camera
    sc.left = -11; sc.right = 11; sc.top = 11; sc.bottom = -11; sc.near = 1; sc.far = 60
    this.sun.shadow.mapSize.set(opts.lowPower ? 1024 : 2048, opts.lowPower ? 1024 : 2048)
    this.sun.shadow.normalBias = 0.03
    this.sun.shadow.bias = -0.0004
    this.scene.add(this.hemi, this.sun, this.sun.target, this.rim)
    this.rim.position.set(-8, 6, -10)
    this.placeSun()

    this.buildSea()
    this.scene.add(this.board, this.carcassGroup, this.hlGroup)

    this.selRing = new THREE.Mesh(new THREE.RingGeometry(0.47, 0.56, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#D8A84E', transparent: true, opacity: 0.95, depthWrite: false }))
    this.selRing.visible = false
    this.scene.add(this.selRing)

    for (const kind of Object.keys(HL_STYLE) as HighlightKind[]) {
      const st = HL_STYLE[kind]
      this.hlMats.set(kind, {
        fill: new THREE.MeshBasicMaterial({ color: st.color, transparent: true, opacity: st.fill, depthWrite: false }),
        ring: new THREE.MeshBasicMaterial({ color: st.color, transparent: true, opacity: st.ring, depthWrite: false }),
      })
    }

    this.controls = new MapControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.12
    this.controls.minDistance = 6
    this.controls.maxDistance = 40
    this.controls.minPolarAngle = 0.25
    this.controls.maxPolarAngle = 1.15
    this.controls.zoomToCursor = true
    this.controls.addEventListener('change', () => {
      // l'île reste dans le champ
      const t = this.controls.target, max = 7.5
      const len = Math.hypot(t.x, t.z)
      if (len > max) { const k = max / len; const dx = t.x * (1 - k), dz = t.z * (1 - k); t.x -= dx; t.z -= dz; this.camera.position.x -= dx; this.camera.position.z -= dz }
    })

    this.timer.connect(document)
    this.resize()
    this.recenter(false)
    this.renderer.setAnimationLoop(() => this.frame())
  }

  // ------------------------------------------------------------------ mer, lumière, caméra
  private buildSea() {
    this.seaTex = seaTexture(); this.textures.push(this.seaTex)
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(140, 140).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: this.seaTex, roughness: 0.5, metalness: 0.05 }))
    sea.position.y = -0.2
    sea.receiveShadow = true
    this.scene.add(sea)
    this.waterTex = rippleTexture('#c8f0f4', 0.55, 7); this.textures.push(this.waterTex)
  }

  private placeSun() {
    const a = this.sunAngle
    this.sun.position.set(Math.cos(a) * 12, 16, Math.sin(a) * 6 + 9)
    this.sun.target.position.set(0, 0, 0)
  }

  setSun(angle: number) { this.sunAngle = angle; this.placeSun() }
  setReducedMotion(v: boolean) { this.reducedMotion = v }

  resize() {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight)
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    this.applyViewShift()
  }

  /** Décale le rendu vers le haut (fiche mobile ouverte en bas de l'écran). 0 = centré. */
  setViewShift(frac: number) { this.viewShift = frac; this.applyViewShift() }
  private applyViewShift() {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight)
    if (this.viewShift) this.camera.setViewOffset(w, h, 0, h * this.viewShift, w, h)
    else this.camera.clearViewOffset()
    this.camera.updateProjectionMatrix()
  }

  /** Cadre toute l'île vue du côté du joueur. */
  recenter(animated = true) {
    const fov = THREE.MathUtils.degToRad(this.camera.fov)
    const aspect = this.camera.aspect || 1
    const portrait = aspect < 0.9
    const halfW = portrait ? 8.3 : 9.1, halfD = 7.8
    const elev = portrait ? 0.62 : 0.95 // angle depuis la verticale (portrait : plus plongeant)
    const dist = Math.max(halfW / (Math.tan(fov / 2) * aspect), (halfD * Math.cos(elev) + 1.2) / Math.tan(fov / 2)) * 1.04
    const side = this.perspective === 1 ? -1 : 1 // en local, le joueur 2 regarde depuis l'autre bord
    this.home.target.set(0, 0, 0.35 * side)
    this.home.pos.set(0, Math.cos(elev) * dist, (Math.sin(elev) * dist + 0.35) * side)
    this.controls.maxDistance = Math.max(40, dist * 1.5)
    if (!animated) { this.camera.position.copy(this.home.pos); this.controls.target.copy(this.home.target); this.controls.update(); return }
    this.tweenTo(this.home.pos, this.home.target)
  }

  private tweenTo(pos: THREE.Vector3, target: THREE.Vector3, duration = 0.5) {
    gsap.to(this.camera.position, { x: pos.x, y: pos.y, z: pos.z, duration, ease: 'power2.out' })
    gsap.to(this.controls.target, { x: target.x, y: target.y, z: target.z, duration, ease: 'power2.out' })
  }

  /** Recentre la vue sur une case, en gardant l'angle et en rapprochant un peu. */
  focus(h: Axial, zoom = 0.8) {
    const w = axialToWorld(h)
    const target = new THREE.Vector3(w.x, this.topAt(h), w.z)
    const offset = this.camera.position.clone().sub(this.controls.target)
    offset.multiplyScalar(Math.min(1, zoom * (this.home.pos.distanceTo(this.home.target) / offset.length())))
    this.tweenTo(target.clone().add(offset), target, 0.4)
  }

  zoom(factor: number) {
    const offset = this.camera.position.clone().sub(this.controls.target)
    const len = THREE.MathUtils.clamp(offset.length() / factor, this.controls.minDistance, this.controls.maxDistance)
    offset.setLength(len)
    const p = this.controls.target.clone().add(offset)
    gsap.to(this.camera.position, { x: p.x, y: p.y, z: p.z, duration: 0.3, ease: 'power2.out' })
  }

  rotate(rad: number) {
    const t = this.controls.target
    const offset = this.camera.position.clone().sub(t).applyAxisAngle(new THREE.Vector3(0, 1, 0), rad)
    const p = t.clone().add(offset)
    gsap.to(this.camera.position, { x: p.x, y: p.y, z: p.z, duration: 0.45, ease: 'power2.inOut' })
  }

  shake(px: number) { this.shakeOffset.set((Math.random() - 0.5) * px * 0.02, (Math.random() - 0.5) * px * 0.012, 0) }

  // ------------------------------------------------------------------ terrain
  topAt(h: Axial): number { const c = this.cells.get(hexKey(h)); return c ? TOP[c.biome] : TOP.plain }

  private mat(key: string, make: () => THREE.Material[]) {
    let m = this.materials.get(key)
    if (!m) { m = make(); for (const x of m) x.userData.shared = true; this.materials.set(key, m) }
    return m
  }

  private tileMaterials(b: BiomeId): THREE.Material[] {
    return this.mat(`tile|${b}`, () => {
      const col = BIOMES[b].colors
      const top = this.mat(`tex|${b}`, () => { const t = topTexture(b); this.textures.push(t); return [new THREE.MeshBasicMaterial({ map: t })] })[0] as THREE.MeshBasicMaterial
      const topMat = new THREE.MeshStandardMaterial({
        map: top.map, color: '#ffffff',
        roughness: b === 'river' ? 0.25 : 0.92, metalness: b === 'river' ? 0.1 : 0,
        emissive: b === 'volcanic' ? '#3a0d02' : '#000000',
      })
      const side = new THREE.MeshStandardMaterial({ color: new THREE.Color(col.side).multiplyScalar(0.9), roughness: 1 })
      return [side, topMat, side]
    })
  }

  private tileGeometry(b: BiomeId) {
    const k = `tile|${b}`
    let g = this.geometries.get(k)
    if (!g) {
      const hgt = TOP[b] - BOTTOM
      g = new THREE.CylinderGeometry(0.965, 0.99, hgt, 6, 1).translate(0, BOTTOM + hgt / 2, 0)
      this.geometries.set(k, g)
    }
    return g
  }

  private geo(key: string, make: () => THREE.BufferGeometry) {
    let g = this.geometries.get(key)
    if (!g) { g = make(); this.geometries.set(key, g) }
    return g
  }

  /** Reconstruit le plateau si les terrains ont changé ; sinon met à jour brouillard, zones et carcasses. */
  setBoard(cells: Cell[], visible: Set<string>) {
    const sig = cells.map(c => `${c.q},${c.r}:${c.biome}`).join('|')
    if (sig !== this.signature) { this.signature = sig; this.rebuild(cells) }
    for (const c of cells) this.cells.set(hexKey(c), c)
    const visSig = [...visible].sort().join('|')
    if (visSig !== [...this.visible].sort().join('|')) { this.visible = new Set(visible); this.updateFog() }
    for (const [k, ring] of this.zoneRings) {
      const c = this.cells.get(k)
      const owner = c?.biome === 'nest' ? c.nestOf : c?.owner
      const color = owner === undefined || owner === null ? NEUTRAL : owner === 0 ? MINE : FOE
      ;(ring.material as THREE.MeshBasicMaterial).color.copy(color)
      ring.userData.owned = c?.biome === 'strategic' && owner !== null && owner !== undefined
    }
    const csig = cells.filter(c => c.carcass).map(c => hexKey(c)).join('|')
    if (csig !== this.carcassSig) { this.carcassSig = csig; this.buildCarcasses(cells.filter(c => c.carcass)) }
  }

  setPerspective(p: PlayerId) {
    if (p === this.perspective) return
    this.perspective = p
    this.recenter(true)
  }

  private rebuild(cells: Cell[]) {
    // nettoyage du plateau précédent (géométries et matériaux partagés conservés)
    for (const l of this.layers) { this.board.remove(l.mesh); l.mesh.dispose() }
    for (const m of this.tileList) m.dispose()
    for (const g of this.boardGeos) g.dispose()
    for (const r of this.zoneRings.values()) (r.material as THREE.Material).dispose()
    this.layers = []; this.boardGeos = []
    this.board.clear()
    this.tileIndex.clear(); this.tileList = []; this.zoneRings.clear(); this.crystals = []
    this.cells.clear()
    for (const c of cells) this.cells.set(hexKey(c), c)

    // plage et hauts-fonds sous l'île
    const sand: THREE.BufferGeometry[] = [], shallow: THREE.BufferGeometry[] = []
    for (const c of cells) {
      const w = axialToWorld(c)
      sand.push(new THREE.CylinderGeometry(1.14, 1.22, 0.42, 6).translate(w.x, -0.34, w.z))
      shallow.push(new THREE.CylinderGeometry(1.75, 1.75, 0.06, 6).translate(w.x, -0.19, w.z))
    }
    const sandMesh = new THREE.Mesh(mergeGeometries(sand), this.mat('sand', () => [new THREE.MeshStandardMaterial({ color: '#b59a6a', roughness: 1 })])[0])
    sandMesh.receiveShadow = true
    const shallowMesh = new THREE.Mesh(mergeGeometries(shallow), this.mat('shallow', () => [new THREE.MeshStandardMaterial({ color: '#2f8a86', transparent: true, opacity: 0.45, roughness: 0.3, depthWrite: false })])[0])
    sand.forEach(g => g.dispose()); shallow.forEach(g => g.dispose())
    this.boardGeos.push(sandMesh.geometry, shallowMesh.geometry)
    this.board.add(shallowMesh, sandMesh)

    // cases : une InstancedMesh par terrain (≈ 8 × 3 appels de rendu au lieu de 61 × 3)
    const byBiome = new Map<BiomeId, Cell[]>()
    for (const c of cells) { if (!byBiome.has(c.biome)) byBiome.set(c.biome, []); byBiome.get(c.biome)!.push(c) }
    const m = new THREE.Matrix4()
    for (const [b, list] of byBiome) {
      const mesh = new THREE.InstancedMesh(this.tileGeometry(b), this.tileMaterials(b), list.length)
      mesh.userData.hexes = list.map(c => ({ q: c.q, r: c.r }))
      list.forEach((c, i) => {
        const w = axialToWorld(c)
        mesh.setMatrixAt(i, m.makeTranslation(w.x, 0, w.z))
        mesh.setColorAt(i, new THREE.Color(1, 1, 1))
        this.tileIndex.set(hexKey(c), { mesh, i })
      })
      mesh.castShadow = true; mesh.receiveShadow = true
      mesh.computeBoundingSphere()
      this.board.add(mesh); this.tileList.push(mesh)
    }
    this.buildDecor(cells)
  }

  private buildDecor(cells: Cell[]) {
    type Item = { k: string; m: THREE.Matrix4; color: THREE.Color }
    const buckets = new Map<string, Item[]>()
    const add = (layer: string, k: string, x: number, y: number, z: number, s: THREE.Vector3, rotY: number, color: string | THREE.Color) => {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY), s)
      if (!buckets.has(layer)) buckets.set(layer, [])
      buckets.get(layer)!.push({ k, m, color: new THREE.Color(color) })
    }
    const V = (x: number, y = x, z = x) => new THREE.Vector3(x, y, z)

    for (const c of cells) {
      const k = hexKey(c), w = axialToWorld(c), top = TOP[c.biome]
      const spot = (i: number, rad = 0.58) => { const a = hash(c.q, c.r, i) * Math.PI * 2, d = Math.sqrt(hash(c.q, c.r, i + 50)) * rad; return { x: w.x + Math.cos(a) * d, z: w.z + Math.sin(a) * d } }
      const rnd = (i: number) => hash(c.q, c.r, i + 100)
      // décors hauts : arc arrière de la case (côté opposé à la caméra), le devant reste libre pour le pion
      const back = (i: number) => { const a = Math.PI + 0.35 + hash(c.q, c.r, i) * (Math.PI - 0.7), d = 0.42 + hash(c.q, c.r, i + 50) * 0.22; return { x: w.x + Math.cos(a) * d, z: w.z + Math.sin(a) * d } }
      switch (c.biome) {
        case 'forest':
          for (let i = 0; i < 3; i++) {
            const p = back(i * 7 + 1), s = 0.75 + rnd(i) * 0.35
            add('trunk', k, p.x, top + 0.08 * s, p.z, V(s), 0, '#4a3422')
            add('leaf', k, p.x, top + 0.42 * s, p.z, V(s), rnd(i + 9) * 6, i % 2 ? '#2f6b3a' : '#285e33')
            add('leaf', k, p.x, top + 0.66 * s, p.z, V(s * 0.68), rnd(i + 19) * 6, '#3d7a45')
          }
          break
        case 'plain':
          for (let i = 0; i < 7; i++) { const p = spot(i, 0.72); add('tuft', k, p.x, top + 0.07, p.z, V(1, 0.7 + rnd(i) * 0.7, 1), rnd(i) * 6, rnd(i + 3) > 0.5 ? '#86a250' : '#6f8c3e') }
          if (rnd(40) > 0.65) { const p = spot(40, 0.55); add('rock', k, p.x, top + 0.05, p.z, V(0.7 + rnd(41) * 0.5), rnd(42) * 6, '#8a8478') }
          break
        case 'food':
          for (let i = 0; i < 6; i++) { const p = i < 3 ? back(i * 5 + 2) : spot(i, 0.7); add('fern', k, p.x, top + 0.13, p.z, V(1, 0.8 + rnd(i) * 0.6, 1), rnd(i) * 6, rnd(i + 3) > 0.5 ? '#b8c24a' : '#9aab36') }
          for (let i = 6; i < 12; i++) { const p = spot(i, 0.75); add('tuft', k, p.x, top + 0.07, p.z, V(1), rnd(i) * 6, '#a6b84a') }
          break
        case 'mountain': {
          const s = 0.85 + rnd(1) * 0.2, px = w.x + (rnd(2) - 0.5) * 0.3, pz = w.z - 0.36
          add('peak', k, px, top + 0.36 * s, pz, V(s), rnd(4) * 6, '#7d766a')
          add('snow', k, px, top + 0.62 * s, pz, V(s), rnd(4) * 6, '#e8e6df')
          for (let i = 0; i < 2; i++) { const p = back(i * 11 + 5); const ss = 0.42 + rnd(i + 6) * 0.2; add('peak', k, p.x, top + 0.36 * ss, p.z, V(ss), rnd(i + 7) * 6, '#6c665b') }
          break
        }
        case 'volcanic':
          for (let i = 0; i < 4; i++) { const p = spot(i + 3, 0.7); add('rock', k, p.x, top + 0.05, p.z, V(0.7 + rnd(i) * 0.6), rnd(i) * 6, '#1d1412') }
          break
        case 'river':
          for (let i = 0; i < 2; i++) { const p = spot(i + 3, 0.7); add('rock', k, p.x, top + 0.03, p.z, V(0.5 + rnd(i) * 0.3), rnd(i) * 6, '#5b6a68') }
          break
        case 'nest':
          for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.4; add('egg', k, w.x + Math.cos(a) * 0.12, top + 0.15, w.z + Math.sin(a) * 0.12, V(1, 1.3, 1), 0, '#efe6cf') }
          add('twigs', k, w.x, top + 0.07, w.z, V(1), rnd(1) * 6, '#6b5235')
          break
        default: break
      }
      // pièces uniques : lave, cristaux de zone, anneaux de propriétaire
      if (c.biome === 'volcanic') {
        if (!this.lavaMat) this.lavaMat = new THREE.MeshStandardMaterial({ color: '#ff7a2e', emissive: '#ff5a1a', emissiveIntensity: 1.4, roughness: 0.4 })
        const lava = new THREE.Mesh(this.geo('lava', () => new THREE.CircleGeometry(0.42, 24).rotateX(-Math.PI / 2)), this.lavaMat)
        lava.position.set(w.x + (rnd(60) - 0.5) * 0.2, top + 0.012, w.z + (rnd(61) - 0.5) * 0.2)
        lava.userData.cell = k
        this.board.add(lava)
      }
      if (c.biome === 'river') {
        const water = new THREE.Mesh(this.geo('water', () => flatHex(0.95)), this.mat('water', () => [new THREE.MeshStandardMaterial({ map: this.waterTex, transparent: true, opacity: 0.85, color: '#9fd8e0', roughness: 0.15, depthWrite: false })])[0])
        water.position.set(w.x, top + 0.01, w.z)
        water.userData.cell = k
        this.board.add(water)
      }
      if (c.biome === 'strategic') {
        const crystal = new THREE.Mesh(this.geo('crystal', () => new THREE.OctahedronGeometry(0.2, 0).scale(1, 2.1, 1)), this.mat('crystal', () => [new THREE.MeshStandardMaterial({ color: '#e0a440', emissive: '#b5701c', emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.2, flatShading: true })])[0])
        crystal.position.set(w.x, top + 0.48, w.z)
        crystal.castShadow = true
        crystal.userData.cell = k
        this.board.add(crystal); this.crystals.push(crystal)
      }
      if (c.biome === 'strategic' || c.biome === 'nest') {
        const ring = new THREE.Mesh(this.geo('zone-ring', () => flatHexRing(0.74, 0.86)), new THREE.MeshBasicMaterial({ color: NEUTRAL, transparent: true, opacity: 0.9, depthWrite: false }))
        ring.position.set(w.x, top + 0.015, w.z)
        this.board.add(ring); this.zoneRings.set(k, ring)
      }
    }

    const shapes: Record<string, () => THREE.BufferGeometry> = {
      trunk: () => new THREE.CylinderGeometry(0.045, 0.06, 0.18, 5),
      leaf: () => new THREE.ConeGeometry(0.26, 0.55, 7),
      tuft: () => new THREE.ConeGeometry(0.035, 0.16, 3),
      fern: () => new THREE.ConeGeometry(0.09, 0.28, 5),
      rock: () => new THREE.DodecahedronGeometry(0.11, 0),
      peak: () => new THREE.ConeGeometry(0.46, 0.75, 6),
      snow: () => new THREE.ConeGeometry(0.16, 0.24, 6),
      egg: () => new THREE.SphereGeometry(0.1, 14, 10),
      twigs: () => new THREE.TorusGeometry(0.28, 0.07, 6, 18).rotateX(Math.PI / 2),
    }
    const casts = new Set(['leaf', 'peak', 'snow', 'trunk', 'egg'])
    for (const [layer, items] of buckets) {
      const material = this.mat(`decor|${layer}`, () => [new THREE.MeshStandardMaterial({ roughness: layer === 'egg' ? 0.5 : 0.9, flatShading: layer === 'peak' || layer === 'rock' || layer === 'snow' })])[0]!
      const mesh = new THREE.InstancedMesh(this.geo(`decor|${layer}`, shapes[layer]!), material, items.length)
      items.forEach((it, i) => { mesh.setMatrixAt(i, it.m); mesh.setColorAt(i, it.color) })
      mesh.castShadow = casts.has(layer); mesh.receiveShadow = true
      mesh.computeBoundingSphere()
      this.board.add(mesh)
      this.layers.push({ mesh, keys: items.map(i => i.k), colors: items.map(i => i.color) })
    }
    this.updateFog()
  }

  private buildCarcasses(cells: Cell[]) {
    this.carcassGroup.clear()
    const bone = this.mat('bone', () => [new THREE.MeshStandardMaterial({ color: '#e8e2cd', roughness: 0.7 })])[0]!
    const rib = this.geo('rib', () => new THREE.TorusGeometry(0.13, 0.022, 5, 14, Math.PI))
    const skull = this.geo('skull', () => new THREE.SphereGeometry(0.075, 10, 8).scale(1.4, 1, 1))
    for (const c of cells) {
      const w = axialToWorld(c), top = TOP[c.biome]
      const g = new THREE.Group()
      for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(rib, bone); r.position.set(i * 0.09 - 0.09, 0, 0); r.rotation.y = Math.PI / 2; g.add(r) }
      const s = new THREE.Mesh(skull, bone); s.position.set(0.22, 0.05, 0.02); g.add(s)
      g.position.set(w.x + 0.3, top + 0.01, w.z + 0.18)
      g.rotation.y = hash(c.q, c.r, 7) * 6
      g.traverse(o => { (o as THREE.Mesh).castShadow = true })
      this.carcassGroup.add(g)
    }
  }

  private updateFog() {
    const FOG = new THREE.Color(0.34, 0.36, 0.42), CLEAR = new THREE.Color(1, 1, 1)
    for (const [k, t] of this.tileIndex) t.mesh.setColorAt(t.i, this.visible.has(k) ? CLEAR : FOG)
    for (const mesh of this.tileList) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    const dimmed = new THREE.Color()
    for (const l of this.layers) {
      l.keys.forEach((k, i) => { dimmed.copy(l.colors[i]!); if (!this.visible.has(k)) dimmed.multiplyScalar(0.32); l.mesh.setColorAt(i, dimmed) })
      if (l.mesh.instanceColor) l.mesh.instanceColor.needsUpdate = true
    }
  }

  // ------------------------------------------------------------------ surbrillances et chemin
  setHighlights(list: Highlight[]) {
    while (this.hlPool.length < list.length) {
      const fill = new THREE.Mesh(this.geo('hl-fill', () => flatHex(1)), this.hlMats.get('reach')!.fill)
      const ring = new THREE.Mesh(this.geo('hl-ring', () => flatHexRing(0.9, 1)), this.hlMats.get('reach')!.ring)
      fill.renderOrder = 2; ring.renderOrder = 3
      this.hlGroup.add(fill, ring); this.hlPool.push({ fill, ring })
    }
    this.hlPool.forEach((p, i) => {
      const h = list[i]
      p.fill.visible = p.ring.visible = !!h
      if (!h) return
      const st = HL_STYLE[h.kind], m = this.hlMats.get(h.kind)!, w = axialToWorld(h.h), y = this.topAt(h.h) + 0.02 + i * 0.0005
      p.fill.material = m.fill; p.ring.material = m.ring
      p.fill.visible = st.fill > 0
      for (const o of [p.fill, p.ring]) { o.position.set(w.x, y, w.z); o.scale.setScalar(st.size) }
    })
  }

  setPath(points: Axial[] | null) {
    if (this.path) { this.scene.remove(this.path); this.path.geometry.dispose(); this.path = null }
    if (!points || points.length < 2) return
    const pts = points.map(h => { const w = axialToWorld(h); return new THREE.Vector3(w.x, this.topAt(h) + 0.14, w.z) })
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
    this.path = new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length * 12, 0.045, 6, false), this.pathMat)
    this.path.renderOrder = 4
    this.scene.add(this.path)
  }

  // ------------------------------------------------------------------ dinosaures
  private figureGeometry(cardId: string) {
    const species = getCard(cardId).species.id
    let g = this.figGeo.get(species)
    if (g) return g
    const sil = (SILHOUETTES as Record<string, { body: string }>)[species] ?? SILHOUETTES.generic!
    const data = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60"><path d="${sil.body}"/></svg>`)
    const shapes = data.paths.flatMap(p => p.toShapes())
    g = new THREE.ExtrudeGeometry(shapes, { depth: 9, bevelEnabled: true, bevelThickness: 1.6, bevelSize: 1.1, bevelSegments: 2, curveSegments: 8 })
    g.rotateX(Math.PI) // SVG : y vers le bas
    g.center()
    g.scale(0.0118, 0.0118, 0.0118)
    g.computeBoundingBox()
    g.translate(0, -g.boundingBox!.min.y, 0)
    g.computeVertexNormals()
    this.figGeo.set(species, g)
    return g
  }

  private makeUnit(d: UnitDraw): UnitObj {
    const group = new THREE.Group()
    const card = getCard(d.cardId)
    const base = new THREE.Mesh(this.geo('u-base', () => new THREE.CylinderGeometry(0.4, 0.45, 0.1, 32).translate(0, 0.05, 0)), this.mat('u-base', () => [new THREE.MeshStandardMaterial({ color: '#1b2320', roughness: 0.75 })])[0])
    const rim = new THREE.Mesh(this.geo('u-rim', () => new THREE.TorusGeometry(0.425, 0.035, 8, 48).rotateX(Math.PI / 2).translate(0, 0.09, 0)), new THREE.MeshStandardMaterial({ color: d.mine ? MINE : FOE, emissive: d.mine ? MINE : FOE, emissiveIntensity: 0.55, roughness: 0.4 }))
    const legendary = card.rarity === 'legendary'
    const figMat = new THREE.MeshStandardMaterial({ color: legendary ? '#e3b55a' : '#efe8d4', emissive: legendary ? '#5a3a08' : '#2a2620', metalness: legendary ? 0.55 : 0.05, roughness: legendary ? 0.35 : 0.55, transparent: true })
    const figure = new THREE.Mesh(this.figureGeometry(d.cardId), figMat)
    figure.position.y = 0.1
    figure.rotation.y = d.owner === 0 ? -0.18 : Math.PI + 0.18
    const gem = new THREE.Mesh(this.geo('u-gem', () => new THREE.OctahedronGeometry(0.065, 0)), new THREE.MeshStandardMaterial({ color: RARITY[card.rarity].color, emissive: RARITY[card.rarity].color, emissiveIntensity: 0.6, roughness: 0.2, flatShading: true }))
    gem.position.set(0.3, 0.16, 0.26)
    const proxy = new THREE.Mesh(this.geo('u-proxy', () => new THREE.CylinderGeometry(0.45, 0.45, 0.85, 8).translate(0, 0.42, 0)), new THREE.MeshBasicMaterial())
    proxy.visible = false
    for (const o of [base, figure, gem]) { o.castShadow = true; o.receiveShadow = true }
    group.add(base, rim, figure, gem, proxy)
    this.scene.add(group)
    return { group, figure, figMat, rim, proxy, owner: d.owner, cardId: d.cardId }
  }

  private disposeUnit(o: UnitObj) {
    this.scene.remove(o.group)
    o.group.traverse(c => {
      const m = c as THREE.Mesh
      if (!m.isMesh) return
      const mats = Array.isArray(m.material) ? m.material : [m.material]
      // matériaux propres à l'unité (rim, figurine, gemme, proxy) ; géométries partagées conservées
      for (const mt of mats) if (!mt.userData.shared) mt.dispose()
    })
  }

  setUnits(list: UnitDraw[], elapsed: number) {
    const seen = new Set<string>()
    let sel: UnitDraw | null = null
    for (const d of list) {
      const key = (d.ghost ? 'g:' : '') + d.id
      seen.add(key)
      let o = this.units.get(key)
      if (o && o.cardId !== d.cardId) { this.disposeUnit(o); this.units.delete(key); o = undefined }
      if (!o) { o = this.makeUnit(d); o.proxy.userData.unitKey = key; this.units.set(key, o) }
      const h = worldToAxial(d.x, d.z) // case sous le pion (altitude du terrain)
      const bob = d.selected && !this.reducedMotion ? Math.sin(elapsed * 3.2) * 0.04 + 0.05 : 0
      o.group.position.set(d.x, this.topAt(h) + d.lift + bob, d.z)
      o.group.scale.setScalar(d.scale)
      o.figMat.opacity = d.ghost ? d.opacity : d.concealed ? 0.45 : 1
      o.figMat.depthWrite = o.figMat.opacity > 0.99
      o.group.visible = d.opacity > 0.01
      o.proxy.userData.hex = d.ghost ? null : h
      if (d.selected) sel = d
    }
    for (const [k, o] of this.units) if (!seen.has(k)) { this.disposeUnit(o); this.units.delete(k) }
    this.unitProxies = [...this.units.values()].filter(o => o.proxy.userData.hex).map(o => o.proxy)
    this.selRing.visible = !!sel
    if (sel) {
      const u = this.units.get(sel.id)!
      this.selRing.position.set(u.group.position.x, u.group.position.y + 0.012, u.group.position.z)
      this.selRing.rotation.y = elapsed * 0.8
    }
  }

  /** Position monde du haut d'un pion (pour le calque HTML). */
  unitTop(id: string): THREE.Vector3 | null {
    const o = this.units.get(id)
    return o ? o.group.position.clone().add(new THREE.Vector3(0, 1.05 * o.group.scale.y, 0)) : null
  }

  // ------------------------------------------------------------------ effets
  setBursts(list: BurstDraw[], elapsed: number) {
    const ids = new Set(list.map(b => b.id))
    for (const b of list) {
      if (this.bursts.has(b.id)) continue
      const color = b.color ?? (b.kind === 'impact' ? '#e05252' : b.kind === 'heal' ? '#4fd08f' : b.kind === 'capture' ? '#D8A84E' : '#E8E2CD')
      const mesh = new THREE.Mesh(this.burstGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, depthWrite: false }))
      const h = worldToAxial(b.x, b.z)
      mesh.position.set(b.x, this.topAt(h) + 0.05, b.z)
      mesh.renderOrder = 5
      this.scene.add(mesh)
      this.bursts.set(b.id, { mesh, born: elapsed })
    }
    for (const [id, b] of this.bursts) {
      const age = elapsed - b.born
      if (!ids.has(id) || age > 1.2) { this.scene.remove(b.mesh); (b.mesh.material as THREE.Material).dispose(); this.bursts.delete(id); continue }
      const t = Math.min(1, age / 0.9)
      b.mesh.scale.setScalar(0.4 + t * 1.4)
      ;(b.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t
    }
  }

  private lavaBase = 1.4
  /** brouillard atmosphérique : début et fin relatifs à la distance caméra → cible */
  private fogRange = { near: 6, far: 34 }
  setEvent(e: EventId | null) {
    if (e === this.event) return
    this.event = e
    const bg = new THREE.Color('#071413')
    let hemi = 1.1, sun = 2.6, sunColor = '#fff1d6', sky = '#d4e8ff', ground = '#3a2f1e', exposure = 1.05, lava = 1.4
    let fog = { near: 6, far: 34 }
    if (e === 'night') { hemi = 1.25; sun = 1.6; sunColor = '#b4c4ff'; sky = '#9db8ff'; ground = '#34405f'; exposure = 1.18; bg.set('#081222'); fog = { near: 4, far: 30 }; lava = 2.6 }
    if (e === 'drought') { hemi = 0.95; sun = 3.1; sunColor = '#ffd9a0'; sky = '#ffe9c4'; exposure = 1.1 }
    if (e === 'fog') { hemi = 1.0; sun = 1.5; bg.set('#26302d'); fog = { near: -6, far: 12 } }
    if (e === 'rain') { hemi = 0.85; sun = 1.3; sunColor = '#cfe0ff'; bg.set('#0a1618') }
    if (e === 'storm') { hemi = 0.7; sun = 1.0; sunColor = '#b8c8ff'; bg.set('#070d12') }
    if (e === 'eruption') { sunColor = '#ffb07a'; ground = '#5a2010'; bg.set('#1a0b07'); fog = { near: 4, far: 32 }; lava = 2.8 }
    if (e === 'bloom') { sky = '#e8ffd4'; sun = 2.8 }
    this.scene.background = bg
    this.scene.fog = new THREE.Fog(bg, 30, 60)
    this.fogRange = fog
    gsap.to(this.hemi, { intensity: hemi, duration: 1.2 })
    gsap.to(this.sun, { intensity: sun, duration: 1.2 })
    this.sun.color.set(sunColor); this.hemi.color.set(sky); this.hemi.groundColor.set(ground)
    this.renderer.toneMappingExposure = exposure
    if (this.lavaMat) this.lavaMat.emissiveIntensity = lava
    this.lavaBase = lava
  }

  // ------------------------------------------------------------------ boucle
  private frame() {
    this.timer.update()
    const t = this.timer.getElapsed()
    if (!this.reducedMotion) {
      this.seaTex.offset.set(t * 0.004, t * 0.002)
      this.waterTex.offset.set(t * 0.05, t * 0.012)
      for (const c of this.crystals) c.rotation.y = t * 0.6
      if (this.lavaMat) this.lavaMat.emissiveIntensity = this.lavaBase * (0.8 + Math.sin(t * 2.4) * 0.2)
    }
    // anneaux de zones contrôlées : pulsation
    for (const ring of this.zoneRings.values()) (ring.material as THREE.MeshBasicMaterial).opacity = ring.userData.owned ? 0.65 + Math.sin(t * 2.6) * 0.3 : 0.75
    for (const [kind, m] of this.hlMats) if (HL_STYLE[kind].blink) { const k = 0.7 + Math.sin(t * 5.5) * 0.3; m.ring.opacity = HL_STYLE[kind].ring * k; m.fill.opacity = HL_STYLE[kind].fill * k }
    // éclairs pendant l'orage
    if (this.event === 'storm' && !this.reducedMotion) {
      if (Math.random() < 0.004) this.flash = 1
      this.flash *= 0.88
      this.hemi.intensity = 0.7 + this.flash * 2.5
    }
    this.controls.update(this.timer.getDelta())
    const fog = this.scene.fog as THREE.Fog | null
    if (fog) { const d = this.camera.position.distanceTo(this.controls.target); fog.near = d + this.fogRange.near; fog.far = d + this.fogRange.far }
    this.onFrame?.()
    if (this.shakeOffset.lengthSq() > 0) { this.camera.position.add(this.shakeOffset); this.renderer.render(this.scene, this.camera); this.camera.position.sub(this.shakeOffset); this.shakeOffset.set(0, 0, 0) }
    else this.renderer.render(this.scene, this.camera)
  }

  // ------------------------------------------------------------------ interaction
  private ndc = new THREE.Vector2()
  pick(clientX: number, clientY: number): Axial | null {
    const rect = this.renderer.domElement.getBoundingClientRect()
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    this.raycaster.setFromCamera(this.ndc, this.camera)
    const hits = this.raycaster.intersectObjects([...this.unitProxies, ...this.tileList], false)
    for (const hit of hits) {
      const h = (hit.instanceId !== undefined ? (hit.object.userData.hexes as Axial[] | undefined)?.[hit.instanceId] : hit.object.userData.hex) as Axial | null | undefined
      if (h) return { q: h.q, r: h.r }
    }
    return null
  }

  private v = new THREE.Vector3()
  /** Monde → pixels dans le conteneur ; null si derrière la caméra. */
  project(x: number, y: number, z: number): { x: number; y: number } | null {
    this.v.set(x, y, z).project(this.camera)
    if (this.v.z > 1) return null
    return { x: (this.v.x + 1) / 2 * this.container.clientWidth, y: (1 - this.v.y) / 2 * this.container.clientHeight }
  }

  stats() { return { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles, geometries: this.renderer.info.memory.geometries, textures: this.renderer.info.memory.textures } }

  dispose() {
    this.renderer.setAnimationLoop(null)
    this.controls.dispose()
    this.timer.dispose()
    for (const o of this.units.values()) this.disposeUnit(o)
    for (const b of this.bursts.values()) (b.mesh.material as THREE.Material).dispose()
    for (const l of this.layers) l.mesh.dispose()
    for (const t of this.tileList) t.dispose()
    for (const g of this.boardGeos) g.dispose()
    for (const g of this.geometries.values()) g.dispose()
    for (const g of this.figGeo.values()) g.dispose()
    this.burstGeo.dispose()
    this.path?.geometry.dispose()
    for (const ms of this.materials.values()) for (const m of ms) m.dispose()
    for (const m of this.hlMats.values()) { m.fill.dispose(); m.ring.dispose() }
    for (const r of this.zoneRings.values()) (r.material as THREE.Material).dispose()
    this.pathMat.dispose(); (this.selRing.material as THREE.Material).dispose(); this.selRing.geometry.dispose()
    for (const t of this.textures) t.dispose()
    this.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry?.dispose() })
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }
}
