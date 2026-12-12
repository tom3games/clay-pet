// 顔と体の崩れを数える: node tools/face.mjs [形,...]   （PORT のサーバーを立ててから）
import { open } from './lib.mjs'
import { SHAPES } from './shapes.mjs'
const DEMO = [{ ball: [0, 1.0, 0, 0.62] }, ...[[-0.35, 0.3], [0.35, 0.3], [-0.35, -0.3], [0.35, -0.3]].map(([x, z]) => ({ limb: [x, 0.8, z, x * 1.4, 0.13, z * 1.3, 0.17, 0.145] })), { limb: [0, 1.3, 0.25, 0, 2.3, 0.55, 0.2, 0.17] }, { ball: [0, 2.4, 0.65, 0.35] }, { limb: [0, 1.0, -0.45, 0, 1.25, -1.05, 0.15, 0.09] }, { eye: [-0.15, 2.5, 0.97, 0, 0, 1, 0.1] }, { eye: [0.15, 2.5, 0.97, 0, 0, 1, 0.1] }, { mouth: [0, 2.27, 0.965, 0, -0.35, 1, 0.1, 2] }]
const F = 0.03
const legP = (x, z, r, col, top = 0.6) => ({ limb: [x, top, z, x * 1.12, F + 0.1, z * 1.1, r, r], col })
const PT = (x, y, z, r, c, a = 0.9) => [x, y, z, r, c, a]
const PINK = [242, 138, 140], W = [250, 243, 228]
const P = {
  mong: { nm: '몽실이', spec: [{ ball: [0, 0.7, -0.12, 0.52], col: W }, { ball: [0, 1.42, 0.08, 0.74], col: W }, { limb: [-0.62, 1.95, 0.05, -0.98, 1.1, 0.12, 0.2, 0.25], col: [205, 152, 112] }, { limb: [0.62, 1.95, 0.05, 0.98, 1.1, 0.12, 0.2, 0.25], col: [205, 152, 112] }, legP(-0.32, 0.18, 0.18, W), legP(0.32, 0.18, 0.18, W), legP(-0.32, -0.36, 0.18, W), legP(0.32, -0.36, 0.18, W), { ball: [0, 0.85, -0.7, 0.2], col: [205, 152, 112] }, { ball: [0, 1.38, 0.82, 0.09], col: [92, 64, 56] }, { eye: [-0.27, 1.46, 0.74, -0.2, 0, 1, 0.125] }, { eye: [0.27, 1.46, 0.74, 0.2, 0, 1, 0.125] }, { mouth: [0, 1.18, 0.75, 0, -0.2, 1, 0.075, 4] }], paint: [PT(-0.52, 1.2, 0.6, 0.2, PINK), PT(0.52, 1.2, 0.6, 0.2, PINK)] },
  bok: { nm: '복숭아', spec: [{ ball: [0, 0.66, -0.1, 0.5], col: [248, 186, 176] }, { ball: [0, 1.36, 0.05, 0.72], col: [248, 186, 176] }, { limb: [-0.3, 1.85, 0, -0.42, 2.95, -0.1, 0.19, 0.17], col: [248, 186, 176] }, { limb: [0.3, 1.85, 0, 0.42, 2.95, -0.1, 0.19, 0.17], col: [248, 186, 176] }, legP(-0.3, 0.2, 0.18, [255, 224, 212]), legP(0.3, 0.2, 0.18, [255, 224, 212]), legP(-0.3, -0.34, 0.18, [255, 224, 212]), legP(0.3, -0.34, 0.18, [255, 224, 212]), { ball: [0, 0.75, -0.65, 0.2], col: [255, 240, 230] }, { eye: [-0.27, 1.4, 0.71, -0.2, 0, 1, 0.125] }, { eye: [0.27, 1.4, 0.71, 0.2, 0, 1, 0.125] }, { mouth: [0, 1.15, 0.73, 0, -0.2, 1, 0.075, 1] }], paint: [PT(-0.5, 1.16, 0.58, 0.2, [240, 112, 124]), PT(0.5, 1.16, 0.58, 0.2, [240, 112, 124]), ...[2.2, 2.45, 2.7].flatMap(y => [PT(-0.36, y, 0.12, 0.15, [240, 128, 138]), PT(0.36, y, 0.12, 0.15, [240, 128, 138])])] },
  gong: { nm: '공룡이', spec: [{ ball: [0, 0.8, -0.1, 0.58], col: [150, 200, 158] }, { ball: [0, 1.5, 0.12, 0.68], col: [150, 200, 158] }, { limb: [0, 0.7, -0.5, 0, 0.42, -1.25, 0.3, 0.12], col: [150, 200, 158] }, ...[[2.2, 0.0], [1.95, -0.4], [1.5, -0.62], [1.05, -0.72], [0.8, -1.0]].map(([y, z]) => ({ limb: [0, y - 0.08, z, 0, y + 0.1, z - 0.1, 0.14, 0.08], col: [246, 202, 92] })), legP(-0.33, 0.2, 0.2, [150, 200, 158]), legP(0.33, 0.2, 0.2, [150, 200, 158]), legP(-0.33, -0.36, 0.2, [150, 200, 158]), legP(0.33, -0.36, 0.2, [150, 200, 158]), { eye: [-0.27, 1.56, 0.73, -0.2, 0, 1, 0.125] }, { eye: [0.27, 1.56, 0.73, 0.2, 0, 1, 0.125] }, { mouth: [0, 1.25, 0.74, 0, -0.25, 1, 0.075, 2] }], paint: [PT(-0.5, 1.3, 0.6, 0.19, [244, 160, 140]), PT(0.5, 1.3, 0.6, 0.19, [244, 160, 140]), PT(0, 0.7, 0.45, 0.36, [240, 236, 200])] },
  byeong: { nm: '병아리', spec: [{ ball: [0, 0.95, 0, 0.78], col: [248, 212, 98] }, { limb: [-0.65, 0.95, 0, -1.0, 0.72, 0.1, 0.2, 0.14], col: [240, 190, 72] }, { limb: [0.65, 0.95, 0, 1.0, 0.72, 0.1, 0.2, 0.14], col: [240, 190, 72] }, legP(-0.25, 0.1, 0.16, [236, 142, 84], 0.45), legP(0.25, 0.1, 0.16, [236, 142, 84], 0.45), { limb: [0, 1.68, 0, 0.08, 1.95, -0.05, 0.11, 0.07], col: [240, 190, 72] }, { eye: [-0.27, 1.16, 0.72, -0.2, 0.1, 1, 0.125] }, { eye: [0.27, 1.16, 0.72, 0.2, 0.1, 1, 0.125] }, { mouth: [0, 0.9, 0.78, 0, 0, 1, 0.075, 1] }], paint: [PT(-0.5, 0.92, 0.6, 0.19, [244, 144, 96]), PT(0.5, 0.92, 0.6, 0.19, [244, 144, 96])] },
  gom: { nm: '콩이', spec: [{ ball: [0, 0.66, -0.1, 0.52], col: [160, 116, 88] }, { ball: [0, 1.4, 0.05, 0.73], col: [160, 116, 88] }, { ball: [-0.52, 2.02, 0, 0.25], col: [160, 116, 88] }, { ball: [0.52, 2.02, 0, 0.25], col: [160, 116, 88] }, { ball: [0, 1.2, 0.62, 0.3], col: [240, 214, 182] }, legP(-0.32, 0.2, 0.19, [160, 116, 88]), legP(0.32, 0.2, 0.19, [160, 116, 88]), legP(-0.32, -0.34, 0.19, [160, 116, 88]), legP(0.32, -0.34, 0.19, [160, 116, 88]), { ball: [0, 1.4, 0.88, 0.09], col: [70, 48, 42] }, { eye: [-0.27, 1.53, 0.70, -0.2, 0, 1, 0.125] }, { eye: [0.27, 1.53, 0.70, 0.2, 0, 1, 0.125] }, { mouth: [0, 1.14, 0.91, 0, -0.2, 1, 0.085, 4] }], paint: [PT(-0.55, 1.22, 0.55, 0.19, [228, 130, 112]), PT(0.55, 1.22, 0.55, 0.19, [228, 130, 112]), PT(-0.52, 2.02, 0.24, 0.17, [240, 190, 160]), PT(0.52, 2.02, 0.24, 0.17, [240, 190, 160])] },
  nyang: { nm: '냥이', spec: [{ ball: [0, 0.66, -0.1, 0.5], col: [176, 196, 226] }, { ball: [0, 1.36, 0.05, 0.72], col: [176, 196, 226] }, { limb: [-0.42, 1.85, 0.05, -0.54, 2.22, 0.03, 0.24, 0.09], col: [176, 196, 226] }, { limb: [0.42, 1.85, 0.05, 0.54, 2.22, 0.03, 0.24, 0.09], col: [176, 196, 226] }, legP(-0.3, 0.2, 0.18, W), legP(0.3, 0.2, 0.18, W), legP(-0.3, -0.34, 0.18, W), legP(0.3, -0.34, 0.18, W), { limb: [0, 0.7, -0.55, 0.2, 1.4, -0.95, 0.14, 0.13], col: [176, 196, 226] }, { eye: [-0.27, 1.42, 0.70, -0.2, 0, 1, 0.125] }, { eye: [0.27, 1.42, 0.70, 0.2, 0, 1, 0.125] }, { mouth: [0, 1.16, 0.73, 0, -0.2, 1, 0.075, 3] }], paint: [PT(-0.5, 1.18, 0.58, 0.19, PINK), PT(0.5, 1.18, 0.58, 0.19, PINK), PT(-0.47, 2.0, 0.25, 0.16, PINK), PT(0.47, 2.0, 0.25, 0.16, PINK)] },
}

