/**
 * Animation layer: turns engine GameEffects into GSAP timelines on a small reactive FX state
 * read by the board components. The engine never waits for animations; the store does.
 */
import gsap from 'gsap'
import { reactive } from 'vue'
import type { Axial } from '~/game/core/hex'
import type { GameEffect, GameState, PlayerId } from '~/game/engine/types'
import { getCard } from '~/game/data/species'
import { hexCenter } from './geometry'
import { audio } from '~/services/audio'
import { animDuration } from '~/stores/settings'

export interface Ghost { id: string; cardId: string; owner: PlayerId; x: number; y: number; opacity: number; scale: number }
export interface Floater { id: number; x: number; y: number; text: string; kind: 'damage' | 'heal' | 'info' | 'crit' | 'status' }
export interface Burst { id: number; x: number; y: number; kind: 'impact' | 'deploy' | 'capture' | 'ability' | 'dust' | 'heal' | 'terrain' | 'nest'; color?: string }

export const fx = reactive({
  overrides: {} as Record<string, { x: number; y: number; lift: number; scale: number }>,
  ghosts: [] as Ghost[],
  floaters: [] as Floater[],
  bursts: [] as Burst[],
  shake: 0,
  banner: null as null | { title: string; sub?: string; tone: 'turn' | 'enemy' | 'event' | 'legend' },
  legendary: null as null | string,
  deployingUnit: null as null | string,
})

let seq = 1
const wait = (s: number) => new Promise<void>(r => setTimeout(r, animDuration(s) * 1000))
const tl = () => gsap.timeline()
const play = (t: gsap.core.Timeline) => new Promise<void>(r => { t.eventCallback('onComplete', () => r()); if (t.totalDuration() === 0) r() })

export function floatText(at: Axial, text: string, kind: Floater['kind']) {
  const c = hexCenter(at)
  const f: Floater = { id: seq++, x: c.x + (Math.random() * 14 - 7), y: c.y - 30, text, kind }
  fx.floaters.push(f)
  setTimeout(() => { fx.floaters = fx.floaters.filter(x => x.id !== f.id) }, 1500)
}

export function burst(at: Axial, kind: Burst['kind'], color?: string) {
  const c = hexCenter(at)
  const b: Burst = { id: seq++, x: c.x, y: c.y, kind, color }
  fx.bursts.push(b)
  setTimeout(() => { fx.bursts = fx.bursts.filter(x => x.id !== b.id) }, 1400)
}

function shake(power = 1) {
  const o = { v: power * 6 }
  gsap.to(o, { v: 0, duration: animDuration(0.45), ease: 'power2.out', onUpdate: () => { fx.shake = o.v } })
}

export async function showBanner(title: string, sub: string | undefined, tone: NonNullable<typeof fx.banner>['tone'], hold = 1.1) {
  fx.banner = { title, sub, tone }
  await wait(hold)
  fx.banner = null
}

function ensureOverride(unitId: string, at: Axial) {
  if (!fx.overrides[unitId]) { const c = hexCenter(at); fx.overrides[unitId] = { x: c.x, y: c.y, lift: 0, scale: 1 } }
  return fx.overrides[unitId]!
}

/** Call BEFORE committing the new state, so tokens start from where they were. */
export function prepare(effects: GameEffect[], before: GameState) {
  for (const e of effects) {
    if (e.kind === 'move' && e.path.length) ensureOverride(e.unitId, e.path[0]!)
    if (e.kind === 'leap') ensureOverride(e.unitId, e.from)
    if (e.kind === 'push') ensureOverride(e.unitId, e.from)
    if (e.kind === 'deploy') { const c = hexCenter(e.at); fx.overrides[e.unitId] = { x: c.x, y: c.y - 120, lift: 0, scale: 1.6 } }
    if (e.kind === 'death') {
      const u = before.units[e.unitId]
      const c = hexCenter(u?.pos ?? e.at)
      fx.ghosts.push({ id: e.unitId, cardId: e.cardId, owner: e.owner, x: c.x, y: c.y, opacity: 1, scale: 1 })
    }
  }
}

