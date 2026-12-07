import clsx from 'clsx'
import { useEffect, useState, type ComponentType } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRightLeft,
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  ChevronsUpDown,
  ClipboardCheck,
  FileText,
  FolderKanban,
  Globe,
  Images,
  LayoutDashboard,
  Menu,
  PenSquare,
  Plus,
  Settings as SettingsIcon,
  Share2,
  X,
} from 'lucide-react'
import { useAccounts, useNotifications, usePosts, useSession, useSettings, useSwitchUser, useUsers } from '@/api/hooks'
import { Button, IconButton } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/Misc'
import { MenuDivider, Popover } from '@/components/ui/Popover'
import { useToast } from '@/components/ui/Toast'
import { isReviewer } from '@/domain/permissions'
import { Logo } from '@/components/Logo'
import { NotificationsPanel } from '@/features/notifications/NotificationsPanel'

interface NavItem {
  to: string
  label: string
  icon: ComponentType<{ className?: string }>
  badge?: number
  tone?: 'brand' | 'warning'
}

export function AppLayout() {
  const [mobileNav, setMobileNav] = useState(false)
  const location = useLocation()
  useEffect(() => setMobileNav(false), [location.pathname])

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line bg-surface lg:block">
        <Sidebar />
      </aside>

      {/* Mobile top bar + off-canvas navigation */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-surface px-3 lg:hidden">
        <IconButton label="Open navigation" onClick={() => setMobileNav(true)}>
          <Menu className="size-5" />
        </IconButton>
        <Brand />
        <div className="ml-auto flex items-center gap-1">
          <NotificationsButton />
          <Link to="/posts/new" aria-label="New post" className="flex size-9 items-center justify-center rounded-lg bg-brand-600 text-white">
            <Plus className="size-5" />
          </Link>
        </div>
      </header>
      {mobileNav && (
        <div className="fixed inset-0 z-50 flex bg-ink/40 animate-fade lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setMobileNav(false)}>
          <aside className="relative h-full w-72 bg-surface shadow-pop">
            <IconButton label="Close navigation" onClick={() => setMobileNav(false)} className="absolute top-3 right-3">
              <X className="size-5" />
            </IconButton>
            <Sidebar />
          </aside>
        </div>
      )}

      <main className="mx-auto w-full max-w-[1240px] px-4 pt-6 pb-16 sm:px-6 lg:px-8 lg:pt-8">
        <Outlet />
      </main>
    </div>
  )
}

function Brand() {
  return (
    <Link to="/overview" className="flex items-center gap-2" aria-label="Skipli Social home">
      <Logo className="size-7" />
      <span className="text-[15px] font-semibold tracking-tight">Skipli Social</span>
    </Link>
  )
}

