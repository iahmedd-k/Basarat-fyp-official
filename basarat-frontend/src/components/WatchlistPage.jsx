import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import ProHeader from './ProHeader'
import StockLogo from './StockLogo'
import { MosqueIcon } from './ShariahBadge'
import { watchlistApi } from '../api/watchlist'
import { dashboardApi } from '../api/dashboard'
import { getStoredUser } from '../api/auth'

// Formatting helpers
function formatNumber(value, fractionDigits = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  return Number(value).toLocaleString('en-PK', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  })
}

function formatVolume(vol) {
  if (!vol || Number.isNaN(Number(vol))) return '—'
  const v = Number(vol)
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`
  return v.toLocaleString()
}

function ChangeBadge({ value, className = '' }) {
  const num = Number(value)
  if (Number.isNaN(num) || value === null || value === undefined) {
    return <span className={`text-slate-400 font-mono text-xs ${className}`}>0.00%</span>
  }
  const isPositive = num > 0
  const isZero = num === 0
  return (
    <span
      className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-bold font-mono ${
        isZero
          ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
          : isPositive
          ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200/50 dark:border-emerald-800/40'
          : 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200/50 dark:border-rose-800/40'
      } ${className}`}
    >
      {isPositive ? '▲ +' : isZero ? '• ' : '▼ '}
      {formatNumber(Math.abs(num))}%
    </span>
  )
}

const POPULAR_SUGGESTIONS = [
  { symbol: 'OGDC', name: 'Oil & Gas Dev Co', sector: 'Oil & Gas' },
  { symbol: 'SYS', name: 'Systems Limited', sector: 'Technology' },
  { symbol: 'LUCK', name: 'Lucky Cement', sector: 'Cement' },
  { symbol: 'MEBL', name: 'Meezan Bank', sector: 'Banking' },
  { symbol: 'ENGRO', name: 'Engro Corporation', sector: 'Fertilizer' },
  { symbol: 'HUBC', name: 'Hub Power Co', sector: 'Power' },
]

