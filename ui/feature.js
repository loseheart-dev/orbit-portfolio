import { heavy, optimized, preview } from './posters.js'
import { bandwidth, saveData } from './network.js'
import { filmPlayer } from './player.js'
import { works, slidePath, wallPath } from '../gallery.js'
import { composeCover } from './motion.js'
import './motion.css'

const $ = (selector) => document.querySelector(selector)
const panel = $('#feature'),
  screen = $('#screen'),
  art = $('#art'),
  pages = $('#pages')
const title = $('#title'),
  desc = $('#description'),
  edition = $('#edition'),
  link = $('#destination')
const body = document.body
const playerBox = $('#player'),
  film = $('#film'),
  repo = $('#repo'),
  screenshot = $('#screenshot')
const paths = {
  model: 'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5m-9 5v10',
  external: 'M14 4h6v6m0-6L10 14M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4',
  play: 'M9 5.5v13l10-6.5z',
  game: 'M7 6h10q3 0 4 5l1 5q0 5-4 2l-3-3H9l-3 3q-4 3-4-2l1-5q1-5 4-5ZM6 11h4M8 9v4m7-1h.1m2.9-2h.1',
  book: 'M12 7Q7 4 2 6v13q5-2 10 1 5-3 10-1V6q-5-2-10 1v13',
}
function actionSymbol(work) {
  const name = work.film
    ? 'play'
    : work.id === 'jianyue'
      ? 'model'
      : work.id === 'blog'
        ? 'book'
        : ['bridge', 'vespers', 'ink'].includes(work.id)
          ? 'game'
          : 'external'
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const line = document.createElementNS(svg.namespaceURI, 'path')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  line.setAttribute('d', paths[name])
  svg.append(line)
  return svg
}
function updateLinks(work) {
  const internal = work?.url?.startsWith('#')
  for (const el of [link, screen]) {
    el.target = internal ? '_self' : '_blank'
    if (work?.url && !work.inlineFilm && (el === screen || !work.repoOnly)) el.href = work.url
    else el.removeAttribute('href')
  }
  screen.removeAttribute('aria-haspopup')
  link.replaceChildren()
  $('#visit').textContent = internal ? '' : work?.action || ''
  if (work?.action) link.append(actionSymbol(work), work.action)
  repo.hidden = !work?.github
  if (work?.github) {
    repo.href = work.github
    repo.title = work.name + (work.privateRepo ? ' · GitHub 私有仓库，需访问权限' : ' · GitHub 仓库')
    repo.setAttribute('aria-label', repo.title)
    $('#lock').toggleAttribute('hidden', !work.privateRepo)
  } else repo.removeAttribute('href')
  screen.setAttribute(
    'aria-label',
    work?.repoOnly ? repo.title : work ? work.name + ' ' + (work.action || '项目简介') : ''
  )
}

const ease = 'cubic-bezier(.2,.76,.16,1)'

// Map all four corners of the angled screen, including its perspective.
function projection(points, rect) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = points.map(([x, y]) => [x - rect.left, y - rect.top])
  const ax = x1 - x2,
    ay = y1 - y2,
    bx = x3 - x2,
    by = y3 - y2
  const sx = x0 - x1 + x2 - x3,
    sy = y0 - y1 + y2 - y3
  const det = ax * by - bx * ay
  if (Math.abs(det) < 0.01) return 'none'
  const g = (sx * by - bx * sy) / det,
    h = (ax * sy - sx * ay) / det
  const w = rect.width,
    k = rect.height
  return (
    'matrix3d(' +
    [
      (x1 - x0 + g * x1) / w,
      (y1 - y0 + g * y1) / w,
      0,
      g / w,
      (x3 - x0 + h * x3) / k,
      (y3 - y0 + h * y3) / k,
      0,
      h / k,
      0,
      0,
      1,
      0,
      x0,
      y0,
      0,
      1,
    ].join(',') +
    ')'
  )
}

