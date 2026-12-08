import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, BarChart3, BookOpen, CheckCircle2, Clock, Lock, MinusCircle, PauseCircle, RotateCcw, Target, TimerOff, Trophy, XCircle } from 'lucide-react'
import type { Category, ResultDTO, ReviewItemDTO } from '../../contracts/types'
import { CATEGORIES, isPracticeKind } from '../../contracts/types'
import { useApi } from '../../shared/api/hooks'
import { Badge, catTone, ComingSoon, ErrorBox, PageLoader, PremiumLock, ProgressBar } from '../../shared/ui'
import { cn, fmtDate, fmtDuration } from '../../shared/lib/utils'
import { useAuth } from '../auth/AuthProvider'
import { BookmarkButton, ReportButton } from '../reports/QuestionActions'
import { mmss, TimingSection } from './TimingSection'

const END_LABEL = {
  submit: { text: 'Dikumpulkan', icon: CheckCircle2 },
  timeout: { text: 'Waktu habis', icon: TimerOff },
  'pause-expired': { text: 'Berakhir otomatis (dijeda > 24 jam)', icon: PauseCircle },
}

export function ResultPage() {
  const { attemptId } = useParams()
  const { data: r, loading, error, reload } = useApi<ResultDTO>(`/attempts/${attemptId}/result`)
  if (loading) return <PageLoader />
  if (error || !r) return <ErrorBox message={error?.message ?? 'Hasil tidak ditemukan.'} onRetry={reload} notFound={!error || error.status === 404} back={{ to: '/riwayat', label: 'Kembali ke riwayat' }} />

  const res = r.result
  const cats = CATEGORIES.filter((k) => res.perCat[k])
  const End = END_LABEL[r.endReason]
  const isTryout = !isPracticeKind(r.kind)
  const pct = Math.round((res.total / res.maxTotal) * 100)

  return (
    <div className="space-y-5">
      <Link to={isTryout ? '/tryout' : '/latihan'} className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-navy-800">
        <ArrowLeft className="h-4 w-4" /> {isTryout ? 'Tryout' : 'Latihan'}
      </Link>

      {/* Skor utama */}
      <div className={cn('relative overflow-hidden rounded-3xl p-6 text-white sm:p-8', res.passed ? 'bg-gradient-to-br from-navy-900 to-navy-700' : 'bg-gradient-to-br from-navy-900 to-slate-800')}>
        <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-amber-500/15 blur-3xl" />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-navy-200">{r.title}</p>
            <p className="mt-1 text-5xl font-extrabold tracking-tight">
              {res.total}
              <span className="text-2xl font-semibold text-navy-300"> / {res.maxTotal}</span>
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className={cn('chip py-1', res.passed ? 'bg-emerald-400 text-emerald-950' : 'bg-rose-400 text-rose-950')}>{res.passed ? 'Memenuhi ambang batas' : 'Belum memenuhi ambang batas'}</span>
              <span className="chip bg-white/10 py-1 text-white">
                <End.icon className="h-3 w-3" /> {End.text}
              </span>
              <span className="chip bg-white/10 py-1 text-white">
                <Clock className="h-3 w-3" /> {fmtDuration(res.usedSec)}
              </span>
              <span className="chip bg-white/10 py-1 text-white">{r.mode === 'belajar' ? 'Mode belajar' : 'Mode ujian'}</span>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <Stat n={res.correct} label="Benar" icon={CheckCircle2} cls="text-emerald-300" />
            <Stat n={res.wrong} label="Salah" icon={XCircle} cls="text-rose-300" />
            <Stat n={res.empty} label="Kosong" icon={MinusCircle} cls="text-slate-300" />
          </div>
        </div>
        {res.scaled && (
          <p className="relative mt-4 text-xs text-navy-200">
            Jumlah soal berbeda dari komposisi resmi ({r.config.label}), jadi ambang batas tiap komponen diskalakan sesuai jumlah soal (dibulatkan ke atas)
            {res.passingTotal ? `, dengan ambang total ≥ ${res.passingTotal}` : ''}.
          </p>
        )}
      </div>

      {/* Per komponen */}
      <div className={cn('grid gap-4', cats.length > 1 && 'sm:grid-cols-3')}>
        {cats.map((k) => {
          const c = res.perCat[k]!
          const ok = c.score >= c.passing
          return (
            <div key={k} className="card p-5">
              <div className="flex items-center justify-between">
                <Badge tone={catTone[k]}>{k}</Badge>
                <span className={cn('text-xs font-bold', ok ? 'text-emerald-600' : 'text-rose-600')}>{ok ? 'Lolos' : 'Di bawah ambang'}</span>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-navy-900">
                {c.score}
                <span className="text-base font-semibold text-slate-400"> / {c.max}</span>
              </p>
              <ProgressBar value={c.score} max={c.max} marker={c.passing} className="mt-3" barClass={ok ? 'bg-emerald-500' : 'bg-amber-500'} />
              <p className="mt-2 text-xs text-slate-500">
                Ambang batas {c.passing} · {c.correct} {k === 'TKP' ? 'optimal' : 'benar'} · {c.wrong} {k === 'TKP' ? 'kurang optimal' : 'salah'} · {c.empty} kosong
              </p>
            </div>
          )
        })}
      </div>

      {r.reviewBankAdded > 0 && (
        <div className="card flex flex-col gap-3 border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center">
          <RotateCcw className="h-5 w-5 shrink-0 text-amber-600" />
          <p className="flex-1 text-sm text-amber-900">
            <b>{r.reviewBankAdded} soal</b> masuk Bank Kesalahan. Ulangi sampai dikuasai (2 kali benar berturut-turut).
          </p>
          <Link to="/ulang" className="btn-primary h-10">
            Ulangi sekarang
          </Link>
        </div>
      )}

      {r.timing && <TimingSection t={r.timing} attemptId={r.attemptId} />}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Perbandingan */}
        <div className="card p-5">
          <p className="flex items-center gap-2 font-bold text-navy-900">
            <BarChart3 className="h-4 w-4" /> Perbandingan dengan sebelumnya
          </p>
          {r.previous.length ? (
            <CompareBars items={[...r.previous].reverse().map((p) => ({ label: fmtDate(p.finishedAt), pct: Math.round((p.total / p.maxTotal) * 100) })).concat({ label: 'Sekarang', pct })} />
          ) : (
            <p className="mt-3 text-sm text-slate-500">Belum ada {isTryout ? 'tryout' : 'latihan'} sebelumnya untuk dibandingkan.</p>
          )}
        </div>

        {/* Analisis kesalahan */}
        <div className="card p-5">
          <p className="flex items-center gap-2 font-bold text-navy-900">
            <Target className="h-4 w-4" /> Analisis kesalahan
          </p>
          {r.weakSubcategories.length ? (
            <ul className="mt-3 space-y-3">
              {r.weakSubcategories.map((s) => (
                <li key={s.category + s.subcategory}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-700">
                      <Badge tone={catTone[s.category]} className="mr-1.5">
                        {s.category}
                      </Badge>
                      {s.subcategory}
                    </span>
                    <span className="text-xs text-slate-500">
                      {s.wrong}/{s.total} belum tepat
                    </span>
                  </div>
                  <ProgressBar value={s.wrong} max={s.total} className="mt-1.5 h-1.5" barClass="bg-rose-400" />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-emerald-700">Sempurna! Tidak ada subkategori yang perlu diulang.</p>
          )}
          <Link to={`/latihan?kategori=${r.weakSubcategories[0]?.category ?? 'TIU'}`} className="btn-outline mt-4 w-full">
            Latihan bagian terlemah
          </Link>
        </div>
      </div>

      {/* Ranking */}
      {isTryout && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="card p-5">
            <p className="flex items-center gap-2 font-bold text-navy-900">
              <Trophy className="h-4 w-4 text-amber-500" /> Posisi nilaimu
            </p>
            {r.percentile != null ? (
              <>
                <p className="mt-2 text-3xl font-extrabold text-navy-900">
                  Persentil {r.percentile}
                </p>
                <p className="text-sm text-slate-500">
                  Skormu lebih tinggi dari ±{r.percentile}% dari {r.percentileSample ?? 'sejumlah'} hasil Simulasi CAT peserta lain (mode ujian tanpa jeda, skala 550).
                </p>
              </>
            ) : (
              <p className="mt-2 text-sm text-slate-500">
                {Object.keys(res.perCat).length > 1 ? 'Persentil muncul setelah cukup banyak peserta menyelesaikan Simulasi CAT.' : 'Persentil hanya tersedia untuk tryout campuran.'}
              </p>
            )}
            {!r.rankingEligible && (
              <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                {r.kind !== 'tryout-cat'
                  ? 'Ranking nasional hanya memakai Simulasi CAT.'
                  : r.wasPaused
                    ? 'Simulasi ini pernah dijeda, jadi tidak dihitung untuk ranking nasional.'
                    : 'Simulasi dalam mode belajar tidak dihitung untuk ranking nasional.'}
              </p>
            )}
          </div>
          <ComingSoon title="Ranking nasional & formasi" body="Peringkat real-time antarpeserta dan simulasi peluang per formasi sedang disiapkan (Fase 3)." />
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Link to={`/hasil/${r.attemptId}/pembahasan`} className="btn-primary h-12 flex-1">
          <BookOpen className="h-4 w-4" /> Lihat pembahasan
        </Link>
        <Link to="/dashboard" className="btn-outline h-12 flex-1">
          Kembali ke beranda
        </Link>
      </div>
    </div>
  )
}

function Stat({ n, label, icon: Icon, cls }: { n: number; label: string; icon: typeof CheckCircle2; cls: string }) {
  return (
    <div className="min-w-20 rounded-2xl bg-white/5 px-3 py-3 ring-1 ring-white/10">
      <Icon className={cn('mx-auto h-4 w-4', cls)} />
      <p className="mt-1 text-2xl font-extrabold">{n}</p>
      <p className="text-[11px] text-navy-200">{label}</p>
    </div>
  )
}

function CompareBars({ items }: { items: { label: string; pct: number }[] }) {
  return (
    <div className="mt-4 flex h-44 items-end gap-3">
      {items.map((it, i) => {
        const last = i === items.length - 1
        return (
          <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
            <span className={cn('text-xs font-bold', last ? 'text-navy-900' : 'text-slate-500')}>{it.pct}%</span>
            <div className="flex h-28 w-full items-end">
              <div className={cn('w-full rounded-t-lg', last ? 'bg-amber-500' : 'bg-navy-200')} style={{ height: `${Math.max(4, it.pct)}%` }} />
            </div>
            <span className="text-center text-[10px] leading-tight text-slate-500">{it.label}</span>
          </div>
        )
      })}
    </div>
  )
}

// ───────── Pembahasan ─────────
export function ReviewPage() {
  const { attemptId } = useParams()
  const { me } = useAuth()
  const { data, loading, error, reload } = useApi<ReviewItemDTO[]>(`/attempts/${attemptId}/review`)
  const [status, setStatus] = useState<'semua' | 'salah' | 'kosong' | 'benar'>('semua')
  const [cat, setCat] = useState<Category | 'Semua'>('Semua')
  // Tautan "#soal-N" dari analisis waktu.
  useEffect(() => {
    if (data && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [data])

  const list = useMemo(
    () => (data ?? []).filter((x) => (status === 'semua' || (status === 'salah' ? x.status !== 'benar' : x.status === status)) && (cat === 'Semua' || x.category === cat)),
    [data, status, cat],
  )
  if (loading) return <PageLoader />
  if (error || !data) return <ErrorBox message={error?.message ?? 'Pembahasan tidak ditemukan.'} onRetry={reload} notFound={!error || error.status === 404} back={{ to: '/riwayat', label: 'Kembali ke riwayat' }} />
  const locked = data.some((x) => x.explanation == null)
  const count = (s: string) => data.filter((x) => (s === 'salah' ? x.status !== 'benar' : x.status === s)).length

  return (
    <>
      <Link to={`/hasil/${attemptId}`} className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-navy-800">
        <ArrowLeft className="h-4 w-4" /> Kembali ke hasil
      </Link>
      <h1 className="text-2xl font-extrabold text-navy-900">Pembahasan</h1>

      <div className="sticky top-14 z-10 -mx-4 mt-4 space-y-2 bg-slate-50/95 px-4 py-2 backdrop-blur lg:top-0">
        <div className="flex gap-2 overflow-x-auto">
          {(
            [
              ['semua', `Semua (${data.length})`],
              ['salah', `Salah & kosong (${count('salah')})`],
              ['kosong', `Kosong (${count('kosong')})`],
              ['benar', `Benar (${count('benar')})`],
            ] as const
          ).map(([v, l]) => (
            <button key={v} onClick={() => setStatus(v)} className={cn('min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold', status === v ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200')}>
              {l}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          {(['Semua', ...CATEGORIES] as const).map((c) => (
            <button key={c} onClick={() => setCat(c)} className={cn('rounded-full px-3 py-1 text-xs font-semibold', cat === c ? 'bg-amber-400 text-navy-950' : 'bg-white text-slate-500 ring-1 ring-slate-200')}>
              {c}
            </button>
          ))}
        </div>
      </div>

      {locked && !me?.premium.active && (
        <div className="mt-4">
          <PremiumLock title="Pembahasan lengkap khusus Premium" body="Akun free mendapat contoh pembahasan untuk 5 soal berbeda per hari. Kunci jawaban tetap ditampilkan untuk semua soal." />
        </div>
      )}

      <div className="mt-4 space-y-4">
        {list.map((x) => (
          <ReviewCard key={x.id} x={x} attemptId={attemptId!} />
        ))}
        {!list.length && <p className="py-10 text-center text-sm text-slate-500">Tidak ada soal pada filter ini.</p>}
      </div>
    </>
  )
}

function ReviewCard({ x, attemptId }: { x: ReviewItemDTO; attemptId: string }) {
  const isTkp = x.category === 'TKP'
  return (
    <article id={`soal-${x.no}`} className="card scroll-mt-32 p-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="rounded-lg bg-navy-900 px-2.5 py-1 text-sm font-bold text-white">No. {x.no}</span>
        <Badge tone={catTone[x.category]}>{x.category}</Badge>
        <span className="text-xs text-slate-500">
          {x.subcategory} · {x.level}
        </span>
        <span className={cn('chip ml-auto', x.status === 'benar' ? 'bg-emerald-50 text-emerald-700' : x.status === 'salah' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600')}>
          {x.status === 'benar' ? (isTkp ? 'Optimal' : 'Benar') : x.status === 'salah' ? (isTkp ? 'Kurang optimal' : 'Salah') : 'Kosong'} · {x.points} poin
        </span>
      </div>
      {x.keyUpdatedAt && (
        <p className="mb-3 rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-800">
          Kunci diperbarui pada {fmtDate(x.keyUpdatedAt)}. Skor attempt ini tetap dihitung dengan kunci lama; pembahasan di bawah memakai versi saat kamu mengerjakan.
        </p>
      )}
      {x.imageUrl && <img src={x.imageUrl} alt={`Gambar soal nomor ${x.no}`} className="mb-3 max-h-80 w-auto rounded-xl border border-slate-200" />}
      <p className="whitespace-pre-line text-base leading-relaxed text-slate-900">{x.text}</p>
      <div className="mt-4 space-y-2">
        {x.options.map((o) => {
          const correct = o.key === x.correctKey
          const picked = o.key === x.userKey
          return (
            <div key={o.key} className={cn('flex items-start gap-3 rounded-xl border px-3 py-2.5 text-sm', correct ? 'border-emerald-400 bg-emerald-50' : picked ? 'border-rose-300 bg-rose-50' : 'border-slate-200')}>
              <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold', correct ? 'bg-emerald-600 text-white' : picked ? 'bg-rose-500 text-white' : 'bg-slate-100 text-slate-600')}>{o.key}</span>
              <span className="flex-1 text-slate-800">{o.text}</span>
              {picked && <span className="shrink-0 text-xs font-semibold text-slate-500">Jawabanmu</span>}
              {isTkp && <span className={cn('chip shrink-0', correct ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600')}>{o.score}</span>}
            </div>
          )
        })}
      </div>
      <div className="mt-4 rounded-2xl bg-navy-50/60 p-4">
        {x.explanation ? (
          <>
            <p className="text-xs font-bold uppercase tracking-wide text-navy-700">Pembahasan</p>
            <p className="mt-1 text-sm leading-relaxed text-slate-700">{x.explanation}</p>
            {x.optionExplanations && (
              <ul className="mt-2 space-y-1 text-sm text-slate-700">
                {Object.entries(x.optionExplanations).map(([k, v]) => (
                  <li key={k}>
                    <b>{k}.</b> {v}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs text-slate-500">Referensi: {x.reference}</p>
          </>
        ) : (
          <p className="flex items-center gap-2 text-sm text-slate-500">
            <Lock className="h-4 w-4" /> Pembahasan terkunci.{' '}
            <Link to="/premium" className="font-semibold text-amber-700 hover:underline">
              Upgrade Premium
            </Link>
          </p>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        {x.timeSpentSec != null && (
          <span className="text-xs text-slate-500">
            Waktumu {mmss(x.timeSpentSec)}
            {x.answerChanges ? ` · ganti jawaban ${x.answerChanges}×` : ''}
            {x.peerMedianSec != null && ` · Median peserta ${mmss(x.peerMedianSec)} · ${x.peerCorrectPct}% benar`}
          </span>
        )}
        <span className="ml-auto flex gap-1">
          <BookmarkButton questionId={x.id} saved={x.bookmarked} />
          <ReportButton questionId={x.id} attemptId={attemptId} />
        </span>
      </div>
    </article>
  )
}
