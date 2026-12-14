<script setup lang="ts">
import { getCard, PERKS } from '~/game/data/species'
import { RARITY } from '~/game/data/rarities'
import { BIOMES } from '~/game/data/biomes'
import { RULES } from '~/game/rules/constants'
import { canAttack } from '~/game/engine/engine'
import { simpleActions, STATUS_LABEL, abilityOptions, attackOptions } from '~/game/engine/legal'
import { canUseAbility } from '~/game/rules/abilities'
import { effectiveArmor, effectiveAtk, effectiveSpeed, effectiveVision, cellAt } from '~/game/rules/queries'
import { hexKey } from '~/game/core/hex'
import { useMatch } from '~/stores/match'

const match = useMatch()
const view = computed(() => match.view)
const unit = computed(() => (match.selectedUnitId && view.value ? view.value.units[match.selectedUnitId] : undefined))
const handCard = computed(() => match.me?.hand.find(c => c.uid === match.selectedCardUid))
const cardId = computed(() => unit.value?.cardId ?? handCard.value?.cardId ?? null)
const card = computed(() => (cardId.value ? getCard(cardId.value) : null))
const mine = computed(() => !!unit.value && unit.value.owner === match.perspective)
const canPlay = computed(() => mine.value && match.isMyTurn && !match.busy)
const stats = computed(() => {
  const c = card.value
  if (!c) return []
  const u = unit.value, v = view.value
  const live = u && v
  return [
    { icon: 'attack', label: 'Attaque', val: live ? effectiveAtk(v!, u!) : c.stats.atk, base: c.stats.atk },
    { icon: 'hp', label: 'Points de vie', val: live ? `${u!.hp}/${u!.maxHp}` : c.stats.hp },
    { icon: 'armor', label: 'Défense', val: `${Math.round((live ? effectiveArmor(v!, u!) : c.stats.armor) * 100)} %` },
    { icon: 'speed', label: 'Vitesse', val: live ? effectiveSpeed(v!, u!) : c.stats.speed, base: c.stats.speed },
    { icon: 'vision', label: 'Vision', val: live ? effectiveVision(v!, u!) : c.stats.vision + (c.stats.perks.includes('tracker') ? 1 : 0) },
    { icon: 'energy', label: 'Coût', val: c.cost },
  ]
})
const survival = computed(() => unit.value ? [
  { icon: 'hunger', label: 'Faim', v: unit.value.hunger, c: '#e0a24c' },
  { icon: 'thirst', label: 'Hydratation', v: unit.value.thirst, c: '#5fb5e8' },
  { icon: 'stamina', label: 'Endurance', v: unit.value.stamina, c: '#D8A84E' },
] : [])
const simple = computed(() => (unit.value && view.value && mine.value ? simpleActions(view.value, unit.value) : []))
const abilityBlock = computed(() => (unit.value && view.value ? canUseAbility(view.value, unit.value) : null))
const abilityTargets = computed(() => (unit.value && view.value && mine.value ? abilityOptions(view.value, unit.value).length : 0))
const attackBlock = computed(() => (unit.value && view.value ? canAttack(view.value, unit.value) : null))
const attackTargets = computed(() => (unit.value && view.value && mine.value ? attackOptions(view.value, unit.value).length : 0))
const hoverCell = computed(() => (match.hoverHex && view.value ? cellAt(view.value, match.hoverHex) : undefined))
const hoverVisible = computed(() => !!match.hoverHex && match.visible.has(hexKey(match.hoverHex)))
const icons = { eat: 'hunger', drink: 'thirst', rest: 'rest', capture: 'flag' } as const
const labels = { eat: 'Se nourrir', drink: 'Boire', rest: 'Se reposer', capture: 'Capturer' } as const
const perks = computed(() => card.value?.stats.perks.filter(p => p !== card.value!.species.passive.id) ?? [])
</script>

