import { useQuery } from '@tanstack/react-query'
import { rulesApi } from '../../api/schedule'

/** The week's labour-law report (violations, overtime, warnings). Shared so Publish can be blocked on issues. */
export function useWeekCompliance(weekStart: string) {
  return useQuery({
    queryKey: ['compliance', weekStart],
    queryFn: () => rulesApi.compliance(weekStart),
    refetchInterval: 30000,
  })
}
