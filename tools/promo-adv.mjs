// 投稿用の横長スクショ（1920x1080）: 泥掘り・橋を渡る・りんごを持ち帰る・洞窟・きしむ橋
import '../mute-auto.mjs'
import { chromium } from 'playwright'
const OUT = process.argv[2] || 'promo/app-dev'
const b = await chromium.launch(), errs = []
async function page() {
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, locale: 'ja-JP' }), p = await ctx.newPage()
  p.on('pageerror', e => errs.push(e.message)); await p.goto('http://localhost:5391/adv.html?shot=1&sample=1'); await p.waitForFunction('window.__advReady', null, { timeout: 60000 })
  await p.evaluate(() => { document.getElementById('hint').style.display = 'none'; adv.cam.dist = 12.5 }); await p.waitForTimeout(1500); return p
}
const until = async (p, fn, ms = 40000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn)) return true; await p.waitForTimeout(150) } return false }
const ONLY = process.argv.slice(3)
let p
if (!ONLY.length) {
// 1 泥を掘る
p = await page()
await p.evaluate(() => adv.goTo(adv.V(adv.MUD.x + 0.3, 0, adv.MUD.z - 0.2)))
await until(p, () => adv.clay > 1.2); await p.screenshot({ path: OUT + '/1-dig.png' })
// 2 橋を渡る → 3 りんごを持ち帰る
await p.evaluate(() => { adv.clay = 8; adv.build(adv.V(-0.3, 0, -0.6), adv.V(3.5, 0, -0.6), 1); adv.goTo(adv.V(4.3, 0, -0.9)) })
console.log('cross', await until(p, () => adv.party.some(P => P.x > 1.2 && P.x < 2.0 && adv.onBridge && adv.bridgeUnder(P, 0.1))))
await p.screenshot({ path: OUT + '/2-bridge.png' })
await until(p, () => adv.party.every(P => P.x > 3), 30000); await p.evaluate(() => { adv.hunger = 0.25; adv.select(null); adv.explore() })
console.log('carry', await until(p, () => adv.party.some(P => P.explore && P.explore.got && P.x < 3.2), 50000))
await p.screenshot({ path: OUT + '/3-carry.png' }); await p.close()
}
// 4 洞窟（小さい子を連れて入る）
p = await page()
await p.evaluate(() => { const small = adv.roster.find(P => adv.fits(P)); if (small && !adv.party.includes(small)) { adv.select(small); adv.swapBtn() } })
await p.waitForTimeout(1500); await p.evaluate(() => adv.goTo(adv.V(adv.ROOM.x, 0, adv.ROOM.z)))
console.log('cave', await until(p, () => adv.party.some(P => adv.inCave(P)), 120000)); await p.evaluate(() => { adv.cam.pitch = 1.0; adv.cam.dist = 9.5 }); await p.waitForTimeout(2500)
await p.screenshot({ path: OUT + '/4-cave.png' }); await p.close()
// 5 細い橋がきしむ
p = await page()
await p.evaluate(() => { adv.clay = 8; adv.build(adv.V(-0.3, 0, -0.6), adv.V(3.5, 0, -0.6), 0); adv.clay = 3; adv.party.forEach((P, i) => { P.at(1.4 + i * 0.6, -0.6); P.order = null }) })
console.log('creak', await until(p, () => adv.bridges[0] && adv.bridges[0].crackShown >= 5, 40000))
await p.screenshot({ path: OUT + '/5-creak.png' }); await p.close()
console.log('errs', JSON.stringify(errs.slice(0, 4))); await b.close()
