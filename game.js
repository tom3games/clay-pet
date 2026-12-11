import * as THREE from './vendor/three.module.min.js'
import { Clay, makeClayMaterial, L } from './clay.js?v=1'
import { rigClay, labelComponents } from './rig.js?v=1'
import { Creature, makeEye, poseEye } from './life.js?v=1'

const $ = id => document.getElementById(id)
const qs = new URLSearchParams(location.search)
const isTouch = matchMedia('(pointer:coarse)').matches
const N_GRID = Number(qs.get('n')) || (isTouch ? 64 : 72)

// ---- 音 ----
Snd.def({ plop: ['snd/plop1.mp3', 'snd/plop2.mp3'], sq: ['snd/sq1.mp3', 'snd/sq2.mp3', 'snd/sq3.mp3', 'snd/sq4.mp3'], slump: ['snd/slump1.mp3', 'snd/slump2.mp3'], splat: ['snd/splat1.mp3', 'snd/splat2.mp3'], ding: 'snd/ding.mp3', ding2: 'snd/ding2.mp3', crack: 'snd/crack.mp3' })
let muted = (() => { try { return localStorage.getItem('cp_mute') === '1' } catch (e) { return false } })(); Snd.muted = muted
const sfx = (n, o) => { try { Snd.play(n, o) } catch (e) {} }

// ---- 描画の土台 ----
const canvas = $('gl')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!qs.get('shot') })
let pr = Math.min(devicePixelRatio || 1, isTouch ? 2 : 1.75); renderer.setPixelRatio(pr)
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.NeutralToneMapping || THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.outputColorSpace = THREE.SRGBColorSpace
const scene = new THREE.Scene()
scene.background = new THREE.Color('#efe5d6')
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60)
const hemi = new THREE.HemisphereLight(0xffffff, 0xf2e9dc, 1.6); scene.add(hemi)
const key = new THREE.DirectionalLight(0xfff8ee, 2.4); key.position.set(3.2, 6, 3.4)
key.castShadow = true; key.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048); key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02
Object.assign(key.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -3.2, near: 1, far: 16 }); scene.add(key)
const fill = new THREE.DirectionalLight(0xdfe8ff, 0.5); fill.position.set(-4, 2.5, -2); scene.add(fill)
const spark = new THREE.PointLight(0xffc98a, 0, 6, 1.6); spark.position.set(0, 2.5, 0.8); scene.add(spark)

// 作業台
const clay = new Clay(N_GRID)
const FLOOR = clay.floor
const table = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.2, 0.5, 72), new THREE.MeshStandardMaterial({ color: 0xfbf8f3, roughness: 0.95 }))
table.position.y = FLOOR - 0.25; table.receiveShadow = true; scene.add(table)
const rim = new THREE.Mesh(new THREE.TorusGeometry(3.12, 0.045, 12, 96), new THREE.MeshStandardMaterial({ color: 0xeee5d6, roughness: 0.9 })); rim.rotation.x = Math.PI / 2; rim.position.y = FLOOR - 0.02; scene.add(rim)
const floorMat = new THREE.Mesh(new THREE.CircleGeometry(30, 40), new THREE.MeshStandardMaterial({ color: 0xf0e8da, roughness: 1 })); floorMat.rotation.x = -Math.PI / 2; floorMat.position.y = FLOOR - 0.5; floorMat.receiveShadow = true; scene.add(floorMat)
scene.add(clay.group)
const eyeGroup = new THREE.Group(); scene.add(eyeGroup)
const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 40), new THREE.MeshBasicMaterial({ color: 0x3b3029, transparent: true, opacity: 0.55, depthTest: false, side: THREE.DoubleSide })); ring.visible = false; ring.renderOrder = 9; scene.add(ring)

