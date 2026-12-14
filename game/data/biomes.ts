export type BiomeId = 'plain' | 'forest' | 'river' | 'mountain' | 'food' | 'volcanic' | 'nest' | 'strategic'

export interface BiomeDef {
  id: BiomeId
  name: string
  moveCost: number
  /** extra damage reduction when standing here */
  defense: number
  vision: number
  description: string
  colors: { top: string; side: string; accent: string }
}

export const BIOMES: Record<BiomeId, BiomeDef> = {
  plain: { id: 'plain', name: 'Plaine', moveCost: 1, defense: 0, vision: 0, description: 'Déplacement normal, aucun malus.', colors: { top: '#5f7a3a', side: '#3b4a24', accent: '#86a250' } },
  forest: { id: 'forest', name: 'Forêt', moveCost: 1, defense: 0, vision: 0, description: 'Camouflage : visible seulement de près. Herrerasaurus invisible sauf au contact, +1 attaque.', colors: { top: '#24502f', side: '#15301c', accent: '#3d7a45' } },
  river: { id: 'river', name: 'Rivière', moveCost: 2, defense: -0.1, vision: 0, description: 'Boire (+50 % hydratation). Coûte 2 mouvements. -10 % défense.', colors: { top: '#2a6b7a', side: '#173b45', accent: '#5fb5c2' } },
  mountain: { id: 'mountain', name: 'Montagne', moveCost: 2, defense: 0.15, vision: 1, description: '+15 % défense, +1 vision, +1 attaque contre une cible en contrebas. Coûte 2 mouvements.', colors: { top: '#7a7366', side: '#46413a', accent: '#a39a88' } },
  food: { id: 'food', name: 'Prairie de fougères', moveCost: 1, defense: 0, vision: 0, description: 'Les herbivores peuvent s\'y nourrir (+45 % faim).', colors: { top: '#7c8c2e', side: '#48521a', accent: '#b8c24a' } },
  volcanic: { id: 'volcanic', name: 'Zone volcanique', moveCost: 1, defense: 0, vision: 0, description: 'Danger : 2 dégâts à chaque début de tour passé ici.', colors: { top: '#3a2622', side: '#1e1210', accent: '#e0582a' } },
  nest: { id: 'nest', name: 'Nid', moveCost: 1, defense: 0.1, vision: 0, description: 'Point de départ. Déploiement sur le nid et les cases adjacentes.', colors: { top: '#8a7350', side: '#4d3f2a', accent: '#e8e2cd' } },
  strategic: { id: 'strategic', name: 'Zone stratégique', moveCost: 1, defense: 0.05, vision: 0, description: 'Capturer pour gagner 1 point de domination à chaque fin de tour.', colors: { top: '#5a6a5c', side: '#2f3a31', accent: '#38b982' } },
}
