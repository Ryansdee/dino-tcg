import { defineStore } from 'pinia'
import { KEYS, load, save } from '~/services/persistence'
import { Rng } from '~/game/core/rng'
import { STARTER_DECK, validateDeck } from '~/game/data/decks'
import { CARDS, CARD_BY_ID, legacyIdToCardId } from '~/game/data/species'
import { RARITY } from '~/game/data/rarities'
import {
  ACHIEVEMENTS, AI_RATING, ECONOMY, dailyMissions, eloDelta, levelFromXp, matchRewards,
  missionProgressFromMatch, openBooster, recyclable, todayKey, type MatchSummary,
} from '~/game/meta/progression'

export interface Deck { id: string; name: string; cards: string[]; locked?: boolean }
export interface HistoryEntry { date: string; mode: string; difficulty?: string; result: 'win' | 'loss' | 'draw'; reason: string | null; rounds: number; amber: number; xp: number; rating?: number }

export interface ProfileState {
  version: 2
  name: string
  createdAt: string
  xp: number
  amber: number
  collection: Record<string, number>
  decks: Deck[]
  activeDeckId: string
  stats: { played: number; wins: number; losses: number; draws: number; kills: number; captures: number; boostersOpened: number; byMode: Record<string, { played: number; wins: number }> }
  history: HistoryEntry[]
  missions: { date: string; progress: Record<string, number>; claimed: string[] }
  achievements: string[]
  rating: number
  lastFreeBooster: string | null
  tutorialDone: boolean
  migratedLegacy: boolean
}

function fresh(): ProfileState {
  const collection: Record<string, number> = {}
  for (const id of STARTER_DECK) collection[id] = (collection[id] ?? 0) + 1
  return {
    version: 2, name: 'Survivant', createdAt: new Date().toISOString(), xp: 0, amber: ECONOMY.startingAmber,
    collection,
    decks: [{ id: 'starter', name: 'Meute originelle', cards: [...STARTER_DECK], locked: true }],
    activeDeckId: 'starter',
    stats: { played: 0, wins: 0, losses: 0, draws: 0, kills: 0, captures: 0, boostersOpened: 0, byMode: {} },
    history: [], missions: { date: todayKey(), progress: {}, claimed: [] }, achievements: [],
    rating: 1100, lastFreeBooster: null, tutorialDone: false, migratedLegacy: false,
  }
}

/** Loads v2, or builds it, and merges the v1 demo collection (left untouched in storage). */
function loadProfile(): ProfileState {
  const base = { ...fresh(), ...(load<Partial<ProfileState>>(KEYS.profile) ?? {}) } as ProfileState
  base.stats = { ...fresh().stats, ...base.stats }
  if (!base.migratedLegacy) {
    const legacy = load<Record<string, number>>(KEYS.legacyCollection)
    if (legacy) {
      for (const [oldId, n] of Object.entries(legacy)) {
        const id = legacyIdToCardId(oldId)
        if (id && n > 0) base.collection[id] = (base.collection[id] ?? 0) + n
      }
    }
    base.migratedLegacy = true
  }
  if (!base.decks.some(d => d.id === 'starter')) base.decks.unshift(fresh().decks[0]!)
  if (!base.decks.some(d => d.id === base.activeDeckId)) base.activeDeckId = 'starter'
  return base
}

export interface PackResult { cards: string[]; newCards: string[]; free: boolean }