<template>
  <aside class="insp stone">
    <template v-if="card">
      <div class="head">
        <div class="art" @click="match.inspectCardId = card.id" title="Agrandir"><GameCard :card-id="card.id" /></div>
        <div class="title">
          <small :style="{ color: RARITY[card.rarity].color }">{{ RARITY[card.rarity].name }}</small>
          <h2>{{ card.species.name }}</h2>
          <span class="role">{{ card.species.role }} · {{ card.species.diet === 'carnivore' ? 'Carnivore' : 'Herbivore' }}</span>
          <span v-if="unit" class="owner" :class="mine ? 'm' : 'f'">{{ mine ? 'Votre meute' : 'Ennemi' }}</span>
          <div v-if="unit && mine" class="ap">
            <span v-for="i in RULES.actionPoints" :key="i" :class="{ on: unit.ap >= i }" />
            <small>{{ unit.ap }} PA</small>
          </div>
        </div>
      </div>

      <div class="stats">
        <div v-for="s in stats" :key="s.label" class="st" :title="s.label">
          <GameIcon :name="s.icon" :size="16" />
          <b :class="{ down: typeof s.val === 'number' && s.base !== undefined && s.val < s.base, up: typeof s.val === 'number' && s.base !== undefined && s.val > s.base }">{{ s.val }}</b>
          <small>{{ s.label }}</small>
        </div>
      </div>

      <div v-if="survival.length" class="surv">
        <div v-for="s in survival" :key="s.label" class="sv" :class="{ low: s.v < RULES.lowThreshold }">
          <GameIcon :name="s.icon" :size="14" /><small>{{ s.label }}</small>
          <div class="bar" :style="{ '--c': s.v < RULES.lowThreshold ? '#C84949' : s.c }"><i :style="{ width: s.v + '%' }" /></div>
          <b>{{ s.v }}</b>
        </div>
      </div>

      <div v-if="unit?.statuses.length || unit?.mutated" class="statuses">
        <span v-for="s in unit!.statuses" :key="s.id" class="chip">{{ STATUS_LABEL[s.id] }}</span>
        <span v-if="unit?.mutated" class="chip gold">Muté</span>
      </div>

      <div class="abil">
        <div class="ab passive"><GameIcon name="leaf" :size="15" /><div><b>{{ card.species.passive.name }}</b><p>{{ card.species.passive.description }}</p></div></div>
        <div class="ab active"><GameIcon :name="card.species.active.id === 'tail-strike' ? 'tail' : 'ambush'" :size="15" /><div><b>{{ card.species.active.name }} <small>· recharge {{ card.species.active.cooldown }} tours{{ unit && unit.cooldown ? ` (encore ${unit.cooldown})` : '' }}</small></b><p>{{ card.species.active.description }}</p></div></div>
        <div v-for="p in perks" :key="p" class="ab perk"><GameIcon name="sparkle" :size="15" /><div><b>{{ PERKS[p].name }}</b><p>{{ PERKS[p].description }}</p></div></div>
      </div>

      <div v-if="canPlay && unit" class="actions">
        <div class="eyebrow">Actions</div>
        <div class="row hint"><GameIcon name="speed" :size="15" /><span>Déplacer : cliquez une case verte ({{ effectiveSpeed(view!, unit) }} mvt)</span></div>
        <div class="row hint" :class="{ off: attackBlock || !attackTargets }"><GameIcon name="swords" :size="15" /><span>{{ attackBlock ?? (attackTargets ? `Attaquer : ${attackTargets} cible(s) adjacente(s)` : 'Aucune cible adjacente') }}</span></div>
        <button class="act ability" :class="{ on: match.abilityMode }" :disabled="!!abilityBlock || !abilityTargets" @click="match.toggleAbility()">
          <GameIcon :name="card.species.active.id === 'tail-strike' ? 'tail' : 'ambush'" :size="17" />
          <span><b>{{ card.species.active.name }}</b><small>{{ abilityBlock ?? (abilityTargets ? (match.abilityMode ? 'Choisissez une cible dorée' : `${abilityTargets} cible(s)`) : 'Aucune cible à portée') }}</small></span>
        </button>
        <div class="grid">
          <button v-for="a in simple" :key="a.type" class="act" :disabled="!a.available" :title="a.available ? a.preview : a.reason" @click="match.requestSimple(a.type)">
            <GameIcon :name="icons[a.type]" :size="17" />
            <span><b>{{ labels[a.type] }}</b><small>{{ a.available ? a.preview : a.reason }}</small></span>
          </button>
        </div>
      </div>
      <p v-else-if="handCard" class="hint-card">Glissez la carte sur une case lumineuse de votre nid, ou cliquez la case. Coût : {{ card.cost }} énergie.</p>
    </template>

    <template v-else>
      <div class="empty">
        <template v-if="hoverCell && hoverVisible">
          <div class="eyebrow">Terrain</div>
          <h2>{{ BIOMES[hoverCell.biome].name }}</h2>
          <p>{{ BIOMES[hoverCell.biome].description }}</p>
          <p v-if="hoverCell.carcass" class="carc"><GameIcon name="bone" :size="15" /> Carcasse : {{ hoverCell.carcass.charges }} repas{{ hoverCell.carcass.expires ? `, disparaît après la manche ${hoverCell.carcass.expires}` : '' }}.</p>
        </template>
        <template v-else>
          <GameIcon name="claw" :size="34" />
          <p>Sélectionnez un dinosaure ou une carte. Clic droit pour inspecter en grand.</p>
          <ul class="keys"><li><kbd>Entrée</kbd> confirmer</li><li><kbd>Échap</kbd> annuler</li><li><kbd>E</kbd> fin du tour</li></ul>
        </template>
      </div>
    </template>
  </aside>
