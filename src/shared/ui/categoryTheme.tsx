import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ChevronRight } from 'lucide-react'
import type { MaterialCategory } from '../../contracts/types'
import { cn } from '../lib/utils'

/**
 * Tema visual per kategori materi: warna kartu + ilustrasi latar (SVG inline, tanpa aset eksternal).
 * Ilustrasi digambar di viewBox 0 0 200 160 dan diletakkan di sisi kanan kartu.
 */
export interface CategoryTheme {
  name: string
  tagline: string
  /** Latar kartu (gradien). */
  bg: string
  /** Warna teks judul di atas latar. */
  text: string
  /** Warna teks sekunder di atas latar. */
  muted: string
  /** Warna aksen di area putih bawah kartu (jumlah materi, panah). */
  accent: string
  /** Chip kecil (badge kategori) di kartu daftar materi. */
  chip: string
  /** Latar halus untuk kartu turunan (Materi / Quick Win). */
  soft: string
  art: ReactNode
}

const Wave = ({ fill = '#fff' }: { fill?: string }) => (
  <svg className="absolute inset-x-0 bottom-0 h-16 w-full" viewBox="0 0 400 64" preserveAspectRatio="none" aria-hidden>
    <path d="M0 30 C 80 0, 160 56, 240 26 S 360 8, 400 22 L400 64 L0 64 Z" fill={fill} />
  </svg>
)

/** Garuda bergaya geometris: sayap mengembang, perisai berbintang. */
function GarudaArt() {
  const feathers = Array.from({ length: 7 }, (_, i) => i)
  return (
    <svg viewBox="0 0 200 160" className="h-full w-full" aria-hidden>
      <g transform="translate(100 78)" fill="#fcd34d">
        {feathers.map((i) => (
          <g key={i}>
            <rect x={-6} y={-70} width={12} height={58 - i * 3} rx={6} transform={`rotate(${-28 - i * 9}) translate(0 4)`} opacity={0.95 - i * 0.06} />
            <rect x={-6} y={-70} width={12} height={58 - i * 3} rx={6} transform={`rotate(${28 + i * 9}) translate(0 4)`} opacity={0.95 - i * 0.06} />
          </g>
        ))}
        {/* ekor */}
        {[-16, 0, 16].map((r) => (
          <rect key={r} x={-5} y={18} width={10} height={40} rx={5} transform={`rotate(${r})`} opacity={0.85} />
        ))}
        {/* kepala */}
        <circle cx={0} cy={-46} r={11} />
        <path d="M8 -48 L20 -43 L8 -40 Z" />
        {/* perisai */}
        <path d="M-22 -30 H22 V2 C22 18 0 26 0 26 C0 26 -22 18 -22 2 Z" fill="#fff" stroke="#fcd34d" strokeWidth={3} />
        <path d="M-22 -2 H22 V2 C22 18 0 26 0 26 C0 26 -22 18 -22 2 Z" fill="#dc2626" opacity={0.9} />
        <path d="M0 -24 L4 -14 L14 -14 L6 -8 L9 2 L0 -4 L-9 2 L-6 -8 L-14 -14 L-4 -14 Z" fill="#facc15" />
      </g>
    </svg>
  )
}

/** Kalkulator + rumus-rumus melayang. */
function CalculatorArt() {
  return (
    <svg viewBox="0 0 200 160" className="h-full w-full" aria-hidden>
      <g fontFamily="ui-monospace, monospace" fontWeight={700} fill="#78350f" opacity={0.35}>
        <text x={8} y={30} fontSize={16}>a²+b²=c²</text>
        <text x={14} y={120} fontSize={20}>π</text>
        <text x={46} y={146} fontSize={14}>2, 4, 8, 16, ?</text>
        <text x={150} y={22} fontSize={18}>Σ</text>
        <text x={4} y={78} fontSize={15}>x = ?</text>
        <text x={168} y={150} fontSize={16}>%</text>
      </g>
      <g transform="translate(92 26) rotate(12)">
        <rect width={78} height={108} rx={12} fill="#1e293b" />
        <rect x={8} y={9} width={62} height={24} rx={5} fill="#d9f99d" />
        <text x={64} y={27} fontSize={14} fontFamily="ui-monospace, monospace" fontWeight={700} fill="#365314" textAnchor="end">
          311
        </text>
        {Array.from({ length: 12 }, (_, i) => (
          <rect
            key={i}
            x={8 + (i % 4) * 16}
            y={42 + Math.floor(i / 4) * 20}
            width={13}
            height={15}
            rx={4}
            fill={i % 4 === 3 ? '#f59e0b' : '#475569'}
          />
        ))}
      </g>
    </svg>
  )
}