export default function WatchlistPage({
  user: userProp,
  isActive = true,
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
  onStock,
  onRequireAuth,
  onOpenSearch,
}) {
  const user = userProp || getStoredUser()

  // State
  const [watchlists, setWatchlists] = useState([])
  const [activeWatchlistId, setActiveWatchlistId] = useState(null)
  const [currentWatchlist, setCurrentWatchlist] = useState(null)
  const [detailsCache, setDetailsCache] = useState({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [viewMode, setViewMode] = useState('grid') // 'grid' | 'table'
  const [sortBy, setSortBy] = useState('default') // 'default' | 'symbol' | 'price' | 'change' | 'volume'

  // KMI-30 symbols for Shariah badge
  const [kmiSet, setKmiSet] = useState(new Set())

  // Quick Add / Search Autocomplete State
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const searchContainerRef = useRef(null)

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [createForm, setCreateForm] = useState({ name: '', description: '', is_default: false, symbolsInput: '' })
  const [createSaving, setCreateSaving] = useState(false)
  const [createError, setCreateError] = useState('')

  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [editForm, setEditForm] = useState({ name: '', description: '', is_default: false })
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState('')

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [deleteSaving, setDeleteSaving] = useState(false)

  const [targetItemModal, setTargetItemModal] = useState(null) // null or item object
  const [targetForm, setTargetForm] = useState({ target_price: '', notes: '' })
  const [targetSaving, setTargetSaving] = useState(false)
  const [targetError, setTargetError] = useState('')

  const [actionItemLoading, setActionItemLoading] = useState(null) // symbol currently being modified

  // Load KMI-30 symbols once for Shariah flags
  useEffect(() => {
    dashboardApi.getKmi30Constituents()
      .then((res) => {
        if (res?.constituents && Array.isArray(res.constituents)) {
          setKmiSet(new Set(res.constituents.map((c) => c.symbol.toUpperCase())))
        }
      })
      .catch(() => {})
  }, [])

  // Close search dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target)) {
        setIsSearchOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Search autocomplete query with debounce
  useEffect(() => {
    if (!searchQuery.trim() || searchQuery.trim().length < 1) {
      setSearchResults([])
      setIsSearchOpen(false)
      return
    }

    const timer = setTimeout(async () => {
      setSearchLoading(true)
      try {
        const res = await dashboardApi.searchStocks(searchQuery.trim(), 8)
        const list = Array.isArray(res) ? res : res?.results || []
        setSearchResults(list)
        setIsSearchOpen(true)
      } catch (err) {
        console.warn('Search stocks error:', err)
      } finally {
        setSearchLoading(false)
      }
    }, 250)

    return () => clearTimeout(timer)
  }, [searchQuery])

  // 1. Fetch all user watchlists
  const loadWatchlists = useCallback(async (preferredId = null, force = true) => {
    if (!user) {
      setLoading(false)
      return null
    }
    try {
      setError('')
      const lists = await watchlistApi.getWatchlists(force)
      const listArray = Array.isArray(lists) ? lists : []
      setWatchlists(listArray)

      // Decide active watchlist
      let activeId = preferredId || activeWatchlistId
      if (!activeId && listArray.length > 0) {
        const defaultList = listArray.find((w) => w.is_default) || listArray[0]
        activeId = defaultList.id
      } else if (activeId && !listArray.some((w) => w.id === activeId) && listArray.length > 0) {
        activeId = listArray[0].id
      }

      if (activeId && activeId !== activeWatchlistId) {
        setActiveWatchlistId(activeId)
      }
      return activeId
    } catch (err) {
      console.error('Failed to load watchlists:', err)
      if (err.status !== 401) {
        setError(err.message || 'Unable to load watchlists')
      }
      return null
    } finally {
      setLoading(false)
    }
  }, [user, activeWatchlistId])

  // 2. Fetch specific watchlist details by ID
  const loadActiveWatchlistDetail = useCallback(async (id, force = true, isSilent = false) => {
    if (!id || !user) return
    if (!isSilent) setRefreshing(true)
    try {
      const detail = await watchlistApi.getWatchlistDetail(id, force)
      if (detail) {
        setCurrentWatchlist(detail)
        setDetailsCache((prev) => ({ ...prev, [id]: detail }))
      }
    } catch (err) {
      console.warn(`Failed to load watchlist detail for ${id}:`, err)
      try {
        const def = await watchlistApi.getDefaultWatchlist(force)
        if (def) {
          setCurrentWatchlist(def)
          setDetailsCache((prev) => ({ ...prev, [def.id]: def }))
        }
      } catch {
        // silent
      }
    } finally {
      setRefreshing(false)
    }
  }, [user])

  // Initial load
  useEffect(() => {
    let mounted = true
    loadWatchlists().then((id) => {
      if (mounted && id) {
        loadActiveWatchlistDetail(id, true, false)
      }
    })
    return () => { mounted = false }
  }, [loadWatchlists, loadActiveWatchlistDetail])

  // Switching watchlists smoothly without showing stale stocks from other tabs
  const handleSelectWatchlist = (id) => {
    if (!id || id === activeWatchlistId) return
    setActiveWatchlistId(id)

    // Instant switch if in cache, else show clean skeleton
    if (detailsCache[id]) {
      setCurrentWatchlist(detailsCache[id])
    } else {
      setCurrentWatchlist({ id, items: null, isLoading: true })
    }

    loadActiveWatchlistDetail(id, true, false)
  }

  // Stock click handler: always scrolls to top of page before navigating
  const handleStockClick = (symbol) => {
    if (!symbol) return
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    } catch {
      window.scrollTo(0, 0)
    }
    if (onStock) onStock(symbol)
  }

  // When Watchlist view becomes active in the SPA, immediately refresh data
  useEffect(() => {
    if (isActive && user) {
      loadWatchlists(activeWatchlistId, true).then((resolvedId) => {
        const targetId = resolvedId || activeWatchlistId
        if (targetId) {
          loadActiveWatchlistDetail(targetId, true, true)
        }
      })
    }
  }, [isActive, user])

  // Sync any guest/offline symbols added from stock page strictly into user's DEFAULT watchlist
  useEffect(() => {
    if (!user || watchlists.length === 0) return
    try {
      const stored = JSON.parse(localStorage.getItem('basarat_watchlist') || '[]')
      if (Array.isArray(stored) && stored.length > 0) {
        const def =
          watchlists.find((w) => w.is_default) ||
          watchlists.find((w) => (w.name || '').trim().toLowerCase() === 'my watchlist') ||
          watchlists[0]

        if (def?.id) {
          Promise.allSettled(
            stored.map((sym) => watchlistApi.addWatchlistItem(def.id, { symbol: sym }))
          ).then(() => {
            localStorage.removeItem('basarat_watchlist')
            loadActiveWatchlistDetail(def.id, true, true)
          })
        }
      }
    } catch {}
  }, [user, watchlists, loadActiveWatchlistDetail])

  // Global listeners for real-time updates from Stock Detail page or session changes
  useEffect(() => {
    const handleUpdate = () => {
      loadWatchlists(activeWatchlistId, true).then((resolvedId) => {
        const targetId = resolvedId || activeWatchlistId
        if (targetId) {
          loadActiveWatchlistDetail(targetId, true, true)
        }
      })
    }

    window.addEventListener('watchlist-updated', handleUpdate)
    window.addEventListener('session-updated', handleUpdate)
    window.addEventListener('focus', handleUpdate)

    return () => {
      window.removeEventListener('watchlist-updated', handleUpdate)
      window.removeEventListener('session-updated', handleUpdate)
      window.removeEventListener('focus', handleUpdate)
    }
  }, [activeWatchlistId, loadWatchlists, loadActiveWatchlistDetail])

  // Live real-time polling every 5s while view is active
  useEffect(() => {
    if (!isActive || !activeWatchlistId || !user) return

    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        loadActiveWatchlistDetail(activeWatchlistId, true, true)
      }
    }, 5000)

    return () => clearInterval(interval)
  }, [isActive, activeWatchlistId, user, loadActiveWatchlistDetail])

  // Process and sort items
  const items = useMemo(() => {
    if (!currentWatchlist?.items || !Array.isArray(currentWatchlist.items)) return []
    const raw = [...currentWatchlist.items]

    if (sortBy === 'symbol') {
      raw.sort((a, b) => (a.symbol || '').localeCompare(b.symbol || ''))
    } else if (sortBy === 'price') {
      raw.sort((a, b) => (Number(b.current_price) || 0) - (Number(a.current_price) || 0))
    } else if (sortBy === 'change') {
      raw.sort((a, b) => (Number(b.change_pct) || 0) - (Number(a.change_pct) || 0))
    } else if (sortBy === 'volume') {
      raw.sort((a, b) => (Number(b.volume) || 0) - (Number(a.volume) || 0))
    }
    return raw
  }, [currentWatchlist, sortBy])

  // Metrics for active watchlist
  const metrics = useMemo(() => {
    if (!items.length) {
      return { total: 0, avgChange: 0, gainers: 0, losers: 0, targetMet: 0, topGainer: null }
    }
    let totalChange = 0
    let gainers = 0
    let losers = 0
    let targetMet = 0
    let topGainer = null

    items.forEach((item) => {
      const chg = Number(item.change_pct) || 0
      totalChange += chg
      if (chg > 0) gainers++
      else if (chg < 0) losers++

      const tp = Number(item.target_price)
      const cp = Number(item.current_price)
      if (tp > 0 && cp >= tp) {
        targetMet++
      }

      if (!topGainer || chg > (Number(topGainer.change_pct) || 0)) {
        topGainer = item
      }
    })

    return {
      total: items.length,
      avgChange: totalChange / items.length,
      gainers,
      losers,
      targetMet,
      topGainer,
    }
  }, [items])

  // --- Handlers: Watchlist CRUD ---
  const handleCreateWatchlist = async (e) => {
    e.preventDefault()
    if (!createForm.name.trim()) {
      setCreateError('Please enter a watchlist name.')
      return
    }
    setCreateSaving(true)
    setCreateError('')

    try {
      const symbolsArray = createForm.symbolsInput
        ? createForm.symbolsInput
            .split(/[\s,]+/)
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean)
        : null

      const created = await watchlistApi.createWatchlist({
        name: createForm.name.trim(),
        description: createForm.description.trim() || null,
        is_default: createForm.is_default,
        symbols: symbolsArray,
      })

      setIsCreateModalOpen(false)
      setCreateForm({ name: '', description: '', is_default: false, symbolsInput: '' })

      const newId = created?.id
      await loadWatchlists(newId, true)
      if (newId) {
        setActiveWatchlistId(newId)
        await loadActiveWatchlistDetail(newId, true, false)
      }
    } catch (err) {
      setCreateError(err.message || 'Failed to create watchlist.')
    } finally {
      setCreateSaving(false)
    }
  }

  const handleOpenEditModal = () => {
    if (!currentWatchlist) return
    setEditForm({
      name: currentWatchlist.name || '',
      description: currentWatchlist.description || '',
      is_default: Boolean(currentWatchlist.is_default),
    })
    setEditError('')
    setIsEditModalOpen(true)
  }

  const handleUpdateWatchlist = async (e) => {
    e.preventDefault()
    if (!activeWatchlistId || !editForm.name.trim()) {
      setEditError('Watchlist name is required.')
      return
    }
    setEditSaving(true)
    setEditError('')

    try {
      await watchlistApi.updateWatchlist(activeWatchlistId, {
        name: editForm.name.trim(),
        description: editForm.description.trim() || null,
        is_default: editForm.is_default,
      })
      setIsEditModalOpen(false)
      await loadWatchlists(activeWatchlistId, true)
      await loadActiveWatchlistDetail(activeWatchlistId, true, false)
    } catch (err) {
      setEditError(err.message || 'Failed to update watchlist.')
    } finally {
      setEditSaving(false)
    }
  }

  const handleDeleteWatchlist = async () => {
    if (!activeWatchlistId) return
    setDeleteSaving(true)
    try {
      await watchlistApi.deleteWatchlist(activeWatchlistId)
      setIsDeleteModalOpen(false)
      const remainingLists = watchlists.filter((w) => w.id !== activeWatchlistId)
      setWatchlists(remainingLists)
      const nextId = remainingLists.length > 0 ? remainingLists[0].id : null
      setActiveWatchlistId(nextId)
      if (nextId) {
        await loadActiveWatchlistDetail(nextId, true, false)
      } else {
        setCurrentWatchlist(null)
      }
    } catch (err) {
      console.error('Failed to delete watchlist:', err)
      alert(err.message || 'Failed to delete watchlist.')
    } finally {
      setDeleteSaving(false)
    }
  }

  // --- Handlers: Items CRUD ---
  const handleAddStock = async (symbolToAdd) => {
    const cleanSym = (symbolToAdd || searchQuery).trim().toUpperCase()
    if (!cleanSym || !activeWatchlistId) return

    // Prevent duplicates in UI
    if (items.some((it) => it.symbol === cleanSym)) {
      setSearchQuery('')
      setIsSearchOpen(false)
      return
    }

    setActionItemLoading(cleanSym)
    try {
      await watchlistApi.addWatchlistItem(activeWatchlistId, {
        symbol: cleanSym,
      })
      setSearchQuery('')
      setIsSearchOpen(false)
      await loadActiveWatchlistDetail(activeWatchlistId, true, false)
    } catch (err) {
      console.error(`Failed to add ${cleanSym}:`, err)
      alert(err.message || `Failed to add ${cleanSym} to watchlist.`)
    } finally {
      setActionItemLoading(null)
    }
  }

  const handleRemoveItem = async (item) => {
    if (!activeWatchlistId || !item) return
    const symbolOrId = item.id || item.symbol
    setActionItemLoading(item.symbol)
    try {
      await watchlistApi.removeWatchlistItem(activeWatchlistId, symbolOrId)
      // Optimistic removal
      setCurrentWatchlist((prev) =>
        prev
          ? {
              ...prev,
              items: (prev.items || []).filter((it) => it.symbol !== item.symbol),
            }
          : prev
      )
      await loadActiveWatchlistDetail(activeWatchlistId, true, true)
    } catch (err) {
      console.error(`Failed to remove ${item.symbol}:`, err)
      alert(err.message || `Failed to remove ${item.symbol}.`)
    } finally {
      setActionItemLoading(null)
    }
  }

  const handleOpenTargetModal = (item) => {
    setTargetItemModal(item)
    setTargetForm({
      target_price: item.target_price ? String(item.target_price) : '',
      notes: item.notes || '',
    })
    setTargetError('')
  }

  const handleSaveTargetAndNotes = async (e) => {
    e.preventDefault()
    if (!activeWatchlistId || !targetItemModal) return
    setTargetSaving(true)
    setTargetError('')

    const symbolOrId = targetItemModal.id || targetItemModal.symbol
    const parsedTarget = targetForm.target_price.trim() === '' ? null : Number(targetForm.target_price)

    try {
      await watchlistApi.updateWatchlistItem(activeWatchlistId, symbolOrId, {
        target_price: parsedTarget,
        notes: targetForm.notes.trim() || null,
      })
      // Optimistically update
      setCurrentWatchlist((prev) => {
        if (!prev || !prev.items) return prev
        return {
          ...prev,
          items: prev.items.map((it) =>
            it.symbol === targetItemModal.symbol
              ? { ...it, target_price: parsedTarget || 0, notes: targetForm.notes.trim() || null }
              : it
          ),
        }
      })
      setTargetItemModal(null)
      await loadActiveWatchlistDetail(activeWatchlistId, true, true)
    } catch (err) {
      setTargetError(err.message || 'Failed to update target price or notes.')
    } finally {
      setTargetSaving(false)
    }
  }

  // Quick Preset Helper for Target Modal (+5%, +10%, +20%)
  const applyTargetPreset = (percent) => {
    if (!targetItemModal?.current_price) return
    const newPrice = Number(targetItemModal.current_price) * (1 + percent / 100)
    setTargetForm((prev) => ({
      ...prev,
      target_price: (Math.round(newPrice * 100) / 100).toFixed(2),
    }))
  }

  // --- Render: Unauthenticated view ---
  if (!user) {
    return (
      <main className="dashboard watchlist-page min-h-screen pb-16 bg-slate-50 dark:bg-slate-950">
        <ProHeader
          active="watchlist"
          onDashboard={onDashboard}
          onMarket={onMarket}
          onPortfolio={onPortfolio}
          onNews={onNews}
          onAssistant={onAssistant}
          onWatchlist={() => {}}
          onShariah={onShariah}
          onRisk={onRisk}
          onSettings={onSettings}
          onLogout={onLogout}
          onOpenSearch={onOpenSearch}
        />
        <section className="dashboard-content max-w-4xl mx-auto px-4 py-16 text-center space-y-6">
          <div className="w-16 h-16 mx-auto rounded-3xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-500 shadow-inner">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <div className="space-y-2">
            <h1 className="text-3xl font-black text-slate-900 dark:text-white font-heading tracking-tight">
              Institutional PSX Watchlists
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
              Track multiple custom portfolios, set target price notifications, log investment theses, and sync live Pakistan Stock Exchange quotes at runtime.
            </p>
          </div>
          <div className="pt-4 flex justify-center gap-3">
            <button
              type="button"
              onClick={onRequireAuth || onDashboard}
              className="px-6 py-2.5 rounded-xl font-bold text-sm text-white bg-emerald-600 hover:bg-emerald-500 shadow-md transition-colors cursor-pointer"
            >
              Sign In to Access Watchlists
            </button>
            <button
              type="button"
              onClick={onMarket}
              className="px-6 py-2.5 rounded-xl font-bold text-sm text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors cursor-pointer"
            >
              Explore Market First
            </button>
          </div>
        </section>
      </main>
    )
  }

  return (
    <main className="dashboard watchlist-page min-h-screen pb-20 bg-slate-50/60 dark:bg-slate-950">
      <ProHeader
        active="watchlist"
        onDashboard={onDashboard}
        onMarket={onMarket}
        onPortfolio={onPortfolio}
        onNews={onNews}
        onAssistant={onAssistant}
        onWatchlist={() => {}}
        onShariah={onShariah}
        onRisk={onRisk}
        onSettings={onSettings}
        onLogout={onLogout}
        onOpenSearch={onOpenSearch}
      />

      <div className="dashboard-content max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Top Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/80 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <p className="eyebrow text-xs font-bold tracking-wider text-emerald-600 dark:text-emerald-400 uppercase">
                Real-Time PSX Watchlists
              </p>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white font-heading tracking-tight mt-0.5">
              Watchlist &amp; Market Monitor
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Multi-list tracking with live price feeds, price targets, target alerts, and investment thesis notes.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl text-white bg-emerald-600 hover:bg-emerald-500 shadow-xs cursor-pointer transition-all active:scale-95"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
              </svg>
              <span>New Watchlist</span>
            </button>
          </div>
        </div>

        {/* Watchlist Tabs Bar & Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-2 sm:p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          {/* Scrollable Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            {watchlists.map((wl) => {
              const isSelected = wl.id === activeWatchlistId
              return (
                <button
                  key={wl.id}
                  type="button"
                  onClick={() => handleSelectWatchlist(wl.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold tracking-tight whitespace-nowrap transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{wl.name}</span>
                  {wl.is_default && (
                    <span className={`text-[10px] uppercase font-mono px-1 rounded ${isSelected ? 'bg-emerald-700 text-emerald-100' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'}`}>
                      Def
                    </span>
                  )}
                  <span
                    className={`inline-block px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                      isSelected ? 'bg-emerald-700/80 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                    }`}
                  >
                    {wl.item_count || 0}
                  </span>
                </button>
              )
            })}

            {watchlists.length === 0 && !loading && (
              <span className="text-xs text-slate-400 italic px-2">No watchlists created yet</span>
            )}
          </div>

          {/* Active Watchlist Actions */}
          {currentWatchlist && (
            <div className="flex items-center gap-1.5 self-end md:self-auto shrink-0">
              <button
                type="button"
                onClick={handleOpenEditModal}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Edit Watchlist Name or Settings"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
                <span>Edit</span>
              </button>

              {watchlists.length > 1 && (
                <button
                  type="button"
                  onClick={() => setIsDeleteModalOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                  title="Delete Watchlist"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  <span>Delete</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Current Watchlist Description */}
        {currentWatchlist?.description && (
          <p className="text-xs text-slate-500 dark:text-slate-400 px-1 -mt-2">
            {currentWatchlist.description}
          </p>
        )}

        {/* KPI Metrics Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Tracked Stocks
            </span>
            <div className="flex items-baseline justify-between mt-1">
              <strong className="text-2xl font-black font-mono text-slate-900 dark:text-white">
                {metrics.total}
              </strong>
              <span className="text-xs text-slate-400">
                {metrics.gainers} up · {metrics.losers} down
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Average 24h Change
            </span>
            <div className="flex items-baseline justify-between mt-1">
              <strong
                className={`text-2xl font-black font-mono ${
                  metrics.avgChange > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : metrics.avgChange < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {metrics.avgChange > 0 ? '+' : ''}
                {formatNumber(metrics.avgChange)}%
              </strong>
              <span className="text-xs text-slate-400">Portfolio bias</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Top Gainer
            </span>
            <div className="flex items-baseline justify-between mt-1">
              <strong className="text-lg font-black font-mono text-slate-900 dark:text-white truncate">
                {metrics.topGainer ? metrics.topGainer.symbol : '—'}
              </strong>
              {metrics.topGainer ? (
                <ChangeBadge value={metrics.topGainer.change_pct} />
              ) : (
                <span className="text-xs text-slate-400">—</span>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Target Alerts Met
            </span>
            <div className="flex items-baseline justify-between mt-1">
              <strong className={`text-2xl font-black font-mono ${metrics.targetMet > 0 ? 'text-emerald-500' : 'text-slate-900 dark:text-white'}`}>
                {metrics.targetMet}
              </strong>
              <span className="text-xs text-slate-400">
                {metrics.targetMet > 0 ? '🎯 At or above target' : 'None reached'}
              </span>
            </div>
          </div>
        </div>

        {/* Search & Stock Addition Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          {/* Autocomplete Input */}
          <div className="relative flex-1" ref={searchContainerRef}>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => {
                  if (searchResults.length > 0) setIsSearchOpen(true)
                }}
                placeholder="Search PSX stock by symbol or name to add (e.g. MEBL, SYS, OGDC)…"
                className="w-full pl-10 pr-10 py-2.5 text-xs sm:text-sm font-medium rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => { setSearchQuery(''); setIsSearchOpen(false) }}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Autocomplete Dropdown */}
            {isSearchOpen && (
              <div className="absolute left-0 right-0 top-full mt-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 overflow-hidden max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
                {searchLoading ? (
                  <div className="p-4 text-center text-xs text-slate-400">Searching PSX stocks…</div>
                ) : searchResults.length > 0 ? (
                  searchResults.map((stk) => {
                    const sym = stk.symbol || stk.ticker
                    const isAlreadyAdded = items.some((it) => it.symbol === sym)
                    return (
                      <div
                        key={sym}
                        className="p-3 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <StockLogo symbol={sym} name={stk.name} size="sm" />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-xs text-slate-900 dark:text-white">
                                {sym}
                              </span>
                              {kmiSet.has(sym) && (
                                <span title="Shariah Compliant (KMI-30)">
                                  <MosqueIcon className="w-3 h-3 text-emerald-500" />
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                              {stk.name || stk.sector || 'PSX Listed Stock'}
                            </span>
                          </div>
                        </div>

                        <div>
                          {isAlreadyAdded ? (
                            <span className="text-[11px] font-semibold text-slate-400 px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">
                              Added ✓
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAddStock(sym)}
                              disabled={actionItemLoading === sym}
                              className="px-3 py-1 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-xs cursor-pointer transition-colors disabled:opacity-50"
                            >
                              {actionItemLoading === sym ? 'Adding…' : '+ Add'}
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })
                ) : (
                  <div className="p-4 text-center text-xs text-slate-400">
                    No matching stocks found for "{searchQuery}"
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Controls: View Mode & Sorting */}
          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
            {/* Sort Dropdown */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort stocks by"
              className="text-xs font-semibold px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
            >
              <option value="default">Default Order</option>
              <option value="symbol">Symbol (A-Z)</option>
              <option value="price">Price (High to Low)</option>
              <option value="change">Daily Change %</option>
              <option value="volume">Volume</option>
            </select>

            {/* Grid vs Table View Mode */}
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                }`}
                title="Grid Card View"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                }`}
                title="Table Comparison View"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 10h16M4 14h16M4 18h16" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        {/* Loading / Switching Skeleton State */}
        {Boolean(loading || currentWatchlist?.isLoading) && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 space-y-4 animate-pulse shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800" />
                    <div className="space-y-1.5">
                      <div className="w-16 h-4 bg-slate-100 dark:bg-slate-800 rounded" />
                      <div className="w-24 h-3 bg-slate-100 dark:bg-slate-800 rounded" />
                    </div>
                  </div>
                  <div className="w-16 h-5 bg-slate-100 dark:bg-slate-800 rounded-full" />
                </div>
                <div className="space-y-2 pt-2">
                  <div className="w-28 h-6 bg-slate-100 dark:bg-slate-800 rounded" />
                  <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Empty Watchlist State */}
        {!loading && !currentWatchlist?.isLoading && items.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 p-10 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-500 flex items-center justify-center">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white m-0">
                "{currentWatchlist?.name || 'Watchlist'}" is empty
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1">
                Add stock symbols using the search bar above, or quickly add any of the popular PSX benchmark companies below:
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {POPULAR_SUGGESTIONS.map((stk) => (
                <button
                  key={stk.symbol}
                  type="button"
                  onClick={() => handleAddStock(stk.symbol)}
                  disabled={actionItemLoading === stk.symbol}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-emerald-500 text-xs font-semibold text-slate-700 dark:text-slate-300 transition-all cursor-pointer shadow-xs disabled:opacity-50"
                >
                  <StockLogo symbol={stk.symbol} name={stk.name} size="xs" />
                  <span className="font-mono">{stk.symbol}</span>
                  <span className="text-[10px] text-slate-400">{stk.name}</span>
                  <span className="text-emerald-500 font-bold ml-1">+</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* GRID VIEW */}
        {!loading && !currentWatchlist?.isLoading && items.length > 0 && viewMode === 'grid' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((item) => {
              const sym = item.symbol
              const price = Number(item.current_price) || 0
              const high = Number(item.high) || price
              const low = Number(item.low) || price
              const rangeSpan = high - low
              const currentPos = rangeSpan > 0 ? Math.min(100, Math.max(0, ((price - low) / rangeSpan) * 100)) : 50

              const targetPrice = Number(item.target_price) || 0
              const hasTarget = targetPrice > 0
              const isTargetReached = hasTarget && price >= targetPrice
              const distanceToTarget = hasTarget && price > 0 ? ((targetPrice - price) / price) * 100 : null

              return (
                <article
                  key={item.id || sym}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:shadow-md transition-shadow relative flex flex-col justify-between"
                >
                  <div>
                    {/* Top Row: Logo, Symbol, Actions */}
                    <div className="flex items-start justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => handleStockClick(sym)}
                        className="flex items-center gap-3 text-left cursor-pointer group"
                      >
                        <StockLogo symbol={sym} name={item.name} size="md" />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <strong className="font-mono text-base font-bold text-slate-900 dark:text-white group-hover:text-emerald-500 transition-colors">
                              {sym}
                            </strong>
                            {kmiSet.has(sym) && (
                              <span title="Shariah Compliant (KMI-30)">
                                <MosqueIcon className="w-3.5 h-3.5 text-emerald-500" />
                              </span>
                            )}
                          </div>
                          <span className="block text-xs text-slate-500 dark:text-slate-400 line-clamp-1 max-w-[170px]">
                            {item.name || item.sector || 'PSX Stock'}
                          </span>
                        </div>
                      </button>

                      {/* Remove Button */}
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item)}
                        disabled={actionItemLoading === sym}
                        className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                        title={`Remove ${sym}`}
                      >
                        ✕
                      </button>
                    </div>

                    {/* Price & Day Change */}
                    <div className="py-3 flex items-baseline justify-between">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold block">Live LTP</span>
                        <strong className="text-2xl font-black font-mono text-slate-900 dark:text-white">
                          PKR {formatNumber(price)}
                        </strong>
                      </div>
                      <div className="text-right">
                        <ChangeBadge value={item.change_pct} />
                        {item.change != null && (
                          <span className="block text-[11px] font-mono text-slate-400 mt-0.5">
                            {Number(item.change) > 0 ? '+' : ''}{formatNumber(item.change)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Day Range Mini Bar */}
                    <div className="pt-2 pb-3 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1">
                        <span>L: {formatNumber(low)}</span>
                        <span className="text-slate-500 font-semibold">Day Range</span>
                        <span>H: {formatNumber(high)}</span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden relative">
                        <div
                          className="h-full bg-emerald-500 rounded-full"
                          style={{ width: `${currentPos}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1">
                        <span>Vol: {formatVolume(item.volume)}</span>
                        {item.is_stale && (
                          <span className="text-amber-500 text-[9px] font-medium uppercase tracking-tight">
                            Post-market
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Target Price Alert Box */}
                    <div className="py-2.5 px-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800/80 mb-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                          Target Price
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenTargetModal(item)}
                          className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          {hasTarget ? 'Edit' : '+ Set Target'}
                        </button>
                      </div>

                      {hasTarget ? (
                        <div className="flex items-center justify-between mt-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs">🎯</span>
                            <span className="font-mono font-bold text-xs text-slate-800 dark:text-slate-200">
                              PKR {formatNumber(targetPrice)}
                            </span>
                          </div>
                          {isTargetReached ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                              Target Met!
                            </span>
                          ) : (
                            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                              {distanceToTarget != null ? `${formatNumber(distanceToTarget)}% to target` : ''}
                            </span>
                          )}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-400 italic mt-0.5">
                          No price alert set
                        </p>
                      )}
                    </div>

                    {/* Thesis Notes Box */}
                    <div className="mb-3">
                      {item.notes ? (
                        <div
                          onClick={() => handleOpenTargetModal(item)}
                          className="p-2.5 rounded-xl bg-amber-500/5 border border-amber-500/20 text-xs text-slate-700 dark:text-slate-300 cursor-pointer hover:border-amber-500/40 transition-colors"
                          title="Click to edit notes"
                        >
                          <div className="flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider mb-1">
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                            </svg>
                            <span>Thesis Note</span>
                          </div>
                          <p className="line-clamp-2 italic text-slate-600 dark:text-slate-300 font-serif">
                            “{item.notes}”
                          </p>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenTargetModal(item)}
                          className="w-full py-1.5 px-2 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-400 hover:text-emerald-500 hover:border-emerald-500/40 transition-colors text-center cursor-pointer"
                        >
                          + Add investment thesis note
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Bottom Action Row */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => handleStockClick(sym)}
                      className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 flex items-center gap-1 cursor-pointer"
                    >
                      <span>Deep Analysis</span>
                      <span className="text-[10px]">→</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenTargetModal(item)}
                      className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    >
                      Target &amp; Notes
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {/* TABLE VIEW */}
        {!loading && !currentWatchlist?.isLoading && items.length > 0 && viewMode === 'table' && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase tracking-wider text-[10px]">
                    <th className="py-3.5 px-4 font-semibold">Stock</th>
                    <th className="py-3.5 px-4 font-semibold font-mono text-right">Price (PKR)</th>
                    <th className="py-3.5 px-4 font-semibold text-right">24h Change</th>
                    <th className="py-3.5 px-4 font-semibold text-center font-mono">Day Range (L - H)</th>
                    <th className="py-3.5 px-4 font-semibold text-right font-mono">Volume</th>
                    <th className="py-3.5 px-4 font-semibold">Target Price</th>
                    <th className="py-3.5 px-4 font-semibold">Thesis Notes</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {items.map((item) => {
                    const sym = item.symbol
                    const price = Number(item.current_price) || 0
                    const targetPrice = Number(item.target_price) || 0
                    const hasTarget = targetPrice > 0
                    const isTargetReached = hasTarget && price >= targetPrice

                    return (
                      <tr key={item.id || sym} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => handleStockClick(sym)}
                            className="flex items-center gap-2.5 text-left cursor-pointer group"
                          >
                            <StockLogo symbol={sym} name={item.name} size="sm" />
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-bold text-slate-900 dark:text-white group-hover:text-emerald-500 transition-colors">
                                  {sym}
                                </span>
                                {kmiSet.has(sym) && (
                                  <span title="Shariah Compliant (KMI-30)">
                                    <MosqueIcon className="w-3 h-3 text-emerald-500" />
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 max-w-[140px]">
                                {item.name || item.sector || 'Stock'}
                              </span>
                            </div>
                          </button>
                        </td>

                        <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white text-right">
                          {formatNumber(price)}
                        </td>

                        <td className="py-3 px-4 text-right">
                          <ChangeBadge value={item.change_pct} />
                        </td>

                        <td className="py-3 px-4 text-center font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {formatNumber(item.low)} – {formatNumber(item.high)}
                        </td>

                        <td className="py-3 px-4 text-right font-mono text-slate-600 dark:text-slate-300">
                          {formatVolume(item.volume)}
                        </td>

                        <td className="py-3 px-4">
                          {hasTarget ? (
                            <button
                              type="button"
                              onClick={() => handleOpenTargetModal(item)}
                              className="flex items-center gap-1 text-left cursor-pointer"
                            >
                              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                PKR {formatNumber(targetPrice)}
                              </span>
                              {isTargetReached && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-500 bg-emerald-500/10 px-1.5 py-0.5 rounded ml-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                  Target Met
                                </span>
                              )}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleOpenTargetModal(item)}
                              className="text-[11px] text-slate-400 hover:text-emerald-500 cursor-pointer"
                            >
                              + Set target
                            </button>
                          )}
                        </td>

                        <td className="py-3 px-4 max-w-[180px]">
                          {item.notes ? (
                            <button
                              type="button"
                              onClick={() => handleOpenTargetModal(item)}
                              className="text-left cursor-pointer group"
                            >
                              <span className="line-clamp-1 italic text-slate-600 dark:text-slate-300 text-[11px] group-hover:text-emerald-500">
                                {item.notes}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleOpenTargetModal(item)}
                              className="text-[11px] text-slate-400 hover:text-emerald-500 cursor-pointer"
                            >
                              + Add note
                            </button>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleStockClick(sym)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title="Stock Chart & Overview"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                              </svg>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenTargetModal(item)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title="Edit Target Price & Notes"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                              </svg>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(item)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              title="Remove Stock"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* MODAL 1: CREATE WATCHLIST */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Create New Watchlist
              </h3>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateWatchlist} className="space-y-4">
              {createError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-xs text-rose-600 dark:text-rose-400">
                  {createError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Watchlist Name *
                </label>
                <input
                  type="text"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  placeholder="e.g. Dividend Bluechips, Tech Growth, Shariah"
                  required
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                  placeholder="Brief note about the strategy or stocks in this list"
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Starting Symbols (Optional, comma-separated)
                </label>
                <input
                  type="text"
                  value={createForm.symbolsInput}
                  onChange={(e) => setCreateForm({ ...createForm, symbolsInput: e.target.value })}
                  placeholder="e.g. OGDC, SYS, MEBL"
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="create-is-default"
                  checked={createForm.is_default}
                  onChange={(e) => setCreateForm({ ...createForm, is_default: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 dark:border-slate-700 cursor-pointer"
                />
                <label htmlFor="create-is-default" className="text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  Set as my default watchlist
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createSaving}
                  className="px-5 py-2 text-xs font-bold rounded-xl text-white bg-emerald-600 hover:bg-emerald-500 shadow-xs cursor-pointer transition-colors disabled:opacity-50"
                >
                  {createSaving ? 'Creating…' : 'Create Watchlist'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: EDIT WATCHLIST */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Edit Watchlist
              </h3>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUpdateWatchlist} className="space-y-4">
              {editError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-xs text-rose-600 dark:text-rose-400">
                  {editError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Watchlist Name *
                </label>
                <input
                  type="text"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  required
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={editForm.description}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  placeholder="Optional description"
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="edit-is-default"
                  checked={editForm.is_default}
                  onChange={(e) => setEditForm({ ...editForm, is_default: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 dark:border-slate-700 cursor-pointer"
                />
                <label htmlFor="edit-is-default" className="text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  Set as default watchlist
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-5 py-2 text-xs font-bold rounded-xl text-white bg-emerald-600 hover:bg-emerald-500 shadow-xs cursor-pointer transition-colors disabled:opacity-50"
                >
                  {editSaving ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: DELETE WATCHLIST CONFIRMATION */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-sm shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center mx-auto">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>

            <div className="text-center">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Delete "{currentWatchlist?.name}"?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Are you sure you want to delete this watchlist? All {items.length} stocks in this list will be unbookmarked.
              </p>
            </div>

            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Keep List
              </button>
              <button
                type="button"
                onClick={handleDeleteWatchlist}
                disabled={deleteSaving}
                className="px-5 py-2 text-xs font-bold rounded-xl text-white bg-rose-600 hover:bg-rose-500 shadow-xs cursor-pointer transition-colors disabled:opacity-50"
              >
                {deleteSaving ? 'Deleting…' : 'Delete Watchlist'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: SET TARGET PRICE & NOTES */}
      {targetItemModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4">
            {/* Header with stock anchor */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <StockLogo symbol={targetItemModal.symbol} name={targetItemModal.name} size="md" />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                    {targetItemModal.symbol} Target &amp; Notes
                  </h3>
                  <span className="text-xs text-slate-500 font-mono">
                    Current LTP: PKR {formatNumber(targetItemModal.current_price)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTargetItemModal(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveTargetAndNotes} className="space-y-4">
              {targetError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-xs text-rose-600 dark:text-rose-400">
                  {targetError}
                </div>
              )}

              {/* Target Price */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Target Price Alert Threshold (PKR)
                  </label>
                  <span className="text-[10px] text-slate-400">Optional</span>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={targetForm.target_price}
                  onChange={(e) => setTargetForm({ ...targetForm, target_price: e.target.value })}
                  placeholder="e.g. 450.00"
                  className="w-full px-3.5 py-2 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />

                {/* Preset shortcuts */}
                {targetItemModal.current_price > 0 && (
                  <div className="flex items-center gap-1.5 mt-2">
                    <span className="text-[10px] text-slate-400">Presets:</span>
                    {[5, 10, 20, 30].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => applyTargetPreset(pct)}
                        className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-600 cursor-pointer"
                      >
                        +{pct}%
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Personal Notes / Thesis */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Investment Thesis / Personal Notes
                  </label>
                  <span className="text-[10px] text-slate-400">
                    {targetForm.notes.length}/500
                  </span>
                </div>
                <textarea
                  rows={4}
                  maxLength={500}
                  value={targetForm.notes}
                  onChange={(e) => setTargetForm({ ...targetForm, notes: e.target.value })}
                  placeholder="Why did you bookmark this stock? Key catalysts, entry zones, stop losses, earnings dates…"
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setTargetItemModal(null)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={targetSaving}
                  className="px-5 py-2 text-xs font-bold rounded-xl text-white bg-emerald-600 hover:bg-emerald-500 shadow-xs cursor-pointer transition-colors disabled:opacity-50"
                >
                  {targetSaving ? 'Saving…' : 'Save Target & Notes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
