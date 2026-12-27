// Uploading a large CPU-decoded bitmap can block the WebGL thread for a
// whole camera move. A canvas-backed bitmap lets the browser keep the copy
// on the GPU. ImageBitmap ignores WebGL's flipY setting, so apply it here.
export async function prepareTexture(image, flipY = false) {
  if (image.width < 1536 || !window.OffscreenCanvas || !window.createImageBitmap) return image
  try {
    const canvas = new OffscreenCanvas(image.width, image.height)
    const context = canvas.getContext('2d')
    if (!context) return image
    if (flipY) context.setTransform(1, 0, 0, -1, 0, image.height)
    context.drawImage(image, 0, 0)
    return await createImageBitmap(canvas)
  } catch {
    return image
  }
}
