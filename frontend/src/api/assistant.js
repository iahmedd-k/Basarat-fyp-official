import { refreshSession } from './auth'
import { cachedRequest, getCacheKey, invalidateCache, CACHE_TTLS } from './cache'
import { getApiBase } from './config'

const API_BASE = getApiBase()


async function networkRequest(endpoint, options = {}, allowRefresh = true) {
  const token = localStorage.getItem('basarat_access_token')
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options.headers,
    },
  })

  if (response.status === 401 && allowRefresh) {
    try {
      const session = await refreshSession()
      return networkRequest(endpoint, {
        ...options,
        headers: { ...options.headers, Authorization: `Bearer ${session.access_token}` },
      }, false)
    } catch (err) {
      console.warn('Assistant request refresh attempt failed:', err.message)
    }
  }

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Assistant request failed' }))
    throw new Error(error.detail || `Assistant request failed (${response.status})`)
  }
  return response.status === 204 ? null : response.json()
}

async function request(endpoint, options = {}, ttlSeconds = CACHE_TTLS.DYNAMIC, forceRefresh = false) {
  const method = (options.method || 'GET').toUpperCase()
  if (method !== 'GET') {
    const res = await networkRequest(endpoint, options)
    if (endpoint.includes('/assistant/conversations')) {
      invalidateCache('/assistant/conversations')
    }
    return res
  }
  const key = getCacheKey(endpoint, options)
  return cachedRequest(key, () => networkRequest(endpoint, options), ttlSeconds, forceRefresh)
}

async function streamChat(message, conversationId, onEvent, signal = null) {
  let token = localStorage.getItem('basarat_access_token')
  let response = await fetch(`${API_BASE}/assistant/chat/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: 'Bearer ' + token }),
    },
    body: JSON.stringify({ message, conversation_id: conversationId || null }),
    signal,
  })

  // Handle 401 token refresh if needed
  if (response.status === 401) {
    try {
      const session = await refreshSession()
      if (session?.access_token) {
        token = session.access_token
        response = await fetch(`${API_BASE}/assistant/chat/stream`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + token,
          },
          body: JSON.stringify({ message, conversation_id: conversationId || null }),
          signal,
        })
      }
    } catch (err) {
      console.warn('Stream chat refresh attempt failed:', err)
    }
  }

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Assistant stream failed' }))
    const msg = error.detail || error.error?.message || error.message || `Assistant stream failed (${response.status})`
    throw new Error(msg)
  }

  if (!response.body) throw new Error('Assistant streaming is unavailable.')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { value, done } = await reader.read()
    if (value) {
      buffer += decoder.decode(value, { stream: !done })
    }

    // Split by SSE double newline boundary (handles \r\n\r\n and \n\n)
    const blocks = buffer.split(/(?:\r?\n){2}/)
    buffer = blocks.pop() || ''

    for (const block of blocks) {
      const lines = block.split(/\r?\n/)
      for (const line of lines) {
        const trimmed = line.trim()
        if (trimmed.startsWith('data:')) {
          const rawData = trimmed.slice(5).trim()
          if (!rawData || rawData === '[DONE]') continue
          try {
            const parsed = JSON.parse(rawData)
            onEvent(parsed)
          } catch {
            // ignore partial json
          }
        }
      }
    }

    if (done) {
      // Process remaining buffer
      if (buffer.trim().startsWith('data:')) {
        const rawData = buffer.trim().slice(5).trim()
        if (rawData && rawData !== '[DONE]') {
          try {
            onEvent(JSON.parse(rawData))
          } catch {}
        }
      }
      break
    }
  }
}

export const assistantApi = {
  chat: (message, conversationId) => request('/assistant/chat', {
    method: 'POST',
    body: JSON.stringify({ message, conversation_id: conversationId || null }),
  }),
  streamChat: (message, conversationId, onEvent, signal) => streamChat(message, conversationId, onEvent, signal),
  getQuickPrompts: (force = false) => request('/assistant/quick-prompts', {}, CACHE_TTLS.DYNAMIC, force),
  listConversations: (force = false) => request('/assistant/conversations?limit=50', {}, CACHE_TTLS.DYNAMIC, force),
  getConversation: (id, force = false) => request(`/assistant/conversations/${encodeURIComponent(id)}`, {}, CACHE_TTLS.DYNAMIC, force),
  createConversation: (title) => request('/assistant/conversations', {
    method: 'POST',
    body: JSON.stringify({ title: title || null }),
  }),
  updateConversation: (id, title) => request(`/assistant/conversations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ title }),
  }),
  deleteConversation: (id) => request(`/assistant/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  regenerate: (id) => request(`/assistant/conversations/${encodeURIComponent(id)}/regenerate`, { method: 'POST' }),
}
