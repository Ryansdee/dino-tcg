/**
 * Protocole de test du skill game-dev (references/testing-protocol.md) appliqué au niveau /dev.
 * Usage (serveur `npm run dev` lancé) :
 *   node tests/dev-scenes.mjs <dossier-captures> [scène|all] [largeur] [hauteur] [touch]
 * Pour chaque scène : charge /dev?scene=…, joue les vraies entrées (clics, clavier), capture avant/après,
 * lit la console, vérifie le comportement attendu sur l'état du jeu. Code de sortie 1 si un test échoue.
 */
import { chromium } from '@playwright/test'

const [out = '.', only = 'all', W = '1440', H = '900', touch = ''] = process.argv.slice(2)
const BASE = process.env.BASE || 'http://localhost:3000'
const isTouch = touch === 'touch'

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: +W, height: +H }, hasTouch: isTouch, isMobile: isTouch })
// BOARD=2d pour tester le plateau SVG (3D par défaut)
await ctx.addInitScript(board3d => {
  // animations rapides pour les tests
  localStorage.setItem('genesis-settings-v1', JSON.stringify({ animationSpeed: 4, confirmMoves: true, music: 0, sfx: 0.2, ambience: 0, board3d }))
}, process.env.BOARD !== '2d')
const page = await ctx.newPage()
let errors = []
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`) })
page.on('pageerror', e => errors.push('pageerror: ' + e.message))

const state = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__match.game)))
const view = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__match.view)))
const unitAt = (s, q, r) => Object.values(s.units).find(u => u.pos.q === q && u.pos.r === r)
const wait = ms => page.waitForTimeout(ms)
async function tapOrClick(x, y) { if (isTouch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y) }
async function hex(q, r) {
  const el = page.locator(`[data-hex="${q},${r}"]`).first()
  // attendre que la caméra (recadrage animé) soit immobile
  let b = await el.boundingBox(), prev = null
  for (let i = 0; i < 20 && b && (!prev || Math.abs(prev.x - b.x) + Math.abs(prev.y - b.y) > 0.5); i++) { prev = b; await wait(80); b = await el.boundingBox() }
  if (!b) throw new Error(`case ${q},${r} introuvable`)
  if (!isTouch) await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await wait(120)
  await tapOrClick(b.x + b.width / 2, b.y + b.height / 2)
  await wait(250)
}
/** Touche/clique la partie visible d'une carte de la main (les cartes de l'éventail se chevauchent). */
async function pickCard(i = 0) {
  const b = await page.locator('.slot').nth(i).boundingBox()
  await tapOrClick(b.x + Math.min(14, b.width * 0.2), b.y + b.height * 0.3); await wait(300)
}
/** Glisse une carte sur une case : souris sur ordinateur, vrais événements tactiles (CDP) sur mobile. */
async function dragCard(i, q, r, label) {
  const c = await page.locator('.slot').nth(i).boundingBox()
  const t = await page.locator(`[data-hex="${q},${r}"]`).first().boundingBox()
  const from = { x: c.x + Math.min(14, c.width * 0.2), y: c.y + c.height * 0.3 }
  const to = { x: t.x + t.width / 2, y: t.y + t.height / 2 }
  const pt = k => ({ x: from.x + (to.x - from.x) * k / 12, y: from.y + (to.y - from.y) * k / 12 })
  if (isTouch) {
    const cdp = await page.context().newCDPSession(page)
    const send = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] })
    await send('touchStart', from)
    for (let k = 1; k <= 12; k++) { await send('touchMove', pt(k)); await wait(16) }
    await shot('deploy', label)
    await send('touchEnd'); await cdp.detach()
  } else {
    await page.mouse.move(from.x, from.y); await page.mouse.down()
    for (let k = 1; k <= 12; k++) await page.mouse.move(pt(k).x, pt(k).y)
    await shot('deploy', label)
    await page.mouse.up()
  }
  await wait(400)
}
async function confirm() {
  if (isTouch) await page.getByRole('button', { name: /confirmer/i }).first().tap()
  else await page.keyboard.press('Enter')
  await idle()
}
async function idle() {
  await wait(200)
  await page.waitForFunction(() => !window.__match.busy, null, { timeout: 30000 })
  await wait(300)
}
async function myTurn() {
  await page.waitForFunction(() => { const m = window.__match; return m.game.phase === 'ended' || (m.isMyTurn && !m.busy) }, null, { timeout: 90000 })
  await wait(600)
}
async function button(name) { await page.getByRole('button', { name }).first().click(); await wait(250) }
async function shot(id, tag) { await page.screenshot({ path: `${out}/dev-${id}-${tag}-${W}.png` }) }
function expect(cond, msg) { if (!cond) throw new Error(msg) }

const TESTS = {
  async board() {
    const s = await state()
    const cells = Object.values(s.cells)
    expect(cells.length === 61, `61 cases attendues, ${cells.length}`)
    const sym = cells.every(c => { const m = s.cells[`${-c.q},${-c.r}`]; return m && m.biome === c.biome })
    expect(sym, 'île non symétrique')
    const img0 = await page.screenshot()
    await page.locator('[title="Zoom avant"]').click(); await page.locator('[title="Zoom avant"]').click(); await wait(500)
    await shot('board', 'zoomed')
    expect(Buffer.compare(img0, await page.screenshot()) !== 0, 'le zoom ne change rien à l\'écran')
    await page.locator('[title="Recentrer"]').click(); await wait(400)
    await page.goto(`${BASE}/dev?scene=board&seed=AUTRE1`); await page.waitForSelector('[data-testid=dev-readout]'); await wait(1200)
    const s2 = await state()
    expect(JSON.stringify(s2.cells) !== JSON.stringify(s.cells), 'une autre graine doit donner une autre île')
    return '61 cases, symétrie OK, autre graine = autre île'
  },
  async deploy() {
    const before = await state()
    await pickCard(0)
    await shot('deploy', 'selected')
    await hex(-2, 3); await confirm()
    let s = await state()
    expect(Object.values(s.units).filter(u => u.owner === 0).length === 4, 'le 4e dinosaure doit être déployé')
    expect(s.players[0].energy < before.players[0].energy, 'énergie non débitée')
    // second déploiement par glisser-déposer
    await dragCard(0, -1, 3, 'dragging')
    await confirm()
    s = await state()
    expect(Object.values(s.units).filter(u => u.owner === 0).length === 5, '5 dinosaures attendus')
    const poor = await page.locator('.slot.poor').count()
    const slots = await page.locator('.slot').count()
    expect(poor === slots, `limite de 5 : toutes les cartes doivent être injouables (${poor}/${slots})`)
    return `clic + glisser-déposer, énergie ${before.players[0].energy} → ${s.players[0].energy}, limite 5 respectée`
  },
  async movement() {
    await hex(0, 2)
    const zb = await page.locator('[data-hex="0,0"]').first().boundingBox()
    await page.mouse.move(zb.x + zb.width / 2, zb.y + zb.height / 2); await wait(400)
    await shot('movement', 'path')
    await hex(0, 0); await confirm()
    const s = await state()
    const u = unitAt(s, 0, 0)
    expect(u && u.cardId.startsWith('herrerasaurus'), 'Herrerasaurus attendu en 0,0 (rivière 2 + 1 = 3)')
    expect(u.ap === 1 && u.stamina === 85, `PA 1 / endurance 85 (3 points × 5 %) attendus (${u?.ap}/${u?.stamina})`)
    return `déplacé en 0,0 à travers la rivière (coût 3), PA ${u.ap}, endurance ${u.stamina}`
  },
  async combat() {
    await hex(0, 1); await hex(1, 0)
    const notes = await page.evaluate(() => [...window.__match.pending.lines.map(l => l.text), ...window.__match.pending.notes].join(' | '))
    expect(/Encerclement/.test(notes) && /Hauteur/.test(notes), `aperçu sans bonus : ${notes}`)
    await shot('combat', 'preview')
    await confirm()
    const s = await state()
    const t = unitAt(s, 1, 0), a = unitAt(s, 0, 1)
    expect(t.hp === 5, `cible à 5 PV attendue (${t.hp})`)
    expect(a.hp === 9, `riposte 1 attendue : floor(4×0,5)=2 × (1 − armure 23 % − montagne 15 %) (${a.hp}/10)`)
    await hex(1, 0)
    const again = await page.evaluate(() => !!window.__match.pending)
    expect(!again, 'une seconde attaque ne doit pas être proposée')
    return `aperçu « ${notes} » ; cible 10 → ${t.hp}, riposte ${10 - a.hp}`
  },
  async 'tail-strike'() {
    await hex(0, 1); await button(/Coup de queue/); await hex(1, 0)
    await shot('tail-strike', 'preview')
    await confirm()
    const s = await state()
    const pushed = Object.values(s.units).find(u => u.owner === 1)
    expect(pushed && pushed.pos.q === 2 && pushed.pos.r === -1, 'cible repoussée en 2,-1 attendue')
    expect(pushed.hp === 3, `8 − round(4×1,5×0,8)=3 attendu (${pushed.hp})`)
    expect(unitAt(s, 0, 1).hp === 10, 'pas de riposte')
    return `5 dégâts, repoussée sur la lave en 2,-1, recharge ${unitAt(s, 0, 1).cooldown}`
  },
  async ambush() {
    await hex(0, 1); await button(/Embuscade/); await hex(0, -2)
    await shot('ambush', 'preview')
    await confirm()
    const s = await state()
    const t = Object.values(s.units).find(u => u.owner === 1)
    const me = Object.values(s.units).find(u => u.owner === 0)
    expect(Math.max(Math.abs(me.pos.q - t.pos.q), Math.abs(me.pos.r - t.pos.r), Math.abs(me.pos.q + me.pos.r - t.pos.q - t.pos.r)) === 1, 'doit atterrir au contact')
    expect(t.hp === 3 && t.statuses.some(x => x.id === 'bleeding'), `cible 3 PV + saignement attendus (${t.hp}, ${JSON.stringify(t.statuses)})`)
    return `bond au contact, cible 8 → 3 PV, saignement`
  },
  async pounce() {
    await hex(0, 1); await button(/Bond prédateur/); await hex(0, -2)
    const notes = await page.evaluate(() => window.__match.pending.notes.join(' | ') + ' | ' + window.__match.pending.lines.map(l => l.text).join(' | '))
    await shot('pounce', 'preview')
    await confirm()
    const s = await state()
    const t = Object.values(s.units).find(u => u.owner === 1)
    expect(t.hp < 16 && t.statuses.some(x => x.id === 'bleeding'), `dégâts + saignement malgré Cuir épais attendus (${t.hp})`)
    return `aperçu « ${notes} » ; Ankylosaurus légendaire 16 → ${t.hp}, saignement`
  },
  async survival() {
    await hex(-1, 2); await button(/Se nourrir/); await confirm()
    await hex(1, 2); await button(/Boire/); await confirm()
    await hex(-2, 1); await button(/Se nourrir/); await confirm()
    let s = await state()
    expect(unitAt(s, -1, 2).hunger === 65 && unitAt(s, -1, 2).hp === 7, 'herbivore : faim 65, PV 7')
    expect(unitAt(s, 1, 2).thirst === 65, 'boire : 65')
    expect(unitAt(s, -2, 1).hunger === 90, 'carcasse : 90')
    await shot('survival', 'after-actions')
    await page.keyboard.press('e'); await myTurn()
    s = await state()
    const starving = unitAt(s, 2, 1)
    expect(starving && starving.hp === 3, `−1 PV de famine attendu (${starving?.hp})`)
    return 'manger +45/+60 et +1 PV, boire +50, famine −1 PV au tour suivant'
  },
  async fog() {
    let v = await view()
    const seen = Object.values(v.units).filter(u => u.owner === 1).map(u => `${u.pos.q},${u.pos.r}`)
    expect(!seen.includes('-1,0'), 'Herrerasaurus en forêt doit être caché')
    expect(seen.includes('1,1'), 'Ankylosaurus en plaine visible')
    expect(seen.includes('3,-3'), 'ennemi qui saigne visible (Odeur du sang)')
    await shot('fog', 'hidden')
    await hex(-1, 2); await hex(-1, 1); await confirm()
    v = await view()
    expect(Object.values(v.units).some(u => u.owner === 1 && u.pos.q === -1 && u.pos.r === 0), 'au contact, le camouflé doit être révélé')
    return `vus avant : ${seen.join(' ')} ; caché en -1,0 révélé au contact`
  },
  async events() {
    await page.keyboard.press('e'); await myTurn()
    const s = await state()
    expect(s.event.active === 'eruption', `éruption active attendue (${s.event.active})`)
    const a = Object.values(s.units).find(u => u.owner === 0 && u.pos.q === 1 && u.pos.r === 1)
    expect(a && a.hp === 5, `3 dégâts de lave attendus (${a?.hp})`)
    return `éruption active manche ${s.round}, lave 3 dégâts (8 → ${a.hp})`
  },
  async night() {
    await shot('night', 'board')
    const s = await state()
    expect(s.event.active === 'night', `nuit attendue (${s.event.active})`)
    // luminance du centre du plateau, de nuit puis de jour, même cadrage (l'ancienne nuit rendait l'île presque noire)
    const lum = async () => {
      const r = await page.locator('.board-wrap').boundingBox()
      const buf = await page.screenshot({ clip: { x: r.x + r.width * 0.25, y: r.y + r.height * 0.25, width: r.width * 0.5, height: r.height * 0.5 } })
      return page.evaluate(async b64 => {
        const bmp = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob())
        const c = new OffscreenCanvas(bmp.width, bmp.height), x = c.getContext('2d'); x.drawImage(bmp, 0, 0)
        const d = x.getImageData(0, 0, bmp.width, bmp.height).data; let sum = 0
        for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
        return sum / (d.length / 4) / 255
      }, buf.toString('base64'))
    }
    const night = await lum()
    await page.evaluate(() => { const m = window.__match; const g = JSON.parse(JSON.stringify(m.game)); g.event.active = null; m.loadScenario(g, 'night') })
    await wait(600)
    const day = await lum()
    const ratio = night / day
    expect(ratio > 0.55, `nuit trop sombre : ${(ratio * 100).toFixed(0)} % de la luminance du jour`)
    return `nuit à ${(ratio * 100).toFixed(0)} % de la luminance du jour (${(night * 100).toFixed(0)} % / ${(day * 100).toFixed(0)} %)`
  },
  async 'victory-nest'() {
    await hex(2, -3); await hex(2, -4); await confirm(); await wait(800)
    const s = await state()
    expect(s.phase === 'ended' && s.winner === 0 && s.winReason === 'nest', `victoire nid attendue (${s.winReason})`)
    return 'nid détruit → victoire'
  },
  async 'victory-domination'() {
    await hex(0, 0); await button(/Capturer/); await confirm()
    await page.keyboard.press('e'); await wait(1500)
    const s = await state()
    expect(s.phase === 'ended' && s.winner === 0 && s.winReason === 'domination', `victoire domination attendue (${s.winReason}, ${s.players[0].domination})`)
    return `domination ${s.players[0].domination} → victoire`
  },
  async 'victory-extinction'() {
    await hex(0, 1); await hex(1, 0); await confirm(); await wait(800)
    const s = await state()
    expect(s.phase === 'ended' && s.winner === 0 && s.winReason === 'extinction', `victoire extinction attendue (${s.winReason})`)
    return 'dernier ennemi éliminé, plus de cartes → extinction'
  },
  async ai() {
    const before = (await state()).log.length
    await page.keyboard.press('e'); await myTurn()
    const s = await state()
    const aiLog = s.log.slice(before).filter(l => l.player === 1).map(l => l.text)
    expect(aiLog.length > 0, 'l\'IA doit agir')
    return `IA difficile : ${aiLog.length} actions — ${aiLog.slice(0, 3).join(' / ')}`
  },
}

const ids = only === 'all' ? Object.keys(TESTS) : only.split(',')
let failed = 0
for (const id of ids) {
  errors = []
  try {
    await page.goto(`${BASE}/dev?scene=${id}`, { waitUntil: 'networkidle' })
    await page.waitForSelector('[data-testid=dev-readout]', { timeout: 20000 })
    await wait(1200)
    await shot(id, 'before')
    const note = await TESTS[id]()
    await wait(500)
    await shot(id, 'after')
    const errs = errors.filter(e => !/Download the Vue Devtools|\[vite\]|GL Driver Message|GPU stall/.test(e))
    if (errs.length) throw new Error('console : ' + errs.join(' || '))
    console.log(`PASS ${id} — ${note}`)
  } catch (e) {
    failed++
    await shot(id, 'fail').catch(() => {})
    console.log(`FAIL ${id} — ${e.message.split('\n')[0]}`)
  }
}
await browser.close()
process.exit(failed ? 1 : 0)
