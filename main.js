import { preview } from './ui/posters.js'
import { works, wallPath } from './gallery.js'
import { feature } from './ui/feature.js'
import { portraitControls } from './ui/muse.js'

const $ = (selector) => document.querySelector(selector)
const body = document.body,
  host = $('#room'),
  menu = $('#index'),
  screenshot = $('#screenshot'),
  hint = $('#hint')
const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches
const detail = feature(reduced)
let room,
  progress = reduced ? 1 : 0,
  angle = 0,
  goal = 0,
  throwSpeed = 0,
  lastTime = 0,
  time = 0
let drag,
  pendingTap,
  over,
  pointX = 0,
  pointY = 0,
  overHost = false,
  nextStep = 0,
  touring = false
let lastAction = 0,
  prevWheel = 0,
  wheelTurn = 0,
  slideGesture,
  blockedClick = 0,
  driftAfter = 0
let frameTime = 0,
  drawnAngle,
  drawnProgress,
  drawnWork,
  dirty = true,
  ring
const muse = portraitControls(() => { dirty = true }, () => leaveMuse())
const tour = $('#tour')
const modulo = (n) => ((n % works.length) + works.length) % works.length
const linkedWork = () => works.find((work) => work.id === location.hash.slice(1))
const stepDuration = 6500

function resetTourClock() {
  nextStep = performance.now() + stepDuration
  ring?.cancel()
  if (touring && !reduced) {
    ring = $('#tour circle').animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], {
      duration: stepDuration,
      fill: 'forwards',
    })
  }
}

function idlePointer() {
  over = null
  hint.textContent = ''
  host.style.cursor = ''
}
function setTour(running) {
  touring = running
  resetTourClock()
  tour.setAttribute('aria-pressed', running)
  tour.title = running ? '暂停连续浏览' : '连续浏览'
  tour.setAttribute('aria-label', tour.title)
}
function syncMedia() {
  dirty = true
  const blocked = document.hidden || menu.open
  room?.pauseReels(blocked || !!detail.active || muse.view.open)
  detail.setPaused(blocked)
}
function arrive() {
  progress = 1
  body.classList.remove('intro')
  driftAfter = performance.now() + 2500
}
// Keep links shared before the character received her name.
const portraitViews = {
  '#muse': 'face',
  '#jianyue': 'face',
  '#jianyue/left': 'left',
  '#jianyue/right': 'right',
}
const portraitAddress = () => portraitViews[location.hash]
function showMuse(restore = false) {
  if (body.classList.contains('loading')) return
  if (muse.view.open) {
    if (restore) muse.open(portraitAddress())
    return
  }
  if (detail.active) leave(true, true)
  if (menu.open) menu.close()
  setTour(false)
  arrive()
  drag = pendingTap = null
  idlePointer()
  goal = angle
  throwSpeed = 0
  overHost = false
  if (!restore) history.pushState({ portrait: true }, '', '#jianyue')
  muse.open(portraitAddress())
  room?.inspect().then(() => { dirty = true })
  syncMedia()
}
function leaveMuse(restore = false) {
  if (!muse.view.open) return
  if (!restore) {
    if (history.state?.portrait) history.back()
    else history.replaceState(null, '', location.pathname + location.search)
  }
  muse.hide()
  idlePointer()
  driftAfter = performance.now() + 3200
  syncMedia()
}
$('#avatar').onclick = () => showMuse()
function select(work, tile = null, direction = 1, restore = false) {
  if (muse.view.open) leaveMuse(true)
  lastAction = performance.now()
  resetTourClock()
  const points = tile ? room.corners(tile) : null
  if (menu.open) menu.close()
  arrive()
  goal = angle
  throwSpeed = 0
  idlePointer()
  if (!restore) {
    if (detail.active) history.replaceState(history.state, '', '#' + work.id)
    else history.pushState({ gallery: true }, '', '#' + work.id)
  }
  detail.open(work, points, tile?.userData.key, direction)
  for (const [i, b] of Array.from($('nav').children).entries())
    b.setAttribute('aria-current', work.index === i)
  syncMedia()
}
function step(d) {
  const next = detail.active ? detail.active.index + d : d > 0 ? 0 : works.length - 1
  select(works[modulo(next)], null, d)
}
function leave(now = false, restore = false) {
  setTour(false)
  if (detail.active && !restore) {
    if (history.state?.gallery) history.back()
    else history.replaceState(null, '', location.pathname + location.search)
  }
  if ($('#feature').contains(document.activeElement) || document.activeElement === $('#destination')) {
    $('#list').focus({ preventScroll: true })
  }
  detail.close(now)
  driftAfter = performance.now() + 2400
  $('nav [aria-current=true]')?.removeAttribute('aria-current')
  syncMedia()
}
function followAddress() {
  if (portraitAddress()) return showMuse(true)
  if (muse.view.open) leaveMuse(true)
  const target = linkedWork()
  if (target === detail.active) return
  setTour(false)
  if (target) select(target, null, 1, true)
  else if (detail.active) leave(false, true)
}
window.addEventListener('popstate', followAddress)
window.addEventListener('hashchange', followAddress)
function replay() {
  if (muse.view.open) return leaveMuse()
  if (!room) return
  leave(true)
  if (reduced) {
    angle = goal = 0
    arrive()
    return
  }
  progress = 0
  angle = goal = 0
  throwSpeed = 0
  idlePointer()
  body.classList.add('intro')
  lastAction = performance.now()
}
if (reduced) {
  $('#home').title = '回到展厅中央'
  $('#home').setAttribute('aria-label', $('#home').title)
}
$('#home').onclick = replay
$('#enter').onclick = arrive
$('#next').onclick = () => step(1)
$('#prev').onclick = () => step(-1)
$('#close').onclick = () => leave()
tour.onclick = () => {
  setTour(!touring)
  if (touring && !detail.active) step(1)
}
function thumbnail(work) {
  const img = new Image()
  preview(img, work.id)
  img.loading = 'lazy'
  img.src = wallPath(work.plates[0])
  img.alt = ''
  return img
}
for (const work of works) {
  const entry = document.createElement('button')
  const num = document.createElement('span')
  num.textContent = work.number
  entry.append(num, thumbnail(work), work.name)
  entry.onclick = () => {
    setTour(false)
    select(work)
    const target = work.inlineFilm ? '#film' : work.url || work.screenshots ? '#screen' : '#close'
    $(target).focus({ preventScroll: true })
  }
  $('nav').append(entry)
}
const portraitEntry = document.createElement('button')
portraitEntry.append(document.createElement('span'), muse.portraitCover(), '见月')
portraitEntry.onclick = () => showMuse()
$('nav').append(portraitEntry)

