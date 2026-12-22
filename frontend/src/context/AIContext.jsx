import React, { createContext, useContext, useState, useCallback, useEffect } from 'react'
import api, { extractErrorMessage } from '../services/api'

export const AI_MODES = [
  {
    id: 'assistant',
    label: 'Assistant',
    short: 'Balanced',
    color: 'blue',
    description: 'Clear, concise answers grounded in live classroom data.',
  },
  {
    id: 'analyst',
    label: 'Analyst',
    short: 'Deep Data',
    color: 'purple',
    description: 'Quantitative breakdowns, 40/30/30 weights, and trend slopes.',
  },
  {
    id: 'coach',
    label: 'Coach',
    short: 'Action Tips',
    color: 'green',
    description: 'Practical teaching suggestions or supportive student study guidance.',
  },
  {
    id: 'privacy',
    label: 'Privacy',
    short: 'Anonymized',
    color: 'navy',
    description: 'Strict privacy guard: anonymizes student names and audits consent.',
  },
]

const AIContext = createContext(null)

const WELCOME_MSG = {
  id: 'welcome',
  sender: 'ai',
  mode: 'assistant',
  text:
    "Hi! I'm **ClassPulse AI**. Ask me about attendance, engagement scores, quizzes, polls, teaching recommendations, or privacy protections — or switch my **AI Mode** above anytime.",
  metrics: [],
  sources: ['live_db'],
  privacy_note: 'Analyzed locally from your database — no external data sharing.',
  timestamp: new Date().toISOString(),
}

export function AIProvider({ children }) {
  const [aiMode, setAiModeState] = useState(() => localStorage.getItem('classpulse_ai_mode') || 'assistant')
  const [chatOpen, setChatOpen] = useState(false)
  const [messages, setMessages] = useState(() => {
    try {
      const saved = sessionStorage.getItem('classpulse_chat_messages')
      return saved ? JSON.parse(saved) : [WELCOME_MSG]
    } catch {
      return [WELCOME_MSG]
    }
  })
  const [suggestedPrompts, setSuggestedPrompts] = useState([
    "Summarize today's attendance status",
    'Who has low attendance below 75%?',
    'What are the top AI recommendations right now?',
    'How is classroom engagement trending?',
  ])
  const [sending, setSending] = useState(false)

  useEffect(() => {
    sessionStorage.setItem('classpulse_chat_messages', JSON.stringify(messages.slice(-40)))
  }, [messages])

  const setAiMode = useCallback((mode) => {
    setAiModeState(mode)
    localStorage.setItem('classpulse_ai_mode', mode)
  }, [])

  const sendMessage = useCallback(
    async (text) => {
      const trimmed = (text || '').trim()
      if (!trimmed || sending) return

      const userMsg = {
        id: `u-${Date.now()}`,
        sender: 'user',
        text: trimmed,
        mode: aiMode,
        timestamp: new Date().toISOString(),
      }
      setMessages((prev) => [...prev, userMsg])
      setSending(true)

      try {
        const { data } = await api.post('/ai/chat', {
          message: trimmed,
          mode: aiMode,
        })
        const aiMsg = {
          id: `a-${Date.now()}`,
          sender: 'ai',
          mode: data.mode || aiMode,
          text: data.reply,
          metrics: data.metrics || [],
          sources: data.sources || [],
          privacy_note: data.privacy_note,
          timestamp: data.timestamp || new Date().toISOString(),
        }
        setMessages((prev) => [...prev, aiMsg])
        if (data.suggested_prompts?.length) {
          setSuggestedPrompts(data.suggested_prompts)
        }
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            sender: 'ai',
            mode: aiMode,
            isError: true,
            text: extractErrorMessage(err, 'Unable to reach ClassPulse AI right now.'),
            metrics: [],
            sources: [],
            timestamp: new Date().toISOString(),
          },
        ])
      } finally {
        setSending(false)
      }
    },
    [aiMode, sending]
  )

  const clearChat = useCallback(() => {
    setMessages([WELCOME_MSG])
    sessionStorage.removeItem('classpulse_chat_messages')
  }, [])

  const currentModeMeta = AI_MODES.find((m) => m.id === aiMode) || AI_MODES[0]

  return (
    <AIContext.Provider
      value={{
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
      }}
    >
      {children}
    </AIContext.Provider>
  )
}

export function useAI() {
  const ctx = useContext(AIContext)
  if (!ctx) throw new Error('useAI must be used within AIProvider')
  return ctx
}
