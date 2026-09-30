import api from '../lib/axios'
import type { Subscription, SubscriptionPlan } from '../types'

export const getSubscription = () =>
  api.get<Subscription>('/subscription').then(r => r.data)

export const getPlans = () =>
  api.get<{ plans: SubscriptionPlan[] }>('/subscription/plans').then(r => r.data)

export const createCheckout = (plan: string, interval: 'monthly' | 'yearly') =>
  api.post<{ checkout_url: string }>('/subscription/checkout', { plan, interval }).then(r => r.data)

export const createPortalSession = () =>
  api.post<{ portal_url: string }>('/subscription/portal').then(r => r.data)
