// 足音の回数: 足が着いた回数に対して、鳴った回数が「1匹あたり 1秒に約3.5回以下」か（2026-12-12 本人「足音が重なる・足が多い」）
import { open } from './lib.mjs'
import { SHAPES } from './shapes.mjs'
const h = await open('mobile'), { p } = h
const cnt = () => p.evaluate(() => ({ snd: ['step', 'pok', 'plop'].reduce((a, k) => a + (Snd.played[k] || 0), 0), by: { step: Snd.played.step || 0, pok: Snd.played.pok || 0, plop: Snd.played.plop || 0 }, legs: cp.pets.reduce((a, q) => a + q.c.metrics.steps, 0), n: cp.pets.length, mode: cp.mode }))
for (const n of ['hexapod', 'quad', 'tiny']) {
  await p.evaluate(s => { cp.build(s); cp.birth() }, SHAPES[n]); await p.waitForSelector('#post:not([hidden])', { timeout: 60000 })
  await p.click('#bBook'); await p.waitForTimeout(300); await p.locator('#shelf button').first().click(); await p.waitForFunction(() => cp.mode === 'park' && cp.pets.length); await p.click('#scn [data-k=park]'); await p.waitForTimeout(1500)
  const a = await cnt(); await p.waitForTimeout(10000); const b = await cnt()
  const snd = b.snd - a.snd, legs = b.legs - a.legs
  console.log(n, 'pets', b.n, '足が着いた', legs, '鳴った', snd, '1匹1秒', (snd / b.n / 10).toFixed(2), '内訳', JSON.stringify({ step: b.by.step - a.by.step, pok: b.by.pok - a.by.pok, plop: b.by.plop - a.by.plop }))
  await p.evaluate(() => cp.closePark && cp.closePark()); await p.goto(p.url())
  await p.waitForFunction('window.__clayReady', null, { timeout: 20000 })
}
console.log('errs', h.errs || '')
await h.b?.close?.(); process.exit(0)
