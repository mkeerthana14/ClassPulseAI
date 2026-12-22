import React, { useEffect, useRef, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  Bot,
  Send,
  X,
  Trash2,
  Maximize2,
  Sparkles,
  BarChart3,
  Lightbulb,
  ShieldCheck,
  Loader2,
  MessageSquare,
} from 'lucide-react'
import { useAI, AI_MODES } from '../context/AIContext'
import { useAuth } from '../context/AuthContext'

const MODE_ICONS = {
  assistant: Sparkles,
  analyst: BarChart3,
  coach: Lightbulb,
  privacy: ShieldCheck,
}

export function renderRichText(text) {
  if (!text) return null
  return text.split('\n').map((line, i) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
    const rendered = parts.map((part, j) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={j} className="font-semibold text-[#172554] dark:text-white">{part.slice(2, -2)}</strong>
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code key={j} className="px-1 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700/70 font-mono text-[11px]">
            {part.slice(1, -1)}
          </code>
        )
      }
      return <span key={j}>{part}</span>
    })
    return (
      <div key={i} className={line.trim().startsWith('-') ? 'pl-2 leading-relaxed' : 'leading-relaxed'}>
        {rendered}
      </div>
    )
  })
}

export function ModeBadgeIcon({ modeId, className = 'w-3.5 h-3.5' }) {
  const Icon = MODE_ICONS[modeId] || Sparkles
  return <Icon className={className} />
}

export default function AIChatWidget() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const {
    aiMode,
    setAiMode,
    currentModeMeta,
    chatOpen,
    setChatOpen,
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
  }, [messages, sending, chatOpen])

  // Hide floating button on the full-page AI Assistant route
  if (location.pathname === '/assistant') return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!input.trim() || sending) return
    const text = input
    setInput('')
    await sendMessage(text)
  }

  return (
    <>
      {/* Floating Toggle Button */}
      {!chatOpen && (
        <button
          onClick={() => setChatOpen(true)}
          aria-label="Open ClassPulse AI Chat"
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-[#172554] hover:bg-[#2563EB] text-white shadow-xl border border-blue-400/30 transition-all duration-200 group"
        >
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-violet-300 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#8B5CF6]" />
          </span>
          <MessageSquare className="w-4 h-4" />
          <span className="text-sm font-semibold hidden sm:inline">ClassPulse AI</span>
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-white/15 hidden sm:inline">
            {currentModeMeta.label}
          </span>
        </button>
      )}

      {/* Slide-up Chat Panel */}
      {chatOpen && (
        <div className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-[400px] h-[560px] max-h-[calc(100vh-2rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="bg-[#172554] text-white px-4 py-3 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#2563EB] flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold leading-tight truncate">ClassPulse AI Chat</h3>
                  <p className="text-[10px] text-blue-200 truncate">
                    {user?.role === 'student' ? 'Personal Scope · Privacy-Safe' : 'Live Classroom Intelligence'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => {
                    setChatOpen(false)
                    navigate('/assistant')
                  }}
                  title="Expand full page"
                  className="p-1.5 rounded-lg hover:bg-white/10 text-blue-200 hover:text-white transition"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
                <button
                  onClick={clearChat}
                  title="Clear conversation"
                  className="p-1.5 rounded-lg hover:bg-white/10 text-blue-200 hover:text-white transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setChatOpen(false)}
                  title="Close chat"
                  className="p-1.5 rounded-lg hover:bg-white/10 text-blue-200 hover:text-white transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* AI Mode Selector Pills */}
            <div className="grid grid-cols-4 gap-1 bg-white/10 p-1 rounded-xl">
              {AI_MODES.map((m) => {
                const Icon = MODE_ICONS[m.id] || Sparkles
                const active = aiMode === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setAiMode(m.id)}
                    title={m.description}
                    className={`flex items-center justify-center gap-1 py-1 px-1 rounded-lg text-[10px] font-semibold transition ${
                      active
                        ? 'bg-white text-[#172554] shadow-sm'
                        : 'text-blue-100 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-3 h-3 shrink-0" />
                    <span className="truncate">{m.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8FAFC] dark:bg-slate-950/60">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs space-y-2 shadow-sm ${
                    m.sender === 'user'
                      ? 'bg-[#2563EB] text-white rounded-br-sm'
                      : m.isError
                      ? 'bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-[#DC2626] dark:text-red-300 rounded-bl-sm'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 rounded-bl-sm'
                  }`}
                >
                  {m.sender === 'ai' && (
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#8B5CF6]">
                      <ModeBadgeIcon modeId={m.mode} className="w-3 h-3" />
                      <span>{m.mode} mode</span>
                    </div>
                  )}
                  <div className="space-y-0.5">{m.sender === 'user' ? m.text : renderRichText(m.text)}</div>

                  {m.metrics?.length > 0 && (
                    <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                      {m.metrics.map((met) => (
                        <div key={met.label} className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800/80">
                          <span className="block text-[9px] uppercase text-slate-400">{met.label}</span>
                          <span className="text-[11px] font-bold text-[#172554] dark:text-white">{met.value}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {m.privacy_note && (
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 pt-0.5 flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-[#16A34A] shrink-0" />
                      {m.privacy_note}
                    </p>
                  )}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pl-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8B5CF6]" />
                Thinking in {currentModeMeta.label} mode...
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Quick Prompt Chips */}
          <div className="px-3 py-2 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex gap-1.5 overflow-x-auto shrink-0">
            {suggestedPrompts.slice(0, 3).map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={sending}
                onClick={() => sendMessage(prompt)}
                className="shrink-0 text-[10px] font-medium px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/30 text-slate-600 dark:text-slate-300 transition whitespace-nowrap"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <form onSubmit={handleSubmit} className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2 shrink-0">
            <input
              type="text"
              className="cp-input py-2 text-xs flex-1"
              placeholder={`Ask in ${currentModeMeta.label} mode...`}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              className="cp-btn-primary p-2.5 shrink-0"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  )
}
