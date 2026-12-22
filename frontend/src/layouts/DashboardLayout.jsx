import React, { useState } from 'react'
import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  QrCode,
  Sparkles,
  BarChart3,
  Users,
  Lightbulb,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  GraduationCap,
  Bot,
  ChevronDown,
} from 'lucide-react'
import Logo from '../components/Logo'
import Badge from '../components/Badge'
import AIChatWidget, { ModeBadgeIcon } from '../components/AIChatWidget'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useAI, AI_MODES } from '../context/AIContext'

export default function DashboardLayout({ children }) {
  const { user, logout } = useAuth()
  const { dark, toggleTheme } = useTheme()
  const { aiMode, setAiMode, currentModeMeta } = useAI()
  const navigate = useNavigate()
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [modeMenuOpen, setModeMenuOpen] = useState(false)

  const isStudent = user?.role === 'student'

  const navItems = isStudent
    ? [
        { to: '/student', label: 'My Dashboard', icon: GraduationCap },
        { to: '/attendance', label: 'QR Check-In', icon: QrCode },
        { to: '/engagement', label: 'Polls & Quizzes', icon: Sparkles },
        { to: '/assistant', label: 'AI Assistant', icon: Bot },
        { to: '/privacy', label: 'Privacy Controls', icon: ShieldCheck },
      ]
    : [
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/attendance', label: 'Smart Attendance', icon: QrCode },
        { to: '/engagement', label: 'Engagement Monitor', icon: Sparkles },
        { to: '/students', label: 'Students & Classes', icon: Users },
        { to: '/analytics', label: 'Analytics & Reports', icon: BarChart3 },
        { to: '/recommendations', label: 'AI Recommendations', icon: Lightbulb },
        { to: '/assistant', label: 'AI Assistant', icon: Bot },
        { to: '/privacy', label: 'Privacy & Settings', icon: ShieldCheck },
      ]

  const currentItem = navItems.find((item) => location.pathname.startsWith(item.to))

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-slate-950">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-[#172554] text-white flex flex-col transition-transform duration-200 shrink-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-5 flex items-center justify-between border-b border-white/10">
          <Logo light />
          <button
            className="lg:hidden p-1.5 rounded-lg text-blue-200 hover:bg-white/10"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-[#2563EB] text-white shadow-sm'
                      : 'text-blue-100/80 hover:text-white hover:bg-white/10'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="px-3 py-2.5 rounded-xl bg-white/5 border border-white/10">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              Privacy Guard Active
            </div>
            <p className="text-[11px] text-blue-200/80 mt-1 leading-snug">
              No raw video, biometric IDs, or audio recordings are stored.
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-blue-100 hover:bg-white/10 hover:text-white transition"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              className="lg:hidden p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-[#172554] dark:text-white truncate">
                {currentItem?.label || 'ClassPulse AI'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Global AI Mode Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setModeMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50/70 dark:bg-violet-950/40 text-[#7c3aed] dark:text-violet-300 text-xs font-semibold hover:bg-violet-100/80 dark:hover:bg-violet-950/70 transition"
                title="Switch active AI Mode"
              >
                <ModeBadgeIcon modeId={aiMode} className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">AI:</span>
                <span>{currentModeMeta.label}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              </button>
              {modeMenuOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setModeMenuOpen(false)} />
                  <div className="absolute right-0 mt-2 w-60 z-30 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-1.5 space-y-0.5">
                    <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Select AI Mode
                    </p>
                    {AI_MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setAiMode(m.id)
                          setModeMenuOpen(false)
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-xl flex items-start gap-2.5 transition ${
                          aiMode === m.id
                            ? 'bg-violet-50 dark:bg-violet-950/50 text-[#7c3aed] dark:text-violet-300'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <ModeBadgeIcon modeId={m.id} className="w-4 h-4 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold flex items-center gap-1.5">
                            {m.label}
                            <span className="text-[10px] font-normal text-slate-400">{m.short}</span>
                          </div>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                            {m.description}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <button
              onClick={toggleTheme}
              title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="hidden sm:flex items-center gap-2.5 pl-2.5 border-l border-slate-200 dark:border-slate-700">
              <div className="w-8 h-8 rounded-full bg-[#2563EB]/10 dark:bg-[#2563EB]/25 text-[#2563EB] dark:text-blue-300 font-bold text-xs flex items-center justify-center">
                {user?.name?.charAt(0)?.toUpperCase() || 'U'}
              </div>
              <div className="text-left leading-tight">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 max-w-[140px] truncate">
                  {user?.name}
                </p>
                <Badge variant={user?.role === 'admin' ? 'purple' : user?.role === 'teacher' ? 'blue' : 'green'} className="mt-0.5 py-0 text-[10px] capitalize">
                  {user?.role}
                </Badge>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
        <AIChatWidget />
      </div>
    </div>
  )
}
