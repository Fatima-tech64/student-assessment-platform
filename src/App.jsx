import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import { AppProvider, useApp } from './context/AppContext'
import AdminLayout from './components/layout/AdminLayout'
import StudentLayout from './components/layout/StudentLayout'
import { ToastHost } from './components/ui'
import Login from './pages/Login'
import Blueprint from './pages/Blueprint'
import NotFound from './pages/NotFound'
import AdminDashboard from './pages/admin/Dashboard'
import LevelRequests from './pages/admin/LevelRequests'
import Students from './pages/admin/Students'
import Levels from './pages/admin/Levels'
import QuestionBank from './pages/admin/QuestionBank'
import Tests from './pages/admin/Tests'
import TestBuilder from './pages/admin/TestBuilder'
import TestDetail from './pages/admin/TestDetail'
import Assignments from './pages/admin/Assignments'
import Reports from './pages/admin/Reports'
import Leaderboard from './pages/admin/Leaderboard'
import Security from './pages/admin/Security'
import Settings from './pages/admin/Settings'
import StudentDashboard from './pages/student/Dashboard'
import MyTests from './pages/student/MyTests'
import Profile from './pages/student/Profile'
import Instructions from './pages/student/Instructions'
import TestStatus from './pages/student/TestStatus'
import TestRunner from './pages/student/TestRunner'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [pathname])
  return null
}

function Protected({ role, children }) {
  const { session, authReady } = useApp()
  if (!authReady) {
    return (
      <div className="auth-boot" role="status" aria-live="polite">
        <div className="auth-boot__inner">
          <span className="spinner" />
          <span>Restoring your secure session…</span>
        </div>
      </div>
    )
  }
  if (!session) return <Navigate to="/login" replace />
  if (session.role !== role) return <Navigate to={session.role === 'admin' ? '/admin' : '/student'} replace />
  return children
}

function AppRoutes() {
  const { toasts, dismissToast } = useApp()
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/blueprint" element={<Blueprint standalone />} />

        <Route
          path="/admin"
          element={
            <Protected role="admin">
              <AdminLayout />
            </Protected>
          }
        >
          <Route index element={<AdminDashboard />} />
          <Route path="level-requests" element={<LevelRequests />} />
          <Route path="students" element={<Students />} />
          <Route path="levels" element={<Levels />} />
          <Route path="questions" element={<QuestionBank />} />
          <Route path="tests" element={<Tests />} />
          <Route path="tests/new" element={<TestBuilder />} />
          <Route path="tests/:testId/edit" element={<TestBuilder />} />
          <Route path="tests/:testId" element={<TestDetail />} />
          <Route path="assignments" element={<Assignments />} />
          <Route path="reports" element={<Reports />} />
          <Route path="leaderboard" element={<Leaderboard />} />
          <Route path="security" element={<Security />} />
          <Route path="settings" element={<Settings />} />
          <Route path="blueprint" element={<Blueprint />} />
        </Route>

        <Route
          path="/student"
          element={
            <Protected role="student">
              <StudentLayout />
            </Protected>
          }
        >
          <Route index element={<StudentDashboard />} />
          <Route path="tests" element={<MyTests />} />
          <Route path="account" element={<Profile />} />
          <Route path="profile" element={<Navigate to="/student/account" replace />} />
          <Route path="results" element={<Navigate to="/student" replace />} />
          <Route path="leaderboard" element={<Navigate to="/student" replace />} />
          <Route path="help" element={<Navigate to="/student" replace />} />
          <Route path="result/:testId" element={<Navigate to="/student" replace />} />
          <Route path="instructions/:testId" element={<Instructions />} />
          <Route path="tests/:testId/status" element={<TestStatus />} />
        </Route>

        <Route
          path="/student/attempt/:testId"
          element={
            <Protected role="student">
              <TestRunner />
            </Protected>
          }
        />

        <Route path="*" element={<NotFound />} />
      </Routes>
      <ToastHost toasts={toasts} onDismiss={dismissToast} />
    </>
  )
}

export default function App() {
  return (
    <AppProvider>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </AppProvider>
  )
}
