<script setup lang="ts">
/**
 * Niveau de développement (skill game-dev) : index des scènes de test par système.
 * /dev?scene=<id> charge la scène dans la vraie interface de partie. Disponible en développement uniquement.
 */
import { SCENES, SCENE_BY_ID } from '~/game/dev/scenarios'
import { useMatch } from '~/stores/match'
import { audio } from '~/services/audio'

const route = useRoute()
const router = useRouter()
const match = useMatch()
const enabled = import.meta.dev

const groups = computed(() => {
  const m = new Map<string, typeof SCENES>()
  for (const sc of SCENES) m.set(sc.system, [...(m.get(sc.system) ?? []), sc])
  return [...m.entries()]
})

function load(id: string) {
  const sc = SCENE_BY_ID[id]
  if (!sc) return
  const params = Object.fromEntries(Object.entries(route.query).map(([k, v]) => [k, String(v)]))
  match.loadScenario(sc.build(params), sc.id, sc.difficulty)
  router.replace('/match')
}

onMounted(() => {
  if (!enabled) { router.replace('/'); return }
  ;(window as unknown as { __audio: typeof audio }).__audio = audio
  if (route.query.scene) load(String(route.query.scene))
})

const SFX = ['click', 'card', 'deal', 'deploy', 'roar', 'smallRoar', 'impact', 'heavyImpact', 'move', 'leap', 'capture', 'endTurn', 'yourTurn', 'victory', 'defeat', 'booster', 'reveal', 'legendary', 'event', 'eat', 'drink', 'rest', 'error', 'amber', 'death'] as const
function sfx(name: typeof SFX[number]) { audio.unlock(); audio.play(name) }
</script>

<template>
  <div v-if="enabled" class="page dev">
    <div class="page-head">
      <div>
        <div class="eyebrow">Skill game-dev · niveau de développement</div>
        <h1>Dev</h1>
        <p class="muted">Une scène isolée par système, chargée dans la vraie interface. Rien n'est sauvegardé ni compté dans le profil. Suivi : <code>SYSTEMS.md</code>.</p>
      </div>
    </div>

    <div class="grid">
      <section v-for="[system, list] in groups" :key="system" class="stone box">
        <h2>{{ system }}</h2>
        <button v-for="sc in list" :key="sc.id" class="scene" :data-scene="sc.id" @click="load(sc.id)">
          <b>{{ sc.title }}</b><small>/dev?scene={{ sc.id }}</small>
        </button>
      </section>

      <section class="stone box">
        <h2>Audio</h2>
        <div class="sfx"><button v-for="n in SFX" :key="n" class="chip" @click="sfx(n)">{{ n }}</button></div>
      </section>

      <section class="stone box">
        <h2>Parcours complets</h2>
        <NuxtLink class="scene" to="/match?mode=ai&difficulty=normal&seed=DEVRUN"><b>Partie réelle (sauvegarde, reprise)</b><small>/match?mode=ai</small></NuxtLink>
        <NuxtLink class="scene" to="/match?mode=tutorial"><b>Tutoriel</b><small>/match?mode=tutorial</small></NuxtLink>
        <NuxtLink class="scene" to="/boosters"><b>Boosters</b><small>/boosters</small></NuxtLink>
        <NuxtLink class="scene" to="/decks"><b>Decks</b><small>/decks</small></NuxtLink>
        <NuxtLink class="scene" to="/wiki"><b>Wiki</b><small>/wiki</small></NuxtLink>
      </section>
    </div>
  </div>
</template>

<style scoped>
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px }
.box { padding: 18px; display: flex; flex-direction: column; gap: 6px }
.box h2 { font-size: 24px; margin-bottom: 4px }
.scene { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 9px 12px; background: #0007; border: 1px solid var(--line); border-left: 3px solid #38B982; color: var(--ivory); text-decoration: none; cursor: pointer; text-align: left }
.scene:hover { border-color: #38B982 }
.scene small { color: var(--muted); font: 11px ui-monospace, Consolas, monospace }
.sfx { display: flex; flex-wrap: wrap; gap: 6px }
.sfx .chip { cursor: pointer }
code { color: var(--gold) }
</style>
