import { refreshSession } from './auth'
import { cachedRequest, getCacheKey, invalidateCache, CACHE_TTLS } from './cache'
import { getApiBase } from './config'
import { watchlistApi } from './watchlist'
import { shariahApi } from './shariah'

const API_BASE = getApiBase()

const REQUEST_TIMEOUT_MS = 15000

const MARKET_INDEX_NAMES = {
  KSE100: 'KSE-100',
  KSE30: 'KSE-30',
  KMI30: 'KMI-30',
}

function normalizeMarketIndices(response) {
  if (!Array.isArray(response?.indices)) return response

  return {
    ...response,
    indices: response.indices.map((item) => {
      const code = String(item?.code || item?.index || '')
        .replace(/[^a-z0-9]/gi, '')
        .toUpperCase()
      const index = MARKET_INDEX_NAMES[code]
      return index ? { ...item, index } : item
    }),
  }
}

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
  const token = localStorage.getItem('basarat_access_token')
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
      console.warn('Dashboard request refresh attempt failed:', err.message)
    }
  }

  if (!response.ok) throw new Error(`Dashboard request failed (${response.status})`)
  return response.status === 204 ? null : response.json()
}

async function requestWithToken(endpoint, token, options = {}) {
  const response = await fetchWithTimeout(`${API_BASE}${endpoint}`, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw new Error(`Dashboard request failed (${response.status})`)
  return response.status === 204 ? null : response.json()
}

async function request(endpoint, options = {}, ttlSeconds = CACHE_TTLS.DYNAMIC, forceRefresh = false) {
  const method = (options.method || 'GET').toUpperCase()
  if (method !== 'GET') {
    const result = await networkRequest(endpoint, options)
    if (endpoint.includes('/portfolio')) {
      invalidateCache('/portfolio')
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('portfolio-updated'))
      }
    }
    if (endpoint.includes('/watchlists')) {
      invalidateCache('/watchlists')
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('watchlist-updated'))
      }
    }
    if (endpoint.includes('/recommendations')) invalidateCache('/recommendations')
    if (endpoint.includes('/alerts')) invalidateCache('/alerts')
    return result
  }
  const key = getCacheKey(endpoint, options)
  return cachedRequest(key, () => networkRequest(endpoint, options), ttlSeconds, forceRefresh)
}

