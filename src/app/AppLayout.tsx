import clsx from 'clsx'
import { useEffect, useState, type ComponentType } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRightLeft,
  LogOut,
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
  Inbox,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PenSquare,
  Plus,
  Settings as SettingsIcon,
  Share2,
  Sparkles,
  X,
} from 'lucide-react'
import { useAccounts, useInbox, useNotifications, usePosts, useSession, useSettings, useSignOut, useSwitchUser, useUsers } from '@/api/hooks'
import { API_MODE } from '@/api'
import { Button, IconButton } from '@/components/ui/Button'
import { Avatar, PageLoader } from '@/components/ui/Misc'
import { MenuDivider, Popover } from '@/components/ui/Popover'
import { useToast } from '@/components/ui/Toast'
import { isReviewer } from '@/domain/permissions'
import { Logo } from '@/components/Logo'
import { NotificationsPanel } from '@/features/notifications/NotificationsPanel'
import { AssistantWidget } from '@/features/assistant/AssistantWidget'
import { ChatProvider } from '@/features/assistant/ChatProvider'
import { setZone } from '@/lib/zone'
import { BRAND } from '@/lib/brand'
import { VIRRAL_APPS } from '@/virral/module'

interface NavItem {
  to: string
  label: string
  icon: ComponentType<{ className?: string }>
  badge?: number
  tone?: 'brand' | 'warning'
}

const COLLAPSE_KEY = 'skipli-social:sidebar-collapsed'

export function AppLayout() {
  const [mobileNav, setMobileNav] = useState(false)
  // Desktop only: the sidebar can shrink to an icon rail; the choice is remembered.
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1')
  const toggleCollapsed = () =>
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1')
      return !c
    })
  const location = useLocation()
  const navigate = useNavigate()
  const { data: session } = useSession()
  // Dates everywhere are shown in the restaurant's time zone; pages wait for it.
  const timeZone = session?.restaurant.timezone
  setZone(timeZone)
  useEffect(() => setMobileNav(false), [location.pathname])
  // Real backend: no session (or access turned off) → the signed-out page.
  useEffect(() => {
    const onSignedOut = (e: Event) => navigate('/signed-out', { replace: true, state: { reason: (e as CustomEvent<string>).detail } })
    window.addEventListener('skipli:signed-out', onSignedOut)
    return () => window.removeEventListener('skipli:signed-out', onSignedOut)
  }, [navigate])

  return (
    <ChatProvider>
      <div className={clsx('min-h-dvh transition-[padding] duration-200', collapsed ? 'lg:pl-16' : 'lg:pl-64')}>
        {/* Desktop sidebar */}
        <aside className={clsx('fixed inset-y-0 left-0 z-30 hidden border-r border-line bg-surface transition-[width] duration-200 lg:block', collapsed ? 'w-16' : 'w-64')}>
          <Sidebar collapsed={collapsed} onToggle={toggleCollapsed} />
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
          {session ? <Outlet key={timeZone} /> : <PageLoader />}
        </main>
        <AssistantWidget />
      </div>
    </ChatProvider>
  )
}

function Brand() {
  return (
    <Link to="/overview" className="flex items-center gap-2" aria-label={`${BRAND.full} home`}>
      <Logo className="size-7" />
      <span className="text-[15px] font-semibold tracking-tight">{BRAND.full}</span>
    </Link>
  )
}

