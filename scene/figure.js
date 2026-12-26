import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Measurements in metres. The ground and the film camera share the same scale.
const tau = 2 * Math.PI
const { sin, cos, exp, pow, abs } = Math
const vector = (p) => new T.Vector3(...p)

function wool() {
  const size = 128
  const data = new Uint8Array(size * size)
  let seed = 12
  for (let i = 0; i < data.length; i++) {
    const x = i % size,
      y = Math.floor(i / size)
    const diagonal = (x + 2 * y) % 4
    const fleck = ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 85
    data[i] = (diagonal < 2 ? 94 : 158) + fleck
  }
  const texture = new T.DataTexture(data, size, size, T.RedFormat)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

function garment(geo, key, texture) {
  const p = geo.attributes.position
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) * 1.28 + p.getZ(i) * 0.8
    uv[i * 2 + 1] = p.getY(i) * 1.5
  }
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
  return new T.MeshPhysicalMaterial({
    color: key,
    roughness: 0.86,
    sheen: key === shell ? 0.71 : 0.26,
    sheenColor: 0x756b65,
    sheenRoughness: 0.83,
    bumpMap: texture,
    bumpScale: 0.0022,
  })
}

function tailor(group, texture, swing = false) {
  const pieces = new Map()
  function add(color, geometry) {
    geometry.deleteAttribute('uv')
    if (!pieces.has(color)) pieces.set(color, [])
    pieces.get(color).push(geometry)
  }
  function oval(color, center, radii, rotate = [0, 0, 0], segments = 16) {
    const geo = new T.SphereGeometry(1, segments, 12)
    geo
      .scale(...radii)
      .rotateX(rotate[0])
      .rotateY(rotate[1])
      .rotateZ(rotate[2])
      .translate(...center)
    add(color, geo)
  }
  function cord(color, radius, points, steps = 15) {
    add(color, new T.TubeGeometry(new T.CatmullRomCurve3(points.map(vector)), steps, radius, 6))
  }
  // Rings describe a garment from bottom hem to shoulder, each with its own centre.
  function fabric(color, rings, wrinkle = () => 0, segments = 44) {
    const vertices = [],
      indices = []
    const steps = 4 * (rings.length - 1)
    const path = new T.CatmullRomCurve3(rings.map(([y, rx, rz, x = 0, z = 0]) => new T.Vector3(x, y, z)))
    const sizes = new T.CatmullRomCurve3(
      rings.map(([y, rx, rz]) => new T.Vector3(rx, rz, 0)),
      false,
      'catmullrom',
      0.28
    )
    for (let i = 0; i <= steps; i++) {
      const center = path.getPoint(i / steps),
        radius = sizes.getPoint(i / steps)
      for (let j = 0; j < segments; j++) {
        const a = (j * tau) / segments
        const d = wrinkle(a, center.y, i / steps)
        vertices.push(center.x + (radius.x + d) * sin(a), center.y, center.z + (radius.y + d) * cos(a))
        if (i === steps) continue
        const p = i * segments + j,
          q = i * segments + ((j + 1) % segments)
        indices.push(p, q, p + segments, q, q + segments, p + segments)
      }
    }
    for (let i = 1; i < segments - 1; i++) {
      const top = segments * steps
      indices.push(0, i + 1, i, top, top + i, top + i + 1)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    add(color, geo)
  }
  function finish() {
    for (const [key, geos] of pieces) {
      const merged = mergeGeometries(geos)
      for (const geo of geos) geo.dispose()
      const material = [shell, trousers].includes(key)
        ? garment(merged, key, texture)
        : new T.MeshStandardMaterial({
            color: key,
            roughness: key === brass ? 0.38 : 0.8,
            metalness: key === brass ? 0.62 : 0.02,
          })
      if (swing && [shell, lining, edge].includes(key)) {
        // Seams and lining use the same falloff, keeping the hem stitched together.
        const p = merged.attributes.position
        const flutter = new Float32Array(p.count * 3)
        for (let i = 0; i < p.count; i++) {
          const w = 1 - T.MathUtils.smoothstep(p.getY(i), 0.52, 0.86)
          flutter[i * 3] = w * 0.026
          flutter[i * 3 + 1] = w * 0.008 * sin(p.getX(i) * 9)
          flutter[i * 3 + 2] = w * (0.02 + 0.016 * sin(p.getX(i) * 27))
        }
        merged.morphTargetsRelative = true
        merged.morphAttributes.position = [new T.BufferAttribute(flutter, 3)]
      }
      group.add(new T.Mesh(merged, material))
    }
    pieces.clear()
  }
  return { add, oval, cord, fabric, finish }
}

const shell = 0x353438,
  lining = 0x181719,
  edge = 0x514b45,
  trousers = 0x222327
const skin = 0x9e6451,
  brass = 0xb18a54,
  hair = 0x211918
function jacket(t) {
  const folds = (a, y) => {
    const hem = 1 - T.MathUtils.smoothstep(y, 0.54, 1.04)
    const waist = exp(-pow((y - 1.068) * 9, 2))
    return (
      0.005 * sin(9 * a + sin(y * 7)) +
      0.004 * sin(14 * a + 4 * y) +
      hem * (0.009 * cos(11 * a + 2 * y) - 0.019 * exp(-pow(11 * sin(a / 2), 2))) +
      waist * 0.008 * sin(65 * y + 9 * cos(3 * a))
    )
  }
  t.fabric(
    shell,
    [
      [0.566, 0.287, 0.18, 0, 0.022],
      [0.58, 0.287, 0.18, 0, 0.023],
      [0.68, 0.267, 0.17, 0, 0.022],
      [0.9, 0.232, 0.15, 0, 0.008],
      [1.02, 0.208, 0.137],
      [1.09, 0.2, 0.125],
      [1.135, 0.202, 0.131],
      [1.25, 0.223, 0.143],
      [1.366, 0.239, 0.151, 0, -0.007],
      [1.421, 0.24, 0.143, 0, -0.015],
      [1.465, 0.219, 0.127, 0, -0.02],
      [1.495, 0.157, 0.109, 0, -0.017],
      [1.53, 0.08, 0.075, 0, -0.02],
    ],
    folds,
    84
  )
  t.cord(lining, 0.0027, [
    [0, 0.569, 0.19],
    [0, 0.754, 0.173],
    [0, 0.89, 0.16],
    [0, 1.065, 0.137],
    [0, 1.29, 0.143],
  ])
  // A raised storm flap and folded hood give the back its silhouette.
  t.fabric(
    shell,
    [
      [1.292, 0.24, 0.154, 0, 0.004],
      [1.309, 0.237, 0.153, 0, 0.004],
      [1.38, 0.246, 0.155, 0, -0.004],
      [1.436, 0.241, 0.132, 0, -0.011],
      [1.467, 0.218, 0.133, 0, -0.015],
      [1.515, 0.1, 0.085, 0, -0.02],
    ],
    (a, y) => 0.0045 * sin(13 * a + 5 * y) + 0.003 * sin(23 * a + 8 * y)
  )
  t.fabric(
    lining,
    [
      [1.462, 0.122, 0.089],
      [1.49, 0.136, 0.106],
      [1.537, 0.142, 0.105],
      [1.565, 0.132, 0.106],
    ],
    (a, y) => 0.004 * sin(a * 6 + 8 * y)
  )
  t.fabric(
    shell,
    [
      [1.315, 0.044, 0.024, 0, 0.14],
      [1.346, 0.101, 0.048, 0, 0.13],
      [1.427, 0.17, 0.092, 0, 0.093],
      [1.476, 0.179, 0.102, 0, 0.06],
      [1.5, 0.157, 0.109, 0, 0.026],
      [1.547, 0.138, 0.118, 0, 0.012],
      [1.558, 0.133, 0.106],
    ],
    (a, y) => 0.005 * sin(a * 7 + 29 * y) + 0.003 * sin(a * 3 - y * 80)
  )
  for (const s of [-1, 1]) {
    t.cord(edge, 0.0035, [
      [s * 0.125, 1.556, 0.061],
      [s * 0.147, 1.504, 0.094],
      [s * 0.117, 1.44, 0.166],
      [s * 0.068, 1.409, 0.186],
      [0, 1.396, 0.187],
    ])
    t.cord(lining, 0.003, [
      [s * 0.186, 1.474, 0.062],
      [s * 0.193, 1.414, 0.099],
      [s * 0.183, 1.334, 0.107],
      [s * 0.186, 1.295, 0.101],
    ])
    t.cord(edge, 0.0025, [
      [s * 0.228, 1.303, 0.055],
      [s * 0.181, 1.3, 0.109],
      [s * 0.115, 1.297, 0.143],
      [0, 1.295, 0.163],
    ])
    t.cord(lining, 0.0025, [
      [s * 0.195, 0.59, 0.157],
      [s * 0.174, 0.751, 0.129],
      [s * 0.164, 0.916, 0.105],
      [s * 0.132, 1.038, 0.102],
    ])
    // A different bend at each elbow and an off-centre stance.
    const z = s === 1 ? -0.031 : 0.011
    t.fabric(
      shell,
      [
        [0.85, 0.059, 0.056, s * 0.272, z],
        [0.89, 0.067, 0.066, s * 0.27, z],
        [0.941, 0.07, 0.077, s * 0.267, z + 0.008],
        [1.045, 0.08, 0.081, s * 0.265, 0.031],
        [1.085, 0.082, 0.083, s * 0.258, 0.039],
        [1.125, 0.077, 0.082, s * 0.255, 0.042],
        [1.163, 0.085, 0.09, s * 0.254, 0.034],
        [1.281, 0.079, 0.098, s * 0.234, 0.013],
        [1.404, 0.076, 0.112, s * 0.213, -0.011],
        [1.448, 0.06, 0.081, s * 0.207, -0.015],
        [1.48, 0.009, 0.016, s * 0.183, -0.017],
      ],
      (a, y) =>
        0.003 * sin(a * 6 + y * 10) +
        0.012 * exp(-pow((y - 1.12) * 12, 2)) * sin(95 * y + 3 * sin(a) + s) +
        0.0045 * sin(y * 85 + 2.5 * cos(a))
    )
    t.fabric(lining, [
      [0.833, 0.055, 0.051, s * 0.272, z],
      [0.852, 0.06, 0.055, s * 0.272, z],
      [0.893, 0.065, 0.066, s * 0.271, z],
    ])
    t.oval(brass, [s * 0.296, 0.866, z + 0.055], [0.008, 0.008, 0.004])
    t.oval(skin, [s * 0.274, 0.807, z - 0.003], [0.035, 0.07, 0.045], [0.12, 0, s * 0.09])
    for (let i = 0; i < 4; i++)
      t.oval(
        skin,
        [s * (0.28 - 0.006 * i), 0.763 + abs(i - 1) * 0.006, z - 0.03 + i * 0.019],
        [0.015, 0.04, 0.012],
        [0.09, 0, -s * 0.15],
        10
      )
    t.oval(skin, [s * 0.244, 0.804, z - 0.039], [0.015, 0.044, 0.018], [0.31, 0, -s * 0.17])
  }
  t.finish()
}
function legs(t) {
  for (const s of [-1, 1]) {
    const z = s > 0 ? 0.04 : -0.04
    t.fabric(
      trousers,
      [
        [0.097, 0.075, 0.08, s * 0.131, z],
        [0.119, 0.076, 0.082, s * 0.13, z],
        [0.15, 0.071, 0.073, s * 0.128, z + 0.009],
        [0.177, 0.081, 0.077, s * 0.128, z],
        [0.212, 0.074, 0.074, s * 0.125, z],
        [0.33, 0.081, 0.083, s * 0.119, z],
        [0.437, 0.082, 0.083, s * 0.115, z - 0.024],
        [0.48, 0.085, 0.09, s * 0.111, z - 0.032],
        [0.516, 0.085, 0.09, s * 0.11, z - 0.027],
        [0.629, 0.09, 0.102, s * 0.105, z * 0.7],
        [0.89, 0.103, 0.112, s * 0.096, 0],
      ],
      (a, y) =>
        0.004 * sin(a * 7 + y * 6) +
        0.003 * cos(a * 8 - y * 4) +
        0.008 *
          sin(99 * y + 2.7 * sin(a)) *
          (exp(-pow((y - 0.46) * 17, 2)) + exp(-pow((y - 0.16) * 17, 2)))
    )
    t.fabric(lining, [
      [0.007, 0.075, 0.147, s * 0.147, z - 0.056],
      [0.032, 0.076, 0.154, s * 0.147, z - 0.056],
      [0.047, 0.074, 0.15, s * 0.147, z - 0.056],
    ])
    t.oval(0x211f1e, [s * 0.143, 0.067, z - 0.056], [0.073, 0.053, 0.148], [0.1, -s * 0.09, 0])
    t.oval(0x211f1e, [s * 0.131, 0.114, z], [0.067, 0.084, 0.081])
    t.cord(edge, 0.003, [
      [s * 0.187, 0.045, z + 0.072],
      [s * 0.148, 0.048, z + 0.093],
      [s * 0.11, 0.045, z + 0.074],
    ])
  }
  t.finish()
}
function portrait(t) {
  t.oval(skin, [0, 0.121, -0.019], [0.093, 0.124, 0.108])
  t.oval(skin, [0, 0.064, -0.043], [0.079, 0.069, 0.082])
  for (let s of [-1, 1]) t.oval(skin, [s * 0.092, 0.096, -0.004], [0.019, 0.037, 0.018], [0.22, 0, 0])
  t.oval(hair, [0, 0.155, -0.001], [0.113, 0.115, 0.124], [0, 0, 0], 32)
  t.oval(hair, [0, 0.114, 0.042], [0.094, 0.086, 0.068])
  let seed = 71
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  // Each lock follows the skull with a little lift at the crown and a tapered tip.
  for (let i = 0; i < 170; i++) {
    const a = random() * tau,
      length = 0.42 + random() * 0.56
    const angle = random() * 1.72 + 0.03,
      curl = 0.2 + random() * 0.27
    const width = 0.008 + 0.015 * random()
    const verts = [],
      idx = []
    for (let j = 0; j <= 7; j++) {
      const v = j / 7,
        theta = angle + v * length,
        b = a + curl * v - 0.09 * sin(v * 5)
      const r = 1 + 0.045 * sin(v * Math.PI) + 0.04 * sin(7 * a) + 0.035 * random()
      const y = 0.154 + cos(theta) * 0.121 * r
      const radius = sin(theta) * r
      const p = new T.Vector3(0.108 * radius * sin(b), y, 0.117 * radius * cos(b) - 0.006)
      const side = new T.Vector3(cos(b), 0, -sin(b))
      const normal = new T.Vector3(sin(theta) * sin(b), cos(theta), sin(theta) * cos(b))
      for (let k = 0; k < 5; k++) {
        const z = width * (0.86 + 0.14 * sin(v * Math.PI)) * (1 - v ** 3)
        const q = p
          .clone()
          .addScaledVector(side, z * cos((k * tau) / 5))
          .addScaledVector(normal, z * 0.64 * sin((k * tau) / 5))
        verts.push(...q.toArray())
        const u = j * 5 + k,
          w = j * 5 + ((k + 1) % 5)
        if (j < 7) idx.push(u, w, u + 5, w, w + 5, u + 5)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    t.add(i % 5 === 0 ? 0x32241f : hair, geo)
  }
  t.finish()
}
export function createFigure() {
  const person = new T.Group(),
    upper = new T.Group(),
    head = new T.Group()
  person.add(upper)
  upper.add(head)
  head.position.set(0, 1.55, -0.02)
  const texture = wool()
  legs(tailor(person, texture))
  jacket(tailor(upper, texture, true))
  portrait(tailor(head, texture))
  const hems = upper.children.filter((obj) => obj.morphTargetInfluences)
  function pose(time, yaw, focus) {
    const wind = 0.26 * sin(time * 1.48) + 0.1 * cos(time * 2.77) + 0.55 * yaw
    for (const mesh of hems) mesh.morphTargetInfluences[0] = wind
    upper.scale.y = 1 + 0.0024 * sin(1.9 * time)
    upper.rotation.y = 0.016 * sin(0.8 * time) - yaw * 0.11
    upper.rotation.z = 0.008 * sin(0.71 * time) + 0.009
    head.rotation.y = -yaw * 0.39 + 0.026 * sin(0.9 * time)
    head.rotation.x = 0.07 + focus * 0.105 + 0.02 * sin(0.83 * time)
  }
  return { person, pose }
}
