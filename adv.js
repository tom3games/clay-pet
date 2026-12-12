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
const MUD = { x: -2.0, z: 1.6, r: 1.0 }, HOME = { x: -2.4, z: -1.9 }
// 洞窟: 入口（岩のアーチ）は手前の岸の奥。体の小さい子だけ通れる
const CAVE = { x: -1.0, z: -3.9 }, ROOM = { x: -1.0, z: -5.2, r: 1.1 }, BOUND = 8.5
const inCave = p => p.z < CAVE.z - 0.15 && Math.abs(p.x - CAVE.x) < 1.9
// 小さい子の基準（胴の半径と背の高さ）。アーチの柱の間は約 0.7、鴨居の下は約 1.3
const FIT_R = 0.42, FIT_H = 1.25
const fits = P => P.c.d.Rb * P.s <= FIT_R && P.c.d.H * P.s <= FIT_H
// 時間: お腹が0のまま DAY2 秒で死ぬ（本物の時間。?fast=1 で 60 秒、?fast=12 なら 12 秒）
const FASTQ = +qs.get('fast') || 0, DAY2 = FASTQ ? (FASTQ > 1 ? FASTQ : 60) : 172800, HUN_SEC = 400
const SAVE_ON = !qs.get('sample') || !!qs.get('save'), SKEY = 'clay-adv-v2'
const MAXP = 2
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
    this.put(PROP.bush(), -3.4, -4.6, 0.8, { raw: 1 }); this.put(PROP.rock(), -0.2, 2.7, 0.6, { raw: 1 }); this.put(PROP.rock(), 3.4, 2.6, 0.75, { raw: 1, ry: 2 }); this.put(PROP.bush(), 5.9, -0.2, 0.6, { raw: 1 })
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


