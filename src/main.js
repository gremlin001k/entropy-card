import './style.css'
import QRCode from 'qrcode'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'

const $ = (id) => document.getElementById(id)
const FONT = '"Barlow Condensed", Impact, "Arial Narrow", sans-serif'
const SHOW_QR = true // false = на обороте просто большой значок

// ---------- сцена ----------
const canvas = $('scene')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x000000)

const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100)
camera.position.set(0, 0, 10)

scene.add(new THREE.AmbientLight(0xffffff, 0.6))
const key = new THREE.DirectionalLight(0xffffff, 2.2)
key.position.set(3, 4, 6)
scene.add(key)
const keyBack = new THREE.DirectionalLight(0xffffff, 1.6)
keyBack.position.set(-3, 3, -6)
scene.add(keyBack)
const rim = new THREE.PointLight(0xff2a2a, 25, 20)
rim.position.set(-5, -2, 3)
scene.add(rim)

// ---------- пост-обработка ----------
const composer = new EffectComposer(renderer)
composer.addPass(new RenderPass(scene, camera))
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.4, 0.85)
composer.addPass(bloom)
composer.addPass(new OutputPass())

// ---------- волновая сетка ----------
const gridGeo = new THREE.PlaneGeometry(26, 26, 40, 40)
const grid = new THREE.Mesh(
  gridGeo,
  new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.12 })
)
grid.rotation.x = -Math.PI / 2.3
grid.position.y = -3.6
grid.position.z = -4
scene.add(grid)

// ---------- логотип на фоне ----------
const BG_Y = 3
const BG_Y_PORTRAIT = 2.4
const BG_WIDTH = 14
const BG_OPACITY = 0.35
let bgY = BG_Y

const bgLogoMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: BG_OPACITY, depthWrite: false })
const bgLogo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), bgLogoMat)
bgLogo.position.set(0, BG_Y, -5)
bgLogo.visible = false
scene.add(bgLogo)

new THREE.TextureLoader().load('/logo.png', (tex) => {
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy()
  bgLogoMat.map = tex
  bgLogoMat.needsUpdate = true
  bgLogo.userData.ratio = tex.image.width / tex.image.height
  layoutBgLogo()
  bgLogo.visible = true
})

// ---------- карточка ----------
const W = 1024, H = 640
function makeCanvasTexture() {
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return { c, ctx: c.getContext('2d'), t }
}
const F = makeCanvasTexture() // лицо
const B = makeCanvasTexture() // оборот

const edge = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, metalness: 0.9, roughness: 0.25 })
const front = new THREE.MeshStandardMaterial({ map: F.t, metalness: 0.3, roughness: 0.35 })
const back = new THREE.MeshStandardMaterial({ map: B.t, metalness: 0.3, roughness: 0.35 })

// порядок граней: +x, -x, +y, -y, +z (перед), -z (зад)
const card = new THREE.Mesh(new THREE.BoxGeometry(5.12, 3.2, 0.12), [edge, edge, edge, edge, front, back])
scene.add(card)

// ---------- ранги карточки ----------
// min = с какого PnL% (с учётом плеча) начинается ранг. Пороги меняй под себя.
const TIERS = [
  { min: -Infinity, name: null, color: '#ff5a5a', border: 'rgba(255,255,255,0.3)', lineWidth: 3, edge: 0x1a1a1a, rim: 0xff2a2a, bloom: 0.35, particles: 0 }, // убыток
  { min: 0,   name: null,        color: '#62c28f', border: 'rgba(255,255,255,0.3)', lineWidth: 3, edge: 0x1a1a1a, rim: 0xff2a2a, bloom: 0.35, particles: 0 },
  { min: 50,  name: 'SILVER',    color: '#dfe6ee', border: '#dfe6ee', lineWidth: 4, edge: 0xc9d1da, rim: 0xdfe6ee, bloom: 0.45, particles: 0 },
  { min: 150, name: 'GOLD',      color: '#ffc94a', border: '#ffc94a', lineWidth: 5, edge: 0xffc94a, rim: 0xffb300, bloom: 0.6,  particles: 70 },
  { min: 400, name: 'LEGENDARY', color: '#b9a7f5', border: '#b9a7f5', lineWidth: 6, edge: 0xb9a7f5, rim: 0x8f6bff, bloom: 0.85, particles: 160 },
]

