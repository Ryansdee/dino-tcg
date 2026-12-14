/**
 * Parcours complets (skill game-dev, systèmes 12 à 16) dans un vrai navigateur.
 *   node tests/flows.mjs <dossier-captures> [audio,save,meta,wiki|all]
 */
import { chromium } from '@playwright/test'

const [out = '.', only = 'all'] = process.argv.slice(2)
const BASE = process.env.BASE || 'http://localhost:3000'
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] })

function expect(c, m) { if (!c) throw new Error(m) }

async function fresh() {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('init')) { sessionStorage.setItem('init', '1'); localStorage.setItem('genesis-settings-v1', JSON.stringify({ animationSpeed: 4, confirmMoves: true })) } })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()) })
  page.on('pageerror', e => errors.push('pageerror: ' + e.message))
  return { ctx, page, errors }
}

const FLOWS = {
  async audio({ page }) {
    await page.goto(`${BASE}/dev`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800)
    const chips = page.locator('.sfx .chip')
    const n = await chips.count()
    for (let i = 0; i < n; i++) { await chips.nth(i).click(); await page.waitForTimeout(60) }
    const st = await page.evaluate(() => ({ state: window.__audio.ctx?.state, rate: window.__audio.ctx?.sampleRate }))
    expect(st.state === 'running', `AudioContext attendu « running » (${st.state})`)
    await page.goto(`${BASE}/settings`, { waitUntil: 'networkidle' }); await page.waitForTimeout(600)
    const sliders = await page.locator('input[type=range]').count()
    expect(sliders >= 3, `3 réglages de volume attendus (${sliders})`)
    return `${n} sons joués sans erreur, AudioContext ${st.state} (${st.rate} Hz), ${sliders} curseurs de volume`
  },
  async save({ page }) {
    await page.goto(`${BASE}/match?mode=ai&difficulty=easy&seed=SAVE01`, { waitUntil: 'networkidle' }); await page.waitForTimeout(1500)
    await page.locator('.slot').first().click(); await page.waitForTimeout(300)
    const b = await page.locator('[data-hex="-2,3"]').first().boundingBox()
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(300)
    await page.keyboard.press('Enter'); await page.waitForTimeout(1500)
    const before = await page.evaluate(() => ({ units: Object.keys(window.__match.game.units).length, energy: window.__match.game.players[0].energy, seed: window.__match.game.config.seed }))
    // une scène de dev ne doit pas écraser la sauvegarde
    await page.goto(`${BASE}/dev?scene=combat`, { waitUntil: 'networkidle' }); await page.waitForTimeout(1200)
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800)
    const resumeBtn = page.getByText(/Reprendre/i).first()
    expect(await resumeBtn.count() > 0, 'bouton Reprendre absent de l\'accueil')
    await page.screenshot({ path: `${out}/flow-save-menu.png` })
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(600)
    await page.getByText(/Reprendre/i).first().click(); await page.waitForTimeout(1500)
    const after = await page.evaluate(() => ({ units: Object.keys(window.__match.game.units).length, energy: window.__match.game.players[0].energy, seed: window.__match.game.config.seed, dev: window.__match.devScene }))
    expect(after.seed === 'SAVE01' && after.units === before.units && after.energy === before.energy && !after.dev, `reprise différente : ${JSON.stringify(before)} vs ${JSON.stringify(after)}`)
    await page.screenshot({ path: `${out}/flow-save-resumed.png` })
    return `déploiement, scène dev, rechargement, « Reprendre » → même partie (graine ${after.seed}, ${after.units} unité(s), énergie ${after.energy})`
  },
  async meta({ page }) {
    await page.goto(`${BASE}/boosters`, { waitUntil: 'networkidle' }); await page.waitForTimeout(900)
    const prof0 = await page.evaluate(() => JSON.parse(localStorage.getItem('genesis-profile-v2')))
    const total0 = Object.values(prof0.collection).reduce((a, b) => a + b, 0)
    await page.getByRole('button', { name: /ouvrir le booster/i }).click(); await page.waitForTimeout(2600)
    const reveal = page.getByRole('button', { name: /tout révéler/i }); if (await reveal.count()) await reveal.click()
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `${out}/flow-meta-booster.png` })
    const prof1 = await page.evaluate(() => JSON.parse(localStorage.getItem('genesis-profile-v2')))
    const total1 = Object.values(prof1.collection).reduce((a, b) => a + b, 0)
    expect(total1 === total0 + 5, `+5 cartes attendues (${total0} → ${total1})`)
    // deuxième booster : payant (100 Ambre)
    await page.getByRole('button', { name: /booster suivant/i }).click(); await page.waitForTimeout(800)
    await page.getByRole('button', { name: /ouvrir le booster/i }).click(); await page.waitForTimeout(2600)
    const prof2 = await page.evaluate(() => JSON.parse(localStorage.getItem('genesis-profile-v2')))
    expect(prof2.amber === prof1.amber - 100, `100 Ambre attendus (${prof1.amber} → ${prof2.amber})`)
    // decks : dupliquer la meute originelle et l'enregistrer
    await page.goto(`${BASE}/decks`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800)
    const decks0 = prof2.decks.length
    await page.getByRole('button', { name: /Dupliquer/ }).click(); await page.waitForTimeout(500)
    await page.getByRole('button', { name: /Enregistrer/ }).click(); await page.waitForTimeout(500)
    const prof3 = await page.evaluate(() => JSON.parse(localStorage.getItem('genesis-profile-v2')))
    expect(prof3.decks.length === decks0 + 1, `un deck de plus attendu (${decks0} → ${prof3.decks.length})`)
    await page.goto(`${BASE}/missions`, { waitUntil: 'networkidle' }); await page.waitForTimeout(600)
    const missions = await page.locator('.m').count()
    expect(missions === 3, `3 missions attendues (${missions})`)
    return `booster gratuit +5 cartes, booster payant −100 Ambre, deck dupliqué et enregistré, ${missions} missions`
  },
  async wiki({ page }) {
    await page.goto(`${BASE}/wiki`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800)
    await page.getByRole('button', { name: 'Omniraptor' }).first().click(); await page.waitForTimeout(600)
    expect(await page.locator('h2', { hasText: 'Omniraptor' }).count() === 1, 'fiche Omniraptor absente')
    expect(await page.locator('.cards .cardbtn').count() === 5, '5 cartes attendues sur la fiche')
    await page.fill('input[type=search]', 'lave'); await page.waitForTimeout(400)
    const n = await page.locator('.result').count()
    expect(n >= 2, `résultats « lave » attendus (${n})`)
    await page.locator('.result').first().click(); await page.waitForTimeout(500)
    await page.screenshot({ path: `${out}/flow-wiki.png` })
    return `fiche Omniraptor (5 cartes), recherche « lave » : ${n} résultats, navigation OK`
  },
}

let failed = 0
for (const id of only === 'all' ? Object.keys(FLOWS) : only.split(',')) {
  const env = await fresh()
  try {
    const note = await FLOWS[id](env)
    const errs = env.errors.filter(e => !/Vue Devtools|\[vite\]/.test(e))
    if (errs.length) throw new Error('console : ' + errs.join(' || '))
    console.log(`PASS ${id} — ${note}`)
  } catch (e) {
    failed++
    await env.page.screenshot({ path: `${out}/flow-${id}-fail.png` }).catch(() => {})
    console.log(`FAIL ${id} — ${e.message.split('\n')[0]}`)
  }
  await env.ctx.close()
}
await browser.close()
process.exit(failed ? 1 : 0)
