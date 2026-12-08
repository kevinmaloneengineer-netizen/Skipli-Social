import clsx from 'clsx'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Check, CheckCircle2, ExternalLink, Info, LockKeyhole, ShieldCheck } from 'lucide-react'
import { useAccountActions } from '@/api/hooks'
import type { AuthorizeResult, Platform } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Misc'
import { errorMessage, useToast } from '@/components/ui/Toast'
import { PlatformIcon } from '@/components/PlatformIcon'
import { PageHeader } from '@/components/PageHeader'
import { PLATFORMS, PLATFORM_RULES } from '@/domain/platforms'
import { compact } from '@/lib/format'

const INFO: Record<Platform, { what: string; needs: string; permissions: string[]; pick: string }> = {
  facebook: {
    what: 'Posts, photos, videos, Reels and Stories on your Page',
    needs: 'A Facebook Page you manage',
    permissions: ['See the Pages you manage', 'Publish posts to those Pages', 'Read post insights and comments'],
    pick: 'Choose the Pages to add',
  },
  instagram: {
    what: 'Feed posts, carousels, Reels and Stories',
    needs: 'An Instagram Business or Creator account linked to a Facebook Page',
    permissions: ['See your Instagram business accounts', 'Publish content', 'Read insights and comments'],
    pick: 'Choose the Instagram accounts to add',
  },
  threads: {
    what: 'Text posts with photos or videos',
    needs: 'A Threads profile',
    permissions: ['See your Threads profile', 'Publish threads', 'Read replies'],
    pick: 'Choose the Threads profile to add',
  },
  tiktok: {
    what: 'Videos and photo posts',
    needs: 'A TikTok account (Business recommended)',
    permissions: ['See your basic profile', 'Upload and publish videos and photos'],
    pick: 'Choose the TikTok account to add',
  },
  google: {
    what: 'Updates, Offers and Events on Google Search and Maps',
    needs: 'A verified Google Business Profile location',
    permissions: ['See the business locations you manage', 'Create local posts', 'Read profile performance'],
    pick: 'Choose the locations to add',
  },
}

const STEPS = ['Choose platform', 'Sign in', 'Pick accounts']

