import { optimized, thumbnail } from './posters.js'
import { bandwidth } from './network.js'

// State for the portrait camera lives outside the gallery navigation. A drag
// or pinch here must never turn the ring, open a work or change tour position.
export function portraitControls(redraw, exit) {
  const near = document.querySelector('#bust')
  const far = document.querySelector('#length')
  const spin = document.querySelector('#orbit')
  const close = document.querySelector('#exitMuse')
  const home = document.querySelector('#home')
  const avatar = document.querySelector('#avatar')
  let homeLabel, still, photo, stillView = 'face'
  const view = { open: false, angle: 0, zoom: 1.04 }
  const pointers = new Map()
  let anchor, rotate = false

  function play(on) {
    rotate = on
    spin.setAttribute('aria-pressed', on)
    spin.title = on ? '暂停环绕' : '环绕查看'
    spin.setAttribute('aria-label', spin.title)
    redraw()
  }
  function zoom(value) {
    view.zoom = Math.max(0, Math.min(1.13, value))
    near.setAttribute('aria-pressed', view.zoom >= .56)
    far.setAttribute('aria-pressed', view.zoom < .56)
    if (still) {
      const closeUp = view.zoom >= .56
      const file = 'jianyue-' + (closeUp ? stillView : 'full') + '.webp'
      if (photo.dataset.file === file) return
      photo.dataset.file = file
      const original = import.meta.env.BASE_URL + 'models/' + file
      const compact = optimized && bandwidth() < 2.3
      photo.fetchPriority = 'high'
      photo.onerror = compact ? () => {
        photo.onerror = null
        photo.src = original
      } : null
      photo.src = compact ? import.meta.env.BASE_URL + 'compact/' + file : original
      still.classList.toggle('full', !closeUp)
      still.setAttribute('aria-label', closeUp ? '查看全身' : '查看近景')
    }
    redraw()
  }
  // Preserve the current framing and deep link if WebGL becomes unavailable.
  function fallback(host) {
    play(false)
    pointers.clear()
    spin.hidden = true
    const name = document.createElement('strong')
    name.textContent = '见月'
    avatar.replaceChildren(thumbnail('jianyue'), name)
    host.prepend(avatar)
    still?.remove()
    still = document.createElement('button')
    still.id = 'museStill'
    still.type = 'button'
    photo = new Image()
    photo.id = 'musePrint'
    photo.draggable = false
    photo.alt = '见月，黑色公主切长发，佩戴银月与彼岸花发饰，身着绯红双拖尾礼服'
    still.setAttribute('aria-describedby', photo.id)
    const placeholder = thumbnail('jianyue')
    placeholder.style.width = 'min(100%, 1200px)'
    placeholder.style.aspectRatio = '16/9'
    photo.hidden = true
    photo.onload = () => {
      if (!still) return
      placeholder.remove()
      photo.hidden = false
    }
    still.append(placeholder, photo)
    still.onclick = () => zoom(view.zoom >= .56 ? 0 : 1.04)
    host.after(still)
    if (view.open) {
      home.disabled = false
      zoom(view.zoom)
    }
  }
  function restore3D(keepPortrait = false) {
    if (!still) return
    if (!keepPortrait) {
      photo.onload = photo.onerror = null
      photo.removeAttribute('src')
      still.remove()
      still = photo = null
    }
    avatar.textContent = '查看见月'
    document.querySelector('#study').before(avatar)
    spin.hidden = keepPortrait
    home.disabled = false
  }
  function open(side = 'face') {
    // The gallery starts behind her. Enter along the nearest quarter-turn
    // for either profile, including when switching links mid-orbit.
    const target = side === 'right' ? Math.PI / 2 : side === 'left' ? -Math.PI / 2 : 0
    const from = view.open ? view.angle : -Math.PI
    view.angle = from + Math.atan2(Math.sin(target - from), Math.cos(target - from))
    stillView = side
    play(false)
    zoom(1.04)
    if (view.open) return
    view.open = true
    const keyboard = document.activeElement === avatar
    home.disabled = false
    homeLabel = home.title
    home.title = '返回展厅'
    home.setAttribute('aria-label',home.title)
    document.body.classList.add('portrait')
    if (keyboard) close.focus({ preventScroll: true })
  }
  function hide() {
    play(false)
    view.open = false
    pointers.clear()
    const keyboard = document.activeElement?.matches('#exitMuse:focus-visible, #study :focus-visible, #museStill:focus-visible')
    home.title = homeLabel
    home.disabled = !!still
    home.setAttribute('aria-label', homeLabel)
    document.body.classList.remove('portrait')
    if (keyboard) avatar.focus({ preventScroll: true })
  }

  function span() {
    const [a,b] = pointers.values()
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  function down(e) {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    anchor = { x: e.clientX, y: e.clientY, angle: view.angle, zoom: view.zoom, span: span(), moved: pointers.size !== 1 }
    e.currentTarget.style.cursor = 'grabbing'
    play(false)
  }
  function move(e) {
    if (!pointers.has(e.pointerId)) return
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.size > 1) {
      zoom(anchor.zoom + (span() - anchor.span) / (innerHeight * .48))
      return
    }
    const x = e.clientX - anchor.x, y = e.clientY - anchor.y
    if (!anchor.moved && Math.hypot(x, y) <= 5) return
    anchor.moved = true
    view.angle = anchor.angle - x * Math.PI / Math.min(720, .73 * innerWidth)
    if (Math.abs(y) > Math.abs(x)) zoom(anchor.zoom - y / (.52 * innerHeight))
    redraw()
  }
  function up(e) {
    if (!pointers.delete(e.pointerId)) return
    if (pointers.size) {
      anchor = { ...pointers.values().next().value, angle: view.angle, zoom: view.zoom, span: span(), moved: true }
      return
    }
    e.currentTarget.style.cursor = ''
    if (!anchor.moved && e.type === 'pointerup') zoom(view.zoom > .56 ? 0 : 1.04)
  }
  function wheel(e) {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      play(false)
      view.angle += e.deltaX * .005
    } else zoom(view.zoom - e.deltaY * (e.deltaMode ? .032 : .002))
  }
  function key(e) {
    if (e.key === 'Escape') exit()
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      play(false)
      view.angle += (e.key === 'ArrowLeft' ? -1 : 1) * Math.PI / 8
    }
    if (e.key === 'ArrowUp' || e.key === '+') zoom(view.zoom + .16)
    if (e.key === 'ArrowDown' || e.key === '-') zoom(view.zoom - .16)
    if (e.key.startsWith('Arrow')) e.preventDefault()
  }
  function tick(dt) {
    if (rotate && view.open) {
      view.angle += dt * .335
      redraw()
    }
  }
  close.onclick = exit
  near.onclick = () => zoom(1.04)
  far.onclick = () => zoom(0)
  spin.onclick = () => play(!rotate)
  return { view, open, hide, down, move, up, wheel, key, tick, fallback, restore3D }
}