// ---- カメラ ----
const cam = { yaw: 0.45, pitch: 0.5, dist: 6.4, tx: 0, ty: 0.95, tz: 0, goal: null }
function fitDist() { const a = innerWidth / innerHeight; return Math.min(13, Math.max(5.2, 3.05 / (0.69 * a))) }
cam.dist = fitDist()
function applyCamera() {
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch)
  camera.position.set(cam.tx + Math.sin(cam.yaw) * cp * cam.dist, cam.ty + sp * cam.dist, cam.tz + Math.cos(cam.yaw) * cp * cam.dist)
  camera.lookAt(cam.tx, cam.ty, cam.tz)
}
// 題名の画面では、生き物を題名の下（横長なら右）へずらして映す
function frameTitle(w = innerWidth, h = innerHeight) { const alive = document.body.dataset.alive === '1'; if ($('vTitle').hidden && alive) camera.setViewOffset(w, h, 0, h * (w > h ? 0.08 : 0.13), w, h); else if ($('vTitle').hidden) camera.clearViewOffset(); else if (w > h) camera.setViewOffset(w, h, -w * 0.2, -h * 0.06, w, h); else camera.setViewOffset(w, h, 0, h * 0.04, w, h) }
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix()
  frameTitle(w, h)
  $('cutsvg').setAttribute('viewBox', `0 0 ${w} ${h}`)
}
addEventListener('resize', resize); resize()

