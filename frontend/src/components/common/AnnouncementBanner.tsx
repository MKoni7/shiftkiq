import { useQuery } from '@tanstack/react-query'
import { Info, AlertTriangle, AlertCircle, X } from 'lucide-react'
import { adminApi, type ActiveAnnouncement } from '../../api/admin'
import { useState } from 'react'

const TYPE_CONFIG: Record<string, { icon: typeof Info; border: string; bg: string; text: string }> = {
  info: { icon: Info, border: 'border-blue-200', bg: 'bg-blue-50', text: 'text-blue-800' },
  warning: { icon: AlertTriangle, border: 'border-amber-200', bg: 'bg-amber-50', text: 'text-amber-800' },
  critical: { icon: AlertCircle, border: 'border-red-200', bg: 'bg-red-50', text: 'text-red-800' },
}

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
    <div className="space-y-2 mb-4">
      {visible.map((ann) => {
        const cfg = TYPE_CONFIG[ann.type] ?? TYPE_CONFIG.info
        const Icon = cfg.icon
        return (
          <div key={ann.id} className={`flex items-start gap-3 p-3 rounded-lg border ${cfg.border} ${cfg.bg}`}>
            <Icon size={18} className={`${cfg.text} shrink-0 mt-0.5`} />
            <div className="flex-1 min-w-0">
              <p className={`text-sm font-semibold ${cfg.text}`}>{ann.title}</p>
              <p className={`text-sm ${cfg.text} opacity-80`}>{ann.body}</p>
            </div>
            {ann.type !== 'critical' && (
              <button
                onClick={() => setDismissed((prev) => new Set(prev).add(ann.id))}
                className={`${cfg.text} opacity-50 hover:opacity-100 shrink-0`}
              >
                <X size={16} />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
