// 粘土の本体: 距離場（SDF）の格子 + Surface Nets。変わった塊（チャンク）だけ作り直す
import * as THREE from './vendor/three.module.min.js'

export const L = 4            // 作業台の立方体の一辺（ワールド）
const CS = 8                  // チャンクの一辺（セル）

export function hash3(i, j, k) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16
  return (h >>> 0) / 4294967295
}
const sm = t => t * t * (3 - 2 * t)
export function vnoise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), fx = sm(x - i), fy = sm(y - j), fz = sm(z - k)
  const a = (u, v, w) => hash3(i + u, j + v, k + w)
  const x00 = a(0, 0, 0) + (a(1, 0, 0) - a(0, 0, 0)) * fx, x10 = a(0, 1, 0) + (a(1, 1, 0) - a(0, 1, 0)) * fx
  const x01 = a(0, 0, 1) + (a(1, 0, 1) - a(0, 0, 1)) * fx, x11 = a(0, 1, 1) + (a(1, 1, 1) - a(0, 1, 1)) * fx
  const y0 = x00 + (x10 - x00) * fy, y1 = x01 + (x11 - x01) * fy
  return y0 + (y1 - y0) * fz - 0.5
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
const smax = (a, b, k) => -smin(-a, -b, k)

// ---- Surface Nets（範囲を指定して作る） ----
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
const CORN = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]]
const LIN = new Float32Array(256); for (let i = 0; i < 256; i++) LIN[i] = Math.pow(i / 255, 2.2)
const CAP = 160000
const S = { pos: new Float32Array(CAP * 3), nor: new Float32Array(CAP * 3), col: new Float32Array(CAP * 3), idx: new Uint32Array(CAP * 6), vid: null }

// c0..c1: 作る頂点（辺）の下端の範囲（c1 は含まない）。セルは c0-1 から。戻り値は {pos,nor,col,idx} のコピー
export function surfaceNets(cl, c0x, c0y, c0z, c1x, c1y, c1z) {
  const n = cl.n, f = cl.f, col = cl.c, h = cl.h
  const sx = c1x - c0x + 1, sy = c1y - c0y + 1, sz = c1z - c0z + 1
  if (!S.vid || S.vid.length < sx * sy * sz) S.vid = new Int32Array(sx * sy * sz)
  const vid = S.vid; vid.fill(-1, 0, sx * sy * sz)
  let nv = 0, ni = 0
  const v = new Float32Array(8), cp = [0, 0, 0]
  const n2 = n * n
  // 勾配（外向き）を格子点で
  const gradAt = (i, j, k, o) => {
    const ia = Math.max(i - 1, 0), ib = Math.min(i + 1, n - 1), ja = Math.max(j - 1, 0), jb = Math.min(j + 1, n - 1), ka = Math.max(k - 1, 0), kb = Math.min(k + 1, n - 1)
    o[0] = f[ia + n * (j + n * k)] - f[ib + n * (j + n * k)]
    o[1] = f[i + n * (ja + n * k)] - f[i + n * (jb + n * k)]
    o[2] = f[i + n * (j + n * ka)] - f[i + n * (j + n * kb)]
  }
  const g = [0, 0, 0], gs = new Float32Array(24)
  for (let cz = c0z - 1; cz <= c1z - 1; cz++) {
    if (cz < 0 || cz > n - 2) continue
    for (let cy = c0y - 1; cy <= c1y - 1; cy++) {
      if (cy < 0 || cy > n - 2) continue
      for (let cx = c0x - 1; cx <= c1x - 1; cx++) {
        if (cx < 0 || cx > n - 2) continue
        let mask = 0
        for (let q = 0; q < 8; q++) {
          const c = CORN[q]; const val = f[(cx + c[0]) + n * ((cy + c[1]) + n * (cz + c[2]))]
          v[q] = val; if (val > 0) mask |= 1 << q
        }
        if (mask === 0 || mask === 255) continue
        let ex = 0, ey = 0, ez = 0, cnt = 0
        for (let e = 0; e < 12; e++) {
          const a = EDGES[e][0], b = EDGES[e][1]
          if (((mask >> a) & 1) === ((mask >> b) & 1)) continue
          const t = v[a] / (v[a] - v[b])
          ex += CORN[a][0] + (CORN[b][0] - CORN[a][0]) * t; ey += CORN[a][1] + (CORN[b][1] - CORN[a][1]) * t; ez += CORN[a][2] + (CORN[b][2] - CORN[a][2]) * t; cnt++
        }
        ex /= cnt; ey /= cnt; ez /= cnt
        if (nv >= CAP - 1) continue
        const li = (cx - (c0x - 1)) + sx * ((cy - (c0y - 1)) + sy * (cz - (c0z - 1)))
        vid[li] = nv
        // 位置
        S.pos[nv * 3] = (cx + ex) * h - cl.L / 2; S.pos[nv * 3 + 1] = (cy + ey) * h; S.pos[nv * 3 + 2] = (cz + ez) * h - cl.L / 2
        // 法線: 角の勾配を補間
        for (let q = 0; q < 8; q++) { const c = CORN[q]; gradAt(cx + c[0], cy + c[1], cz + c[2], g); gs[q * 3] = g[0]; gs[q * 3 + 1] = g[1]; gs[q * 3 + 2] = g[2] }
        let nx = 0, ny = 0, nz = 0, r = [0, 0, 0]
        for (let q = 0; q < 8; q++) {
          const c = CORN[q]; const w = (c[0] ? ex : 1 - ex) * (c[1] ? ey : 1 - ey) * (c[2] ? ez : 1 - ez)
          nx += gs[q * 3] * w; ny += gs[q * 3 + 1] * w; nz += gs[q * 3 + 2] * w
          const ci = ((cx + c[0]) + n * ((cy + c[1]) + n * (cz + c[2]))) * 3
          r[0] += col[ci] * w; r[1] += col[ci + 1] * w; r[2] += col[ci + 2] * w
        }
        const ln = Math.hypot(nx, ny, nz) || 1
        S.nor[nv * 3] = nx / ln; S.nor[nv * 3 + 1] = ny / ln; S.nor[nv * 3 + 2] = nz / ln
        S.col[nv * 3] = LIN[Math.min(255, Math.max(0, Math.round(r[0])))]; S.col[nv * 3 + 1] = LIN[Math.min(255, Math.max(0, Math.round(r[1])))]; S.col[nv * 3 + 2] = LIN[Math.min(255, Math.max(0, Math.round(r[2])))]
        nv++
      }
    }
  }
  // 面
  const vi = (cx, cy, cz) => {
    if (cx < 0 || cy < 0 || cz < 0 || cx > n - 2 || cy > n - 2 || cz > n - 2) return -1
    return vid[(cx - (c0x - 1)) + sx * ((cy - (c0y - 1)) + sy * (cz - (c0z - 1)))]
  }
  for (let z = c0z; z < c1z; z++) for (let y = c0y; y < c1y; y++) for (let x = c0x; x < c1x; x++) {
    if (x > n - 1 || y > n - 1 || z > n - 1) continue
    const v0 = f[x + n * (y + n * z)] > 0
    for (let a = 0; a < 3; a++) {
      const x1 = x + (a === 0), y1 = y + (a === 1), z1 = z + (a === 2)
      if (x1 > n - 1 || y1 > n - 1 || z1 > n - 1) continue
      if (v0 === (f[x1 + n * (y1 + n * z1)] > 0)) continue
      let A, B, C, D
      if (a === 0) { A = vi(x, y - 1, z - 1); B = vi(x, y, z - 1); C = vi(x, y, z); D = vi(x, y - 1, z) }
      else if (a === 1) { A = vi(x - 1, y, z - 1); B = vi(x - 1, y, z); C = vi(x, y, z); D = vi(x, y, z - 1) }
      else { A = vi(x - 1, y - 1, z); B = vi(x, y - 1, z); C = vi(x, y, z); D = vi(x - 1, y, z) }
      if (A < 0 || B < 0 || C < 0 || D < 0 || ni > CAP * 6 - 6) continue
      if (v0) { S.idx[ni++] = A; S.idx[ni++] = B; S.idx[ni++] = C; S.idx[ni++] = A; S.idx[ni++] = C; S.idx[ni++] = D }
      else { S.idx[ni++] = A; S.idx[ni++] = C; S.idx[ni++] = B; S.idx[ni++] = A; S.idx[ni++] = D; S.idx[ni++] = C }
    }
  }
  return { nv, ni, pos: S.pos.slice(0, nv * 3), nor: S.nor.slice(0, nv * 3), col: S.col.slice(0, nv * 3), idx: ni ? S.idx.slice(0, ni) : null }
}

