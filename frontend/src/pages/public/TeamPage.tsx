import { Link } from 'react-router-dom'
import { ArrowRight, Code, TrendingUp } from 'lucide-react'

const team = [
  {
    name: 'Fuad Mefleh',
    role: 'CEO / CTO',
    what: 'Leads engineering and product architecture. Builds and maintains the backend, frontend, and iOS apps.',
    icon: Code,
  },
  {
    name: 'Mohammed Alkouni',
    role: 'CMO',
    what: 'Heads up sales, marketing, and product development. Drives the roadmap and keeps things customer-focused.',
    icon: TrendingUp,
  },
]

export default function TeamPage() {
  return (
    <>
      {/* Header */}
      <section className="bg-gradient-to-br from-brand-50 via-white to-white py-20 lg:py-28">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 className="text-4xl sm:text-5xl font-bold text-slate-900 mb-4">
            The team behind Shiftkiq
          </h1>
          <p className="text-lg text-slate-600 max-w-2xl mx-auto">
            Two people building the scheduling tool we wished existed.
          </p>
        </div>
      </section>

      {/* Team cards */}
      <section className="py-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid sm:grid-cols-2 gap-8">
            {team.map(person => (
              <div key={person.name} className="card p-8 text-center">
                <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-brand-50 text-brand-600 mb-5">
                  <person.icon size={28} />
                </div>
                <h3 className="text-xl font-bold text-slate-900">{person.name}</h3>
                <p className="text-brand-600 font-medium text-sm mt-1">{person.role}</p>
                <p className="text-slate-600 text-sm mt-4 leading-relaxed">{person.what}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Short blurb */}
      <section className="pb-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-slate-50 rounded-2xl p-8 lg:p-12 text-center">
            <h2 className="text-2xl font-bold text-slate-900 mb-4">Small team, real product</h2>
            <p className="text-slate-600 leading-relaxed max-w-xl mx-auto">
              We're a two-person company that builds, ships, and supports Shiftkiq ourselves.
              No middle management, no layers — just direct lines between the people building the product
              and the people using it.
            </p>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-brand-600">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold text-white mb-4">Want to get in touch?</h2>
          <p className="text-brand-200 text-lg mb-8">
            We read every message. Reach out anytime.
          </p>
          <Link to="/contact" className="inline-flex items-center gap-2 px-8 py-3 bg-white text-brand-700 font-semibold rounded-xl hover:bg-brand-50 transition-colors shadow-lg">
            Contact Us <ArrowRight size={18} />
          </Link>
        </div>
      </section>
    </>
  )
}
