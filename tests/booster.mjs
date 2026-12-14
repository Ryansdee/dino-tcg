import { chromium } from '@playwright/test'
const out = process.argv[2]
const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
const errors = []
page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()))
await page.goto('http://localhost:3000/boosters', { waitUntil: 'networkidle' })
await page.waitForTimeout(1500)
await page.getByRole('button', { name: /ouvrir le booster/i }).click()
await page.waitForTimeout(2600)
await page.screenshot({ path: `${out}/booster-1.png` })
const reveal = page.getByRole('button', { name: /tout révéler/i })
if (await reveal.count()) await reveal.click()
await page.waitForTimeout(2200)
await page.screenshot({ path: `${out}/booster-2.png` })
const amber = await page.evaluate(() => JSON.parse(localStorage.getItem('genesis-profile-v2')).amber)
console.log('amber after free booster', amber)
console.log(errors.join('\n') || 'no errors')
await browser.close()
