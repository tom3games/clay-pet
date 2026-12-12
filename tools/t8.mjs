// 画面の操作だけで通す: 形を作る → 完成ボタン（タップ）→ 誕生 → 歩く → 粘土にもどす → もう一度
import { open } from './lib.mjs'
import { SHAPES } from './shapes.mjs'
const kind = process.argv[2] || 'mobile'
const h = await open(kind); const { p } = h
await p.evaluate(spec => cp.build(spec), SHAPES.quad)
const v0 = await p.evaluate(() => cp.clay.volume())
const btn = await p.locator('#go').boundingBox(); const t0 = Date.now()
if (kind === 'mobile') await p.touchscreen.tap(btn.x + btn.width / 2, btn.y + btn.height / 2); else await p.mouse.click(btn.x + btn.width / 2, btn.y + btn.height / 2)
await p.waitForFunction('cp.mode === "birth"', null, { timeout: 3000 })
await p.waitForFunction('cp.creatures[0] && cp.creatures[0].state === "alive"', null, { timeout: 15000 }); const tAlive = (Date.now() - t0) / 1000
const mv = await p.evaluate(() => ({ tShake: null }))
await p.waitForTimeout(3000)
const info = await p.evaluate(() => ({ alive: cp.creatures[0].state, postVisible: !document.getElementById('post').hidden, toolsHidden: document.getElementById('tools').hidden, snd: Snd.played, muteOk: window.__muteOk ? window.__muteOk() : 'n/a' }))
await p.screenshot({ path: `shots/t8_${kind}.png` })
await p.evaluate(() => cp.back()); await p.waitForTimeout(300)
const v1 = await p.evaluate(() => ({ mode: cp.mode, vol: cp.clay.volume(), toolsHidden: document.getElementById('tools').hidden, creatures: cp.creatures.length, sceneChildren: cp.scene.children.length }))
// もう一度
await p.locator('#go').click(); await p.waitForFunction('cp.creatures[0] && cp.creatures[0].state === "alive"', null, { timeout: 15000 })
const v2 = await p.evaluate(() => ({ mode: cp.mode, creatures: cp.creatures.length, sceneChildren: cp.scene.children.length }))
console.log(kind, JSON.stringify({ v0, tapToAliveSec: tAlive, info, afterBack: v1, again: v2 })); console.log(h.errs); await h.b.close()
