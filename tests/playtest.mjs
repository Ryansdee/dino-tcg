/**
 * Phase 6 du skill game-dev : parties complètes dans un vrai navigateur.
 * Le « joueur » demande conseil à l'IA (sur sa vue, brouillard compris) puis exécute
 * chaque décision par l'interface : toucher/cliquer cartes, cases, boutons, Entrée.
 * Toute décision que l'interface ne parvient pas à exécuter est comptée comme bug d'interface.
 *
 *   node tests/playtest.mjs <dossier> <difficulté IA> <conseil joueur> [W] [H] [touch]
 */
import { chromium } from '@playwright/test'

const [out = '.', diff = 'normal', advisor = 'normal', W = '1440', H = '900', touchArg] = process.argv.slice(2)
const isTouch = touchArg === 'touch'
const BASE = process.env.BASE || 'http://localhost:3000'
const MAX_ROUNDS = 30
const tag = `${diff}-${W}${isTouch ? '-touch' : ''}${process.env.BOARD === '2d' ? '-2d' : '-3d'}`

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: +W, height: +H }, hasTouch: isTouch, isMobile: isTouch })
await ctx.addInitScript(board3d => { if (!sessionStorage.getItem('init')) { sessionStorage.setItem('init', '1'); localStorage.clear(); localStorage.setItem('genesis-settings-v1', JSON.stringify({ animationSpeed: 4, confirmMoves: true, board3d })) } }, process.env.BOARD !== '2d')
const page = await ctx.newPage()
const errors = []
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', e => errors.push('pageerror: ' + e.message))
const wait = ms => page.waitForTimeout(ms)
const shot = n => page.screenshot({ path: `${out}/playtest-${tag}-${n}.png` })
const S = () => page.evaluate(() => {
  const m = window.__match, g = m.game
  return g && { round: g.round, current: g.current, phase: g.phase, winner: g.winner, reason: g.winReason ?? g.endReason ?? null, log: g.log.length, sig: JSON.stringify([Object.values(g.units).map(u => [u.id, u.pos, u.hp, u.ap, u.hunger, u.thirst, u.stamina]), g.players.map(p => [p.energy, p.hand.length, p.nestHp]), Object.values(g.cells).filter(c => c.owner != null).length]), busy: m.busy || m.aiThinking, pending: !!m.pending, mine: Object.values(g.units).filter(u => u.owner === 0).length, foes: Object.values(g.units).filter(u => u.owner === 1).length, nests: [g.players[0].nestHp, g.players[1].nestHp], dom: [g.players[0].domination, g.players[1].domination] }
})

async function tapOrClick(x, y) { if (isTouch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y) }
async function box(sel) {
  const el = page.locator(sel).first()
  let b = await el.boundingBox(), prev = null
  for (let i = 0; i < 20 && b && (!prev || Math.abs(prev.x - b.x) + Math.abs(prev.y - b.y) > 0.5); i++) { prev = b; await wait(70); b = await el.boundingBox() }
  return b
}
async function hex(h) {
  const b = await box(`[data-hex="${h.q},${h.r}"]`)
  if (!b) throw new Error(`case ${h.q},${h.r} introuvable`)
  const vh = page.viewportSize().height
  if (b.y + b.height / 2 < 0 || b.y + b.height / 2 > vh) throw new Error(`case ${h.q},${h.r} hors écran`)
  if (!isTouch) await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await wait(60)
  await tapOrClick(b.x + b.width / 2, b.y + b.height / 2); await wait(200)
}
async function confirm() {
  if (isTouch) await page.getByRole('button', { name: /confirmer/i }).first().tap({ timeout: 4000 })
  else await page.keyboard.press('Enter')
}
async function pickCard(uid) {
  // par identifiant : une carte qui vient d'être jouée reste un instant dans le DOM (animation de sortie)
  const b = await box(`.slot[data-uid="${uid}"]:not(.deal-leave-active)`)
  if (!b) throw new Error(`carte ${uid} introuvable dans la main`)
  await tapOrClick(b.x + Math.min(14, b.width * 0.2), b.y + b.height * 0.3); await wait(250)
}
async function select(unitId) {
  const pos = await page.evaluate(id => window.__match.game.units[id].pos, unitId)
  const already = await page.evaluate(id => window.__match.selectedUnitId === id, unitId)
  if (!already) await hex(pos)
}
async function button(re) { const b = page.locator('button.act', { hasText: re }).first(); if (isTouch) await b.tap({ timeout: 4000 }); else await b.click({ timeout: 4000 }); await wait(200) }
async function idle(ms = 30000) {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) { const s = await S(); if (s && !s.busy) return s; await wait(100) }
  throw new Error('animations/IA bloquées > 30 s')
}

const LABEL = { eat: /Se nourrir/, drink: /Boire/, rest: /Se reposer/, capture: /Capturer/ }
async function perform(a) {
  await page.keyboard.press('Escape').catch(() => {}); await wait(80)
  switch (a.type) {
    case 'deploy': await pickCard(a.cardUid); await hex(a.to); break
    case 'move': await select(a.unitId); await hex(a.to); break
    case 'attack': {
      await select(a.unitId)
      const at = await page.evaluate(t => t.kind === 'nest' ? window.__match.game.players[t.player].nest : window.__match.game.units[t.unitId].pos, a.target)
      await hex(at); break
    }
    case 'ability': {
      await select(a.unitId)
      const ab = page.locator('button.act.ability').first(); if (isTouch) await ab.tap({ timeout: 4000 }); else await ab.click({ timeout: 4000 })
      await wait(200)
      const at = await page.evaluate(t => window.__match.game.units[t.unitId].pos, a.target)
      await hex(at); break
    }
    default: await select(a.unitId); await button(LABEL[a.type])
  }
  await confirm()
}

