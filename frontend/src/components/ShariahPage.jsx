import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import ProHeader from './ProHeader'
import StockLogo from './StockLogo'
import ShariahBadge, { MosqueIcon } from './ShariahBadge'
import { shariahApi } from '../api/shariah'
import { dashboardApi } from '../api/dashboard'

// Formatting helpers
function formatNumber(value, fractionDigits = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  return Number(value).toLocaleString('en-PK', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  })
}

function formatPercent(value, fractionDigits = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '0.00%'
  const num = Number(value)
  // If value is a small fraction (e.g. 0.0009), multiply by 100 if it's <= 1 and intended as ratio
  return `${formatNumber(num, fractionDigits)}%`
}

const PRESET_DIVIDENDS = [5000, 10000, 25000, 50000, 100000]

export default function ShariahPage({
  onBack,
  onDashboard,
  onMarket,
  onPortfolio,
  onNews,
  onAssistant,
  onWatchlist,
  onShariah,
  onRisk,
  onSettings,
  onLogout,
  onStock,
  onOpenSearch,
}) {
  const [symbol, setSymbol] = useState('MEBL')
  const [inputSymbol, setInputSymbol] = useState('MEBL')
  const [screening, setScreening] = useState(null)
  const [criteria, setCriteria] = useState(null)
  const [kmi30, setKmi30] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Search Autocomplete State
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const searchRef = useRef(null)

  // Dividend Purification Calculator State
  const [calcMode, setCalcMode] = useState('direct') // 'direct' | 'shares'
  const [dividendIncome, setDividendIncome] = useState('10000')
  const [sharesHeld, setSharesHeld] = useState('500')
  const [dividendPerShare, setDividendPerShare] = useState('20')
  const [purification, setPurification] = useState(null)
  const [purificationLoading, setPurificationLoading] = useState(false)
  const [purificationError, setPurificationError] = useState('')

  // Table View toggle
  const [showUniverseTable, setShowUniverseTable] = useState(false)
  const [universeFilter, setUniverseFilter] = useState('')

  // Load KMI-30 Universe once on mount
  useEffect(() => {
    shariahApi.getKmi30()
      .then((data) => {
        if (data) setKmi30(data)
      })
      .catch((err) => console.warn('Failed to load KMI-30 constituents:', err))
  }, [])

  // Close search dropdown on click outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setIsSearchOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Autocomplete stock search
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

  // Screen active stock symbol
  const screenStock = useCallback(async (symToScreen) => {
    const cleanSym = (symToScreen || symbol).trim().toUpperCase()
    if (!cleanSym) return

    setSymbol(cleanSym)
    setInputSymbol(cleanSym)
    setLoading(true)
    setError('')
    setIsSearchOpen(false)

    try {
      const [screenRes, critRes] = await Promise.allSettled([
        shariahApi.getScreening(cleanSym, true),
        shariahApi.getCriteria(cleanSym, true),
      ])

      if (screenRes.status === 'fulfilled') {
        setScreening(screenRes.value)
      } else {
        setScreening(null)
      }

      if (critRes.status === 'fulfilled') {
        setCriteria(critRes.value)
      } else {
        setCriteria(null)
      }

      if (screenRes.status === 'rejected' && critRes.status === 'rejected') {
        setError(screenRes.reason?.message || 'Unable to retrieve Shariah compliance data for this symbol.')
      }

      // Automatically recalculate purification for the new stock
      runPurification(cleanSym, Number(dividendIncome) || 10000)
    } catch (err) {
      setError(err.message || 'Error screening stock')
    } finally {
      setLoading(false)
    }
  }, [symbol, dividendIncome])

  // Initial screening load
  useEffect(() => {
    screenStock('MEBL')
  }, [])

  // Calculate Purification
  const runPurification = useCallback(async (sym = symbol, incomeAmount = null) => {
    const cleanSym = (sym || symbol).trim().toUpperCase()
    let income = incomeAmount !== null ? Number(incomeAmount) : Number(dividendIncome)

    if (calcMode === 'shares') {
      const q = Number(sharesHeld) || 0
      const d = Number(dividendPerShare) || 0
      income = q * d
    }

    if (!cleanSym || income <= 0 || Number.isNaN(income)) {
      setPurification(null)
      return
    }

    setPurificationLoading(true)
    setPurificationError('')
    try {
      const res = await shariahApi.getPurification(cleanSym, income, true)
      setPurification(res)
    } catch (err) {
      console.warn('Purification error:', err)
      setPurificationError(err.message || 'Could not calculate purification.')
    } finally {
      setPurificationLoading(false)
    }
  }, [symbol, dividendIncome, calcMode, sharesHeld, dividendPerShare])

  // Recalculate purification when inputs change
  const handlePurificationSubmit = (e) => {
    e.preventDefault()
    let inc = Number(dividendIncome)
    if (calcMode === 'shares') {
      inc = (Number(sharesHeld) || 0) * (Number(dividendPerShare) || 0)
      setDividendIncome(String(inc))
    }
    runPurification(symbol, inc)
  }

  // Handle Preset Clicks
  const handlePresetDividend = (amt) => {
    setDividendIncome(String(amt))
    if (calcMode === 'shares') {
      setCalcMode('direct')
    }
    runPurification(symbol, amt)
  }

  // Filtered KMI-30 universe constituents for table
  const filteredConstituents = useMemo(() => {
    const list = kmi30?.constituents || []
    if (!universeFilter.trim()) return list
    const q = universeFilter.toLowerCase()
    return list.filter(
      (c) =>
        (c.symbol || '').toLowerCase().includes(q) ||
        (c.name || '').toLowerCase().includes(q)
    )
  }, [kmi30, universeFilter])

  const isCompliant = Boolean(screening?.is_shariah_compliant)
  const purificationRatePct = screening?.purification_rate != null ? Number(screening.purification_rate) * 100 : 0

  return (
    <main className="dashboard shariah-page min-h-screen pb-20 bg-slate-50/60 dark:bg-slate-950">
      <ProHeader
        active="shariah"
        onDashboard={onDashboard}
        onMarket={onMarket}
        onPortfolio={onPortfolio}
        onNews={onNews}
        onAssistant={onAssistant}
        onWatchlist={onWatchlist}
        onShariah={() => {}}
        onRisk={onRisk}
        onSettings={onSettings}
        onLogout={onLogout}
        onOpenSearch={onOpenSearch}
      />

      <div className="dashboard-content max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
        {/* HERO SECTION WITH CENTERED SEARCH BAR */}
        <section className="text-center pt-2 pb-3 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold tracking-wide">
            <MosqueIcon className="w-3.5 h-3.5" />
            <span>Islamic Governance &amp; AAOIFI Standard 21</span>
          </div>

          <div className="max-w-3xl mx-auto space-y-2">
            <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white font-heading tracking-tight">
              Shariah Compliance &amp; Screening
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl mx-auto leading-relaxed">
              Real-time PSX KMI-30 benchmark verification, financial debt &amp; liquidity ratio checks, and automated dividend purification calculator for Pakistani equities.
            </p>
          </div>

          {/* CENTERED SEARCH INPUT */}
          <div className="relative max-w-2xl mx-auto mt-4" ref={searchRef}>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                screenStock(inputSymbol)
              }}
              className="relative flex items-center p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md focus-within:ring-2 focus-within:ring-emerald-500/30 focus-within:border-emerald-500 transition-all"
            >
              <div className="pl-3 text-slate-400 pointer-events-none">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>

              <input
                type="text"
                value={inputSymbol}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase()
                  setInputSymbol(val)
                  setSearchQuery(val)
                }}
                onFocus={() => {
                  if (searchResults.length > 0) setIsSearchOpen(true)
                }}
                placeholder="Search PSX stock by symbol or company name (e.g. MEBL, SYS, OGDC, LUCK)…"
                className="w-full bg-transparent border-0 outline-none text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 placeholder:font-normal px-3 py-2"
              />

              {inputSymbol && (
                <button
                  type="button"
                  onClick={() => {
                    setInputSymbol('')
                    setSearchQuery('')
                    setIsSearchOpen(false)
                  }}
                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 mr-1"
                >
                  ✕
                </button>
              )}

              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-xs cursor-pointer shrink-0 disabled:opacity-50"
              >
                {loading ? 'Screening…' : 'Screen Stock'}
              </button>
            </form>

            {/* Autocomplete Dropdown */}
            {isSearchOpen && searchResults.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 overflow-hidden max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 text-left">
                {searchResults.map((stk) => {
                  const sym = stk.symbol || stk.ticker
                  return (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => {
                        screenStock(sym)
                      }}
                      className="w-full p-3 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-3">
                        <StockLogo symbol={sym} name={stk.name} size="sm" />
                        <div>
                          <span className="font-mono font-bold text-xs text-slate-900 dark:text-white block">
                            {sym}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                            {stk.name || stk.sector || 'PSX Stock'}
                          </span>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        Screen →
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* TOP STOCK LIST: KMI-30 UNIVERSE CHIPS DIRECTLY BELOW SEARCH */}
          <div className="pt-2 max-w-4xl mx-auto">
            <div className="flex items-center justify-between mb-2 px-1 text-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                <span>KMI-30 Benchmark Universe</span>
                <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 text-[10px] font-mono">
                  {kmi30?.total_constituents || kmi30?.constituents?.length || 30} stocks
                </span>
              </span>
              <button
                type="button"
                onClick={() => setShowUniverseTable(!showUniverseTable)}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {showUniverseTable ? 'Hide Table View' : 'View Full Table →'}
              </button>
            </div>

            {/* Horizontal Scrollable / Wrap Chips */}
            <div className="flex items-center gap-1.5 flex-wrap justify-center max-h-36 overflow-y-auto p-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
              {(kmi30?.constituents || []).map((item) => {
                const isSelected = item.symbol === symbol
                return (
                  <button
                    type="button"
                    key={item.symbol}
                    onClick={() => screenStock(item.symbol)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.2 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-600 text-white shadow-xs scale-105 ring-2 ring-emerald-500/40'
                        : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60'
                    }`}
                  >
                    <StockLogo symbol={item.symbol} size="xs" />
                    <span>{item.symbol}</span>
                    <MosqueIcon className={`w-3 h-3 ${isSelected ? 'text-white' : 'text-emerald-500'}`} />
                  </button>
                )
              })}

              {!kmi30?.constituents?.length && (
                <div className="text-xs text-slate-400 py-3">Loading KMI-30 Shariah universe…</div>
              )}
            </div>
          </div>
        </section>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-600 dark:text-rose-400 max-w-2xl mx-auto text-center font-medium">
            {error}
          </div>
        )}

        {/* SCREENING OVERVIEW BANNER */}
        <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-xs relative overflow-hidden">
          {/* Subtle Decorative Ambient Background Glow */}
          <div
            className={`absolute top-0 right-0 w-80 h-80 rounded-full blur-3xl pointer-events-none opacity-20 -mr-20 -mt-20 ${
              isCompliant ? 'bg-emerald-500' : 'bg-rose-500'
            }`}
          />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-100 dark:border-slate-800">
            {/* Stock Identity */}
            <div className="flex items-center gap-4">
              <StockLogo symbol={screening?.symbol || symbol} size="xl" />
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-2xl sm:text-3xl font-black font-mono text-slate-900 dark:text-white leading-tight">
                    {screening?.symbol || symbol}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {screening?.sector || 'PSX Equities'}
                  </span>
                  {onStock && (
                    <button
                      type="button"
                      onClick={() => onStock(screening?.symbol || symbol)}
                      className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      View Live Chart →
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                  {screening?.screening_method || 'PSX KMI-30 / Meezan Screening Standard (AAOIFI Standard 21)'}
                </p>
              </div>
            </div>

            {/* Big Compliance Status Pill */}
            <div className="shrink-0 flex flex-col sm:flex-row items-start sm:items-center gap-3">
              {loading ? (
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 text-xs font-bold">
                  <span className="w-3 h-3 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" />
                  <span>Screening in progress…</span>
                </div>
              ) : isCompliant ? (
                <div className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-2xl bg-emerald-500 text-white shadow-md">
                  <MosqueIcon className="w-5 h-5" />
                  <div>
                    <span className="block text-xs uppercase font-extrabold tracking-wider leading-none">
                      Shariah Compliant
                    </span>
                    <span className="block text-[11px] font-medium text-emerald-100 mt-0.5">
                      Halal Equity Investment (Score: {screening?.overall_score || 100}%)
                    </span>
                  </div>
                </div>
              ) : (
                <div className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-2xl bg-rose-600 text-white shadow-md">
                  <span className="text-base">✕</span>
                  <div>
                    <span className="block text-xs uppercase font-extrabold tracking-wider leading-none">
                      Non-Compliant
                    </span>
                    <span className="block text-[11px] font-medium text-rose-100 mt-0.5">
                      Prohibited Activities or Breached Ratios
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 4 Stat Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-6">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                Screening Standard
              </span>
              <strong className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-1 block">
                {screening?.screening_method ? screening.screening_method.split(';')[0] : 'AAOIFI Standard 21'}
              </strong>
              <span className="text-[10px] text-slate-500 block mt-0.5">PSX KMI-30 aligned</span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                Compliance Score
              </span>
              <strong
                className={`text-xl sm:text-2xl font-black font-mono block ${
                  isCompliant ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {screening?.overall_score != null ? `${screening.overall_score}%` : isCompliant ? '100%' : '0%'}
              </strong>
              <span className="text-[10px] text-slate-500 block mt-0.5">
                {isCompliant ? 'Passed all financial gates' : 'Breached governance gate'}
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                Purification Rate
              </span>
              <strong className="text-xl sm:text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400 block">
                {formatNumber(purificationRatePct, 2)}%
              </strong>
              <span className="text-[10px] text-slate-500 block mt-0.5">
                {screening?.purification_rate_provisional ? 'Provisional rate' : 'Official PSX notice rate'}
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                Data Validity / Effective
              </span>
              <strong className="text-xs sm:text-sm font-bold font-mono text-slate-900 dark:text-white block truncate">
                {screening?.data_as_of ? new Date(screening.data_as_of).toLocaleDateString('en-GB') : 'Latest Quarter'}
              </strong>
              {screening?.source_url ? (
                <a
                  href={screening.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5 mt-0.5"
                >
                  <span>PSX Notice PDF</span>
                  <span>↗</span>
                </a>
              ) : (
                <span className="text-[10px] text-slate-500 block mt-0.5">Pakistan Stock Exchange</span>
              )}
            </div>
          </div>

          {/* Compliance Summary Text */}
          {screening?.compliance_summary && (
            <div className="mt-5 p-3.5 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 mt-1" />
              <p className="m-0 leading-relaxed font-medium">
                {screening.compliance_summary}
              </p>
            </div>
          )}
        </section>

        {/* 2-COLUMN MAIN CONTENT: 6 AAOIFI CRITERIA BENCHMARKS & PURIFICATION CALCULATOR */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT 7 COLS: 6 DETAILED AAOIFI BENCHMARK RATIOS WITH VISUAL GAUGES */}
          <section className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="eyebrow text-emerald-600 dark:text-emerald-400">Financial Ratios &amp; Activities</p>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white font-heading">
                  6 AAOIFI Compliance Benchmarks
                </h3>
              </div>
              <span className="text-xs text-slate-400 font-mono">
                {criteria?.criteria?.filter((c) => c.passed).length || 0}/6 Passed
              </span>
            </div>

            <div className="space-y-3">
              {(criteria?.criteria || []).map((crit, idx) => {
                const passed = crit.passed
                const val = Number(crit.value) || 0
                const thresh = Number(crit.threshold) || 0

                // Progress calculation
                let progressPct = 0
                if (thresh > 0) {
                  progressPct = Math.min(100, Math.max(0, (val / thresh) * 100))
                }

                return (
                  <article
                    key={crit.name || idx}
                    className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight">
                          {crit.name}
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                          {crit.description || `Benchmark threshold ${thresh}`}
                        </p>
                      </div>

                      {/* Pass/Fail Status Badge */}
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold font-mono shrink-0 ${
                          passed
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                        }`}
                      >
                        {passed ? '✓ Pass' : '✕ Fail'}
                      </span>
                    </div>

                    {/* Ratio vs Benchmark Bar */}
                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                      <div className="flex items-center justify-between text-xs font-mono mb-1.5">
                        <span className="text-slate-500 dark:text-slate-400">
                          Actual: <strong className={passed ? 'text-slate-800 dark:text-slate-200' : 'text-rose-600'}>{formatNumber(val)}%</strong>
                        </span>
                        <span className="text-slate-400 text-[11px]">
                          Limit: {crit.name.includes('Illiquid') ? '≥' : '<'} {formatNumber(thresh)}%
                        </span>
                      </div>

                      {/* Visual progress bar */}
                      <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden relative">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            passed ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                          style={{ width: `${Math.max(5, progressPct)}%` }}
                        />
                      </div>

                      {crit.exception && crit.exception !== 'None (Standard PSX KMI-30 screening)' && (
                        <span className="text-[10px] text-amber-500 font-medium block mt-1.5 italic">
                          Note: {crit.exception}
                        </span>
                      )}
                    </div>
                  </article>
                )
              })}

              {!criteria?.criteria?.length && !loading && (
                <div className="p-8 text-center text-xs text-slate-400 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  Criteria data loading or unavailable for this stock symbol.
                </div>
              )}
            </div>
          </section>

          {/* RIGHT 5 COLS: INTERACTIVE DIVIDEND PURIFICATION CALCULATOR */}
          <section className="lg:col-span-5 space-y-4">
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-5">
              <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="text-lg">⚖️</span>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white font-heading">
                    Dividend Purification Calculator
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Calculate the exact non-compliant interest/haram revenue portion required to be donated to charity per AAOIFI Standard 21.
                </p>
              </div>

              {/* Mode Selector Toggle */}
              <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setCalcMode('direct')}
                  className={`flex-1 py-1.5 rounded-lg transition-colors cursor-pointer text-center ${
                    calcMode === 'direct'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Direct Dividend Amount
                </button>
                <button
                  type="button"
                  onClick={() => setCalcMode('shares')}
                  className={`flex-1 py-1.5 rounded-lg transition-colors cursor-pointer text-center ${
                    calcMode === 'shares'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Shares × Dividend
                </button>
              </div>

              {/* Input Form */}
              <form onSubmit={handlePurificationSubmit} className="space-y-4">
                {calcMode === 'direct' ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Dividend Income Received (PKR) *
                    </label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-xs font-mono text-slate-400">
                        PKR
                      </span>
                      <input
                        type="number"
                        min="1"
                        step="any"
                        value={dividendIncome}
                        onChange={(e) => setDividendIncome(e.target.value)}
                        placeholder="10000"
                        className="w-full pl-12 pr-4 py-2.5 text-xs font-mono font-bold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Shares Held (Qty)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={sharesHeld}
                        onChange={(e) => setSharesHeld(e.target.value)}
                        placeholder="500"
                        className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Dividend/Share (PKR)
                      </label>
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        value={dividendPerShare}
                        onChange={(e) => setDividendPerShare(e.target.value)}
                        placeholder="20"
                        className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      />
                    </div>
                  </div>
                )}

                {/* Preset Shortcuts */}
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block mb-1.5">
                    Quick Preset Amounts:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_DIVIDENDS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => handlePresetDividend(amt)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold transition-all cursor-pointer ${
                          Number(dividendIncome) === amt && calcMode === 'direct'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-emerald-50 hover:text-emerald-600'
                        }`}
                      >
                        PKR {amt >= 1000 ? `${amt / 1000}K` : amt}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={purificationLoading}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {purificationLoading ? 'Calculating…' : `Calculate Purification for ${symbol}`}
                </button>
              </form>

              {purificationError && (
                <p className="text-xs text-rose-500 font-medium">{purificationError}</p>
              )}

              {/* CALCULATION RESULTS CARD */}
              {purification && (
                <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-emerald-200/60 dark:border-emerald-800/40">
                    <div>
                      <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider block">
                        Purification Due (Charity)
                      </span>
                      <strong className="text-2xl font-black font-mono text-emerald-700 dark:text-emerald-200 block">
                        PKR {formatNumber(purification.purification_amount, 2)}
                      </strong>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider block">
                        Applied Rate
                      </span>
                      <span className="text-sm font-bold font-mono text-emerald-700 dark:text-emerald-300 block">
                        {formatNumber(Number(purification.purification_rate) * 100, 2)}%
                      </span>
                    </div>
                  </div>

                  {/* Net Halal Dividend */}
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-300">Net Halal Dividend Retained:</span>
                    <strong className="font-mono font-bold text-slate-900 dark:text-white">
                      PKR {formatNumber(Number(purification.dividend_income) - Number(purification.purification_amount), 2)}
                    </strong>
                  </div>

                  {/* Jurisprudential Guidance Footnote */}
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 italic pt-1 leading-relaxed">
                    {purification.notes ||
                      'Purification amounts should be disbursed directly to charity without the intention of personal reward (thawab/ajr).'}
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* FULL KMI-30 CONSTITUENTS TABLE EXPANDABLE SECTION */}
        {showUniverseTable && (
          <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white font-heading">
                  KMI-30 Shariah Compliant Universe ({kmi30?.total_constituents || 30} Constituents)
                </h3>
                <p className="text-xs text-slate-400">
                  Official Pakistan Stock Exchange benchmark constituents screened per Meezan / KMI methodology.
                </p>
              </div>

              {/* Table search filter */}
              <input
                type="text"
                value={universeFilter}
                onChange={(e) => setUniverseFilter(e.target.value)}
                placeholder="Filter benchmark stocks…"
                className="px-3.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-4 font-semibold">Stock</th>
                    <th className="py-3 px-4 font-semibold">Company Name</th>
                    <th className="py-3 px-4 font-semibold font-mono text-right">Debt Ratio</th>
                    <th className="py-3 px-4 font-semibold font-mono text-right">Interest Income Ratio</th>
                    <th className="py-3 px-4 font-semibold text-center">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {filteredConstituents.map((item) => {
                    const isSelected = item.symbol === symbol
                    return (
                      <tr
                        key={item.symbol}
                        className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                          isSelected ? 'bg-emerald-50/50 dark:bg-emerald-950/20' : ''
                        }`}
                      >
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => screenStock(item.symbol)}
                            className="flex items-center gap-2 font-mono font-bold text-slate-900 dark:text-white cursor-pointer hover:text-emerald-500"
                          >
                            <StockLogo symbol={item.symbol} size="xs" />
                            <span>{item.symbol}</span>
                          </button>
                        </td>

                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300 font-medium">
                          {item.name || 'PSX Company'}
                        </td>

                        <td className="py-3 px-4 font-mono text-right text-slate-700 dark:text-slate-300">
                          {item.debt_ratio != null ? `${formatNumber(item.debt_ratio * 100, 2)}%` : '—'}
                        </td>

                        <td className="py-3 px-4 font-mono text-right text-slate-700 dark:text-slate-300">
                          {item.interest_income_ratio != null ? `${formatNumber(item.interest_income_ratio * 100, 2)}%` : '0.00%'}
                        </td>

                        <td className="py-3 px-4 text-center">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            <MosqueIcon className="w-2.5 h-2.5 text-emerald-500" />
                            <span>Compliant</span>
                          </span>
                        </td>

                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => screenStock(item.symbol)}
                            className="px-3 py-1 rounded-lg text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer transition-colors"
                          >
                            Screen →
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </main>
  )
}
