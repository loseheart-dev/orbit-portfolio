import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

// The WebP muxer on some Linux FFmpeg versions leaves the RIFF length
// at zero on non-seekable stdout. image2pipe emits the encoder's intact file.
function encodeWebp(args, input) {
  const data = execFileSync('ffmpeg', [...args, '-f', 'image2pipe', 'pipe:1'], { input, maxBuffer: 8e6 })
  if (data.toString('ascii', 0, 4) !== 'RIFF' || data.toString('ascii', 8, 12) !== 'WEBP' ||
      data.readUInt32LE(4) !== data.length - 8) throw Error('Invalid WebP output: ' + args.join(' '))
  return data
}

function webp(source, width, quality) {
  const input = Buffer.isBuffer(source) ? source : undefined
  return encodeWebp(['-nostdin', '-loglevel', 'error', '-i', input ? 'pipe:0' : source, '-vf',
    'scale=' + width + ':-2:flags=lanczos', '-frames:v', '1', '-c:v', 'libwebp',
    '-quality', String(quality)], input)
}

// The three 4K atlases alone occupy 256 MiB with mipmaps. Cap those on
// phones while keeping the face, rig, animations and mesh data byte-identical.
// Zero padding compresses away and avoids relocating meshopt buffer offsets.
function compactPortrait(source) {
  const glb = Buffer.from(source)
  const end = 20 + glb.readUInt32LE(12)
  const model = JSON.parse(glb.toString('utf8', 20, end))
  for (const image of model.images) {
    if (image.mimeType !== 'image/webp' || image.name === 'J01-正面') continue
    const view = model.bufferViews[image.bufferView]
    const start = end + 8 + (view.byteOffset || 0)
    const region = glb.subarray(start, start + view.byteLength)
    const small = webp(region, "min(2048\\,iw)", 90)
    if (small.length >= region.length) continue
    small.copy(region.fill(0))
    view.byteLength = small.length
  }
  const json = Buffer.from(JSON.stringify(model))
  if (json.length > end - 20) throw Error('Invalid mobile model header size')
  json.copy(glb.fill(32, 20, end), 20)
  return glb
}

function asset(name, ext, data) {
  const hash = createHash('sha256').update(data).digest('hex').slice(0, 12)
  const file = 'assets/' + name + '-' + hash + '.' + ext
  writeFileSync('dist/' + file, data)
  return file
}

export function prepareGallery() {
  const files = readdirSync('public/wall').filter(name => name.endsWith('.webp')).sort()
  const keys = files.map(file => file.slice(0, -5))
  const posters = {}
  for (const key of [...keys, 'jianyue-cover']) {
    if (!key.endsWith('-cover')) continue
    const folder = key === 'jianyue-cover' ? 'models' : 'wall'
    // Text and flat logos compress well enough to stay legible even
    // before the first sheet arrives on a direct visit.
    const logo = ['ding-cover', 'mono-cover', 'sky-cover', 'packet-cover'].includes(key)
    const tiny = webp('public/' + folder + '/' + key + '.webp', logo ? 320 : 112, logo ? 57 : 40)
    posters[key.slice(0, -6)] = 'data:image/webp;base64,' + tiny.toString('base64')
  }

  // Two sizes of the same contact sheet for both the grid and the WebGL wall.
  // A single bitmap replaces dozens of small network requests and GPU textures.
  const cols = 8
  keys.push('jianyue-cover')
  const rows = Math.ceil(keys.length / cols)
  const character = 'dist/wall/jianyue-cover.webp'
  writeFileSync(character, webp('public/models/jianyue-cover.webp', 480, 85))
  const paths = [...files.map(file => 'public/wall/' + file), character]
  const input = paths.map(path => "file 'file:" + resolve(path).replaceAll("'", "'\\''") + "'").join('\n')
  function sheet(width, quality) {
    const buffer = encodeWebp(['-nostdin', '-v', 'error', '-protocol_whitelist', 'file,pipe',
      '-f', 'concat', '-safe', '0', '-i', 'pipe:0', '-vf', 'scale=' + width + ':-2:flags=lanczos,tile=' + cols + 'x' + rows,
      '-frames:v', '1', '-c:v', 'libwebp', '-quality', String(quality),
    ], input)
    return asset('wall-' + width, 'webp', buffer)
  }
  const wall = { keys, cols, rows, small: sheet(192, 73), large: sheet(480, 91) }

  // The host doesn't negotiate compression for GLB. Keep regular GLB URLs
  // available to browsers without streaming decompression.
  const opening = asset('opening', 'bin', gzipSync(readFileSync('public/models/jianyue-opening.glb'), { level: 9 }))
  const entry = asset('entry', 'bin', gzipSync(readFileSync('public/models/jianyue-entry.glb'), { level: 9 }))
  const high = readFileSync('public/models/jianyue.glb')
  const portrait = asset('portrait', 'bin', gzipSync(high, { level: 9 }))
  const mobile = asset('mobile', 'bin', gzipSync(compactPortrait(high), { level: 9 }))
  mkdirSync('dist/compact', { recursive: true })
  for (const angle of ['face', 'left', 'right', 'full']) {
    const file = 'jianyue-' + angle + '.webp'
    writeFileSync('dist/compact/' + file, webp('public/models/' + file, 608, 83))
  }
  const heavy = []
  for (const file of readdirSync('public/media').filter(file => file.endsWith('.webp'))) {
    if (file.startsWith('hdu-') && file !== 'hdu-cover.webp') continue
    if (statSync('public/media/' + file).size > 96000) heavy.push(file.slice(0, -5))
    writeFileSync('dist/compact/' + file, webp('public/media/' + file, 768, 77))
  }
  return { posters, wall, heavy, opening, entry, portrait, mobile }
}
