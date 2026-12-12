// 粘土の量の上限: 太る・足すを指で続けても VOL_MAX あたりで止まり、知らせが出る。上限の手前では普通に増える
import { open, drag, lerpPts } from './lib.mjs'
const h = await open(process.argv[2] || 'mobile'); const { p } = h
const W = await p.evaluate(() => [innerWidth, innerHeight])
const vol = () => p.evaluate(() => +cp.volNow.toFixed(2))
const out = { max: await p.evaluate(() => cp.VOL_MAX), start: await vol() }
const hold = async (x, y, ms) => { const pts = []; for (let i = 0; i < ms / 16; i++) pts.push([x + Math.sin(i) * 3, y + Math.cos(i) * 3]); await drag(h, pts, { wait: 16 }) }
const ctr = await p.evaluate(() => cp.project(new cp.THREE.Vector3(0, cp.FL + 0.85, 0)))
await p.evaluate(() => { cp.setTool('inflate'); cp.setSize(2) })
const v = []
for (let i = 0; i < 14; i++) {
  const a = i * 0.9, r = 40 + (i % 4) * 25
  await hold(ctr[0] + Math.cos(a) * r, ctr[1] + Math.sin(a) * r, 1200); v.push(await vol())
}
out.inflate = v
out.hint = await p.evaluate(() => [document.getElementById('hint').textContent, getComputedStyle(document.getElementById('hint')).opacity])
await p.evaluate(() => { const c = cp.clay; c.reset(); c.addBall(0, cp.FL + 1.25, 0, 1.2); c.dirtyAll(); c.remesh(999); cp.rebuildEyes(); cp.setTool('add'); cp.setSize(2) })
out.addStart = await vol()
const v2 = []
for (let i = 0; i < 16; i++) {
  const a = i * 0.8, e = await p.evaluate(a => cp.project(new cp.THREE.Vector3(Math.cos(a) * 1.1, cp.FL + 1.25 + Math.sin(a) * 1.1, 0.35)), a)
  await drag(h, lerpPts(e, [e[0] + Math.cos(a) * 70, e[1] - Math.sin(a) * 70], 12), { wait: 20 }); v2.push(await vol())
}
out.add = v2
out.hint2 = await p.evaluate(() => [document.getElementById('hint').textContent, getComputedStyle(document.getElementById('hint')).opacity])
out.add = v2
// 上限の後でも生まれる・止まりが短い
const b = await p.evaluate(() => { const c = cp.birth(); return c ? { rigMs: Math.round(cp.birthInfo.rigMs), verts: c[0].mesh.geometry.attributes.position.count } : null })
out.birth = b
await p.screenshot({ path: process.env.SHOT || '/private/tmp/claude-501/s/111970681896/scratchpad/t30.png' })
out.errs = h.errs.slice(0, 5)
console.log(JSON.stringify(out))
await h.b.close()
