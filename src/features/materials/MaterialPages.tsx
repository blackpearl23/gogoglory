import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowRight, BookOpen, Clock, Hourglass, Lock, Zap } from 'lucide-react'
import type { MaterialCategory, MaterialDTO, MaterialSummaryDTO, MaterialTrack } from '../../contracts/types'
import { MATERIAL_CATEGORIES, MATERIAL_TRACKS, isStructuredCategory, subcategoryLabel } from '../../contracts/types'
import { useApi } from '../../shared/api/hooks'
import { AccessBadge, Badge, EmptyState, ErrorBox, Markdown, PageHeader, PageLoader, PremiumLock } from '../../shared/ui'
import { cn } from '../../shared/lib/utils'
import { BackButton, CATEGORY_THEME, CategoryBanner, CategoryCard, Crumbs } from '../../shared/ui/categoryTheme'

// ───────── URL helpers ─────────
const catSlug = (c: MaterialCategory) => c.toLowerCase()
const catFromSlug = (s?: string) => MATERIAL_CATEGORIES.find((c) => catSlug(c) === s)
const trackSlug = (t: MaterialTrack) => t.replace('_', '-')
const trackFromSlug = (s?: string) => MATERIAL_TRACKS.find((t) => trackSlug(t.id) === s)
const categoryPath = (c: MaterialCategory) => `/materi/kategori/${catSlug(c)}`
const trackPath = (c: MaterialCategory, t: MaterialTrack) => `${categoryPath(c)}/${trackSlug(t)}`

const TRACK_INFO: Record<MaterialTrack, { icon: typeof BookOpen; body: string }> = {
  materi: { icon: BookOpen, body: 'Pembahasan konsep lengkap per tema, dari dasar sampai pola soal.' },
  quick_win: { icon: Zap, body: 'Ringkasan, hafalan, dan trik cepat untuk poin yang sering keluar.' },
}

function useMaterials() {
  return useApi<MaterialSummaryDTO[]>('/materials')
}

// ───────── 1. Beranda materi: 5 kartu kategori ─────────
export function MaterialListPage() {
  const { data, loading, error, reload } = useMaterials()
  if (loading) return <PageLoader />
  if (error) return <ErrorBox message={error.message} onRetry={reload} />
  const count = (c: MaterialCategory) => (data ?? []).filter((m) => m.category === c).length

  return (
    <>
      <PageHeader title="Materi belajar" subtitle="Pilih kelompok materi yang ingin kamu pelajari." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {MATERIAL_CATEGORIES.map((c) => (
          <CategoryCard
            key={c}
            category={c}
            to={categoryPath(c)}
            footer={
              c === 'SKB' ? (
                <span className="font-bold text-indigo-700">Segera hadir</span>
              ) : (
                <span className={cn('font-bold', CATEGORY_THEME[c].accent)}>{count(c)} materi</span>
              )
            }
          />
        ))}
      </div>
    </>
  )
}

// ───────── 2. Halaman kategori ─────────
export function MaterialCategoryPage() {
  const { cat } = useParams()
  const category = catFromSlug(cat)
  const { data, loading, error, reload } = useMaterials()
  if (!category) return <Navigate to="/materi" replace />
  const crumbs = [{ label: 'Materi', to: '/materi' }, { label: category }]

  // SKB: belum dibuka.
  if (category === 'SKB') {
    return (
      <>
        <Crumbs items={crumbs} />
        <CategoryBanner category={category} />
        <div className="card flex flex-col items-center px-6 py-14 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700">
            <Hourglass className="h-7 w-7" />
          </span>
          <p className="mt-4 text-lg font-extrabold text-navy-900">Materi SKB segera hadir</p>
          <p className="mt-1 max-w-md text-sm text-slate-500">
            Kami sedang menyusun materi SKB per formasi dan instansi. Sambil menunggu, perkuat dulu persiapan SKD-mu.
          </p>
          <Link to="/materi" className="btn-navy mt-5">
            Kembali ke materi SKD
          </Link>
        </div>
      </>
    )
  }

  if (loading) return <PageLoader />
  if (error) return <ErrorBox message={error.message} onRetry={reload} />
  const inCat = (data ?? []).filter((m) => m.category === category)

  // Strategi: langsung daftar semua materi, tanpa pengelompokan.
  if (!isStructuredCategory(category)) {
    return (
      <>
        <Crumbs items={crumbs} />
        <CategoryBanner category={category} />
        <MaterialGrid list={inCat} />
      </>
    )
  }

  // TWK / TIU / TKP: pilih Materi atau Quick Win.
  const t = CATEGORY_THEME[category]
  return (
    <>
      <Crumbs items={crumbs} />
      <CategoryBanner category={category} />
      <div className="grid gap-4 sm:grid-cols-2">
        {MATERIAL_TRACKS.map((track) => {
          const info = TRACK_INFO[track.id]
          const Icon = info.icon
          const n = inCat.filter((m) => m.subcategory === track.id).length
          return (
            <Link
              key={track.id}
              to={trackPath(category, track.id)}
              className={cn('group relative flex items-start gap-4 overflow-hidden rounded-3xl bg-gradient-to-br p-5 ring-1 transition hover:-translate-y-0.5 hover:shadow-lg', t.soft)}
            >
              <span className={cn('flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm', t.bg)}>
                <Icon className={cn('h-7 w-7', t.text)} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-extrabold text-navy-900">{track.label}</p>
                <p className="mt-0.5 text-sm text-slate-500">{info.body}</p>
                <p className={cn('mt-3 text-sm font-bold', t.accent)}>{n} materi</p>
              </div>
              <ArrowRight className={cn('mt-1 h-5 w-5 shrink-0 transition group-hover:translate-x-1', t.accent)} />
            </Link>
          )
        })}
      </div>
    </>
  )
}

