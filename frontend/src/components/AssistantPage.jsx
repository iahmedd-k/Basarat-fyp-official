import React, { useState, useEffect, useRef, useCallback } from 'react'
import ProHeader from './ProHeader'
import { assistantApi } from '../api/assistant'
import { getStoredUser } from '../api/auth'

// SVG Category Icons (strictly no emojis)
function PromptIcon({ type, className = 'w-3.5 h-3.5' }) {
  if (type === 'chart') {
    return (
      <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
      </svg>
    )
  }
  if (type === 'building') {
    return (
      <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
      </svg>
    )
  }
  if (type === 'shariah') {
    return (
      <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
      </svg>
    )
  }
  if (type === 'shield') {
    return (
      <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
      </svg>
    )
  }
  if (type === 'news') {
    return (
      <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" />
      </svg>
    )
  }
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
    </svg>
  )
}

// Markdown-style text renderer for structured AI answers
function FormattedAssistantMessage({ content, isStreaming }) {
  const textContent =
    typeof content === 'string'
      ? content
      : content != null
      ? typeof content === 'object'
        ? JSON.stringify(content)
        : String(content)
      : ''

  if (!textContent) {
    if (isStreaming) {
      return (
        <div className="flex items-center gap-1.5 py-1 text-slate-400 dark:text-slate-500 text-xs">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse delay-150" />
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse delay-300" />
          <span className="ml-1 text-slate-500 dark:text-slate-400 font-medium">Analyzing market context...</span>
        </div>
      )
    }
    return null
  }

  const lines = textContent.split('\n')
  const elements = []
  let listBuffer = []
  let isNumberList = false

  const flushList = (keyPrefix) => {
    if (listBuffer.length > 0) {
      if (isNumberList) {
        elements.push(
          <ol key={`${keyPrefix}-numlist`} className="list-decimal list-outside ml-5 space-y-1.5 my-2">
            {listBuffer.map((item, idx) => (
              <li key={idx} className="leading-relaxed">
                {formatInline(item)}
              </li>
            ))}
          </ol>
        )
      } else {
        elements.push(
          <ul key={`${keyPrefix}-bullist`} className="list-disc list-outside ml-5 space-y-1.5 my-2">
            {listBuffer.map((item, idx) => (
              <li key={idx} className="leading-relaxed">
                {formatInline(item)}
              </li>
            ))}
          </ul>
        )
      }
      listBuffer = []
      isNumberList = false
    }
  }

  function formatInline(text) {
    if (!text || typeof text !== 'string') return String(text || '')
    const parts = []
    const regex = /(\*\*.*?\*\*|`.*?`)/g
    let lastIndex = 0
    let match

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push(text.slice(lastIndex, match.index))
      }
      const raw = match[0]
      if (raw.startsWith('**') && raw.endsWith('**')) {
        parts.push(
          <strong key={match.index} className="font-semibold text-slate-900 dark:text-white">
            {raw.slice(2, -2)}
          </strong>
        )
      } else if (raw.startsWith('`') && raw.endsWith('`')) {
        parts.push(
          <code
            key={match.index}
            className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 font-mono text-xs border border-slate-200/60 dark:border-slate-700/60"
          >
            {raw.slice(1, -1)}
          </code>
        )
      }
      lastIndex = regex.lastIndex
    }

    if (lastIndex < text.length) {
      parts.push(text.slice(lastIndex))
    }

    return parts.length > 0 ? parts : text
  }

  lines.forEach((line, index) => {
    const trimmed = line.trim()

    if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
      flushList(`pre-h-${index}`)
      const headerText = trimmed.replace(/^#{2,3}\s+/, '')
      elements.push(
        <h4 key={`h-${index}`} className="font-bold text-slate-900 dark:text-slate-100 text-sm sm:text-base mt-3 mb-1.5 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block shrink-0" />
          {formatInline(headerText)}
        </h4>
      )
      return
    }

    const numMatch = trimmed.match(/^(\d+)\.\s+(.+)$/)
    if (numMatch) {
      if (listBuffer.length > 0 && !isNumberList) {
        flushList(`switch-num-${index}`)
      }
      isNumberList = true
      listBuffer.push(numMatch[2])
      return
    }

    if (trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• ')) {
      if (listBuffer.length > 0 && isNumberList) {
        flushList(`switch-bul-${index}`)
      }
      isNumberList = false
      listBuffer.push(trimmed.replace(/^[-*•]\s+/, ''))
      return
    }

    if (!trimmed) {
      flushList(`empty-${index}`)
      return
    }

    flushList(`para-${index}`)
    elements.push(
      <p key={`p-${index}`} className="leading-relaxed my-1.5">
        {formatInline(line)}
      </p>
    )
  })

  flushList('final')

  return (
    <div className="space-y-1 text-slate-700 dark:text-slate-200 text-sm leading-relaxed select-text">
      {elements}
      {isStreaming && (
        <span className="inline-block w-2 h-4 bg-emerald-500 animate-pulse ml-0.5 align-middle rounded-xs" />
      )}
    </div>
  )
}

