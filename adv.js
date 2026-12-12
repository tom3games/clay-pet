// 冒険の試作（60秒の1場面）: お腹がすいた子が川の向こうのりんごを見つける → 泥を掘って粘土をためる → 粘土で橋をかける → 渡れるか見守る
// 本体（game.js）には触らない。部品は world.js・life.js・rig.js をそのまま使う
import * as THREE from './vendor/three.module.min.js'
import { Clay, makeClayMaterial, vnoise } from './clay.js?v=16'
import { rigClay } from './rig.js?v=16'
import { Creature, makeEye } from './life.js?v=16'
import { BASES, url as voiceUrl, makeVoice, cry } from './voice.js?v=16'
import { World, makeFood, FOOD_S, Pet, PROP, clayGeo, clayMesh, tint } from './world.js?v=16'
import { makeMouth } from './mouth.js?v=16'
import * as Store from './store.js?v=16'

const $ = id => document.getElementById(id)
const qs = new URLSearchParams(location.search)
const isTouch = matchMedia('(pointer:coarse)').matches
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, V = (x, y, z) => new THREE.Vector3(x, y, z)
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const Snd = window.Snd
Snd.def({ plop: ['snd/plop1.mp3', 'snd/plop2.mp3'], step: ['snd/step1.mp3', 'snd/step2.mp3', 'snd/step3.mp3', 'snd/step4.mp3', 'snd/step5.mp3'], pok: ['snd/pok1.mp3', 'snd/pok2.mp3', 'snd/pok3.mp3'], sq: ['snd/sq1.mp3', 'snd/sq2.mp3', 'snd/sq3.mp3', 'snd/sq4.mp3'], slump: ['snd/slump1.mp3', 'snd/slump2.mp3'], splat: ['snd/splat1.mp3', 'snd/splat2.mp3'], ding: 'snd/ding.mp3', crack: 'snd/crack.mp3', snore: 'snd/snore.mp3', bite: ['snd/bite1.mp3', 'snd/bite2.mp3', 'snd/bite3.mp3'], voices: Array.from({ length: BASES }, (_, i) => voiceUrl(i)) })
const sfx = (n, o) => { try { Snd.play(n, o) } catch (e) {} }

// ---- 地形: 手前（x < RX0）と向こう岸（x > RX1）の間に川 ----
const RX0 = 0.5, RX1 = 2.7, BANK = 0.45, BED = -1.25, WATER = -0.42
const MUD = { x: -3.3, z: 1.7, r: 1.05 }, HOME = { x: -2.4, z: -1.9 }
const side = x => x < RX0 ? -1 : x > RX1 ? 1 : 0
const inRiver = x => x > RX0 + 0.04 && x < RX1 - 0.04
function gH(x, z) {
  const e = Math.min(x - RX0, RX1 - x); let y = e > 0 ? BED * sstep(0, BANK, e) : 0
  const d = Math.hypot(x, z), far = clamp((d - 9) / 10, 0, 1); y += far * far * 1.4 * (0.6 + 1.6 * vnoise(x * 0.16 + 9, 1, z * 0.16 + 5))
  return y
}

// ---- 描画の土台 ----
const canvas = $('gl')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!qs.get('shot') })
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, isTouch ? 2 : 1.75))
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.NeutralToneMapping || THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80)
scene.add(new THREE.HemisphereLight(0xffffff, 0xf2e9dc, 1.6))
const key = new THREE.DirectionalLight(0xfff8ee, 2.4); key.position.set(7, 13.2, 7.5); key.castShadow = true
key.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02
Object.assign(key.shadow.camera, { left: -9.5, right: 9.5, top: 9.5, bottom: -9.5, near: 1, far: 34 }); scene.add(key, key.target)
const fill = new THREE.DirectionalLight(0xdfe8ff, 0.5); fill.position.set(-4, 2.5, -2); scene.add(fill)

