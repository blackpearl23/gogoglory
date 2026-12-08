import { useState } from 'react'
import { BookmarkX, Lock, Minus, Plus, RotateCcw, Timer } from 'lucide-react'
import type { AttemptMode, BookmarkDTO, Category, Paginated, ReviewBankItemDTO, ReviewBankSummaryDTO, StartAttemptBody } from '../../contracts/types'
import { CATEGORIES } from '../../contracts/types'
import { api } from '../../shared/api/client'
import { useApi } from '../../shared/api/hooks'
import { Badge, catTone, EmptyState, ErrorBox, Modal, PageHeader, PageLoader, Spinner, useToast } from '../../shared/ui'
import { CATEGORY_THEME } from '../../shared/ui/categoryTheme'
import { cn, fmtDate } from '../../shared/lib/utils'
import { useStartAttempt } from './start'

type Tab = 'aktif' | 'dikuasai' | 'bookmark'

/** Menu "Ulang Soal" (PRD F2): Bank Kesalahan per TWK/TIU/TKP + soal yang di-bookmark. */
export function ReviewBankPage() {
  const [tab, setTab] = useState<Tab>('aktif')
  const [includeEmpty, setIncludeEmpty] = useState(true)
  const [cat, setCat] = useState<Category | null>(null)
  const [sub, setSub] = useState<string | null>(null)
  const [dialog, setDialog] = useState<{ source: 'review-bank' | 'bookmarks'; category: Category | 'Campuran'; subcategoryId?: string; max: number; label: string } | null>(null)
  const summary = useApi<ReviewBankSummaryDTO>('/me/review-bank/summary')
  const s = summary.data

  return (
    <>
      <PageHeader title="Ulang Soal" subtitle="Soal yang pernah salah atau kosong otomatis masuk sini. Dikuasai setelah 2 kali benar berturut-turut." />
      <div className="mb-5 flex gap-1 overflow-x-auto rounded-2xl bg-slate-100 p-1 text-sm font-semibold">
        {(
          [
            ['aktif', 'Perlu diulang'],
            ['dikuasai', 'Sudah dikuasai'],
            ['bookmark', `Ditandai${s ? ` (${s.bookmarks})` : ''}`],
          ] as const
        ).map(([v, l]) => (
          <button key={v} onClick={() => setTab(v)} className={cn('min-h-10 flex-1 shrink-0 rounded-xl px-3', tab === v ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-500')}>
            {l}
          </button>
        ))}
      </div>

      {summary.loading ? (
        <PageLoader />
      ) : summary.error || !s ? (
        <ErrorBox message={summary.error?.message ?? 'Gagal memuat'} onRetry={summary.reload} />
      ) : tab === 'bookmark' ? (
        <BookmarkList onStart={(n) => setDialog({ source: 'bookmarks', category: 'Campuran', max: n, label: 'Soal tersimpan' })} onChanged={() => summary.reload(true)} />
      ) : (
        <>
          {tab === 'aktif' && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                {CATEGORIES.map((k) => {
                  const t = CATEGORY_THEME[k]
                  const c = s.perCat[k]
                  return (
                    <div key={k} className={cn('relative overflow-hidden rounded-3xl p-5 shadow-sm ring-1 ring-black/5', t.bg)}>
                      <div className="pointer-events-none absolute -right-6 -top-2 h-32 w-40 opacity-40">{t.art}</div>
                      <p className={cn('relative text-3xl font-black', t.text)}>{k}</p>
                      <p className={cn('relative mt-1 text-sm font-semibold', t.text)}>
                        {c.active} soal perlu diulang · {c.mastered} sudah dikuasai
                      </p>
                      {c.locked > 0 && (
                        <p className={cn('relative mt-1 flex items-center gap-1 text-xs', t.muted)}>
                          <Lock className="h-3 w-3" /> {c.locked} soal Premium terkunci
                        </p>
                      )}
                      <div className="relative mt-4 flex gap-2">
                        <button className="btn h-10 flex-1 bg-white text-navy-900 hover:bg-slate-50" disabled={!c.active} onClick={() => setDialog({ source: 'review-bank', category: k, max: c.active, label: `Bank Kesalahan ${k}` })}>
                          <RotateCcw className="h-4 w-4" /> Ulangi
                        </button>
                        <button className={cn('btn h-10 bg-white/20 px-3 text-sm', t.text)} onClick={() => (setCat(cat === k ? null : k), setSub(null))}>
                          {cat === k ? 'Tutup' : 'Rincian'}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {CATEGORIES.some((k) => s.perCat[k].active) && (
                  <button className="btn-outline h-10" onClick={() => setDialog({ source: 'review-bank', category: 'Campuran', max: CATEGORIES.reduce((n, k) => n + s.perCat[k].active, 0), label: 'Bank Kesalahan campuran' })}>
                    <RotateCcw className="h-4 w-4" /> Ulangi campuran
                  </button>
                )}
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  <input type="checkbox" className="h-4 w-4 accent-navy-800" checked={includeEmpty} onChange={(e) => setIncludeEmpty(e.target.checked)} />
                  Tampilkan juga soal kosong
                </label>
              </div>
            </>
          )}

          {(cat || tab === 'dikuasai') && (
            <div className="mt-5">
              {cat && (
                <div className="mb-3 flex flex-wrap gap-2">
                  {s.subcategories
                    .filter((x) => x.category === cat)
                    .map((x) => (
                      <button key={x.id} onClick={() => setSub(sub === x.id ? null : x.id)} className={cn('rounded-full px-3 py-1.5 text-xs font-semibold', sub === x.id ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200')}>
                        {x.name} · {tab === 'aktif' ? x.active : x.mastered}
                      </button>
                    ))}
                  {sub && tab === 'aktif' && (
                    <button
                      className="btn-primary h-8 px-3 text-xs"
                      onClick={() => {
                        const x = s.subcategories.find((y) => y.id === sub)!
                        setDialog({ source: 'review-bank', category: cat, subcategoryId: sub, max: x.active, label: `${cat} · ${x.name}` })
                      }}
                    >
                      Ulangi subkategori ini
                    </button>
                  )}
                </div>
              )}
              {tab === 'dikuasai' && (
                <div className="mb-3 flex gap-2">
                  {CATEGORIES.map((k) => (
                    <button key={k} onClick={() => setCat(cat === k ? null : k)} className={cn('rounded-full px-3 py-1 text-xs font-semibold', cat === k ? 'bg-amber-400 text-navy-950' : 'bg-white text-slate-500 ring-1 ring-slate-200')}>
                      {k} · {s.perCat[k].mastered}
                    </button>
                  ))}
                </div>
              )}
              <ItemList status={tab === 'dikuasai' ? 'dikuasai' : 'aktif'} category={cat} subcategoryId={sub} includeEmpty={includeEmpty} />
            </div>
          )}
        </>
      )}

      {dialog && <ReviewStartDialog {...dialog} includeEmpty={includeEmpty} onClose={() => setDialog(null)} />}
    </>
  )
}

function ItemList({ status, category, subcategoryId, includeEmpty }: { status: 'aktif' | 'dikuasai'; category: Category | null; subcategoryId: string | null; includeEmpty: boolean }) {
  const [page, setPage] = useState(1)
  const qs = new URLSearchParams({ status, includeEmpty: String(includeEmpty), page: String(page) })
  if (category) qs.set('category', category)
  if (subcategoryId) qs.set('subcategoryId', subcategoryId)
  const { data, loading, error, reload } = useApi<Paginated<ReviewBankItemDTO>>(`/me/review-bank?${qs}`)
  if (loading && !data) return <PageLoader />
  if (error) return <ErrorBox message={error.message} onRetry={reload} />
  if (!data?.items.length) return <EmptyState title={status === 'aktif' ? 'Tidak ada soal yang perlu diulang' : 'Belum ada soal yang dikuasai'} body={status === 'aktif' ? 'Kerjakan latihan atau tryout; soal yang salah akan muncul di sini.' : 'Jawab benar 2 kali berturut-turut di latihan ulang untuk menguasai soal.'} />
  const pages = Math.ceil(data.total / data.perPage)
  return (
    <>
      <div className="card divide-y divide-slate-100">
        {data.items.map((x) => (
          <div key={x.questionId} className={cn('flex items-start gap-3 px-4 py-3', x.locked && 'opacity-60')}>
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-sm text-slate-800">{x.text}</p>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                <Badge tone={catTone[x.category]}>{x.category}</Badge> {x.subcategory} · salah {x.wrongCount}×{x.lastReason === 'kosong' && ' · terakhir kosong'} · {fmtDate(x.lastAnsweredAt)}
                {x.status === 'aktif' && x.correctStreak > 0 && <Badge tone="green">benar {x.correctStreak}/2</Badge>}
                {x.locked && (
                  <span className="inline-flex items-center gap-1 text-amber-700">
                    <Lock className="h-3 w-3" /> Premium
                  </span>
                )}
              </p>
            </div>
          </div>
        ))}
      </div>
      {pages > 1 && (
        <div className="mt-3 flex items-center justify-center gap-2 text-sm">
          <button className="btn-outline h-9 px-3" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Sebelumnya
          </button>
          <span className="text-slate-500">
            {page} / {pages}
          </span>
          <button className="btn-outline h-9 px-3" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Berikutnya
          </button>
        </div>
      )}
    </>
  )
}

function BookmarkList({ onStart, onChanged }: { onStart: (n: number) => void; onChanged: () => void }) {
  const { data, loading, error, reload } = useApi<BookmarkDTO[]>('/me/bookmarks')
  const toast = useToast()
  if (loading) return <PageLoader />
  if (error) return <ErrorBox message={error.message} onRetry={reload} />
  if (!data?.length) return <EmptyState title="Belum ada soal tersimpan" body="Tekan Simpan di halaman pembahasan untuk menandai soal yang ingin diulang." />
  const open = data.filter((x) => !x.locked).length
  return (
    <>
      <button className="btn-primary mb-4 h-11" disabled={!open} onClick={() => onStart(open)}>
        <RotateCcw className="h-4 w-4" /> Latihan dari soal tersimpan ({open})
      </button>
      <div className="card divide-y divide-slate-100">
        {data.map((x) => (
          <div key={x.questionId} className={cn('flex items-start gap-3 px-4 py-3', x.locked && 'opacity-60')}>
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-sm text-slate-800">{x.text}</p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                <Badge tone={catTone[x.category]}>{x.category}</Badge> {x.subcategory} · disimpan {fmtDate(x.createdAt)}
              </p>
            </div>
            <button
              className="btn-ghost h-9 px-2 text-slate-400 hover:text-rose-600"
              aria-label="Hapus dari soal tersimpan"
              onClick={async () => {
                await api.del(`/me/bookmarks/${x.questionId}`)
                toast('Dihapus dari soal tersimpan', 'info')
                reload(true)
                onChanged()
              }}
            >
              <BookmarkX className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </>
  )
}

function ReviewStartDialog({ source, category, subcategoryId, max, label, includeEmpty, onClose }: { source: 'review-bank' | 'bookmarks'; category: Category | 'Campuran'; subcategoryId?: string; max: number; label: string; includeEmpty: boolean; onClose: () => void }) {
  const limit = Math.max(1, Math.min(50, max))
  const [count, setCount] = useState(Math.min(10, limit))
  const [mode, setMode] = useState<AttemptMode>('belajar')
  const [timed, setTimed] = useState(false)
  const [minutes, setMinutes] = useState(Math.max(1, Math.round(count * 0.9)))
  const { start, busy } = useStartAttempt()
  const go = () => {
    const body: StartAttemptBody = { source, mode, category, subcategoryId, count, includeEmpty, durationMin: timed ? minutes : null }
    start(body, 'latihan-ulang')
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={`Ulangi · ${label}`}
      footer={
        <>
          <button className="btn-outline" onClick={onClose}>
            Batal
          </button>
          <button className="btn-primary" onClick={go} disabled={busy}>
            {busy ? <Spinner className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />} Mulai
          </button>
        </>
      }
    >
      <label className="label" htmlFor="rb-count">
        Jumlah soal: {count}
      </label>
      <input id="rb-count" type="range" min={1} max={limit} value={count} onChange={(e) => setCount(+e.target.value)} className="w-full accent-navy-800" aria-label="Jumlah soal" />
      <p className="text-xs text-slate-500">Tersedia {max} soal; yang paling sering salah diambil lebih dulu.</p>

      <p className="label mt-4">Mode</p>
      <div className="grid grid-cols-2 gap-2">
        {(['belajar', 'ujian'] as const).map((m) => (
          <button key={m} onClick={() => setMode(m)} className={cn('rounded-2xl border-2 p-3 text-left text-sm', mode === m ? 'border-navy-700 bg-navy-50' : 'border-slate-200')}>
            <b className="text-navy-900">{m === 'belajar' ? 'Mode belajar' : 'Mode ujian'}</b>
            <p className="mt-0.5 text-xs text-slate-500">{m === 'belajar' ? 'Cek pembahasan per soal.' : 'Pembahasan setelah selesai.'}</p>
          </button>
        ))}
      </div>

      <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" className="h-4 w-4 accent-navy-800" checked={timed} onChange={(e) => setTimed(e.target.checked)} />
        <Timer className="h-4 w-4 text-slate-400" /> Pakai timer
      </label>
      {timed && (
        <div className="mt-2 flex items-center gap-2">
          <button className="btn-outline h-9 w-9 p-0" onClick={() => setMinutes((m) => Math.max(1, m - 1))} aria-label="Kurangi menit">
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-20 text-center text-sm font-bold">{minutes} menit</span>
          <button className="btn-outline h-9 w-9 p-0" onClick={() => setMinutes((m) => Math.min(300, m + 1))} aria-label="Tambah menit">
            <Plus className="h-4 w-4" />
          </button>
        </div>
      )}
      <p className="mt-3 text-xs text-slate-500">Latihan ulang tidak dihitung untuk persentil/ranking, tetapi dihitung untuk target harian dan streak.</p>
    </Modal>
  )
}