const ALL = { demo: DEMO, ...SHAPES, ...Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v.spec])) }
const h = await open('desktop'); const { p } = h
for (const name of (process.argv[2] || 'demo,quad,biped,bigtail,asym,longneck,mong,bok,gong,byeong,gom,nyang').split(',')) {
  const r = await p.evaluate(spec => {
    const { THREE } = cp; cp.back(); cp.build(spec); cp.birth(); cp.simulate(6)
    const c = cp.creatures[0], g = c.mesh.geometry, pa = g.attributes.position, nv = pa.count, B = c.d.B, Rb = c.d.Rb
    const rest = i => new THREE.Vector3().fromBufferAttribute(pa, i)
    const sk = i => { const v = rest(i); c.mesh.applyBoneTransform(i, v); return v }
    // 顔: 目・口の近くの頂点の組
    const ep = c.eyes.map(e => e.g.position.clone())
    let rnd = 12345; const R = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647
    const near = [], body = []
    for (let i = 0; i < nv; i += 2) { const v = rest(i); if (ep.some(q => q.distanceTo(v) < 0.32)) near.push(i); if (v.distanceTo(B) < Rb * 1.0) body.push(i) }
    const pairs = (arr, n, maxD) => { const o = []; for (let k = 0; o.length < n && k < n * 40 && arr.length > 1; k++) { const a = arr[Math.floor(R() * arr.length)], b = arr[Math.floor(R() * arr.length)]; const d = rest(a).distanceTo(rest(b)); if (a !== b && d > 0.04 && d < maxD) o.push([a, b, d]) } return o }
    const fp = pairs(near, 120, 0.5), bp = pairs(body, 300, 0.45)
    const strain = pp => { if (!pp.length) return 0; let s = 0; for (const [a, b, d] of pp) s += Math.abs(sk(a).distanceTo(sk(b)) / d - 1); return s / pp.length }
    // 目どうし・目と口の距離（静止時の比）
    const e0 = []; for (let i = 0; i < c.eyes.length; i++) for (let j = i + 1; j < c.eyes.length; j++) e0.push([i, j, ep[i].distanceTo(ep[j])])
    // 目と皮膚のずれ: 目の位置と、休みの時の最寄り頂点の今の位置の距離の変化
    const ev = ep.map(q => { let bi = 0, bd = 1e9; for (let i = 0; i < nv; i++) { const d = rest(i).distanceToSquared(q); if (d < bd) { bd = d; bi = i } } return [bi, Math.sqrt(bd)] })
    const F = [], Bs = [], E = [], S = []
    for (let k = 0; k < 200; k++) {
      cp.simulate(0.1)
      F.push(strain(fp)); Bs.push(strain(bp))
      const wp = c.eyes.map(e => { e.g.updateWorldMatrix(true, false); return new THREE.Vector3().setFromMatrixPosition(e.g.matrixWorld) })
      const lp = c.eyes.map(e => e.g.position)
      let m = 0; for (const [i, j, d] of e0) m = Math.max(m, Math.abs(lp[i].distanceTo(lp[j]) / d - 1)); E.push(m)
      let s = 0; ev.forEach(([vi, d0], i) => { s = Math.max(s, Math.abs(sk(vi).distanceTo(lp[i]) - d0)) }); S.push(s)
    }
    const st = a => { const b = [...a].sort((x, y) => x - y); return { avg: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(3), p95: +b[Math.floor(b.length * 0.95)].toFixed(3), max: +b[b.length - 1].toFixed(3) } }
    return { state: c.state, mode: c.d.mode, bones: c.d.bones.length, eyes: c.eyes.length, faceV: near.length, face: st(F), body: st(Bs), eyeGap: st(E), eyeSlip: st(S.map(x => Math.abs(x - S[0]))), walk: +(c.metrics.walkT || 0).toFixed(1) }
  }, ALL[name])
  console.log(name, JSON.stringify(r))
}
if (h.errs.length) console.log('ERR', h.errs.slice(0, 5))
await h.b.close()
