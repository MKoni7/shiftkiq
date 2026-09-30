import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-3xl mx-auto px-4 py-12">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-brand-600 hover:text-brand-700 mb-8">
          <ArrowLeft size={14} /> Back to Shiftkiq
        </Link>

        <h1 className="text-3xl font-bold text-slate-900 mb-2">Privacy Policy</h1>
        <p className="text-sm text-slate-500 mb-10">Last updated: April 15, 2026</p>

        <div className="prose prose-slate max-w-none space-y-8">
          <section>
            <h2 className="text-xl font-semibold text-slate-800">1. Introduction</h2>
            <p className="text-slate-600 leading-relaxed">
              Shiftkiq ("we", "our", or "us") operates the Shiftkiq Scheduler platform, including the website at shiftkiq.com and the Shiftkiq Scheduler mobile application (collectively, the "Service"). This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our Service.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-800">2. Information We Collect</h2>
            <h3 className="text-lg font-medium text-slate-700 mt-4">Account Information</h3>
            <p className="text-slate-600 leading-relaxed">
              When you create an account, we collect your name, email address, and role within your organization. Managers who register an organization also provide an organization name.
            </p>

            <h3 className="text-lg font-medium text-slate-700 mt-4">Scheduling Data</h3>
            <p className="text-slate-600 leading-relaxed">
              To provide the scheduling service, we collect and store work schedules, shift assignments, availability preferences, time-off requests, shift swap requests, and related scheduling information you enter into the platform.
            </p>

            <h3 className="text-lg font-medium text-slate-700 mt-4">Usage Data</h3>
            <p className="text-slate-600 leading-relaxed">
              We automatically collect certain information when you access the Service, including device type, operating system, browser type, IP address, and general interaction data to help us improve the Service.
            </p>

            <h3 className="text-lg font-medium text-slate-700 mt-4">Push Notifications</h3>
            <p className="text-slate-600 leading-relaxed">
              If you opt in to push notifications, we collect your device token to deliver schedule updates, shift alerts, and other notifications. You can disable push notifications at any time through your device settings.
            </p>

            <h3 className="text-lg font-medium text-slate-700 mt-4">Payment Information</h3>
            <p className="text-slate-600 leading-relaxed">
              Subscription payments are processed by Stripe. We do not store your credit card number or full payment details on our servers. We receive only a customer identifier and subscription status from Stripe to manage your account. Please review{' '}
              <a href="https://stripe.com/privacy" target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline">
                Stripe's Privacy Policy
              </a>{' '}
              for details on how they handle your payment information.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-800">3. How We Use Your Information</h2>
            <ul className="list-disc pl-5 text-slate-600 space-y-2">
              <li>Provide, operate, and maintain the scheduling platform</li>
              <li>Process shift assignments, availability, time-off requests, and shift swaps</li>
              <li>Send push notifications and in-app messages related to your schedule</li>
              <li>Process subscription payments and manage billing</li>
              <li>Improve and optimize the Service</li>
              <li>Respond to support requests and communicate with you</li>
              <li>Detect, prevent, and address technical issues or security threats</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-800">4. Data Sharing and Disclosure</h2>
            <p className="text-slate-600 leading-relaxed">
              We do not sell your personal information. We may share your information in the following limited circumstances:
            </p>
            <ul className="list-disc pl-5 text-slate-600 space-y-2 mt-3">
              <li><strong>Within your organization:</strong> Your name, role, availability, and shift assignments are visible to managers and coworkers in your organization as necessary for scheduling.</li>
              <li><strong>Service providers:</strong> We use third-party services including Stripe (payments) and cloud hosting providers that process data on our behalf under strict confidentiality agreements.</li>
              <li><strong>Legal requirements:</strong> We may disclose information if required by law, regulation, legal process, or governmental request.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-800">5. Data Retention</h2>
            <p className="text-slate-600 leading-relaxed">
              We retain your account data for as long as your account is active or as needed to provide the Service. Scheduling data (shifts, availability, time-off records) is retained for the duration of your organization's subscription. If you or your organization deletes an account, we will remove your personal data within 30 days, except where retention is required by law.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-800">6. Data Security</h2>
            <p className="text-slate-600 leading-relaxed">
              We implement industry-standard security measures to protect your data, including encrypted data transmission (TLS/SSL), secure password hashing, and access controls. However, no method of electronic storage or transmission is 100% secure, and we cannot guarantee absolute security.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-800">7. Your Rights</h2>
            <p className="text-slate-600 leading-relaxed">
              Depending on your location, you may have the right to:
            </p>
            <ul className="list-disc pl-5 text-slate-600 space-y-2 mt-3">
              <li>Access the personal data we hold about you</li>
              <li>Request correction of inaccurate data</li>
              <li>Request deletion of your data</li>
              <li>Object to or restrict processing of your data</li>
              <li>Request a portable copy of your data</li>
            </ul>
            <p className="text-slate-600 leading-relaxed mt-3">
              To exercise any of these rights, contact us at <a href="mailto:privacy@shiftkiq.com" className="text-brand-600 hover:underline">privacy@shiftkiq.com</a>.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-800">8. Children's Privacy</h2>
            <p className="text-slate-600 leading-relaxed">
              The Service is not intended for individuals under the age of 16. We do not knowingly collect personal information from children. If we become aware that we have collected data from a child, we will take steps to delete it promptly.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-800">9. Changes to This Policy</h2>
            <p className="text-slate-600 leading-relaxed">
              We may update this Privacy Policy from time to time. We will notify you of material changes by posting the updated policy on this page and updating the "Last updated" date. Your continued use of the Service after changes constitutes acceptance of the revised policy.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-800">10. Contact Us</h2>
            <p className="text-slate-600 leading-relaxed">
              If you have questions or concerns about this Privacy Policy, please contact us at:
            </p>
            <p className="text-slate-600 mt-2">
              <strong>Email:</strong>{' '}
              <a href="mailto:privacy@shiftkiq.com" className="text-brand-600 hover:underline">privacy@shiftkiq.com</a>
            </p>
            <p className="text-slate-600">
              <strong>Website:</strong>{' '}
              <a href="https://shiftkiq.com" className="text-brand-600 hover:underline">shiftkiq.com</a>
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
