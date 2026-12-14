import { chromium } from '@playwright/test'
const out = process.argv[2]
const pages = (process.argv[3] || '/').split(',')
const w = Number(process.argv[4] || 1600), h = Number(process.argv[5] || 900)
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: w, height: h } })
const page = await ctx.newPage()
const errors = []
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()) })
page.on('pageerror', e => errors.push('pageerror: ' + e.message))
for (const p of pages) {
  await page.goto((process.env.BASE || 'http://localhost:3000') + p, { waitUntil: 'networkidle' })
  await page.waitForTimeout(3500)
  await page.screenshot({ path: `${out}/${p.replace(/[^a-z0-9]/gi, '_') || 'home'}-${w}.png` })
}
console.log(errors.slice(0, 30).join('\n') || 'no console errors')
await browser.close()
