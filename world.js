// 図鑑の遊び場: 草原・公園・砂浜・雪。置いてある物もペットと同じ粘土の作り方（Clay）で作る
import * as THREE from './vendor/three.module.min.js'
import { Clay, surfaceNets, makeClayMaterial, vnoise } from './clay.js?v=3'
import { rng } from './voice.js?v=3'

export const KINDS = ['meadow', 'park', 'beach', 'snow']
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, V = (x, y, z) => new THREE.Vector3(x, y, z)
const rgb = h => [h >> 16, h >> 8 & 255, h & 255]
let mat = null
const M = () => mat || (mat = makeClayMaterial())

// ---- 粘土の小物 ----
// spec: [ax,ay,az, bx,by,bz, ra,rb, 色]。一辺 4 の箱の中、y は床から上
const cache = {}
function clayGeo(key, spec, n = 40, dy = 0) {
  if (cache[key]) return cache[key]
  const c = new Clay(n); c.c.fill(200)
  for (const s of spec) { const col = rgb(s[8]); c.opAdd(s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[9] || 0.05, col, false) }
  c.border()
  const r = surfaceNets(c, 0, 0, 0, n, n, n), g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(r.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(r.nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(r.col, 3)); g.setIndex(new THREE.BufferAttribute(r.idx, 1))
  // 色は一番近い部品の色にする（格子の色を混ぜると、境目に下地の灰色がにじむ）
  const P = r.pos, N = P.length / 3, cols = spec.map(s => new THREE.Color(s[8]))
  for (let i = 0; i < N; i++) {
    let bi = 0, bv = -1e9; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]
    spec.forEach((s, k) => { const ux = s[3] - s[0], uy = s[4] - s[1], uz = s[5] - s[2], l2 = ux * ux + uy * uy + uz * uz || 1e-9, t = clamp(((x - s[0]) * ux + (y - s[1]) * uy + (z - s[2]) * uz) / l2, 0, 1), d = s[6] + (s[7] - s[6]) * t - Math.hypot(x - s[0] - ux * t, y - s[1] - uy * t, z - s[2] - uz * t); if (d > bv + 0.004) { bv = d; bi = k } })
    const q = cols[bi]; r.col[i * 3] = q.r; r.col[i * 3 + 1] = q.g; r.col[i * 3 + 2] = q.b
  }
  g.translate(0, dy - c.floor, 0); g.computeBoundingSphere(); return cache[key] = g
}
const ball = (x, y, z, r, c) => [x, y, z, x, y, z, r, r, c]
const tint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g }
const ringOf = (n, f) => Array.from({ length: n }, (_, i) => f(Math.cos(i / n * TAU), Math.sin(i / n * TAU), i))
const span = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1))
const PROP = {
  tree: () => clayGeo('tree', [[0, 0, 0, 0.05, 1.7, 0, 0.3, 0.2, 0x9a6f4e], ball(0, 2.35, 0, 0.82, 0x7fae6b), ball(0.6, 2.05, 0.2, 0.56, 0x86b571), ball(-0.6, 2.15, -0.1, 0.58, 0x76a663), ball(0.1, 2.95, 0, 0.52, 0x8fbd78), ball(0.35, 2.5, 0.72, 0.13, 0xd9614c), ball(-0.45, 2.1, 0.5, 0.13, 0xd9614c), ball(0.95, 2.2, 0.55, 0.13, 0xd9614c), ball(-0.2, 2.85, 0.6, 0.12, 0xd9614c)]),
  fir: () => clayGeo('fir', [[0, 0, 0, 0, 0.9, 0, 0.22, 0.2, 0x8a6348], [0, 0.95, 0, 0, 1.75, 0, 0.95, 0.2, 0x6f9c86], [0, 1.65, 0, 0, 2.4, 0, 0.72, 0.15, 0x7aa78f], [0, 2.3, 0, 0, 3.1, 0, 0.5, 0.07, 0x84b098], ball(0, 3.1, 0, 0.17, 0xf4f3ee), ball(0.5, 2.0, 0.35, 0.22, 0xf4f3ee), ball(-0.55, 1.35, 0.4, 0.26, 0xf4f3ee), ball(0.1, 1.35, 0.72, 0.22, 0xf4f3ee)]),
  palm: () => clayGeo('palm', [[0, 0, 0, 0.15, 1.1, 0, 0.26, 0.2, 0xa87f58], [0.15, 1.1, 0, 0.5, 2.3, 0, 0.2, 0.15, 0xb38b62], ...ringOf(7, (c, s) => [0.5, 2.45, 0, 0.5 + c * 0.75, 2.7, s * 0.75, 0.16, 0.17, 0x77ab6a]), ...ringOf(7, (c, s) => [0.5 + c * 0.75, 2.7, s * 0.75, 0.5 + c * 1.3, 2.2, s * 1.3, 0.17, 0.07, 0x84b676]), ball(0.65, 2.25, 0.2, 0.17, 0x7a5238), ball(0.35, 2.22, 0.22, 0.17, 0x7a5238)], 52),
  bush: () => clayGeo('bush', [ball(0, 0.5, 0, 0.75, 0x84b06d), ball(0.75, 0.4, 0.1, 0.55, 0x7ba765), ball(-0.7, 0.4, 0, 0.58, 0x8dba75)]),
  rock: () => clayGeo('rock', [ball(0, 0.35, 0, 0.75, 0xb9b1a6), ball(0.6, 0.3, 0.25, 0.5, 0xaca498)]),
  mush: () => clayGeo('mush', [[0, 0, 0, 0, 1.1, 0, 0.4, 0.32, 0xf3ead9], [-0.35, 1.35, 0, 0.35, 1.35, 0, 0.68, 0.68, 0xd8604d], ball(0.3, 1.8, 0.45, 0.2, 0xf7efe2), ball(-0.45, 1.75, 0.35, 0.18, 0xf7efe2), ball(0, 1.95, -0.2, 0.2, 0xf7efe2)]),
  flower: c => clayGeo('flower' + c, [[0, 0, 0, 0, 1.7, 0, 0.17, 0.15, 0x82b069], ...ringOf(5, (a, b) => ball(a * 0.6, 1.95, b * 0.6, 0.42, c)), ball(0, 2.1, 0, 0.36, 0xf2cd5c)], 30),
  fence: () => clayGeo('fence', [...[-1.5, -0.5, 0.5, 1.5].map(x => [x, 0, 0, x, 1.0, 0, 0.17, 0.15, 0xf5ecdd]), [-1.8, 0.4, 0, 1.8, 0.4, 0, 0.11, 0.11, 0xf5ecdd], [-1.8, 0.78, 0, 1.8, 0.78, 0, 0.11, 0.11, 0xf5ecdd]], 48),
  bench: () => clayGeo('bench', [...[-0.3, 0, 0.3].map(z => [-1.2, 0.65, z, 1.2, 0.65, z, 0.15, 0.15, 0xc98f62]), [-1.2, 1.1, -0.42, 1.2, 1.1, -0.42, 0.14, 0.14, 0xc98f62], [-1.2, 1.45, -0.5, 1.2, 1.45, -0.5, 0.14, 0.14, 0xc98f62], ...[-0.95, 0.95].flatMap(x => [[x, 0, 0.3, x, 0.6, 0.3, 0.13, 0.13, 0x8b8f96], [x, 0, -0.3, x, 1.5, -0.5, 0.13, 0.11, 0x8b8f96]])], 48),
  slide: () => clayGeo('slide', [...[-0.6, 0.6].flatMap(x => [[x, 0, -1.8, x, 2.6, -1.15, 0.13, 0.13, 0xe8bf55], [x, 0, -0.55, x, 1.9, -0.75, 0.13, 0.13, 0xe8bf55], [x * 1.12, 2.2, -0.7, x * 1.12, 0.55, 1.2, 0.14, 0.14, 0xd9705a], [x * 1.12, 0.55, 1.2, x * 1.12, 0.45, 1.72, 0.14, 0.14, 0xd9705a]]), ...[0.45, 0.85, 1.25, 1.65].map(y => [-0.55, y, -1.8 + y * 0.25, 0.55, y, -1.8 + y * 0.25, 0.11, 0.11, 0x79a8c4]), ...span(-0.5, 0.5, 5).flatMap(x => [[x, 1.95, -1.2, x, 1.95, -0.7, 0.15, 0.15, 0x79a8c4], [x, 1.93, -0.7, x, 0.28, 1.2, 0.14, 0.14, 0xe58b72], [x, 0.28, 1.2, x, 0.2, 1.72, 0.14, 0.14, 0xe58b72]])], 64),
  tramp: () => clayGeo('tramp', [...ringOf(16, (c, s) => [c * 1.4, 0.5, s * 1.4, Math.cos(Math.atan2(s, c) + TAU / 16) * 1.4, 0.5, Math.sin(Math.atan2(s, c) + TAU / 16) * 1.4, 0.2, 0.2, 0x79a8c4]), ...ringOf(6, (c, s) => [c * 1.4, 0, s * 1.4, c * 1.4, 0.45, s * 1.4, 0.15, 0.15, 0x5f8dab])], 48),
  parasol: () => clayGeo('parasol', [[0, 0, 0, 0, 3.0, 0, 0.1, 0.1, 0xf3ead9], ...ringOf(12, (c, s, i) => [0, 3.05, 0, c * 1.45, 2.5, s * 1.45, 0.2, 0.36, i % 2 ? 0xf6efe2 : 0xe27d68]), ball(0, 3.3, 0, 0.16, 0xf2cd5c)], 52),
  castle: () => clayGeo('castle', [ball(0, 0.15, 0, 1.1, 0xe3c486), ...[[-0.85, -0.6], [0.85, -0.6], [-0.85, 0.65], [0.85, 0.65]].flatMap(([x, z]) => [[x, 0, z, x, 1.2, z, 0.4, 0.36, 0xdfbd7c], [x, 1.35, z, x, 1.75, z, 0.4, 0.06, 0xe8cd96]]), [0, 0.6, 0, 0, 1.7, 0, 0.55, 0.48, 0xe3c486], [0, 1.95, 0, 0, 2.6, 0, 0.55, 0.08, 0xd9705a]], 48),
  snowman: () => clayGeo('snowman', [ball(0, 0.75, 0, 0.85, 0xf6f5f1), ball(0, 2.0, 0, 0.62, 0xf6f5f1), [0, 2.0, 0.6, 0, 1.95, 1.0, 0.13, 0.05, 0xe2894a], ball(-0.23, 2.2, 0.55, 0.1, 0x3b3029), ball(0.23, 2.2, 0.55, 0.1, 0x3b3029), [-0.75, 1.1, 0, -1.4, 1.7, 0.1, 0.08, 0.06, 0x7c5a42], [0.75, 1.1, 0, 1.4, 1.7, 0.1, 0.08, 0.06, 0x7c5a42], ...ringOf(10, (c, s) => ball(c * 0.5, 1.48, s * 0.5, 0.17, 0xd9614c))], 52),
  star: () => clayGeo('star', ringOf(5, (c, s) => [0, 0.2, 0, c * 1.3, 0.15, s * 1.3, 0.5, 0.2, 0xe58b5f]), 32),
  cloud: () => clayGeo('cloud', [ball(0, 1.5, 0, 0.9, 0xfbfaf6), ball(0.95, 1.35, 0.1, 0.65, 0xfbfaf6), ball(-0.95, 1.35, 0, 0.68, 0xfbfaf6), ball(0.35, 1.95, 0, 0.6, 0xfbfaf6)], 32),
  ball: (a, b) => clayGeo('ball' + a, [ball(0, 2, 0, 1.4, a), ...[[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(([x, y, z]) => ball(x * 0.83, 2 + y * 0.83, z * 0.83, 0.62, b))], 52, -2 + 0.5 * 4 / 51),
}
const mesh = (g, s = 1) => { const m = new THREE.Mesh(g, M()); m.scale.setScalar(s); m.castShadow = m.receiveShadow = true; return m }

const LOOK = {
  meadow: { ground: 0xa9ca83, ground2: 0x94ba72, sky: 0xcfe7ec, amb: ['snd/amb_birds.mp3', 0.16], ball: [0xd9705a, 0xf3ead9] },
  park: { ground: 0xd9c49a, ground2: 0xa9c17f, sky: 0xf6dcc0, amb: ['snd/amb_birds.mp3', 0.12], ball: [0x79a8c4, 0xf2cd5c] },
  beach: { ground: 0xecd9ae, ground2: 0xe4cc9a, sky: 0xbfe3ea, amb: ['snd/amb_sea.mp3', 0.16], ball: [0xf6efe2, 0xe27d68] },
  snow: { ground: 0xf1f3f3, ground2: 0xe3e9ec, sky: 0xcfdde6, amb: ['snd/amb_wind.mp3', 0.2], ball: [0xf8f8f5, 0xf1f3f3] },
}
const K = 1.4
export const R = 5.8   // ペットが動ける半径

export class World {
  constructor(scene, kind, floor, hooks) {
    this.scene = scene; this.kind = kind; this.floor = floor; this.hooks = hooks; this.t = 0
    this.group = new THREE.Group(); scene.add(this.group)
    this.solids = []; this.tall = []; this.pets = []; this.flies = []; this.own = []
    const L = this.look = LOOK[kind]
    scene.background = new THREE.Color(L.sky); scene.fog = new THREE.Fog(L.sky, 24, 50)
    this.ground(L); this['_' + kind](rng(KINDS.indexOf(kind) * 977 + 31))
    const r0 = kind === 'snow' ? 0.36 : 0.46
    this.ball = { m: mesh(PROP.ball(...L.ball)), r: r0, p: V(1.6, floor + r0, 1.3), v: V(0, 0, 0), q: new THREE.Quaternion() }
    this.group.add(this.ball.m); this._ballPose()
  }
  ground(L) {
    const g = new THREE.RingGeometry(0.01, 46, 72, 46); g.rotateX(-Math.PI / 2)
    const p = g.attributes.position, col = new Float32Array(p.count * 3), a = new THREE.Color(L.ground), b = new THREE.Color(L.ground2), c = new THREE.Color()
    for (let i = 0; i < p.count; i++) {
      // 中ほどを細かく、遠くを粗く
      let x = p.getX(i), z = p.getZ(i); const q = Math.hypot(x, z), k = q / 46; x *= 0.25 + 0.75 * k; z *= 0.25 + 0.75 * k
      const d = Math.hypot(x, z), far = clamp((d - 9) / 10, 0, 1)
      let y = far * far * 1.4 * (0.6 + 1.6 * vnoise(x * 0.16 + 9, 1, z * 0.16 + 5)); if (this.kind === 'beach' && z < 0) y = -0.4 * clamp((-z - 4) / 6, 0, 1)
      p.setXYZ(i, x, y, z)
      const mix = this.kind === 'park' ? clamp((d - 6 + vnoise(x * 1.3, 2, z * 1.3)) * 2.5, 0, 1) : clamp(0.5 + vnoise(x * 0.5, 3, z * 0.5) * 1.6, 0, 1)
      c.copy(a).lerp(b, mix); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals()
    const m = new THREE.Mesh(g, M()); m.position.y = this.floor; m.receiveShadow = true; this.group.add(m); this.own.push(g)
  }
  // 置く。solid=ぶつかる半径、tall=カメラの前に来たらつぶれる半径
  put(g, x, z, s = 1, o = {}) {
    if (!o.raw) { x *= K; z *= K; s *= 1.2 }
    const m = mesh(g, s); m.position.set(x, this.floor + (o.y || 0), z); m.rotation.y = o.ry || 0; this.group.add(m)
    if (o.solid) this.solids.push({ x, z, r: o.solid * 1.2 }); if (o.tall) this.tall.push({ m, x, z, r: o.tall * 1.2, s, k: 1 }); return m
  }
  scatter(r, n, gs, s0, s1, lo, hi, o = {}) {
    const by = gs.map(() => []); const tmp = new THREE.Object3D()
    for (let i = 0; i < n; i++) { const a = r() * TAU, d = lo + (hi - lo) * Math.sqrt(r()) * K; tmp.position.set(Math.cos(a) * d, this.floor - 0.02, Math.sin(a) * d); tmp.rotation.set(0, r() * TAU, 0); tmp.scale.setScalar(s0 + (s1 - s0) * r()); tmp.updateMatrix(); if (o.skip && o.skip(tmp.position)) continue; by[i % gs.length].push(tmp.matrix.clone()) }
    gs.forEach((g, i) => { const m = new THREE.InstancedMesh(g, M(), by[i].length); by[i].forEach((x, k) => m.setMatrixAt(k, x)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m) })
  }
  clouds(r) { this.cl = []; for (let i = 0; i < 6; i++) { const m = mesh(PROP.cloud(), 0.9 + r() * 0.7), a = -2.4 + i * 0.85 + r() * 0.4; m.material = M(); m.castShadow = false; m.position.set(Math.sin(a) * 25, 6 + r() * 4, -Math.cos(a) * 25); this.group.add(m); this.cl.push(m) } }
  _meadow(r) {
    this.put(PROP.tree(), -4.6, -4.4, 1.25, { solid: 0.8, tall: 1.5 }); this.put(PROP.tree(), 5.4, -3.6, 1.05, { tall: 1.4, ry: 2 }); this.put(PROP.tree(), -7.2, 1.5, 1.2, { tall: 1.5, ry: 1 }); this.put(PROP.tree(), 2.2, -9, 1.5, { tall: 1.7, ry: 3 }); this.put(PROP.tree(), 7.5, 4.6, 1.2, { tall: 1.5, ry: 4 })
    for (let i = 0; i < 6; i++) this.put(PROP.fence(), -7.5 + i * 3, -7.2 + Math.sin(i) * 0.3, 0.8, { ry: Math.sin(i * 2) * 0.1 })
    this.put(PROP.bush(), 4.6, -5.4, 0.9); this.put(PROP.bush(), -5.6, -2.2, 0.7); this.put(PROP.rock(), 5.4, 1.4, 0.6)
    this.scatter(r, 70, [0xf2f0e6, 0xeba7a0, 0xe9c863, 0xb9a2d0].map(c => PROP.flower(c)), 0.13, 0.22, 1.2, 10)
    this.scatter(r, 9, [PROP.mush()], 0.18, 0.34, 4.8, 9); this.clouds(r)
    for (let i = 0; i < 2; i++) this.flies.push(this.fly([0xf2cd5c, 0xe9a0b2][i], i))
    this.nap = [V(-4.4, 0, -4)]
  }
  _park(r) {
    const sl = this.slide = { x: -1.3, z: -2.7, ry: 1.2, s: 1.3 }; this.put(PROP.slide(), sl.x, sl.z, sl.s, { ry: sl.ry, raw: 1 })
    const T = (x, y, z) => { const c = Math.cos(sl.ry), s = Math.sin(sl.ry); return V(sl.x + (x * c + z * s) * sl.s, y * sl.s, sl.z + (-x * s + z * c) * sl.s) }
    sl.foot = T(0, 0, -2.45); sl.top = T(0, 2.1, -1.0); sl.lip = T(0, 1.98, -0.6); sl.low = T(0, 0.42, 1.2); sl.end = T(0, 0, 2.7); sl.solids = [[-1.3], [-0.5], [0.3], [1.1]].map(([z]) => { const q = T(0, 0, z); const o = { x: q.x, z: q.z, r: 0.85 }; this.solids.push(o); return o })
    const tr = this.tramp = { x: 3.2, z: 1.7, r: 1.25, h: 0.5, y: 0.5, o: null }; tr.o = { x: tr.x, z: tr.z, r: 1.5 }; this.solids.push(tr.o); this.put(PROP.tramp(), tr.x, tr.z, 1, { raw: 1 })
    const pad = tint(new THREE.CylinderGeometry(1.36, 1.36, 0.07, 40), 0x4e4a52); this.own.push(pad); this.pad = new THREE.Mesh(pad, M()); this.pad.receiveShadow = true; this.pad.position.set(tr.x, this.floor + tr.h, tr.z); this.group.add(this.pad)
    this.put(PROP.bench(), 0.3, -5.3, 0.8); this.put(PROP.tree(), -5.8, -4.6, 1.2, { tall: 1.5 }); this.put(PROP.tree(), 5.6, -4.8, 1.35, { tall: 1.6, ry: 2 }); this.put(PROP.tree(), 7.4, 2.6, 1.1, { tall: 1.4, ry: 1 }); this.put(PROP.tree(), -7.4, 2.2, 1.2, { tall: 1.5, ry: 4 })
    for (let i = 0; i < 12; i++) { const a = -2.5 + i * 0.42; this.put(PROP.bush(), Math.sin(a) * 7, -Math.cos(a) * 7, 0.55 + (i % 3) * 0.12, { ry: i }) }
    this.scatter(r, 30, [0xf2f0e6, 0xeba7a0].map(c => PROP.flower(c)), 0.12, 0.2, 5.4, 11); this.clouds(r); this.nap = [V(0.4, 0, -5)]
  }
  _beach(r) {
    const g = tint(new THREE.PlaneGeometry(90, 40, 60, 30).rotateX(-Math.PI / 2), 0x6fb9c4); this.own.push(g); this.sea = new THREE.Mesh(g, M()); this.sea.receiveShadow = true; this.group.add(this.sea)
    const f = tint(new THREE.PlaneGeometry(90, 0.5, 90, 2).rotateX(-Math.PI / 2), 0xf8f6ef); this.own.push(f); const q = f.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, q.getZ(i) * (0.6 + vnoise(q.getX(i) * 0.9, 0, 0)) + Math.sin(q.getX(i) * 0.8) * 0.18); this.foam = new THREE.Mesh(f, M()); this.group.add(this.foam)
    this.waveZ = -3.6
    this.put(PROP.palm(), -4.9, 0.4, 1.35, { tall: 1.7, solid: 0.5 }); this.put(PROP.palm(), 6.2, 1.8, 1.2, { tall: 1.6, ry: 2.4 }); this.put(PROP.parasol(), 3.7, 0.6, 0.8, { solid: 0.2, tall: 1.2 })
    const c = this.castle = { x: -3.0, z: 1.4, k: 1, hit: 0 }; c.m = this.put(PROP.castle(), c.x, c.z, 0.65, { raw: 1 })
    this.scatter(r, 12, [PROP.star()], 0.1, 0.17, 1.5, 8, { skip: p => p.z < -2 }); this.put(PROP.rock(), -5.6, -5.4, 1.1); this.put(PROP.rock(), 6.8, -6.5, 1.5, { ry: 2 }); this.clouds(r); this.nap = [V(4, 0, 1.8)]
  }
  _snow(r) {
    for (const [x, z, s] of [[-5, -4.2, 1.25], [-6.8, 0.6, 1.1], [5.6, -4.4, 1.4], [7, 2.4, 1.1], [1.6, -8.4, 1.6], [-2.6, -8.8, 1.3]]) this.put(PROP.fir(), x, z, s, { tall: 1.1 * s, ry: x })
    this.put(PROP.snowman(), 3.0, -2.6, 0.85, { solid: 0.8, ry: -0.4 }); this.put(PROP.rock(), -4.2, -5.6, 0.7)
    const N = 160, p = new Float32Array(N * 3); for (let i = 0; i < N; i++) { p[i * 3] = (r() - 0.5) * 18; p[i * 3 + 1] = r() * 8; p[i * 3 + 2] = (r() - 0.5) * 18 }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.own.push(g); this.flakes = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09 })); this.group.add(this.flakes); this.nap = [V(-3.4, 0, -3.2)]
  }
  fly(color, i) {
    const g = new THREE.Group(), wg = tint(new THREE.SphereGeometry(0.2, 12, 8).scale(1, 0.16, 1.25).translate(0.2, 0, 0), color), bg = tint(new THREE.CapsuleGeometry(0.045, 0.24, 4, 8).rotateX(Math.PI / 2), 0x4b413b); this.own.push(wg, bg)
    const a = new THREE.Mesh(wg, M()), b = new THREE.Mesh(wg, M()); b.scale.x = -1; a.castShadow = true; g.add(a, b, new THREE.Mesh(bg, M())); this.group.add(g); return { g, a, b, ph: i * 3, p: V(2, 1.2, 0), away: 0 }
  }
  _ballPose() { const b = this.ball; b.m.position.copy(b.p); b.m.quaternion.copy(b.q); b.m.scale.setScalar(b.r / 1.42) }
  throwBall(x, z, from) { const b = this.ball, q = Math.hypot(x, z), k = Math.min(1, R / (q || 1)); x *= k; z *= k; b.p.set(from.x * 0.45 + x * 0.55, 2.6, from.z * 0.45 + z * 0.55); const T = 0.75; b.v.set((x - b.p.x) / T, (this.floor + b.r - b.p.y + 4.5 * T * T) / T, (z - b.p.z) / T) }
  step(dt, camP, look) {
    this.t += dt; const t = this.t, F = this.floor, b = this.ball
    b.v.y -= 9 * dt; b.p.addScaledVector(b.v, dt)
    if (b.p.y < F + b.r) { b.p.y = F + b.r; if (b.v.y < -1.2) { this.hooks.sfx('plop', { vol: Math.min(0.35, -b.v.y * 0.06), rate: 0.75 }); b.v.y *= -0.45 } else b.v.y = 0; const k = Math.exp(-dt * 1.1); b.v.x *= k; b.v.z *= k }
    const q = Math.hypot(b.p.x, b.p.z), lim = R - 0.2; if (q > lim) { const nx = b.p.x / q, nz = b.p.z / q, vn = b.v.x * nx + b.v.z * nz; b.p.x = nx * lim; b.p.z = nz * lim; if (vn > 0) { b.v.x -= 1.6 * vn * nx; b.v.z -= 1.6 * vn * nz } }
    if (b.p.y < F + b.r + 0.6) for (const s of this.solids) { const dx = b.p.x - s.x, dz = b.p.z - s.z, d = Math.hypot(dx, dz) || 1e-3, o = s.r + b.r - d; if (o > 0) { b.p.x += dx / d * o; b.p.z += dz / d * o; const vn = (b.v.x * dx + b.v.z * dz) / d; if (vn < 0) { b.v.x -= 1.5 * vn * dx / d; b.v.z -= 1.5 * vn * dz / d } } }
    const sp = Math.hypot(b.v.x, b.v.z)
    if (sp > 0.01) { b.q.premultiply(new THREE.Quaternion().setFromAxisAngle(V(b.v.z / sp, 0, -b.v.x / sp), sp * dt / b.r)).normalize()
      // 雪玉は転がすほど太る。太りすぎると崩れて元に戻る
      if (this.kind === 'snow' && b.v.y === 0) { b.r += sp * dt * 0.03; if (b.r > 0.95) { b.r = 0.3; this.hooks.sfx('splat', { vol: 0.6, rate: 0.8 }) } } }
    this._ballPose()
    for (const f of this.flies) {
      f.away = Math.max(0, f.away - dt); const a = t * 0.35 + f.ph, tx = Math.cos(a) * 3.4 + Math.sin(t * 0.9 + f.ph) * 0.8, tz = Math.sin(a * 1.2) * 3.2, ty = F + 0.9 + Math.sin(t * 1.7 + f.ph) * 0.3 + (f.away > 0 ? 1.4 : 0), k = Math.min(1, dt * 1.6)
      const dx = tx - f.p.x, dz = tz - f.p.z; f.p.x += dx * k; f.p.z += dz * k; f.p.y += (ty - f.p.y) * k; f.g.position.copy(f.p); f.g.rotation.y = Math.atan2(dx, dz); const w = Math.sin(t * 16 + f.ph) * 0.9; f.a.rotation.z = w; f.b.rotation.z = -w
    }
    if (this.cl) this.cl.forEach((m, i) => { m.position.x += Math.sin(t * 0.1 + i) * dt * 0.08 })
    if (this.sea) { const z = this.waveZ = -4.6 + Math.sin(t * 0.75) * 1.3; this.sea.position.set(0, F + 0.035, z - 20); this.foam.position.set(0, F + 0.05, z + 0.05) }
    if (this.castle) { const c = this.castle; c.hit = Math.max(0, c.hit - dt); c.k += ((c.hit > 0 ? 0.16 : 1) - c.k) * Math.min(1, dt * (c.hit > 0 ? 9 : 1.5)); c.m.scale.set(0.65 * (1.25 - 0.25 * c.k), 0.65 * c.k, 0.65 * (1.25 - 0.25 * c.k)) }
    if (this.pad) { const tr = this.tramp; tr.y += (tr.h - tr.y) * Math.min(1, dt * 12); this.pad.position.y = F + tr.y }
    if (this.flakes) { const p = this.flakes.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) - dt * (0.5 + (i % 5) * 0.12); if (y < 0) y += 8; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t + i) * dt * 0.15) } p.needsUpdate = true }
    // カメラとペットの間に来た木は、ぺたんとつぶれて道をあける
    const ax = camP.x, az = camP.z, bx = look.x - ax, bz = look.z - az, l2 = bx * bx + bz * bz || 1
    for (const o of this.tall) { const u = ((o.x - ax) * bx + (o.z - az) * bz) / l2, d = Math.hypot(o.x - ax - bx * u, o.z - az - bz * u), hide = u > -0.15 && u < 0.86 && d < o.r; o.k += ((hide ? 0.03 : 1) - o.k) * Math.min(1, dt * 7); o.m.scale.y = o.s * o.k }
    for (const p of this.pets) p.step(dt)
    // 重ならないように押し合う
    for (let i = 0; i < this.pets.length; i++) for (let j = i + 1; j < this.pets.length; j++) { const A = this.pets[i], B = this.pets[j]; if (A.held || B.held) continue; const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz) || 1e-3, o = (A.reach + B.reach) * 0.85 - d; if (o > 0) { const k = Math.min(o, dt * 2) / 2; A.c.px -= dx / d * k; A.c.pz -= dz / d * k; B.c.px += dx / d * k; B.c.pz += dz / d * k } }
  }
  dispose() { this.scene.remove(this.group); for (const g of this.own) g.dispose(); this.group.traverse(o => { if (o.isInstancedMesh) o.dispose() }); this.scene.fog = null }
}

