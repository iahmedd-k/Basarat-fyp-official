import { refreshSession } from './auth'
import { cachedRequest, getCacheKey, invalidateCache, CACHE_TTLS } from './cache'
import { getApiBase } from './config'

const API_BASE = getApiBase()
const REQUEST_TIMEOUT_MS = 15000

async function fetchWithTimeout(url, options) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timeout)
  }
}

async function networkRequest(endpoint, options = {}, allowRefresh = true) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('basarat_access_token') : null
  const response = await fetchWithTimeout(`${API_BASE}${endpoint}`, {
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
      return requestWithToken(endpoint, session.access_token, options)
    } catch (err) {
      console.warn('Watchlist token refresh attempt failed:', err.message)
    }
  }

  if (!response.ok) {
    let errorDetail = `Watchlist request failed (${response.status})`
    try {
      const payload = await response.json()
      if (payload?.error?.message) {
        errorDetail = payload.error.message
      } else if (payload?.detail) {
        if (Array.isArray(payload.detail)) {
          errorDetail = payload.detail.map((d) => d.msg || JSON.stringify(d)).join(' ')
        } else if (typeof payload.detail === 'string') {
          errorDetail = payload.detail
        }
      }
    } catch {
      // payload not json
    }
    const err = new Error(errorDetail)
    err.status = response.status
    throw err
  }

  return response.status === 204 ? null : response.json()
}

async function requestWithToken(endpoint, token, options = {}) {
  const response = await fetchWithTimeout(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      ...options.headers,
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })
  if (!response.ok) throw new Error(`Watchlist request failed (${response.status})`)
  return response.status === 204 ? null : response.json()
}

async function request(endpoint, options = {}, ttlSeconds = CACHE_TTLS.DYNAMIC, forceRefresh = false) {
  const method = (options.method || 'GET').toUpperCase()
  if (method !== 'GET') {
    const result = await networkRequest(endpoint, options)
    invalidateCache('/watchlists')
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('watchlist-updated'))
    }
    return result
  }
  const key = getCacheKey(endpoint, options)
  return cachedRequest(key, () => networkRequest(endpoint, options), ttlSeconds, forceRefresh)
}

export const watchlistApi = {
  // 1. Get all watchlists of user
  getWatchlists: (force = false) =>
    request('/watchlists', {}, CACHE_TTLS.DYNAMIC, force),

  // 2. Create a new watchlist
  createWatchlist: ({ name, description = null, is_default = false, symbols = null }) =>
    request('/watchlists', {
      method: 'POST',
      body: JSON.stringify({
        name,
        description: description || null,
        is_default: Boolean(is_default),
        symbols: Array.isArray(symbols) && symbols.length > 0 ? symbols : null,
      }),
    }),

  // 3. Get user's default watchlist with live quotes
  getDefaultWatchlist: (force = false) =>
    request('/watchlists/default', {}, CACHE_TTLS.REALTIME, force),

  // 4. Get watchlist details by ID with live quotes
  getWatchlistDetail: (watchlistId, force = false) =>
    request(`/watchlists/${encodeURIComponent(watchlistId)}`, {}, CACHE_TTLS.REALTIME, force),

  // 5. Update watchlist metadata (name, description, is_default)
  updateWatchlist: (watchlistId, { name, description, is_default }) => {
    const body = {}
    if (name !== undefined) body.name = name
    if (description !== undefined) body.description = description
    if (is_default !== undefined) body.is_default = Boolean(is_default)
    return request(`/watchlists/${encodeURIComponent(watchlistId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    })
  },

  // 6. Delete a watchlist
  deleteWatchlist: (watchlistId) =>
    request(`/watchlists/${encodeURIComponent(watchlistId)}`, {
      method: 'DELETE',
    }),

  // 7. Add stock symbol to a specific watchlist
  addWatchlistItem: (watchlistId, { symbol, target_price = null, notes = null }) =>
    request(`/watchlists/${encodeURIComponent(watchlistId)}/items`, {
      method: 'POST',
      body: JSON.stringify({
        symbol: symbol.toUpperCase().trim(),
        target_price: target_price !== null && target_price !== '' && !Number.isNaN(Number(target_price)) ? Number(target_price) : null,
        notes: notes ? notes.trim() : null,
      }),
    }),

  // 8. Update target price or notes for an item
  updateWatchlistItem: (watchlistId, symbolOrItemId, { target_price, notes }) => {
    const body = {}
    if (target_price !== undefined) {
      body.target_price = target_price !== null && target_price !== '' && !Number.isNaN(Number(target_price)) ? Number(target_price) : null
    }
    if (notes !== undefined) {
      body.notes = notes !== null ? notes.trim() : null
    }
    return request(`/watchlists/${encodeURIComponent(watchlistId)}/items/${encodeURIComponent(symbolOrItemId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    })
  },

  // 9. Remove stock symbol or item from watchlist
  removeWatchlistItem: (watchlistId, symbolOrItemId) =>
    request(`/watchlists/${encodeURIComponent(watchlistId)}/items/${encodeURIComponent(symbolOrItemId)}`, {
      method: 'DELETE',
    }),

  // 10. Check if stock is in user's watchlists
  checkWatchlistSymbol: (symbol) =>
    request(`/watchlists/check/${encodeURIComponent(symbol)}`, {}, CACHE_TTLS.REALTIME, true),
}

export default watchlistApi
