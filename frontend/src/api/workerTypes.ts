import api from '../lib/axios'
import type { WorkerType } from '../types'

export const workerTypesApi = {
  list: () => api.get<WorkerType[]>('/worker-types/').then((r) => r.data),
  create: (payload: Partial<WorkerType>) =>
    api.post<WorkerType>('/worker-types/', payload).then((r) => r.data),
  update: (id: string, payload: Partial<WorkerType>) =>
    api.put<WorkerType>(`/worker-types/${id}`, payload).then((r) => r.data),
  remove: (id: string) => api.delete(`/worker-types/${id}`),
}
