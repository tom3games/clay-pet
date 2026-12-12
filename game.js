import * as THREE from './vendor/three.module.min.js'
import { Clay, makeClayMaterial, L } from './clay.js?v=18'
import { rigClay, labelComponents } from './rig.js?v=18'
import { Creature, makeEye, poseEye, seedLife } from './life.js?v=18'
import { BASES, url as voiceUrl, makeVoice, cry } from './voice.js?v=18'
import { World, Pet, KINDS, R as PARK_R, makeFood, makeHeart, FOOD_COL, FOOD_S } from './world.js?v=18'
import { makeMouth, mouthQuat, MOUTHS } from './mouth.js?v=18'
import * as Store from './store.js?v=20'
import * as Link from './link.js?v=18'

const $ = id => document.getElementById(id)
const qs = new URLSearchParams(location.search)
const isTouch = matchMedia('(pointer:coarse)').matches
const N_GRID = Number(qs.get('n')) || (isTouch ? 64 : 72)

// ---- 音 ----
Snd.def({ plop: ['snd/plop1.mp3', 'snd/plop2.mp3'], step: ['snd/step1.mp3', 'snd/step2.mp3', 'snd/step3.mp3', 'snd/step4.mp3', 'snd/step5.mp3'], pok: ['snd/pok1.mp3', 'snd/pok2.mp3', 'snd/pok3.mp3'], sq: ['snd/sq1.mp3', 'snd/sq2.mp3', 'snd/sq3.mp3', 'snd/sq4.mp3'], slump: ['snd/slump1.mp3', 'snd/slump2.mp3'], splat: ['snd/splat1.mp3', 'snd/splat2.mp3'], ding: 'snd/ding.mp3', ding2: 'snd/ding2.mp3', crack: 'snd/crack.mp3', snore: 'snd/snore.mp3', bite: ['snd/bite1.mp3', 'snd/bite2.mp3', 'snd/bite3.mp3'], voices: Array.from({ length: BASES }, (_, i) => voiceUrl(i)) })
let muted = (() => { try { return localStorage.getItem('cp_mute') === '1' } catch (e) { return false } })(); Snd.muted = muted
if (!qs.get('shot')) seedLife(Date.now() ^ (Math.random() * 1e9))
const sfx = (n, o) => { try { Snd.play(n, o) } catch (e) {} }
// 足音: 足の本数に関係なく1匹につき「とて、とて」の拍で1回。全部の足で鳴らすと重なって多足に聞こえた（2026-12-12 本人）
// 音の種類はキャラごとにランダムで1つ（乾いた足音 step・ぽこ pok・粘土のぺちゃ plop。2026-12-12 本人「キャラごとに割り当てて」）
// 保存した seed から決めるので、同じ子は生まれた時も遊び場でもずっと同じ足音。小さい子ほど高く軽く
let stepAll = 0, seedNow = 0
const STEP_KINDS = ['step', 'pok', 'plop']
const stepKind = s => STEP_KINDS[(Math.imul(s >>> 0, 2654435761) >>> 0) % 3]
function footstep(c, k, vol) {
  const now = performance.now() / 1000
  if (now - stepAll < 0.08 || now - (c._stepT || 0) < Math.max(0.28, (c.stepDur || 0.3) * 1.2)) return
  c._stepT = now; stepAll = now
  const size = Math.min(1, Math.max(0, ((c.d && c.d.vol) || 1.5) / 3)), kind = c._stepKind || 'step', v = vol * (0.6 + 0.4 * k)
  if (kind === 'step') sfx('step', { vol: v, rate: 1.75 - 0.45 * size, jitter: 0.08 })
  else if (kind === 'pok') sfx('pok', { vol: v * 0.55, rate: 1.35 - 0.3 * size, jitter: 0.08 })
  else sfx('plop', { vol: v * 0.7, rate: 0.95 - 0.2 * size, jitter: 0.1 })
}

// ---- 描画の土台 ----
const canvas = $('gl')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!qs.get('shot') })
let pr = Math.min(devicePixelRatio || 1, isTouch ? 2 : 1.75); renderer.setPixelRatio(pr)
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.NeutralToneMapping || THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.outputColorSpace = THREE.SRGBColorSpace
const scene = new THREE.Scene()
scene.background = new THREE.Color('#efe5d6')
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60)
const hemi = new THREE.HemisphereLight(0xffffff, 0xf2e9dc, 1.6); scene.add(hemi)
const key = new THREE.DirectionalLight(0xfff8ee, 2.4); key.position.set(3.2, 6, 3.4)
key.castShadow = true; key.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048); key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02
Object.assign(key.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -3.2, near: 1, far: 16 }); scene.add(key)
const fill = new THREE.DirectionalLight(0xdfe8ff, 0.5); fill.position.set(-4, 2.5, -2); scene.add(fill)
const spark = new THREE.PointLight(0xffc98a, 0, 6, 1.6); spark.position.set(0, 2.5, 0.8); scene.add(spark)

// 作業台
const clay = new Clay(N_GRID)
const FLOOR = clay.floor
const table = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.2, 0.5, 72), new THREE.MeshStandardMaterial({ color: 0xfbf8f3, roughness: 0.95 }))
table.position.y = FLOOR - 0.25; table.receiveShadow = true; scene.add(table)
const rim = new THREE.Mesh(new THREE.TorusGeometry(3.12, 0.045, 12, 96), new THREE.MeshStandardMaterial({ color: 0xeee5d6, roughness: 0.9 })); rim.rotation.x = Math.PI / 2; rim.position.y = FLOOR - 0.02; scene.add(rim)
const floorMat = new THREE.Mesh(new THREE.CircleGeometry(30, 40), new THREE.MeshStandardMaterial({ color: 0xf0e8da, roughness: 1 })); floorMat.rotation.x = -Math.PI / 2; floorMat.position.y = FLOOR - 0.5; floorMat.receiveShadow = true; scene.add(floorMat)
scene.add(clay.group)
const eyeGroup = new THREE.Group(); scene.add(eyeGroup)
const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 40), new THREE.MeshBasicMaterial({ color: 0x3b3029, transparent: true, opacity: 0.55, depthTest: false, side: THREE.DoubleSide })); ring.visible = false; ring.renderOrder = 9; scene.add(ring)

// ---- カメラ ----
const cam = { yaw: 0.45, pitch: 0.5, dist: 6.4, tx: 0, ty: 0.95, tz: 0, goal: null }
function fitDist() { const a = innerWidth / innerHeight; return Math.min(13, Math.max(5.2, 3.05 / (0.69 * a))) }
cam.dist = fitDist()
function applyCamera() {
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch)
  camera.position.set(cam.tx + Math.sin(cam.yaw) * cp * cam.dist, cam.ty + sp * cam.dist, cam.tz + Math.cos(cam.yaw) * cp * cam.dist)
  camera.lookAt(cam.tx, cam.ty, cam.tz)
}
// 題名の画面では、生き物を題名の下（横長なら右）へずらして映す
function frameTitle(w = innerWidth, h = innerHeight) { if (mode === 'park') return camera.setViewOffset(w, h, 0, h * 0.02, w, h); const alive = document.body.dataset.alive === '1'; if ($('vTitle').hidden && alive) camera.setViewOffset(w, h, 0, h * (w > h ? 0.08 : 0.13), w, h); else if ($('vTitle').hidden) camera.clearViewOffset(); else if (w > h) camera.setViewOffset(w, h, -w * 0.2, -h * 0.06, w, h); else camera.setViewOffset(w, h, 0, h * 0.04, w, h) }
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix()
  frameTitle(w, h)
  $('cutsvg').setAttribute('viewBox', `0 0 ${w} ${h}`)
}
let mode = 'edit'   // edit | birth（生きている間も） | book（図鑑） | park（図鑑の子が遊んでいる所）
addEventListener('resize', resize); resize()

