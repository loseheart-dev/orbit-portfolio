import * as T from 'three'
import { createWall } from './wall.js'
import { createFigure } from './figure.js'
import { stage } from './stage.js'

const { smoothstep, lerp, damp, clamp } = T.MathUtils

export function buildRoom(host, reduced = false) {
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
  const wall = createWall(scene, reduced)
  const figure = createFigure()
  figure.person.traverse((o) => o.layers.enable(1))
  scene.add(figure.person)
  const stageFX = stage(scene)
  let lastWidth, lastHeight, pixelRatio
  function resize() {
    const width = host.clientWidth,
      height = host.clientHeight
    const density = Math.min(devicePixelRatio, 1.8, Math.sqrt(3100000 / (width * height)))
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
    ray.setFromCamera(mouse.set((2 * x) / host.clientWidth - 1, 1 - (2 * y) / host.clientHeight), camera)
    const tile = ray.intersectObjects(wall.tiles, false)[0]
    if (!tile) return null
    if (x > host.clientWidth * 0.34 && x < host.clientWidth * 0.66 && y > host.clientHeight * 0.49) {
      const person = ray.intersectObject(figure.person, true)[0]
      if (person && person.distance < tile.distance) return null
    }
    return tile.object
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
    prevAngle = 0
  function render({ t, dt, progress, angle, hover, targetX = 0, targetY = 0, selected }) {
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
    camera.fov = lerp(96 + portrait * 21, finalFov, s) - 1.8 * focus
    camera.updateProjectionMatrix()
    // In portrait the copy sits beside the character. Shift the lens instead
    // of moving his feet or the contact shadows underneath him.
    camera.projectionMatrix.elements[8] = -portrait * 0.49 * focus
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    const height = 1.49 + (1 - f) * 26 + focus * 0.09
    const distance = 5.46 - portrait * 0.65 + focus * 0.13
    const z = distance * s + 0.001
    const arc = (1 - progress) * s * Math.PI * 0.82
    const dx = (x * 0.13 + slow * 0.024) * s
    camera.position.set(z * Math.sin(arc) + dx, height, z * Math.cos(arc))
    const aim =
      lerp(0.33, 2.34, smoothstep(progress, 0.26, 0.97)) +
      1.65 * Math.sin(s * Math.PI) +
      y * 0.065 * s +
      focus * 0.14
    camera.rotation.set(Math.atan2(aim - height, z), arc + dx * 0.12, -0.008 * turn * s, 'YXZ')
    wall.move(wallAngle, velocity, hover, focus, dt)
    figure.pose(t, x + 0.12 * turn - 0.67 * focus * portrait, focus)
    stageFX.illuminate(t, s, focus, tint)
    stageFX.reflect(renderer, camera, t, s, focus, tint, reduced)
    renderer.render(scene, camera)
  }
  return { ready: wall.ready, render, hit, corners, pauseReels: wall.pauseReels }
}
