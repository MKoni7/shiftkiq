import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { Zap, ArrowLeft, Mail } from 'lucide-react'
import { authApi } from '../../api/auth'
import { getApiError } from '../../lib/utils'
import { showErrorToast } from '../../lib/toast'

export default function ForgotPasswordPage() {
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const { register, handleSubmit, formState: { errors } } = useForm<{ email: string }>()

  const onSubmit = async (data: { email: string }) => {
    setLoading(true)
    try {
      await authApi.forgotPassword(data.email)
      setSent(true)
    } catch (err: unknown) {
      showErrorToast(getApiError(err, 'Something went wrong'))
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

        {sent ? (
          <div className="text-center">
            <div className="mx-auto w-14 h-14 bg-brand-100 rounded-full flex items-center justify-center mb-4">
              <Mail size={24} className="text-brand-600" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mb-2">Check your email</h1>
            <p className="text-slate-500 mb-6">
              If an account exists with that email, we've sent a password reset link. It may take a minute to arrive.
            </p>
            <Link to="/login" className="text-brand-600 font-medium hover:underline text-sm">
              Back to sign in
            </Link>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-slate-900 mb-1">Forgot password?</h1>
            <p className="text-slate-500 mb-8">Enter your email and we'll send you a reset link.</p>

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

              <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-2.5">
                {loading ? 'Sending…' : 'Send Reset Link'}
              </button>
            </form>

            <p className="text-center text-sm text-slate-500 mt-6">
              <Link to="/login" className="text-brand-600 font-medium hover:underline inline-flex items-center gap-1">
                <ArrowLeft size={14} /> Back to sign in
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  )
}
