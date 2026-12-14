import { chromium } from '@playwright/test'
const out = process.argv[2]
const w = Number(process.argv[3] || 1600), h = Number(process.argv[4] || 900)
const rounds = Number(process.argv[5] || 5)
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
const errors = []
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', e => errors.push('pageerror: ' + e.message))
await page.goto('http://localhost:3000/match?mode=ai&difficulty=normal&seed=MID7', { waitUntil: 'networkidle' })
await page.waitForTimeout(2000)
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('genesis-settings-v1') || '{}'); s.animationSpeed = 4; localStorage.setItem('genesis-settings-v1', JSON.stringify(s)) })
for (let i = 0; i < rounds * 2 + 1; i++) {
  await page.evaluate(async () => {
    const m = window.__match
    if (m.isMyTurn && !m.busy) await m.runAi()
  })
  await page.waitForFunction(() => { const m = window.__match; return (m.isMyTurn && !m.busy) || m.game.phase === 'ended' }, null, { timeout: 120000 })
  if (await page.evaluate(() => window.__match.game.phase === 'ended')) break
}
await page.waitForTimeout(1500)
// select one of my units with an attack target if any
const sel = await page.evaluate(() => {
  const m = window.__match
  const mine = Object.values(m.view.units).filter(u => u.owner === m.perspective)
  const enemies = Object.values(m.view.units).filter(u => u.owner !== m.perspective)
  const near = mine.find(u => enemies.some(e => Math.max(Math.abs(e.pos.q - u.pos.q), Math.abs(e.pos.r - u.pos.r), Math.abs(e.pos.q + e.pos.r - u.pos.q - u.pos.r)) <= 2)) ?? mine[0]
  if (near) m.selectUnit(near.id)
  return { round: m.game.round, mine: mine.length, enemies: enemies.length, phase: m.game.phase, winner: m.game.winner, reason: m.game.winReason, dom: m.game.players.map(p => p.domination), event: m.game.event }
})
console.log(JSON.stringify(sel))
await page.waitForTimeout(800)
await page.screenshot({ path: `${out}/mid-${w}.png` })
console.log(errors.join('\n') || 'no console errors')
await browser.close()