/** Dua sosok bergandengan, gelembung bicara, dan hati: karakter & pelayanan. */
function PeopleArt() {
  return (
    <svg viewBox="0 0 200 160" className="h-full w-full" aria-hidden>
      <g fill="#ecfdf5">
        <circle cx={92} cy={58} r={16} />
        <path d="M64 132 C64 100 76 82 92 82 C108 82 120 100 120 132 Z" />
        <circle cx={146} cy={64} r={14} opacity={0.85} />
        <path d="M122 132 C122 104 132 88 146 88 C160 88 170 104 170 132 Z" opacity={0.85} />
        <path d="M112 106 Q124 98 132 108" stroke="#ecfdf5" strokeWidth={7} strokeLinecap="round" fill="none" />
      </g>
      <g transform="translate(26 18)">
        <rect width={48} height={32} rx={10} fill="#fff" opacity={0.95} />
        <path d="M14 30 L10 42 L24 31 Z" fill="#fff" opacity={0.95} />
        <circle cx={14} cy={16} r={3} fill="#059669" />
        <circle cx={24} cy={16} r={3} fill="#059669" />
        <circle cx={34} cy={16} r={3} fill="#059669" />
      </g>
      <path
        d="M168 22 C168 14 178 12 180 20 C182 12 192 14 192 22 C192 32 180 38 180 38 C180 38 168 32 168 22 Z"
        fill="#fda4af"
      />
      <g fill="#fff" opacity={0.6} fontWeight={800} fontSize={13} fontFamily="ui-sans-serif, system-ui">
        <text x={14} y={146}>★★★★★</text>
      </g>
    </svg>
  )
}

/** Tas kerja + gedung instansi. */
function OfficeArt() {
  return (
    <svg viewBox="0 0 200 160" className="h-full w-full" aria-hidden>
      <g fill="#c7d2fe" opacity={0.35}>
        <path d="M70 52 L130 24 L190 52 Z" />
        <rect x={74} y={56} width={112} height={8} />
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={i} x={82 + i * 22} y={68} width={9} height={56} rx={2} />
        ))}
        <rect x={70} y={126} width={120} height={10} />
      </g>
      <g transform="translate(36 70)">
        <rect x={22} y={-14} width={36} height={18} rx={6} fill="none" stroke="#fde68a" strokeWidth={6} />
        <rect width={80} height={58} rx={10} fill="#fbbf24" />
        <rect y={22} width={80} height={6} fill="#d97706" />
        <rect x={34} y={18} width={12} height={14} rx={3} fill="#fff7ed" />
      </g>
    </svg>
  )
}

/** Papan target + stopwatch: strategi & manajemen waktu. */
function StrategyArt() {
  return (
    <svg viewBox="0 0 200 160" className="h-full w-full" aria-hidden>
      <g transform="translate(118 74)">
        <circle r={52} fill="#fbbf24" opacity={0.18} />
        <circle r={40} fill="none" stroke="#fbbf24" strokeWidth={8} opacity={0.9} />
        <circle r={24} fill="none" stroke="#fff" strokeWidth={8} opacity={0.85} />
        <circle r={9} fill="#fbbf24" />
        <g transform="rotate(-38)">
          <rect x={4} y={-2.5} width={74} height={5} rx={2.5} fill="#fff" />
          <path d="M78 0 L92 -10 L88 0 L92 10 Z" fill="#fde68a" />
          <path d="M2 0 L12 -6 L12 6 Z" fill="#fff" />
        </g>
      </g>
      <g transform="translate(34 38)">
        <rect x={-5} y={-30} width={10} height={9} rx={2} fill="#cbd5e1" />
        <circle r={22} fill="#fff" />
        <circle r={17} fill="none" stroke="#0c1d45" strokeWidth={2} opacity={0.25} />
        <path d="M0 0 L0 -12 M0 0 L8 5" stroke="#0c1d45" strokeWidth={3} strokeLinecap="round" />
      </g>
      <g fill="#fff" opacity={0.35} fontWeight={800} fontFamily="ui-monospace, monospace" fontSize={13}>
        <text x={6} y={148}>100:00</text>
      </g>
    </svg>
  )
}

