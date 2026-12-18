import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { getApiError } from '../../lib/utils'
import { Zap, Building2, User } from 'lucide-react'
import { authApi } from '../../api/auth'
import { useAuthStore } from '../../store/authStore'
import { showErrorToast, showToast } from '../../lib/toast'

type TabType = 'manager' | 'worker'

interface ManagerForm {
  email: string
  password: string
  first_name: string
  last_name: string
  organization_name: string
}

interface WorkerForm {
  email: string
  password: string
  first_name: string
  last_name: string
  invite_code: string
}

export default function RegisterPage() {
  const navigate = useNavigate()
  const { setAuth } = useAuthStore()
  const [tab, setTab] = useState<TabType>('manager')
  const [loading, setLoading] = useState(false)

  const mgr = useForm<ManagerForm>()
  const wrk = useForm<WorkerForm>()

  const onManagerSubmit = async (data: ManagerForm) => {
    setLoading(true)
    try {
      const token = await authApi.register(data)
      useAuthStore.setState({ token: token.access_token, user: null })
      const me = await authApi.getMe()
      setAuth(token.access_token, { ...me, role: 'owner' })
      showToast(`Welcome, ${token.full_name}! Organisation created.`)
      navigate('/manager/dashboard')
    } catch (err: unknown) {
      showErrorToast(getApiError(err, 'Registration failed'))
    } finally {
      setLoading(false)
    }
  }

  const onWorkerSubmit = async (data: WorkerForm) => {
    setLoading(true)
    try {
      const token = await authApi.registerWorker(data)
      useAuthStore.setState({ token: token.access_token, user: null })
      const me = await authApi.getMe()
      setAuth(token.access_token, { ...me, role: 'worker' })
      showToast(`Welcome, ${token.full_name}!`)
      navigate('/worker/dashboard')
    } catch (err: unknown) {
      showErrorToast(getApiError(err, 'Registration failed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-2 justify-center mb-8">
          <div className="flex items-center justify-center w-9 h-9 bg-brand-600 rounded-xl">
            <Zap size={20} className="text-white" />
          </div>
          <span className="text-xl font-bold text-slate-900">Shiftkiq</span>
        </div>

        <div className="card p-8">
          <h1 className="text-xl font-bold text-slate-900 mb-1 text-center">Create your account</h1>
          <p className="text-sm text-slate-500 text-center mb-6">Choose how you're joining Shiftkiq</p>

          {/* Tab switcher */}
          <div className="flex rounded-lg bg-slate-100 p-1 mb-6">
            <button
              className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-md text-sm font-medium transition-colors ${tab === 'manager' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              onClick={() => setTab('manager')}
            >
              <Building2 size={16} />
              Manager / Owner
            </button>
            <button
              className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-md text-sm font-medium transition-colors ${tab === 'worker' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              onClick={() => setTab('worker')}
            >
              <User size={16} />
              Worker
            </button>
          </div>

          {tab === 'manager' ? (
            <form onSubmit={mgr.handleSubmit(onManagerSubmit)} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">First name</label>
                  <input {...mgr.register('first_name', { required: true })} className="input" placeholder="Jane" />
                </div>
                <div>
                  <label className="label">Last name</label>
                  <input {...mgr.register('last_name', { required: true })} className="input" placeholder="Smith" />
                </div>
              </div>
              <div>
                <label className="label">Organisation name</label>
                <input {...mgr.register('organization_name', { required: true })} className="input" placeholder="Acme Coffee Co." />
              </div>
              <div>
                <label className="label">Email</label>
                <input {...mgr.register('email', { required: true })} type="email" className="input" placeholder="you@example.com" />
              </div>
              <div>
                <label className="label">Password</label>
                <input {...mgr.register('password', { required: true, minLength: 8 })} type="password" className="input" placeholder="Min. 8 characters" />
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-2.5 mt-2">
                {loading ? 'Creating…' : 'Create Organisation'}
              </button>
            </form>
          ) : (
            <form onSubmit={wrk.handleSubmit(onWorkerSubmit)} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">First name</label>
                  <input {...wrk.register('first_name', { required: true })} className="input" placeholder="Alex" />
                </div>
                <div>
                  <label className="label">Last name</label>
                  <input {...wrk.register('last_name', { required: true })} className="input" placeholder="Jones" />
                </div>
              </div>
              <div>
                <label className="label">Email</label>
                <input {...wrk.register('email', { required: true })} type="email" className="input" placeholder="you@example.com" />
              </div>
              <div>
                <label className="label">Password</label>
                <input {...wrk.register('password', { required: true, minLength: 8 })} type="password" className="input" placeholder="Min. 8 characters" />
              </div>
              <div>
                <label className="label">Invite code</label>
                <input {...wrk.register('invite_code', { required: true })} className="input" placeholder="Code from your manager" />
                <p className="text-xs text-slate-400 mt-1">Your manager can find this in the organisation settings.</p>
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-2.5 mt-2">
                {loading ? 'Joining…' : 'Join Organisation'}
              </button>
            </form>
          )}
        </div>

        <p className="text-center text-sm text-slate-500 mt-4">
          Already have an account?{' '}
          <Link to="/login" className="text-brand-600 font-medium hover:underline">Sign in</Link>
        </p>
      </div>
    </div>
  )
}
