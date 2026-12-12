// かわいいペットを作って韓国語の画面を撮る
import { open } from './lib.mjs'
const O = process.argv[2], F = 0.03
const leg = (x, z, r, col, top = 0.6) => ({ limb: [x, top, z, x * 1.12, F + 0.1, z * 1.1, r, r], col })
const PT = (x, y, z, r, c, a = 0.9) => [x, y, z, r, c, a]
const PINK = [242, 138, 140], W = [250, 243, 228]
const P = {
  mong: { nm: '몽실이', spec: [{ ball: [0, 0.7, -0.12, 0.52], col: W }, { ball: [0, 1.42, 0.08, 0.74], col: W }, { limb: [-0.62, 1.95, 0.05, -0.98, 1.1, 0.12, 0.2, 0.25], col: [205, 152, 112] }, { limb: [0.62, 1.95, 0.05, 0.98, 1.1, 0.12, 0.2, 0.25], col: [205, 152, 112] }, leg(-0.32, 0.18, 0.18, W), leg(0.32, 0.18, 0.18, W), leg(-0.32, -0.36, 0.18, W), leg(0.32, -0.36, 0.18, W), { ball: [0, 0.85, -0.7, 0.2], col: [205, 152, 112] }, { ball: [0, 1.38, 0.82, 0.09], col: [92, 64, 56] }, { eye: [-0.27, 1.46, 0.74, -0.2, 0, 1, 0.125] }, { eye: [0.27, 1.46, 0.74, 0.2, 0, 1, 0.125] }, { mouth: [0, 1.18, 0.75, 0, -0.2, 1, 0.075, 4] }], paint: [PT(-0.52, 1.2, 0.6, 0.2, PINK), PT(0.52, 1.2, 0.6, 0.2, PINK)] },
  bok: { nm: '복숭아', spec: [{ ball: [0, 0.66, -0.1, 0.5], col: [248, 186, 176] }, { ball: [0, 1.36, 0.05, 0.72], col: [248, 186, 176] }, { limb: [-0.3, 1.85, 0, -0.42, 2.95, -0.1, 0.19, 0.17], col: [248, 186, 176] }, { limb: [0.3, 1.85, 0, 0.42, 2.95, -0.1, 0.19, 0.17], col: [248, 186, 176] }, leg(-0.3, 0.2, 0.18, [255, 224, 212]), leg(0.3, 0.2, 0.18, [255, 224, 212]), leg(-0.3, -0.34, 0.18, [255, 224, 212]), leg(0.3, -0.34, 0.18, [255, 224, 212]), { ball: [0, 0.75, -0.65, 0.2], col: [255, 240, 230] }, { eye: [-0.27, 1.4, 0.71, -0.2, 0, 1, 0.125] }, { eye: [0.27, 1.4, 0.71, 0.2, 0, 1, 0.125] }, { mouth: [0, 1.15, 0.73, 0, -0.2, 1, 0.075, 1] }], paint: [PT(-0.5, 1.16, 0.58, 0.2, [240, 112, 124]), PT(0.5, 1.16, 0.58, 0.2, [240, 112, 124]), ...[2.2, 2.45, 2.7].flatMap(y => [PT(-0.36, y, 0.12, 0.15, [240, 128, 138]), PT(0.36, y, 0.12, 0.15, [240, 128, 138])])] },
  gong: { nm: '공룡이', spec: [{ ball: [0, 0.8, -0.1, 0.58], col: [150, 200, 158] }, { ball: [0, 1.5, 0.12, 0.68], col: [150, 200, 158] }, { limb: [0, 0.7, -0.5, 0, 0.42, -1.25, 0.3, 0.12], col: [150, 200, 158] }, ...[[2.2, 0.0], [1.95, -0.4], [1.5, -0.62], [1.05, -0.72], [0.8, -1.0]].map(([y, z]) => ({ limb: [0, y - 0.08, z, 0, y + 0.1, z - 0.1, 0.14, 0.08], col: [246, 202, 92] })), leg(-0.33, 0.2, 0.2, [150, 200, 158]), leg(0.33, 0.2, 0.2, [150, 200, 158]), leg(-0.33, -0.36, 0.2, [150, 200, 158]), leg(0.33, -0.36, 0.2, [150, 200, 158]), { eye: [-0.27, 1.56, 0.73, -0.2, 0, 1, 0.125] }, { eye: [0.27, 1.56, 0.73, 0.2, 0, 1, 0.125] }, { mouth: [0, 1.25, 0.74, 0, -0.25, 1, 0.075, 2] }], paint: [PT(-0.5, 1.3, 0.6, 0.19, [244, 160, 140]), PT(0.5, 1.3, 0.6, 0.19, [244, 160, 140]), PT(0, 0.7, 0.45, 0.36, [240, 236, 200])] },
  byeong: { nm: '병아리', spec: [{ ball: [0, 0.95, 0, 0.78], col: [248, 212, 98] }, { limb: [-0.65, 0.95, 0, -1.0, 0.72, 0.1, 0.2, 0.14], col: [240, 190, 72] }, { limb: [0.65, 0.95, 0, 1.0, 0.72, 0.1, 0.2, 0.14], col: [240, 190, 72] }, leg(-0.25, 0.1, 0.16, [236, 142, 84], 0.45), leg(0.25, 0.1, 0.16, [236, 142, 84], 0.45), { limb: [0, 1.68, 0, 0.08, 1.95, -0.05, 0.11, 0.07], col: [240, 190, 72] }, { eye: [-0.27, 1.16, 0.72, -0.2, 0.1, 1, 0.125] }, { eye: [0.27, 1.16, 0.72, 0.2, 0.1, 1, 0.125] }, { mouth: [0, 0.9, 0.78, 0, 0, 1, 0.075, 1] }], paint: [PT(-0.5, 0.92, 0.6, 0.19, [244, 144, 96]), PT(0.5, 0.92, 0.6, 0.19, [244, 144, 96])] },
  gom: { nm: '콩이', spec: [{ ball: [0, 0.66, -0.1, 0.52], col: [160, 116, 88] }, { ball: [0, 1.4, 0.05, 0.73], col: [160, 116, 88] }, { ball: [-0.52, 2.02, 0, 0.25], col: [160, 116, 88] }, { ball: [0.52, 2.02, 0, 0.25], col: [160, 116, 88] }, { ball: [0, 1.2, 0.62, 0.3], col: [240, 214, 182] }, leg(-0.32, 0.2, 0.19, [160, 116, 88]), leg(0.32, 0.2, 0.19, [160, 116, 88]), leg(-0.32, -0.34, 0.19, [160, 116, 88]), leg(0.32, -0.34, 0.19, [160, 116, 88]), { ball: [0, 1.4, 0.88, 0.09], col: [70, 48, 42] }, { eye: [-0.27, 1.53, 0.70, -0.2, 0, 1, 0.125] }, { eye: [0.27, 1.53, 0.70, 0.2, 0, 1, 0.125] }, { mouth: [0, 1.14, 0.91, 0, -0.2, 1, 0.085, 4] }], paint: [PT(-0.55, 1.22, 0.55, 0.19, [228, 130, 112]), PT(0.55, 1.22, 0.55, 0.19, [228, 130, 112]), PT(-0.52, 2.02, 0.24, 0.17, [240, 190, 160]), PT(0.52, 2.02, 0.24, 0.17, [240, 190, 160])] },
  nyang: { nm: '냥이', spec: [{ ball: [0, 0.66, -0.1, 0.5], col: [176, 196, 226] }, { ball: [0, 1.36, 0.05, 0.72], col: [176, 196, 226] }, { limb: [-0.42, 1.85, 0.05, -0.54, 2.22, 0.03, 0.24, 0.09], col: [176, 196, 226] }, { limb: [0.42, 1.85, 0.05, 0.54, 2.22, 0.03, 0.24, 0.09], col: [176, 196, 226] }, leg(-0.3, 0.2, 0.18, W), leg(0.3, 0.2, 0.18, W), leg(-0.3, -0.34, 0.18, W), leg(0.3, -0.34, 0.18, W), { limb: [0, 0.7, -0.55, 0.2, 1.4, -0.95, 0.14, 0.13], col: [176, 196, 226] }, { eye: [-0.27, 1.42, 0.70, -0.2, 0, 1, 0.125] }, { eye: [0.27, 1.42, 0.70, 0.2, 0, 1, 0.125] }, { mouth: [0, 1.16, 0.73, 0, -0.2, 1, 0.075, 3] }], paint: [PT(-0.5, 1.18, 0.58, 0.19, PINK), PT(0.5, 1.18, 0.58, 0.19, PINK), PT(-0.47, 2.0, 0.25, 0.16, PINK), PT(0.47, 2.0, 0.25, 0.16, PINK)] },
}
const h = await open('mobile', '&lang=ko'), { p } = h
const shot = async n => { await p.waitForTimeout(80); await p.screenshot({ path: `${O}/${n}.png` }) }
let first = true
for (const k of ['nyang', 'gom', 'byeong', 'gong', 'bok', 'mong']) {
  if (!first) await p.evaluate(() => cp.back()); first = false
  // 体を持ち上げて足を長く・足どうしを離す
  const up = P[k].spec.map(q => q.ball ? { ...q, ball: [q.ball[0], q.ball[1] + 0.2, q.ball[2], q.ball[3]] } : q.eye ? { eye: q.eye.map((v, i) => i === 1 ? v + 0.2 : v) } : q.mouth ? { mouth: q.mouth.map((v, i) => i === 1 ? v + 0.2 : v) } : q.limb[4] === F + 0.1 ? { ...q, limb: [q.limb[0] * 1.05, q.limb[1] + 0.2, q.limb[2] * 1.15, q.limb[0] * 1.2, F + 0.1, q.limb[2] * 1.35, 0.155, 0.15] } : { ...q, limb: q.limb.map((v, i) => i === 1 || i === 4 ? v + 0.2 : v) })
  await p.evaluate(({ spec, paint }) => {
    cp.build(spec); const c = cp.clay, n = c.n, pr = spec.filter(q => q.col).map(q => [q.ball ? [...q.ball.slice(0, 3), ...q.ball.slice(0, 3), q.ball[3], q.ball[3]] : q.limb, q.col])
    for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const id = i + n * (j + n * k); if (c.f[id] < -0.3) continue
      const x = c.px(i), y = c.py(j), z = c.pz(k); let W = 0, C = [0, 0, 0]
      for (const [a, col] of pr) { const d = [a[3] - a[0], a[4] - a[1], a[5] - a[2]], l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1e-9, t = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l)); const s = a[6] + (a[7] - a[6]) * t - Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t), w = Math.exp(Math.max(-30, Math.min(30, s / 0.035))); W += w; for (let m = 0; m < 3; m++) C[m] += col[m] * w }
      for (let m = 0; m < 3; m++) c.c[id * 3 + m] = C[m] / W
    }
    const V = cp.THREE.Vector3; for (const [x, y, z, r, q, a] of paint) c.opPaint(new V(x, y + 0.2, z), r, q, a); c.dirtyAll(); c.remesh(9999); cp.cam.yaw = 0.3; cp.cam.dist = 8.2; cp.cam.pitch = 0.2
  }, { spec: up, paint: P[k].paint })
  await p.waitForTimeout(700); if (k === 'mong') { await p.locator('#tools button').nth(9).click(); await shot('1_edit') } else await shot('e_' + k)
  await p.click('#go'); await p.waitForSelector('#post:not([hidden])', { timeout: 60000 }); await p.waitForTimeout(1200); await shot('r_' + k)
  await p.evaluate(async n => { const m = cp.Store.list().sort((a, b) => b.at - a.at)[0]; m.call = n; await cp.Store.save(m) }, P[k].nm)
}
await p.click('#bBook'); await p.waitForTimeout(700); await shot('2_book')
const ids = await p.evaluate(() => Object.fromEntries(cp.Store.list().map(m => [m.call, m.id])))
console.log(await p.evaluate(() => cp.Store.list().map(m => m.call + m.legs).join()))
for (const [nm, kind, act, ts, cam] of [['복숭아', 'park', 'bounce', [3.5, 4, 4.5, 5, 5.5, 6], { dist: 11 }], ['몽실이', 'meadow', 'line', [1.5, 2, 2.5, 3], { dist: 13 }], ['냥이', 'snow', 'line', [1.5, 2, 2.5, 3], { dist: 13 }], ['공룡이', 'park', 'line', [2, 2.8], { dist: 11.5 }]]) {
  await p.evaluate(() => { window.__r = Math.random }); await p.evaluate(id => cp.openPark(id), ids[nm]); await p.waitForFunction(() => cp.mode === 'park' && cp.pets.length); await p.evaluate(k => { const b = document.querySelector(`#scn [data-k=${k}]`); if (!b.classList.contains('on')) b.click() }, kind); await p.waitForFunction(() => cp.pets.length >= 3, null, { timeout: 15000 }); await p.waitForTimeout(500)
  await p.evaluate(({ a, cam }) => {
    const all = cp.pets; for (const q of all) { let t = 0; while ((q.held || q.c.state !== 'alive') && t < 20) { cp.stepPark(1 / 60); t += 1 / 60 } }
    const stand = (q, x, z) => { q.force('sleepy'); q.at(x, z); q.g = (function* () { for (;;) { q.c.ctl = { face: Math.atan2(cp.camera.position.x - q.x, cp.camera.position.z - q.z) }; yield } })() }
    Object.assign(cp.cam, { yaw: 0.15, pitch: 0.22, tx: 0, ty: 1, tz: 0.6 }, cam)
    if (a === 'line') { const Z = cp.world.kind === 'park' ? 2.2 : 1.2; stand(all[0], 0, Z + 0.9); stand(all[1], -1.35, Z - 0.1); stand(all[2], 1.35, Z - 0.1) } else { all[0].force(a); const sp = cp.world.spots.find(x => x.act === 'bounce'); all[1].force('swing'); stand(all[2], sp.x - 1.7, sp.z + 0.6) }
  }, { a: act, cam }); let n = 0
  for (const t of ts) { await p.evaluate(({ d, cam, line }) => { for (let i = 0; i < d * 60; i++) cp.stepPark(1 / 60); const q = cp.pets[0]; Object.assign(cp.cam, cam, line ? { tx: 0, ty: 0.75, tz: 1.8, yaw: 0.04, pitch: 0.2 } : { tx: q.x, tz: q.z, ty: 1.3 }) }, { d: t - n, cam, line: act === 'line' }); n = t; await shot(`p_${kind}_${act}_${t}`) }
  await p.click('#pkBack'); await p.waitForSelector('#vBook:not([hidden])')
}
await p.evaluate(id => cp.openPark(id), ids['공룡이']); await p.waitForFunction(() => cp.mode === 'park' && cp.pets.length >= 3, null, { timeout: 15000 })
for (let r = 0; r < 4; r++) console.log('ブランコ', await p.evaluate(() => { const q = cp.pets[0]; let t = 0; while ((q.held || q.c.state !== 'alive') && t < 20) { cp.stepPark(1 / 60); t += 1 / 60 } q.at(-1 + Math.random() * 3, 1.5); q.force('swing'); const g = q.g; t = 0; let hi = 0; while (q.g === g && t < 60) { cp.stepPark(1 / 60); t += 1 / 60; hi = Math.max(hi, q.el) } return [t.toFixed(1), hi.toFixed(1), q.c.state] }))
console.log(h.errs); await h.b.close()
