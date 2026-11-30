import './style.css'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'

// ---------- сцена ----------
const canvas = document.getElementById('scene')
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
keyBack.position.set(-3, 3, -6) // свет для оборота карточки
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

// ---------- логотип на фоне (карточка его частично закрывает) ----------
const BG_Y = 3            // десктоп: выше = логотип выше
const BG_Y_PORTRAIT = 2.4 // телефон
const BG_WIDTH = 14       // максимальная ширина
const BG_OPACITY = 0.35   // яркость: 0.2 тонко, 0.6 заметно
let bgY = BG_Y

const bgLogoMat = new THREE.MeshBasicMaterial({
  transparent: true,
  opacity: BG_OPACITY,
  depthWrite: false,
})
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

// ---------- текстуры карточки ----------
const W = 1024, H = 640
function makeCanvasTexture() {
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return { c, ctx: c.getContext('2d'), t }
}
const F = makeCanvasTexture() // лицевая сторона
const B = makeCanvasTexture() // оборот

const edge = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, metalness: 0.9, roughness: 0.25 })
const front = new THREE.MeshStandardMaterial({ map: F.t, metalness: 0.3, roughness: 0.35 })
const back = new THREE.MeshStandardMaterial({ map: B.t, metalness: 0.3, roughness: 0.35 })

// порядок граней: +x, -x, +y, -y, +z (перед), -z (зад)
const card = new THREE.Mesh(new THREE.BoxGeometry(5.12, 3.2, 0.12), [edge, edge, edge, edge, front, back])
scene.add(card)

// ---------- оборот: логотип ----------
function drawBack(img) {
  const { ctx } = B
  const g = ctx.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, '#050505')
  g.addColorStop(1, '#181818')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)

  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = 3
  ctx.strokeRect(24, 24, W - 48, H - 48)

  if (img) {
    const maxW = 520, maxH = 320
    const s = Math.min(maxW / img.width, maxH / img.height)
    const w = img.width * s, h = img.height * s
    ctx.drawImage(img, (W - w) / 2, (H - h) / 2 - 20, w, h)
  } else {
    ctx.fillStyle = '#fff'
    ctx.font = '800 260px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('iO', W / 2, H / 2 + 70)
    ctx.textAlign = 'left'
  }

  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  ctx.font = '500 26px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('community-made · by gremlin', W / 2, H - 56)
  ctx.textAlign = 'left'

  B.t.needsUpdate = true
}
drawBack(null)
const logo = new Image()
logo.onload = () => drawBack(logo)
logo.onerror = () => drawBack(null)
logo.src = '/logo.png'

// ---------- данные ----------
const $ = (id) => document.getElementById(id)

function readInputs() {
  return {
    ticker: $('ticker').value.trim().toUpperCase() || 'TICKER',
    side: $('side').value,
    entry: parseFloat($('entry').value) || 0,
    exit: parseFloat($('exit').value) || 0,
    lev: parseFloat($('lev').value) || 1,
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

function drawFront() {
  const d = readInputs()
  const pct = calcPnl(d)
  const win = pct >= 0
  const accent = win ? '#ffffff' : '#ff3b3b'
  const { ctx } = F

  const g = ctx.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, '#060606')
  g.addColorStop(1, '#1b1b1b')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)

  ctx.strokeStyle = 'rgba(255,255,255,0.06)'
  ctx.lineWidth = 1
  for (let x = 0; x <= W; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke() }
  for (let y = 0; y <= H; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke() }

  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = 3
  ctx.strokeRect(24, 24, W - 48, H - 48)

  ctx.fillStyle = '#fff'
  ctx.font = '700 56px system-ui, sans-serif'
  ctx.fillText(d.ticker, 64, 120)

  ctx.font = '600 30px system-ui, sans-serif'
  ctx.fillStyle = win ? '#9be7a6' : '#ff8a8a'
  ctx.fillText(`${d.side}  ${d.lev}x`, 64, 172)

  ctx.fillStyle = accent
  ctx.font = '800 170px system-ui, sans-serif'
  ctx.shadowColor = accent
  ctx.shadowBlur = 12
  ctx.fillText(`${win ? '+' : ''}${pct.toFixed(2)}%`, 64, 360)
  ctx.shadowBlur = 0

  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.font = '500 28px system-ui, sans-serif'
  ctx.fillText('ENTRY', 64, 470)
  ctx.fillText('EXIT', 400, 470)
  ctx.fillStyle = '#fff'
  ctx.font = '600 42px system-ui, sans-serif'
  ctx.fillText(d.entry.toLocaleString('en-US'), 64, 520)
  ctx.fillText(d.exit.toLocaleString('en-US'), 400, 520)

  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  ctx.font = '500 26px system-ui, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText('by gremlin · community-made', W - 64, H - 56)
  ctx.textAlign = 'left'

  F.t.needsUpdate = true
  updatePreview(d, pct)
}

;['ticker', 'side', 'entry', 'exit', 'lev'].forEach((id) => $(id).addEventListener('input', drawFront))
drawFront()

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

// ---------- ресайз ----------
function layoutBgLogo() {
  const ratio = bgLogo.userData.ratio
  if (!ratio) return
  const dist = camera.position.z - bgLogo.position.z
  const visW = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect
  const w = Math.min(BG_WIDTH, visW * 0.95) // не шире экрана
  bgLogo.scale.set(w, w / ratio, 1)
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight
  renderer.setSize(w, h, false)
  composer.setSize(w, h)
  bloom.setSize(w, h)
  camera.aspect = w / h

  // камера отъезжает так, чтобы карточка всегда влезала по ширине
  camera.position.z = Math.max(10, 10.2 / camera.aspect)

  // на узком экране сдвигаем сцену вверх, чтобы панель не закрывала карточку
  const visH = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
  camera.position.y = camera.aspect < 0.8 ? -0.09 * visH : 0

  bgY = camera.aspect < 0.8 ? BG_Y_PORTRAIT : BG_Y
  bgLogo.position.y = bgY

  camera.updateProjectionMatrix()
  layoutBgLogo()
}

// ВАЖНО: эти две строки отсутствовали, из-за них холст оставался 300x150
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

  composer.render()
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