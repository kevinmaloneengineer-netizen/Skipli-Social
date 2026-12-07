import clsx from 'clsx'
import { useRef, useState } from 'react'
import { Check, ImagePlus, Images, PlayCircle } from 'lucide-react'
import { useFolders, useMedia, useMediaActions } from '@/api/hooks'
import type { MediaAsset } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { SearchInput, Select } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Overlay'
import { EmptyState, Skeleton } from '@/components/ui/Misc'
import { errorMessage, useToast } from '@/components/ui/Toast'

export const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm'

/** Pick photos/videos from the Library (or upload new ones) for a post. */
export function MediaPicker({ open, onClose, onPick, max }: { open: boolean; onClose: () => void; onPick: (assets: MediaAsset[]) => void; max: number }) {
  const [search, setSearch] = useState('')
  const [folderId, setFolderId] = useState('')
  const [picked, setPicked] = useState<MediaAsset[]>([])
  const { data: folders = [] } = useFolders()
  const { data: media, isLoading } = useMedia({ search: search || undefined, folderId: folderId || undefined })
  const { upload } = useMediaActions()
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)

  const toggle = (a: MediaAsset) =>
    setPicked((p) => (p.some((x) => x.id === a.id) ? p.filter((x) => x.id !== a.id) : p.length >= max ? p : [...p, a]))

  const close = () => {
    setPicked([])
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title="Add from Library"
      description={max < 10 ? `Pick up to ${max}.` : 'Pick photos or videos in the order you want them.'}
      footer={
        <>
          <span className="mr-auto text-[13px] text-ink-muted">{picked.length} selected</span>
          <Button onClick={close}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!picked.length}
            onClick={() => {
              onPick(picked)
              close()
            }}
          >
            Add {picked.length || ''} to post
          </Button>
        </>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchInput placeholder="Search by name or tag" value={search} onChange={(e) => setSearch(e.target.value)} className="min-w-48 flex-1" />
        <Select value={folderId} onChange={(e) => setFolderId(e.target.value)} className="w-48">
          <option value="">All folders</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </Select>
        <Button icon={<ImagePlus className="size-4" />} loading={upload.isPending} onClick={() => fileRef.current?.click()}>
          Upload
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept={ACCEPT}
          multiple
          hidden
          onChange={async (e) => {
            const files = [...(e.target.files ?? [])]
            e.target.value = ''
            for (const file of files) {
              try {
                const a = await upload.mutateAsync({ file, folderId: folderId || null })
                setPicked((p) => (p.length >= max ? p : [...p, a]))
              } catch (err) {
                toast.error(`${file.name}: ${errorMessage(err)}`)
              }
            }
          }}
        />
      </div>
      {isLoading ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="aspect-square" />
          ))}
        </div>
      ) : !media?.length ? (
        <EmptyState icon={<Images className="size-5" />} title="No media found" description="Upload photos of your dishes, team and dining room to reuse them anytime." />
      ) : (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {media.map((a) => {
            const n = picked.findIndex((x) => x.id === a.id)
            return (
              <button
                key={a.id}
                onClick={() => toggle(a)}
                className={clsx('group relative aspect-square overflow-hidden rounded-xl bg-sunken ring-offset-2', n >= 0 && 'ring-2 ring-brand-600')}
              >
                {a.type === 'video' ? <video src={a.url} className="size-full object-cover" muted /> : <img src={a.url} alt={a.name} className="size-full object-cover" />}
                {a.type === 'video' && <PlayCircle className="absolute bottom-2 left-2 size-5 text-white drop-shadow" />}
                <span
                  className={clsx(
                    'absolute top-2 right-2 flex size-6 items-center justify-center rounded-full border-2 text-xs font-semibold',
                    n >= 0 ? 'border-brand-600 bg-brand-600 text-white' : 'border-white/90 bg-black/20 text-transparent group-hover:bg-black/30',
                  )}
                >
                  {n >= 0 ? max > 1 ? n + 1 : <Check className="size-3.5" /> : ''}
                </span>
                <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/60 px-2 pt-4 pb-1.5 text-left text-[11px] text-white opacity-0 group-hover:opacity-100">
                  {a.name}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </Modal>
  )
}
