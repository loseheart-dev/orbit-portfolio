// The Pages build embeds these in the HTML, independent of the media requests.
const posters = JSON.parse(document.getElementById('posters')?.textContent || '{}')

export function poster(id) {
  return posters[id]
}

export function preview(element, id) {
  if (!posters[id]) return
  if (element instanceof HTMLImageElement) {
    element.addEventListener('error', () => { element.src = posters[id] }, { once: true })
  }
  element.style.background = 'url("' + posters[id] + '") center/cover no-repeat'
}
