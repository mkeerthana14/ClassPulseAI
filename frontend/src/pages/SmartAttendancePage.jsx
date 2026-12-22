import React, { useEffect, useRef, useState } from 'react'
import {
  QrCode,
  Camera,
  CameraOff,
  CheckCircle2,
  XCircle,
  Download,
  ShieldCheck,
  UserCheck,
  Plus,
  StopCircle,
  Loader2,
  AlertTriangle,
} from 'lucide-react'
import api, { downloadReportFile, extractErrorMessage } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import Badge from '../components/Badge'
import LoadingSpinner from '../components/LoadingSpinner'

export default function SmartAttendancePage() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const isStudent = user?.role === 'student'

  const [classrooms, setClassrooms] = useState([])
  const [subjects, setSubjects] = useState([])
  const [sessions, setSessions] = useState([])
  const [selectedSessionId, setSelectedSessionId] = useState('')
  const [sessionDetail, setSessionDetail] = useState(null)
  const [qrData, setQrData] = useState(null)
  const [loading, setLoading] = useState(true)

  // Start session form (teacher)
  const [form, setForm] = useState({
    classroom_id: '',
    subject_id: '',
    topic: '',
    session_date: new Date().toISOString().slice(0, 10),
    start_time: '09:30',
    end_time: '10:30',
    mode: 'qr',
  })
  const [starting, setStarting] = useState(false)

  // Student QR check-in
  const [qrInput, setQrInput] = useState('')
  const [checkingIn, setCheckingIn] = useState(false)

  // Optional camera presence detection (M2)
  const [cameraConsent, setCameraConsent] = useState(false)
  const [cameraActive, setCameraActive] = useState(false)
  const [detecting, setDetecting] = useState(false)
  const [detectionResult, setDetectionResult] = useState(null)
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)

  const loadBase = async () => {
    setLoading(true)
    try {
      const [cRes, sRes, sessRes] = await Promise.all([
        api.get('/classrooms'),
        api.get('/subjects'),
        api.get('/attendance/sessions'),
      ])
      const cls = cRes.data.classrooms || []
      const subs = sRes.data.subjects || []
      const sess = sessRes.data.sessions || []
      setClassrooms(cls)
      setSubjects(subs)
      setSessions(sess)
      if (!form.classroom_id && cls.length) {
        const firstCid = cls[0].id
        const firstSub = subs.find((x) => x.classroom_id === firstCid) || subs[0]
        setForm((prev) => ({
          ...prev,
          classroom_id: String(firstCid),
          subject_id: firstSub ? String(firstSub.id) : '',
        }))
      }
      if (sess.length && !selectedSessionId) {
        const active = sess.find((x) => x.status === 'active') || sess[0]
        setSelectedSessionId(String(active.id))
      }
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    } finally {
      setLoading(false)
    }
  }

  const loadSessionDetail = async (id) => {
    if (!id) return
    try {
      const dRes = await api.get(`/attendance/sessions/${id}`)
      setSessionDetail(dRes.data)
      if (!isStudent) {
        const qRes = await api.get(`/attendance/sessions/${id}/qr`)
        setQrData(qRes.data)
      }
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    }
  }

  useEffect(() => {
    loadBase()
    return () => stopCamera()
  }, [])

  useEffect(() => {
    if (selectedSessionId) {
      loadSessionDetail(selectedSessionId)
    }
  }, [selectedSessionId])

  const filteredSubjects = subjects.filter(
    (s) => !form.classroom_id || String(s.classroom_id) === String(form.classroom_id)
  )

  const handleStartSession = async (e) => {
    e.preventDefault()
    if (!form.classroom_id || !form.subject_id) {
      showToast('Please select a classroom and subject.', 'error')
      return
    }
    setStarting(true)
    try {
      const { data } = await api.post('/attendance/start', {
        ...form,
        classroom_id: Number(form.classroom_id),
        subject_id: Number(form.subject_id),
        camera_consent: cameraConsent,
      })
      showToast('Attendance session started with QR code!', 'success')
      setSessions((prev) => [data.session, ...prev])
      setSelectedSessionId(String(data.session.id))
      setQrData({
        qr_payload: data.qr_payload,
        qr_image: data.qr_image,
        qr_token: data.session.qr_token,
        qr_expires_at: data.session.qr_expires_at,
      })
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    } finally {
      setStarting(false)
    }
  }

  const handleStudentCheckIn = async (e) => {
    e.preventDefault()
    if (!qrInput.trim()) {
      showToast('Enter the QR code payload or token shown by your teacher.', 'error')
      return
    }
    setCheckingIn(true)
    try {
      const val = qrInput.trim()
      const payload = val.startsWith('CLASSPULSE:')
        ? { qr_payload: val }
        : { qr_token: val }
      await api.post('/attendance/mark', payload)
      showToast('Attendance marked successfully!', 'success')
      setQrInput('')
      loadSessionDetail(selectedSessionId)
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    } finally {
      setCheckingIn(false)
    }
  }

  const handleManualMark = async (studentId, status) => {
    if (!selectedSessionId) return
    try {
      await api.post('/attendance/mark', {
        session_id: Number(selectedSessionId),
        student_id: studentId,
        status,
        method: 'manual',
      })
      showToast(`Attendance updated to ${status}.`, 'success')
      loadSessionDetail(selectedSessionId)
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    }
  }

  const handleCloseSession = async () => {
    if (!selectedSessionId) return
    try {
      const { data } = await api.post(`/attendance/sessions/${selectedSessionId}/close`)
      showToast(data.message, 'success')
      setSessions((prev) => prev.map((s) => (String(s.id) === String(selectedSessionId) ? data.session : s)))
      loadSessionDetail(selectedSessionId)
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    }
  }

  // Optional Camera Presence Detection (M2)
  const startCamera = async () => {
    if (!cameraConsent) {
      showToast('Please confirm classroom consent before activating camera mode.', 'error')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
      }
      setCameraActive(true)
      setDetectionResult(null)
    } catch (err) {
      showToast(`Camera access unavailable or denied: ${err.message}`, 'error')
    }
  }

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraActive(false)
  }

  const captureAndDetect = async () => {
    if (!videoRef.current || !canvasRef.current) return
    setDetecting(true)
    try {
      const video = videoRef.current
      const canvas = canvasRef.current
      canvas.width = video.videoWidth || 640
      canvas.height = video.videoHeight || 480
      const ctx = canvas.getContext('2d')
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      const dataUrl = canvas.toDataURL('image/jpeg', 0.75)

      const { data } = await api.post('/attendance/vision-detect', {
        consent_confirmed: cameraConsent,
        session_id: selectedSessionId ? Number(selectedSessionId) : undefined,
        image: dataUrl,
      })
      setDetectionResult(data)
      showToast(`Presence scan complete: ${data.face_count} anonymous face(s) detected.`, 'success')
      if (selectedSessionId) loadSessionDetail(selectedSessionId)
    } catch (err) {
      showToast(extractErrorMessage(err, 'Face presence detection failed.'), 'error')
    } finally {
      setDetecting(false)
    }
  }

  const handleExport = async (format) => {
    try {
      await downloadReportFile(
        `/reports/attendance?format=${format}&period=all`,
        `classpulse-attendance.${format}`
      )
      showToast(`Attendance report (${format.toUpperCase()}) downloaded.`, 'success')
    } catch (err) {
      showToast(extractErrorMessage(err, 'Export failed.'), 'error')
    }
  }

  if (loading) return <LoadingSpinner label="Loading attendance module..." />

  // === STUDENT VIEW ===
  if (isStudent) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="cp-card p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] flex items-center justify-center shrink-0">
              <QrCode className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#172554] dark:text-white">QR Attendance Check-In</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Enter the session QR payload or token displayed by your instructor. No camera or biometric scan required.
              </p>
            </div>
          </div>

          <form onSubmit={handleStudentCheckIn} className="space-y-4">
            <div>
              <label className="cp-label">QR Payload or Token</label>
              <input
                className="cp-input font-mono"
                placeholder="e.g. CLASSPULSE:7:DEMO-CS501-1222 or DEMO-CS501-1222"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                required
              />
            </div>
            <button type="submit" disabled={checkingIn} className="cp-btn-primary w-full py-3">
              {checkingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Submit Attendance Check-In
            </button>
          </form>

          <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-slate-700 dark:text-slate-300 flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0" />
            <span>Duplicate check-ins are automatically blocked. Attendance records cannot be modified by students.</span>
          </div>
        </div>

        <div className="cp-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#172554] dark:text-white">Active Classroom Sessions</h3>
          {sessions.filter((s) => s.status === 'active').length === 0 ? (
            <p className="text-xs text-slate-500">No active sessions right now.</p>
          ) : (
            sessions.filter((s) => s.status === 'active').map((s) => (
              <div key={s.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-[#172554] dark:text-white">{s.subject_name}</p>
                  <p className="text-xs text-slate-500">{s.topic} · {s.session_date}</p>
                </div>
                <Badge variant="green">Active</Badge>
              </div>
            ))
          )}
        </div>
      </div>
    )
  }

  // === TEACHER / ADMIN VIEW ===
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#172554] dark:text-white">Smart Attendance</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            QR-code attendance is default. Camera face presence detection is optional and strictly anonymous.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => handleExport('csv')} className="cp-btn-secondary py-2">
            <Download className="w-4 h-4" /> CSV
          </button>
          <button onClick={() => handleExport('pdf')} className="cp-btn-secondary py-2">
            <Download className="w-4 h-4" /> PDF
          </button>
        </div>
      </div>

      {/* Start New Session Card */}
      <form onSubmit={handleStartSession} className="cp-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#172554] dark:text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#2563EB]" /> Start Attendance Session
          </h3>
          <Badge variant="green">QR Privacy-First Default</Badge>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="cp-label">Classroom</label>
            <select
              className="cp-input"
              value={form.classroom_id}
              onChange={(e) => {
                const cid = e.target.value
                const sub = subjects.find((x) => String(x.classroom_id) === cid)
                setForm((p) => ({ ...p, classroom_id: cid, subject_id: sub ? String(sub.id) : '' }))
              }}
            >
              {classrooms.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="cp-label">Subject</label>
            <select className="cp-input" value={form.subject_id} onChange={(e) => setForm((p) => ({ ...p, subject_id: e.target.value }))}>
              {filteredSubjects.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}
            </select>
          </div>
          <div>
            <label className="cp-label">Date</label>
            <input type="date" className="cp-input" value={form.session_date} onChange={(e) => setForm((p) => ({ ...p, session_date: e.target.value }))} />
          </div>
          <div>
            <label className="cp-label">Topic</label>
            <input className="cp-input" placeholder="e.g. Neural Nets Intro" value={form.topic} onChange={(e) => setForm((p) => ({ ...p, topic: e.target.value }))} />
          </div>
          <div className="flex items-end">
            <button type="submit" disabled={starting} className="cp-btn-primary w-full py-2.5">
              {starting ? <Loader2 className="w-4 h-4 animate-spin" /> : <QrCode className="w-4 h-4" />}
              Start Session
            </button>
          </div>
        </div>
      </form>

      {/* Session Selector & QR + Vision Grid */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: QR Attendance */}
        <div className="lg:col-span-5 cp-card p-5 space-y-4">
          <div>
            <label className="cp-label">Selected Session</label>
            <select
              className="cp-input"
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.status.toUpperCase()}] {s.subject_name} · {s.session_date} ({s.present_count}/{s.total_students})
                </option>
              ))}
            </select>
          </div>

          {qrData && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-center space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
                Live QR Attendance Code
              </p>
              <div className="inline-block p-3 bg-white rounded-2xl shadow-sm border border-slate-200">
                <img src={qrData.qr_image} alt="Attendance QR Code" className="w-44 h-44 mx-auto" />
              </div>
              <div className="space-y-1">
                <p className="text-[11px] text-slate-500">Payload for Student Check-In:</p>
                <code className="block text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 break-all">
                  {qrData.qr_payload}
                </code>
              </div>
            </div>
          )}

          {sessionDetail?.session?.status === 'active' && (
            <button onClick={handleCloseSession} className="cp-btn-secondary w-full text-[#DC2626] border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/30">
              <StopCircle className="w-4 h-4" /> Close Session &amp; Finalize Absentees
            </button>
          )}
        </div>

        {/* Right: Optional Camera Presence Detection (M2) */}
        <div className="lg:col-span-7 cp-card p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#172554] dark:text-white flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#8B5CF6]" /> Optional Camera Presence Detection (OpenCV)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Counts anonymous faces in memory only. No identity recognition, emotion analysis, or image storage.
              </p>
            </div>
            <Badge variant={cameraActive ? 'green' : 'slate'}>
              {cameraActive ? 'Camera On' : 'Off'}
            </Badge>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/60 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={cameraConsent}
              onChange={(e) => {
                setCameraConsent(e.target.checked)
                if (!e.target.checked) stopCamera()
              }}
              className="mt-0.5 rounded border-slate-300 text-[#2563EB]"
            />
            <span>
              <strong>Consent Confirmation:</strong> Classroom participants have been informed that optional anonymous presence counting is being used. Raw images are discarded immediately after processing.
            </span>
          </label>

          <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-video flex items-center justify-center border border-slate-700">
            <video ref={videoRef} autoPlay playsInline muted className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`} />
            <canvas ref={canvasRef} className="hidden" />
            {cameraActive && detectionResult?.boxes?.map((b, idx) => (
              <div
                key={idx}
                style={{
                  left: `${b.x * 100}%`,
                  top: `${b.y * 100}%`,
                  width: `${b.w * 100}%`,
                  height: `${b.h * 100}%`,
                }}
                className="absolute border-2 border-emerald-400 rounded-md pointer-events-none"
              />
            ))}
            {!cameraActive && (
              <div className="text-center text-slate-400 space-y-2 p-6">
                <CameraOff className="w-8 h-8 mx-auto opacity-60" />
                <p className="text-xs">Camera preview disabled by default for student privacy.</p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!cameraActive ? (
              <button onClick={startCamera} className="cp-btn-purple py-2">
                <Camera className="w-4 h-4" /> Enable Optional Camera
              </button>
            ) : (
              <>
                <button onClick={captureAndDetect} disabled={detecting} className="cp-btn-primary py-2">
                  {detecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
                  Detect Presence Count
                </button>
                <button onClick={stopCamera} className="cp-btn-secondary py-2">
                  <CameraOff className="w-4 h-4" /> Stop Camera
                </button>
              </>
            )}
            {sessionDetail?.session?.vision_presence_count != null && (
              <Badge variant="purple">
                Session peak presence: {sessionDetail.session.vision_presence_count}
              </Badge>
            )}
          </div>

          {detectionResult && (
            <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
              <span>
                Detected <strong>{detectionResult.face_count}</strong> face(s) via {detectionResult.engine}.{' '}
                Image stored: <strong>No</strong>. Identity recognition: <strong>Disabled</strong>.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Present & Absent Student Lists with Manual Override */}
      {sessionDetail && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="cp-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#172554] dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#16A34A]" /> Present / Verified ({sessionDetail.present_students.length})
              </h3>
              <Badge variant="green">{sessionDetail.session.attendance_rate}% Rate</Badge>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {sessionDetail.present_students.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">No students checked in yet.</p>
              ) : (
                sessionDetail.present_students.map((st) => (
                  <div key={st.student_id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-[#172554] dark:text-white">{st.name}</p>
                      <p className="text-xs text-slate-500">{st.roll_number} · {st.method?.toUpperCase()}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={st.status === 'late' ? 'orange' : 'green'}>{st.status}</Badge>
                      <button
                        onClick={() => handleManualMark(st.student_id, 'absent')}
                        className="text-[11px] font-medium text-[#DC2626] hover:underline"
                      >
                        Mark Absent
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="cp-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#172554] dark:text-white flex items-center gap-2">
                <XCircle className="w-4 h-4 text-[#DC2626]" /> Absent / Pending ({sessionDetail.absent_students.length})
              </h3>
              <Badge variant="slate" className="text-[11px]">
                <AlertTriangle className="w-3 h-3" /> Manual Override
              </Badge>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {sessionDetail.absent_students.length === 0 ? (
                <p className="text-xs text-[#16A34A] py-4">All enrolled students are present!</p>
              ) : (
                sessionDetail.absent_students.map((st) => (
                  <div key={st.student_id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-[#172554] dark:text-white">{st.name}</p>
                      <p className="text-xs text-slate-500">{st.roll_number}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleManualMark(st.student_id, 'present')}
                        className="px-2.5 py-1 rounded-lg bg-green-50 dark:bg-green-950/40 text-[#16A34A] text-xs font-semibold border border-green-200 dark:border-green-900 hover:bg-green-100"
                      >
                        Present
                      </button>
                      <button
                        onClick={() => handleManualMark(st.student_id, 'late')}
                        className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-[#d97706] text-xs font-semibold border border-amber-200 dark:border-amber-900 hover:bg-amber-100"
                      >
                        Late
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
