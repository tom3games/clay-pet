// すべり台とトランポリンに、色々な体でたどり着けるか（成功率）
import { open } from './lib.mjs'
import { SHAPES } from './shapes.mjs'
const h = await open('mobile'), { p } = h
for (const n of ['quad', 'biped', 'sphere', 'noLegs', 'oneLeg', 'bigtail', 'tiny', 'longneck', 'detached']) {
  await p.evaluate(s => { cp.build(s); cp.birth() }, SHAPES[n]); await p.waitForSelector('#post:not([hidden])', { timeout: 60000 }); await p.click('#bBook'); await p.waitForTimeout(300); await p.locator('#shelf button').first().click(); await p.waitForFunction(() => cp.mode === 'park' && cp.pets.length); await p.click('#scn [data-k=park]')
  console.log(n, await p.evaluate(() => { const o = {}; for (const a of ['ride', 'bounce']) { let ok = 0, sec = 0; for (let k = 0; k < 6; k++) { const q = cp.pets[0]; q.at(Math.cos(k) * 3, Math.sin(k) * 3); q.el = 0; let t = 0; while (q.c.state !== 'alive' && t < 5) { cp.stepPark(1 / 60); t += 1 / 60 } q.force(a); const g = q.g; let hi = 0; t = 0; while (q.g === g && t < 60) { cp.stepPark(1 / 60); t += 1 / 60; hi = Math.max(hi, q.el) } if (hi > 1.2) ok++; sec += t } o[a] = ok + '/6 ' + (sec / 6).toFixed(0) + '秒' } return JSON.stringify(o) + ' 大きさ' + cp.pets[0].c.d.H.toFixed(1) }))
  await p.click('#pkBack'); await p.waitForSelector('#vBook:not([hidden])'); await p.click('#bkX'); await p.evaluate(() => cp.back())
}
console.log(h.errs); await h.b.close()