export const dashboardApi = {
  getIndices: async (force = false) =>
    normalizeMarketIndices(await request('/market/indices', {}, CACHE_TTLS.REALTIME, force)),
  getKse100Constituents: () => request('/market/indices/kse-100', {}, CACHE_TTLS.STATIC),
  getKse30Constituents: () => request('/market/indices/kse-30', {}, CACHE_TTLS.STATIC),
  getKmi30Constituents: () => request('/market/indices/kmi-30', {}, CACHE_TTLS.STATIC),
  getMarketStatus: (force = false) => request('/news/market-status', {}, CACHE_TTLS.REALTIME, force),
  getGainers: (limit = 10, force = false) => request(`/market/gainers?limit=${limit}`, {}, CACHE_TTLS.REALTIME, force),
  getLosers: (limit = 10, force = false) => request(`/market/losers?limit=${limit}`, {}, CACHE_TTLS.REALTIME, force),
  getMostActive: (limit = 10, force = false) => request(`/market/volume-spikes?limit=${limit}`, {}, CACHE_TTLS.REALTIME, force),
  getCuratedStocks: (category = 'high_dividend_yield', limit = 10, force = false) =>
    request(`/market/curated?category=${encodeURIComponent(category)}&limit=${limit}`, {}, CACHE_TTLS.DYNAMIC, force),
  getSectorPerformance: () => request('/market/sectors/performance', {}, CACHE_TTLS.DYNAMIC),
  getQuotes: (params = {}, force = false) => {
    const query = new URLSearchParams(
      Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
    ).toString()
    return request(`/market/quotes${query ? `?${query}` : ''}`, {}, CACHE_TTLS.REALTIME, force)
  },
  getAllStocks: (params = {}) => {
    const query = new URLSearchParams(
      Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
    ).toString()
    return request(`/market/all-stocks${query ? `?${query}` : ''}`)
  },
  getPortfolio: (force = false) => request('/portfolio', {}, CACHE_TTLS.REALTIME, force),
  getHoldings: (force = false) => request('/portfolio/holdings', {}, CACHE_TTLS.REALTIME, force),
  getHolding: (symbol) => request(`/portfolio/holdings/${encodeURIComponent(symbol)}`),
  getNews: () => request('/news?limit=5'),
  getSentiment: (force = false) => request('/market/sentiment-overview', {}, CACHE_TTLS.REALTIME, force),
  getConstituents: (code, force = false) => request(`/market/indices/${code}`, {}, CACHE_TTLS.REALTIME, force),
  searchStocks: (query, limit = 10) => request(`/stocks/search?q=${encodeURIComponent(query)}&limit=${limit}`),
  getStockOverview: (symbol, force = false) => request(`/stocks/${encodeURIComponent(symbol)}/overview`, {}, CACHE_TTLS.REALTIME, force),
  getPriceHistory: (symbol, range = '1M', force = false) => {
    // Map UI timeframe requests to valid backend API ranges: '1D' | '1W' | '1M' | '1Y'
    let apiRange = '1M'
    if (range === '1D') {
      apiRange = '1D'
    } else if (range === '7D' || range === '1W') {
      apiRange = '1W'
    } else if (range === '1M') {
      apiRange = '1M'
    } else if (range === '6M' || range === '1Y' || range === '5Y' || range === 'ALL') {
      apiRange = '1Y'
    }
    return request(`/stocks/${encodeURIComponent(symbol)}/price-history?range=${apiRange}`, {}, CACHE_TTLS.DYNAMIC, force)
  },
  getTechnicalIndicators: (symbol, params = {}) => {
    const query = new URLSearchParams(
      Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
    ).toString()
    return request(`/stocks/${encodeURIComponent(symbol)}/technical-indicators${query ? `?${query}` : ''}`)
  },
  getFundamentals: (symbol) => request(`/stocks/${encodeURIComponent(symbol)}/fundamentals`),
  getStockNews: (symbol) => request(`/stocks/${encodeURIComponent(symbol)}/news?limit=5`),
  getForecast: (symbol, horizon = '1D') => request(`/forecast/${encodeURIComponent(symbol)}?horizon=${horizon}`),
  getForecastHistory: (symbol, limit = 30) => request(`/forecast/${encodeURIComponent(symbol)}/history?limit=${limit}`),
  getShariah: (symbol, force = false) => shariahApi.getScreening(symbol, force),
  getShariahCriteria: (symbol, force = false) => shariahApi.getCriteria(symbol, force),
  getShariahPurification: (symbol, dividendIncomeOrQty, holdingValue = null, force = false) => {
    let income = dividendIncomeOrQty
    if (holdingValue !== null && !Number.isNaN(Number(holdingValue))) {
      income = Number(holdingValue)
    }
    return shariahApi.getPurification(symbol, income, force)
  },
  getKmi30Shariah: (force = false) => shariahApi.getKmi30(force),
  getPortfolioPnl: (force = false) => request('/portfolio/pnl', {}, CACHE_TTLS.REALTIME, force),
  getPortfolioAllocation: (force = false) => request('/portfolio/allocation', {}, CACHE_TTLS.REALTIME, force),
  getPortfolioPerformance: (period = '1M', force = false) => request(`/portfolio/performance?period=${period}`, {}, CACHE_TTLS.REALTIME, force),
  getTransactions: (force = false) => request('/portfolio/transactions?limit=20', {}, CACHE_TTLS.REALTIME, force),
  getTransaction: (id) => request(`/portfolio/transactions/${encodeURIComponent(id)}`),
  createTransaction: (transaction) => request('/portfolio/transactions', { method: 'POST', body: JSON.stringify(transaction) }),
  createCompletedTrade: (trade) => request('/portfolio/transactions/completed-trade', { method: 'POST', body: JSON.stringify(trade) }),
  updateTransaction: (id, transaction) => request(`/portfolio/transactions/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(transaction) }),
  deleteTransaction: (id) => request(`/portfolio/transactions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getAlertRules: () => request('/alerts/rules'),
  createAlertRule: (rule) => request('/alerts/rules', { method: 'POST', body: JSON.stringify(rule) }),
  updateAlertRule: (id, rule) => request(`/alerts/rules/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(rule) }),
  deleteAlertRule: (id) => request(`/alerts/rules/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getAlerts: () => request('/alerts?limit=20'),
  markAlertRead: (id) => request(`/alerts/${encodeURIComponent(id)}/read`, { method: 'PATCH' }),
  getNotifications: () => request('/notifications?limit=20'),
  markNotificationRead: (id) => request(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' }),
  updateNotificationPreferences: (preferences) => request('/users/me/notification-preferences', { method: 'PATCH', body: JSON.stringify(preferences) }),
  getRiskVar: (confidence = 95, horizon = '1D') => request(`/risk/var?confidence=${confidence}&horizon=${horizon}`),
  getStressTest: (scenario = '2008_crash') => request(`/risk/stress-test?scenario=${scenario}`),
  startMonteCarlo: (payload) => request('/risk/monte-carlo', { method: 'POST', body: JSON.stringify(payload) }),
  getMonteCarlo: (jobId) => request(`/risk/monte-carlo/${encodeURIComponent(jobId)}`),
  getEvents: (params = {}) => {
    const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== ''))
    return request(`/events/calendar${query.toString() ? `?${query}` : ''}`)
  },
  registerDevice: (device) => request('/devices/register', { method: 'POST', body: JSON.stringify(device) }),
  unregisterDevice: (deviceId) => request(`/devices/${encodeURIComponent(deviceId)}`, { method: 'DELETE' }),
  // Watchlist Operations
  getWatchlists: (force = false) => watchlistApi.getWatchlists(force),
  createWatchlist: (data) => watchlistApi.createWatchlist(data),
  getDefaultWatchlist: (force = false) => watchlistApi.getDefaultWatchlist(force),
  getWatchlistDetail: (id, force = false) => watchlistApi.getWatchlistDetail(id, force),
  updateWatchlist: (id, data) => watchlistApi.updateWatchlist(id, data),
  deleteWatchlist: (id) => watchlistApi.deleteWatchlist(id),
  addWatchlistItem: (watchlistIdOrSymbol, arg2 = null, arg3 = null) => {
    if (typeof arg2 === 'object' && arg2 !== null && arg2.symbol) {
      return watchlistApi.addWatchlistItem(watchlistIdOrSymbol, arg2)
    }
    if (typeof watchlistIdOrSymbol === 'string' && typeof arg2 === 'object' && arg2 !== null) {
      return watchlistApi.addWatchlistItem(watchlistIdOrSymbol, arg2)
    }
    // If called with (symbol, target_price, notes)
    return watchlistApi.getDefaultWatchlist(false).then((wl) => {
      const id = wl?.id || 'default'
      return watchlistApi.addWatchlistItem(id, { symbol: watchlistIdOrSymbol, target_price: arg2, notes: arg3 })
    }).catch(() => {
      return request('/watchlists/name/Default/items', {
        method: 'POST',
        body: JSON.stringify({ symbol: watchlistIdOrSymbol, target_price: arg2, notes: arg3 }),
      })
    })
  },
  updateWatchlistItem: (watchlistId, symbolOrItemId, data) =>
    watchlistApi.updateWatchlistItem(watchlistId, symbolOrItemId, data),
  removeWatchlistItem: (watchlistIdOrSymbol, symbolOrItemId = null) => {
    if (symbolOrItemId) {
      return watchlistApi.removeWatchlistItem(watchlistIdOrSymbol, symbolOrItemId)
    }
    return watchlistApi.getDefaultWatchlist(false).then((wl) => {
      const id = wl?.id || 'default'
      return watchlistApi.removeWatchlistItem(id, watchlistIdOrSymbol)
    }).catch(() => {
      return request(`/watchlists/name/Default/items/${encodeURIComponent(watchlistIdOrSymbol)}`, { method: 'DELETE' })
    })
  },
  checkWatchlist: (symbol) => watchlistApi.checkWatchlistSymbol(symbol),
  toggleWatchlist: (symbol) => request(`/watchlists/toggle/${encodeURIComponent(symbol)}`, { method: 'POST' }),
}

export { watchlistApi, shariahApi }

