'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { listSchedules, getScheduleLogs, pauseSchedule, resumeSchedule, cronToHuman, type Schedule, type ExecutionLog } from '@/lib/scheduler'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { FiHome, FiClock, FiSettings, FiPlay, FiPause, FiTrendingUp, FiTrendingDown, FiMail, FiX, FiPlus, FiRefreshCw, FiChevronDown, FiChevronUp, FiCalendar, FiActivity, FiLoader } from 'react-icons/fi'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const AGENT_ID = '6993424e25423df058acde8d'
const SCHEDULE_ID = '69934255399dfadeac37784a'

const LS_WATCHLIST = 'stockpulse_watchlist'
const LS_EMAIL = 'stockpulse_email'
const LS_HISTORY = 'stockpulse_history'
const LS_LAST_RUN = 'stockpulse_last_run'

const DEFAULT_WATCHLIST = ['AAPL', 'GOOGL', 'TSLA', 'MSFT', 'AMZN']
const DEFAULT_EMAIL = ''

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface StockData {
  ticker: string
  company_name: string
  current_price: number
  open_price: number
  close_price: number
  day_high: number
  day_low: number
  percent_change: number
  volume: string
  analysis_notes: string
}

interface PortfolioSummary {
  total_stocks: number
  overall_sentiment: string
  top_gainer: string
  top_loser: string
}

interface AnalysisReport {
  report_date: string
  portfolio_summary: PortfolioSummary
  stocks: StockData[]
  market_commentary: string
  email_status: string
  timestamp?: string
}

// ---------------------------------------------------------------------------
// Sample data
// ---------------------------------------------------------------------------

const SAMPLE_REPORT: AnalysisReport = {
  report_date: '2026-02-16',
  portfolio_summary: {
    total_stocks: 5,
    overall_sentiment: 'Bullish',
    top_gainer: 'AAPL',
    top_loser: 'TSLA',
  },
  stocks: [
    {
      ticker: 'AAPL',
      company_name: 'Apple Inc.',
      current_price: 245.50,
      open_price: 243.20,
      close_price: 242.80,
      day_high: 246.10,
      day_low: 242.50,
      percent_change: 1.11,
      volume: '52,340,100',
      analysis_notes: 'Strong momentum following positive earnings outlook and new product announcements.',
    },
    {
      ticker: 'GOOGL',
      company_name: 'Alphabet Inc.',
      current_price: 182.35,
      open_price: 180.90,
      close_price: 181.00,
      day_high: 183.20,
      day_low: 180.40,
      percent_change: 0.75,
      volume: '28,150,300',
      analysis_notes: 'Steady gains driven by cloud revenue growth and AI investments.',
    },
    {
      ticker: 'TSLA',
      company_name: 'Tesla Inc.',
      current_price: 312.80,
      open_price: 318.50,
      close_price: 317.20,
      day_high: 319.00,
      day_low: 310.50,
      percent_change: -1.39,
      volume: '45,600,200',
      analysis_notes: 'Pullback amid profit-taking after recent rally. Delivery concerns weigh on sentiment.',
    },
    {
      ticker: 'MSFT',
      company_name: 'Microsoft Corp.',
      current_price: 428.90,
      open_price: 426.00,
      close_price: 425.50,
      day_high: 430.15,
      day_low: 425.20,
      percent_change: 0.80,
      volume: '19,820,400',
      analysis_notes: 'Azure growth continues to drive upside. Enterprise spending remains robust.',
    },
    {
      ticker: 'AMZN',
      company_name: 'Amazon.com Inc.',
      current_price: 198.60,
      open_price: 196.80,
      close_price: 197.10,
      day_high: 199.50,
      day_low: 196.20,
      percent_change: 0.76,
      volume: '33,400,800',
      analysis_notes: 'AWS momentum and Prime membership growth support bullish outlook.',
    },
  ],
  market_commentary:
    'Markets showed broad-based strength today with technology sector leading gains. The S&P 500 added 0.6% while the Nasdaq advanced 0.9%. Federal Reserve commentary suggested a continued patient approach to interest rates, providing a supportive backdrop for equities. Investor sentiment remains cautiously optimistic heading into the next earnings season.',
  email_status: 'sent',
  timestamp: new Date().toISOString(),
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm leading-relaxed">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function formatPrice(value: number | undefined | null): string {
  if (value === undefined || value === null) return '--'
  return `$${value.toFixed(2)}`
}

function formatPercent(value: number | undefined | null): string {
  if (value === undefined || value === null) return '--'
  const sign = value >= 0 ? '+' : ''
  return `${sign}${value.toFixed(2)}%`
}

function formatTimestamp(iso: string | undefined | null): string {
  if (!iso) return 'N/A'
  try {
    const d = new Date(iso)
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
  } catch {
    return iso
  }
}

function sentimentColor(sentiment: string | undefined | null): string {
  const s = (sentiment ?? '').toLowerCase()
  if (s.includes('bullish')) return 'text-green-700'
  if (s.includes('bearish')) return 'text-red-700'
  return 'text-amber-700'
}