// ---- 遊ぶ順番を決める係（1匹に1つ） ----
export class Pet {
  constructor(c, dna, seed, world, cry) {
    this.c = c; this.dna = dna; this.w = world; this.cryFn = cry; this.r = rng(seed ^ (Date.now() & 0xffff)); const own = rng(seed)
    this.el = 0; this.vy = 0; this.base = 0; this.held = false; this.next = 2 + this.r() * 3; this.name = ''
    // 気質: 足の速さ・跳ねやすさ・おしゃべり・好きな遊びは1匹ずつ違う
    this.temper = { sp: 1.25 + own() * 0.7, hop: 0.6 + own() * 0.9, chat: 5 + own() * 8, like: own() }
    c.vmax = Math.max(0.75, c.vmax) * this.temper.sp; c.stepDur /= 1.9; c.strideThr *= 1.25
    // 何匹もいるので、床に埋まらないかを見る点を間引く
    c.allIdx = c.allIdx.filter((_, i) => i % 4 === 0); c.bodyIdx = c.bodyIdx.filter((_, i) => i % 3 === 0); c.bound = R; c.ctl = {}; c.state = 'alive'; c.stand = 1; c.immune = 2; c.eyes.forEach(e => { e.open = 1 })
    this.reach = c.d.Rb + 0.22; this.last = ''; this.g = null
  }
  get x() { return this.c.d.B.x + this.c.px } get z() { return this.c.d.B.z + this.c.pz }
  at(x, z) { this.c.px = x - this.c.d.B.x; this.c.pz = z - this.c.d.B.z }
  say(mood, vol) { if (this.cryFn(this.dna, mood, vol)) { this.c.puff = 1; this.next = this.temper.chat * (0.7 + this.r() * 0.8) } }
  hop(v = 2.4) { if (this.el <= this.base + 0.01 && this.c.state === 'alive') this.vy = v * this.temper.hop }
  poke() { if (this.c.state === 'sleep') this.wake(); this.say('happy'); this.hop(3) }
  wake() { this.c.state = 'alive'; this.c.stT = 0; this.c.immune = 2 }
  force(name) { if (this.held) return; if (this.c.state === 'sleep') this.wake(); this.last = name; this.g = this[name]() }
  step(dt) {
    const c = this.c, w = this.w; this.dt = dt
    this.next -= dt; if (this.next < 0) { if (c.state === 'sleep') { w.hooks.sfx('snore', { vol: 0.25, rate: Math.min(1.5, this.dna.rate) }); this.next = 2.6 } else this.say('hi', 0.45) }
    if (!this.held) {
      this.vy -= 9 * dt; this.el += this.vy * dt
      if (this.el <= this.base) { if (this.vy < -1.6) { c.puff = 1; w.hooks.sfx('plop', { vol: Math.min(0.3, -this.vy * 0.05), rate: 0.8 }) } this.el = this.base; this.vy = 0 }
      for (const s of w.solids) { if (s.off) continue; const dx = this.x - s.x, dz = this.z - s.z, d = Math.hypot(dx, dz) || 1e-3, o = s.r + c.d.Rb * 0.6 - d; if (o > 0) { c.px += (dx / d - dz / d * 0.5) * Math.min(o, dt * 3); c.pz += (dz / d + dx / d * 0.5) * Math.min(o, dt * 3) } }
    }
    if (c.state !== 'fall' && c.state !== 'recover') { if (!this.g) { this.g = this.choose() } if (this.g.next().done) { this.g = null; this.release() } }
    c.setCam(w.cam.clone().sub(V(0, this.el, 0))); c.step(dt); c.group.position.y = this.el
  }
  release() { this.held = false; this.c.ride = false; this.base = 0; this.c.ctl = {} }
  choose() {
    const w = this.w, l = ['wander', 'kick', 'kick', 'greet', 'zoom', 'sleepy']
    if (w.flies.length) l.push('chase', 'chase'); if (w.slide) l.push('ride', 'ride', 'bounce', 'bounce'); if (w.sea) l.push('waves', 'waves'); if (w.castle) l.push('smash'); if (w.pets.length > 1) l.push('tag', 'tag')
    l.push(l[Math.floor(this.temper.like * l.length)])
    let k; do { k = l[Math.floor(this.r() * l.length)] } while (k === this.last); this.last = k; return this[k]()
  }
  *wait(s) { while (s > 0) { s -= this.dt; yield } }
  *go(f, near = 0.4, limit = 14, mul = 1) { let s = limit; for (;;) { const g = f(); if (Math.hypot(g.x - this.x, g.z - this.z) <= near) return true; if ((s -= this.dt) < 0) { this.c.ctl = {}; return false } this.c.ctl = { goal: g, near: near * 0.8, mul }; yield } }
  *wander() { const a = this.r() * TAU, d = 1 + this.r() * 4; yield* this.go(() => ({ x: Math.cos(a) * d, z: Math.sin(a) * d }), 0.4, 7); this.c.ctl = {}; yield* this.wait(0.8 + this.r()) }
  *greet() { const q = this.w.cam, l = Math.hypot(q.x, q.z) || 1; yield* this.go(() => ({ x: q.x / l * 3.6, z: q.z / l * 3.6 }), 0.5, 8, 1.2); this.c.ctl = { face: 'cam' }; yield* this.wait(1); this.say('happy'); this.hop(2.6); yield* this.wait(0.7); this.hop(2.2); yield* this.wait(1.4) }
  *zoom() { const s = this.r() < 0.5 ? 1 : -1; let a = Math.atan2(this.z, this.x), t = 7; this.say('happy'); while (t > 0) { t -= this.dt; a += s * this.dt * 0.9; this.c.ctl = { goal: { x: Math.cos(a) * 3.8, z: Math.sin(a) * 3.8 }, near: 0.2, mul: 1.7 }; if (this.r() < this.dt * 1.4) this.hop(2); yield } this.c.ctl = {}; yield* this.wait(1) }
  *sleepy() { const n = this.w.nap[0]; yield* this.go(() => n, 0.8, 8); this.c.ctl = {}; yield* this.wait(0.6); this.say('sleepy'); yield* this.wait(0.8); this.c.state = 'sleep'; this.next = 1.5; yield* this.wait(6 + this.r() * 4); if (this.c.state === 'sleep') this.wake(); yield* this.wait(0.8); this.say('hi') }
  *kick() {
    const b = this.w.ball
    for (let i = 0; i < 3 + Math.floor(this.r() * 3); i++) {
      if (!(yield* this.go(() => b.p, this.reach + b.r * 0.8, 14, 1.35))) return
      // 真ん中寄りへ蹴る（端に張り付かないように）
      const cx = -b.p.x * 0.4 + (this.r() - 0.5) * 2.4, cz = -b.p.z * 0.4 + (this.r() - 0.5) * 2.4; let dx = b.p.x - this.x + cx * 0.5, dz = b.p.z - this.z + cz * 0.5; const l = Math.hypot(dx, dz) || 1, pw = 2.4 + this.r() * 1.6
      b.v.set(dx / l * pw, 1.5 + this.r() * 1.8, dz / l * pw); this.w.hooks.sfx('sq', { vol: 0.35, rate: 0.9 }); this.c.puff = 1; if (this.r() < 0.5) this.say('happy'); yield* this.wait(0.35)
    }
  }
  *chase() { const f = this.w.flies[Math.floor(this.r() * this.w.flies.length)]; for (let i = 0; i < 3; i++) { if (!(yield* this.go(() => f.p, 0.8, 11, 1.4))) return; this.hop(3.4); f.away = 2; if (i === 1) this.say('happy'); yield* this.wait(0.9) } }
  *tag() { const o = this.w.pets.filter(p => p !== this); const q = o[Math.floor(this.r() * o.length)]; if (!q) return; if (!(yield* this.go(() => ({ x: q.x, z: q.z }), this.reach + q.reach, 14, 1.5))) return; this.say('happy'); this.hop(2.4); q.poke(); yield* this.wait(0.6); let t = 4; while (t > 0) { t -= this.dt; const dx = this.x - q.x, dz = this.z - q.z, l = Math.hypot(dx, dz) || 1; this.c.ctl = { goal: { x: this.x + dx / l * 1.5 - this.x * 0.5, z: this.z + dz / l * 1.5 - this.z * 0.5 }, mul: 1.4 }; yield } }
  *waves() { for (let i = 0; i < 2; i++) { const x = this.x * 0.7; yield* this.go(() => ({ x, z: -3.8 }), 0.4, 8); this.c.ctl = { face: Math.PI }; let t = 9, z0 = this.w.waveZ, seen = false; while (t > 0) { t -= this.dt; const up = this.w.waveZ > z0; z0 = this.w.waveZ; if (up && this.w.waveZ > -4.5 && seen) break; if (!up) seen = true; yield } this.say('yelp'); this.hop(2.2); yield* this.go(() => ({ x, z: 0.4 }), 0.5, 5, 1.8); this.c.ctl = { face: Math.PI }; yield* this.wait(1.2) } }
  *smash() { const c = this.w.castle; if (!(yield* this.go(() => c, this.reach + 0.5, 14, 1.3))) return; this.hop(3); yield* this.wait(0.35); this.c.ctl = { goal: c, near: 0.2 }; yield* this.wait(0.3); if (c.hit <= 0) this.w.hooks.sfx('splat', { vol: 0.6, rate: 0.9 }); c.hit = 14; this.say('happy'); yield* this.wait(1.6) }
  // すべり台: はしごの下へ行き、よじ登り、すべる
  *ride() {
    const s = this.w.slide; if (s.busy) return; // はしごは裏側。前にいる時は横を回る
    { const fx = s.foot.x - s.end.x, fz = s.foot.z - s.end.z, l = Math.hypot(fx, fz), nx = -fz / l, nz = fx / l, side = (this.x - s.x) * nx + (this.z - s.z) * nz >= 0 ? 1 : -1, along = ((this.x - s.x) * fx + (this.z - s.z) * fz) / l
      if (along < 1.6) yield* this.go(() => ({ x: s.x + nx * side * 1.9 + fx / l * 1.6, z: s.z + nz * side * 1.9 + fz / l * 1.6 }), 0.7, 14, 1.3) }
    if (!(yield* this.go(() => s.foot, 0.6, 18, 1.3))) return; if (s.busy) return; s.busy = true
    try {
      this.held = true; const a = { x: this.x, z: this.z }, face = Math.atan2(s.end.x - s.foot.x, s.end.z - s.foot.z); this.c.ctl = { face }
      for (let u = 0; u < 1; u += this.dt / 2.6) { const k = u + Math.sin(u * TAU * 5) * 0.02; this.at(a.x + (s.top.x - a.x) * u, a.z + (s.top.z - a.z) * u); this.el = Math.max(0, s.top.y * k + Math.abs(Math.sin(u * 16)) * 0.1); this.c.immune = 2; yield }
      this.el = s.top.y; this.say('happy'); yield* this.wait(0.9); this.c.ride = true; this.w.hooks.sfx('slump', { vol: 0.4, rate: 1.3 })
      const path = [s.top, s.lip, s.low, s.end]; for (let u = 0; u < 1; u += this.dt / 1.5) { const e = u * u * 0.75 + u * 0.25, q = e * 3, i = Math.min(2, Math.floor(q)), f = q - i, A = path[i], B = path[i + 1]; this.at(A.x + (B.x - A.x) * f, A.z + (B.z - A.z) * f); this.el = Math.max(0, A.y + (B.y - A.y) * f); this.c.immune = 2; yield }
      this.held = false; this.c.ride = false; this.el = Math.max(0, this.el); this.vy = 1.6; this.say('happy'); this.c.ctl = {}; yield* this.wait(1.2)
    } finally { s.busy = false; this.release() }
  }
  *bounce() {
    const t = this.w.tramp; if (t.busy) return; if (!(yield* this.go(() => t, t.o.r + this.c.d.Rb * 0.6 + 0.35, 16, 1.3))) return; if (t.busy) return; t.busy = true
    try {
      const a = { x: this.x, z: this.z }; this.held = true; this.c.ctl = { face: 'cam' }; this.say('happy')
      for (let u = 0; u < 1; u += this.dt / 0.7) { this.at(a.x + (t.x - a.x) * u, a.z + (t.z - a.z) * u); this.el = t.h * u + Math.sin(u * Math.PI) * 0.8; yield }
      const n = 5 + Math.floor(this.r() * 3); let vy = 0, e = t.h
      for (let i = 0; i < n; i++) { vy = 3.2 + i * 0.5; t.y = 0.16; this.c.puff = 1; this.c.ride = i > 1; this.w.hooks.sfx('plop', { vol: 0.35, rate: 0.6 + i * 0.05 }); if (i === 2 || i === n - 1) this.say('happy'); do { vy -= 9 * this.dt; e += vy * this.dt; this.at(t.x, t.z); this.el = e; this.c.immune = 2; yield } while (e > t.h || vy > 0); e = t.h }
      const g = { x: t.x * 0.25, z: t.z + 2.6 }; for (let u = 0; u < 1; u += this.dt / 0.8) { this.at(t.x + (g.x - t.x) * u, t.z + (g.z - t.z) * u); this.el = t.h * (1 - u) + Math.sin(u * Math.PI) * 1.1; yield }
      this.c.puff = 1
    } finally { t.busy = false; this.release() }
  }
}
