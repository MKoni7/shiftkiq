import { Link } from 'react-router-dom'
import { Zap, Target, Heart, Shield, ArrowRight } from 'lucide-react'

const values = [
  {
    icon: Target,
    title: 'Simplicity First',
    desc: 'Scheduling shouldn\'t require a training manual. We build intuitive tools that teams can adopt in minutes, not weeks.',
  },
  {
    icon: Heart,
    title: 'Fairness Matters',
    desc: 'Our algorithms don\'t play favorites. Every worker\'s preferences and availability are weighted equally to produce balanced schedules.',
  },
  {
    icon: Shield,
    title: 'Reliability',
    desc: 'Your team depends on their schedules. We maintain high uptime and deliver consistent, trustworthy results every time.',
  },
]

export default function AboutPage() {
  return (
    <>
      {/* Hero */}
      <section className="bg-gradient-to-br from-brand-50 via-white to-white py-20 lg:py-28">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-100 text-brand-700 text-sm font-medium mb-6">
              <Zap size={14} />
              About Shiftkiq
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold text-slate-900 leading-tight mb-6">
              We believe scheduling<br />should be effortless.
            </h1>
            <p className="text-lg text-slate-600 leading-relaxed">
              Shiftkiq was built by people who understand the pain of manual scheduling. We've experienced the
              late nights spent rearranging spreadsheets, the phone calls to cover last-minute gaps, and the
              impossible task of keeping everyone happy. So we built something better.
            </p>
          </div>
        </div>
      </section>

      {/* Story */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-16 items-center">
            <div>
              <h2 className="text-3xl font-bold text-slate-900 mb-6">Our Story</h2>
              <div className="space-y-4 text-slate-600 leading-relaxed">
                <p>
                  Shiftkiq started with a simple observation: scheduling is one of the most time-consuming
                  tasks for managers, yet the tools available were either overly complex enterprise software
                  or inadequate spreadsheets.
                </p>
                <p>
                  We set out to create a platform that combines the power of AI-driven scheduling algorithms
                  with an interface simple enough for anyone to use. The result is a system that generates
                  optimized schedules in seconds while respecting worker availability, preferences, and
                  labor requirements.
                </p>
                <p>
                  Today, Shiftkiq helps teams across industries — from retail and hospitality to healthcare
                  and logistics — reclaim hours every week and reduce scheduling conflicts.
                </p>
              </div>
            </div>

            <div className="bg-slate-900 rounded-2xl p-8 lg:p-12">
              <h3 className="text-2xl font-bold text-white mb-8">By the numbers</h3>
              <div className="grid grid-cols-2 gap-8">
                {[
                  { val: '90%', label: 'Less time scheduling' },
                  { val: '1-Click', label: 'Schedule generation' },
                  { val: '3', label: 'Platforms (Web, iOS, API)' },
                  { val: '24/7', label: 'Coverage support' },
                ].map(s => (
                  <div key={s.label}>
                    <div className="text-3xl font-bold text-brand-400">{s.val}</div>
                    <div className="text-sm text-slate-400 mt-1">{s.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="py-20 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-slate-900 mb-4">What drives us</h2>
            <p className="text-lg text-slate-600 max-w-2xl mx-auto">
              The principles that guide every feature we build and every decision we make.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {values.map(v => (
              <div key={v.title} className="card p-8 text-center">
                <div className="w-14 h-14 bg-brand-100 rounded-2xl flex items-center justify-center mx-auto mb-5">
                  <v.icon size={26} className="text-brand-600" />
                </div>
                <h3 className="text-xl font-semibold text-slate-900 mb-3">{v.title}</h3>
                <p className="text-slate-600 leading-relaxed">{v.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Capabilities */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center">
            <h2 className="text-3xl font-bold text-slate-900 mb-6">What Shiftkiq does</h2>
            <div className="text-left space-y-6 text-slate-600 leading-relaxed">
              <div className="card p-6">
                <h3 className="font-semibold text-slate-900 mb-2">Automated Schedule Generation</h3>
                <p>Generate complete, optimized schedules with a single click. Our AI considers worker preferences, availability, and coverage requirements to build fair rosters instantly.</p>
              </div>
              <div className="card p-6">
                <h3 className="font-semibold text-slate-900 mb-2">Availability & Time Off</h3>
                <p>Workers set weekly availability templates and submit time-off requests. Managers approve or deny requests, and the scheduler automatically accounts for them.</p>
              </div>
              <div className="card p-6">
                <h3 className="font-semibold text-slate-900 mb-2">Shift Swaps & Open Shifts</h3>
                <p>Enable shift swapping between qualified workers with manager oversight. Post open shifts for workers to claim, reducing no-shows and gaps.</p>
              </div>
              <div className="card p-6">
                <h3 className="font-semibold text-slate-900 mb-2">Multi-Platform Access</h3>
                <p>Access schedules from any device. Web dashboard for managers, mobile-optimized views for workers, and a native iOS app for on-the-go access.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-brand-600">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold text-white mb-4">Join us in rethinking scheduling.</h2>
          <p className="text-brand-200 text-lg mb-8">
            Start your free trial and see why teams love Shiftkiq.
          </p>
          <Link to="/register" className="inline-flex items-center gap-2 px-8 py-3 bg-white text-brand-700 font-semibold rounded-xl hover:bg-brand-50 transition-colors shadow-lg">
            Get Started Free <ArrowRight size={18} />
          </Link>
        </div>
      </section>
    </>
  )
}
