// State for the portrait camera lives outside the gallery navigation. A drag
// or pinch here must never turn the ring, open a work or change tour position.
export function portraitControls(redraw, exit) {
  const near = document.querySelector('#bust')
  const far = document.querySelector('#length')
  const spin = document.querySelector('#orbit')
  const close = document.querySelector('#exitMuse')
  const home = document.querySelector('#home')
  const avatar = document.querySelector('#avatar')
  let homeLabel, still, photo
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
      const src = import.meta.env.BASE_URL + (closeUp ? 'models/muse-face.webp' : 'models/muse-full.webp')
      if (photo.getAttribute('src') === src) return
      photo.src = src
      still.classList.toggle('full', !closeUp)
      still.style.setProperty('--image', 'url(' + src + ')')
      still.setAttribute('aria-label', closeUp ? '查看全身' : '查看近景')
    }
    redraw()
  }
  // Preserve the current framing and deep link if WebGL becomes unavailable.
  function fallback(host) {
    play(false)
    pointers.clear()
    spin.hidden = true
    const cover = new Image()
    cover.alt = ''
    cover.src = import.meta.env.BASE_URL + 'models/muse-face.webp'
    const name = document.createElement('strong')
    name.textContent = 'Muse'
    avatar.replaceChildren(cover, name)
    host.prepend(avatar)
    still = document.createElement('button')
    still.id = 'museStill'
    still.type = 'button'
    photo = new Image()
    photo.id = 'musePrint'
    photo.draggable = false
    photo.alt = 'Muse，黑色公主切长发，佩戴银色新月耳坠，身着斜领长裙'
    still.setAttribute('aria-describedby', photo.id)
    still.append(photo)
    still.onclick = () => zoom(view.zoom >= .56 ? 0 : 1.04)
    host.after(still)
    if (view.open) {
      home.disabled = false
      zoom(view.zoom)
    }
  }
  function open() {
    view.open = true
    view.angle = 0
    zoom(1.04)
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
      view.angle += e.key === 'ArrowLeft' ? -.4 : .4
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
  return { view, open, hide, down, move, up, wheel, key, tick, fallback }
}
