/** Meta-game: levels, rewards, boosters, missions, achievements, rating. Framework-free. */
import { Rng } from '../core/rng'
import { RARITIES, RARITY, type RarityId } from '../data/rarities'
import { CARDS, CARD_BY_ID } from '../data/species'
import { RULES } from '../rules/constants'
import type { Difficulty, GameMode } from '../engine/types'

export const ECONOMY = {
  startingAmber: 200,
  boosterPrice: 100,
  boosterSize: 5,
  tutorialReward: 150,
} as const

// ------------------------------------------------------------------ levels
export const xpToNext = (level: number) => 120 + (level - 1) * 60
export function levelFromXp(xp: number): { level: number; into: number; needed: number } {
  let level = 1, rest = xp
  while (rest >= xpToNext(level)) { rest -= xpToNext(level); level++ }
  return { level, into: rest, needed: xpToNext(level) }
}

// ------------------------------------------------------------------ rewards
export interface MatchSummary {
  mode: GameMode
  difficulty?: Difficulty
  result: 'win' | 'loss' | 'draw'
  reason: string | null
  rounds: number
  kills: number
  captures: number
  deployed: number
  damage: number
  legendaryDeployed: boolean
}

export function matchRewards(m: MatchSummary): { amber: number; xp: number } {
  if (m.mode === 'tutorial') return { amber: 0, xp: 40 }
  if (m.mode === 'training') return { amber: 0, xp: 25 }
  if (m.mode === 'local') return { amber: 15, xp: 40 }
  const diffBonus = { easy: 0, normal: 25, hard: 60 }[m.difficulty ?? 'normal']
  const base = m.result === 'win' ? { amber: 60 + diffBonus, xp: 110 + diffBonus } : m.result === 'draw' ? { amber: 35, xp: 70 } : { amber: 20, xp: 45 }
  return { amber: base.amber + Math.min(20, m.kills * 2), xp: base.xp + m.captures * 5 }
}

// ------------------------------------------------------------------ boosters
export function rollRarity(rng: Rng): RarityId {
  let x = rng.next() * 100
  for (const r of RARITIES) { if (x < r.chance) return r.id; x -= r.chance }
  return 'common'
}

export function openBooster(rng: Rng): string[] {
  return Array.from({ length: ECONOMY.boosterSize }, () => {
    const rarity = rollRarity(rng)
    const pool = CARDS.filter(c => c.rarity === rarity)
    return rng.pick(pool).id
  })
}

/** Copies above the deck limit can be recycled into Ambre. */
export function recyclable(collection: Record<string, number>): { cardId: string; extra: number; value: number }[] {
  return Object.entries(collection)
    .filter(([id, n]) => CARD_BY_ID[id] && n > RULES.maxCopies)
    .map(([id, n]) => ({ cardId: id, extra: n - RULES.maxCopies, value: (n - RULES.maxCopies) * RARITY[CARD_BY_ID[id]!.rarity].recycleValue }))
}

// ------------------------------------------------------------------ daily missions
export type MissionKind = 'play' | 'win' | 'kills' | 'captures' | 'deploy' | 'booster' | 'winHard' | 'survive'
export interface MissionDef { id: string; kind: MissionKind; label: string; goal: number; amber: number; xp: number }

const MISSION_POOL: MissionDef[] = [
  { id: 'play2', kind: 'play', label: 'Jouer 2 parties', goal: 2, amber: 40, xp: 60 },
  { id: 'win1', kind: 'win', label: 'Remporter 1 partie contre l\'IA', goal: 1, amber: 60, xp: 80 },
  { id: 'kills5', kind: 'kills', label: 'Éliminer 5 dinosaures', goal: 5, amber: 50, xp: 60 },
  { id: 'cap3', kind: 'captures', label: 'Capturer 3 zones stratégiques', goal: 3, amber: 45, xp: 60 },
  { id: 'dep6', kind: 'deploy', label: 'Déployer 6 dinosaures', goal: 6, amber: 35, xp: 50 },
  { id: 'boost1', kind: 'booster', label: 'Ouvrir 1 booster', goal: 1, amber: 30, xp: 40 },
  { id: 'hard1', kind: 'winHard', label: 'Vaincre l\'IA difficile', goal: 1, amber: 120, xp: 150 },
  { id: 'surv12', kind: 'survive', label: 'Atteindre la manche 12 dans une partie', goal: 1, amber: 40, xp: 50 },
]