let mode = 'edit'   // edit | birth（生きている間も）
let stroke = null, orbit = null, pinch = null
// ---- 道具の表 ----
const SVG = {
  pull: '<path d="M12 21c-4.2 0-6.5-2.2-6.5-5.4 0-3.3 3.3-4.4 6.5-10.6 3.2 6.2 6.5 7.3 6.5 10.6 0 3.2-2.3 5.4-6.5 5.4z"/>',
  push: '<path d="M3.5 15h5.2a3.3 3.3 0 0 0 6.6 0h5.2"/><path d="M12 3.5v7M8.8 7.6 12 10.8l3.2-3.2"/>',
  smooth: '<path d="M3 9c3-3.5 5.5 3.5 9 0s6 3 9-.5"/><path d="M3 16h18"/>',
  inflate: '<circle cx="12" cy="12" r="4.2"/><path d="M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M18.4 5.6l-1.7 1.7M7.3 16.7l-1.7 1.7"/>',
  add: '<circle cx="12" cy="12" r="7.5"/><path d="M12 8.5v7M8.5 12h7"/>',
  tear: '<path d="M10 4.5C6 5 3.5 8 4 12s3 7 6.5 7"/><path d="M14 4.5c4 .5 6.500 3.500 6 7.500s-3 7-6.500 7"/><path d="M12 3.5l-1.500 4 3 2-3 3 3 2.500-1.500 4"/>',
  cut: '<path d="M4 19 20 5"/><path d="M4 6.500c0 1.500 1.200 2.500 2.500 2.500S9 8 9 6.500 7.800 4 6.500 4 4 5 4 6.500zM15 17.500c0 1.500 1.200 2.500 2.500 2.500s2.500-1 2.500-2.500-1.200-2.500-2.500-2.500-2.500 1-2.500 2.500z"/>',
  paint: '<path d="M12 3.500c4 5 6.200 8 6.200 11A6.200 6.200 0 0 1 5.800 14.500c0-3 2.200-6 6.200-11z"/>',
  eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>',
  undo: '<path d="M9 7 4.500 11.500 9 16"/><path d="M5 11.500h8.500a5.500 5.500 0 0 1 0 11H11" transform="translate(0 -4.500)"/>',
  snd: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/>',
  sndoff: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path d="M16 9.500l5 5M21 9.500l-5 5"/>',
}
const TOOLS = [
  ['pull', '引く', [0.5, 0.75, 1.1]], ['push', '押す', [0.14, 0.24, 0.38]], ['smooth', 'なでる', [0.35, 0.55, 0.85]], ['inflate', '太る', [0.3, 0.5, 0.8]], ['add', '足す', [0.12, 0.2, 0.32]],
  ['tear', 'ちぎる', [0.5, 0.75, 1.1]], ['cut', '切る', [0.05, 0.07, 0.1]], ['paint', '色', [0.2, 0.35, 0.6]], ['eye', '目', [0.07, 0.11, 0.17]],
]
const PAL = ['#de9a76', '#f1e6d2', '#e9a9a0', '#a8c3a0', '#8fb4cf', '#e6c15a', '#b49ac8', '#4b413b']
let tool = 'pull', sizeIdx = 1, color = [222, 154, 118]
// ---- 言葉 ----
const TXT = {
  ja: { s: 'こねた粘土が歩き出す', start: 'こねる', hint: '粘土を指でこねる', go: '命を吹き込む', back: '粘土にもどす', lang: 'EN', undo: '元に戻す', size: '大きさ', snd: '音', title: 'CLAY PET｜粘土ゲーム｜こねた生き物が歩き出す', tools: TOOLS.map(t => t[1]) },
  en: { s: 'Sculpt it. Watch it walk.', start: 'Start', hint: 'Squish the clay', go: 'Bring it to life', back: 'Back to clay', lang: '日本語', undo: 'Undo', size: 'Size', snd: 'Sound', title: 'CLAY PET | Clay game online: sculpt it and watch it walk', tools: ['Pull', 'Push', 'Smooth', 'Puff', 'Add', 'Tear', 'Cut', 'Color', 'Eye'] },
}
let lang = (() => { try { return localStorage.getItem('cp_lang') } catch (e) { return null } })() || ((navigator.language || 'ja').toLowerCase().startsWith('ja') ? 'ja' : 'en')
if (!TXT[lang]) lang = 'ja'
function applyLang() {
  const T = TXT[lang]; document.documentElement.lang = lang; document.title = T.title
  for (const [id, k] of [['tS', 's'], ['bStart', 'start'], ['hint', 'hint'], ['go', 'go'], ['bAgain', 'back'], ['bLang', 'lang']]) $(id).textContent = T[k]
  for (const [id, k] of [['bUndo', 'undo'], ['bSize', 'size'], ['bSnd', 'snd']]) $(id).setAttribute('aria-label', T[k])
  document.querySelectorAll('#tools button').forEach((b, i) => { b.querySelector('span').textContent = T.tools[i]; b.setAttribute('aria-label', T.tools[i]) })
}
$('bLang').onclick = () => { lang = lang === 'ja' ? 'en' : 'ja'; try { localStorage.setItem('cp_lang', lang) } catch (e) {} applyLang() }
const svgi = k => `<svg viewBox="0 0 24 24">${SVG[k]}</svg>`
$('tools').innerHTML = TOOLS.map(t => `<button data-t="${t[0]}" aria-label="${t[1]}">${svgi(t[0])}<span>${t[1]}</span></button>`).join('')
$('pal').innerHTML = PAL.map((c, i) => `<button data-c="${i}" style="background:${c}" aria-label="色${i + 1}"></button>`).join('')
$('bUndo').innerHTML = svgi('undo')
function setSndIcon() { $('bSnd').innerHTML = svgi(muted ? 'sndoff' : 'snd') }
setSndIcon(); applyLang()
function setTool(t) {
  tool = t; document.querySelectorAll('#tools button').forEach(b => b.classList.toggle('on', b.dataset.t === t))
  $('pal').hidden = !(t === 'paint' || t === 'add'); setSizeIcon(); cancelStroke()
}
function setSizeIcon() { const i = $('bSize').firstElementChild, s = [7, 12, 18][sizeIdx]; i.style.width = i.style.height = s + 'px' }
function setColor(i) {
  const h = PAL[i]; color = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; clay.color = color
  document.querySelectorAll('#pal button').forEach((b, j) => b.classList.toggle('on', j === i))
}
$('tools').addEventListener('click', e => { const b = e.target.closest('button'); if (b && mode === 'edit') { Snd.init(); setTool(b.dataset.t) } })
$('pal').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { Snd.init(); setColor(+b.dataset.c) } })
$('bSize').onclick = () => { sizeIdx = (sizeIdx + 1) % 3; setSizeIcon() }
$('bSnd').onclick = () => { muted = !muted; Snd.init(); Snd.setMute(muted); try { localStorage.setItem('cp_mute', muted ? '1' : '0') } catch (e) {} setSndIcon() }
$('bUndo').onclick = () => { if (mode !== 'edit') return; if (clay.popUndo()) { rebuildEyes(); sfx('slump', { vol: 0.5, rate: 1.2 }); updateUndo() } }
function updateUndo() { $('bUndo').disabled = clay.undo.length === 0 }
setColor(0); setTool('pull')

// ---- 目（作る間） ----
let eyeObjs = []
function rebuildEyes() {
  for (const g of eyeObjs) eyeGroup.remove(g); eyeObjs = []
  for (const e of clay.eyes) {
    const g = makeEye(e.r); g.position.copy(e.p).addScaledVector(e.n, e.r * 0.25); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), e.n); eyeGroup.add(g); eyeObjs.push(g)
  }
}
function lookEyesAtCamera() {
  for (const g of eyeObjs) { const q = new THREE.Quaternion(); g.getWorldQuaternion(q); const wp = new THREE.Vector3(); g.getWorldPosition(wp); const dir = camera.position.clone().sub(wp).normalize().applyQuaternion(q.invert()); poseEye(g, 1, dir) }
}

