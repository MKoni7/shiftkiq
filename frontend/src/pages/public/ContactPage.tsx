import { useState } from 'react'
import { Zap, Mail, MapPin, Send, CheckCircle2 } from 'lucide-react'

export default function ContactPage() {
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    // Simulate sending — in production, wire this to a backend endpoint or email service
    setTimeout(() => {
      setLoading(false)
      setSubmitted(true)
    }, 800)
  }

  return (
    <>
      {/* Hero */}
      <section className="bg-gradient-to-br from-brand-50 via-white to-white py-20 lg:py-28">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-100 text-brand-700 text-sm font-medium mb-6">
              <Zap size={14} />
              Get in Touch
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold text-slate-900 leading-tight mb-6">
              We'd love to<br />hear from you.
            </h1>
            <p className="text-lg text-slate-600 leading-relaxed">
              Have a question about Shiftkiq? Need help getting started? Want to discuss enterprise options?
              Drop us a line and we'll get back to you as soon as possible.
            </p>
          </div>
        </div>
      </section>

      {/* Content */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-3 gap-12">
            {/* Contact info */}
            <div className="space-y-8">
              <div>
                <h2 className="text-2xl font-bold text-slate-900 mb-6">Contact Info</h2>
                <div className="space-y-6">
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 bg-brand-100 rounded-xl flex items-center justify-center flex-shrink-0">
                      <Mail size={18} className="text-brand-600" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-900 text-sm">Email</h3>
                      <a href="mailto:support@shiftkiq.com" className="text-brand-600 hover:underline text-sm">
                        support@shiftkiq.com
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 bg-brand-100 rounded-xl flex items-center justify-center flex-shrink-0">
                      <MapPin size={18} className="text-brand-600" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-900 text-sm">Location</h3>
                      <p className="text-slate-600 text-sm">Remote-first company</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="card p-6 bg-slate-50">
                <h3 className="font-semibold text-slate-900 mb-2">Looking for support?</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  If you're an existing customer, you can also reach us through the in-app messages feature in your dashboard.
                </p>
              </div>
            </div>

            {/* Contact form */}
            <div className="lg:col-span-2">
              {submitted ? (
                <div className="card p-12 text-center">
                  <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
                    <CheckCircle2 size={32} className="text-green-600" />
                  </div>
                  <h2 className="text-2xl font-bold text-slate-900 mb-3">Message sent!</h2>
                  <p className="text-slate-600 max-w-md mx-auto">
                    Thanks for reaching out. We'll get back to you within 24 hours.
                  </p>
                  <button
                    onClick={() => { setSubmitted(false); setForm({ name: '', email: '', subject: '', message: '' }) }}
                    className="btn-secondary mt-6"
                  >
                    Send another message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="card p-8 space-y-6">
                  <h2 className="text-xl font-bold text-slate-900">Send us a message</h2>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="label">Name</label>
                      <input
                        type="text"
                        required
                        className="input"
                        placeholder="Your name"
                        value={form.name}
                        onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="label">Email</label>
                      <input
                        type="email"
                        required
                        className="input"
                        placeholder="you@example.com"
                        value={form.email}
                        onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="label">Subject</label>
                    <select
                      className="input"
                      required
                      value={form.subject}
                      onChange={e => setForm(f => ({ ...f, subject: e.target.value }))}
                    >
                      <option value="">Select a topic</option>
                      <option value="general">General Inquiry</option>
                      <option value="sales">Sales & Pricing</option>
                      <option value="support">Technical Support</option>
                      <option value="enterprise">Enterprise Plan</option>
                      <option value="feedback">Feedback</option>
                    </select>
                  </div>

                  <div>
                    <label className="label">Message</label>
                    <textarea
                      required
                      rows={5}
                      className="input resize-none"
                      placeholder="How can we help?"
                      value={form.message}
                      onChange={e => setForm(f => ({ ...f, message: e.target.value }))}
                    />
                  </div>

                  <button type="submit" disabled={loading} className="btn-primary px-6 py-2.5">
                    {loading ? 'Sending…' : <>Send Message <Send size={16} /></>}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
