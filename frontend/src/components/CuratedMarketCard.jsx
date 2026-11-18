import React, { useState, useEffect } from 'react'
import StockLogo from './StockLogo'
import { formatNumber } from '../utils/formatters'
import { dashboardApi } from '../api/dashboard'

const CURATED_CATEGORIES = [
  {
    id: 'high_dividend_yield',
    label: 'Highest Dividends',
    badge: 'Yield',
    description: 'Top PSX equities delivering superior dividend yields to shareholders',
  },
  {
    id: 'value_investing',
    label: 'Value (Lowest P/E)',
    badge: 'P/E',
    description: 'Undervalued, profitable companies trading at attractive earnings multiples (high E/P)',
  },
  {
    id: 'best_returning_1y',
    label: '1Y Top Gainers',
    badge: '1Y Return',
    description: 'Highest 1-year capital appreciation leaders across all sectors',
  },
  {
    id: 'most_liquid',
    label: 'Most Liquid',
    badge: '30D Vol',
    description: 'Highest 30-day average volume equities with maximum market liquidity',
  },
  {
    id: 'fastest_growth',
    label: 'High Growth',
    badge: 'Growth',
    description: 'Fastest-growing companies exhibiting robust price and revenue momentum',
  },
]

// Fallback items in case backend is offline
const FALLBACK_ITEMS = {
  high_dividend_yield: [
    { symbol: 'CENI', sector: 'INSURANCE', name: 'Century Insurance Co.', price: 64.09, change_pct: 1.67, dividend_yield_pct: 26.62, pe_ratio: 7.33, return_1y_pct: 30.8 },
    { symbol: 'DLL', sector: 'INVESTMENT', name: 'Dawood Lawrencepur Ltd.', price: 45.96, change_pct: -0.52, dividend_yield_pct: 25.87, pe_ratio: 0.20, return_1y_pct: 53.19 },
    { symbol: 'LOTCHEM', sector: 'CHEMICAL', name: 'Lotte Chemical Pakistan', price: 25.51, change_pct: 1.72, dividend_yield_pct: 23.16, pe_ratio: 8.26, return_1y_pct: -3.11 },
    { symbol: 'UDPL', sector: 'MISCELLANEOUS', name: 'United Distributors Pakistan', price: 108.57, change_pct: 1.32, dividend_yield_pct: 18.70, pe_ratio: 4.03, return_1y_pct: -6.28 },
    { symbol: 'GRR', sector: 'REIT', name: 'Globe Residency REIT', price: 22.89, change_pct: 0.18, dividend_yield_pct: 18.20, pe_ratio: 5.54, return_1y_pct: 17.14 },
    { symbol: 'SPWL', sector: 'POWER', name: 'Saif Power Limited', price: 7.90, change_pct: 0.51, dividend_yield_pct: 18.00, pe_ratio: 3.12, return_1y_pct: 22.10 },
    { symbol: 'NBP', sector: 'COMMERCIAL BANKS', name: 'National Bank of Pakistan', price: 165.55, change_pct: 0.25, dividend_yield_pct: 17.60, pe_ratio: 4.80, return_1y_pct: 45.20 },
    { symbol: 'BAFL', sector: 'COMMERCIAL BANKS', name: 'Bank Alfalah Limited', price: 57.06, change_pct: 1.22, dividend_yield_pct: 15.00, pe_ratio: 5.10, return_1y_pct: 38.40 },
  ],
  value_investing: [
    { symbol: 'DLL', sector: 'INVESTMENT', name: 'Dawood Lawrencepur Ltd.', price: 45.96, change_pct: -0.52, pe_ratio: 0.20, dividend_yield_pct: 25.87, return_1y_pct: 53.19 },
    { symbol: 'FNEL', sector: 'INVESTMENT', name: 'First National Equities', price: 1.13, change_pct: 0.89, pe_ratio: 0.91, dividend_yield_pct: 0, return_1y_pct: 34.84 },
    { symbol: 'SPCLNC', sector: 'TEXTILE', name: 'Shadab Textile Mills', price: 0.90, change_pct: 4.65, pe_ratio: 0.92, dividend_yield_pct: 0, return_1y_pct: 0 },
    { symbol: 'UDPL', sector: 'MISCELLANEOUS', name: 'United Distributors Pakistan', price: 108.57, change_pct: 1.32, pe_ratio: 4.03, dividend_yield_pct: 18.70, return_1y_pct: -6.28 },
    { symbol: 'GRR', sector: 'REIT', name: 'Globe Residency REIT', price: 22.89, change_pct: 0.18, pe_ratio: 5.54, dividend_yield_pct: 18.20, return_1y_pct: 17.14 },
    { symbol: 'CENI', sector: 'INSURANCE', name: 'Century Insurance Co.', price: 64.09, change_pct: 1.67, pe_ratio: 7.33, dividend_yield_pct: 26.62, return_1y_pct: 30.8 },
    { symbol: 'LOTCHEM', sector: 'CHEMICAL', name: 'Lotte Chemical Pakistan', price: 25.51, change_pct: 1.72, pe_ratio: 8.26, dividend_yield_pct: 23.16, return_1y_pct: -3.11 },
    { symbol: 'HUMNL', sector: 'MEDIA', name: 'Hum Network Limited', price: 12.40, change_pct: 0.81, pe_ratio: 8.50, dividend_yield_pct: 0, return_1y_pct: 19.50 },
  ],
}