function getTier(pct) {
  let t = TIERS[0]
  for (const x of TIERS) if (pct >= x.min) t = x
  return t
}

// частицы вокруг карточки (видны с GOLD)
const PN = 160
const pPos = new Float32Array(PN * 3)
for (let i = 0; i < PN; i++) {
  pPos[i * 3] = (Math.random() - 0.5) * 9
  pPos[i * 3 + 1] = (Math.random() - 0.5) * 7
  pPos[i * 3 + 2] = (Math.random() - 0.5) * 3 + 0.5
}
const pGeo = new THREE.BufferGeometry()
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3))
pGeo.setDrawRange(0, 0)
const pMat = new THREE.PointsMaterial({
  size: 0.06, color: 0xffffff, transparent: true, opacity: 0,
  depthWrite: false, blending: THREE.AdditiveBlending,
})
scene.add(new THREE.Points(pGeo, pMat))

let bloomTarget = 0.35
let particlesTarget = 0

function applyTier(tier) {
  edge.color.set(tier.edge)
  edge.emissive.set(tier.name ? tier.edge : 0x000000)
  edge.emissiveIntensity = tier.name ? 0.25 : 0
  rim.color.set(tier.rim)
  bloomTarget = tier.bloom
  pMat.color.set(tier.color)
  pGeo.setDrawRange(0, tier.particles)
  particlesTarget = tier.particles ? 0.9 : 0
}

// ---------- картинки для канваса ----------
const wordmark = new Image() // /public/logo.png (надпись entropy.io)
const icon = new Image()     // /public/icon.png (значок iO)
let wordmarkReady = false
let iconReady = false
wordmark.onload = () => { wordmarkReady = true; redraw() }
icon.onload = () => { iconReady = true; redraw() }

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

