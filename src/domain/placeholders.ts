import { format } from 'date-fns'
import { now } from '@/lib/zone'
import type { DynamicSource, Placeholder, Restaurant } from '@/api/types'

export const DYNAMIC_SOURCES: { value: DynamicSource; label: string }[] = [
  { value: 'restaurant.name', label: 'Restaurant name' },
  { value: 'restaurant.orderUrl', label: 'Online ordering link' },
  { value: 'restaurant.phone', label: 'Phone number' },
  { value: 'date.weekday', label: 'Weekday on publish date' },
  { value: 'date.today', label: 'Publish date' },
]

export const PLACEHOLDER_PATTERN = /\{\{\s*([\w.-]+)\s*\}\}/g

function dynamicValue(source: string, restaurant: Restaurant, at: Date): string {
  switch (source as DynamicSource) {
    case 'restaurant.name':
      return restaurant.name
    case 'restaurant.orderUrl':
      return restaurant.orderUrl
    case 'restaurant.phone':
      return restaurant.phone
    case 'date.weekday':
      return format(at, 'EEEE')
    case 'date.today':
      return format(at, 'MMMM d')
    default:
      return ''
  }
}

/** Replace {{key}} with each placeholder's value. Unknown keys are left as-is. */
export function resolvePlaceholders(text: string, placeholders: Placeholder[], restaurant: Restaurant, at: Date = now()): string {
  return text.replace(PLACEHOLDER_PATTERN, (match, key: string) => {
    const p = placeholders.find((x) => x.key === key)
    if (!p) return match
    return p.type === 'static' ? p.value : dynamicValue(p.value, restaurant, at)
  })
}

export function unknownPlaceholders(text: string, placeholders: Placeholder[]): string[] {
  const keys = new Set(placeholders.map((p) => p.key))
  return [...text.matchAll(PLACEHOLDER_PATTERN)].map((m) => m[1]).filter((k) => !keys.has(k))
}