// ---- 洞窟: 粘土の岩のアーチ。中は暗く、光るきのこと奥の珍しい粘土の玉 ----
const ROCK = [0x8f867c, 0x9d948a, 0xa39a8f]
const glowMat = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false })
const halos = [], caveSq = []
let darkDisc = null
const gem = { on: true, t: 0, p: V(ROOM.x + 0.1, 0, ROOM.z - 0.35), m: null, halo: null }
function buildCave() {
  const G = world.group, F = world.floor
  const arch = clayGeo('cavearch', [[-0.72, 0, 0, -0.72, 1.5, 0, 0.4, 0.34, ROCK[0]], [0.72, 0, 0, 0.72, 1.5, 0, 0.4, 0.34, ROCK[1]], [-0.78, 1.66, 0, 0.78, 1.66, 0, 0.34, 0.34, ROCK[2]], [-0.2, 1.95, -0.1, -0.2, 1.95, -0.1, 0.42, 0.42, ROCK[0]], [0.35, 1.9, -0.05, 0.35, 1.9, -0.05, 0.36, 0.36, ROCK[1]]], 56)
  const am = clayMesh(arch, 1); am.position.set(CAVE.x, F, CAVE.z); G.add(am); caveSq.push({ m: am, base: 1, to: 0.28, k: 1 })
  for (const sx of [-0.72, 0.72]) world.solids.push({ x: CAVE.x + sx, z: CAVE.z, r: 0.42 })
  // 奥の壁（正面は開ける）
  const rock = clayGeo('caverock', [[0, 0.5, 0, 0, 0.5, 0, 0.7, 0.7, ROCK[0]], [0.5, 0.4, 0.2, 0.5, 0.4, 0.2, 0.46, 0.46, ROCK[1]], [-0.45, 0.35, -0.1, -0.45, 0.35, -0.1, 0.4, 0.4, ROCK[2]]], 40)
  for (let i = 0; i < 12; i++) {
    const a = (50 + i * (260 / 11)) / 180 * Math.PI, rr = 1.55, x = ROOM.x + Math.sin(a) * rr, z = ROOM.z + Math.cos(a) * rr
    const m = clayMesh(rock, 0.72 + (i % 3) * 0.12); m.position.set(x, F, z); m.rotation.y = i * 1.9; G.add(m); world.solids.push({ x, z, r: 0.42 }); if (z > ROOM.z + 0.2) caveSq.push({ m, base: 0.72 + (i % 3) * 0.12, to: 0.4, k: 1 })
  }
  for (const [x, z, k] of [[-1.5, -4.6, 1.0], [0.8, -6.9, 1.3], [1.9, -5.0, 1.0], [-1.4, -6.4, 1.2]]) { const m = clayMesh(rock, k); m.position.set(CAVE.x + x, F, z); m.rotation.y = x * 5; G.add(m) }
  // 暗い床
  const fl = new THREE.Mesh(new THREE.CircleGeometry(1.4, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2c2434, roughness: 1 })); fl.position.set(ROOM.x, F + 0.02, ROOM.z); fl.receiveShadow = true; G.add(fl)
  // 暗がり: 洞窟の上にかぶせる半透明の円（カメラから見て床の真上に見えるよう毎コマ位置を合わせる）
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const cx = cv.getContext('2d'), gr = cx.createRadialGradient(64, 64, 8, 64, 64, 64); gr.addColorStop(0, 'rgba(14,10,24,0.7)'); gr.addColorStop(0.6, 'rgba(14,10,24,0.58)'); gr.addColorStop(1, 'rgba(14,10,24,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 128, 128)
  darkDisc = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false })); darkDisc.renderOrder = 1; darkDisc.userData.h = 1.65; scene.add(darkDisc)
  // 光るきのこ
  const cols = [0x6ff0d8, 0xff8fd0, 0xa59cff, 0x9cf27a], cap = new THREE.SphereGeometry(1, 14, 8, 0, TAU, 0, Math.PI / 2), stem = new THREE.CylinderGeometry(0.2, 0.28, 1, 8), halo = new THREE.SphereGeometry(1, 12, 8)
  const spots = [[-0.85, -0.1, 0.9], [0.8, 0.2, 0.8], [-0.45, 0.8, 0.6], [0.5, 0.85, 0.9], [-0.15, -0.55, 0.7], [0.85, -0.5, 0.6], [-0.8, 0.55, 0.7], [0.1, 0.3, 0.5]]
  spots.forEach(([dx, dz, k], i) => {
    const c = cols[i % cols.length], x = ROOM.x + dx, z = ROOM.z + dz, g = new THREE.Group(); g.position.set(x, F, z)
    const st = new THREE.Mesh(stem, glowMat(0xe9e2f3)), cp = new THREE.Mesh(cap, glowMat(c)), h = new THREE.Mesh(halo, glowMat(c))
    st.scale.set(0.12 * k, 0.2 * k, 0.12 * k); st.position.y = 0.1 * k; cp.scale.set(0.26 * k, 0.2 * k, 0.26 * k); cp.position.y = 0.2 * k; h.scale.setScalar(0.5 * k); h.position.y = 0.16 * k; h.material.opacity = 0.18
    for (const m of [st, cp, h]) m.renderOrder = 2; st.material.opacity = cp.material.opacity = 1; g.add(st, cp, h); G.add(g); halos.push({ h, k, ph: i * 1.3 })
  })
  // 奥の珍しい物: 新しい色の粘土の玉
  gem.m = clayMesh(clayGeo('gem', [[0, 0.4, 0, 0, 0.4, 0, 0.34, 0.34, 0x6fd6f0], [0.12, 0.62, 0.1, 0.12, 0.62, 0.1, 0.13, 0.13, 0xe9fbff]], 36), 0.9); gem.m.position.set(gem.p.x, F + 0.1, gem.p.z); G.add(gem.m)
  gem.halo = new THREE.Mesh(halo, glowMat(0x7be3ff)); gem.halo.material.opacity = 0.22; gem.halo.renderOrder = 2; gem.halo.scale.setScalar(0.55); gem.halo.position.set(gem.p.x, F + 0.38, gem.p.z); G.add(gem.halo)
}
buildCave()
function stepCave(dt) {
  const t = performance.now() / 1000
  for (const o of halos) { o.h.material.opacity = 0.14 + 0.1 * Math.sin(t * 2 + o.ph); o.h.scale.setScalar((0.5 + 0.06 * Math.sin(t * 2 + o.ph)) * o.k) }
  if (!gem.on) { gem.halo.visible = false; gem.t += dt; if (gem.t > 150) { gem.on = true; gem.m.visible = true; gem.halo.visible = true } } else { gem.m.rotation.y += dt * 0.8; gem.m.position.y = world.floor + 0.1 + Math.sin(t * 2) * 0.04; gem.halo.material.opacity = 0.18 + 0.08 * Math.sin(t * 3) }
  // 洞窟に誰かいる間は、手前の岩とアーチがぺたんと低くなって中が見える（木と同じ）
  const anyIn = roster.some(P => inCave(P) && !P.dying)
  for (const o of caveSq) { o.k += ((anyIn ? o.to : 1) - o.k) * Math.min(1, dt * 5); o.m.scale.y = o.base * o.k }
  if (darkDisc) { // 床の (ROOM) が画面の同じ場所に見える高さ h の位置へ
    const h = darkDisc.userData.h, dx = camera.position.x - cam.tx, dz = camera.position.z - cam.tz, hl = Math.hypot(dx, dz) || 1, el = Math.atan2(camera.position.y - 0.6, hl), k = h / Math.tan(el) / hl
    darkDisc.position.set(ROOM.x + dx * k, world.floor + h, ROOM.z + dz * k)
  }
}
// 泥の山: 最初の画面で見つけやすいよう、金色の粒が舞い、足もとの輪がふくらむ
const mudFx = new THREE.Group(); scene.add(mudFx)
const sparkG = new THREE.SphereGeometry(1, 8, 6), sparks = Array.from({ length: 16 }, (_, i) => { const m = new THREE.Mesh(sparkG, new THREE.MeshBasicMaterial({ color: i % 3 ? 0xffd66b : 0xfff3c4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.renderOrder = 3; mudFx.add(m); return { m, ph: i / 16, a: i * 2.4 } })
const mudRing = new THREE.Mesh(new THREE.RingGeometry(MUD.r * 0.82, MUD.r * 1.0, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.4 })); mudRing.position.set(MUD.x, 0.07, MUD.z); mudRing.renderOrder = 3; scene.add(mudRing)
function stepMudFx(dt) {
  const t = performance.now() / 1000, strong = digs < 2 ? 1 : 0.35
  mudRing.scale.setScalar(1 + 0.07 * Math.sin(t * 3)); mudRing.material.opacity = (0.25 + 0.2 * Math.sin(t * 3)) * strong
  for (const o of sparks) { const u = (t * 0.45 + o.ph) % 1, a = o.a + t * 0.6, r = MUD.r * 0.7 * (0.3 + 0.7 * ((o.ph * 7) % 1)); o.m.position.set(MUD.x + Math.cos(a) * r, 0.35 + u * 1.5, MUD.z + Math.sin(a) * r); o.m.scale.setScalar(0.05 * Math.sin(u * Math.PI) * (0.5 + strong)); o.m.material.opacity = 0.9 * strong + 0.1 }
}

// ---- 粘土の橋 ----
const W_OPTS = [0.32, 0.6, 0.92], COST = 1.5, CLAY_MAX = 8
const SAG_C = 0.012, SAG_BREAK = 0.42
const bridges = [], crackGeo = new THREE.BoxGeometry(1, 0.05, 0.13), crackMat = new THREE.MeshBasicMaterial({ color: 0x24170f })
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
    this.initCracks()
    this.endY = [gH(a.x, a.z), gH(b.x, b.z)]
    if (!this.full) { this.sinking = 0.001; sfx('splat', { vol: 0.5, rate: 0.7 }) }
  }
  // ひび: 橋の上に暗い細い線を置いておき、きしむ強さに応じて数を出す
  initCracks() {
    this.cr = new THREE.Group(); this.cr.position.set(this.a.x, 0, this.a.z); this.cr.rotation.y = this.m.rotation.y; scene.add(this.cr)
    const u0 = Math.min(this.uAtX(RX0), this.uAtX(RX1)), u1 = Math.max(this.uAtX(RX0), this.uAtX(RX1)), N = 9, rr = brN * 31 + 5
    this.cracks = []
    for (let i = 0; i < N + 3; i++) {
      const wob = i >= N, j = vnoise(rr + i * 1.7, 0.4, 0.9), k = vnoise(rr + i * 2.3, 1.4, 0.2)
      const c = { u: wob ? 0.5 : u0 + (u1 - u0) * (i + 0.15 + j * 0.7) / N, lat: (k - 0.5) * 1.5, ang: (j - 0.5) * 2.4, wob, segs: [] }
      for (let q = 0; q < 3; q++) { const m = new THREE.Mesh(crackGeo, crackMat); m.visible = false; m.castShadow = false; this.cr.add(m); c.segs.push(m) }
      this.cracks.push(c)
    }
    this.crackN = N; this.wobU = 0; this.wobT = 0; this.crackLv = 0; this.crackShown = 0
  }
  drawCracks(dt) {
    this.wobT = Math.max(0, this.wobT - dt)
    const lv = this.sinking ? 0 : this.snap ? 1 : this.strain > 0 ? 0.3 + 0.7 * Math.min(1, this.strain / 1.4) : 0, show = Math.ceil(lv * this.crackN - 1e-6); this.crackLv = lv
    let n = 0
    for (let i = 0; i < this.cracks.length; i++) {
      const c = this.cracks[i], on = c.wob ? this.wobT > 0 && !this.sinking : i < show; if (on && !c.wob) n++
      if (c.wob && on) c.u = this.wobU + (i - this.crackN - 1) * 0.07
      let x = c.u * this.len, z = c.lat * this.w * 0.42, ang = c.ang
      for (let q = 0; q < 3; q++) {
        const m = c.segs[q]; m.visible = on; if (!on) continue
        const L = 0.45 + 0.15 * q, hw = this.w * 0.45; ang += (q % 2 ? 1 : -1) * 0.8 * (0.6 + q * 0.2)
        const dx = Math.cos(ang) * L, dz = Math.sin(ang) * L * 0.8; x += dx * 0.5; z = clamp(z + dz * 0.5, -hw, hw)
        m.position.set(x, this.topAt(clamp(x / this.len, 0, 1)) + 0.03, z); m.rotation.y = -Math.atan2(dz, dx); m.scale.set(L, 1, 1); x += dx * 0.5; z += dz * 0.5
      }
    }
    this.crackShown = n + (this.wobT > 0 ? 3 : 0)
  }
  uAtX(x) { return clamp((x - this.a.x) / ((this.b.x - this.a.x) || 1e-6), 0, 1) }
  endOn(s) { return side(this.a.x) === s ? this.a : this.b }
  // 点が橋の上か。u は 0〜1、lat は中心からの横のずれ
  under(x, z, pad = 0.12) { const rx = x - this.a.x, rz = z - this.a.z, u = (rx * this.d.x + rz * this.d.z) / this.len, lat = rx * this.n.x + rz * this.n.z; return u > -0.03 && u < 1.03 && Math.abs(lat) < this.w / 2 + pad ? { b: this, u, lat } : null }
  sagAt(u) { const u0 = Math.min(this.uAtX(RX0), this.uAtX(RX1)), u1 = Math.max(this.uAtX(RX0), this.uAtX(RX1)); if (u <= u0 || u >= u1) return 0; return this.sag * Math.sin(Math.PI * (u - u0) / (u1 - u0)) }
  topAt(u) { const e = this.endY[0] + (this.endY[1] - this.endY[0]) * clamp(u, 0, 1); return Math.max(e, 0) + this.th - 0.08 - this.sagAt(u) }
  step(dt, load) {
    if (this.sinking) { this.cr.visible = false; this.sinking += dt; this.m.position.y = -this.sinking * this.sinking * 1.6; this.m.rotation.z = Math.sin(this.sinking * 3) * 0.06; return this.sinking > 1.6 }
    const h = this.span / 2, want = this.want = SAG_C * load * h * h / (this.w ** 3)
    this.sag += (Math.min(want, 0.9) - this.sag) * Math.min(1, dt * 6)
    if (!this.snap && want > SAG_BREAK) { this.strain = (this.strain || 0) + dt; if (Math.random() < dt * 4) sfx('crack', { vol: 0.25, rate: 0.7 + Math.random() * 0.3 }); this.m.position.y = Math.sin(this.strain * 40) * 0.015; if (this.strain > 1.4) { this.snap = true; this.strain = 0 } } else { this.strain = 0; this.m.position.y = 0 }
    if (this.snap) { this.sag = Math.max(0, this.sag - dt * 1.2); if (this.sag < 0.05) this.snap = false }
    const P = this.g.attributes.position
    for (let i = 0; i < P.count; i++) { const u = this.x0[i] / this.len; P.setY(i, this.y0[i] - this.sagAt(u)) }
    P.needsUpdate = true; this.drawCracks(dt); return false
  }
  thicken() { const k = (this.w + 0.14) / this.w; this.w += 0.14; this.th = this.w * 0.42 + 0.05; this.m.scale.z *= k; this.m.scale.y = this.th / this.th0; this.strain = 0; this.wobT = 0 }
  dispose() { scene.remove(this.m); scene.remove(this.cr); this.g.dispose() }
}

