import { defineStore } from 'pinia'
import { markRaw } from 'vue'
import { type Axial, hexKey, hexEq } from '~/game/core/hex'
import { randomSeed } from '~/game/core/rng'
import { applyAction, createGame, planPath } from '~/game/engine/engine'
import { redact, visibleCells } from '~/game/rules/fog'
import { abilityOptions, attackOptions, previewAction, type PreviewLine } from '~/game/engine/legal'
import { decideAction } from '~/game/ai/ai'
import { AI_DECKS } from '~/game/data/decks'
import { getCard } from '~/game/data/species'
import { EVENTS } from '~/game/data/events'
import { RULES } from '~/game/rules/constants'
import { opponent, unitsOf } from '~/game/rules/queries'
import type { Action, Difficulty, GameMode, GameState, PlayerId } from '~/game/engine/types'
import type { MatchSummary } from '~/game/meta/progression'
import { KEYS, load, remove, save } from '~/services/persistence'
import { audio } from '~/services/audio'
import { animate, fx, prepare, resetFx, showBanner } from '~/render/animator'
import { TUTORIAL_STEPS } from '~/render/tutorial'
import { useProfile } from './profile'
import { useSettings } from './settings'

export interface MatchSetup { mode: GameMode; difficulty: Difficulty; seed?: string; fog?: boolean; deck?: string[]; opponentDeck?: string[] }

interface SavedMatch { state: GameState; setup: MatchSetup; deckCards: string[]; recorded: boolean; tutorialStep: number; rewards: MatchRewards | null }
export interface MatchRewards { amber: number; xp: number; ratingDelta: number; levelUp: number | null; achievements: string[] }

export interface Pending { action: Action; hex: Axial | null; title: string; lines: PreviewLine[]; notes: string[]; danger: boolean }

const AI_NAMES: Record<Difficulty, string> = { easy: 'Nichée du Rivage', normal: 'Clan du Basalte', hard: 'Meute des Fougères' }

