<script setup lang="ts">
import { useProfile } from '~/stores/profile'
import { useMatch } from '~/stores/match'
import { audio } from '~/services/audio'
import { CARDS, cardId } from '~/game/data/species'

const profile = useProfile()
const match = useMatch()
const router = useRouter()
const hasSave = ref(false)
onMounted(() => { hasSave.value = match.hasSave; profile.rolloverMissions() })

const missionsReady = computed(() => profile.todaysMissions.filter(m => (profile.missions.progress[m.id] ?? 0) >= m.goal && !profile.missions.claimed.includes(m.id)).length)
const items = computed(() => [
  { to: '/play', label: 'Jouer', sub: 'Choisir un mode', icon: 'play' },
  { to: '/match?mode=ai&difficulty=normal', label: 'Partie rapide', sub: 'IA normale, deck actif', icon: 'swords' },
  { to: '/play?tab=ai', label: 'Affronter une IA', sub: 'Facile · Normal · Difficile', icon: 'claw' },
  { to: '/collection', label: 'Collection', sub: `${profile.uniqueOwned}/${CARDS.length} cartes`, icon: 'grid' },
  { to: '/decks', label: 'Création de decks', sub: profile.activeDeck.name, icon: 'deck' },
  { to: '/boosters', label: 'Boosters', sub: profile.freeBoosterAvailable ? 'Booster gratuit disponible' : '100 Ambre', icon: 'pack', badge: profile.freeBoosterAvailable },
  { to: '/missions', label: 'Missions', sub: 'Quotidiennes et succès', icon: 'target', badge: missionsReady.value > 0 },
  { to: '/profile', label: 'Profil', sub: `Niveau ${profile.levelInfo.level} · ${profile.winRate} % victoires`, icon: 'user' },
  { to: '/leaderboard', label: 'Classement', sub: `Cote ${profile.rating}`, icon: 'podium' },
  { to: '/settings', label: 'Paramètres', sub: 'Audio, affichage, sauvegarde', icon: 'gear' },
  { to: '/match?mode=tutorial', label: 'Tutoriel', sub: profile.tutorialDone ? 'Revoir les bases' : '+150 Ambre à la clé', icon: 'info', badge: !profile.tutorialDone },
])
const hero = [cardId('herrerasaurus', 'legendary'), cardId('ankylosaurus', 'legendary'), cardId('herrerasaurus', 'epic')]
function go(to: string) { audio.play('click'); router.push(to) }
</script>

<template>
  <div class="menu">
    <section class="left">
      <div class="logo">
        <svg viewBox="0 0 64 64" width="64" height="64"><path d="M32 3 57 17.5v29L32 61 7 46.5v-29Z" fill="#0B100E" stroke="#D8A84E" stroke-width="2.4" /><path d="M41 22a12 12 0 1 0 2 15h-9v-5h15a17 17 0 1 1-4-14Z" fill="#D8A84E" /></svg>
        <div>
          <h1>Genesis</h1>
          <p>Survival Board</p>
        </div>
      </div>

      <button v-if="hasSave" class="resume stone gold-edge" @click="go('/match?resume=1')">
        <GameIcon name="clock" :size="22" />
        <span><b>Reprendre la partie</b><small>Votre dernière partie a été sauvegardée</small></span>
        <GameIcon name="right" :size="18" />
      </button>

      <nav class="items">
        <button v-for="(it, i) in items" :key="it.to" class="item" :class="{ primary: i === 1 }" :style="{ animationDelay: `${i * 0.04}s` }" @click="go(it.to)" @mouseenter="audio.play('hover')">
          <GameIcon :name="it.icon" :size="20" />
          <span class="txt"><b>{{ it.label }}</b><small>{{ it.sub }}</small></span>
          <i v-if="it.badge" class="dot" />
        </button>
      </nav>
    </section>

    <section class="right">
      <div class="profile stone">
        <PlayerAvatar emblem="egg" :size="54" :level="profile.levelInfo.level" />
        <div class="pinfo">
          <strong>{{ profile.name }}</strong>
          <div class="bar" style="--c: #D8A84E"><i :style="{ width: (profile.levelInfo.into / profile.levelInfo.needed) * 100 + '%' }" /></div>
          <small>{{ profile.levelInfo.into }}/{{ profile.levelInfo.needed }} XP</small>
        </div>
        <span class="amber"><GameIcon name="amber" :size="20" />{{ profile.amber }}</span>
      </div>
      <div class="fan">
        <div v-for="(c, i) in hero" :key="c" class="hc" :style="{ '--i': i - 1 }"><GameCard :card-id="c" /></div>
      </div>
      <button class="btn big quick" @click="go('/match?mode=ai&difficulty=normal')"><GameIcon name="swords" :size="22" />Partie rapide</button>
      <p class="tag">Deux meutes. Une île. Survivre, dominer, chasser.</p>
      <NuxtLink to="/wiki" class="rules-link"><GameIcon name="info" :size="15" />Règles du jeu et wiki</NuxtLink>
    </section>
    <footer>Projet de fans non officiel · illustrations des cartes : création originale du propriétaire du projet</footer>
  </div>
