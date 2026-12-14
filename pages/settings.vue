<script setup lang="ts">
import { useSettings } from '~/stores/settings'
import { useProfile } from '~/stores/profile'
import { downloadJson } from '~/services/persistence'

const s = useSettings()
const profile = useProfile()
const confirmReset = ref(false)
const name = ref(profile.name)
function saveName() {
  const n = name.value.trim().slice(0, 20) || 'Survivant'
  profile.name = n; s.playerName = n
  profile.persist(); s.persist()
}
function reset() { profile.resetAll(); confirmReset.value = false; name.value = profile.name }
</script>

<template>
  <div class="page">
    <div class="page-head"><div><div class="eyebrow">Options</div><h1>Paramètres</h1></div></div>
    <div class="cols">
      <section class="stone box">
        <h2>Audio</h2>
        <p class="muted">Sons et musique originaux, générés en temps réel.</p>
        <AudioSettings />
      </section>
      <section class="stone box">
        <h2>Jeu</h2>
        <label class="row">Nom du joueur <span class="inline"><input v-model="name" class="field" maxlength="20"><button class="btn small" @click="saveName">OK</button></span></label>
        <label class="check"><input v-model="s.confirmMoves" type="checkbox" @change="s.persist()"> Confirmer les déplacements et déploiements (recommandé)</label>
        <label class="row">Vitesse d'animation
          <select v-model.number="s.animationSpeed" class="field" @change="s.persist()"><option :value="0.75">Lente</option><option :value="1">Normale</option><option :value="1.6">Rapide</option><option :value="2.5">Très rapide</option></select>
        </label>
        <label class="check"><input v-model="s.reducedMotion" type="checkbox" @change="s.persist()"> Réduire les animations</label>
        <label class="check"><input v-model="s.board3d" type="checkbox" @change="s.persist()"> Plateau en 3D (décocher pour le plateau 2D, plus léger)</label>
      </section>
      <section class="stone box">
        <h2>Sauvegarde</h2>
        <p class="muted">Tout est enregistré localement dans ce navigateur. L'ancienne collection de la démo a été conservée et fusionnée.</p>
        <button class="btn ghost small" @click="downloadJson('genesis-sauvegarde.json', profile.$state)"><GameIcon name="download" :size="15" />Exporter ma progression</button>
        <button v-if="!confirmReset" class="btn ghost small" @click="confirmReset = true">Réinitialiser la progression</button>
        <div v-else class="danger-zone">
          <p>Collection, decks, Ambre et statistiques seront remis à zéro.</p>
          <button class="btn danger small" @click="reset">Confirmer la réinitialisation</button>
          <button class="btn ghost small" @click="confirmReset = false">Annuler</button>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px }
.box { padding: 22px; display: flex; flex-direction: column; gap: 14px; align-items: flex-start }
.box h2 { font-size: 30px }
.box p { margin: 0; font-size: 13px }
.row { display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--muted); width: 100% }
.inline { display: flex; gap: 8px }
.inline input { flex: 1 }
.check { display: flex; gap: 9px; align-items: center; font-size: 14px }
.danger-zone { display: flex; flex-direction: column; gap: 8px; padding: 12px; border: 1px solid #C8494966 }
</style>
