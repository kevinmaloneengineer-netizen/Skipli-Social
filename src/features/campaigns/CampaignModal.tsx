import clsx from 'clsx'
import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { now } from '@/lib/zone'
import { useCampaignActions } from '@/api/hooks'
import type { Campaign, CampaignInput } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Overlay'
import { errorMessage, useToast } from '@/components/ui/Toast'
import { CAMPAIGN_COLORS } from '@/components/PostCard'

export type CampaignPhase = 'current' | 'upcoming' | 'past'

export function campaignPhase(c: Campaign): CampaignPhase {
  const today = format(now(), 'yyyy-MM-dd')
  if (c.endDate < today) return 'past'
  if (c.startDate > today) return 'upcoming'
  return 'current'
}

export const campaignRange = (c: Campaign) => `${format(parseISO(c.startDate), 'MMM d')} – ${format(parseISO(c.endDate), 'MMM d, yyyy')}`

/** Small create/edit form: a centered dialog is right for 4 short fields. */
export function CampaignModal({ campaign, onClose, onSaved }: { campaign: Campaign | 'new' | null; onClose: () => void; onSaved?: (c: Campaign) => void }) {
  const isNew = campaign === 'new'
  const today = format(now(), 'yyyy-MM-dd')
  const initial: CampaignInput =
    campaign && campaign !== 'new'
      ? { name: campaign.name, description: campaign.description, colorIndex: campaign.colorIndex, startDate: campaign.startDate, endDate: campaign.endDate }
      : { name: '', description: '', colorIndex: 0, startDate: today, endDate: today }
  return campaign ? <CampaignForm key={isNew ? 'new' : campaign.id} id={isNew ? undefined : campaign.id} initial={initial} onClose={onClose} onSaved={onSaved} /> : null
}

function CampaignForm({ id, initial, onClose, onSaved }: { id?: string; initial: CampaignInput; onClose: () => void; onSaved?: (c: Campaign) => void }) {
  const [v, setV] = useState(initial)
  const { save } = useCampaignActions()
  const toast = useToast()
  const invalidDates = v.endDate < v.startDate
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    save.mutate(
      { id, input: v },
      {
        onSuccess: (c) => {
          toast.success(id ? 'Campaign updated' : 'Campaign created')
          onSaved?.(c)
          onClose()
        },
        onError: (err) => toast.error(errorMessage(err)),
      },
    )
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={id ? 'Edit campaign' : 'New campaign'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="campaign-form" loading={save.isPending} disabled={!v.name.trim() || invalidDates}>
            {id ? 'Save' : 'Create campaign'}
          </Button>
        </>
      }
    >
      <form id="campaign-form" onSubmit={submit} className="space-y-4">
        <Field label="Name" htmlFor="c-name">
          <Input id="c-name" autoFocus value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="e.g. Summer patio season" />
        </Field>
        <Field label="Description" optional>
          <Textarea rows={2} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} placeholder="What’s it about?" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Starts">
            <Input type="date" value={v.startDate} onChange={(e) => setV({ ...v, startDate: e.target.value })} />
          </Field>
          <Field label="Ends" error={invalidDates ? 'Must be after the start' : null}>
            <Input type="date" value={v.endDate} min={v.startDate} onChange={(e) => setV({ ...v, endDate: e.target.value })} />
          </Field>
        </div>
        <Field label="Color">
          <div className="flex gap-2">
            {CAMPAIGN_COLORS.map((cls, i) => (
              <button
                key={cls}
                type="button"
                aria-label={`Color ${i + 1}`}
                onClick={() => setV({ ...v, colorIndex: i })}
                className={clsx('size-7 rounded-full ring-offset-2', cls, v.colorIndex === i && 'ring-2 ring-ink')}
              />
            ))}
          </div>
        </Field>
      </form>
    </Modal>
  )
}
