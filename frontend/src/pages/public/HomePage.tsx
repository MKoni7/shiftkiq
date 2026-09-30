import { Link } from 'react-router-dom'
import { Zap, Calendar, Users, Clock, Shield, BarChart3, ArrowRight, CheckCircle2, Smartphone } from 'lucide-react'

const APP_STORE_URL = 'https://apps.apple.com/us/app/shiftkiq-work-scheduler/id6762164294'

const features = [
  {
    icon: Calendar,
    title: 'Smart Scheduling',
    desc: 'AI-powered algorithms build optimal schedules in seconds, balancing coverage needs with worker preferences.',
  },
  {
    icon: Users,
    title: 'Team Management',
    desc: 'Manage worker types, track availability, and handle time-off requests — all in one place.',
  },
  {
    icon: Clock,
    title: 'Real-Time Updates',
    desc: 'Instant shift notifications, swap requests, and schedule changes pushed to every team member.',
  },
  {
    icon: Shield,
    title: 'Role-Based Access',
    desc: 'Separate portals for managers and workers with appropriate permissions and views.',
  },
  {
    icon: BarChart3,
    title: 'Reports & Insights',
    desc: 'Track hours, coverage gaps, and scheduling efficiency with built-in analytics.',
  },
  {
    icon: Zap,
    title: 'Shift Templates',
    desc: 'Save and reuse common shift patterns. Build recurring schedules with a single click.',
  },
]