// ---- 入力 ----
const ptrs = new Map()
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
function rayAt(x, y) { ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); return ray.ray }
function brushR() { return TOOLS.find(t => t[0] === tool)[2][sizeIdx] }
const planeHit = (r, p0, nrm, out) => { const den = r.direction.dot(nrm); if (Math.abs(den) < 1e-5) return null; const t = p0.clone().sub(r.origin).dot(nrm) / den; return t > 0 ? out.copy(r.origin).addScaledVector(r.direction, t) : null }
function cancelStroke() { if (stroke) { endStroke(true) } $('cutline').setAttribute('visibility', 'hidden'); ring.visible = false }
let lastSq = 0

canvas.addEventListener('contextmenu', e => e.preventDefault())
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId); Snd.init(); if (!Snd.loops.bgm) Snd.loop('bgm', 'snd/bgm.mp3', 0.1, 1.5)
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY })
  $('hint').style.opacity = 0
  if (ptrs.size >= 2) { cancelStroke(); orbit = null; startPinch(); return }
  if (mode !== 'edit') { orbit = { id: e.pointerId, yaw: cam.yaw, pitch: cam.pitch, x: e.clientX, y: e.clientY }; return }
  const hit = clay.pick(rayAt(e.clientX, e.clientY).origin.clone(), rayAt(e.clientX, e.clientY).direction.clone())
  const onClay = hit && hit.kind === 'clay', onTable = hit && hit.kind === 'table'
  const right = e.button === 2 || e.button === 1
  if (right || !(onClay || (tool === 'add' && onTable) || tool === 'cut')) { orbit = { id: e.pointerId, yaw: cam.yaw, pitch: cam.pitch, x: e.clientX, y: e.clientY }; return }
  beginStroke(e, hit)
})
canvas.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId)
  if (!p) { hover(e); return }
  p.x = e.clientX; p.y = e.clientY
  if (ptrs.size >= 2) { updatePinch(); return }
  if (orbit && orbit.id === e.pointerId) { cam.yaw = orbit.yaw - (e.clientX - orbit.x) * 0.0075; cam.pitch = Math.max(0.08, Math.min(1.45, orbit.pitch + (e.clientY - orbit.y) * 0.0075)); cam.goal = null }
})
const up = e => {
  if (!ptrs.has(e.pointerId)) return
  ptrs.delete(e.pointerId)
  if (ptrs.size < 2) pinch = null
  if (orbit && orbit.id === e.pointerId) orbit = null
  if (stroke && stroke.id === e.pointerId) endStroke(false)
}
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
canvas.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(3.5, Math.min(14, cam.dist * (1 + e.deltaY * 0.0012))) }, { passive: false })
function startPinch() { const a = [...ptrs.values()]; pinch = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), ang: Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x), dist: cam.dist, yaw: cam.yaw } }
function updatePinch() {
  if (!pinch) return startPinch()
  const a = [...ptrs.values()], d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), ang = Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x)
  cam.dist = Math.max(3.5, Math.min(14, pinch.dist * pinch.d / Math.max(10, d))); cam.yaw = pinch.yaw - wrap(ang - pinch.ang) * 1.0
}
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a }
for (const n of ['gesturestart', 'gesturechange', 'gestureend']) addEventListener(n, e => e.preventDefault(), { passive: false })
addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault() }, { passive: false })
let lte = 0; addEventListener('touchend', e => { const n = Date.now(); if (n - lte < 350) e.preventDefault(); lte = n }, { passive: false })
addEventListener('dblclick', e => e.preventDefault())

function hover(e) {
  if (mode !== 'edit' || e.pointerType === 'touch' || tool === 'cut') { if (!stroke) ring.visible = false; return }
  const r = rayAt(e.clientX, e.clientY), hit = clay.pick(r.origin.clone(), r.direction.clone())
  if (hit && hit.kind === 'clay') showRing(hit.p, hit.n, tool === 'pull' || tool === 'tear' ? brushR() * 0.5 : brushR()); else ring.visible = false
}
function showRing(p, n, r) { ring.visible = true; ring.position.copy(p).addScaledVector(n, 0.01); ring.lookAt(p.clone().add(n)); ring.scale.setScalar(r) }

