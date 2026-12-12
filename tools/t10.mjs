// すべり台・トランポリン・昼寝の途中を撮る
import { open } from './lib.mjs'
import { SHAPES } from './shapes.mjs'
const h = await open(process.argv[2] || 'mobile'), { p } = h, O = process.argv[3] || 'shots'
for (const [i, n] of ['quad', 'threeEyes', 'longneck'].entries()) { await p.evaluate(([s, i]) => { const c = [[[222,154,118]],[[168,195,160]],[[143,180,207]]][i][0]; cp.build(s.map(q => ({ ...q, ball: q.ball, col: c }))); for (let k = 0; k < cp.clay.c.length; k++) cp.clay.c[k] = c[k % 3]; cp.birth() }, [SHAPES[n], i]); await p.waitForSelector('#post:not([hidden])', { timeout: 60000 }); if (i < 2) await p.evaluate(() => cp.back()) }
await p.click('#bBook'); await p.waitForTimeout(700); await p.screenshot({ path: `${O}/a_book.png` }); await p.locator('#shelf button').nth(0).click(); await p.waitForFunction(() => cp.pets.length > 2, null, { timeout: 20000 })
const run = async (k, a, until, f) => { await p.click(`#scn [data-k=${k}]`); await p.evaluate(([a, u]) => { const q = cp.pets[0]; q.force(a); const fn = new Function('q', 'w', 'return ' + u); let t = 0; while (t < 40 && !fn(q, cp.world)) { cp.stepPark(1 / 60); t += 1 / 60 } }, [a, until]); await p.waitForTimeout(120); await p.screenshot({ path: `${O}/a_${f}.png` }) }
await run('meadow', 'chase', 'q.el>.2', 'chase'); await run('park', 'ride', 'q.c.ride&&w.slide.busy&&q.el<1.7', 'slide'); await run('park', 'bounce', 'q.el>1.4', 'bounce'); await run('beach', 'smash', 'w.castle.hit>0', 'smash'); await run('snow', 'kick', 'w.ball.v.length()>1', 'kick')
console.log(h.errs); await h.b.close()