const stats = [
  { value: '90%', label: 'Less Time Scheduling' },
  { value: '1-Click', label: 'Schedule Generation' },
  { value: '24/7', label: 'Shift Coverage' },
  { value: '∞', label: 'Team Sizes Supported' },
]

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-brand-50 via-white to-brand-50/30" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 lg:py-32">
          <div className="max-w-3xl mx-auto text-center">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-slate-900 leading-tight mb-6">
              Smart scheduling<br />
              <span className="text-brand-600">for modern teams.</span>
            </h1>
            <p className="text-lg sm:text-xl text-slate-600 mb-10 max-w-2xl mx-auto leading-relaxed">
              Stop spending hours on spreadsheets. Shiftkiq uses intelligent algorithms to build fair, efficient schedules
              that keep your team happy and your shifts covered.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <a
                href={APP_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-3 px-8 py-3.5 bg-slate-900 text-white font-semibold rounded-xl hover:bg-slate-800 transition-colors shadow-lg shadow-slate-900/30 text-base"
              >
                <Smartphone size={20} />
                Download on the App Store
              </a>
              <Link to="/register" className="btn-secondary px-8 py-3 text-base rounded-xl">
                Use Web App
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* App Banner */}
      <section className="bg-slate-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="flex items-center gap-5">
              <div className="w-16 h-16 bg-brand-600 rounded-2xl flex items-center justify-center flex-shrink-0 shadow-lg">
                <Smartphone size={30} className="text-white" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-brand-400 mb-1">Native iOS App</p>
                <h2 className="text-2xl font-bold">Shiftkiq Work Scheduler</h2>
                <p className="text-slate-400 text-sm mt-1">The fastest way to manage your shifts — available free on the App Store.</p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row items-center gap-4 flex-shrink-0">
              <div className="text-center sm:text-right text-slate-400 text-sm">
                <div className="flex items-center gap-1 justify-center sm:justify-end mb-0.5">
                  {[...Array(5)].map((_, i) => (
                    <svg key={i} className="w-4 h-4 text-yellow-400 fill-current" viewBox="0 0 20 20"><path d="M10 15l-5.878 3.09 1.123-6.545L.489 6.91l6.572-.955L10 0l2.939 5.955 6.572.955-4.756 4.635 1.123 6.545z" /></svg>
                  ))}
                </div>
                <span>Rated on the App Store</span>
              </div>
              <a
                href={APP_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 px-7 py-3.5 bg-brand-600 hover:bg-brand-700 text-white font-semibold rounded-xl transition-colors shadow-lg shadow-brand-600/40 whitespace-nowrap"
              >
                <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" xmlns="http://www.w3.org/2000/svg"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/></svg>
                Download Free on App Store
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="border-t border-slate-200 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {stats.map(s => (
              <div key={s.label} className="text-center">
                <div className="text-3xl sm:text-4xl font-bold text-brand-600">{s.value}</div>
                <div className="text-sm text-slate-500 mt-1">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-20 lg:py-28">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-slate-900 mb-4">
              Everything you need to manage schedules
            </h2>
            <p className="text-lg text-slate-600 max-w-2xl mx-auto">
              From availability tracking to automated shift assignment — Shiftkiq handles the complexity so you don't have to.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {features.map(f => (
              <div key={f.title} className="card p-6 hover:shadow-md transition-shadow">
                <div className="w-11 h-11 bg-brand-100 rounded-xl flex items-center justify-center mb-4">
                  <f.icon size={22} className="text-brand-600" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900 mb-2">{f.title}</h3>
                <p className="text-slate-600 text-sm leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-20 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-slate-900 mb-4">
              Up and running in minutes
            </h2>
            <p className="text-lg text-slate-600 max-w-2xl mx-auto">
              Three simple steps to transform your scheduling workflow.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {[
              { step: '1', title: 'Create Your Org', desc: 'Sign up, name your organization, and invite your team with a simple invite code.' },
              { step: '2', title: 'Set Availability', desc: 'Workers submit their availability and preferences. Managers define shift requirements.' },
              { step: '3', title: 'Generate Schedules', desc: 'Hit generate and let our algorithms build the optimal schedule. Review, tweak, and publish.' },
            ].map(s => (
              <div key={s.step} className="text-center">
                <div className="w-14 h-14 bg-brand-600 text-white rounded-2xl flex items-center justify-center text-2xl font-bold mx-auto mb-4">
                  {s.step}
                </div>
                <h3 className="text-lg font-semibold text-slate-900 mb-2">{s.title}</h3>
                <p className="text-slate-600 text-sm leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Manager & Worker Portals */}
      <section className="py-20 lg:py-28">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <h2 className="text-3xl sm:text-4xl font-bold text-slate-900 mb-6">
                Two portals,<br />one platform.
              </h2>
              <p className="text-lg text-slate-600 mb-8 leading-relaxed">
                Managers get powerful scheduling tools. Workers get a simple, intuitive experience to view shifts, submit availability, and request time off.
              </p>
              <div className="space-y-4">
                {[
                  'Manager dashboard with drag-and-drop scheduling',
                  'Worker portal with personal schedule & shift swaps',
                  'Time-off requests with approval workflow',
                  'Real-time notifications for schedule changes',
                  'Holiday management & shift templates',
                  'Mobile-friendly for on-the-go access',
                ].map(item => (
                  <div key={item} className="flex items-start gap-3">
                    <CheckCircle2 size={20} className="text-green-500 mt-0.5 flex-shrink-0" />
                    <span className="text-slate-700">{item}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-gradient-to-br from-brand-600 to-brand-800 rounded-2xl p-8 lg:p-12 text-white">
              <h3 className="text-2xl font-bold mb-6">Built for teams of all sizes</h3>
              <div className="space-y-4 text-brand-100">
                <p>Whether you manage a café with 5 baristas or a hospital with 500 nurses, Shiftkiq scales to match your needs.</p>
                <p>Our scheduling algorithms consider worker preferences, certifications, labor regulations, and coverage requirements to produce optimal schedules every time.</p>
              </div>
              <Link to="/register" className="inline-flex items-center gap-2 mt-8 px-6 py-3 bg-white text-brand-700 font-semibold rounded-xl hover:bg-brand-50 transition-colors">
                Try it free <ArrowRight size={18} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-brand-600">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">
            Ready to simplify your scheduling?
          </h2>
          <p className="text-brand-200 text-lg mb-8 max-w-2xl mx-auto">
            Join teams who have replaced spreadsheets and sticky notes with intelligent, automated scheduling.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <a
              href={APP_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 px-8 py-3 bg-white text-slate-900 font-semibold rounded-xl hover:bg-slate-100 transition-colors shadow-lg"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" xmlns="http://www.w3.org/2000/svg"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/></svg>
              Download on App Store
            </a>
            <Link to="/register" className="inline-flex items-center gap-2 px-8 py-3 border-2 border-white/30 text-white font-semibold rounded-xl hover:bg-white/10 transition-colors">
              Use Web App <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}
