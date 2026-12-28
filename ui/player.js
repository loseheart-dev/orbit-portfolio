import { bindControls } from './controls.js'
import { bandwidth, saveData } from './network.js'
import { optimized, preview, resolutions } from './posters.js'

const labels = { economy: '省流', light: '流畅', standard: '高清', original: '原画' }

function automatic(work) {
  const mbps = bandwidth()
  const longTrip = navigator.connection?.effectiveType === '3g' &&
    (navigator.connection.rtt >= 350 || performance.getEntriesByType('navigation')[0]?.responseStart > 500)
  if (mbps < .6 || (mbps <= 1.8 && longTrip)) return 'economy'
  if (mbps < 2.3) return 'light'
  // The 60 fps bicycle film peaks much higher than the screen recording.
  const threshold = work.film === 'pelican-orbit' ? 13 : work.film === 'ding' ? 6 : 8
  // Opening the 72 MB master requires 297 KB of index data alone. Use HD
  // until we have seen a sustained transfer, not just a cached tiny response.
  const sustained = performance.getEntriesByType('resource').some(r =>
    r.transferSize > 180000 && r.responseStart && performance.now() - r.responseEnd < 30000 &&
    r.encodedBodySize * .008 > threshold * (r.responseEnd - r.responseStart))
  return mbps >= threshold && sustained ? 'original' : 'standard'
}

export function filmPlayer(video, quality, retry) {
  let work, level, timer, position, resume, playing, lastStall, primed
  const box = video.parentElement
  const tried = new Set()
  const control = quality.closest('label')
  let preference = 'auto', attempt = 0
  const controls = bindControls(video)

  const source = (item, key) => key === 'original' ? item.url : item.url.replace(/\.mp4$/, '-' + key + '.mp4')
  const choose = item => !optimized ? 'original' : preference === 'auto' ? automatic(item) : preference

  function warm(item) {
    if (work || primed?.item === item || saveData()) return
    const key = choose(item)
    primed = { item, key }
    video.preload = 'metadata'
    video.src = source(item, key)
  }

  function cancelWarm() {
    if (!primed) return
    primed = null
    video.removeAttribute('src')
    video.load()
  }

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
      if (token !== attempt || document.hidden || error.name === 'AbortError' || video.error) return
      stopWaiting()
      // An audio policy can reject the initial play even after a click.
      // Keep the same source and position for the muted retry.
      if (error.name === 'NotAllowedError' && !video.muted) {
        video.muted = true
        return start()
      }
      retry.hidden = false
    }
  }

  function stopWaiting() {
    clearTimeout(timer)
    box.removeAttribute('aria-busy')
  }

  function load(next, play) {
    attempt++
    stopWaiting()
    tried.add(next)
    level = next
    lastStall = 0
    updateLabel()
    retry.hidden = true
    playing = play
    const reuse = primed?.item === work && primed.key === level && !video.error
    primed = null
    video.preload = play || position > 0 || quality.value !== 'auto' ? 'auto' : 'none'
    if (!reuse) video.src = source(work, level)
    if (video.readyState >= 2) box.classList.remove('preview')
    // A quality switch should neither rewind the film nor unpause a paused user.
    video.onloadedmetadata = () => {
      if (position > 0) video.currentTime = Math.min(position, video.duration)
    }
    if (play) {
      start()
      if (video.readyState < 3) watchBuffer()
    } else if (position > 0) video.load()
  }

  function change(next, play = !video.paused) {
    if (video.readyState >= 1) position = video.currentTime
    load(next, play)
  }

  function watchBuffer() {
    if (!work || !playing || video.error || video.readyState >= 3) return
    clearTimeout(timer)
    box.setAttribute('aria-busy', 'true')
    controls.show()
    const now = performance.now()
    const repeated = lastStall && now - lastStall < 10000
    if (video.currentTime > .1 && !video.seeking) lastStall = now
    const canDrop = optimized && quality.value === 'auto' && level !== 'economy'
    const lower = level === 'light' ? 'economy' : level === 'original' && bandwidth() > 5 ? 'standard' : 'light'
    // Avoid discarding the first packets of a low-bitrate stream on a slow
    // link. At the lowest/manual quality offer retry without stopping it.
    const delay = !canDrop ? 8000 : repeated ? 900 : level === 'light' ? 4100 : 2200
    timer = setTimeout(() => {
      if (!work || video.paused || video.readyState >= 3) return stopWaiting()
      // If even the smallest file returned no metadata, try a different
      // URL once. A response that has begun decoding can still recover.
      const stalled = optimized && quality.value === 'auto' && !video.readyState
      if ((canDrop || stalled) && !tried.has(lower)) change(lower, true)
      else {
        stopWaiting()
        controls.show()
        retry.hidden = false
      }
    }, delay)
  }
  video.onwaiting = watchBuffer
  video.onloadeddata = () => box.classList.remove('preview')
  video.onplay = () => {
    playing = true
    watchBuffer()
  }
  video.onplaying = () => {
    stopWaiting()
    box.classList.remove('preview')
    retry.hidden = true
  }
  video.onpause = () => {
    if (!video.paused || video.error) return
    playing = false
    stopWaiting()
  }
  video.onerror = () => {
    if (!work || !video.hasAttribute('src')) return
    stopWaiting()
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
    preview(box, item.id, item.plates[0])
    const autoplay = requested || !saveData()
    resume = paused && autoplay
    const selected = primed?.item === item ? primed.key : choose(item)
    load(selected, !paused && autoplay)
  }
  function close() {
    control.hidden = true
    if (!work) return
    attempt++
    controls.close()
    work = null
    stopWaiting()
    tried.clear()
    retry.hidden = true
    video.onloadedmetadata = null
    box.classList.remove('preview')
    video.pause()
    video.removeAttribute('src')
    video.load()
  }
  function setPaused(paused) {
    if (paused) {
      attempt++
      resume = !video.paused
      video.pause()
    } else if (resume) start()
  }
  return { open, close, setPaused, warm, cancelWarm }
}
