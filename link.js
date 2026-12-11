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
// 返り値: 新しく増えた数。もういる子（同じ形）は増やさない
export async function receive(api, Store, code) {
  const r = await fetch(api + '/box/' + code); if (!r.ok) throw new Error(r.status === 404 ? 'none' : r.status === 429 ? 'slow' : 'net')
  const d = await r.json(), have = new Set(Store.list().map(m => m.hash)); let n = 0
  for (const p of d.pets) { if (have.has(p.m.hash)) continue; have.add(p.m.hash); await Store.add({ ...p.m, seen: Date.now() }, { n: p.b.n, f: b8u(p.b.f), c: b8u(p.b.c), eyes: p.b.eyes }); n++ }
  return n
}
