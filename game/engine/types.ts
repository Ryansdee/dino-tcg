import type { Axial } from '../core/hex'
import type { BiomeId } from '../data/biomes'
import type { EventId } from '../data/events'

export type PlayerId = 0 | 1
export type Difficulty = 'easy' | 'normal' | 'hard'
export type GameMode = 'ai' | 'local' | 'training' | 'tutorial' | 'online'

export interface Cell extends Axial {
  biome: BiomeId
  /** for strategic zones: current controller */
  owner?: PlayerId | null
  /** for nests */
  nestOf?: PlayerId
  carcass?: { charges: number; expires: number | null } | null
}

export type StatusId = 'stunned' | 'bleeding' | 'fortified' | 'revealed'
export interface Status { id: StatusId; turns: number }

export interface Unit {
  id: string
  owner: PlayerId
  cardId: string
  pos: Axial
  hp: number
  maxHp: number
  atk: number
  hunger: number
  thirst: number
  stamina: number
  ap: number
  cooldown: number
  deployedRound: number
  hasAttacked: boolean
  counterUsed: boolean
  statuses: Status[]
  mutation: number
  mutated: boolean
}

export interface HandCard { uid: string; cardId: string }

export interface PlayerState {
  id: PlayerId
  name: string
  controller: 'human' | 'ai'
  difficulty?: Difficulty
  energy: number
  maxEnergy: number
  deck: HandCard[]
  hand: HandCard[]
  discard: string[]
  domination: number
  nest: Axial
  nestHp: number
  kills: number
  deployed: number
  captures: number
  damageDealt: number
}

export interface LogEntry { round: number; player: PlayerId | null; text: string; kind: 'info' | 'combat' | 'event' | 'deploy' | 'survival' | 'capture' | 'victory' }

export interface GameConfig {
  seed: string
  mode: GameMode
  fog: boolean
  maxRounds: number
}

export interface GameState {
  version: 1
  config: GameConfig
  rng: number
  round: number
  current: PlayerId
  turnInRound: 0 | 1
  first: PlayerId
  phase: 'playing' | 'ended'
  cells: Record<string, Cell>
  units: Record<string, Unit>
  players: [PlayerState, PlayerState]
  event: { active: EventId | null; activeUntil: number; next: EventId; nextRound: number }
  log: LogEntry[]
  winner: PlayerId | null | 'draw'
  winReason: 'nest' | 'domination' | 'extinction' | 'rounds' | 'surrender' | null
  nextId: number
  /** units ever seen by each player (fog memory): unitId -> last known cell key */
  memory: [Record<string, { pos: Axial; cardId: string; round: number }>, Record<string, { pos: Axial; cardId: string; round: number }>]
}

export type Target = { kind: 'unit'; unitId: string } | { kind: 'nest'; player: PlayerId } | { kind: 'hex'; hex: Axial }

export type Action =
  | { type: 'deploy'; cardUid: string; to: Axial }
  | { type: 'move'; unitId: string; to: Axial; path?: Axial[] }
  | { type: 'attack'; unitId: string; target: Target }
  | { type: 'ability'; unitId: string; target: Target; landing?: Axial }
  | { type: 'eat'; unitId: string }
  | { type: 'drink'; unitId: string }
  | { type: 'rest'; unitId: string }
  | { type: 'capture'; unitId: string }
  | { type: 'endTurn' }
  | { type: 'surrender' }

/** Visual consequences produced by the engine, consumed by the renderer/animation layer. */
export type GameEffect =
  | { kind: 'deploy'; unitId: string; cardId: string; at: Axial; owner: PlayerId }
  | { kind: 'move'; unitId: string; path: Axial[]; interrupted?: boolean }
  | { kind: 'leap'; unitId: string; from: Axial; to: Axial }
  | { kind: 'attack'; unitId: string; at: Axial; targetAt: Axial }
  | { kind: 'damage'; at: Axial; amount: number; unitId?: string; nestOf?: PlayerId; source: 'attack' | 'counter' | 'ability' | 'environment' | 'bleed' | 'starvation' }
  | { kind: 'heal'; at: Axial; amount: number; unitId: string }
  | { kind: 'push'; unitId: string; from: Axial; to: Axial }
  | { kind: 'death'; unitId: string; at: Axial; cardId: string; owner: PlayerId }
  | { kind: 'ability'; unitId: string; ability: string; at: Axial; targetAt?: Axial }
  | { kind: 'capture'; at: Axial; player: PlayerId }
  | { kind: 'survival'; unitId: string; what: 'eat' | 'drink' | 'rest'; at: Axial }
  | { kind: 'status'; unitId: string; status: StatusId; at: Axial }
  | { kind: 'mutation'; unitId: string; at: Axial }
  | { kind: 'draw'; player: PlayerId; cardId: string | null; burned?: boolean }
  | { kind: 'turn'; player: PlayerId; round: number }
  | { kind: 'event'; event: EventId }
  | { kind: 'terrain'; at: Axial }
  | { kind: 'domination'; player: PlayerId; amount: number }
  | { kind: 'victory'; winner: PlayerId | 'draw'; reason: string }

export interface ActionResult { ok: boolean; error?: string; effects: GameEffect[] }
