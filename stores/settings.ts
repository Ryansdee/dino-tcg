import { defineStore } from 'pinia'
import { KEYS, load, save } from '~/services/persistence'
import { audio } from '~/services/audio'

export interface Settings {
  music: number
  sfx: number
  ambience: number
  animationSpeed: number
  confirmMoves: boolean
  reducedMotion: boolean
  showGrid: boolean
  /** plateau en 3D (WebGL) ; sinon plateau SVG */
  board3d: boolean
  playerName: string
}

const DEFAULTS: Settings = { music: 0.4, sfx: 0.7, ambience: 0.45, animationSpeed: 1, confirmMoves: true, reducedMotion: false, showGrid: false, board3d: true, playerName: 'Survivant' }

export const useSettings = defineStore('settings', {
  state: (): Settings => ({ ...DEFAULTS, ...(load<Partial<Settings>>(KEYS.settings) ?? {}) }),
  actions: {
    apply() {
      audio.setVolume('music', this.music)
      audio.setVolume('sfx', this.sfx)
      audio.setVolume('ambience', this.ambience)
      audio.setMusic(this.music > 0)
      audio.setAmbience(this.ambience > 0)
      document.documentElement.classList.toggle('reduced-motion', this.reducedMotion)
    },
    persist() { save(KEYS.settings, this.$state); this.apply() },
    reset() { this.$patch({ ...DEFAULTS, playerName: this.playerName }); this.persist() },
  },
})

/** Duration helper honouring animation speed & reduced motion. */
export function animDuration(seconds: number) {
  const s = useSettings()
  if (s.reducedMotion) return 0.001
  return seconds / s.animationSpeed
}