// ---- 生き物 ----
const party = [], roster = [], tombs = []   // party=連れて歩く子（最大2）、roster=生きている全員、tombs=粘土の塊に戻った子
let clayAmt = 0, sel = null, digs = 0
const focus = () => sel && roster.includes(sel) ? sel : party[0] || roster[0]
const slotOf = P => { const k = roster.filter(Q => !party.includes(Q)).indexOf(P), a = 3.6 + Math.max(0, k) * 1.25; return { x: HOME.x + Math.cos(a) * 1.15, z: HOME.z + Math.sin(a) * 1.15 } }
const onBridge = P => bridgeUnder(P, 0.15)
const canWade = P => (P.c.d.lenMean || 0) * P.s > (WATER - BED) + 0.12
function bridgeUnder(P, pad) { let best = null; for (const b of bridges) { if (b.sinking) continue; const h = b.under(P.x, P.z, pad); if (h && (!best || Math.abs(h.lat) < Math.abs(best.lat))) best = h } return best }
function stepKindOf(seed) { return ['step', 'pok', 'plop'][(Math.imul(seed >>> 0, 2654435761) >>> 0) % 3] }
function footstep(P, k) {
  const now = performance.now() / 1000; if (now - (P._st || 0) < 0.3 || now - footstep.all < 0.08 || P.held) return
  P._st = now; footstep.all = now; const v = 0.09 * (0.6 + 0.4 * k), kind = P.stepKind
  if (kind === 'step') sfx('step', { vol: v, rate: 1.5, jitter: 0.08 }); else if (kind === 'pok') sfx('pok', { vol: v * 0.55, rate: 1.2, jitter: 0.08 }); else sfx('plop', { vol: v * 0.7, rate: 0.85, jitter: 0.1 })
}
footstep.all = 0
function spawn(q, dna, seed, id, hex, love) {
  let P = null
  const c = new Creature(q, makeClayMaterial(), { onEvent: (t, k) => { if (!P) return; if (t === 'fall') P.say('yelp'); else if (t === 'step') footstep(P, k) } })
  scene.add(c.group)
  const sp = q.eyes.map(e => ({ p: e.p.clone().addScaledVector(e.n, e.r * 0.25), n: e.n.clone(), r: e.r, m: e.m }))
  c.attachEyes(sp.map(e => e.m ? makeMouth(e.r, e.m) : makeEye(e.r)), sp)
  P = new Pet(c, dna, seed, world, cry); P.heart = () => {}; P.stepKind = stepKindOf(seed); P.home = -1
  P.id = id; P.hex = hex; P.love = love || 0; P.hun = 0.6; P.zero = 0; P.warned = false; P.alert = 0; P.fxT = -1; P.vmax0 = c.vmax; P.mat = c.mesh.material; c.bound = BOUND
  const rel = P.release; P.release = function () { rel.call(this); this.c.bound = BOUND }
  P.choose = () => brain(P)
  return P
}
// 図鑑に子がいなければ見本の2匹（4本足と首長）
const F = 0.03, leg = (x, z, top = 0.8, r = 0.17) => ({ limb: [x, top, z, x * 1.4, F + 0.1, z * 1.3, r, r * 0.85] })
const eyes = (y, z, r = 0.1, dx = 0.22) => [{ eye: [-dx, y, z, 0, 0, 1, r] }, { eye: [dx, y, z, 0, 0, 1, r] }]
const SAMPLES = [
  { col: [222, 154, 118], spec: [{ ball: [0, 1.05, 0, 0.7] }, leg(-0.4, 0.35), leg(0.4, 0.35), leg(-0.4, -0.35), leg(0.4, -0.35), ...eyes(1.25, 0.66)] },
  { col: [168, 195, 160], spec: [{ ball: [0, 1.0, 0, 0.6] }, leg(-0.35, 0.3), leg(0.35, 0.3), leg(-0.35, -0.3), leg(0.35, -0.3), { limb: [0, 1.3, 0.25, 0, 2.3, 0.55, 0.2, 0.17] }, { ball: [0, 2.4, 0.65, 0.33] }, ...eyes(2.5, 0.95, 0.08, 0.16)] },
  { col: [150, 188, 232], spec: [{ ball: [0, 0.62, 0, 0.42] }, leg(-0.22, 0.2, 0.5, 0.1), leg(0.22, 0.2, 0.5, 0.1), leg(-0.22, -0.2, 0.5, 0.1), leg(0.22, -0.2, 0.5, 0.1), ...eyes(0.74, 0.4, 0.07, 0.15)] },
  { col: [236, 200, 110], spec: [{ ball: [0, 1.2, 0, 0.9] }, leg(-0.5, 0.45, 1.0, 0.26), leg(0.5, 0.45, 1.0, 0.26), leg(-0.5, -0.45, 1.0, 0.26), leg(0.5, -0.45, 1.0, 0.26), ...eyes(1.45, 0.86, 0.12, 0.3)] },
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
const hexOf = c => (c[0] << 16) | (c[1] << 8) | c[2]
function avgColor(q) { try { const a = q.geometry ? q.geometry.attributes.color : null; if (a) { let r = 0, g = 0, b = 0; const n = a.count; for (let i = 0; i < n; i += 3) { r += a.getX(i); g += a.getY(i); b += a.getZ(i) } const k = 255 / Math.ceil(n / 3); return [r * k, g * k, b * k] } } catch (e) {} return [222, 154, 118] }
async function makeParty() {
  await Store.ready
  const mine = qs.get('sample') ? [] : Store.list().sort((a, b) => (b.love || 0) - (a.love || 0)).slice(0, 4)
  for (const m of mine) { const b = await Store.body(m.id); if (!b) continue; const out = rigClay(Store.unpack(b, new Clay(b.n), THREE), {}); if (out.creatures[0]) { const q = out.creatures[0], col = avgColor(q.built || q); roster.push(spawn(q, m.voices[0], m.seed >>> 0, 'p' + m.id, hexOf(col.map(v => Math.round(Math.min(255, v)))), m.love)) } }
  // 図鑑の子が3匹に満たなければ見本で埋める（?sample=1 なら4匹）
  const want = qs.get('sample') ? 4 : 3
  for (let i = 0; roster.length < want && i < SAMPLES.length; i++) { const s = SAMPLES[i], out = rigClay(sampleClay(s), {}), seed = 4242 + i * 7919; if (out.creatures[0]) roster.push(spawn(out.creatures[0], makeVoice(seed, 1, roster.map(p => p.dna)), seed, 's' + i, hexOf(s.col), 0)) }
  roster.forEach((P, i) => { if (i < MAXP) party.push(P) })
  party.forEach((P, i) => P.at(-2.2 - i * 0.4, -0.4 + i * 1.2)); roster.forEach(P => { if (!party.includes(P)) { const s = slotOf(P); P.at(s.x, s.z) } })
  world.pets = roster
  restore()
}

// ---- 保存: 最後に開いた時刻・お腹・どの子を連れているか。開き直した時は経過した本物の時間を反映する ----
function save() {
  if (!SAVE_ON) return
  try { localStorage.setItem(SKEY, JSON.stringify({ t: Date.now(), clay: clayAmt, gem: gem.on ? 1 : 0, party: party.map(P => P.id), pets: roster.map(P => ({ id: P.id, hun: P.hun, zero: P.zero, warned: P.warned, love: P.love })), tombs: tombs.map(T => ({ id: T.id, hex: T.hex, x: T.x, z: T.z })) })) } catch (e) {}
}
function restore() {
  let d = null; if (SAVE_ON) { try { d = JSON.parse(localStorage.getItem(SKEY) || 'null') } catch (e) {} }
  if (!d || !d.pets) return
  const now = Date.now(), el = Math.max(0, (now - d.t) / 1000); clayAmt = d.clay || 0; if (d.gem === 0) { gem.on = false; gem.t = 0; gem.m.visible = false }
  for (const T of d.tombs || []) { if (roster.some(P => P.id === T.id)) continue; addLump(T.id, T.hex, T.x, T.z) }
  if (d.party && d.party.length) { const ids = d.party.filter(id => roster.some(P => P.id === id)).slice(0, MAXP); if (ids.length) { party.length = 0; for (const id of ids) party.push(roster.find(P => P.id === id)); roster.forEach(P => { if (!party.includes(P)) { const s = slotOf(P); P.at(s.x, s.z) } }); party.forEach((P, i) => P.at(-2.2 - i * 0.4, -0.4 + i * 1.2)) } }
  for (const P of roster.slice()) {
    const o = d.pets.find(q => q.id === P.id); if (!o) continue
    P.love = o.love || P.love; P.warned = !!o.warned
    let hun = o.hun - el / HUN_SEC, zero = o.zero
    if (hun <= 0) { hun = 0; if (!zero) zero = d.t + o.hun * HUN_SEC * 1000 } else zero = 0
    P.hun = hun; P.zero = zero
    if (zero && (now - zero) / 1000 >= DAY2) die(P, true)
  }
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
  if (!on && roster.some(Q => Q !== P && !Q.wet && Q.c.ctl && Q.c.ctl.goal && Q.c.ctl.goal.cross && side(Q.c.ctl.goal.x) === sp && bridgeUnder(Q, 0.1))) return { x: ent.x, z: ent.z, wait: true }
  return { x: e1.x + dx / l * 0.6, z: e1.z + dz / l * 0.6, cross: true }
}
// ピンの行き先を、この子が行ける所に直す（洞窟の中は小さい子だけ）
function goalFor(P, g) { return inCave(g) && !fits(P) ? { x: CAVE.x + clamp(g.x - CAVE.x, -0.5, 0.5), z: CAVE.z + 1.05, blocked: true } : g }
function* brain(P) {
  const c = P.c
  for (;;) {
    if (P.dying) { c.ctl = {}; yield; continue }
    if (P.wet) { yield* swimBack(P); continue }
    if (P.alert > 0) { yield* alertSit(P); continue }
    if (P.explore) { yield* explore(P); continue }
    if (!party.includes(P)) { yield* restIdle(P); continue }
    if (P.order) {
      const tg = goalFor(P, P.order), wp = route(P, tg), d = Math.hypot(wp.x - P.x, wp.z - P.z)
      if (wp.final && d < 0.45) { P.order = null; c.ctl = {}; if (tg.blocked) yield* blockedAtCave(P); else yield; continue }
      if (wp.stuck && d < 0.45) { P.order = null; yield* puzzled(P); continue }
      c.ctl = wp.wait ? { face: Math.atan2(wp.x - P.x, wp.z - P.z) } : { goal: wp, near: 0.2, mul: wp.cross ? 0.9 : 1.25 }; yield; continue
    }
    if (Math.hypot(P.x - MUD.x, P.z - MUD.z) < MUD.r + 0.3 && clayAmt < CLAY_MAX - 0.01) { yield* dig(P); continue }
    if (gem.on && inCave(P) && fits(P)) { yield* takeGem(P); continue }
    const ap = apples.find(a => a.on && !a.by && Math.hypot(a.p.x - P.x, a.p.z - P.z) < 2.2)
    if (ap && P.hun < 0.97) { yield* eat(P, ap); continue }
    c.ctl = {}; yield* P.wait(0.25)
  }
}
// 控えの子は巣のそばで座って休む
function* restIdle(P) {
  const c = P.c, s = slotOf(P), wp = route(P, s), d = Math.hypot(s.x - P.x, s.z - P.z)
  if (d > 0.4 && !wp.stuck && !wp.wait) { c.ctl = { goal: wp.final ? s : wp, near: 0.25, mul: wp.cross ? 0.9 : 1.1 }; yield; return }
  c.ctl = { face: 'cam', sit: 0.18 }; yield* P.wait(0.3)
}
// お腹が0のまま前日: 座り込んでこちらを見る・弱い鳴き声（文字は出さない）
function* alertSit(P) {
  const c = P.c; let t = 0, k = 0; P.say('sleepy', 0.3)
  while (P.alert > 0 && !P.dying) { P.alert -= P.dt; t += P.dt; c.ctl = { face: 'cam', sit: 0.1 }; if (t > 1.8 && k < 2) { k++; t = 0; P.say('sleepy', 0.25) } yield }
  c.ctl = {}
}
function* blockedAtCave(P) {
  const c = P.c; c.ctl = { face: Math.atan2(CAVE.x - P.x, CAVE.z - P.z) }; yield* P.wait(0.35); P.say('yelp', 0.5); P.hop(1.4); sfx('pok', { vol: 0.22, rate: 0.7 }); yield* P.wait(0.5)
  c.ctl = { goal: { x: CAVE.x, z: CAVE.z + 0.62 }, near: 0.1, mul: 0.5 }; yield* P.wait(0.45); c.ctl = { face: 'cam' }; P.hop(1.6); yield* P.wait(0.8); P.hop(1.2); yield* P.wait(0.9)
}
function* takeGem(P) {
  const c = P.c
  if (!(yield* P.go(() => gem.p, P.reach + 0.15, 7, 1.1)) || !gem.on) return
  c.ctl = { face: Math.atan2(gem.p.x - P.x, gem.p.z - P.z) }; yield* P.wait(0.35)
  if (!gem.on) return
  gem.on = false; gem.t = 0; gem.m.visible = false; clayAmt = Math.min(CLAY_MAX, clayAmt + 3.5); mudBump = 1
  for (const k of [0x6fd6f0, 0xe9fbff, 0xb9a2ff]) world.burst(gem.p.x, 0.5, gem.p.z, k, 5, 2.2, 0.08)
  sfx('ding', { vol: 0.35, rate: 1.1 }); sfx('pok', { vol: 0.3, rate: 1.3 }); P.say('happy'); P.hop(2.8); c.puff = 1; yield* P.wait(0.9)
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
    if (ex.got && d < 0.9) { const a = ex.ap; a.carried = null; a.by = null; a.t = 0; a.m.visible = false; P.hun = Math.min(1, P.hun + 0.34); P.zero = 0; P.explore = null; c.ctl = { face: 'cam' }; sfx('bite', { vol: 0.35 }); sfx('ding', { vol: 0.25, rate: 1.2 }); P.say('happy'); P.hop(2.6); yield* P.wait(1); return }
    if (wp.stuck && Math.hypot(wp.x - P.x, wp.z - P.z) < 0.45) { if (ex.ap && !ex.got) ex.ap.by = null; P.explore = null; yield* puzzled(P); return }
    c.ctl = wp.wait ? { face: Math.atan2(wp.x - P.x, wp.z - P.z) } : { goal: wp.final ? goal : wp, near: 0.2, mul: wp.cross ? 0.9 : 1.3 }; yield
  }
}
function* puzzled(P) { const c = P.c; c.ctl = { face: 'cam' }; yield* P.wait(0.4); P.say('hi'); P.hop(1.8); yield* P.wait(0.9); P.hop(1.5); yield* P.wait(1.2) }
function* dig(P) {
  const c = P.c; let t = 0
  while (!P.order && !P.wet && !P.alert && !P.explore && clayAmt < CLAY_MAX - 0.01 && Math.hypot(P.x - MUD.x, P.z - MUD.z) < MUD.r + 0.4) {
    c.ctl = { face: Math.atan2(MUD.x - P.x, MUD.z - P.z) }; t += P.dt
    if (t > 0.5) { t = 0; P.hop(1.3); c.puff = 0.6; world.burst(P.x + (MUD.x - P.x) * 0.3, 0.15, P.z + (MUD.z - P.z) * 0.3, 0x7d5f44, 3, 1.6, 0.07); sfx('plop', { vol: 0.12, rate: 0.7 + Math.random() * 0.2 }); clayAmt = Math.min(CLAY_MAX, clayAmt + 0.32 * clamp(P.reach, 0.5, 1.3)); mudBump = 1; digs++ }
    yield
  }
  c.ctl = {}
}
function* eat(P, ap) {
  const c = P.c
  if (!(yield* P.go(() => ap.p, P.reach + 0.25, 6, 1.1)) || !ap.on) return
  c.ctl = { face: Math.atan2(ap.p.x - P.x, ap.p.z - P.z) }; P.say('happy'); c.spin = 2.6
  try { for (let i = 0; i < 3 && ap.on; i++) { sfx('bite', { vol: 0.35 }); ap.m.scale.multiplyScalar(0.7); world.burst(ap.p.x, 0.3, ap.p.z, 0xd5503f, 2, 1.2, 0.05); yield* P.wait(0.6) } } finally { c.spin = 1 }
  if (ap.on) { ap.on = false; ap.t = 0; ap.m.visible = false; P.hun = Math.min(1, P.hun + 0.34); P.zero = 0 }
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

// ---- 生き物の命: お腹・弱り・前日の知らせ・死 ----
function stepLife(P, dt) {
  if (P.dying) return
  P.hun = Math.max(0, P.hun - dt / HUN_SEC)
  if (P.hun <= 0) { if (!P.zero) P.zero = Date.now() } else P.zero = 0
  if (P.hun < 0.25) P.love = Math.max(0, P.love - dt * 0.002)
  const zs = P.zero ? (Date.now() - P.zero) / 1000 : 0, wk = P.zero ? clamp(zs / DAY2, 0, 1) : 0
  P.wk = wk; P.c.vmax = P.vmax0 * (1 - 0.55 * wk)
  const m = P.mat; if (m) { const k = 1 - 0.3 * wk; m.color.setRGB(k, k, k * 0.98); m.emissive.setRGB(0.2 * wk, 0.2 * wk, 0.21 * wk) }
  if (P.zero && !P.warned && zs >= DAY2 / 2) { P.warned = true; P.alert = 5; if (P.g) P.g.return(); P.g = null; P.order = null; P.explore && cancelExplore(P); P.c.ctl = {} }
  if (P.zero && zs >= DAY2) die(P)
}
function cancelExplore(P) { const a = P.explore && P.explore.ap; if (a) { a.by = null; if (a.carried === P) { a.carried = null; a.t = 0; a.m.visible = false } } P.explore = null }
const lumps = []
function addLump(id, hex, x, z, anim) {
  const m = clayMesh(clayGeo('lump' + hex, [[0, 0.3, 0, 0, 0.3, 0, 0.36, 0.36, hex], [0.22, 0.2, 0.12, 0.22, 0.2, 0.12, 0.22, 0.22, hex]], 36), anim ? 0.01 : 1); m.position.set(x, 0, z); m.rotation.y = x * 7; m.scale.setScalar(anim ? 0.01 : 0.85); scene.add(m)
  tombs.push({ id, hex, x, z, m }); lumps.push({ m, k: anim ? 0 : 1 })
}
function die(P, instant) {
  if (P.dead) return; P.dead = true; P.dying = instant ? 99 : 0.001
  P.order = null; cancelExplore(P); if (P.g) P.g.return(); P.g = null; P.c.ctl = {}; P.wob = 0
  if (!instant) { sfx('slump', { vol: 0.5, rate: 0.7 }); P.c.puff = 1 }
  if (instant) { P._instant = true; finishDeath(P) }
}
function finishDeath(P) {
  if (P.gone) return; P.gone = true
  const x = P.x, z = P.z; P.c.group.visible = false
  const i = roster.indexOf(P); if (i >= 0) roster.splice(i, 1); const j = party.indexOf(P); if (j >= 0) party.splice(j, 1); if (sel === P) sel = null
  addLump(P.id, P.hex, x, z, !P._instant); for (const k of [P.hex, 0xd8c3a8]) world.burst(x, 0.3, z, k, 4, 1.4, 0.07)
  // 連れている子がいなくなったら、控えから1匹出てくる
  while (party.length < MAXP) { const B = roster.find(Q => !party.includes(Q) && !Q.dying && !Q.wet && !Q.explore); if (!B) break; party.push(B); B.at(x + 0.6, z); B.alert = 0; B.c.ctl = {}; if (B.g) B.g.return(); B.g = null; poofIn(B) }
}
// 入れ替えの演出: ぽんと小さくなって消え、別の場所で膨らんで出てくる
function poof(P, fn) { P.fx = { t: 0, fn, done: false }; P.fxT = 0; world.burst(P.x, 0.5, P.z, P.hex, 5, 2, 0.08); sfx('pok', { vol: 0.3, rate: 1.3 }) }
function poofIn(P) { P.fx = { t: 0.22, fn: null, done: true }; P.fxT = 0.22 }
function stepFx(P, dt) {
  const f = P.fx; if (!f) return 1
  f.t += dt
  if (f.t < 0.22) { const u = f.t / 0.22; return Math.max(0.02, 1 - u * u) }
  if (!f.done) { f.done = true; f.fn && f.fn(); world.burst(P.x, 0.5, P.z, P.hex, 5, 2, 0.08); sfx('pok', { vol: 0.3, rate: 1.0 }) }
  if (f.t < 0.5) { const u = (f.t - 0.22) / 0.28; return Math.max(0.02, 1 - Math.pow(1 - u, 3) * 1 + Math.sin(u * Math.PI) * 0.12) }
  P.fx = null; return 1
}
// 毎コマ、描画の直前に大きさを上書きする（入れ替えのぽん・死んでつぶれる）
const _pA = V(0, 0, 0), _S = V(1, 1, 1)
function squash(P, mx, my, mz) {   // 足もとを固定したまま大きさを掛ける
  const g = P.c.group, F = world.floor; g.scale.multiply(_S.set(mx, my, mz))
  _pA.set(P.x, F, P.z).multiply(g.scale).applyQuaternion(g.quaternion); g.position.set(P.x - _pA.x, F + P.el - _pA.y, P.z - _pA.z)
}
function postPose(dt) {
  for (const P of roster.slice()) {
    let k = 1; if (P.fx) k = stepFx(P, dt)
    if (P.dying && !P.gone) { P.dying += dt; const u = clamp(P.dying / 1.8, 0, 1), e = u * u * (3 - 2 * u); squash(P, 1 + 0.45 * e, 1 - 0.8 * e, 1 + 0.45 * e); if (P.dying > 1.8) finishDeath(P) }
    if (k !== 1) squash(P, k, k, k)
  }
}

// ---- 毎コマ: 足もとの高さ・橋の上・川 ----
let mudBump = 0
function stepAdv(dt) {
  const load = new Map()
  for (const P of roster) {
    if (P.held || P.wet || P.dying) continue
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
        if (P.wob) { on.b.wobU = on.u; on.b.wobT = 0.35; if ((P._dust = (P._dust || 0) - dt) < 0) { P._dust = 0.1; world.burst(P.x, on.b.topAt(on.u) + 0.05, P.z, 0xd9c7ad, 2, 0.9, 0.05) } P.wob -= dt; P.turn(on.b.d, Math.sin(P.wob * 14) * 0.18 + P.wobS * (1.3 - P.wob) * 0.35, true); if (P.wob <= 0) { P.wob = 0; pushOff(P, on.b, P.wobS) } }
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
  for (const l of lumps) if (l.k < 1) { l.k = Math.min(1, l.k + dt * 2.5); const e = 1 - Math.pow(1 - l.k, 3); l.m.scale.setScalar(0.01 + 0.84 * e + Math.sin(l.k * Math.PI) * 0.1) }
  stepCave(dt); stepMudFx(dt)
  mudBump = Math.max(0, mudBump - dt * 4); if (world.mudM) world.mudM.scale.set(1 + mudBump * 0.05, 1 - mudBump * 0.08, 1 + mudBump * 0.05)
  for (const P of roster) stepLife(P, dt)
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
$('bExp').onclick = () => {   // 顔の丸を選んでいればその子、選んでいなければ連れている子みんな。家（控え）の子にも押せる
  Snd.init(); hideHint(); setMode(''); const who = sel && roster.includes(sel) ? [sel] : party.slice()
  for (const P of who) { if (P.wet || P.explore || P.dying) continue; P.order = null; P.alert = 0; P.explore = { ap: null, got: false }; if (P.g) P.g.return(); P.g = null; if (P.c.state === 'sleep') P.wake() }
  if (order && party.every(P => !P.order)) { order = null; pin.visible = false }
  sfx('pok', { vol: 0.3, rate: 1.0 })
}
$('bSwap').onclick = () => { Snd.init(); hideHint(); swapBtn() }
// ---- 入れ替え: 連れて歩くのは最大2匹。橋を渡っている最中の子は入れ替えられない ----
function deny(P, why) { const b = $('bSwap'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); sfx('pok', { vol: 0.25, rate: 0.55 }); if (P && !P.dying) { P.say('yelp', 0.3); P.hop(1.2) } return { ok: false, why } }
function swapBtn() {
  const S = sel && roster.includes(sel) ? sel : null; if (!S) return deny(null, 'nosel')
  const rest = roster.filter(P => !party.includes(P))
  let A = null, B = null
  if (party.includes(S)) { A = S; B = rest.find(P => !P.wet && !P.dying && !onBridge(P)) || null; if (!B) return deny(rest.length ? rest[0] : null, rest.length ? 'bridge' : 'norest') }
  else { B = S; if (party.length >= MAXP) { A = [party[party.length - 1], party[0]].find(P => !P.wet && !onBridge(P)) || null; if (!A) return deny(party[party.length - 1], 'bridge') } }
  if (A && (A.wet || onBridge(A))) return deny(A, 'bridge')
  if (B.wet || onBridge(B)) return deny(B, 'bridge')
  swap(A, B); return { ok: true }
}
function swap(A, B) {
  for (const P of [A, B]) if (P && P.explore) cancelExplore(P)
  const ax = A ? A.x : party[0].x + 0.9, az = A ? A.z : party[0].z + 0.5, ar = A ? side(A.x) : side(party[0].x), slot = slotOf(B), ord = A && A.order || (party[0] && party[0] !== A ? party[0].order : null) || null
  if (A) { party.splice(party.indexOf(A), 1); A.order = null; A.alert = 0; A.c.ctl = {}; if (A.g) A.g.return(); A.g = null }
  party.push(B); B.order = ord ? { x: ord.x + 0.5, z: ord.z + 0.5 } : null; B.alert = 0; if (B.g) B.g.return(); B.g = null; B.c.ctl = {}; if (B.c.state === 'sleep') B.wake()
  if (A) poof(A, () => { A.at(slot.x, slot.z); A.el = 0; A.home = -1 })
  poof(B, () => { B.at(ax, az); B.el = 0; B.vy = 0; B.home = ar })
  sel = null; sfx('ding', { vol: 0.15, rate: 1.4 })
}

$('bSize').onclick = () => { wIdx = (wIdx + 1) % 3; drawSize(); sfx('pok', { vol: 0.25, rate: 1.1 + wIdx * 0.1 }) }
function hideHint() { $('hint').style.opacity = 0 }
setTimeout(hideHint, 7000)

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
function groundAt(x, y) { ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); const h = ray.intersectObject(world.groundMesh, false)[0]; return h ? h.point : null }
function goTo(p) {
  if (!party.length) return; const q = Math.hypot(p.x, p.z), k = q > 7 ? 7 / q : 1; const g = V(p.x * k, 0, p.z * k)
  order = g; pin.position.set(g.x, Math.max(gH(g.x, g.z), WATER), g.z); pin.visible = true; pin.scale.setScalar(0.01)
  // 並んで歩けるよう、横に少しずらす
  const dx = g.x - party[0].x, dz = g.z - party[0].z, l = Math.hypot(dx, dz) || 1
  party.forEach((P, i) => { if (P.wet || P.dying) return; P.alert = 0; if (P.explore) cancelExplore(P); const o = (i - (party.length - 1) / 2) * 1.0; P.order = { x: g.x - dz / l * o, z: g.z + dx / l * o }; if (P.g) P.g.return(); P.g = null; if (P.c.state === 'sleep') P.wake() })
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
  for (const P of roster) { const v = V(P.x, P.el + 0.6, P.z).project(camera), sx = (v.x + 1) / 2 * innerWidth, sy = (1 - v.y) / 2 * innerHeight, d = Math.hypot(sx - x, sy - y); if (d < bd) { bd = d; best = P } }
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
  let x = -2.2, z = 0; if (party.length) { x = z = 0; for (const P of party) { x += P.x; z += P.z } x /= party.length; z /= party.length }
  x = x * 0.45 + 0.3; z *= 0.5; const k = Math.min(1, dt * 2); cam.tx += (x - cam.tx) * k; cam.tz += (z - cam.tz) * k
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch); camera.position.set(cam.tx + Math.sin(cam.yaw) * cp * cam.dist, 0.6 + sp * cam.dist, cam.tz + Math.cos(cam.yaw) * cp * cam.dist); camera.lookAt(cam.tx, 0.6, cam.tz)
  key.target.position.set(cam.tx, 0, cam.tz); key.position.set(cam.tx + 7, 13.2, cam.tz + 7.5)
}
const faceSVG = hex => { const c = '#' + hex.toString(16).padStart(6, '0'); return `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="${c}"/><ellipse cx="14" cy="18" rx="2.4" ry="3" fill="#3b3029"/><ellipse cx="26" cy="18" rx="2.4" ry="3" fill="#3b3029"/><circle cx="13" cy="16.8" r="0.9" fill="#fff"/><circle cx="25" cy="16.8" r="0.9" fill="#fff"/><path d="M16 26q4 3.5 8 0" stroke="#3b3029" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>` }
let rosterSig = ''
function drawRoster() {
  const list = party.concat(roster.filter(P => !party.includes(P))), sig = list.map(P => P.id + (party.includes(P) ? 'p' : 'r') + (sel === P ? 's' : '') + (P.explore ? 'e' : '') + (P.dying ? 'd' : '')).join()
  const box = $('roster')
  if (sig !== rosterSig) {
    rosterSig = sig; box.innerHTML = ''
    list.forEach((P, i) => {
      if (i === party.length && i > 0) box.appendChild(Object.assign(document.createElement('u'), { className: 'sep' }))
      const b = document.createElement('button'); b.className = 'face' + (party.includes(P) ? ' party' : '') + (sel === P ? ' sel' : '') + (P.explore ? ' away' : ''); b.dataset.id = P.id; b.setAttribute('aria-label', '子 ' + (i + 1)); b.innerHTML = faceSVG(P.hex) + '<i></i>'
      b.onclick = () => { Snd.init(); sel = sel === P ? null : P; sfx('pok', { vol: 0.25, rate: 1.2 }) }; box.appendChild(b)
    })
  }
  for (const b of box.querySelectorAll('.face')) { const P = roster.find(Q => Q.id === b.dataset.id); if (P) b.lastChild.style.width = P.hun * 100 + '%' }
}
function drawHud() {
  const f = focus(), hun = f ? f.hun : 0
  $('mHun').firstElementChild.style.width = hun * 100 + '%'; $('mClay').firstElementChild.style.width = clayAmt / CLAY_MAX * 100 + '%'
  $('mHunW').classList.toggle('low', hun < 0.25); $('bMake').disabled = clayAmt < 0.3; $('bSwap').disabled = !(sel && roster.includes(sel)); drawRoster()
}
let last = performance.now(), saveT = 1
function frame() {
  requestAnimationFrame(frame)
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now
  if (roster.length) { stepAdv(dt); applyCamera(dt); world.step(dt, camera.position, { x: cam.tx, z: cam.tz }); postPose(dt) } else { stepAdv(dt); applyCamera(dt) }
  if ((saveT -= dt) < 0) { saveT = 1.5; save() }
  if (pin.visible) { const s = Math.min(1, pin.scale.x + dt * 4); pin.scale.setScalar(s); pin.rotation.y += dt * 1.2 }
  stepDrops(dt); drawHud(); renderer.render(scene, camera)
}
makeParty().then(() => {
  Snd.loop && document.addEventListener('pointerdown', () => Snd.loop('amb', 'snd/amb_birds.mp3', 0.14), { once: true })
  applyCamera(10)
  addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save() })
  window.adv = { route, bridgeUnder, tap, steady, party, roster, tombs, HOME, MUD, CAVE, ROOM, gem, fits, inCave, explore: () => $('bExp').click(), bridges, apples, goTo, build: (a, b, w) => { if (w != null) wIdx = w; build(a, b) }, get hunger() { const f = focus(); return f ? f.hun : 0 }, set hunger(v) { for (const P of roster) { P.hun = v; if (v > 0) P.zero = 0 } }, get clay() { return clayAmt }, set clay(v) { clayAmt = v }, setMode, get mode() { return mode }, camera, cam, RX0, RX1, gH, canWade, V, THREE, select: P => { sel = P }, get sel() { return sel }, swapBtn, onBridge, save, DAY2, lumps, die, slotOf, resize, renderer }
  window.__advReady = true; setTimeout(() => $('load').classList.add('off'), 200)
})
requestAnimationFrame(frame)