// ---- 世界: 図鑑の草原（World）を使い、地面と置く物だけ川のある形に差し替える ----
class AdvWorld extends World {
  ground(L) {
    const g = new THREE.PlaneGeometry(64, 64, 320, 110); g.rotateX(-Math.PI / 2)
    const p = g.attributes.position, col = new Float32Array(p.count * 3), a = new THREE.Color(L.ground), b = new THREE.Color(L.ground2), mud = new THREE.Color(0x9c8467), c = new THREE.Color()
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = gH(x, z); p.setY(i, y)
      c.copy(a).lerp(b, clamp(0.5 + vnoise(x * 0.5, 3, z * 0.5) * 1.6, 0, 1))
      c.lerp(mud, clamp(-y * 3, 0, 1)); const m = 1 - sstep(MUD.r * 0.6, MUD.r * 1.5, Math.hypot(x - MUD.x, z - MUD.z)); c.lerp(mud, m * 0.85)
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals()
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); m.position.y = this.floor; m.receiveShadow = true; this.group.add(m); this.own.push(g); this.groundMesh = m
    const wg = new THREE.PlaneGeometry(RX1 - RX0 + 0.2, 64, 8, 64); wg.rotateX(-Math.PI / 2); this.own.push(wg)
    this.water = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: 0x79b4c9, roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.86 }))
    this.water.position.set((RX0 + RX1) / 2, this.floor + WATER, 0); this.water.receiveShadow = true; this.group.add(this.water)
  }
  _meadow(r) {
    const tree = PROP.tree()
    this.put(tree, -5.2, -4.4, 1.25, { raw: 1, solid: 0.6, tall: 1.6 }); this.put(tree, -7.4, 1.4, 1.2, { raw: 1, tall: 1.5, ry: 1 }); this.put(tree, 6.6, 3.6, 1.1, { raw: 1, tall: 1.4, ry: 2 })
    this.appleTree = this.put(tree, 4.5, -2.5, 1.3, { raw: 1, solid: 0.55, tall: 1.5, ry: 0.6 })
    this.put(PROP.bush(), -1.4, -4.6, 0.8, { raw: 1 }); this.put(PROP.rock(), -0.2, 2.7, 0.6, { raw: 1 }); this.put(PROP.rock(), 3.4, 2.6, 0.75, { raw: 1, ry: 2 }); this.put(PROP.bush(), 5.9, -0.2, 0.6, { raw: 1 })
    const skip = p => p.x > RX0 - 0.5 && p.x < RX1 + 0.5 || Math.hypot(p.x - MUD.x, p.z - MUD.z) < MUD.r * 1.6
    this.scatter(r, 70, [0xf2f0e6, 0xeba7a0, 0xe9c863, 0xb9a2d0].map(c => PROP.flower(c)), 0.13, 0.22, 1.5, 10, { skip })
    this.scatter(r, 7, [PROP.mush()], 0.18, 0.3, 5, 9, { skip }); this.clouds(r)
    for (let i = 0; i < 2; i++) this.flies.push(this.fly([0xf2cd5c, 0xe9a0b2][i], i))
    this.nap = [V(-4.6, 0, -3.6)]
    // 泥の山
    this.nest = this.put(clayGeo('nest', Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU, b = (i + 1) / 12 * TAU; return [Math.cos(a) * 0.75, 0.2, Math.sin(a) * 0.75, Math.cos(b) * 0.75, 0.2, Math.sin(b) * 0.75, 0.2, 0.2, i % 2 ? 0xc9a06a : 0xb88f5c] }), 36), HOME.x, HOME.z, 1, { raw: 1 })
    this.mudM = this.put(clayGeo('mudpile', [[-0.6, 0, 0, 0.6, 0, 0.1, 0.62, 0.55, 0x8a6a4c], [0, 0.05, -0.4, 0.2, 0.05, 0.45, 0.5, 0.45, 0x7d5f44], [0.1, 0.35, 0, 0.1, 0.35, 0, 0.36, 0.36, 0x93714f]], 40), MUD.x, MUD.z, 1, { raw: 1 })
  }
  toys_meadow() {}
}

const world = new AdvWorld(scene, 'meadow', 0, { sfx }); world.cam = camera.position
world.ball.m.visible = false; world.ball.p.set(-5.3, 0.46, -1.5)
scene.fog = new THREE.Fog(world.look.sky, 28, 60)

// ---- りんご（向こう岸）----
const APPLE_AT = [[3.65, -1.05], [4.4, -0.55], [5.05, -1.45]]
const apples = APPLE_AT.map(([x, z]) => { const m = makeFood(0); m.position.set(x, 0.3, z); scene.add(m); return { m, p: V(x, 0, z), on: true, t: 0 } })

