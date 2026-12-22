import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, AlertCircle, Loader2, ArrowRight } from 'lucide-react'
import Logo from '../components/Logo'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { extractErrorMessage } from '../services/api'

export default function RegisterPage() {
  const { register } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'student',
    roll_number: '',
    department: 'Computer Science',
    camera_consent: false,
    audio_consent: false,
  })
  const [showPwd, setShowPwd] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (form.name.trim().length < 2) {
      setError('Full name must be at least 2 characters.')
      return
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters long.')
      return
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      const user = await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
        roll_number: form.roll_number.trim() || undefined,
        department: form.department.trim(),
        camera_consent: form.camera_consent,
        audio_consent: form.audio_consent,
      })
      showToast('Account created successfully!', 'success')
      navigate(user.role === 'student' ? '/student' : '/dashboard')
    } catch (err) {
      setError(extractErrorMessage(err, 'Registration failed.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[#F8FAFC] dark:bg-slate-950">
      <div className="w-full max-w-lg space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center"><Link to="/"><Logo /></Link></div>
          <h1 className="text-2xl font-bold text-[#172554] dark:text-white pt-2">Create your account</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Camera and microphone permissions are strictly optional and off by default.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="cp-card p-6 space-y-4">
          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-[#DC2626] dark:text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="cp-label">Full Name</label>
              <input name="name" className="cp-input" placeholder="e.g. Riya Sharma" value={form.name} onChange={handleChange} required />
            </div>
            <div>
              <label className="cp-label">Account Role</label>
              <select name="role" className="cp-input" value={form.role} onChange={handleChange}>
                <option value="student">Student</option>
                <option value="teacher">Teacher</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>

          <div>
            <label className="cp-label">Email Address</label>
            <input name="email" type="email" className="cp-input" placeholder="riya@university.edu" value={form.email} onChange={handleChange} required />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="cp-label">Department</label>
              <input name="department" className="cp-input" value={form.department} onChange={handleChange} />
            </div>
            {form.role === 'student' && (
              <div>
                <label className="cp-label">Roll Number (optional)</label>
                <input name="roll_number" className="cp-input" placeholder="e.g. CS2599" value={form.roll_number} onChange={handleChange} />
              </div>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="cp-label">Password</label>
              <div className="relative">
                <input
                  name="password"
                  type={showPwd ? 'text' : 'password'}
                  className="cp-input pr-10"
                  placeholder="Min. 6 characters"
                  value={form.password}
                  onChange={handleChange}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="cp-label">Confirm Password</label>
              <input
                name="confirmPassword"
                type={showPwd ? 'text' : 'password'}
                className="cp-input"
                placeholder="Re-enter password"
                value={form.confirmPassword}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Optional Privacy Consent</p>
            <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input type="checkbox" name="camera_consent" checked={form.camera_consent} onChange={handleChange} className="mt-0.5 rounded border-slate-300 text-[#2563EB]" />
              <span>Allow optional anonymous camera presence counting (no face images stored).</span>
            </label>
            <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input type="checkbox" name="audio_consent" checked={form.audio_consent} onChange={handleChange} className="mt-0.5 rounded border-slate-300 text-[#2563EB]" />
              <span>Allow optional aggregated classroom audio activity metrics (no recordings saved).</span>
            </label>
          </div>

          <button type="submit" disabled={submitting} className="cp-btn-primary w-full py-2.5">
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Create Account
            {!submitting && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>

        <p className="text-center text-sm text-slate-500 dark:text-slate-400">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#2563EB] hover:underline">Sign in</Link>
        </p>
      </div>
    </div>
  )
}
