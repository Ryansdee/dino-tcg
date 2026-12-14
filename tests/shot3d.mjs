/** Capture du plateau 3D : node tests/shot3d.mjs <dossier> <scène /dev> [W] [H] [nom] */
import { chromium } from '@playwright/test'
const [out = '.', scene = 'board', W = '1440', H = '900', name = scene, focus] = process.argv.slice(2)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await (await browser.newContext({ viewport: { width: +W, height: +H } })).newPage()
const errors = []
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()) })
page.on('pageerror', e => errors.push('pageerror: ' + e.message))
await page.goto(`http://localhost:3000/dev?scene=${scene}`, { waitUntil: 'networkidle' })
await page.waitForFunction(() => window.__board3d?.stats(), null, { timeout: 30000 }).catch(() => {})
await page.waitForTimeout(2500)
if (focus) { const [q, r] = focus.split(',').map(Number); await page.evaluate(([q, r]) => window.__board3d.focus(q, r), [q, r]); await page.waitForTimeout(900) }
const stats = await page.evaluate(() => window.__board3d?.stats() ?? null)
await page.screenshot({ path: `${out}/3d-${name}-${W}.png` })
console.log(JSON.stringify({ scene, stats, errors: errors.filter(e => !/Vue Devtools|\[vite\]|GPU stall|GL Driver/.test(e)) }))
await browser.close()
