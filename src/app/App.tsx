import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import { ToastProvider } from '@/components/ui/Toast'
import { ConfirmProvider } from '@/components/ui/Confirm'
import { AppLayout } from './AppLayout'
import { OverviewPage } from '@/features/overview/OverviewPage'
import { CalendarPage } from '@/features/calendar/CalendarPage'
import { PlanWeekPage } from '@/features/calendar/PlanWeekPage'
import { InboxPage } from '@/features/inbox/InboxPage'
import { PostsPage } from '@/features/posts/PostsPage'
import { PostDetailPage } from '@/features/posts/PostDetailPage'
import { ComposerPage } from '@/features/composer/ComposerPage'
import { ApprovalsPage } from '@/features/approvals/ApprovalsPage'
import { CampaignsPage } from '@/features/campaigns/CampaignsPage'
import { CampaignDetailPage } from '@/features/campaigns/CampaignDetailPage'
import { LibraryPage } from '@/features/library/LibraryPage'
import { InsightsPage } from '@/features/insights/InsightsPage'
import { AccountInsightsPage } from '@/features/insights/AccountInsightsPage'
import { ChannelsPage } from '@/features/channels/ChannelsPage'
import { ConnectChannelPage } from '@/features/channels/ConnectChannelPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { AgentPage } from '@/features/assistant/AgentPage'
import { GiveAccessPage } from '@/features/team/GiveAccessPage'
import { MemberAccessPage } from '@/features/team/MemberAccessPage'
import { JoinPage } from '@/features/team/JoinPage'
import { SignedOutPage } from '@/features/team/SignedOutPage'
import { LoginPage } from '@/features/team/LoginPage'
import { NotFound } from './NotFound'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15_000 } },
})

// BASE_URL comes from VITE_BASE_PATH, so the app works under /social/ inside the shared dashboard.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'

const router = createBrowserRouter(
  [
    // Public: team members open their access link here (no app chrome).
    { path: 'join/:code', element: <JoinPage /> },
    { path: 'signed-out', element: <SignedOutPage /> },
    { path: 'login', element: <LoginPage /> },
    {
      element: <AppLayout />,
      children: [
        { index: true, element: <Navigate to="/overview" replace /> },
        { path: 'overview', element: <OverviewPage /> },
        { path: 'agent', element: <AgentPage /> },
        { path: 'calendar', element: <CalendarPage /> },
        { path: 'calendar/plan', element: <PlanWeekPage /> },
        { path: 'posts', element: <PostsPage /> },
        { path: 'posts/new', element: <ComposerPage /> },
        { path: 'posts/:postId', element: <PostDetailPage /> },
        { path: 'posts/:postId/edit', element: <ComposerPage /> },
        { path: 'approvals', element: <ApprovalsPage /> },
        { path: 'inbox', element: <InboxPage /> },
        { path: 'campaigns', element: <CampaignsPage /> },
        { path: 'campaigns/:campaignId', element: <CampaignDetailPage /> },
        { path: 'library', element: <LibraryPage /> },
        { path: 'insights', element: <InsightsPage /> },
        { path: 'insights/:accountId', element: <AccountInsightsPage /> },
        { path: 'channels', element: <ChannelsPage /> },
        { path: 'channels/connect', element: <ConnectChannelPage /> },
        { path: 'settings', element: <Navigate to="/settings/ai" replace /> },
        { path: 'settings/team/new', element: <GiveAccessPage /> },
        { path: 'settings/team/:userId', element: <MemberAccessPage /> },
        { path: 'settings/:section', element: <SettingsPage /> },
        { path: '*', element: <NotFound /> },
      ],
    },
  ],
  { basename },
)

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <ConfirmProvider>
          <RouterProvider router={router} />
        </ConfirmProvider>
      </ToastProvider>
    </QueryClientProvider>
  )
}
