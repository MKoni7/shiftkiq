import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Zap, ArrowRight } from 'lucide-react'

const plans = [
  {
    id: 'standard',
    name: 'Standard',
    desc: 'For growing teams that need smart scheduling.',
    monthlyPrice: 79,
    yearlyPrice: 790,
    features: [
      'Up to 100 employees',
      'AI-powered auto-scheduling',
      'Shift swaps & time off management',
      'Worker availability tracking',
      'Shift templates',
      'Mobile-friendly worker portal',
      'Push notifications',
      'Priority email support',
    ],
    cta: 'Start Free Trial',
    popular: true,
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    desc: 'For large organizations with advanced needs.',
    monthlyPrice: 199,
    yearlyPrice: 1990,
    features: [
      'Unlimited employees',
      'AI-powered auto-scheduling',
      'Shift swaps & time off management',
      'Worker availability tracking',
      'Shift templates',
      'Mobile-friendly worker portal',
      'Push notifications',
      'Dedicated account support',
      'API access',
      'Custom integrations',
      'Advanced reporting',
    ],
    cta: 'Start Free Trial',
    popular: false,
  },
]

const faqs = [
  {
    q: 'Is there a free trial?',
    a: 'Yes — every plan includes a 14-day free trial. No credit card required to get started.',
  },
  {
    q: 'Can I change plans later?',
    a: 'Absolutely. You can upgrade or downgrade your plan at any time from your subscription settings.',
  },
  {
    q: 'What happens when my trial ends?',
    a: 'You\'ll be prompted to choose a plan. Your data is preserved, so you can pick up right where you left off.',
  },
  {
    q: 'Do workers need their own accounts?',
    a: 'Workers create free accounts using your organization\'s invite code. Only the organization subscription counts.',
  },
  {
    q: 'Is there a discount for annual billing?',
    a: 'Yes — annual plans save you roughly 17% compared to monthly billing.',
  },
  {
    q: 'Can I cancel at any time?',
    a: 'Yes. There are no long-term contracts. Cancel anytime from your billing portal.',
  },
]

export default function PricingPage() {
  const [annual, setAnnual] = useState(false)

  return (
    <>
      {/* Hero */}
      <section className="bg-gradient-to-br from-brand-50 via-white to-white py-20 lg:py-28">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-100 text-brand-700 text-sm font-medium mb-6">
            <Zap size={14} />
            Simple Pricing
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold text-slate-900 mb-4">
            Plans that grow with your team
          </h1>
          <p className="text-lg text-slate-600 max-w-2xl mx-auto mb-10">
            Start with a free trial. No credit card required. Upgrade when you're ready.
          </p>

          {/* Toggle */}
          <div className="inline-flex items-center gap-3 bg-slate-100 rounded-full p-1">
            <button
              onClick={() => setAnnual(false)}
              className={`px-5 py-2 rounded-full text-sm font-medium transition-colors ${!annual ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              Monthly
            </button>
            <button
              onClick={() => setAnnual(true)}
              className={`px-5 py-2 rounded-full text-sm font-medium transition-colors ${annual ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              Annual <span className="text-green-600 ml-1">Save 17%</span>
            </button>
          </div>
        </div>
      </section>

      {/* Plan cards */}
      <section className="-mt-4 pb-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-2 gap-8">
            {plans.map(plan => (
              <div
                key={plan.id}
                className={`card p-8 relative ${plan.popular ? 'ring-2 ring-brand-600' : ''}`}
              >
                {plan.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 bg-brand-600 text-white text-xs font-semibold rounded-full">
                    Most Popular
                  </div>
                )}
                <h3 className="text-xl font-bold text-slate-900">{plan.name}</h3>
                <p className="text-slate-500 text-sm mt-1">{plan.desc}</p>
                <div className="mt-6 mb-8">
                  <span className="text-4xl font-bold text-slate-900">
                    ${annual ? plan.yearlyPrice : plan.monthlyPrice}
                  </span>
                  <span className="text-slate-500 ml-1">
                    /{annual ? 'year' : 'month'}
                  </span>
                </div>
                <Link
                  to="/register"
                  className={`w-full justify-center py-3 rounded-xl font-semibold inline-flex items-center gap-2 transition-colors ${
                    plan.popular
                      ? 'bg-brand-600 text-white hover:bg-brand-700'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {plan.cta} <ArrowRight size={16} />
                </Link>
                <ul className="mt-8 space-y-3">
                  {plan.features.map(f => (
                    <li key={f} className="flex items-start gap-3 text-sm text-slate-700">
                      <Check size={16} className="text-green-500 mt-0.5 flex-shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-20 bg-slate-50">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-slate-900 text-center mb-12">Frequently asked questions</h2>
          <div className="space-y-6">
            {faqs.map(f => (
              <div key={f.q} className="card p-6">
                <h3 className="font-semibold text-slate-900 mb-2">{f.q}</h3>
                <p className="text-slate-600 text-sm leading-relaxed">{f.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-brand-600">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold text-white mb-4">Start scheduling smarter today.</h2>
          <p className="text-brand-200 text-lg mb-8">
            14-day free trial. No credit card required.
          </p>
          <Link to="/register" className="inline-flex items-center gap-2 px-8 py-3 bg-white text-brand-700 font-semibold rounded-xl hover:bg-brand-50 transition-colors shadow-lg">
            Get Started Free <ArrowRight size={18} />
          </Link>
        </div>
      </section>
    </>
  )
}
