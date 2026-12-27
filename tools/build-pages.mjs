import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
await build()

// Keep the first set of posters visible even if all image requests queue
// behind large 3D downloads. The full-size WebPs paint over these previews.
const covers = readdirSync('public/wall')
  .filter(name => name.endsWith('-cover.webp'))
  .map(name => 'wall/' + name)
covers.push('models/jianyue-face.webp')
const posters = covers.map(file => {
  const preview = execFileSync('ffmpeg', [
    '-nostdin', '-loglevel', 'error', '-i', 'public/' + file, '-vf', 'scale=112:-2',
    '-frames:v', '1', '-c:v', 'libwebp', '-quality', '40', '-f', 'webp', 'pipe:1',
  ])
  const position = file.startsWith('models/') ? '50% 39%' : 'center'
  return `:is(nav,.fallback) img[src$="${file}"]{background:url(data:image/webp;base64,${preview.toString('base64')}) ${position}/cover no-repeat}`
})
const page = readFileSync('dist/index.html', 'utf8')
writeFileSync('dist/index.html', page.replace('</head>', `<style>${posters.join('')}</style></head>`))

// Keep the original footage and audio intact. Only limit bitrate on the web copies.
for (const film of ['tide-clock', 'pelican']) {
  execFileSync('ffmpeg', [
    '-nostdin', '-loglevel', 'error', '-y', '-i', `public/films/${film}.mp4`,
    '-map', '0:v', '-map', '0:a?', '-c:v', 'libx264', '-threads', '5',
    '-preset', 'fast', '-crf', '20', '-maxrate', '4600k', '-bufsize', '7200k',
    '-pix_fmt', 'yuv420p', '-g', '60', '-c:a', 'copy', '-movflags', '+faststart',
    `dist/films/${film}.mp4`,
  ], { stdio: 'inherit' })
}
writeFileSync('dist/CNAME', 'loseheart.site\n')
writeFileSync('dist/.nojekyll', '')
