import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { ArrowLeft, CheckCircle2, Crown, Inbox, Info, Loader2, Lock, X, XCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '../lib/utils'
import { track } from '../lib/monitoring'

// ───────── Logo ─────────
export function Logo({ light = false, className }: { light?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 font-extrabold tracking-tight', className)}>
      <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="9" fill={light ? '#ffffff' : '#0c1d45'} />
        <path d="M8 22l5-10 4 7 2.5-3.5L24 22" stroke="#f59e0b" strokeWidth="2.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="23.5" cy="9.5" r="2.2" fill="#f59e0b" />
      </svg>
      <span className={cn('text-lg', light ? 'text-white' : 'text-navy-900')}>
        GoGo<span className="text-amber-500">Glory</span>
      </span>
    </span>
  )
}

// ───────── Badge ─────────
export function AccessBadge({ premium, className }: { premium: boolean; className?: string }) {
  return premium ? (
    <span className={cn('chip bg-amber-100 text-amber-800', className)}>
      <Crown className="h-3 w-3" /> Premium
    </span>
  ) : (
    <span className={cn('chip bg-emerald-50 text-emerald-700', className)}>Free</span>
  )
}

export function Badge({ children, tone = 'slate', className }: { children: ReactNode; tone?: 'slate' | 'navy' | 'green' | 'red' | 'amber' | 'blue'; className?: string }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-700',
    navy: 'bg-navy-50 text-navy-800',
    green: 'bg-emerald-50 text-emerald-700',
    red: 'bg-rose-50 text-rose-700',
    amber: 'bg-amber-50 text-amber-800',
    blue: 'bg-sky-50 text-sky-700',
  }
  return <span className={cn('chip', tones[tone], className)}>{children}</span>
}

export const catTone = { TWK: 'blue', TIU: 'navy', TKP: 'green' } as const

// ───────── Progress ─────────
export function ProgressBar({ value, max = 100, className, barClass, marker }: { value: number; max?: number; className?: string; barClass?: string; marker?: number }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100))
  return (
    <div className={cn('relative h-2.5 w-full overflow-hidden rounded-full bg-slate-100', className)}>
      <div className={cn('h-full rounded-full bg-navy-700 transition-all', barClass)} style={{ width: `${pct}%` }} />
      {marker != null && (
        <div className="absolute top-0 h-full w-0.5 bg-rose-500" style={{ left: `${Math.min(100, (marker / Math.max(1, max)) * 100)}%` }} title="Ambang batas" />
      )}
    </div>
  )
}

// ───────── Spinner / Skeleton / Empty ─────────
export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('h-5 w-5 animate-spin text-navy-500', className)} />
}

