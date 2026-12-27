export function saveData() {
  const connection = navigator.connection
  return connection?.saveData || ['slow-2g', '2g'].includes(connection?.effectiveType)
}

// Prefer a recent transfer over the browser's coarse estimate. A small HTML
// response can be buffered by a proxy, so don't infer fast HD from it alone.
export function bandwidth() {
  if (saveData()) return 0
  const link = navigator.connection
  const hint = link?.downlink || (link?.effectiveType === '3g' ? 1.5 : 5)
  const sample = performance.getEntriesByType('resource').findLast?.(entry =>
    entry.transferSize > 32000 && performance.now() - entry.responseEnd < 30000 &&
    entry.name.startsWith(location.origin + '/') && entry.responseStart
  ) || performance.getEntriesByType('navigation')[0]
  if (!sample || sample.transferSize < 24000 || !sample.responseEnd) return hint
  const mbps = sample.encodedBodySize * .008 / Math.max(1, sample.responseEnd - sample.responseStart)
  // A navigation's duration remains zero until loadEventEnd. In particular,
  // a cached first HTML packet says very little about a long media transfer.
  const elapsed = sample.responseEnd - sample.startTime
  if (sample.encodedBodySize > 150000) return mbps
  if (link?.effectiveType === '3g') return Math.min(hint, 1.8, mbps)
  if (elapsed < 85) return mbps
  if (!link && sample.responseStart - sample.startTime > 500) return Math.min(1.8, mbps)
  return Math.min(hint, mbps)
}

// A completed 206 is not a cacheable full response. Remember reassembled
// models separately, keeping just one content-addressed file per quality.
const modelCache = async () => {
  try { return await caches.open('loseheart-models-v1') } catch { return null }
}

async function remember(cache, url, bytes) {
  const family = new URL(url.slice(0, url.lastIndexOf('-') + 1), location.href).href
  await cache.put(url, new Response(bytes))
  for (const old of await cache.keys()) {
    if (old.url.startsWith(family) && old.url !== new URL(url, location.href).href) await cache.delete(old)
  }
}

// Filenames include the content hash. Keep only a cancelled download's
// received prefix, and verify the HTTP range before appending any bytes.
const partials = new Map()
export async function modelBytes(file, signal, priority = 'auto') {
  if (!file || !window.DecompressionStream) return null
  const saved = partials.get(file)
  partials.delete(file)
  const offset = saved?.size || 0
  const url = import.meta.env.BASE_URL + file
  const headers = offset ? { Range: 'bytes=' + offset + '-' } : {}
  try {
    const cache = await modelCache()
    const cached = await cache?.match(url).catch(() => null)
    const response = cached || await fetch(url, { headers, signal, priority, cache: 'force-cache' })
    if (!response.ok || !response.body) return null
    const parts = []
    if (response.status === 206) {
      if (!saved || !response.headers.get('Content-Range')?.startsWith('bytes ' + offset + '-')) return null
      parts.push(saved)
    }
    const reader = response.body.getReader()
    try {
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        parts.push(value)
      }
    } catch (error) {
      if (signal.aborted && parts.length) partials.set(file, new Blob(parts))
      throw error
    }
    const compressed = new Blob(parts)
    const raw = compressed.stream().pipeThrough(new DecompressionStream('gzip'))
    const bytes = await new Response(raw).arrayBuffer()
    if (cache && response.status === 206) remember(cache, url, compressed).catch(() => {})
    return bytes
  } catch (error) {
    if (signal.aborted) {
      if (saved && !partials.has(file)) partials.set(file, saved)
      throw error
    }
    // A browser or host without gzip/range support still has the original GLB.
    return null
  }
}
