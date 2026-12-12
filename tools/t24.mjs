// 足音の種類がキャラごとに1つに決まり、生まれた時と遊び場で同じか（2026-12-12）
import { open } from './lib.mjs'
import { SHAPES } from './shapes.mjs'
const h = await open('mobile'), { p } = h
const kinds = []
for (const n of ['hexapod', 'quad', 'biped']) {
  await p.evaluate(s => { cp.build(s); cp.birth() }, SHAPES[n]); await p.waitForSelector('#post:not([hidden])', { timeout: 60000 })
  const birth = await p.evaluate(() => cp.creatures ? cp.creatures.map(c => c._stepKind) : null)
  await p.click('#bBook'); await p.waitForTimeout(300); await p.locator('#shelf button').first().click(); await p.waitForFunction(() => cp.mode === 'park' && cp.pets.length); await p.waitForTimeout(800)
  const park = await p.evaluate(() => cp.pets.map(q => q.c._stepKind)); kinds.push(park[0])
  const a = await p.evaluate(() => ({ ...Snd.played })); await p.waitForTimeout(6000); const b = await p.evaluate(() => ({ ...Snd.played }))
  const d = k => (b[k] || 0) - (a[k] || 0)
  const after = await p.evaluate(() => cp.pets.map(q => q.c._stepKind)); console.log(n, '窓の後の遊び場', JSON.stringify(after), '生まれた時', JSON.stringify(birth), '遊び場', JSON.stringify(park), '鳴った step/pok', d('step'), d('pok'))
  await p.goto(p.url()); await p.waitForFunction('window.__clayReady', null, { timeout: 20000 })
}
console.log('種類の分かれ方', JSON.stringify(kinds), 'errs', JSON.stringify(h.errs)); process.exit(0)