export default function CuratedMarketCard({ onStock }) {
  const [activeCategory, setActiveCategory] = useState('high_dividend_yield')
  const [curatedData, setCuratedData] = useState({})
  const [loading, setLoading] = useState(false)

  const activeMeta = CURATED_CATEGORIES.find((c) => c.id === activeCategory) || CURATED_CATEGORIES[0]

  useEffect(() => {
    let mounted = true
    if (curatedData[activeCategory]) return

    setLoading(true)
    dashboardApi.getCuratedStocks(activeCategory, 8)
      .then((res) => {
        if (!mounted) return
        if (res && Array.isArray(res.items)) {
          setCuratedData((prev) => ({ ...prev, [activeCategory]: res.items }))
        } else {
          setCuratedData((prev) => ({
            ...prev,
            [activeCategory]: FALLBACK_ITEMS[activeCategory] || FALLBACK_ITEMS.high_dividend_yield,
          }))
        }
      })
      .catch((err) => {
        console.warn(`Curated stocks fetch error for ${activeCategory}:`, err)
        if (mounted) {
          setCuratedData((prev) => ({
            ...prev,
            [activeCategory]: FALLBACK_ITEMS[activeCategory] || FALLBACK_ITEMS.high_dividend_yield,
          }))
        }
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })

    return () => {
      mounted = false
    }
  }, [activeCategory])

  const items = curatedData[activeCategory] || FALLBACK_ITEMS[activeCategory] || FALLBACK_ITEMS.high_dividend_yield

  const renderMetricBadge = (stock) => {
    switch (activeCategory) {
      case 'high_dividend_yield':
        return (
          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono font-bold text-xs">
            <span className="text-[10px] uppercase text-emerald-600 font-sans font-semibold">Yield</span>
            {stock.dividend_yield_pct != null ? `${formatNumber(stock.dividend_yield_pct, 1)}%` : '—'}
          </div>
        )
      case 'value_investing':
        return (
          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 border border-blue-200 text-blue-800 font-mono font-bold text-xs">
            <span className="text-[10px] uppercase text-blue-600 font-sans font-semibold">P/E</span>
            {stock.pe_ratio != null ? `${formatNumber(stock.pe_ratio, 2)}x` : '—'}
          </div>
        )
      case 'best_returning_1y':
      case 'fastest_growth': {
        const ret = stock.return_1y_pct != null ? stock.return_1y_pct : stock.metric_value
        const isUp = Number(ret) >= 0
        return (
          <div className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-mono font-bold text-xs ${
            isUp
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}>
            <span className="text-[10px] uppercase font-sans font-semibold">1Y</span>
            {ret != null ? `${isUp ? '+' : ''}${formatNumber(ret, 1)}%` : '—'}
          </div>
        )
      }
      case 'most_liquid':
        return (
          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono font-bold text-xs">
            <span className="text-[10px] uppercase text-indigo-600 font-sans font-semibold">30D Avg</span>
            {stock.volume_30d_avg ? `${formatNumber(stock.volume_30d_avg, 0)}` : stock.volume ? `${formatNumber(stock.volume, 0)}` : '—'}
          </div>
        )
      default:
        return null
    }
  }

  return (
    <div className="pro-movers-card">
      {/* Header formatted exactly like Market Movers */}
      <div className="pro-movers-header">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <h2 className="text-base font-bold text-slate-900 tracking-tight font-heading">
            Market Category Leaders
          </h2>
        </div>
        <div className="pro-tabs">
          {CURATED_CATEGORIES.map((cat) => {
            const count = (curatedData[cat.id] || FALLBACK_ITEMS[cat.id])?.length || 8
            const isActive = cat.id === activeCategory
            return (
              <button
                type="button"
                key={cat.id}
                className={`pro-tab-btn ${isActive ? 'active' : ''}`}
                onClick={() => setActiveCategory(cat.id)}
              >
                {cat.label} ({count})
              </button>
            )
          })}
        </div>
      </div>

      {/* Stock List formatted identically to pro-stock-item */}
      <div className="pro-movers-list">
        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-slate-400">
            <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-medium">Scanning PSX market data for {activeMeta.label}...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="py-10 text-center text-slate-400 text-sm">
            No securities currently reported in this category.
          </div>
        ) : (
          items.map((stock, idx) => {
            const isPositive = Number(stock.change_pct) >= 0
            return (
              <div
                key={stock.symbol || idx}
                className="pro-stock-item"
                onClick={() => onStock?.(stock.symbol)}
                role="button"
                tabIndex={0}
              >
                {/* Left: Rank, Logo, Symbol, Sector, Name */}
                <div className="pro-stock-info">
                  <span className="text-xs font-semibold text-slate-400 w-5 text-center font-mono shrink-0">
                    {idx + 1}
                  </span>
                  <StockLogo ticker={stock.symbol} companyName={stock.name} size="md" />
                  <div className="pro-stock-names">
                    <div className="pro-stock-symbol-row">
                      <span className="pro-stock-symbol">{stock.symbol}</span>
                      {stock.sector && (
                        <span className="text-[10px] text-slate-400 uppercase tracking-wider hidden sm:inline">
                          {stock.sector.split(' ')[0]}
                        </span>
                      )}
                    </div>
                    <span className="pro-stock-name">{stock.name || stock.sector || stock.symbol}</span>
                  </div>
                </div>

                {/* Right: Key Category Metric, Price, Change % */}
                <div className="pro-stock-metrics">
                  <div>
                    {renderMetricBadge(stock)}
                  </div>
                  <div>
                    <div className="pro-stock-price">PKR {formatNumber(stock.price)}</div>
                    <div
                      className="font-mono text-xs font-bold"
                      style={{ color: isPositive ? '#27825e' : '#bd5d5d' }}
                    >
                      {isPositive ? '+' : ''}{formatNumber(stock.change_pct)}%
                    </div>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
