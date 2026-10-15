import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { adminApi } from '../../api/admin'
import { Callout } from '../../ui'

// System announcements from the admin console. "critical" shows as a danger callout and can't be dismissed.
const TONE = { info: 'info', warning: 'warning', critical: 'danger' } as const

export default function AnnouncementBanner() {
  const [dismissed, setDismissed] = useState<Set<string>>(new Set())

  const { data: announcements = [] } = useQuery({
    queryKey: ['active-announcements'],
    queryFn: adminApi.getActiveAnnouncements,
    staleTime: 5 * 60 * 1000, // refresh every 5 min
  })

  const visible = announcements.filter((a) => !dismissed.has(a.id))
  if (visible.length === 0) return null

  return (
    <div className="mb-4 space-y-2">
      {visible.map((ann) => {
        const tone = TONE[ann.type as keyof typeof TONE] ?? 'info'
        return (
          <Callout
            key={ann.id}
            tone={tone}
            title={ann.title}
            onDismiss={tone === 'danger' ? undefined : () => setDismissed((prev) => new Set(prev).add(ann.id))}
          >
            {ann.body}
          </Callout>
        )
      })}
    </div>
  )
}
