import React, { useEffect, useRef, useState } from 'react'
import {
  Sparkles,
  ClipboardList,
  BarChart2,
  Mic,
  MicOff,
  Plus,
  CheckCircle2,
  ShieldCheck,
  Activity,
  Loader2,
} from 'lucide-react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import api, { extractErrorMessage } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import Badge from '../components/Badge'
import Modal from '../components/Modal'
import LoadingSpinner from '../components/LoadingSpinner'

export default function EngagementPage() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const isStudent = user?.role === 'student'

  const [tab, setTab] = useState('polls')
  const [sessions, setSessions] = useState([])
  const [polls, setPolls] = useState([])
  const [quizzes, setQuizzes] = useState([])
  const [activities, setActivities] = useState([])
  const [analytics, setAnalytics] = useState(null)
  const [loading, setLoading] = useState(true)

  // Modals (teacher)
  const [pollModal, setPollModal] = useState(false)
  const [pollForm, setPollForm] = useState({ session_id: '', question: '', optionsText: 'Very clear\nNeed recap\nHave a question' })

  const [quizModal, setQuizModal] = useState(false)
  const [quizForm, setQuizForm] = useState({
    session_id: '',
    title: '',
    description: '',
    question: '',
    optionsText: 'Option A\nOption B\nOption C',
    correct_index: 0,
  })

  const [activityForm, setActivityForm] = useState({ session_id: '', title: '', summary: '' })

  // Student quiz answers state: { [quizId]: [idx, ...] }
  const [quizAnswers, setQuizAnswers] = useState({})

  // Optional Privacy-Conscious Audio Module (M3)
  const [audioConsent, setAudioConsent] = useState(false)
  const [audioSessionId, setAudioSessionId] = useState('')
  const [micActive, setMicActive] = useState(false)
  const [liveDb, setLiveDb] = useState(-60)
  const [audioResult, setAudioResult] = useState(null)
  const audioSamplesRef = useRef([])
  const audioCtxRef = useRef(null)
  const streamRef = useRef(null)
  const timerRef = useRef(null)

  const loadAll = async () => {
    setLoading(true)
    try {
      const [sessRes, pRes, qRes, aRes, anRes] = await Promise.all([
        api.get('/attendance/sessions'),
        api.get('/engagement/polls'),
        api.get('/engagement/quizzes'),
        api.get('/engagement/activities'),
        api.get('/engagement/analytics'),
      ])
      const sess = sessRes.data.sessions || []
      setSessions(sess)
      setPolls(pRes.data.polls || [])
      setQuizzes(qRes.data.quizzes || [])
      setActivities(aRes.data.records || [])
      setAnalytics(anRes.data)
      if (sess.length) {
        const sid = String(sess[0].id)
        setPollForm((p) => ({ ...p, session_id: p.session_id || sid }))
        setQuizForm((q) => ({ ...q, session_id: q.session_id || sid }))
        setActivityForm((a) => ({ ...a, session_id: a.session_id || sid }))
        setAudioSessionId((prev) => prev || sid)
      }
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()
    return () => stopAudioMonitor(false)
  }, [])

  const handleCreatePoll = async (e) => {
    e.preventDefault()
    const options = pollForm.optionsText.split('\n').map((s) => s.trim()).filter(Boolean)
    try {
      await api.post('/engagement/poll', {
        session_id: Number(pollForm.session_id),
        question: pollForm.question,
        options,
      })
      showToast('Poll launched!', 'success')
      setPollModal(false)
      setPollForm((p) => ({ ...p, question: '' }))
      loadAll()
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    }
  }

  const handleVotePoll = async (pollId, selected_option) => {
    try {
      await api.post('/engagement/submit', { type: 'poll', poll_id: pollId, selected_option })
      showToast('Vote recorded!', 'success')
      loadAll()
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    }
  }

  const handleCreateQuiz = async (e) => {
    e.preventDefault()
    const opts = quizForm.optionsText.split('\n').map((s) => s.trim()).filter(Boolean)
    try {
      await api.post('/engagement/quiz', {
        session_id: Number(quizForm.session_id),
        title: quizForm.title,
        description: quizForm.description,
        questions: [{ question: quizForm.question, options: opts, correct_index: Number(quizForm.correct_index) }],
      })
      showToast('Quiz created!', 'success')
      setQuizModal(false)
      setQuizForm((p) => ({ ...p, title: '', description: '', question: '' }))
      loadAll()
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    }
  }

  const handleSubmitQuiz = async (quiz) => {
    const ans = quizAnswers[quiz.id] || []
    if (ans.length !== quiz.questions.length || ans.some((v) => v === undefined)) {
      showToast('Please answer every question before submitting.', 'error')
      return
    }
    try {
      const { data } = await api.post('/engagement/submit', { type: 'quiz', quiz_id: quiz.id, answers: ans })
      showToast(data.message, 'success')
      loadAll()
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    }
  }

  const handleLogActivity = async (e) => {
    e.preventDefault()
    try {
      await api.post('/engagement/submit', {
        type: 'activity',
        session_id: Number(activityForm.session_id),
        title: activityForm.title,
        summary: activityForm.summary,
      })
      showToast('Voluntary classroom activity recorded!', 'success')
      setActivityForm((p) => ({ ...p, title: '', summary: '' }))
      loadAll()
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    }
  }

  // Optional Privacy-Conscious Audio Activity Monitor (M3)
  const startAudioMonitor = async () => {
    if (!audioConsent) {
      showToast('Please confirm classroom consent before enabling audio feature extraction.', 'error')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false })
      streamRef.current = stream
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)()
      audioCtxRef.current = audioCtx
      const source = audioCtx.createMediaStreamSource(stream)
      const analyser = audioCtx.createAnalyser()
      analyser.fftSize = 1024
      source.connect(analyser)
      const buf = new Float32Array(analyser.fftSize)
      audioSamplesRef.current = []
      setMicActive(true)
      setAudioResult(null)

      // Compute ONLY numeric RMS and Zero-Crossing Rate in browser — raw audio is discarded
      timerRef.current = setInterval(() => {
        analyser.getFloatTimeDomainData(buf)
        let sumSq = 0
        let crossings = 0
        for (let i = 0; i < buf.length; i++) {
          sumSq += buf[i] * buf[i]
          if (i > 0 && ((buf[i - 1] >= 0 && buf[i] < 0) || (buf[i - 1] < 0 && buf[i] >= 0))) {
            crossings++
          }
        }
        const rms = Math.sqrt(sumSq / buf.length)
        const zcr = crossings / buf.length
        const db = 20 * Math.log10(Math.max(rms, 1e-6))
        setLiveDb(Math.max(-60, Math.round(db)))
        audioSamplesRef.current.push({ rms, zcr })
      }, 200)
    } catch (err) {
      showToast(`Microphone unavailable or permission denied: ${err.message}`, 'error')
    }
  }

  const stopAudioMonitor = async (upload = true) => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
    setMicActive(false)

    if (upload && audioSamplesRef.current.length > 0 && audioSessionId) {
      try {
        const { data } = await api.post('/engagement/audio-metrics', {
          session_id: Number(audioSessionId),
          consent_confirmed: audioConsent,
          samples: audioSamplesRef.current,
        })
        setAudioResult(data)
        showToast('Aggregated audio activity saved (zero raw audio stored).', 'success')
        loadAll()
      } catch (err) {
        showToast(extractErrorMessage(err), 'error')
      }
    }
  }

  if (loading) return <LoadingSpinner label="Loading engagement monitor..." />

  const tabs = [
    { id: 'polls', label: `Polls (${polls.length})`, icon: BarChart2 },
    { id: 'quizzes', label: `Quizzes (${quizzes.length})`, icon: ClipboardList },
    { id: 'activities', label: 'Activities', icon: Sparkles },
    ...(!isStudent ? [{ id: 'audio', label: 'Audio Activity (Optional)', icon: Mic }] : []),
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#172554] dark:text-white">
            {isStudent ? 'Polls, Quizzes & Activities' : 'Engagement Monitoring'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Transparent 40/30/30 scoring: 40% Quiz · 30% Poll · 30% Classroom Activity. Missing signals are never penalized.
          </p>
        </div>
        {!isStudent && (
          <div className="flex items-center gap-2">
            <button onClick={() => setPollModal(true)} className="cp-btn-secondary py-2">
              <Plus className="w-4 h-4" /> New Poll
            </button>
            <button onClick={() => setQuizModal(true)} className="cp-btn-purple py-2">
              <Plus className="w-4 h-4" /> New Quiz
            </button>
          </div>
        )}
      </div>

      {/* Summary Banner */}
      {analytics && (
        <div className="cp-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-violet-50/40 dark:bg-violet-950/20 border-violet-200/70 dark:border-violet-900">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#8B5CF6] text-white flex items-center justify-center">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#7c3aed] dark:text-violet-300">
                Average Classroom Engagement Score
              </p>
              <p className="text-lg font-bold text-[#172554] dark:text-white">
                {analytics.average_engagement_score != null ? `${analytics.average_engagement_score} / 100` : 'Insufficient Data'}
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md">
            {analytics.trend?.summary}
          </p>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        {tabs.map((t) => {
          const Icon = t.icon
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition ${
                tab === t.id
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          )
        })}
      </div>

      {/* POLLS TAB */}
      {tab === 'polls' && (
        <div className="grid lg:grid-cols-2 gap-5">
          {polls.map((poll) => (
            <div key={poll.id} className="cp-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-slate-500">{poll.subject_name} · {poll.classroom_name}</p>
                  <h3 className="text-base font-bold text-[#172554] dark:text-white mt-0.5">{poll.question}</h3>
                </div>
                <Badge variant="purple">{poll.response_count} votes</Badge>
              </div>

              {isStudent && !poll.user_vote ? (
                <div className="space-y-2">
                  {poll.options.map((opt) => (
                    <button
                      key={opt}
                      onClick={() => handleVotePoll(poll.id, opt)}
                      className="w-full text-left px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] hover:bg-blue-50/50 dark:hover:bg-blue-950/30 text-sm font-medium transition"
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  {poll.user_vote && (
                    <Badge variant="green" className="mb-1">
                      <CheckCircle2 className="w-3 h-3" /> Voted: {poll.user_vote}
                    </Badge>
                  )}
                  <div className="h-40">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={poll.results} layout="vertical" margin={{ left: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                        <YAxis dataKey="option" type="category" width={110} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="votes" fill="#8B5CF6" radius={[0, 6, 6, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* QUIZZES TAB */}
      {tab === 'quizzes' && (
        <div className="grid lg:grid-cols-2 gap-5">
          {quizzes.map((qz) => (
            <div key={qz.id} className="cp-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-slate-500">{qz.subject_name} · {qz.question_count} question(s)</p>
                  <h3 className="text-base font-bold text-[#172554] dark:text-white mt-0.5">{qz.title}</h3>
                  {qz.description && <p className="text-xs text-slate-500 mt-1">{qz.description}</p>}
                </div>
                <Badge variant="blue">
                  {qz.response_count} done{qz.average_score > 0 ? ` · ${qz.average_score}% avg` : ''}
                </Badge>
              </div>

              {isStudent && qz.user_submission ? (
                <div className="p-3.5 rounded-xl bg-green-50/70 dark:bg-green-950/30 border border-green-200 dark:border-green-900 text-xs flex items-center justify-between">
                  <span className="font-semibold text-[#16A34A]">Completed</span>
                  <span className="font-bold text-[#172554] dark:text-white">
                    {qz.user_submission.correct_count}/{qz.user_submission.total_questions} ({qz.user_submission.score}%)
                  </span>
                </div>
              ) : isStudent ? (
                <div className="space-y-4">
                  {qz.questions.map((q, qi) => (
                    <div key={qi} className="space-y-2">
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                        {qi + 1}. {q.question}
                      </p>
                      <div className="space-y-1.5">
                        {q.options.map((opt, oi) => (
                          <label key={oi} className="flex items-center gap-2.5 text-xs px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                            <input
                              type="radio"
                              name={`quiz-${qz.id}-${qi}`}
                              checked={quizAnswers[qz.id]?.[qi] === oi}
                              onChange={() => {
                                setQuizAnswers((prev) => {
                                  const next = [...(prev[qz.id] || [])]
                                  next[qi] = oi
                                  return { ...prev, [qz.id]: next }
                                })
                              }}
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                  <button onClick={() => handleSubmitQuiz(qz)} className="cp-btn-primary w-full py-2">
                    Submit Quiz Answers
                  </button>
                </div>
              ) : (
                <div className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
                  {qz.questions.map((q, qi) => (
                    <p key={qi} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                      <strong>Q{qi + 1}:</strong> {q.question}
                    </p>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ACTIVITIES TAB */}
      {tab === 'activities' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form onSubmit={handleLogActivity} className="lg:col-span-4 cp-card p-5 space-y-4 h-fit">
            <h3 className="text-sm font-bold text-[#172554] dark:text-white">Record Voluntary Activity</h3>
            <div>
              <label className="cp-label">Session</label>
              <select className="cp-input" value={activityForm.session_id} onChange={(e) => setActivityForm((p) => ({ ...p, session_id: e.target.value }))}>
                {sessions.map((s) => <option key={s.id} value={s.id}>{s.subject_name} · {s.session_date}</option>)}
              </select>
            </div>
            <div>
              <label className="cp-label">Activity Title</label>
              <input className="cp-input" placeholder="e.g. Think-Pair-Share Reflection" value={activityForm.title} onChange={(e) => setActivityForm((p) => ({ ...p, title: e.target.value }))} required />
            </div>
            <div>
              <label className="cp-label">Summary / Notes</label>
              <textarea className="cp-input" rows={3} placeholder="Short participation summary..." value={activityForm.summary} onChange={(e) => setActivityForm((p) => ({ ...p, summary: e.target.value }))} />
            </div>
            <button type="submit" className="cp-btn-primary w-full py-2">Submit Activity</button>
          </form>

          <div className="lg:col-span-8 cp-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#172554] dark:text-white">Recent Engagement Log</h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {activities.slice(0, 15).map((r) => (
                <div key={r.id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#172554] dark:text-white">{r.title}</p>
                    <p className="text-xs text-slate-500">{r.student_name} · {r.subject_name} — {r.summary}</p>
                  </div>
                  <Badge variant={r.activity_type === 'quiz' ? 'blue' : r.activity_type === 'poll' ? 'purple' : r.activity_type === 'audio_aggregate' ? 'orange' : 'green'}>
                    {r.activity_type}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* OPTIONAL AUDIO MODULE TAB (M3) */}
      {tab === 'audio' && !isStudent && (
        <div className="cp-card p-6 space-y-5 max-w-3xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#172554] dark:text-white flex items-center gap-2">
                <Mic className="w-5 h-5 text-[#2563EB]" /> Privacy-Conscious Audio Activity Monitor
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Extracts only classroom-level RMS energy &amp; zero-crossing speech activity ratios inside your browser. No raw audio is transmitted or stored.
              </p>
            </div>
            <Badge variant={micActive ? 'green' : 'slate'}>{micActive ? 'Analyzing' : 'Idle'}</Badge>
          </div>

          <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/60 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input type="checkbox" checked={audioConsent} onChange={(e) => setAudioConsent(e.target.checked)} className="mt-0.5 rounded" />
            <span>
              <strong>Consent &amp; Ethics Acknowledgment:</strong> Audio metrics reflect aggregated acoustic environment only — never used to infer individual attention or identify speakers.
            </span>
          </label>

          <div className="grid sm:grid-cols-2 gap-4 items-end">
            <div>
              <label className="cp-label">Attach Aggregate Metrics to Session</label>
              <select className="cp-input" value={audioSessionId} onChange={(e) => setAudioSessionId(e.target.value)}>
                {sessions.map((s) => <option key={s.id} value={s.id}>{s.subject_name} · {s.session_date}</option>)}
              </select>
            </div>
            <div className="flex gap-2">
              {!micActive ? (
                <button onClick={startAudioMonitor} className="cp-btn-primary w-full py-2.5">
                  <Mic className="w-4 h-4" /> Start Activity Capture
                </button>
              ) : (
                <button onClick={() => stopAudioMonitor(true)} className="cp-btn-secondary w-full py-2.5 text-[#DC2626] border-red-200">
                  <MicOff className="w-4 h-4" /> Stop &amp; Save Aggregate
                </button>
              )}
            </div>
          </div>

          {micActive && (
            <div className="space-y-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <div className="flex justify-between text-xs font-semibold">
                <span>Live Relative Level (dBFS)</span>
                <span className="text-[#2563EB]">{liveDb} dBFS</span>
              </div>
              <div className="h-3 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className="h-full bg-[#2563EB] transition-all duration-150"
                  style={{ width: `${Math.max(4, Math.min(100, ((liveDb + 60) / 60) * 100))}%` }}
                />
              </div>
            </div>
          )}

          {audioResult && (
            <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-[#16A34A]">
                <ShieldCheck className="w-4 h-4" /> {audioResult.activity_label}
              </div>
              <div className="grid grid-cols-3 gap-3 pt-1">
                <div><span className="text-slate-500 block">Speech Ratio</span><strong>{Math.round(audioResult.speech_ratio * 100)}%</strong></div>
                <div><span className="text-slate-500 block">Background Noise</span><strong>{Math.round(audioResult.noise_ratio * 100)}%</strong></div>
                <div><span className="text-slate-500 block">Avg Level</span><strong>{audioResult.avg_level_db} dBFS</strong></div>
              </div>
              <p className="text-slate-600 dark:text-slate-400">{audioResult.privacy_notice}</p>
            </div>
          )}
        </div>
      )}

      {/* Create Poll Modal */}
      <Modal open={pollModal} onClose={() => setPollModal(false)} title="Create Classroom Poll">
        <form onSubmit={handleCreatePoll} className="space-y-4">
          <div>
            <label className="cp-label">Session</label>
            <select className="cp-input" value={pollForm.session_id} onChange={(e) => setPollForm((p) => ({ ...p, session_id: e.target.value }))}>
              {sessions.map((s) => <option key={s.id} value={s.id}>{s.subject_name} · {s.session_date}</option>)}
            </select>
          </div>
          <div>
            <label className="cp-label">Question</label>
            <input className="cp-input" placeholder="How clear was today's topic?" value={pollForm.question} onChange={(e) => setPollForm((p) => ({ ...p, question: e.target.value }))} required />
          </div>
          <div>
            <label className="cp-label">Options (one per line)</label>
            <textarea className="cp-input" rows={4} value={pollForm.optionsText} onChange={(e) => setPollForm((p) => ({ ...p, optionsText: e.target.value }))} required />
          </div>
          <button type="submit" className="cp-btn-primary w-full">Launch Poll</button>
        </form>
      </Modal>

      {/* Create Quiz Modal */}
      <Modal open={quizModal} onClose={() => setQuizModal(false)} title="Create Quick Quiz">
        <form onSubmit={handleCreateQuiz} className="space-y-4">
          <div>
            <label className="cp-label">Session</label>
            <select className="cp-input" value={quizForm.session_id} onChange={(e) => setQuizForm((p) => ({ ...p, session_id: e.target.value }))}>
              {sessions.map((s) => <option key={s.id} value={s.id}>{s.subject_name} · {s.session_date}</option>)}
            </select>
          </div>
          <div>
            <label className="cp-label">Quiz Title</label>
            <input className="cp-input" placeholder="e.g. Quick Recap Check" value={quizForm.title} onChange={(e) => setQuizForm((p) => ({ ...p, title: e.target.value }))} required />
          </div>
          <div>
            <label className="cp-label">Question</label>
            <input className="cp-input" placeholder="Enter question text" value={quizForm.question} onChange={(e) => setQuizForm((p) => ({ ...p, question: e.target.value }))} required />
          </div>
          <div>
            <label className="cp-label">Options (one per line)</label>
            <textarea className="cp-input" rows={3} value={quizForm.optionsText} onChange={(e) => setQuizForm((p) => ({ ...p, optionsText: e.target.value }))} required />
          </div>
          <div>
            <label className="cp-label">Correct Option Index (0-based)</label>
            <input type="number" min="0" className="cp-input" value={quizForm.correct_index} onChange={(e) => setQuizForm((p) => ({ ...p, correct_index: e.target.value }))} required />
          </div>
          <button type="submit" className="cp-btn-purple w-full">Publish Quiz</button>
        </form>
      </Modal>
    </div>
  )
}
