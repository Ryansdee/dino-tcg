import { chromium } from '@playwright/test'
const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
await p.goto('http://localhost:3000/wiki', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
await p.fill('input[type=search]', 'riposte'); await p.waitForTimeout(500)
await p.screenshot({ path: process.argv[2] + '/wiki-search.png' }); await b.close()
