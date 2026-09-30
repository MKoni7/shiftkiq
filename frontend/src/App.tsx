import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from './store/authStore'
import ImpersonationBanner from './components/common/ImpersonationBanner'
import TutorialOverlay from './components/tutorial/TutorialOverlay'
import TutorialWelcome from './components/tutorial/TutorialWelcome'

// Auth
import LoginPage from './pages/auth/LoginPage'
import RegisterPage from './pages/auth/RegisterPage'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage'
import ResetPasswordPage from './pages/auth/ResetPasswordPage'

// Layouts
import PublicLayout from './components/layout/PublicLayout'
import ManagerLayout from './components/layout/ManagerLayout'
import WorkerLayout from './components/layout/WorkerLayout'
import AdminLayout from './components/layout/AdminLayout'

// Public pages
import HomePage from './pages/public/HomePage'
import AboutPage from './pages/public/AboutPage'
import PricingPage from './pages/public/PricingPage'
import ContactPage from './pages/public/ContactPage'
import TeamPage from './pages/public/TeamPage'

// Manager pages
import ManagerDashboard from './pages/manager/ManagerDashboard'
import ScheduleBuilder from './pages/manager/ScheduleBuilder'
import AlgorithmPanel from './pages/manager/AlgorithmPanel'
import Employees from './pages/manager/Employees'
import WorkerTypes from './pages/manager/WorkerTypes'
import TimeOffManager from './pages/manager/TimeOffManager'
import ShiftSwapManager from './pages/manager/ShiftSwapManager'
import ShiftTemplates from './pages/manager/ShiftTemplates'
import Reports from './pages/manager/Reports'
import TeamAvailability from './pages/manager/TeamAvailability'
import ActivityLog from './pages/manager/ActivityLog'
import Holidays from './pages/manager/Holidays'
import CustomRoles from './pages/manager/CustomRoles'
import SchedulingRules from './pages/manager/SchedulingRules'
import ManagerNewsFeed from './pages/manager/NewsFeed'
import Timesheet from './pages/manager/Timesheet'

// Worker pages
import WorkerDashboard from './pages/worker/WorkerDashboard'
import MySchedule from './pages/worker/MySchedule'
import AvailabilityPage from './pages/worker/AvailabilityPage'
import OpenShifts from './pages/worker/OpenShifts'
import TimeOffWorker from './pages/worker/TimeOffWorker'
import SwapRequests from './pages/worker/SwapRequests'
import WorkerNewsFeed from './pages/worker/NewsFeed'
import WorkerTimeClock from './pages/worker/TimeClock'

// Admin pages
import AdminDashboard from './pages/admin/AdminDashboard'
import Organizations from './pages/admin/Organizations'
import OrgDetail from './pages/admin/OrgDetail'
import Admins from './pages/admin/Admins'
import AdminAuditLogs from './pages/admin/AuditLogs'
import AdminAnnouncements from './pages/admin/Announcements'
import AdminUserSearch from './pages/admin/UserSearch'

// Shared pages
import ProfilePage from './pages/common/ProfilePage'
import MessagesPage from './pages/common/MessagesPage'
import PrivacyPolicyPage from './pages/common/PrivacyPolicyPage'
import SubscriptionPage from './pages/manager/SubscriptionPage'

function ProtectedRoute({ children, role }: { children: React.ReactNode; role?: string | string[] }) {
  const { user } = useAuthStore()
  if (!user) return <Navigate to="/login" replace />
  if (role) {
    const allowed = Array.isArray(role) ? role : [role]
    if (!allowed.includes(user.role)) {
      const home = user.role === 'admin' ? '/admin/dashboard' : (user.role === 'manager' || user.role === 'owner') ? '/manager/dashboard' : '/worker/dashboard'
      return <Navigate to={home} replace />
    }
  }
  return <>{children}</>
}

export default function App() {
  const { user, isImpersonating } = useAuthStore()

  return (
    <>
      <ImpersonationBanner />
      <TutorialOverlay />
      <TutorialWelcome />
      <div className={isImpersonating ? 'pt-10' : ''}>
      <Routes>
      {/* Public marketing pages */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={user
          ? <Navigate to={user.role === 'admin' ? '/admin/dashboard' : (user.role === 'manager' || user.role === 'owner') ? '/manager/dashboard' : '/worker/dashboard'} replace />
          : <HomePage />
        } />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/team" element={<TeamPage />} />
        <Route path="/privacy" element={<PrivacyPolicyPage />} />
      </Route>

      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* Manager Portal */}
      <Route
        path="/manager"
        element={
          <ProtectedRoute role={["manager", "owner"]}>
            <ManagerLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<ManagerDashboard />} />
        <Route path="schedule" element={<ScheduleBuilder />} />
        <Route path="algorithm" element={<Navigate to="../schedule" replace />} />
        <Route path="employees" element={<Employees />} />
        <Route path="worker-types" element={<WorkerTypes />} />
        <Route path="availability" element={<TeamAvailability />} />
        <Route path="time-off" element={<TimeOffManager />} />
        <Route path="shift-swaps" element={<ShiftSwapManager />} />
        <Route path="templates" element={<ShiftTemplates />} />
        <Route path="holidays" element={<Holidays />} />
        <Route path="roles" element={<CustomRoles />} />
        <Route path="rules" element={<SchedulingRules />} />
        <Route path="news" element={<ManagerNewsFeed />} />
        <Route path="reports" element={<Reports />} />
        <Route path="activity" element={<ActivityLog />} />
        <Route path="subscription" element={<SubscriptionPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="messages" element={<MessagesPage />} />
        <Route path="time-clock" element={<Timesheet />} />
      </Route>

      {/* Worker Portal */}
      <Route
        path="/worker"
        element={
          <ProtectedRoute>
            <WorkerLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<WorkerDashboard />} />
        <Route path="schedule" element={<MySchedule />} />
        <Route path="availability" element={<AvailabilityPage />} />
        <Route path="open-shifts" element={<OpenShifts />} />
        <Route path="time-off" element={<TimeOffWorker />} />
        <Route path="swaps" element={<SwapRequests />} />
        <Route path="news" element={<WorkerNewsFeed />} />
        <Route path="time-clock" element={<WorkerTimeClock />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="messages" element={<MessagesPage />} />
      </Route>

      {/* Admin Portal */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute role="admin">
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<AdminDashboard />} />
        <Route path="organizations" element={<Organizations />} />
        <Route path="organizations/:orgId" element={<OrgDetail />} />
        <Route path="users" element={<AdminUserSearch />} />
        <Route path="admins" element={<Admins />} />
        <Route path="audit" element={<AdminAuditLogs />} />
        <Route path="announcements" element={<AdminAnnouncements />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="messages" element={<MessagesPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </div>
    </>
  )
}
