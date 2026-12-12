// 図鑑の保存（端末の中だけ）。IndexedDB が使えない時は、開いている間だけ覚える
let db = null, mem = null
const meta = new Map(), bodies = new Map()
const req = r => new Promise((ok, ng) => { r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error) })
const st = (name, mode) => db.transaction(name, mode).objectStore(name)
export const ready = (async () => {
  try {
    const o = indexedDB.open('claypet', 1)
    o.onupgradeneeded = () => { o.result.createObjectStore('pets', { keyPath: 'id' }); o.result.createObjectStore('body', { keyPath: 'id' }) }
    db = await Promise.race([req(o), new Promise((_, ng) => setTimeout(() => ng(new Error('idb timeout')), 4000))])
    for (const m of await req(st('pets', 'readonly').getAll())) meta.set(m.id, m)
  } catch (e) { db = null; mem = true }
})()
export const list = () => [...meta.values()].sort((a, b) => a.no - b.no)
export const get = id => meta.get(id)
export const volatile = () => !!mem
export async function body(id) { if (bodies.has(id)) return bodies.get(id); return db ? req(st('body', 'readonly').get(id)) : null }
export async function add(m, b) {
  m.no = list().reduce((n, x) => Math.max(n, x.no), 0) + 1; m.id = 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36)
  meta.set(m.id, m); b.id = m.id
  try { if (!db) throw 0; await req(st('body', 'readwrite').put(b)); await req(st('pets', 'readwrite').put(m)) } catch (e) { bodies.set(m.id, b) }
  return m
}
export async function save(m) { if (!meta.has(m.id)) return; meta.set(m.id, m); try { if (db) await req(st('pets', 'readwrite').put(m)) } catch (e) {} }
// 体を差し替える（遊び場で色を塗った時）
export async function setBody(id, b) { if (!meta.has(id)) return; b.id = id; try { if (!db) throw 0; await req(st('body', 'readwrite').put(b)); bodies.delete(id) } catch (e) { bodies.set(id, b) } }
export async function remove(id) { meta.delete(id); bodies.delete(id); try { if (db) { await req(st('pets', 'readwrite').delete(id)); await req(st('body', 'readwrite').delete(id)) } } catch (e) {} }

// ---- 粘土を小さくたたむ（表面のまわりだけ残し、同じ値の続きをまとめる） ----
const BAND = 0.25
export function pack(clay) {
  const N = clay.n ** 3, F = [], C = []
  let pv = null, run = 0, pc = -1, cr = 0
  const pf = () => { if (run) F.push(pv, run) }, pC = () => { if (cr) C.push(pc >> 16, pc >> 8 & 255, pc & 255, cr) }
  for (let i = 0; i < N; i++) {
    const v = Math.max(0, Math.min(254, Math.round(clay.f[i] / BAND * 127) + 127))
    if (v === pv && run < 255) run++; else { pf(); pv = v; run = 1 }
    if (v > 0) { const c = clay.c[i * 3] << 16 | clay.c[i * 3 + 1] << 8 | clay.c[i * 3 + 2]; if (c === pc && cr < 255) cr++; else { pC(); pc = c; cr = 1 } }
  }
  pf(); pC()
  return { n: clay.n, f: Uint8Array.from(F), c: Uint8Array.from(C), eyes: clay.eyes.map(e => ({ p: e.p.toArray(), n: e.n.toArray(), r: e.r, m: e.m || 0 })) }
}
export function unpack(b, clay, THREE) {
  let i = 0; for (let q = 0; q < b.f.length; q += 2) { const v = b.f[q] === 0 ? -1 : (b.f[q] - 127) / 127 * BAND; for (let k = b.f[q + 1]; k > 0; k--) clay.f[i++] = v }
  let q = 0, left = b.c[3]
  for (i = 0; i < clay.f.length; i++) if (clay.f[i] > -0.999) { if (left === 0) { q += 4; left = b.c[q + 3] } clay.c[i * 3] = b.c[q]; clay.c[i * 3 + 1] = b.c[q + 1]; clay.c[i * 3 + 2] = b.c[q + 2]; left-- }
  clay.eyes = b.eyes.map(e => ({ p: new THREE.Vector3().fromArray(e.p), n: new THREE.Vector3().fromArray(e.n), r: e.r, m: e.m || 0 }))
  return clay
}
export function hash(b) { let h = 2166136261; const eat = v => { h = Math.imul(h ^ v, 16777619) }; b.f.forEach(eat); b.c.forEach(eat); for (const e of b.eyes) for (const v of e.m ? [...e.p, ...e.n, e.r, e.m] : [...e.p, ...e.n, e.r]) eat(Math.round(v * 1000)); return (h >>> 0).toString(36) + b.f.length.toString(36) }
