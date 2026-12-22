import React, { useEffect, useState } from 'react'
import {
  Lightbulb,
  Sparkles,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  Minus,
  ShieldCheck,
  RefreshCw,
  Loader2,
} from 'lucide-react'
import api, { extractErrorMessage } from '../services/api'
import { useToast } from '../components/Toast'
import Badge from '../components/Badge'
import LoadingSpinner from '../components/LoadingSpinner'

export default function AIRecommendationsPage() {
  const { showToast } = useToast()
  const [analysis, setAnalysis] = useState(null)
  const [recommendations, setRecommendations] = useState([])
  const [classrooms, setClassrooms] = useState([])
  const [classroomId, setClassroomId] = useState('')
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)

  const loadData = async (cid = classroomId) => {
    setLoading(true)
    try {
      const qs = cid ? `?classroom_id=${cid}` : ''
      const [cRes, aRes, rRes] = await Promise.all([
        api.get('/classrooms'),
        api.get(`/engagement/analytics${qs}`),
        api.get(`/ai/recommendations${qs}`),
      ])
      setClassrooms(cRes.data.classrooms || [])
      setAnalysis(aRes.data)
      setRecommendations(rRes.data.recommendations || [])
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData('')
  }, [])

  const runAnalysis = async () => {
    setRunning(true)
    try {
      const { data } = await api.post('/ai/analyze', {
        classroom_id: classroomId ? Number(classroomId) : undefined,
      })
      setAnalysis(data.analysis)
      setRecommendations(data.recommendations || [])
      showToast('Multimodal AI analysis refreshed!', 'success')
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    } finally {
      setRunning(false)
    }
  }

  const resolveRec = async (id) => {
    try {
      await api.post(`/ai/recommendations/${id}/resolve`)
      setRecommendations((prev) => prev.filter((r) => r.id !== id))
      showToast('Recommendation marked as resolved.', 'success')
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    }
  }

  if (loading) return <LoadingSpinner label="Running explainable AI overview..." />

  const trend = analysis?.trend || {}
  const TrendIcon = trend.trend === 'improving' ? TrendingUp : trend.trend === 'declining' ? TrendingDown : Minus

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#172554] dark:text-white">AI Teaching Recommendations</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Explainable suggestions generated purely from recorded attendance, quizzes, polls, and activities.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <select
            className="cp-input w-48 py-2"
            value={classroomId}
            onChange={(e) => {
              setClassroomId(e.target.value)
              loadData(e.target.value)
            }}
          >
            <option value="">All Classrooms</option>
            {classrooms.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button onClick={runAnalysis} disabled={running} className="cp-btn-purple py-2">
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Re-Analyze
          </button>
        </div>
      </div>

      {/* Multimodal Fusion Summary */}
      <div className="grid md:grid-cols-3 gap-4">
        <div className="cp-card p-5 space-y-2">
          <p className="text-xs font-semibold uppercase text-slate-500">Avg Attendance</p>
          <p className="text-3xl font-bold text-[#172554] dark:text-white">
            {analysis?.average_attendance_pct != null ? `${analysis.average_attendance_pct}%` : 'N/A'}
          </p>
          <p className="text-xs text-slate-500">{analysis?.total_sessions_analyzed ?? 0} session(s) evaluated</p>
        </div>
        <div className="cp-card p-5 space-y-2">
          <p className="text-xs font-semibold uppercase text-slate-500">Avg Engagement Index</p>
          <p className="text-3xl font-bold text-[#8B5CF6]">
            {analysis?.average_engagement_score != null ? `${analysis.average_engagement_score}` : 'N/A'}
          </p>
          <p className="text-xs text-slate-500">Weights: 40% Quiz · 30% Poll · 30% Activity</p>
        </div>
        <div className="cp-card p-5 space-y-2">
          <p className="text-xs font-semibold uppercase text-slate-500">Participation Trend</p>
          <div className="flex items-center gap-2">
            <TrendIcon className={`w-6 h-6 ${trend.trend === 'improving' ? 'text-[#16A34A]' : trend.trend === 'declining' ? 'text-[#DC2626]' : 'text-[#2563EB]'}`} />
            <span className="text-2xl font-bold capitalize text-[#172554] dark:text-white">
              {(trend.trend || 'stable').replace('_', ' ')}
            </span>
          </div>
          <p className="text-xs text-slate-500">{trend.summary}</p>
        </div>
      </div>

      {/* Privacy Statement */}
      <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 flex items-start gap-3 text-xs text-slate-700 dark:text-slate-300">
        <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
        <span>{analysis?.privacy_statement}</span>
      </div>

      {/* Recommendation Cards */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold text-[#172554] dark:text-white flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#8B5CF6]" /> Active Explainable Suggestions ({recommendations.length})
        </h3>
        {recommendations.length === 0 ? (
          <div className="cp-card p-10 text-center text-sm text-slate-500">
            No active recommendations. Click &ldquo;Re-Analyze&rdquo; to inspect the latest classroom records.
          </div>
        ) : (
          <div className="grid lg:grid-cols-2 gap-4">
            {recommendations.map((rec) => (
              <div key={rec.id} className="cp-card-hover p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant={rec.priority === 'high' ? 'red' : rec.priority === 'medium' ? 'orange' : 'blue'}>
                        {rec.priority} priority
                      </Badge>
                      <Badge variant="purple" className="capitalize">{rec.category}</Badge>
                      <span className="text-[11px] text-slate-500">{rec.classroom_name}</span>
                    </div>
                  </div>
                  <h4 className="text-base font-bold text-[#172554] dark:text-white flex items-start gap-2">
                    <Lightbulb className="w-4 h-4 text-[#F59E0B] shrink-0 mt-1" />
                    {rec.title}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <strong>Evidence:</strong> {rec.rationale}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-200 p-3 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/50">
                    <strong>Suggested Action:</strong> {rec.suggested_action}
                  </p>
                </div>
                <div className="flex justify-end">
                  <button
                    onClick={() => resolveRec(rec.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A34A] hover:underline"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Mark Resolved
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