function Sidebar({ collapsed = false, onToggle }: { collapsed?: boolean; onToggle?: () => void }) {
  const navigate = useNavigate()
  const { data: accounts = [] } = useAccounts()
  const { data: review = [] } = usePosts({ statuses: ['awaiting_approval'] })
  const { data: session } = useSession()
  const { data: settings } = useSettings()
  const { data: inbox = [] } = useInbox()
  const unanswered = inbox.filter((c) => !c.reply).length
  const expired = accounts.filter((a) => a.status === 'expired').length
  const reviewer = session && settings ? isReviewer(session.user, settings) : false
  const myReview = reviewer ? review.length : review.filter((p) => p.createdBy === session?.user.id).length

  const groups: { label?: string; items: NavItem[] }[] = [
    {
      items: [
        { to: '/overview', label: 'Overview', icon: LayoutDashboard },
        { to: '/agent', label: 'Agent', icon: Sparkles },
        { to: '/calendar', label: 'Calendar', icon: CalendarDays },
        { to: '/posts', label: 'Posts', icon: FileText },
        { to: '/approvals', label: 'Approvals', icon: ClipboardCheck, badge: myReview, tone: 'brand' },
        { to: '/inbox', label: 'Inbox', icon: Inbox, badge: unanswered, tone: 'brand' },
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
      {collapsed ? (
        <div className="flex flex-col items-center gap-2 pt-3 pb-3">
          <Link to="/overview" aria-label={`${BRAND.full} home`} title={BRAND.full}>
            <Logo className="size-8" />
          </Link>
          <IconButton label="Expand sidebar" onClick={onToggle}>
            <PanelLeftOpen className="size-[18px]" />
          </IconButton>
          <button
            type="button"
            onClick={() => navigate('/posts/new')}
            aria-label="New post"
            title="New post"
            className="flex size-9 items-center justify-center rounded-lg bg-brand-600 text-white transition-colors hover:bg-brand-700"
          >
            <PenSquare className="size-4" />
          </button>
        </div>
      ) : (
        <>
          <div className="flex h-16 items-center gap-1 pr-2 pl-4">
            <AppSwitcher />
            {onToggle && (
              <IconButton label="Collapse sidebar" onClick={onToggle} className="ml-auto">
                <PanelLeftClose className="size-[18px]" />
              </IconButton>
            )}
          </div>
          <div className="px-3 pb-3">
            <Button variant="primary" icon={<PenSquare className="size-4" />} className="w-full" onClick={() => navigate('/posts/new')}>
              New post
            </Button>
          </div>
        </>
      )}
      <nav className={clsx('scrollbar-thin flex-1 overflow-y-auto py-2', collapsed ? 'space-y-3 px-2' : 'space-y-5 px-3')} aria-label="Main">
        {groups.map((g, i) => (
          <div key={i}>
            {g.label && !collapsed && <div className="mb-1 px-2.5 text-[11px] font-semibold tracking-wide text-ink-subtle uppercase">{g.label}</div>}
            {g.label && collapsed && <div className="mx-auto mb-3 h-px w-6 bg-line" />}
            <ul className="space-y-0.5">
              {g.items.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    title={collapsed ? item.label : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      clsx(
                        'relative flex h-9 items-center rounded-lg text-sm font-medium transition-colors',
                        collapsed ? 'justify-center' : 'gap-3 px-2.5',
                        isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-muted hover:bg-sunken hover:text-ink',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <item.icon className={clsx('size-[18px]', isActive ? 'text-brand-600' : 'text-ink-subtle')} />
                        {!collapsed && <span className="flex-1">{item.label}</span>}
                        {!!item.badge && collapsed && (
                          <span className={clsx('absolute top-1 right-1.5 size-2 rounded-full ring-2 ring-surface', item.tone === 'warning' ? 'bg-warning-500' : 'bg-brand-600')} />
                        )}
                        {!!item.badge && !collapsed && (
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
      <div className={clsx('flex items-center gap-1 border-t border-line', collapsed ? 'flex-col-reverse p-2' : 'p-3')}>
        <UserMenu compact={collapsed} />
        <span className="hidden lg:block">
          <NotificationsButton inSidebar />
        </span>
      </div>
    </div>
  )
}

/** Room for the shared dashboard: switch between Social, Content and Website. */
function AppSwitcher() {
  const icons = { social: Share2, content: PenSquare, website: Globe }
  const apps = VIRRAL_APPS.map((a) => ({ ...a, icon: icons[a.id], current: a.id === 'social' }))
  return (
    <Popover
      className="w-60"
      trigger={({ toggle }) => (
        <button onClick={toggle} className="-ml-1 flex items-center gap-2.5 rounded-lg py-1 pr-2 pl-1 hover:bg-sunken" aria-label="Switch app">
          <Logo className="size-7" />
          <span className="text-left">
            <span className="block text-[15px] leading-tight font-semibold tracking-tight">{BRAND.full}</span>
          </span>
          <ChevronsUpDown className="size-4 text-ink-subtle" />
        </button>
      )}
    >
      <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-wide text-ink-subtle uppercase">{BRAND.product} apps</div>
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
function UserMenu({ compact }: { compact?: boolean }) {
  const { data: session } = useSession()
  const { data: users = [] } = useUsers()
  const { data: settings } = useSettings()
  const switchUser = useSwitchUser()
  const signOut = useSignOut()
  const navigate = useNavigate()
  const toast = useToast()
  if (!session) return <div className="flex-1" />
  const me = session.user
  return (
    <div className={compact ? '' : 'min-w-0 flex-1'}>
      <Popover
        side="top"
        className="w-72"
        trigger={({ toggle }) => (
          <button
            onClick={toggle}
            className="flex w-full min-w-0 items-center gap-2.5 rounded-lg p-1.5 text-left hover:bg-sunken"
            aria-label="Account menu"
            title={compact ? me.name : undefined}
          >
            <Avatar name={me.name} hue={me.avatarHue} />
            {!compact && (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">{me.name}</span>
                <span className="block truncate text-xs text-ink-subtle">{session.restaurant.name}</span>
              </span>
            )}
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
            {API_MODE === 'mock' && (
              <>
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
              </>
            )}
            {signOut.available && (
              <>
                <MenuDivider />
                <button
                  onClick={() =>
                    signOut.mutate(undefined, {
                      onSuccess: () => {
                        close()
                        navigate('/signed-out', { replace: true, state: { reason: 'You signed out. Sign in again with your access link or your email.' } })
                      },
                    })
                  }
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-sunken"
                >
                  <LogOut className="size-4 text-ink-muted" /> Sign out
                </button>
              </>
            )}
          </div>
        )}
      </Popover>
    </div>
  )
}
