/** Deck rules, the free starter deck and the AI opponents' decks. */
import { RULES } from '../rules/constants'
import { CARD_BY_ID, cardId } from './species'

export const STARTER_DECK: string[] = [
  ...Array(3).fill(cardId('ankylosaurus', 'common')),
  ...Array(3).fill(cardId('herrerasaurus', 'common')),
  ...Array(2).fill(cardId('ankylosaurus', 'uncommon')),
  ...Array(2).fill(cardId('herrerasaurus', 'uncommon')),
  cardId('ankylosaurus', 'rare'),
  cardId('herrerasaurus', 'rare'),
]

export const AI_DECKS: Record<'easy' | 'normal' | 'hard', string[]> = {
  // Facile : uniquement des communes et peu communes.
  easy: [
    ...Array(3).fill(cardId('ankylosaurus', 'common')),
    ...Array(3).fill(cardId('herrerasaurus', 'common')),
    ...Array(2).fill(cardId('omniraptor', 'common')),
    ...Array(2).fill(cardId('ankylosaurus', 'uncommon')),
    ...Array(2).fill(cardId('herrerasaurus', 'uncommon')),
  ],
  // Normal : même niveau de cartes que la Meute originelle du joueur.
  normal: [
    ...Array(2).fill(cardId('ankylosaurus', 'common')),
    ...Array(2).fill(cardId('herrerasaurus', 'common')),
    ...Array(2).fill(cardId('omniraptor', 'common')),
    ...Array(2).fill(cardId('ankylosaurus', 'uncommon')),
    cardId('herrerasaurus', 'uncommon'),
    cardId('omniraptor', 'uncommon'),
    cardId('ankylosaurus', 'rare'),
    cardId('herrerasaurus', 'rare'),
  ],
  // Difficile : une meute d'Omniraptors protégée par des Ankylosaurus.
  hard: [
    ...Array(2).fill(cardId('ankylosaurus', 'common')),
    ...Array(2).fill(cardId('herrerasaurus', 'common')),
    ...Array(2).fill(cardId('omniraptor', 'common')),
    cardId('ankylosaurus', 'uncommon'),
    cardId('omniraptor', 'uncommon'),
    cardId('herrerasaurus', 'rare'),
    cardId('omniraptor', 'rare'),
    cardId('ankylosaurus', 'epic'),
    cardId('omniraptor', 'epic'),
  ],
}

export interface DeckIssue { ok: boolean; errors: string[] }

/** Validates deck construction rules; `owned` (optional) checks the collection. */
export function validateDeck(cards: string[], owned?: Record<string, number>): DeckIssue {
  const errors: string[] = []
  if (cards.length !== RULES.deckSize) errors.push(`Le deck doit contenir exactement ${RULES.deckSize} cartes (${cards.length}).`)
  const counts: Record<string, number> = {}
  for (const id of cards) {
    if (!CARD_BY_ID[id]) { errors.push(`Carte inconnue : ${id}`); continue }
    counts[id] = (counts[id] ?? 0) + 1
  }
  for (const [id, n] of Object.entries(counts)) {
    const c = CARD_BY_ID[id]!
    if (n > RULES.maxCopies) errors.push(`${c.species.name} ${c.rarity} : maximum ${RULES.maxCopies} exemplaires.`)
    if (owned && n > (owned[id] ?? 0)) errors.push(`${c.species.name} : vous n'en possédez que ${owned[id] ?? 0}.`)
  }
  const legends = cards.filter(id => CARD_BY_ID[id]?.rarity === 'legendary').length
  if (legends > RULES.maxLegendaries) errors.push(`Maximum ${RULES.maxLegendaries} cartes légendaires (${legends}).`)
  return { ok: errors.length === 0, errors }
}
