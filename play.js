// 遊び場ごとの遊び: 公園=ブランコ・すべり台・トランポリン・シーソー／草原=りんご・でんぐり返し・花／砂浜=浮き輪・砂ほり／雪=そり・氷・雪玉・雪に寝る
import * as THREE from './vendor/three.module.min.js'

const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, V = (x, y, z) => new THREE.Vector3(x, y, z)
const ease = u => u * u * (3 - 2 * u), UP = V(0, 1, 0)
export const ACTS = { park: ['swing', 'ride', 'seesaw', 'bounce'], meadow: ['apple', 'chase', 'tumble', 'sniff'], beach: ['swim', 'dig', 'waves', 'smash'], snow: ['sled', 'skate', 'snowroll', 'angel'] }
const TOY = { swing: 'swing', ride: 'slide', seesaw: 'saw', bounce: 'tramp', apple: 'atree', swim: 'tube', sled: 'sled', skate: 'pond' }

export function installPlay({ World, Pet, PROP, clayGeo, mesh, tint, M, ball, ringOf, R }) {
  const geo = {}, keep = (k, f) => geo[k] || (geo[k] = f())
  const bit = col => keep('bit' + col, () => tint(new THREE.SphereGeometry(1, 8, 6), col))
  const disc = col => keep('disc' + col, () => tint(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), col))
  const A = 0xe8bf55, B = 0x79a8c4, C = 0xd9705a, W = 0xc98f62
  const G = {
    frame: () => clayGeo('swFrame', [...[-1.6, 1.6].flatMap(x => [[x, 0, -0.85, x, 3, 0, 0.13, 0.13, A], [x, 0, 0.85, x, 3, 0, 0.13, 0.13, A]]), [-1.65, 3, 0, 1.65, 3, 0, 0.15, 0.15, B]], 52),
    seat: () => clayGeo('swSeat', [[-0.75, 0.2, -0.16, 0.75, 0.2, -0.16, 0.16, 0.16, C], [-0.75, 0.2, 0.16, 0.75, 0.2, 0.16, 0.16, 0.16, C]], 32),
    plank: () => clayGeo('saw', [...[-0.16, 0.16].map(z => [-1.75, 0.2, z, 1.75, 0.2, z, 0.17, 0.17, B]), ...[-1.25, 1.25].map(x => [x, 0.2, 0, x, 0.75, 0, 0.1, 0.1, A]), ...[-1.25, 1.25].map(x => [x, 0.75, -0.25, x, 0.75, 0.25, 0.1, 0.1, A])], 52),
    sawBase: () => clayGeo('sawB', [[0, 0, -0.35, 0, 0.5, 0, 0.24, 0.2, C], [0, 0, 0.35, 0, 0.5, 0, 0.24, 0.2, C]], 32),
    tube: () => clayGeo('tube', ringOf(16, (c, s, i) => { const a = Math.atan2(s, c) + TAU / 16; return [c * 1.3, 0.32, s * 1.3, Math.cos(a) * 1.3, 0.32, Math.sin(a) * 1.3, 0.3, 0.3, (i >> 1) % 2 ? 0xf6efe2 : 0xe27d68] }), 48),
    sled: () => clayGeo('sled', [...[-0.36, 0, 0.36].map(x => [x, 0.5, -1.1, x, 0.5, 0.95, 0.19, 0.19, W]), ...[-0.4, 0.4].flatMap(x => [[x, 0.14, -1.2, x, 0.14, 1.0, 0.1, 0.1, C], [x, 0.14, 1.0, x, 0.6, 1.5, 0.1, 0.1, C], [x, 0.14, -0.7, x, 0.5, -0.7, 0.09, 0.09, C], [x, 0.14, 0.6, x, 0.5, 0.6, 0.09, 0.09, C]]), [-0.4, 0.6, 1.5, 0.4, 0.6, 1.5, 0.1, 0.1, C]], 48),
  }

  // ---- 置いてある物 ----
  Object.assign(World.prototype, {
    toys() { this.bits = []; this.ticks = []; this.spots = []; this['toys_' + this.kind]() },
    add(g, x, y, z, s = 1, ry = 0) { const m = mesh(g, s); m.position.set(x, this.floor + y, z); m.rotation.y = ry; this.group.add(m); return m },
    free(a) { const k = TOY[a]; return !k || this[k] && !this[k].busy },
    burst(x, y, z, col, n = 6, pow = 2, sz = 0.09) {
      for (let i = 0; i < n && this.bits.length < 60; i++) { const a = Math.random() * TAU, m = mesh(bit(col), 0.01); m.receiveShadow = false; m.position.set(x, this.floor + y, z); this.group.add(m); this.bits.push({ m, v: V(Math.cos(a) * pow * Math.random(), pow * (0.6 + Math.random() * 0.7), Math.sin(a) * pow * Math.random()), t: 0.9 + Math.random() * 0.5, s: sz * (0.6 + Math.random() * 0.8) }) }
    },
    stepToys(dt) {
      for (const f of this.ticks) f(dt)
      const bl = this.ball; for (const p of this.pets) { const dx = bl.p.x - p.x, dz = bl.p.z - p.z, d = Math.hypot(dx, dz) || 1e-3; if (p.held && p.last !== 'snowroll' && p.el < 1 && bl.p.y - this.floor < 1.2 && d < p.reach + bl.r) { bl.v.x += dx / d * 14 * dt; bl.v.z += dz / d * 14 * dt; bl.p.x += dx / d * 2.5 * dt; bl.p.z += dz / d * 2.5 * dt } }
      for (const b of this.bits) { b.t -= dt; b.v.y -= 9 * dt; b.m.position.addScaledVector(b.v, dt); if (b.m.position.y < this.floor + b.s) { b.m.position.y = this.floor + b.s; b.v.set(b.v.x * 0.4, -b.v.y * 0.3, b.v.z * 0.4) } b.m.scale.setScalar(b.s * clamp(b.t * 3, 0.01, 1)); if (b.t <= 0) this.group.remove(b.m) }
      this.bits = this.bits.filter(b => b.t > 0)
    },
    toys_park() {
      const s = 1.2, w = this.swing = { x: 3.5, z: -3.5, ry: -0.35, h: 3 * s, L: 2.28 * s, ang: 0 }
      w.f = V(Math.sin(w.ry), 0, Math.cos(w.ry)); w.r = V(Math.cos(w.ry), 0, -Math.sin(w.ry))
      this.add(G.frame(), w.x, 0, w.z, s, w.ry)
      const hang = new THREE.Group(), yaw = new THREE.Group(); yaw.position.set(w.x, this.floor + w.h, w.z); yaw.rotation.y = w.ry; yaw.add(hang); this.group.add(yaw)
      const st = mesh(G.seat(), 1); st.position.y = -w.L - 0.36; hang.add(st)
      for (const x of [-0.85, 0.85]) { const m = mesh(keep('rope', () => tint(new THREE.CylinderGeometry(0.05, 0.05, w.L + 0.1, 8), 0x8b8f96))); m.position.set(x, -w.L / 2, 0); hang.add(m) }
      for (const k of [-1.9, 1.9]) this.solids.push({ x: w.x + w.r.x * k, z: w.z + w.r.z * k, r: 0.5 })
      this.ticks.push(dt => { if (!w.busy) w.ang *= Math.exp(-dt * 1.2); hang.rotation.x = -w.ang })
      const q = this.saw = { x: -3.3, z: 1.9, ry: 0.35, y: 0.66, L: 1.7, ang: 0.2, to: 0.2 }; q.d = V(Math.cos(q.ry), 0, -Math.sin(q.ry))
      this.add(G.sawBase(), q.x, 0, q.z, 1, q.ry); const py = new THREE.Group(), pl = mesh(G.plank(), 1); py.position.set(q.x, this.floor + 0.42, q.z); py.rotation.y = q.ry; py.add(pl); this.group.add(py)
      this.ticks.push(dt => { const d = q.to - q.ang; q.ang += clamp(d, -dt * 2.6, dt * 2.6); pl.rotation.z = q.ang })
      this.solids.push({ x: q.x, z: q.z, r: 0.7 })
      this.spots.push({ x: w.x, z: w.z, act: 'swing' }, { x: q.x, z: q.z, act: 'seesaw' }, { x: this.slide.x, z: this.slide.z, act: 'ride' }, { x: this.tramp.x, z: this.tramp.z, act: 'bounce' })
    },
    toys_meadow() {
      const t = this.atree = { x: -2.9, z: -3.2, sh: 0 }; t.m = this.put(PROP.tree(), t.x, t.z, 1.3, { raw: 1, solid: 0.55, tall: 1.4 }); this.apples = []
      this.ticks.push(dt => {
        t.sh = Math.max(0, t.sh - dt * 1.6); t.m.rotation.z = Math.sin(t.sh * 26) * 0.09 * t.sh
        for (const a of this.apples) { a.t += dt; a.v.y -= 9 * dt; a.m.position.addScaledVector(a.v, dt); const y = this.floor + 0.2; if (a.m.position.y < y) { a.m.position.y = y; if (a.v.y < -1) this.hooks.sfx('plop', { vol: 0.2, rate: 1.2 }); a.v.set(a.v.x * 0.6, Math.abs(a.v.y) > 1 ? -a.v.y * 0.4 : 0, a.v.z * 0.6) } if (a.t > 22) a.k -= dt; a.m.scale.setScalar(0.22 * Math.max(0.01, a.k)); if (a.k <= 0) this.group.remove(a.m) }
        this.apples = this.apples.filter(a => a.k > 0)
      })
      const f = this.bed = { x: 3.2, z: -2.2 };[[0, 0, 0xeba7a0, 0.5], [0.7, -0.35, 0xe9c863, 0.42], [-0.6, -0.4, 0xb9a2d0, 0.45]].forEach(([x, z, c, s]) => this.add(PROP.flower(c), f.x + x, 0, f.z + z, s))
      this.spots.push({ x: t.x, z: t.z, act: 'apple' }, { x: f.x, z: f.z, act: 'sniff' })
    },
    dropApples(dx, dz) { const t = this.atree; t.sh = 1; for (let i = 0; i < 3; i++) { const m = mesh(bit(0xd9614c), 0.22), a = Math.atan2(dx, dz) + (i - 1) * 0.7; m.position.set(t.x + Math.sin(a) * 1.0, this.floor + 2.6 + i * 0.2, t.z + Math.cos(a) * 1.0); this.group.add(m); this.apples.push({ m, k: 1, t: 0, v: V(Math.sin(a) * 1.3, 0.5, Math.cos(a) * 1.3) }) } },
    toys_beach() {
      const t = this.tube = { x: 2.3, z: -1.2, s: 0.6, y: 0, on: null }; t.m = this.add(G.tube(), t.x, 0, t.z, t.s)
      this.ticks.push(dt => { const p = t.on; if (p) { t.x = p.x; t.z = p.z; t.s = clamp(p.reach * 1.05, 0.5, 1.1); t.y = p.sea ? -0.12 * t.s + p.el * 0.5 + 0.1 : p.el + 0.3 * p.s } else t.y = Math.max(0, t.y - dt * 3); t.m.position.set(t.x, this.floor + t.y, t.z); t.m.scale.setScalar(t.s) })
      this.spots.push({ x: 2.3, z: -1.2, act: 'swim' }, { x: this.castle.x, z: this.castle.z, act: 'smash' })
    },
    toys_snow() {
      const h = this.hill = { x: -3.1, z: -2.9, r: 3.2, h: 1.8, d: V(0.62, 0, 0.785) }
      h.at = (x, z) => { const q = Math.hypot(x - h.x, z - h.z); return q < h.r ? h.h * (0.5 + 0.5 * Math.cos(Math.PI * q / h.r)) : 0 }
      const g = new THREE.RingGeometry(0.01, h.r, 48, 24).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, h.at(p.getX(i) + h.x, p.getZ(i) + h.z) + 0.012); g.computeVertexNormals(); tint(g, 0xf4f6f6); this.own.push(g); const hm = this.add(g, h.x, 0, h.z); hm.castShadow = true
      this.solids.push({ x: h.x, z: h.z, r: 1.9 })
      const s = this.sled = { p: V(h.x + h.d.x * 3.9, 0, h.z + h.d.z * 3.9) }; s.m = this.add(G.sled(), s.p.x, 0, s.p.z, 0.85, Math.atan2(h.d.x, h.d.z))
      const o = this.pond = { x: 3.0, z: 1.5, r: 2.1 }; const d = this.add(disc(0xa9cfe2), o.x, 0.018, o.z, o.r); d.castShadow = false; const e = this.add(keep('rim', () => tint(new THREE.RingGeometry(0.96, 1.06, 48).rotateX(-Math.PI / 2), 0xffffff)), o.x, 0.03, o.z, o.r); e.castShadow = false
      this.nap = [V(1.2, 0, -2.6)]
      this.spots.push({ x: h.x, z: h.z, act: 'sled' }, { x: s.p.x, z: s.p.z, act: 'sled' }, { x: o.x, z: o.z, act: 'skate' })
    },
  })

  // ---- 体ごとの向きと大きさ ----
  const tv = V(0, 0, 0), mt = new THREE.Matrix4()
  Object.assign(Pet.prototype, {
    fit() { // 大きすぎる子は、遊び場では遊具に乗れる大きさに縮める
      const c = this.c, P = c.P; let h = 0, r = 0; for (const v of c.allIdx) { h = Math.max(h, P[v * 3 + 1] - c.d.floor); r = Math.max(r, Math.hypot(P[v * 3] - c.d.B.x, P[v * 3 + 2] - c.d.B.z)) }
      this.s = clamp(Math.min(1.75 / (h || 1), 1.05 / (r || 1)), 0.42, 1); this.reach = c.d.Rb * this.s + 0.22; this.rot = new THREE.Quaternion(); this.rotOn = false; this.foot = false; this.bag = []; this.cnt = 0; this.sea = false
    },
    turn(axis, ang, foot) { this.rot.setFromAxisAngle(axis, ang); this.rotOn = true; this.foot = !!foot },
    pitch(ang, foot, a = this.c.head || 0) { this.turn(V(Math.cos(a), 0, -Math.sin(a)), ang, foot) },   // 正=前かがみ
    pose(dt) {
      const c = this.c, g = c.group, s = this.s, F = this.w.floor; if (!this.rotOn) this.rot.slerp(new THREE.Quaternion(), 1 - Math.exp(-8 * dt)); this.rotOn = false
      const h = this.foot ? 0 : c.rootPos.y - F, x = this.x, z = this.z; g.quaternion.copy(this.rot); g.scale.setScalar(s)
      tv.set(x, F + h, z).applyQuaternion(this.rot).multiplyScalar(-s); g.position.set(x + tv.x, F + this.el + s * h + tv.y, z + tv.z)
      if (!this.foot && Math.abs(this.rot.w) < 0.999) { let lo = 1e9; mt.compose(g.position, g.quaternion, g.scale); for (const v of c.allIdx) { tv.fromBufferAttribute(c.built.geometry.attributes.position, v); c.mesh.applyBoneTransform(v, tv); tv.applyMatrix4(mt); if (tv.y < lo) lo = tv.y } g.position.y += F + this.el - lo }
      if (Math.abs(this.rot.w) > 0.9999) this.foot = false
    },
    // ごはん: 見つけて寄ってくる
    *dine() {
      this.dining = true; const c = this.c; c.spin = 2.2
      try {
        this.say('hi')
        for (let t = this.w.treat; t && !t.done && t === this.w.treat; yield) {
          const dx = t.p.x - this.x, dz = t.p.z - this.z; if (Math.hypot(dx, dz) > this.reach + 0.3) c.ctl = { goal: t.p, near: this.reach + 0.2, mul: 1.6 }; else { c.ctl = { face: 'cam' }; if (this.r() < this.dt * 0.6) this.hop(1.6) }
        }
      } finally { this.dining = false; c.spin = 1 }
      c.ctl = {}; yield* this.wait(0.3)
    },
    *munch() { const c = this.c; c.ctl = { face: 'cam' }; c.spin = 2.6; try { yield* this.wait(2.6) } finally { c.spin = 1 } },
    // なでられている間は、こちらを向いてじっとする
    heart() {},
    *cuddle() { const c = this.c; c.spin = 2.4; try { while (this.rubT > 0) { this.rubT -= this.dt; c.ctl = { face: 'cam' }; yield } } finally { c.spin = 1; this.rubT = 0 } c.ctl = {}; yield* this.wait(0.3) },
    // ひさしぶりに会えた: 走ってきて跳ねる
    *welcome() {
      const c = this.c; c.spin = 2.2
      try {
        c.ctl = { face: 'cam' }; yield* this.wait(0.5); this.say('happy'); this.hop(3); yield* this.wait(0.5)
        yield* this.go(() => { const q = this.w.cam, l = Math.hypot(q.x, q.z) || 1; return { x: q.x / l * 2.4, z: q.z / l * 2.4 } }, 0.6, 6, 2.2)
        c.ctl = { face: 'cam' }; for (let i = 0; i < 3; i++) { this.say('happy'); this.hop(3); this.heart(3); yield* this.wait(0.7) }
      } finally { c.spin = 1 }
      yield* this.wait(0.8)
    },
    // 次の遊び: その場所の遊びを順番に。4回に1回だけ、あいさつやボール遊び
    choose() {
      const w = this.w; this.cnt++
      if (this.cnt % (this.fond ? 3 : 4) === 0) { const l = ['greet', 'kick', 'zoom', 'sleepy']; if (this.fond) l.push('greet', 'greet'); if (w.pets.length > 1) l.push('tag'); const k = l[Math.floor(this.r() * l.length)]; this.last = k; return this[k]() }
      if (!this.bag.length) { this.bag = ACTS[w.kind].slice(); for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1));[this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]] } if (this.bag[0] === this.last) this.bag.push(this.bag.shift()) }
      let i = this.bag.findIndex(a => w.free(a)); if (i < 0) { this.last = 'kick'; return this.kick() }
      this.last = this.bag.splice(i, 1)[0]; return this[this.last]()
    },
    *near(f, d = 0.8, limit = 6) { return yield* this.go(f, d, limit, 1.6) },
    // 着かなくても、最後は跳んで届く
    *leap(p, T = 0.55, up = 0.9) { this.held = true; this.c.bound = 14; const x = this.x, z = this.z, e = this.el, y = p.y || 0; for (let u = 0; u < 1; u += this.dt / T) { this.at(x + (p.x - x) * u, z + (p.z - z) * u); this.el = e + (y - e) * u + Math.sin(u * Math.PI) * up; yield } this.at(p.x, p.z); this.el = y; this.c.puff = 0.7 },
    *off(p, T = 0.6, up = 1) { const c = this.c; c.ride = false; c.ctl = {}; yield* this.leap({ x: p.x, y: 0, z: p.z }, T, up); this.w.hooks.sfx('plop', { vol: 0.25, rate: 0.8 }); this.release() },

    // ---- 公園 ----
    *swing() {
      const s = this.w.swing, c = this.c, sfx = this.w.hooks.sfx; if (s.busy) return; yield* this.near(() => ({ x: s.x + s.f.x * 2.2, z: s.z + s.f.z * 2.2 }), 1); if (s.busy) return; s.busy = true
      const seat = () => ({ x: s.x + s.f.x * s.L * Math.sin(s.ang), y: s.h - s.L * Math.cos(s.ang), z: s.z + s.f.z * s.L * Math.sin(s.ang) })
      try {
        s.ang = 0; c.ctl = { face: s.ry, sit: 0.12 }; yield* this.leap(seat(), 0.6, 0.8); this.say('happy'); let t = 0, ph = 0, n = 0
        for (; ;) {
          t += this.dt; const a = Math.min(0.95, 0.12 + t * 0.13), was = Math.sin(ph); ph += this.dt * 2.5; s.ang = a * Math.sin(ph); const q = seat(); this.at(q.x, q.z); this.el = q.y; this.turn(s.r, -s.ang, true); c.ride = Math.cos(ph) > 0 && a > 0.3
          if (was < 0 && Math.sin(ph) >= 0) { n++; sfx('sq', { vol: 0.1 + a * 0.1, rate: 0.6 }); if (n % 2 === 0 && a > 0.6) this.say('happy', 0.45) }
          if (t > 8 && Math.sin(ph) > 0.8 && Math.cos(ph) > 0) break; yield
        }
        // 一番高い所で飛び降りる
        this.say('yelp'); const e = { x: s.x + s.f.x * 4.2, z: s.z + s.f.z * 4.2 }, x = this.x, z = this.z, y = this.el; c.ride = true; for (let u = 0; u < 1; u += this.dt / 0.95) { this.at(x + (e.x - x) * u, z + (e.z - z) * u); this.el = y * (1 - u) + Math.sin(u * Math.PI) * 1.3; this.turn(s.r, -0.8 + (TAU + 0.8) * ease(u), false); yield }
        sfx('plop', { vol: 0.35, rate: 0.7 }); c.puff = 1
      } finally { s.busy = false; this.el = Math.max(0, this.el); this.release() }
      yield* this.wait(0.6); this.say('happy'); yield* this.wait(0.6)
    },
    *ride() {
      const s = this.w.slide, c = this.c, sfx = this.w.hooks.sfx; if (s.busy) return; yield* this.near(() => s.foot, 0.8, 7); if (s.busy) return; s.busy = true
      try {
        const face = Math.atan2(s.end.x - s.foot.x, s.end.z - s.foot.z), right = V(Math.cos(face), 0, -Math.sin(face)); yield* this.leap(s.foot, 0.45, 0.7); c.ctl = { face }
        let st = 0; for (let u = 0; u < 1; u += this.dt / 1.9) { const k = u + Math.sin(u * TAU * 5) * 0.02; this.at(s.foot.x + (s.top.x - s.foot.x) * u, s.foot.z + (s.top.z - s.foot.z) * u); this.el = Math.max(0, s.top.y * k + Math.abs(Math.sin(u * 16)) * 0.1); this.turn(right, -0.25, true); if ((st += this.dt) > 0.38) { st = 0; sfx('plop', { vol: 0.12, rate: 1.1 }) } yield }
        this.el = s.top.y; c.ctl = { face, sit: 0.12 }; this.say('happy'); yield* this.wait(0.7); c.ride = true; sfx('slump', { vol: 0.4, rate: 1.3 })
        const path = [s.top, s.lip, s.low, s.end], lean = [0, 0.45, 0.1]; let ln = 0; for (let u = 0; u < 1; u += this.dt / 1.15) { const e = u * u * 0.75 + u * 0.25, q = e * 3, i = Math.min(2, Math.floor(q)), f = q - i, P = path[i], Q = path[i + 1]; this.at(P.x + (Q.x - P.x) * f, P.z + (Q.z - P.z) * f); this.el = Math.max(0, P.y + (Q.y - P.y) * f); ln += (lean[i] - ln) * Math.min(1, this.dt * 10); this.turn(right, ln, true); yield }
        sfx('splat', { vol: 0.3, rate: 1 }); const d = V(Math.sin(face), 0, Math.cos(face)); for (let u = 0; u < 1; u += this.dt / 0.7) { const q = 1 - (1 - u) * (1 - u); this.at(s.end.x + d.x * q * 1.1, s.end.z + d.z * q * 1.1); this.el = Math.sin(u * Math.PI) * 0.5; this.turn(right, TAU * ease(u), false); yield }
        c.puff = 1; this.say('happy')
      } finally { s.busy = false; this.release() }
      yield* this.wait(0.9)
    },
    *bounce() {
      const t = this.w.tramp, c = this.c; if (t.busy) return; yield* this.near(() => t, t.o.r + this.reach + 0.3, 6); if (t.busy) return; t.busy = true
      try {
        yield* this.leap({ x: t.x, y: t.h, z: t.z }, 0.6, 0.9); c.ctl = { face: 'cam' }; this.say('happy'); const n = 6 + Math.floor(this.r() * 3); let vy = 0, e = t.h
        for (let i = 0; i < n; i++) {
          vy = 3.2 + i * 0.5; t.y = 0.16; c.puff = 1; c.ride = i > 1; this.w.hooks.sfx('plop', { vol: 0.35, rate: 0.6 + i * 0.05 }); if (i % 3 === 2) this.say('happy'); const T = 2 * vy / 9, flip = i >= 3 && i % 2 === 1 ? (i % 4 === 1 ? 1 : -1) : 0; let u = 0
          do { vy -= 9 * this.dt; e += vy * this.dt; u += this.dt; this.at(t.x, t.z); this.el = e; if (flip) this.pitch(flip * TAU * ease(clamp(u / T, 0, 1)), false); yield } while (e > t.h || vy > 0); e = this.el = t.h
        }
        yield* this.off({ x: t.x * 0.3, z: t.z + 2.6 }, 0.8, 1.1)
      } finally { t.busy = false; this.release() }
    },
    sawAt(u) { const q = this.w.saw; this.at(q.x + q.d.x * u * Math.cos(q.ang), q.z + q.d.z * u * Math.cos(q.ang)); this.el = Math.max(0, q.y + u * Math.sin(q.ang)); const n = V(-q.d.z, 0, q.d.x); this.turn(n, -q.ang, true) },
    *seesaw() {
      const q = this.w.saw, c = this.c, sfx = this.w.hooks.sfx; if (q.busy) return; const side = (this.x - q.x) * q.d.x + (this.z - q.z) * q.d.z > 0 ? 1 : -1; yield* this.near(() => ({ x: q.x + q.d.x * side * 2.4, z: q.z + q.d.z * side * 2.4 }), 0.8); if (q.busy) return; q.busy = this; q.mate = null
      const faceTo = k => Math.atan2(-q.d.x * k, -q.d.z * k)
      try {
        q.to = -0.24 * side * -1 * -1; c.ctl = { face: faceTo(side), sit: 0.12 }; yield* this.leap({ x: q.x + q.d.x * q.L * side, y: q.y + 0.1, z: q.z + q.d.z * q.L * side }, 0.5, 0.8); sfx('plop', { vol: 0.3, rate: 0.7 }); this.say('happy')
        // 手の空いている子がいれば、向かいに乗ってもらう
        const o = this.w.pets.find(p => p !== this && !p.held && p.c.state === 'alive' && !(p.last in TOY && p.held)); if (o) { q.mate = o; o.g && o.g.return(); o.release(); o.last = 'seesawB'; o.g = o.seesawB(-side) }
        let w = 0; while (q.mate && !q.sat && w < 8) { w += this.dt; this.sawAt(q.L * side * 0.86); yield }
        if (q.mate && q.sat) { let t = 0, dn = 0; while (t < 9) { t += this.dt; const k = Math.sin(t * 2.7); q.to = 0.25 * side * -Math.sign(k) * 1; if (Math.sign(k) !== dn) { dn = Math.sign(k); const low = dn > 0 ? this : q.mate; low.c.puff = 1; sfx('plop', { vol: 0.28, rate: 0.75 }); const up = low === this ? q.mate : this; up.c.ride = true; low.c.ride = false; if (this.r() < 0.5) up.say('happy', 0.45) } this.sawAt(q.L * side * 0.86); yield } }
        else for (let i = 0, k = side; i < 4; i++, k = -k) { // ひとり: 板の上を走って向こうへ行くと、ばたんと傾く
          c.ctl = { face: Math.atan2(-q.d.x * k, -q.d.z * k) }; yield* this.saws(0.5, k * q.L * 0.86, k * q.L * 0.86); let hit = false; for (let u = 0; u < 1; u += this.dt / 1.6) { const x = k * q.L * 0.86 * (1 - 2 * u); if (x * k < -0.35 && !hit) { hit = true; q.to = 0.25 * k; sfx('splat', { vol: 0.3, rate: 0.8 }); this.say('yelp', 0.4) } this.sawAt(x); yield } c.puff = 1
        }
      } finally { q.busy = null; q.sat = false; c.ride = false }
      yield* this.off({ x: q.x + q.d.x * side * 2.2 + q.d.z * 1.4, z: q.z + q.d.z * side * 2.2 - q.d.x * 1.4 + 0.6 }); this.say('happy'); yield* this.wait(0.8)
    },
    *saws(t, a, b) { for (let u = 0; u < 1; u += this.dt / t) { this.sawAt(a + (b - a) * u); yield } },
    *seesawB(side) {
      const q = this.w.saw, c = this.c; yield* this.near(() => ({ x: q.x + q.d.x * side * 2.4, z: q.z + q.d.z * side * 2.4 }), 0.8, 5); if (!q.busy || q.mate !== this) return; c.ctl = { face: Math.atan2(-q.d.x * side, -q.d.z * side), sit: 0.12 }; yield* this.leap({ x: q.x + q.d.x * q.L * side, y: q.y + q.L * Math.sin(q.ang) * side, z: q.z + q.d.z * q.L * side }, 0.5, 0.7); q.sat = true; this.say('happy')
      while (q.busy && q.mate === this) { this.sawAt(q.L * side * 0.86); yield } yield* this.off({ x: q.x + q.d.x * side * 2.6, z: q.z + q.d.z * side * 2.6 + 0.6 })
    },

    // ---- 草原 ----
    *apple() {
      const t = this.w.atree, w = this.w, c = this.c; if (t.busy) return; t.busy = true
      try {
        const l = Math.hypot(this.x - t.x, this.z - t.z) || 1; let dx = (this.x - t.x) / l, dz = (this.z - t.z) / l; if (dz < 0.2) { dx = 0.5; dz = 0.86 }
        yield* this.near(() => ({ x: t.x + dx * 2.7, z: t.z + dz * 2.7 }), 0.5); c.ctl = { face: Math.atan2(-dx, -dz) }; yield* this.wait(0.6)
        yield* this.leap({ x: t.x + dx * (0.75 + this.reach * 0.6), z: t.z + dz * (0.75 + this.reach * 0.6) }, 0.35, 0.25); w.hooks.sfx('splat', { vol: 0.5, rate: 0.8 }); w.dropApples(dx, dz); c.puff = 1; this.say('yelp', 0.45); yield* this.off({ x: t.x + dx * 2, z: t.z + dz * 2 }, 0.45, 0.4); yield* this.wait(0.9)
        for (let i = 0; i < 2 && w.apples.length; i++) {
          const a = w.apples.reduce((m, q) => Math.hypot(q.m.position.x - this.x, q.m.position.z - this.z) < Math.hypot(m.m.position.x - this.x, m.m.position.z - this.z) ? q : m); yield* this.near(() => a.m.position, this.reach + 0.2, 5); const p = a.m.position; c.ctl = { face: Math.atan2(p.x - this.x, p.z - this.z) }; yield* this.wait(0.3); a.t = 0
          for (let b = 0; b < 3; b++) { let n = 0; while (n < 0.42) { n += this.dt; this.pitch(0.45 * Math.sin(n / 0.42 * Math.PI)); this.foot = true; yield } a.k -= 0.34; w.hooks.sfx('crack', { vol: 0.22, rate: 1.7 }); w.burst(p.x, 0.3, p.z, 0xd9614c, 3, 1.2, 0.05); c.puff = 0.8; yield* this.wait(0.2) }
          this.say('happy'); this.hop(2.4); yield* this.wait(0.7)
        }
      } finally { t.busy = false; this.release() }
    },
    *tumble() {
      const c = this.c, w = this.w; const a = Math.atan2(-this.x * 1.2, 1 - this.z); c.ctl = { face: a }; yield* this.wait(0.9); this.say('happy'); this.held = true; c.ride = true; const x = this.x, z = this.z, D = 4.2, n = 2; let st = 0
      try { for (let u = 0; u < 1; u += this.dt / 2.2) { const q = 1 - Math.pow(1 - u, 1.7); this.at(x + Math.sin(a) * D * q, z + Math.cos(a) * D * q); this.el = 0; this.pitch(TAU * n * q, false, a); if ((st += this.dt) > 0.14) { st = 0; w.burst(this.x, 0.15, this.z, 0x7fae6b, 2, 1.4, 0.06); w.hooks.sfx('plop', { vol: 0.12, rate: 0.9 }) } yield } } finally { this.release() }
      c.puff = 1; c.immune = 0; c.vr += 5; yield* this.wait(1.2); this.say('happy'); yield* this.wait(0.6)
    },
    *sniff() {
      const f = this.w.bed, c = this.c; yield* this.near(() => f, this.reach + 0.45, 7); c.ctl = { face: Math.atan2(f.x - this.x, f.z - this.z) }; yield* this.wait(0.5)
      for (let t = 0; t < 2; t += this.dt) { this.pitch(0.32 + Math.sin(t * 9) * 0.06, true); yield }
      for (let t = 0; t < 0.5; t += this.dt) { this.pitch(-0.3 * t / 0.5, true); yield }
      this.say('yelp'); c.puff = 1; for (const k of [0xeba7a0, 0xe9c863, 0xb9a2d0]) this.w.burst(f.x, 0.8, f.z, k, 5, 2.6, 0.08); const a = Math.atan2(this.x - f.x, this.z - f.z); yield* this.off({ x: this.x + Math.sin(a) * 0.9, z: this.z + Math.cos(a) * 0.9 }, 0.45, 0.6); yield* this.wait(1)
    },

    // ---- 砂浜 ----
    *swim() {
      const T = this.w.tube, c = this.c, w = this.w; if (T.busy) return; yield* this.near(() => T, 0.9, 7); if (T.busy) return; T.busy = true
      try {
        yield* this.leap({ x: T.x, z: T.z }, 0.5, 0.8); T.on = this; w.hooks.sfx('sq', { vol: 0.3, rate: 0.8 }); this.say('happy'); const x0 = clamp(this.x, -2.5, 3), far = -7.2
        const walk = function* (z1, spd) { const s = Math.sign(z1 - this.z); this.c.ctl = { face: s < 0 ? Math.PI : 0 }; while ((z1 - this.z) * s > 0.05) { const deep = this.z < w.waveZ - 0.6; this.sea = deep; this.c.ride = deep; this.el += ((deep ? -0.3 * this.s : 0) - this.el) * Math.min(1, this.dt * 4); this.at(this.x + (x0 - this.x) * this.dt, this.z + s * spd * this.dt); if (deep && this.r() < this.dt * 4) w.burst(this.x, 0.15, this.z, 0xf8f6ef, 2, 1.8, 0.06); yield } }.bind(this)
        yield* walk(far, 1.7); w.hooks.sfx('splat', { vol: 0.35, rate: 0.7 }); w.burst(this.x, 0.1, this.z, 0xf8f6ef, 10, 2.6, 0.09); this.sea = true; c.ride = true; const bx = this.x; let t = 0, st = 0
        while (t < 8) { t += this.dt; this.at(bx + Math.sin(t * 0.9) * 1.5, far + Math.sin(t * 0.6) * 0.5); c.ctl = { face: Math.cos(t * 0.9) > 0 ? 1.3 : -1.3 }; this.el = -0.28 * this.s + Math.sin(t * 2.3) * 0.08; this.pitch(Math.sin(t * 2.3 + 1) * 0.12, true); if ((st += this.dt) > 0.4) { st = 0; w.burst(this.x, 0.1, this.z, 0xf8f6ef, 3, 2, 0.06); w.hooks.sfx('slump', { vol: 0.1, rate: 1.5 }) } if (this.r() < this.dt * 0.4) this.say('happy', 0.45); yield }
        yield* walk(-1, 1.7); this.sea = false; c.ride = false; T.on = null
        for (let k = 0; k < 3; k++) { c.puff = 1; w.burst(this.x, 0.6, this.z, 0x9fd0da, 4, 2.2, 0.06); yield* this.wait(0.25) }
      } finally { T.on = null; T.busy = false; this.sea = false; this.el = Math.max(0, this.el); this.release() }
      this.say('happy'); yield* this.wait(0.8)
    },
    *dig() {
      const w = this.w, c = this.c, x = 0.4 + this.r() * 1.2, z = 0.8 + this.r(); yield* this.near(() => ({ x, z }), 0.4); const a = Math.atan2(w.cam.x - this.x, w.cam.z - this.z) + 0.5; c.ctl = { face: a }; yield* this.wait(0.9); const hx = this.x + Math.sin(a) * (this.reach + 0.25), hz = this.z + Math.cos(a) * (this.reach + 0.25), hole = w.add(disc(0xc9ad78), hx, 0.02, hz, 0.05), pile = w.add(keep('pile', () => tint(new THREE.SphereGeometry(1, 20, 10), 0xe3c486)), this.x - Math.sin(a) * (this.reach + 0.5), 0, this.z - Math.cos(a) * (this.reach + 0.5), 0.02), find = w.add(PROP.star(), hx, -0.4, hz, 0.2); hole.castShadow = false
      try {
        for (let t = 0, st = 0; t < 3.4; t += this.dt) { this.pitch(0.3 + Math.sin(t * 15) * 0.1, true); const k = t / 3.4; hole.scale.setScalar(0.05 + 0.42 * k); pile.scale.set(0.42 * k, 0.24 * k, 0.42 * k); if ((st += this.dt) > 0.17) { st = 0; w.burst(hx, 0.15, hz, 0xdfbd7c, 3, 2.4, 0.07); w.hooks.sfx('plop', { vol: 0.14, rate: 1.3 }) } yield }
        for (let t = 0; t < 1.2; t += this.dt) { find.position.y = w.floor + 0.1 + Math.sin(Math.min(1, t / 0.8) * Math.PI) * 1.1; find.rotation.set(t * 5, t * 6, 0); if (t < 0.05) c.puff = 1; yield } find.position.y = w.floor + 0.02; find.rotation.set(0, 0, 0); this.say('happy'); this.hop(2.6); yield* this.wait(0.8); this.hop(2.2); yield* this.wait(0.8)
      } finally { w.group.remove(find); w.ticks.push(dt => { hole.scale.multiplyScalar(1 - dt * 0.25); pile.scale.multiplyScalar(1 - dt * 0.25) }) }
    },

    // ---- 雪 ----
    *sled() {
      const w = this.w, h = w.hill, S = w.sled, c = this.c, d = h.d; if (S.busy) return; yield* this.near(() => S.p, 1.1, 7); if (S.busy) return; S.busy = true; const right = V(d.z, 0, -d.x), q = new THREE.Quaternion(), face = Math.atan2(d.x, d.z)
      const put = (x, z, yaw, pit) => { S.p.set(x, 0, z); S.m.position.set(x, w.floor + h.at(x, z) + 0.01, z); S.m.quaternion.setFromAxisAngle(right, pit).multiply(q.setFromAxisAngle(UP, yaw)) }
      try {
        // そりを引いて登る
        this.held = true; c.bound = 14; const x0 = this.x, z0 = this.z, up = Math.atan2(h.x - x0, h.z - z0); c.ctl = { face: up }; const D = Math.hypot(h.x - x0, h.z - z0) || 1
        for (let u = 0; u < 1; u += this.dt / Math.max(2, D / 1.4)) { const x = x0 + (h.x - x0) * u, z = z0 + (h.z - z0) * u; this.at(x, z); this.el = h.at(x, z) - 0.04; const bx = x - Math.sin(up) * 1.25, bz = z - Math.cos(up) * 1.25; S.p.lerp(tv.set(bx, 0, bz), Math.min(1, this.dt * 5)); put(S.p.x, S.p.z, up, 0.35 * (h.at(S.p.x, S.p.z) > 0.2 ? -1 : 0) * -1); yield }
        c.ctl = { face, sit: 0.12 }; const sx = S.p.x, sz = S.p.z; for (let u = 0; u < 1; u += this.dt / 0.7) { put(sx + (h.x - sx) * u, sz + (h.z - sz) * u, face, 0); this.el = h.h + Math.sin(u * Math.PI) * 0.5 + 0.5 * u; yield } this.say('happy'); yield* this.wait(0.5)
        w.hooks.sfx('slump', { vol: 0.4, rate: 0.9 }); let r = 0, v = 0.8, st = 0
        while (r < 7.3 && v > 0.15) { const x = h.x + d.x * r, z = h.z + d.z * r, sl = (h.at(x, z) - h.at(x + d.x * 0.1, z + d.z * 0.1)) / 0.1; v += (5.5 * sl - 0.95) * this.dt; r += v * this.dt; this.at(x, z); this.el = h.at(x, z) + 0.5; const p = Math.atan(sl); put(x, z, face, p); this.turn(right, p, true); c.ride = v > 2.2; if ((st += this.dt) > 0.1 && v > 1) { st = 0; w.burst(x - d.x * 0.6, h.at(x, z) + 0.15, z - d.z * 0.6, 0xffffff, 2, 1.6, 0.08) } if (v > 3 && this.r() < this.dt * 1.5) this.say('yelp', 0.45); yield }
        // 止まった勢いで前へ放り出される
        const x = this.x, z = this.z; c.ride = true; w.hooks.sfx('splat', { vol: 0.4, rate: 0.9 }); w.burst(x, 0.3, z, 0xffffff, 10, 2.4, 0.1); for (let u = 0; u < 1; u += this.dt / 0.75) { this.at(x + d.x * 1.3 * u, z + d.z * 1.3 * u); this.el = 0.5 * (1 - u) + Math.sin(u * Math.PI) * 0.9; this.turn(right, TAU * ease(u), false); yield } c.puff = 1
      } finally { S.busy = false; this.el = Math.max(0, this.el); this.release() }
      yield* this.wait(0.4); this.say('happy'); this.hop(2.4); yield* this.wait(0.8)
    },
    *skate() {
      const o = this.w.pond, c = this.c, w = this.w; if (o.busy) return; yield* this.near(() => o, o.r + 0.2, 7); if (o.busy) return; o.busy = true
      try {
        yield* this.leap({ x: o.x, z: o.z }, 0.6, 0.5); this.say('yelp'); let a = 0, t = 0, px = this.x, pz = this.z
        while (t < 7) { t += this.dt; a += this.dt * 1.5; const x = o.x + Math.sin(a) * 1.35, z = o.z + Math.sin(a * 2) * 0.75, dir = Math.atan2(x - px, z - pz); this.at(x, z); if (Math.hypot(x - px, z - pz) > 1e-4) { const e = c._yawToFace(dir) - c.yaw; c.yaw += Math.atan2(Math.sin(e), Math.cos(e)) * Math.min(1, this.dt * 6) } px = x; pz = z; this.el = 0; c.ride = t < 2.6; this.turn(V(Math.sin(dir), 0, Math.cos(dir)), Math.sin(a * 2 + 0.6) * 0.22, true); if (c.ride && this.r() < this.dt * 5) w.hooks.sfx('sq', { vol: 0.12, rate: 1.4 }); yield }
        const x = this.x, z = this.z; for (let u = 0; u < 1; u += this.dt / 2) { this.at(x + (o.x - x) * Math.min(1, u * 2), z + (o.z - z) * Math.min(1, u * 2)); c.ctl = { sit: 1 - 0.6 * Math.sin(u * Math.PI) }; c.yaw += this.dt * 15 * Math.sin(u * Math.PI); if (u > 0.4 && u - this.dt / 2 <= 0.4) this.say('happy'); yield }
      } finally { o.busy = false; this.release() }
      if (c.d.nLeg) { c.immune = 0; c.tr = (this.r() < 0.5 ? -1 : 1) * 0.75 } else this.hop(2.5); yield* this.wait(1)
    },
    *snowroll() {
      const b = this.w.ball, c = this.c, w = this.w; yield* this.near(() => b.p, this.reach + b.r, 8); let a = Math.atan2(b.p.x - this.x, b.p.z - this.z), t = 0; const s = this.r() < 0.5 ? 1 : -1; this.say('hi')
      while (t < 7 && b.r < 0.88) { t += this.dt; if (Math.hypot(b.p.x - this.x, b.p.z - this.z) > this.reach + b.r + 2.2) return; a += s * this.dt * 0.55; if (Math.hypot(b.p.x, b.p.z) > 4.3) { const e = Math.atan2(-b.p.x, -b.p.z) - a; a += Math.atan2(Math.sin(e), Math.cos(e)) * this.dt * 2.5 } const g = { x: b.p.x - Math.sin(a) * (this.reach + b.r) * 0.7, z: b.p.z - Math.cos(a) * (this.reach + b.r) * 0.7 }; c.ctl = { goal: { x: b.p.x, z: b.p.z }, near: 0.1, mul: 1.1 }; if (Math.hypot(b.p.x - this.x, b.p.z - this.z) < this.reach + b.r + 0.25) { b.v.x = Math.sin(a) * 1.5; b.v.z = Math.cos(a) * 1.5; b.r = Math.min(0.9, b.r + this.dt * 0.05) } yield }
      c.ctl = {}; b.v.set(0, 0, 0); this.say('happy'); yield* this.wait(0.5); const x = b.p.x, z = b.p.z; yield* this.leap({ x, y: b.r * 1.5, z }, 0.6, 0.9); w.hooks.sfx('splat', { vol: 0.6, rate: 0.8 }); w.burst(x, b.r, z, 0xffffff, 16, 3, 0.14); b.r = 0.3; b.p.set(x + 1.2, w.floor + 0.3, z + 0.6); this.release(); yield* this.wait(1); this.say('happy')
    },
    *angel() {
      const c = this.c, w = this.w; yield* this.near(() => ({ x: 0.2, z: -0.4 }), 1.4, 5); const a = Math.atan2(w.cam.x - this.x, w.cam.z - this.z); c.ctl = { face: a }; yield* this.wait(1); const ax = V(Math.sin(a), 0, Math.cos(a)), m = w.add(disc(0xd3e2ea), this.x, 0.015, this.z, 0.01); m.castShadow = false; this.held = true; c.bound = 14; this.say('happy')
      try {
        for (let u = 0; u < 1; u += this.dt / 0.6) { this.turn(ax, Math.PI * ease(u), false); this.el = Math.sin(u * Math.PI) * 0.5; yield } this.el = 0; w.hooks.sfx('splat', { vol: 0.35, rate: 0.7 }); w.burst(this.x, 0.2, this.z, 0xffffff, 10, 2.2, 0.1); c.ride = true
        for (let t = 0; t < 4; t += this.dt) { this.turn(ax, Math.PI + Math.sin(t * 7) * 0.16, false); m.scale.setScalar(Math.min(this.reach + 0.35, 0.3 + t * 0.6)); if (this.r() < this.dt * 4) w.burst(this.x, 0.2, this.z, 0xffffff, 2, 1.8, 0.07); yield }
        c.ride = false; for (let u = 0; u < 1; u += this.dt / 0.5) { this.turn(ax, Math.PI * (1 + ease(u)), false); yield }
      } finally { this.release(); w.ticks.push(dt => { m.scale.multiplyScalar(1 - dt * 0.12) }) }
      for (let k = 0; k < 2; k++) { c.puff = 1; w.burst(this.x, 0.6, this.z, 0xffffff, 4, 2, 0.06); yield* this.wait(0.3) } this.say('happy'); yield* this.wait(0.6)
    },
  })
}
