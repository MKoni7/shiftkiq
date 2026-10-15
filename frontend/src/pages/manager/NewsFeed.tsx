import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { MessageSquare, MessageSquareOff, Pin, Plus, Send, Trash2, Edit3, X } from 'lucide-react'
import { newsApi, NewsPost, NewsComment } from '../../api/news'
import { PageLoader } from '../../components/common/LoadingSpinner'
import { useAuthStore } from '../../store/authStore'
import { useConfirm } from '../../components/common/ConfirmDialog'
import { showErrorToast, showToast } from '../../lib/toast'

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
            <p className="text-xs text-slate-400">No comments yet.</p>
          ) : (
            comments.map((c: NewsComment) => (
              <div key={c.id} className="flex items-start gap-2 group">
                <div className="flex-1 bg-slate-50 rounded-lg px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700">{c.author_name}</span>
                    <span className="text-xs text-slate-400">{format(new Date(c.created_at), 'MMM d · h:mm a')}</span>
                  </div>
                  <p className="text-sm text-slate-600 mt-0.5 whitespace-pre-wrap">{c.body}</p>
                </div>
                <button
                  onClick={() => deleteMut.mutate(c.id)}
                  className="opacity-0 group-hover:opacity-100 p-1 text-slate-300 hover:text-red-500 transition-all"
                  title="Delete comment"
                >
                  <Trash2 size={13} />
                </button>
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

export default function ManagerNewsFeed() {
  const [askConfirm, confirmDialog] = useConfirm()
  const qc = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<NewsPost | null>(null)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [pinned, setPinned] = useState(false)
  const [commentsDisabled, setCommentsDisabled] = useState(false)

  const { data: posts = [], isLoading } = useQuery({
    queryKey: ['news'],
    queryFn: newsApi.list,
  })

  const createMut = useMutation({
    mutationFn: newsApi.create,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['news'] })
      showToast('Post published')
      resetForm()
    },
    onError: () => showErrorToast('Failed to publish'),
  })

  const updateMut = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof newsApi.update>[1] }) =>
      newsApi.update(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['news'] })
      showToast('Post updated')
      resetForm()
    },
    onError: () => showErrorToast('Failed to update'),
  })

  const deleteMut = useMutation({
    mutationFn: newsApi.delete,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['news'] })
      showToast('Post deleted')
    },
  })

  const togglePinMut = useMutation({
    mutationFn: (post: NewsPost) => newsApi.update(post.id, { is_pinned: !post.is_pinned }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['news'] }),
  })

  const toggleCommentsMut = useMutation({
    mutationFn: (post: NewsPost) => newsApi.update(post.id, { comments_disabled: !post.comments_disabled }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['news'] }),
  })

  const resetForm = () => {
    setShowForm(false)
    setEditing(null)
    setTitle('')
    setBody('')
    setPinned(false)
    setCommentsDisabled(false)
  }

  const openEdit = (post: NewsPost) => {
    setEditing(post)
    setTitle(post.title)
    setBody(post.body)
    setPinned(post.is_pinned)
    setCommentsDisabled(post.comments_disabled)
    setShowForm(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !body.trim()) return
    if (editing) {
      updateMut.mutate({ id: editing.id, data: { title, body, is_pinned: pinned, comments_disabled: commentsDisabled } })
    } else {
      createMut.mutate({ title, body, is_pinned: pinned, comments_disabled: commentsDisabled })
    }
  }

  if (isLoading) return <PageLoader />

  return (
    <div className="space-y-6">
      {confirmDialog}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">News Feed</h1>
          <p className="text-slate-500 text-sm mt-1">Post announcements for your entire team.</p>
        </div>
        {!showForm && (
          <button onClick={() => setShowForm(true)} className="btn-primary">
            <Plus size={16} /> New Post
          </button>
        )}
      </div>

      {/* Compose / Edit form */}
      {showForm && (
        <form onSubmit={handleSubmit} className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="section-title">{editing ? 'Edit Post' : 'New Post'}</h2>
            <button type="button" onClick={resetForm} className="text-slate-400 hover:text-slate-600">
              <X size={18} />
            </button>
          </div>
          <div>
            <label className="label">Title</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input"
              placeholder="What's the update?"
              autoFocus
            />
          </div>
          <div>
            <label className="label">Body</label>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="input min-h-[120px]"
              placeholder="Write your announcement…"
            />
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={pinned}
                  onChange={(e) => setPinned(e.target.checked)}
                  className="accent-brand-600"
                />
                <Pin size={14} /> Pin to top
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={commentsDisabled}
                  onChange={(e) => setCommentsDisabled(e.target.checked)}
                  className="accent-brand-600"
                />
                <MessageSquareOff size={14} /> Disable comments
              </label>
            </div>
            <button
              type="submit"
              disabled={createMut.isPending || updateMut.isPending || !title.trim() || !body.trim()}
              className="btn-primary"
            >
              <Send size={14} /> {editing ? 'Save Changes' : 'Publish'}
            </button>
          </div>
        </form>
      )}

      {/* Posts list */}
      {posts.length === 0 ? (
        <div className="card p-12 text-center">
          <p className="text-slate-400 text-lg mb-1">No posts yet</p>
          <p className="text-slate-400 text-sm">Create your first announcement to keep your team informed.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => (
            <article key={post.id} className={`card p-5 ${post.is_pinned ? 'ring-2 ring-amber-300 bg-amber-50/30' : ''}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    {post.is_pinned && <Pin size={13} className="text-amber-500 shrink-0" />}
                    {post.comments_disabled && <MessageSquareOff size={13} className="text-slate-300 shrink-0" aria-label="Comments disabled" />}
                    <h3 className="font-semibold text-slate-900 truncate">{post.title}</h3>
                  </div>
                  <p className="text-slate-600 text-sm whitespace-pre-wrap leading-relaxed">{post.body}</p>
                  <div className="flex items-center gap-3 mt-3 text-xs text-slate-400">
                    <span>{post.author_name}</span>
                    <span>•</span>
                    <span>{format(new Date(post.created_at), 'MMM d, yyyy · h:mm a')}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => togglePinMut.mutate(post)}
                    className={`p-1.5 rounded-lg transition-colors ${post.is_pinned ? 'text-amber-500 hover:bg-amber-50' : 'text-slate-300 hover:text-slate-500 hover:bg-slate-50'}`}
                    title={post.is_pinned ? 'Unpin' : 'Pin'}
                  >
                    <Pin size={15} />
                  </button>
                  <button
                    onClick={() => toggleCommentsMut.mutate(post)}
                    className={`p-1.5 rounded-lg transition-colors ${post.comments_disabled ? 'text-red-400 hover:bg-red-50' : 'text-slate-300 hover:text-slate-500 hover:bg-slate-50'}`}
                    title={post.comments_disabled ? 'Enable comments' : 'Disable comments'}
                  >
                    {post.comments_disabled ? <MessageSquareOff size={15} /> : <MessageSquare size={15} />}
                  </button>
                  <button onClick={() => openEdit(post)} className="p-1.5 rounded-lg text-slate-300 hover:text-slate-500 hover:bg-slate-50">
                    <Edit3 size={15} />
                  </button>
                  <button
                    onClick={() => askConfirm({ title: 'Delete this post?', body: 'The post and its comments are removed for everyone.', confirmLabel: 'Delete post' }, () => deleteMut.mutate(post.id))}
                    className="p-1.5 rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
              <CommentSection post={post} />
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
