import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync } from 'node:fs'

// Keep the original downloads, sound and timelines. Only the web renditions
// are transcoded. Reuse those across local builds, never a partial encode.
const cache = 'node_modules/.cache/orbit-media'
mkdirSync(cache, { recursive: true })
function encode(input, output, options) {
  const source = 'public/' + input
  const args = ['-nostdin', '-v', 'error', '-y', '-i', source, '-map_metadata', '-1',
    '-map', '0:v:0', '-c:v', 'libx264', '-threads', '5', '-pix_fmt', 'yuv420p',
    ...options, '-movflags', '+faststart']
  const stamp = createHash('sha256').update(JSON.stringify(args)).update(readFileSync(source)).digest('hex')
  const target = cache + '/' + stamp + '.mp4'
  if (!existsSync(target)) {
    console.log('Encoding', output)
    const tmp = cache + '/' + stamp + '.' + process.pid + '.mp4'
    execFileSync('ffmpeg', [...args, tmp], { stdio: 'inherit' })
    renameSync(tmp, target)
  }
  copyFileSync(target, 'dist/' + output)
}
function variant(input, output, width, fps, crf, kbps, audio) {
  encode(input, output, [
    '-vf', 'fps=' + fps + ',scale=' + width + ':-2:flags=lanczos,setsar=1',
    '-preset', 'fast', '-crf', String(crf), '-maxrate', kbps + 'k', '-bufsize', kbps + 'k',
    '-g', String(2 * fps), '-keyint_min', String(fps),
    // Reducing interleave entries and frame reordering shrinks the long
    // screen recording's MP4 index, which must arrive before frame one.
    ...(input === 'films/ding.mp4' ? ['-bf', '0', '-chunk_duration', '500000'] :
      audio ? ['-chunk_duration', '350000', ...(audio <= 64 ? ['-bf', '0'] : [])] : []),
    ...(audio === 48 || (input === 'films/ding.mp4' && audio === 64) ? ['-ar', '32000'] : []),
    ...(audio ? ['-map', '0:a:0?', '-c:a', 'aac', '-b:a', audio + 'k'] : ['-an']),
  ])
}

function height(path) {
  const pixels = Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=height', '-of', 'default=nw=1:nk=1', 'dist/' + path]))
  if (!(pixels > 0)) throw Error('Missing video stream: ' + path)
  return pixels
}

export function prepareMedia() {
  const resolutions = {}
  for (const file of readdirSync('public/films').filter(name => name.endsWith('.mp4'))) {
    const film = file.slice(0, -4)
    const src = 'films/' + file
    if (film === 'tide-clock' || film === 'pelican') {
      encode(src, src, ['-map', '0:a?', '-preset', 'fast', '-crf', '20', '-maxrate', '4600k',
        '-bufsize', '7200k', '-g', '60', '-c:a', 'copy'])
    }
    const fps = film === 'tide-clock' ? 24 : 30
    variant(src, 'films/' + film + '-economy.mp4', 512, film === 'ding' ? 16 : 20, 25, film === 'ding' ? 215 : 164, 48)
    variant(src, 'films/' + film + '-light.mp4', 640, film === 'ding' ? 20 : 24, 24, film === 'ding' ? 330 : 270, 64)
    variant(src, 'films/' + film + '-standard.mp4', 1280, fps, 21, 1550, 112)
    resolutions[film] = { original: height(src) }
    for (const key of ['standard', 'light', 'economy']) {
      resolutions[film][key] = height('films/' + film + '-' + key + '.mp4')
    }
  }
  for (const file of readdirSync('public/media').filter(name => name.endsWith('.mp4'))) {
    const src = 'media/' + file
    if (file.endsWith('-loop.mp4')) {
      // Only the two higher-bitrate reels need compression at their native width.
      if (file.startsWith('pelican')) variant(src, src, 'iw', file === 'pelican-loop.mp4' ? 12 : 15, 21, 430)
    } else if (file.endsWith('-preview.mp4')) {
      if (file !== 'churn-preview.mp4') variant(src, src, 'iw', 24, 20, 1900)
      variant(src, src.replace('-preview', '-lite'), 544, 20, 25, 275)
    }
  }
  return resolutions
}
