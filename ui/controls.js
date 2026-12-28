import './controls.css'

function clock(seconds) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}

function label(button, text, active) {
  button.title = text
  button.setAttribute('aria-label', text)
  button.classList.toggle('active', active)
}

export function bindControls(video) {
  const box = video.parentElement
  const find = id => box.querySelector('#' + id)
  const play = find('playFilm'), mute = find('muteFilm'), expand = find('expandFilm')
  const volume = find('filmVolume'), timeline = find('timeline')
  const elapsed = find('elapsed'), duration = find('duration')
  let timeout, revealOnly = false

  function show() {
    box.classList.remove('idle')
    clearTimeout(timeout)
    if (!video.paused) timeout = setTimeout(() => box.classList.add('idle'), 2600)
  }

  function updateTime() {
    const total = Number.isFinite(video.duration) ? video.duration : 0
    const time = video.currentTime
    elapsed.textContent = clock(time)
    duration.textContent = clock(total)
    timeline.disabled = !total
    timeline.max = total || 1
    timeline.value = time
    timeline.setAttribute('aria-valuetext', clock(time) + ' / ' + clock(total))
    timeline.style.setProperty('--filled', (total ? time / total * 100 : 0) + '%')
  }

  function seek(time) {
    if (Number.isFinite(video.duration)) video.currentTime = Math.max(0, Math.min(time, video.duration))
    updateTime()
  }

  function updateSound() {
    const silent = video.muted || !video.volume
    label(mute, silent ? '取消静音' : '静音', silent)
    volume.value = silent ? 0 : video.volume
    volume.style.setProperty('--filled', volume.value * 100 + '%')
  }

  function toggle() {
    if (video.paused) video.play().catch(show)
    else video.pause()
  }

  function playback() {
    label(play, video.paused ? '播放' : '暂停', !video.paused)
    show()
  }

  // Fullscreen the container so the same timeline and quality menu stay available.
  const fullscreen = () => (document.fullscreenElement || document.webkitFullscreenElement) === box
  function exit() {
    if (fullscreen()) return (document.exitFullscreen || document.webkitExitFullscreen).call(document)
  }
  function resized() {
    label(expand, fullscreen() ? '退出全屏' : '全屏', fullscreen())
    show()
  }
  const request = box.requestFullscreen || box.webkitRequestFullscreen
  expand.hidden = !request && !video.webkitEnterFullscreen
  expand.onclick = async () => {
    try {
      if (fullscreen()) await exit()
      else if (request) await request.call(box)
      else video.webkitEnterFullscreen()
    } catch {
      show()
    }
  }
  document.addEventListener('fullscreenchange', resized)
  document.addEventListener('webkitfullscreenchange', resized)

  play.onclick = toggle
  video.onpointerdown = e => {
    revealOnly = e.pointerType === 'touch' && box.classList.contains('idle')
  }
  video.onclick = () => {
    if (revealOnly) show()
    else toggle()
    revealOnly = false
  }
  timeline.oninput = () => seek(timeline.valueAsNumber)
  mute.onclick = () => {
    if (video.volume === 0) {
      video.volume = 1
      video.muted = false
    } else video.muted = !video.muted
  }
  volume.oninput = () => {
    video.volume = volume.valueAsNumber
    video.muted = !video.volume
  }
  video.addEventListener('volumechange', updateSound)
  for (const event of ['play', 'playing', 'pause', 'ended']) video.addEventListener(event, playback)
  for (const event of ['loadedmetadata', 'timeupdate', 'emptied']) video.addEventListener(event, updateTime)
  video.addEventListener('keydown', e => {
    if (e.key === ' ' || e.key === 'Enter') toggle()
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') seek(video.currentTime + (e.key === 'ArrowLeft' ? -5 : 5))
    else return
    e.preventDefault()
  })
  box.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') show() })
  box.addEventListener('keydown', show)
  box.addEventListener('focusin', show)
  find('filmBar').addEventListener('pointerdown', show)
  find('filmBar').addEventListener('change', show)
  updateTime()
  updateSound()
  playback()
  resized()
  return { show, close() { clearTimeout(timeout); exit() } }
}