function sentimentBadgeVariant(sentiment: string | undefined | null): 'default' | 'secondary' | 'destructive' | 'outline' {
  const s = (sentiment ?? '').toLowerCase()
  if (s.includes('bullish')) return 'default'
  if (s.includes('bearish')) return 'destructive'
  return 'secondary'
}

// ---------------------------------------------------------------------------
// localStorage helpers (safe for SSR)
// ---------------------------------------------------------------------------

function lsGet<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function lsSet(key: string, value: unknown) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // quota exceeded, silently fail
  }
}

// ---------------------------------------------------------------------------
// Sub-components (defined inline, no export)
// ---------------------------------------------------------------------------

function SidebarNav({
  activeScreen,
  onNavigate,
}: {
  activeScreen: string
  onNavigate: (screen: string) => void
}) {
  const items = [
    { id: 'dashboard', label: 'Dashboard', icon: FiHome },
    { id: 'history', label: 'Analysis History', icon: FiClock },
    { id: 'settings', label: 'Settings', icon: FiSettings },
  ]

  return (
    <aside className="w-64 min-h-screen border-r border-border/40 bg-sidebar-background flex flex-col">
      <div className="px-6 py-6 border-b border-sidebar-border">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center">
            <FiActivity className="w-5 h-5 text-primary-foreground" />
          </div>
          <div>
            <h1 className="font-serif text-lg font-semibold tracking-wide text-sidebar-foreground">StockPulse</h1>
            <p className="text-xs text-muted-foreground tracking-wide">Daily Portfolio Insights</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1">
        {items.map((item) => {
          const isActive = activeScreen === item.id
          const Icon = item.icon
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${isActive ? 'bg-primary text-primary-foreground shadow-sm' : 'text-sidebar-foreground hover:bg-sidebar-accent'}`}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              <span>{item.label}</span>
            </button>
          )
        })}
      </nav>

      <div className="px-4 py-4 border-t border-sidebar-border">
        <div className="text-xs text-muted-foreground space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-primary" />
            <span>Stock Analysis Agent</span>
          </div>
          <p className="pl-4 text-xs opacity-70">Real-time portfolio analysis & email reporting</p>
        </div>
      </div>
    </aside>
  )
}

function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
}: {
  label: string
  value: string | number
  sublabel?: string
  icon: React.ComponentType<{ className?: string }>
}) {
  return (
    <Card className="bg-card shadow-sm border-border/30">
      <CardContent className="pt-5 pb-4 px-5">
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{label}</p>
            <p className="text-2xl font-serif font-semibold text-card-foreground">{value}</p>
            {sublabel && <p className="text-xs text-muted-foreground">{sublabel}</p>}
          </div>
          <div className="w-10 h-10 rounded-lg bg-secondary flex items-center justify-center">
            <Icon className="w-5 h-5 text-primary" />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function StockRow({ stock }: { stock: StockData }) {
  const isPositive = (stock?.percent_change ?? 0) >= 0
  return (
    <TableRow className="hover:bg-secondary/40 transition-colors">
      <TableCell className="font-semibold text-sm">{stock?.ticker ?? '--'}</TableCell>
      <TableCell className="text-sm text-muted-foreground">{stock?.company_name ?? '--'}</TableCell>
      <TableCell className="text-sm font-medium">{formatPrice(stock?.current_price)}</TableCell>
      <TableCell className="text-sm">{formatPrice(stock?.open_price)}</TableCell>
      <TableCell className="text-sm">{formatPrice(stock?.close_price)}</TableCell>
      <TableCell className="text-sm">{formatPrice(stock?.day_high)}</TableCell>
      <TableCell className="text-sm">{formatPrice(stock?.day_low)}</TableCell>
      <TableCell>
        <span className={`inline-flex items-center gap-1 text-sm font-medium ${isPositive ? 'text-green-700' : 'text-red-700'}`}>
          {isPositive ? <FiTrendingUp className="w-3.5 h-3.5" /> : <FiTrendingDown className="w-3.5 h-3.5" />}
          {formatPercent(stock?.percent_change)}
        </span>
      </TableCell>
      <TableCell className="text-sm text-muted-foreground">{stock?.volume ?? '--'}</TableCell>
      <TableCell className="text-sm text-muted-foreground max-w-[200px] truncate" title={stock?.analysis_notes ?? ''}>
        {stock?.analysis_notes ?? '--'}
      </TableCell>
    </TableRow>
  )
}

function ReportCard({
  report,
  expanded,
  onToggle,
}: {
  report: AnalysisReport
  expanded: boolean
  onToggle: () => void
}) {
  const summary = report?.portfolio_summary
  const sentiment = summary?.overall_sentiment ?? 'N/A'
  const stocksArr = Array.isArray(report?.stocks) ? report.stocks : []

  return (
    <Card className="bg-card shadow-sm border-border/30">
      <CardContent className="p-0">
        <button
          onClick={onToggle}
          className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-secondary/30 transition-colors rounded-t-lg"
        >
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-lg bg-secondary flex items-center justify-center">
              <FiCalendar className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="text-sm font-semibold text-card-foreground">{report?.report_date ?? 'Unknown Date'}</p>
              <p className="text-xs text-muted-foreground">
                {summary?.total_stocks ?? 0} stocks analyzed
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant={sentimentBadgeVariant(sentiment)}>{sentiment}</Badge>
            {report?.email_status === 'sent' && (
              <Badge variant="outline" className="text-green-700 border-green-700/30">
                <FiMail className="w-3 h-3 mr-1" /> Sent
              </Badge>
            )}
            {expanded ? <FiChevronUp className="w-4 h-4 text-muted-foreground" /> : <FiChevronDown className="w-4 h-4 text-muted-foreground" />}
          </div>
        </button>

        {expanded && (
          <div className="border-t border-border/30 px-5 py-4 space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-secondary/50 rounded-lg px-3 py-2">
                <p className="text-xs text-muted-foreground">Total Stocks</p>
                <p className="text-sm font-semibold">{summary?.total_stocks ?? 0}</p>
              </div>
              <div className="bg-secondary/50 rounded-lg px-3 py-2">
                <p className="text-xs text-muted-foreground">Sentiment</p>
                <p className={`text-sm font-semibold ${sentimentColor(sentiment)}`}>{sentiment}</p>
              </div>
              <div className="bg-secondary/50 rounded-lg px-3 py-2">
                <p className="text-xs text-muted-foreground">Top Gainer</p>
                <p className="text-sm font-semibold text-green-700">{summary?.top_gainer ?? '--'}</p>
              </div>
              <div className="bg-secondary/50 rounded-lg px-3 py-2">
                <p className="text-xs text-muted-foreground">Top Loser</p>
                <p className="text-sm font-semibold text-red-700">{summary?.top_loser ?? '--'}</p>
              </div>
            </div>

            {stocksArr.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-border/30">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-secondary/40">
                      <TableHead className="text-xs font-semibold">Ticker</TableHead>
                      <TableHead className="text-xs font-semibold">Company</TableHead>
                      <TableHead className="text-xs font-semibold">Price</TableHead>
                      <TableHead className="text-xs font-semibold">Open</TableHead>
                      <TableHead className="text-xs font-semibold">Close</TableHead>
                      <TableHead className="text-xs font-semibold">High</TableHead>
                      <TableHead className="text-xs font-semibold">Low</TableHead>
                      <TableHead className="text-xs font-semibold">Change</TableHead>
                      <TableHead className="text-xs font-semibold">Volume</TableHead>
                      <TableHead className="text-xs font-semibold">Notes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stocksArr.map((stock, idx) => (
                      <StockRow key={stock?.ticker ?? idx} stock={stock} />
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {report?.market_commentary && (
              <div className="bg-secondary/30 rounded-lg p-4">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Market Commentary</p>
                {renderMarkdown(report.market_commentary)}
              </div>
            )}

            {report?.email_status && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <FiMail className="w-3.5 h-3.5" />
                <span>Email status: <span className={report.email_status === 'sent' ? 'text-green-700 font-medium' : 'text-red-700 font-medium'}>{report.email_status}</span></span>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function LoadingSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <FiLoader className="w-5 h-5 text-primary animate-spin" />
        <p className="text-sm font-medium text-muted-foreground">Running stock analysis...</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {[1, 2, 3, 4].map((n) => (
          <Skeleton key={n} className="h-16 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-8 w-full rounded-lg" />
      {[1, 2, 3, 4, 5].map((n) => (
        <Skeleton key={n} className="h-12 w-full rounded-lg" />
      ))}
      <Skeleton className="h-24 w-full rounded-lg" />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------

export default function Page() {
  // Navigation
  const [activeScreen, setActiveScreen] = useState('dashboard')

  // Data state
  const [watchlist, setWatchlist] = useState<string[]>([])
  const [email, setEmail] = useState('')
  const [history, setHistory] = useState<AnalysisReport[]>([])
  const [lastRun, setLastRun] = useState<string | null>(null)
  const [latestReport, setLatestReport] = useState<AnalysisReport | null>(null)

  // UI state
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [sampleMode, setSampleMode] = useState(false)

  // Settings state
  const [tickerInput, setTickerInput] = useState('')
  const [emailInput, setEmailInput] = useState('')
  const [settingsSaved, setSettingsSaved] = useState(false)

  // Schedule state
  const [scheduleData, setScheduleData] = useState<Schedule | null>(null)
  const [scheduleLoading, setScheduleLoading] = useState(false)
  const [executionLogs, setExecutionLogs] = useState<ExecutionLog[]>([])
  const [scheduleToggling, setScheduleToggling] = useState(false)

  // History expansion
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null)

  // Mounted ref for hydration safety
  const mountedRef = useRef(false)

  // ---------------------------------------------------------------------------
  // Init from localStorage
  // ---------------------------------------------------------------------------

  useEffect(() => {
    mountedRef.current = true
    const savedWatchlist = lsGet<string[]>(LS_WATCHLIST, DEFAULT_WATCHLIST)
    const savedEmail = lsGet<string>(LS_EMAIL, DEFAULT_EMAIL)
    const savedHistory = lsGet<AnalysisReport[]>(LS_HISTORY, [])
    const savedLastRun = lsGet<string | null>(LS_LAST_RUN, null)

    setWatchlist(savedWatchlist)
    setEmail(savedEmail)
    setEmailInput(savedEmail)
    setHistory(savedHistory)
    setLastRun(savedLastRun)

    if (savedHistory.length > 0) {
      setLatestReport(savedHistory[0])
    }
  }, [])

  // ---------------------------------------------------------------------------
  // Load schedule data
  // ---------------------------------------------------------------------------

  const loadScheduleData = useCallback(async () => {
    setScheduleLoading(true)
    try {
      const result = await listSchedules({ agentId: AGENT_ID })
      if (result.success && Array.isArray(result.schedules) && result.schedules.length > 0) {
        const found = result.schedules.find((s) => s.id === SCHEDULE_ID) ?? result.schedules[0]
        setScheduleData(found)
      }

      const logsResult = await getScheduleLogs(SCHEDULE_ID, { limit: 10 })
      if (logsResult.success && Array.isArray(logsResult.executions)) {
        setExecutionLogs(logsResult.executions)
      }
    } catch {
      // silently fail
    }
    setScheduleLoading(false)
  }, [])

  useEffect(() => {
    loadScheduleData()
  }, [loadScheduleData])

  // ---------------------------------------------------------------------------
  // Run Analysis
  // ---------------------------------------------------------------------------

  const runAnalysis = async () => {
    if (watchlist.length === 0) {
      setError('Please add stocks to your watchlist in Settings before running analysis.')
      return
    }

    setLoading(true)
    setError(null)
    setStatusMsg('Analyzing stocks and preparing report...')

    const message = `Analyze the following stocks: ${watchlist.join(', ')}.${email ? ` Send the analysis report via email to ${email}.` : ''} Include current price, open, close, high, low, percent change, volume, and brief analysis notes for each stock.`

    try {
      const result = await callAIAgent(message, AGENT_ID)

      if (result.success) {
        const data = result?.response?.result as AnalysisReport | undefined

        if (data) {
          const report: AnalysisReport = {
            report_date: data.report_date ?? new Date().toISOString().split('T')[0],
            portfolio_summary: {
              total_stocks: data.portfolio_summary?.total_stocks ?? 0,
              overall_sentiment: data.portfolio_summary?.overall_sentiment ?? 'N/A',
              top_gainer: data.portfolio_summary?.top_gainer ?? '--',
              top_loser: data.portfolio_summary?.top_loser ?? '--',
            },
            stocks: Array.isArray(data.stocks) ? data.stocks : [],
            market_commentary: data.market_commentary ?? '',
            email_status: data.email_status ?? 'unknown',
            timestamp: new Date().toISOString(),
          }

          setLatestReport(report)
          const newHistory = [report, ...history].slice(0, 50)
          setHistory(newHistory)
          lsSet(LS_HISTORY, newHistory)

          const now = new Date().toISOString()
          setLastRun(now)
          lsSet(LS_LAST_RUN, now)

          setStatusMsg('Analysis complete!')
          setTimeout(() => setStatusMsg(null), 3000)
        } else {
          setError('Received empty response from agent. Please try again.')
        }
      } else {
        setError(result?.error ?? 'Analysis failed. Please try again.')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'An unexpected error occurred.')
    }

    setLoading(false)
  }

  // ---------------------------------------------------------------------------
  // Schedule toggle
  // ---------------------------------------------------------------------------

  const toggleSchedule = async () => {
    if (!scheduleData) return
    setScheduleToggling(true)

    try {
      if (scheduleData.is_active) {
        await pauseSchedule(scheduleData.id)
      } else {
        await resumeSchedule(scheduleData.id)
      }
      await loadScheduleData()
    } catch {
      // silently fail
    }

    setScheduleToggling(false)
  }

  // ---------------------------------------------------------------------------
  // Settings handlers
  // ---------------------------------------------------------------------------

  const addTicker = () => {
    const ticker = tickerInput.trim().toUpperCase()
    if (!ticker) return
    if (ticker.length < 1 || ticker.length > 5) return
    if (!/^[A-Z]+$/.test(ticker)) return
    if (watchlist.includes(ticker)) {
      setTickerInput('')
      return
    }

    const newWatchlist = [...watchlist, ticker]
    setWatchlist(newWatchlist)
    lsSet(LS_WATCHLIST, newWatchlist)
    setTickerInput('')
  }

  const removeTicker = (ticker: string) => {
    const newWatchlist = watchlist.filter((t) => t !== ticker)
    setWatchlist(newWatchlist)
    lsSet(LS_WATCHLIST, newWatchlist)
  }

  const saveEmail = () => {
    setEmail(emailInput)
    lsSet(LS_EMAIL, emailInput)
    setSettingsSaved(true)
    setTimeout(() => setSettingsSaved(false), 3000)
  }

  // ---------------------------------------------------------------------------
  // Display report — sample or real
  // ---------------------------------------------------------------------------

  const displayReport = sampleMode ? SAMPLE_REPORT : latestReport
  const displayHistory = sampleMode
    ? [
        SAMPLE_REPORT,
        {
          ...SAMPLE_REPORT,
          report_date: '2026-02-15',
          portfolio_summary: { ...SAMPLE_REPORT.portfolio_summary, overall_sentiment: 'Neutral', top_gainer: 'MSFT', top_loser: 'GOOGL' },
          timestamp: '2026-02-15T12:00:00Z',
        },
        {
          ...SAMPLE_REPORT,
          report_date: '2026-02-14',
          portfolio_summary: { ...SAMPLE_REPORT.portfolio_summary, overall_sentiment: 'Bearish', top_gainer: 'AMZN', top_loser: 'AAPL' },
          timestamp: '2026-02-14T12:00:00Z',
        },
      ]
    : history

  // ---------------------------------------------------------------------------
  // RENDER
  // ---------------------------------------------------------------------------

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Sidebar */}
      <SidebarNav activeScreen={activeScreen} onNavigate={setActiveScreen} />

      {/* Main content */}
      <main className="flex-1 min-h-screen overflow-y-auto">
        {/* Top bar */}
        <header className="sticky top-0 z-10 bg-background/80 backdrop-blur-sm border-b border-border/30 px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-serif text-xl font-semibold tracking-wide text-foreground">
                {activeScreen === 'dashboard' && 'Dashboard'}
                {activeScreen === 'history' && 'Analysis History'}
                {activeScreen === 'settings' && 'Settings'}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {activeScreen === 'dashboard' && 'At-a-glance portfolio status and manual trigger'}
                {activeScreen === 'history' && 'Browse past daily analysis reports'}
                {activeScreen === 'settings' && 'Configure watchlist, email, and schedule preferences'}
              </p>
            </div>

            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground">Sample Data</Label>
                <Switch id="sample-toggle" checked={sampleMode} onCheckedChange={setSampleMode} />
              </div>

              {activeScreen === 'dashboard' && (
                <Button
                  onClick={runAnalysis}
                  disabled={loading}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 transition-all duration-200 shadow-sm"
                >
                  {loading ? (
                    <>
                      <FiLoader className="w-4 h-4 mr-2 animate-spin" />
                      Running...
                    </>
                  ) : (
                    <>
                      <FiPlay className="w-4 h-4 mr-2" />
                      Run Analysis Now
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
        </header>

        <div className="px-6 py-6 space-y-6">
          {/* Status messages */}
          {error && (
            <div className="bg-destructive/10 border border-destructive/30 rounded-lg px-4 py-3 text-sm text-destructive flex items-center gap-2">
              <FiX className="w-4 h-4 flex-shrink-0" />
              {error}
              <button onClick={() => setError(null)} className="ml-auto">
                <FiX className="w-4 h-4" />
              </button>
            </div>
          )}
          {statusMsg && (
            <div className="bg-primary/10 border border-primary/30 rounded-lg px-4 py-3 text-sm text-primary flex items-center gap-2">
              <FiActivity className="w-4 h-4" />
              {statusMsg}
            </div>
          )}

          {/* ================================================================
              SCREEN 1: DASHBOARD
          ================================================================ */}
          {activeScreen === 'dashboard' && (
            <div className="space-y-6">
              {/* Stat cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatCard
                  label="Stocks Tracked"
                  value={sampleMode ? DEFAULT_WATCHLIST.length : watchlist.length}
                  sublabel={sampleMode ? DEFAULT_WATCHLIST.join(', ') : (watchlist.length > 0 ? watchlist.join(', ') : 'None configured')}
                  icon={FiTrendingUp}
                />
                <StatCard
                  label="Last Analysis"
                  value={sampleMode ? 'Today' : (lastRun ? formatTimestamp(lastRun) : 'Never')}
                  sublabel={sampleMode ? 'Feb 16, 2026' : undefined}
                  icon={FiClock}
                />
                <StatCard
                  label="Next Scheduled Run"
                  value={scheduleData?.next_run_time ? formatTimestamp(scheduleData.next_run_time) : (sampleMode ? 'Tomorrow 7:00 AM' : 'Loading...')}
                  sublabel={scheduleData?.cron_expression ? cronToHuman(scheduleData.cron_expression) : (sampleMode ? 'Every day at 7:00' : undefined)}
                  icon={FiCalendar}
                />
              </div>

              {/* Loading skeleton */}
              {loading && (
                <Card className="bg-card shadow-sm border-border/30">
                  <CardContent className="p-5">
                    <LoadingSkeleton />
                  </CardContent>
                </Card>
              )}

              {/* Latest report */}
              {!loading && displayReport && (
                <Card className="bg-card shadow-sm border-border/30">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle className="font-serif text-lg tracking-wide">Latest Analysis Report</CardTitle>
                        <CardDescription className="text-xs mt-1">
                          {displayReport.report_date} {displayReport.timestamp ? ` | Generated ${formatTimestamp(displayReport.timestamp)}` : ''}
                        </CardDescription>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={sentimentBadgeVariant(displayReport.portfolio_summary?.overall_sentiment)}>
                          {displayReport.portfolio_summary?.overall_sentiment ?? 'N/A'}
                        </Badge>
                        {displayReport.email_status === 'sent' && (
                          <Badge variant="outline" className="text-green-700 border-green-700/30">
                            <FiMail className="w-3 h-3 mr-1" /> Delivered
                          </Badge>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* Summary chips */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div className="bg-secondary/50 rounded-lg px-3 py-2.5">
                        <p className="text-xs text-muted-foreground">Total Stocks</p>
                        <p className="text-lg font-serif font-semibold">{displayReport.portfolio_summary?.total_stocks ?? 0}</p>
                      </div>
                      <div className="bg-secondary/50 rounded-lg px-3 py-2.5">
                        <p className="text-xs text-muted-foreground">Sentiment</p>
                        <p className={`text-lg font-serif font-semibold ${sentimentColor(displayReport.portfolio_summary?.overall_sentiment)}`}>
                          {displayReport.portfolio_summary?.overall_sentiment ?? 'N/A'}
                        </p>
                      </div>
                      <div className="bg-secondary/50 rounded-lg px-3 py-2.5">
                        <p className="text-xs text-muted-foreground">Top Gainer</p>
                        <p className="text-lg font-serif font-semibold text-green-700 flex items-center gap-1">
                          <FiTrendingUp className="w-4 h-4" />
                          {displayReport.portfolio_summary?.top_gainer ?? '--'}
                        </p>
                      </div>
                      <div className="bg-secondary/50 rounded-lg px-3 py-2.5">
                        <p className="text-xs text-muted-foreground">Top Loser</p>
                        <p className="text-lg font-serif font-semibold text-red-700 flex items-center gap-1">
                          <FiTrendingDown className="w-4 h-4" />
                          {displayReport.portfolio_summary?.top_loser ?? '--'}
                        </p>
                      </div>
                    </div>

                    {/* Stocks table */}
                    {Array.isArray(displayReport.stocks) && displayReport.stocks.length > 0 && (
                      <div className="overflow-x-auto rounded-lg border border-border/30">
                        <Table>
                          <TableHeader>
                            <TableRow className="bg-secondary/40">
                              <TableHead className="text-xs font-semibold">Ticker</TableHead>
                              <TableHead className="text-xs font-semibold">Company</TableHead>
                              <TableHead className="text-xs font-semibold">Price</TableHead>
                              <TableHead className="text-xs font-semibold">Open</TableHead>
                              <TableHead className="text-xs font-semibold">Close</TableHead>
                              <TableHead className="text-xs font-semibold">High</TableHead>
                              <TableHead className="text-xs font-semibold">Low</TableHead>
                              <TableHead className="text-xs font-semibold">Change</TableHead>
                              <TableHead className="text-xs font-semibold">Volume</TableHead>
                              <TableHead className="text-xs font-semibold">Notes</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {displayReport.stocks.map((stock, idx) => (
                              <StockRow key={stock?.ticker ?? idx} stock={stock} />
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}

                    {/* Market commentary */}
                    {displayReport.market_commentary && (
                      <div className="bg-secondary/30 rounded-lg p-4">
                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Market Commentary</p>
                        {renderMarkdown(displayReport.market_commentary)}
                      </div>
                    )}

                    {/* Email status */}
                    {displayReport.email_status && (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
                        <FiMail className="w-3.5 h-3.5" />
                        <span>
                          Email delivery: <span className={displayReport.email_status === 'sent' ? 'text-green-700 font-medium' : 'text-red-700 font-medium'}>{displayReport.email_status}</span>
                        </span>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Empty state for dashboard */}
              {!loading && !displayReport && (
                <Card className="bg-card shadow-sm border-border/30">
                  <CardContent className="py-12 text-center">
                    <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mx-auto mb-4">
                      <FiActivity className="w-8 h-8 text-muted-foreground" />
                    </div>
                    <h3 className="font-serif text-lg font-semibold mb-2">No Analysis Reports Yet</h3>
                    <p className="text-sm text-muted-foreground max-w-md mx-auto">
                      Configure your stock watchlist in Settings, then click "Run Analysis Now" to generate your first portfolio report.
                    </p>
                    <Button
                      variant="outline"
                      className="mt-4"
                      onClick={() => setActiveScreen('settings')}
                    >
                      <FiSettings className="w-4 h-4 mr-2" />
                      Go to Settings
                    </Button>
                  </CardContent>
                </Card>
              )}

              {/* Schedule mini card */}
              <Card className="bg-card shadow-sm border-border/30">
                <CardContent className="px-5 py-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-secondary flex items-center justify-center">
                        <FiCalendar className="w-4.5 h-4.5 text-primary" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold">Scheduled Analysis</p>
                        <p className="text-xs text-muted-foreground">
                          {scheduleData?.cron_expression
                            ? cronToHuman(scheduleData.cron_expression)
                            : (sampleMode ? 'Every day at 7:00' : 'Loading schedule...')}
                          {scheduleData?.timezone ? ` (${scheduleData.timezone})` : (sampleMode ? ' (America/New_York)' : '')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      {scheduleLoading ? (
                        <FiLoader className="w-4 h-4 animate-spin text-muted-foreground" />
                      ) : (
                        <>
                          <Badge variant={scheduleData?.is_active ?? (sampleMode ? true : false) ? 'default' : 'secondary'}>
                            {scheduleData?.is_active ?? (sampleMode ? true : false) ? 'Active' : 'Paused'}
                          </Badge>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={toggleSchedule}
                            disabled={scheduleToggling || !scheduleData}
                          >
                            {scheduleToggling ? (
                              <FiLoader className="w-3.5 h-3.5 animate-spin" />
                            ) : scheduleData?.is_active ? (
                              <>
                                <FiPause className="w-3.5 h-3.5 mr-1" /> Pause
                              </>
                            ) : (
                              <>
                                <FiPlay className="w-3.5 h-3.5 mr-1" /> Resume
                              </>
                            )}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* ================================================================
              SCREEN 2: ANALYSIS HISTORY
          ================================================================ */}
          {activeScreen === 'history' && (
            <div className="space-y-4">
              {displayHistory.length === 0 ? (
                <Card className="bg-card shadow-sm border-border/30">
                  <CardContent className="py-12 text-center">
                    <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mx-auto mb-4">
                      <FiClock className="w-8 h-8 text-muted-foreground" />
                    </div>
                    <h3 className="font-serif text-lg font-semibold mb-2">No Analysis Reports Yet</h3>
                    <p className="text-sm text-muted-foreground max-w-md mx-auto">
                      Configure your watchlist in Settings and run your first analysis. Reports will appear here chronologically.
                    </p>
                    <Button
                      variant="outline"
                      className="mt-4"
                      onClick={() => setActiveScreen('settings')}
                    >
                      <FiSettings className="w-4 h-4 mr-2" />
                      Go to Settings
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-muted-foreground">{displayHistory.length} report{displayHistory.length !== 1 ? 's' : ''} on record</p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={loadScheduleData}
                      disabled={scheduleLoading}
                    >
                      <FiRefreshCw className={`w-3.5 h-3.5 mr-1 ${scheduleLoading ? 'animate-spin' : ''}`} />
                      Refresh
                    </Button>
                  </div>

                  <ScrollArea className="h-[calc(100vh-220px)]">
                    <div className="space-y-3 pr-2">
                      {displayHistory.map((report, idx) => (
                        <ReportCard
                          key={`${report?.report_date ?? 'unknown'}-${idx}`}
                          report={report}
                          expanded={expandedIdx === idx}
                          onToggle={() => setExpandedIdx(expandedIdx === idx ? null : idx)}
                        />
                      ))}
                    </div>
                  </ScrollArea>
                </>
              )}
            </div>
          )}

          {/* ================================================================
              SCREEN 3: SETTINGS
          ================================================================ */}
          {activeScreen === 'settings' && (
            <div className="space-y-6 max-w-2xl">
              {/* Watchlist */}
              <Card className="bg-card shadow-sm border-border/30">
                <CardHeader>
                  <CardTitle className="font-serif text-base tracking-wide flex items-center gap-2">
                    <FiTrendingUp className="w-4 h-4 text-primary" />
                    Stock Watchlist
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Add ticker symbols to track. Press Enter or click the button to add.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex gap-2">
                    <Input
                      placeholder="e.g. AAPL"
                      value={tickerInput}
                      onChange={(e) => setTickerInput(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          addTicker()
                        }
                      }}
                      maxLength={5}
                      className="flex-1 uppercase"
                    />
                    <Button
                      variant="outline"
                      onClick={addTicker}
                      disabled={!tickerInput.trim()}
                    >
                      <FiPlus className="w-4 h-4 mr-1" /> Add
                    </Button>
                  </div>

                  {watchlist.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {watchlist.map((ticker) => (
                        <Badge key={ticker} variant="secondary" className="pl-3 pr-1 py-1.5 text-sm flex items-center gap-1.5">
                          {ticker}
                          <button
                            onClick={() => removeTicker(ticker)}
                            className="w-5 h-5 rounded-full hover:bg-muted flex items-center justify-center transition-colors"
                          >
                            <FiX className="w-3 h-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">No stocks added yet. Add ticker symbols above.</p>
                  )}
                </CardContent>
              </Card>

              {/* Email */}
              <Card className="bg-card shadow-sm border-border/30">
                <CardHeader>
                  <CardTitle className="font-serif text-base tracking-wide flex items-center gap-2">
                    <FiMail className="w-4 h-4 text-primary" />
                    Email Configuration
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Reports will be sent to this email address via Gmail.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <Label htmlFor="email-input" className="text-xs">Recipient Email</Label>
                    <div className="flex gap-2 mt-1">
                      <Input
                        id="email-input"
                        type="email"
                        placeholder="you@example.com"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                      />
                      <Button variant="outline" onClick={saveEmail}>
                        Save
                      </Button>
                    </div>
                  </div>

                  {settingsSaved && (
                    <p className="text-xs text-green-700 font-medium">Settings saved successfully.</p>
                  )}

                  {email && (
                    <p className="text-xs text-muted-foreground">
                      Current recipient: <span className="font-medium text-foreground">{email}</span>
                    </p>
                  )}
                </CardContent>
              </Card>

              {/* Schedule Management */}
              <Card className="bg-card shadow-sm border-border/30">
                <CardHeader>
                  <CardTitle className="font-serif text-base tracking-wide flex items-center gap-2">
                    <FiCalendar className="w-4 h-4 text-primary" />
                    Schedule Management
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Automated daily stock analysis schedule.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {scheduleLoading ? (
                    <div className="space-y-3">
                      <Skeleton className="h-10 w-full rounded-lg" />
                      <Skeleton className="h-10 w-full rounded-lg" />
                    </div>
                  ) : scheduleData ? (
                    <>
                      <div className="bg-secondary/50 rounded-lg p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="space-y-1">
                            <p className="text-sm font-semibold">Daily Analysis Schedule</p>
                            <p className="text-xs text-muted-foreground">
                              {scheduleData.cron_expression ? cronToHuman(scheduleData.cron_expression) : 'N/A'}
                              {scheduleData.timezone ? ` | ${scheduleData.timezone}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <Badge variant={scheduleData.is_active ? 'default' : 'secondary'}>
                              {scheduleData.is_active ? 'Active' : 'Paused'}
                            </Badge>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={toggleSchedule}
                              disabled={scheduleToggling}
                            >
                              {scheduleToggling ? (
                                <FiLoader className="w-3.5 h-3.5 animate-spin" />
                              ) : scheduleData.is_active ? (
                                <>
                                  <FiPause className="w-3.5 h-3.5 mr-1" /> Pause Schedule
                                </>
                              ) : (
                                <>
                                  <FiPlay className="w-3.5 h-3.5 mr-1" /> Resume Schedule
                                </>
                              )}
                            </Button>
                          </div>
                        </div>

                        <Separator className="bg-border/30" />

                        <div className="grid grid-cols-2 gap-4 text-xs">
                          <div>
                            <p className="text-muted-foreground">Next Run</p>
                            <p className="font-medium">{scheduleData.next_run_time ? formatTimestamp(scheduleData.next_run_time) : 'N/A'}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Last Run</p>
                            <p className="font-medium">{scheduleData.last_run_at ? formatTimestamp(scheduleData.last_run_at) : 'Never'}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Cron Expression</p>
                            <p className="font-mono font-medium">{scheduleData.cron_expression ?? '--'}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Last Run Status</p>
                            <p className="font-medium">
                              {scheduleData.last_run_success === null
                                ? 'No runs yet'
                                : scheduleData.last_run_success
                                ? 'Success'
                                : 'Failed'}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Execution logs */}
                      {Array.isArray(executionLogs) && executionLogs.length > 0 && (
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Recent Executions</p>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={loadScheduleData}
                              disabled={scheduleLoading}
                            >
                              <FiRefreshCw className={`w-3 h-3 mr-1 ${scheduleLoading ? 'animate-spin' : ''}`} />
                              Refresh
                            </Button>
                          </div>
                          <div className="overflow-x-auto rounded-lg border border-border/30">
                            <Table>
                              <TableHeader>
                                <TableRow className="bg-secondary/40">
                                  <TableHead className="text-xs font-semibold">Executed At</TableHead>
                                  <TableHead className="text-xs font-semibold">Status</TableHead>
                                  <TableHead className="text-xs font-semibold">Attempt</TableHead>
                                  <TableHead className="text-xs font-semibold">Error</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {executionLogs.map((log) => (
                                  <TableRow key={log?.id ?? Math.random()}>
                                    <TableCell className="text-xs">{formatTimestamp(log?.executed_at)}</TableCell>
                                    <TableCell>
                                      <Badge variant={log?.success ? 'default' : 'destructive'} className="text-xs">
                                        {log?.success ? 'Success' : 'Failed'}
                                      </Badge>
                                    </TableCell>
                                    <TableCell className="text-xs">{log?.attempt ?? '--'}/{log?.max_attempts ?? '--'}</TableCell>
                                    <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate">
                                      {log?.error_message ?? 'None'}
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-center py-6">
                      <p className="text-sm text-muted-foreground">Could not load schedule data.</p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-2"
                        onClick={loadScheduleData}
                      >
                        <FiRefreshCw className="w-3.5 h-3.5 mr-1" /> Retry
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Agent Info */}
              <Card className="bg-card shadow-sm border-border/30">
                <CardHeader>
                  <CardTitle className="font-serif text-base tracking-wide flex items-center gap-2">
                    <FiActivity className="w-4 h-4 text-primary" />
                    Agent Information
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="bg-secondary/50 rounded-lg p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Agent Name</span>
                      <span className="font-medium">Stock Analysis Agent</span>
                    </div>
                    <Separator className="bg-border/20" />
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Agent ID</span>
                      <span className="font-mono text-xs">{AGENT_ID}</span>
                    </div>
                    <Separator className="bg-border/20" />
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Role</span>
                      <span className="font-medium">Expert stock market analyst & portfolio reporter</span>
                    </div>
                    <Separator className="bg-border/20" />
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Model</span>
                      <span className="font-medium">Perplexity Sonar Pro</span>
                    </div>
                    <Separator className="bg-border/20" />
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Tools</span>
                      <Badge variant="outline" className="text-xs">Gmail (GMAIL_SEND_EMAIL)</Badge>
                    </div>
                    <Separator className="bg-border/20" />
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Status</span>
                      <div className="flex items-center gap-1.5">
                        <div className="w-2 h-2 rounded-full bg-green-500" />
                        <span className="font-medium text-green-700">Online</span>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
