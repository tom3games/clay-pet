// スタート画面の「スマホアプリ製作中！」の帯: 3言語×3サイズで、題名・言語ボタン・はじめるに重ならず画面内か
import '../mute-auto.mjs'
import { chromium } from 'playwright'
const OUT = process.argv[2] || '.'
const b = await chromium.launch(); let ng = 0
for (const [w, h] of [[360, 640], [390, 844], [430, 932]]) for (const lang of ['ja', 'en', 'ko']) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), p = await ctx.newPage(), errs = []
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
  await p.goto(`http://localhost:5391/?lang=${lang}`); await p.waitForFunction('window.__clayReady'); await p.waitForTimeout(1200)
  const r = await p.evaluate(() => { const R = id => { const e = document.getElementById(id) || document.querySelector(id); const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom] }; return { app: R('tApp'), h1: R('#vTitle h1'), small: R('tS'), lang: R('bLang'), start: R('bStart'), text: document.querySelector('#tApp span').textContent, hidden: document.getElementById('tApp').hidden } })
  const hit = (a, c) => a[0] < c[2] && c[0] < a[2] && a[1] < c[3] && c[1] < a[3]
  const bad = r.hidden || hit(r.app, r.small) || hit(r.app, r.lang) || hit(r.app, r.start) || r.app[0] < 0 || r.app[2] > w || errs.length
  if (bad) ng++
  console.log(w, h, lang, bad ? 'NG' : 'ok', r.text, r.app.map(Math.round).join(','), errs.slice(0, 2).join(' | '))
  if (w === 390 || (w === 360 && lang === 'ko')) await p.screenshot({ path: `${OUT}/title-${w}-${lang}.png` })
  await ctx.close()
}
console.log('NG', ng); await b.close()
