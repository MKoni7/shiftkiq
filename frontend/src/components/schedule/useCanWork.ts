import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { availabilityApi } from '../../api/availability'

interface OrgAvailability {
  availability: Array<{ worker_id: string; day_of_week: number }>
  workers_without_availability: Array<{ id: string }>
}

/** Whether someone has availability on a date (true when they have nothing on file, so they aren't greyed out). */
export function useCanWork(weekStart: string) {
  const { data } = useQuery({
    queryKey: ['org-availability', weekStart],
    queryFn: () => availabilityApi.getOrgAvailability(weekStart) as Promise<OrgAvailability>,
  })
  return useMemo(() => {
    const days = new Set<string>()
    const unknown = new Set((data?.workers_without_availability ?? []).map((w) => w.id))
    for (const a of data?.availability ?? []) days.add(`${a.worker_id}|${a.day_of_week}`)
    return (userId: string, date: string) => {
      if (!data || unknown.has(userId)) return true
      const dow = (new Date(`${date}T12:00:00`).getDay() + 6) % 7
      return days.has(`${userId}|${dow}`)
    }
  }, [data])
}
