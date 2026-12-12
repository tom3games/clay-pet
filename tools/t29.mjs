// 作業台いっぱいの立方体（容量MAX）で重くなる件の計測。比べる相手は最初の丸と見本の4本足
import { open } from './lib.mjs'
import { SHAPES } from './shapes.mjs'
const h = await open(process.argv[2] || 'mobile'); const { p } = h
const run = async (name, mk) => {
  const r = await p.evaluate(async ([name, spec, s]) => {
    cp.back(); const c = cp.clay
    if (name.startsWith('cube')) {
      c.reset(); const n = c.n
      for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = c.px(i), y = c.py(j) - (c.floor + s), z = c.pz(k)
        const d = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) - s
        c.f[i + n * (j + n * k)] = Math.max(-1, Math.min(1, -d))
      }
      c.border(); c.dirtyAll(); c.remesh(999); cp.rebuildEyes()
    } else if (spec) cp.build(spec); else cp.resetClay()
    const vol = c.volume()
    const cr = cp.birth(); if (!cr) return { name, vol, err: 'no creature' }
    const bi = cp.birthInfo, q = cr[0]
    const info = { name, vol: +vol.toFixed(2), rigMs: Math.round(bi.rigMs), verts: q.mesh.geometry.attributes.position.count, tris: (q.mesh.geometry.index ? q.mesh.geometry.index.count : 0) / 3, bones: q.skeleton.bones.length, mode: q.d.mode, legs: q.d.nLeg }
    // シミュレーションだけの重さ（描画なし）
    const t0 = performance.now(); cp.simulate(3); info.sim3sMs = Math.round(performance.now() - t0)
    // 実際の描画込みの1コマ
    await new Promise(r => setTimeout(r, 1500))
    const ts = []; let last = performance.now()
    await new Promise(res => { let n = 0; const f = () => { const t = performance.now(); ts.push(t - last); last = t; if (++n < 90) requestAnimationFrame(f); else res() }; requestAnimationFrame(f) })
    ts.sort((a, b) => a - b); info.frameMed = +ts[45].toFixed(1); info.frameP90 = +ts[81].toFixed(1)
    return info
  }, [name, mk, process.argv[3] ? +process.argv[3] : 1.85])
  console.log(JSON.stringify(r))
}
await run('ball', null)
await run('quad', SHAPES.quad)
await run('cube', null)
console.log('errs', h.errs.slice(0, 5))
await h.b.close()
