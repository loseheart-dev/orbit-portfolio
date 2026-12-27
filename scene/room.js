import * as T from 'three'
import { createWall } from './wall.js'
import { createFigure } from './figure.js'
import { stage } from './stage.js'
import { portraitLens } from './lens.js'

const { smoothstep, lerp, damp, clamp } = T.MathUtils

export function buildRoom(host, reduced, assets) {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  renderer.domElement.setAttribute('aria-hidden', 'true')
  host.append(renderer.domElement)
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(56, 1, 0.06, 88)
  scene.background = new T.Color('#08090d')
  const wall = createWall(scene, reduced, assets)
  const figure = createFigure(renderer, assets.model, assets.portraitBytes)
  const draw = portraitLens(renderer, scene, camera, figure.person)
  scene.add(figure.person)
  const stageFX = stage(scene)
  let lastWidth, lastHeight, pixelRatio
  function resize() {
    const width = host.clientWidth,
      height = host.clientHeight
    const density = Math.min(Math.max(1, devicePixelRatio), 2, Math.sqrt(3570000 / (width * height)))
    if (!width || !height || (lastWidth === width && lastHeight === height && density === pixelRatio))
      return
    lastWidth = width
    lastHeight = height
    pixelRatio = density
    camera.aspect = width / height
    renderer.setPixelRatio(density)
    renderer.setSize(width, height)
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize', resize)
  const ray = new T.Raycaster(),
    mouse = new T.Vector2()
  function hit(x, y) {
    if (approach > .001) return
    ray.setFromCamera(mouse.set((2 * x) / host.clientWidth - 1, 1 - (2 * y) / host.clientHeight), camera)
    if (figure.hit(ray.ray)) return figure.person
    return ray.intersectObjects(wall.tiles, false)[0]?.object
  }
  function corners(tile) {
    return [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ].map(([sx, sy]) => {
      const p = tile.localToWorld(new T.Vector3(sx * 2.0465, sy * 1.152, 0)).project(camera)
      return [((1 + p.x) * host.clientWidth) / 2, ((1 - p.y) * host.clientHeight) / 2]
    })
  }

  const tint = new T.Color('#ffd29c'),
    accent = new T.Color()
  let x = 0,
    y = 0,
    focus = 0,
    turn = 0,
    prevAngle = 0,
    approach = 0,
    orbit = 0,
    close = 1,
    returning = 0,
    wasOpen = false
  function render({ t, dt, progress, angle, hover, targetX = 0, targetY = 0, selected, muse, initial }) {
    const portrait = 1 - smoothstep(camera.aspect, 0.58, 1.14)
    const s = smoothstep(progress, 0.17, 0.94)
    const f = 1 - (1 - progress) ** 1.93
    const introSpin = 3.25 * (1 - progress) ** 2
    const wallAngle = angle + introSpin
    const velocity = clamp((wallAngle - prevAngle) / Math.max(0.008, dt), -3, 3)
    prevAngle = wallAngle
    const mix = reduced ? 1 : 1 - Math.exp(-dt * 4.8)
    focus = lerp(focus, selected ? 1 : 0, reduced ? 1 : 1 - Math.exp(-dt * 6.2))
    x = lerp(x, reduced ? 0 : targetX * (1 - focus), mix)
    y = lerp(y, reduced ? 0 : targetY * (1 - focus), mix)
    turn = lerp(turn, reduced ? 0 : velocity, mix)
    tint.lerp(accent.set(selected?.color || '#ffcd99'), mix)
    const slow = reduced ? 0 : Math.sin(t * 0.35)
    const finalFov = 55 + portrait * 14 - smoothstep(camera.aspect, 1.95, 2.45) * 4
    // Follow a continuous arc around her feet. Pull focus as the camera
    // passes the shoulder, then finish the dolly with a longer portrait lens.
    const looking = !!muse?.open
    const initialBearing = Math.PI
    if (looking && !wasOpen && !approach) orbit = muse.angle
    // Freeze the bearing at release. Even after several full rotations,
    // the return arc must be the shortest path back to the original bay.
    if (wasOpen && !looking) {
      const fraction = smoothstep(approach, 0, .87)
      const heading = (initialBearing + orbit) * fraction
      returning = Math.atan2(Math.sin(heading),Math.cos(heading)) / Math.max(.0001,fraction)
    }
    wasOpen = looking
    if (reduced || (initial && looking)) {
      approach = looking ? 1 : 0
      orbit = muse?.angle || 0
      close = muse?.zoom ?? 1
    } else {
      approach = clamp(approach + (looking ? 1 : -1) * dt / (looking ? 1.75 : 1.36), 0, 1)
      orbit = looking ? damp(orbit, muse.angle, 14, dt) : 0
      close = damp(close, muse?.zoom ?? 1, 8.25, dt)
    }
    const study = smoothstep(approach, 0, 1)
    const swing = smoothstep(approach, 0, .87)
    const push = smoothstep(approach, .36, 1) * close
    const galleryFov = lerp(96 + portrait * 21, finalFov, s) - 1.8 * focus
    camera.fov = lerp(galleryFov, 36, study) - push * (10.82 - .69 * portrait)
    camera.updateProjectionMatrix()
    camera.projectionMatrix.elements[8] = -portrait * .49 * focus
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    const height = 1.49 + (1 - f) * 26 + focus * .09
    const z = (5.46 - portrait * .65 + focus * .13) * s + .001
    const arc = (1 - progress) * s * Math.PI * .82
    const dx = (x * .13 + slow * .024) * s
    const aim = lerp(.33, 2.34, smoothstep(progress, .26, .97)) +
      1.65 * Math.sin(s * Math.PI) + y * .065 * s + focus * .14
    const azimuth = arc + swing * (looking ? initialBearing + orbit : returning)
    // The two trains sweep past the heels by 46 cm. Center the full
    // orbit just behind the feet and fit the hem even on narrow phones.
    const framing = push / 1.04
    const full = .79 - .061 * portrait
    const offset = lerp(aim, full, smoothstep(approach, 0, .54)) + framing * (1.497 - .027 * portrait - full)
    const camY = lerp(height, 1.05, study) + framing * .59
    const retreat = Math.max(3.62, 2.22 / Math.max(camera.aspect, .29))
    const distance = lerp(z, retreat, study) - framing * (retreat - 1.49 - .386 * portrait)
    const center = (.117 + .087 * portrait) * (study - Math.min(1, framing))
    camera.position.set(distance * Math.sin(azimuth) + dx * (1-study), camY, distance * Math.cos(azimuth) + center)
    camera.rotation.set(Math.atan2(offset - camY, distance), azimuth + dx * .12 * (1-study), -.008 * turn * s, 'YXZ')
    wall.move(wallAngle, velocity, hover, focus, dt)
    figure.pose(t, x + 0.12 * turn - 0.67 * focus * portrait, focus, study)
    stageFX.illuminate(t, s, focus, tint, study)
    if (push < .55) stageFX.reflect(renderer, camera, t, s, focus, tint, reduced)
    draw(smoothstep(approach, .04, .78), push, t, azimuth)
    if (progress > .86 && !looking && !selected) wall.updateReels(camera, t)
  }
  return {
    ready: Promise.all([wall.ready, figure.ready]),
    render, hit, corners, resize,
    dispose() {
      window.removeEventListener('resize', resize)
      wall.pauseReels(true)
      figure.cancelInspect()
      renderer.dispose()
    },
    avatar: figure.person,
    refine: figure.refine,
    inspect: figure.inspect,
    cancelInspect: figure.cancelInspect,
    pauseReels: wall.pauseReels,
  }
}
