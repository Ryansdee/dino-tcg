<script setup lang="ts">
import { useProfile } from '~/stores/profile'

const profile = useProfile()
const route = useRoute()
const nav = [
  { to: '/play', label: 'Jouer', icon: 'play' },
  { to: '/collection', label: 'Collection', icon: 'grid' },
  { to: '/decks', label: 'Decks', icon: 'deck' },
  { to: '/boosters', label: 'Boosters', icon: 'pack' },
  { to: '/missions', label: 'Missions', icon: 'target' },
  { to: '/profile', label: 'Profil', icon: 'user' },
  { to: '/leaderboard', label: 'Classement', icon: 'podium' },
  { to: '/wiki', label: 'Wiki', icon: 'info' },
  { to: '/settings', label: 'Paramètres', icon: 'gear' },
]
const isHome = computed(() => route.path === '/')
</script>

<template>
  <div class="shell">
    <Scenery :dim="!isHome" />
    <header v-if="!isHome" class="topnav">
      <NuxtLink to="/" class="brand">
        <svg viewBox="0 0 64 64" width="34" height="34"><path d="M32 3 57 17.5v29L32 61 7 46.5v-29Z" fill="#0B100E" stroke="#D8A84E" stroke-width="3" /><path d="M41 22a12 12 0 1 0 2 15h-9v-5h15a17 17 0 1 1-4-14Z" fill="#D8A84E" /></svg>
        <span>GENESIS<small>Survival Board</small></span>
      </NuxtLink>
      <nav>
        <NuxtLink v-for="n in nav" :key="n.to" :to="n.to" :class="{ active: route.path === n.to }"><GameIcon :name="n.icon" :size="16" /><span>{{ n.label }}</span></NuxtLink>
      </nav>
      <div class="wallet">
        <span class="amber" title="Ambre"><GameIcon name="amber" :size="18" />{{ profile.amber }}</span>
        <NuxtLink to="/profile" class="lvl" title="Niveau">
          <PlayerAvatar emblem="egg" :size="34" :level="profile.levelInfo.level" />
        </NuxtLink>
      </div>
    </header>
    <main class="content"><slot /></main>
  </div>
</template>

<style scoped>
.shell { position: relative; min-height: 100dvh }
.content { position: relative; z-index: 1 }
.topnav { position: sticky; top: 0; z-index: 20; display: flex; align-items: center; gap: 18px; padding: 10px clamp(12px, 3vw, 32px); background: linear-gradient(180deg, #070b09f2, #070b09cc); border-bottom: 1px solid #D8A84E2a; backdrop-filter: blur(10px) }
.brand { display: flex; align-items: center; gap: 10px; font: 800 22px/1 'Barlow Condensed'; letter-spacing: .2em; color: var(--ivory) }
.brand small { display: block; font: 600 9px 'DM Sans'; letter-spacing: .3em; text-transform: uppercase; color: var(--gold); margin-top: 3px }
nav { display: flex; gap: 2px; flex: 1; justify-content: center; overflow-x: auto; scrollbar-width: none }
nav a { display: flex; align-items: center; gap: 7px; padding: 9px 12px; font: 700 14px 'Barlow Condensed'; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); white-space: nowrap; border-bottom: 2px solid transparent; transition: color .15s, border-color .15s }
nav a:hover { color: var(--ivory) }
nav a.active { color: var(--gold); border-bottom-color: var(--gold) }
.wallet { display: flex; align-items: center; gap: 12px }
.amber { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; font: 800 17px 'Barlow Condensed'; color: #f0b84e; background: #f0b84e12; border: 1px solid #f0b84e44; clip-path: var(--chamfer-sm) }
@media (max-width: 1000px) { nav a span { display: none } nav a { padding: 9px } .brand span { display: none } }
</style>