// ---- 粘土の橋 ----
const W_OPTS = [0.32, 0.6, 0.92], COST = 1.5, CLAY_MAX = 8
const SAG_C = 0.012, SAG_BREAK = 0.42
const bridges = []
let brN = 0
class Bridge {
  constructor(a, b, w) {
    this.a = a.clone(); this.b = b.clone(); this.w = w; this.th = w * 0.42 + 0.05; this.sag = 0; this.sinking = 0
    const dx = b.x - a.x, dz = b.z - a.z; this.len = Math.hypot(dx, dz); this.d = V(dx / this.len, 0, dz / this.len); this.n = V(-this.d.z, 0, this.d.x)
    this.full = gH(a.x, a.z) > -0.08 && gH(b.x, b.z) > -0.08 && side(a.x) * side(b.x) === -1
    // 曲がり具合は川の上の長さで決まる
    const u0 = this.uAtX(RX0), u1 = this.uAtX(RX1); this.span = Math.abs(u1 - u0) * this.len
    // 粘土の玉を並べて形を作り、橋の長さ・太さに引き伸ばす
    const spec = [], k = 7, r = brN * 977 + 13
    for (let i = 0; i < k; i++) { const x0 = -1.75 + 3.5 * i / k, x1 = -1.75 + 3.5 * (i + 1) / k, j = vnoise(r + i, 0.3, 0.7); spec.push([x0, 0.6, (j - 0.5) * 0.06, x1, 0.6 + (vnoise(r + i + 1, 0.3, 0.7) - 0.5) * 0.08, 0, 0.5 + j * 0.08, 0.5 + vnoise(r + i + 1, 0.3, 0.7) * 0.08, 0xb98059]) }
    const g = clayGeo('br' + (brN++), spec, 48).clone(); g.computeBoundingBox(); const bb = g.boundingBox, P = g.attributes.position
    for (let i = 0; i < P.count; i++) { P.setXYZ(i, ((P.getX(i) - bb.min.x) / (bb.max.x - bb.min.x)) * this.len, ((P.getY(i) - bb.min.y) / (bb.max.y - bb.min.y)) * this.th - 0.06, ((P.getZ(i) - (bb.min.z + bb.max.z) / 2) / (bb.max.z - bb.min.z)) * this.w) }
    g.computeVertexNormals(); this.g = g; this.y0 = Float32Array.from(P.array.filter((_, i) => i % 3 === 1)); this.x0 = Float32Array.from(P.array.filter((_, i) => i % 3 === 0))
    this.th0 = this.th; this.m = clayMesh(g); this.m.position.set(a.x, 0, a.z); this.m.rotation.y = Math.atan2(-this.d.z, this.d.x); scene.add(this.m)
    this.endY = [gH(a.x, a.z), gH(b.x, b.z)]
    if (!this.full) { this.sinking = 0.001; sfx('splat', { vol: 0.5, rate: 0.7 }) }
  }
  uAtX(x) { return clamp((x - this.a.x) / ((this.b.x - this.a.x) || 1e-6), 0, 1) }
  endOn(s) { return side(this.a.x) === s ? this.a : this.b }
  // 点が橋の上か。u は 0〜1、lat は中心からの横のずれ
  under(x, z, pad = 0.12) { const rx = x - this.a.x, rz = z - this.a.z, u = (rx * this.d.x + rz * this.d.z) / this.len, lat = rx * this.n.x + rz * this.n.z; return u > -0.03 && u < 1.03 && Math.abs(lat) < this.w / 2 + pad ? { b: this, u, lat } : null }
  sagAt(u) { const u0 = Math.min(this.uAtX(RX0), this.uAtX(RX1)), u1 = Math.max(this.uAtX(RX0), this.uAtX(RX1)); if (u <= u0 || u >= u1) return 0; return this.sag * Math.sin(Math.PI * (u - u0) / (u1 - u0)) }
  topAt(u) { const e = this.endY[0] + (this.endY[1] - this.endY[0]) * clamp(u, 0, 1); return Math.max(e, 0) + this.th - 0.08 - this.sagAt(u) }
  step(dt, load) {
    if (this.sinking) { this.sinking += dt; this.m.position.y = -this.sinking * this.sinking * 1.6; this.m.rotation.z = Math.sin(this.sinking * 3) * 0.06; return this.sinking > 1.6 }
    const h = this.span / 2, want = SAG_C * load * h * h / (this.w ** 3)
    this.sag += (Math.min(want, 0.9) - this.sag) * Math.min(1, dt * 6)
    if (!this.snap && want > SAG_BREAK) { this.strain = (this.strain || 0) + dt; if (Math.random() < dt * 4) sfx('crack', { vol: 0.25, rate: 0.7 + Math.random() * 0.3 }); this.m.position.y = Math.sin(this.strain * 40) * 0.015; if (this.strain > 1.4) { this.snap = true; this.strain = 0 } } else { this.strain = 0; this.m.position.y = 0 }
    if (this.snap) { this.sag = Math.max(0, this.sag - dt * 1.2); if (this.sag < 0.05) this.snap = false }
    const P = this.g.attributes.position
    for (let i = 0; i < P.count; i++) { const u = this.x0[i] / this.len; P.setY(i, this.y0[i] - this.sagAt(u)) }
    P.needsUpdate = true; return false
  }
  thicken() { const k = (this.w + 0.14) / this.w; this.w += 0.14; this.th = this.w * 0.42 + 0.05; this.m.scale.z *= k; this.m.scale.y = this.th / this.th0; this.strain = 0 }
  dispose() { scene.remove(this.m); this.g.dispose() }
}

// ---- 生き物 ----
const party = []
let hunger = 0.3, clayAmt = 0
const canWade = P => (P.c.d.lenMean || 0) * P.s > (WATER - BED) + 0.12
function bridgeUnder(P, pad) { let best = null; for (const b of bridges) { if (b.sinking) continue; const h = b.under(P.x, P.z, pad); if (h && (!best || Math.abs(h.lat) < Math.abs(best.lat))) best = h } return best }
function stepKindOf(seed) { return ['step', 'pok', 'plop'][(Math.imul(seed >>> 0, 2654435761) >>> 0) % 3] }
function footstep(P, k) {
  const now = performance.now() / 1000; if (now - (P._st || 0) < 0.3 || now - footstep.all < 0.08 || P.held) return
  P._st = now; footstep.all = now; const v = 0.09 * (0.6 + 0.4 * k), kind = P.stepKind
  if (kind === 'step') sfx('step', { vol: v, rate: 1.5, jitter: 0.08 }); else if (kind === 'pok') sfx('pok', { vol: v * 0.55, rate: 1.2, jitter: 0.08 }); else sfx('plop', { vol: v * 0.7, rate: 0.85, jitter: 0.1 })
}
footstep.all = 0
function spawn(q, dna, seed) {
  let P = null
  const c = new Creature(q, makeClayMaterial(), { onEvent: (t, k) => { if (!P) return; if (t === 'fall') P.say('yelp'); else if (t === 'step') footstep(P, k) } })
  scene.add(c.group)
  const sp = q.eyes.map(e => ({ p: e.p.clone().addScaledVector(e.n, e.r * 0.25), n: e.n.clone(), r: e.r, m: e.m }))
  c.attachEyes(sp.map(e => e.m ? makeMouth(e.r, e.m) : makeEye(e.r)), sp)
  P = new Pet(c, dna, seed, world, cry); P.heart = () => {}; P.stepKind = stepKindOf(seed); P.home = -1
  P.choose = () => brain(P)
  return P
}
// 図鑑に子がいなければ見本の2匹（4本足と首長）
const F = 0.03, leg = (x, z, top = 0.8, r = 0.17) => ({ limb: [x, top, z, x * 1.4, F + 0.1, z * 1.3, r, r * 0.85] })
const eyes = (y, z, r = 0.1, dx = 0.22) => [{ eye: [-dx, y, z, 0, 0, 1, r] }, { eye: [dx, y, z, 0, 0, 1, r] }]
const SAMPLES = [
  { col: [222, 154, 118], spec: [{ ball: [0, 1.05, 0, 0.7] }, leg(-0.4, 0.35), leg(0.4, 0.35), leg(-0.4, -0.35), leg(0.4, -0.35), ...eyes(1.25, 0.66)] },
  { col: [168, 195, 160], spec: [{ ball: [0, 1.0, 0, 0.6] }, leg(-0.35, 0.3), leg(0.35, 0.3), leg(-0.35, -0.3), leg(0.35, -0.3), { limb: [0, 1.3, 0.25, 0, 2.3, 0.55, 0.2, 0.17] }, { ball: [0, 2.4, 0.65, 0.33] }, ...eyes(2.5, 0.95, 0.08, 0.16)] },
]
function sampleClay(s) {
  const n = isTouch ? 56 : 64, c = new Clay(n); c.color = s.col
  for (let i = 0; i < c.f.length; i++) { c.c[i * 3] = s.col[0]; c.c[i * 3 + 1] = s.col[1]; c.c[i * 3 + 2] = s.col[2] }
  for (const p of s.spec) {
    if (p.ball) c.addBall(p.ball[0], p.ball[1], p.ball[2], p.ball[3], 0.1)
    else if (p.limb) { c.snapF.set(c.f); c.snapC.set(c.c); const a = p.limb; c.opAdd(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], 0.1) }
    else if (p.eye) c.addEye(V(p.eye[0], p.eye[1], p.eye[2]), V(p.eye[3], p.eye[4], p.eye[5]).normalize(), p.eye[6])
  }
  return c
}
async function makeParty() {
  await Store.ready
  const mine = qs.get('sample') ? [] : Store.list().sort((a, b) => (b.love || 0) - (a.love || 0)).slice(0, 2)
  for (const m of mine) { const b = await Store.body(m.id); if (!b) continue; const out = rigClay(Store.unpack(b, new Clay(b.n), THREE), {}); if (out.creatures[0]) party.push(spawn(out.creatures[0], m.voices[0], m.seed >>> 0)) }
  if (!party.length) SAMPLES.forEach((s, i) => { const out = rigClay(sampleClay(s), {}), seed = 4242 + i * 7919; if (out.creatures[0]) party.push(spawn(out.creatures[0], makeVoice(seed, 1, party.map(p => p.dna)), seed)) })
  party.forEach((P, i) => P.at(-2.2 - i * 0.4, -0.4 + i * 1.2)); world.pets = party
}

