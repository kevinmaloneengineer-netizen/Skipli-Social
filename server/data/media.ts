/**
 * Uploaded photos and videos. With Firebase (FIREBASE_STORAGE_BUCKET set) files go to
 * Cloud Storage and only their URL is kept in Firestore. Without it (local runs) the
 * file stays inline, which only works for small files.
 */
import { randomUUID } from 'node:crypto'
import { ApiError } from '../../src/api/client'

const INLINE_LIMIT = 900 * 1024
export const UPLOAD_LIMIT = 25 * 1024 * 1024

export async function storeMediaFile(restaurantId: string, dataUrl: string, name: string): Promise<string> {
  const m = dataUrl.match(/^data:([\w/+.-]+);base64,(.+)$/s)
  if (!m) throw new ApiError('This file could not be read.', 'invalid')
  const [, contentType, b64] = m
  // Only photos and videos: anything else (HTML, SVG with scripts, files) is refused.
  if (!/^(image\/(jpeg|png|webp|gif|heic|heif)|video\/(mp4|quicktime|webm))$/.test(contentType)) throw new ApiError('Only photos (JPG, PNG, WebP, GIF, HEIC) and videos (MP4, MOV, WebM) can be uploaded.', 'invalid')
  const bucketName = process.env.FIREBASE_STORAGE_BUCKET?.trim()
  if (!process.env.FIREBASE_SERVICE_ACCOUNT?.trim() || !bucketName) {
    if (dataUrl.length > INLINE_LIMIT) throw new ApiError('Without file storage set up, files must be under 900 KB.', 'too_large')
    return dataUrl
  }
  const [{ getStorage }, { firebaseApp }] = await Promise.all([import('firebase-admin/storage'), import('./firestoreStore')])
  const path = `restaurants/${restaurantId}/media/${randomUUID()}-${name.replace(/[^\w.-]+/g, '_').slice(-80)}`
  const token = randomUUID()
  await getStorage(firebaseApp())
    .bucket(bucketName)
    .file(path)
    .save(Buffer.from(b64, 'base64'), { contentType, resumable: false, metadata: { cacheControl: 'public, max-age=31536000', metadata: { firebaseStorageDownloadTokens: token } } })
  return `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodeURIComponent(path)}?alt=media&token=${token}`
}