export const useMatch = defineStore('match', {
  state: () => ({
    game: null as GameState | null,
    setup: null as MatchSetup | null,
    deckCards: [] as string[],
    recorded: false,
    rewards: null as MatchRewards | null,
    perspective: 0 as PlayerId,
    selectedUnitId: null as string | null,
    selectedCardUid: null as string | null,
    inspectCardId: null as string | null,
    abilityMode: false,
    hoverHex: null as Axial | null,
    pending: null as Pending | null,
    busy: false,
    aiThinking: false,
    handoff: false,
    tutorialStep: -1,
    error: null as string | null,
    paused: false,
    /** scène du niveau de développement (/dev) : jamais sauvegardée, jamais comptée dans le profil */
    devScene: null as string | null,
  }),
  getters: {
    view(s): GameState | null { return s.game ? redact(s.game, s.perspective) : null },
    visible(s): Set<string> { return s.game ? visibleCells(s.game, s.perspective) : new Set() },
    me(s) { return s.game?.players[s.perspective] ?? null },
    foe(s) { return s.game?.players[opponent(s.perspective)] ?? null },
    isMyTurn(s): boolean {
      const st = s.game
      return !!st && st.phase === 'playing' && st.current === s.perspective && st.players[st.current].controller === 'human' && !s.handoff
    },
    tutorial(s) { return s.tutorialStep >= 0 && s.tutorialStep < TUTORIAL_STEPS.length ? TUTORIAL_STEPS[s.tutorialStep] : null },
    hasSave: () => !!load<SavedMatch>(KEYS.match),
  },
  actions: {
    start(setup: MatchSetup) {
      const profile = useProfile()
      const settings = useSettings()
      const deck = setup.deck ?? profile.playableDeck()
      const seed = setup.seed || (setup.mode === 'tutorial' ? 'TUTO01' : randomSeed())
      const difficulty: Difficulty = setup.mode === 'tutorial' ? 'easy' : setup.difficulty
      const vsHuman = setup.mode === 'local'
      const state = createGame({
        seed, mode: setup.mode, fog: setup.fog ?? true,
        players: [
          { name: settings.playerName || 'Survivant', controller: 'human', deck },
          vsHuman
            ? { name: 'Joueur 2', controller: 'human', deck: setup.opponentDeck ?? deck }
            : { name: AI_NAMES[difficulty], controller: 'ai', difficulty, deck: setup.opponentDeck ?? AI_DECKS[difficulty] },
        ],
      })
      resetFx()
      this.$patch({ devScene: null, setup: { ...setup, seed, difficulty }, deckCards: deck, recorded: false, rewards: null, perspective: 0, selectedUnitId: null, selectedCardUid: null, pending: null, abilityMode: false, handoff: false, busy: false, aiThinking: false, paused: false, error: null, tutorialStep: setup.mode === 'tutorial' ? 0 : -1 })
      this.game = markRaw(state)
      this.persist()
      void this.afterTurnChange(true)
    },
    resume(): boolean {
      const saved = load<SavedMatch>(KEYS.match)
      if (!saved?.state) return false
      resetFx()
      this.$patch({ devScene: null, setup: saved.setup, deckCards: saved.deckCards, recorded: saved.recorded, rewards: saved.rewards ?? null, tutorialStep: saved.tutorialStep ?? -1, selectedUnitId: null, selectedCardUid: null, pending: null, busy: false, aiThinking: false, paused: false, handoff: false })
      this.game = markRaw(saved.state)
      const st = saved.state
      this.perspective = st.config.mode === 'local' ? st.current : 0
      if (st.phase === 'playing' && st.players[st.current].controller === 'ai') void this.runAi()
      return true
    },
    /** Niveau de développement : charge un état préparé dans la vraie interface de partie. */
    loadScenario(state: GameState, sceneId: string, difficulty: Difficulty = 'normal') {
      resetFx()
      this.$patch({ devScene: sceneId, setup: { mode: 'training', difficulty, seed: state.config.seed }, deckCards: [], recorded: true, rewards: null, perspective: 0, selectedUnitId: null, selectedCardUid: null, pending: null, abilityMode: false, handoff: false, busy: false, aiThinking: false, paused: false, error: null, tutorialStep: -1 })
      this.game = markRaw(state)
    },
    persist() {
      if (!this.game || !this.setup || this.devScene) return
      save(KEYS.match, { state: this.game, setup: this.setup, deckCards: this.deckCards, recorded: this.recorded, tutorialStep: this.tutorialStep, rewards: this.rewards } satisfies SavedMatch)
    },
    leave() {
      if (this.devScene) { this.game = null; this.devScene = null; resetFx(); return }
      if (this.game?.phase === 'ended') remove(KEYS.match)
      else this.persist()
      this.game = null
      resetFx()
    },
    abandonSave() { if (!this.devScene) remove(KEYS.match); this.game = null; resetFx() },

    clearSelection() { this.selectedUnitId = null; this.selectedCardUid = null; this.pending = null; this.abilityMode = false },
    selectUnit(id: string | null) {
      this.pending = null; this.abilityMode = false; this.selectedCardUid = null
      this.selectedUnitId = id
      if (id) audio.play('click')
    },
    selectCard(uid: string | null) {
      this.pending = null; this.abilityMode = false; this.selectedUnitId = null
      this.selectedCardUid = this.selectedCardUid === uid ? null : uid
      if (uid) audio.play('card')
    },

    /** Build a preview for a candidate action (simulated on the player's fogged view). */
    makePending(action: Action, hex: Axial | null, title: string, notes: string[] = []): Pending | null {
      if (!this.view) return null
      const res = previewAction(this.view, this.perspective, action)
      if (!res.ok) { this.flashError(res.error ?? 'Action impossible'); return null }
      const danger = res.lines.some(l => l.tone === 'bad' && /éliminé|Nid allié/.test(l.text))
      return { action, hex, title, lines: res.lines, notes, danger }
    },
    flashError(msg: string) {
      this.error = msg
      audio.play('error')
      setTimeout(() => { if (this.error === msg) this.error = null }, 2200)
    },

    /** Central click handler for the board. Two-step: preview, then confirm. */
    onHexClick(h: Axial) {
      if (!this.isMyTurn || this.busy || !this.view) return
      const view = this.view
      const k = hexKey(h)
      // confirming a pending action by clicking the same hex again
      if (this.pending?.hex && hexEq(this.pending.hex, h)) { void this.confirm(); return }
      const unitHere = Object.values(view.units).find(u => u.pos.q === h.q && u.pos.r === h.r)
      // deploying a selected card
      if (this.selectedCardUid) {
        const card = this.me!.hand.find(c => c.uid === this.selectedCardUid)
        if (card) { this.requestDeploy(card.uid, h); return }
      }
      const sel = this.selectedUnitId ? view.units[this.selectedUnitId] : null
      if (sel && sel.owner === this.perspective) {
        if (this.abilityMode) {
          const target = unitHere && unitHere.owner !== this.perspective ? unitHere : null
          if (!target) { this.abilityMode = false; this.pending = null; return }
          const def = getCard(sel.cardId).species.active
          const opt = abilityOptions(view, sel).find(o => o.target.kind === 'unit' && o.target.unitId === target.id)
          this.pending = this.makePending({ type: 'ability', unitId: sel.id, target: { kind: 'unit', unitId: target.id } }, h, `${def.name} sur ${getCard(target.cardId).species.name}`, opt?.strike.notes ?? [])
          return
        }
        if (unitHere && unitHere.owner !== this.perspective) {
          const opt = attackOptions(view, sel).find(o => o.target.kind === 'unit' && o.target.unitId === unitHere.id)
          this.pending = this.makePending({ type: 'attack', unitId: sel.id, target: { kind: 'unit', unitId: unitHere.id } }, h, `Attaquer ${getCard(unitHere.cardId).species.name}`, opt?.strike.notes ?? [])
          return
        }
        const foeNest = this.foe!.nest
        if (hexEq(foeNest, h)) {
          const opt = attackOptions(view, sel).find(o => o.target.kind === 'nest')
          this.pending = this.makePending({ type: 'attack', unitId: sel.id, target: { kind: 'nest', player: opponent(this.perspective) } }, h, 'Attaquer le nid adverse', opt?.strike.notes ?? [])
          return
        }
        if (!unitHere && view.cells[k]) {
          const plan = planPath(view, sel, h)
          if (!plan) { this.selectUnit(null); return }
          const action: Action = { type: 'move', unitId: sel.id, to: h, path: plan.path }
          const settings = useSettings()
          if (!settings.confirmMoves) { void this.dispatch(action); return }
          this.pending = this.makePending(action, h, `Déplacement (${plan.cost} mouvement${plan.cost > 1 ? 's' : ''})`)
          return
        }
      }
      if (unitHere) { this.selectUnit(unitHere.id); return }
      this.clearSelection()
    },
    requestDeploy(uid: string, h: Axial) {
      const card = this.me?.hand.find(c => c.uid === uid)
      if (!card) return
      const def = getCard(card.cardId)
      this.pending = this.makePending({ type: 'deploy', cardUid: uid, to: h }, h, `Déployer ${def.species.name}`, [`Coût ${def.cost} énergie`])
      if (this.pending && !useSettings().confirmMoves) void this.confirm()
    },
    requestSimple(type: 'eat' | 'drink' | 'rest' | 'capture') {
      if (!this.selectedUnitId) return
      const labels = { eat: 'Se nourrir', drink: 'Boire', rest: 'Se reposer', capture: 'Capturer la zone' }
      this.pending = this.makePending({ type, unitId: this.selectedUnitId } as Action, null, labels[type])
    },
    toggleAbility() {
      this.pending = null
      this.abilityMode = !this.abilityMode
      audio.play('click')
    },
    cancel() { this.pending = null; this.abilityMode = false },
    async confirm() {
      if (!this.pending) return
      const a = this.pending.action
      this.pending = null
      await this.dispatch(a)
    },
    async endTurn() {
      if (!this.isMyTurn || this.busy) return
      this.clearSelection()
      audio.play('endTurn')
      await this.dispatch({ type: 'endTurn' })
    },
    async surrender() {
      if (!this.game || this.game.phase !== 'playing') return
      const st = structuredClone(this.game)
      const res = applyAction(st, this.perspective, { type: 'surrender' })
      if (res.ok) { this.game = markRaw(st); await this.finish() }
    },

    /** Apply an action for the current player, animate, then hand over. */
    async dispatch(action: Action) {
      if (!this.game || this.busy) return
      const actor = this.game.current
      const next = structuredClone(this.game)
      const res = applyAction(next, actor, action)
      if (!res.ok) { this.flashError(res.error ?? 'Action impossible'); return }
      this.busy = true
      prepare(res.effects, this.game)
      this.game = markRaw(next)
      if (action.type === 'deploy') { this.selectedCardUid = null; const d = res.effects.find(e => e.kind === 'deploy'); if (d && d.kind === 'deploy' && actor === this.perspective) this.selectedUnitId = d.unitId }
      if (this.selectedUnitId && !next.units[this.selectedUnitId]) this.selectedUnitId = null
      this.abilityMode = false
      const vis = this.visible
      await animate(res.effects, { visibleHex: h => vis.has(hexKey(h)), viewer: this.perspective })
      this.busy = false
      this.advanceTutorial(action)
      this.persist()
      audio.setTension(Math.min(1, (next.round / RULES.maxRounds) * 0.6 + (Math.max(...next.players.map(p => p.domination)) / RULES.dominationToWin) * 0.5))
      if (next.phase === 'ended') { await this.finish(); return }
      if (action.type === 'endTurn') await this.afterTurnChange(false)
    },

    async afterTurnChange(initial: boolean) {
      const st = this.game
      if (!st) return
      const cur = st.current
      if (st.event.active && st.round === st.event.activeUntil - EVENTS[st.event.active].duration + 1 && cur === st.first) {
        audio.play('event')
        audio.setRain(st.event.active === 'rain' || st.event.active === 'storm')
        await showBanner(EVENTS[st.event.active].name, EVENTS[st.event.active].short, 'event', 1.6)
      } else if (!st.event.active) audio.setRain(false)
      if (st.players[cur].controller === 'ai') {
        await showBanner(`Tour ${st.round}`, `${st.players[cur].name} joue`, 'enemy', 0.8)
        await this.runAi()
        return
      }
      if (st.config.mode === 'local' && !initial) {
        this.perspective = cur
        this.handoff = true
        return
      }
      this.perspective = st.config.mode === 'local' ? cur : this.perspective
      audio.play('yourTurn')
      await showBanner(`Manche ${st.round}`, 'À vous de jouer', 'turn', 0.9)
    },
    async acceptHandoff() {
      this.handoff = false
      audio.play('yourTurn')
      await showBanner(`Manche ${this.game?.round}`, `${this.me?.name} joue`, 'turn', 0.8)
    },

    async runAi() {
      const st0 = this.game
      if (!st0) return
      const me = st0.current
      const diff = st0.players[me].difficulty ?? 'normal'
      this.aiThinking = true
      let guard = 0
      while (this.game && this.game.phase === 'playing' && this.game.current === me && guard++ < 45) {
        if (this.paused) { await new Promise(r => setTimeout(r, 300)); guard--; continue }
        await new Promise(r => setTimeout(r, 30))
        const decision = decideAction(this.game, me, diff, guard)
        const ending = decision.action.type === 'endTurn'
        await this.dispatch(decision.action)
        if (ending) break
        await new Promise(r => setTimeout(r, 140 / useSettings().animationSpeed))
      }
      this.aiThinking = false
      if (this.game && this.game.phase === 'playing' && this.game.current === me) await this.dispatch({ type: 'endTurn' })
    },

    advanceTutorial(a: Action) {
      const step = this.tutorial
      if (step?.until && step.until(a)) this.tutorialStep++
    },
    nextTutorial() { this.tutorialStep++ },
    skipTutorial() { this.tutorialStep = TUTORIAL_STEPS.length },

    async finish() {
      const st = this.game
      if (st && this.devScene) { audio.play(st.winner === this.perspective ? 'victory' : 'defeat'); return }
      if (!st || this.recorded || !this.setup) return
      const p = this.perspective
      const mode = st.config.mode
      const humanSeat: PlayerId = mode === 'local' ? 0 : p
      const result = st.winner === 'draw' ? 'draw' : st.winner === humanSeat ? 'win' : 'loss'
      const pl = st.players[humanSeat]
      const summary: MatchSummary = {
        mode, difficulty: this.setup.difficulty, result, reason: st.winReason, rounds: st.round,
        kills: pl.kills, captures: pl.captures, deployed: pl.deployed, damage: pl.damageDealt,
        legendaryDeployed: this.deckCards.some(id => getCard(id).rarity === 'legendary'),
      }
      this.rewards = useProfile().recordMatch(summary, this.deckCards)
      this.recorded = true
      this.persist()
      audio.play(result === 'win' ? 'victory' : 'defeat')
      audio.setTension(0)
    },
  },
})

export function unitCountsFor(st: GameState, p: PlayerId) { return unitsOf(st, p).length }
