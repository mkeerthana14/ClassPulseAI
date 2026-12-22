import React from 'react'
import { Link } from 'react-router-dom'
import {
  QrCode,
  ShieldCheck,
  Sparkles,
  BarChart3,
  ArrowRight,
  CheckCircle2,
  CameraOff,
  MicOff,
  Lightbulb,
  Sun,
  Moon,
  Lock,
  Users,
} from 'lucide-react'
import Logo from '../components/Logo'
import { useTheme } from '../context/ThemeContext'

export default function LandingPage() {
  const { dark, toggleTheme } = useTheme()

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 text-[#1E293B] dark:text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Logo />
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#features" className="hover:text-[#2563EB] transition">Features</a>
            <a href="#privacy" className="hover:text-[#2563EB] transition">Privacy</a>
            <a href="#how-it-works" className="hover:text-[#2563EB] transition">How It Works</a>
          </nav>
          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              aria-label="Toggle theme"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Link to="/login" className="cp-btn-secondary py-2">
              Sign In
            </Link>
            <Link to="/register" className="cp-btn-primary py-2 hidden sm:inline-flex">
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200/70 dark:border-slate-800/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-900 text-xs font-semibold text-[#2563EB] dark:text-blue-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              Privacy-Preserving Classroom Intelligence
            </div>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#172554] dark:text-white leading-[1.12]">
              Smart Attendance &amp; Engagement Insights —{' '}
              <span className="text-[#2563EB]">Without Surveillance.</span>
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              ClassPulse AI helps educators automate attendance with QR check-ins and optional
              consent-based presence detection, while measuring classroom participation through
              voluntary quizzes, polls, and explainable analytics.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link to="/register" className="cp-btn-primary px-6 py-3 text-base">
                Get Started Free
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/login" className="cp-btn-secondary px-6 py-3 text-base">
                Demo Portal Sign In
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-[#16A34A]" /> QR Attendance Default</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-[#16A34A]" /> No Biometric Storage</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-[#16A34A]" /> Explainable 40/30/30 Scoring</span>
            </div>
          </div>

          {/* Right Preview Card */}
          <div className="lg:col-span-5">
            <div className="cp-card p-6 space-y-5 border-slate-200 dark:border-slate-800 shadow-lg">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Live Multimodal Snapshot
                  </p>
                  <h3 className="text-lg font-bold text-[#172554] dark:text-white mt-0.5">
                    CSE-A · Machine Learning
                  </h3>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-green-50 dark:bg-green-950/60 text-[#16A34A] dark:text-green-400 text-xs font-semibold border border-green-200 dark:border-green-900">
                  QR Active
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Attendance Rate</p>
                  <p className="text-2xl font-bold text-[#172554] dark:text-white mt-1">92.5%</p>
                  <p className="text-[11px] text-[#16A34A] font-medium mt-1">Duplicate-proof QR</p>
                </div>
                <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Engagement Index</p>
                  <p className="text-2xl font-bold text-[#8B5CF6] mt-1">81.4</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Quiz / Poll / Activity</p>
                </div>
              </div>

              <div className="space-y-2.5">
                {[
                  { label: 'Quiz Participation (40%)', pct: 84, color: 'bg-[#2563EB]' },
                  { label: 'Poll Participation (30%)', pct: 78, color: 'bg-[#8B5CF6]' },
                  { label: 'Classroom Activity (30%)', pct: 82, color: 'bg-[#16A34A]' },
                ].map((bar) => (
                  <div key={bar.label}>
                    <div className="flex justify-between text-xs font-medium mb-1">
                      <span className="text-slate-600 dark:text-slate-300">{bar.label}</span>
                      <span className="text-[#172554] dark:text-white font-semibold">{bar.pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className={`h-full rounded-full ${bar.color}`} style={{ width: `${bar.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-3 rounded-xl bg-violet-50/80 dark:bg-violet-950/30 border border-violet-200/70 dark:border-violet-900 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2.5">
                <Lightbulb className="w-4 h-4 text-[#8B5CF6] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#172554] dark:text-white">Explainable Insight:</strong>{' '}
                  No facial expressions or voice recordings are used to infer student attention.
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">Core Capabilities</p>
          <h2 className="text-3xl font-bold text-[#172554] dark:text-white mt-2">
            Built for Modern, Responsible Classrooms
          </h2>
          <p className="text-slate-600 dark:text-slate-400 mt-3 text-sm sm:text-base">
            Every workflow connects directly to a live Flask REST API and SQL database — with role-based access for admins, teachers, and students.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              icon: QrCode,
              title: 'Smart Attendance',
              desc: 'Instant QR-code check-in with expiry and duplicate prevention, plus optional consent-gated OpenCV presence counting and manual teacher overrides.',
              color: 'bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-400',
            },
            {
              icon: Sparkles,
              title: 'Engagement Monitoring',
              desc: 'Interactive classroom polls, auto-graded quizzes, voluntary activity tracking, and optional aggregated acoustic activity ratios.',
              color: 'bg-violet-50 text-[#8B5CF6] dark:bg-violet-950/60 dark:text-violet-400',
            },
            {
              icon: Lightbulb,
              title: 'Explainable AI Agent',
              desc: 'Fuses voluntary signals with transparent 40/30/30 weights. Missing data is re-normalized — never penalized as negative engagement.',
              color: 'bg-amber-50 text-[#F59E0B] dark:bg-amber-950/60 dark:text-amber-400',
            },
            {
              icon: BarChart3,
              title: 'Analytics & Reports',
              desc: 'Daily, weekly, monthly, subject-wise, and student-wise dashboards with one-click CSV and PDF report exports.',
              color: 'bg-green-50 text-[#16A34A] dark:bg-green-950/60 dark:text-green-400',
            },
          ].map((f) => (
            <div key={f.title} className="cp-card-hover p-6 space-y-4">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${f.color}`}>
                <f.icon className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-[#172554] dark:text-white">{f.title}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Privacy Section */}
      <section id="privacy" className="bg-[#172554] text-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5 space-y-4">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-emerald-300">
              <Lock className="w-3.5 h-3.5" /> Ethics &amp; Privacy by Design
            </span>
            <h2 className="text-3xl font-bold leading-tight">
              Student Trust Comes Before Automation.
            </h2>
            <p className="text-blue-100/85 text-sm leading-relaxed">
              Unlike surveillance tools, ClassPulse AI strictly separates classroom logistics from invasive biometric profiling. Teachers get actionable insights without recording students.
            </p>
          </div>
          <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4">
            {[
              { icon: CameraOff, title: 'Zero Biometric Storage', text: 'Optional OpenCV camera frames are analyzed in memory solely for anonymous presence count and discarded immediately.' },
              { icon: MicOff, title: 'No Raw Audio Recordings', text: 'Audio module extracts only aggregated RMS energy & speech-activity ratios. Conversations and speaker identities are never captured.' },
              { icon: ShieldCheck, title: 'Non-Biometric Default', text: 'QR-code attendance is always the primary default so students can check in comfortably without enabling a camera.' },
              { icon: Users, title: 'Role-Based Access Control', text: 'Students view only their own records and cannot alter attendance. Passwords are hashed and API endpoints verify JWT roles.' },
            ].map((item) => (
              <div key={item.title} className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                <item.icon className="w-5 h-5 text-violet-300" />
                <h3 className="font-semibold text-white text-sm">{item.title}</h3>
                <p className="text-xs text-blue-100/80 leading-relaxed">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <div className="text-center max-w-xl mx-auto mb-14">
          <p className="text-xs font-bold uppercase tracking-wider text-[#8B5CF6]">Workflow</p>
          <h2 className="text-3xl font-bold text-[#172554] dark:text-white mt-2">How ClassPulse AI Works</h2>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {[
            { step: '01', title: 'Start a Session', desc: 'Select classroom, subject, and session mode. Generate a live expiring QR code — optionally enable consented room presence count.' },
            { step: '02', title: 'Engage Students', desc: 'Run quick mid-lecture polls, short concept quizzes, and voluntary activities. Students submit answers right from their personal dashboard.' },
            { step: '03', title: 'Act on Explainable Insights', desc: 'Review multimodal trends, low-attendance alerts, and transparent teaching suggestions backed directly by recorded classroom data.' },
          ].map((s) => (
            <div key={s.step} className="cp-card p-6 space-y-3">
              <span className="text-3xl font-extrabold text-[#2563EB]/25 dark:text-blue-400/30">{s.step}</span>
              <h3 className="text-lg font-bold text-[#172554] dark:text-white">{s.title}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <Logo />
          <p>© {new Date().getFullYear()} ClassPulse AI — Privacy-Preserving Multimodal Classroom Intelligence.</p>
          <div className="flex gap-4">
            <Link to="/login" className="hover:text-[#2563EB]">Sign In</Link>
            <Link to="/register" className="hover:text-[#2563EB]">Register</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