// значок iO по центру (cx, cy); если файла нет, рисуем текст
function drawIcon(ctx, cx, cy, size) {
  if (iconReady) {
    const s = size / Math.max(icon.width, icon.height)
    ctx.drawImage(icon, cx - (icon.width * s) / 2, cy - (icon.height * s) / 2, icon.width * s, icon.height * s)
  } else {
    ctx.save()
    ctx.fillStyle = '#fff'
    ctx.font = `800 ${size}px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('iO', cx, cy)
    ctx.restore()
  }
}

// ---------- данные ----------
function readInputs() {
  return {
    ticker: $('ticker').value.trim().toUpperCase() || 'TICKER',
    side: $('side').value,
    entry: parseFloat($('entry').value) || 0,
    exit: parseFloat($('exit').value) || 0,
    lev: parseFloat($('lev').value) || 1,
    ref: $('ref').value.trim() || 'gremlin',
  }
}

function calcPnl({ side, entry, exit, lev }) {
  if (!entry) return 0
  const dir = side === 'LONG' ? 1 : -1
  return dir * ((exit - entry) / entry) * 100 * lev
}

function updatePreview(d, pct) {
  const win = pct >= 0
  const el = $('pv-pnl')
  el.textContent = `${win ? '+' : ''}${pct.toFixed(2)}%`
  el.className = win ? 'win' : 'loss'
  $('pv-hint').textContent =
    d.side === 'LONG' ? 'LONG: profit if exit > entry' : 'SHORT: profit if exit < entry'
}

// ---------- лицевая сторона (в стиле их карточки) ----------
function drawFront() {
  const d = readInputs()
  const pct = calcPnl(d)
  const win = pct >= 0
  const tier = getTier(pct)
  const accent = tier.color
  const { ctx } = F
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  const g = ctx.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, '#080808')
  g.addColorStop(1, '#151515')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)

  ctx.strokeStyle = tier.border
  ctx.lineWidth = tier.lineWidth
  ctx.strokeRect(24, 24, W - 48, H - 48)

  // тикер + пилюля
  ctx.fillStyle = '#fff'
  ctx.font = `800 52px ${FONT}`
  ctx.fillText(d.ticker, 64, 110)
  const tw = ctx.measureText(d.ticker).width

  const label = `${d.side} ${d.lev}x`
  ctx.font = `700 30px ${FONT}`
  const lw = ctx.measureText(label).width + 36
  ctx.save()
  ctx.globalAlpha = 0.2
  ctx.fillStyle = accent
  rr(ctx, 64 + tw + 20, 68, lw, 52, 26)
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = accent
  ctx.fillText(label, 64 + tw + 38, 105)

  // дата и пометка
  ctx.textAlign = 'right'
  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  ctx.font = '500 22px system-ui, sans-serif'
  const date = new Date().toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  })
  ctx.fillText(date, W - 64, 100)
  ctx.fillText('community-made', W - 64, 130)
  ctx.textAlign = 'left'

  // большая цифра с авто-подгонкой по ширине
  const txt = `${win ? '+' : '-'}${Math.abs(pct).toFixed(2)}%`
  let size = 300
  ctx.font = `800 ${size}px ${FONT}`
  while (ctx.measureText(txt).width > W - 128 && size > 80) {
    size -= 10
    ctx.font = `800 ${size}px ${FONT}`
  }
  ctx.fillStyle = accent
  ctx.fillText(txt, 64, 370)

  // вход / выход
  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  ctx.font = '500 24px system-ui, sans-serif'
  ctx.fillText('Entry Price', 64, 448)
  ctx.fillText('Exit Price', 380, 448)
  ctx.fillStyle = '#fff'
  ctx.font = '700 40px system-ui, sans-serif'
  ctx.fillText('$' + d.entry.toLocaleString('en-US'), 64, 495)
  ctx.fillText('$' + d.exit.toLocaleString('en-US'), 380, 495)

  // ссылка
  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  ctx.font = '500 22px system-ui, sans-serif'
  ctx.fillText('Trade on', 64, 560)
  ctx.fillStyle = '#ff6b3d'
  ctx.font = '600 26px system-ui, sans-serif'
  ctx.fillText(`entropy.io/?r=${d.ref}`, 170, 560)

  // значок ранга
  if (tier.name) {
    ctx.font = `800 30px ${FONT}`
    const bw = ctx.measureText(tier.name).width + 44
    const bx = W - 64 - 64 - 20 - bw
    ctx.save()
    ctx.globalAlpha = 0.18
    ctx.fillStyle = tier.color
    rr(ctx, bx, 528, bw, 50, 25)
    ctx.fill()
    ctx.restore()
    ctx.strokeStyle = tier.color
    ctx.lineWidth = 2
    rr(ctx, bx, 528, bw, 50, 25)
    ctx.stroke()
    ctx.fillStyle = tier.color
    ctx.fillText(tier.name, bx + 22, 563)
  }

  drawIcon(ctx, W - 64 - 32, H - 60 - 32, 64)

  F.t.needsUpdate = true
  applyTier(tier)
  updatePreview(d, pct)
}

// ---------- оборот: QR + логотип ----------
let backJob = 0
async function drawBack() {
  const job = ++backJob
  const d = readInputs()
  const link = `entropy.io/?r=${d.ref}`
  const tier = getTier(calcPnl(d))

  let qr = null
  if (SHOW_QR) {
    qr = document.createElement('canvas')
    try {
      await QRCode.toCanvas(qr, `https://${link}`, {
        errorCorrectionLevel: 'H',
        margin: 0,
        width: 300,
        color: { dark: '#ffffffff', light: '#00000000' },
      })
    } catch (e) {
      console.error('QR error', e)
      qr = null
    }
    if (job !== backJob) return // пришёл более свежий вызов
  }

  const { ctx } = B
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  const g = ctx.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, '#060606')
  g.addColorStop(1, '#161616')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)

  ctx.strokeStyle = tier.border
  ctx.lineWidth = tier.lineWidth
  ctx.strokeRect(24, 24, W - 48, H - 48)

  // шапка: надпись entropy.io
  if (wordmarkReady) {
    const h = 44
    const w = (wordmark.width / wordmark.height) * h
    ctx.drawImage(wordmark, (W - w) / 2, 62, w, h)
  } else {
    ctx.fillStyle = '#fff'
    ctx.font = `800 40px ${FONT}`
    ctx.textAlign = 'center'
    ctx.fillText('ENTROPY', W / 2, 100)
    ctx.textAlign = 'left'
  }

  ctx.setLineDash([10, 10])
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(64, 130); ctx.lineTo(W - 64, 130); ctx.stroke()
  ctx.setLineDash([])

  if (qr) {
    const qy = 165
    ctx.drawImage(qr, W / 2 - 150, qy)
    // плашка и значок по центру QR
    ctx.fillStyle = '#0b0b0b'
    rr(ctx, W / 2 - 46, qy + 150 - 46, 92, 92, 16)
    ctx.fill()
    drawIcon(ctx, W / 2, qy + 150, 60)
  } else {
    // без QR: большой значок по центру
    drawIcon(ctx, W / 2, 330, 220)
  }

  ctx.textAlign = 'center'
  ctx.fillStyle = '#ff6b3d'
  ctx.font = '600 32px system-ui, sans-serif'
  ctx.fillText(link, W / 2, 536)

  ctx.fillStyle = 'rgba(255,255,255,0.4)'
  ctx.font = '500 22px system-ui, sans-serif'
  ctx.fillText('community-made · by gremlin', W / 2, 590)
  ctx.textAlign = 'left'

  B.t.needsUpdate = true
}

