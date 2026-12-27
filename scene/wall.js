import * as T from 'three'
import { works, wallPath } from '../gallery.js'

const tau = 2 * Math.PI
const columns = 18,
  rows = 10,
  radius = 12,
  width = 4.093,
  height = 2.304
const byKey = new Map(works.flatMap((w) => w.plates.map((p) => [p, w])))

// The central bay is curated, with the artwork continuing across the rear seam.
const front = [
  'bridge-run mono-cover jade-pond-v1 clock-cogs pelican-orbit-cover vespers-final sky-cover',
  'pel27 vespers-cover churn-cover ink-cover mono-cover pelican-cover packet-ui',
  'dns-bytes-1440 blog-cover pel-1 tide-cover bridge-cover hdu-cover ink-red',
  'clock-light packet-cover ding-cover vespers sky-cover churn-stir jade-figure-minimal-v1',
  'ink-ui sky-cover zhao-combat-after pelican-orbit-brass pel13 luoshui-battlefield-gpt clock',
  'pel2 bridge-cover blog-cover ink-red churn-menu mono-cover ding-title',
].map((row) => row.split(' '))

function programme() {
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

export function createWall(scene, reduced) {
  const wall = new T.Group(),
    geo = makeScreen()
  const tiles = [],
    reels = [],
    materials = new Map()
  scene.add(wall)
  const loader = new T.TextureLoader()
  const ready = Promise.all(
    [...byKey.keys()].map(async (key) => {
      const mat = new T.MeshBasicMaterial({ color: 0x1c1814 })
      materials.set(key, mat)
      try {
        const texture = await loader.loadAsync(wallPath(key))
        texture.colorSpace = T.SRGBColorSpace
        texture.anisotropy = 4
        mat.map = texture
        mat.color.setScalar(0.87)
        mat.needsUpdate = true
      } catch {
        mat.color.set(byKey.get(key).color).multiplyScalar(0.18)
      }
    })
  )
  const plan = programme()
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
  // Several bays share each muted reel, so the GPU only decodes one copy.
  function startReels() {
    if (reduced || document.hidden || reels.length) return
    const narrow = matchMedia('(max-width: 650px)').matches
    for (const work of works.filter((w) => w.loop)) {
      if (narrow && work.id === 'churn') continue
      const video = document.createElement('video')
      video.loop = video.muted = video.playsInline = true
      video.src = import.meta.env.BASE_URL + 'media/' + work.loop + '-loop.mp4'
      const texture = new T.VideoTexture(video)
      texture.colorSpace = T.SRGBColorSpace
      video.onloadedmetadata = () => {
        const aspect = video.videoWidth / video.videoHeight / (width / height)
        texture.repeat.set(Math.min(1, 1 / aspect), Math.min(1, aspect))
        texture.offset.set((1 - texture.repeat.x) * 0.5, (1 - texture.repeat.y) * 0.5)
      }
      const mat = new T.MeshBasicMaterial({ map: texture })
      const group = tiles.filter((o) => o.userData.work === work)
      const targets = work.inlineFilm
        ? group
        : group.filter((o, i) => i % 4 === 1 && !o.userData.key.endsWith('-cover'))
      const hero = group.find(
        (o) => o.userData.key === { tide: 'clock-cogs', churn: 'churn-stir', pelican: 'pel-1', 'pelican-orbit': 'pelican-orbit-brass' }[work.id]
      )
      if (hero && !targets.includes(hero)) targets.push(hero)
      video.onplaying = () => {
        for (const o of targets) o.material = mat
      }
      video.dataset.fixedSpeed = work.inlineFilm ? 'true' : 'false'
      reels.push(video)
      video.play().catch(() => {})
    }
  }
  function pauseReels(paused) {
    if (!paused) startReels()
    for (const video of reels) paused ? video.pause() : video.play().catch(() => {})
  }
  function move(angle, velocity, over, emphasis, delta) {
    wall.rotation.y = angle
    const speed = 1 + Math.min(2, Math.abs(velocity) * 0.75)
    for (const video of reels)
      if (video.dataset.fixedSpeed !== 'true' && Math.abs(video.playbackRate - speed) > 0.1)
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
  return { tiles, ready, move, pauseReels }
}
