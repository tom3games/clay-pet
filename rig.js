// 形から骨組みを作る: 塊に分ける → 距離変換 → 胴体の中心 → 測地線で突起を検出 → 役割を推定 → 骨と重み
import * as THREE from './vendor/three.module.min.js'
import { surfaceNets } from './clay.js?v=18'

// ---- 小さな二分ヒープ ----
class Heap {
  constructor() { this.k = []; this.v = [] }
  get size() { return this.k.length }
  push(key, val) {
    const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val)
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p }
    k[i] = key; v[i] = val
  }
  pop() {
    const k = this.k, v = this.v, rv = v[0], lk = k.pop(), lv = v.pop(); const n = k.length
    if (n) {
      let i = 0
      for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= lk) break; k[i] = k[c]; v[i] = v[c]; i = c }
      k[i] = lk; v[i] = lv
    }
    return rv
  }
}

const NB = []
for (let z = -1; z <= 1; z++) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (x || y || z) NB.push([x, y, z, Math.hypot(x, y, z)])

// 塊のラベル付け（6近傍）
export function labelComponents(clay) {
  const n = clay.n, f = clay.f, N3 = n * n * n, lab = new Int32Array(N3).fill(-1), comps = []
  const stack = new Int32Array(N3)
  for (let s = 0; s < N3; s++) {
    if (f[s] <= 0 || lab[s] >= 0) continue
    const id = comps.length; let sp = 0; stack[sp++] = s; lab[s] = id; let cnt = 0
    const bb = { i0: n, i1: 0, j0: n, j1: 0, k0: n, k1: 0 }
    while (sp) {
      const c = stack[--sp]; cnt++
      const i = c % n, j = ((c / n) | 0) % n, k = (c / (n * n)) | 0
      if (i < bb.i0) bb.i0 = i; if (i > bb.i1) bb.i1 = i; if (j < bb.j0) bb.j0 = j; if (j > bb.j1) bb.j1 = j; if (k < bb.k0) bb.k0 = k; if (k > bb.k1) bb.k1 = k
      if (i > 0 && f[c - 1] > 0 && lab[c - 1] < 0) { lab[c - 1] = id; stack[sp++] = c - 1 }
      if (i < n - 1 && f[c + 1] > 0 && lab[c + 1] < 0) { lab[c + 1] = id; stack[sp++] = c + 1 }
      if (j > 0 && f[c - n] > 0 && lab[c - n] < 0) { lab[c - n] = id; stack[sp++] = c - n }
      if (j < n - 1 && f[c + n] > 0 && lab[c + n] < 0) { lab[c + n] = id; stack[sp++] = c + n }
      if (k > 0 && f[c - n * n] > 0 && lab[c - n * n] < 0) { lab[c - n * n] = id; stack[sp++] = c - n * n }
      if (k < n - 1 && f[c + n * n] > 0 && lab[c + n * n] < 0) { lab[c + n * n] = id; stack[sp++] = c + n * n }
    }
    comps.push({ id, count: cnt, bb })
  }
  return { lab, comps }
}

// 距離変換（3-4-5 に近い 26 近傍チャンファー）。単位は格子
export function distanceTransform(clay) {
  const n = clay.n, f = clay.f, N3 = n * n * n, dt = new Float32Array(N3)
  for (let i = 0; i < N3; i++) dt[i] = f[i] > 0 ? 1e9 : 0
  const fw = NB.filter(o => o[2] < 0 || (o[2] === 0 && o[1] < 0) || (o[2] === 0 && o[1] === 0 && o[0] < 0))
  const bw = NB.filter(o => !fw.includes(o))
  const pass = (list, rev) => {
    const lo = rev ? n - 1 : 0, hi = rev ? -1 : n, st = rev ? -1 : 1
    for (let k = lo; k !== hi; k += st) for (let j = lo; j !== hi; j += st) for (let i = lo; i !== hi; i += st) {
      const c = i + n * (j + n * k); let v = dt[c]; if (v === 0) continue
      for (const o of list) {
        const a = i + o[0], b = j + o[1], d = k + o[2]
        if (a < 0 || b < 0 || d < 0 || a >= n || b >= n || d >= n) { if (o[3] < v) v = o[3] * 0.5 + 0.5; continue }
        const w = dt[a + n * (b + n * d)] + o[3]; if (w < v) v = w
      }
      dt[c] = v
    }
  }
  pass(fw, false); pass(bw, true)
  return dt
}

