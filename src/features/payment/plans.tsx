import { useEffect, useState } from 'react'
import { CheckCircle2, Crown } from 'lucide-react'
import type { PremiumPlan } from '../../contracts/types'
import { durationLabel, isPaidPlan } from '../../contracts/types'
import { api } from '../../shared/api/client'
import { cn, rupiah } from '../../shared/lib/utils'

const CACHE_KEY = 'ggg-plans'
const CACHE_MS = 10 * 60_000

/** Paket aktif dari server (diatur admin). Di-cache singkat agar halaman utama tidak menunggu. */
export function usePlans() {
  const [plans, setPlans] = useState<PremiumPlan[] | null>(() => {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as { at: number; data: PremiumPlan[] } | null
      return c && Date.now() - c.at < CACHE_MS ? c.data : null
    } catch {
      return null
    }
  })
  const [error, setError] = useState(false)
  useEffect(() => {
    let alive = true
    api
      .get<PremiumPlan[]>('/plans')
      .then((d) => {
        localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data: d }))
        if (alive) setPlans(d)
      })
      .catch(() => alive && setError(true))
    return () => {
      alive = false
    }
  }, [])
  const paid = (plans ?? []).filter(isPaidPlan)
  return {
    plans,
    error,
    paid,
    free: (plans ?? []).find((p) => !isPaidPlan(p)) ?? null,
    /** Paket yang ditonjolkan; bila tidak ada, paket berbayar pertama. */
    featured: paid.find((p) => p.highlight) ?? paid[0] ?? null,
    cheapest: [...paid].sort((a, b) => a.price - b.price)[0] ?? null,
  }
}

/** Hapus cache setelah admin mengubah paket, agar halaman lain langsung memakai data baru. */
export const clearPlansCache = () => localStorage.removeItem(CACHE_KEY)

/** Harga per bulan, untuk membandingkan paket ("≈ Rp4.200/bulan"). */
export const perMonth = (p: PremiumPlan) => (p.durationDays >= 60 ? Math.round(p.price / (p.durationDays / 30) / 100) * 100 : null)

export function PlanCard({ plan, selected, onSelect, footer, compact }: { plan: PremiumPlan; selected?: boolean; onSelect?: () => void; footer?: React.ReactNode; compact?: boolean }) {
  const paid = isPaidPlan(plan)
  const monthly = perMonth(plan)
  const Tag = onSelect ? 'button' : 'div'
  return (
    <Tag
      type={onSelect ? 'button' : undefined}
      onClick={onSelect}
      aria-pressed={onSelect ? selected : undefined}
      className={cn(
        'relative flex h-full flex-col rounded-3xl bg-white p-5 text-left ring-1 transition',
        plan.highlight ? 'ring-2 ring-amber-400 shadow-lg' : 'ring-slate-200',
        onSelect && 'hover:-translate-y-0.5 hover:shadow-md',
        selected && 'ring-2 ring-navy-700 bg-navy-50/40',
      )}
    >
      {plan.badge && <span className="chip absolute -top-3 left-5 bg-amber-400 font-bold text-navy-950">{plan.badge}</span>}
      <p className="flex items-center gap-1.5 text-sm font-bold text-navy-900">
        {paid && <Crown className="h-4 w-4 text-amber-500" />} {plan.name}
      </p>
      <p className="mt-2 text-3xl font-extrabold tracking-tight text-navy-900">{paid ? rupiah(plan.price) : 'Gratis'}</p>
      <p className="text-xs text-slate-500">
        {paid ? `akses ${durationLabel(plan.durationDays)} · sekali bayar` : 'selamanya'}
        {monthly && ` · ≈ ${rupiah(monthly)}/bulan`}
      </p>
      {plan.description && <p className="mt-3 text-sm text-slate-600">{plan.description}</p>}
      {!compact && (
        <ul className="mt-4 space-y-2">
          {plan.features.map((f) => (
            <li key={f} className="flex items-start gap-2 text-sm text-slate-700">
              <CheckCircle2 className={cn('mt-0.5 h-4 w-4 shrink-0', paid ? 'text-emerald-500' : 'text-slate-300')} /> {f}
            </li>
          ))}
        </ul>
      )}
      {footer && <div className="mt-auto pt-5">{footer}</div>}
    </Tag>
  )
}
