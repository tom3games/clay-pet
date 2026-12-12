// 冒険の試作（入れ替え・お腹と死・洞窟・控えの探索・泥・ひび）の検査: node tools/adv3.mjs <出力フォルダ> [番号...]
import '../mute-auto.mjs'
import { chromium } from 'playwright'
const OUT = process.argv[2] || '.', ONLY = process.argv.slice(3).map(Number)
const run = n => !ONLY.length || ONLY.includes(n)
const b = await chromium.launch(), errs = []
let ok = 0, ng = 0
const check = (name, cond, extra = '') => { cond ? ok++ : ng++; console.log((cond ? 'OK  ' : 'NG  ') + name + (extra ? '  ' + extra : '')) }
async function fresh(q = 'sample=1', vp = { width: 390, height: 844 }, init) {
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' }); if (init) await ctx.addInitScript(init)
  const p = await ctx.newPage(); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) }); p.on('pageerror', e => errs.push('PAGEERR ' + e.message))
  await p.goto('http://localhost:5391/adv.html?shot=1&' + q); await p.waitForFunction('window.__advReady', null, { timeout: 30000 }); await p.waitForTimeout(1200); return p
}
const ids = p => p.evaluate(() => adv.party.map(P => P.id).join(','))
const sleep = (p, ms) => p.waitForTimeout(ms)

