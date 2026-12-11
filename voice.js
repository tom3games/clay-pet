// 鳴き声: 録音した生き物の声 24 本から、1匹ごとに「声の元・高さ・節・こもり方」を決めて覚える
// 図鑑にいる子と声の元が重ならないように選ぶ（24匹を超えたら、同じ元の子と高さが一番離れる物を選ぶ）
export const BASES = 24
export const url = i => `snd/v${String(i + 1).padStart(2, '0')}.mp3`
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const RHYTHM = [[0], [0, .34], [0, .2], [0, .18, .36], [0, .3, .42], [0, .13, .26, .52], [0, .5], [0, .16, .46]]
const FILT = [null, null, ['lowpass', 1500, 1], ['lowpass', 2600, 4], ['peaking', 700, 2, 11], ['peaking', 1300, 2.5, 12], ['peaking', 2300, 3, 12], ['highpass', 520, 1]]
function roll(r, a, size) {
  const beat = RHYTHM[Math.floor(r() * RHYTHM.length)], stretch = .85 + r() * .5
  const b = r() < .35 ? Math.floor(r() * BASES) : a
  const f = FILT[Math.floor(r() * FILT.length)]
  return {
    a, rate: +(size * Math.pow(2, (r() - .5) * 1.1)).toFixed(3), f: f && [f[0], Math.round(f[1] * (.8 + r() * .45)), f[2], f[3] || 0],
    syl: beat.map((t, i) => ({ v: i % 2 ? b : a, t: +(t * stretch).toFixed(3), m: +(i ? .8 + r() * .5 : 1).toFixed(3), g: +(.72 + r() * .62).toFixed(3), len: +(beat.length === 1 ? .9 : .16 + r() * .34).toFixed(3) })),
  }
}
// vol: 体の大きさ（大きいほど低い声）。taken: もういる子の声
export function makeVoice(seed, vol, taken = []) {
  const r = rng(seed), size = Math.max(.72, Math.min(1.4, 1.38 - .2 * vol))
  const used = Array(BASES).fill(0); for (const t of taken) used[t.a]++
  const least = Math.min(...used), free = used.map((n, i) => n === least ? i : -1).filter(i => i >= 0)
  let best = null, bd = -1
  for (let k = 0; k < 24; k++) {
    const d = roll(r, free[Math.floor(r() * free.length)], size)
    let m = 9; for (const t of taken) if (t.a === d.a) m = Math.min(m, Math.abs(Math.log2(t.rate / d.rate)) + (t.syl.length !== d.syl.length ? .3 : 0))
    if (m > bd) { bd = m; best = d } if (m > .5) break
  }
  return best
}
let lastAt = 0
// mood: hi（ふだん） happy（高め） yelp（短い悲鳴） sleepy（低く小さく）
export function cry(dna, mood = 'hi', vol = .55) {
  const now = performance.now(); if (now - lastAt < 140) return false; lastAt = now
  Snd.played.voice = (Snd.played.voice || 0) + 1; (cry.log || (cry.log = [])).push([dna.a, mood]); if (cry.log.length > 60) cry.log.shift()
  const c = Snd.ctx; if (!c || Snd.away) return true
  const k = { hi: 1, happy: 1.12, yelp: 1.32, sleepy: .74 }[mood] || 1, list = mood === 'yelp' || mood === 'sleepy' ? dna.syl.slice(0, 1) : dna.syl
  const out = c.createGain(); out.gain.value = vol * (mood === 'sleepy' ? .5 : 1)
  let head = out
  if (dna.f) { const f = c.createBiquadFilter(); f.type = dna.f[0]; f.frequency.value = dna.f[1]; f.Q.value = dna.f[2]; f.gain.value = dna.f[3]; f.connect(out); head = f }
  out.connect(Snd.sfxBus)
  const j = 1 + (Math.random() - .5) * .06
  for (const s of list) {
    const buf = Snd.bufs[url(s.v)]; if (!buf || buf === 'loading') { Snd.load(); continue }
    const src = c.createBufferSource(), g = c.createGain(), t = c.currentTime + s.t / k, r = dna.rate * s.m * k * j, dur = Math.min(s.len, buf.duration / Math.min(r, r * s.g))
    src.buffer = buf; src.playbackRate.setValueAtTime(r, t); src.playbackRate.linearRampToValueAtTime(r * s.g, t + dur)
    g.gain.setValueAtTime(1, t); g.gain.setValueAtTime(1, t + dur * .75); g.gain.linearRampToValueAtTime(.0001, t + dur)
    src.connect(g); g.connect(head); src.start(t); src.stop(t + dur + .02)
  }
  return true
}
