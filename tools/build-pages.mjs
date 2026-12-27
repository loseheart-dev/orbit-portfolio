import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
await build()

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
