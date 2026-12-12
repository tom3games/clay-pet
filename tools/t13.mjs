// 遊び場の遊び全部: 体の形ごとに最後まで遊べるか・写真（SHOT=フォルダ）
import { open } from './lib.mjs'
import { SHAPES } from './shapes.mjs'
import { ACTS } from '../play.js'
const O = process.env.SHOT, names = (process.argv[2] || 'quad').split(','), h = await open('mobile'), { p } = h
for (const n of names) {
  await p.evaluate(s => { cp.build(s); cp.birth() }, SHAPES[n]); await p.waitForSelector('#post:not([hidden])', { timeout: 60000 }); if (O && n === names[0]) await p.screenshot({ path: `${O}/res.png` })
  await p.click('#bBook'); await p.waitForTimeout(300); await p.locator('#shelf button').first().click(); await p.waitForFunction(() => cp.mode === 'park' && cp.pets.length)
  for (const k in ACTS) { await p.evaluate(k => { const b = document.querySelector(`#scn [data-k=${k}]`); if (!b.classList.contains('on')) b.click() }, k); for (const a of ACTS[k]) {
    const r = await p.evaluate(([a, cut]) => { const q = cp.pets[0]; let t = 0; while ((q.held || q.c.state !== 'alive') && t < 20) { cp.stepPark(1 / 60); t += 1 / 60 } q.force(a); const g = q.g; t = 0; let hi = 0, bad = 0, used = 0, turn = 0; while (q.g === g && t < 50) { cp.stepPark(1 / 60); t += 1 / 60; hi = Math.max(hi, q.el); if (q.held) used += 1 / 60; turn = Math.max(turn, 1 - Math.abs(q.rot.w)); if (!isFinite(q.x + q.z + q.el + q.c.group.position.y) || q.el > 6 || Math.hypot(q.x, q.z) > 10) bad++ } return `${a} ${t.toFixed(0)}秒 乗${used.toFixed(0)} 高${hi.toFixed(1)}${bad ? ' 異常' + bad : ''}${t >= 50 ? ' 終わらない' : ''}${q.held ? ' 離れない' : ''}` }, [a])
    console.log(n, k, r)
    if (O && n === names[0]) { const ts = { swing: [5, 9.5], ride: [8, 9.5], seesaw: [5, 9], bounce: [4, 6], apple: [3, 6], tumble: [1.5, 2], sniff: [3, 4.5], swim: [6, 10], dig: [5, 7], sled: [6.5, 8.5], skate: [3, 8], snowroll: [4, 8], angel: [3, 5], chase: [3], waves: [4], smash: [3] }[a] || [3]; await p.evaluate(a => { const q = cp.pets[0]; let t = 0; while ((q.held || q.c.state !== 'alive') && t < 20) { cp.stepPark(1 / 60); t += 1 / 60 } q.force(a); window.__tt = 0 }, a); for (const x of ts) { await p.evaluate(x => { while (__tt < x) { cp.stepPark(1 / 60); __tt += 1 / 60 } }, x); await p.waitForTimeout(120); await p.screenshot({ path: `${O}/${a}_${x}.jpg`, type: 'jpeg', quality: 70 }) } }
  } }
  await p.click('#pkBack'); await p.waitForSelector('#vBook:not([hidden])'); await p.click('#bkX'); await p.evaluate(() => cp.back())
}
console.log('エラー', h.errs); await h.b.close()