let stroke = null, orbit = null, pinch = null
// ---- 道具の表 ----
const SVG = {
  pull: '<path d="M12 21c-4.2 0-6.5-2.2-6.5-5.4 0-3.3 3.3-4.4 6.5-10.6 3.2 6.2 6.5 7.3 6.5 10.6 0 3.2-2.3 5.4-6.5 5.4z"/>',
  push: '<path d="M3.5 15h5.2a3.3 3.3 0 0 0 6.6 0h5.2"/><path d="M12 3.5v7M8.8 7.6 12 10.8l3.2-3.2"/>',
  smooth: '<path d="M3 9c3-3.5 5.5 3.5 9 0s6 3 9-.5"/><path d="M3 16h18"/>',
  inflate: '<circle cx="12" cy="12" r="4.2"/><path d="M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M18.4 5.6l-1.7 1.7M7.3 16.7l-1.7 1.7"/>',
  add: '<circle cx="12" cy="12" r="7.5"/><path d="M12 8.5v7M8.5 12h7"/>',
  tear: '<path d="M10 4.5C6 5 3.5 8 4 12s3 7 6.5 7"/><path d="M14 4.5c4 .5 6.500 3.500 6 7.500s-3 7-6.500 7"/><path d="M12 3.5l-1.500 4 3 2-3 3 3 2.500-1.500 4"/>',
  cut: '<path d="M4 19 20 5"/><path d="M4 6.500c0 1.500 1.200 2.500 2.500 2.500S9 8 9 6.500 7.800 4 6.500 4 4 5 4 6.500zM15 17.500c0 1.500 1.200 2.500 2.500 2.500s2.500-1 2.500-2.500-1.200-2.500-2.500-2.500-2.500 1-2.500 2.500z"/>',
  paint: '<path d="M12 3.500c4 5 6.200 8 6.200 11A6.200 6.200 0 0 1 5.800 14.500c0-3 2.200-6 6.200-11z"/>',
  eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>',
  mouth: '<path d="M2.5 11c3-3.600 6-4 9.500-2.200C15.500 7 18.500 7.400 21.500 11c-2.800 5.200-6 6.800-9.500 6.800S5.300 16.200 2.500 11z"/><path d="M2.500 11c6 2 13 2 19 0M10 12.300v2.600h3.400v-2.600"/>',
  erase: '<path d="M8.500 19.500 3.800 14.800a1.800 1.800 0 0 1 0-2.500l8.300-8.300a1.800 1.800 0 0 1 2.500 0l5.400 5.400a1.800 1.800 0 0 1 0 2.500l-7.600 7.600z"/><path d="M8 8.200l7.800 7.800M8.500 19.500h12"/>',
  undo: '<path d="M9 7 4.500 11.500 9 16"/><path d="M5 11.500h8.500a5.500 5.500 0 0 1 0 11H11" transform="translate(0 -4.500)"/>',
  shelf: '<path d="M3.500 19.500h17M3.500 10.500h17"/><path d="M6 10.500c-.5-3 .5-5 2.200-5s2.700 2 2.200 5M13 10.500c0-2 .8-3.200 2.200-3.200s2.300 1.200 2.300 3.200M7 19.500c0-2.800 1.200-4.500 3-4.500s3 1.700 3 4.500"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>', backto: '<path d="M14.500 5 8 12l6.500 7"/>', bin: '<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 12.500h9l1-12.500"/>',
  snd: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/>',
  sndoff: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path d="M16 9.500l5 5M21 9.500l-5 5"/>',
}
const TOOLS = [
  ['pull', '引く', [0.5, 0.75, 1.1]], ['push', '押す', [0.14, 0.24, 0.38]], ['smooth', 'なでる', [0.35, 0.55, 0.85]], ['inflate', '太る', [0.3, 0.5, 0.8]], ['add', '足す', [0.12, 0.2, 0.32]],
  ['tear', 'ちぎる', [0.5, 0.75, 1.1]], ['cut', '切る', [0.05, 0.07, 0.1]], ['paint', '色', [0.2, 0.35, 0.6]], ['eye', '目', [0.07, 0.11, 0.17]], ['mouth', '口', [0.08, 0.125, 0.2]],
]
const PAL = ['#de9a76', '#f1e6d2', '#e9a9a0', '#a8c3a0', '#8fb4cf', '#e6c15a', '#b49ac8', '#4b413b']
let tool = 'pull', erasing = false, sizeIdx = 1, color = [222, 154, 118]
// ---- 言葉 ----
const TXT = {
  ja: { app: 'スマホアプリ製作中！', full: '粘土はこれでいっぱい', mvO: 'アプリへ引っ越し', mvI: 'ウェブの子を呼ぶ', mvOT: 'このコードをアプリに入れる', mvIT: 'ウェブで出したコード', mvGo: '呼ぶ', mvOn: '7日間使える', mvW: '準備中', mvN: n => n ? `${n}匹やってきた` : 'もうみんないる', mvE: { none: 'コードが違うか、7日を過ぎた', slow: '少し待ってからもう一度', net: 'つながらなかった', big: '多すぎて送れなかった', empty: 'まだ誰もいない' }, pat: '指でなでてみて', pnt: 'ぬる', pntOk: 'できた', met: d => `${d}日ぶりに会えた`, love: 'なつき度', s: 'こねた粘土が歩き出す', start: 'こねる', hint: '粘土を指でこねる', go: '命を吹き込む', back: '粘土にもどす', book: '図鑑', x: 'Xでポスト', park: ['草原', '公園', '砂浜', '雪'], bye: n => `${n}とお別れする？`, byeY: 'お別れ', byeN: 'やめる', del: 'お別れ', name: '名前', close: '閉じる', foods: ['りんご', 'おにぎり', '魚', 'ドーナツ'], sub: (l, d) => `${l ? `足${l}本` : '足なし'}・${d.getMonth() + 1}月${d.getDate()}日生まれ`, undo: '元に戻す', rm: '消す', size: '大きさ', snd: '音', title: 'CLAY PET｜粘土ゲーム｜こねた生き物が歩き出す', tools: TOOLS.map(t => t[1]) },
  en: { app: 'Phone app in the works!', full: 'That is all the clay', mvO: 'Move to app', mvI: 'From the web', mvOT: 'Type this code in the app', mvIT: 'Code from the web', mvGo: 'Bring', mvOn: 'Good for 7 days', mvW: 'One moment', mvN: n => n ? `${n} pet${n > 1 ? 's' : ''} moved in` : 'Everyone is already here', mvE: { none: 'Wrong or expired code', slow: 'Wait a little and try again', net: 'No connection', big: 'Too many pets to send', empty: 'No pets yet' }, pat: 'Try petting it', pnt: 'Paint', pntOk: 'Done', met: d => `Back after ${d} day${d > 1 ? 's' : ''}`, love: 'Love', s: 'Sculpt it. Watch it walk.', start: 'Start', hint: 'Squish the clay', go: 'Bring it to life', back: 'Back to clay', book: 'My pets', x: 'Post on X', park: ['Meadow', 'Park', 'Beach', 'Snow'], bye: n => `Say goodbye to ${n}?`, byeY: 'Goodbye', byeN: 'Keep', del: 'Say goodbye', name: 'Name', close: 'Close', foods: ['Apple', 'Rice ball', 'Fish', 'Donut'], sub: (l, d) => `${l ? `${l} leg${l > 1 ? 's' : ''}` : 'no legs'}, born ${d.toLocaleDateString('en', { month: 'short', day: 'numeric' })}`, undo: 'Undo', rm: 'Remove', size: 'Size', snd: 'Sound', title: 'CLAY PET | Clay game online: sculpt it and watch it walk', tools: ['Pull', 'Push', 'Rub', 'Puff', 'Add', 'Tear', 'Cut', 'Color', 'Eye', 'Mouth'] },
  ko: { app: '스마트폰 앱 제작 중!', full: '찰흙이 가득 찼어요', mvO: '앱으로 이사', mvI: '웹에서 데려오기', mvOT: '이 코드를 앱에 입력', mvIT: '웹에서 받은 코드', mvGo: '데려오기', mvOn: '7일 동안 사용 가능', mvW: '잠시만', mvN: n => n ? `${n}마리가 이사 왔어요` : '이미 모두 있어요', mvE: { none: '코드가 다르거나 만료됐어요', slow: '잠시 후 다시 시도', net: '연결되지 않았어요', big: '너무 많아서 보낼 수 없어요', empty: '아직 아무도 없어요' }, pat: '손가락으로 쓰다듬어 보세요', pnt: '칠하기', pntOk: '완료', met: d => `${d}일 만에 만났어`, love: '친밀도', s: '찰흙을 빚으면 걷기 시작한다', start: '빚기', hint: '손가락으로 찰흙을 빚어 보세요', go: '생명 불어넣기', back: '찰흙으로', book: '도감', x: 'X에 올리기', park: ['초원', '공원', '바닷가', '눈밭'], bye: n => `${n}, 이제 보내 줄까?`, byeY: '보내 주기', byeN: '취소', del: '보내 주기', name: '이름', close: '닫기', foods: ['사과', '주먹밥', '생선', '도넛'], sub: (l, d) => `${l ? `다리 ${l}개` : '다리 없음'} · ${d.getMonth() + 1}월 ${d.getDate()}일생`, undo: '되돌리기', rm: '지우기', size: '크기', snd: '소리', title: 'CLAY PET | 찰흙 게임 | 빚은 생물이 걷기 시작한다', tools: ['당겨', '눌러', '문질', '부풀', '붙여', '떼기', '잘라', '색', '눈', '입'] },
}
let lang = (() => { const u = qs.get('lang'); if (TXT[u]) return u; try { return localStorage.getItem('cp_lang') } catch (e) { return null } })() || ((navigator.language || 'ja').toLowerCase().replace(/^(ja|ko).*/, '$1')); if (!TXT[lang]) lang = 'en'

function applyLang() {
  const T = TXT[lang]; document.documentElement.lang = lang; document.title = T.title
  for (const [id, k] of [['tS', 's'], ['bStart', 'start'], ['hint', 'hint'], ['go', 'go'], ['bBook', 'book'], ['bX', 'x'], ['bBook0', 'book'], ['bkT', 'book'], ['bkMove', window.ClayApp ? 'mvI' : 'mvO'], ['byeY', 'byeY'], ['byeN', 'byeN']]) $(id).textContent = T[k]
  $('bRm').innerHTML = `${svgi('erase')}<span>${T.rm}</span>`
  $('pkPaint').innerHTML = `${svgi('paint')}<span>${T.pnt}</span>`; $('ppOk').textContent = T.pntOk; $('ppUndo').setAttribute('aria-label', T.undo)
  $('tApp').querySelector('span').textContent = T.app; $('tApp').hidden = !!window.ClayApp   // アプリ版では出さない
  for (const [id, k] of [['bUndo', 'undo'], ['bSize', 'size'], ['bSnd', 'snd'], ['bShelf', 'book'], ['pkBack', 'book'], ['pkSnd', 'snd'], ['pkDel', 'del'], ['pkName', 'name'], ['bkX', 'close'], ['mvX', 'close']]) $(id).setAttribute('aria-label', T[k])
  $('bLang').innerHTML = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.2 3 3.2 15 0 18M12 3c-3.2 3-3.2 15 0 18"/></svg>${{ ja: 'JA', en: 'EN', ko: '한국' }[lang]} ▾`; $('bLang').setAttribute('aria-label', 'Language')
  document.querySelectorAll('#langMenu button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.l === lang)))
  document.querySelectorAll('#tools button').forEach((b, i) => { b.querySelector('span').textContent = T.tools[i]; b.setAttribute('aria-label', T.tools[i]) })
}
const langMenu = open => { $('langMenu').hidden = !open; $('bLang').setAttribute('aria-expanded', String(open)) }
$('bLang').onclick = () => langMenu($('langMenu').hidden)
$('langMenu').onclick = e => { const l = e.target.dataset.l; if (!l) return; lang = l; try { localStorage.setItem('cp_lang', l) } catch (e) {} langMenu(false); applyLang() }
// 外を押して閉じる時は、その1回を下のボタンに通さない
document.addEventListener('click', e => { if ($('langMenu').hidden || e.target.closest('#langMenu,#bLang')) return; langMenu(false); e.preventDefault(); e.stopPropagation() }, true)
const svgi = k => `<svg viewBox="0 0 24 24">${SVG[k]}</svg>`
$('tools').innerHTML = TOOLS.map(t => `<button data-t="${t[0]}" aria-label="${t[1]}">${svgi(t[0])}<span>${t[1]}</span></button>`).join('')
$('pal').innerHTML = PAL.map((c, i) => `<button data-c="${i}" style="background:${c}" aria-label="色${i + 1}"></button>`).join('')
$('bUndo').innerHTML = svgi('undo')
function setSndIcon() { $('pkSnd').innerHTML = $('bSnd').innerHTML = svgi(muted ? 'sndoff' : 'snd') }
$('bShelf').innerHTML = svgi('shelf'); $('pkBack').innerHTML = svgi('backto'); $('mvX').innerHTML = $('bkX').innerHTML = svgi('x'); $('pkDel').innerHTML = svgi('bin')
setSndIcon(); applyLang()
// 消す: 目か口の道具の時だけ、貼った物があれば出す
function drawRm() { const show = (tool === 'eye' || tool === 'mouth') && clay.eyes.length > 0; if (!show) erasing = false; $('bRm').hidden = !show; $('bRm').classList.toggle('on', erasing); $('bRm').setAttribute('aria-pressed', String(erasing)) }
function setTool(t) {
  erasing = false; tool = t; document.querySelectorAll('#tools button').forEach(b => b.classList.toggle('on', b.dataset.t === t))
  $('pal').hidden = !(t === 'paint' || t === 'add'); setSizeIcon(); cancelStroke(); drawRm()
}
function setSizeIcon() { const i = $('bSize').firstElementChild, s = [7, 12, 18][sizeIdx]; i.style.width = i.style.height = s + 'px' }
function setColor(i) {
  const h = PAL[i]; color = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; clay.color = color
  document.querySelectorAll('#pal button').forEach((b, j) => b.classList.toggle('on', j === i))
}
$('tools').addEventListener('click', e => { const b = e.target.closest('button'); if (b && mode === 'edit') { Snd.init(); setTool(b.dataset.t) } })
$('pal').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { Snd.init(); setColor(+b.dataset.c) } })
$('bRm').onclick = () => { if (mode !== 'edit') return; Snd.init(); erasing = !erasing; drawRm() }
$('bSize').onclick = () => { sizeIdx = (sizeIdx + 1) % 3; setSizeIcon() }
$('pkSnd').onclick = $('bSnd').onclick = () => { muted = !muted; Snd.init(); Snd.setMute(muted); try { localStorage.setItem('cp_mute', muted ? '1' : '0') } catch (e) {} setSndIcon() }
$('bUndo').onclick = () => { if (mode !== 'edit') return; if (clay.popUndo()) { rebuildEyes(); sfx('slump', { vol: 0.5, rate: 1.2 }); updateUndo() } }
function updateUndo() { $('bUndo').disabled = clay.undo.length === 0 }
setColor(0); setTool('pull')

