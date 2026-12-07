import type { Settings, User } from '@/api/types'

/** Owners can always review; others only when picked in Settings → Approval reviewers. */
export function isReviewer(user: User, settings: Settings): boolean {
  return user.role === 'owner' || settings.reviewerIds.includes(user.id)
}

/** Whether the user may publish/schedule without sending the post for approval first. */
export function canPublishDirectly(user: User, settings: Settings): boolean {
  return isReviewer(user, settings) || !settings.defaults.requireApproval
}

/** Owners and managers manage reviewer access and connected accounts. */
export function canManageWorkspace(user: User): boolean {
  return user.role === 'owner' || user.role === 'manager'
}
