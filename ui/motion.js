const layers = new Set(['ink', 'bridge', 'blog', 'vespers'])
const svgNamespace = 'http://www.w3.org/2000/svg'

function svg(name, attributes) {
  const node = document.createElementNS(svgNamespace, name)
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
  return node
}

function packetPath() {
  const drawing = svg('svg', { viewBox: '0 0 1600 900', class: 'routing' })
  // Match the workstation, gateway, Internet and DNS nodes on the museum map.
  const path = 'M 931 524 L 1084 473 L 1276 539 L 1276 330 L 1276 539 L 1084 473 Z'
  const route = svg('path', {
    d: path,
    fill: 'none',
    stroke: '#356f60',
    'stroke-width': 3,
    'stroke-dasharray': '6 8',
    opacity: 0.42,
  })
  const message = svg('g', {})
  message.append(
    svg('circle', { r: 25, fill: '#e2b65d', opacity: 0.45 }),
    svg('circle', { r: 12, fill: '#ef713d', stroke: '#fffae3', 'stroke-width': 4 }),
    svg('animateMotion', { path, dur: '3.3s', repeatCount: 'indefinite', calcMode: 'paced' })
  )
  drawing.append(route, message)
  return drawing
}

function titleLayer(id, part) {
  const image = new Image()
  image.alt = ''
  image.className = part
  image.src = import.meta.env.BASE_URL + 'layers/' + id + '-' + part + '.webp'
  return image
}

export function composeCover(img, id) {
  const frame = document.createElement('div')
  frame.className = 'plate'
  frame.append(img)
  const fx = document.createElement('div')
  fx.className = 'composition ' + id
  fx.setAttribute('aria-hidden', 'true')
  if (layers.has(id)) {
    const base = titleLayer(id, 'base'),
      front = titleLayer(id, 'front')
    fx.append(base, front)
    if (id === 'vespers') {
      for (let i = 0; i < 20; i++) {
        const spark = document.createElement('i')
        spark.style.cssText =
          'left:' +
          (25 + ((i * 41) % 62)) +
          '%;top:' +
          (28 + ((i * 29) % 61)) +
          '%;animation-delay:-' +
          i * 0.61 +
          's'
        fx.append(spark)
      }
    }
    Promise.all([base.decode(), front.decode()])
      .then(() => frame.append(fx))
      .catch(() => {})
  } else if (id === 'packet') {
    fx.append(packetPath())
    frame.append(fx)
  }
  return frame
}
