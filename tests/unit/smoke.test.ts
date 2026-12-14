import { describe, it, expect } from 'vitest'
import { createGame } from '../../game/engine/engine'
import { STARTER_DECK, AI_DECKS } from '../../game/data/decks'
import { playAiTurn } from '../../game/ai/ai'

describe('smoke', () => {
  it('AI vs AI full game', () => {
    for (const seed of ['A1', 'B2', 'C3']) {
      const s = createGame({ seed, mode: 'ai', players: [{ name: 'P', controller: 'ai', difficulty: 'normal', deck: STARTER_DECK }, { name: 'IA', controller: 'ai', difficulty: 'hard', deck: AI_DECKS.hard }] })
      const t0 = Date.now()
      let turns = 0
      while (s.phase === 'playing' && turns < 60) { playAiTurn(s, s.current, s.current === 0 ? 'normal' : 'hard'); turns++ }
      console.log(seed, s.winner, s.winReason, 'round', s.round, 'ms', Date.now() - t0, 'dom', s.players.map(p => p.domination), 'nest', s.players.map(p => p.nestHp), 'kills', s.players.map(p => p.kills), 'deployed', s.players.map(p => p.deployed))
      expect(s.phase).toBe('ended')
    }
  })
})
