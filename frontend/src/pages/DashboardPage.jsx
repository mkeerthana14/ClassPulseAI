import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Users,
  UserCheck,
  UserX,
  TrendingUp,
  Sparkles,
  CalendarClock,
  Bell,
  ArrowRight,
  CheckCheck,
  RefreshCw,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import api, { extractErrorMessage } from '../services/api'
import StatCard from '../components/StatCard'
import Badge from '../components/Badge'
import LoadingSpinner from '../components/LoadingSpinner'
import { useToast } from '../components/Toast'
import { useTheme } from '../context/ThemeContext'

export default function DashboardPage() {
  const { showToast } = useToast()
  const { dark } = useTheme()
  const [statsData, setStatsData] = useState(null)
  const [charts, setCharts] = useState({ weekly_attendance: [], engagement_trend: [] })
  const [loading, setLoading] = useState(true)

  const loadData = async () => {
    setLoading(true)
    try {
      const [sRes, cRes] = await Promise.all([
        api.get('/dashboard/stats'),
        api.get('/dashboard/charts?days=21'),
      ])
      setStatsData(sRes.data)
      setCharts(cRes.data)
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load dashboard data.'), 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const markRead = async (id) => {
    try {
      await api.post(`/dashboard/notifications/${id}/read`)
      setStatsData((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (n.id === id ? { ...n, is_read: true } : n)),
      }))
    } catch {
      // silent
    }
  }

  if (loading) return <LoadingSpinner label="Loading classroom dashboard..." />

  const st = statsData?.stats || {}
  const gridStroke = dark ? '#1e293b' : '#e2e8f0'
  const tickColor = dark ? '#94a3b8' : '#64748b'

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#172554] dark:text-white">
            Classroom Overview
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Live metrics fetched directly from your database — privacy-preserving signals only.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button onClick={loadData} className="cp-btn-secondary py-2">
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
          <Link to="/attendance" className="cp-btn-primary py-2">
            Start Attendance
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard title="Total Students" value={st.total_students ?? 0} subtitle={`${st.total_classrooms ?? 0} classrooms`} icon={Users} color="navy" />
        <StatCard title="Present Today" value={st.present_students ?? 0} subtitle="Latest session check-ins" icon={UserCheck} color="green" />
        <StatCard title="Absent Today" value={st.absent_students ?? 0} subtitle="Pending or absent" icon={UserX} color="red" />
        <StatCard title="Attendance Rate" value={`${st.attendance_percentage ?? 0}%`} subtitle={`${st.total_sessions ?? 0} sessions tracked`} icon={TrendingUp} color="blue" />
        <StatCard
          title="Participation"
          value={st.participation_percentage != null ? `${st.participation_percentage}%` : 'N/A'}
          subtitle="Quiz / Poll / Activity"
          icon={Sparkles}
          color="purple"
        />
      </div>

      {/* Charts Row */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="cp-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">Weekly Attendance Trend</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Present vs absent counts across sessions</p>
            </div>
            <Badge variant="blue">Live DB</Badge>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.weekly_attendance}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 12 }} />
                <YAxis tick={{ fill: tickColor, fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: dark ? '#0f172a' : '#fff',
                    borderColor: dark ? '#334155' : '#e2e8f0',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="present" name="Present" fill="#2563EB" radius={[6, 6, 0, 0]} />
                <Bar dataKey="absent" name="Absent" fill="#DC2626" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="cp-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">Engagement Trend</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Voluntary participation score (40/30/30)</p>
            </div>
            <Badge variant="purple">Explainable AI</Badge>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.engagement_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 12 }} />
                <YAxis domain={[0, 100]} tick={{ fill: tickColor, fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: dark ? '#0f172a' : '#fff',
                    borderColor: dark ? '#334155' : '#e2e8f0',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Line type="monotone" dataKey="engagement_score" name="Engagement Score" stroke="#8B5CF6" strokeWidth={2.5} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="attendance_rate" name="Attendance %" stroke="#16A34A" strokeWidth={2} strokeDasharray="4 4" dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Grid: Today's Classes, Recent Attendance, Notifications */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="cp-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#172554] dark:text-white flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#2563EB]" /> Today&apos;s / Recent Classes
            </h3>
            <Link to="/attendance" className="text-xs font-semibold text-[#2563EB] hover:underline">View all</Link>
          </div>
          <div className="space-y-3">
            {(statsData?.today_classes || []).map((c) => (
              <div key={c.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#172554] dark:text-white">{c.subject_name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{c.classroom_name} · {c.topic}</p>
                  </div>
                  <Badge variant={c.status === 'active' ? 'green' : 'slate'}>{c.status}</Badge>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>{c.session_date} · {c.start_time}</span>
                  <span className="font-semibold text-[#2563EB]">{c.present_count}/{c.total_students} present</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="cp-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#172554] dark:text-white">Recent Attendance Activity</h3>
            <Link to="/analytics" className="text-xs font-semibold text-[#2563EB] hover:underline">Reports</Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(statsData?.recent_attendance || []).slice(0, 6).map((r) => (
              <div key={r.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{r.student_name}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{r.subject_name} · {r.method.toUpperCase()}</p>
                </div>
                <Badge variant={r.status === 'present' ? 'green' : r.status === 'late' ? 'orange' : 'red'}>
                  {r.status}
                </Badge>
              </div>
            ))}
          </div>
        </div>

        <div className="cp-card p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#172554] dark:text-white flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#8B5CF6]" /> Recent Notifications
          </h3>
          <div className="space-y-2.5">
            {(statsData?.notifications || []).slice(0, 5).map((n) => (
              <div
                key={n.id}
                className={`p-3 rounded-xl border text-xs ${
                  n.is_read
                    ? 'bg-slate-50/50 dark:bg-slate-800/30 border-slate-200/60 dark:border-slate-800 opacity-75'
                    : 'bg-blue-50/40 dark:bg-blue-950/20 border-blue-200/70 dark:border-blue-900/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-[#172554] dark:text-white">{n.title}</p>
                  {!n.is_read && (
                    <button onClick={() => markRead(n.id)} title="Mark read" className="text-[#2563EB] hover:text-blue-700">
                      <CheckCheck className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-slate-600 dark:text-slate-400 mt-1 leading-snug">{n.message}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
