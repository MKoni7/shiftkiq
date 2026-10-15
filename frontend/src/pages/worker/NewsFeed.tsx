import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { MessageSquare, Pin, Send, Trash2 } from 'lucide-react'
import { newsApi, NewsPost } from '../../api/news'
import { PageLoader } from '../../components/common/LoadingSpinner'
import { useAuthStore } from '../../store/authStore'
import { showErrorToast } from '../../lib/toast'

function CommentSection({ post }: { post: NewsPost }) {
  const qc = useQueryClient()
  const currentUser = useAuthStore((s) => s.user)
  const [expanded, setExpanded] = useState(false)
  const [commentText, setCommentText] = useState('')

  const { data: comments = [], isLoading } = useQuery({
    queryKey: ['news-comments', post.id],
    queryFn: () => newsApi.listComments(post.id),
    enabled: expanded,
  })

  const addMut = useMutation({
    mutationFn: (body: string) => newsApi.addComment(post.id, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['news-comments', post.id] })
      qc.invalidateQueries({ queryKey: ['news'] })
      setCommentText('')
    },
    onError: () => showErrorToast('Failed to post comment'),
  })

  const deleteMut = useMutation({
    mutationFn: (commentId: string) => newsApi.deleteComment(post.id, commentId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['news-comments', post.id] })
      qc.invalidateQueries({ queryKey: ['news'] })
    },
    onError: () => showErrorToast('Failed to delete comment'),
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!commentText.trim()) return
    addMut.mutate(commentText.trim())
  }

  return (
    <div className="mt-3 border-t border-slate-100 pt-3">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-600 transition-colors"
      >
        <MessageSquare size={13} />
        {post.comment_count} {post.comment_count === 1 ? 'comment' : 'comments'}
        {post.comments_disabled && <span className="ml-1 text-slate-300">(closed)</span>}
      </button>

      {expanded && (
        <div className="mt-3 space-y-2">
          {isLoading ? (
            <p className="text-xs text-slate-400">Loading…</p>
          ) : comments.length === 0 ? (
            <p className="text-xs text-slate-400">No comments yet. Be the first!</p>
          ) : (
            comments.map((c) => (
              <div key={c.id} className="flex items-start gap-2 group">
                <div className="flex-1 bg-slate-50 rounded-lg px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700">{c.author_name}</span>
                    <span className="text-xs text-slate-400">{format(new Date(c.created_at), 'MMM d · h:mm a')}</span>
                  </div>
                  <p className="text-sm text-slate-600 mt-0.5 whitespace-pre-wrap">{c.body}</p>
                </div>
                {currentUser?.id === c.author_id && (
                  <button
                    onClick={() => deleteMut.mutate(c.id)}
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-300 hover:text-red-500 transition-all"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))
          )}

          {!post.comments_disabled && (
            <form onSubmit={handleSubmit} className="flex items-center gap-2 mt-2">
              <input
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment…"
                className="input text-sm py-1.5 flex-1"
              />
              <button
                type="submit"
                disabled={!commentText.trim() || addMut.isPending}
                className="btn-primary py-1.5 px-3 text-sm"
              >
                <Send size={13} />
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  )
}

export default function WorkerNewsFeed() {
  const { data: posts = [], isLoading } = useQuery({
    queryKey: ['news'],
    queryFn: newsApi.list,
  })

  if (isLoading) return <PageLoader />

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">News Feed</h1>
        <p className="text-slate-500 text-sm mt-1">Stay up to date with company announcements.</p>
      </div>

      {posts.length === 0 ? (
        <div className="card p-12 text-center">
          <p className="text-slate-400 text-lg mb-1">No announcements yet</p>
          <p className="text-slate-400 text-sm">Check back later for updates from your manager.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => (
            <article key={post.id} className={`card p-5 ${post.is_pinned ? 'ring-2 ring-amber-300 bg-amber-50/30' : ''}`}>
              <div className="flex items-center gap-2 mb-1">
                {post.is_pinned && <Pin size={13} className="text-amber-500 shrink-0" />}
                <h3 className="font-semibold text-slate-900">{post.title}</h3>
              </div>
              <p className="text-slate-600 text-sm whitespace-pre-wrap leading-relaxed">{post.body}</p>
              <div className="flex items-center gap-3 mt-3 text-xs text-slate-400">
                <span>{post.author_name}</span>
                <span>•</span>
                <span>{format(new Date(post.created_at), 'MMM d, yyyy · h:mm a')}</span>
              </div>
              <CommentSection post={post} />
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
