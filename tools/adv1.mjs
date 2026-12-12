import '../mute-auto.mjs'
import { chromium } from 'playwright'
const OUT = process.argv[2] || '.'
const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'ja-JP' })
const p = await ctx.newPage(), errs = []
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) }); p.on('pageerror', e => errs.push('PAGEERR ' + e.message))
await p.goto('http://localhost:5391/adv.html?shot=1&sample=1'); await p.waitForFunction('window.__advReady', null, { timeout: 30000 }); await p.waitForTimeout(2500)
const info = await p.evaluate(() => adv.party.map(P => ({ x: +P.x.toFixed(2), z: +P.z.toFixed(2), s: +P.s.toFixed(2), Rb: +P.c.d.Rb.toFixed(2), len: +(P.c.d.lenMean || 0).toFixed(2), H: P.c.d.H, wade: adv.canWade(P), mode: P.c.d.mode })))
console.log('pets', JSON.stringify(info))
await p.screenshot({ path: OUT + '/a0.png' })
// 1) 橋なしでピン → 岸で止まるか
await p.evaluate(() => adv.goTo(adv.V(4.2, 0, -0.8))); await p.waitForTimeout(9000)
console.log('nobridge', JSON.stringify(await p.evaluate(() => adv.party.map(P => [+P.x.toFixed(2), +P.z.toFixed(2), +P.el.toFixed(2), !!P.wet]))))
await p.screenshot({ path: OUT + '/a1.png' })
// 2) 中くらいの橋 → 渡れるか
await p.evaluate(() => { adv.clay = 8; adv.build(adv.V(-0.3, 0, -0.6), adv.V(3.5, 0, -0.6), 1) })
await p.waitForTimeout(500)
console.log('bridge', JSON.stringify(await p.evaluate(() => adv.bridges.map(b => ({ full: b.full, len: +b.len.toFixed(2), span: +b.span.toFixed(2), w: b.w })))), 'clay', await p.evaluate(() => adv.clay.toFixed(2)))
await p.evaluate(() => adv.goTo(adv.V(4.2, 0, -0.8)))
let mx = 0; for (let i = 0; i < 24; i++) { await p.waitForTimeout(500); const r = await p.evaluate(() => [adv.party.map(P => [+P.x.toFixed(2), +P.el.toFixed(2), !!P.wet]), +adv.bridges[0].sag.toFixed(3)]); if (i % 3 === 0) console.log('t', i / 2, JSON.stringify(r)); if (i === 9) await p.screenshot({ path: OUT + '/a2.png' }) }
await p.screenshot({ path: OUT + '/a3.png' })
// 3) 探索: 戻って巣に持ち帰るか
await p.evaluate(() => { adv.hunger = 0.2 }); await p.evaluate(() => adv.explore())
for (let i = 0; i < 30; i++) { await p.waitForTimeout(1000); const r = await p.evaluate(() => [adv.party.map(P => [+P.x.toFixed(1), +P.z.toFixed(1), P.explore ? (P.explore.got ? 'back' : 'go') : '-', !!P.wet]), +adv.hunger.toFixed(2)]); if (i % 4 === 0) console.log('ex', i, JSON.stringify(r)); if (i === 12) await p.screenshot({ path: OUT + '/a4.png' }) }
console.log('errs', JSON.stringify(errs.slice(0, 8)))
await b.close()