function redraw() {
  drawFront()
  drawBack()
}

;['ticker', 'side', 'entry', 'exit', 'lev', 'ref'].forEach((id) => $(id).addEventListener('input', redraw))

drawFront()
drawBack()
Promise.all([
  document.fonts.load(`800 100px "Barlow Condensed"`),
  document.fonts.load(`700 30px "Barlow Condensed"`),
]).then(redraw).catch(() => {})

wordmark.src = '/logo.png'
icon.src = '/icon.png'

// ---------- интерактив ----------
let flipped = false
$('flip').addEventListener('click', () => { flipped = !flipped })

const target = { x: 0, y: 0 }
let hasMouse = false
window.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return
  hasMouse = true
  target.y = (e.clientX / window.innerWidth - 0.5) * 0.9
  target.x = (e.clientY / window.innerHeight - 0.5) * 0.6
})

// ---------- запись видео ----------
let recording = false
let preferWebm = false // включится само, если mp4 на этом устройстве выходит пустым
let recCanvas = null
let recCtx = null

function pickMime() {
  const mp4 = ['video/mp4', 'video/mp4;codecs=avc1']
  const webm = ['video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm']
  const list = preferWebm ? [...webm, ...mp4] : [...mp4, ...webm]
  return list.find((m) => MediaRecorder.isTypeSupported(m)) || ''
}

