import { Link } from 'react-router-dom'
import { Gauge, Lightbulb, Repeat, Timer } from 'lucide-react'
import type { Category, TimingSummaryDTO } from '../../contracts/types'
import { CATEGORIES } from '../../contracts/types'
import { Badge, catTone } from '../../shared/ui'
import { cn } from '../../shared/lib/utils'

export const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`

/** Hijau ≤ ideal, kuning ≤ batas lambat, merah di atasnya. */
const paceTone = (sec: number, t: Pick<TimingSummaryDTO, 'idealSec' | 'slowFactor'>) =>
  sec <= t.idealSec ? 'text-emerald-600' : sec <= t.idealSec * t.slowFactor ? 'text-amber-600' : 'text-rose-600'

/** Analisis waktu per soal (PRD F8). Attempt lama tanpa data waktu: bagian ini disembunyikan. */
export function TimingSection({ t, attemptId }: { t: TimingSummaryDTO; attemptId: string }) {
  const cats = CATEGORIES.filter((k) => t.perCat[k])
  const q = t.quadrants
  const maxSec = Math.max(t.idealSec * 3, ...t.points.map((p) => p.sec))
  return (
    <div className="card p-5">
      <p className="flex items-center gap-2 font-bold text-navy-900">
        <Timer className="h-4 w-4" /> Analisis waktu
      </p>
      <p className="mt-1 text-xs text-slate-500">
        Tempo ideal {mmss(t.idealSec)}/soal (durasi resmi ÷ jumlah soal). Lambat &gt; {mmss(t.idealSec * t.slowFactor)}, cepat &lt; {mmss(t.idealSec * t.fastFactor)}.
      </p>

      <div className={cn('mt-4 grid gap-3', cats.length > 1 && 'sm:grid-cols-3')}>
        {cats.map((k) => {
          const pc = t.perCat[k]!
          return (
            <div key={k} className="rounded-2xl bg-slate-50 p-3">
              <Badge tone={catTone[k]}>{k}</Badge>
              <p className={cn('mt-2 text-2xl font-extrabold', paceTone(pc.avgSec, t))}>
                {mmss(pc.avgSec)}
                <span className="text-sm font-semibold text-slate-400">/soal</span>
              </p>
              <p className="text-xs text-slate-500">ideal {mmss(t.idealSec)} · {pc.count} soal</p>
            </div>
          )
        })}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div>
          <p className="text-sm font-semibold text-slate-700">Waktu × hasil</p>
          {/* HP: empat kartu; desktop: grafik sebar */}
          <div className="mt-2 grid grid-cols-2 gap-2 text-center sm:hidden">
            <Quad n={q.fastCorrect} label="Cepat & benar" cls="bg-emerald-50 text-emerald-700" />
            <Quad n={q.slowCorrect} label="Lambat & benar" cls="bg-sky-50 text-sky-700" />
            <Quad n={q.fastWrong} label="Cepat & salah (terburu-buru)" cls="bg-amber-50 text-amber-800" />
            <Quad n={q.slowWrong} label="Lambat & salah (prioritas belajar)" cls="bg-rose-50 text-rose-700" />
          </div>
          <div className="mt-2 hidden sm:block">
            <svg viewBox="0 0 320 150" className="w-full" role="img" aria-label="Grafik sebar waktu per soal dan hasilnya">
              {CATEGORIES.map((k, row) => (
                <g key={k}>
                  <text x="0" y={28 + row * 42} className="fill-slate-500 text-[10px]">
                    {k}
                  </text>
                  <line x1="34" x2="316" y1={24 + row * 42} y2={24 + row * 42} className="stroke-slate-100" />
                </g>
              ))}
              {[t.fastFactor, 1, t.slowFactor].map((f) => {
                const x = 34 + ((f * t.idealSec) / maxSec) * 282
                return <line key={f} x1={x} x2={x} y1="8" y2="138" strokeDasharray="3 3" className={f === 1 ? 'stroke-navy-300' : 'stroke-slate-200'} />
              })}
              {t.points.map((p) => (
                <circle key={p.no} cx={34 + (p.sec / maxSec) * 282} cy={24 + CATEGORIES.indexOf(p.category) * 42 + (p.correct ? -7 : 7)} r="4" className={p.correct ? 'fill-emerald-500' : 'fill-rose-500'} opacity="0.8">
                  <title>
                    No. {p.no}: {mmss(p.sec)} · {p.correct ? 'benar' : 'salah'}
                  </title>
                </circle>
              ))}
              <text x="316" y="148" textAnchor="end" className="fill-slate-400 text-[9px]">
                waktu →
              </text>
            </svg>
            <p className="text-xs text-slate-500">
              <span className="text-emerald-600">●</span> benar <span className="ml-2 text-rose-600">●</span> salah · garis = cepat / ideal / lambat ·{' '}
              Terburu-buru: <b>{q.fastWrong}</b> · Prioritas belajar: <b>{q.slowWrong}</b>
            </p>
          </div>
        </div>
        <div>
          <p className="text-sm font-semibold text-slate-700">Soal paling lama</p>
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {t.slowest.map((x) => (
              <li key={x.questionId}>
                <Link to={`/hasil/${attemptId}/pembahasan#soal-${x.no}`} className="flex items-center gap-2 py-2 hover:text-navy-700">
                  <span className="w-12 font-semibold">No. {x.no}</span>
                  <span className="flex-1 truncate text-slate-600">{x.subcategory}</span>
                  <span className={cn('font-mono font-bold', paceTone(x.sec, t))}>{mmss(x.sec)}</span>
                  <span className={cn('chip', x.status === 'benar' ? 'bg-emerald-50 text-emerald-700' : x.status === 'salah' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600')}>{x.status}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {(t.emptyByTimeout || t.changedOften.length > 0) && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {t.emptyByTimeout && (
            <div className="rounded-2xl bg-rose-50 p-3 text-sm text-rose-800">
              <Gauge className="mb-1 h-4 w-4" />
              Belum sempat dijawab karena waktu habis:{' '}
              {(Object.entries(t.emptyByTimeout) as [Category, number][]).map(([k, n]) => `${n} soal ${k}`).join(', ')}.
            </div>
          )}
          {t.changedOften.length > 0 && (
            <div className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
              <Repeat className="mb-1 h-4 w-4" />
              Sering ganti jawaban (≥ 3 kali):{' '}
              {t.changedOften.map((x) => `No. ${x.no} (${x.changes}×, akhirnya ${x.finalCorrect ? 'benar' : 'salah'})`).join(', ')}.
            </div>
          )}
        </div>
      )}

      {t.tips.length > 0 && (
        <ul className="mt-4 space-y-2">
          {t.tips.map((tip, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2 rounded-2xl bg-navy-50 p-3 text-sm text-navy-900">
              <Lightbulb className="h-4 w-4 shrink-0 text-amber-500" />
              <span className="flex-1">{tip.text}</span>
              {tip.action && (
                <Link to={tip.action.to} className="btn-outline h-8 px-3 text-xs">
                  {tip.action.label}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Quad({ n, label, cls }: { n: number; label: string; cls: string }) {
  return (
    <div className={cn('rounded-2xl p-3', cls)}>
      <p className="text-2xl font-extrabold">{n}</p>
      <p className="text-[11px] leading-tight">{label}</p>
    </div>
  )
}