// ---- 目（作る間） ----
let eyeObjs = [], mouthK = Math.floor(Math.random() * 4)
const face = e => e.m ? makeMouth(e.r, e.m) : makeEye(e.r)
function rebuildEyes() {
  for (const g of eyeObjs) eyeGroup.remove(g); eyeObjs = []
  for (const e of clay.eyes) {
    const g = e.m ? makeMouth(e.r, e.m) : makeEye(e.r); g.position.copy(e.p).addScaledVector(e.n, e.r * 0.25); if (e.m) g.quaternion.copy(mouthQuat(e.n)); else g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), e.n); eyeGroup.add(g); eyeObjs.push(g)
  }
  drawRm()
}
// 画面の指の近くにある、こちらを向いた目・口
function partAt(x, y) {
  const r = rayAt(x, y), o = r.origin, d = r.direction, hit = clay.pick(o.clone(), d.clone()), wall = hit && hit.kind === 'clay' ? hit.p.clone().sub(o).dot(d) : 1e9
  let best = null, bs = 1
  for (const e of clay.eyes) {
    const v = e.p.clone().sub(o), t = v.dot(d), size = e.r * (e.m ? 1.9 : 1.15), pad = 14 * t * 2 * Math.tan(camera.fov * Math.PI / 360) / innerHeight
    const sunk = clay.sampleF(e.p.x + e.n.x * e.r * 1.6, e.p.y + e.n.y * e.r * 1.6, e.p.z + e.n.z * e.r * 1.6) > 0   // 粘土に埋もれた目は、上の粘土を触れば消せる
    if (t <= 0 || (!sunk && t - wall > e.r * 2) || e.n.dot(d) > 0.35) continue
    const k = e.p.clone().sub(o).addScaledVector(d, -t).length() / (size + pad); if (k < bs) { bs = k; best = e }
  }
  return best
}
function removePart(e) { clay.pushUndo(); clay.eyes.splice(clay.eyes.indexOf(e), 1); rebuildEyes(); sfx('plop', { vol: 0.5, rate: 0.8 }); updateUndo() }
function lookEyesAtCamera() {
  for (const g of eyeObjs) { const q = new THREE.Quaternion(); g.getWorldQuaternion(q); const wp = new THREE.Vector3(); g.getWorldPosition(wp); const dir = camera.position.clone().sub(wp).normalize().applyQuaternion(q.invert()); poseEye(g, 1, dir) }
}

// ---- 入力 ----
const ptrs = new Map()
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
function rayAt(x, y) { ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); return ray.ray }
function brushR() { return TOOLS.find(t => t[0] === tool)[2][sizeIdx] }
const planeHit = (r, p0, nrm, out) => { const den = r.direction.dot(nrm); if (Math.abs(den) < 1e-5) return null; const t = p0.clone().sub(r.origin).dot(nrm) / den; return t > 0 ? out.copy(r.origin).addScaledVector(r.direction, t) : null }
function cancelStroke() { if (stroke) { endStroke(true) } $('cutline').setAttribute('visibility', 'hidden'); ring.visible = false }
let lastSq = 0
// 粘土の量の上限（最初の丸の約3倍）。作業台いっぱいに詰めると重くなり、生まれる時に数秒止まったため
const VOL_MAX = 8
let volNow = 0, volT = -1e9, fullT = 0, fullTimer = 0
function clayFull() { const t = performance.now(); if (t - volT > 120) { volNow = clay.volume(); volT = t } return volNow >= VOL_MAX }
function showFull() {
  const h = $('hint'), t = performance.now(); h.textContent = TXT[lang].full; h.style.opacity = 1
  clearTimeout(fullTimer); fullTimer = setTimeout(() => { h.style.opacity = 0 }, 1400)
  if (t - fullT > 700) { fullT = t; sfx('slump', { vol: 0.35, rate: 1.4 }) }
}

canvas.addEventListener('contextmenu', e => e.preventDefault())
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId); Snd.init(); if (!Snd.loops.bgm) Snd.loop('bgm', 'snd/bgm.mp3', 0.1, 1.5)
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY })
  $('hint').style.opacity = 0
  if (document.activeElement === $('pkName')) $('pkName').blur()
  if (ptrs.size >= 2) { cancelStroke(); orbit = null; endRub(); pstroke = null; startPinch(); return }
  if (mode === 'park' && paintOn && !e.button) { const h = paintHit(e.clientX, e.clientY); if (h) { pstroke = { id: e.pointerId, last: null }; paintUndoPush(); paintAt(h); return } }
  if (mode === 'park' && !e.button) { const q = petAt(e.clientX, e.clientY); if (q) { rub = { id: e.pointerId, q: q.p, d: 0, x: e.clientX, y: e.clientY, n: 0 }; return } }
  if (mode !== 'edit') { orbit = { id: e.pointerId, yaw: cam.yaw, pitch: cam.pitch, x: e.clientX, y: e.clientY }; return }
  if (erasing && !e.button) { const q = partAt(e.clientX, e.clientY); if (q) removePart(q); else orbit = { id: e.pointerId, yaw: cam.yaw, pitch: cam.pitch, x: e.clientX, y: e.clientY }; return }
  const hit = clay.pick(rayAt(e.clientX, e.clientY).origin.clone(), rayAt(e.clientX, e.clientY).direction.clone())
  const onClay = hit && hit.kind === 'clay', onTable = hit && hit.kind === 'table'
  const right = e.button === 2 || e.button === 1
  if (right || !(onClay || (tool === 'add' && onTable) || tool === 'cut')) { orbit = { id: e.pointerId, yaw: cam.yaw, pitch: cam.pitch, x: e.clientX, y: e.clientY }; return }
  beginStroke(e, hit)
})
canvas.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId)
  if (!p) { hover(e); return }
  p.x = e.clientX; p.y = e.clientY
  if (ptrs.size >= 2) { updatePinch(); return }
  if (pstroke && pstroke.id === e.pointerId) { const h = paintHit(e.clientX, e.clientY); if (h) paintAt(h); return }
  if (rub && rub.id === e.pointerId) { rubMove(e.clientX, e.clientY); return }
  if (orbit && orbit.id === e.pointerId) { cam.yaw = orbit.yaw - (e.clientX - orbit.x) * 0.0075; cam.pitch = Math.max(0.08, Math.min(1.45, orbit.pitch + (e.clientY - orbit.y) * 0.0075)); cam.goal = null }
})
const up = e => {
  if (!ptrs.has(e.pointerId)) return
  const pt = ptrs.get(e.pointerId), tapped = mode !== 'edit' && !pinch && e.type === 'pointerup' && Math.hypot(e.clientX - pt.x0, e.clientY - pt.y0) < 10
  ptrs.delete(e.pointerId)
  if (pstroke && pstroke.id === e.pointerId) { pstroke = null; return }
  if (rub && rub.id === e.pointerId) endRub()
  if (tapped && !paintOn) tap(e.clientX, e.clientY)
  if (ptrs.size < 2) pinch = null
  if (orbit && orbit.id === e.pointerId) orbit = null
  if (stroke && stroke.id === e.pointerId) endStroke(false)
}
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
canvas.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(3.5, Math.min(mode === 'park' ? 20 : 14, cam.dist * (1 + e.deltaY * 0.0012))) }, { passive: false })
function startPinch() { const a = [...ptrs.values()]; pinch = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), ang: Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x), dist: cam.dist, yaw: cam.yaw } }
function updatePinch() {
  if (!pinch) return startPinch()
  const a = [...ptrs.values()], d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), ang = Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x)
  cam.dist = Math.max(3.5, Math.min(mode === 'park' ? 20 : 14, pinch.dist * pinch.d / Math.max(10, d))); cam.yaw = pinch.yaw - wrap(ang - pinch.ang) * 1.0
}
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a }
for (const n of ['gesturestart', 'gesturechange', 'gestureend']) addEventListener(n, e => e.preventDefault(), { passive: false })
addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault() }, { passive: false })
let lte = 0; addEventListener('touchend', e => { const n = Date.now(); if (n - lte < 350 && !(e.target.closest && e.target.closest('button'))) e.preventDefault(); lte = n }, { passive: false })
addEventListener('dblclick', e => e.preventDefault())

function hover(e) {
  if (mode !== 'edit' || e.pointerType === 'touch' || tool === 'cut' || erasing) { if (!stroke) ring.visible = false; return }
  const r = rayAt(e.clientX, e.clientY), hit = clay.pick(r.origin.clone(), r.direction.clone())
  if (hit && hit.kind === 'clay') showRing(hit.p, hit.n, tool === 'pull' || tool === 'tear' ? brushR() * 0.5 : brushR()); else ring.visible = false
}
function showRing(p, n, r) { ring.visible = true; ring.position.copy(p).addScaledVector(n, 0.01); ring.lookAt(p.clone().add(n)); ring.scale.setScalar(r) }

// ---- 筆運び ----
function beginStroke(e, hit) {
  const R = brushR()
  stroke = { id: e.pointerId, tool, R, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, hit, first: true, last: null, lastT: 0, moved: 0 }
  if (tool === 'eye') {
    clay.pushUndo(); const n = hit.n, ok = clay.addEye(hit.p.clone().addScaledVector(n, -R * 0.15), n, R)
    if (ok) { rebuildEyes(); sfx('plop', { vol: 0.5, rate: 1.4 }); updateUndo() } else clay.undo.pop()
    stroke = null; return
  }
  if (tool === 'mouth') {
    clay.pushUndo(); const n = hit.n, old = clay.eyes.find(e => e.m && e.p.distanceTo(hit.p) < e.r * 1.5); let ok = true
    // 貼ってある口に触ると、次の形に替わる
    if (old) old.m = old.m % MOUTHS + 1; else ok = clay.addEye(hit.p.clone().addScaledVector(n, -R * 0.15), n, R, mouthK++ % MOUTHS + 1)
    if (ok) { rebuildEyes(); sfx('splat', { vol: 0.35, rate: 1.4 }); updateUndo() } else clay.undo.pop()
    stroke = null; return
  }
  if (tool === 'cut') { stroke.cut = true; return }
  clay.beginStroke(); updateUndo()
  if (tool === 'pull' || tool === 'tear') { stroke.g0 = hit.p.clone(); stroke.gStart = hit.p.clone(); stroke.lump = null; stroke.D = new THREE.Vector3(); stroke.n0 = camera.getWorldDirection(new THREE.Vector3()); clay._wbox = null; stroke.seed = Math.random() * 50 }
  if (tool === 'add') { stroke.p0 = hit.p.clone(); stroke.n0 = hit.n.clone(); stroke.n0cam = camera.getWorldDirection(new THREE.Vector3()) }
  if (tool === 'pull') sfx('sq', { vol: 0.3, rate: 1.1 })
  if (tool === 'add') sfx('plop', { vol: 0.6 })
  applyStroke(0)
}
function endStroke(cancel) {
  const s = stroke; stroke = null; if (!s) return
  if (s.cut && !cancel) {
    const len = Math.hypot(s.x - s.x0, s.y - s.y0)
    if (len > 24) {
      const a = rayAt(s.x0, s.y0); const O = a.origin.clone(), da = a.direction.clone(); const db = rayAt(s.x, s.y).direction.clone()
      clay.pushUndo(); clay.opCut(O, da, db, s.R); updateUndo(); sfx('crack', { vol: 0.5, rate: 1.1 }); sfx('splat', { vol: 0.35, rate: 1.2, delay: 0.05 })
    }
    $('cutline').setAttribute('visibility', 'hidden')
  }
  if ((s.tool === 'pull' || s.tool === 'tear') && !s.lump && s.g0 && s.D.lengthSq() > 0) clay.settle(s.g0, s.R)
  if (cancel && !s.cut) { /* undo の最後を捨てずに残す */ }
  ring.visible = false
  if (s.tool === 'add' && s.moved > 0.2) sfx('plop', { vol: 0.45, rate: 0.8 })
}
canvas.addEventListener('pointermove', e => { if (stroke && stroke.id === e.pointerId) { stroke.x = e.clientX; stroke.y = e.clientY } })

