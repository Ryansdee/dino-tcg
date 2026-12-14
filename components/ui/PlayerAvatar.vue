<script setup lang="ts">
/** Heraldic tribe emblem in a hex frame (no photo, no emoji). */
const props = withDefaults(defineProps<{ emblem?: string; color?: string; size?: number; level?: number | null }>(), { emblem: 'claw', color: '#38B982', size: 52, level: null })
</script>

<template>
  <div class="avatar" :style="{ width: size + 'px', height: size + 'px', '--c': color }">
    <svg viewBox="0 0 60 60">
      <defs><radialGradient :id="`av-${emblem}`" cx="50%" cy="35%" r="70%"><stop offset="0" stop-color="#2a3a32" /><stop offset="1" stop-color="#0b100e" /></radialGradient></defs>
      <path d="M30 2 55 16v28L30 58 5 44V16Z" :fill="`url(#av-${emblem})`" stroke="var(--c)" stroke-width="2.4" />
      <path d="M30 7 50.5 19v22L30 53 9.5 41V19Z" fill="none" stroke="#D8A84E" stroke-opacity=".35" />
    </svg>
    <GameIcon :name="props.emblem" :size="24" />
    <span v-if="level" class="lvl">{{ level }}</span>
  </div>
</template>

<style scoped>
.avatar { position: relative; flex-shrink: 0; color: var(--c) }
.avatar svg { width: 100%; height: 100%; display: block; filter: drop-shadow(0 4px 8px #000a) }
.avatar :deep(.gicon) { position: absolute; left: 50%; top: 50%; translate: -50% -50%; width: 46%; height: 46% }
.lvl { position: absolute; right: -4px; bottom: -2px; min-width: 20px; height: 20px; display: grid; place-items: center; background: #D8A84E; color: #1a1408; font: 800 12px/1 'Barlow Condensed'; clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%) }
</style>
