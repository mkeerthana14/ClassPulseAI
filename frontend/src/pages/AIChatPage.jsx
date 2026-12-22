import React, { useEffect, useRef, useState } from 'react'
import {
  Bot,
  Send,
  Trash2,
  ShieldCheck,
  Sparkles,
  BarChart3,
  Lightbulb,
  Loader2,
} from 'lucide-react'
import { useAI, AI_MODES } from '../context/AIContext'
import { useAuth } from '../context/AuthContext'
import { renderRichText, ModeBadgeIcon } from '../components/AIChatWidget'
import Badge from '../components/Badge'

const MODE_ICON_MAP = {
  assistant: Sparkles,
  analyst: BarChart3,
  coach: Lightbulb,
  privacy: ShieldCheck,
}

export default function AIChatPage() {
  const { user } = useAuth()
  const {
    aiMode,
    setAiMode,
    currentModeMeta,
    messages,
    suggestedPrompts,
    sending,
    sendMessage,
    clearChat,
  } = useAI()
  const [input, setInput] = useState('')
  const endRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, sending])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!input.trim() || sending) return
    const text = input
    setInput('')
    await sendMessage(text)
  }

  return (
    <div className="grid lg:grid-cols-12 gap-6 h-[calc(100vh-8rem)] min-h-[540px]">
      {/* Left Sidebar: AI Mode Selector & Context */}
      <div className="lg:col-span-4 space-y-4 overflow-y-auto pr-1">
        <div className="cp-card p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#172554] dark:text-white flex items-center gap-2">
              <Bot className="w-5 h-5 text-[#2563EB]" /> Select AI Mode
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Switch how ClassPulse AI analyzes and presents classroom information.
            </p>
          </div>

          <div className="space-y-2">
            {AI_MODES.map((m) => {
              const Icon = MODE_ICON_MAP[m.id] || Sparkles
              const active = aiMode === m.id
              return (
                <button
                  key={m.id}
                  onClick={() => setAiMode(m.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition flex items-start gap-3 ${
                    active
                      ? 'bg-blue-50/70 dark:bg-blue-950/40 border-[#2563EB] shadow-sm'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#172554] dark:text-white">{m.label}</span>
                      <Badge variant={active ? 'blue' : 'slate'} className="text-[10px] py-0">{m.short}</Badge>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">{m.description}</p>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        <div className="cp-card p-5 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Suggested Questions</p>
          <div className="space-y-2">
            {suggestedPrompts.map((prompt) => (
              <button
                key={prompt}
                disabled={sending}
                onClick={() => sendMessage(prompt)}
                className="w-full text-left text-xs px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#8B5CF6] hover:bg-violet-50/50 dark:hover:bg-violet-950/25 text-slate-700 dark:text-slate-200 transition"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
          <span>
            <strong>Privacy-First AI:</strong> All answers come directly from your local database.
            {user?.role === 'student'
              ? ' Peer student data is strictly blocked by RBAC.'
              : ' No raw camera frames, voice audio, or facial expressions are used.'}
          </span>
        </div>
      </div>

      {/* Right Panel: Full-Height Chat Workspace */}
      <div className="lg:col-span-8 cp-card flex flex-col overflow-hidden h-full">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#172554] dark:bg-[#2563EB] text-white flex items-center justify-center">
              <ModeBadgeIcon modeId={aiMode} className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">
                ClassPulse AI · {currentModeMeta.label} Mode
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{currentModeMeta.description}</p>
            </div>
          </div>
          <button onClick={clearChat} className="cp-btn-secondary py-1.5 text-xs">
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F8FAFC] dark:bg-slate-950/50">
          {messages.map((m) => (
            <div key={m.id} className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm space-y-2.5 shadow-sm ${
                  m.sender === 'user'
                    ? 'bg-[#2563EB] text-white rounded-br-sm'
                    : m.isError
                    ? 'bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-[#DC2626] rounded-bl-sm'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 rounded-bl-sm'
                }`}
              >
                {m.sender === 'ai' && (
                  <div className="flex items-center justify-between gap-4">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#8B5CF6]">
                      <ModeBadgeIcon modeId={m.mode} className="w-3.5 h-3.5" />
                      {m.mode} mode
                    </span>
                    {m.sources?.length > 0 && (
                      <span className="text-[10px] text-slate-400">
                        Sources: {m.sources.join(', ')}
                      </span>
                    )}
                  </div>
                )}

                <div className="space-y-1 text-xs sm:text-sm">
                  {m.sender === 'user' ? m.text : renderRichText(m.text)}
                </div>

                {m.metrics?.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {m.metrics.map((met) => (
                      <div key={met.label} className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80">
                        <span className="block text-[10px] uppercase text-slate-400">{met.label}</span>
                        <span className="text-xs font-bold text-[#172554] dark:text-white">{met.value}</span>
                      </div>
                    ))}
                  </div>
                )}

                {m.privacy_note && (
                  <p className="text-[11px] text-slate-400 flex items-center gap-1.5 pt-0.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                    {m.privacy_note}
                  </p>
                )}
              </div>
            </div>
          ))}
          {sending && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#8B5CF6]" />
              Analyzing live records in {currentModeMeta.label} mode...
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form onSubmit={handleSubmit} className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2.5 shrink-0">
          <input
            type="text"
            className="cp-input flex-1"
            placeholder={`Ask ClassPulse AI (${currentModeMeta.label} mode)...`}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={sending}
          />
          <button type="submit" disabled={!input.trim() || sending} className="cp-btn-primary px-5 py-2.5">
            <Send className="w-4 h-4" /> Send
          </button>
        </form>
      </div>
    </div>
  )
}
