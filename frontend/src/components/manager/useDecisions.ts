import { useQuery } from '@tanstack/react-query'
import { managerApi } from '../../api/manager'

export function useDecisions(weekStart?: string) {
  return useQuery({
    queryKey: ['manager-decisions', weekStart ?? 'current'],
    queryFn: () => managerApi.decisions(weekStart),
    refetchInterval: 60_000,
  })
}