export const useProfile = defineStore('profile', {
  state: (): ProfileState => loadProfile(),
  getters: {
    levelInfo: s => levelFromXp(s.xp),
    activeDeck: (s): Deck => s.decks.find(d => d.id === s.activeDeckId) ?? s.decks[0]!,
    uniqueOwned: s => CARDS.filter(c => (s.collection[c.id] ?? 0) > 0).length,
    totalOwned: s => Object.values(s.collection).reduce((a, b) => a + b, 0),
    winRate: s => (s.stats.played ? Math.round((s.stats.wins / s.stats.played) * 100) : 0),
    freeBoosterAvailable: s => s.lastFreeBooster !== todayKey(),
    todaysMissions: () => dailyMissions(todayKey()),
    recyclableCards: s => recyclable(s.collection),
  },
  actions: {
    persist() { save(KEYS.profile, this.$state) },
    rolloverMissions() {
      const today = todayKey()
      if (this.missions.date !== today) this.missions = { date: today, progress: {}, claimed: [] }
    },
    bumpMission(kind: string, amount: number) {
      this.rolloverMissions()
      for (const m of this.todaysMissions) if (m.kind === kind && amount > 0) this.missions.progress[m.id] = Math.min(m.goal, (this.missions.progress[m.id] ?? 0) + amount)
    },
    claimMission(id: string) {
      this.rolloverMissions()
      const m = this.todaysMissions.find(x => x.id === id)
      if (!m || this.missions.claimed.includes(id) || (this.missions.progress[id] ?? 0) < m.goal) return false
      this.missions.claimed.push(id)
      this.amber += m.amber
      this.xp += m.xp
      this.checkAchievements()
      this.persist()
      return true
    },
    unlock(id: string): boolean {
      if (this.achievements.includes(id)) return false
      const a = ACHIEVEMENTS.find(x => x.id === id)
      if (!a) return false
      this.achievements.push(id)
      this.amber += a.amber
      return true
    },
    checkAchievements(): string[] {
      const unlocked: string[] = []
      const tryU = (id: string, cond: boolean) => { if (cond && this.unlock(id)) unlocked.push(id) }
      tryU('first-win', this.stats.wins > 0)
      tryU('boosters-10', this.stats.boostersOpened >= 10)
      tryU('legend-pull', CARDS.some(c => c.rarity === 'legendary' && (this.collection[c.id] ?? 0) > 0))
      tryU('full-set', this.uniqueOwned === CARDS.length)
      tryU('kills-50', this.stats.kills >= 50)
      tryU('level-5', this.levelInfo.level >= 5)
      tryU('tutorial', this.tutorialDone)
      return unlocked
    },
    addCards(ids: string[]) { for (const id of ids) this.collection[id] = (this.collection[id] ?? 0) + 1 },
    /** Opens a booster with the official odds (65 / 22 / 8 / 3.5 / 1.5 %). */
    buyBooster(): PackResult | null {
      const free = this.freeBoosterAvailable
      if (!free && this.amber < ECONOMY.boosterPrice) return null
      if (free) this.lastFreeBooster = todayKey()
      else this.amber -= ECONOMY.boosterPrice
      const rng = Rng.from(`${Date.now()}-${Math.random()}`)
      const cards = openBooster(rng)
      const newCards = cards.filter(id => !(this.collection[id] ?? 0))
      this.addCards(cards)
      this.stats.boostersOpened++
      this.bumpMission('booster', 1)
      this.checkAchievements()
      this.persist()
      return { cards, newCards: [...new Set(newCards)], free }
    },
    recycleDuplicates(): number {
      let gained = 0
      for (const r of recyclable(this.collection)) { this.collection[r.cardId] = (this.collection[r.cardId] ?? 0) - r.extra; gained += r.value }
      this.amber += gained
      this.persist()
      return gained
    },
    recycleOne(cardId: string): number {
      const n = this.collection[cardId] ?? 0
      const inDecks = Math.max(0, ...this.decks.map(d => d.cards.filter(x => x === cardId).length))
      if (n <= Math.max(1, inDecks)) return 0
      this.collection[cardId] = n - 1
      const v = RARITY[CARD_BY_ID[cardId]!.rarity].recycleValue
      this.amber += v
      this.persist()
      return v
    },
    saveDeck(deck: Deck) {
      const i = this.decks.findIndex(d => d.id === deck.id)
      if (i >= 0) this.decks[i] = deck
      else this.decks.push(deck)
      this.persist()
    },
    deleteDeck(id: string) {
      if (id === 'starter') return
      this.decks = this.decks.filter(d => d.id !== id)
      if (this.activeDeckId === id) this.activeDeckId = 'starter'
      this.persist()
    },
    setActiveDeck(id: string) { if (this.decks.some(d => d.id === id)) { this.activeDeckId = id; this.persist() } },
    playableDeck(): string[] {
      const d = this.activeDeck
      return validateDeck(d.cards, this.collection).ok ? d.cards : [...STARTER_DECK]
    },
    /** Applies the outcome of a finished match; returns everything earned for the results screen. */
    recordMatch(m: MatchSummary, deckCards: string[]) {
      const rewards = matchRewards(m)
      const before = this.levelInfo.level
      this.amber += rewards.amber
      this.xp += rewards.xp
      const counted = m.mode !== 'tutorial'
      if (counted) {
        this.stats.played++
        if (m.result === 'win') this.stats.wins++
        else if (m.result === 'loss') this.stats.losses++
        else this.stats.draws++
        const bm = (this.stats.byMode[m.mode] ??= { played: 0, wins: 0 })
        bm.played++
        if (m.result === 'win') bm.wins++
      }
      this.stats.kills += m.kills
      this.stats.captures += m.captures
      let ratingDelta = 0
      if (m.mode === 'ai' && m.difficulty) {
        ratingDelta = eloDelta(this.rating, AI_RATING[m.difficulty], m.result === 'win' ? 1 : m.result === 'draw' ? 0.5 : 0)
        this.rating += ratingDelta
      }
      this.rolloverMissions()
      for (const mission of this.todaysMissions) this.bumpMission(mission.kind, missionProgressFromMatch(mission.kind, m))
      const unlocked: string[] = []
      const tryU = (id: string, cond: boolean) => { if (cond && this.unlock(id)) unlocked.push(id) }
      if (m.result === 'win') {
        tryU('win-nest', m.reason === 'nest')
        tryU('win-domination', m.reason === 'domination')
        tryU('win-extinction', m.reason === 'extinction')
        tryU('beat-hard', m.mode === 'ai' && m.difficulty === 'hard')
        tryU('common-hero', m.mode === 'ai' && m.difficulty === 'hard' && deckCards.every(id => !['epic', 'legendary'].includes(CARD_BY_ID[id]?.rarity ?? '')))
      }
      if (m.mode === 'tutorial' && !this.tutorialDone) { this.tutorialDone = true; this.amber += ECONOMY.tutorialReward; rewards.amber += ECONOMY.tutorialReward }
      unlocked.push(...this.checkAchievements())
      this.history.unshift({ date: new Date().toISOString(), mode: m.mode, difficulty: m.difficulty, result: m.result, reason: m.reason, rounds: m.rounds, amber: rewards.amber, xp: rewards.xp, rating: ratingDelta || undefined })
      this.history = this.history.slice(0, 40)
      this.persist()
      return { ...rewards, ratingDelta, levelUp: this.levelInfo.level > before ? this.levelInfo.level : null, achievements: unlocked }
    },
    resetAll() {
      this.$state = { ...fresh(), migratedLegacy: true, name: this.name }
      this.persist()
    },
    importSave(data: unknown): boolean {
      if (!data || typeof data !== 'object') return false
      const d = data as Partial<ProfileState>
      if (d.version === 2 && d.collection && d.decks) { this.$state = { ...fresh(), ...d } as ProfileState; this.persist(); return true }
      // legacy JSON export of the v1 demo: { "036": 2, ... }
      let any = false
      for (const [oldId, n] of Object.entries(d as Record<string, unknown>)) {
        const id = legacyIdToCardId(oldId)
        if (id && typeof n === 'number') { this.collection[id] = (this.collection[id] ?? 0) + n; any = true }
      }
      if (any) this.persist()
      return any
    },
  },
})