// 1) 入れ替え
if (run(1)) {
  const p = await fresh()
  check('1 最初は2匹連れ・控え2匹', (await ids(p)) === 's0,s1' && await p.evaluate(() => adv.roster.length) === 4)
  const r1 = await p.evaluate(() => { adv.select(adv.roster[2]); return adv.swapBtn() }); await sleep(p, 900)
  const after = await p.evaluate(() => ({ party: adv.party.map(P => P.id).join(','), sc: adv.roster.map(P => +P.c.group.scale.x.toFixed(2)), rest: adv.slotOf(adv.roster[1]), a: [adv.roster[1].x, adv.roster[1].z] }))
  check('1 控えを選んで入れ替えるとpartyが変わる', r1.ok && after.party === 's0,s2', JSON.stringify(after.party))
  check('1 入れ替え後に大きさが元に戻る（ぽんの演出が終わる）', after.sc.every(v => v > 0.4 && v < 1.1), JSON.stringify(after.sc))
  await p.screenshot({ path: OUT + '/c1.png' })
  // 橋の上では入れ替え不可
  await p.evaluate(() => { adv.clay = 8; adv.build(adv.V(-0.3, 0, -0.6), adv.V(3.5, 0, -0.6), 2) }); await sleep(p, 500)
  await p.evaluate(() => { adv.party.forEach((P, i) => { P.at(1.2 + i * 0.4, -0.6); P.order = null }) }); await sleep(p, 600)
  const on = await p.evaluate(() => adv.party.map(P => !!adv.onBridge(P)))
  const before = await ids(p)
  const r2 = await p.evaluate(() => { adv.select(adv.roster.find(P => !adv.party.includes(P))); return adv.swapBtn() }); await sleep(p, 700)
  check('1 2匹とも橋の上では入れ替わらない', on.every(Boolean) && !r2.ok && (await ids(p)) === before, JSON.stringify({ on, r2 }))
  // 1匹が橋の上・もう1匹は岸なら、岸の子が入れ替わる
  await p.evaluate(() => { adv.party[1].at(-1.5, -0.6); adv.party[1].order = null }); await sleep(p, 600)
  const r3 = await p.evaluate(() => { adv.select(adv.roster.find(P => !adv.party.includes(P))); return adv.swapBtn() }); await sleep(p, 900)
  check('1 橋の上の子は残り岸の子だけ入れ替わる', r3.ok && (await p.evaluate(() => adv.party[0].id)) === before.split(',')[0], await ids(p))
  await p.close()
}
// 2) お腹0で死ぬ（?fast=12 → 12秒）
if (run(2)) {
  const p = await fresh('sample=1&fast=12')
  await p.evaluate(() => { window.__v0 = adv.roster[0].c.vmax; adv.roster[0].hun = 0 })
  let warned = 0, alertSeen = 0, wkMax = 0, minY = 1, dyingSeen = 0, vm = 1, emi = 0
  for (let i = 0; i < 80; i++) {
    await sleep(p, 250)
    const r = await p.evaluate(() => { const P = adv.roster.concat(adv.tombs.length ? [] : [])[0]; const T = adv.tombs.length; const Q = adv.roster.find(P => P.id === 's0'); return Q ? { warned: Q.warned, alert: Q.alert, wk: Q.wk, vmax: Q.c.vmax / Q.vmax0, emi: Q.mat.emissive.r, dying: Q.dying, sy: Q.c.group.scale.y / Q.s, tombs: T } : { tombs: T } })
    if (r.warned) warned = 1; if (r.alert > 0) alertSeen = 1; if (r.wk > wkMax) { wkMax = r.wk; vm = r.vmax; emi = r.emi } if (r.dying) { dyingSeen = 1; minY = Math.min(minY, r.sy) }
    if (i === 30) await p.screenshot({ path: OUT + '/c2a.png' })
    if (r.dying && r.sy < 0.6 && !globalThis.__shot) { globalThis.__shot = 1; await p.screenshot({ path: OUT + '/c2b.png' }) }
    if (r.tombs) break
  }
  await sleep(p, 800)
  const f = await p.evaluate(() => ({ tombs: adv.tombs.map(T => [T.id, +T.m.scale.x.toFixed(2)]), roster: adv.roster.map(P => P.id).join(), party: adv.party.map(P => P.id).join(), vis: adv.tombs.length && adv.tombs[0].m.visible }))
  check('2 前日（半分）に一度だけ知らせ（座って見る）', warned === 1 && alertSeen === 1)
  check('2 弱ると遅く・くすむ', vm < 0.8 && emi > 0.05, `vmax比 ${vm.toFixed(2)} emissive ${emi.toFixed(2)}`)
  check('2 死ぬ時につぶれる（高さが半分以下）', dyingSeen && minY < 0.5, 'minY ' + minY.toFixed(2))
  check('2 粘土の塊になり、子は消え、控えが出てくる', f.tombs.length === 1 && f.tombs[0][1] > 0.5 && !f.roster.includes('s0') && f.party.split(',').length === 2, JSON.stringify(f))
  await p.screenshot({ path: OUT + '/c2c.png' }); await p.close()
}
// 2b) 保存と経過時間（閉じている間のお腹・死）
if (run(2)) {
  const t = Date.now() - 200 * 1000
  const init = `localStorage.setItem('clay-adv-v2', JSON.stringify({ t: ${t}, clay: 2, party: ['s0','s1'], pets: [{id:'s0',hun:0.3,zero:0,warned:false,love:0},{id:'s1',hun:1,zero:0,warned:false,love:0},{id:'s2',hun:0.6,zero:0,warned:false,love:0},{id:'s3',hun:0.6,zero:0,warned:false,love:0}], tombs: [] }))`
  const p = await fresh('sample=1&save=1&fast=1', undefined, init)
  const f = await p.evaluate(() => ({ roster: adv.roster.map(P => [P.id, +P.hun.toFixed(2)]), tombs: adv.tombs.map(T => T.id), party: adv.party.map(P => P.id).join(), clay: +adv.clay.toFixed(1) }))
  check('2b 閉じている間の経過が反映される（s0は死・s1は約0.5）', f.tombs.join() === 's0' && Math.abs(f.roster.find(r => r[0] === 's1')[1] - 0.5) < 0.06 && f.party.split(',').length >= 1, JSON.stringify(f))
  await p.close()
}
// 3) 洞窟
if (run(3)) {
  const p = await fresh()
  const sz = await p.evaluate(() => adv.roster.map(P => [P.id, adv.fits(P)]))
  check('3 小さい子だけ入れる判定', JSON.stringify(sz) === JSON.stringify([['s0', false], ['s1', false], ['s2', true], ['s3', false]]), JSON.stringify(sz))
  await p.evaluate(() => { adv.select(adv.roster[2]); adv.swapBtn() }); await sleep(p, 900)   // party = s0(大), s2(小)
  const c0 = await p.evaluate(() => adv.clay)
  await p.evaluate(() => adv.goTo(adv.V(-1.0, 0, -5.3)))
  let shot = 0
  for (let i = 0; i < 90; i++) { await sleep(p, 500); const r = await p.evaluate(() => adv.party.map(P => adv.inCave(P))); if (!shot && r[1]) { shot = 1; await p.screenshot({ path: OUT + '/c3a.png' }) } if (!(await p.evaluate(() => adv.gem.on)) && i > 5) break }
  const r = await p.evaluate(() => ({ s: adv.party.map(P => [P.id, +P.x.toFixed(2), +P.z.toFixed(2), adv.inCave(P)]), gem: adv.gem.on, clay: adv.clay, CZ: adv.CAVE.z }))
  const big = r.s.find(x => x[0] === 's0'), small = r.s.find(x => x[0] === 's2')
  check('3 小さい子は洞窟に入り、奥の玉を取って粘土が増える', small[3] && !r.gem && r.clay > c0 + 2, JSON.stringify(r))
  check('3 大きい子は入口で止まる（中に入らない・入口の手前）', !big[3] && big[2] > r.CZ - 0.1 && big[2] < r.CZ + 1.8, JSON.stringify(big))
  await p.screenshot({ path: OUT + '/c3b.png' })
  // 首の長い子も止まる
  await p.evaluate(() => { adv.select(adv.roster.find(P => P.id === 's1')); adv.swapBtn() }); await sleep(p, 900)
  await p.evaluate(() => adv.goTo(adv.V(-1.0, 0, -5.3))); await sleep(p, 25000)
  const q = await p.evaluate(() => adv.party.map(P => [P.id, +P.z.toFixed(2), adv.inCave(P)]))
  check('3 首の長い子も入口で止まる', q.filter(x => x[0] === 's1').every(x => !x[2] && x[1] > -3.95), JSON.stringify(q))
  await p.screenshot({ path: OUT + '/c3c.png' }); await p.close()
}
// 4) 控えの子の探索
if (run(4)) {
  const p = await fresh()
  await p.evaluate(() => { adv.clay = 8; adv.build(adv.V(-0.3, 0, -0.6), adv.V(3.5, 0, -0.6), 2) }); await sleep(p, 500)
  await p.evaluate(() => { const S = adv.roster[2]; S.hun = 0.2; adv.select(S); adv.explore() })
  const s0 = await p.evaluate(() => ({ ex: adv.roster.map(P => !!P.explore), rest: !adv.party.includes(adv.roster[2]) }))
  check('4 控えの子だけが探索に出る', s0.rest && JSON.stringify(s0.ex) === JSON.stringify([false, false, true, false]), JSON.stringify(s0))
  let got = 0, back = 0, shot = 0
  for (let i = 0; i < 70; i++) { await sleep(p, 500); const r = await p.evaluate(() => { const S = adv.roster[2]; return { ex: S.explore ? (S.explore.got ? 'back' : 'go') : '-', x: S.x, hun: S.hun, wet: S.wet } }); if (process.env.DBG) console.log(i, JSON.stringify(r)); if (r.ex === 'back') { got = 1; if (!shot && r.x > 2.7) { shot = 1; await p.screenshot({ path: OUT + '/c4a.png' }) } } if (got && r.ex === '-') { back = 1; break } }
  const e = await p.evaluate(() => { const S = adv.roster[2]; return { hun: S.hun, d: Math.hypot(S.x - adv.HOME.x, S.z - adv.HOME.z), wet: !!S.wet } })
  check('4 りんごを取って巣へ持ち帰りお腹が戻る', got && back && e.hun > 0.45 && e.d < 2.2, JSON.stringify(e))
  await p.screenshot({ path: OUT + '/c4b.png' })
  // 川を渡れない（橋なし）→ 困って戻る
  const p2 = await fresh()
  await p.close()
  await p2.evaluate(() => { adv.select(adv.roster[2]); adv.explore() }); await sleep(p2, 12000)
  const q = await p2.evaluate(() => { const S = adv.roster[2]; return { ex: !!S.explore, x: S.x, wet: !!S.wet } })
  check('4 橋が無ければ川を渡らず困って止まる', !q.ex && q.x < 0.6 && !q.wet, JSON.stringify(q))
  await p2.close()
}
// 5) 最初の画面に泥の山が映る
if (run(5)) {
  for (const [w, h] of [[390, 844], [360, 640], [430, 932]]) {
    const p = await fresh('sample=1', { width: w, height: h }); await sleep(p, 800)
    const r = await p.evaluate(() => { const o = []; for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = adv.V(adv.MUD.x + dx, 0.3, adv.MUD.z + dz).project(adv.camera); o.push([(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]) } return { c: o, w: innerWidth, h: innerHeight } })
    const inside = r.c.every(([x, y]) => x > 4 && x < r.w - 4 && y > 90 && y < r.h - 190)
    check(`5 ${w}x${h} 泥の山（中心と周り）が画面内・ボタンと重ならない`, inside, JSON.stringify(r.c.map(a => a.map(Math.round))))
    if (w === 390) await p.screenshot({ path: OUT + '/c5.png' })
    await p.close()
  }
}
// 6) ひび
if (run(6)) {
  const p = await fresh()
  await p.evaluate(() => { adv.clay = 8; adv.build(adv.V(-0.3, 0, -0.6), adv.V(3.5, 0, -0.6), 0); adv.goTo(adv.V(4.3, 0, -0.9)) })
  let maxC = 0, wobC = 0, shot = 0, strainSeen = 0
  for (let i = 0; i < 90; i++) {
    await sleep(p, 150); const r = await p.evaluate(() => { const B = adv.bridges[0]; return B ? { s: B.strain || 0, c: B.crackShown, wobT: B.wobT, snap: B.snap } : null }); if (!r) break
    if (process.env.DBG && i % 8 === 0) console.log(i, JSON.stringify(r))
    if (r.s > 0.2) strainSeen = 1; if (r.s > 0.3) { maxC = Math.max(maxC, r.c) ; if (!shot && r.c >= 3) { shot = 1; await p.screenshot({ path: OUT + '/c6a.png' }) } }
    if (r.wobT > 0) wobC = Math.max(wobC, r.c)
    if (strainSeen && r.s > 0.9) break
  }
  check('6 きしむ間は橋にひびが見える（線が増える）', strainSeen && maxC >= 3, 'ひび ' + maxC)
  await p.close()
  // 太くすると消える
  const p2 = await fresh()
  await p2.evaluate(() => { adv.clay = 8; adv.build(adv.V(-0.3, 0, -0.6), adv.V(3.5, 0, -0.6), 0); adv.party.forEach((P, i) => { P.at(1.3 + i * 0.5, -0.6); P.order = null }) })
  let before = 0, after = -1
  for (let i = 0; i < 120; i++) { await sleep(p2, 100); const s = await p2.evaluate(() => { const B = adv.bridges[0]; return B ? [B.strain || 0, B.crackShown] : [0, 0] }); if (s[0] > 0.25 && s[1] > 0) { before = s[1]; await p2.screenshot({ path: OUT + '/c6b.png' }); await p2.evaluate(() => { adv.clay = 8; const B = adv.bridges[0]; const v = adv.V((B.a.x + B.b.x) / 2, 0.1, (B.a.z + B.b.z) / 2).project(adv.camera); adv.tap((v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight) }); await sleep(p2, 250); after = await p2.evaluate(() => adv.bridges[0] ? adv.bridges[0].crackShown : 0); break } }
  check('6 太くするとひびが消える', before >= 3 && after === 0, `${before} -> ${after}`)
  await p2.close()
  // ぐらつく子の足もとにひび・粉
  const p3 = await fresh()
  await p3.evaluate(() => { adv.clay = 8; adv.build(adv.V(-0.3, 0, -0.6), adv.V(3.5, 0, -0.6), 2); adv.party.forEach((P, i) => { P.at(1.3 + i * 0.7, -0.6); P.order = null }) }); await sleep(p3, 800); await p3.evaluate(() => { const P = adv.party[0]; P.wobS = 1; P.wob = 1.3 })
  let wc = 0
  for (let i = 0; i < 150; i++) { await sleep(p3, 120); const r = await p3.evaluate(() => { const B = adv.bridges[0]; return B ? { w: adv.party.some(P => P.wob > 0), c: B.crackShown, t: B.wobT } : { w: false } }); if (r.w && r.t > 0 && r.c >= 3) { wc = 1; await p3.screenshot({ path: OUT + '/c6c.png' }); break } }
  check('6 ぐらつく子の足もとの橋にもひびが出る', wc === 1)
  await p3.close()
}
console.log(`結果 OK ${ok} / NG ${ng}`, 'errs', JSON.stringify(errs.slice(0, 8)))
await b.close()
