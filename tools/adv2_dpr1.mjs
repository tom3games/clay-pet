import '../mute-auto.mjs'
import { chromium } from 'playwright'
const OUT = process.argv[2] || '.'
const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' })
const errs = []
async function fresh() { const p = await ctx.newPage(); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) }); p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); await p.goto('http://localhost:5391/adv.html?shot=1&sample=1'); await p.waitForFunction('window.__advReady', null, { timeout: 30000 }); await p.waitForTimeout(1500); return p }
const st = p => p.evaluate(() => adv.party.map(P => [+P.x.toFixed(1), +P.el.toFixed(2), !!P.wet, +(P.wob || 0).toFixed(2)]))
// A) 中くらいの橋・ピンで2匹とも渡るか
let p = await fresh()
await p.evaluate(() => { adv.clay = 8; adv.build(adv.V(-0.3, 0, -0.6), adv.V(3.5, 0, -0.6), 1); adv.goTo(adv.V(4.3, 0, -0.9)) })
let dunks = 0, maxSag = 0
for (let i = 0; i < 240; i++) { await p.waitForTimeout(500); const r = await st(p); if (r.every(x => x[0] > 3.8)) break; dunks += r.filter(x => x[2]).length ? 1 : 0; maxSag = Math.max(maxSag, await p.evaluate(() => adv.bridges[0] ? adv.bridges[0].sag : 0)); if (i === 12) await p.screenshot({ path: OUT + '/b1.png' }) }
console.log('A medium', JSON.stringify(await st(p)), 'swimFrames', dunks, 'maxSag', maxSag.toFixed(3))
await p.close()
// B) 細い橋・助けない → ぐらついて落ちる？
p = await fresh()
await p.evaluate(() => { adv.clay = 8; adv.build(adv.V(-0.3, 0, -0.6), adv.V(3.5, 0, -0.6), 0); adv.goTo(adv.V(4.3, 0, -0.9)) })
let wob = 0, sw = 0, snap = 0; for (let i = 0; i < 500; i++) { await p.waitForTimeout(300); const r = await st(p); if (r.every(x => x[0] > 3.8 || x[2])) break; if (r.some(x => x[3] > 0)) wob++; if (r.some(x => x[2])) sw++; if (await p.evaluate(() => adv.bridges[0] && (adv.bridges[0].snap || adv.bridges[0].strain > 0))) snap++; if (wob === 1 && i < 40) {} }
console.log('B thin nohelp', JSON.stringify(await st(p)), 'wobFrames', wob, 'swimFrames', sw, 'strainFrames', snap)
await p.screenshot({ path: OUT + '/b2.png' }); await p.close()
// C) 細い橋・ぐらついたらタップで支える・きしんだら橋をタップ
p = await fresh()
await p.evaluate(() => { adv.clay = 8; adv.build(adv.V(-0.3, 0, -0.6), adv.V(3.5, 0, -0.6), 0); adv.clay = 8; adv.goTo(adv.V(4.3, 0, -0.9)) })
let helped = 0, thick = 0; sw = 0
for (let i = 0; i < 600; i++) {
  await p.waitForTimeout(150)
  const r = await p.evaluate(() => { const out = []; for (const P of adv.party) if (P.wob > 0) { const v = adv.V(P.x, P.el + 0.6, P.z).project(adv.camera); out.push(['pet', (v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]) } const B = adv.bridges[0]; if (B && B.strain > 0.2) { const v = adv.V((B.a.x + B.b.x) / 2, 0.1, (B.a.z + B.b.z) / 2).project(adv.camera); out.push(['br', (v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]) } return out })
  for (const [k, x, y] of r) { await p.evaluate(([x, y]) => adv.tap(x, y), [x, y]); if (k === 'pet') helped++; else thick++ }
  const q = await st(p); if (q.some(x => x[2])) sw++; if (q.every(x => x[0] > 3.8 || x[2])) break
}
console.log('C help', JSON.stringify(await st(p)), 'steadied', helped, 'bridgeTaps', thick, 'w', await p.evaluate(() => adv.bridges[0] && adv.bridges[0].w.toFixed(2)), 'swimFrames', sw)
await p.screenshot({ path: OUT + '/b3.png' }); await p.close()
console.log('errs', JSON.stringify(errs.slice(0, 6)))
await b.close()
