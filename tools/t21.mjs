// 目・口を消す（v=9）
import { open } from './lib.mjs'
import { SHAPES } from './shapes.mjs'
const O = process.argv[2]
let ng = 0; const ok = (n, c, x = '') => { if (!c) ng++; console.log(c ? 'OK' : 'NG', n, x) }
for (const [lang, w, hh] of [['ja', 390, 844], ['en', 360, 640], ['ko', 430, 932]]) {
  const h = await open('mobile', '&lang=' + lang), { p } = h; await p.setViewportSize({ width: w, height: hh }); await p.waitForTimeout(400)
  const st = () => p.evaluate(() => ({ n: cp.clay.eyes.length, m: cp.clay.eyes.filter(e => e.m).length, hid: document.getElementById('bRm').hidden, on: document.getElementById('bRm').classList.contains('on') }))
  const pos = f => p.evaluate(f => { const e = cp.clay.eyes.find(e => f === 'm' ? e.m : !e.m); cp.applyCamera(); return cp.project(e.p) }, f)
  const tap = async ([x, y]) => { await p.touchscreen.tap(x, y); await p.waitForTimeout(180) }
  await p.evaluate(s => { cp.build(s); cp.cam.yaw = 0; cp.cam.pitch = 0.15 }, [...SHAPES.quad.filter(x => !x.eye), { eye: [-0.2, 1.3, 0.62, 0, 0, 1, 0.11] }, { eye: [0.2, 1.3, 0.62, 0, 0, 1, 0.11] }, { mouth: [0, 1.0, 0.69, 0, 0, 1, 0.125, 2] }]); await p.waitForTimeout(400)
  ok(lang + ' 引くでは出ない', (await st()).hid)
  await p.click('[data-t=eye]'); ok(lang + ' 目で出る', !(await st()).hid)
  await p.click('#bRm'); ok(lang + ' 押すと入る', (await st()).on); await p.screenshot({ path: `${O}/rm_${lang}.png` })
  await tap(await pos('m')); let s = await st(); ok(lang + ' 口だけ消える', s.n === 2 && s.m === 0, JSON.stringify(s))
  await p.click('#bUndo'); s = await st(); ok(lang + ' 元に戻す', s.n === 3 && s.m === 1); ok(lang + ' 戻しても消すのまま', s.on)
  // 何もない体を触っても消えない・増えない・凹まない
  const v0 = await p.evaluate(() => cp.clay.volume()); await tap([w / 2, hh * 0.7]); ok(lang + ' 体は変わらない', (await st()).n === 3 && v0 === await p.evaluate(() => cp.clay.volume()))
  // 裏から触っても、向こう側の目は消えない
  const xy = await pos('e'); await p.evaluate(() => { cp.cam.yaw = Math.PI; cp.applyCamera() }); await p.waitForTimeout(150); const xb = await pos('e'); await tap(xb); ok(lang + ' 裏から消えない', (await st()).n === 3); await p.evaluate(() => { cp.cam.yaw = 0 }); await p.waitForTimeout(150)
  await tap(await pos('e')); await tap(await pos('e')); await tap(await pos('m')); s = await st(); ok(lang + ' 全部消すと引っ込む', s.n === 0 && s.hid && !s.on, JSON.stringify(s))
  // 目をまた貼れる
  const c = await p.evaluate(() => cp.project(new cp.THREE.Vector3(0, 1.1, 0.6))); await tap(c); ok(lang + ' また貼れる', (await st()).n === 1)
  const r = await p.evaluate(() => { const a = document.getElementById('bRm').getBoundingClientRect(), g = document.getElementById('go').getBoundingClientRect(), t = document.getElementById('tools').getBoundingClientRect(); return [g.left - a.right, t.top - a.bottom, a.height, a.width] }); ok(lang + ' 重ならない', r[0] >= 8 && r[1] >= 4, r.map(Math.round).join())
  await p.click('#bRm'); await p.click('#go'); await p.waitForSelector('#post:not([hidden])', { timeout: 60000 }); ok(lang + ' 誕生中は出ない', (await st()).hid); await p.evaluate(() => cp.back()); s = await st(); ok(lang + ' 戻ると消すは切れて出る', !s.hid && !s.on)
  ok(lang + ' エラーなし', !h.errs.length, h.errs.join()); await h.b.close()
}
console.log('NG', ng)