// 一つの塊から生き物のデータを作る
function analyze(clay, lab, cid, dt, eyes) {
  const n = clay.n, h = clay.h, f = clay.f, N3 = n * n * n
  const ids = []; let maxDT = 0
  for (let c = 0; c < N3; c++) if (lab[c] === cid) { ids.push(c); if (dt[c] > maxDT) maxDT = dt[c] }
  const X = c => clay.px(c % n), Y = c => clay.py(((c / n) | 0) % n), Z = c => clay.pz((c / (n * n)) | 0)
  // 体積・重心・高さ
  let cx = 0, cy = 0, cz = 0, ymin = 1e9, ymax = -1e9
  for (const c of ids) { cx += X(c); cy += Y(c); cz += Z(c); const y = Y(c); if (y < ymin) ymin = y; if (y > ymax) ymax = y }
  const com = new THREE.Vector3(cx / ids.length, cy / ids.length, cz / ids.length)
  const vol = ids.length * h ** 3
  // 胴体の中心 B: 距離変換が大きい所の重心に一番近い点
  let sx = 0, sy = 0, sz = 0, sc = 0
  for (const c of ids) if (dt[c] >= maxDT * 0.86) { sx += X(c); sy += Y(c); sz += Z(c); sc++ }
  sx /= sc; sy /= sc; sz /= sc
  let bi = -1, bd = 1e9
  for (const c of ids) if (dt[c] >= maxDT * 0.86) { const d = (X(c) - sx) ** 2 + (Y(c) - sy) ** 2 + (Z(c) - sz) ** 2; if (d < bd) { bd = d; bi = c } }
  const B = new THREE.Vector3(X(bi), Y(bi), Z(bi)), Rb = Math.max(0.12, (maxDT - 0.5) * h)
  // 測地線（細い所を避ける重み）
  const cost = new Float32Array(N3).fill(1e9), par = new Int32Array(N3).fill(-1), gl = new Float32Array(N3)
  const hp = new Heap(); cost[bi] = 0; hp.push(0, bi)
  while (hp.size) {
    const c = hp.pop()
    const i = c % n, j = ((c / n) | 0) % n, k = (c / (n * n)) | 0, cc = cost[c]
    for (const o of NB) {
      const a = i + o[0], b = j + o[1], d = k + o[2]; if (a < 0 || b < 0 || d < 0 || a >= n || b >= n || d >= n) continue
      const q = a + n * (b + n * d); if (lab[q] !== cid) continue
      const rr = Math.min(1, Math.max(1, dt[q]) / (maxDT * 0.8)), step = o[3] * h
      const nc = cc + step * (1 + 5 * (1 - rr) * (1 - rr))
      if (nc < cost[q]) { cost[q] = nc; par[q] = c; gl[q] = gl[c] + step; hp.push(nc, q) }
    }
  }
  // 突起の検出
  const covered = new Uint8Array(N3), owner = new Int8Array(N3).fill(-1)
  const cover = (p, r, own) => {
    const i0 = Math.max(0, Math.floor(clay.gi(p.x - r))), i1 = Math.min(n - 1, Math.ceil(clay.gi(p.x + r))), j0 = Math.max(0, Math.floor(clay.gj(p.y - r))), j1 = Math.min(n - 1, Math.ceil(clay.gj(p.y + r))), k0 = Math.max(0, Math.floor(clay.gk(p.z - r))), k1 = Math.min(n - 1, Math.ceil(clay.gk(p.z + r)))
    const r2 = r * r
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const q = i + n * (j + n * k); if (lab[q] !== cid) continue
      if ((clay.px(i) - p.x) ** 2 + (clay.py(j) - p.y) ** 2 + (clay.pz(k) - p.z) ** 2 <= r2) { covered[q] = 1; if (own >= 0 && owner[q] < 0) owner[q] = own }
    }
  }
  cover(B, Rb * 1.12, -2)
  for (const c of ids) if (cost[c] >= 1e9) covered[c] = 1
  const bodyZone = c => (X(c) - B.x) ** 2 + (Y(c) - B.y) ** 2 + (Z(c) - B.z) ** 2 < (Rb * 1.12) ** 2
  const minLen = Math.max(0.2, 0.22 * Rb), branches = []
  for (let iter = 0; iter < 40 && branches.length < 10; iter++) {
    let t = -1, tg = 0
    for (const c of ids) if (!covered[c] && gl[c] > tg) { tg = gl[c]; t = c }
    if (t < 0) break
    // 先端から胴体へ戻る
    const path = [t]; let c = t, guard = 0
    while (par[c] >= 0 && !bodyZone(c) && guard++ < 4000) { c = par[c]; path.push(c) }
    // 途中で別の枝に入ったらそこで止める（その枝の枝）
    let cut = path.length, parentBr = -1
    for (let i = 0; i < path.length; i++) {
      const o = owner[path[i]]
      if (o >= 0 && gl[path[i]] > Rb * 1.5) {
        // 親の枝の先のほうに生えている時だけ「枝の枝」。付け根に近いなら胴体からの別の突起
        const pb = branches[o].pts; let bi = 0, bd = 1e9; const px = X(path[i]), py = Y(path[i]), pz = Z(path[i])
        for (let q = 0; q < pb.length; q++) { const dd = (pb[q].x - px) ** 2 + (pb[q].y - py) ** 2 + (pb[q].z - pz) ** 2; if (dd < bd) { bd = dd; bi = q } }
        // 床に届く先（足）は、親の細い所から生えている時だけ枝の枝にする。親の太い所（二つ目の胴）の印に入っただけなら、胴体からの別の足（熊の下半身から出る足）
        const pr = branches[o].rad[bi], near = Math.sqrt(bd) <= Math.max(0.1, pr * 1.5 + 0.04), foot = Y(t) < ymin + 0.08
        if (bi >= 0.4 * (pb.length - 1) && (!foot || near && pr < Rb * 0.5)) { cut = i; parentBr = o; break }
      }
    }
    const pp = path.slice(0, cut)
    let plen = 0
    for (let i = 1; i < pp.length; i++) plen += Math.hypot(X(pp[i]) - X(pp[i - 1]), Y(pp[i]) - Y(pp[i - 1]), Z(pp[i]) - Z(pp[i - 1]))
    // 床に届く先（足）は短めでも拾う（ひよこの短い足が片方だけ消えていた）
    const need = Y(t) < ymin + 0.08 ? minLen * 0.8 : minLen
    if (pp.length < 3 || plen < need) { cover(new THREE.Vector3(X(t), Y(t), Z(t)), Math.max(0.12, dt[t] * h * 2.2), -3); covered[t] = 1; continue }
    const bid = branches.length
    // 点列（先端 → 付け根）を反転して 付け根 → 先端 に
    let pts = pp.map(q => new THREE.Vector3(X(q), Y(q), Z(q))).reverse()
    const rad = pp.map(q => Math.max(1, dt[q] - 0.5) * h).reverse()
    // 平滑化
    for (let r2 = 0; r2 < 3; r2++) pts = pts.map((p, i) => (i === 0 || i === pts.length - 1) ? p : p.clone().multiplyScalar(0.5).addScaledVector(pts[i - 1], 0.25).addScaledVector(pts[i + 1], 0.25))
    branches.push({ id: bid, pts, rad, parentBr, parentPt: parentBr >= 0 ? null : -1, tipCell: t })
    for (let i = 0; i < pts.length; i++) cover(pts[i], Math.max(0.1, rad[i] * 1.5 + 0.04), bid)
    for (const q of pp) covered[q] = 1
  }
  return { ids, com, vol, ymin, ymax, B, Rb, maxDT, branches, X, Y, Z, bi }
}