</template>

<style scoped>
.menu { position: relative; min-height: 100dvh; display: grid; grid-template-columns: minmax(320px, 470px) 1fr; gap: 30px; padding: clamp(18px, 4vh, 44px) clamp(16px, 5vw, 70px) 50px }
.logo { display: flex; align-items: center; gap: 16px; margin-bottom: 26px; animation: in .8s both }
.logo h1 { font-size: clamp(56px, 8vw, 96px); letter-spacing: .14em; color: var(--ivory); text-shadow: 0 6px 30px #000 }
.logo p { margin: 4px 0 0; font: 700 13px 'DM Sans'; letter-spacing: .5em; text-transform: uppercase; color: var(--gold) }
.resume { display: flex; align-items: center; gap: 12px; width: 100%; padding: 14px 16px; margin-bottom: 14px; border: 0; color: var(--gold); text-align: left; animation: in .6s both }
.resume span { flex: 1; display: flex; flex-direction: column }
.resume b { font: 700 19px 'Barlow Condensed'; letter-spacing: .08em; text-transform: uppercase; color: var(--ivory) }
.resume small { color: var(--muted); font-size: 12px }
.items { display: flex; flex-direction: column; gap: 4px }
.item { position: relative; display: flex; align-items: center; gap: 14px; padding: 10px 16px; background: linear-gradient(90deg, #0b100ecc, #0b100e44); border: 0; border-left: 2px solid transparent; color: var(--gold); text-align: left; animation: in .5s both; transition: background .2s, border-color .2s, padding .2s }
.item:hover { background: linear-gradient(90deg, #D8A84E26, transparent); border-left-color: var(--gold); padding-left: 22px }
.item .txt { display: flex; flex-direction: column; line-height: 1.15 }
.item b { font: 700 21px 'Barlow Condensed'; letter-spacing: .1em; text-transform: uppercase; color: var(--ivory) }
.item small { font-size: 12px; color: var(--muted) }
.item.primary b { color: #f6d68a }
.dot { position: absolute; left: 6px; top: 50%; width: 7px; height: 7px; translate: 0 -50%; background: #38B982; transform: rotate(45deg); box-shadow: 0 0 10px #38B982 }
.right { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 26px }
.profile { align-self: flex-end; display: flex; align-items: center; gap: 14px; padding: 10px 16px }
.pinfo strong { font: 700 18px 'Barlow Condensed'; letter-spacing: .08em; text-transform: uppercase }
.pinfo .bar { width: 150px; margin: 4px 0 2px }
.pinfo small { font-size: 11px; color: var(--muted) }
.amber { display: inline-flex; align-items: center; gap: 6px; font: 800 22px 'Barlow Condensed'; color: #f0b84e }
.fan { position: relative; width: min(560px, 90%); height: clamp(260px, 42vh, 420px); display: flex; justify-content: center; align-items: center; perspective: 1000px }
.hc { position: absolute; width: clamp(150px, 15vw, 220px); transform: translateX(calc(var(--i) * 72%)) rotate(calc(var(--i) * 9deg)) translateY(calc(var(--i) * var(--i) * 14px)); animation: float 6s ease-in-out infinite; animation-delay: calc(var(--i) * -1.5s) }
.hc:nth-child(2) { z-index: 2; width: clamp(170px, 17vw, 250px) }
@keyframes float { 50% { translate: 0 -12px } }
.quick { animation: in .9s .2s both }
.tag { margin: 0; color: #c9cdbf; letter-spacing: .1em; font-size: 14px }
footer { position: absolute; bottom: 12px; left: 0; right: 0; text-align: center; font-size: 11px; color: #6f7b73 }
@keyframes in { from { opacity: 0; transform: translateX(-18px) } }
@media (max-width: 900px) {
  .menu { grid-template-columns: 1fr }
  .right { order: -1; gap: 14px }
  .profile { align-self: stretch; justify-content: space-between }
  .fan { height: 220px }
  .hc { width: 120px } .hc:nth-child(2) { width: 140px }
  .logo { margin-bottom: 14px }
}
.rules-link { display: inline-flex; gap: 7px; align-items: center; margin-top: 10px; color: var(--gold); font: 700 13px 'Barlow Condensed'; letter-spacing: .14em; text-transform: uppercase; text-decoration: none; border-bottom: 1px solid #D8A84E55; padding-bottom: 3px }
.rules-link:hover { color: var(--ivory); border-color: var(--ivory) }
</style>
