import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CheckCircle2,
  ClipboardList,
  Sparkles,
  QrCode,
  Bell,
  Lock,
  ArrowRight,
} from 'lucide-react'
import api, { extractErrorMessage } from '../services/api'
import StatCard from '../components/StatCard'
import Badge from '../components/Badge'
import LoadingSpinner from '../components/LoadingSpinner'
import { useToast } from '../components/Toast'

export default function StudentDashboardPage() {
  const { showToast } = useToast()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/dashboard/stats')
      .then((res) => setData(res.data))
      .catch((err) => showToast(extractErrorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <LoadingSpinner label="Loading your dashboard..." />

  const s = data?.stats || {}
  const student = data?.student || {}

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#172554] dark:text-white">
            Welcome, {student.name}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Roll No: {student.roll_number} · {student.classroom_name}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link to="/attendance" className="cp-btn-primary py-2">
            <QrCode className="w-4 h-4" /> QR Check-In
          </Link>
          <Link to="/engagement" className="cp-btn-purple py-2">
            <Sparkles className="w-4 h-4" /> Join Polls &amp; Quizzes
          </Link>
        </div>
      </div>

      {/* Personal Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="My Attendance"
          value={`${s.attendance_percentage ?? 0}%`}
          subtitle={`${s.present_sessions ?? 0} of ${s.total_sessions ?? 0} sessions`}
          icon={CheckCircle2}
          color={s.attendance_percentage >= 75 ? 'green' : 'orange'}
        />
        <StatCard
          title="Quizzes Completed"
          value={`${s.quiz_participated ?? 0}/${s.quiz_total ?? 0}`}
          subtitle={s.average_quiz_score != null ? `Avg score: ${s.average_quiz_score}%` : 'No quiz scores yet'}
          icon={ClipboardList}
          color="blue"
        />
        <StatCard
          title="Polls Answered"
          value={`${s.poll_participated ?? 0}/${s.poll_total ?? 0}`}
          subtitle="Voluntary responses"
          icon={Sparkles}
          color="purple"
        />
        <StatCard
          title="Engagement Score"
          value={s.engagement_score != null ? `${s.engagement_score}` : 'N/A'}
          subtitle={s.engagement_status === 'insufficient_data' ? 'More activities needed' : '40/30/30 participation'}
          icon={Sparkles}
          color="navy"
        />
      </div>

      {s.engagement_explanation && (
        <div className="cp-card p-4 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300 bg-blue-50/40 dark:bg-blue-950/20 border-blue-200/60 dark:border-blue-900">
          <Lock className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[#172554] dark:text-white">How your participation score is calculated</p>
            <p className="mt-0.5">{s.engagement_explanation} Attendance records are read-only for students.</p>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 cp-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#172554] dark:text-white">My Recent Attendance History</h3>
            <Badge variant="slate">Read-only</Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs uppercase text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Subject</th>
                  <th className="py-2.5 pr-4">Method</th>
                  <th className="py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data?.recent_attendance || []).map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">{a.session_date}</td>
                    <td className="py-3 pr-4 font-medium text-[#172554] dark:text-white">{a.subject_name}</td>
                    <td className="py-3 pr-4 text-xs uppercase text-slate-500">{a.method}</td>
                    <td className="py-3">
                      <Badge variant={a.status === 'present' ? 'green' : a.status === 'late' ? 'orange' : 'red'}>
                        {a.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="cp-card p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#172554] dark:text-white flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#8B5CF6]" /> Notifications
          </h3>
          <div className="space-y-3">
            {(data?.notifications || []).map((n) => (
              <div key={n.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700 text-xs">
                <p className="font-semibold text-[#172554] dark:text-white">{n.title}</p>
                <p className="text-slate-600 dark:text-slate-400 mt-1">{n.message}</p>
              </div>
            ))}
          </div>
          <Link to="/engagement" className="cp-btn-secondary w-full py-2 text-xs">
            View Active Quizzes &amp; Polls <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  )
}
