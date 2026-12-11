// 図鑑の引き継ぎ（ウェブ → アプリ）。ウェブは預けてコードを出す、アプリはコードで受け取る
const u8b = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s) }
const b8u = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
export async function send(api, Store, nameOf) {
  const pets = []
  for (const m of Store.list()) {
    const b = await Store.body(m.id); if (!b) continue
    // 自動で付いた特別な名前は、その子の名前として持っていく
    pets.push({ m: { hash: m.hash, at: m.at, seed: m.seed, nm: m.nm[0] < 0 ? [0, 0] : m.nm, call: m.nm[0] < 0 ? nameOf(m) : m.call || '', voices: m.voices, legs: m.legs, scene: m.scene, img: m.img, love: m.love || 0 }, b: { n: b.n, f: u8b(b.f), c: u8b(b.c), eyes: b.eyes } })
  }
  if (!pets.length) throw new Error('empty')
  const r = await fetch(api + '/box', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ v: 1, pets }) })
  if (!r.ok) throw new Error(r.status === 413 ? 'big' : r.status === 429 ? 'slow' : 'net')
  return (await r.json()).code
}
// 読みまちがえやすい字は使っていない。小文字・空白・ハイフン・全角でも受け付ける
export const tidy = s => s.normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '')
// 届いた中身の検査。形の違う子が1匹でも混ざると図鑑や声作りが止まるので、その子だけ捨てる
const num = (v, a, b) => typeof v === 'number' && v >= a && v <= b, int = (v, a, b) => Number.isInteger(v) && num(v, a, b), vec = (a, l) => Array.isArray(a) && a.length === 3 && a.every(v => num(v, -l, l))
const FILTERS = ['lowpass', 'highpass', 'bandpass', 'peaking', 'lowshelf', 'highshelf', 'notch']
function check(p, KINDS, BASES, MOUTHS) {
  const { m, b } = p
  if (!/^[a-z0-9]{4,24}$/.test(m.hash) || !num(m.at, 1e12, Date.now() + 864e5) || !int(m.seed, 0, 4294967295) || !KINDS.includes(m.scene) || !int(m.nm[0], 0, 13) || !int(m.nm[1], 0, 9) || m.nm.length !== 2) return null
  if (!Array.isArray(m.voices) || !m.voices.length || m.voices.length > 40 || !m.voices.every(v => int(v.a, 0, BASES - 1) && num(v.rate, 0.1, 5) && (!v.f || (FILTERS.includes(v.f[0]) && v.f.slice(1).every(x => num(x, -50, 20000)))) && Array.isArray(v.syl) && v.syl.length && v.syl.length < 12 && v.syl.every(s => int(s.v, 0, BASES - 1) && num(s.t, 0, 5) && num(s.m, 0.1, 5) && num(s.g, 0.1, 5) && num(s.len, 0.01, 5)))) return null
  if (typeof m.img !== 'string' || !/^(data:image\/jpeg;base64,[A-Za-z0-9+/]+=*)?$/.test(m.img)) return null
  if (![64, 72].includes(b.n) || !Array.isArray(b.eyes) || b.eyes.length > 10 || !b.eyes.every(e => vec(e.p, 5) && vec(e.n, 1.01) && num(e.r, 0.02, 0.5) && int(e.m, 0, MOUTHS))) return null
  const f = b8u(b.f), c = b8u(b.c); let n = 0, on = 0, k = 0
  for (let i = 0; i + 1 < f.length; i += 2) { n += f[i + 1]; if (f[i]) on += f[i + 1] }
  for (let i = 0; i + 3 < c.length; i += 4) k += c[i + 3]
  if (n !== b.n ** 3 || k !== on || !on || f.length % 2 || c.length % 4) return null
  return { m: { hash: m.hash, at: m.at, seed: m.seed, nm: m.nm, call: String(m.call || '').slice(0, 10), voices: m.voices, legs: int(m.legs, 0, 60) ? m.legs : 0, scene: m.scene, img: m.img, love: num(m.love, 0, 1e6) ? m.love : 0, seen: Date.now() }, b: { n: b.n, f, c, eyes: b.eyes } }
}
// 返り値: 新しく増えた数。もういる子（同じ形）は増やさない
export async function receive(api, Store, code, ...K) {
  const r = await fetch(api + '/box/' + code); if (!r.ok) throw new Error(r.status === 404 ? 'none' : r.status === 429 ? 'slow' : 'net')
  const d = await r.json(), have = new Set(Store.list().map(m => m.hash)); let n = 0
  for (const p of Array.isArray(d.pets) ? d.pets.slice(0, 300) : []) { let q = null; try { q = check(p, ...K) } catch (e) {} if (!q || have.has(q.m.hash)) continue; have.add(q.m.hash); await Store.add(q.m, q.b); n++ }
  return n
}