export function PageLoader() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-56" />
      <div className="grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      <Skeleton className="h-64" />
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-2xl bg-slate-200/70', className)} />
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-3 rounded-2xl bg-slate-100 p-3 text-slate-400">
        <Inbox className="h-6 w-6" />
      </div>
      <p className="font-semibold text-slate-800">{title}</p>
      {body && <p className="mt-1 max-w-sm text-sm text-slate-500">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

/**
 * Kotak error. Untuk data yang memang tidak ada (`notFound`), "Coba lagi" tidak berguna:
 * tampilkan tautan kembali (`back`) sebagai gantinya.
 */
export function ErrorBox({ message, onRetry, notFound, back }: { message: string; onRetry?: () => void; notFound?: boolean; back?: { to: string; label: string } }) {
  if (notFound) {
    return (
      <EmptyState
        title={message}
        action={
          <Link to={back?.to ?? '/dashboard'} className="btn-navy">
            {back?.label ?? 'Kembali ke beranda'}
          </Link>
        }
      />
    )
  }
  return (
    <div className="card flex items-center justify-between gap-4 border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
      <span>{message}</span>
      {onRetry && (
        <button className="btn-outline" onClick={onRetry}>
          Coba lagi
        </button>
      )}
    </div>
  )
}

// ───────── Page header ─────────
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-navy-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

// ───────── Modal ─────────
export function Modal({ open, onClose, title, children, footer, size = 'md' }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  const w = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }[size]
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div className={cn('flex max-h-[92vh] w-full flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl', w)} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h3 className="font-bold text-navy-900">{title}</h3>
          <button className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100" onClick={onClose} aria-label="Tutup">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

// ───────── Toast ─────────
type ToastT = { id: number; tone: 'success' | 'error' | 'info'; text: string }
const ToastCtx = createContext<(text: string, tone?: ToastT['tone']) => void>(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastT[]>([])
  const push = useCallback((text: string, tone: ToastT['tone'] = 'success') => {
    const id = Date.now() + Math.random()
    setItems((x) => [...x, { id, tone, text }])
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 3800)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3">
        {items.map((t) => (
          <div key={t.id} className={cn('pointer-events-auto flex max-w-md items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium shadow-lg', t.tone === 'success' && 'bg-emerald-600 text-white', t.tone === 'error' && 'bg-rose-600 text-white', t.tone === 'info' && 'bg-navy-900 text-white')}>
            {t.tone === 'success' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : t.tone === 'error' ? <XCircle className="h-4 w-4 shrink-0" /> : <Info className="h-4 w-4 shrink-0" />}
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

// ───────── Upsell ─────────
export function PremiumLock({ title = 'Konten Premium', body = 'Buka seluruh bank soal, tryout, materi, dan pembahasan lengkap. Pilih paket 1 bulan, 3 bulan, atau 1 tahun.' }: { title?: string; body?: string }) {
  useEffect(() => {
    track('paywall_view', { source: 'lock' })
  }, [])
  return (
    <div className="card flex flex-col items-center gap-3 border-amber-200 bg-gradient-to-b from-amber-50 to-white px-6 py-8 text-center">
      <div className="rounded-2xl bg-amber-100 p-3 text-amber-700">
        <Lock className="h-6 w-6" />
      </div>
      <div>
        <p className="font-bold text-navy-900">{title}</p>
        <p className="mt-1 max-w-sm text-sm text-slate-600">{body}</p>
      </div>
      <Link to="/premium" className="btn-primary">
        <Crown className="h-4 w-4" /> Lihat paket Premium
      </Link>
    </div>
  )
}

// ───────── Markdown sederhana ─────────
function inline(s: string) {
  const parts = s.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((p, i) => (p.startsWith('**') ? <strong key={i} className="font-semibold text-navy-900">{p.slice(2, -2)}</strong> : p))
}

export function Markdown({ source }: { source: string }) {
  const blocks = source.trim().split(/\n\s*\n/)
  return (
    <div className="prose-materi">
      {blocks.map((b, i) => {
        const lines = b.split('\n')
        if (b.startsWith('## ')) return <h2 key={i}>{inline(b.slice(3))}</h2>
        if (b.startsWith('### ')) return <h3 key={i}>{inline(b.slice(4))}</h3>
        if (b.startsWith('> ')) return <blockquote key={i}>{inline(lines.map((l) => l.replace(/^>\s?/, '')).join(' '))}</blockquote>
        if (lines.every((l) => /^(- |\d+\. )/.test(l)))
          return (
            <ul key={i} className={/^\d/.test(lines[0]) ? 'list-decimal' : ''}>
              {lines.map((l, j) => (
                <li key={j}>{inline(l.replace(/^(- |\d+\. )/, ''))}</li>
              ))}
            </ul>
          )
        if (lines[0].startsWith('|')) {
          const rows = lines.filter((l) => !/^\|[\s-|]+\|$/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()))
          return (
            <div key={i} className="overflow-x-auto rounded-xl border border-slate-200">
              <table>
                <thead>
                  <tr>{rows[0].map((c, j) => <th key={j}>{inline(c)}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.slice(1).map((r, j) => (
                    <tr key={j}>{r.map((c, k) => <td key={k}>{inline(c)}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
        return <p key={i}>{inline(lines.join(' '))}</p>
      })}
    </div>
  )
}

export function StatCard({ label, value, hint, icon, className }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <div className={cn('card p-4', className)}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        {icon && <span className="text-slate-400">{icon}</span>}
      </div>
      <p className="mt-2 text-2xl font-extrabold text-navy-900">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </div>
  )
}

export function ComingSoon({ title, body }: { title: string; body: string }) {
  return (
    <div className="card relative overflow-hidden p-5">
      <span className="chip absolute right-4 top-4 bg-navy-900 text-white">Segera hadir</span>
      <p className="font-bold text-navy-900">{title}</p>
      <p className="mt-1 max-w-md text-sm text-slate-500">{body}</p>
    </div>
  )
}

// ───────── Konfirmasi ─────────
type ConfirmOpts = { title: string; body?: ReactNode; confirmLabel?: string; danger?: boolean }
const ConfirmCtx = createContext<(o: ConfirmOpts) => Promise<boolean>>(async () => false)
/** `if (!(await confirm({ title: 'Hapus soal ini?', danger: true }))) return` — pengganti window.confirm. */
export const useConfirm = () => useContext(ConfirmCtx)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null)
  const ask = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setState({ ...o, resolve })), [])
  const close = (v: boolean) => {
    state?.resolve(v)
    setState(null)
  }
  return (
    <ConfirmCtx.Provider value={ask}>
      {children}
      <Modal
        open={!!state}
        onClose={() => close(false)}
        size="sm"
        title={state?.title ?? ''}
        footer={
          <>
            <button className="btn-outline" onClick={() => close(false)}>
              Batal
            </button>
            <button className={state?.danger ? 'btn bg-rose-600 text-white hover:bg-rose-700' : 'btn-navy'} onClick={() => close(true)} autoFocus>
              {state?.confirmLabel ?? 'Ya, lanjutkan'}
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600">{state?.body ?? 'Tindakan ini tidak dapat dibatalkan.'}</p>
      </Modal>
    </ConfirmCtx.Provider>
  )
}

/** Tautan kembali kecil di atas judul halaman. */
export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-navy-800">
      <ArrowLeft className="h-4 w-4" /> {label}
    </Link>
  )
}
