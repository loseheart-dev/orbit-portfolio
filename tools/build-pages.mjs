import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { prepareGallery } from './gallery-assets.mjs'
import { prepareMedia } from './media.mjs'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))

// Keep the entry in the same directory as the document so import.meta.url
// and relative lazy imports resolve identically after inlining.
const { output } = await build({
  build: { rolldownOptions: { output: { entryFileNames: '[name]-[hash].js' } } },
})
const entry = output.find(file => file.isEntry)
if (!entry || entry.imports.length || output.some(file => file.imports?.includes(entry.fileName))) {
  throw Error('The gallery entry must be independent of the lazy WebGL chunks')
}
const data = JSON.stringify({ ...prepareGallery(), resolutions: prepareMedia() }).replaceAll('<', '\\u003c')
const page = readFileSync('dist/index.html', 'utf8')
  .replace(/<link rel="stylesheet" crossorigin href="\.\/(.+?\.css)">/g,
    (_, file) => '<style>' + readFileSync('dist/' + file, 'utf8') + '</style>')
  .replace('<script type="module" crossorigin src="./' + entry.fileName + '"></script>', () =>
    '<script id="gallery-assets" type="application/json">' + data + '</script>' +
    '<script type="module">' + entry.code.replace(/<\/script/gi, '<\\/script') + '</script>')
if (!page.includes('id="gallery-assets"') || !page.includes('<style>')) throw Error('Incomplete gallery shell')
writeFileSync('dist/index.html', page)
writeFileSync('dist/CNAME', 'loseheart.site\n')
writeFileSync('dist/.nojekyll', '')