// ---- 筆運び ----
function beginStroke(e, hit) {
  const R = brushR()
  stroke = { id: e.pointerId, tool, R, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, hit, first: true, last: null, lastT: 0, moved: 0 }
  if (tool === 'eye') {
    clay.pushUndo(); const n = hit.n, ok = clay.addEye(hit.p.clone().addScaledVector(n, -R * 0.15), n, R)
    if (ok) { rebuildEyes(); sfx('plop', { vol: 0.5, rate: 1.4 }); updateUndo() } else clay.undo.pop()
    stroke = null; return
  }
  if (tool === 'cut') { stroke.cut = true; return }
  clay.beginStroke(); updateUndo()
  if (tool === 'pull' || tool === 'tear') { stroke.g0 = hit.p.clone(); stroke.gStart = hit.p.clone(); stroke.lump = null; stroke.D = new THREE.Vector3(); stroke.n0 = camera.getWorldDirection(new THREE.Vector3()); clay._wbox = null; stroke.seed = Math.random() * 50 }
  if (tool === 'add') { stroke.p0 = hit.p.clone(); stroke.n0 = hit.n.clone(); stroke.n0cam = camera.getWorldDirection(new THREE.Vector3()) }
  if (tool === 'pull') sfx('sq', { vol: 0.3, rate: 1.1 })
  if (tool === 'add') sfx('plop', { vol: 0.6 })
  applyStroke(0)
}
function endStroke(cancel) {
  const s = stroke; stroke = null; if (!s) return
  if (s.cut && !cancel) {
    const len = Math.hypot(s.x - s.x0, s.y - s.y0)
    if (len > 24) {
      const a = rayAt(s.x0, s.y0); const O = a.origin.clone(), da = a.direction.clone(); const db = rayAt(s.x, s.y).direction.clone()
      clay.pushUndo(); clay.opCut(O, da, db, s.R); updateUndo(); sfx('crack', { vol: 0.5, rate: 1.1 }); sfx('splat', { vol: 0.35, rate: 1.2, delay: 0.05 })
    }
    $('cutline').setAttribute('visibility', 'hidden')
  }
  if (cancel && !s.cut) { /* undo の最後を捨てずに残す */ }
  ring.visible = false
  if (s.tool === 'add' && s.moved > 0.2) sfx('plop', { vol: 0.45, rate: 0.8 })
}
canvas.addEventListener('pointermove', e => { if (stroke && stroke.id === e.pointerId) { stroke.x = e.clientX; stroke.y = e.clientY } })