// ---- 粘土の材質（マット・指の跡のような微小な凹凸・まだらな色）----
export function makeClayMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.93, metalness: 0, sheen: 0.55, sheenRoughness: 0.7, sheenColor: new THREE.Color(0xfff1e0) })
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vP;
float hh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
 return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }
float clayH(vec3 p, float px){ float a1 = 1.0 - smoothstep(0.006, 0.02, px), a2 = 1.0 - smoothstep(0.002, 0.008, px); return vn(p*5.0)*0.55 + vn(p*11.0)*0.5 + vn(p*24.0)*0.42*a1 + vn(p*57.0)*0.3*a2; }
vec3 perturbC(vec3 sp, vec3 sn, vec2 d, float fd){
 vec3 sx=normalize(dFdx(sp)), sy=normalize(dFdy(sp)); vec3 r1=cross(sy,sn), r2=cross(sn,sx); float det=dot(sx,r1)*fd;
 vec3 g=sign(det)*(d.x*r1+d.y*r2); return normalize(abs(det)*sn-g); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.93 + 0.13 * vn(vP * 3.5) + 0.07 * (vn(vP * 37.0) - 0.5) + 0.05 * (vn(vP * 90.0) - 0.5);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float hv = clayH(vP, length(fwidth(vP))); float gz = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0); vec2 dH = vec2(dFdx(hv), dFdy(hv)) * (0.25 + 0.75 * gz); normal = perturbC(-vViewPosition, normal, dH, faceDirection); }`)
  }
  m.customProgramCacheKey = () => 'clay1'
  return m
}

// ---- 粘土本体 ----
export class Clay {
  constructor(n = 72) {
    this.n = n; this.L = L; this.h = L / (n - 1); this.floor = this.h * 0.5
    this.f = new Float32Array(n * n * n).fill(-1)
    this.c = new Uint8Array(n * n * n * 3)
    this.snapF = new Float32Array(n * n * n); this.snapC = new Uint8Array(n * n * n * 3)
    this.dirty = new Set(); this.meshes = new Map(); this.group = new THREE.Group(); this.mat = makeClayMaterial()
    this.undo = []; this.eyes = []; this.nch = Math.ceil((n - 1) / CS)
    this.color = [222, 154, 118]
    this.stat = { remeshMs: 0, remeshN: 0 }
    for (let i = 0; i < n * n * n; i++) { this.c[i * 3] = 222; this.c[i * 3 + 1] = 154; this.c[i * 3 + 2] = 118 }
  }
  // ワールド → 格子
  gi(x) { return (x + this.L / 2) / this.h } gj(y) { return y / this.h } gk(z) { return (z + this.L / 2) / this.h }
  px(i) { return i * this.h - this.L / 2 } py(j) { return j * this.h } pz(k) { return k * this.h - this.L / 2 }
  at(i, j, k) { return this.f[i + this.n * (j + this.n * k)] }
  reset() {
    this.f.fill(-1); for (let i = 0; i < this.n ** 3; i++) { this.c[i * 3] = 222; this.c[i * 3 + 1] = 154; this.c[i * 3 + 2] = 118 }
    this.eyes.length = 0; this.undo.length = 0
    this.dirtyAll()
  }
  // 試験・初期形用: 球を和集合で足す
  addBall(cx, cy, cz, r, k = 0.1, color = null) { return this.opAdd(cx, cy, cz, cx, cy, cz, r, r, k, color || this.color, false) }
  border() { // 外周と机の面を固定する（机の面は j=0 と j=1 の間の 0.5 に切り口が来る）
    const n = this.n, f = this.f
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
      const a = i + n * (n * k), b = i + n * (1 + n * k)
      f[a] = f[b] > 0 ? -f[b] : f[b]
      f[i + n * ((n - 1) + n * k)] = -1
    }
    for (let j = 0; j < n; j++) for (let t = 0; t < n; t++) {
      f[0 + n * (j + n * t)] = -1; f[(n - 1) + n * (j + n * t)] = -1; f[t + n * (j + n * 0)] = j === 0 ? f[t + n * (j + n * 0)] : -1; f[t + n * (j + n * (n - 1))] = -1
    }
  }
  borderBox(b) { // 変わった範囲の外周だけ直す
    const n = this.n, f = this.f
    if (b.i0 <= 0 || b.j0 <= 1 || b.k0 <= 0 || b.i1 >= n - 1 || b.j1 >= n - 1 || b.k1 >= n - 1) {
      for (let k = Math.max(0, b.k0); k <= Math.min(n - 1, b.k1); k++) for (let i = Math.max(0, b.i0); i <= Math.min(n - 1, b.i1); i++) {
        const a = i + n * n * k, bb = i + n * (1 + n * k)
        f[a] = f[bb] > 0 ? -f[bb] : f[bb]
        if (b.j1 >= n - 1) f[i + n * ((n - 1) + n * k)] = -1
      }
      for (let j = Math.max(0, b.j0); j <= Math.min(n - 1, b.j1); j++) for (let t = 0; t < n; t++) {
        if (b.i0 <= 0) f[0 + n * (j + n * t)] = -1
        if (b.i1 >= n - 1) f[(n - 1) + n * (j + n * t)] = -1
        if (b.k0 <= 0 && j > 0) f[t + n * (j + n * 0)] = -1
        if (b.k1 >= n - 1) f[t + n * (j + n * (n - 1))] = -1
      }
    }
  }
  box(cx, cy, cz, r) {
    const n = this.n
    return { i0: Math.max(0, Math.floor(this.gi(cx - r))), i1: Math.min(n - 1, Math.ceil(this.gi(cx + r))), j0: Math.max(0, Math.floor(this.gj(cy - r))), j1: Math.min(n - 1, Math.ceil(this.gj(cy + r))), k0: Math.max(0, Math.floor(this.gk(cz - r))), k1: Math.min(n - 1, Math.ceil(this.gk(cz + r))) }
  }
  mark(b) {
    this.borderBox(b)
    const nc = this.nch
    const cmin = [b.i0 - 3, b.j0 - 3, b.k0 - 3], cmax = [b.i1 + 2, b.j1 + 2, b.k1 + 2]
    const lo = [0, 1, 2].map(a => Math.max(0, Math.ceil((cmin[a] - CS + 1) / CS))), hi = [0, 1, 2].map(a => Math.min(nc - 1, Math.floor((cmax[a] + 1) / CS)))
    for (let z = lo[2]; z <= hi[2]; z++) for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0]; x <= hi[0]; x++) this.dirty.add(x + nc * (y + nc * z))
  }
  dirtyAll() { this.border(); for (let i = 0; i < this.nch ** 3; i++) this.dirty.add(i) }
  // 変わったチャンクだけ作り直す
  remesh(maxCount = 99) {
    if (!this.dirty.size) return 0
    const t0 = performance.now(); let cnt = 0
    const nc = this.nch
    for (const id of [...this.dirty]) {
      if (cnt >= maxCount) break
      this.dirty.delete(id); cnt++
      const cx = id % nc, cy = Math.floor(id / nc) % nc, cz = Math.floor(id / (nc * nc))
      const r = surfaceNets(this, cx * CS, cy * CS, cz * CS, (cx + 1) * CS, (cy + 1) * CS, (cz + 1) * CS)
      let m = this.meshes.get(id)
      if (!r.nv || !r.ni) { if (m) { this.group.remove(m); m.geometry.dispose(); this.meshes.delete(id) } continue }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(r.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(r.nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(r.col, 3))
      geo.setIndex(new THREE.BufferAttribute(r.idx, 1)); geo.computeBoundingSphere()
      if (m) { m.geometry.dispose(); m.geometry = geo } else { m = new THREE.Mesh(geo, this.mat); m.castShadow = true; m.receiveShadow = true; this.group.add(m); this.meshes.set(id, m) }
    }
    this.stat.remeshMs = performance.now() - t0; this.stat.remeshN = cnt
    return cnt
  }
  // ---- アンドゥ ----
  snapshot() {
    const q = new Int16Array(this.f.length); for (let i = 0; i < q.length; i++) q[i] = Math.max(-32000, Math.min(32000, Math.round(this.f[i] * 4096)))
    return { f: q, c: this.c.slice(), eyes: this.eyes.map(e => ({ ...e })) }
  }
  pushUndo() { this.undo.push(this.snapshot()); if (this.undo.length > 14) this.undo.shift() }
  popUndo() {
    const s = this.undo.pop(); if (!s) return false
    for (let i = 0; i < this.f.length; i++) this.f[i] = s.f[i] / 4096
    this.c.set(s.c); this.eyes = s.eyes; this.dirtyAll(); return true
  }
  // 手を離す前にもとへ戻す用: 直前のスナップショットを f/c へ書き戻して、操作の元データとして snapF/snapC に写す
  beginStroke() { this.pushUndo(); this.snapF.set(this.f); this.snapC.set(this.c) }
  // ---- 取り込み: 体積・数値 ----
  volume() { let v = 0; const f = this.f; for (let i = 0; i < f.length; i++) if (f[i] > 0) v++; return v * this.h ** 3 }
  // ---- サンプル ----
  sampleF(x, y, z, src = this.f) {
    const n = this.n, gx = this.gi(x), gy = this.gj(y), gz = this.gk(z)
    if (gx < 0 || gy < 0 || gz < 0 || gx >= n - 1 || gy >= n - 1 || gz >= n - 1) return -1
    const i = gx | 0, j = gy | 0, k = gz | 0, fx = gx - i, fy = gy - j, fz = gz - k, b = i + n * (j + n * k), n2 = n * n
    const a00 = src[b] + (src[b + 1] - src[b]) * fx, a10 = src[b + n] + (src[b + n + 1] - src[b + n]) * fx
    const a01 = src[b + n2] + (src[b + n2 + 1] - src[b + n2]) * fx, a11 = src[b + n + n2] + (src[b + n + n2 + 1] - src[b + n + n2]) * fx
    const y0 = a00 + (a10 - a00) * fy, y1 = a01 + (a11 - a01) * fy
    return y0 + (y1 - y0) * fz
  }
  sampleC(x, y, z, src, out) {
    const n = this.n, gx = Math.max(0, Math.min(n - 1.001, this.gi(x))), gy = Math.max(0, Math.min(n - 1.001, this.gj(y))), gz = Math.max(0, Math.min(n - 1.001, this.gk(z)))
    const i = gx | 0, j = gy | 0, k = gz | 0, fx = gx - i, fy = gy - j, fz = gz - k
    for (let ch = 0; ch < 3; ch++) {
      const g = (a, b, c) => src[((i + a) + n * ((j + b) + n * (k + c))) * 3 + ch]
      const x00 = g(0, 0, 0) + (g(1, 0, 0) - g(0, 0, 0)) * fx, x10 = g(0, 1, 0) + (g(1, 1, 0) - g(0, 1, 0)) * fx, x01 = g(0, 0, 1) + (g(1, 0, 1) - g(0, 0, 1)) * fx, x11 = g(0, 1, 1) + (g(1, 1, 1) - g(0, 1, 1)) * fx
      const y0 = x00 + (x10 - x00) * fy, y1 = x01 + (x11 - x01) * fy
      out[ch] = y0 + (y1 - y0) * fz
    }
  }
  normalAt(x, y, z, out = new THREE.Vector3()) {
    const e = this.h
    out.set(this.sampleF(x - e, y, z) - this.sampleF(x + e, y, z), this.sampleF(x, y - e, z) - this.sampleF(x, y + e, z), this.sampleF(x, y, z - e) - this.sampleF(x, y, z + e))
    return out.lengthSq() > 1e-12 ? out.normalize() : out.set(0, 1, 0)
  }
  // 視線と粘土・机の当たり
  pick(o, d) {
    const n = this.n, h = this.h, half = this.L / 2
    // 立方体との交差
    let t0 = 0, t1 = 1e9
    const lo = [-half, 0, -half], hi = [half, this.L, half], oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z]
    for (let a = 0; a < 3; a++) {
      if (Math.abs(dd[a]) < 1e-9) { if (oo[a] < lo[a] || oo[a] > hi[a]) { t0 = 1e9; break } continue }
      let ta = (lo[a] - oo[a]) / dd[a], tb = (hi[a] - oo[a]) / dd[a]; if (ta > tb) [ta, tb] = [tb, ta]
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb)
    }
    let res = null
    if (t0 < t1) {
      const step = h * 0.6; let prev = -1, tp = t0
      for (let t = t0; t <= t1; t += step) {
        const v = this.sampleF(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t)
        if (v > 0) {
          let a = tp, b = t
          for (let it = 0; it < 7; it++) { const m = (a + b) / 2; if (this.sampleF(o.x + d.x * m, o.y + d.y * m, o.z + d.z * m) > 0) b = m; else a = m }
          const p = new THREE.Vector3(o.x + d.x * b, o.y + d.y * b, o.z + d.z * b)
          res = { kind: 'clay', p, n: this.normalAt(p.x, p.y, p.z), t: b }; break
        }
        tp = t
      }
    }
    // 机
    if (Math.abs(d.y) > 1e-6) {
      const t = (this.floor - o.y) / d.y
      if (t > 0 && (!res || t < res.t)) {
        const p = new THREE.Vector3(o.x + d.x * t, this.floor, o.z + d.z * t)
        if (Math.abs(p.x) < half && Math.abs(p.z) < half) res = { kind: 'table', p, n: new THREE.Vector3(0, 1, 0), t }
      }
    }
    return res
  }
  // ---- 道具 ----
  // 押す: 球でへこませる（縁をなめらかに・底に指の跡のざらつき）
  opPush(p, n, r) {
    const c = p.clone().addScaledVector(n, r * 0.42)
    const b = this.box(c.x, c.y, c.z, r + 0.2), nn = this.n, f = this.f, k = r * 0.5
    for (let kk = b.k0; kk <= b.k1; kk++) for (let j = b.j0; j <= b.j1; j++) for (let i = b.i0; i <= b.i1; i++) {
      const x = this.px(i), y = this.py(j), z = this.pz(kk), d = Math.hypot(x - c.x, y - c.y, z - c.z)
      if (d > r + 0.2) continue
      const s = d - r + vnoise(x * 7, y * 7, z * 7) * 0.035
      const id = i + nn * (j + nn * kk); f[id] = smin(f[id], s, k)
    }
    this.mark(b); return b
  }
  // 太らせる: 距離場を盛り上げる（押している間ふくらむ）
  opInflate(p, n, r, amt = 0.05) {
    const c = p.clone().addScaledVector(n, -r * 0.1)
    const b = this.box(c.x, c.y, c.z, r * 1.4), nn = this.n, f = this.f, col = this.c
    for (let kk = b.k0; kk <= b.k1; kk++) for (let j = b.j0; j <= b.j1; j++) for (let i = b.i0; i <= b.i1; i++) {
      const x = this.px(i), y = this.py(j), z = this.pz(kk), t = Math.hypot(x - c.x, y - c.y, z - c.z) / r
      if (t >= 1) continue
      const id = i + nn * (j + nn * kk), w = (1 - t * t) ** 2
      const old = f[id]; f[id] = Math.min(old + amt * w, 0.7)
      if (old <= 0 && f[id] > 0) { col[id * 3] = this.color[0]; col[id * 3 + 1] = this.color[1]; col[id * 3 + 2] = this.color[2] }
    }
    this.mark(b); return b
  }
  // なでる: 近くの値の平均へ寄せる
  opSmooth(p, r, amt = 0.6) {
    const b = this.box(p.x, p.y, p.z, r + this.h * 2), nn = this.n, f = this.f, tmp = this._tmp && this._tmp.length >= (b.i1 - b.i0 + 3) * (b.j1 - b.j0 + 3) * (b.k1 - b.k0 + 3) ? this._tmp : (this._tmp = new Float32Array((b.i1 - b.i0 + 3) * (b.j1 - b.j0 + 3) * (b.k1 - b.k0 + 3) + 4096))
    const sx = b.i1 - b.i0 + 3, sy = b.j1 - b.j0 + 3
    for (let k = b.k0 - 1; k <= b.k1 + 1; k++) for (let j = b.j0 - 1; j <= b.j1 + 1; j++) for (let i = b.i0 - 1; i <= b.i1 + 1; i++) {
      const ii = Math.max(0, Math.min(nn - 1, i)), jj = Math.max(0, Math.min(nn - 1, j)), kk = Math.max(0, Math.min(nn - 1, k))
      tmp[(i - b.i0 + 1) + sx * ((j - b.j0 + 1) + sy * (k - b.k0 + 1))] = f[ii + nn * (jj + nn * kk)]
    }
    for (let k = b.k0; k <= b.k1; k++) for (let j = b.j0; j <= b.j1; j++) for (let i = b.i0; i <= b.i1; i++) {
      const x = this.px(i), y = this.py(j), z = this.pz(k), t = Math.hypot(x - p.x, y - p.y, z - p.z) / r
      if (t >= 1) continue
      const li = (i - b.i0 + 1) + sx * ((j - b.j0 + 1) + sy * (k - b.k0 + 1)), w = (1 - t * t) ** 2 * amt
      const avg = (tmp[li] * 2 + tmp[li - 1] + tmp[li + 1] + tmp[li - sx] + tmp[li + sx] + tmp[li - sx * sy] + tmp[li + sx * sy]) / 8
      f[i + nn * (j + nn * k)] = tmp[li] + (avg - tmp[li]) * w
    }
    this.mark(b); return b
  }
  // 色を塗る
  opPaint(p, r, color, amt = 0.55) {
    const b = this.box(p.x, p.y, p.z, r), nn = this.n, col = this.c, f = this.f
    for (let k = b.k0; k <= b.k1; k++) for (let j = b.j0; j <= b.j1; j++) for (let i = b.i0; i <= b.i1; i++) {
      const id = i + nn * (j + nn * k), v = f[id]
      if (v < -this.h * 1.4 || v > 0.5) continue
      const t = Math.hypot(this.px(i) - p.x, this.py(j) - p.y, this.pz(k) - p.z) / r; if (t >= 1) continue
      const w = (1 - t * t) * amt
      col[id * 3] += (color[0] - col[id * 3]) * w; col[id * 3 + 1] += (color[1] - col[id * 3 + 1]) * w; col[id * 3 + 2] += (color[2] - col[id * 3 + 2]) * w
    }
    this.mark(b); return b
  }
  // 足す: 元の状態（snapF）に、a から b へ細くなるカプセルを和集合する（くっつく）
  opAdd(ax, ay, az, bx, by, bz, ra, rb, k = 0.12, color = this.color, fromSnap = true) {
    const nn = this.n, f = this.f, snap = this.snapF, col = this.c, sc = this.snapC
    const R = Math.max(ra, rb) + k + 0.1
    const minx = Math.min(ax, bx) - R, maxx = Math.max(ax, bx) + R, miny = Math.min(ay, by) - R, maxy = Math.max(ay, by) + R, minz = Math.min(az, bz) - R, maxz = Math.max(az, bz) + R
    const i0 = Math.max(0, Math.floor(this.gi(minx))), i1 = Math.min(nn - 1, Math.ceil(this.gi(maxx))), j0 = Math.max(0, Math.floor(this.gj(miny))), j1 = Math.min(nn - 1, Math.ceil(this.gj(maxy))), k0 = Math.max(0, Math.floor(this.gk(minz))), k1 = Math.min(nn - 1, Math.ceil(this.gk(maxz)))
    const abx = bx - ax, aby = by - ay, abz = bz - az, ab2 = abx * abx + aby * aby + abz * abz || 1e-9
    for (let kk = k0; kk <= k1; kk++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = this.px(i), y = this.py(j), z = this.pz(kk)
      let t = ((x - ax) * abx + (y - ay) * aby + (z - az) * abz) / ab2; t = t < 0 ? 0 : t > 1 ? 1 : t
      const d = Math.hypot(x - ax - abx * t, y - ay - aby * t, z - az - abz * t), rr = ra + (rb - ra) * t
      const s = rr - d + vnoise(x * 5, y * 5, z * 5) * 0.025
      const id = i + nn * (j + nn * kk), base = fromSnap ? snap[id] : f[id]
      const nv = Math.min(smax(base, s, k), 0.7); f[id] = nv
      if (s > -0.05 && nv > 0) {
        const w = Math.min(1, (s + 0.05) / 0.08) * (base > 0 ? 0.9 : 1)
        const sr = fromSnap ? sc : col
        col[id * 3] = sr[id * 3] + (color[0] - sr[id * 3]) * w; col[id * 3 + 1] = sr[id * 3 + 1] + (color[1] - sr[id * 3 + 1]) * w; col[id * 3 + 2] = sr[id * 3 + 2] + (color[2] - sr[id * 3 + 2]) * w
      } else if (fromSnap) { col[id * 3] = sc[id * 3]; col[id * 3 + 1] = sc[id * 3 + 1]; col[id * 3 + 2] = sc[id * 3 + 2] }
    }
    const b = { i0, i1, j0, j1, k0, k1 }; this.mark(b); return b
  }
  // 引っ張る/ちぎる: 元の状態を、g0 を中心にした重み付きの移動でゆがめて読む
  opWarp(g0, D, R, tear = false, seed = 0) {
    const nn = this.n, f = this.f, snap = this.snapF, col = this.c, sc = this.snapC
    const pad = R + D.length() + this.h * 2
    const b = this.box(g0.x, g0.y, g0.z, R * 1.01 + this.h)
    // 元の範囲を戻す（前回の変形が R+|D| の外へは出ないので、前回の箱を覆うよう R の範囲だけ）
    const rb = this._wbox ? this._wbox : b
    const ub = { i0: Math.min(b.i0, rb.i0), i1: Math.max(b.i1, rb.i1), j0: Math.min(b.j0, rb.j0), j1: Math.max(b.j1, rb.j1), k0: Math.min(b.k0, rb.k0), k1: Math.max(b.k1, rb.k1) }
    for (let k = ub.k0; k <= ub.k1; k++) for (let j = ub.j0; j <= ub.j1; j++) for (let i = ub.i0; i <= ub.i1; i++) {
      const id = i + nn * (j + nn * k); f[id] = snap[id]; col[id * 3] = sc[id * 3]; col[id * 3 + 1] = sc[id * 3 + 1]; col[id * 3 + 2] = sc[id * 3 + 2]
    }
    this._wbox = b
    const out = [0, 0, 0], dl = D.length()
    // 引きちぎる位置（D の向きに垂直な面）
    const dn = dl > 1e-6 ? D.clone().divideScalar(dl) : new THREE.Vector3(0, 1, 0)
    const snapAt = dl > R * 0.62
    const neckAt = R * 0.34
    for (let k = b.k0; k <= b.k1; k++) for (let j = b.j0; j <= b.j1; j++) for (let i = b.i0; i <= b.i1; i++) {
      const x = this.px(i), y = this.py(j), z = this.pz(k), dd = Math.hypot(x - g0.x, y - g0.y, z - g0.z), t = dd / R
      if (t >= 1) continue
      const w = (1 - t * t) ** 2
      const qx = x - w * D.x, qy = y - w * D.y, qz = z - w * D.z
      const id = i + nn * (j + nn * k)
      let v = this.sampleF(qx, qy, qz, snap)
      if (tear && snapAt) {
        // 首の位置で切る: g0 から D の向きに neckAt の面。ざらつきを付ける
        const along = (x - g0.x) * dn.x + (y - g0.y) * dn.y + (z - g0.z) * dn.z
        const nz = vnoise(x * 9 + seed, y * 9, z * 9) * 0.1 + vnoise(x * 24, y * 24 + seed, z * 24) * 0.04
        const slab = Math.abs(along - (neckAt + dl * 0.35)) - (0.045 + Math.min(0.12, (dl - R * 0.62) * 0.35)) + nz
        v = Math.min(v, slab)
      }
      f[id] = Math.max(-0.7, Math.min(0.7, v))
      this.sampleC(qx, qy, qz, sc, out); col[id * 3] = out[0]; col[id * 3 + 1] = out[1]; col[id * 3 + 2] = out[2]
    }
    this.mark(ub); return ub
  }
  // 引く前(snapF)と同じ量に戻す: 付け根の周りを太らせる/細らせる（押し込み続けると消える・引くと増え続けるのを防ぐ）
  // 重いので毎コマではなく、つかみ直す時と指を離した時だけ
  settle(g0, R) { const b = this.box(g0.x, g0.y, g0.z, R * 1.8 + this.h); this.keepVolume(b, g0, R); this.mark(b) }
  keepVolume(b, g0, R) {
    const nn = this.n, f = this.f, snap = this.snapF, h = this.h, ids = [], ws = [], R2 = R * R * 3.24
    const occ = v => v >= h ? 1 : v <= -h ? 0 : 0.5 + v / (2 * h)
    let want = 0, have = 0
    for (let k = b.k0; k <= b.k1; k++) { const dz = this.pz(k) - g0.z; for (let j = b.j0; j <= b.j1; j++) { const dy = this.py(j) - g0.y; for (let i = b.i0; i <= b.i1; i++) {
      const dx = this.px(i) - g0.x, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= R2) continue
      const id = i + nn * (j + nn * k), a = snap[id], v = f[id]
      if ((a >= h && v >= h + 0.3) || (a <= -h && v <= -h - 0.3)) continue   // 中まで詰まった所・外の空気は量が変わらない
      want += occ(a); have += occ(v); const t = Math.sqrt(d2) / R
      // つかんだ先(真ん中)は動かさず、付け根の周り(t≈1)で太らせる/細らせる
      ids.push(id); ws.push(t < 1 ? 1 - (1 - t * t) ** 2 : (1 - ((t - 1) / 0.8) ** 2) ** 2)
    } } }
    if (Math.abs(have - want) < 0.5) return
    // 区分的に直線なので、ニュートン法で数回
    let c = 0
    for (let it = 0; it < 4; it++) {
      let sum = 0, der = 0
      for (let q = 0; q < ids.length; q++) { const v = f[ids[q]] + c * ws[q]; sum += occ(v); if (v > -h && v < h) der += ws[q] / (2 * h) }
      if (Math.abs(sum - want) < 0.5 || der < 1e-6) break
      c = Math.max(-0.3, Math.min(0.3, c + (want - sum) / der))
    }
    for (let q = 0; q < ids.length; q++) { const id = ids[q]; f[id] = Math.max(-0.7, Math.min(0.7, f[id] + c * ws[q])) }
  }

  // ちぎる: 細くなった首で切り離して、離れた塊を取り出す（取り出した塊はそのまま運べる）
  tearOff(g0, axis, R, gStart) {
    const nn = this.n, f = this.f, col = this.c
    const mid = gStart.clone().add(g0).multiplyScalar(0.5), b = this.box(mid.x, mid.y, mid.z, R * 2.4 + g0.distanceTo(gStart) * 0.5)
    for (let k = b.k0; k <= b.k1; k++) for (let j = b.j0; j <= b.j1; j++) for (let i = b.i0; i <= b.i1; i++) {
      const x = this.px(i), y = this.py(j), z = this.pz(k)
      const dx = x - mid.x, dy = y - mid.y, dz = z - mid.z, along = dx * axis.x + dy * axis.y + dz * axis.z
      const lat = Math.hypot(dx - along * axis.x, dy - along * axis.y, dz - along * axis.z); if (lat > R * 1.5) continue
      const nz = vnoise(x * 9, y * 9, z * 9) * 0.1 + vnoise(x * 24, y * 24, z * 24) * 0.04
      const s = Math.abs(along) - (0.05 + nz * 0.5) + nz * 0.5
      const id = i + nn * (j + nn * k); if (s < f[id]) f[id] = Math.max(-0.7, s)
    }
    // 先端側の連結成分を取り出す
    const seedI = Math.round(this.gi(g0.x)), seedJ = Math.round(this.gj(g0.y)), seedK = Math.round(this.gk(g0.z))
    let seed = -1, bd = 1e9
    for (let dk = -3; dk <= 3; dk++) for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
      const i = seedI + di, j = seedJ + dj, k = seedK + dk; if (i < 1 || j < 1 || k < 1 || i >= nn - 1 || j >= nn - 1 || k >= nn - 1) continue
      const id = i + nn * (j + nn * k); if (f[id] > 0) { const d = di * di + dj * dj + dk * dk; if (d < bd) { bd = d; seed = id } }
    }
    if (seed < 0) return null
    const seen = new Set([seed]), stack = [seed], ids = []
    while (stack.length && ids.length < 60000) {
      const c = stack.pop(); ids.push(c)
      const i = c % nn, j = ((c / nn) | 0) % nn, k = (c / (nn * nn)) | 0
      for (const q of [c - 1, c + 1, c - nn, c + nn, c - nn * nn, c + nn * nn]) { if (q < 0 || q >= f.length || seen.has(q) || f[q] <= 0) continue; if (q === c - 1 && i === 0 || q === c + 1 && i === nn - 1) continue; seen.add(q); stack.push(q) }
    }
    if (seen.size > 40000) return null          // 本体ごとつながっている（切れていない）
    let i0 = nn, i1 = 0, j0 = nn, j1 = 0, k0 = nn, k1 = 0
    for (const c of ids) { const i = c % nn, j = ((c / nn) | 0) % nn, k = (c / (nn * nn)) | 0; if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; if (k < k0) k0 = k; if (k > k1) k1 = k }
    i0 = Math.max(0, i0 - 3); j0 = Math.max(0, j0 - 3); k0 = Math.max(0, k0 - 3); i1 = Math.min(nn - 1, i1 + 3); j1 = Math.min(nn - 1, j1 + 3); k1 = Math.min(nn - 1, k1 + 3)
    const sx = i1 - i0 + 1, sy = j1 - j0 + 1, sz = k1 - k0 + 1, lf = new Float32Array(sx * sy * sz).fill(-0.4), lc = new Uint8Array(sx * sy * sz * 3)
    const inLump = new Set(ids)
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const id = i + nn * (j + nn * k), li = (i - i0) + sx * ((j - j0) + sy * (k - k0))
      lc[li * 3] = col[id * 3]; lc[li * 3 + 1] = col[id * 3 + 1]; lc[li * 3 + 2] = col[id * 3 + 2]
      if (inLump.has(id)) lf[li] = f[id]; else lf[li] = Math.min(f[id], -0.02)
    }
    // 取り出したぶんを元の場所から消す（周りの負の値は残す）
    for (const c of ids) f[c] = -0.15
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const id = i + nn * (j + nn * k); if (f[id] > 0 && !inLump.has(id)) { /* 別の塊は残す */ } }
    this.snapF.set(f); this.snapC.set(col)
    this.mark({ i0, i1, j0, j1, k0, k1 })
    return { i0, i1, j0, j1, k0, k1, sx, sy, sz, lf, lc, last: { i0, i1, j0, j1, k0, k1 } }
  }
  moveLump(L, D) {
    const nn = this.n, f = this.f, col = this.c, snap = this.snapF, sc = this.snapC, h = this.h
    const di = D.x / h, dj = D.y / h, dk = D.z / h
    const nb = { i0: Math.max(0, Math.floor(L.i0 + di) - 1), i1: Math.min(nn - 1, Math.ceil(L.i1 + di) + 1), j0: Math.max(0, Math.floor(L.j0 + dj) - 1), j1: Math.min(nn - 1, Math.ceil(L.j1 + dj) + 1), k0: Math.max(0, Math.floor(L.k0 + dk) - 1), k1: Math.min(nn - 1, Math.ceil(L.k1 + dk) + 1) }
    const ub = { i0: Math.min(nb.i0, L.last.i0), i1: Math.max(nb.i1, L.last.i1), j0: Math.min(nb.j0, L.last.j0), j1: Math.max(nb.j1, L.last.j1), k0: Math.min(nb.k0, L.last.k0), k1: Math.max(nb.k1, L.last.k1) }
    for (let k = ub.k0; k <= ub.k1; k++) for (let j = ub.j0; j <= ub.j1; j++) for (let i = ub.i0; i <= ub.i1; i++) { const id = i + nn * (j + nn * k); f[id] = snap[id]; col[id * 3] = sc[id * 3]; col[id * 3 + 1] = sc[id * 3 + 1]; col[id * 3 + 2] = sc[id * 3 + 2] }
    const sx = L.sx, sy = L.sy, sz = L.sz, lf = L.lf, lc = L.lc
    for (let k = nb.k0; k <= nb.k1; k++) for (let j = nb.j0; j <= nb.j1; j++) for (let i = nb.i0; i <= nb.i1; i++) {
      const fx = i - di - L.i0, fy = j - dj - L.j0, fz = k - dk - L.k0
      if (fx < 0 || fy < 0 || fz < 0 || fx >= sx - 1 || fy >= sy - 1 || fz >= sz - 1) continue
      const a = fx | 0, b = fy | 0, c = fz | 0, tx = fx - a, ty = fy - b, tz = fz - c, base = a + sx * (b + sy * c), sxy = sx * sy
      const v00 = lf[base] + (lf[base + 1] - lf[base]) * tx, v10 = lf[base + sx] + (lf[base + sx + 1] - lf[base + sx]) * tx, v01 = lf[base + sxy] + (lf[base + sxy + 1] - lf[base + sxy]) * tx, v11 = lf[base + sx + sxy] + (lf[base + sx + sxy + 1] - lf[base + sx + sxy]) * tx
      const v = (v00 + (v10 - v00) * ty) + ((v01 + (v11 - v01) * ty) - (v00 + (v10 - v00) * ty)) * tz
      const id = i + nn * (j + nn * k)
      if (v > f[id]) { f[id] = v; const ni = (Math.round(fx) + sx * (Math.round(fy) + sy * Math.round(fz))) * 3; if (v > 0) { col[id * 3] = lc[ni]; col[id * 3 + 1] = lc[ni + 1]; col[id * 3 + 2] = lc[ni + 2] } }
    }
    L.last = nb; this.mark(ub); return ub
  }
  // 切る: 画面の線と視線がつくる面で、厚みのある隙間を開ける（視線方向にすべて貫通）
  opCut(O, dA, dB, thick = 0.07) {
    const nn = this.n, f = this.f
    const nrm = new THREE.Vector3().crossVectors(dA, dB); if (nrm.lengthSq() < 1e-12) return null; nrm.normalize()
    // 端を少しのばす
    const mid = dA.clone().add(dB).multiplyScalar(0.5), ext = dB.clone().sub(dA).multiplyScalar(0.1)
    const A2 = dA.clone().sub(ext).normalize(), B2 = dB.clone().add(ext).normalize()
    const b = { i0: 0, i1: nn - 1, j0: 0, j1: nn - 1, k0: 0, k1: nn - 1 }
    const q = new THREE.Vector3(), cA = new THREE.Vector3(), cB = new THREE.Vector3()
    for (let k = 0; k < nn; k++) for (let j = 0; j < nn; j++) for (let i = 0; i < nn; i++) {
      const id = i + nn * (j + nn * k); if (f[id] < -0.5) continue
      q.set(this.px(i) - O.x, this.py(j) - O.y, this.pz(k) - O.z)
      const dn = q.dot(nrm), len = q.length()
      cA.crossVectors(A2, q); cB.crossVectors(q, B2)
      const wa = cA.dot(nrm), wb = cB.dot(nrm)           // 負なら楔の外
      const out = Math.max(-wa, -wb, 0)
      const nz = vnoise(this.px(i) * 8, this.py(j) * 8, this.pz(k) * 8) * 0.08 + vnoise(this.px(i) * 22, this.py(j) * 22, this.pz(k) * 22) * 0.04
      const s = Math.max(Math.abs(dn) - thick - nz, out)
      if (s < f[id]) f[id] = s
    }
    this.dirtyAll(); return b
  }
  // 目
  addEye(p, n, r, m = 0) { if (this.eyes.filter(e => !e.m === !m).length >= (m ? 4 : 6)) return false; const e = { p: p.clone(), n: n.clone(), r }; if (m) e.m = m; this.eyes.push(e); return true }
}