$('#list').onclick = () => {
  idlePointer()
  setTour(false)
  menu.showModal()
  $('#list').setAttribute('aria-expanded', 'true')
  const current = $('nav [aria-current=true]')
  if (current) current.scrollIntoView({ block: 'center' })
  else menu.scrollTop = 0
  syncMedia()
}
$('#exitIndex').onclick = () => menu.close()
menu.onclose = () => {
  $('#list').setAttribute('aria-expanded', 'false')
  syncMedia()
}
menu.onclick = (e) => {
  if (e.target === menu && e.clientX < menu.getBoundingClientRect().left) menu.close()
}
window.addEventListener('keydown', (e) => {
  if (menu.open || screenshot.open || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return
  if (muse.view.open) return muse.key(e)
  if (e.key === 'Escape') {
    if (detail.active) leave()
    else arrive()
  }
  if (e.target === $('#film')) return
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') step(e.key === 'ArrowRight' ? 1 : -1)
  if (e.key === 'ArrowDown' && progress < 1) arrive()
})

window.addEventListener(
  'wheel',
  (e) => {
    if (
      menu.open ||
      screenshot.open ||
      (!room && !detail.active) ||
      e.ctrlKey ||
      document.body.classList.contains('loading')
    )
      return
    e.preventDefault()
    if (muse.view.open) return muse.wheel(e)
    const delta = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 16 : 1)
    const now = performance.now()
    if (progress < 1) {
      progress = Math.min(1, Math.max(0, progress + delta * 0.00072))
      if (progress === 1) arrive()
    } else if (detail.active) {
      if (now - prevWheel > 190) wheelTurn = 0
      prevWheel = now
      if (wheelTurn === null) return
      wheelTurn += delta
      if (Math.abs(wheelTurn) > 46 && now - lastAction > 360) {
        setTour(false)
        step(Math.sign(wheelTurn))
        wheelTurn = null
      }
    } else {
      throwSpeed = 0
      goal += Math.max(-140, Math.min(140, delta)) * 0.0017
      driftAfter = now + 2700
      idlePointer()
    }
  },
  { passive: false }
)