// ---- 動きの決まり ----
let order = null   // ピンで決めた行き先
function route(P, g) {
  const wade = canWade(P), on = bridgeUnder(P, 0.05)
  let gx = g.x; if (side(gx) === 0 && !wade) gx = g.x - RX0 < RX1 - g.x ? RX0 - 0.45 : RX1 + 0.45
  const sg = side(gx), sp = side(P.x), G = { x: gx, z: g.z, final: true }
  if (on && on.b.full && sp !== sg && sg !== 0) { const e = on.b.endOn(sg), o = on.b.endOn(-sg), dx = e.x - o.x, dz = e.z - o.z, l = Math.hypot(dx, dz); return { x: e.x + dx / l * 0.6, z: e.z + dz / l * 0.6, cross: true } }
  // 水際（川の中の浅い所）に押し出されたら、まず近い岸へ戻る
  if (sp === 0 && !wade && !on) return P.x - RX0 < RX1 - P.x ? { x: RX0 - 0.5, z: P.z } : { x: RX1 + 0.5, z: P.z }
  if (sp === sg || wade) return G
  let best = null, bd = 1e9
  for (const b of bridges) { if (!b.full || b.sinking) continue; const e = b.endOn(sp), d = Math.hypot(e.x - P.x, e.z - P.z); if (d < bd) { bd = d; best = b } }
  if (!best) return { x: sp < 0 ? RX0 - 0.5 : RX1 + 0.5, z: clamp(g.z, -4.5, 4.5), stuck: true }
  const e0 = best.endOn(sp), e1 = best.endOn(-sp), dx = e1.x - e0.x, dz = e1.z - e0.z, l = Math.hypot(dx, dz)
  const ent = { x: e0.x - dx / l * 0.35, z: e0.z - dz / l * 0.35 }
  if (Math.hypot(ent.x - P.x, ent.z - P.z) > 0.75 && !on) return ent
  // 向こうから渡ってくる子がいれば、入口で待つ
  if (!on && party.some(Q => Q !== P && !Q.wet && Q.c.ctl && Q.c.ctl.goal && Q.c.ctl.goal.cross && side(Q.c.ctl.goal.x) === sp && bridgeUnder(Q, 0.1))) return { x: ent.x, z: ent.z, wait: true }
  return { x: e1.x + dx / l * 0.6, z: e1.z + dz / l * 0.6, cross: true }
}
function* brain(P) {
  const c = P.c
  for (;;) {
    if (P.wet) { yield* swimBack(P); continue }
    if (P.explore) { yield* explore(P); continue }
    if (P.order) {
      const wp = route(P, P.order), d = Math.hypot(wp.x - P.x, wp.z - P.z)
      if (wp.final && d < 0.45) { P.order = null; c.ctl = {}; yield; continue }
      if (wp.stuck && d < 0.45) { P.order = null; yield* puzzled(P); continue }
      c.ctl = wp.wait ? { face: Math.atan2(wp.x - P.x, wp.z - P.z) } : { goal: wp, near: 0.2, mul: wp.cross ? 0.9 : 1.25 }; yield; continue
    }
    if (Math.hypot(P.x - MUD.x, P.z - MUD.z) < MUD.r + 0.3 && clayAmt < CLAY_MAX - 0.01) { yield* dig(P); continue }
    const ap = apples.find(a => a.on && Math.hypot(a.p.x - P.x, a.p.z - P.z) < 2.2)
    if (ap && hunger < 0.97) { yield* eat(P, ap); continue }
    c.ctl = {}; yield* P.wait(0.25)
  }
}
// 探索: 自分でごはんを見つけて取りに行き、巣まで持って帰る
const pickApple = P => apples.filter(a => a.on && !a.by).sort((a, b) => Math.hypot(a.p.x - P.x, a.p.z - P.z) - Math.hypot(b.p.x - P.x, b.p.z - P.z))[0]
function* explore(P) {
  const c = P.c, ex = P.explore
  while (P.explore === ex && !P.wet) {
    const tgt = ex.ap ? ex.ap.p : HOME
    if (!ex.got && (!ex.ap || !ex.ap.on || ex.ap.by !== P)) { ex.ap = pickApple(P); if (!ex.ap) { P.explore = null; yield* puzzled(P); return } ex.ap.by = P; continue }
    const goal = ex.got ? HOME : tgt, wp = route(P, goal), d = Math.hypot(goal.x - P.x, goal.z - P.z)
    if (!ex.got && d < P.reach + 0.3) { ex.ap.on = false; ex.ap.carried = P; ex.got = true; c.ctl = {}; sfx('pok', { vol: 0.35, rate: 1.1 }); P.say('happy'); P.hop(2.2); yield* P.wait(0.5); continue }
    if (ex.got && d < 0.9) { const a = ex.ap; a.carried = null; a.by = null; a.t = 0; a.m.visible = false; hunger = Math.min(1, hunger + 0.34); P.explore = null; c.ctl = { face: 'cam' }; sfx('bite', { vol: 0.35 }); sfx('ding', { vol: 0.25, rate: 1.2 }); P.say('happy'); P.hop(2.6); yield* P.wait(1); return }
    if (wp.stuck && Math.hypot(wp.x - P.x, wp.z - P.z) < 0.45) { if (ex.ap && !ex.got) ex.ap.by = null; P.explore = null; yield* puzzled(P); return }
    c.ctl = wp.wait ? { face: Math.atan2(wp.x - P.x, wp.z - P.z) } : { goal: wp.final ? goal : wp, near: 0.2, mul: wp.cross ? 0.9 : 1.3 }; yield
  }
}
function* puzzled(P) { const c = P.c; c.ctl = { face: 'cam' }; yield* P.wait(0.4); P.say('hi'); P.hop(1.8); yield* P.wait(0.9); P.hop(1.5); yield* P.wait(1.2) }
function* dig(P) {
  const c = P.c; let t = 0
  while (!P.order && !P.wet && clayAmt < CLAY_MAX - 0.01 && Math.hypot(P.x - MUD.x, P.z - MUD.z) < MUD.r + 0.4) {
    c.ctl = { face: Math.atan2(MUD.x - P.x, MUD.z - P.z) }; t += P.dt
    if (t > 0.5) { t = 0; P.hop(1.3); c.puff = 0.6; world.burst(P.x + (MUD.x - P.x) * 0.3, 0.15, P.z + (MUD.z - P.z) * 0.3, 0x7d5f44, 3, 1.6, 0.07); sfx('plop', { vol: 0.12, rate: 0.7 + Math.random() * 0.2 }); clayAmt = Math.min(CLAY_MAX, clayAmt + 0.32 * clamp(P.reach, 0.5, 1.3)); mudBump = 1 }
    yield
  }
  c.ctl = {}
}
function* eat(P, ap) {
  const c = P.c
  if (!(yield* P.go(() => ap.p, P.reach + 0.25, 6, 1.1)) || !ap.on) return
  c.ctl = { face: Math.atan2(ap.p.x - P.x, ap.p.z - P.z) }; P.say('happy'); c.spin = 2.6
  try { for (let i = 0; i < 3 && ap.on; i++) { sfx('bite', { vol: 0.35 }); ap.m.scale.multiplyScalar(0.7); world.burst(ap.p.x, 0.3, ap.p.z, 0xd5503f, 2, 1.2, 0.05); yield* P.wait(0.6) } } finally { c.spin = 1 }
  if (ap.on) { ap.on = false; ap.t = 0; ap.m.visible = false; hunger = Math.min(1, hunger + 0.34) }
  P.hop(2.4); P.say('happy'); yield* P.wait(1)
}
function* swimBack(P) {
  const c = P.c, home = P.home, edge = home < 0 ? RX0 + 0.2 : RX1 - 0.2, out = home < 0 ? RX0 - 0.6 : RX1 + 0.6
  P.held = true; c.ctl = {}; c.ride = true; let t = 0
  while (t < 0.9) { t += P.dt; P.el += (-0.95 - P.el) * Math.min(1, P.dt * 5); P.at(P.x, P.z + P.dt * 0.5); yield }
  const x0 = P.x, z0 = P.z
  for (let u = 0; u < 1; u += P.dt / 1.5) { t += P.dt; P.at(x0 + (edge - x0) * u, z0 + u * 0.7); P.el = -0.78 + Math.sin(t * 7) * 0.05; if (Math.random() < P.dt * 3) splash(P.x, P.z, 2); yield }
  yield* P.leap({ x: out, y: 0, z: P.z }, 0.55, 1.0); splash(P.x, P.z, 4, 0.4); sfx('plop', { vol: 0.3, rate: 0.8 })
  P.release(); c.ride = false; P.wet = false; P.vy = 0
  c.ctl = { face: 'cam' }; yield* P.wait(0.3); for (let i = 0; i < 2; i++) { P.hop(1.4); yield* P.wait(0.35) } P.say('hi')
}
function dunk(P) {   // 川に落ちた
  if (P.wet) return; P.wet = true; P.order = null
  if (P.explore) { const a = P.explore.ap; if (a) { a.by = null; if (a.carried === P) { a.carried = null; a.t = 0; a.m.visible = false } } P.explore = null }
  if (P.g) P.g.return(); P.g = null
  splash(P.x, P.z, 10, 0.9); sfx('splat', { vol: 0.55, rate: 0.85 }); P.say('yelp')
}
function steady(P) { P.wob = 0; P.safe = 3; P.c.puff = 1; P.say('happy'); P.hop(1.4); sfx('pok', { vol: 0.35, rate: 1.2 }) }
function pushOff(P, b, lat) { P.wob = 0; const s = Math.sign(lat) || 1, d = b.w / 2 + P.reach * 0.7 + 0.15; P.at(P.x + b.n.x * s * d * 0.6, P.z + b.n.z * s * d * 0.6); P.vy = 1.2; P.slip = 0.5; P.say('yelp') }