// 1 フレームぶん（指の最新位置に対して）
function applyStroke(dt) {
  const s = stroke; if (!s) return
  if (s.cut) {
    const l = $('cutline'); l.setAttribute('x1', s.x0); l.setAttribute('y1', s.y0); l.setAttribute('x2', s.x); l.setAttribute('y2', s.y); l.setAttribute('visibility', 'visible'); return
  }
  const r = rayAt(s.x, s.y), O = r.origin.clone(), dir = r.direction.clone()
  const T = s.tool, R = s.R
  if (T === 'pull' || T === 'tear') {
    const X = planeHit(r, s.g0, s.n0, new THREE.Vector3()); if (!X) return
    const D = X.sub(s.g0)
    if (s.lump) { clay.moveLump(s.lump, D.clone().add(s.lumpD)); s.D.copy(D); return }
    s.D.copy(D)
    if (D.length() > R * 0.5) { // つなぎ直す: ここまでの形を元にして、つかむ点を先へ進める
      clay.opWarp(s.g0, D, R, false); clay.settle(s.g0, R); clay.snapF.set(clay.f); clay.snapC.set(clay.c); s.g0.add(D); clay._wbox = null; s.D.set(0, 0, 0); s.moved += D.length()
      if (T === 'tear' && s.moved > R * 1.0) {
        const axis = s.g0.clone().sub(s.gStart).normalize()
        const lump = clay.tearOff(s.g0.clone(), axis, R, s.gStart)
        if (lump) { s.lump = lump; s.lumpD = new THREE.Vector3(); s.g0lump = s.g0.clone(); sfx('splat', { vol: 0.7, rate: 0.9 }); sfx('slump', { vol: 0.4, rate: 1.1, delay: 0.05 }) }
        else s.moved = 0
      }
      return
    }
    clay.opWarp(s.g0, D, R, false, s.seed)
    if (D.length() > 0.02) { const now = performance.now(); if (now - lastSq > 230) { lastSq = now; sfx('sq', { vol: Math.min(0.5, 0.15 + D.length() * 0.5), rate: 0.8 + Math.min(0.5, D.length()) }) } }
    showRing(s.g0.clone().add(D), s.n0.clone().negate(), R * 0.35)
    return
  }
  const hit = clay.pick(O, dir)
  if (T === 'add') {
    const X = planeHit(r, s.p0, s.n0cam, new THREE.Vector3()); const D = X ? X.sub(s.p0) : new THREE.Vector3()
    const r0 = R, start = s.p0.clone().addScaledVector(s.n0, -r0 * 0.15)
    const tip = s.p0.clone().addScaledVector(s.n0, r0 * 0.75).add(D)
    s.moved = D.length()
    if (clayFull()) { showFull(); return }
    clay.opAdd(start.x, start.y, start.z, tip.x, tip.y, tip.z, r0, r0 * (D.length() > r0 * 0.6 ? 0.68 : 1), 0.11, color)
    return
  }
  if (!hit || hit.kind !== 'clay') { ring.visible = false; return }
  showRing(hit.p, hit.n, R)
  const moved = s.last ? hit.p.distanceTo(s.last) : 99
  if (T === 'push') { if (moved > R * 0.2 || s.first) { clay.opPush(hit.p, hit.n, R); s.last = hit.p.clone(); const now = performance.now(); if (now - lastSq > 200) { lastSq = now; sfx(s.first ? 'plop' : 'sq', { vol: s.first ? 0.55 : 0.2, rate: 0.9 }) } } }
  else if (T === 'inflate' && clayFull()) showFull()
  else if (T === 'inflate') { clay.opInflate(hit.p, hit.n, R, 0.045 + 0.02 * dt * 60); const now = performance.now(); if (now - lastSq > 260) { lastSq = now; sfx('sq', { vol: 0.2, rate: 0.7 }) } }
  else if (T === 'smooth') { clay.opSmooth(hit.p, R, 0.55); const now = performance.now(); if (moved > R * 0.3 && now - lastSq > 240) { lastSq = now; s.last = hit.p.clone(); sfx('sq', { vol: 0.14, rate: 1.4 }) } }
  else if (T === 'paint') { if (moved > R * 0.15 || s.first) { clay.opPaint(hit.p, R, color); s.last = hit.p.clone() } }
  s.first = false
}

// ---- 誕生 ----
let creatures = [], birthInfo = null
function birth() {
  if (mode !== 'edit') return null
  cancelStroke()
  const t0 = performance.now()
  const out = rigClay(clay, {})
  if (!out.creatures.length) return null
  remember(out.creatures)
  creatures = out.creatures.map((b, i) => {
    const c = new Creature(b, makeClayMaterial(), { onEvent: (t, k) => onCreatureEvent(t, k, c) }); c._stepKind = stepKind(seedNow + i * 7919)
    scene.add(c.group)
    const specs = b.eyes.map(e => ({ p: e.p.clone().addScaledVector(e.n, e.r * 0.25), n: e.n.clone(), r: e.r, m: e.m }))
    c.attachEyes(specs.map(face), specs)
    c.birth(); return c
  })
  $('hint').style.opacity = 0
  document.body.dataset.alive = '1'; frameTitle()
  mode = 'birth'; birthInfo = { rigMs: performance.now() - t0, comps: out.components, dropped: out.dropped }
  clay.group.visible = false; for (const g of eyeObjs) g.visible = false
  $('bShelf').hidden = true
  $('tools').hidden = true; $('go').hidden = true; $('bRm').hidden = true; $('pal').hidden = true; $('top').style.display = 'none'; $('post').hidden = true
  sfx('slump', { vol: 0.7, rate: 0.7 })
  cam.goal = { dist: Math.max(5.6, cam.dist * 0.9), pitch: 0.42 }
  return creatures
}
function back() {
  for (const c of creatures) { scene.remove(c.group); c.mesh.geometry.dispose(); c.mesh.material.dispose(); c.skeleton.dispose() } creatures = []
  document.body.dataset.alive = ''; frameTitle()
  mode = 'edit'; clay.group.visible = true; for (const g of eyeObjs) g.visible = true
  $('tools').hidden = false; $('go').hidden = false; $('top').style.display = ''; $('post').hidden = true; setTool(tool); bookButtons()
  exposure(1)
}
$('go').onclick = () => { Snd.init(); birth() }
$('bX').onclick = () => {
  const m = Store.get(curId), n = m ? nameOf(m) : '', l = m ? m.legs : 0
  const text = lang === 'ko' ? `찰흙을 빚어 “${n}” 완성! ${l ? `다리 ${l}개로` : '다리도 없는데'} 움직이기 시작했다\n#粘土生物遊戯` : lang === 'ja' ? `粘土をこねて「${n}」を作ったら、${l ? `足${l}本で` : '足がないのに'}動き出した\n#粘土生物遊戯` : `I sculpted a clay pet called ${n} and it came to life${l ? ` on ${l} leg${l > 1 ? 's' : ''}` : ' with no legs'}\n#粘土生物遊戯`
  window.open('https://x.com/intent/post?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent('https://tom3games.com/play/clay-pet/'), '_blank', 'noopener')
}
function onCreatureEvent(type, k, c) {
  if (mode === 'birth' && c) { if (type === 'alive') say(c, 'happy'); else if (type === 'fall') say(c, 'yelp') }
  if (type === 'step') { if (c) footstep(c, k, 0.2) }
  else if (type === 'fall') { sfx('splat', { vol: 0.8, rate: 0.85 }); sfx('slump', { vol: 0.5, rate: 0.9, delay: 0.1 }) }
  else if (type === 'getup') sfx('sq', { vol: 0.45, rate: 0.8 })
  else if (type === 'alive') { sfx('ding', { vol: 0.35, rate: 1.1 }); $('post').hidden = false }
}
function exposure(l) { renderer.toneMappingExposure = 0.28 + 0.72 * l; key.intensity = 2.4 * (0.15 + 0.85 * l); hemi.intensity = 1.6 * (0.2 + 0.8 * l); fill.intensity = 0.5 * l }
let lastPhase = ''

// ---- 図鑑 ----
const PALBG = new THREE.Color('#efe5d6')
let curId = null, saving = Promise.resolve(), voicesNow = []
function say(c, mood, vol) { const i = creatures.indexOf(c); if (i >= 0 && voicesNow[i] && cry(voicesNow[i], mood, vol)) c.puff = 1 }
const allVoices = () => Store.list().flatMap(m => m.voices)
const NAME = { ja: [['もち', 'ぷに', 'こね', 'ぽて', 'むぎ', 'だま', 'ぺた', 'ころ', 'ふに', 'どろ', 'もこ', 'べこ', 'ねり', 'まめ'], ['お', 'すけ', 'まる', 'たろう', 'りん', 'ぞう', 'っち', 'みん', 'のしん', 'ぽん']], en: [['Mochi', 'Puni', 'Kone', 'Pote', 'Mugi', 'Dama', 'Peta', 'Koro', 'Funi', 'Doro', 'Moko', 'Beko', 'Neri', 'Mame'], ['o', 'suke', 'maru', 'taro', 'rin', 'zo', 'chi', 'min', 'noshin', 'pon']], ko: [['모찌', '푸니', '코네', '포테', '무기', '다마', '페타', '코로', '후니', '도로', '모코', '베코', '네리', '마메'], ['오', '스케', '마루', '타로', '린', '조', '치', '밍', '노신', '퐁']] }
// たまに付く特別な名前（nm の1つ目が -1）
const RARE = { ja: ['たまきん', 'でかちち'], en: ['Tamakin', 'Dekachichi'], ko: ['타마킨', '데카치치'] }
const nameOf = m => m.call || (m.nm[0] < 0 ? RARE[lang][m.nm[1]] : '') || NAME[lang][0][m.nm[0]] + NAME[lang][1][m.nm[1]]
// 生まれた時に自動で残す。同じ形のまま動かし直した子は増やさない（声も同じ）
function remember(built) {
  const body = Store.pack(clay), h = Store.hash(body), old = Store.list().find(m => m.hash === h)
  if (old) { curId = old.id; voicesNow = old.voices; seedNow = old.seed; return }
  const seed = seedNow = (Math.random() * 4294967296) >>> 0, taken = allVoices(); voicesNow = []
  built.forEach((b, i) => { const v = makeVoice((seed + i * 7919) >>> 0, b.data.vol, taken); taken.push(v); voicesNow.push(v) })
  const used = new Set(Store.list().map(m => m.nm.join())); let nm, k = 0; do { nm = Math.random() < 0.03 ? [-1, Math.floor(Math.random() * 2)] : [Math.floor(Math.random() * 14), Math.floor(Math.random() * 10)] } while (used.has(nm.join()) && ++k < 60)
  const m = { hash: h, at: Date.now(), seed, nm, call: '', voices: voicesNow, legs: built[0].data.nLeg, scene: KINDS[seed % 4], img: shoot(built[0].data) }
  saving = Store.add(m, body).then(x => { curId = x.id; bookButtons() })
}
// 棚に置く写真: 生き物の前から、棚の壁と同じ色の背景で撮る
function shoot(d) {
  const hide = [table, rim, floorMat, ring], vis = hide.map(o => o.visible), bg = scene.background, fog = scene.fog, w = innerWidth, h = innerHeight
  const box = new THREE.Box3().setFromObject(clay.group), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3())
  hide.forEach(o => { o.visible = false }); scene.background = PALBG; scene.fog = null; rebuildEyes()
  const a = Math.atan2(d.fwd.x, d.fwd.z) + 0.45, r = Math.max(s.y, Math.hypot(s.x, s.z) * 0.92) * 0.56, pc = new THREE.PerspectiveCamera(26, 1, 0.1, 60), D = r / Math.tan(13 * Math.PI / 180) + s.z * 0.25
  pc.position.set(c.x + Math.sin(a) * Math.cos(0.2) * D, c.y + Math.sin(0.2) * D, c.z + Math.cos(a) * Math.cos(0.2) * D); pc.lookAt(c)
  for (const g of eyeObjs) { g.updateWorldMatrix(true, false); const q = new THREE.Quaternion(); g.getWorldQuaternion(q); const wp = g.getWorldPosition(new THREE.Vector3()); poseEye(g, 1, pc.position.clone().sub(wp).normalize().applyQuaternion(q.invert())) }
  let img = ''
  try {
    renderer.setPixelRatio(1); renderer.setSize(280, 280, false); renderer.render(scene, pc)
    const cv = document.createElement('canvas'); cv.width = cv.height = 280; cv.getContext('2d').drawImage(canvas, 0, 0); img = cv.toDataURL('image/jpeg', 0.86)
  } catch (e) {}
  hide.forEach((o, i) => { o.visible = vis[i] }); scene.background = bg; scene.fog = fog; renderer.setPixelRatio(pr); resize()
  return img
}
function bookButtons() { const n = Store.list().length; $('bBook0').hidden = !n; $('bShelf').hidden = !n || mode !== 'edit' }
let bookFrom = 'edit', world = null, parkPets = [], parkMeta = null, parkBusy = false, camKeep = null
function drawShelf() {
  const l = Store.list().reverse(), el = $('shelf'); el.textContent = ''
  for (const m of l) { const b = document.createElement('button'); b.dataset.id = m.id; const im = new Image(); im.src = m.img; im.alt = ''; const t = document.createElement('span'); t.textContent = nameOf(m); b.append(im, t); b.onclick = () => openPark(m.id); el.append(b) }
  const pad = Math.max(12, Math.ceil(l.length / 3) * 3) - l.length
  for (let i = 0; i < pad; i++) { const d = document.createElement('div'); d.append(document.createElement('i')); el.append(d) }
}
async function openBook() {
  Snd.init(); cancelStroke(); if (mode === 'edit' || mode === 'birth') bookFrom = mode
  await Promise.race([saving, new Promise(r => setTimeout(r, 1500))])
  mode = 'book'; drawShelf(); $('vBook').hidden = false; $('shelf').scrollTop = 0
}
function closeBook() { $('vBook').hidden = true; mode = bookFrom; if (mode === 'birth') { back(); resetClay() } frameTitle(); bookButtons() }   // 生まれた後に図鑑を閉じたら、新しい粘土から
$('bBook0').onclick = $('bShelf').onclick = $('bBook').onclick = openBook
$('bkX').onclick = closeBook
// ---- 引っ越し: ウェブはコードを出す（アプリ公開までは ?move=1 の時だけ）、アプリはコードで呼ぶ ----
const MOVE = window.ClayApp ? 'in' : qs.get('move') === '1' ? 'out' : '', API = (location.hostname === 'localhost' && qs.get('api')) || 'https://pet.tom3games.com'
let mvBusy = false
$('bkMove').hidden = !MOVE
$('bkMove').onclick = async () => {
  const T = TXT[lang]; if (mvBusy) return
  $('vMove').hidden = false; $('mvMsg').textContent = ''; $('mvIn').hidden = $('mvGo').hidden = MOVE !== 'in'; $('mvOut').hidden = MOVE !== 'out'; $('mvT').textContent = MOVE === 'in' ? T.mvIT : T.mvOT; $('mvGo').textContent = T.mvGo
  if (MOVE === 'in') { $('mvIn').value = ''; $('mvIn').focus(); return }
  mvBusy = true; $('mvOut').textContent = ''; $('mvMsg').textContent = T.mvW
  try { const c = await Link.send(API, Store, nameOf); $('mvOut').textContent = c.slice(0, 4) + ' ' + c.slice(4); $('mvMsg').textContent = T.mvOn } catch (e) { $('mvMsg').textContent = T.mvE[e.message] || T.mvE.net } finally { mvBusy = false }
}
$('mvGo').onclick = async () => {
  const T = TXT[lang], c = Link.tidy($('mvIn').value); if (mvBusy) return; if (c.length !== 8) { $('mvMsg').textContent = T.mvE.none; return }
  mvBusy = true; $('mvIn').blur(); $('mvMsg').textContent = T.mvW
  try { const n = await Link.receive(API, Store, c, KINDS, BASES, MOUTHS); drawShelf(); bookButtons(); $('mvMsg').textContent = T.mvN(n); if (n) sfx('ding', { vol: 0.35, rate: 1.1 }) } catch (e) { $('mvMsg').textContent = T.mvE[e.message] || T.mvE.net } finally { mvBusy = false }
}
$('mvIn').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) $('mvGo').click() }
$('mvX').onclick = () => { $('vMove').hidden = true }

