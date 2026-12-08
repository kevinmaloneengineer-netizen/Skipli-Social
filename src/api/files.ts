import { ApiError } from './client'
import type { MediaAsset } from './types'

/**
 * Reads a photo (downscaled to 1440px) or video into a data URL, in the browser.
 * The demo keeps it in localStorage; the server stores it in Cloud Storage.
 */
export async function readAsset(file: File, maxVideoBytes = 4 * 1024 * 1024): Promise<Pick<MediaAsset, 'name' | 'url' | 'type' | 'width' | 'height' | 'sizeBytes'>> {
  if (file.type.startsWith('image/')) {
    const url = await downscaleImage(file, 1440)
    const img = await loadImage(url)
    return { name: file.name, url, type: 'image', width: img.naturalWidth, height: img.naturalHeight, sizeBytes: Math.round(url.length * 0.75) }
  }
  if (file.type.startsWith('video/')) {
    if (file.size > maxVideoBytes) throw new ApiError(`Videos must be under ${Math.round(maxVideoBytes / 1024 / 1024)} MB.`, 'too_large')
    const url = await new Promise<string>((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(r.result as string)
      r.onerror = () => reject(new ApiError('Could not read this file.'))
      r.readAsDataURL(file)
    })
    return { name: file.name, url, type: 'video', width: 1080, height: 1920, sizeBytes: file.size }
  }
  throw new ApiError('Upload a photo (JPG, PNG, WebP) or a video (MP4, MOV).', 'unsupported')
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new ApiError('This image could not be opened.'))
    img.src = src
  })
}

async function downscaleImage(file: File, max: number): Promise<string> {
  const src = URL.createObjectURL(file)
  try {
    const img = await loadImage(src)
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.82)
  } finally {
    URL.revokeObjectURL(src)
  }
}
