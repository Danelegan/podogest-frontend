// Shrinks a photo in the browser before it is uploaded: longest side at most
// MAX_SIDE px, re-encoded as JPEG. Phone cameras give 4000+ px images of several
// MB; the record's photos only need to be readable.
//
// The EXIF orientation is applied while decoding (imageOrientation
// 'from-image'), so the result is upright and carries no orientation tag.
// Every file is tried first, HEIC included (some browsers can decode it). If
// that fails (unknown format, no canvas, no memory), the original is returned
// untouched only when it really is a JPEG, PNG or WebP; otherwise the result is
// null and nothing must be uploaded.

export const MAX_SIDE = 1600
export const JPEG_QUALITY = 0.82

const canvasToBlob = (canvas, type, quality) =>
  new Promise((resolve) => {
    if (typeof canvas.convertToBlob === 'function') {
      canvas.convertToBlob({ type, quality }).then(resolve, () => resolve(null))
    } else {
      canvas.toBlob(resolve, type, quality)
    }
  })

// Looks at the first bytes, not at file.type: the browser takes the type from
// the file name, so a renamed document would pass as an image.
async function isUploadableOriginal(file) {
  try {
    const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
    const startsWith = (signature, offset = 0) => signature.every((byte, i) => bytes[offset + i] === byte)
    return (
      startsWith([0xff, 0xd8, 0xff]) || // JPEG
      startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) || // PNG
      (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) // RIFF....WEBP
    )
  } catch {
    return false
  }
}

const jpegName = (name) => `${(name || 'foto').replace(/\.[^./\\]+$/, '') || 'foto'}.jpg`

// -> the file to upload, or null if it could not be processed and is not a
// JPEG, PNG or WebP.
export async function compressImage(file, options) {
  const compressed = await tryCompress(file, options)
  if (compressed) return compressed
  return (await isUploadableOriginal(file)) ? file : null
}

// -> the compressed file (or the original JPEG if it was already small), or null.
async function tryCompress(file, { maxSide = MAX_SIDE, quality = JPEG_QUALITY } = {}) {
  if (!(file instanceof Blob) || typeof createImageBitmap !== 'function') return null

  let bitmap = null
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const { width, height } = bitmap
    if (!width || !height) return null

    const scale = Math.min(1, maxSide / Math.max(width, height))
    const targetWidth = Math.max(1, Math.round(width * scale))
    const targetHeight = Math.max(1, Math.round(height * scale))

    const canvas =
      typeof OffscreenCanvas === 'function'
        ? new OffscreenCanvas(targetWidth, targetHeight)
        : Object.assign(document.createElement('canvas'), { width: targetWidth, height: targetHeight })
    const context = canvas.getContext('2d')
    if (!context) return null
    // JPEG has no transparency: a PNG's transparent areas would turn black.
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, targetWidth, targetHeight)
    context.drawImage(bitmap, 0, 0, targetWidth, targetHeight)

    const blob = await canvasToBlob(canvas, 'image/jpeg', quality)
    if (!blob || blob.size === 0) return null
    // Already small and not resized: the original is not worse.
    if (scale === 1 && file.type === 'image/jpeg' && blob.size >= file.size) return file

    return new File([blob], jpegName(file.name), { type: 'image/jpeg', lastModified: Date.now() })
  } catch {
    return null
  } finally {
    bitmap?.close?.()
  }
}