// ---- 遊び場 ----
function wide(on) { const v = on ? 9.5 : 3.2; Object.assign(key.shadow.camera, { left: -v, right: v, top: v, bottom: -v, far: on ? 30 : 16 }); key.shadow.camera.updateProjectionMatrix(); key.position.set(3.2, 6, 3.4).multiplyScalar(on ? 2.2 : 1) }
function studio(on) { for (const o of [table, rim, floorMat]) o.visible = on; for (const c of creatures) c.group.visible = on; clay.group.visible = on && bookFrom === 'edit'; eyeGroup.visible = on; if (on) scene.background = new THREE.Color('#efe5d6') }
function spawn(m, b) {
  const tmp = Store.unpack(b, new Clay(b.n), THREE), out = rigClay(tmp, {})
  return out.creatures.map((q, i) => {
    const c = new Creature(q, makeClayMaterial(), { onEvent: (t, k) => { if (mode !== 'park') return; if (t === 'fall') { P.say('yelp'); sfx('splat', { vol: 0.5, rate: 0.85 }) } else if (t === 'step') footstep(c, k, 0.09) } })
    c._stepKind = stepKind(m.seed + i * 7919); scene.add(c.group); const sp = q.eyes.map(e => ({ p: e.p.clone().addScaledVector(e.n, e.r * 0.25), n: e.n.clone(), r: e.r, m: e.m })); c.attachEyes(sp.map(face), sp)
    const P = new Pet(c, m.voices[i] || m.voices[0], (m.seed + i * 7919) >>> 0, world, cry); P.metaId = m.id; P.heart = n => hearts(P, n); P.fond = loveLv(m) >= 3; return P
  })
}
function setWorld(kind) {
  if (world) { const pets = world.pets; world.dispose(); world = null; for (const p of pets) { p.g = null; p.release(); p.el = p.vy = 0; p.bag = []; p.cnt = 0 } }
  world = new World(scene, kind, FLOOR, { sfx }); world.cam = camera.position
  noFood(); for (const p of parkPets) { p.w = world; p.last = '' } world.pets = parkPets
  const a = world.look.amb; Snd.loop('amb', a[0], a[1], 0.8)
  document.querySelectorAll('#scn button').forEach(b => b.classList.toggle('on', b.dataset.k === kind))
}
async function openPark(id) {
  const m = Store.get(id); if (!m || parkBusy) return; parkBusy = true
  try {
    const b = await Store.body(id); if (!b) return
    parkMeta = m; $('vBook').hidden = true; $('ui').hidden = true; $('vTitle').dataset.was = $('vTitle').hidden ? '' : '1'; $('vTitle').hidden = true; $('vPark').hidden = false
    camKeep = { yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist, tx: cam.tx, ty: cam.ty, tz: cam.tz }
    mode = 'park'; studio(false); wide(true); exposure(1); spark.intensity = 0; cam.goal = null; frameTitle()
    $('scn').innerHTML = KINDS.map((k, i) => `<button data-k="${k}">${TXT[lang].park[i]}</button>`).join('')
    foodTray(); $('pkName').value = nameOf(m); $('pkSub').textContent = TXT[lang].sub(m.legs, new Date(m.at))
    setWorld(m.scene); parkPets = world.pets = spawn(m, b); drawPaintUI()
    const c = parkPets[0]; parkPets.forEach((p, i) => p.at(i * 1.2 - 0.3, 0.6 - i * 0.5)); Object.assign(cam, { yaw: 0.4, pitch: 0.36, dist: Math.max(10.5, Math.min(16, fitDist() * 1.42)), tx: 0, ty: 0.9, tz: 0.4 })
    const was = m.seen || m.at, gap = Date.now() - was, T = TXT[lang], days = Math.floor(gap / 864e5); m.seen = Date.now(); Store.save(m); drawLove()
    if (gap > 36e5) { c.at(-Math.sin(0.4) * 3.6, -Math.cos(0.4) * 3.6); c.force('welcome') } else c.say('happy')
    const note = days > 0 ? T.met(days) : !m.love ? T.pat : ''
    if (note) { $('pkSub').textContent = note; setTimeout(() => { if (parkMeta === m) $('pkSub').textContent = TXT[lang].sub(m.legs, new Date(m.at)) }, 5000) }
  } finally { parkBusy = false }
  // 図鑑にほかの子がいれば、2匹まで遊びに来る
  const others = Store.list().filter(x => x.id !== id).sort(() => Math.random() - 0.5).slice(0, 2)
  for (const o of others) {
    await new Promise(r => setTimeout(r, 1600)); if (mode !== 'park' || parkMeta !== m || parkPets.length > 3) return
    const ob = await Store.body(o.id); if (!ob || mode !== 'park' || parkMeta !== m) continue
    const l = spawn(o, ob); l.slice(1).forEach(dropPet); const p = l[0], a = Math.random() * 6.28; p.at(Math.cos(a) * 4.4, Math.sin(a) * 3.2); parkPets.push(p); p.say('hi')
  }
}
function dropPet(p) { scene.remove(p.c.group); p.c.mesh.geometry.dispose(); p.c.mesh.material.dispose(); p.c.skeleton.dispose() }
function closePark() {
  if (mode !== 'park') return
  paintEnd(); endRub(); saveLove(); noFood(); clearHearts(); saveName(); for (const p of parkPets) dropPet(p); parkPets = []; world.pets = []; world.dispose(); world = null; parkMeta = null; Snd.loop('amb', null)
  Object.assign(cam, camKeep); wide(false); studio(true); $('vPark').hidden = true; $('ui').hidden = !!$('vTitle').dataset.was; $('vTitle').hidden = !$('vTitle').dataset.was
  mode = bookFrom; frameTitle(); openBook()
}
function stepPark(dt) {
  if (!world || !parkPets.length) return; const p = parkPets[0], k = Math.min(1, dt * 2)
  if (paintOn && !pinch) { cam.tx += (p.x - cam.tx) * k; cam.tz += (p.z - cam.tz) * k; cam.ty += (FLOOR + p.el + p.c.d.H * p.s * 0.5 - cam.ty) * k }
  else if (!pinch) { cam.tx += (p.x * 0.8 - cam.tx) * k; cam.tz += (p.z * 0.8 - cam.tz) * k; cam.ty += (Math.max(0.8, p.c.d.H * 0.45) + p.el * 0.4 - cam.ty) * k }
  cam.pitch = Math.max(0.2, cam.pitch); world.step(dt, camera.position, { x: p.x, z: p.z }); stepFood(dt); stepHearts(dt)
}
// ---- 遊び場で色を塗る: 生まれた後の子に色だけ塗れる（形と骨はそのまま）。塗った色は保存の粘土に書き戻す ----
let pHid = [], paintOn = false, pstroke = null, pClay = null, pMeta = null, pUndo = [], pDirty = false, pCam = null, pColor = 0
const P_R = 0.2, linC = v => Math.pow(Math.max(0, Math.min(255, v)) / 255, 2.2)
$('ppPal').innerHTML = PAL.map((c, i) => `<button data-c="${i}" style="background:${c}" aria-label="色${i + 1}"></button>`).join('')
$('ppUndo').innerHTML = svgi('undo')
const mine = () => parkPets.filter(p => parkMeta && p.metaId === parkMeta.id)
function drawPaintUI() {
  $('pkPaint').hidden = paintOn || mode !== 'park'; $('ppBar').hidden = !paintOn; $('meal').hidden = $('scn').hidden = paintOn; $('pkDel').style.visibility = paintOn ? 'hidden' : ''
  $('ppUndo').disabled = !pUndo.length
  document.querySelectorAll('#ppPal button').forEach((b, j) => b.classList.toggle('on', j === pColor))
}
// その子だけ、その場でじっとする（回ると指の下で体が動いて塗れない。代わりにカメラを正面へ回す）
function* holdStill() { this.c.ctl = {}; for (;;) yield }
async function paintStart() {
  if (mode !== 'park' || !parkMeta || paintOn) return; Snd.init()
  const b = await Store.body(parkMeta.id); if (!b || mode !== 'park') return
  pMeta = parkMeta; pClay = Store.unpack(b, new Clay(b.n), THREE); pUndo = []; pDirty = false; paintOn = true
  noFood(); endRub()
  for (const p of mine()) { p.holdStill = holdStill; p.force('holdStill') }
  // 塗りやすく: 子を真ん中に大きく。遊具・ほかの子・ボールは隠す（地面だけ残す）
  const me = mine()[0]; pCam = { dist: cam.dist, pitch: cam.pitch, yaw: cam.yaw }; cam.goal = null; cam.dist = Math.max(3.8, Math.min(9, me.c.d.H * me.s * 4.2)); cam.pitch = 0.3
  cam.yaw = wrap(me.c.yaw + Math.atan2(me.c.d.fwd.x, me.c.d.fwd.z) + 0.4); cam.tx = me.x; cam.tz = me.z; cam.ty = FLOOR + me.el + me.c.d.H * me.s * 0.5
  pHid = []; world.group.children.forEach((o, i) => { if (i > 0 && o.visible) { o.visible = false; pHid.push(o) } }); for (const p of parkPets) if (!mine().includes(p) && p.c.group.visible) { p.c.group.visible = false; pHid.push(p.c.group) }
  sfx('sq', { vol: 0.3, rate: 1.2 }); drawPaintUI()
}
async function paintEnd() {
  if (!paintOn) return; paintOn = false; pstroke = null
  for (const p of mine()) if (p.last === 'holdStill') { if (p.g) p.g.return(); p.g = null; p.release(); p.last = '' }
  if (pCam) Object.assign(cam, pCam); pCam = null; for (const o of pHid) o.visible = true; pHid = []
  const m = pMeta, cl = pClay; pClay = null; pMeta = null; pUndo = []; drawPaintUI()
  if (!pDirty || !m || !cl) return
  const body = Store.pack(cl); m.hash = Store.hash(body)
  const img = shootPet(m); if (img) m.img = img
  await Store.setBody(m.id, body); await Store.save(m)
}
// 指の先にある、塗れる子の頂点（動いている姿で当てて、元の形の位置を返す）
const pv = new THREE.Vector3()
function paintHit(x, y) {
  const r = rayAt(x, y), o = r.origin, d = r.direction; let best = null, bt = 1e9
  for (const p of mine()) {
    const m = p.c.mesh, g = m.geometry.attributes.position, n = g.count; p.c.group.updateMatrixWorld(true)
    for (let i = 0; i < n; i += 2) { pv.fromBufferAttribute(g, i); m.applyBoneTransform(i, pv); pv.applyMatrix4(p.c.group.matrixWorld); const t = (pv.x - o.x) * d.x + (pv.y - o.y) * d.y + (pv.z - o.z) * d.z; if (t <= 0 || t >= bt) continue; const ex = o.x + d.x * t - pv.x, ey = o.y + d.y * t - pv.y, ez = o.z + d.z * t - pv.z; if (ex * ex + ey * ey + ez * ez < 0.0064) { bt = t; best = { p, i } } }
  }
  if (!best) return null
  return { p: best.p, rest: new THREE.Vector3().fromBufferAttribute(best.p.c.mesh.geometry.attributes.position, best.i) }
}
function paintAt(h) {
  if (pstroke && pstroke.last && pstroke.last.distanceTo(h.rest) < P_R * 0.15) return
  if (pstroke) pstroke.last = h.rest.clone()
  const col = PAL[pColor], rgb = [parseInt(col.slice(1, 3), 16), parseInt(col.slice(3, 5), 16), parseInt(col.slice(5, 7), 16)]
  pClay.opPaint(h.rest, P_R, rgb); pDirty = true
  // 見えている形の頂点の色を、塗った所だけ作り直す
  const out = [0, 0, 0], R2 = (P_R + pClay.h * 2) ** 2
  for (const p of mine()) {
    const g = p.c.mesh.geometry, P = g.attributes.position.array, C = g.attributes.color, a = C.array; let hit = false
    for (let i = 0; i < g.attributes.position.count; i++) { const dx = P[i * 3] - h.rest.x, dy = P[i * 3 + 1] - h.rest.y, dz = P[i * 3 + 2] - h.rest.z; if (dx * dx + dy * dy + dz * dz > R2) continue; pClay.sampleC(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], pClay.c, out); a[i * 3] = linC(out[0]); a[i * 3 + 1] = linC(out[1]); a[i * 3 + 2] = linC(out[2]); hit = true }
    if (hit) C.needsUpdate = true
  }
  const now = performance.now(); if (now - lastSq > 220) { lastSq = now; sfx('sq', { vol: 0.14, rate: 1.4 }) }
  drawPaintUI()
}
function paintUndoPush() { pUndo.push({ c: pClay.c.slice(), cols: mine().map(p => p.c.mesh.geometry.attributes.color.array.slice()) }); if (pUndo.length > 6) pUndo.shift() }
function paintUndo() {
  const u = pUndo.pop(); if (!u || !pClay) return; pClay.c.set(u.c)
  mine().forEach((p, i) => { const C = p.c.mesh.geometry.attributes.color; if (u.cols[i] && u.cols[i].length === C.array.length) { C.array.set(u.cols[i]); C.needsUpdate = true } })
  sfx('slump', { vol: 0.4, rate: 1.3 }); drawPaintUI()
}
// 図鑑の写真を撮り直す: その子だけを、棚の壁と同じ色の前で
function shootPet(m) {
  const p = mine()[0]; if (!p) return ''
  const s2 = new THREE.Scene(), k2 = new THREE.DirectionalLight(0xffffff, 2.4), grp = p.c.group, par = grp.parent, w = innerWidth, h = innerHeight, ex = renderer.toneMappingExposure
  s2.background = PALBG; k2.position.set(3, 6, 4); s2.add(new THREE.HemisphereLight(0xffffff, 0xd8c8b4, 1.5), k2)
  let img = ''
  try {
    s2.add(grp); grp.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(p.c.mesh), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3())
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(p.c.mesh.getWorldQuaternion(new THREE.Quaternion())), a = Math.atan2(camera.position.x - c.x, camera.position.z - c.z)
    const r = Math.max(sz.y, Math.hypot(sz.x, sz.z) * 0.92) * 0.56, pc = new THREE.PerspectiveCamera(26, 1, 0.1, 80), D = r / Math.tan(13 * Math.PI / 180) + sz.z * 0.25
    pc.position.set(c.x + Math.sin(a) * Math.cos(0.2) * D, c.y + Math.sin(0.2) * D, c.z + Math.cos(a) * Math.cos(0.2) * D); pc.lookAt(c)
    renderer.setPixelRatio(1); renderer.setSize(280, 280, false); renderer.toneMappingExposure = 1; renderer.render(s2, pc)
    const cv = document.createElement('canvas'); cv.width = cv.height = 280; cv.getContext('2d').drawImage(canvas, 0, 0); img = cv.toDataURL('image/jpeg', 0.86)
  } catch (e) {}
  if (par) par.add(grp); renderer.toneMappingExposure = ex; renderer.setPixelRatio(pr); resize()
  return img
}
$('pkPaint').onclick = paintStart
$('ppOk').onclick = () => { sfx('plop', { vol: 0.5, rate: 1.2 }); paintEnd() }
$('ppUndo').onclick = paintUndo
$('ppPal').onclick = e => { const b = e.target.closest('button'); if (b) { Snd.init(); pColor = +b.dataset.c; drawPaintUI() } }
// ---- ごはん: 下の皿から引っぱって、口の近くまで持っていくと食べる。離すと地面に落ちて食べに来る ----
const fv = new THREE.Vector3(), fm = new THREE.Vector3()
function noFood() { if (world && world.treat) { scene.remove(world.treat.m); world.treat = null } }
function foodTray() {
  const el = $('meal'); if (el.children.length) { [...el.children].forEach((b, i) => b.setAttribute('aria-label', TXT[lang].foods[i])); return }
  // 実物の粘土を撮って絵にする
  const s2 = new THREE.Scene(), pc = new THREE.PerspectiveCamera(26, 1, 0.1, 20), k2 = new THREE.DirectionalLight(0xffffff, 2.2), ex = renderer.toneMappingExposure
  s2.background = new THREE.Color('#fff8ec'); k2.position.set(1.5, 3, 3); s2.add(new THREE.HemisphereLight(0xffffff, 0xd8c8b4, 1.6), k2); pc.position.set(0.35, 0.5, 2.9); pc.lookAt(0, 0.03, 0)
  renderer.setPixelRatio(1); renderer.setSize(144, 144, false); renderer.toneMappingExposure = 1
  for (let i = 0; i < 4; i++) {
    const m = makeFood(i), b = document.createElement('button'), im = new Image(), cv = document.createElement('canvas'); s2.add(m); renderer.render(s2, pc); s2.remove(m)
    cv.width = cv.height = 144; cv.getContext('2d').drawImage(canvas, 0, 0); im.src = cv.toDataURL('image/png'); im.alt = ''; im.draggable = false; b.append(im); b.setAttribute('aria-label', TXT[lang].foods[i]); el.append(b); feedBy(b, i)
  }
  renderer.toneMappingExposure = ex; renderer.setPixelRatio(pr); resize()
}
function newFood(k, x, y) {
  noFood(); const m = makeFood(k); scene.add(m); sfx('plop', { vol: 0.3, rate: 1.2 })
  return world.treat = { m, k, p: m.position, st: 'held', x, y, x0: x, y0: y, t: 0, n: 0, vy: 0, done: false }
}
function callPets() { for (const q of parkPets) if (!q.held && !q.dining && q.c.state !== 'fall') q.force('dine') }
function feedBy(b, k) {
  let id = null, T = null
  b.addEventListener('pointerdown', e => { if (id !== null || mode !== 'park' || !parkPets.length) return; e.preventDefault(); Snd.init(); if (document.activeElement === $('pkName')) $('pkName').blur(); id = e.pointerId; try { b.setPointerCapture(id) } catch (x) {} T = newFood(k, e.clientX, e.clientY); T.lift = e.pointerType === 'touch' ? 34 : 0; b.classList.add('held'); callPets() })
  b.addEventListener('pointermove', e => { if (e.pointerId === id && T) { T.x = e.clientX; T.y = e.clientY - T.lift } })
  const end = e => { if (e.pointerId !== id) return; id = null; b.classList.remove('held'); const t = T; T = null; if (world && t === world.treat && t.st === 'held') { if (Math.hypot(e.clientX - t.x0, e.clientY - t.y0) < 14) toss(t); else t.st = 'fall' } }
  b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end); b.addEventListener('contextmenu', e => e.preventDefault())
  b.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && world && parkPets.length && !e.repeat) { e.preventDefault(); toss(newFood(k, 0, 0)); callPets() } })
}
// 触っただけなら、足もとへ置く
function toss(t) { const q = parkPets[0], d = fv.copy(camera.position).sub(fm.set(q.x, 0, q.z)).setY(0).normalize(); t.st = 'fall'; t.p.set(q.x + d.x * 1.6, FLOOR + 1.6, q.z + d.z * 1.6) }
function mouthOf(q, out) {
  const l = q.c.eyes, e = l.find(o => o.g.userData.mouth); if (e) return e.g.getWorldPosition(out)
  if (l.length) { out.set(0, 0, 0); for (const o of l) out.add(o.g.getWorldPosition(fv)); out.multiplyScalar(1 / l.length); out.y -= 0.42 * q.s; return out }
  const a = q.c.head || 0; return out.set(q.x + Math.sin(a) * q.c.d.Rb * q.s, FLOOR + q.el + q.c.d.H * 0.55 * q.s, q.z + Math.cos(a) * q.c.d.Rb * q.s)
}
const px = v => { fv.copy(v).project(camera); return { x: (fv.x + 1) * innerWidth / 2, y: (1 - fv.y) * innerHeight / 2 } }
function stepFood(dt) {
  const t = world.treat; if (!t) return
  t.t += dt; const M = new THREE.Vector3()
  if (t.st === 'held') {
    mouthOf(parkPets[0], M); const nrm = camera.getWorldDirection(new THREE.Vector3()), X = planeHit(rayAt(t.x, t.y), M, nrm, fm)
    if (X) { X.y = Math.max(FLOOR + 0.35, X.y); X.addScaledVector(fv.copy(camera.position).sub(X).normalize(), Math.max(...parkPets.map(q => q.c.d.Rb * q.s)) + 0.5); t.p.lerp(X, t.t < 0.05 ? 1 : 1 - Math.exp(-28 * dt)) }
    t.m.quaternion.copy(camera.quaternion)
    if (Math.hypot(t.x - t.x0, t.y - t.y0) > 24) {
      let best = null, bd = 1e9; const F = px(t.p); for (const q of parkPets) { const m = px(mouthOf(q, M)), e = px(M.set(M.x, M.y + q.c.d.Rb * q.s, M.z)), th = Math.max(52, Math.hypot(e.x - m.x, e.y - m.y) * 0.9), d = Math.hypot(F.x - m.x, F.y - m.y) / th; if (d < bd) { bd = d; best = q } }
      if (best && bd < 2.2) best.c.puff = Math.max(best.c.puff, 0.2)
      if (bd < 1) eat(t, best)
    }
  } else if (t.st === 'fall') {
    const l = Math.hypot(t.p.x, t.p.z), lim = PARK_R - 0.4; if (l > lim) { t.p.x *= lim / l; t.p.z *= lim / l }
    t.vy -= 9 * dt; t.p.y += t.vy * dt; if (t.p.y < FLOOR + 0.33) { if (t.vy < -1.5) sfx('plop', { vol: 0.25, rate: 0.9 }); t.p.y = FLOOR + 0.33; t.vy *= -0.3 }
    callPets(); for (const q of parkPets) if (!q.held && q.c.state === 'alive' && Math.hypot(q.x - t.p.x, q.z - t.p.z) < q.reach + 0.45) { eat(t, q); break }
  } else if (t.st === 'eat') {
    mouthOf(t.pet, M); M.add(fv.copy(camera.position).sub(M).normalize().multiplyScalar(0.36)); t.p.lerp(M, 1 - Math.exp(-14 * dt)); t.m.quaternion.copy(camera.quaternion)
    const n = Math.floor((t.t - 0.55) / 0.34); t.m.scale.setScalar(FOOD_S * [1, 0.8, 0.58, 0.36, 0.001][Math.max(0, Math.min(4, t.n))])
    if (n >= 0 && n >= t.n && t.n < 4) { t.n++; t.pet.c.puff = 0.9; sfx('bite', { vol: 0.5, rate: 0.9, jitter: 0.12 }); world.burst(t.p.x, t.p.y - FLOOR, t.p.z, FOOD_COL[t.k], 4, 1.4, 0.04) }
    if (t.n >= 4 && t.t > 2.1) { const q = t.pet; noFood(); q.say('happy'); q.hop(3); hearts(q, 3); addLove(q, 3); saveLove(); return }
  }
  if (!t.done) for (const q of parkPets) for (const e of q.c.eyes) if (!e.g.userData.mouth) { e.target.copy(t.p); e.next = 0.3 }
}
function eat(t, q) { t.st = 'eat'; t.pet = q; t.t = 0; t.done = true; if (q.c.state === 'sleep') q.wake(); if (!q.held) q.force('munch') }
function petAt(x, y) {
  const r = rayAt(x, y), o = r.origin, d = r.direction, list = mode === 'park' ? parkPets.map(p => ({ p, c: p.c, el: p.el })) : mode === 'birth' ? creatures.filter(c => c.state !== 'birth').map(c => ({ c, el: 0 })) : []
  let best = null, bt = 1e9, v = new THREE.Vector3()
  for (const q of list) { const g = q.c.mesh.geometry.attributes.position, n = g.count; for (let i = 0; i < n; i += 5) { v.fromBufferAttribute(g, i); q.c.mesh.applyBoneTransform(i, v); v.applyMatrix4(q.c.group.matrixWorld); const t = v.clone().sub(o).dot(d); if (t > 0 && t < bt && o.clone().addScaledVector(d, t).distanceTo(v) < 0.14) { bt = t; best = q } } }
  return best
}
// ---- なでる・なつく ----
let rub = null, loveDirty = new Set(); const heartPool = [], heartsOn = []
const LOVE = [6, 25, 60, 120, 220], loveLv = m => LOVE.filter(n => (m.love || 0) >= n).length
const HEART = '<svg viewBox="0 0 24 24"><path d="M12 20.5C5 15.3 3 12 3 8.600 3 5.900 5 4 7.400 4c2 0 3.600 1.100 4.600 3 1-1.900 2.600-3 4.600-3C19 4 21 5.900 21 8.600c0 3.400-2 6.700-9 11.900z"/></svg>'
function drawLove() { const n = loveLv(parkMeta); $('pkLove').innerHTML = LOVE.map((_, i) => `<i class="${i < n ? 'on' : ''}">${HEART}</i>`).join(''); $('pkLove').setAttribute('aria-label', `${TXT[lang].love} ${n}/5`) }
function hearts(q, n) {
  for (let i = 0; i < n && heartsOn.length < 40; i++) {
    const m = heartPool.pop() || makeHeart(), w = q.c.d.Rb * q.s, P = new THREE.Vector3(q.x, FLOOR + q.el + q.c.d.H * q.s, q.z), rt = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0)
    P.addScaledVector(rt, (Math.random() - 0.5) * w * 2.2); P.y += Math.random() * w * 0.5; P.addScaledVector(fv.copy(camera.position).sub(P).normalize(), w * 0.3)
    m.position.copy(P); m.scale.setScalar(0.001); scene.add(m); heartsOn.push({ m, t: -i * 0.07, life: 1.2 + Math.random() * 0.4, s: 0.15 + Math.random() * 0.07, ph: Math.random() * 6.28, rt })
  }
}
function stepHearts(dt) {
  for (let i = heartsOn.length - 1; i >= 0; i--) {
    const h = heartsOn[i]; h.t += dt; if (h.t < 0) continue; const u = h.t / h.life
    if (u >= 1) { scene.remove(h.m); heartPool.push(h.m); heartsOn.splice(i, 1); continue }
    h.m.position.y += dt * 1.05 * (1 - u * 0.4); h.m.position.addScaledVector(h.rt, Math.cos(h.t * 5 + h.ph) * dt * 0.3)
    const k = u < 0.16 ? u / 0.16 * 1.25 : u < 0.28 ? 1.25 - (u - 0.16) / 0.12 * 0.25 : u > 0.72 ? (1 - u) / 0.28 : 1
    h.m.scale.setScalar(Math.max(0.001, h.s * k)); h.m.quaternion.copy(camera.quaternion); h.m.rotateZ(Math.sin(h.t * 5 + h.ph) * 0.22)
  }
}
function clearHearts() { for (const h of heartsOn) { scene.remove(h.m); heartPool.push(h.m) } heartsOn.length = 0 }
// なでて増えるのは1日20まで（ハートは何度でも出る）。下がることはない
function addLove(q, n, daily) {
  const m = Store.get(q.metaId); if (!m) return
  if (daily) { const d = new Date().toDateString(); if (m.day !== d) { m.day = d; m.dayN = 0 } if (m.dayN >= 20) return; m.dayN += n }
  const a = loveLv(m); m.love = (m.love || 0) + n; loveDirty.add(m.id); const b = loveLv(m); q.fond = b >= 3
  if (b > a) { hearts(q, 14); sfx('ding', { vol: 0.35, rate: 1.15 }); q.hop(3); if (m === parkMeta) drawLove() }
}
function saveLove() { for (const id of loveDirty) { const m = Store.get(id); if (m) Store.save(m) } loveDirty.clear() }
function endRub() { if (rub && rub.n) saveLove(); rub = null }
function rubMove(x, y) {
  const s = Math.hypot(x - rub.x, y - rub.y), q = rub.q; rub.x = x; rub.y = y; if (mode !== 'park' || !parkPets.includes(q)) { rub = null; return }
  // 体の上をこすっている分だけ数える
  const a = px(fm.set(q.x, FLOOR + q.el + q.c.d.H * 0.5 * q.s, q.z)), b = px(fm.set(q.x, FLOOR + q.el + q.c.d.H * q.s, q.z)), rad = Math.max(56, Math.hypot(a.x - b.x, a.y - b.y) * 1.5)
  if (Math.hypot(x - a.x, y - a.y) > rad) return
  rub.d += Math.min(s, 60); if (rub.d < 48) return; rub.d = 0; rub.n++
  q.rubT = 1.1; q.c.cozy = 1; q.c.puff = Math.max(q.c.puff, 0.45); hearts(q, 1); sfx('sq', { vol: 0.18, rate: 1.5, jitter: 0.12 })
  if (q.c.state === 'alive' && !q.held && !q.dining && q.last !== 'munch' && !(q.g && q.last === 'cuddle')) q.force('cuddle')
  if (q.c.state !== 'sleep' && rub.n % 4 === 1) q.say('happy', 0.5)
  addLove(q, 1, true)
}
// 触る: 生き物なら鳴いて跳ねる。地面ならそこへボールを投げる
function tap(x, y) {
  const best = petAt(x, y), r = rayAt(x, y), o = r.origin, d = r.direction, v = new THREE.Vector3()
  if (best) { if (best.p) { best.p.poke(); hearts(best.p, 1); addLove(best.p, 1, true); saveLove() } else say(best.c, 'happy'); return }
  // 遊具を触ると、そこで遊ぶ
  if (mode === 'park' && world) { let s = null, sd = 0.95; for (const q of world.spots) { v.set(q.x, FLOOR + 0.9, q.z); const t = v.clone().sub(o).dot(d), e = o.clone().addScaledVector(d, t).distanceTo(v); if (t > 0 && e < sd) { sd = e; s = q } } if (s && world.free(s.act)) { sfx('sq', { vol: 0.25, rate: 1.2 }); parkPets[0].force(s.act); return } }
  if (mode === 'park' && world) { const t = (FLOOR - o.y) / d.y; if (t > 0) { const q = o.clone().addScaledVector(d, t); if (Math.hypot(q.x, q.z) < PARK_R + 1.5) { world.throwBall(q.x, q.z, camera.position); sfx('sq', { vol: 0.25, rate: 1.2 }); parkPets[0].force('kick') } } }
}
$('scn').onclick = e => { const b = e.target.closest('button'); if (!b || !parkMeta || b.dataset.k === world.kind) return; parkMeta.scene = b.dataset.k; Store.save(parkMeta); setWorld(b.dataset.k) }
$('pkBack').onclick = closePark
function saveName() { if (!parkMeta) return; const v = $('pkName').value.trim(); if (v && v !== nameOf(parkMeta)) { parkMeta.call = v.slice(0, 10); Store.save(parkMeta) } $('pkName').value = nameOf(parkMeta) }
$('pkName').onchange = saveName; $('pkName').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) e.target.blur() }
$('pkDel').onclick = () => { $('byeT').textContent = TXT[lang].bye(nameOf(parkMeta)); $('vBye').hidden = false }
$('byeN').onclick = () => { $('vBye').hidden = true }
$('byeY').onclick = async () => { const id = parkMeta.id; $('vBye').hidden = true; await Store.remove(id); closePark() }
Store.ready.then(bookButtons)