// 1 フレームぶん（指の最新位置に対して）
function applyStroke(dt) {
  const s = stroke; if (!s) return
  if (s.cut) {
    const l = $('cutline'); l.setAttribute('x1', s.x0); l.setAttribute('y1', s.y0); l.setAttribute('x2', s.x); l.setAttribute('y2', s.y); l.setAttribute('visibility', 'visible'); return
  }
  const r = rayAt(s.x, s.y), O = r.origin.clone(), dir = r.direction.clone()
  const T = s.tool, R = s.R
  if (T === 'pull' || T === 'tear') {
    const X = planeHit(r, s.g0, s.n0, new THREE.Vector3()); if (!X) return
    const D = X.sub(s.g0)
    if (s.lump) { clay.moveLump(s.lump, D.clone().add(s.lumpD)); s.D.copy(D); return }
    s.D.copy(D)
    if (D.length() > R * 0.5) { // つなぎ直す: ここまでの形を元にして、つかむ点を先へ進める
      clay.opWarp(s.g0, D, R, false); clay.snapF.set(clay.f); clay.snapC.set(clay.c); s.g0.add(D); clay._wbox = null; s.D.set(0, 0, 0); s.moved += D.length()
      if (T === 'tear' && s.moved > R * 1.0) {
        const axis = s.g0.clone().sub(s.gStart).normalize()
        const lump = clay.tearOff(s.g0.clone(), axis, R, s.gStart)
        if (lump) { s.lump = lump; s.lumpD = new THREE.Vector3(); s.g0lump = s.g0.clone(); sfx('splat', { vol: 0.7, rate: 0.9 }); sfx('slump', { vol: 0.4, rate: 1.1, delay: 0.05 }) }
        else s.moved = 0
      }
      return
    }
    clay.opWarp(s.g0, D, R, false, s.seed)
    if (D.length() > 0.02) { const now = performance.now(); if (now - lastSq > 230) { lastSq = now; sfx('sq', { vol: Math.min(0.5, 0.15 + D.length() * 0.5), rate: 0.8 + Math.min(0.5, D.length()) }) } }
    showRing(s.g0.clone().add(D), s.n0.clone().negate(), R * 0.35)
    return
  }
  const hit = clay.pick(O, dir)
  if (T === 'add') {
    const X = planeHit(r, s.p0, s.n0cam, new THREE.Vector3()); const D = X ? X.sub(s.p0) : new THREE.Vector3()
    const r0 = R, start = s.p0.clone().addScaledVector(s.n0, -r0 * 0.15)
    const tip = s.p0.clone().addScaledVector(s.n0, r0 * 0.75).add(D)
    s.moved = D.length()
    clay.opAdd(start.x, start.y, start.z, tip.x, tip.y, tip.z, r0, r0 * (D.length() > r0 * 0.6 ? 0.68 : 1), 0.11, color)
    return
  }
  if (!hit || hit.kind !== 'clay') { ring.visible = false; return }
  showRing(hit.p, hit.n, R)
  const moved = s.last ? hit.p.distanceTo(s.last) : 99
  if (T === 'push') { if (moved > R * 0.2 || s.first) { clay.opPush(hit.p, hit.n, R); s.last = hit.p.clone(); const now = performance.now(); if (now - lastSq > 200) { lastSq = now; sfx(s.first ? 'plop' : 'sq', { vol: s.first ? 0.55 : 0.2, rate: 0.9 }) } } }
  else if (T === 'inflate') { clay.opInflate(hit.p, hit.n, R, 0.045 + 0.02 * dt * 60); const now = performance.now(); if (now - lastSq > 260) { lastSq = now; sfx('sq', { vol: 0.2, rate: 0.7 }) } }
  else if (T === 'smooth') { clay.opSmooth(hit.p, R, 0.55); const now = performance.now(); if (moved > R * 0.3 && now - lastSq > 240) { lastSq = now; s.last = hit.p.clone(); sfx('sq', { vol: 0.14, rate: 1.4 }) } }
  else if (T === 'paint') { if (moved > R * 0.15 || s.first) { clay.opPaint(hit.p, R, color); s.last = hit.p.clone() } }
  s.first = false
}

// ---- 誕生 ----
let creatures = [], birthInfo = null
function birth() {
  if (mode !== 'edit') return null
  cancelStroke()
  const t0 = performance.now()
  const out = rigClay(clay, {})
  creatures = out.creatures.map(b => {
    const c = new Creature(b, makeClayMaterial(), { onEvent: onCreatureEvent })
    scene.add(c.group)
    const specs = b.eyes.map(e => ({ p: e.p.clone().addScaledVector(e.n, e.r * 0.25), n: e.n.clone(), r: e.r }))
    c.attachEyes(specs.map(sp => makeEye(sp.r)), specs)
    c.birth(); return c
  })
  $('hint').style.opacity = 0
  document.body.dataset.alive = '1'; frameTitle()
  mode = 'birth'; birthInfo = { rigMs: performance.now() - t0, comps: out.components, dropped: out.dropped }
  clay.group.visible = false; for (const g of eyeObjs) g.visible = false
  $('tools').hidden = true; $('go').hidden = true; $('pal').hidden = true; $('top').style.display = 'none'; $('post').hidden = true
  sfx('slump', { vol: 0.7, rate: 0.7 })
  cam.goal = { dist: Math.max(5.6, cam.dist * 0.9), pitch: 0.42 }
  return creatures
}
function back() {
  for (const c of creatures) { scene.remove(c.group); c.mesh.geometry.dispose() } creatures = []
  document.body.dataset.alive = ''; frameTitle()
  mode = 'edit'; clay.group.visible = true; for (const g of eyeObjs) g.visible = true
  $('tools').hidden = false; $('go').hidden = false; $('top').style.display = ''; $('post').hidden = true; setTool(tool)
  exposure(1)
}
$('go').onclick = () => { Snd.init(); birth() }
$('bAgain').onclick = () => { Snd.init(); back() }
function onCreatureEvent(type, k) {
  if (type === 'step') sfx('plop', { vol: 0.12 + 0.12 * k, rate: 0.7 + Math.random() * 0.2, jitter: 0.1 })
  else if (type === 'fall') { sfx('splat', { vol: 0.8, rate: 0.85 }); sfx('slump', { vol: 0.5, rate: 0.9, delay: 0.1 }) }
  else if (type === 'getup') sfx('sq', { vol: 0.45, rate: 0.8 })
  else if (type === 'alive') { sfx('ding', { vol: 0.35, rate: 1.1 }); $('post').hidden = false }
}
function exposure(l) { renderer.toneMappingExposure = 0.28 + 0.72 * l; key.intensity = 2.4 * (0.15 + 0.85 * l); hemi.intensity = 1.6 * (0.2 + 0.8 * l); fill.intensity = 0.5 * l }
let lastPhase = ''

