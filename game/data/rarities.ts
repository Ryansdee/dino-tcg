/** The five rarities. Deploy cost, colour and booster odds are centralised here. */
export type RarityId = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary'

export interface RarityDef {
  id: RarityId
  name: string
  /** suffix used in the PNG filenames of public/cards */
  fileSlug: string
  color: string
  cost: number
  /** booster drop chance in percent */
  chance: number
  /** Ambre gained when recycling one duplicate */
  recycleValue: number
  /** sort order, 0 = most common */
  order: number
}

export const RARITIES: readonly RarityDef[] = [
  { id: 'common', name: 'Commune', fileSlug: 'common', color: '#9AA4A0', cost: 2, chance: 65, recycleValue: 5, order: 0 },
  { id: 'uncommon', name: 'Peu commune', fileSlug: 'uncommon', color: '#5DB36A', cost: 3, chance: 22, recycleValue: 15, order: 1 },
  { id: 'rare', name: 'Rare', fileSlug: 'rare', color: '#4F95DD', cost: 4, chance: 8, recycleValue: 40, order: 2 },
  { id: 'epic', name: 'Épique', fileSlug: 'epic', color: '#9B6BDA', cost: 5, chance: 3.5, recycleValue: 100, order: 3 },
  { id: 'legendary', name: 'Légendaire', fileSlug: 'legend', color: '#D8A84E', cost: 6, chance: 1.5, recycleValue: 250, order: 4 },
]

export const RARITY: Record<RarityId, RarityDef> = Object.fromEntries(RARITIES.map(r => [r.id, r])) as Record<RarityId, RarityDef>
