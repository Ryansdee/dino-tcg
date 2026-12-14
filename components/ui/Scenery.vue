<script setup lang="ts">
/** Layered prehistoric landscape (original SVG), with mouse parallax and atmospheric particles. */
const props = withDefaults(defineProps<{ dim?: boolean; parallax?: boolean }>(), { dim: false, parallax: true })
const mx = ref(0), my = ref(0)
function onMove(e: PointerEvent) {
  if (!props.parallax) return
  mx.value = e.clientX / window.innerWidth - 0.5
  my.value = e.clientY / window.innerHeight - 0.5
}
onMounted(() => window.addEventListener('pointermove', onMove))
onBeforeUnmount(() => window.removeEventListener('pointermove', onMove))
const layer = (depth: number) => ({ transform: `translate(${(-mx.value * depth).toFixed(1)}px, ${(-my.value * depth * 0.5).toFixed(1)}px)` })
const spores = Array.from({ length: 26 }, (_, i) => ({ l: (i * 37) % 100, t: 30 + ((i * 53) % 70), d: (i % 9) * 1.1, s: 7 + (i % 6) * 1.6, z: i % 3 }))
</script>

<template>
  <div class="scenery" :class="{ dim }" aria-hidden="true">
    <div class="sky" />
    <svg class="layer" :style="layer(8)" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
      <defs>
        <linearGradient id="sc-volc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2a26" /><stop offset="1" stop-color="#121613" /></linearGradient>
        <radialGradient id="sc-glow" cx="50%" cy="100%" r="60%"><stop offset="0" stop-color="#ff7a2e" stop-opacity=".55" /><stop offset="1" stop-color="#ff7a2e" stop-opacity="0" /></radialGradient>
      </defs>
      <ellipse cx="1130" cy="300" rx="260" ry="120" fill="url(#sc-glow)" class="volc-glow" />
      <path d="M760 620 1040 312h52l40-30 34 28h48l300 310Z" fill="url(#sc-volc)" />
      <path d="M1040 312h52l40-30 34 28h48l-20 30-50-8-44 14-36-10Z" fill="#ff7a2e" opacity=".35" class="volc-glow" />
      <g class="smoke"><circle cx="1130" cy="250" r="40" /><circle cx="1170" cy="200" r="55" /><circle cx="1120" cy="140" r="70" /></g>
    </svg>
    <svg class="layer" :style="layer(16)" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
      <path d="M0 640c120-60 210-40 330-90s200-30 300 10 220 60 330 20 240-80 360-40 190 50 280 20V900H0Z" fill="#11241b" />
      <g fill="#0f2017">
        <path v-for="i in 18" :key="i" :d="`M${i * 95 - 30} ${640 - (i % 4) * 16}l26-78 26 78Z`" />
      </g>
    </svg>
    <svg class="layer" :style="layer(30)" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
      <path d="M0 740c160-40 260-10 400-50s260 20 420 0 300-60 460-30 220 40 320 30V900H0Z" fill="#0b1a13" />
      <g class="fronds" fill="#0a1711">
        <path d="M80 760c20-120 60-200 140-250-40 70-60 150-70 250Z" />
        <path d="M150 760c10-90 80-170 190-190-80 50-120 120-130 190Z" />
        <path d="M1380 770c-10-110-60-190-150-240 50 70 80 150 90 240Z" />
        <path d="M1460 780c0-90-50-170-150-210 70 60 100 130 100 210Z" />
        <path d="M1500 790c40-130 30-220 0-300 0 90-20 200-40 300Z" />
      </g>
    </svg>
    <svg class="layer front" :style="layer(55)" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
      <path d="M0 830c200-30 380 10 560-10s380-40 560-10 320 20 480 0V900H0Z" fill="#060d0a" />
      <g fill="#050b08" class="sway">
        <path d="M-20 900C40 720 120 620 240 560 150 650 100 760 80 900Z" />
        <path d="M1620 900c-60-180-150-280-270-330 100 90 150 200 170 330Z" />
      </g>
    </svg>
    <div class="mist" />
    <div class="spores"><span v-for="(s, i) in spores" :key="i" :class="'z' + s.z" :style="{ left: s.l + '%', top: s.t + '%', animationDelay: `-${s.d}s`, animationDuration: `${s.s}s` }" /></div>
    <div class="shade" />
  </div>
</template>

<style scoped>
.scenery { position: fixed; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; background: #060a08 }
.sky { position: absolute; inset: 0; background: radial-gradient(ellipse at 70% 30%, #2b3d2a 0%, #142019 35%, #070b09 75%) }
.layer { position: absolute; inset: -40px -60px; width: calc(100% + 120px); height: calc(100% + 80px); transition: transform .6s cubic-bezier(.2, .8, .2, 1) }
.volc-glow { animation: glow 4s ease-in-out infinite }
.smoke circle { fill: #3a3d36; opacity: .35; animation: rise 12s ease-in-out infinite; transform-box: fill-box; transform-origin: center }
.smoke circle:nth-child(2) { animation-delay: -4s } .smoke circle:nth-child(3) { animation-delay: -8s }
.sway { transform-origin: 50% 100%; animation: sway 9s ease-in-out infinite }
.mist { position: absolute; left: -20%; right: -20%; bottom: 8%; height: 34%; background: radial-gradient(ellipse at 30% 60%, #9fb7a622, transparent 60%), radial-gradient(ellipse at 75% 50%, #9fb7a61a, transparent 55%); filter: blur(20px); animation: drift 30s ease-in-out infinite alternate }
.spores span { position: absolute; width: 3px; height: 3px; border-radius: 50%; background: #ffe7a0; box-shadow: 0 0 10px 2px #ffd36a77; opacity: 0; animation: spore linear infinite }
.spores .z1 { width: 2px; height: 2px } .spores .z2 { width: 4px; height: 4px; filter: blur(1px) }
.shade { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 50%, transparent 40%, #000c 100%), linear-gradient(90deg, #000a 0%, transparent 45%) }
.dim .shade { background: radial-gradient(ellipse at 50% 30%, #0006, #000e 90%) }
@keyframes glow { 50% { opacity: .55 } }
@keyframes rise { 0% { transform: translateY(40px) scale(.8); opacity: 0 } 30% { opacity: .35 } 100% { transform: translateY(-120px) scale(1.6); opacity: 0 } }
@keyframes sway { 50% { transform: rotate(1deg) } }
@keyframes drift { to { transform: translateX(10%) } }
@keyframes spore { 0% { opacity: 0; transform: translate(0, 0) } 15% { opacity: .9 } 60% { transform: translate(40px, -80px) } 100% { opacity: 0; transform: translate(10px, -180px) } }
</style>