// ───────── 3. Daftar materi per subkategori (TWK/TIU/TKP) ─────────
export function MaterialTrackPage() {
  const { cat, track: trackParam } = useParams()
  const category = catFromSlug(cat)
  const track = trackFromSlug(trackParam)
  const { data, loading, error, reload } = useMaterials()
  if (!category || !isStructuredCategory(category)) return <Navigate to="/materi" replace />
  if (!track) return <Navigate to={categoryPath(category)} replace />

  return (
    <>
      <Crumbs items={[{ label: 'Materi', to: '/materi' }, { label: category, to: categoryPath(category) }, { label: track.label }]} />
      <CategoryBanner category={category} subtitle={track.label} />
      {loading ? (
        <PageLoader />
      ) : error ? (
        <ErrorBox message={error.message} onRetry={reload} />
      ) : (
        <MaterialGrid list={(data ?? []).filter((m) => m.category === category && m.subcategory === track.id)} />
      )}
    </>
  )
}

/** Grid kartu materi + filter tema (muncul bila ada lebih dari satu tema). */
function MaterialGrid({ list }: { list: MaterialSummaryDTO[] }) {
  const [theme, setTheme] = useState<string>('Semua')
  const themes = [...new Set(list.map((m) => m.theme).filter(Boolean))]
  const shown = list.filter((m) => theme === 'Semua' || m.theme === theme)

  if (!list.length) return <EmptyState title="Belum ada materi" body="Materi di bagian ini sedang disiapkan." />
  return (
    <>
      {themes.length > 1 && (
        <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
          {['Semua', ...themes].map((c) => (
            <button key={c} onClick={() => setTheme(c)} className={cn('min-h-9 shrink-0 rounded-full px-3.5 text-sm font-semibold', theme === c ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200')}>
              {c}
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((m) => (
          <MaterialCard key={m.id} m={m} />
        ))}
      </div>
    </>
  )
}

function MaterialCard({ m }: { m: MaterialSummaryDTO }) {
  const t = CATEGORY_THEME[m.category]
  return (
    <Link to={`/materi/${m.slug}`} className="card group flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-center justify-between gap-2">
        <span className={cn('chip truncate', t.chip)}>{m.theme || subcategoryLabel(m.category, m.subcategory) || m.category}</span>
        {m.locked ? <Lock className="h-4 w-4 shrink-0 text-amber-600" /> : <AccessBadge premium={m.premium} />}
      </div>
      <p className="mt-3 font-bold leading-snug text-navy-900 group-hover:underline">{m.title}</p>
      <div className="mt-auto flex items-center gap-3 pt-4 text-xs text-slate-500">
        <span>{m.level}</span>
        <span className="ml-auto flex items-center gap-1">
          <Clock className="h-3.5 w-3.5" /> {m.readMinutes} mnt
        </span>
      </div>
    </Link>
  )
}

// ───────── 4. Detail materi ─────────
export function MaterialDetailPage() {
  const { slug } = useParams()
  const { data: m, loading, error, reload } = useApi<MaterialDTO>(`/materials/${slug}`)
  if (loading) return <PageLoader />
  if (error || !m) return <ErrorBox message={error?.message ?? 'Materi tidak ditemukan.'} onRetry={reload} notFound={!error || error.status === 404} back={{ to: '/materi', label: 'Kembali ke materi' }} />

  const track = isStructuredCategory(m.category) ? MATERIAL_TRACKS.find((x) => x.id === m.subcategory) : undefined
  const back = track ? { to: trackPath(m.category, track.id), label: `${m.category} · ${track.label}` } : { to: categoryPath(m.category), label: m.category }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4">
        <BackButton to={back.to} label={`Kembali ke ${back.label}`} />
      </div>
      <article className="card p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn('chip', CATEGORY_THEME[m.category].chip)}>{m.category}</span>
          {m.subcategory && <Badge>{subcategoryLabel(m.category, m.subcategory)}</Badge>}
          {m.theme && <Badge>{m.theme}</Badge>}
          <Badge>{m.level}</Badge>
          <AccessBadge premium={m.premium} />
        </div>
        <h1 className="mt-3 text-2xl font-extrabold leading-tight text-navy-900 sm:text-3xl">{m.title}</h1>
        <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-500">
          <BookOpen className="h-4 w-4" /> {m.readMinutes} menit baca
        </p>
        <div className={cn('mt-4 border-t border-slate-100 pt-2', m.locked && 'relative max-h-72 overflow-hidden')}>
          <Markdown source={m.content} />
          {m.locked && <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-white to-transparent" />}
        </div>
        {m.locked ? (
          <div className="mt-4">
            <PremiumLock title="Lanjutkan membaca dengan Premium" />
          </div>
        ) : (
          <p className="mt-6 border-t border-slate-100 pt-4 text-xs text-slate-500">Sumber: {m.source}</p>
        )}
      </article>
      {!m.locked && ['TWK', 'TIU', 'TKP'].includes(m.category) && (
        <Link to={`/latihan?kategori=${m.category}`} className="btn-primary mt-4 h-12 w-full">
          Latihan soal {m.category} sekarang
        </Link>
      )}
    </div>
  )
}
