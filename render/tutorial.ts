/** Interactive tutorial script. Each step waits for a concrete player action. */
import type { Action } from '~/game/engine/types'

export interface TutorialStep {
  title: string
  text: string
  /** advance when this predicate matches the action just performed; absent = "Continuer" button */
  until?: (a: Action) => boolean
  anchor?: 'board' | 'hand' | 'inspector' | 'topbar' | 'endturn' | 'left'
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  { title: 'Bienvenue sur l\'île', text: 'Deux meutes, une île de 61 cases. Gagnez en détruisant le nid adverse, en atteignant 20 points de domination, ou en éliminant toute la meute ennemie quand elle ne peut plus déployer.', anchor: 'board' },
  { title: 'Votre main', text: 'Vos cartes sont en bas. Chaque carte coûte de l\'énergie selon sa rareté (2 à 6). Faites glisser un Herrerasaurus sur une case lumineuse autour de votre nid — ou cliquez la carte puis la case.', until: a => a.type === 'deploy', anchor: 'hand' },
  { title: 'Sélectionner un dinosaure', text: 'Un dinosaure fraîchement déployé peut bouger mais n\'attaquera qu\'au prochain tour. Chaque dinosaure a 2 points d\'action. Cliquez sur votre jeton puis sur une case verte : le chemin s\'affiche, cliquez à nouveau pour confirmer.', until: a => a.type === 'move', anchor: 'board' },
  { title: 'Les zones stratégiques', text: 'Les cristaux d\'ambre au centre et sur les flancs sont des zones stratégiques. Un dinosaure dessus peut « Capturer » : chaque zone contrôlée rapporte 1 point de domination à la fin de votre tour. Terminez votre tour quand vous êtes prêt.', until: a => a.type === 'endTurn', anchor: 'endturn' },
  { title: 'Survie', text: 'Faim -8 % et hydratation -10 % par tour. Sous 25 % : malus, à 0 % : perte de PV. Buvez près d\'une rivière ; les herbivores mangent dans les fougères, les carnivores sur les carcasses. Ces actions sont dans le panneau de droite.', anchor: 'inspector' },
  { title: 'Combat', text: 'Survolez un ennemi adjacent pour voir les dégâts exacts avant d\'agir : aucun dé, tout est calculé (attaque, armure, terrain, encerclement). Une attaque simple subit une riposte, pas une capacité. Avancez vers l\'ennemi et capturez une zone !', until: a => a.type === 'capture' || a.type === 'attack' || a.type === 'ability', anchor: 'board' },
  { title: 'À vous de jouer', text: 'Vous connaissez l\'essentiel. Surveillez l\'événement annoncé à gauche : pluie, sécheresse, nuit… chacun change la donne. Terminez cette partie contre l\'IA facile.', anchor: 'left' },
]
