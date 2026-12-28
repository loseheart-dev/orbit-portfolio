import { bindControls } from './controls.js'
import { wallPath } from '../gallery.js'
import { bandwidth, saveData } from './network.js'
import { optimized, poster, resolutions } from './posters.js'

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
  const control = quality.closest('label')
  let preference = 'auto', attempt = 0
  const controls = bindControls(video)

  function updateLabel() {
    const height = resolutions?.[work?.film]?.[level]
    quality.options[0].textContent = quality.value === 'auto' && height ? '自动 · ' + height + 'p' : '自动'
    control.querySelector('span').textContent = quality.selectedOptions[0].textContent
  }

  function prepare(item) {
    control.hidden = !optimized || !item.film
    if (control.hidden) return
    const heights = resolutions[item.film]
    for (const option of quality.options) {
      const key = option.value
      if (heights[key]) option.textContent = labels[key] + ' ' + heights[key] + 'p'
    }
  }

  async function start() {
    const token = ++attempt
    try {
      await video.play()
    } catch (error) {
      if (token !== attempt || error.name !== 'NotAllowedError' || document.hidden) return
      // An audio policy can reject the initial play even after a click.
      // Keep the same source and position for the muted retry.
      if (!video.muted) {
        video.muted = true
        return start()
      }
      retry.hidden = false
    }
  }

  function load(next, play) {
    attempt++
    clearTimeout(timer)
    tried.add(next)
    level = next
    lastStall = 0
    updateLabel()
    retry.hidden = true
    playing = play
    const source = level === 'original' ? work.url : work.url.replace(/\.mp4$/, '-' + level + '.mp4')
    video.preload = !play && (position > 0 || quality.value !== 'auto') ? 'auto' : 'none'
    video.src = source
    // A quality switch should neither rewind the film nor unpause a paused user.
    video.onloadedmetadata = () => {
      if (position > 0) video.currentTime = Math.min(position, video.duration)
    }
    if (play) start()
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
  video.onplaying = () => {
    clearTimeout(timer)
    retry.hidden = true
  }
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
    preference = quality.value
    tried.clear()
    change(quality.value === 'auto' ? automatic(work) : quality.value)
  }

  function open(item, paused, requested) {
    work = item
    position = 0
    prepare(item)
    controls.show()
    quality.value = preference
    video.setAttribute('aria-label', item.name + '完整短片')
    video.muted = !requested
    video.poster = poster(item.id) || wallPath(item.plates[0])
    cover = new Image()
    cover.onload = () => { if (video.readyState < 2) video.poster = cover.src }
    cover.src = wallPath(item.plates[0])
    const autoplay = requested || !saveData()
    resume = paused && autoplay
    const selected = preference === 'auto' ? automatic(item) : preference
    load(optimized ? selected : 'original', !paused && autoplay)
  }
  function close() {
    control.hidden = true
    if (!work) return
    attempt++
    controls.close()
    work = null
    clearTimeout(timer)
    tried.clear()
    retry.hidden = true
    cover.onload = video.onloadedmetadata = null
    cover.removeAttribute('src')
    video.pause()
    video.removeAttribute('src')
    video.removeAttribute('poster')
    video.load()
  }
  function setPaused(paused) {
    if (paused) {
      attempt++
      resume = !video.paused
      video.pause()
    } else if (resume) start()
  }
  return { open, close, setPaused }
}
