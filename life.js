// 生き物の動き: 足の IK と歩く順番、支える足と重心で傾く・転ぶ、長い枝は遅れて揺れる、目は貼った骨に付いて行く
import * as THREE from './vendor/three.module.min.js'
import { poseMouth, mouthQuat } from './mouth.js?v=12'

const UP = new THREE.Vector3(0, 1, 0)
const TAU = Math.PI * 2
const clamp = (v, a, b) => v < a ? a : v > b ? b : v
const lerp = (a, b, t) => a + (b - a) * t
const wrapPi = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a }
let seedState = 1
export const seedLife = n => { seedState = n >>> 0 }
const rnd = () => { seedState = (seedState * 1664525 + 1013904223) >>> 0; return seedState / 4294967296 }

// ---- 目 ----
export function makeEye(r) {
  const g = new THREE.Group()
  const white = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshStandardMaterial({ color: 0xf6f1e8, roughness: 0.28, metalness: 0 }))
  const pupil = new THREE.Mesh(new THREE.SphereGeometry(r * 0.52, 18, 12), new THREE.MeshStandardMaterial({ color: 0x15100d, roughness: 0.18 }))
  const shine = new THREE.Mesh(new THREE.SphereGeometry(r * 0.13, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }))
  pupil.add(shine); shine.position.set(r * 0.16, r * 0.2, r * 0.46)
  g.add(white); g.add(pupil)
  white.castShadow = false; g.userData = { white, pupil, r, open: 1, look: new THREE.Vector3(0, 0, 1), blink: 0, nextBlink: 1 + rnd() * 3 }
  white.scale.set(1, 1, 1)
  return g
}
// 目の姿勢（面の向き）と開き具合・視線を反映
export function poseEye(g, open, lookLocal) {
  const u = g.userData, r = u.r
  if (u.mouth) return poseMouth(g, 0.2, performance.now() / 1000)
  u.open = open
  g.scale.set(1, Math.max(0.06, open), 1)
  u.white.material.color.setRGB(lerp(0.3, 0.965, open), lerp(0.22, 0.945, open), lerp(0.18, 0.91, open))
  const l = lookLocal.clone().normalize()
  // 目の前面 (+z) を中心にした円錐内に収める
  const cone = 0.62
  const z = Math.max(l.z, 0.35), lx = l.x, ly = l.y, ln = Math.hypot(lx, ly) || 1, k = Math.min(ln, Math.sqrt(Math.max(0, 1 - z * z)), cone)
  const dx = lx / ln * k, dy = ly / ln * k, dz = Math.sqrt(Math.max(0.01, 1 - dx * dx - dy * dy))
  u.pupil.position.set(dx * r * 0.58, dy * r * 0.58, dz * r * 0.58 + r * 0.38)
  u.pupil.visible = open > 0.2
}

function solveArc(hip, tgt, L, nb, pole, out) {
  const dv = new THREE.Vector3().subVectors(tgt, hip); let d = dv.length()
  const c = d > 1e-6 ? dv.clone().divideScalar(d) : new THREE.Vector3(0, -1, 0)
  if (d >= L * 0.9985) { for (let i = 0; i <= nb; i++) out[i].copy(hip).addScaledVector(c, L * i / nb); return }
  d = Math.max(d, L * 0.06)
  let lo = 1e-4, hi = Math.PI - 1e-3; const tr = d / L
  for (let it = 0; it < 28; it++) { const m = (lo + hi) / 2; if (Math.sin(m) / m > tr) lo = m; else hi = m }
  const th = (lo + hi) / 2, R = L / (2 * th)
  const p = pole.clone().addScaledVector(c, -pole.dot(c))
  if (p.lengthSq() < 1e-6) p.set(0, 1, 0).addScaledVector(c, -c.y)
  if (p.lengthSq() < 1e-6) p.set(1, 0, 0)
  p.normalize()
  for (let i = 0; i <= nb; i++) {
    const u = i / nb, ph = th * (2 * u - 1), along = d / 2 + R * Math.sin(ph), bulge = R * (Math.cos(ph) - Math.cos(th))
    out[i].copy(hip).addScaledVector(c, along).addScaledVector(p, bulge)
  }
}