export const CATEGORY_THEME: Record<MaterialCategory, CategoryTheme> = {
  TWK: {
    name: 'Tes Wawasan Kebangsaan',
    tagline: 'Pancasila, UUD 1945, NKRI, Bhinneka Tunggal Ika',
    bg: 'bg-gradient-to-br from-red-600 via-red-600 to-rose-700',
    text: 'text-white',
    muted: 'text-red-100',
    accent: 'text-red-600',
    chip: 'bg-red-100 text-red-700',
    soft: 'from-red-50 to-white ring-red-100',
    art: <GarudaArt />,
  },
  TIU: {
    name: 'Tes Intelegensia Umum',
    tagline: 'Verbal, numerik, deret, logika, dan figural',
    bg: 'bg-gradient-to-br from-amber-300 via-yellow-300 to-amber-400',
    text: 'text-navy-950',
    muted: 'text-amber-900/80',
    accent: 'text-amber-600',
    chip: 'bg-amber-100 text-amber-800',
    soft: 'from-amber-50 to-white ring-amber-100',
    art: <CalculatorArt />,
  },
  TKP: {
    name: 'Tes Karakteristik Pribadi',
    tagline: 'Pelayanan publik, jejaring kerja, profesionalisme',
    bg: 'bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700',
    text: 'text-white',
    muted: 'text-emerald-50',
    accent: 'text-emerald-600',
    chip: 'bg-emerald-100 text-emerald-700',
    soft: 'from-emerald-50 to-white ring-emerald-100',
    art: <PeopleArt />,
  },
  SKB: {
    name: 'Seleksi Kompetensi Bidang',
    tagline: 'Materi sesuai formasi dan instansi',
    bg: 'bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-800',
    text: 'text-white',
    muted: 'text-indigo-100',
    accent: 'text-indigo-600',
    chip: 'bg-indigo-100 text-indigo-700',
    soft: 'from-indigo-50 to-white ring-indigo-100',
    art: <OfficeArt />,
  },
  Strategi: {
    name: 'Strategi & Tips Lulus',
    tagline: 'Manajemen waktu, cara menjawab, persiapan ujian',
    bg: 'bg-gradient-to-br from-navy-950 via-navy-900 to-navy-700',
    text: 'text-white',
    muted: 'text-navy-100',
    accent: 'text-navy-800',
    chip: 'bg-navy-100 text-navy-800',
    soft: 'from-navy-50 to-white ring-navy-100',
    art: <StrategyArt />,
  },
}


/** Kartu kategori besar bergambar (dipakai menu Materi & Latihan). */
export function CategoryCard({ category, to, footer }: { category: MaterialCategory; to: string; footer: ReactNode }) {
  const t = CATEGORY_THEME[category]
  return (
    <Link
      to={to}
      className={cn('group relative block h-52 overflow-hidden rounded-3xl shadow-sm ring-1 ring-black/5 transition hover:-translate-y-1 hover:shadow-xl', t.bg)}
    >
      <div className="pointer-events-none absolute -right-4 top-0 h-[85%] w-[62%] transition duration-500 group-hover:scale-105">{t.art}</div>
      <div className="relative z-10 max-w-[62%] p-5">
        <p className={cn('text-3xl font-black tracking-tight', t.text)}>{category}</p>
        <p className={cn('mt-0.5 text-sm font-bold leading-snug', t.text)}>{t.name}</p>
        <p className={cn('mt-1.5 text-xs leading-snug', t.muted)}>{t.tagline}</p>
      </div>
      <Wave />
      <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-2 px-5 pb-3.5">
        {/* Latar putih sendiri: di layar sempit lengkung gelombang bisa naik melewati baris teks. */}
        <span className="min-w-0 truncate whitespace-nowrap rounded-full bg-white px-2.5 py-1 text-xs shadow-sm ring-1 ring-black/5 sm:text-sm">{footer}</span>
        <span className={cn('flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 transition group-hover:translate-x-0.5', t.accent)}>
          <ArrowRight className="h-4 w-4" />
        </span>
      </div>
    </Link>
  )
}

/** Banner kategori di atas halaman turunan, memakai tema yang sama dengan kartunya. */
export function CategoryBanner({ category, subtitle }: { category: MaterialCategory; subtitle?: string }) {
  const t = CATEGORY_THEME[category]
  return (
    <div className={cn('relative mb-5 h-32 overflow-hidden rounded-3xl', t.bg)}>
      <div className="pointer-events-none absolute -right-2 top-0 h-full w-56 opacity-90 sm:w-72">{t.art}</div>
      <div className="relative z-10 p-5 sm:p-6">
        <p className={cn('text-2xl font-black sm:text-3xl', t.text)}>{subtitle ? `${category} · ${subtitle}` : category}</p>
        <p className={cn('mt-1 text-sm font-semibold', t.muted)}>{t.name}</p>
      </div>
    </div>
  )
}

export function BackButton({ to, label = 'Kembali' }: { to: string; label?: string }) {
  return (
    <Link to={to} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50 hover:text-navy-900">
      <ArrowLeft className="h-4 w-4" /> {label}
    </Link>
  )
}

/** Tombol kembali ke halaman induk + breadcrumb. Tombol mengarah ke item breadcrumb bertautan terakhir. */
export function Crumbs({ items }: { items: { label: string; to?: string }[] }) {
  const parent = [...items].reverse().find((it) => it.to)
  return (
    <div className="mb-3 flex flex-wrap items-center gap-3">
      {parent?.to && <BackButton to={parent.to} />}
      <nav className="flex flex-wrap items-center gap-1 text-sm text-slate-500">
        {items.map((it, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-slate-300" />}
            {it.to ? (
              <Link to={it.to} className="font-semibold hover:text-navy-800">
                {it.label}
              </Link>
            ) : (
              <span className="font-semibold text-navy-900">{it.label}</span>
            )}
          </span>
        ))}
      </nav>
    </div>
  )
}