const DEFAULT_PROMPTS = [
  {
    id: 'market-overview',
    iconType: 'chart',
    label: 'Market Overview',
    prompt: 'What is driving the Pakistan market (KSE-100) today?',
  },
  {
    id: 'stock-research',
    iconType: 'building',
    label: 'Stock Research',
    prompt: 'Give me a balanced view of OGDC including fundamentals and key risks.',
  },
  {
    id: 'shariah-screening',
    iconType: 'shariah',
    label: 'Shariah Screening',
    prompt: 'Which companies are currently KMI-30 Shariah compliant and why?',
  },
  {
    id: 'risk-volatility',
    iconType: 'shield',
    label: 'Risk & Volatility',
    prompt: 'Explain Value-at-Risk (VaR) in simple terms for PSX stocks.',
  },
  {
    id: 'news-summary',
    iconType: 'news',
    label: 'News Summary',
    prompt: 'Summarize the most impactful financial news for Pakistani equities today.',
  },
]

export default function AssistantPage({
  onBack,
  onDashboard,
  onMarket,
  onPortfolio,
  onNews,
  onWatchlist,
  onShariah,
  onAssistant,
  onRisk,
  onSettings,
  onLogout,
  onOpenSearch,
  user: userProp,
  onRequireAuth,
}) {
  const user = userProp || getStoredUser()

  // State
  const [conversations, setConversations] = useState([])
  const [conversationId, setConversationId] = useState(null)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [streaming, setStreaming] = useState(false)
  const [error, setError] = useState('')
  const [showHistory, setShowHistory] = useState(false)
  const [copiedId, setCopiedId] = useState(null)

  // Title editing state
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')

  // Quick prompts (strictly string values for label & prompt)
  const [quickPrompts, setQuickPrompts] = useState(DEFAULT_PROMPTS)

  // Refs
  const messagesEndRef = useRef(null)
  const textareaRef = useRef(null)
  const abortControllerRef = useRef(null)

  // Load conversations on mount
  useEffect(() => {
    let mounted = true
    assistantApi
      .listConversations()
      .then((result) => {
        if (mounted) {
          setConversations(result?.conversations || [])
        }
      })
      .catch(() => {
        if (mounted) setConversations([])
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })

    // Fetch quick prompts from backend
    // Backend schema: { prompts: [{ id: string, label: string, message: string }] }
    assistantApi
      .getQuickPrompts()
      .then((res) => {
        if (mounted && Array.isArray(res?.prompts) && res.prompts.length > 0) {
          const iconTypes = ['chart', 'building', 'shariah', 'shield', 'news']
          const safePrompts = res.prompts.map((p, idx) => {
            const promptText =
              typeof p === 'string'
                ? p
                : p?.message || p?.prompt || p?.text || p?.label || ''
            const labelText =
              typeof p === 'object' && p !== null
                ? p.label || p.title || 'Insight'
                : 'Insight'

            return {
              id: (typeof p === 'object' && p?.id) ? String(p.id) : `prompt-${idx}`,
              iconType: iconTypes[idx % iconTypes.length] || 'chart',
              label: String(labelText),
              prompt: String(promptText),
            }
          })
          setQuickPrompts(safePrompts)
        }
      })
      .catch(() => {})

    return () => {
      mounted = false
    }
  }, [])

  // Auto-scroll to bottom of messages
  const scrollToBottom = useCallback((smooth = true) => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({
        behavior: smooth ? 'smooth' : 'auto',
        block: 'end',
      })
    }
  }, [])

  useEffect(() => {
    scrollToBottom(false)
  }, [conversationId])

  useEffect(() => {
    scrollToBottom(true)
  }, [messages, streaming])

  // Select conversation
  async function selectConversation(id) {
    if (streaming) return
    setError('')
    setShowHistory(false)
    try {
      const result = await assistantApi.getConversation(id)
      setConversationId(id)
      setMessages(Array.isArray(result?.messages) ? result.messages : [])
    } catch (requestError) {
      setError(requestError.message || 'Failed to load conversation')
    }
  }

  // Start fresh conversation
  function startNewConversation() {
    if (streaming && abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    setConversationId(null)
    setMessages([])
    setInput('')
    setError('')
    setShowHistory(false)
    setEditingTitle(false)
    setTimeout(() => textareaRef.current?.focus(), 50)
  }

  // Rename active conversation
  async function renameConversation() {
    if (!conversationId) return
    const title = titleDraft.trim()
    if (!title) {
      setEditingTitle(false)
      return
    }
    try {
      const updated = await assistantApi.updateConversation(conversationId, title)
      setConversations((current) =>
        current.map((item) => (item.id === updated.id ? { ...item, title: updated.title } : item))
      )
      setEditingTitle(false)
    } catch (requestError) {
      setError(requestError.message || 'Failed to rename conversation')
    }
  }

  // Delete conversation
  async function removeConversation(id = conversationId) {
    if (!id || !window.confirm('Delete this conversation?')) return
    try {
      await assistantApi.deleteConversation(id)
      setConversations((current) => current.filter((item) => item.id !== id))
      if (id === conversationId) {
        startNewConversation()
      }
    } catch (requestError) {
      setError(requestError.message || 'Failed to delete conversation')
    }
  }

  // Abort generation
  function handleStopGeneration() {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
    setStreaming(false)
    setSending(false)
  }

  // Submit message via streaming SSE
  async function submitMessage(e, overrideText = null) {
    if (e && e.preventDefault) e.preventDefault()
    const rawMessage = overrideText !== null ? overrideText : input
    const message = (typeof rawMessage === 'string' ? rawMessage : String(rawMessage || '')).trim()
    if (!message || sending || streaming) return

    setInput('')
    setError('')

    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }

    const userMsgId = `user-${Date.now()}`
    const assistantMsgId = `assistant-${Date.now()}`

    setMessages((current) => [
      ...current,
      { id: userMsgId, role: 'user', content: message, created_at: new Date().toISOString() },
      { id: assistantMsgId, role: 'assistant', content: '', isStreaming: true, created_at: new Date().toISOString() },
    ])

    setSending(true)
    setStreaming(true)

    const abortController = new AbortController()
    abortControllerRef.current = abortController

    try {
      let accumulatedText = ''

      await assistantApi.streamChat(
        message,
        conversationId,
        (event) => {
          if (event.event === 'start' && event.conversation_id) {
            setConversationId(event.conversation_id)
          }

          if (event.event === 'chunk') {
            accumulatedText += event.chunk || ''
            setMessages((current) =>
              current.map((item) =>
                item.id === assistantMsgId ? { ...item, content: accumulatedText, isStreaming: true } : item
              )
            )
          }

          if (event.event === 'replace') {
            accumulatedText = event.replace || accumulatedText
            setMessages((current) =>
              current.map((item) =>
                item.id === assistantMsgId ? { ...item, content: accumulatedText, isStreaming: true } : item
              )
            )
          }

          if (event.event === 'done') {
            if (event.conversation_id) {
              setConversationId(event.conversation_id)
            }
            if (event.full_response) {
              accumulatedText = event.full_response
            }
            setMessages((current) =>
              current.map((item) =>
                item.id === assistantMsgId ? { ...item, content: accumulatedText, isStreaming: false } : item
              )
            )
          }

          if (event.event === 'error') {
            throw new Error(event.error || 'Assistant stream returned an error')
          }
        },
        abortController.signal
      )

      setMessages((current) =>
        current.map((item) =>
          item.id === assistantMsgId ? { ...item, isStreaming: false } : item
        )
      )

      assistantApi
        .listConversations(true)
        .then((res) => {
          if (res?.conversations) setConversations(res.conversations)
        })
        .catch(() => {})
    } catch (requestError) {
      if (requestError.name === 'AbortError') {
        setMessages((current) =>
          current.map((item) =>
            item.id === assistantMsgId ? { ...item, isStreaming: false } : item
          )
        )
      } else {
        const errorMsg = requestError.message || 'Failed to complete message stream'
        setError(errorMsg)
        setMessages((current) =>
          current.map((item) =>
            item.id === assistantMsgId && !item.content
              ? { ...item, content: `${errorMsg}. Please try asking again.`, isStreaming: false }
              : { ...item, isStreaming: false }
          )
        )
      }
    } finally {
      setSending(false)
      setStreaming(false)
      abortControllerRef.current = null
    }
  }

  // Copy text to clipboard
  const handleCopy = (id, text) => {
    if (!text) return
    const str = typeof text === 'string' ? text : JSON.stringify(text)
    navigator.clipboard.writeText(str).then(() => {
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 2000)
    })
  }

  // Keyboard and auto-height handler
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submitMessage(e)
    }
  }

  const handleTextareaInput = (e) => {
    setInput(e.target.value)
    e.target.style.height = 'auto'
    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`
  }

  const activeConversation = conversations.find((item) => item.id === conversationId)

  return (
    <main className="h-screen max-h-screen flex flex-col bg-slate-100/70 dark:bg-slate-950 overflow-hidden font-sans select-text">
      {/* Universal Top ProHeader */}
      <div className="shrink-0 z-30">
        <ProHeader
          active="assistant"
          onDashboard={onDashboard || onBack}
          onMarket={onMarket}
          onPortfolio={onPortfolio}
          onNews={onNews}
          onWatchlist={onWatchlist}
          onShariah={onShariah}
          onAssistant={onAssistant || (() => {})}
          onRisk={onRisk}
          onSettings={onSettings}
          onLogout={onLogout}
          onOpenSearch={onOpenSearch}
          onRequireAuth={onRequireAuth}
        />
      </div>

      {/* Main Workspace Stage - Pop Box Centered Container */}
      <section className="flex-1 min-h-0 flex items-center justify-center p-2 sm:p-4 md:p-5 overflow-hidden">
        <div className="relative w-full max-w-4xl h-full max-h-[calc(100vh-4.75rem)] bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-slate-900/10 dark:shadow-black/50 flex flex-col overflow-hidden">

          {/* Pop Box Header Bar */}
          <header className="h-14 sm:h-16 px-4 sm:px-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md z-20">
            {/* Left Brand & Active Conversation Info */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white shadow-md shadow-emerald-500/20 shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
                {streaming && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                  </span>
                )}
              </div>

              <div className="min-w-0">
                {editingTitle ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      renameConversation()
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={titleDraft}
                      onChange={(e) => setTitleDraft(e.target.value)}
                      className="px-2 py-0.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 rounded border border-slate-300 dark:border-slate-700 outline-none focus:ring-1 focus:ring-emerald-500"
                      autoFocus
                    />
                    <button
                      type="submit"
                      className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold px-1.5 py-0.5 rounded hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTitle(false)}
                      className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 px-1 py-0.5"
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center gap-2">
                    <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate max-w-[180px] sm:max-w-xs md:max-w-sm">
                      {String(activeConversation?.title || 'Basarat AI Copilot')}
                    </h2>
                    {conversationId && (
                      <button
                        type="button"
                        onClick={() => {
                          setTitleDraft(String(activeConversation?.title || ''))
                          setEditingTitle(true)
                        }}
                        title="Rename conversation"
                        className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 p-0.5 rounded transition-colors"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                        </svg>
                      </button>
                    )}
                  </div>
                )}
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className={`inline-block w-1.5 h-1.5 rounded-full ${streaming ? 'bg-emerald-500 animate-pulse' : 'bg-emerald-500'}`} />
                  <span>{streaming ? 'Generating response...' : 'PSX Investment Intelligence'}</span>
                </div>
              </div>
            </div>

            {/* Right Action Buttons */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* History Drawer Toggle Button */}
              <button
                type="button"
                onClick={() => setShowHistory(!showHistory)}
                title="Chat History"
                className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  showHistory
                    ? 'bg-slate-100 dark:bg-slate-800 text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span className="hidden sm:inline">History</span>
                {conversations.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                    {conversations.length}
                  </span>
                )}
              </button>

              {/* New Chat Button */}
              <button
                type="button"
                onClick={startNewConversation}
                title="Start new conversation"
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
                </svg>
                <span className="hidden sm:inline">New Chat</span>
              </button>

              {/* Active Conversation Delete */}
              {conversationId && (
                <button
                  type="button"
                  onClick={() => removeConversation(conversationId)}
                  title="Delete current chat"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              )}

              {/* Close Button (Navigates to Dashboard) */}
              <button
                type="button"
                onClick={onBack || onDashboard}
                title="Close AI Assistant"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ml-1"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </header>

          {/* Main Chat Area with Overlay History Drawer */}
          <div className="relative flex-1 min-h-0 flex overflow-hidden">

            {/* Slide-over Conversations Drawer */}
            {showHistory && (
              <div
                className="absolute inset-0 bg-slate-900/20 backdrop-blur-xs z-30 transition-opacity"
                onClick={() => setShowHistory(false)}
              />
            )}
            <aside
              className={`absolute inset-y-0 left-0 w-72 sm:w-80 bg-white/98 dark:bg-slate-900/98 backdrop-blur-md border-r border-slate-200 dark:border-slate-800 z-40 flex flex-col shadow-2xl transition-transform duration-300 ease-out ${
                showHistory ? 'translate-x-0' : '-translate-x-full pointer-events-none'
              }`}
            >
              <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-emerald-600 dark:text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                  </svg>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">
                    Conversations
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHistory(false)}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Start New Chat in drawer */}
              <div className="p-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={startNewConversation}
                  className="w-full py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors border border-emerald-200/50 dark:border-emerald-800/50"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                  </svg>
                  <span>Start New Conversation</span>
                </button>
              </div>

              {/* Conversations List */}
              <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
                {loading && (
                  <div className="py-6 text-center text-xs text-slate-400">Loading history...</div>
                )}
                {!loading && conversations.length === 0 && (
                  <div className="py-8 px-4 text-center text-xs text-slate-400">
                    No saved chats yet. Start asking questions to build your research log.
                  </div>
                )}
                {!loading &&
                  conversations.map((c) => {
                    const isActive = c.id === conversationId
                    const dateFormatted = c.updated_at
                      ? new Date(c.updated_at).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        })
                      : ''

                    return (
                      <div
                        key={c.id}
                        className={`group relative flex items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-semibold border border-emerald-200/60 dark:border-emerald-800/40'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                        }`}
                        onClick={() => selectConversation(c.id)}
                      >
                        <div className="min-w-0 flex-1 pr-2">
                          <p className="truncate">{String(c.title || 'Investment Discussion')}</p>
                          {dateFormatted && (
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal">
                              {dateFormatted}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            removeConversation(c.id)
                          }}
                          title="Delete chat"
                          className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-500 rounded transition-opacity"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    )
                  })}
              </div>
            </aside>

            {/* Scrollable Chat Messages Container */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
              {/* Empty State / Welcome Screen */}
              {messages.length === 0 && (
                <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto py-4">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25 mb-3.5">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                  </div>

                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 mb-1">
                    What would you like to understand?
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mb-6 leading-relaxed">
                    Ask questions on Pakistan equities, valuations, KMI-30 Shariah criteria, portfolio risk, or breaking market news.
                  </p>

                  {/* Suggestion Prompts Grid (Zero Emojis, Pure SVG) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full text-left">
                    {quickPrompts.slice(0, 4).map((p) => {
                      const promptLabel = typeof p?.label === 'string' ? p.label : String(p?.label || 'Insight')
                      const promptText = typeof p?.prompt === 'string' ? p.prompt : String(p?.prompt || '')

                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => submitMessage(null, promptText)}
                          className="group flex flex-col justify-between p-3 rounded-xl bg-slate-50 hover:bg-emerald-50/60 dark:bg-slate-800/50 dark:hover:bg-slate-800 border border-slate-200/80 hover:border-emerald-300 dark:border-slate-700/60 dark:hover:border-emerald-700/60 transition-all text-left shadow-2xs"
                        >
                          <div className="flex items-center gap-1.5 mb-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                            <PromptIcon type={p.iconType} />
                            <span>{promptLabel}</span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed group-hover:text-slate-900 dark:group-hover:text-white">
                            {promptText}
                          </p>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Message History */}
              {messages.map((msg) => {
                const isUser = msg.role === 'user'

                return (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-2.5 sm:gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {/* Assistant Avatar */}
                    {!isUser && (
                      <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                        </svg>
                      </div>
                    )}

                    {/* Message Bubble Container */}
                    <div
                      className={`relative group max-w-[88%] sm:max-w-[80%] rounded-2xl px-4 py-3 text-sm shadow-2xs ${
                        isUser
                          ? 'bg-slate-900 text-white dark:bg-emerald-600 dark:text-white rounded-tr-xs ml-auto'
                          : 'bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-xs'
                      }`}
                    >
                      {/* Author Label */}
                      <div className="flex items-center justify-between gap-3 mb-1 text-[10px] font-semibold text-slate-400 dark:text-slate-400">
                        <span>{isUser ? 'You' : 'Basarat AI'}</span>
                        {!isUser && msg.content && (
                          <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center gap-1"
                              title="Copy text"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <svg className="w-3 h-3 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                                  </svg>
                                  <span className="text-emerald-500">Copied</span>
                                </>
                              ) : (
                                <>
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                  </svg>
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Content */}
                      {isUser ? (
                        <p className="whitespace-pre-wrap leading-relaxed select-text">
                          {typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content)}
                        </p>
                      ) : (
                        <FormattedAssistantMessage content={msg.content} isStreaming={msg.isStreaming} />
                      )}
                    </div>
                  </div>
                )
              })}

              {/* Bottom anchor for scrolling */}
              <div ref={messagesEndRef} className="h-1" />
            </div>
          </div>

          {/* Error Banner (No Emojis, Pure SVG) */}
          {error && (
            <div className="px-4 py-2 bg-rose-50 dark:bg-rose-950/40 border-t border-rose-200 dark:border-rose-900/60 flex items-center justify-between text-xs text-rose-700 dark:text-rose-300 shrink-0">
              <div className="flex items-center gap-1.5">
                <svg className="w-4 h-4 shrink-0 text-rose-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setError('')}
                aria-label="Dismiss error"
                className="text-rose-500 hover:text-rose-700 ml-2 p-0.5 rounded"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          )}

          {/* Docked Bottom Composer */}
          <footer className="shrink-0 p-3 sm:p-4 bg-white/95 dark:bg-slate-900/95 border-t border-slate-100 dark:border-slate-800 backdrop-blur-md z-20">
            <form onSubmit={submitMessage} className="relative">
              <div className="flex items-end gap-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-2 focus-within:ring-2 focus-within:ring-emerald-500/40 focus-within:border-emerald-500 transition-all">
                {/* Auto-growing Textarea */}
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={handleTextareaInput}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask about stocks, KSE-100, Shariah screening, news, or portfolio..."
                  rows={1}
                  maxLength={4000}
                  className="flex-1 bg-transparent border-0 resize-none outline-none text-slate-900 dark:text-slate-100 placeholder-slate-400 text-xs sm:text-sm px-2 py-1 max-h-24 min-h-[36px] leading-relaxed"
                />

                {/* Send / Stop Streaming Button */}
                {streaming ? (
                  <button
                    type="button"
                    onClick={handleStopGeneration}
                    title="Stop generation"
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center transition-colors shadow-sm shrink-0"
                  >
                    <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                      <rect x="6" y="6" width="12" height="12" rx="2" />
                    </svg>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={sending || !input.trim()}
                    aria-label="Send message"
                    title="Send message (Enter)"
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white flex items-center justify-center transition-all disabled:opacity-30 disabled:cursor-not-allowed shadow-sm shrink-0"
                  >
                    {sending ? (
                      <svg className="w-4 h-4 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 12h14m-7-7l7 7-7 7" />
                      </svg>
                    )}
                  </button>
                )}
              </div>
            </form>

            {/* Educational Disclaimer */}
            <p className="mt-1.5 text-center text-[10px] text-slate-400 dark:text-slate-500">
              Educational FYP demonstration only. Basarat AI provides research context, not professional or personalized financial advice.
            </p>
          </footer>

        </div>
      </section>
    </main>
  )
}
