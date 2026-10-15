import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useMutation } from '@tanstack/react-query'
import { CreditCard, Check, Crown, ExternalLink, AlertTriangle, Info } from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import { getSubscription, getPlans, createCheckout, createPortalSession } from '../../api/subscription'
import type { SubscriptionPlan } from '../../types'
import { showErrorToast, showToast } from '../../lib/toast'

const PLAN_ORDER = ['standard', 'enterprise']

const PLAN_FEATURES: Record<string, string[]> = {
  standard: ['Up to 100 employees', 'All scheduling features', 'Shift swaps & time off', 'Mobile access', 'Priority support'],
  enterprise: ['Unlimited employees', 'All scheduling features', 'Shift swaps & time off', 'Mobile access', 'Dedicated support', 'API access', 'Custom integrations'],
}

export default function SubscriptionPage() {
  const { user } = useAuthStore()
  const [searchParams] = useSearchParams()
  const [interval, setInterval] = useState<'monthly' | 'yearly'>('monthly')
  const isOwner = user?.role === 'owner' || user?.role === 'manager'

  const { data: subscription, isLoading: subLoading, refetch } = useQuery({
    queryKey: ['subscription'],
    queryFn: getSubscription,
    retry: false,
  })

  const { data: plansData, isLoading: plansLoading } = useQuery({
    queryKey: ['plans'],
    queryFn: getPlans,
  })

  const checkoutMutation = useMutation({
    mutationFn: ({ plan, interval }: { plan: string; interval: 'monthly' | 'yearly' }) =>
      createCheckout(plan, interval),
    onSuccess: (data) => {
      window.location.href = data.checkout_url
    },
    onError: () => showErrorToast('Failed to create checkout session'),
  })

  const portalMutation = useMutation({
    mutationFn: createPortalSession,
    onSuccess: (data) => {
      window.location.href = data.portal_url
    },
    onError: () => showErrorToast('Failed to open billing portal'),
  })

  useEffect(() => {
    if (searchParams.get('success') === 'true') {
      showToast('Subscription activated successfully!')
      refetch()
    } else if (searchParams.get('canceled') === 'true') {
      showToast('Checkout was cancelled', { icon: Info })
    }
  }, [searchParams, refetch])

  const plans = plansData?.plans || []
  const sortedPlans = [...plans].sort(
    (a, b) => PLAN_ORDER.indexOf(a.id) - PLAN_ORDER.indexOf(b.id)
  )

  const formatPrice = (cents: number) => `$${(cents / 100).toFixed(0)}`

  const statusColors: Record<string, string> = {
    active: 'bg-green-100 text-green-800',
    trialing: 'bg-blue-100 text-blue-800',
    past_due: 'bg-yellow-100 text-yellow-800',
    canceled: 'bg-red-100 text-red-800',
    unpaid: 'bg-red-100 text-red-800',
    incomplete: 'bg-gray-100 text-gray-800',
  }

  if (subLoading || plansLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <CreditCard className="h-6 w-6" />
          Subscription
        </h1>
        <p className="mt-1 text-sm text-gray-500">Manage your organization's plan and billing</p>
      </div>

      {!isOwner && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-yellow-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-yellow-800">View only</p>
            <p className="text-sm text-yellow-700">Only the organization owner can manage the subscription.</p>
          </div>
        </div>
      )}

      {/* Current Subscription */}
      {subscription && (
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Current Plan</h2>
              <div className="mt-2 flex items-center gap-3">
                <span className="text-2xl font-bold text-indigo-600 capitalize">
                  {subscription.plan}
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${statusColors[subscription.status] || 'bg-gray-100 text-gray-800'}`}>
                  {subscription.status}
                </span>
              </div>
              <p className="mt-1 text-sm text-gray-500">
                {subscription.employee_limit >= 9999 ? 'Unlimited' : `Up to ${subscription.employee_limit}`} employees
              </p>
              {subscription.current_period_end && (
                <p className="mt-1 text-sm text-gray-500">
                  {subscription.status === 'trialing' ? 'Trial ends' : 'Renews'}: {new Date(subscription.current_period_end.replace(/(\.\d{3})\d*/, '$1')).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}
                </p>
              )}
            </div>
            {isOwner && subscription.stripe_customer_id && (
              <button
                onClick={() => portalMutation.mutate()}
                disabled={portalMutation.isPending}
                className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium transition-colors"
              >
                <ExternalLink className="h-4 w-4" />
                {portalMutation.isPending ? 'Opening...' : 'Manage Billing'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Plan Selection */}
      <div>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-gray-900">
            {subscription?.status === 'active' ? 'Change Plan' : 'Choose a Plan'}
          </h2>
          <div className="flex items-center bg-gray-100 rounded-lg p-1">
            <button
              onClick={() => setInterval('monthly')}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${interval === 'monthly' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              Monthly
            </button>
            <button
              onClick={() => setInterval('yearly')}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${interval === 'yearly' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              Yearly <span className="text-green-600 text-xs ml-1">Save ~17%</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl mx-auto">
          {sortedPlans.map((plan: SubscriptionPlan) => {
            const isCurrent = subscription?.plan === plan.id
            const price = interval === 'monthly' ? plan.price_monthly : plan.price_yearly
            const perMonth = interval === 'monthly' ? plan.price_monthly : Math.round(plan.price_yearly / 12)
            const features = PLAN_FEATURES[plan.id] || []

            return (
              <div
                key={plan.id}
                className={`relative rounded-xl border-2 p-6 flex flex-col ${
                  isCurrent
                    ? 'border-indigo-500 bg-indigo-50/30'
                    : 'border-gray-200 bg-white hover:border-gray-300'
                } transition-colors`}
              >
                {isCurrent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="inline-flex items-center gap-1 px-3 py-1 bg-indigo-600 text-white text-xs font-medium rounded-full">
                      <Crown className="h-3 w-3" /> Current
                    </span>
                  </div>
                )}

                <div className="mb-4">
                  <h3 className="text-lg font-semibold text-gray-900">{plan.name}</h3>
                  <p className="text-sm text-gray-500 mt-1">
                    {plan.employee_limit >= 9999 ? 'Unlimited' : `Up to ${plan.employee_limit}`} employees
                  </p>
                </div>

                <div className="mb-6">
                  <span className="text-3xl font-bold text-gray-900">
                    {formatPrice(perMonth)}
                  </span>
                  <span className="text-gray-500 text-sm">/mo</span>
                  {interval === 'yearly' && (
                    <p className="text-xs text-gray-500 mt-1">
                      {formatPrice(price)} billed annually
                    </p>
                  )}
                </div>

                <ul className="space-y-2.5 mb-6 flex-1">
                  {features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm text-gray-600">
                      <Check className="h-4 w-4 text-green-500 flex-shrink-0 mt-0.5" />
                      {feature}
                    </li>
                  ))}
                </ul>

                {isOwner && (
                  <button
                    onClick={() => checkoutMutation.mutate({ plan: plan.id, interval })}
                    disabled={isCurrent || checkoutMutation.isPending}
                    className={`w-full py-2.5 px-4 rounded-lg text-sm font-medium transition-colors ${
                      isCurrent
                        ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                        : 'bg-indigo-600 text-white hover:bg-indigo-700'
                    }`}
                  >
                    {isCurrent
                      ? 'Current Plan'
                      : checkoutMutation.isPending
                      ? 'Redirecting...'
                      : subscription?.status === 'active'
                      ? 'Switch Plan'
                      : 'Subscribe'}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
