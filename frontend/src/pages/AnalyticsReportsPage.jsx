import React, { useEffect, useState } from 'react'
import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LineChart,
  Line,
} from 'recharts'
import api, { downloadReportFile, extractErrorMessage } from '../services/api'
import { useToast } from '../components/Toast'
import Badge from '../components/Badge'
import LoadingSpinner from '../components/LoadingSpinner'
import { useTheme } from '../context/ThemeContext'

export default function AnalyticsReportsPage() {
  const { showToast } = useToast()
  const { dark } = useTheme()
  const [period, setPeriod] = useState('all')
  const [attReport, setAttReport] = useState(null)
  const [engReport, setEngReport] = useState(null)
  const [loading, setLoading] = useState(true)

  const loadReports = async (p = period) => {
    setLoading(true)
    try {
      const [aRes, eRes] = await Promise.all([
        api.get(`/reports/attendance?period=${p}`),
        api.get('/reports/engagement'),
      ])
      setAttReport(aRes.data)
      setEngReport(eRes.data)
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadReports(period)
  }, [period])

  const handleDownload = async (kind, fmt) => {
    const endpoint = kind === 'attendance'
      ? `/reports/attendance?format=${fmt}&period=${period}`
      : `/reports/engagement?format=${fmt}`
    try {
      await downloadReportFile(endpoint, `classpulse-${kind}-${period}.${fmt}`)
      showToast(`${kind} ${fmt.toUpperCase()} report downloaded.`, 'success')
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    }
  }

  if (loading) return <LoadingSpinner label="Generating analytics & reports..." />

  const gridStroke = dark ? '#1e293b' : '#e2e8f0'
  const tickColor = dark ? '#94a3b8' : '#64748b'

  const engChartData = (engReport?.sessions || []).map((s) => ({
    label: s.session_date?.slice(5) || s.topic.slice(0, 10),
    engagement: s.engagement?.score ?? 0,
    attendance: s.attendance?.rate_pct ?? 0,
  }))

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#172554] dark:text-white">Analytics &amp; Reports</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">Daily, weekly, monthly, subject-wise, and student-wise exports.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="cp-input w-36 py-2" value={period} onChange={(e) => setPeriod(e.target.value)}>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="all">All Time</option>
          </select>
          <button onClick={() => handleDownload('attendance', 'csv')} className="cp-btn-secondary py-2">
            <FileSpreadsheet className="w-4 h-4 text-[#16A34A]" /> Att CSV
          </button>
          <button onClick={() => handleDownload('attendance', 'pdf')} className="cp-btn-primary py-2">
            <FileText className="w-4 h-4" /> Att PDF
          </button>
          <button onClick={() => handleDownload('engagement', 'pdf')} className="cp-btn-purple py-2">
            <Download className="w-4 h-4" /> Eng PDF
          </button>
        </div>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="cp-card p-5">
          <h3 className="text-sm font-bold text-[#172554] dark:text-white mb-4">Subject-Wise Attendance (%)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={attReport?.subject_summary || []}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="subject" tick={{ fill: tickColor, fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fill: tickColor, fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="attendance_rate" name="Attendance %" fill="#2563EB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="cp-card p-5">
          <h3 className="text-sm font-bold text-[#172554] dark:text-white mb-4">Session Engagement vs Attendance</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={engChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fill: tickColor, fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="engagement" name="Engagement Score" stroke="#8B5CF6" strokeWidth={2.5} />
                <Line type="monotone" dataKey="attendance" name="Attendance %" stroke="#16A34A" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Student-wise Table */}
      <div className="cp-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#172554] dark:text-white">Student-Wise Attendance Summary</h3>
          <button onClick={() => handleDownload('engagement', 'csv')} className="text-xs font-semibold text-[#2563EB] hover:underline">
            Export Engagement CSV
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs uppercase text-slate-500 dark:text-slate-400">
                <th className="px-5 py-3">Roll No</th>
                <th className="px-5 py-3">Student</th>
                <th className="px-5 py-3">Classroom</th>
                <th className="px-5 py-3">Present</th>
                <th className="px-5 py-3">Absent</th>
                <th className="px-5 py-3">Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(attReport?.student_summary || []).map((st) => (
                <tr key={st.student_id}>
                  <td className="px-5 py-3 font-mono text-xs">{st.roll_number}</td>
                  <td className="px-5 py-3 font-semibold text-[#172554] dark:text-white">{st.name}</td>
                  <td className="px-5 py-3 text-slate-600 dark:text-slate-300">{st.classroom}</td>
                  <td className="px-5 py-3 text-[#16A34A] font-medium">{st.present}</td>
                  <td className="px-5 py-3 text-[#DC2626] font-medium">{st.absent}</td>
                  <td className="px-5 py-3">
                    <Badge variant={st.attendance_rate >= 75 ? 'green' : 'red'}>{st.attendance_rate}%</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
