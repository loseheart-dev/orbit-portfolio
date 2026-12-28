// The publication build inlines these tiny posters. A single sharper sheet
// upgrades the menu, grid and 3D screens without a request per thumbnail.
const bundle = JSON.parse(document.getElementById('gallery-assets')?.textContent || '{}')
export const optimized = !!bundle.wall
export const poster = id => bundle.posters?.[id]
export const atlas = bundle.wall
export const heavy = new Set(bundle.heavy)
export const resolutions = bundle.resolutions
export const opening = bundle.opening
export const entry = bundle.entry
export const portrait = matchMedia('(pointer: coarse), (max-width: 720px)').matches || navigator.deviceMemory <= 4
  ? bundle.mobile : bundle.portrait
const sheets = new Map()
let sheetWidth = 0, smallRequest

// Let foreground media interrupt the index download, including when the
// visitor opened a shared link and there is no WebGL room yet.
export function pauseSheet() {
  smallRequest?.abort()
}

export function loadSheet(size, signal) {
  if (!atlas) return Promise.resolve(null)
  if (sheets.has(size)) return sheets.get(size)
  if (size === 'small') {
    smallRequest = new AbortController()
    signal = smallRequest.signal
  }
  const image = new Image()
  image.fetchPriority = size === 'large' ? 'low' : 'auto'
  const abort = () => {
    sheets.delete(size)
    image.removeAttribute('src')
  }
  signal?.addEventListener('abort', abort, { once: true })
  image.src = import.meta.env.BASE_URL + atlas[size]
  const ready = image.decode().then(() => {
    if (image.naturalWidth > sheetWidth) {
      sheetWidth = image.naturalWidth
      const root = document.documentElement
      root.style.setProperty('--sheet', 'url("' + image.src + '")')
      root.style.setProperty('--sheet-size', atlas.cols * 100 + '% ' + atlas.rows * 100 + '%')
      root.classList.add('has-sheet')
    }
    return image
  }).catch(() => {
    if (sheets.get(size) === ready) sheets.delete(size)
    return null
  }).finally(() => signal?.removeEventListener('abort', abort))
  sheets.set(size, ready)
  return ready
}

export function thumbnail(id) {
  if (!atlas) {
    const img = new Image()
    img.alt = ''
    img.loading = 'lazy'
    img.src = import.meta.env.BASE_URL + (id === 'jianyue' ? 'models/' : 'wall/') + id + '-cover.webp'
    img.className = 'thumb'
    return img
  }
  const tile = document.createElement('span')
  tile.className = 'thumb'
  setTile(tile, id, id + '-cover')
  return tile
}

function setTile(tile, id, key) {
  const slot = atlas.keys.indexOf(key)
  tile.style.setProperty('--tiny', 'url("' + poster(id) + '")')
  tile.style.setProperty('--x', 100 * (slot % atlas.cols) / (atlas.cols - 1) + '%')
  tile.style.setProperty('--y', 100 * Math.floor(slot / atlas.cols) / (atlas.rows - 1) + '%')
}

// Use the already decoded wall image, including the exact non-cover plate.
// CSS also picks up a better sheet if it finishes during the transition.
export function preview(element, id, key) {
  if (!atlas) return
  setTile(element, id, key)
  element.classList.add('preview')
}
