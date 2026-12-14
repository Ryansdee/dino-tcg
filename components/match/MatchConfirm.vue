<script setup lang="ts">
import { useMatch } from '~/stores/match'

const match = useMatch()
const p = computed(() => match.pending)
function onKey(e: KeyboardEvent) {
  if ((e.target as HTMLElement)?.tagName === 'INPUT') return
  if (e.key === 'Enter' && match.pending) { e.preventDefault(); void match.confirm() }
  else if (e.key === 'Escape') { if (match.pending || match.abilityMode) match.cancel(); else match.clearSelection() }
  else if ((e.key === 'e' || e.key === 'E') && !match.pending) void match.endTurn()
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Transition name="rise">
    <div v-if="p" class="confirm stone gold-edge" :class="{ danger: p.danger }">
      <div class="body">
        <div class="eyebrow">Aperçu</div>
        <strong>{{ p.title }}</strong>
        <ul>
          <li v-for="(l, i) in p.lines" :key="i" :class="l.tone">{{ l.text }}</li>
          <li v-for="(n, i) in p.notes" :key="'n' + i" class="neutral">{{ n }}</li>
          <li v-if="!p.lines.length && !p.notes.length" class="neutral">Aucune conséquence visible.</li>
        </ul>
      </div>
      <div class="btns">
        <button class="btn emerald small" @click="match.confirm()"><GameIcon name="check" :size="16" />Confirmer</button>
        <button class="btn ghost small" @click="match.cancel()"><GameIcon name="close" :size="16" />Annuler</button>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.confirm { position: absolute; left: 50%; bottom: 12px; translate: -50% 0; z-index: 30; display: flex; gap: 18px; align-items: center; padding: 12px 16px 12px 18px; min-width: 340px; max-width: min(560px, 94vw) }
.confirm.danger { border-color: #C8494988 }
.body { flex: 1; min-width: 0 }
.eyebrow { font-size: 9.5px; margin-bottom: 3px }
strong { display: block; font: 700 19px/1.1 'Barlow Condensed'; text-transform: uppercase; letter-spacing: .05em }
ul { list-style: none; margin: 6px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 12.5px }
li.good { color: #6be0a2 } li.bad { color: #ef8a80 } li.neutral { color: #c9cdbf }
li::before { content: '◆ '; font-size: 8px; vertical-align: 2px; opacity: .6 }
.btns { display: flex; flex-direction: column; gap: 6px }
@media (max-width: 900px) { .confirm { bottom: 8px; flex-direction: column; align-items: stretch; min-width: 0; width: 94vw } .btns { flex-direction: row } .btns .btn { flex: 1 } }
</style>
