import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { Zap, Eye, EyeOff, CheckCircle } from 'lucide-react'
import { authApi } from '../../api/auth'
import { getApiError } from '../../lib/utils'
import { showErrorToast } from '../../lib/toast'

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)
  const [showPw, setShowPw] = useState(false)
  const { register, handleSubmit, watch, formState: { errors } } = useForm<{ password: string; confirm: string }>()

  const onSubmit = async (data: { password: string }) => {
    if (!token) { showErrorToast('Missing reset token'); return }
    setLoading(true)
    try {
      await authApi.resetPassword(token, data.password)
      setDone(true)
    } catch (err: unknown) {
      showErrorToast(getApiError(err, 'Reset failed — link may be expired'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2 mb-8">
          <Zap size={24} className="text-brand-600" />
          <span className="text-xl font-bold text-slate-900">Shiftkiq</span>
        </div>

        {done ? (
          <div className="text-center">
            <div className="mx-auto w-14 h-14 bg-green-100 rounded-full flex items-center justify-center mb-4">
              <CheckCircle size={24} className="text-green-600" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mb-2">Password reset!</h1>
            <p className="text-slate-500 mb-6">Your password has been updated. You can now sign in.</p>
            <Link to="/login" className="btn-primary inline-flex justify-center py-2.5 px-8">
              Sign In
            </Link>
          </div>
        ) : !token ? (
          <div className="text-center">
            <h1 className="text-2xl font-bold text-slate-900 mb-2">Invalid link</h1>
            <p className="text-slate-500 mb-6">This password reset link is missing or invalid.</p>
            <Link to="/forgot-password" className="text-brand-600 font-medium hover:underline">
              Request a new reset link
            </Link>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-slate-900 mb-1">Set new password</h1>
            <p className="text-slate-500 mb-8">Choose a strong password for your account.</p>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="label">New password</label>
                <div className="relative">
                  <input
                    {...register('password', {
                      required: 'Password is required',
                      minLength: { value: 6, message: 'At least 6 characters' },
                    })}
                    type={showPw ? 'text' : 'password'}
                    className="input pr-10"
                    placeholder="••••••••"
                    autoComplete="new-password"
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

              <div>
                <label className="label">Confirm password</label>
                <input
                  {...register('confirm', {
                    required: 'Please confirm your password',
                    validate: (v) => v === watch('password') || 'Passwords don\'t match',
                  })}
                  type={showPw ? 'text' : 'password'}
                  className="input"
                  placeholder="••••••••"
                  autoComplete="new-password"
                />
                {errors.confirm && <p className="text-red-500 text-xs mt-1">{errors.confirm.message}</p>}
              </div>

              <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-2.5">
                {loading ? 'Resetting…' : 'Reset Password'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
