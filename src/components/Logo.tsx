import clsx from 'clsx'

/** The Skipli mark. The file lives in public/, so BASE_URL keeps it working under a sub-path. */
export function Logo({ className }: { className?: string }) {
  return <img src={`${import.meta.env.BASE_URL}skipli-logo.png`} alt="Skipli" className={clsx('shrink-0 object-contain', className ?? 'size-7')} />
}