export class Creature {
  constructor(built, material, opts = {}) {
    this.d = built.data; this.built = built; const d = this.d
    this.onEvent = opts.onEvent || (() => {})
    this.bones = d.bones.map(b => { const o = new THREE.Bone(); o.name = b.name; return o })
    d.bones.forEach((b, i) => { if (b.parent < 0) this.bones[i].position.copy(b.pos); else { this.bones[b.parent].add(this.bones[i]); this.bones[i].position.copy(b.pos).sub(d.bones[b.parent].pos) } })
    this.mesh = new THREE.SkinnedMesh(built.geometry, material)
    this.mesh.add(this.bones[0]); this.mesh.updateMatrixWorld(true)
    this.skeleton = new THREE.Skeleton(this.bones); this.mesh.bind(this.skeleton, this.mesh.matrixWorld)
    this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true
    this.group = new THREE.Group(); this.group.add(this.mesh)
    const P = built.geometry.attributes.position.array, si = built.skin.si, sw = built.skin.sw
    // サンプル点
    { const nv = built.nv, st = Math.max(1, Math.floor(nv / 1000)); this.allIdx = []; for (let v = 0; v < nv; v += st) this.allIdx.push(v) }
    this.bodyIdx = []
    for (const v of this.allIdx) { let w = 0; for (let q = 0; q < 4; q++) if (si[v * 4 + q] < 2) w += sw[v * 4 + q]; if (w > 0.55) this.bodyIdx.push(v) }
    if (this.bodyIdx.length < 8) this.bodyIdx = this.allIdx.slice()
    this.P = P
    // 状態
    this.t = 0; this.px = 0; this.pz = 0; this.yaw = 0; this.v = 0; this.omega = 0
    this.tr = 0; this.tp = 0; this.vr = 0; this.vp = 0; this.stand = 0
    this.qRoll = new THREE.Quaternion()
    this.rootPos = d.B.clone(); this.Q = new THREE.Quaternion()
    this.state = 'unborn'; this.stT = 0; this.birthT = 0; this.light = 1
    this.wq = d.bones.map(() => new THREE.Quaternion()); this.wp = d.bones.map(b => b.pos.clone())
    this.immune = 0; this.falls = 0; this.minY = 0; this.hopT = 0; this.gaitT = 0
    this.goal = new THREE.Vector3(); this.idle = 0; this.vT = 0
    this.metrics = { falls: 0, distance: 0, stuckMax: 0, nan: 0, minY: 1e9, maxSpeed: 0, steps: 0, maxY: 0 }
    this.lastPos = new THREE.Vector2(d.B.x, d.B.z); this.stuckT = 0
    // 足
    this.legs = d.legs.map((c, k) => ({ c, k, planted: true, F: c.foot.clone(), from: new THREE.Vector3(), to: new THREE.Vector3(), sw: 0, dur: 0.3, home: c.foot.clone(), joints: Array.from({ length: c.bones.length + 1 }, () => new THREE.Vector3()), err: 0 }))
    this.legs.sort((a, b) => a.c.az - b.c.az); this.legs.forEach((l, i) => { l.ord = i })
    // 縄（足以外の枝）
    this.ropes = d.chains.filter(c => c.role !== 'leg').map(c => {
      const nb = c.bones.length, J = Array.from({ length: nb + 1 }, (_, i) => c.pts[i].clone()), Pv = J.map(p => p.clone())
      const seg = []; for (let i = 0; i < nb; i++) seg.push(c.pts[i].distanceTo(c.pts[i + 1]))
      const kS = { neck: 34, head: 46, tail: 22, arm: 40, feeler: 56 }[c.role] || 36
      return { c, J, Pv, seg, kS, T: J.map(p => p.clone()), phase: rnd() * TAU }
    })
    this.chainOrder = d.chains.map(c => c.id)
    const nL = d.nLeg, Lm = d.lenMean || 0.5
    // 歩きの数値
    this.vmax = clamp(0.5 * Math.sqrt(Lm + 0.1) + 0.12, 0.2, 1.0) * (d.mode === 'hop' ? 0.8 : 1) * (d.mode === 'crawl' ? 0.5 : 1) * (d.mode === 'roll' ? 0.9 : 1)
    this.strideThr = 0.2 * Lm + 0.05; this.stepDur = clamp(0.16 + 0.22 * Lm, 0.2, 0.55)
    // 安定度
    const inst = nL ? d.comOff / (d.supR * 0.9 + 0.1) : 0
    this.inst = inst
    this.stabK = (nL >= 4 ? 1 : nL === 3 ? 0.75 : nL === 2 ? 0.42 : 0.3) * clamp(1.15 - inst * 0.7, 0.35, 1)
    this.asym = d.lenSd * 2 + Math.abs(d.sideBias) * 0.6 + d.tailMass * 2 + inst * 0.35
    this.turnBias = d.sideBias * 0.5 * (d.lenSd > 0.04 ? 1.3 : 0.7)
    this.eyes = []; this._to = new THREE.Vector3()
    { let m = 1e9; for (const v of this.bodyIdx) m = Math.min(m, P[v * 3 + 1]); this.clr = Math.max(0, m - d.floor) }
    this.cam = new THREE.Vector3(0, 1.5, 6)
    // 遊び場で使う物: 動ける半径・行き先の指示・足をばたつかせる・鳴いた時のふくらみ
    this.bound = 0; this.ctl = null; this.ride = false; this.puff = 0
  }
  attachEyes(eyeObjs, eyeSpecs) {
    const P = this.P, si = this.built.skin.si, sw = this.built.skin.sw, nv = this.built.nv
    eyeObjs.forEach((g, i) => {
      const e = eyeSpecs[i]; let bv = -1, bd = 1e9
      for (let v = 0; v < nv; v++) { const dd = (P[v * 3] - e.p.x) ** 2 + (P[v * 3 + 1] - e.p.y) ** 2 + (P[v * 3 + 2] - e.p.z) ** 2; if (dd < bd) { bd = dd; bv = v } }
      let bb = 1, bw = -1; if (bv >= 0) for (let q = 0; q < 4; q++) if (sw[bv * 4 + q] > bw) { bw = sw[bv * 4 + q]; bb = si[bv * 4 + q] }
      g.parent && g.parent.remove(g); this.group.add(g)
      const qN = e.m ? mouthQuat(e.n) : new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), e.n)
      this.eyes.push({ g, e, bone: bb, vi: bv, off: new THREE.Vector3(e.p.x - P[bv * 3], e.p.y - P[bv * 3 + 1], e.p.z - P[bv * 3 + 2]), qN, target: new THREE.Vector3(), next: 0, open: 1 })
    })
  }
  // 誕生の開始: 地面に置いた姿勢から
  birth() { this.state = 'birth'; this.stT = 0; this.birthT = 0; this.stand = 0; this.light = 1; this.tr = this.tp = this.vr = this.vp = 0; this.eyes.forEach(e => { e.open = 0 }) }
  setCam(p) { this.cam.copy(p) }

  // ---- 1 歩ぶん ----
  step(dtIn) {
    let left = Math.min(dtIn, 0.25)
    while (left > 0) { const dt = Math.min(left, 1 / 60); left -= dt; this._step(dt) }
  }
  _step(dt) {
    const d = this.d; this.t += dt; this.stT += dt
    this.immune = Math.max(0, this.immune - dt)
    this._brain(dt); this._move(dt); this._tilt(dt)
    this._pose(dt); this._eyes(dt); this._metrics(dt)
  }
  // 目標の向きと速さを決める
  _brain(dt) {
    const d = this.d; const bx = d.B.x + this.px, bz = d.B.z + this.pz
    this.vT = 0; this.yawT = null
    const toCam = Math.atan2(this.cam.x - bx, this.cam.z - bz) // 世界の向き（+z が 0）
    if (this.state === 'birth') {
      const t = this.stT; this.birthT = t
      // 暗くなる → 震える → 目が開く → 立つ → こちらを向く
      const T1 = 0.9, T2 = T1 + 1.7, T3 = T2 + 0.8, T4 = T3 + 1.7, T5 = T4 + 1.6
      this.light = t < T1 ? lerp(1, 0.16, t / T1) : t < T3 ? 0.16 : t < T4 ? lerp(0.16, 1, (t - T3) / (T4 - T3)) : 1
      this.shake = t > T1 && t < T3 ? clamp((t - T1) / 1.0, 0, 1) * (1 + 0.5 * Math.sin(t * 40)) : 0
      this.birthPhase = t < T1 ? 'dark' : t < T2 ? 'shake' : t < T3 ? 'eyes' : t < T4 ? 'rise' : 'turn'
      this.stand = t < T3 ? 0 : clamp((t - T3) / (T4 - T3), 0, 1)
      if (t > T3) this.yawT = this._yawToFace(toCam)
      if (t > T5 + (d.mode === 'roll' ? 0.5 : 0)) { this.state = 'alive'; this.stT = 0; this.stand = 1; this.idle = 1.2; this.light = 1; this.onEvent('alive', 1) }
      return
    }
    if (this.state === 'sleep') { this.stand += (0.12 - this.stand) * Math.min(1, dt * 2); return }
    if (this.state === 'alive' && this.ctl) {
      const k = this.ctl, sT = k.sit ?? 1; this.stand += clamp(sT - this.stand, -dt * 2, dt * 1.5)
      if (k.goal) { const dx = k.goal.x - bx, dz = k.goal.z - bz, dist = Math.hypot(dx, dz); if (dist > (k.near || 0.2)) { this.yawT = this._yawToFace(Math.atan2(dx, dz)); this.vT = this.vmax * (k.mul || 1) * clamp(dist * 1.4, 0.45, 1) } }
      else if (k.face === 'cam') this.yawT = this._yawToFace(toCam)
      else if (k.face != null) this.yawT = this._yawToFace(k.face)
      return
    }
    if (this.state === 'alive') {
      this.stand = 1
      if (this.idle > 0) { this.idle -= dt; if (this.idle <= 0) this._newGoal() }
      else {
        const dx = this.goal.x - bx, dz = this.goal.z - bz, dist = Math.hypot(dx, dz)
        if (dist < 0.18) { this.idle = 1.2 + rnd() * 2.5; if (rnd() < 0.4) this.faceCamT = 1.6 } else { this.yawT = this._yawToFace(Math.atan2(dx, dz)); this.vT = this.vmax * clamp(dist * 1.4, 0.35, 1) }
        if (this.stuckT > 2.5) { this._newGoal(); this.stuckT = 0 }
      }
      if (this.faceCamT > 0) { this.faceCamT -= dt; this.yawT = this._yawToFace(toCam); this.vT = 0 }
      if (this.idle > 0 && this.faceCamT <= 0 && this.yawT == null) { /* その場で */ }
    }
    if (this.state === 'fall') { this.vT = 0 }
  }
  _newGoal() {
    const d = this.d, R = Math.max(0.2, 1.65 - Math.max(0, d.Rb * 1.3))
    for (let i = 0; i < 6; i++) { this.goal.set((rnd() * 2 - 1) * R, 0, (rnd() * 2 - 1) * R); if (Math.hypot(this.goal.x - (d.B.x + this.px), this.goal.z - (d.B.z + this.pz)) > 0.5) break }
  }
  // 体の前（d.fwd）が世界の向き a を向くための yaw
  _yawToFace(a) { const f = this.d.fwd; return wrapPi(a - Math.atan2(f.x, f.z)) }
  _move(dt) {
    const d = this.d
    // yaw
    if (this.yawT != null && this.state !== 'fall') {
      const e = wrapPi(this.yawT - this.yaw), maxRate = this.state === 'birth' ? 2.2 : (d.mode === 'roll' ? 3 : 2.6) * (this.spin || 1) * (0.55 + 0.45 * this.stabK)
      this.omega += (clamp(e * 4, -maxRate, maxRate) - this.omega) * Math.min(1, dt * 8)
    } else this.omega *= Math.max(0, 1 - dt * 6)
    // 足の長さの差で片寄って曲がる
    const bias = this.turnBias * this.v * 0.9
    this.yaw += (this.omega + bias) * dt
    // 速さ
    let vT = this.vT
    if (this.state === 'fall' || this.state === 'recover') vT = 0
    const err = this.legs.reduce((m, l) => Math.max(m, l.err), 0)
    if (d.mode === 'walk' && err > this.strideThr * 2.4) vT *= 0.35
    if (d.mode === 'hop') vT *= 0.0 + (0.5 + 0.5 * Math.sin(this.hopT * 2.2))
    if (d.mode === 'crawl') vT *= 0.35 + 0.65 * Math.max(0, Math.sin(this.t * 3.2))
    const turnPen = clamp(1 - Math.abs(wrapPi((this.yawT ?? this.yaw) - this.yaw)) / 1.2, 0.0, 1)
    vT *= turnPen
    this.v += (vT - this.v) * Math.min(1, dt * (d.mode === 'roll' ? 1.2 : 3.2))
    // 向きの前（世界）
    const a = this.yaw + Math.atan2(d.fwd.x, d.fwd.z)
    const dx = Math.sin(a), dz = Math.cos(a)
    this.px += dx * this.v * dt; this.pz += dz * this.v * dt
    const bx = d.B.x + this.px, bz = d.B.z + this.pz, lim = 1.75 - d.Rb * 0.4
    if (this.bound) { const q = Math.hypot(bx, bz); if (q > this.bound) { this.px -= bx * (1 - this.bound / q); this.pz -= bz * (1 - this.bound / q) } }
    else if (Math.abs(bx) > lim) { this.px -= (Math.abs(bx) - lim) * Math.sign(bx) }
    if (!this.bound && Math.abs(bz) > lim) { this.pz -= (Math.abs(bz) - lim) * Math.sign(bz) }
    this.head = a
    if (d.mode === 'hop') this.hopT += dt * (this.state === 'alive' ? 1 : 0.2)
    // 転がる
    if (d.mode === 'roll' && this.state !== 'birth') {
      const speed = this.v, axis = new THREE.Vector3(dz, 0, -dx).normalize()
      const q = new THREE.Quaternion().setFromAxisAngle(axis, speed * dt / Math.max(0.15, d.Rb * 0.9))
      this.qRoll.premultiply(q).normalize()
    }
  }
  _tilt(dt) {
    const d = this.d
    if (d.mode === 'roll') return
    // 重心の偏りが作る傾き（前後・左右）と、一歩ごとのゆれ
    const nL = d.nLeg
    let tTr = 0, tTp = 0
    if (nL) {
      // 体の座標での足の中心からの重心のずれ
      const c = d.com.clone().sub(d.B), cf = c.dot(d.fwd) - (d.fc.x - d.B.x) * d.fwd.x - (d.fc.z - d.B.z) * d.fwd.z, cr = c.dot(d.right) - (d.fc.x - d.B.x) * d.right.x - (d.fc.z - d.B.z) * d.right.z
      tTp = clamp(-cf * 0.35, -0.3, 0.3) * (1.1 - this.stabK); tTr = clamp(cr * 0.35, -0.3, 0.3) * (1.1 - this.stabK)
    }
    const k = (nL ? 55 : 30) * (0.3 + 0.7 * this.stabK) * (this.state === 'fall' ? 0.15 : 1), c = 2 * Math.sqrt(k) * 0.34
    // 歩く間のゆれ（足の数が少ない・非対称なほど大きい）
    const walkAmp = this.state === 'alive' && nL ? clamp(this.v / (this.vmax + 1e-3), 0, 1) : 0
    const ph = this.gaitT * TAU
    const fr = Math.sin(ph) * 0.05 * (1.2 - this.stabK) * walkAmp * (1 + this.asym), fp = Math.sin(ph * 2 + 1) * 0.025 * (1.2 - this.stabK) * walkAmp
    const shake = this.shake ? this.shake * 0.03 * Math.sin(this.t * 55) : 0
    this.vr += (-k * (this.tr - tTr) - c * this.vr + fr * k * 0.5 + shake * 30) * dt
    this.vp += (-k * (this.tp - tTp) - c * this.vp + fp * k * 0.5) * dt
    this.tr += this.vr * dt; this.tp += this.vp * dt
    // ときどきの足もつれ: 非対称・重いしっぽ・足の少なさで確率が上がる
    if (this.state === 'alive' && nL && this.immune <= 0 && this.v > 0.1) {
      const inst = this.inst, risky = nL <= 3 || this.asym > 0.45 || inst > 0.45
      if (!this.firstWalk && this.stT > 0.5) { this.firstWalk = true; const strong = rnd() < (risky ? 0.55 : 0.08); this.vr += (rnd() < 0.5 ? -1 : 1) * (strong ? 8 : 3.5); this.vp += (rnd() - 0.5) * 3 }
      const hz = 0.004 + 0.05 * clamp(this.asym - 0.3, 0, 1.2) + 0.03 * inst + (nL === 2 ? 0.02 : nL === 3 ? 0.012 : nL === 1 ? 0.02 : 0)
      if (rnd() < hz * dt) { this.vr += (rnd() < 0.5 ? -1 : 1) * 8; this.vp += (rnd() - 0.5) * 4 }
    }
    // 転ぶ
    const lim = nL >= 4 ? 0.62 : 0.44
    if ((this.state === 'alive' || this.state === 'birth') && this.immune <= 0 && (Math.abs(this.tr) > lim || Math.abs(this.tp) > lim)) {
      if (this.state === 'alive') this._fall()
      else { this.tr *= 0.5; this.tp *= 0.5; this.vr = this.vp = 0 }
    }
    if (this.state === 'fall') {
      const rollSide = Math.abs(this.tr) >= Math.abs(this.tp)
      const target = (rollSide ? Math.sign(this.tr || 1) : 0) * 1.5, tp2 = (!rollSide ? Math.sign(this.tp || 1) : 0) * 1.35
      this.tr += (target - this.tr) * Math.min(1, dt * 6); this.tp += (tp2 - this.tp) * Math.min(1, dt * 6); this.vr = this.vp = 0
      if (this.stT > this.fallDur) { this.state = 'recover'; this.stT = 0; this.onEvent('getup', 1) }
    } else if (this.state === 'recover') {
      // 目標はその子の立ち姿（重さの偏りで少し傾いた姿勢）。まっすぐを目標にすると偏った子が固まる
      this.tr += (tTr - this.tr) * Math.min(1, dt * 2.6); this.tp += (tTp - this.tp) * Math.min(1, dt * 2.6)
      if (this.stT > 0.8 && (Math.abs(this.tr - tTr) < 0.1 && Math.abs(this.tp - tTp) < 0.1 || this.stT > 3)) { this.state = 'alive'; this.stT = 0; this.immune = 3; this.idle = Math.max(this.idle, 0.8) }
    }
    this.tr = clamp(this.tr, -1.7, 1.7); this.tp = clamp(this.tp, -1.6, 1.6)
    this.metrics.maxTilt = Math.max(this.metrics.maxTilt || 0, Math.abs(this.tr), Math.abs(this.tp))
  }
  _fall() {
    this.state = 'fall'; this.stT = 0; this.fallDur = 1.3 + rnd() * 1.6; this.falls++; this.metrics.falls++
    if (Math.abs(this.tr) < Math.abs(this.tp)) { /* 前後に倒れる */ } this.onEvent('fall', 1)
    this.legs.forEach(l => { l.planted = false; l.sw = 0 })
  }

  // ---- 姿勢を決めて骨へ ----
  _pose(dt) {
    const d = this.d, bones = this.bones
    const mode = d.mode
    // 向きの回転
    const qYaw = new THREE.Quaternion().setFromAxisAngle(UP, this.yaw)
    const Q = this.Q
    if (mode === 'roll') {
      if (this.state === 'birth' && this.stT > 3.4) { // こちらを向く: 一番近い回転で前を合わせる
        const a = this.yawT != null ? this.yawT : 0
        const tq = new THREE.Quaternion().setFromAxisAngle(UP, a)
        this.qRoll.slerp(tq, Math.min(1, dt * 3))
        this.yaw = 0
      }
      Q.copy(this.qRoll)
    } else {
      const qr = new THREE.Quaternion().setFromAxisAngle(d.fwd, this.tr), qp = new THREE.Quaternion().setFromAxisAngle(d.right, this.tp)
      Q.copy(qYaw).multiply(qr).multiply(qp)
    }
    // 高さ: 立つ・息・跳ねる
    const stand = this.stand, bob = Math.sin(this.t * 2.1) * 0.006
    const sk = this.state === 'fall' ? 0 : this.state === 'recover' ? clamp(this.stT / 1.6, 0, 1) : stand
    let yoff = d.lift * sk - this.clr * 0.85 * (1 - sk)
    if (mode === 'hop') { const s = Math.sin(this.hopT * 2.2); yoff += Math.max(0, s) * 0.18 * Math.min(1, this.v / (this.vmax + 1e-3) + 0.15) * (d.Rb + 0.3) * 1.3 }
    yoff += bob
    // 震え
    let jx = 0, jz = 0, jy = 0
    if (this.shake) { jx = (rnd() - 0.5) * 0.02 * this.shake; jz = (rnd() - 0.5) * 0.02 * this.shake; jy = (rnd() - 0.5) * 0.01 * this.shake }
    // 地面に埋まらない高さ（体の点）
    const P = this.P, B = d.B, tv = new THREE.Vector3()
    const useAll = this.state === 'fall' || this.state === 'recover' || mode === 'roll' || mode === 'crawl' || mode === 'hop' && false
    const idxs = useAll ? this.allIdx : this.bodyIdx
    let minY = 1e9
    for (const v of idxs) { tv.set(P[v * 3] - B.x, P[v * 3 + 1] - B.y, P[v * 3 + 2] - B.z).applyQuaternion(Q); const y = B.y + tv.y; if (y < minY) minY = y }
    const clearance = 0.004
    const fix = d.floor + clearance - minY
    // 走り・歩きで、立っている時は持ち上げ量に重ねる
    const yy = Math.max(yoff, fix + (mode === 'roll' ? 0 : yoff * 0))
    const rp = this.rootPos
    rp.set(B.x + this.px + jx, B.y + yy + jy, B.z + this.pz + jz)
    const root = bones[0]; root.position.copy(rp); root.quaternion.copy(Q)
    // 腹: つぶれ・のび
    const sq = this.shake ? 1 + 0.05 * Math.sin(this.t * 47) * this.shake : 1 + 0.012 * Math.sin(this.t * 2.1 + 1)
    let sxz = 1, sy = 1
    if (mode === 'crawl') { const w = Math.sin(this.t * 3.2); sy = 1 - 0.07 * w; sxz = 1 + 0.035 * w }
    if (mode === 'hop') { const s = Math.sin(this.hopT * 2.2); sy = 1 + 0.08 * s; sxz = 1 - 0.04 * s }
    if (this.puff > 0) { this.puff = Math.max(0, this.puff - dt * 2.2); const w = Math.sin(this.puff * 9) * 0.13 * this.puff; sy *= 1 + w; sxz *= 1 - w * 0.6 }
    bones[1].scale.set(sxz * sq, sy / sq, sxz * sq)
    this.wq[0].copy(Q); this.wq[1].copy(Q); this.wp[0].copy(rp); this.wp[1].copy(rp)
    // 足と枝
    this._legs(dt, yy)
    for (const c of d.chains) {
      if (c.role === 'leg') continue
    }
    this._ropes(dt)
    this.group.updateMatrixWorld(true)
    this.skeleton.update()
    // 最後の保証: 実際のスキンの点が床より下に行かないように
    this._groundCorrect()
  }
  _groundCorrect() {
    const d = this.d, tv = new THREE.Vector3(); let minY = 1e9
    const pa = this.built.geometry.attributes.position
    for (const v of this.allIdx) { tv.fromBufferAttribute(pa, v); this.mesh.applyBoneTransform(v, tv); if (tv.y < minY) minY = tv.y }
    this.minY = minY
    let lowK = null
    const need = d.floor + 0.002 - minY
    if (need > 0.0005) {
      // 足を除いた押し上げで済ませる。足の IK は次の更新で追いつく
      this.bones[0].position.y += need; this.rootPos.y += need
      this.group.updateMatrixWorld(true); this.skeleton.update()
      this.corr = (this.corr || 0) + need
    }
  }
  _legs(dt, yy) {
    const d = this.d, Q = this.Q, rp = this.rootPos, B = d.B
    const inv = Q.clone().invert()
    const toRootSpace = (w, out) => out.copy(w).sub(rp).applyQuaternion(inv).add(B)
    const toWorld = (s, out) => out.copy(s).sub(B).applyQuaternion(Q).add(rp)
    const qYaw = new THREE.Quaternion().setFromAxisAngle(UP, this.yaw)
    const nL = this.legs.length
    const swingers = this.legs.filter(l => !l.planted).length
    let planted = 0
    const mv = new THREE.Vector3(Math.sin(this.head ?? 0), 0, Math.cos(this.head ?? 0))
    const flail = this.ride || this.state === 'fall' || this.state === 'recover' && this.stT < 0.8
    const dup = this.state === 'birth' && this.birthT < 3.1
    // 足の「家」: いまの体の向きでの本来の足の位置
    const tmp = new THREE.Vector3(), home = new THREE.Vector3(), tgt = new THREE.Vector3(), pole = new THREE.Vector3()
    let gaitProg = 0
    for (const l of this.legs) {
      home.copy(l.c.foot).sub(B).applyQuaternion(qYaw).add(B); home.x += this.px; home.z += this.pz; home.y = l.c.foot.y
      l.home.copy(home)
      if (l.planted) { const e = Math.hypot(l.F.x - home.x, l.F.z - home.z); l.err = e; planted++ } else l.err = 0
    }
    // 足を上げる許可: 同時に上げる数の制限と、となり合う足を同時に上げない
    const maxSw = nL <= 3 ? 1 : Math.floor(nL / 2)
    if (!flail && this.state !== 'birth' || this.state === 'birth' && this.birthT > 3.1) {
      const cand = this.legs.filter(l => l.planted && l.err > this.strideThr * (this.v > 0.04 ? 1 : 1.6)).sort((a, b) => b.err - a.err)
      let nsw = swingers
      for (const l of cand) {
        if (nsw >= maxSw) break
        const nb1 = this.legs[(l.ord + 1) % nL], nb2 = this.legs[(l.ord + nL - 1) % nL]
        if (nL >= 4 && (!nb1.planted || !nb2.planted)) continue
        l.planted = false; l.sw = 0; l.dur = this.stepDur * (0.8 + 0.4 * rnd()); l.from.copy(l.F)
        const lead = Math.min(this.strideThr * 1.15, 0.08 + this.v * 0.5)
        l.to.copy(l.home).addScaledVector(mv, lead * (this.v > 0.03 ? 1 : 0.3)); l.to.y = l.c.foot.y
        nsw++; this.metrics.steps++
      }
    }
    for (const l of this.legs) {
      if (flail) {
        // 空を蹴る
        const s = this.t * 7 + l.ord * 1.7
        tgt.copy(l.c.foot).sub(B); tgt.y += 0.3 + 0.2 * Math.sin(s); tgt.x += 0.15 * Math.cos(s) * (l.c.rx > 0 ? 1 : -1); tgt.add(B)
        toWorld(tgt, l.F); l.planted = false; l.fl = true
      } else if (!l.planted) {
        if (l.fl) { l.fl = false; l.from.copy(l.F); l.to.copy(l.home); l.sw = 0; l.dur = 0.35 }
        l.sw += dt / l.dur
        if (l.sw >= 1) { l.sw = 1; l.planted = true; l.F.copy(l.to); l.F.y = l.c.foot.y; this.onEvent('step', clamp(this.v + 0.3, 0.2, 1) * clamp(d.vol / 2.5, 0.3, 1.2)) }
        else { const u = l.sw, e = u * u * (3 - 2 * u); l.F.lerpVectors(l.from, l.to, e); l.F.y = l.c.foot.y + Math.sin(Math.PI * u) * (0.07 + l.c.len * 0.14) }
      }
      toRootSpace(l.F, tgt)
      const hip = l.c.pts[0]
      // 膝の向き: 元の曲がり方 → なければ外側・上
      const mid = l.c.pts[Math.floor(l.c.pts.length / 2)], end = l.c.pts[l.c.pts.length - 1]
      pole.copy(mid).sub(hip.clone().add(end).multiplyScalar(0.5))
      const ch = end.clone().sub(hip).normalize(); pole.addScaledVector(ch, -pole.dot(ch))
      if (pole.length() < 0.03) { pole.set(l.c.dir.x, 0, l.c.dir.z).multiplyScalar(0.7).addScaledVector(d.fwd, 0.5).add(new THREE.Vector3(0, 0.6, 0)); }
      // 立ち上がる前は足を最初の形のまま（stand=0）
      if (this.stand < 0.001 && this.state === 'birth') { tgt.copy(l.c.tip) }
      solveArc(hip, tgt, l.c.len, l.c.bones.length, pole, l.joints)
      this._applyChain(l.c, l.joints.map(j => toWorld(j, new THREE.Vector3())), Q)
    }
    // 歩きの周期（見た目の揺れ用）
    this.gaitT += dt * (this.v / (this.strideThr * 2 + 0.2)) * 0.7
  }
  _ropes(dt) {
    const d = this.d, Q = this.Q, rp = this.rootPos, B = d.B
    const sp = clamp(this.v / (this.vmax + 1e-3), 0, 1)
    const fwdW = d.fwd.clone().applyQuaternion(Q), rightW = d.right.clone().applyQuaternion(Q)
    const tmp = new THREE.Vector3(), vel = new THREE.Vector3()
    for (const r of this.ropes) {
      const c = r.c, nb = c.bones.length
      // 付け根
      let baseQ, baseP
      if (c.parentBone <= 1) { baseQ = Q; baseP = rp; var anchorRest = B } else { baseQ = this.wq[c.parentBone]; baseP = this.wp[c.parentBone]; anchorRest = d.bones[c.parentBone].pos }
      const hip = c.pts[0].clone().sub(anchorRest).applyQuaternion(baseQ).add(baseP)
      r.Pv[0].copy(r.J[0]); r.J[0].copy(hip)
      // 目標（元の形）
      for (let i = 0; i <= nb; i++) r.T[i].copy(c.pts[i]).sub(anchorRest).applyQuaternion(baseQ).add(baseP)
      // 動き: 尻尾は振る・手は歩きに合わせて振る・触角は揺れる・首は上下
      const sway = Math.sin(this.t * (c.role === 'tail' ? 3.2 : 2.1) + r.phase)
      for (let i = 1; i <= nb; i++) {
        const u = i / nb
        if (c.role === 'tail') r.T[i].addScaledVector(rightW, sway * 0.16 * u * c.len * (this.state === 'alive' ? 1 : 0.4))
        else if (c.role === 'arm') { const s = Math.sin(this.gaitT * TAU + (c.rx > 0 ? 0 : Math.PI)); r.T[i].addScaledVector(fwdW, s * 0.22 * u * c.len * sp); r.T[i].y += Math.abs(Math.sin(this.t * 1.7 + r.phase)) * 0.05 * u }
        else if (c.role === 'neck' || c.role === 'head') { r.T[i].addScaledVector(fwdW, Math.sin(this.t * 1.1 + r.phase) * 0.12 * u * c.len); r.T[i].addScaledVector(rightW, Math.sin(this.t * 0.8 + r.phase) * 0.1 * u * c.len) }
        else r.T[i].addScaledVector(rightW, sway * 0.1 * u * c.len)
        if (this.shake) r.T[i].x += (rnd() - 0.5) * 0.03 * this.shake
      }
      // 縄の物理
      const damp = Math.pow(0.9, dt * 60)
      for (let i = 1; i <= nb; i++) {
        const J = r.J[i], Pv = r.Pv[i]
        vel.copy(J).sub(Pv).multiplyScalar(damp)
        const k = r.kS * (1 - 0.35 * i / nb) * (this.state === 'fall' ? 0.5 : 1)
        Pv.copy(J)
        J.add(vel).addScaledVector(tmp.copy(r.T[i]).sub(J), Math.min(0.9, k * dt * dt * 60 * 0.5 * (1 + 0.0)))
        J.y -= 0.9 * dt * dt * (c.role === 'tail' ? 0.9 : 0.5)
      }
      // 長さの拘束
      for (let it = 0; it < 3; it++) {
        for (let i = 1; i <= nb; i++) { tmp.copy(r.J[i]).sub(r.J[i - 1]); const L = tmp.length() || 1e-6; r.J[i].copy(r.J[i - 1]).addScaledVector(tmp, r.seg[i - 1] / L) }
      }
      for (let i = 1; i <= nb; i++) { const fl = d.floor + Math.max(0.03, Math.max(c.meanR, c.tipR * 0.9) * 1.05); if (r.J[i].y < fl) r.J[i].y = fl }
      for (let i = 1; i <= nb; i++) { tmp.copy(r.J[i]).sub(r.J[i - 1]); const L = tmp.length() || 1e-6; r.J[i].copy(r.J[i - 1]).addScaledVector(tmp, r.seg[i - 1] / L) }
      this._applyChain(c, r.J, baseQ)
    }
  }
  // 関節の世界座標から、骨の回転を決める
  _applyChain(c, J, baseQ) {
    const bones = this.bones, nb = c.bones.length, d = this.d
    const a = new THREE.Vector3(), b = new THREE.Vector3(), dq = new THREE.Quaternion()
    const ord = this.bones
    for (let i = 0; i < nb; i++) {
      const bi = c.bones[i]
      a.copy(c.pts[i + 1]).sub(c.pts[i]).normalize().applyQuaternion(baseQ)
      b.copy(J[i + 1]).sub(J[i]); if (b.lengthSq() < 1e-10) b.copy(a); b.normalize()
      dq.setFromUnitVectors(a, b)
      this.wq[bi].copy(dq).multiply(baseQ)
      this.wp[bi].copy(J[i])
      const parentQ = i === 0 ? (c.parentBone <= 1 ? this.Q : this.wq[c.parentBone]) : this.wq[c.bones[i - 1]]
      bones[bi].quaternion.copy(parentQ).invert().multiply(this.wq[bi])
    }
  }
  // 目: 開閉・視線
  _eyes(dt) {
    for (const e of this.eyes) {
      const u = e.g.userData
      let openT = 1
      if (this.state === 'birth') { const t = this.stT; openT = t < 1.6 ? 0 : t < 2.6 ? 0 : clamp((t - 2.6) / 0.5, 0, 1) }
      if (this.state === 'sleep') openT = 0
      if (this.cozy > 0 && !u.mouth) { this.cozy -= dt / Math.max(1, this.eyes.length); openT = Math.min(openT, 0.12) }
      e.open += (openT - e.open) * Math.min(1, dt * 10)
      u.nextBlink -= dt; let blink = 0; if (u.nextBlink < 0) { u.blink = 0.14; u.nextBlink = 1.5 + rnd() * 4 }
      if (u.blink > 0) { u.blink -= dt; blink = Math.sin(clamp(u.blink / 0.14, 0, 1) * Math.PI) }
      e.next -= dt
      if (e.next <= 0) {
        e.next = 0.6 + rnd() * 1.8
        // 目ごとに別の方を見る: ときどきカメラ、ほかは辺りの点
        if (rnd() < 0.3 && this.state !== 'fall') e.target.copy(this.cam)
        else { const a = rnd() * TAU; e.target.set(this.rootPos.x + Math.cos(a) * (1 + rnd() * 2), 0.2 + rnd() * 1.4, this.rootPos.z + Math.sin(a) * (1 + rnd() * 2)) }
      }
      if (this.state === 'fall') { e.target.set(this.rootPos.x + Math.sin(this.t * 3) * 1.5, 1.2 + Math.cos(this.t * 4), this.rootPos.z + 1.5) }
      // 皮膚の動きに合わせて置く
      { const tv = this._tv || (this._tv = new THREE.Vector3()); tv.fromBufferAttribute(this.built.geometry.attributes.position, e.vi); this.mesh.applyBoneTransform(e.vi, tv)
        const qd = this.wq[e.bone]; e.g.position.copy(tv).add(this._to.copy(e.off).applyQuaternion(qd)); e.g.quaternion.copy(qd).multiply(e.qN) }
      if (u.mouth) { // 口: 鳴いた時・転んだ時に大きく開く。寝ている時は半開き
        const to = this.state === 'birth' && this.stT < 2.6 ? 0 : this.puff > 0.1 || this.state === 'fall' || this.ride ? 1 : this.state === 'sleep' ? 0.45 + 0.2 * Math.sin(this.t * 1.6) : 0.2 + 0.14 * Math.sin(this.t * 1.7 + e.vi)
        u.gape += (to - u.gape) * Math.min(1, dt * 11); poseMouth(e.g, u.gape, this.t); continue
      }
      // 世界の視線を目の座標へ
      e.g.updateWorldMatrix(true, false)
      const wp = new THREE.Vector3().setFromMatrixPosition(e.g.matrixWorld), qw = new THREE.Quaternion(); e.g.getWorldQuaternion(qw)
      const dir = e.target.clone().sub(wp).normalize().applyQuaternion(qw.invert())
      poseEye(e.g, Math.max(0.0, e.open * (1 - blink)), dir)
    }
  }
  _metrics(dt) {
    const m = this.metrics, rp = this.rootPos
    if (!isFinite(rp.x + rp.y + rp.z + this.Q.x + this.Q.w)) m.nan++
    m.minY = Math.min(m.minY, this.minY); m.maxY = Math.max(m.maxY, rp.y)
    const sp = Math.hypot(rp.x - this.lastPos.x, rp.z - this.lastPos.y) / dt; if (sp > m.maxSpeed) { m.maxSpeed = sp; m.maxSpeedAt = this.t.toFixed(2) + ' ' + this.state + ' y' + rp.y.toFixed(3) }
    m.distance += sp * dt; if (this.v > 0.1) m.walkT = (m.walkT || 0) + dt; if (this.state === 'alive') m.aliveT = (m.aliveT || 0) + dt; m.vSum = (m.vSum || 0) + this.v * dt
    if (this.state === 'alive' && this.idle <= 0 && this.faceCamT <= 0 && sp < 0.02) { this.stuckT += dt; m.stuckMax = Math.max(m.stuckMax, this.stuckT) } else this.stuckT = Math.max(0, this.stuckT - dt * 2)
    this.lastPos.set(rp.x, rp.z)
  }
}