export const todayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function dailyMissions(dateKey: string): MissionDef[] {
  const rng = Rng.from(`missions-${dateKey}`)
  return rng.shuffle([...MISSION_POOL]).slice(0, 3)
}

export function missionProgressFromMatch(kind: MissionKind, m: MatchSummary): number {
  const vsAi = m.mode === 'ai'
  switch (kind) {
    case 'play': return m.mode === 'tutorial' ? 0 : 1
    case 'win': return vsAi && m.result === 'win' ? 1 : 0
    case 'winHard': return vsAi && m.result === 'win' && m.difficulty === 'hard' ? 1 : 0
    case 'kills': return m.kills
    case 'captures': return m.captures
    case 'deploy': return m.deployed
    case 'survive': return m.rounds >= 12 ? 1 : 0
    default: return 0
  }
}

// ------------------------------------------------------------------ achievements
export interface AchievementDef { id: string; name: string; description: string; amber: number }
export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-win', name: 'Premier sang', description: 'Remporter une première partie.', amber: 50 },
  { id: 'win-nest', name: 'Pilleur de nid', description: 'Gagner en détruisant le nid adverse.', amber: 60 },
  { id: 'win-domination', name: 'Seigneur de l\'île', description: 'Gagner par domination.', amber: 60 },
  { id: 'win-extinction', name: 'Extinction', description: 'Gagner en éliminant toute la meute adverse.', amber: 80 },
  { id: 'beat-hard', name: 'Prédateur alpha', description: 'Vaincre l\'IA en difficulté Difficile.', amber: 150 },
  { id: 'common-hero', name: 'La force du nombre', description: 'Vaincre l\'IA difficile avec un deck sans carte épique ni légendaire.', amber: 200 },
  { id: 'boosters-10', name: 'Collectionneur', description: 'Ouvrir 10 boosters.', amber: 100 },
  { id: 'legend-pull', name: 'Ambre dorée', description: 'Obtenir une carte légendaire.', amber: 50 },
  { id: 'full-set', name: 'Archiviste', description: 'Posséder les 10 cartes jouables.', amber: 300 },
  { id: 'kills-50', name: 'Chasseur chevronné', description: 'Éliminer 50 dinosaures au total.', amber: 120 },
  { id: 'level-5', name: 'Survivant', description: 'Atteindre le niveau 5.', amber: 100 },
  { id: 'tutorial', name: 'Premiers pas', description: 'Terminer le tutoriel.', amber: 0 },
]

// ------------------------------------------------------------------ rating (local ladder)
export const AI_RATING: Record<Difficulty, number> = { easy: 950, normal: 1200, hard: 1450 }
export function eloDelta(rating: number, opponent: number, score: 0 | 0.5 | 1, k = 32) {
  const expected = 1 / (1 + 10 ** ((opponent - rating) / 400))
  return Math.round(k * (score - expected))
}
export const LADDER_RIVALS = [
  { name: 'Meute des Fougères', rating: 1580, emblem: 'claw' },
  { name: 'Clan du Basalte', rating: 1460, emblem: 'mountain' },
  { name: 'Gardiens de l\'Ambre', rating: 1340, emblem: 'amber' },
  { name: 'Rôdeurs de la Rivière', rating: 1250, emblem: 'wave' },
  { name: 'Tribu des Cendres', rating: 1150, emblem: 'flame' },
  { name: 'Nichée du Rivage', rating: 1040, emblem: 'egg' },
  { name: 'Errants des Plaines', rating: 960, emblem: 'leaf' },
]