function hit(e) {
  return room?.hit(e.clientX, e.clientY)
}
host.onpointerdown = (e) => {
  if (muse.view.open) return muse.down(e)
  if (!room || !e.isPrimary || e.button !== 0) return
  pendingTap = null
  host.setPointerCapture(e.pointerId)
  drag = {
    x: e.clientX,
    y: e.clientY,
    base: angle,
    last: e.clientX,
    t: e.timeStamp,
    dist: 0,
    wasIntro: progress < 1,
  }
  goal = angle
  throwSpeed = 0
  idlePointer()
  host.style.cursor = 'grabbing'
}
host.onpointermove = (e) => {
  if (muse.view.open) return muse.move(e)
  if (!room || !e.isPrimary) return
  const { clientX: x, clientY: y } = e
  if (drag) {
    drag.dist = Math.max(drag.dist, Math.hypot(x - drag.x, y - drag.y))
    if (detail.active || drag.wasIntro || drag.dist <= 6) return
    const k = Math.min(0.005, 2.25 / host.clientWidth)
    goal = drag.base - (x - drag.x) * k
    throwSpeed = Math.max(
      -2.3,
      Math.min(2.3, (-(x - drag.last) * k * 1000) / Math.max(10, e.timeStamp - drag.t))
    )
    drag.last = x
    drag.t = e.timeStamp
    return
  }
  if (e.pointerType === 'touch' || detail.active || progress < 1) return
  overHost = true
  pointX = (x / host.clientWidth) * 2 - 1
  pointY = (y / host.clientHeight) * 2 - 1
  const tile = hit(e)
  if (!tile) return idlePointer()
  over = tile
  host.style.cursor = 'pointer'
  hint.textContent = tile === room.avatar ? '查看见月' : tile.userData.work.name
  hint.style.transform =
    'translate(' +
    Math.min(innerWidth - hint.offsetWidth - 14, x + 15) +
    'px,' +
    Math.min(innerHeight - 52, y + 18) +
    'px)'
}
host.onpointerup = (e) => {
  if (muse.view.open) return muse.up(e)
  if (!drag || !e.isPrimary) return
  const { dist, wasIntro, t } = drag
  drag = null
  idlePointer()
  driftAfter = performance.now() + 2700
  if (wasIntro) {
    pendingTap = arrive
    return
  }
  if (dist > 6) {
    if (e.timeStamp - t > 90) throwSpeed = 0
    return
  }
  if (detail.active) {
    pendingTap = () => leave()
    return
  }
  const tile = hit(e)
  if (tile === room.avatar) pendingTap = () => showMuse()
  else if (tile) pendingTap = () => select(tile.userData.work, tile)
}
// A touch synthesizes a click after pointerup. Opening the preview earlier
// would put its outbound link under that same tap.
host.onclick = () => {
  const action = pendingTap
  pendingTap = null
  action?.()
}
host.onpointercancel = (e) => {
  if (muse.view.open) return muse.up(e)
  drag = null
  pendingTap = null
  throwSpeed = 0
  idlePointer()
}
host.onpointerleave = () => {
  overHost = false
  idlePointer()
}
const screen = $('#screen')
screen.ondragstart = (e) => e.preventDefault()
screen.onpointerdown = (e) => {
  if (!e.isPrimary || e.button !== 0) return
  screen.setPointerCapture(e.pointerId)
  slideGesture = [e.clientX, e.clientY]
  blockedClick = 0
}
screen.onpointercancel = () => {
  slideGesture = null
}
screen.onpointerup = (e) => {
  if (!slideGesture || !e.isPrimary) return
  const dx = slideGesture[0] - e.clientX,
    dy = slideGesture[1] - e.clientY
  slideGesture = null
  if (Math.hypot(dx, dy) > 10) blockedClick = performance.now() + 400
  if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy)) {
    setTour(false)
    step(Math.sign(dx))
  }
}
screen.onclick = (e) => {
  if (e.detail && performance.now() < blockedClick) e.preventDefault()
  else {
    setTour(false)
    if (detail.active?.screenshots) {
      e.preventDefault()
      detail.enlarge()
    }
  }
}
for (const id of ['#repo', '#profile', '#destination']) $(id).onclick = () => setTour(false)
$('#film').onpointerdown = () => setTour(false)
$('#pages').addEventListener('click', () => setTour(false))

