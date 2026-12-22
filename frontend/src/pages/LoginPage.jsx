import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, ArrowRight, ShieldCheck, AlertCircle, Loader2 } from 'lucide-react'
import Logo from '../components/Logo'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { extractErrorMessage } from '../services/api'

const DEMO_ACCOUNTS = {
  teacher: { email: 'teacher@classpulse.ai', password: 'teacher123', label: 'Teacher Demo' },
  student: { email: 'student@classpulse.ai', password: 'student123', label: 'Student Demo' },
  admin: { email: 'admin@classpulse.ai', password: 'admin123', label: 'Admin Demo' },
}

export default function LoginPage() {
  const { login } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()

  const [role, setRole] = useState('teacher')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.')
      return
    }
    setSubmitting(true)
    try {
      const user = await login(email.trim(), password, role)
      showToast(`Welcome back, ${user.name}!`, 'success')
      navigate(user.role === 'student' ? '/student' : '/dashboard')
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid credentials. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  const fillDemo = (targetRole) => {
    setRole(targetRole)
    setEmail(DEMO_ACCOUNTS[targetRole].email)
    setPassword(DEMO_ACCOUNTS[targetRole].password)
    setError('')
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F8FAFC] dark:bg-slate-950">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex lg:w-5/12 bg-[#172554] text-white p-12 flex-col justify-between">
        <Link to="/"><Logo light /></Link>
        <div className="space-y-5 max-w-md">
          <h2 className="text-3xl font-bold leading-tight">
            Privacy-first attendance and engagement insights in one place.
          </h2>
          <p className="text-blue-100/80 text-sm leading-relaxed">
            Sign in as an Administrator, Teacher, or Student to access role-based dashboards, QR check-in, live quizzes, polls, and explainable analytics.
          </p>
          <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-emerald-300">
              <ShieldCheck className="w-4 h-4" /> Secure Role-Based Authentication
            </div>
            <p className="text-blue-100/80">
              Passwords are securely hashed on the backend and protected with signed JWT tokens.
            </p>
          </div>
        </div>
        <p className="text-xs text-blue-200/70">ClassPulse AI · Modern Academic Intelligence</p>
      </div>

      {/* Right Form Panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex justify-center mb-4">
            <Link to="/"><Logo /></Link>
          </div>

          <div>
            <h1 className="text-2xl font-bold text-[#172554] dark:text-white">Sign in to ClassPulse AI</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Select your portal role and enter your account credentials.
            </p>
          </div>

          {/* Role Selector */}
          <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {['teacher', 'student', 'admin'].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => { setRole(r); setError('') }}
                className={`py-2 rounded-lg text-xs font-semibold capitalize transition ${
                  role === r
                    ? 'bg-white dark:bg-slate-800 text-[#2563EB] dark:text-blue-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="cp-card p-6 space-y-4">
            {error && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-[#DC2626] dark:text-red-400">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="cp-label" htmlFor="login-email">Email Address</label>
              <input
                id="login-email"
                type="email"
                className="cp-input"
                placeholder="name@classpulse.ai"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="cp-label" htmlFor="login-password">Password</label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPwd ? 'text' : 'password'}
                  className="cp-input pr-10"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Toggle password visibility"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={submitting} className="cp-btn-primary w-full py-2.5">
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Sign In as {role.charAt(0).toUpperCase() + role.slice(1)}
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          {/* Clearly labelled demo accounts */}
          <div className="cp-card p-4 space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Quick Demo Credentials (Testing Only)
            </p>
            <div className="grid grid-cols-3 gap-2">
              {Object.entries(DEMO_ACCOUNTS).map(([key, acc]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => fillDemo(key)}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] hover:bg-blue-50/50 dark:hover:bg-blue-950/30 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>

          <p className="text-center text-sm text-slate-500 dark:text-slate-400">
            New to ClassPulse AI?{' '}
            <Link to="/register" className="font-semibold text-[#2563EB] hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