// ---- ループ ----
let last = performance.now(), fpsAcc = 0, fpsN = 0, fps = 60, frameMs = 0
const frameStats = { samples: null, csamples: null, updMs: 0, remeshMs: 0, maxRemesh: 0, frames: 0, slow: 0 }
function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.1, (now - last) / 1000); last = now
  const t0 = performance.now()
  if (mode === 'edit') {
    applyStroke(dt)
    const n = clay.remesh(clay.dirty.size > 40 ? 9999 : 40); if (n) { frameStats.remeshMs = clay.stat.remeshMs; frameStats.maxRemesh = Math.max(frameStats.maxRemesh, clay.stat.remeshMs) }
    lookEyesAtCamera()
  } else {
    let lightK = 1
    if (mode === 'park') stepPark(dt)
    else if (mode === 'birth') for (const c of creatures) { c.setCam(camera.position); c.step(dt); lightK = Math.min(lightK, c.light); if (c.state === 'alive') { c.chat = (c.chat ?? 4 + Math.random() * 5) - dt; if (c.chat < 0) { say(c, 'hi', 0.45); c.chat = 6 + Math.random() * 8 } } }
    exposure(lightK); spark.intensity = (1 - lightK) * 5.5
    const c0 = mode === 'birth' && creatures[0]
    if (c0) {
      spark.position.set(c0.rootPos.x, c0.rootPos.y + 1.6, c0.rootPos.z + 0.8)
      if (!orbit && !pinch) { cam.tx += (c0.rootPos.x - cam.tx) * Math.min(1, dt * 2); cam.tz += (c0.rootPos.z - cam.tz) * Math.min(1, dt * 2); cam.ty += (Math.max(0.7, c0.d.H * 0.5 + 0.2) - cam.ty) * Math.min(1, dt * 2) }
    }
  }
  if (cam.goal) { cam.dist += (cam.goal.dist - cam.dist) * Math.min(1, dt * 1.5); cam.pitch += (cam.goal.pitch - cam.pitch) * Math.min(1, dt * 1.5) }
  if (mode === 'edit') { cam.tx += (0 - cam.tx) * Math.min(1, dt * 4); cam.tz += (0 - cam.tz) * Math.min(1, dt * 4); cam.ty += (0.95 - cam.ty) * Math.min(1, dt * 4) }
  applyCamera()
  frameStats.updMs = performance.now() - t0
  const tUpd = frameStats.updMs
  if (mode !== 'book') renderer.render(scene, camera)   // 図鑑は不透明で全部隠れる
  frameStats.frames++
  frameMs = performance.now() - t0
  fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0 }
  if (frameMs > 24) frameStats.slow++
  if (stroke && !stroke.cut && frameStats.samples) frameStats.samples.push([tUpd, frameMs, dt * 1000])
  if (mode !== 'edit' && frameStats.csamples) frameStats.csamples.push([tUpd, frameMs, dt * 1000])
}

