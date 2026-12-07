import { useSearchParams } from 'react-router-dom'
import { Tabs } from '@/components/ui/Misc'
import { PageHeader } from '@/components/PageHeader'
import { MediaTab } from './MediaTab'
import { TemplatesTab } from './TemplatesTab'

export function LibraryPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'templates' ? 'templates' : 'media'
  return (
    <>
      <PageHeader title="Library" description="Photos, videos and captions your team can reuse in any post." />
      <Tabs
        value={tab}
        onChange={(v) => setParams(v === 'media' ? {} : { tab: v })}
        tabs={[
          { value: 'media', label: 'Photos & videos' },
          { value: 'templates', label: 'Caption templates' },
        ]}
        className="mb-5"
      />
      {tab === 'media' ? <MediaTab /> : <TemplatesTab />}
    </>
  )
}
