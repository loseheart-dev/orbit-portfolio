import * as T from 'three'
import { prepareTexture } from './texture.js'

const tau = 2 * Math.PI
const columns = 18,
  rows = 10,
  radius = 12,
  width = 4.093,
  height = 2.304

// The central bay is curated, with the artwork continuing across the rear seam.
const front = [
  'bridge-run mono-cover jade-pond-v1 clock-cogs pelican-orbit-cover vespers-final sky-cover',
  'pel27 vespers-cover churn-cover ink-cover tide-cover pelican-cover packet-ui',
  'dns-bytes-1440 blog-cover pel-1 jianyue-cover bridge-cover hdu-cover ink-red',
  'clock-light packet-cover ding-cover vespers sky-cover churn-stir jade-figure-minimal-v1',
  'ink-ui sky-cover zhao-combat-after pelican-orbit-brass pel13 luoshui-battlefield-gpt clock',
  'pel2 bridge-cover blog-cover ink-red churn-menu mono-cover ding-title',
].map((row) => row.split(' '))

function programme(byKey) {
  const keys = [...byKey.keys()]
  const order = Array.from({ length: rows }, () => Array(columns))
  const used = new Map(keys.map((k) => [k, 0]))
  for (const [r, row] of front.entries())
    for (const [i, k] of row.entries()) {
      order[r][(columns + i - 3) % columns] = k
      used.set(k, used.get(k) + 1)
    }
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < columns; i++) {
      if (order[r][i]) continue
      const score = (k) => {
        let sum = used.get(k) * 5
        for (let y = Math.max(0, r - 3); y <= r; y++)
          for (let j = -5; j <= 5; j++) {
            const n = order[y][(columns + i + j) % columns]
            if (!n) continue
            const d = Math.abs(j) + r - y
            if (n === k) sum += 60 / d
            if (byKey.get(n) === byKey.get(k)) sum += d === 1 ? 500 : d <= 2 ? 42 : 8 / d
          }
        return sum
      }
      let best = Infinity,
        choice
      for (let j = 0; j < keys.length; j++) {
        const k = keys[(i * 17 + r * 11 + j) % keys.length],
          value = score(k)
        if (value < best) {
          best = value
          choice = k
        }
      }
      order[r][i] = choice
      used.set(choice, used.get(choice) + 1)
    }
  return order
}

function makeScreen() {
  const outline = new T.Shape(),
    r = 0.079
  outline.moveTo(-width / 2 + r, -height / 2)
  for (let i = 0; i < 4; i++) {
    const x = (i < 2 ? 1 : -1) * (width / 2 - r)
    const y = (i === 1 || i === 2 ? 1 : -1) * (height / 2 - r)
    outline.absarc(x, y, r, ((i - 1) * Math.PI) / 2, (i * Math.PI) / 2, false)
  }
  outline.closePath()
  const geo = new T.ShapeGeometry(outline, 4),
    pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++)
    geo.attributes.uv.setXY(i, pos.getX(i) / width + 0.5, pos.getY(i) / height + 0.5)
  return geo
}

