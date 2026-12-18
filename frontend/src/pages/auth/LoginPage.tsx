import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { getApiError } from '../../lib/utils'
import { Eye, EyeOff } from 'lucide-react'
import { authApi } from '../../api/auth'
import { useAuthStore } from '../../store/authStore'
import type { LoginPayload } from '../../types'
import { showErrorToast } from '../../lib/toast'

export default function LoginPage() {
  const navigate = useNavigate()
  const { setAuth } = useAuthStore()
  const [showPw, setShowPw] = useState(false)
  const [loading, setLoading] = useState(false)

  const { register, handleSubmit, formState: { errors } } = useForm<LoginPayload>()

  const onSubmit = async (data: LoginPayload) => {
    setLoading(true)
    try {
      const token = await authApi.login(data)
      useAuthStore.setState({ token: token.access_token, user: null })
      const me = await authApi.getMe()
      setAuth(token.access_token, { ...me, role: token.role as 'manager' | 'worker' | 'admin' | 'owner' })
      const dest = token.role === 'admin' ? '/admin/dashboard' : (token.role === 'manager' || token.role === 'owner') ? '/manager/dashboard' : '/worker/dashboard'
      navigate(dest)
    } catch (err: unknown) {
      showErrorToast(getApiError(err, 'Login failed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex">
      {/* Left panel */}
      <div className="hidden lg:flex flex-col justify-between w-1/2 bg-gradient-to-br from-brand-700 to-brand-900 p-12 text-white">
        <div className="flex items-center gap-3">
          <img src="/apple-touch-icon.png" alt="Shiftkiq" className="w-10 h-10 rounded-xl" />
          <span className="text-xl font-bold">Shiftkiq</span>
        </div>
        <div>
          <h2 className="text-4xl font-bold leading-tight mb-4">
            Smart scheduling<br />for modern teams.
          </h2>
          <p className="text-brand-200 text-lg">
            AI-powered shift management across manager and worker portals. Build fair, efficient schedules in seconds.
          </p>
        </div>
        <div className="flex gap-8 text-sm text-brand-200">
          <div><span className="block text-3xl font-bold text-white">90%</span> Less time scheduling</div>
          <div><span className="block text-3xl font-bold text-white">∞</span> Team sizes</div>
          <div><span className="block text-3xl font-bold text-white">24/7</span> Shift coverage</div>
        </div>
      </div>

      {/* Right panel */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-sm">
          <div className="flex items-center gap-2 mb-8 lg:hidden">
            <img src="/apple-touch-icon.png" alt="Shiftkiq" className="w-7 h-7 rounded-lg" />
            <span className="text-xl font-bold text-slate-900">Shiftkiq</span>
          </div>

          <h1 className="text-2xl font-bold text-slate-900 mb-1">Welcome back</h1>
          <p className="text-slate-500 mb-8">Sign in to your account</p>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="label">Email</label>
              <input
                {...register('email', { required: 'Email is required' })}
                type="email"
                className="input"
                placeholder="you@example.com"
                autoComplete="email"
              />
              {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <label className="label">Password</label>
              <div className="relative">
                <input
                  {...register('password', { required: 'Password is required' })}
                  type={showPw ? 'text' : 'password'}
                  className="input pr-10"
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {errors.password && <p className="text-red-500 text-xs mt-1">{errors.password.message}</p>}
            </div>

            <div className="flex justify-end">
              <Link to="/forgot-password" className="text-sm text-brand-600 font-medium hover:underline">
                Forgot password?
              </Link>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-2.5">
              {loading ? 'Signing in…' : 'Sign In'}
            </button>
          </form>

          <p className="text-center text-sm text-slate-500 mt-6">
            New organisation?{' '}
            <Link to="/register" className="text-brand-600 font-medium hover:underline">
              Create account
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