// ---- 初期形・検査用の窓口 ----
function resetClay() { clay.reset(); clay.addBall(0, FLOOR + 0.85, 0, 0.85); clay.dirtyAll(); clay.remesh(999); rebuildEyes(); updateUndo() }
resetClay()
// 試験用: 形を作る
function build(spec) {
  clay.f.fill(-1); for (let i = 0; i < clay.f.length; i++) { clay.c[i * 3] = 222; clay.c[i * 3 + 1] = 154; clay.c[i * 3 + 2] = 118 }
  clay.eyes.length = 0; clay.undo.length = 0
  for (const s of spec) {
    if (s.ball) clay.addBall(s.ball[0], s.ball[1], s.ball[2], s.ball[3], 0.1, s.col)
    else if (s.limb) { clay.snapF.set(clay.f); clay.snapC.set(clay.c); const a = s.limb; clay.opAdd(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], 0.1, s.col || clay.color) }
    else if (s.mouth) clay.addEye(new THREE.Vector3(s.mouth[0], s.mouth[1], s.mouth[2]), new THREE.Vector3(s.mouth[3], s.mouth[4], s.mouth[5]).normalize(), s.mouth[6], s.mouth[7])
    else if (s.eye) clay.addEye(new THREE.Vector3(s.eye[0], s.eye[1], s.eye[2]), new THREE.Vector3(s.eye[3], s.eye[4], s.eye[5]).normalize(), s.eye[6])
  }
  clay.dirtyAll(); clay.remesh(999); rebuildEyes(); updateUndo()
}
function simulate(sec, dt = 1 / 60) {
  const n = Math.round(sec / dt), tv = new THREE.Vector3(), tr = creatures.map(() => ({ minAll: 1e9, maxY: 0, bad: 0, far: 0, notAlive: 0, longest: 0, run: 0, fallT: 0 }))
  for (let i = 0; i < n; i++) creatures.forEach((c, k) => {
    c.setCam(camera.position); c.step(dt)
    const T = tr[k]
    if (i % 12 === 0) {
      const g = c.mesh.geometry, nv = g.attributes.position.count; let mn = 1e9
      for (let v = 0; v < nv; v += 3) { tv.fromBufferAttribute(g.attributes.position, v); c.mesh.applyBoneTransform(v, tv); if (tv.y < mn) mn = tv.y; if (!isFinite(tv.x + tv.y + tv.z)) T.bad++; if (Math.abs(tv.x) > 7 || tv.y > 6 || Math.abs(tv.z) > 7) T.far++ }
      T.minAll = Math.min(T.minAll, mn); T.maxY = Math.max(T.maxY, c.rootPos.y)
    }
    if (c.state === 'fall' || c.state === 'recover') { T.fallT += dt }
    if (c.state !== 'alive') { T.run += dt; T.longest = Math.max(T.longest, T.run) } else T.run = 0
  })
  return creatures.map((c, k) => ({ metrics: { ...c.metrics }, state: c.state, falls: c.falls, mode: c.d.mode, legs: c.d.nLeg, counts: c.d.counts, branches: c.d.branchesFound, chains: c.d.chainsTotal, trk: tr[k], pos: [c.rootPos.x, c.rootPos.y, c.rootPos.z].map(v => +v.toFixed(3)), corr: +(c.corr || 0).toFixed(3), fwd: c.d.how }))
}
window.cp = { FL: FLOOR, VOL_MAX, get volNow() { return clay.volume() }, petAt, get rub() { return rub },
  Store, openBook, openPark, closePark, get world() { return world }, get pets() { return parkPets }, get voices() { return voicesNow }, cry, tap, stepPark, makeVoice,
  clay, THREE, scene, camera, renderer, cam, build, birth, back, simulate, resetClay, frameStats, get fps() { return fps }, get frameMs() { return frameMs },
  mouth: (i, v) => mouthOf(parkPets[i], v), newFood, get treat() { return world && world.treat },
  get creatures() { return creatures }, get mode() { return mode }, get birthInfo() { return birthInfo }, setTool, setColor, rayAt, get tool() { return tool }, setSize(i) { sizeIdx = i; setSizeIcon() },
  paint: { start: paintStart, end: paintEnd, hit: paintHit, at: paintAt, undo: paintUndo, get on() { return paintOn }, get clay() { return pClay } },
  comps: () => labelComponents(clay).comps.map(c => c.count), applyCamera, project(p) { const v = p.clone().project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight] }, rebuildEyes,
}
// ---- 題名の画面: 見本の生き物を置いておき、始めたら丸い粘土に戻す ----
const DEMO = [{ ball: [0, 1.0, 0, 0.62] }, ...[[-0.35, 0.3], [0.35, 0.3], [-0.35, -0.3], [0.35, -0.3]].map(([x, z]) => ({ limb: [x, 0.8, z, x * 1.4, 0.13, z * 1.3, 0.17, 0.145] })), { limb: [0, 1.3, 0.25, 0, 2.3, 0.55, 0.2, 0.17] }, { ball: [0, 2.4, 0.65, 0.35] }, { limb: [0, 1.0, -0.45, 0, 1.25, -1.05, 0.15, 0.09] }, { eye: [-0.15, 2.5, 0.97, 0, 0, 1, 0.1] }, { eye: [0.15, 2.5, 0.97, 0, 0, 1, 0.1] }, { mouth: [0, 2.27, 0.965, 0, -0.35, 1, 0.1, 2] }]
function startGame() { Snd.init(); resetClay(); cam.yaw = 0.45; cam.dist = fitDist(); $('vTitle').hidden = true; $('ui').hidden = false; frameTitle(); bookButtons() }
$('bStart').onclick = startGame
if (qs.get('shot')) startGame(); else { build(DEMO); cam.yaw = 0.4; cam.dist = fitDist() * (innerWidth > innerHeight ? 1.35 : 1.45) }
window.__clayReady = true
setTimeout(() => $('load').classList.add('off'), 250)
requestAnimationFrame(frame)