export function createWall(scene, reduced, assets) {
  const { works, wallPath, atlas, loadSheet, poster, redraw, bandwidth, saveData } = assets
  const byKey = new Map(works.flatMap(w => w.plates.map(key => [key, w])))
  const wall = new T.Group(), geo = makeScreen()
  const tiles = [], materials = new Map()
  scene.add(wall)
  for (const [key, work] of byKey) {
    materials.set(key, new T.MeshBasicMaterial({ color: new T.Color(work.color).multiplyScalar(.18) }))
  }
  const plan = programme(byKey)
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < columns; col++) {
      const key = plan[row][col]
      const angle = (col * tau) / columns
      const tile = new T.Mesh(geo, materials.get(key))
      tile.layers.enable(1)
      tile.position.set(radius * Math.sin(angle), 1.51 + row * 2.45, -radius * Math.cos(angle))
      tile.rotation.y = -angle
      tile.userData = { key, work: byKey.get(key), row, col, hover: 0, still: tile.material }
      tiles.push(tile)
      wall.add(tile)
    }

  // Texture clones share one Source on the GPU. The inset keeps neighbouring
  // tiles out of the filtered edge when the camera views the wall obliquely.
  const originals = new Set()
  let resolution = 0
  async function applySheet(image) {
    if (!image || image.width <= resolution) return
    const bitmap = await prepareTexture(image, true)
    if (image.width <= resolution) return
    resolution = image.width
    const sheet = new T.Texture(bitmap)
    sheet.colorSpace = T.SRGBColorSpace
    sheet.anisotropy = 4
    for (const [key, mat] of materials) {
      const slot = atlas.keys.indexOf(key)
      if (slot < 0 || originals.has(key)) continue
      const map = sheet.clone()
      map.repeat.set(.98 / atlas.cols, .98 / atlas.rows)
      map.offset.set((slot % atlas.cols + .01) / atlas.cols,
        1 - (Math.floor(slot / atlas.cols) + .99) / atlas.rows)
      mat.map?.dispose()
      mat.map = map
      mat.needsUpdate = true
    }
    redraw()
  }
  const loader = new T.TextureLoader()
  const covers = new Map()
  // On a broken sheet request use the embedded posters. Vite dev serves
  // separate stills and does not require the publication encoder.
  const ready = Promise.all([...byKey].map(async ([key, work]) => {
    const url = poster(work.id) || wallPath(key)
    if (!covers.has(url)) covers.set(url, loader.loadAsync(url).catch(() => null))
    const texture = await covers.get(url)
    if (!texture || resolution) return
    texture.colorSpace = T.SRGBColorSpace
    texture.anisotropy = 4
    const mat = materials.get(key)
    mat.map = texture
    mat.needsUpdate = true
  })).then(() => covers.clear())
  if (atlas) loadSheet('small').then(applySheet)

  // Share each decoder across its screens. Off-camera reels stay as stills
  // until the camera can see them and the opening dolly has nearly finished.
  const reels = []
  const frustum = new T.Frustum(), projection = new T.Matrix4()
  let paused = true, lastCheck = -1, refinement
  const heroes = { tide: 'clock-cogs', churn: 'churn-stir', pelican: 'pel-1', 'pelican-orbit': 'pelican-orbit-brass' }
  for (const work of works.filter(w => w.loop)) {
    const group = tiles.filter(tile => tile.userData.work === work)
    const targets = work.inlineFilm ? group : group.filter(({ userData: { key } }, i) =>
      key === heroes[work.id] || (i % 4 === 1 && !key.endsWith('-cover')))
    reels.push({ work, targets, playing: false })
  }
  function start(reel) {
    const { work, targets } = reel
    const video = reel.video = document.createElement('video')
    video.loop = video.muted = video.playsInline = true
    video.preload = 'none'
    const texture = new T.VideoTexture(video)
    texture.colorSpace = T.SRGBColorSpace
    video.onloadedmetadata = () => {
      const aspect = video.videoWidth / video.videoHeight / (width / height)
      texture.repeat.set(Math.min(1, 1 / aspect), Math.min(1, aspect))
      texture.offset.set((1 - texture.repeat.x) * .5, (1 - texture.repeat.y) * .5)
    }
    reel.mat = new T.MeshBasicMaterial({ map: texture })
    video.onplaying = () => {
      const reveal = () => {
        if (video.paused || paused || !reel.playing || video.readyState < 2) return
        for (const tile of targets) tile.material = reel.mat
      }
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(reveal)
      else reveal()
    }
    video.onerror = () => stop(reel)
    video.src = import.meta.env.BASE_URL + 'media/' + work.loop + '-loop.mp4'
  }
  function stop(reel) {
    reel.playing = false
    const video = reel.video
    video?.pause()
    for (const tile of reel.targets) tile.material = tile.userData.still
    // pause() alone keeps filling the media buffer on some browsers. Give
    // the active film the connection, but retain fully buffered loops.
    if (paused && video?.networkState === HTMLMediaElement.NETWORK_LOADING) {
      video.onerror = video.onplaying = video.onloadedmetadata = null
      video.removeAttribute('src')
      video.load()
      reel.mat.map.dispose()
      reel.mat.dispose()
      reel.video = reel.mat = null
    }
  }
  async function sharpen(signal) {
    const large = await loadSheet('large', signal)
    if (large) return applySheet(large)
    // Even a failed or stale atlas must not leave a wall of tiny placeholders.
    // Fetch the individual originals in front-row order, without flooding the link.
    const queue = [...new Set([...front.flat(), ...materials.keys()])]
    async function restore() {
      while (queue.length && !signal.aborted) {
        const key = queue.shift()
        if (originals.has(key)) continue
        const texture = await loader.loadAsync(wallPath(key)).catch(() => null)
        if (!texture) continue
        if (signal.aborted) {
          texture.dispose()
          return
        }
        texture.colorSpace = T.SRGBColorSpace
        texture.anisotropy = 4
        originals.add(key)
        const mat = materials.get(key)
        mat.map?.dispose()
        mat.map = texture
        mat.needsUpdate = true
        redraw()
      }
    }
    await Promise.all([restore(), restore(), restore()])
  }
  function pauseReels(value) {
    paused = value
    if (paused) {
      refinement?.abort()
      refinement = null
      for (const reel of reels) stop(reel)
    } else if (atlas && !refinement && originals.size < materials.size && !saveData()) {
      refinement = new AbortController()
      sharpen(refinement.signal)
    }
    lastCheck = -1
  }
  function updateReels(camera, time) {
    if (paused || reduced || time - lastCheck < .45 || saveData()) return
    lastCheck = time
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    let slots = bandwidth() < 1.5 ? 1 : innerWidth < 650 ? 2 : reels.length
    let started = false
    for (const reel of reels) {
      if (reel.blocked || reel.video?.error) continue
      const visible = slots > 0 && reel.targets.some(tile => frustum.intersectsObject(tile))
      if (visible) slots--
      if (!visible && reel.playing) stop(reel)
      if (!visible || reel.playing || started) continue
      if (!reel.video) start(reel)
      started = reel.playing = true
      const video = reel.video
      video.play().catch(error => {
        if (video !== reel.video || error.name === 'AbortError') return
        reel.blocked = true
        stop(reel)
      })
    }
  }
  function move(angle, velocity, over, emphasis, delta) {
    wall.rotation.y = angle
    const speed = 1 + Math.min(2, Math.abs(velocity) * 0.75)
    for (const { playing, video, work } of reels)
      if (playing && !work.inlineFilm && Math.abs(video.playbackRate - speed) > 0.1)
        video.playbackRate = speed
    const brightness = 0.91 - 0.7 * emphasis
    for (const m of materials.values()) if (m.map) m.color.setScalar(brightness)
    for (const mesh of tiles) {
      if (mesh.material !== mesh.userData.still) mesh.material.color.setScalar(brightness)
      let x = mesh.userData.hover
      if (!x && mesh !== over) continue
      x = T.MathUtils.damp(x, mesh === over ? 1 : 0, 14, delta)
      if (x < 0.001 && mesh !== over) x = 0
      mesh.userData.hover = x
      mesh.scale.setScalar(1 + 0.043 * x)
      const r = radius - 0.41 * x
      mesh.position.x = -r * Math.sin(mesh.rotation.y)
      mesh.position.z = -r * Math.cos(mesh.rotation.y)
    }
  }
  return { tiles, ready, move, pauseReels, updateReels }
}