// --------------------------------------------------------------- parcours réel depuis l'accueil
const t0 = Date.now()
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' }); await wait(700)
await page.getByText('Affronter une IA').first().click(); await wait(600)
const D = { easy: /Facile/, normal: /Normal/, hard: /Difficile/ }[diff]
await page.locator('button.diff', { hasText: D }).first().click(); await wait(200)
await shot('0-setup')
await page.getByRole('button', { name: /Lancer la partie/ }).click()
await page.waitForFunction(() => window.__match?.game && window.__ai, null, { timeout: 15000 })
await wait(1500)

const stats = { actions: 0, byType: {}, uiFail: [], turnMs: [], aiMs: [] }
let s = await idle()
let lastShotRound = 0
while (s.phase === 'playing' && s.round <= MAX_ROUNDS) {
  if (s.current !== 0) {
    const a0 = Date.now(); await page.waitForFunction(() => { const m = window.__match; return m.game.phase !== 'playing' || (m.game.current === 0 && !m.busy && !m.aiThinking) }, null, { timeout: 60000 }); stats.aiMs.push(Date.now() - a0)
    s = await idle(); continue
  }
  const turnStart = Date.now(); let guard = 0
  while (guard++ < 20) {
    s = await idle(); if (s.phase !== 'playing' || s.current !== 0) break
    const a = await page.evaluate(d => window.__ai.decide(d), advisor)
    if (a.type === 'endTurn') break
    const before = s.sig
    try {
      await perform(a)
      await idle()
      const after = await S()
      if (after.sig === before && after.phase === 'playing') throw new Error('aucun effet')
      stats.actions++; stats.byType[a.type] = (stats.byType[a.type] ?? 0) + 1
    } catch (e) {
      const diag = await page.evaluate(act => {
        const m = window.__match, g = m.game
        const at = act.to ?? (act.target ? (act.target.kind === 'nest' ? g.players[act.target.player].nest : g.units[act.target.unitId]?.pos) : g.units[act.unitId]?.pos)
        const el = at && document.querySelector(`[data-hex="${at.q},${at.r}"]`)
        const r = el?.getBoundingClientRect(), sheet = document.querySelector('.col-right')?.getBoundingClientRect()
        const top = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        return { at, hexY: r && Math.round(r.top + r.height / 2), sheetTop: sheet && Math.round(sheet.top), topEl: top ? (top.className?.baseVal ?? top.className) + '' : null, error: m.error, pending: m.pending?.title ?? null, selUnit: m.selectedUnitId, selCard: m.selectedCardUid, unitAp: act.unitId ? g.units[act.unitId]?.ap : undefined, energy: g.players[0].energy }
      }, a).catch(() => ({}))
      stats.uiFail.push(`m${s.round} ${a.type}: ${e.message.split('\n')[0]} | ${JSON.stringify(a).slice(0, 140)} | ${JSON.stringify(diag)}`)
      await shot(`uifail-${stats.uiFail.length}`)
      await page.keyboard.press('Escape').catch(() => {})
      await page.evaluate(() => { const m = window.__match; m.pending = null; m.abilityMode = false; m.selectedCardUid = null; m.selectedUnitId = null })
      break
    }
  }
  s = await idle()
  if (s.phase !== 'playing') break
  if (s.round - lastShotRound >= 4) { await shot(`m${s.round}`); lastShotRound = s.round }
  const endBtn = page.getByRole('button', { name: /fin du tour/i }).first()
  if (isTouch) await endBtn.tap(); else await endBtn.click()
  stats.turnMs.push(Date.now() - turnStart)
  const aiStart = Date.now()
  await page.waitForFunction(() => { const m = window.__match; return m.game.phase !== 'playing' || (m.game.current === 0 && !m.busy && !m.aiThinking) }, null, { timeout: 60000 })
  stats.aiMs.push(Date.now() - aiStart)
  s = await idle(60000)
}
await wait(1500)
await shot('end')
const end = await S()
const resultText = await page.locator('.result, [class*=result]').first().innerText().catch(() => '')
const avg = xs => xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0
console.log(JSON.stringify({
  tag, advisor, minutes: +((Date.now() - t0) / 60000).toFixed(1), rounds: end.round, phase: end.phase, winner: end.winner, nests: end.nests, domination: end.dom,
  units: { mine: end.mine, foes: end.foes }, actions: stats.actions, byType: stats.byType, uiFail: stats.uiFail,
  avgPlayerTurnMs: avg(stats.turnMs), avgAiTurnMs: avg(stats.aiMs), maxAiTurnMs: Math.max(0, ...stats.aiMs),
  resultScreen: resultText.replace(/\s+/g, ' ').slice(0, 120), consoleErrors: errors,
}, null, 1))
await browser.close()
process.exit(stats.uiFail.length || errors.length ? 1 : 0)
