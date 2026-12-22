import React, { useEffect, useState } from 'react'
import { ShieldCheck, Trash2, CheckCircle2, Camera, Mic } from 'lucide-react'
import api, { extractErrorMessage } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import Badge from '../components/Badge'
import LoadingSpinner from '../components/LoadingSpinner'

export default function PrivacySettingsPage() {
  const { user, updateUserLocal } = useAuth()
  const { showToast } = useToast()
  const [settings, setSettings] = useState(null)
  const [cameraConsent, setCameraConsent] = useState(Boolean(user?.camera_consent))
  const [audioConsent, setAudioConsent] = useState(Boolean(user?.audio_consent))
  const [retentionDays, setRetentionDays] = useState(90)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/privacy/settings')
      .then((res) => {
        setSettings(res.data)
        setCameraConsent(res.data.user_consent.camera_consent)
        setAudioConsent(res.data.user_consent.audio_consent)
        setRetentionDays(res.data.retention_days)
      })
      .catch((err) => showToast(extractErrorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [])

  const saveConsent = async (cam, aud) => {
    try {
      const { data } = await api.put('/auth/consent', { camera_consent: cam, audio_consent: aud })
      setCameraConsent(cam)
      setAudioConsent(aud)
      updateUserLocal(data.user)
      showToast('Privacy consent preferences saved.', 'success')
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    }
  }

  const runCleanup = async () => {
    if (!window.confirm(`Delete sessions older than ${retentionDays} days?`)) return
    try {
      const { data } = await api.post('/privacy/cleanup', { older_than_days: Number(retentionDays) })
      showToast(data.message, 'success')
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    }
  }

  if (loading) return <LoadingSpinner label="Loading privacy controls..." />

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-[#172554] dark:text-white">Privacy &amp; Consent Controls</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Manage your optional sensor permissions and review ClassPulse AI&apos;s strict privacy guarantees.
        </p>
      </div>

      {/* Consent Toggles */}
      <div className="cp-card p-6 space-y-4">
        <h3 className="text-sm font-bold text-[#172554] dark:text-white">Your Personal Consent Preferences</h3>

        <div className="flex items-start justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <div className="flex items-start gap-3">
            <Camera className="w-5 h-5 text-[#2563EB] mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#172554] dark:text-white">Optional Camera Presence Detection</p>
              <p className="text-xs text-slate-500 mt-0.5">Anonymous room face count only. Frames are discarded immediately in memory.</p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={cameraConsent}
            onChange={(e) => saveConsent(e.target.checked, audioConsent)}
            className="w-5 h-5 rounded accent-[#2563EB] cursor-pointer mt-0.5"
          />
        </div>

        <div className="flex items-start justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <div className="flex items-start gap-3">
            <Mic className="w-5 h-5 text-[#8B5CF6] mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#172554] dark:text-white">Optional Audio Activity Aggregation</p>
              <p className="text-xs text-slate-500 mt-0.5">Classroom-level RMS &amp; speech ratio only. Raw audio is never saved.</p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={audioConsent}
            onChange={(e) => saveConsent(cameraConsent, e.target.checked)}
            className="w-5 h-5 rounded accent-[#8B5CF6] cursor-pointer mt-0.5"
          />
        </div>
      </div>

      {/* System Guarantees */}
      <div className="cp-card p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#172554] dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#16A34A]" /> Active Privacy Guarantees
          </h3>
          <Badge variant={settings?.vision_engine_available ? 'green' : 'orange'}>
            OpenCV {settings?.vision_engine_available ? 'Ready' : 'Offline'}
          </Badge>
        </div>
        <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
          {(settings?.guarantees || []).map((g) => (
            <li key={g} className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
              <span>{g}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Admin Data Retention Cleanup */}
      {user?.role === 'admin' && (
        <div className="cp-card p-6 space-y-4 border-red-200/70 dark:border-red-900/50">
          <h3 className="text-sm font-bold text-[#172554] dark:text-white">Data Retention Policy (Admin)</h3>
          <p className="text-xs text-slate-500">
            Delete historical class sessions (along with linked attendance and engagement rows) older than the configured retention period.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="number"
              min="7"
              max="3650"
              className="cp-input w-32"
              value={retentionDays}
              onChange={(e) => setRetentionDays(e.target.value)}
            />
            <span className="text-xs text-slate-500">days</span>
            <button onClick={runCleanup} className="cp-btn-secondary text-[#DC2626] border-red-200 dark:border-red-900 hover:bg-red-50">
              <Trash2 className="w-4 h-4" /> Execute Cleanup
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
