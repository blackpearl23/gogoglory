import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle, BookOpenCheck, Check, ChevronLeft, ChevronRight, CloudOff, CloudUpload, Flag, Grid3x3, Lock, Pause, Play, Send, Timer, X,
} from 'lucide-react'
import type { Category, ExamQuestionDTO, RevealDTO } from '../../contracts/types'
import { CATEGORIES } from '../../contracts/types'
import { ApiError } from '../../shared/api/client'
import { Badge, catTone, Logo, Modal, Spinner, useToast } from '../../shared/ui'
import { cn, fmtDuration } from '../../shared/lib/utils'
import { useAuth } from '../auth/AuthProvider'
import { positionKey, useExamSession } from './useExamSession'
import { BookmarkButton, ReportButton } from '../reports/QuestionActions'

export default function ExamPage() {
  const { attemptId = '' } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const { me } = useAuth()
  const ex = useExamSession(attemptId)
  const [idx, setIdxState] = useState(() => Number(localStorage.getItem(positionKey(attemptId))) || 0)
  const setIdx = useCallback(
    (i: number) => {
      localStorage.setItem(positionKey(attemptId), String(i))
      setIdxState(i)
    },
    [attemptId],
  )
  const [sheet, setSheet] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [checking, setChecking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [timeUp, setTimeUp] = useState(false)

  const qs = ex.session?.questions ?? []
  const q = qs[Math.min(idx, Math.max(0, qs.length - 1))]
  const { setCurrent } = ex
  useEffect(() => {
    if (q) setCurrent(q.id)
  }, [q, setCurrent])

  const goto = useCallback(
    (i: number) => {
      if (i < 0 || i >= qs.length) return
      ex.flush() // kirim langsung saat pindah soal
      setIdx(i)
      setSheet(false)
      window.scrollTo({ top: 0 })
    },
    [qs.length, ex, setIdx],
  )

  // Hasil → halaman hasil
  useEffect(() => {
    if (ex.phase === 'submitted') nav(`/hasil/${attemptId}`, { replace: true })
  }, [ex.phase, attemptId, nav])

  // Waktu habis → auto-submit (diulang otomatis saat koneksi kembali)
  const inFlight = useRef(false)
  useEffect(() => {
    if (ex.phase !== 'in_progress' || ex.remaining == null || ex.remaining > 0 || inFlight.current) return
    setTimeUp(true)
    if (!ex.online) return
    inFlight.current = true
    ex.submit()
      .catch(() => toast('Waktu habis. Jawaban akan dikumpulkan saat koneksi kembali.', 'info'))
      .finally(() => (inFlight.current = false))
  }, [ex.remaining, ex.phase, ex.online, ex, toast])

  // Keyboard: A–E pilih, ←/→ navigasi
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!q || confirm || ex.phase !== 'in_progress' || (e.target as HTMLElement).tagName === 'INPUT') return
      const k = e.key.toUpperCase()
      if (['A', 'B', 'C', 'D', 'E'].includes(k)) ex.choose(q.id, k)
      if (e.key === 'ArrowRight') goto(idx + 1)
      if (e.key === 'ArrowLeft') goto(idx - 1)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [q, idx, confirm, ex, goto])

  const sections = useMemo(() => {
    const out: { cat: Category; items: { q: ExamQuestionDTO; i: number }[] }[] = []
    for (const cat of CATEGORIES) {
      const items = qs.map((q, i) => ({ q, i })).filter((x) => x.q.category === cat)
      if (items.length) out.push({ cat, items })
    }
    return out
  }, [qs])

  if (ex.phase === 'loading' || !ex.session)
    return (
      <div className="flex min-h-screen items-center justify-center">
        {ex.phase === 'error' ? (
          <div className="card max-w-sm p-6 text-center">
            <p className="font-semibold text-slate-800">{ex.error}</p>
            <button className="btn-navy mt-4" onClick={() => nav('/dashboard')}>
              Kembali ke beranda
            </button>
          </div>
        ) : (
          <Spinner className="h-8 w-8" />
        )}
      </div>
    )

  const s = ex.session
  const reveal = q ? ex.reveals[q.id] : undefined
  const timed = s.durationSec != null
  const low = timed && ex.remaining != null && ex.remaining <= 300
  const isBelajar = s.mode === 'belajar'

  const doSubmit = async () => {
    setBusy(true)
    try {
      await ex.submit()
    } catch (e) {
      toast((e as ApiError).code === 'NETWORK' ? 'Koneksi terputus. Jawaban aman di perangkat. Coba kumpulkan lagi saat online.' : (e as ApiError).message, 'error')
    } finally {
      setBusy(false)
      setConfirm(false)
    }
  }

  const doPause = async () => {
    setBusy(true)
    try {
      await ex.pause()
    } catch (e) {
      toast((e as ApiError).code === 'NETWORK' ? 'Pause butuh koneksi internet.' : (e as ApiError).message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-3 py-2.5 sm:px-5">
          <div className="hidden sm:block">
            <Logo />
          </div>
          <div className="min-w-0 flex-1 sm:border-l sm:border-slate-200 sm:pl-4">
            <p className="truncate text-sm font-bold text-navy-900">{s.title}</p>
            <p className="flex items-center gap-1.5 whitespace-nowrap text-xs text-slate-500">
              <span className="hidden items-center gap-1.5 sm:inline-flex">
                {isBelajar ? (
                  <>
                    <BookOpenCheck className="h-3.5 w-3.5" /> Mode belajar
                  </>
                ) : (
                  'Mode ujian'
                )}
                <span>·</span>
              </span>
              <SaveIndicator state={ex.saveState} online={ex.online} />
            </p>
          </div>
          <div className={cn('flex items-center gap-1.5 rounded-xl px-3 py-2 font-mono text-base font-bold tabular-nums', low ? 'animate-pulse bg-rose-600 text-white' : 'bg-navy-900 text-white')}>
            <Timer className="h-4 w-4" />
            {timed ? fmtDuration(ex.remaining ?? 0) : fmtDuration(ex.elapsed)}
          </div>
          <button className="btn-outline hidden h-10 px-3 sm:inline-flex" onClick={doPause} disabled={busy || ex.phase !== 'in_progress'} title="Jeda">
            <Pause className="h-4 w-4" /> <span className="hidden md:inline">Jeda</span>
          </button>
          <button className="btn-primary h-10 px-3" onClick={() => setConfirm(true)} disabled={ex.phase !== 'in_progress'} aria-label="Selesai dan kumpulkan">
            <Send className="h-4 w-4" /> <span className="hidden sm:inline">Selesai</span>
          </button>
        </div>
        {!ex.online && (
          <div className="flex items-center justify-center gap-2 bg-amber-100 px-3 py-1.5 text-center text-xs font-semibold text-amber-900">
            <CloudOff className="h-4 w-4" /> Koneksi terputus. Jawaban tersimpan di perangkat dan akan dikirim otomatis saat online.
          </div>
        )}
        {timeUp && (
          <div className="bg-rose-600 px-3 py-1.5 text-center text-xs font-semibold text-white">Waktu habis. Mengumpulkan jawaban…</div>
        )}
      </header>

      <div className="mx-auto grid max-w-6xl gap-5 px-3 py-4 sm:px-5 lg:grid-cols-[1fr_300px]">
        {/* Soal */}
        {q && (
          <section className="card p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-navy-900 px-2.5 py-1 text-sm font-bold text-white">No. {idx + 1}</span>
              <Badge tone={catTone[q.category]}>{q.category}</Badge>
              <span className="text-xs text-slate-500">{q.subcategory}</span>
              <span className="ml-auto text-xs text-slate-400">
                {idx + 1} / {qs.length}
              </span>
            </div>
            {q.imageUrl && <img src={q.imageUrl} alt={`Gambar soal nomor ${idx + 1}`} className="mb-4 max-h-80 w-auto rounded-xl border border-slate-200" />}
            <p className="whitespace-pre-line text-base leading-relaxed text-slate-900 sm:text-[17px]">{q.text}</p>

            <div className="mt-5 space-y-2.5" role="radiogroup" aria-label={`Pilihan jawaban soal nomor ${idx + 1}`}>
              {q.options.map((o) => (
                <OptionButton key={o.key} k={o.key} text={o.text} selected={ex.answers[q.id] === o.key} reveal={reveal} disabled={ex.phase !== 'in_progress'} onClick={() => ex.choose(q.id, o.key)} />
              ))}
            </div>

            {isBelajar && (
              <div className="mt-4">
                {reveal ? (
                  <>
                    <RevealPanel r={reveal} premium={!!me?.premium.active} />
                    <div className="mt-2 flex flex-wrap justify-end gap-1">
                      <BookmarkButton key={q.id} questionId={q.id} saved={s.bookmarks.includes(q.id)} />
                      <ReportButton questionId={q.id} attemptId={s.id} />
                    </div>
                  </>
                ) : (
                  <button
                    className="btn-outline w-full sm:w-auto"
                    disabled={!ex.answers[q.id] || checking || !ex.online || ex.phase !== 'in_progress'}
                    onClick={async () => {
                      setChecking(true)
                      try {
                        await ex.flush()
                        await ex.check(q.id)
                      } catch (e) {
                        toast((e as ApiError).message, 'error')
                      } finally {
                        setChecking(false)
                      }
                    }}
                  >
                    {checking ? <Spinner className="h-4 w-4" /> : <BookOpenCheck className="h-4 w-4" />}
                    Cek jawaban & pembahasan
                  </button>
                )}
                {!reveal && <p className="mt-1.5 text-xs text-slate-400">Setelah dicek, jawaban soal ini terkunci. Timer tetap berjalan.</p>}
              </div>
            )}

            {/* Kontrol */}
            <div className="mt-6 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4">
              <button className="btn-outline h-12" onClick={() => goto(idx - 1)} disabled={idx === 0}>
                <ChevronLeft className="h-4 w-4" /> <span className="hidden sm:inline">Sebelumnya</span>
              </button>
              <button
                className={cn('btn h-12 border', ex.flagged.includes(q.id) ? 'border-amber-400 bg-amber-400 text-navy-950' : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100')}
                onClick={() => ex.toggleFlag(q.id)}
                disabled={ex.phase !== 'in_progress'}
              >
                <Flag className="h-4 w-4" /> <span className="sm:hidden">Ragu</span>
                <span className="hidden sm:inline">Ragu-ragu</span>
              </button>
              {idx < qs.length - 1 ? (
                <button className="btn-navy h-12" onClick={() => goto(idx + 1)}>
                  <span className="hidden sm:inline">Berikutnya</span> <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button className="btn-primary h-12" onClick={() => setConfirm(true)} disabled={ex.phase !== 'in_progress'}>
                  Selesai <Send className="h-4 w-4" />
                </button>
              )}
            </div>
          </section>
        )}

        {/* Navigator desktop */}
        <aside className="hidden lg:block">
          <div className="card sticky top-24 p-4">
            <Navigator sections={sections} idx={idx} answers={ex.answers} flagged={ex.flagged} reveals={ex.reveals} onPick={goto} />
            <NavStats {...ex.stats} />
          </div>
        </aside>
      </div>

      {/* Bar bawah mobile */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-slate-200 bg-white p-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] lg:hidden">
        <button className="btn-outline h-12 flex-1" onClick={() => setSheet(true)}>
          <Grid3x3 className="h-4 w-4" /> Daftar soal ({ex.stats.answered}/{ex.stats.total})
        </button>
        <button className="btn-outline h-12 px-4" onClick={doPause} disabled={busy || ex.phase !== 'in_progress'} aria-label="Jeda">
          <Pause className="h-4 w-4" />
        </button>
      </div>
      <div className="h-20 lg:hidden" />

      {/* Bottom sheet navigator (mobile) */}
      {sheet && (
        <div className="fixed inset-0 z-40 bg-navy-950/40 lg:hidden" onClick={() => setSheet(false)}>
          <div className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-3xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200" />
            <div className="mb-2 flex items-center justify-between">
              <p className="font-bold text-navy-900">Navigasi soal</p>
              <button onClick={() => setSheet(false)} className="rounded-lg p-1 text-slate-400" aria-label="Tutup navigasi soal">
                <X className="h-5 w-5" />
              </button>
            </div>
            <Navigator sections={sections} idx={idx} answers={ex.answers} flagged={ex.flagged} reveals={ex.reveals} onPick={goto} />
            <NavStats {...ex.stats} />
          </div>
        </div>
      )}

      {/* Overlay jeda */}
      {ex.phase === 'paused' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/80 p-4 backdrop-blur">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <Pause className="h-7 w-7" />
            </div>
            <h2 className="text-xl font-extrabold text-navy-900">Latihan dijeda</h2>
            <p className="mt-1 text-sm text-slate-600">
              Timer berhenti{timed && ex.remaining != null ? ` di sisa ${fmtDuration(ex.remaining)}` : ''}. Jawabanmu sudah tersimpan.
            </p>
            <div className="mt-4 rounded-2xl bg-slate-50 p-3 text-left text-xs text-slate-600">
              <p>• Jika tidak dilanjutkan dalam <b>24 jam</b>, attempt berakhir otomatis dan dinilai apa adanya.</p>
              {s.kind === 'tryout-cat' && <p className="mt-1">• Simulasi CAT yang pernah dijeda <b>tidak dihitung untuk ranking</b>.</p>}
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button className="btn-outline h-12" onClick={() => nav('/dashboard')}>
                Keluar dulu
              </button>
              <button
                className="btn-primary h-12"
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  try {
                    await ex.resume()
                  } catch (e) {
                    toast((e as ApiError).message, 'error')
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                <Play className="h-4 w-4" /> Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Konfirmasi submit */}
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Kumpulkan jawaban?"
        size="sm"
        footer={
          <>
            <button className="btn-outline" onClick={() => setConfirm(false)}>
              Periksa lagi
            </button>
            <button className="btn-primary" onClick={doSubmit} disabled={busy}>
              {busy ? <Spinner className="h-4 w-4" /> : <Send className="h-4 w-4" />} Ya, kumpulkan
            </button>
          </>
        }
      >
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-navy-50 p-3">
            <p className="text-2xl font-extrabold text-navy-900">{ex.stats.answered}</p>
            <p className="text-xs text-slate-500">Terjawab</p>
          </div>
          <div className={cn('rounded-2xl p-3', ex.stats.empty ? 'bg-rose-50' : 'bg-slate-50')}>
            <p className={cn('text-2xl font-extrabold', ex.stats.empty ? 'text-rose-600' : 'text-slate-400')}>{ex.stats.empty}</p>
            <p className="text-xs text-slate-500">Kosong</p>
          </div>
          <div className={cn('rounded-2xl p-3', ex.stats.flagged ? 'bg-amber-50' : 'bg-slate-50')}>
            <p className={cn('text-2xl font-extrabold', ex.stats.flagged ? 'text-amber-600' : 'text-slate-400')}>{ex.stats.flagged}</p>
            <p className="text-xs text-slate-500">Ragu-ragu</p>
          </div>
        </div>
        {ex.stats.empty > 0 && (
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            Soal kosong bernilai 0. Untuk TKP, jawaban apa pun minimal bernilai 1.
          </p>
        )}
        {timed && ex.remaining != null && <p className="mt-3 text-center text-xs text-slate-500">Sisa waktu {fmtDuration(ex.remaining)}</p>}
      </Modal>
    </div>
  )
}

function SaveIndicator({ state, online }: { state: string; online: boolean }) {
  if (!online || state === 'local')
    return (
      <span className="inline-flex items-center gap-1 text-amber-700">
        <CloudOff className="h-3.5 w-3.5" /> Tersimpan di perangkat
      </span>
    )
  if (state === 'saving')
    return (
      <span className="inline-flex items-center gap-1">
        <CloudUpload className="h-3.5 w-3.5" /> Menyimpan…
      </span>
    )
  if (state === 'error') return <span className="text-rose-600">Gagal menyimpan</span>
  return (
    <span className="inline-flex items-center gap-1 text-emerald-600">
      <Check className="h-3.5 w-3.5" /> Tersimpan
    </span>
  )
}

function OptionButton({ k, text, selected, reveal, disabled, onClick }: { k: string; text: string; selected: boolean; reveal?: RevealDTO; disabled: boolean; onClick: () => void }) {
  const score = reveal?.scores?.[k]
  const isCorrect = reveal && (reveal.scores ? score === Math.max(...Object.values(reveal.scores)) : reveal.correctKey === k)
  const wrongPick = reveal && selected && !isCorrect
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={`Opsi ${k}: ${text}`}
      onClick={onClick}
      disabled={disabled || !!reveal}
      className={cn(
        'flex min-h-14 w-full items-start gap-3 rounded-2xl border-2 px-3.5 py-3 text-left text-[15px] leading-snug transition sm:text-base',
        !reveal && (selected ? 'border-navy-700 bg-navy-50' : 'border-slate-200 bg-white hover:border-navy-300 hover:bg-slate-50'),
        reveal && isCorrect && 'border-emerald-500 bg-emerald-50',
        reveal && wrongPick && 'border-rose-400 bg-rose-50',
        reveal && !isCorrect && !wrongPick && 'border-slate-200 bg-white opacity-80',
      )}
    >
      <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm font-bold', selected ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-600', reveal && isCorrect && 'bg-emerald-600 text-white', reveal && wrongPick && 'bg-rose-500 text-white')}>{k}</span>
      <span className="flex-1 pt-0.5 text-slate-800">{text}</span>
      {reveal?.scores && <span className={cn('chip shrink-0', isCorrect ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600')}>{score} poin</span>}
    </button>
  )
}

function RevealPanel({ r, premium }: { r: RevealDTO; premium: boolean }) {
  return (
    <div className={cn('rounded-2xl border p-4', r.isCorrect ? 'border-emerald-200 bg-emerald-50/60' : 'border-rose-200 bg-rose-50/60')}>
      <p className={cn('font-bold', r.isCorrect ? 'text-emerald-700' : 'text-rose-700')}>
        {r.isCorrect ? 'Tepat!' : r.scores ? `Belum optimal. Jawaban terbaik: ${r.correctKey}` : `Kurang tepat. Jawaban benar: ${r.correctKey}`}
      </p>
      {r.explanation ? (
        <>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">{r.explanation}</p>
          {r.optionExplanations && (
            <ul className="mt-2 space-y-1 text-sm text-slate-700">
              {Object.entries(r.optionExplanations).map(([k, v]) => (
                <li key={k}>
                  <b>{k}.</b> {v}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-slate-500">Referensi: {r.reference}</p>
        </>
      ) : (
        <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600">
          <Lock className="h-4 w-4" /> {premium ? 'Pembahasan belum tersedia.' : 'Pembahasan lengkap khusus Premium. Kuota contoh pembahasan akun free (5 soal per hari) sudah terpakai hari ini.'}
        </p>
      )}
    </div>
  )
}

function Navigator({ sections, idx, answers, flagged, reveals, onPick }: { sections: { cat: Category; items: { q: ExamQuestionDTO; i: number }[] }[]; idx: number; answers: Record<string, string>; flagged: string[]; reveals: Record<string, RevealDTO>; onPick: (i: number) => void }) {
  return (
    <div className="space-y-4">
      {sections.map((s) => (
        <div key={s.cat}>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
            {s.cat} · {s.items.length} soal
          </p>
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8 lg:grid-cols-6">
            {s.items.map(({ q, i }) => {
              const f = flagged.includes(q.id)
              const a = !!answers[q.id]
              const r = reveals[q.id]
              return (
                <button
                  key={q.id}
                  type="button"
                  aria-label={`Soal ${i + 1}, ${a ? 'terjawab' : 'kosong'}${f ? ', ragu-ragu' : ''}`}
                  aria-current={i === idx ? 'step' : undefined}
                  onClick={() => onPick(i)}
                  className={cn(
                    'relative flex h-10 items-center justify-center rounded-lg border text-sm font-semibold transition',
                    f ? 'border-amber-400 bg-amber-400 text-navy-950' : a ? 'border-navy-800 bg-navy-800 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-navy-300',
                    i === idx && 'ring-2 ring-amber-500 ring-offset-2',
                  )}
                >
                  {i + 1}
                  {r && <span className={cn('absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full ring-2 ring-white', r.isCorrect ? 'bg-emerald-500' : 'bg-rose-500')} />}
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

function NavStats({ answered, empty, flagged }: { answered: number; empty: number; flagged: number; total: number }) {
  return (
    <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-600">
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-3 rounded bg-navy-800" /> Terjawab {answered}
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-3 rounded bg-amber-400" /> Ragu {flagged}
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-3 rounded border border-slate-300 bg-white" /> Kosong {empty}
      </span>
    </div>
  )
}