// ---- 水しぶき ----
const drops = [], dropGeo = tint(new THREE.SphereGeometry(1, 8, 6), 0xf3fbff)
function splash(x, z, n, pow = 0.6) {
  for (let i = 0; i < n && drops.length < 50; i++) { const a = Math.random() * TAU, m = clayMesh(dropGeo, 0.05 + Math.random() * 0.05); m.castShadow = false; m.position.set(x, WATER + 0.02, z); scene.add(m); drops.push({ m, v: V(Math.cos(a) * pow * Math.random() * 2, 1.5 + Math.random() * 2 * pow, Math.sin(a) * pow * Math.random() * 2), t: 0.7 }) }
}
function stepDrops(dt) { for (const d of drops) { d.t -= dt; d.v.y -= 9 * dt; d.m.position.addScaledVector(d.v, dt); if (d.m.position.y < WATER) d.t = 0 } for (const d of drops) if (d.t <= 0) scene.remove(d.m); drops.splice(0, drops.length, ...drops.filter(d => d.t > 0)) }

// ---- 毎コマ: 足もとの高さ・橋の上・川 ----
let mudBump = 0
function stepAdv(dt) {
  const load = new Map()
  for (const P of party) {
    if (P.held || P.wet) continue
    const sp = side(P.x); if (sp !== 0 && !bridgeUnder(P, 0)) P.home = sp
    const on = bridgeUnder(P, P.slip > 0 ? -0.2 : 0.12); P.slip = Math.max(0, (P.slip || 0) - dt)
    let base
    if (on && P.slip <= 0) {
      base = on.b.topAt(on.u); const over = on.u > on.b.uAtX(Math.min(RX0 + 0.1, RX1)) && on.u < 1 && inRiver(P.x)
      if (over) {
        load.set(on.b, (load.get(on.b) || 0) + 8 * (P.c.d.Rb * P.s) ** 3)
        // 真ん中へ寄せる（細い橋で体の幅が余ると、ぐらついて落ちる）
        const k = Math.min(1, dt * 5); P.at(P.x - on.b.n.x * on.lat * k, P.z - on.b.n.z * on.lat * k)
        const hw = P.c.d.Rb * P.s; P.safe = Math.max(0, (P.safe || 0) - dt)
        if (!P.wob && P.safe <= 0 && hw > on.b.w * 1.25 && Math.random() < dt * 0.9 * (hw / on.b.w - 1.1)) { P.wob = 1.3; P.wobS = Math.random() < 0.5 ? -1 : 1; P.say('yelp', 0.45) }
        if (P.wob) { P.wob -= dt; P.turn(on.b.d, Math.sin(P.wob * 14) * 0.18 + P.wobS * (1.3 - P.wob) * 0.35, true); if (P.wob <= 0) { P.wob = 0; pushOff(P, on.b, P.wobS) } }
        if (on.b.snap) pushOff(P, on.b, on.lat || (Math.random() - 0.5))
      }
    } else if (inRiver(P.x)) base = canWade(P) ? BED + 0.03 : BED
    else base = Math.max(gH(P.x, P.z), -0.3)
    // 段差は少しずつ上がる（川から岸へ・橋に乗る）
    if (base > P.el + 0.3) base = P.el + dt * 2.4
    P.base = base
    if (!canWade(P) && inRiver(P.x) && !on && P.el < WATER + 0.12) dunk(P)
  }
  for (let i = bridges.length - 1; i >= 0; i--) { const b = bridges[i]; if (b.step(dt, load.get(b) || 0)) { b.dispose(); bridges.splice(i, 1) } else if (b.snap && !b._snd) { b._snd = 1; sfx('slump', { vol: 0.5, rate: 0.8 }); splash((RX0 + RX1) / 2, b.a.z + (b.b.z - b.a.z) / 2, 8, 0.7) } else if (!b.snap) b._snd = 0 }
  // りんごは少しすると生え直す
  for (const a of apples) if (a.carried) { const P = a.carried; a.m.visible = true; a.m.scale.setScalar(FOOD_S); a.m.position.set(P.x, P.el + P.c.d.H * P.s + 0.3, P.z) } else if (!a.on) { a.t += dt; if (a.t > 25) { a.on = true; a.m.visible = true; a.m.scale.setScalar(0.01) } } else if (a.m.scale.x < FOOD_S) a.m.scale.setScalar(Math.min(FOOD_S, a.m.scale.x + dt * 0.4))
  mudBump = Math.max(0, mudBump - dt * 4); if (world.mudM) world.mudM.scale.set(1 + mudBump * 0.05, 1 - mudBump * 0.08, 1 + mudBump * 0.05)
  hunger = Math.max(0, hunger - dt / 400)
  if (order && party.every(P => !P.order)) { order = null; pin.visible = false }
}

