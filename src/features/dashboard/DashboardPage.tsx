import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, Crown, Flame, Lightbulb, Megaphone, PlayCircle, RotateCcw, Sparkles, Target, Timer, TrendingUp, Trophy, Zap } from 'lucide-react'
import type { Category, DashboardDTO } from '../../contracts/types'
import { CATEGORIES } from '../../contracts/types'
import { useApi } from '../../shared/api/hooks'
import { Badge, catTone, ErrorBox, PageLoader, ProgressBar, StatCard } from '../../shared/ui'
import { cn, daysBetween, fmtDate } from '../../shared/lib/utils'
import { useAuth } from '../auth/AuthProvider'
import { examPath } from '../practice/start'

export default function DashboardPage() {
  const { me } = useAuth()
  const { data: d, loading, error, reload } = useApi<DashboardDTO>('/dashboard/summary')
  if (loading || !me) return <PageLoader />
  if (error || !d) return <ErrorBox message={error?.message ?? 'Gagal memuat.'} onRetry={reload} />

  const hour = new Date().getHours()
  const greet = hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 19 ? 'Selamat sore' : 'Selamat malam'
  const maxWeek = Math.max(d.dailyTarget, ...d.weekly.map((w) => w.count))
  const daysLeft = me.premium.until ? daysBetween(new Date(), new Date(me.premium.until)) : 0

  return (
    <div className="space-y-5">
      {/* Sapaan + status */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-slate-500">{greet},</p>
          <h1 className="text-2xl font-extrabold tracking-tight text-navy-900">{me.name} 👋</h1>
        </div>
        {me.premium.active ? (
          <div className="flex items-center gap-2 rounded-2xl bg-amber-50 px-4 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
            <Crown className="h-4 w-4" /> <b>Premium</b> · berlaku s.d. {fmtDate(me.premium.until)} ({daysLeft} hari)
          </div>
        ) : (
          <Link to="/premium" className="flex items-center gap-2 rounded-2xl bg-slate-100 px-4 py-2.5 text-sm text-slate-700 ring-1 ring-slate-200 hover:bg-slate-200">
            Akun <b>Free</b> · <span className="font-semibold text-amber-700">Lihat paket Premium →</span>
          </Link>
        )}
      </div>

      {/* Attempt aktif */}
      {d.activeAttempt && (
        <Link to={examPath(d.activeAttempt.attemptId, d.activeAttempt.kind)} className="card flex items-center gap-4 border-amber-300 bg-amber-50 p-4 transition hover:bg-amber-100">
          <div className="rounded-2xl bg-amber-400 p-2.5 text-navy-950">
            <PlayCircle className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">{d.activeAttempt.status === 'paused' ? 'Sedang dijeda' : 'Belum selesai'}</p>
            <p className="truncate font-bold text-navy-900">{d.activeAttempt.title}</p>
          </div>
          <span className="btn-primary shrink-0">Lanjutkan</span>
        </Link>
      )}

      {/* Mulai cepat (≤ 3 langkah dari dashboard) */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Link to="/latihan?cepat=1" className="group flex items-center gap-3 rounded-2xl bg-navy-900 p-4 text-white transition hover:bg-navy-800">
          <Zap className="h-6 w-6 text-amber-400" />
          <div className="flex-1">
            <p className="font-bold">Latihan cepat</p>
            <p className="text-xs text-navy-200">10 soal · 10 menit</p>
          </div>
          <ArrowRight className="h-4 w-4 opacity-60 transition group-hover:translate-x-0.5" />
        </Link>
        <Link to="/tryout" className="group flex items-center gap-3 rounded-2xl bg-amber-500 p-4 text-navy-950 transition hover:bg-amber-400">
          <Timer className="h-6 w-6" />
          <div className="flex-1">
            <p className="font-bold">Simulasi CAT</p>
            <p className="text-xs text-navy-900/70">TWK · TIU · TKP</p>
          </div>
          <ArrowRight className="h-4 w-4 opacity-60 transition group-hover:translate-x-0.5" />
        </Link>
        <Link to={d.weakest ? `/latihan?kategori=${d.weakest.category}` : '/latihan'} className="group flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 transition hover:ring-navy-300">
          <Target className="h-6 w-6 text-rose-500" />
          <div className="flex-1">
            <p className="font-bold text-navy-900">Latih titik lemah</p>
            <p className="text-xs text-slate-500">{d.weakest ? `${d.weakest.category} · ${d.weakest.correctPct}% benar` : 'Pilih kategori'}</p>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5" />
        </Link>
      </div>

      {/* Pengumuman */}
      {d.announcements.map((a) => (
        <div key={a.id} className={cn('flex items-start gap-3 rounded-2xl p-4 text-sm', a.kind === 'promo' ? (me.premium.active ? 'hidden' : 'bg-gradient-to-r from-amber-100 to-amber-50 text-amber-900') : 'bg-sky-50 text-sky-900')}>
          {a.kind === 'promo' ? <Sparkles className="mt-0.5 h-4 w-4 shrink-0" /> : <Megaphone className="mt-0.5 h-4 w-4 shrink-0" />}
          <div className="flex-1">
            <p className="font-bold">{a.title}</p>
            <p className="mt-0.5 opacity-90">{a.body}</p>
          </div>
          {a.kind === 'promo' && (
            <Link to="/premium" className="btn-primary h-9 shrink-0 px-3 text-xs">
              Upgrade
            </Link>
          )}
        </div>
      ))}

      {/* Statistik */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Latihan selesai" value={d.practiceCount} hint="paket & tryout" />
        <StatCard label="Rata-rata nilai" value={`${d.avgScorePct}%`} hint="dari skor maksimum" />
        <StatCard label="Jawaban benar" value={`${d.correctPct}%`} hint="TKP dihitung jika optimal" />
        <StatCard label="Materi terlemah" value={d.weakest?.category ?? '—'} hint={d.weakest ? `${d.weakest.correctPct}% benar` : 'belum ada data'} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Target + progress mingguan */}
        <div className="card p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold text-navy-900">Progress mingguan</p>
            <span className="chip bg-orange-50 text-orange-700">
              <Flame className="h-3.5 w-3.5" /> {d.streakDays} hari beruntun
            </span>
          </div>
          <div className="mt-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">Target hari ini</span>
              <span className="font-bold text-navy-900">
                {d.todayCount}/{d.dailyTarget} soal
              </span>
            </div>
            <ProgressBar value={d.todayCount} max={d.dailyTarget} className="mt-2 h-3" barClass="bg-amber-500" />
          </div>
          <div className="mt-6 flex h-36 items-end gap-2">
            {d.weekly.map((w, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[11px] font-semibold text-slate-500">{w.count || ''}</span>
                <div className="relative flex h-24 w-full items-end">
                  <div className="absolute inset-x-0 border-t border-dashed border-amber-400" style={{ bottom: `${(d.dailyTarget / maxWeek) * 100}%` }} />
                  <div className={cn('w-full rounded-t-md', i === 6 ? 'bg-amber-500' : w.count >= d.dailyTarget ? 'bg-navy-700' : 'bg-navy-200')} style={{ height: `${(w.count / maxWeek) * 100}%` }} />
                </div>
                <span className={cn('text-xs', i === 6 ? 'font-bold text-navy-900' : 'text-slate-500')}>{w.day}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4">
            {CATEGORIES.map((k) => (
              <div key={k}>
                <div className="flex items-center justify-between">
                  <Badge tone={catTone[k]}>{k}</Badge>
                  <span className="text-xs font-bold text-slate-700">{d.perCatAvgPct[k]}%</span>
                </div>
                <ProgressBar value={d.perCatAvgPct[k]} className="mt-2 h-1.5" />
              </div>
            ))}
          </div>
        </div>

        {/* Rekomendasi */}
        <div className="card p-5">
          <p className="flex items-center gap-2 font-bold text-navy-900">
            <Lightbulb className="h-4 w-4 text-amber-500" /> Rekomendasi untukmu
          </p>
          <div className="mt-3 space-y-3">
            {d.recommendations.map((r) => (
              <div key={r.id} className={cn('rounded-2xl p-3.5', r.tone === 'warn' ? 'bg-rose-50' : r.tone === 'good' ? 'bg-emerald-50' : 'bg-sky-50')}>
                <p className="flex items-center gap-1.5 text-sm font-bold text-navy-900">
                  {r.tone === 'warn' ? <AlertTriangle className="h-4 w-4 text-rose-500" /> : r.tone === 'good' ? <TrendingUp className="h-4 w-4 text-emerald-600" /> : <Lightbulb className="h-4 w-4 text-sky-600" />}
                  {r.title}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{r.body}</p>
                <Link to={r.action.to} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-navy-800 hover:underline">
                  {r.action.label} <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            ))}
            {!d.recommendations.length && <p className="text-sm text-slate-500">Kerjakan beberapa latihan agar rekomendasi muncul.</p>}
          </div>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="card p-5">
          <p className="font-bold text-navy-900">Tryout terakhir</p>
          {d.lastTryout ? (
            <Link to={`/hasil/${d.lastTryout.attemptId}`} className="mt-3 block rounded-2xl bg-slate-50 p-4 hover:bg-slate-100">
              <p className="text-sm text-slate-600">{d.lastTryout.title}</p>
              <p className="mt-1 text-3xl font-extrabold text-navy-900">
                {d.lastTryout.total}
                <span className="text-base font-semibold text-slate-400"> / {d.lastTryout.maxTotal}</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {fmtDate(d.lastTryout.finishedAt)} · <span className={d.lastTryout.passed ? 'text-emerald-600' : 'text-rose-600'}>{d.lastTryout.passed ? 'Memenuhi ambang batas' : 'Belum memenuhi ambang batas'}</span>
              </p>
            </Link>
          ) : (
            <p className="mt-2 text-sm text-slate-500">Belum ada tryout. Coba tryout mini gratis!</p>
          )}
        </div>
        <PacingCard d={d} />
      </div>

      {CATEGORIES.some((k) => d.reviewBank[k] > 0) && (
        <Link to="/ulang" className="card flex flex-wrap items-center gap-3 p-4 hover:bg-slate-50">
          <RotateCcw className="h-5 w-5 text-amber-600" />
          <span className="flex-1 text-sm font-semibold text-navy-900">Bank Kesalahan</span>
          {CATEGORIES.map((k) => (
            <Badge key={k} tone={catTone[k]}>
              {k} · {d.reviewBank[k]}
            </Badge>
          ))}
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </Link>
      )}

      <p className="flex items-center justify-center gap-1.5 pt-2 text-xs text-slate-400">
        <Trophy className="h-3.5 w-3.5" /> Semua angka adalah latihan; bukan jaminan kelulusan.
      </p>
    </div>
  )
}

const PACE_COLOR: Record<Category, string> = { TWK: '#dc2626', TIU: '#d97706', TKP: '#059669' }

/** Rata-rata detik per soal per komponen, 10 tryout terakhir, dengan garis tempo ideal (PRD F8). */
function PacingCard({ d }: { d: DashboardDTO }) {
  const pts = d.pacingTrend
  if (pts.length < 2)
    return (
      <div className="card p-5">
        <p className="font-bold text-navy-900">Tempo per soal</p>
        <p className="mt-2 text-sm text-slate-500">Selesaikan minimal 2 tryout untuk melihat tren kecepatanmu. Tempo ideal ±{d.idealSec} detik per soal.</p>
      </div>
    )
  const max = Math.max(d.idealSec * 2, ...pts.flatMap((p) => Object.values(p.perCat).map((v) => v ?? 0)))
  const W = 300
  const H = 120
  const x = (i: number) => 10 + (i / (pts.length - 1)) * (W - 20)
  const y = (v: number) => H - 10 - (v / max) * (H - 20)
  return (
    <div className="card p-5">
      <p className="font-bold text-navy-900">Tempo per soal</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full" role="img" aria-label="Grafik rata-rata detik per soal per komponen">
        <line x1="10" x2={W - 10} y1={y(d.idealSec)} y2={y(d.idealSec)} strokeDasharray="4 3" className="stroke-slate-300" />
        <text x={W - 10} y={y(d.idealSec) - 3} textAnchor="end" className="fill-slate-400 text-[9px]">
          ideal {d.idealSec} dtk
        </text>
        {CATEGORIES.map((k) => {
          const line = pts.map((p, i) => (p.perCat[k] != null ? `${x(i)},${y(p.perCat[k]!)}` : null)).filter(Boolean)
          return line.length > 1 ? <polyline key={k} points={line.join(' ')} fill="none" stroke={PACE_COLOR[k]} strokeWidth="2" strokeLinejoin="round" /> : null
        })}
      </svg>
      <p className="mt-1 flex gap-3 text-xs text-slate-500">
        {CATEGORIES.map((k) => (
          <span key={k} className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full" style={{ background: PACE_COLOR[k] }} /> {k} {pts.at(-1)!.perCat[k] != null && `${pts.at(-1)!.perCat[k]} dtk`}
          </span>
        ))}
      </p>
    </div>
  )
}