// ---- ループ ----
let last = performance.now(), fpsAcc = 0, fpsN = 0, fps = 60, frameMs = 0
const frameStats = { samples: null, csamples: null, updMs: 0, remeshMs: 0, maxRemesh: 0, frames: 0, slow: 0 }
function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.1, (now - last) / 1000); last = now
  const t0 = performance.now()
  if (mode === 'edit') {
    applyStroke(dt)
    const n = clay.remesh(clay.dirty.size > 40 ? 9999 : 40); if (n) { frameStats.remeshMs = clay.stat.remeshMs; frameStats.maxRemesh = Math.max(frameStats.maxRemesh, clay.stat.remeshMs) }
    lookEyesAtCamera()
  } else {
    let lightK = 1
    for (const c of creatures) { c.setCam(camera.position); c.step(dt); lightK = Math.min(lightK, c.light) }
    exposure(lightK); spark.intensity = (1 - lightK) * 5.5
    const c0 = creatures[0]
    if (c0) {
      spark.position.set(c0.rootPos.x, c0.rootPos.y + 1.6, c0.rootPos.z + 0.8)
      if (!orbit && !pinch) { cam.tx += (c0.rootPos.x - cam.tx) * Math.min(1, dt * 2); cam.tz += (c0.rootPos.z - cam.tz) * Math.min(1, dt * 2); cam.ty += (Math.max(0.7, c0.d.H * 0.5 + 0.2) - cam.ty) * Math.min(1, dt * 2) }
    }
  }
  if (cam.goal) { cam.dist += (cam.goal.dist - cam.dist) * Math.min(1, dt * 1.5); cam.pitch += (cam.goal.pitch - cam.pitch) * Math.min(1, dt * 1.5) }
  if (mode === 'edit') { cam.tx += (0 - cam.tx) * Math.min(1, dt * 4); cam.tz += (0 - cam.tz) * Math.min(1, dt * 4); cam.ty += (0.95 - cam.ty) * Math.min(1, dt * 4) }
  applyCamera()
  frameStats.updMs = performance.now() - t0
  const tUpd = frameStats.updMs
  renderer.render(scene, camera)
  frameStats.frames++
  frameMs = performance.now() - t0
  fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0 }
  if (frameMs > 24) frameStats.slow++
  if (stroke && !stroke.cut && frameStats.samples) frameStats.samples.push([tUpd, frameMs, dt * 1000])
  if (mode !== 'edit' && frameStats.csamples) frameStats.csamples.push([tUpd, frameMs, dt * 1000])
}

