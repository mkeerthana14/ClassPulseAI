import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import DashboardLayout from './layouts/DashboardLayout'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import DashboardPage from './pages/DashboardPage'
import StudentDashboardPage from './pages/StudentDashboardPage'
import SmartAttendancePage from './pages/SmartAttendancePage'
import EngagementPage from './pages/EngagementPage'
import StudentsPage from './pages/StudentsPage'
import AnalyticsReportsPage from './pages/AnalyticsReportsPage'
import AIRecommendationsPage from './pages/AIRecommendationsPage'
import AIChatPage from './pages/AIChatPage'
import PrivacySettingsPage from './pages/PrivacySettingsPage'

function Wrap({ children, roles }) {
  return (
    <ProtectedRoute allowedRoles={roles}>
      <DashboardLayout>{children}</DashboardLayout>
    </ProtectedRoute>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route path="/dashboard" element={<Wrap roles={['admin', 'teacher']}><DashboardPage /></Wrap>} />
      <Route path="/student" element={<Wrap roles={['student']}><StudentDashboardPage /></Wrap>} />
      <Route path="/attendance" element={<Wrap roles={['admin', 'teacher', 'student']}><SmartAttendancePage /></Wrap>} />
      <Route path="/engagement" element={<Wrap roles={['admin', 'teacher', 'student']}><EngagementPage /></Wrap>} />
      <Route path="/students" element={<Wrap roles={['admin', 'teacher']}><StudentsPage /></Wrap>} />
      <Route path="/analytics" element={<Wrap roles={['admin', 'teacher']}><AnalyticsReportsPage /></Wrap>} />
      <Route path="/recommendations" element={<Wrap roles={['admin', 'teacher']}><AIRecommendationsPage /></Wrap>} />
      <Route path="/assistant" element={<Wrap roles={['admin', 'teacher', 'student']}><AIChatPage /></Wrap>} />
      <Route path="/privacy" element={<Wrap roles={['admin', 'teacher', 'student']}><PrivacySettingsPage /></Wrap>} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
