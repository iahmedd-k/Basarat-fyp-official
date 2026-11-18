import { cachedRequest, getCacheKey, CACHE_TTLS } from './cache'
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

async function networkRequest(endpoint, options = {}) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('basarat_access_token') : null
  const response = await fetchWithTimeout(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options.headers,
    },
  })

  if (!response.ok) {
    let errorDetail = `Shariah request failed (${response.status})`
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
      // payload is not json
    }
    const err = new Error(errorDetail)
    err.status = response.status
    throw err
  }

  return response.status === 204 ? null : response.json()
}

async function request(endpoint, options = {}, ttlSeconds = CACHE_TTLS.DYNAMIC, forceRefresh = false) {
  const method = (options.method || 'GET').toUpperCase()
  if (method !== 'GET') {
    return networkRequest(endpoint, options)
  }
  const key = getCacheKey(endpoint, options)
  return cachedRequest(key, () => networkRequest(endpoint, options), ttlSeconds, forceRefresh)
}

export const shariahApi = {
  // 1. Get KMI-30 Shariah compliant constituents
  getKmi30: (force = false) =>
    request('/shariah/kmi30', {}, CACHE_TTLS.STATIC, force),

  // 2. Get Shariah compliance screening for a stock
  getScreening: (symbol, force = false) => {
    const cleanSym = String(symbol || '').trim().toUpperCase()
    return request(`/shariah/${encodeURIComponent(cleanSym)}`, {}, CACHE_TTLS.DYNAMIC, force)
  },

  // 3. Get detailed Shariah screening criteria
  getCriteria: (symbol, force = false) => {
    const cleanSym = String(symbol || '').trim().toUpperCase()
    return request(`/shariah/${encodeURIComponent(cleanSym)}/criteria`, {}, CACHE_TTLS.DYNAMIC, force)
  },

  // 4. Calculate purification amount from dividend income
  getPurification: (symbol, dividendIncome, force = false) => {
    const cleanSym = String(symbol || '').trim().toUpperCase()
    const income = Number(dividendIncome) > 0 ? Number(dividendIncome) : 0
    return request(
      `/shariah/${encodeURIComponent(cleanSym)}/purification?dividend_income=${encodeURIComponent(income)}`,
      {},
      CACHE_TTLS.DYNAMIC,
      force
    )
  },
}

export default shariahApi