// ---- 初期形・検査用の窓口 ----
function resetClay() { clay.reset(); clay.addBall(0, FLOOR + 0.85, 0, 0.85); clay.dirtyAll(); clay.remesh(999); rebuildEyes(); updateUndo() }
resetClay()
// 試験用: 形を作る
function build(spec) {
  clay.f.fill(-1); for (let i = 0; i < clay.f.length; i++) { clay.c[i * 3] = 222; clay.c[i * 3 + 1] = 154; clay.c[i * 3 + 2] = 118 }
  clay.eyes.length = 0; clay.undo.length = 0
  for (const s of spec) {
    if (s.ball) clay.addBall(s.ball[0], s.ball[1], s.ball[2], s.ball[3], 0.1, s.col)
    else if (s.limb) { clay.snapF.set(clay.f); clay.snapC.set(clay.c); const a = s.limb; clay.opAdd(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], 0.1, s.col || clay.color) }
    else if (s.eye) clay.addEye(new THREE.Vector3(s.eye[0], s.eye[1], s.eye[2]), new THREE.Vector3(s.eye[3], s.eye[4], s.eye[5]).normalize(), s.eye[6])
  }
  clay.dirtyAll(); clay.remesh(999); rebuildEyes(); updateUndo()
}
function simulate(sec, dt = 1 / 60) {
  const n = Math.round(sec / dt), tv = new THREE.Vector3(), tr = creatures.map(() => ({ minAll: 1e9, maxY: 0, bad: 0, far: 0, notAlive: 0, longest: 0, run: 0, fallT: 0 }))
  for (let i = 0; i < n; i++) creatures.forEach((c, k) => {
    c.setCam(camera.position); c.step(dt)
    const T = tr[k]
    if (i % 12 === 0) {
      const g = c.mesh.geometry, nv = g.attributes.position.count; let mn = 1e9
      for (let v = 0; v < nv; v += 3) { tv.fromBufferAttribute(g.attributes.position, v); c.mesh.applyBoneTransform(v, tv); if (tv.y < mn) mn = tv.y; if (!isFinite(tv.x + tv.y + tv.z)) T.bad++; if (Math.abs(tv.x) > 7 || tv.y > 6 || Math.abs(tv.z) > 7) T.far++ }
      T.minAll = Math.min(T.minAll, mn); T.maxY = Math.max(T.maxY, c.rootPos.y)
    }
    if (c.state === 'fall' || c.state === 'recover') { T.fallT += dt }
    if (c.state !== 'alive') { T.run += dt; T.longest = Math.max(T.longest, T.run) } else T.run = 0
  })
  return creatures.map((c, k) => ({ metrics: { ...c.metrics }, state: c.state, falls: c.falls, mode: c.d.mode, legs: c.d.nLeg, counts: c.d.counts, branches: c.d.branchesFound, chains: c.d.chainsTotal, trk: tr[k], pos: [c.rootPos.x, c.rootPos.y, c.rootPos.z].map(v => +v.toFixed(3)), corr: +(c.corr || 0).toFixed(3), fwd: c.d.how }))
}
window.cp = {
  clay, THREE, scene, camera, renderer, cam, build, birth, back, simulate, resetClay, frameStats, get fps() { return fps }, get frameMs() { return frameMs },
  get creatures() { return creatures }, get mode() { return mode }, get birthInfo() { return birthInfo }, setTool, setColor, rayAt, get tool() { return tool }, setSize(i) { sizeIdx = i; setSizeIcon() },
  comps: () => labelComponents(clay).comps.map(c => c.count), applyCamera, project(p) { const v = p.clone().project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight] }, rebuildEyes,
}
// ---- 題名の画面: 見本の生き物を置いておき、始めたら丸い粘土に戻す ----
const DEMO = [{ ball: [0, 1.0, 0, 0.62] }, ...[[-0.35, 0.3], [0.35, 0.3], [-0.35, -0.3], [0.35, -0.3]].map(([x, z]) => ({ limb: [x, 0.8, z, x * 1.4, 0.13, z * 1.3, 0.17, 0.145] })), { limb: [0, 1.3, 0.25, 0, 2.3, 0.55, 0.2, 0.17] }, { ball: [0, 2.4, 0.65, 0.35] }, { limb: [0, 1.0, -0.45, 0, 1.25, -1.05, 0.15, 0.09] }, { eye: [-0.15, 2.5, 0.97, 0, 0, 1, 0.1] }, { eye: [0.15, 2.5, 0.97, 0, 0, 1, 0.1] }]
function startGame() { Snd.init(); resetClay(); cam.yaw = 0.45; cam.dist = fitDist(); $('vTitle').hidden = true; $('ui').hidden = false; frameTitle() }
$('bStart').onclick = startGame
if (qs.get('shot')) startGame(); else { build(DEMO); cam.yaw = 0.4; cam.dist = fitDist() * (innerWidth > innerHeight ? 1.35 : 1.45) }
window.__clayReady = true
setTimeout(() => $('load').classList.add('off'), 250)
requestAnimationFrame(frame)