// окно с результатом: сохранить или поделиться можно только по нажатию
function showResult(rawBlob, ext, emptyNote) {
  const old = document.getElementById('rec-style')
  if (old) old.remove()
  const st = document.createElement('style')
  st.id = 'rec-style'
  st.textContent = `
    #rec-result{position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.92);display:flex;align-items:center;justify-content:center;padding:16px}
    #rec-result .rr-box{width:min(420px,100%);display:flex;flex-direction:column;gap:10px;align-items:center}
    #rec-result video{width:100%;max-height:62vh;border-radius:12px;background:#000}
    #rec-result .rr-row{display:flex;flex-wrap:wrap;gap:8px;width:100%}
    #rec-result .rr-row > *{flex:1 1 40%;text-align:center;padding:12px;border-radius:10px;border:1px solid #444;background:#1a1a1a;color:#fff;font:600 16px system-ui,sans-serif;text-decoration:none;cursor:pointer}
    #rec-result .rr-save{background:#fff;color:#000;border-color:#fff}
    #rec-result small{color:#999;font:12px system-ui,sans-serif;text-align:center;min-height:16px}
  `
  document.head.appendChild(st)

  // чистый MIME-тип без параметров кодека, иначе системное меню отказывается
  const mimeType = `video/${ext}`
  const blob = new Blob([rawBlob], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const name = `entropy-card-${Date.now()}.${ext}`
  const file = new File([blob], name, { type: mimeType })

  const postText = 'made with the 3D PnL card for @entropyIO #Entropy'
  const xUrl =
    'https://twitter.com/intent/tweet?text=' + encodeURIComponent(postText) +
    '&url=' + encodeURIComponent(location.href)

  const ov = document.createElement('div')
  ov.id = 'rec-result'
  ov.innerHTML = `
    <div class="rr-box">
      <video src="${url}" controls playsinline loop autoplay muted></video>
      <div class="rr-row">
        <button class="rr-share">Share</button>
        <a class="rr-save" href="${url}" download="${name}">Save</a>
        <a class="rr-x" href="${xUrl}" target="_blank" rel="noopener">Post on X</a>
        <button class="rr-close">Close</button>
      </div>
      <small></small>
    </div>`
  document.body.appendChild(ov)

  const note = ov.querySelector('small')
  const base =
    rawBlob.size < 2000
      ? (emptyNote || 'Recording came out empty. Close and try again.')
      : `${(rawBlob.size / 1048576).toFixed(1)} MB · ${ext}` +
        (ext === 'webm' ? ' · X may not accept webm' : '') +
        ' · Post on X opens a draft, attach the saved video there'
  note.textContent = base

  ov.querySelector('.rr-share').addEventListener('click', async () => {
    if (!navigator.share) {
      note.textContent = 'Share is not supported in this browser. Use Save, then attach the video in X.'
      return
    }
    if (navigator.canShare && !navigator.canShare({ files: [file] })) {
      note.textContent = 'This browser cannot share video files. Use Save, then attach the video in X.'
      return
    }
    note.textContent = 'Opening share menu...'
    try {
      await navigator.share({ files: [file], text: postText })
      note.textContent = base
    } catch (e) {
      if (e && e.name === 'AbortError') { note.textContent = base; return }
      note.textContent = `Share failed (${e && e.name ? e.name : 'error'}). Use Save, then attach the video in X.`
    }
  })

  ov.querySelector('.rr-close').addEventListener('click', () => {
    ov.remove()
    URL.revokeObjectURL(url)
  })
}

// mode: 'plain' = твои данные, поворот на QR и обратно
//       'tiers' = плечо растёт от 1x до 100x, карточка проходит все ранги
function startRecording(mode, btn) {
  if (recording) return
  if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
    btn.textContent = 'Not supported'
    setTimeout(() => { btn.textContent = btn.dataset.label }, 2000)
    return
  }
  recording = true
  const btns = [$('rec'), $('rectiers')]
  btns.forEach((b) => { b.disabled = true })

  // промежуточный холст с уменьшенным кадром (длинная сторона до 1280, чётные размеры)
  const scale = Math.min(1, 1280 / Math.max(canvas.width, canvas.height))
  const rw = Math.max(2, Math.round((canvas.width * scale) / 2) * 2)
  const rh = Math.max(2, Math.round((canvas.height * scale) / 2) * 2)
  recCanvas = document.createElement('canvas')
  recCanvas.width = rw
  recCanvas.height = rh
  recCtx = recCanvas.getContext('2d')
  recCtx.drawImage(canvas, 0, 0, rw, rh) // первый кадр

  const mime = pickMime()
  const stream = recCanvas.captureStream(30)
  let rec
  try {
    rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: 5_000_000 })
  } catch (e) {
    rec = new MediaRecorder(stream)
  }
  const chunks = []
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data) }

  const saved = {
    side: $('side').value,
    entry: $('entry').value,
    exit: $('exit').value,
    lev: $('lev').value,
    flipped,
  }

  const duration = mode === 'tiers' ? 7500 : 6000

  if (mode === 'tiers') {
    const entry = parseFloat(saved.entry) || 90000
    $('entry').value = entry
    $('side').value = 'LONG'
    $('exit').value = Math.round(entry * 1.0556 * 100) / 100
    $('lev').value = 1
    drawFront()
    drawBack()
  }

  rec.onstop = () => {
    stream.getTracks().forEach((t) => t.stop())
    recCtx = null
    recCanvas = null

    // возвращаем всё как было
    flipped = saved.flipped
    $('side').value = saved.side
    $('entry').value = saved.entry
    $('exit').value = saved.exit
    $('lev').value = saved.lev
    redraw()
    btns.forEach((b) => { b.disabled = false; b.textContent = b.dataset.label })
    recording = false

    const type = rec.mimeType || mime || 'video/webm'
    const blob = new Blob(chunks, { type })
    let emptyNote
    if (blob.size < 2000) {
      if (type.includes('mp4')) {
        preferWebm = true
        emptyNote = 'mp4 failed on this device. Switched to webm: close this and tap Rec again.'
      } else {
        emptyNote = 'Recording came out empty. Close and try again.'
      }
    }
    showResult(blob, type.includes('mp4') ? 'mp4' : 'webm', emptyNote)
  }

  flipped = false
  let lastLev = null
  let backDone = false
  const t0 = performance.now()
  rec.start(250)

  const step = () => {
    const el = performance.now() - t0

    if (mode === 'tiers') {
      const k = Math.min(el / 4000, 1)
      const lev = Math.max(1, Math.round(Math.pow(100, k)))
      if (lev !== lastLev) {
        lastLev = lev
        $('lev').value = lev
        drawFront()
      }
      if (k >= 1 && !backDone) { backDone = true; drawBack() }
      flipped = el > 5500
    } else {
      flipped = el > 2200 && el < 4400
    }

    btn.textContent = `● ${Math.max(1, Math.ceil((duration - el) / 1000))}s`

    if (el >= duration) {
      if (rec.state !== 'inactive') rec.stop()
      return
    }
    requestAnimationFrame(step)
  }
  step()
}

