<script setup lang="ts">
const props = withDefaults(defineProps<{ value: number; max: number; cap?: number; compact?: boolean; preview?: number }>(), { cap: 10, compact: false, preview: 0 })
const slots = computed(() => Array.from({ length: props.compact ? props.max : props.cap }, (_, i) => ({
  state: i < props.value - props.preview ? 'on' : i < props.value ? 'spend' : i < props.max ? 'used' : 'locked',
})))
</script>

<template>
  <div class="gems" :class="{ compact }" :title="`Énergie ${value} / ${max}`">
    <svg v-for="(s, i) in slots" :key="i" viewBox="0 0 12 18" :class="s.state"><path d="M6 1 11 7 6 17 1 7Z" /><path d="M1 7h10M6 1v16" class="facet" /></svg>
    <strong>{{ value }}<small>/{{ max }}</small></strong>
  </div>
</template>

<style scoped>
.gems { display: flex; align-items: center; gap: 2px }
.gems svg { width: 13px; height: 19px; transition: transform .3s }
.gems path { stroke-width: .8 }
.on path:first-child { fill: #f0b84e; stroke: #fff2c8; filter: drop-shadow(0 0 3px #f0b84eaa) }
.spend path:first-child { fill: #f0b84e55; stroke: #f0b84e; animation: blink .8s infinite }
.used path:first-child { fill: #2a2418; stroke: #6b5a36 }
.locked path:first-child { fill: none; stroke: #ffffff1a }
.facet { stroke: #00000055; fill: none }
.locked .facet { display: none }
strong { margin-left: 8px; font: 800 20px/1 'Barlow Condensed'; color: #f0c26a }
strong small { font-size: 13px; color: #9AA79E }
.compact svg { width: 9px; height: 13px }
.compact strong { font-size: 16px }
@keyframes blink { 50% { opacity: .4 } }
</style>
