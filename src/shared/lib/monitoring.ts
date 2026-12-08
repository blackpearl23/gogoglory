/**
 * Monitoring frontend (PRD Tahap 2 · F6), tanpa dependensi tambahan:
 *  - Error: error tak tertangani, promise gagal, dan error boundary React → Sentry (bila VITE_SENTRY_DSN di-set)
 *    lewat envelope API. Hanya ID pengguna yang ikut; email/nama/jawaban tidak pernah dikirim.
 *  - Analitik first-party: event funnel dikirim batch (maks 20) ke POST /analytics/events.
 *  - Web Vitals (LCP, INP, CLS) diukur dengan PerformanceObserver dan dikirim sebagai event `web_vital`.
 */
import type { AnalyticsEventBody, AnalyticsEventName } from '../../contracts/types'
import { API_BASE, ApiError, getDeviceId, request, tokenStore } from '../api/client'

const DSN = import.meta.env.VITE_SENTRY_DSN as string | undefined
const RELEASE = (import.meta.env.VITE_RELEASE as string | undefined) ?? 'dev'
const ENVIRONMENT = import.meta.env.PROD ? ((import.meta.env.VITE_ENVIRONMENT as string | undefined) ?? 'production') : 'development'
const ANON_KEY = 'ggg-anon-id'

let userId: string | null = null
export const setMonitoringUser = (id: string | null) => (userId = id)

export function anonId() {
  let id = localStorage.getItem(ANON_KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(ANON_KEY, id)
  }
  return id
}

/** Path tanpa ID unik agar metrik bisa dikelompokkan per halaman. */
export const pageKey = (path = location.pathname) =>
  path.replace(/\/(att-|pk-|GGG-)[^/]+/g, '/:id').replace(/\/[0-9A-HJKMNP-TV-Z]{26}(?=\/|$)/g, '/:id').replace(/\/hasil\/[^/]+/, '/hasil/:id') || '/'

// ───────── Analitik ─────────

const queue: AnalyticsEventBody[] = []
let timer: ReturnType<typeof setTimeout> | null = null

export function track(name: AnalyticsEventName, props?: AnalyticsEventBody['props']) {
  queue.push({ name, props, path: pageKey(), anonId: anonId(), at: new Date().toISOString() })
  if (queue.length >= 20) void flushEvents()
  else if (!timer) timer = setTimeout(() => void flushEvents(), 10_000)
}

async function flushEvents(keepalive = false) {
  if (timer) clearTimeout(timer)
  timer = null
  if (!queue.length) return
  const events = queue.splice(0, 20)
  try {
    if (API_BASE && keepalive) {
      // keepalive (bukan sendBeacon) agar header Authorization tetap terkirim saat halaman ditutup.
      const token = tokenStore.get()
      await fetch(`${API_BASE}/analytics/events`, {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Device-Id': getDeviceId(), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ events }),
      })
    } else await request('POST', '/analytics/events', { events })
  } catch {
    /* analitik tidak boleh mengganggu pengguna */
  }
  if (queue.length) void flushEvents(keepalive)
}

// ───────── Error ─────────

const SCRUB = /(password|token|authorization|email|answer|jawaban|proof)/i

export function reportError(error: unknown, context: Record<string, unknown> = {}) {
  // 4xx yang wajar (salah password, 409 paket berjalan, validasi) bukan error aplikasi.
  if (error instanceof ApiError && (error.status === 0 || (error.status >= 400 && error.status < 500))) return
  if (import.meta.env.DEV) console.error('[monitoring]', error, context)
  if (!DSN) return
  try {
    const m = /^https:\/\/([^@]+)@([^/]+)\/(.+)$/.exec(DSN)
    if (!m) return
    const [, key, host, project] = m
    const err = error instanceof Error ? error : new Error(String(error))
    const eventId = crypto.randomUUID().replace(/-/g, '')
    const extra = Object.fromEntries(Object.entries(context).filter(([k]) => !SCRUB.test(k)))
    const event = {
      event_id: eventId,
      timestamp: Date.now() / 1000,
      platform: 'javascript',
      level: 'error',
      release: RELEASE,
      environment: ENVIRONMENT,
      user: userId ? { id: userId } : undefined,
      request: { url: location.origin + pageKey() },
      exception: { values: [{ type: err.name, value: err.message.slice(0, 500), stacktrace: err.stack ? { frames: parseStack(err.stack) } : undefined }] },
      extra,
    }
    const body = [JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString() }), JSON.stringify({ type: 'event' }), JSON.stringify(event)].join('\n')
    void fetch(`https://${host}/api/${project}/envelope/?sentry_key=${key}&sentry_version=7`, { method: 'POST', body, keepalive: true }).catch(() => {})
  } catch {
    /* jangan sampai pelapor error ikut error */
  }
}

function parseStack(stack: string) {
  return stack
    .split('\n')
    .slice(1, 30)
    .map((l) => /at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/.exec(l.trim()))
    .filter((x): x is RegExpExecArray => !!x)
    .map((x) => ({ function: x[1] ?? '?', filename: x[2], lineno: +x[3], colno: +x[4] }))
    .reverse()
}

// ───────── Web Vitals ─────────

function observeVitals() {
  if (typeof PerformanceObserver === 'undefined') return
  const page = pageKey()
  let lcp = 0
  let cls = 0
  let inp = 0
  const observe = (type: string, cb: (entries: PerformanceEntry[]) => void, opts: Record<string, unknown> = {}) => {
    try {
      new PerformanceObserver((l) => cb(l.getEntries())).observe({ type, buffered: true, ...opts } as PerformanceObserverInit)
    } catch {
      /* browser tidak mendukung metrik ini */
    }
  }
  observe('largest-contentful-paint', (es) => (lcp = es.at(-1)?.startTime ?? lcp))
  observe('layout-shift', (es) => es.forEach((e) => !(e as unknown as { hadRecentInput: boolean }).hadRecentInput && (cls += (e as unknown as { value: number }).value)))
  // INP disederhanakan: interaksi terlama (durasi event dengan interactionId).
  observe('event', (es) => es.forEach((e) => (e as unknown as { interactionId?: number }).interactionId && (inp = Math.max(inp, e.duration))), { durationThreshold: 40 })
  let sent = false
  const send = () => {
    if (sent) return
    sent = true
    if (lcp) track('web_vital', { metric: 'LCP', value: Math.round(lcp), page })
    track('web_vital', { metric: 'CLS', value: Math.round(cls * 1000) / 1000, page })
    if (inp) track('web_vital', { metric: 'INP', value: Math.round(inp), page })
  }
  addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && send(), { once: false })
}

let started = false
export function initMonitoring() {
  if (started) return
  started = true
  addEventListener('error', (e) => reportError(e.error ?? e.message, { source: 'window.onerror' }))
  addEventListener('unhandledrejection', (e) => reportError(e.reason, { source: 'unhandledrejection' }))
  addEventListener('pagehide', () => void flushEvents(true))
  addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && void flushEvents(true))
  observeVitals()
}