document.addEventListener('visibilitychange', () => {
  lastTime = performance.now()
  resetTourClock()
  syncMedia()
})
window.addEventListener('resize', () => {
  dirty = true
})
function tick(now) {
  requestAnimationFrame(tick)
  if (document.hidden) return
  const dt = Math.min(0.1, (now - lastTime) / 1000)
  lastTime = now
  if (!menu.open) {
    if (progress < 1 && now - lastAction > 300) {
      progress = Math.min(1, progress + dt / 4.85)
      if (progress === 1) arrive()
    }
    if (touring && now >= nextStep) step(1)
    muse.tick(dt)
    detail.tick(now)
  }
  if (!room) return
  if (!reduced) time += dt
  const idle = progress === 1 && !detail.active && !muse.view.open && !drag && !menu.open
  if (idle && !reduced) {
    goal += throwSpeed * dt
    throwSpeed *= Math.exp(-5.5 * dt)
    if (!over && now > driftAfter) goal += dt * 0.013
  }
  angle = reduced ? goal : angle + (goal - angle) * (1 - Math.exp(-dt * (drag ? 19 : 9)))
  const follow = overHost && idle
  const changed =
    dirty ||
    drawnWork !== detail.active ||
    drawnProgress !== progress ||
    Math.abs(drawnAngle - angle) > 0.00001
  if (!changed) {
    if (reduced || menu.open) return
    if (detail.active && now - lastAction > 1100 && now - frameTime < 50) return
  }
  drawnAngle = angle
  drawnProgress = progress
  drawnWork = detail.active
  dirty = false
  const drawDelta = Math.min(0.1, (now - frameTime) / 1000)
  frameTime = now
  room.render({
    t: time,
    dt: drawDelta,
    progress,
    angle,
    hover: reduced ? null : over,
    targetX: follow ? pointX : 0,
    targetY: follow ? pointY : 0,
    selected: detail.active,
    muse: muse.view,
  })
}
function renderList() {
  room = null
  arrive()
  $('#home').disabled = true
  if (host.classList.contains('fallback')) return
  host.classList.add('fallback')
  host.setAttribute('aria-label', '作品列表')
  muse.fallback(host)
  for (const work of works) {
    const button = document.createElement('button')
    const label = document.createElement('strong')
    label.textContent = work.name
    button.append(thumbnail(work), label)
    button.onclick = () => (detail.active ? leave() : select(work))
    host.append(button)
  }
}
function start() {
  if (!body.classList.contains('loading')) return
  lastTime = lastAction = performance.now()
  driftAfter = lastTime + 2600
  body.classList.remove('loading')
  if (reduced) arrive()
  if (linkedWork() || portraitAddress()) followAddress()
  else syncMedia()
  requestAnimationFrame(tick)
}

// Keep the normal entrance on a fast connection. If the scene takes longer,
// let the same navigation and detail views operate on the poster grid.
async function init() {
  const showPosters = () => {
    renderList()
    start()
  }
  host.setAttribute('aria-busy', 'true')
  const timer = setTimeout(showPosters, linkedWork() || portraitAddress() ? 0 : 1200)
  try {
    const { buildRoom } = await import('./scene/room.js')
    const scene = buildRoom(host, reduced)
    const canvas = host.querySelector('canvas')
    let lost = false
    canvas.addEventListener('webglcontextlost', () => {
      lost = true
      scene.pauseReels(true)
      canvas.remove()
      showPosters()
    }, { once: true })
    await scene.ready
    if (lost) return
    const upgrading = host.classList.contains('fallback')
    if (linkedWork() || portraitAddress()) arrive()
    else if (upgrading && !reduced && !menu.open && !host.scrollTop && !host.contains(document.activeElement)) {
      progress = 0
      lastAction = performance.now()
      body.classList.add('intro')
    }
    scene.render({ t: time, dt: 0.016, angle, progress, selected: detail.active, muse: muse.view })
    muse.restore3D()
    if (upgrading) {
      host.replaceChildren(canvas)
      if (!reduced) canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380 })
    }
    host.classList.remove('fallback')
    host.setAttribute('aria-label', '环形作品墙')
    room = scene
    if (muse.view.open) room.inspect().then(() => { dirty = true })
    if (body.classList.contains('loading')) start()
    else syncMedia()
  } catch (error) {
    console.warn('3D 展厅不可用，使用平面索引。', error.message)
    host.querySelector('canvas')?.remove()
    showPosters()
  } finally {
    host.removeAttribute('aria-busy')
    clearTimeout(timer)
  }
}
init()
