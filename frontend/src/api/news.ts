import api from '../lib/axios'

export interface NewsPost {
  id: string
  organization_id: string
  author_id: string
  author_name: string
  title: string
  body: string
  is_pinned: boolean
  comments_disabled: boolean
  comment_count: number
  created_at: string
  updated_at: string
}

export interface NewsComment {
  id: string
  post_id: string
  author_id: string
  author_name: string
  body: string
  created_at: string
  updated_at: string
}

export const newsApi = {
  list: () => api.get<NewsPost[]>('/news/').then((r) => r.data),
  create: (data: { title: string; body: string; is_pinned?: boolean; comments_disabled?: boolean }) =>
    api.post<NewsPost>('/news/', data).then((r) => r.data),
  update: (id: string, data: { title?: string; body?: string; is_pinned?: boolean; comments_disabled?: boolean }) =>
    api.put<NewsPost>(`/news/${id}`, data).then((r) => r.data),
  delete: (id: string) => api.delete(`/news/${id}`),

  listComments: (postId: string) =>
    api.get<NewsComment[]>(`/news/${postId}/comments`).then((r) => r.data),
  addComment: (postId: string, body: string) =>
    api.post<NewsComment>(`/news/${postId}/comments`, { body }).then((r) => r.data),
  deleteComment: (postId: string, commentId: string) =>
    api.delete(`/news/${postId}/comments/${commentId}`),
}