function Sidebar() {
  const navigate = useNavigate()
  const { data: accounts = [] } = useAccounts()
  const { data: review = [] } = usePosts({ statuses: ['awaiting_approval'] })
  const { data: session } = useSession()
  const { data: settings } = useSettings()
  const expired = accounts.filter((a) => a.status === 'expired').length
  const reviewer = session && settings ? isReviewer(session.user, settings) : false
  const myReview = reviewer ? review.length : review.filter((p) => p.createdBy === session?.user.id).length

  const groups: { label?: string; items: NavItem[] }[] = [
    {
      items: [
        { to: '/overview', label: 'Overview', icon: LayoutDashboard },
        { to: '/calendar', label: 'Calendar', icon: CalendarDays },
        { to: '/posts', label: 'Posts', icon: FileText },
        { to: '/approvals', label: 'Approvals', icon: ClipboardCheck, badge: myReview, tone: 'brand' },
        { to: '/campaigns', label: 'Campaigns', icon: FolderKanban },
      ],
    },
    {
      label: 'Content',
      items: [
        { to: '/library', label: 'Library', icon: Images },
        { to: '/insights', label: 'Insights', icon: BarChart3 },
      ],
    },
    {
      label: 'Workspace',
      items: [
        { to: '/channels', label: 'Channels', icon: Share2, badge: expired, tone: 'warning' },
        { to: '/settings', label: 'Settings', icon: SettingsIcon },
      ],
    },
  ]

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center px-4">
        <AppSwitcher />
      </div>
      <div className="px-3 pb-3">
        <Button variant="primary" icon={<PenSquare className="size-4" />} className="w-full" onClick={() => navigate('/posts/new')}>
          New post
        </Button>
      </div>
      <nav className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-3 py-2" aria-label="Main">
        {groups.map((g, i) => (
          <div key={i}>
            {g.label && <div className="mb-1 px-2.5 text-[11px] font-semibold tracking-wide text-ink-subtle uppercase">{g.label}</div>}
            <ul className="space-y-0.5">
              {g.items.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      clsx(
                        'flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition-colors',
                        isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-muted hover:bg-sunken hover:text-ink',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <item.icon className={clsx('size-[18px]', isActive ? 'text-brand-600' : 'text-ink-subtle')} />
                        <span className="flex-1">{item.label}</span>
                        {!!item.badge && (
                          <span
                            className={clsx(
                              'min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5 font-semibold',
                              item.tone === 'warning' ? 'bg-warning-50 text-warning-700' : 'bg-brand-600 text-white',
                            )}
                          >
                            {item.badge}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="flex items-center gap-1 border-t border-line p-3">
        <UserMenu />
        <span className="hidden lg:block">
          <NotificationsButton inSidebar />
        </span>
      </div>
    </div>
  )
}

/** Room for the shared Skipli dashboard: switch between Social, Content and Website. */
function AppSwitcher() {
  const apps = [
    { name: 'Skipli Social', icon: Share2, current: true },
    { name: 'Skipli Content', icon: PenSquare, current: false },
    { name: 'Skipli Website', icon: Globe, current: false },
  ]
  return (
    <Popover
      className="w-60"
      trigger={({ toggle }) => (
        <button onClick={toggle} className="-ml-1 flex items-center gap-2.5 rounded-lg py-1 pr-2 pl-1 hover:bg-sunken" aria-label="Switch app">
          <Logo className="size-7" />
          <span className="text-left">
            <span className="block text-[15px] leading-tight font-semibold tracking-tight">Skipli Social</span>
          </span>
          <ChevronsUpDown className="size-4 text-ink-subtle" />
        </button>
      )}
    >
      <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-wide text-ink-subtle uppercase">Skipli apps</div>
      {apps.map((a) => (
        <div key={a.name} className={clsx('flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm', a.current ? 'bg-sunken font-medium' : 'text-ink-subtle')}>
          <a.icon className="size-4" />
          <span className="flex-1">{a.name}</span>
          {a.current ? <Check className="size-4 text-brand-600" /> : <span className="text-[11px]">Soon</span>}
        </div>
      ))}
    </Popover>
  )
}

function NotificationsButton({ inSidebar }: { inSidebar?: boolean }) {
  const { data: notifications = [] } = useNotifications()
  const unread = notifications.filter((n) => !n.read).length
  return (
    <Popover
      align={inSidebar ? 'start' : 'end'}
      side={inSidebar ? 'top' : 'bottom'}
      className="w-[380px] max-w-[calc(100vw-2rem)] p-0"
      trigger={({ toggle }) => (
        <IconButton label="Notifications" onClick={toggle} className="relative">
          <Bell className="size-[18px]" />
          {unread > 0 && (
            <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] leading-4 font-semibold text-white">
              {unread}
            </span>
          )}
        </IconButton>
      )}
    >
      {(close) => <NotificationsPanel onNavigate={close} />}
    </Popover>
  )
}

const ROLE_LABEL = { owner: 'Owner', manager: 'Manager', staff: 'Staff' }

/** Who is signed in. In the demo it also switches between owner and staff to try the approval flow. */
function UserMenu() {
  const { data: session } = useSession()
  const { data: users = [] } = useUsers()
  const { data: settings } = useSettings()
  const switchUser = useSwitchUser()
  const toast = useToast()
  if (!session) return <div className="flex-1" />
  const me = session.user
  return (
    <div className="min-w-0 flex-1">
      <Popover
        side="top"
        className="w-72"
        trigger={({ toggle }) => (
          <button onClick={toggle} className="flex w-full min-w-0 items-center gap-2.5 rounded-lg p-1.5 text-left hover:bg-sunken" aria-label="Account menu">
            <Avatar name={me.name} hue={me.avatarHue} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium">{me.name}</span>
              <span className="block truncate text-xs text-ink-subtle">{session.restaurant.name}</span>
            </span>
          </button>
        )}
      >
        {(close) => (
          <div>
            <div className="px-2.5 pt-2 pb-2.5">
              <div className="font-semibold">{me.name}</div>
              <div className="text-xs text-ink-muted">
                {ROLE_LABEL[me.role]} · {session.restaurant.name}
              </div>
            </div>
            <MenuDivider />
            <div className="flex items-center gap-1.5 px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-ink-subtle uppercase">
              <ArrowRightLeft className="size-3" /> Demo: view as
            </div>
            {users.map((u) => (
              <button
                key={u.id}
                onClick={() =>
                  switchUser.mutate(u.id, {
                    onSuccess: () => {
                      close()
                      toast.info(`Now viewing as ${u.name} (${ROLE_LABEL[u.role]})`)
                    },
                  })
                }
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left hover:bg-sunken"
              >
                <Avatar name={u.name} hue={u.avatarHue} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm">{u.name}</span>
                  <span className="block text-xs text-ink-subtle">
                    {ROLE_LABEL[u.role]}
                    {settings && isReviewer(u, settings) ? ' · Reviewer' : ''}
                  </span>
                </span>
                {u.id === me.id && <Check className="size-4 text-brand-600" />}
              </button>
            ))}
          </div>
        )}
      </Popover>
    </div>
  )
}
