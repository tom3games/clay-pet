// 引く道具で粘土の内側へ押し込み続けても、粘土が消えない（量がほぼ減らない）。横へ引く・外へ引くは今まで通り動く
import '../mute-auto.mjs'
import { chromium } from 'playwright'
const b = await chromium.launch(); let ng = 0
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }), p = await ctx.newPage(), errs = []
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
await p.goto('http://localhost:5391/?shot=1'); await p.waitForFunction('window.__clayReady'); await p.waitForTimeout(600)
const vol = () => p.evaluate(() => { let n = 0; for (const v of cp.clay.f) if (v > 0) n++; return n })
// 画面の真ん中の高さで、右の輪郭を探す
const edge = () => p.evaluate(() => { const y = innerHeight * 0.45; let last = null; for (let x = innerWidth / 2; x < innerWidth; x += 2) { const r = cp.rayAt(x, y), h = cp.clay.pick(r.origin.clone(), r.direction.clone()); if (h && h.kind === 'clay') last = x } return [last, y] })
const drag = async (x0, y0, x1, y1, steps = 24) => { await p.mouse.move(x0, y0); await p.mouse.down(); for (let i = 1; i <= steps; i++) { await p.mouse.move(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps); await p.waitForTimeout(16) } await p.waitForTimeout(60); await p.mouse.up(); await p.waitForTimeout(60) }
await p.evaluate(() => cp.setTool('pull'))
const v0 = await vol()
// 1) 内側へ押し込む 25回
for (let i = 0; i < 25; i++) { const [x, y] = await edge(); if (x === null) break; await drag(x - 4, y, x - 160, y) }
const v1 = await vol(), [ex] = await edge()
const keep = v1 / v0
const bad1 = Math.abs(keep - 1) > 0.05
if (bad1) ng++; console.log('押し込み25回 量', v0, '->', v1, (keep * 100).toFixed(0) + '%', '輪郭', ex, bad1 ? 'NG' : 'ok')
await p.screenshot({ path: (process.argv[2] || '.') + '/pull-in.png' })
// 2) 外へ引くと伸びる（量はほぼ同じ）
await p.evaluate(() => cp.resetClay()); await p.waitForTimeout(300)
const w0 = await vol(); { const [x, y] = await edge(); await drag(x - 4, y, x + 150, y - 40) }
await p.screenshot({ path: (process.argv[2] || '.') + '/pull-out.png' })
const w1 = await vol(), bad2 = Math.abs(w1 / w0 - 1) > 0.05
if (bad2) ng++; console.log('外へ引く 量', w0, '->', w1, bad2 ? 'NG' : 'ok')
// 3) 上の面を横へ引くと形が動く
await p.evaluate(() => cp.resetClay()); await p.waitForTimeout(300)
const before = await p.evaluate(() => Array.from(cp.clay.f).reduce((a, v, i) => a + (v > 0 ? i % 7 : 0), 0))
await drag(195, 330, 260, 330)
const after = await p.evaluate(() => Array.from(cp.clay.f).reduce((a, v, i) => a + (v > 0 ? i % 7 : 0), 0))
const bad3 = before === after; if (bad3) ng++; console.log('表を横へ引く 形が変わる', before !== after, bad3 ? 'NG' : 'ok')
if (errs.length) { ng++; console.log('errors', errs.slice(0, 3)) }
console.log('NG', ng); await b.close()