function pathLen(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += pts[i].distanceTo(pts[i - 1]); return L }
function resample(pts, m) { // m+1 個の点を等間隔に
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]))
  const total = cum[cum.length - 1], out = []
  for (let k = 0; k <= m; k++) {
    const s = total * k / m; let i = 1; while (i < cum.length - 1 && cum[i] < s) i++
    const a = pts[i - 1], b = pts[i], seg = cum[i] - cum[i - 1] || 1e-9, t = Math.min(1, Math.max(0, (s - cum[i - 1]) / seg))
    out.push(a.clone().lerp(b, t))
  }
  return out
}

// 役割の推定。ここでわざと「合理的に間違える」: 低い突起は横向きでも足になる
function classify(a, floor, eyes) {
  const B = a.B, H = Math.max(0.3, a.ymax - floor)
  // 前を決める
  let fwd = new THREE.Vector3(0, 0, 0)
  for (const e of eyes) fwd.add(new THREE.Vector3(e.n.x, 0, e.n.z))
  let how = 'eyes'
  if (fwd.length() < 0.35) {
    // 体の長い向き
    let mx = 0, mz = 0, n = 0; for (const c of a.ids) { mx += a.X(c); mz += a.Z(c); n++ } mx /= n; mz /= n
    let sxx = 0, szz = 0, sxz = 0; for (const c of a.ids) { const dx = a.X(c) - mx, dz = a.Z(c) - mz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz }
    const tr = sxx + szz, det = sxx * szz - sxz * sxz, disc = Math.sqrt(Math.max(0, tr * tr / 4 - det)), l1 = tr / 2 + disc, l2 = Math.max(1e-9, tr / 2 - disc)
    if (l1 / l2 > 1.5) {
      const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz); fwd.set(Math.cos(ang), 0, Math.sin(ang)); how = 'pca'
      // 上向きの突起がある側を前に
      let s = 0; for (const b of a.branches) { const d = b.pts[b.pts.length - 1].clone().sub(B); if (d.y > 0.5 * d.length()) s += d.dot(fwd) }
      if (s < 0) fwd.negate()
    } else { fwd.set(0, 0, 1); how = 'default' }
  }
  fwd.y = 0; fwd.normalize()
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), fwd).normalize()
  const info = a.branches.filter(b => b.parentBr < 0).map(b => {
    const tip = b.pts[b.pts.length - 1], d = tip.clone().sub(B), len = pathLen(b.pts)
    const dir = d.clone().normalize(), root = b.pts[0].clone().sub(B).normalize()
    return { b, tip, len, dir, fx: dir.dot(fwd), rx: dir.dot(right), uy: dir.y, th: tip.y - floor, role: 'other', rootDir: root, meanR: b.rad.reduce((s, v) => s + v, 0) / b.rad.length }
  })
  const lowTip = i => i.th < Math.max(0.3, 0.3 * H)
  // 頭: 上向きで一番高い
  const ups = info.filter(i => i.uy > 0.55).sort((p, q) => q.tip.y - p.tip.y)
  if (ups.length) { ups[0].role = ups[0].len > 0.6 ? 'neck' : 'head'; for (let k = 1; k < ups.length; k++) ups[k].role = 'feeler' }
  // 足候補
  let legs = info.filter(i => i.role === 'other' && lowTip(i) && i.uy < 0.55)
  // 尻尾: 足が3本以上あり、真後ろに低く伸びる1本
  if (legs.length >= 3) {
    // 先が床から浮いて後ろへ伸びる物も尻尾（頭が一番太い恐竜は、胴の中心が高く尻尾が下向きに見える）
    const back = legs.filter(i => i.fx < -0.7 && (Math.abs(i.uy) < 0.4 || i.th > 0.25 && i.uy > -0.75)).sort((p, q) => q.len - p.len)[0]
    if (back) { back.role = 'tail'; legs = legs.filter(i => i !== back) }
  }
  for (const l of legs) l.role = 'leg'
  const rest = info.filter(i => i.role === 'other')
  // 尻尾: 足以外で一番後ろ向き
  const tails = rest.filter(i => i.fx < -0.45).sort((p, q) => q.len - p.len)
  if (tails.length && !info.some(i => i.role === 'tail')) tails[0].role = 'tail'
  for (const i of info) if (i.role === 'other') i.role = Math.abs(i.rx) > 0.35 ? 'arm' : (i.fx > 0.5 ? 'head' : 'feeler')
  return { fwd, right, info, how, H }
}