</template>

<style scoped>
.insp { display: flex; flex-direction: column; gap: 12px; padding: 14px; overflow-y: auto; height: 100% }
.head { display: grid; grid-template-columns: 92px 1fr; gap: 12px; align-items: start }
.art { cursor: zoom-in }
.title small { font: 700 11px 'DM Sans'; letter-spacing: .18em; text-transform: uppercase }
.title h2 { font-size: 28px; margin: 3px 0 4px }
.role { display: block; font-size: 12px; color: var(--muted) }
.owner { display: inline-block; margin-top: 6px; font: 700 10px 'DM Sans'; letter-spacing: .18em; text-transform: uppercase; padding: 3px 7px }
.owner.m { background: #38B98222; color: #38B982 } .owner.f { background: #C8494922; color: #e57b7b }
.ap { display: flex; align-items: center; gap: 4px; margin-top: 8px }
.ap span { width: 10px; height: 10px; transform: rotate(45deg); border: 1px solid #D8A84E88 }
.ap span.on { background: #D8A84E }
.ap small { margin-left: 5px; color: var(--muted); font-size: 11px }
.stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px }
.st { display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; column-gap: 6px; padding: 6px 8px; background: #0005; border: 1px solid var(--line); color: var(--gold) }
.st b { font: 800 18px/1 'Barlow Condensed'; color: var(--ivory) }
.st b.down { color: #e57b7b } .st b.up { color: #6be0a2 }
.st small { grid-column: 1 / -1; font-size: 9.5px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted) }
.surv { display: flex; flex-direction: column; gap: 6px }
.sv { display: grid; grid-template-columns: 14px 78px 1fr 26px; align-items: center; gap: 6px; font-size: 11.5px; color: var(--muted) }
.sv b { font: 700 13px 'Barlow Condensed'; color: var(--ivory); text-align: right }
.sv.low { color: #e57b7b }
.statuses { display: flex; gap: 5px; flex-wrap: wrap }
.chip.gold { color: var(--gold); border-color: #D8A84E55 }
.abil { display: flex; flex-direction: column; gap: 8px }
.ab { display: grid; grid-template-columns: 16px 1fr; gap: 8px; font-size: 12px; color: var(--gold) }
.ab b { color: var(--ivory); font-size: 12.5px }
.ab b small { color: var(--muted); font-weight: 500 }
.ab p { margin: 1px 0 0; color: #b9bfb2; line-height: 1.35 }
.ab.perk { opacity: .9 }
.actions { border-top: 1px solid var(--line); padding-top: 10px; display: flex; flex-direction: column; gap: 6px }
.row.hint { display: flex; gap: 8px; align-items: center; font-size: 12px; color: #c9cdbf }
.row.hint.off { color: var(--muted) }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px }
.act { display: flex; align-items: center; gap: 9px; text-align: left; padding: 8px 10px; background: #E8E2CD08; border: 1px solid var(--line); color: var(--gold); clip-path: var(--chamfer-sm); transition: background .15s, border-color .15s }
.act span { display: flex; flex-direction: column; min-width: 0 }
.act b { font: 700 14px/1.1 'Barlow Condensed'; letter-spacing: .06em; text-transform: uppercase; color: var(--ivory) }
.act small { font-size: 10.5px; color: var(--muted); line-height: 1.25 }
.act:hover:not(:disabled) { background: #D8A84E18; border-color: #D8A84E77 }
.act:disabled { opacity: .45; cursor: not-allowed }
.act.ability { border-color: #D8A84E44 }
.act.ability.on { background: #D8A84E2a; border-color: var(--gold) }
.hint-card { font-size: 12.5px; color: #c9cdbf; margin: 0 }
.empty { display: flex; flex-direction: column; gap: 8px; color: var(--gold); padding: 10px 4px }
.empty h2 { font-size: 30px; color: var(--ivory) }
.empty p { color: #c9cdbf; font-size: 13px; margin: 0 }
.carc { display: flex; gap: 6px; align-items: center }
.keys { list-style: none; padding: 0; margin: 6px 0 0; display: flex; flex-direction: column; gap: 5px; font-size: 12px; color: var(--muted) }
kbd { display: inline-block; min-width: 46px; padding: 2px 6px; margin-right: 6px; border: 1px solid var(--line-strong); font: 600 11px 'DM Sans'; color: var(--ivory); text-align: center }
</style>