/** Plays effects in order. `visible(unitId)` tells whether the local viewer may see that unit. */
export async function animate(effects: GameEffect[], opts: { visibleHex: (h: Axial) => boolean; viewer: PlayerId }) {
  for (const e of effects) {
    switch (e.kind) {
      case 'deploy': {
        const o = fx.overrides[e.unitId]
        const c = hexCenter(e.at)
        const card = getCard(e.cardId)
        if (card.rarity === 'legendary' && opts.visibleHex(e.at)) {
          fx.legendary = e.cardId
          audio.play('legendary')
          await wait(2.2)
          fx.legendary = null
        }
        audio.play('deploy')
        if (o && opts.visibleHex(e.at)) {
          await play(tl().to(o, { y: c.y, scale: 1, duration: animDuration(0.45), ease: 'bounce.out' }))
          burst(e.at, 'deploy', e.owner === opts.viewer ? '#38B982' : '#C84949')
          shake(card.rarity === 'legendary' || card.rarity === 'epic' ? 1.4 : 0.6)
          audio.play(card.species.diet === 'carnivore' ? 'smallRoar' : 'roar')
        }
        delete fx.overrides[e.unitId]
        break
      }
      case 'move': {
        const o = fx.overrides[e.unitId]
        if (!o) break
        if (!e.path.some(opts.visibleHex)) { delete fx.overrides[e.unitId]; break }
        const t = tl()
        for (const h of e.path.slice(1)) {
          const c = hexCenter(h)
          t.to(o, { x: c.x, y: c.y, duration: animDuration(0.2), ease: 'sine.inOut' })
          t.to(o, { lift: 9, duration: animDuration(0.1), ease: 'sine.out' }, '<')
          t.to(o, { lift: 0, duration: animDuration(0.1), ease: 'sine.in' }, '>-0.1')
        }
        audio.play('move')
        await play(t)
        if (e.interrupted) { floatText(e.path[e.path.length - 1]!, 'Embuscade !', 'crit'); shake(0.5) }
        delete fx.overrides[e.unitId]
        break
      }
      case 'leap': {
        if (!opts.visibleHex(e.from) && !opts.visibleHex(e.to)) { delete fx.overrides[e.unitId]; break }
        const o = fx.overrides[e.unitId] ?? ensureOverride(e.unitId, e.from)
        const c = hexCenter(e.to)
        audio.play('leap')
        await play(tl().to(o, { x: c.x, y: c.y, duration: animDuration(0.38), ease: 'power2.in' }).to(o, { lift: 42, duration: animDuration(0.19), ease: 'power2.out' }, 0).to(o, { lift: 0, duration: animDuration(0.19), ease: 'power2.in' }, animDuration(0.19)))
        delete fx.overrides[e.unitId]
        break
      }
      case 'attack': {
        if (!opts.visibleHex(e.at) && !opts.visibleHex(e.targetAt)) break
        const o = ensureOverride(e.unitId, e.at)
        const a = hexCenter(e.at), b = hexCenter(e.targetAt)
        await play(tl().to(o, { x: a.x + (b.x - a.x) * 0.42, y: a.y + (b.y - a.y) * 0.42, duration: animDuration(0.14), ease: 'power3.in' }))
        burst(e.targetAt, 'impact')
        audio.play('impact')
        shake(0.7)
        await play(tl().to(o, { x: a.x, y: a.y, duration: animDuration(0.22), ease: 'power2.out' }))
        delete fx.overrides[e.unitId]
        break
      }
      case 'ability': {
        if (!opts.visibleHex(e.at) && !(e.targetAt && opts.visibleHex(e.targetAt))) break
        burst(e.at, 'ability', '#D8A84E')
        if (e.targetAt) {
          const o = ensureOverride(e.unitId, e.at)
          const a = hexCenter(e.at), b = hexCenter(e.targetAt)
          await play(tl().to(o, { x: a.x + (b.x - a.x) * 0.5, y: a.y + (b.y - a.y) * 0.5, scale: 1.15, duration: animDuration(0.12), ease: 'power4.in' }))
          burst(e.targetAt, 'impact')
          audio.play('heavyImpact')
          shake(1.3)
          await play(tl().to(o, { x: a.x, y: a.y, scale: 1, duration: animDuration(0.25), ease: 'power2.out' }))
          delete fx.overrides[e.unitId]
        }
        break
      }
      case 'push': {
        const o = fx.overrides[e.unitId] ?? ensureOverride(e.unitId, e.from)
        const c = hexCenter(e.to)
        await play(tl().to(o, { x: c.x, y: c.y, duration: animDuration(0.25), ease: 'back.out(2)' }))
        burst(e.to, 'dust')
        delete fx.overrides[e.unitId]
        break
      }
      case 'damage': {
        if (!opts.visibleHex(e.at)) break
        floatText(e.at, `-${e.amount}`, e.amount >= 6 ? 'crit' : 'damage')
        if (e.nestOf !== undefined) { burst(e.at, 'nest'); shake(1) }
        if (e.source === 'environment' || e.source === 'bleed' || e.source === 'starvation') { audio.play('impact'); await wait(0.25) }
        break
      }
      case 'heal': if (opts.visibleHex(e.at)) floatText(e.at, `+${e.amount}`, 'heal'); break
      case 'status': if (opts.visibleHex(e.at)) floatText(e.at, e.status === 'stunned' ? 'Étourdi' : e.status === 'bleeding' ? 'Saignement' : e.status, 'status'); break
      case 'mutation': if (opts.visibleHex(e.at)) { floatText(e.at, 'Mutation !', 'info'); burst(e.at, 'heal', '#D8A84E') } break
      case 'death': {
        const g = fx.ghosts.find(x => x.id === e.unitId)
        audio.play('death')
        if (g) await play(tl().to(g, { opacity: 0, scale: 0.6, duration: animDuration(0.6), ease: 'power2.in' }))
        fx.ghosts = fx.ghosts.filter(x => x.id !== e.unitId)
        break
      }
      case 'capture': burst(e.at, 'capture', e.player === opts.viewer ? '#38B982' : '#C84949'); audio.play('capture'); await wait(0.5); break
      case 'survival': audio.play(e.what); burst(e.at, e.what === 'rest' ? 'heal' : 'dust', e.what === 'drink' ? '#5fb5c2' : e.what === 'eat' ? '#b8c24a' : '#E8E2CD'); await wait(0.35); break
      case 'terrain': burst(e.at, 'terrain'); break
      case 'domination': break
      default: break
    }
  }
}

export function resetFx() {
  fx.overrides = {}; fx.ghosts = []; fx.floaters = []; fx.bursts = []; fx.banner = null; fx.legendary = null; fx.shake = 0
}