export function ConnectChannelPage() {
  const [params, setParams] = useSearchParams()
  const platform = PLATFORMS.find((p) => p === params.get('platform')) ?? null
  const [auth, setAuth] = useState<AuthorizeResult | null>(null)
  const candidates = auth?.candidates ?? null
  const [picked, setPicked] = useState<string[]>([])
  const { authorize, connect } = useAccountActions()
  const navigate = useNavigate()
  const toast = useToast()
  const step = !platform ? 0 : !candidates ? 1 : 2

  const choose = (p: Platform | null) => {
    setAuth(null)
    setPicked([])
    setParams(p ? { platform: p } : {})
  }

  const signIn = () =>
    authorize.mutate(platform!, {
      onSuccess: (res) => {
        setAuth(res)
        setPicked(res.candidates.filter((c) => !c.connected).slice(0, 1).map((c) => c.id))
      },
      onError: (e) => toast.error(errorMessage(e)),
    })

  const finish = () =>
    connect.mutate(
      { platform: platform!, ids: picked },
      {
        onSuccess: (added) => {
          toast.success(`${added.length} ${PLATFORM_RULES[platform!].label} channel${added.length > 1 ? 's' : ''} connected`)
          navigate('/channels')
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    )

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Channels', to: '/channels' }, { label: 'Connect a channel' }]}
        title="Connect a channel"
        description="You sign in with the platform itself. Skipli never sees or stores your password."
      />

      <ol className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-2 text-[13px]">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            <span
              className={clsx(
                'flex size-6 items-center justify-center rounded-full text-xs font-semibold',
                i < step ? 'bg-success-600 text-white' : i === step ? 'bg-brand-600 text-white' : 'bg-sunken text-ink-subtle',
              )}
            >
              {i < step ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
            </span>
            <span className={clsx(i === step ? 'font-semibold text-ink' : 'text-ink-muted')}>{s}</span>
            {i < STEPS.length - 1 && <span className="mx-1 h-px w-8 bg-line-strong" />}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {PLATFORMS.map((p) => (
            <button key={p} onClick={() => choose(p)} className="group text-left">
              <Card className="h-full p-5 transition-all group-hover:border-brand-500 group-hover:shadow-pop">
                <span className="flex size-11 items-center justify-center rounded-xl bg-sunken">
                  <PlatformIcon platform={p} className="size-6" />
                </span>
                <div className="mt-4 font-semibold">{PLATFORM_RULES[p].label}</div>
                <p className="mt-1 text-[13px] text-ink-muted">{INFO[p].what}</p>
                <p className="mt-3 text-xs text-ink-subtle">Requires: {INFO[p].needs}</p>
              </Card>
            </button>
          ))}
        </div>
      )}

      {step === 1 && platform && (
        <Card className="mx-auto max-w-xl p-8">
          <div className="flex items-center gap-3">
            <span className="flex size-12 items-center justify-center rounded-xl bg-sunken">
              <PlatformIcon platform={platform} className="size-6" />
            </span>
            <div>
              <h2 className="text-lg font-semibold">Sign in with {PLATFORM_RULES[platform].label}</h2>
              <p className="text-[13px] text-ink-muted">Requires: {INFO[platform].needs}</p>
            </div>
          </div>
          <div className="mt-6 rounded-xl bg-canvas p-4">
            <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold">
              <ShieldCheck className="size-4 text-success-600" /> Skipli will ask permission to
            </div>
            <ul className="space-y-1.5 text-sm text-ink-muted">
              {INFO[platform].permissions.map((p) => (
                <li key={p} className="flex items-start gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-success-600" /> {p}
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-4 flex items-start gap-2 text-xs text-ink-subtle">
            <LockKeyhole className="mt-px size-3.5 shrink-0" />A {PLATFORM_RULES[platform].label} window opens for you to sign in. You can remove Skipli’s access any time from Channels or from {PLATFORM_RULES[platform].label}.
          </p>
          <div className="mt-6 flex items-center justify-between gap-3">
            <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={() => choose(null)}>
              Back
            </Button>
            <Button variant="primary" size="lg" icon={<ExternalLink className="size-4" />} loading={authorize.isPending} onClick={signIn}>
              Continue with {PLATFORM_RULES[platform].label}
            </Button>
          </div>
        </Card>
      )}

      {step === 2 && platform && candidates && (
        <Card className="mx-auto max-w-xl p-8">
          <div className="flex items-center gap-2 text-[13px] font-medium text-success-700">
            <CheckCircle2 className="size-4" /> Signed in with {PLATFORM_RULES[platform].label}
            {auth?.signedInAs && <span className="font-normal text-ink-muted">as {auth.signedInAs}</span>}
          </div>
          {auth?.notice && (
            <p className="mt-3 flex items-start gap-2 rounded-lg bg-info-50 px-3 py-2.5 text-[13px] text-info-700">
              <Info className="mt-px size-4 shrink-0" /> {auth.notice}
            </p>
          )}
          <h2 className="mt-2 text-lg font-semibold">{INFO[platform].pick}</h2>
          <p className="text-[13px] text-ink-muted">We found {candidates.length} you manage.</p>
          <ul className="mt-5 space-y-2">
            {candidates.map((c) => {
              const on = picked.includes(c.id)
              return (
                <li key={c.id}>
                  <button
                    disabled={c.connected}
                    onClick={() => setPicked(on ? picked.filter((x) => x !== c.id) : [...picked, c.id])}
                    className={clsx(
                      'flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors disabled:cursor-default disabled:opacity-60',
                      on ? 'border-brand-600 bg-brand-50/60' : 'border-line hover:border-line-strong',
                    )}
                  >
                    {c.avatarUrl && <img src={c.avatarUrl} alt="" className="size-9 rounded-full" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{c.name}</span>
                      <span className="block text-xs text-ink-subtle">
                        {c.connected ? 'Already connected' : c.followers ? `${compact(c.followers)} followers` : PLATFORM_RULES[platform].label}
                      </span>
                    </span>
                    <span className={clsx('flex size-5 items-center justify-center rounded border', on || c.connected ? 'border-brand-600 bg-brand-600 text-white' : 'border-line-strong')}>
                      {(on || c.connected) && <Check className="size-3" strokeWidth={3} />}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="mt-6 flex items-center justify-between gap-3">
            <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={() => choose(null)}>
              Choose another platform
            </Button>
            <Button variant="primary" size="lg" disabled={!picked.length} loading={connect.isPending} onClick={finish}>
              Connect {picked.length || ''} {picked.length === 1 ? 'channel' : 'channels'}
            </Button>
          </div>
        </Card>
      )}
    </>
  )
}