// ---- 操作: ピン・つくる・回す ----
let mode = '', wIdx = 1
const pin = clayMesh(clayGeo('pin', [[0, 0, 0, 0, 0.95, 0, 0.06, 0.06, 0x8a6a50], [0, 1.05, 0, 0, 1.05, 0, 0.22, 0.22, 0xd9604d]], 28)); pin.visible = false; scene.add(pin)
const ghostMat = new THREE.MeshStandardMaterial({ color: 0xb98059, transparent: true, opacity: 0.55, roughness: 0.9 }), ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), ghostMat); ghost.visible = false; scene.add(ghost)
function setMode(m) { mode = mode === m ? '' : m; $('bPin').classList.toggle('on', mode === 'pin'); $('bMake').classList.toggle('on', mode === 'make'); $('bSize').hidden = mode !== 'make'; drawSize(); if (mode) hideHint() }
function drawSize() { const i = $('bSize').firstElementChild, s = [9, 15, 22][wIdx]; i.style.width = i.style.height = s + 'px'; $('bSize').classList.toggle('on', false) }
$('bPin').onclick = () => { Snd.init(); setMode('pin') }
$('bMake').onclick = () => { Snd.init(); setMode('make') }
$('bExp').onclick = () => { Snd.init(); hideHint(); setMode(''); order = null; pin.visible = false; for (const P of party) { if (P.wet || P.explore) continue; P.order = null; P.explore = { ap: null, got: false }; if (P.g) P.g.return(); P.g = null; if (P.c.state === 'sleep') P.wake() } sfx('pok', { vol: 0.3, rate: 1.0 }) }
$('bSize').onclick = () => { wIdx = (wIdx + 1) % 3; drawSize(); sfx('pok', { vol: 0.25, rate: 1.1 + wIdx * 0.1 }) }
function hideHint() { $('hint').style.opacity = 0 }
setTimeout(hideHint, 7000)

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
function groundAt(x, y) { ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); const h = ray.intersectObject(world.groundMesh, false)[0]; return h ? h.point : null }
function goTo(p) {
  const q = Math.hypot(p.x, p.z), k = q > 5.4 ? 5.4 / q : 1; const g = V(p.x * k, 0, p.z * k)
  order = g; pin.position.set(g.x, Math.max(gH(g.x, g.z), WATER), g.z); pin.visible = true; pin.scale.setScalar(0.01)
  // 並んで歩けるよう、横に少しずらす
  const dx = g.x - party[0].x, dz = g.z - party[0].z, l = Math.hypot(dx, dz) || 1
  party.forEach((P, i) => { if (P.wet) return; const o = (i - (party.length - 1) / 2) * 1.0; P.order = { x: g.x - dz / l * o, z: g.z + dx / l * o }; if (P.g) P.g.return(); P.g = null; if (P.c.state === 'sleep') P.wake() })
  sfx('pok', { vol: 0.3, rate: 0.9 }); party[0] && party[0].say('hi', 0.4)
}
let drag = null
const ptrs = new Map()
canvas.addEventListener('pointerdown', e => {
  Snd.init(); canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (ptrs.size === 2) { const a = [...ptrs.values()]; drag = { pinch: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), dist: cam.dist }; ghost.visible = false; return }
  const p = mode === 'make' ? groundAt(e.clientX, e.clientY) : null
  drag = { x: e.clientX, y: e.clientY, t: performance.now(), yaw: cam.yaw, moved: false, a: p && p.y > WATER - 0.2 ? p.clone() : null }
})
canvas.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (!drag) return
  if (drag.pinch) { const a = [...ptrs.values()]; if (a.length === 2) cam.dist = clamp(drag.dist * drag.pinch / Math.max(20, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y)), 7, 24); return }
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) drag.moved = true
  if (drag.a) { const p = groundAt(e.clientX, e.clientY); if (p) { drag.b = clampLen(drag.a, p); drawGhost(drag.a, drag.b) } return }
  if (drag.moved && !mode) cam.yaw = drag.yaw - (e.clientX - drag.x) * 0.006
})
const endPtr = e => {
  ptrs.delete(e.pointerId); if (!drag) return
  if (drag.pinch) { if (!ptrs.size) drag = null; return }
  const d = drag; drag = null; ghost.visible = false; $('mClay').querySelector('b').hidden = true
  if (d.a) { if (d.b && d.a.distanceTo(d.b) > 0.5) build(d.a, d.b); return }
  if (!d.moved && performance.now() - d.t < 500) tap(e.clientX, e.clientY)
}
canvas.addEventListener('pointerup', endPtr); canvas.addEventListener('pointercancel', endPtr)
function clampLen(a, p) { const w = W_OPTS[wIdx], max = clayAmt / (COST * w), v = V(p.x - a.x, 0, p.z - a.z), l = v.length(); if (l > max) v.multiplyScalar(max / (l || 1)); return V(a.x + v.x, 0, a.z + v.z) }
function drawGhost(a, b) {
  const w = W_OPTS[wIdx], l = Math.hypot(b.x - a.x, b.z - a.z); if (l < 0.05) { ghost.visible = false; return }
  ghost.visible = true; ghost.scale.set(l, w * 0.42 + 0.05, w); ghost.position.set((a.x + b.x) / 2, 0.12, (a.z + b.z) / 2); ghost.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x)
  const ok = gH(a.x, a.z) > -0.08 && gH(b.x, b.z) > -0.08 && side(a.x) * side(b.x) === -1; ghostMat.color.set(ok ? 0xb98059 : 0xc9a28a); ghostMat.opacity = ok ? 0.6 : 0.35
  const cost = COST * w * l, mb = $('mClay').querySelector('b'); mb.hidden = false; mb.style.left = (clayAmt - cost) / CLAY_MAX * 100 + '%'; mb.style.width = cost / CLAY_MAX * 100 + '%'
}
function build(a, b) {
  const w = W_OPTS[wIdx], l = a.distanceTo(b); clayAmt = Math.max(0, clayAmt - COST * w * l)
  const br = new Bridge(a, b, w); bridges.push(br); if (br.full) { sfx('slump', { vol: 0.55, rate: 0.9 }); sfx('pok', { vol: 0.3, rate: 0.7 }) }
  setMode('')
}
function tap(x, y) {
  if (mode === 'pin') { const p = groundAt(x, y); if (p) { goTo(p); setMode('') } return }
  // 子をつつく
  let best = null, bd = 60
  for (const P of party) { const v = V(P.x, P.el + 0.6, P.z).project(camera), sx = (v.x + 1) / 2 * innerWidth, sy = (1 - v.y) / 2 * innerHeight, d = Math.hypot(sx - x, sy - y); if (d < bd) { bd = d; best = P } }
  if (best && best.wob) return steady(best)
  // 橋をタップ: 手持ちの粘土で太くする（きしんでいる橋を助けられる）
  const p = groundAt(x, y), hit = (() => { ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); const h = ray.intersectObjects(bridges.filter(b => !b.sinking).map(b => b.m), false)[0]; if (h) return bridges.find(b => b.m === h.object); const q = ray.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), -0.15), V(0, 0, 0)); if (!q) return null; let bb = null; for (const b of bridges) if (!b.sinking && b.full && b.under(q.x, q.z, 0.45)) bb = b; return bb })()
  if (hit) { const cost = COST * 0.14 * hit.len; if (clayAmt >= cost) { clayAmt -= cost; hit.thicken(); sfx('slump', { vol: 0.4, rate: 1.1 }) } else sfx('pok', { vol: 0.2, rate: 0.6 }); return }
  if (best && !best.wet) { best.c.puff = 1; best.say('happy'); best.hop(2.2) }
}
addEventListener('gesturestart', e => e.preventDefault(), { passive: false })
addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault() }, { passive: false })

