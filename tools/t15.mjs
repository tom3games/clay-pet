// 口4つ・言語・結果ボタン・道具の幅
import { open } from './lib.mjs'
import { SHAPES } from './shapes.mjs'
const O = process.argv[2], h = await open('mobile'), { p } = h
for (const t of [1, 2, 3, 4]) {
  const s = [...SHAPES.quad, { mouth: [0, 1.0, 0.69, 0, -0.1, 1, t === 1 ? 0.14 : 0.125, t] }]
  await p.evaluate(s => { cp.build(s) }, s); await p.waitForTimeout(300); if (t === 1) await p.screenshot({ path: `${O}/m_edit.png` })
  await p.evaluate(() => cp.birth()); await p.waitForSelector('#post:not([hidden])', { timeout: 60000 }); await p.waitForTimeout(900); if (t % 2) await p.mouse.click(195, 420); await p.waitForTimeout(130); await p.screenshot({ path: `${O}/m_${t}.png` }); if (t < 4) await p.evaluate(() => cp.back())
}
const px = p.context().waitForEvent('page'); await p.evaluate(() => { const o = window.open; window.open = u => { window.__x = u; return null } }); await p.click('#bX'); console.log(decodeURIComponent(await p.evaluate(() => __x))); px.catch(() => {})
await p.click('#bBook'); await p.locator('#shelf button').first().click(); await p.waitForFunction(() => cp.mode === 'park' && cp.pets.length); await p.waitForTimeout(3000); console.log('口が残る', await p.evaluate(() => cp.pets[0].c.eyes.filter(e => e.e.m).length)); await p.screenshot({ path: `${O}/m_park.png` })
console.log(h.errs); await h.b.close()
for (const l of ['ja', 'en', 'ko']) { const h = await open('mobile', '&lang=' + l), p = h.p; await p.setViewportSize({ width: 360, height: 640 }); await p.waitForTimeout(400); await p.screenshot({ path: `${O}/l_${l}.png` }); console.log(l, await p.evaluate(() => [...document.querySelectorAll('#tools button')].filter(b => b.querySelector('span').scrollWidth > b.clientWidth + 1).map(b => b.textContent))); await h.b.close() }