$('rec').addEventListener('click', () => startRecording('plain', $('rec')))
$('rectiers').addEventListener('click', () => startRecording('tiers', $('rectiers')))

// ---------- ресайз ----------
function layoutBgLogo() {
  const ratio = bgLogo.userData.ratio
  if (!ratio) return
  const dist = camera.position.z - bgLogo.position.z
  const visW = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect
  const w = Math.min(BG_WIDTH, visW * 0.95)
  bgLogo.scale.set(w, w / ratio, 1)
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight
  renderer.setSize(w, h, false)
  composer.setSize(w, h)
  bloom.setSize(w, h)
  camera.aspect = w / h

  camera.position.z = Math.max(10, 10.2 / camera.aspect)

  const visH = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
  camera.position.y = camera.aspect < 0.8 ? -0.09 * visH : 0

  bgY = camera.aspect < 0.8 ? BG_Y_PORTRAIT : BG_Y
  bgLogo.position.y = bgY

  camera.updateProjectionMatrix()
  layoutBgLogo()
}
window.addEventListener('resize', resize)
resize()

// ---------- цикл ----------
const clock = new THREE.Clock()
const pos = gridGeo.attributes.position

function tick() {
  const t = clock.getElapsedTime()

  const baseY = flipped ? Math.PI : 0
  const ty = hasMouse ? target.y : Math.sin(t * 0.7) * 0.35
  const tx = hasMouse ? target.x : Math.cos(t * 0.5) * 0.1
  card.rotation.y += (baseY + ty - card.rotation.y) * 0.07
  card.rotation.x += (tx - card.rotation.x) * 0.06
  card.position.y = Math.sin(t * 1.2) * 0.12 - 0.5

  bgLogo.position.x += (-target.y * 1.2 - bgLogo.position.x) * 0.05
  bgLogo.position.y += (bgY + target.x * 0.8 - bgLogo.position.y) * 0.05

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i)
    pos.setZ(i, Math.sin(x * 0.5 + t) * 0.4 + Math.cos(y * 0.5 + t * 0.8) * 0.4)
  }
  pos.needsUpdate = true

  bloom.strength += (bloomTarget - bloom.strength) * 0.05
  pMat.opacity += (particlesTarget - pMat.opacity) * 0.05
  for (let i = 0; i < PN; i++) {
    pPos[i * 3 + 1] += 0.004 + (i % 5) * 0.0008
    if (pPos[i * 3 + 1] > 3.5) pPos[i * 3 + 1] = -3.5
  }
  pGeo.attributes.position.needsUpdate = true

  composer.render()
  if (recCtx) recCtx.drawImage(canvas, 0, 0, recCanvas.width, recCanvas.height)
  requestAnimationFrame(tick)
}
tick()

// ---------- скачать PNG ----------
$('download').addEventListener('click', () => {
  composer.render()
  const a = document.createElement('a')
  a.download = 'pnl-card.png'
  a.href = canvas.toDataURL('image/png')
  a.click()
})