// ---- カメラ・HUD・コマ ----
const cam = { yaw: 0.18, pitch: 0.62, dist: 13, tx: 0, tz: 0 }
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; cam.dist = clamp(cam.dist, 7, 24); camera.updateProjectionMatrix() }
addEventListener('resize', resize); resize()
if (innerWidth < innerHeight) { cam.dist = 19; cam.pitch = 0.78 }
function applyCamera(dt) {
  let x = 0, z = 0; for (const P of party) { x += P.x; z += P.z } if (party.length) { x /= party.length; z /= party.length }
  x = x * 0.45 + 1.4; z *= 0.5; const k = Math.min(1, dt * 2); cam.tx += (x - cam.tx) * k; cam.tz += (z - cam.tz) * k
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch); camera.position.set(cam.tx + Math.sin(cam.yaw) * cp * cam.dist, 0.6 + sp * cam.dist, cam.tz + Math.cos(cam.yaw) * cp * cam.dist); camera.lookAt(cam.tx, 0.6, cam.tz)
  key.target.position.set(cam.tx, 0, cam.tz); key.position.set(cam.tx + 7, 13.2, cam.tz + 7.5)
}
function drawHud() {
  $('mHun').firstElementChild.style.width = hunger * 100 + '%'; $('mClay').firstElementChild.style.width = clayAmt / CLAY_MAX * 100 + '%'
  $('mHunW').classList.toggle('low', hunger < 0.25); $('bMake').disabled = clayAmt < 0.3
}
let last = performance.now()
function frame() {
  requestAnimationFrame(frame)
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now
  if (party.length) { stepAdv(dt); applyCamera(dt); world.step(dt, camera.position, { x: cam.tx, z: cam.tz }) }
  if (pin.visible) { const s = Math.min(1, pin.scale.x + dt * 4); pin.scale.setScalar(s); pin.rotation.y += dt * 1.2 }
  stepDrops(dt); drawHud(); renderer.render(scene, camera)
}
makeParty().then(() => {
  Snd.loop && document.addEventListener('pointerdown', () => Snd.loop('amb', 'snd/amb_birds.mp3', 0.14), { once: true })
  window.adv = { route, bridgeUnder, tap, steady, party, HOME, explore: () => $('bExp').click(), bridges, apples, goTo, build: (a, b, w) => { if (w != null) wIdx = w; build(a, b) }, get hunger() { return hunger }, set hunger(v) { hunger = v }, get clay() { return clayAmt }, set clay(v) { clayAmt = v }, setMode, get mode() { return mode }, camera, cam, RX0, RX1, gH, canWade, V, THREE }
  window.__advReady = true; setTimeout(() => $('load').classList.add('off'), 200)
})
requestAnimationFrame(frame)
