// 遊び場で生まれた子に色を塗る: ぬる→子をなぞると色が変わる→戻す→できたで保存→遊び場を開き直しても色が残る。ボタンが画面内で重ならない
import '../mute-auto.mjs'
import { chromium } from 'playwright'
const OUT = process.argv[2] || '.'
const b = await chromium.launch(); let ng = 0
for (const [lang, w, h] of [['ja', 390, 844], ['ko', 360, 640], ['en', 430, 932]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: false }), p = await ctx.newPage(), errs = []
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
  await p.goto(`http://localhost:5391/?shot=1&lang=${lang}`); await p.waitForFunction('window.__clayReady'); await p.waitForTimeout(400)
  await p.evaluate(() => cp.build([{ ball: [0, 1.05, 0, 0.7] }, ...[[-0.4, 0.35], [0.4, 0.35], [-0.4, -0.35], [0.4, -0.35]].map(([x, z]) => ({ limb: [x, 0.8, z, x * 1.4, 0.13, z * 1.3, 0.17, 0.145] }))]))
  await p.click('#go'); await p.waitForSelector('#post:not([hidden])', { timeout: 60000 }); await p.waitForTimeout(800)
  await p.click('#bBook'); await p.waitForSelector('#vBook:not([hidden])'); await p.waitForTimeout(400)
  const img0 = await p.evaluate(() => cp.Store.list()[0].img)
  await p.click('#shelf button'); await p.waitForSelector('#vPark:not([hidden])'); await p.waitForTimeout(2500)
  const r1 = await p.evaluate(() => { const q = e => e.getBoundingClientRect(); const a = q(document.getElementById('pkPaint')), m = q(document.getElementById('meal')); return { shown: !document.getElementById('pkPaint').hidden, a: [a.left, a.top, a.right, a.bottom], m: [m.left, m.top, m.right, m.bottom], txt: document.getElementById('pkPaint').textContent } })
  await p.click('#pkPaint'); await p.waitForFunction(() => cp.paint.on); await p.waitForTimeout(1500)
  await p.screenshot({ path: `${OUT}/paint-${lang}-before.png` })
  // 子の体の真ん中あたりを探してなぞる
  const pts = await p.evaluate(() => { const out = []; for (let y = innerHeight * 0.2; y < innerHeight * 0.8; y += 6) for (let x = innerWidth * 0.15; x < innerWidth * 0.85; x += 6) if (cp.paint.hit(x, y)) out.push([x, y]); return out })
  const c = pts.reduce((a, q) => [a[0] + q[0] / pts.length, a[1] + q[1] / pts.length], [0, 0])
  await p.click('#ppPal button[data-c="4"]')
  const col0 = await p.evaluate(() => Array.from(cp.pets[0].c.mesh.geometry.attributes.color.array).reduce((a, v, i) => a + (i % 3 === 2 ? v : 0), 0))
  await p.mouse.move(c[0] - 30, c[1]); await p.mouse.down(); for (let i = 0; i <= 12; i++) { await p.mouse.move(c[0] - 30 + i * 5, c[1] + Math.sin(i) * 6); await p.waitForTimeout(20) } await p.mouse.up(); await p.waitForTimeout(300)
  const col1 = await p.evaluate(() => Array.from(cp.pets[0].c.mesh.geometry.attributes.color.array).reduce((a, v, i) => a + (i % 3 === 2 ? v : 0), 0))
  await p.screenshot({ path: `${OUT}/paint-${lang}-after.png` })
  const ui = await p.evaluate(() => { const q = id => { const e = document.getElementById(id), r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, e.offsetParent !== null] }; return { pal: q('ppPal'), ok: q('ppOk'), undo: q('ppUndo'), meal: q('meal'), scn: q('scn'), paintBtn: q('pkPaint') } })
  // 戻す → もとの色に戻る。もう一度塗ってできた
  await p.click('#ppUndo'); await p.waitForTimeout(200)
  const colU = await p.evaluate(() => Array.from(cp.pets[0].c.mesh.geometry.attributes.color.array).reduce((a, v, i) => a + (i % 3 === 2 ? v : 0), 0))
  await p.mouse.move(c[0] - 30, c[1]); await p.mouse.down(); for (let i = 0; i <= 12; i++) { await p.mouse.move(c[0] - 30 + i * 5, c[1]); await p.waitForTimeout(20) } await p.mouse.up(); await p.waitForTimeout(200)
  const hash0 = await p.evaluate(() => cp.Store.list()[0].hash)
  await p.click('#ppOk'); await p.waitForTimeout(800)
  const after = await p.evaluate(() => ({ on: cp.paint.on, hash: cp.Store.list()[0].hash, img: cp.Store.list()[0].img, meal: !document.getElementById('meal').hidden, btn: !document.getElementById('pkPaint').hidden, last: cp.pets[0].last }))
  // 開き直す
  await p.click('#pkBack'); await p.waitForSelector('#vBook:not([hidden])'); await p.waitForTimeout(500)
  await p.screenshot({ path: `${OUT}/paint-${lang}-book.png` })
  await p.click('#shelf button'); await p.waitForSelector('#vPark:not([hidden])'); await p.waitForTimeout(1500)
  const col2 = await p.evaluate(() => Array.from(cp.pets[0].c.mesh.geometry.attributes.color.array).reduce((a, v, i) => a + (i % 3 === 2 ? v : 0), 0))
  const fit = a => a[0] >= 0 && a[2] <= w && a[1] >= 0 && a[3] <= h
  const over = (a, b2) => a[0] < b2[2] && b2[0] < a[2] && a[1] < b2[3] && b2[1] < a[3]
  const checks = {
    ボタン: r1.shown && fit(r1.a) && !over(r1.a, r1.m) && r1.txt.length > 0,
    点が当たる: pts.length > 20,
    塗れる: Math.abs(col1 - col0) > 1,
    下の帯: ui.pal[4] && ui.ok[4] && fit(ui.pal) && fit(ui.ok) && !ui.meal[4] && !ui.scn[4] && !ui.paintBtn[4] && !over(ui.pal, ui.ok),
    戻す: Math.abs(colU - col0) < 0.01,
    保存: !after.on && after.hash !== hash0 && after.img && after.img !== img0 && after.meal && after.btn && after.last !== 'holdStill',
    残る: Math.abs(col2 - col0) > 1,
    エラー無し: errs.length === 0,
  }
  const bad = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k)
  if (bad.length) ng++
  console.log(lang, w, h, bad.length ? 'NG ' + bad.join(',') : 'ok', '点', pts.length, '色の和', col0.toFixed(1), col1.toFixed(1), colU.toFixed(1), col2.toFixed(1), errs.slice(0, 2).join('|'))
  await ctx.close()
}
console.log('NG', ng); await b.close()
