// 図鑑と遊び場の通し: 生む → 図鑑 → 遊び場4つ → 遊び全部
import { open } from './lib.mjs'
import { SHAPES } from './shapes.mjs'
const h = await open(process.argv[2] || 'mobile', process.argv[4] || ''), { p } = h, O = process.argv[3] || 'shots'
for (const n of ['quad', 'longneck', 'noLegs', 'sphere']) {
  await p.evaluate(s => { cp.build(s); if (s.paint) 0; cp.birth() }, SHAPES[n]); await p.waitForSelector('#post:not([hidden])', { timeout: 60000 })
  if (n === 'quad') await p.screenshot({ path: `${O}/t9_result.png` })
  if (n !== 'sphere') await p.evaluate(() => cp.back())
}
await p.click('#bBook'); await p.waitForSelector('#vBook:not([hidden])'); await p.waitForTimeout(500); await p.screenshot({ path: `${O}/t9_book.png` })
console.log('図鑑', await p.locator('#shelf button').count(), '声', JSON.stringify(await p.evaluate(() => cp.Store.list().map(m => [m.no, m.voices[0].a, m.voices[0].rate, m.voices[0].syl.length, m.img.length]))))
// longneck は新しい順で2番目の後
await p.locator('#shelf button').nth(2).click(); await p.waitForFunction(() => cp.mode === 'park' && cp.pets.length); await p.waitForTimeout(6000)
for (const k of ['meadow', 'park', 'beach', 'snow']) { await p.click(`#scn [data-k=${k}]`); await p.waitForTimeout(3500); await p.screenshot({ path: `${O}/t9_${k}.png` }) }
const acts = { park: ['ride', 'bounce', 'sleepy'], beach: ['waves', 'smash'], meadow: ['chase', 'tag', 'greet'], snow: ['kick', 'zoom'] }
for (const i of [0, 1, 2]) { await p.waitForFunction(i => cp.pets.length > i, i); await p.click('#scn [data-k=park]'); for (const a of ['ride', 'bounce']) console.log(i, await p.evaluate(([i, a]) => { const q = cp.pets[i]; q.force(a); const g = q.g; let t = 0, hi = 0; while (q.g === g && t < 45) { cp.stepPark(1 / 60); t += 1 / 60; hi = Math.max(hi, q.el) } return [a, +t.toFixed(1), +hi.toFixed(2), q.c.d.mode, +q.c.vmax.toFixed(2)].join(' ') }, [i, a])) }
for (const k in acts) { await p.click(`#scn [data-k=${k}]`); for (const a of acts[k]) {
  const r = await p.evaluate(a => { const q = cp.pets[0]; q.force(a); const g = q.g; let t = 0, hi = 0, mx = 0, bad = 0; while (q.g === g && t < 45) { cp.stepPark(1 / 60); t += 1 / 60; hi = Math.max(hi, q.el); mx = Math.max(mx, Math.hypot(q.x, q.z)); if (!isFinite(q.x + q.z + q.el)) bad++ } return { a, sec: +t.toFixed(1), hi: +hi.toFixed(2), mx: +mx.toFixed(2), bad, held: q.held } }, a); console.log(k, JSON.stringify(r)) } }
// 2分回して止まったり飛び出したりしないか
for (const k of ['meadow', 'park', 'beach', 'snow']) { await p.click(`#scn [data-k=${k}]`); console.log(k, JSON.stringify(await p.evaluate(() => { const o = {}; let far = 0, still = 0, ms = performance.now(); for (let i = 0; i < 3600; i++) { cp.stepPark(1 / 60); for (const q of cp.pets) { o[q.last] = (o[q.last] || 0) + 1; if (Math.hypot(q.x, q.z) > 5 || q.el > 5 || !isFinite(q.x)) far++ } } return { far, ms: +((performance.now() - ms) / 3600).toFixed(2), n: cp.pets.length, o } }))) }
await p.click('#pkDel'); await p.waitForTimeout(200); await p.screenshot({ path: `${O}/t9_bye.png` }); await p.click('#byeN')
await p.click('#pkName'); await p.fill('#pkName', 'モチコ'); await p.keyboard.press('Enter'); await p.click('#pkBack'); await p.waitForSelector('#vBook:not([hidden])'); await p.waitForTimeout(300); console.log('名前', await p.locator('#shelf span').allTextContents())
await p.click('#bkX'); await p.waitForTimeout(300); console.log('戻り', await p.evaluate(() => [cp.mode, post.hidden, cp.fps])); await p.screenshot({ path: `${O}/t9_back.png` })
await p.reload(); await p.waitForFunction('window.__clayReady'); await p.waitForTimeout(600); await p.click('#bShelf'); await p.waitForTimeout(400); console.log('再読み込み後', await p.locator('#shelf button').count())
await p.locator('#shelf button').first().click(); await p.waitForFunction(() => cp.mode === 'park'); await p.waitForTimeout(400); await p.click('#pkDel'); await p.click('#byeY'); await p.waitForTimeout(500); console.log('お別れ後', await p.locator('#shelf button').count(), '無音', await p.evaluate(() => window.__muteOk && __muteOk()))
console.log('エラー', h.errs); await h.b.close()
