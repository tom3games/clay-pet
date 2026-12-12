// 「粘土にもどす」を消した後: 生まれた後の下のボタンは図鑑と X だけ。図鑑を閉じると新しい粘土から作れる（3言語・画面内）
import '../mute-auto.mjs'
import { chromium } from 'playwright'
const b = await chromium.launch(); let ng = 0
for (const lang of ['ja', 'en', 'ko']) for (const [w, h] of [[360, 640], [390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), p = await ctx.newPage(), errs = []
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
  await p.goto(`http://localhost:5391/?shot=1&lang=${lang}`); await p.waitForFunction('window.__clayReady'); await p.waitForTimeout(400)
  await p.evaluate(() => cp.build([{ ball: [0, 1.05, 0, 0.7] }, ...[[-0.4, 0.35], [0.4, 0.35], [-0.4, -0.35], [0.4, -0.35]].map(([x, z]) => ({ limb: [x, 0.8, z, x * 1.4, 0.13, z * 1.3, 0.17, 0.145] }))]))
  await p.click('#go'); await p.waitForSelector('#post:not([hidden])', { timeout: 60000 })
  const btns = await p.evaluate(() => [...document.querySelectorAll('#post button')].filter(x => x.offsetParent).map(x => { const r = x.getBoundingClientRect(); return [x.id, Math.round(r.left), Math.round(r.right)] }))
  await p.click('#bBook'); await p.waitForSelector('#vBook:not([hidden])'); await p.click('#bkX'); await p.waitForTimeout(400)
  const after = await p.evaluate(() => ({ mode: cp.mode, post: document.getElementById('post').hidden, tools: document.getElementById('tools').hidden, go: document.getElementById('go').hidden, comps: cp.comps(), n: cp.Store.list().length }))
  const bad = btns.length !== 2 || btns.some(x => x[1] < 0 || x[2] > w) || after.mode !== 'edit' || !after.post || after.tools || after.go || after.comps.length !== 1 || errs.length
  if (bad) ng++; console.log(lang, w, bad ? 'NG' : 'ok', JSON.stringify(btns), JSON.stringify(after), errs.slice(0, 2).join('|'))
  await ctx.close()
}
console.log('NG', ng); await b.close()
