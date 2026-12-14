/**
 * Multiplayer foundation (phase 2).
 *
 * `AuthoritativeMatch` is the piece that will run on the server (Supabase Edge Function,
 * Firebase Cloud Function or a small Node/Deno service): it owns the real GameState,
 * validates every action with the same engine as the client, and sends each player only
 * its own redacted view (fog of war is enforced server-side, so clients cannot cheat).
 *
 * Clients talk to it through a `MatchTransport`. Today the game uses `LocalTransport`
 * (same process: AI and hot-seat). An online transport only needs to implement the
 * same interface over a realtime channel.
 */
import { applyAction, createGame, type CreateGameOptions } from '../engine/engine'
import { redact } from '../rules/fog'
import type { Action, GameEffect, GameState, PlayerId } from '../engine/types'

export interface ServerMessage {
  type: 'state'
  view: GameState
  effects: GameEffect[]
  error?: string
}

export class AuthoritativeMatch {
  private state: GameState
  private listeners: [((m: ServerMessage) => void) | null, ((m: ServerMessage) => void) | null] = [null, null]

  constructor(opts: CreateGameOptions | GameState) {
    this.state = 'cells' in opts ? opts : createGame(opts)
  }

  connect(player: PlayerId, listener: (m: ServerMessage) => void) {
    this.listeners[player] = listener
    listener({ type: 'state', view: redact(this.state, player), effects: [] })
  }

  /** Single entry point for every client action. Returns false if rejected. */
  submit(player: PlayerId, action: Action): boolean {
    const res = applyAction(this.state, player, action)
    if (!res.ok) {
      this.listeners[player]?.({ type: 'state', view: redact(this.state, player), effects: [], error: res.error })
      return false
    }
    for (const p of [0, 1] as PlayerId[]) {
      // effects are filtered to what each player is allowed to see
      const view = redact(this.state, p)
      const visible = res.effects.filter(e => !('unitId' in e) || !e.unitId || view.units[e.unitId] || e.kind === 'death')
      this.listeners[p]?.({ type: 'state', view, effects: visible })
    }
    return true
  }

  snapshot(): GameState { return structuredClone(this.state) }
}

export interface MatchTransport {
  readonly player: PlayerId
  send(action: Action): Promise<boolean>
  onMessage(listener: (m: ServerMessage) => void): void
}

export class LocalTransport implements MatchTransport {
  constructor(private match: AuthoritativeMatch, public readonly player: PlayerId) {}
  async send(action: Action) { return this.match.submit(this.player, action) }
  onMessage(listener: (m: ServerMessage) => void) { this.match.connect(this.player, listener) }
}
