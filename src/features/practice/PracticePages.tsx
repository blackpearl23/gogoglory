import { useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { Clock, Crown, Lock, Minus, PlayCircle, Plus, RotateCcw, Sliders, Timer, Zap, ChevronRight } from 'lucide-react'
import type { Category, Level, PackageSummaryDTO, PracticeSubcategoryDTO, ScoringConfig } from '../../contracts/types'
import { CATEGORIES, LEVELS } from '../../contracts/types'
import { useApi } from '../../shared/api/hooks'
import { AccessBadge, Badge, catTone, EmptyState, ErrorBox, PageHeader, PageLoader, PremiumLock } from '../../shared/ui'
import { cn } from '../../shared/lib/utils'
import { useAuth } from '../auth/AuthProvider'
import { examPath, StartDialog, useStartAttempt } from './start'
import { BackButton, CATEGORY_THEME, CategoryBanner, CategoryCard, Crumbs } from '../../shared/ui/categoryTheme'

// ───────── Kartu paket ─────────
function PackageCard({ p, onStart }: { p: PackageSummaryDTO; onStart: () => void }) {
  return (
    <div className="card flex flex-col p-4">
      <div className="flex items-start justify-between gap-2">
        {p.kind === 'latihan' ? (
          <Link to={`/latihan/${p.id}`} className="font-bold leading-snug text-navy-900 hover:underline">
            {p.name}
          </Link>
        ) : (
          <p className="font-bold leading-snug text-navy-900">{p.name}</p>
        )}
        <AccessBadge premium={p.premium} />
      </div>
      <p className="mt-1 line-clamp-2 text-sm text-slate-500">{p.description}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {CATEGORIES.filter((k) => p.composition[k]).map((k) => (
          <Badge key={k} tone={catTone[k]}>
            {k} {p.composition[k]}
          </Badge>
        ))}
        <Badge>
          <Clock className="h-3 w-3" /> {p.durationMin ? `${p.durationMin} menit` : 'Tanpa timer'}
        </Badge>
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 pt-4">
        <span className="text-xs text-slate-500">{p.lastScore ? `Skor terakhir ${p.lastScore.total}/${p.lastScore.maxTotal}` : `${p.questionCount} soal`}</span>
        {p.locked ? (
          <Link to="/premium" className="btn-outline h-10 px-3 text-amber-700">
            <Lock className="h-4 w-4" /> Buka
          </Link>
        ) : p.inProgressAttemptId ? (
          <Link to={examPath(p.inProgressAttemptId, p.kind === 'latihan' ? 'latihan' : 'tryout')} className="btn h-10 bg-amber-100 px-3 text-amber-900 hover:bg-amber-200">
            <PlayCircle className="h-4 w-4" /> Lanjutkan
          </Link>
        ) : (
          <button className="btn-navy h-10 px-3" onClick={onStart}>
            {p.lastScore ? <RotateCcw className="h-4 w-4" /> : <PlayCircle className="h-4 w-4" />} {p.lastScore ? 'Ulangi' : 'Mulai'}
          </button>
        )}
      </div>
    </div>
  )
}

function usePackageStarter(kind: 'latihan' | 'tryout') {
  const [sel, setSel] = useState<PackageSummaryDTO | null>(null)
  const { start, busy } = useStartAttempt()
  const dialog = sel && (
    <StartDialog
      open
      onClose={() => setSel(null)}
      title={sel.name}
      busy={busy}
      defaultMode={kind === 'latihan' ? 'belajar' : 'ujian'}
      summary={
        <>
          <b>{sel.questionCount} soal</b> · {sel.durationMin ? `${sel.durationMin} menit` : 'tanpa timer'}. Paket hanya bisa diulang setelah selesai.
        </>
      }
      onStart={(mode) => start({ source: 'package', packageId: sel.id, mode }, kind)}
    />
  )
  return { open: setSel, dialog }
}

// ───────── Builder latihan/tryout bebas ─────────
function CustomBuilder({ asTryout, defaultCat, lockCat }: { asTryout?: boolean; defaultCat?: Category; lockCat?: Category }) {
  const [cat, setCat] = useState<Category | 'Campuran'>(lockCat ?? defaultCat ?? (asTryout ? 'Campuran' : 'TIU'))
  const [lvl, setLvl] = useState<Level | 'Semua'>('Semua')
  const [count, setCount] = useState(asTryout ? 30 : 10)
  const [timerOn, setTimerOn] = useState(true)
  const [dur, setDur] = useState(asTryout ? 30 : 10)
  const [open, setOpen] = useState(false)
  const { start, busy } = useStartAttempt()

  const chip = (active: boolean) => cn('min-h-11 rounded-xl border px-3.5 text-sm font-semibold transition', active ? 'border-navy-800 bg-navy-900 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300')

  return (
    <div className="card p-5">
      <p className="flex items-center gap-2 font-bold text-navy-900">
        <Sliders className="h-4 w-4" /> {asTryout ? 'Tryout bebas' : lockCat ? `Latihan bebas ${lockCat}` : 'Latihan bebas'}
      </p>
      <p className="mt-0.5 text-sm text-slate-500">{asTryout ? 'Atur sendiri jumlah soal dan durasi. Scoring tetap mengikuti konfigurasi SKD aktif.' : lockCat ? `Soal ${lockCat} acak dari semua subkategori. Pilih level dan jumlah soal.` : 'Pilih kategori (atau campuran), level, dan jumlah soal.'}</p>
      <div className="mt-4 space-y-4">
        {!lockCat && (
        <div>
          <p className="label">Kategori</p>
          <div className="flex flex-wrap gap-2">
            {(['Campuran', ...CATEGORIES] as const).map((c) => (
              <button key={c} className={chip(cat === c)} onClick={() => setCat(c)}>
                {c}
              </button>
            ))}
          </div>
        </div>
        )}
        {!asTryout && (
          <div>
            <p className="label">Tingkat kesulitan</p>
            <div className="flex flex-wrap gap-2">
              {(['Semua', ...LEVELS] as const).map((c) => (
                <button key={c} className={chip(lvl === c)} onClick={() => setLvl(c)}>
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="label">Jumlah soal: {count}</p>
            <input type="range" aria-label="Jumlah soal" aria-valuetext={`${count} soal`} min={5} max={asTryout ? 110 : 50} step={5} value={count} onChange={(e) => setCount(+e.target.value)} className="w-full accent-navy-800" />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <p className="label">Timer {timerOn ? `${dur} menit` : 'nonaktif'}</p>
              <label className="mb-1.5 flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600">
                <input type="checkbox" aria-label="Aktifkan timer" checked={timerOn} onChange={(e) => setTimerOn(e.target.checked)} className="h-4 w-4 accent-navy-800" /> Aktif
              </label>
            </div>
            <input type="range" aria-label="Durasi timer (menit)" aria-valuetext={`${dur} menit`} min={5} max={120} step={5} value={dur} disabled={!timerOn} onChange={(e) => setDur(+e.target.value)} className="w-full accent-navy-800 disabled:opacity-40" />
          </div>
        </div>
        <p className="text-xs text-slate-400">Bila bank soal kurang dari jumlah yang dipilih, sistem memakai semua soal yang tersedia.</p>
        <button className="btn-primary h-12 w-full sm:w-auto" onClick={() => setOpen(true)}>
          <PlayCircle className="h-4 w-4" /> Mulai
        </button>
      </div>
      <StartDialog
        open={open}
        onClose={() => setOpen(false)}
        title={asTryout ? 'Tryout bebas' : lockCat ? `Latihan bebas ${lockCat}` : 'Latihan bebas'}
        busy={busy}
        defaultMode={asTryout ? 'ujian' : 'belajar'}
        summary={
          <>
            <b>{cat}</b>
            {lvl !== 'Semua' && ` · ${lvl}`} · hingga {count} soal · {timerOn ? `${dur} menit` : 'tanpa timer'}
          </>
        }
        onStart={(mode) => start({ source: 'custom', category: cat, level: lvl, count, durationMin: timerOn ? dur : null, mode, asTryout }, asTryout ? 'tryout-bebas' : 'latihan')}
      />
    </div>
  )
}

const catSlug = (c: Category) => c.toLowerCase()
const catFromSlug = (s?: string) => CATEGORIES.find((c) => catSlug(c) === s?.toLowerCase())
const practiceCategoryPath = (c: Category) => `/latihan/kategori/${catSlug(c)}`

// ───────── /latihan ─────────
export function PracticeListPage() {
  const [sp] = useSearchParams()
  const preCat = catFromSlug(sp.get('kategori') ?? undefined)
  const quick = sp.get('cepat') === '1'
  const subs = useApi<PracticeSubcategoryDTO[]>('/practice/subcategories')
  const { start, busy } = useStartAttempt()

  // Tautan lama /latihan?kategori=TWK → halaman kategori.
  if (preCat) return <Navigate to={practiceCategoryPath(preCat)} replace />

  const count = (c: Category) => (subs.data ?? []).filter((s) => s.category === c).reduce((n, s) => n + s.questionCount, 0)
  const subCount = (c: Category) => (subs.data ?? []).filter((s) => s.category === c).length

  return (
    <>
      <PageHeader title="Latihan soal" subtitle="Pilih kategori, lalu latihan per subkategori dengan pembahasan lengkap." />
      <Link to="/ulang" className="card mb-5 flex items-center gap-3 p-4 hover:bg-slate-50 lg:hidden">
        <span className="rounded-xl bg-amber-100 p-2 text-amber-700">
          <RotateCcw className="h-5 w-5" />
        </span>
        <span className="flex-1">
          <span className="block text-sm font-bold text-navy-900">Ulang Soal</span>
          <span className="block text-xs text-slate-500">Bank Kesalahan & soal tersimpan</span>
        </span>
        <ChevronRight className="h-4 w-4 text-slate-300" />
      </Link>
      {quick && (
        <div className="card mb-5 flex flex-col items-start justify-between gap-3 border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center">
          <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
            <Zap className="h-4 w-4" /> Latihan cepat: 10 soal campuran, mode belajar, 10 menit.
          </p>
          <button className="btn-primary" disabled={busy} onClick={() => start({ source: 'custom', category: 'Campuran', count: 10, durationMin: 10, mode: 'belajar' }, 'latihan')}>
            Mulai sekarang
          </button>
        </div>
      )}
      {subs.error ? (
        <ErrorBox message={subs.error.message} onRetry={subs.reload} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {CATEGORIES.map((c) => (
            <CategoryCard
              key={c}
              category={c}
              to={practiceCategoryPath(c)}
              footer={
                <span className={cn('font-bold', CATEGORY_THEME[c].accent)}>
                  {subs.loading ? '…' : `${subCount(c)} subkategori · ${count(c)} soal`}
                </span>
              }
            />
          ))}
        </div>
      )}
      <div className="mt-6">
        <CustomBuilder />
      </div>
    </>
  )
}

// ───────── /latihan/kategori/:cat ─────────
export function PracticeCategoryPage() {
  const { cat } = useParams()
  const category = catFromSlug(cat)
  const subs = useApi<PracticeSubcategoryDTO[]>(`/practice/subcategories?category=${category ?? ''}`)
  const pk = useApi<PackageSummaryDTO[]>('/packages?type=latihan')
  const starter = usePackageStarter('latihan')
  const [sel, setSel] = useState<{ sub: PracticeSubcategoryDTO; minutes: number } | null>(null)
  const { start, busy } = useStartAttempt()
  if (!category) return <Navigate to="/latihan" replace />

  const packages = (pk.data ?? []).filter((p) => p.composition[category] > 0)

  return (
    <>
      <Crumbs items={[{ label: 'Latihan', to: '/latihan' }, { label: category }]} />
      <CategoryBanner category={category} />

      <h3 className="mb-3 font-bold text-navy-900">Latihan per subkategori</h3>
      {subs.loading ? (
        <PageLoader />
      ) : subs.error ? (
        <ErrorBox message={subs.error.message} onRetry={subs.reload} />
      ) : !subs.data?.length ? (
        <EmptyState title="Belum ada subkategori" body="Subkategori latihan sedang disiapkan." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {subs.data.map((s) => (
            <SubcategoryCard key={s.id} sub={s} onStart={(minutes) => setSel({ sub: s, minutes })} />
          ))}
        </div>
      )}

      <div className="mt-6">
        <CustomBuilder lockCat={category} key={category} />
      </div>

      {packages.length > 0 && (
        <>
          <h3 className="mb-3 mt-6 font-bold text-navy-900">Paket latihan {category}</h3>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {packages.map((p) => (
              <PackageCard key={p.id} p={p} onStart={() => starter.open(p)} />
            ))}
          </div>
        </>
      )}

      {sel && (
        <StartDialog
          open
          onClose={() => setSel(null)}
          title={`Latihan ${category} · ${sel.sub.name}`}
          busy={busy}
          defaultMode="belajar"
          summary={
            <>
              <b>{sel.sub.questionCount} soal</b> · {sel.minutes} menit.
            </>
          }
          onStart={(mode) => start({ source: 'custom', subcategoryId: sel.sub.id, durationMin: sel.minutes, mode }, 'latihan')}
        />
      )}
      {starter.dialog}
    </>
  )
}

/** Kartu satu subkategori: jumlah soal + timer naik-turun (1 … jumlah soal + 10 menit). */
function SubcategoryCard({ sub, onStart }: { sub: PracticeSubcategoryDTO; onStart: (minutes: number) => void }) {
  const t = CATEGORY_THEME[sub.category]
  const n = sub.questionCount
  const maxMin = n + 10
  const [minutes, setMinutes] = useState(Math.max(1, n))
  const step = (d: number) => setMinutes((m) => Math.min(maxMin, Math.max(1, m + d)))

  return (
    <div className={cn('flex flex-col rounded-3xl bg-gradient-to-br p-4 ring-1', t.soft)}>
      <div className="flex items-start justify-between gap-2">
        <p className="font-bold leading-snug text-navy-900">{sub.name}</p>
        <span className={cn('chip shrink-0', t.chip)}>{n} soal</span>
      </div>
      {sub.lockedCount > 0 && (
        <p className="mt-1 flex items-center gap-1 text-xs text-amber-700">
          <Lock className="h-3 w-3" /> +{sub.lockedCount} soal Premium
        </p>
      )}
      {n > 0 ? (
        <>
          <div className="mt-4 flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Timer className="h-4 w-4" /> Timer
            </span>
            <div className="flex items-center gap-1 rounded-xl bg-white p-1 ring-1 ring-slate-200">
              <button type="button" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30" onClick={() => step(-1)} disabled={minutes <= 1} aria-label="Kurangi menit">
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-20 text-center text-sm font-bold tabular-nums text-navy-900">{minutes} menit</span>
              <button type="button" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30" onClick={() => step(1)} disabled={minutes >= maxMin} aria-label="Tambah menit">
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
          <p className="mt-1 text-right text-[11px] text-slate-400">Maks. {maxMin} menit</p>
          <button className="btn-navy mt-auto h-10 w-full" onClick={() => onStart(minutes)}>
            <PlayCircle className="h-4 w-4" /> Mulai
          </button>
        </>
      ) : sub.lockedCount > 0 ? (
        <Link to="/premium" className="btn-outline mt-auto h-10 w-full text-amber-700">
          <Lock className="h-4 w-4" /> Khusus Premium
        </Link>
      ) : (
        <p className="mt-auto pt-4 text-center text-sm text-slate-400">Belum ada soal</p>
      )}
    </div>
  )
}

// ───────── /latihan/:paketId ─────────
export function PackageDetailPage() {
  const { paketId } = useParams()
  const { data, loading } = useApi<PackageSummaryDTO[]>('/packages?type=latihan')
  const starter = usePackageStarter('latihan')
  const p = data?.find((x) => x.id === paketId)
  if (loading) return <PageLoader />
  if (!p) return <EmptyState title="Paket tidak ditemukan" action={<Link to="/latihan" className="btn-navy">Kembali</Link>} />
  return (
    <>
      <div className="mb-4">
        <BackButton to="/latihan" />
      </div>
      <div className="card p-6">
        <div className="flex flex-wrap items-center gap-2">
          <AccessBadge premium={p.premium} />
          {CATEGORIES.filter((k) => p.composition[k]).map((k) => (
            <Badge key={k} tone={catTone[k]}>
              {k} {p.composition[k]} soal
            </Badge>
          ))}
        </div>
        <h1 className="mt-3 text-2xl font-extrabold text-navy-900">{p.name}</h1>
        <p className="mt-1 text-slate-600">{p.description}</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs text-slate-500">Jumlah soal</p>
            <p className="text-xl font-bold text-navy-900">{p.questionCount}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs text-slate-500">Durasi</p>
            <p className="text-xl font-bold text-navy-900">{p.durationMin ? `${p.durationMin} menit` : 'Bebas'}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs text-slate-500">Skor terakhir</p>
            <p className="text-xl font-bold text-navy-900">{p.lastScore ? `${p.lastScore.total}/${p.lastScore.maxTotal}` : '—'}</p>
          </div>
        </div>
        <div className="mt-6">
          {p.locked ? (
            <PremiumLock title="Paket Premium" />
          ) : p.inProgressAttemptId ? (
            <Link to={examPath(p.inProgressAttemptId, 'latihan')} className="btn-primary h-12">
              <PlayCircle className="h-4 w-4" /> Lanjutkan pengerjaan
            </Link>
          ) : (
            <button className="btn-primary h-12" onClick={() => starter.open(p)}>
              <PlayCircle className="h-4 w-4" /> {p.lastScore ? 'Ulangi paket' : 'Mulai latihan'}
            </button>
          )}
        </div>
      </div>
      {starter.dialog}
    </>
  )
}

// ───────── /tryout ─────────
export function TryoutPage() {
  const { me } = useAuth()
  const pk = useApi<PackageSummaryDTO[]>('/packages?type=tryout')
  const cfg = useApi<{ config: ScoringConfig; available: Record<Category, number> }>('/scoring-config/active')
  const starter = usePackageStarter('tryout')
  const [catOpen, setCatOpen] = useState(false)
  const { start, busy } = useStartAttempt()

  const c = cfg.data?.config
  const av = cfg.data?.available
  const avTotal = av ? av.TWK + av.TIU + av.TKP : 0
  const offTotal = c ? c.composition.TWK + c.composition.TIU + c.composition.TKP : 0
  // Sama persis dengan server: durasi resmi (detik) × proporsi jumlah soal.
  const scaledSec = c ? Math.round((c.durationMin * 60 * avTotal) / Math.max(1, offTotal)) : 0
  const scaledDur = `${Math.floor(scaledSec / 60)} menit${scaledSec % 60 ? ` ${scaledSec % 60} detik` : ''}`

  return (
    <>
      <PageHeader title="Tryout" subtitle="Simulasi CAT SKD dengan timer dan scoring resmi yang dapat dikonfigurasi." />

      {/* Simulasi CAT */}
      {c && av && (
        <div className="relative mb-6 overflow-hidden rounded-3xl bg-navy-900 p-6 text-white">
          <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-amber-500/20 blur-3xl" />
          <div className="relative">
            <Badge className="bg-white/10 text-amber-300">
              <Timer className="h-3 w-3" /> Simulasi CAT
            </Badge>
            <h2 className="mt-2 text-xl font-extrabold">{c.label}</h2>
            <p className="mt-1 max-w-xl text-sm text-navy-200">
              Komposisi resmi {c.composition.TWK}/{c.composition.TIU}/{c.composition.TKP} soal · {c.durationMin} menit · ambang batas TWK {c.passing.TWK}, TIU {c.passing.TIU}, TKP {c.passing.TKP}, total {c.passing.total}.
            </p>
            <div className="mt-4 grid max-w-md grid-cols-3 gap-2">
              {CATEGORIES.map((k) => (
                <div key={k} className="rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
                  <p className="text-xs text-navy-200">{k}</p>
                  <p className="text-lg font-bold">
                    {av[k]}
                    <span className="text-xs font-medium text-navy-300">/{c.composition[k]}</span>
                  </p>
                </div>
              ))}
            </div>
            {avTotal < offTotal && (
              <p className="mt-3 max-w-xl text-xs text-amber-200">
                Prototipe: bank soal {me?.premium.active ? '' : 'gratis '}baru {avTotal} soal, jadi durasi diskalakan menjadi {scaledDur} dan ambang batas proporsional.
              </p>
            )}
            <button className="btn-primary mt-5 h-12" onClick={() => setCatOpen(true)}>
              <PlayCircle className="h-4 w-4" /> Mulai simulasi
            </button>
          </div>
        </div>
      )}

      <h3 className="mb-3 font-bold text-navy-900">Paket tryout</h3>
      {pk.loading ? (
        <PageLoader />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {pk.data?.map((p) => (
            <PackageCard key={p.id} p={p} onStart={() => starter.open(p)} />
          ))}
        </div>
      )}

      <div className="mt-6">
        <CustomBuilder asTryout />
      </div>

      {!me?.premium.active && (
        <div className="card mt-6 flex items-center gap-3 border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <Crown className="h-5 w-5 shrink-0" /> Akun free memakai bank soal gratis. Upgrade untuk seluruh tryout dan pembahasan.
          <Link to="/premium" className="btn-primary ml-auto shrink-0">
            Upgrade
          </Link>
        </div>
      )}

      <StartDialog
        open={catOpen}
        onClose={() => setCatOpen(false)}
        title="Simulasi CAT SKD"
        busy={busy}
        summary={
          <>
            <b>{avTotal} soal</b> · {scaledDur}. Hanya simulasi dalam <b>mode ujian tanpa jeda</b> yang dihitung untuk ranking.
          </>
        }
        onStart={(mode) => start({ source: 'cat', mode }, 'tryout-cat')}
      />
      {starter.dialog}
    </>
  )
}
