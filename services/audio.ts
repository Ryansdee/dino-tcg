/**
 * Original procedural audio (Web Audio API) — no external samples, no licensing issue.
 * Three independent buses: music, sfx, ambience. Starts on the first user gesture.
 */
type Sfx = 'click' | 'hover' | 'card' | 'deal' | 'deploy' | 'roar' | 'smallRoar' | 'impact' | 'heavyImpact' | 'move' | 'leap' | 'capture'
  | 'endTurn' | 'yourTurn' | 'victory' | 'defeat' | 'booster' | 'reveal' | 'legendary' | 'event' | 'eat' | 'drink' | 'rest' | 'error' | 'amber' | 'death'

class AudioEngine {
  ctx: AudioContext | null = null
  private master!: GainNode
  private buses!: { music: GainNode; sfx: GainNode; ambience: GainNode }
  private noise!: AudioBuffer
  private volumes = { music: 0.5, sfx: 0.7, ambience: 0.5 }
  private musicTimer: ReturnType<typeof setTimeout> | null = null
  private ambienceNodes: AudioNode[] = []
  private rainGain: GainNode | null = null
  private birdTimer: ReturnType<typeof setTimeout> | null = null
  private musicOn = false
  private ambienceOn = false
  private tension = 0

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    this.ctx = new AC()
    this.master = this.ctx.createGain(); this.master.gain.value = 0.9
    const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4
    this.master.connect(comp).connect(this.ctx.destination)
    this.buses = { music: this.ctx.createGain(), sfx: this.ctx.createGain(), ambience: this.ctx.createGain() }
    for (const [k, g] of Object.entries(this.buses)) { g.gain.value = this.volumes[k as keyof typeof this.volumes]; g.connect(this.master) }
    const len = this.ctx.sampleRate * 2
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    let last = 0
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.6 + last * 3 }
    if (this.musicOn) this.startMusic()
    if (this.ambienceOn) this.startAmbience()
  }

  setVolume(bus: 'music' | 'sfx' | 'ambience', v: number) {
    this.volumes[bus] = v
    if (this.ctx) this.buses[bus].gain.setTargetAtTime(v, this.ctx.currentTime, 0.1)
  }

  setTension(t: number) { this.tension = Math.max(0, Math.min(1, t)) }

  private env(g: GainNode, t: number, a: number, peak: number, dec: number) {
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(peak, t + a)
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec)
  }

  private tone(freq: number, type: OscillatorType, dur: number, peak: number, bus: GainNode, when = 0, glideTo?: number, attack = 0.005) {
    const c = this.ctx!, t = c.currentTime + when
    const o = c.createOscillator(), g = c.createGain()
    o.type = type; o.frequency.setValueAtTime(freq, t)
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur)
    this.env(g, t, attack, peak, dur)
    o.connect(g).connect(bus); o.start(t); o.stop(t + dur + attack + 0.05)
  }

  private burst(dur: number, peak: number, filter: BiquadFilterType, freq: number, bus: GainNode, when = 0, freqTo?: number, q = 1) {
    const c = this.ctx!, t = c.currentTime + when
    const src = c.createBufferSource(); src.buffer = this.noise
    const f = c.createBiquadFilter(); f.type = filter; f.frequency.setValueAtTime(freq, t); f.Q.value = q
    if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t + dur)
    const g = c.createGain(); this.env(g, t, 0.004, peak, dur)
    src.connect(f).connect(g).connect(bus); src.start(t, Math.random()); src.stop(t + dur + 0.1)
  }

  private roar(base: number, dur: number, peak: number) {
    const c = this.ctx!, t = c.currentTime
    const o = c.createOscillator(); o.type = 'sawtooth'
    o.frequency.setValueAtTime(base * 1.3, t); o.frequency.linearRampToValueAtTime(base * 1.6, t + dur * 0.3); o.frequency.exponentialRampToValueAtTime(base * 0.7, t + dur)
    const lfo = c.createOscillator(); lfo.frequency.value = 28; const lg = c.createGain(); lg.gain.value = base * 0.25
    lfo.connect(lg).connect(o.frequency)
    const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 520; f1.Q.value = 3
    const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.setValueAtTime(1800, t); f2.frequency.exponentialRampToValueAtTime(500, t + dur)
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.12); g.gain.setValueAtTime(peak, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(f1).connect(f2).connect(g).connect(this.buses.sfx)
    o.start(t); lfo.start(t); o.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1)
    this.burst(dur * 0.9, peak * 0.5, 'bandpass', 900, this.buses.sfx, 0.02, 300, 2)
  }

  play(name: Sfx) {
    if (!this.ctx || this.volumes.sfx <= 0) return
    const b = this.buses.sfx
    switch (name) {
      case 'click': this.tone(1400, 'triangle', 0.05, 0.12, b); this.burst(0.03, 0.08, 'highpass', 3000, b); break
      case 'hover': this.tone(2200, 'sine', 0.03, 0.03, b); break
      case 'card': this.burst(0.16, 0.25, 'bandpass', 2400, b, 0, 900, 0.8); break
      case 'deal': this.burst(0.1, 0.2, 'bandpass', 3000, b, 0, 1500, 1); break
      case 'deploy': this.tone(70, 'sine', 0.35, 0.6, b, 0, 40); this.burst(0.3, 0.25, 'lowpass', 600, b); break
      case 'roar': this.roar(90, 1.1, 0.35); break
      case 'smallRoar': this.roar(170, 0.55, 0.22); break
      case 'impact': this.tone(110, 'sine', 0.2, 0.5, b, 0, 45); this.burst(0.12, 0.35, 'lowpass', 1400, b); break
      case 'heavyImpact': this.tone(70, 'sine', 0.45, 0.8, b, 0, 30); this.burst(0.35, 0.5, 'lowpass', 900, b); this.burst(0.08, 0.3, 'highpass', 2500, b); break
      case 'move': this.burst(0.07, 0.12, 'lowpass', 400, b); this.burst(0.07, 0.1, 'lowpass', 380, b, 0.12); break
      case 'leap': this.burst(0.25, 0.2, 'bandpass', 600, b, 0, 2400, 1.5); break
      case 'capture': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 'triangle', 0.5, 0.12, b, i * 0.08)); break
      case 'endTurn': this.tone(98, 'sine', 1.2, 0.35, b); this.tone(147, 'sine', 1, 0.15, b, 0.02); this.burst(0.5, 0.06, 'bandpass', 800, b); break
      case 'yourTurn': this.tone(392, 'triangle', 0.4, 0.12, b); this.tone(587, 'triangle', 0.6, 0.12, b, 0.12); break
      case 'victory': [262, 330, 392, 523, 659].forEach((f, i) => this.tone(f, 'sawtooth', 1.6, 0.06, b, i * 0.12, undefined, 0.05)); this.tone(131, 'sine', 2, 0.3, b); break
      case 'defeat': [392, 349, 311, 262].forEach((f, i) => this.tone(f, 'triangle', 0.9, 0.12, b, i * 0.25)); this.tone(65, 'sine', 2.4, 0.3, b, 0.6); break
      case 'booster': this.burst(0.6, 0.3, 'bandpass', 500, b, 0, 4000, 1); this.tone(220, 'sine', 0.5, 0.2, b, 0.4, 880); break
      case 'reveal': this.tone(880, 'triangle', 0.25, 0.1, b); this.tone(1320, 'sine', 0.35, 0.06, b, 0.05); break
      case 'legendary': [440, 554, 659, 880, 1108, 1318].forEach((f, i) => this.tone(f, 'sine', 1.8, 0.09, b, i * 0.07, undefined, 0.02)); this.burst(1.6, 0.12, 'highpass', 6000, b); break
      case 'event': this.tone(147, 'sawtooth', 1.4, 0.08, b, 0, undefined, 0.3); this.tone(220, 'sawtooth', 1.2, 0.06, b, 0.25, undefined, 0.3); break
      case 'eat': this.burst(0.08, 0.2, 'bandpass', 700, b); this.burst(0.08, 0.2, 'bandpass', 600, b, 0.15); break
      case 'drink': [0, 0.12, 0.24].forEach(w => this.tone(600 + Math.random() * 300, 'sine', 0.08, 0.1, b, w, 1200)); break
      case 'rest': this.tone(330, 'sine', 0.8, 0.08, b, 0, 220, 0.2); break
      case 'error': this.tone(180, 'square', 0.12, 0.06, b); this.tone(150, 'square', 0.15, 0.06, b, 0.1); break
      case 'amber': this.tone(1568, 'sine', 0.3, 0.08, b); this.tone(2093, 'sine', 0.4, 0.06, b, 0.06); break
      case 'death': this.roar(70, 1.4, 0.25); break
    }
  }

  // ------------------------------------------------------------ generative music
  setMusic(on: boolean) { this.musicOn = on; if (!this.ctx) return; if (on) this.startMusic(); else this.stopMusic() }
  private startMusic() {
    if (this.musicTimer || !this.ctx) return
    const scale = [0, 3, 5, 7, 10, 12, 15]
    let step = 0
    const tick = () => {
      if (!this.ctx) return
      const root = 110
      const b = this.buses.music
      if (step % 16 === 0) {
        // slow pad
        for (const iv of [0, 7, 15]) {
          const f = root * 2 ** (iv / 12)
          this.tone(f / 2, 'sawtooth', 7, 0.018, b, 0, undefined, 2.5)
          this.tone(f / 2 * 1.006, 'sawtooth', 7, 0.014, b, 0, undefined, 2.5)
        }
      }
      if (Math.random() < 0.45 + this.tension * 0.3) {
        const n = scale[Math.floor(Math.random() * scale.length)]!
        this.tone(root * 2 * 2 ** (n / 12), 'triangle', 1.4, 0.05, b, 0, undefined, 0.01)
      }
      if (step % 4 === 0 && (this.tension > 0.3 || step % 8 === 0)) {
        this.tone(55, 'sine', 0.4, 0.18 + this.tension * 0.15, b, 0, 38)
      }
      if (this.tension > 0.5 && step % 2 === 1) this.burst(0.06, 0.05, 'bandpass', 1800, b)
      step++
      this.musicTimer = setTimeout(tick, 430 - this.tension * 120)
    }
    tick()
  }
  private stopMusic() { if (this.musicTimer) clearTimeout(this.musicTimer); this.musicTimer = null }

  // ------------------------------------------------------------ jungle ambience
  setAmbience(on: boolean) { this.ambienceOn = on; if (!this.ctx) return; if (on) this.startAmbience(); else this.stopAmbience() }
  private startAmbience() {
    if (this.ambienceNodes.length || !this.ctx) return
    const c = this.ctx, b = this.buses.ambience
    const wind = c.createBufferSource(); wind.buffer = this.noise; wind.loop = true
    const wf = c.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 380
    const wg = c.createGain(); wg.gain.value = 0.16
    const lfo = c.createOscillator(); lfo.frequency.value = 0.07; const lg = c.createGain(); lg.gain.value = 140
    lfo.connect(lg).connect(wf.frequency)
    wind.connect(wf).connect(wg).connect(b); wind.start(); lfo.start()
    const ins = c.createBufferSource(); ins.buffer = this.noise; ins.loop = true
    const inf = c.createBiquadFilter(); inf.type = 'bandpass'; inf.frequency.value = 5200; inf.Q.value = 8
    const ing = c.createGain(); ing.gain.value = 0.025
    const am = c.createOscillator(); am.frequency.value = 13; const amg = c.createGain(); amg.gain.value = 0.02
    am.connect(amg).connect(ing.gain)
    ins.connect(inf).connect(ing).connect(b); ins.start(); am.start()
    const rain = c.createBufferSource(); rain.buffer = this.noise; rain.loop = true
    const rf = c.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 1200
    this.rainGain = c.createGain(); this.rainGain.gain.value = 0
    rain.connect(rf).connect(this.rainGain).connect(b); rain.start()
    this.ambienceNodes = [wind, lfo, ins, am, rain]
    const bird = () => {
      if (!this.ctx || !this.ambienceNodes.length) return
      const f = 1800 + Math.random() * 2200
      const n = 2 + Math.floor(Math.random() * 4)
      for (let i = 0; i < n; i++) this.tone(f, 'sine', 0.09, 0.03, b, i * 0.13, f * (Math.random() < 0.5 ? 1.4 : 0.7))
      if (Math.random() < 0.15) this.tone(260, 'sine', 0.5, 0.03, b, 0, 180, 0.1) // distant call
      this.birdTimer = setTimeout(bird, 2500 + Math.random() * 6000)
    }
    bird()
  }
  private stopAmbience() {
    for (const n of this.ambienceNodes) { try { (n as AudioScheduledSourceNode).stop() } catch { /* already stopped */ } }
    this.ambienceNodes = []
    if (this.birdTimer) clearTimeout(this.birdTimer)
  }
  setRain(on: boolean) { if (this.ctx && this.rainGain) this.rainGain.gain.setTargetAtTime(on ? 0.22 : 0, this.ctx.currentTime, 1.2) }
}

export const audio = new AudioEngine()
export type { Sfx }