// 全部をまとめて SkinnedMesh を作る
export function rigClay(clay, opts = {}) {
  const n = clay.n, h = clay.h, floor = clay.floor
  const { lab, comps } = labelComponents(clay)
  const dt = distanceTransform(clay)
  const minVox = opts.minVox || 70
  let list = comps.filter(c => c.count >= minVox).sort((p, q) => q.count - p.count).slice(0, opts.maxCreatures || 4)
  if (!list.length && comps.length) list = [comps.sort((p, q) => q.count - p.count)[0]]
  const out = { creatures: [], dropped: comps.length - list.length, components: comps.length }
  for (const comp of list) {
    const a = analyze(clay, lab, comp.id, dt, [])
    // 目をこの塊に割り当てる（表面に近い塊）
    const eyes = clay.eyes.filter(e => {
      const gi = Math.round(clay.gi(e.p.x - e.n.x * 0.04)), gj = Math.round(clay.gj(e.p.y - e.n.y * 0.04)), gk = Math.round(clay.gk(e.p.z - e.n.z * 0.04))
      for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++) for (let dk = -2; dk <= 2; dk++) {
        const i = gi + di, j = gj + dj, k = gk + dk; if (i < 0 || j < 0 || k < 0 || i >= n || j >= n || k >= n) continue
        if (lab[i + n * (j + n * k)] === comp.id) return true
      }
      return false
    })
    const cl = classify(a, floor, eyes)
    out.creatures.push(buildCreature(clay, lab, comp.id, a, cl, eyes, opts))
  }
  return out
}

