import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { EmptyState } from '@/components/ui/Misc'
import { Button } from '@/components/ui/Button'

export function NotFound() {
  return (
    <EmptyState
      icon={<Compass className="size-5" />}
      title="This page doesn’t exist"
      description="The link may be old or mistyped."
      action={
        <Link to="/overview">
          <Button variant="primary">Go to Overview</Button>
        </Link>
      }
    />
  )
}