function caption(work, reduced) {
  if (work) {
    const type = document.createElement('span')
    type.textContent = work.type + (work.duration ? ' · ' + work.duration : '')
    edition.replaceChildren(work.number + ' / ' + works.length, type)
    title.textContent = work.name
    desc.textContent = work.description || ''
    if (work.contribution) {
      const contribution = document.createElement('span')
      contribution.className = 'contribution'
      const label = document.createElement('strong')
      label.textContent = '项目贡献'
      contribution.append(label, work.contribution)
      desc.append(contribution)
    }
    document.documentElement.style.setProperty('--accent', work.color)
  } else {
    title.innerHTML = 'Lose<i>heart</i>'
    desc.textContent = '卢世豪　/　开发与创意编程'
    edition.replaceChildren()
    document.documentElement.style.removeProperty('--accent')
  }
  updateLinks(work)
  if (!reduced)
    $('#copy').animate(
      [
        { opacity: 0.08, transform: 'translateY(9px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 390, easing: ease }
    )
}
const player = filmPlayer(film, $('#quality'), $('#retryFilm'))
let pending, previewTimeout
function stopPreview(keepPoster = false) {
  clearTimeout(previewTimeout)
  if (!keepPoster) {
    pending?.()
    pending = null
  }
  const old = art.querySelector('video')
  if (!old) return
  old.onplaying = old.onerror = old.onwaiting = null
  old.pause()
  old.removeAttribute('src')
  old.load()
  old.remove()
}
function unload() {
  player.close()
  stopPreview()
  art.replaceChildren()
  art.classList.remove('preview')
}

// The popup is hidden during pointer intent, so use the same viewport
// bounds as #feature when choosing the first file.
function sources(key) {
  const full = slidePath(key)
  if (!optimized) return [full, wallPath(key)]
  const compact = import.meta.env.BASE_URL + 'compact/' + key + '.webp'
  const width = screen.clientWidth || Math.min(innerWidth * .68, innerHeight * .86)
  const small = saveData() || width * devicePixelRatio <= 800
  const progressive = bandwidth() < (heavy.has(key) ? 6 : 1.8)
  if (small || progressive) return [compact, full, wallPath(key)]
  return [full, compact, wallPath(key)]
}

let warmImage
function picture(src, name, timeout) {
  const img = warmImage?.getAttribute('src') === src ? warmImage : new Image()
  warmImage = null
  img.alt = name
  img.fetchPriority = 'high'
  if (!img.hasAttribute('src')) img.src = src
  // Some browsers leave decode() pending after src is removed. Settle
  // cancellation explicitly and ignore any late result from the old slide.
  return new Promise(resolve => {
    const finish = result => {
      if (pending !== cancel) return
      pending = null
      clearTimeout(timer)
      if (!result) img.removeAttribute('src')
      resolve(result)
    }
    const cancel = pending = () => finish(null)
    const timer = setTimeout(cancel, timeout)
    img.decode().then(() => finish(img), cancel)
  })
}

export function feature(reduced) {
  let work = null,
    slide = 0,
    origin = null,
    flight,
    version = 0,
    revision = 0
  let manual = false,
    nextFrame = 0,
    paused = false
  const animates = () => !manual && !reduced && !paused && !saveData()
  async function showPlate(index, interact = false) {
    if (!work) return
    slide = index
    manual = interact
    const token = ++revision
    const current = work.plates[index]
    const shot = work.screenshots?.[current]
    if (shot) {
      screen.href = slidePath(shot.key)
      screen.setAttribute('aria-haspopup', 'dialog')
      screen.setAttribute('aria-label', '放大' + work.name + '的' + shot.name + '截图')
      $('#visit').textContent = '放大网页'
    }
    stopPreview()
    const loop = work.loop && !manual && !reduced && !saveData()
    // Start the preview during the opening transition, independently of the
    // large poster. A late poster must never detach an already playing video.
    nextFrame = loop ? performance.now() + 280 : Infinity
    for (const [i, b] of Array.from(pages.children).entries()) b.setAttribute('aria-current', i === slide)
    preview(art, work.id, current)
    const files = sources(current)
    let displayed = false
    for (const src of files) {
      // A successful compact fallback must never be replaced by a wall thumbnail.
      const full = src === slidePath(current)
      if (displayed && !full) return
      const timeout = displayed ? 18000 : src === wallPath(current) ? 8000 : 3800
      const img = await picture(src, work.name, timeout)
      if (token !== revision) return
      if (!img) {
        if (displayed) break
        continue
      }
      if (loop) {
        // A preview may already be playing by the time the picture arrives.
        art.querySelector('img')?.remove()
        art.prepend(img)
        return
      }
      const animate = full && !reduced && bandwidth() >= 2.3 && current.endsWith('-cover')
      const frame = animate ? composeCover(img, work.id) : img
      const previous = art.lastElementChild
      if (previous && !reduced && !displayed) {
        art.replaceChildren(previous, frame)
        frame.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' }).onfinish =
          () => previous.remove()
      } else art.replaceChildren(frame)
      displayed = true
      nextFrame = performance.now() + 4300
      if (full || saveData() || screen.clientWidth * devicePixelRatio <= 800) return
    }
    if (!displayed) {
      art.replaceChildren()
      nextFrame = performance.now() + 4300
    }
  }
  function enlarge() {
    const shot = work?.screenshots?.[work.plates[slide]]
    if (!shot) return
    manual = true
    const name = work.name + ' · ' + shot.name
    $('#shotTitle').textContent = name
    screenshot.querySelector('source').srcset = slidePath(shot.key + '-mobile')
    const img = screenshot.querySelector('img')
    img.alt = name + '（示例数据）'
    img.src = slidePath(shot.key)
    screenshot.showModal()
  }
  screenshot.onclick = () => screenshot.close()

  function playPreview(lite = optimized && bandwidth() < 2.3) {
    const token = revision
    const video = document.createElement('video')
    video.muted = video.loop = video.playsInline = true
    video.setAttribute('aria-label', work.name + '无声预览')
    video.style.opacity = '0'
    const reveal = () => {
      if (token !== revision || !video.isConnected) return
      video.style.opacity = '1'
      video.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 470, easing: 'ease-out' })
    }
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(reveal)
    video.onplaying = () => {
      clearTimeout(previewTimeout)
      if (!video.requestVideoFrameCallback && video.style.opacity === '0') reveal()
    }
    function failed() {
      if (token !== revision || !video.isConnected) return
      stopPreview(true)
      if (!paused && optimized && !lite) playPreview(true)
    }
    if (optimized && !lite) video.onwaiting = () => {
      clearTimeout(previewTimeout)
      previewTimeout = setTimeout(() => {
        if (!paused && !video.paused && video.readyState < 3) failed()
      }, 4500)
    }
    video.onerror = failed
    video.src = import.meta.env.BASE_URL + 'media/' + work.loop + (lite ? '-lite.mp4' : '-preview.mp4')
    art.append(video)
    video.play().catch(error => {
      if (!paused && error.name !== 'AbortError') failed()
    })
  }
  function stopFlight() {
    if (screenshot.open) screenshot.close()
    version++
    revision++
    flight?.cancel()
    flight = null
    body.classList.remove('switching')
  }
  function showFilm(requested = false) {
    revision++
    stopPreview()
    screen.hidden = true
    playerBox.hidden = false
    pages.replaceChildren()
    player.open(work, paused, requested)
    if (work.action) link.replaceChildren(actionSymbol(work), '打开原片')
    if (requested) film.focus({ preventScroll: true })
  }
  function playFilm(event) {
    // Modified clicks and the original-file link keep native link behaviour.
    if (!work?.film || !playerBox.hidden || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    showFilm(true)
  }
  // Only prime the item under a settled pointer. Reuse the same media
  // element on click so an in-flight response isn't downloaded twice.
  let intent, intentTimer
  function warm(item, key = item?.plates[0]) {
    if (intent === key) return
    clearTimeout(intentTimer)
    intent = key
    if (!item || saveData() || document.hidden) return
    intentTimer = setTimeout(() => {
      if (document.hidden || (work && !paused)) return
      if (item.film) {
        warmImage?.removeAttribute('src')
        warmImage = null
        player.warm(item)
      } else {
        player.cancelWarm()
        const src = sources(key)[0]
        if (warmImage?.getAttribute('src') === src) return
        warmImage?.removeAttribute('src')
        warmImage = new Image()
        warmImage.fetchPriority = 'low'
        warmImage.src = src
      }
    }, 110)
  }

  function open(item, pointList, key, direction, source) {
    warm(null)
    if (!item.film) player.cancelWarm()
    if (warmImage && (item.film || sources(key || item.plates[0])[0] !== warmImage.getAttribute('src'))) {
      warmImage.removeAttribute('src')
      warmImage = null
    }
    const switching = !!work
    stopFlight()
    const token = version
    work = item
    origin = pointList
    caption(work, reduced)
    manual = false
    panel.hidden = false
    panel.inert = false
    panel.dataset.work = work.id
    body.classList.add('detail')
    unload()
    pages.replaceChildren()
    // Menu close events arrive later. Start the selected film in the click
    // handler while the browser still grants user-initiated playback.
    paused = document.hidden
    const fullFilm = !!work.film && (source !== 'browse' || work.inlineFilm)
    playerBox.hidden = !fullFilm
    screen.hidden = fullFilm
    if (!fullFilm && (!work.film || reduced) && work.plates.length > 1) {
      for (let i = 0; i < work.plates.length; i++) {
        const b = document.createElement('button')
        b.type = 'button'
        b.setAttribute('aria-label', '第 ' + (i + 1) + ' 幅')
        b.onclick = () => showPlate(i, true)
        pages.append(b)
      }
    }
    const initial = Math.max(0, work.plates.indexOf(key))
    if (fullFilm) showFilm(source === 'click')
    else showPlate(initial)
    if (!reduced) {
      const rect = panel.getBoundingClientRect()
      const from = origin
        ? projection(origin, rect)
        : 'translate(' +
          (switching ? direction * 42 : 0) +
          'px,' +
          (switching ? 0 : 15) +
          'px) scale(' +
          (switching ? 0.96 : 0.88) +
          ')'
      body.classList.add('switching')
      const transformOrigin = origin ? '0 0' : 'center'
      flight = (playerBox.hidden ? screen : playerBox).animate(
        [
          { transform: from, opacity: origin ? 1 : 0, transformOrigin },
          { transform: 'none', opacity: 1, transformOrigin },
        ],
        { duration: origin ? 620 : 355, easing: ease }
      )
      flight.onfinish = () => {
        if (version === token) body.classList.remove('switching')
      }
    }
  }
  function close(immediate = false) {
    if (!work && !immediate) return
    stopFlight()
    const token = version
    caption(null, reduced)
    film.pause()
    panel.inert = true
    const finish = () => {
      panel.hidden = true
      unload()
      pages.replaceChildren()
      body.classList.remove('switching')
    }
    body.classList.remove('detail')
    work = null
    if (immediate || reduced) {
      finish()
      return
    }
    const to = origin ? projection(origin, panel.getBoundingClientRect()) : 'translate(0,6%) scale(.83)'
    body.classList.add('switching')
    const transformOrigin = origin ? '0 0' : 'center'
    flight = (playerBox.hidden ? screen : playerBox).animate(
      [
        { transform: 'none', opacity: 1, transformOrigin },
        { transform: to, opacity: origin ? 0.82 : 0, transformOrigin },
      ],
      {
        duration: origin ? 380 : 235,
        easing: 'cubic-bezier(.45,0,.24,1)',
        fill: 'forwards',
      }
    )
    flight.onfinish = () => {
      if (token !== version) return
      finish()
      flight.cancel()
      flight = null
    }
  }
  function tick(now) {
    if (!work || !playerBox.hidden || !animates() || now < nextFrame) return
    if (work.loop) {
      nextFrame = Infinity
      playPreview()
    } else if (work.plates.length > 1) showPlate((slide + 1) % work.plates.length)
  }
  window.addEventListener('resize', () => {
    origin = null
  })
  return {
    open,
    warm,
    close,
    enlarge,
    playFilm,
    tick,
    get active() {
      return work
    },
    setPaused(value) {
      if (paused === value) return
      paused = value
      if (work && !playerBox.hidden) return player.setPaused(paused)
      const video = art.querySelector('video')
      if (video) paused ? video.pause() : video.play().catch(() => {})
      else if (!paused && work) nextFrame = performance.now() + (work.loop ? 800 : 4300)
    },
  }
}