function buildCreature(clay, lab, cid, a, cl, eyes, opts) {
  const n = clay.n, floor = clay.floor
  const { B, Rb } = a
  // ---- 骨 ----
  const bones = [], chains = []
  const root = { name: 'root', parent: -1, pos: B.clone(), kind: 'root' }; bones.push(root)
  const belly = { name: 'belly', parent: 0, pos: B.clone(), kind: 'belly' }; bones.push(belly)
  const brChain = new Map()
  const order = [...cl.info, ...a.branches.filter(b => b.parentBr >= 0).map(b => ({ b, role: 'feeler', sec: true }))]
  for (const inf of order) {
    const b = inf.b, len = pathLen(b.pts); let pts0 = b.pts
    // 足の先は丸い端の中心まで戻す
    const tipR = Math.max(...b.rad.slice(Math.floor(b.rad.length * 0.6)))
    const trim = Math.min(tipR * 0.8, len * 0.3)
    let acc = 0, k = pts0.length - 1
    while (k > 1 && acc < trim) { acc += pts0[k].distanceTo(pts0[k - 1]); k-- }
    pts0 = pts0.slice(0, k + 1)
    const L = pathLen(pts0)
    const role = inf.role
    // 鼻・口元・ほっぺのような小さなふくらみは骨にしない（揺れると顔ごとぐらつく）。足と横の腕（ひよこの羽）は短くても残す
    if (role !== 'leg' && role !== 'arm' && L < Math.max(0.16, 0.3 * Rb)) continue
    const nb = L < 0.55 ? 2 : L < 1.3 ? 3 : 4
    const pts = resample(pts0, nb)
    let parentBone = 0
    if (inf.sec) {
      const pc = brChain.get(b.parentBr)
      if (pc) { let bi = 0, bd = 1e9; for (let i = 0; i < pc.pts.length - 1; i++) { const d = pc.pts[i].distanceTo(pts[0]); if (d < bd) { bd = d; bi = i } } parentBone = pc.bones[bi] } else continue
    }
    const ch = { id: chains.length, role, bones: [], pts, len: L, tipR, meanR: b.rad.reduce((s, v) => s + v, 0) / b.rad.length, parentBone, sec: !!inf.sec }
    for (let i = 0; i < nb; i++) {
      const bi = bones.length
      bones.push({ name: role + chains.length + '_' + i, parent: i === 0 ? parentBone : bi - 1, pos: pts[i].clone(), kind: role, chain: ch.id, idx: i })
      ch.bones.push(bi)
    }
    ch.dir = pts[nb].clone().sub(B).normalize(); ch.fx = ch.dir.dot(cl.fwd); ch.rx = ch.dir.dot(cl.right); ch.uy = ch.dir.y
    ch.az = Math.atan2(ch.dir.dot(cl.right), ch.dir.dot(cl.fwd))
    ch.tip = pts[nb].clone()
    ch.attach = pts[0].clone()
    ch.volume = Math.PI * ch.meanR ** 2 * L
    chains.push(ch); brChain.set(b.id, ch)
  }
  // ---- 可動域: 足の置き方 ----
  const legs = chains.filter(c => c.role === 'leg'), tail = chains.filter(c => c.role === 'tail').sort((p, q) => q.len - p.len)[0] || null
  for (const l of legs) { l.foot = new THREE.Vector3(l.tip.x, floor + Math.max(0.03, l.tipR * 0.9), l.tip.z) }
  // 立った時の持ち上げ量
  let lift = 99
  for (const l of legs) {
    const hip = l.pts[0], len = l.len * 0.94
    const hz = Math.hypot(hip.x - l.foot.x, hip.z - l.foot.z)
    const dy = Math.sqrt(Math.max(0, len * len - hz * hz)) - (hip.y - l.foot.y)
    lift = Math.min(lift, dy)
  }
  if (!legs.length) lift = 0
  lift = Math.max(0, Math.min(lift, Rb * 0.9))
  // 動き方
  let mode = 'walk'
  const nLeg = legs.length
  if (nLeg === 0) mode = chains.length >= 1 ? 'crawl' : 'roll'
  else if (nLeg === 1) mode = 'hop'
  // 脚の左右比・長さの差
  const lenMean = nLeg ? legs.reduce((s, l) => s + l.len, 0) / nLeg : 0
  const lenSd = nLeg ? Math.sqrt(legs.reduce((s, l) => s + (l.len - lenMean) ** 2, 0) / nLeg) / (lenMean || 1) : 0
  let side = 0; for (const l of legs) side += (l.rx > 0 ? 1 : -1) * l.len
  const sideBias = nLeg ? side / (lenMean * nLeg || 1) : 0
  // 重心の偏り（足で作る多角形の中心との差）
  let fcx = 0, fcz = 0; for (const l of legs) { fcx += l.foot.x; fcz += l.foot.z }
  if (nLeg) { fcx /= nLeg; fcz /= nLeg }
  let supR = 0.05; for (const l of legs) supR = Math.max(supR, Math.hypot(l.foot.x - fcx, l.foot.z - fcz))
  const comOff = nLeg ? Math.hypot(a.com.x - fcx, a.com.z - fcz) : 0
  const head = chains.find(c => c.role === 'head' || c.role === 'neck') || null
  const tailMass = tail ? tail.volume / a.vol : 0
  const data = {
    floor, B, Rb, H: a.ymax - floor, vol: a.vol, com: a.com, fwd: cl.fwd, right: cl.right, how: cl.how, mode, lift,
    bones, chains, legs, tail, head, nLeg, lenMean, lenSd, sideBias, supR, comOff, fc: new THREE.Vector3(fcx, 0, fcz), tailMass,
    counts: { leg: nLeg, arm: chains.filter(c => c.role === 'arm').length, tail: tail ? 1 : 0, neck: chains.filter(c => c.role === 'neck').length, head: chains.filter(c => c.role === 'head').length, feeler: chains.filter(c => c.role === 'feeler').length },
    chainsTotal: chains.length, branchesFound: a.branches.length, eyesN: eyes.length,
  }
  // ---- メッシュ ----
  const sub = { n, f: new Float32Array(clay.f.length), c: clay.c, h: clay.h, L: clay.L }
  for (let i = 0; i < sub.f.length; i++) sub.f[i] = lab[i] === cid || clay.f[i] <= 0 ? clay.f[i] : -1 // 外側の値を捨てると表面が階段になる
  // 机に触れている面は床に合わせる
  const r = surfaceNets(sub, 0, 0, 0, n, n, n)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(r.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(r.nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(r.col, 3))
  geo.setIndex(new THREE.BufferAttribute(r.idx, 1))
  // 重み
  const nv = r.nv, si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), nbn = bones.length
  const segA = bones.map(b => b.pos), segB = bones.map((b, i) => {
    if (b.kind === 'root' || b.kind === 'belly') return b.pos
    const ch = chains[b.chain]; return ch.pts[b.idx + 1]
  })
  const rad = bones.map((b, i) => b.kind === 'root' || b.kind === 'belly' ? Rb : Math.max(0.05, chains[b.chain].meanR))
  const tmp = new THREE.Vector3(), ab = new THREE.Vector3(), w = new Float32Array(nbn)
  let W = new Float32Array(nv * nbn)
  const P = r.pos
  for (let v = 0; v < nv; v++) {
    const px = P[v * 3], py = P[v * 3 + 1], pz = P[v * 3 + 2]
    for (let bI = 0; bI < nbn; bI++) {
      let d
      if (bI < 2) d = Math.max(0, Math.hypot(px - B.x, py - B.y, pz - B.z) - Rb * 0.55)
      else {
        const A = segA[bI], Bp = segB[bI]; ab.copy(Bp).sub(A); const l2 = ab.lengthSq() || 1e-9
        const t0 = ((px - A.x) * ab.x + (py - A.y) * ab.y + (pz - A.z) * ab.z) / l2, t = Math.max(0, Math.min(1, t0))
        d = Math.hypot(px - A.x - ab.x * t, py - A.y - ab.y * t, pz - A.z - ab.z * t)
        d = Math.max(0, d - rad[bI] * 0.5)
        // 付け根より胴体側（t<0）は急に弱める。手足が動いても胴体と顔が引っぱられないように
        if (t0 < 0 && bones[bI].idx === 0) d += -t0 * Math.sqrt(l2) * 1.2
      }
      w[bI] = 1 / Math.pow(d + 0.035, 4)
    }
    // 一番強い骨と、その親・子だけに絞る（離れた枝に引っぱられない）。境目は後で周りとなじませる
    let best = 0; for (let bI = 1; bI < nbn; bI++) if (w[bI] > w[best]) best = bI
    const pb = bones[best].parent
    let tot = 0
    for (let bI = 0; bI < nbn; bI++) { const ok = bI === best || bI === pb || bones[bI].parent === best || (best <= 1 || pb <= 1) && bI <= 1; if (!ok) w[bI] = 0; tot += w[bI] }
    for (let bI = 0; bI < nbn; bI++) W[v * nbn + bI] = w[bI] / tot
  }
  // 重みを面のつながりに沿ってならす（急な切り替えで境目がギザギザに裂けないように）
  {
    const idx = r.idx, nb = Array.from({ length: nv }, () => new Set())
    for (let i = 0; i < idx.length; i += 3) { const a = idx[i], b = idx[i + 1], c = idx[i + 2]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b) }
    const N = nb.map(s => [...s])
    let W2 = new Float32Array(W.length)
    for (let it = 0; it < 6; it++) {
      for (let v = 0; v < nv; v++) {
        const o = v * nbn, nn = N[v], k = nn.length
        for (let bI = 0; bI < nbn; bI++) { let s = 0; for (let j = 0; j < k; j++) s += W[nn[j] * nbn + bI]; W2[o + bI] = k ? W[o + bI] * 0.5 + s / k * 0.5 : W[o + bI] }
      }
      const t = W; W = W2; W2 = t
    }
  }
  for (let v = 0; v < nv; v++) {
    for (let bI = 0; bI < nbn; bI++) w[bI] = W[v * nbn + bI]
    // 上位4つ
    let tot = 0; const top = [-1, -1, -1, -1]
    for (let q = 0; q < 4; q++) { let bm = -1, bw = 0; for (let bI = 0; bI < nbn; bI++) if (w[bI] > bw && !top.includes(bI)) { bw = w[bI]; bm = bI } top[q] = bm; if (bm >= 0) tot += bw }
    for (let q = 0; q < 4; q++) { si[v * 4 + q] = top[q] < 0 ? 0 : top[q]; sw[v * 4 + q] = top[q] < 0 ? 0 : w[top[q]] / tot }
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4))
  // 床に合わせる検査用の点（体の外周から 300 個）
  const stride = Math.max(1, Math.floor(nv / 300)), samp = []
  for (let v = 0; v < nv; v += stride) samp.push(v)
  data.sampleIdx = samp
  return { data, geometry: geo, eyes, skin: { si, sw }, nv }
}
