import { wallPath } from '../gallery.js'
import { bandwidth, saveData } from './network.js'
import { optimized, poster } from './posters.js'

const labels = { economy: '省流', light: '流畅', standard: '高清', original: '原画' }

function automatic(work) {
  const mbps = bandwidth()
  const longTrip = navigator.connection?.effectiveType === '3g' &&
    (navigator.connection.rtt >= 350 || performance.getEntriesByType('navigation')[0]?.responseStart > 500)
  if (mbps < .6 || (mbps <= 1.8 && longTrip)) return 'economy'
  if (mbps < 2.3) return 'light'
  // The 60 fps bicycle film peaks much higher than the screen recording.
  const threshold = work.film === 'pelican-orbit' ? 13 : work.film === 'ding' ? 6 : 8
  return mbps >= threshold ? 'original' : 'standard'
}

export function filmPlayer(video, quality, retry) {
  let work, level, timer, position, cover, resume, playing, lastStall
  const tried = new Set()

  function load(next, play) {
    clearTimeout(timer)
    tried.add(next)
    level = next
    lastStall = 0
    quality.options[0].textContent = quality.value === 'auto' ? '自动 · ' + labels[level] : '自动'
    retry.hidden = true
    playing = play
    const source = level === 'original' ? work.url : work.url.replace(/\.mp4$/, '-' + level + '.mp4')
    video.src = source
    // A quality switch should neither rewind the film nor unpause a paused user.
    video.onloadedmetadata = () => {
      if (position > 0) video.currentTime = Math.min(position, video.duration)
    }
    if (play) video.play().catch(() => {})
    else if (position > 0) video.load()
  }

  function change(next, play = !video.paused) {
    if (video.readyState >= 1) position = video.currentTime
    load(next, play)
  }

  function watchBuffer() {
    clearTimeout(timer)
    if (!work || !optimized || level === 'economy' || quality.value !== 'auto') return
    const now = performance.now()
    const repeated = lastStall && now - lastStall < 10000
    if (video.currentTime > .1 && !video.seeking) lastStall = now
    timer = setTimeout(() => {
      if (video.paused || video.seeking || video.readyState >= 3) return
      const lower = level === 'light' ? 'economy'
        : level === 'original' && bandwidth() > 2.3 ? 'standard' : 'light'
      if (!tried.has(lower)) change(lower)
    }, repeated ? 850 : video.currentTime > .1 ? 2400 : 4500)
  }
  video.onwaiting = watchBuffer
  video.onplay = () => { playing = true }
  video.onplaying = () => clearTimeout(timer)
  video.onpause = () => {
    if (video.paused && !video.error) playing = false
    clearTimeout(timer)
  }
  video.onerror = () => {
    if (!work || !video.hasAttribute('src')) return
    const fallback = optimized && ['light', 'economy', 'standard', 'original'].find(key => !tried.has(key))
    if (fallback) {
      quality.value = 'auto'
      change(fallback, playing && !document.hidden)
    } else retry.hidden = false
  }
  retry.onclick = () => {
    tried.clear()
    change(level, true)
  }
  quality.onchange = () => {
    tried.clear()
    change(quality.value === 'auto' ? automatic(work) : quality.value)
  }

  function open(item, paused, requested) {
    work = item
    position = 0
    quality.hidden = !optimized
    quality.value = 'auto'
    video.setAttribute('aria-label', item.name + '完整短片')
    video.muted = !requested
    video.poster = poster(item.id) || wallPath(item.plates[0])
    cover = new Image()
    cover.onload = () => { if (video.readyState < 2) video.poster = cover.src }
    cover.src = wallPath(item.plates[0])
    const autoplay = requested || !saveData()
    resume = paused && autoplay
    load(optimized ? automatic(item) : 'original', !paused && autoplay)
  }
  function close() {
    if (!work) return
    work = null
    clearTimeout(timer)
    tried.clear()
    quality.hidden = retry.hidden = true
    cover.onload = video.onloadedmetadata = null
    cover.removeAttribute('src')
    video.pause()
    video.removeAttribute('src')
    video.removeAttribute('poster')
    video.load()
  }
  function setPaused(paused) {
    if (paused) {
      resume = !video.paused
      video.pause()
    } else if (resume) video.play().catch(() => {})
  }
  return { open, close, setPaused }
}
