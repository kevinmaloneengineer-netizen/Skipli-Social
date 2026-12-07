import clsx from 'clsx'
import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ImagePlus, Images, PlayCircle, X } from 'lucide-react'
import { useMediaActions } from '@/api/hooks'
import type { PostMedia } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { ACCEPT, MediaPicker } from '@/components/MediaPicker'
import { errorMessage, useToast } from '@/components/ui/Toast'

export function MediaSection({ media, onChange, max }: { media: PostMedia[]; onChange: (m: PostMedia[]) => void; max: number }) {
  const [picker, setPicker] = useState(false)
  const [dragging, setDragging] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const { upload } = useMediaActions()
  const toast = useToast()

  const addFiles = async (files: File[]) => {
    const added: PostMedia[] = []
    for (const file of files) {
      try {
        // Uploads also land in the Library so the photo can be reused later.
        const a = await upload.mutateAsync({ file, folderId: null })
        added.push({ assetId: a.id, url: a.url, type: a.type, name: a.name })
      } catch (e) {
        toast.error(`${file.name}: ${errorMessage(e)}`)
      }
    }
    if (added.length) onChange([...media, ...added])
  }

  const move = (i: number, dir: -1 | 1) => {
    const next = [...media]
    ;[next[i], next[i + dir]] = [next[i + dir], next[i]]
    onChange(next)
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        addFiles([...e.dataTransfer.files])
      }}
      className={clsx('rounded-xl border border-dashed p-3 transition-colors', dragging ? 'border-brand-500 bg-brand-50' : 'border-line-strong')}
    >
      {media.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2.5">
          {media.map((m, i) => (
            <div key={`${m.url.slice(-24)}-${i}`} className="group relative size-24 overflow-hidden rounded-lg bg-sunken">
              {m.type === 'video' ? <video src={m.url} className="size-full object-cover" muted /> : <img src={m.url} alt={m.name} className="size-full object-cover" />}
              {m.type === 'video' && <PlayCircle className="absolute bottom-1.5 left-1.5 size-4 text-white drop-shadow" />}
              <span className="absolute top-1 left-1 rounded bg-ink/70 px-1.5 text-[10px] font-semibold text-white">{i + 1}</span>
              <button
                aria-label={`Remove ${m.name}`}
                onClick={() => onChange(media.filter((_, n) => n !== i))}
                className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full bg-ink/70 text-white opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
              >
                <X className="size-3.5" />
              </button>
              {media.length > 1 && (
                <div className="absolute inset-x-1 bottom-1 flex justify-between opacity-0 transition-opacity group-hover:opacity-100">
                  <button aria-label="Move left" disabled={i === 0} onClick={() => move(i, -1)} className="flex size-6 items-center justify-center rounded-full bg-white/90 text-ink disabled:invisible">
                    <ChevronLeft className="size-3.5" />
                  </button>
                  <button aria-label="Move right" disabled={i === media.length - 1} onClick={() => move(i, 1)} className="flex size-6 items-center justify-center rounded-full bg-white/90 text-ink disabled:invisible">
                    <ChevronRight className="size-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" icon={<ImagePlus className="size-4" />} onClick={() => fileRef.current?.click()} loading={upload.isPending}>
          Upload
        </Button>
        <Button size="sm" icon={<Images className="size-4" />} onClick={() => setPicker(true)}>
          From Library
        </Button>
        <span className="text-xs text-ink-subtle">{media.length ? `${media.length} of ${max} max` : 'or drop photos and videos here'}</span>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          addFiles([...(e.target.files ?? [])])
          e.target.value = ''
        }}
      />
      <MediaPicker
        open={picker}
        onClose={() => setPicker(false)}
        max={Math.max(1, max - media.length)}
        onPick={(assets) => onChange([...media, ...assets.map((a) => ({ assetId: a.id, url: a.url, type: a.type, name: a.name }))])}
      />
    </div>
  )
}
