<script setup lang="ts">
import { audio } from '~/services/audio'
import { useSettings } from '~/stores/settings'

const settings = useSettings()
onMounted(() => {
  settings.apply()
  const unlock = () => { audio.unlock(); settings.apply() }
  window.addEventListener('pointerdown', unlock, { once: true })
  window.addEventListener('keydown', unlock, { once: true })
})
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
