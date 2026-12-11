import clsx from 'clsx'
import { Logo as Mark } from '@/virral/Logo'

/** The shared mark comes from virral-shared (src/virral/); this only adds the app's default size. */
export function Logo({ className }: { className?: string }) {
  return <Mark className={clsx('shrink-0', className ?? 'size-7')} />
}
