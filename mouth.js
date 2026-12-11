// 口: 貼る場所は目と同じ。形は4つ（たらこ唇・すきっ歯・しゃくれ・べろ出し）。鳴くと開き、ふだんはもぐもぐする
import * as THREE from './vendor/three.module.min.js'

export const MOUTHS = 4
const mat = (color, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness })
const MAT = {}, m = (k, c, r) => MAT[k] || (MAT[k] = mat(c, r))
const LIP = () => m('lip', 0xd0626a, 0.42), SKIN = () => m('skin', 0x8f4c38, 0.75), HOLE = () => m('hole', 0x3a1519, 0.9), TOOTH = () => m('tooth', 0xf3e7c4, 0.35), TONGUE = () => m('tongue', 0xe58490, 0.4)
// 横へ行くほど奥へ: 丸い体に沿わせる
const bend = x => -0.1 * x * x
const tube = (pts, r, mt) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, bend(x)))), 28, r, 10), mt)
const cap = (x, y, r, mt) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mt); o.position.set(x, y, bend(x)); return o }
const blob = (x, y, z, sx, sy, sz, mt, rz = 0) => { const o = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), mt); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.z = rz; return o }
const lip = (pts, r, mt) => { const g = new THREE.Group(), a = pts[0], b = pts[pts.length - 1]; g.add(tube(pts, r, mt), cap(a[0], a[1], r, mt), cap(b[0], b[1], r, mt)); return g }

export function makeMouth(r, type) {
  const g = new THREE.Group(), q = new THREE.Group(); g.add(q); q.scale.setScalar(r)
  const hole = blob(0, 0, -0.1, 1.45, 0.5, 0.2, HOLE()), up = new THREE.Group(), dn = new THREE.Group(), tongue = new THREE.Group(); q.add(hole, up, dn, tongue)
  if (type === 1) { // たらこ唇
    up.add(lip([[-1.5, 0], [-0.8, 0.28], [-0.25, 0.42], [0, 0.3], [0.25, 0.42], [0.8, 0.26], [1.5, 0.05]], 0.36, LIP())); dn.add(lip([[-1.45, -0.05], [-0.7, -0.3], [0, -0.36], [0.75, -0.3], [1.45, 0]], 0.42, LIP()))
    up.add(blob(0.32, 0.02, 0.1, 0.2, 0.26, 0.14, TOOTH(), -0.12))
  } else if (type === 2) { // すきっ歯でにやけ
    hole.scale.set(1.75, 0.6, 0.2); up.add(lip([[-2, 0.36], [-1, 0.1], [0, 0.02], [1, 0.12], [2, 0.5]], 0.16, SKIN())); dn.add(lip([[-2, 0.34], [-1.1, -0.28], [0, -0.5], [1.1, -0.22], [2, 0.48]], 0.2, SKIN()))
    for (const [x, y, w, h, a] of [[-1.15, -0.04, 0.24, 0.2, 0.25], [-0.62, -0.14, 0.29, 0.34, -0.1], [0.12, -0.12, 0.33, 0.4, 0.14], [1.12, 0, 0.22, 0.24, -0.3]]) up.add(blob(x, y, 0.08 + bend(x), w, h, 0.16, TOOTH(), a))
    dn.add(blob(0.72, -0.2, 0.06, 0.2, 0.22, 0.14, TOOTH(), 0.2))
  } else if (type === 3) { // への字のしゃくれ
    hole.scale.set(1.2, 0.3, 0.16); up.add(lip([[-1.6, -0.5], [-0.8, 0.05], [0, 0.24], [0.8, 0.1], [1.6, -0.42]], 0.17, SKIN())); dn.add(lip([[-1.5, -0.55], [-0.7, -0.28], [0, -0.18], [0.7, -0.26], [1.5, -0.5]], 0.36, m('chin', 0xc07b5c, 0.8)))
    dn.add(blob(-0.72, 0.1, 0.24, 0.17, 0.42, 0.14, TOOTH(), 0.12), blob(0.66, 0.04, 0.24, 0.2, 0.36, 0.14, TOOTH(), -0.22))
  } else { // べろ
    hole.scale.set(1.0, 0.6, 0.2); up.add(lip([[-1.25, 0.1], [-0.6, 0.4], [0, 0.46], [0.6, 0.38], [1.25, 0.02]], 0.22, LIP())); dn.add(lip([[-1.25, 0.08], [-0.6, -0.36], [0, -0.46], [0.6, -0.38], [1.25, 0]], 0.24, LIP()))
    tongue.position.set(0.25, -0.1, 0.12); tongue.add(blob(0, -0.35, 0.1, 0.5, 0.55, 0.17, TONGUE()), blob(0.08, -0.95, 0.18, 0.47, 0.6, 0.17, TONGUE()), blob(0.05, -0.75, 0.33, 0.05, 0.6, 0.04, m('line', 0xc45f6e, 0.5)), blob(0.2, -1.62, 0.2, 0.1, 0.16, 0.1, m('drool', 0xcfe8ee, 0.1)))
    up.add(blob(-0.35, 0.16, 0.12, 0.2, 0.22, 0.13, TOOTH(), 0.15))
  }
  q.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true } })
  g.userData = { mouth: type, hole, up, dn, tongue, hy: hole.scale.y, r, gape: 0 }
  poseMouth(g, 0.2, 0); return g
}
// gape: 0 閉じる〜1 大きく開く
export function poseMouth(g, gape, t) {
  const u = g.userData, chew = Math.sin(t * 2.6) * 0.05, y = gape * 0.55
  u.up.position.y = y * 0.5; u.dn.position.set(chew, -y * 0.7, 0); u.dn.rotation.z = chew * 0.6; u.up.rotation.z = -chew * 0.3
  u.hole.scale.y = u.hy * (0.55 + gape * 1.5); u.hole.position.y = -y * 0.1
  u.tongue.rotation.z = Math.sin(t * 3.1) * 0.22; u.tongue.scale.y = 1 + Math.sin(t * 4.3) * 0.08 + gape * 0.35; u.tongue.position.y = -0.1 - y * 0.5
}
// 面の向きに合わせ、上下はまっすぐに
export function mouthQuat(n) {
  const z = n.clone().normalize(), up = Math.abs(z.y) > 0.95 ? new THREE.Vector3(0, 0, -Math.sign(z.y)) : new THREE.Vector3(0, 1, 0), x = up.cross(z).normalize(), y = z.clone().cross(x)
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
}
