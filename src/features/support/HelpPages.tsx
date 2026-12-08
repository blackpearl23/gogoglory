import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ChevronDown, Search } from 'lucide-react'
import type { LegalDocDTO, LegalType } from '../../contracts/types'
import { FAQ_CATEGORIES } from '../../contracts/types'
import { useApi } from '../../shared/api/hooks'
import { ErrorBox, Logo, Markdown, PageLoader } from '../../shared/ui'
import { cn, fmtDate } from '../../shared/lib/utils'
import { useAuth } from '../auth/AuthProvider'
import { useSupportInfo, WhatsAppButton } from './support'

/** Kerangka halaman publik (bisa dibuka tanpa login, nyaman di layar 375 px). */
export function PublicShell({ children }: { children: ReactNode }) {
  const { me } = useAuth()
  const back = me ? (me.role === 'admin' ? '/admin' : '/akun') : '/'
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Link to={me ? '/dashboard' : '/'}>
            <Logo />
          </Link>
          <Link to={back} className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-navy-800">
            <ArrowLeft className="h-4 w-4" /> {me ? 'Kembali' : 'Beranda'}
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
      <footer className="mx-auto max-w-3xl px-4 pb-10 text-xs text-slate-500">
        <div className="flex flex-wrap gap-4 border-t border-slate-200 pt-4">
          <Link to="/bantuan" className="hover:underline">Bantuan</Link>
          <Link to="/privasi" className="hover:underline">Kebijakan Privasi</Link>
          <Link to="/syarat" className="hover:underline">Syarat & Ketentuan</Link>
          <span className="ml-auto">© 2026 GoGoGlory</span>
        </div>
      </footer>
    </div>
  )
}

export function HelpPage() {
  const { me } = useAuth()
  const { info, error } = useSupportInfo()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string>('Semua')
  const [open, setOpen] = useState<string | null>(null)
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (info?.faqs ?? []).filter((f) => (cat === 'Semua' || f.category === cat) && (!needle || (f.question + ' ' + f.answer).toLowerCase().includes(needle)))
  }, [info, q, cat])

  return (
    <PublicShell>
      <h1 className="text-2xl font-extrabold text-navy-900">Bantuan</h1>
      <p className="mt-1 text-sm text-slate-500">Cari jawaban cepat, atau chat admin bila masih bingung.</p>

      <div className="card mt-5 p-4">
        <p className="font-bold text-navy-900">Chat admin</p>
        <p className="mb-3 mt-0.5 text-sm text-slate-500">Pesan otomatis berisi email akunmu, jadi admin tidak perlu bertanya ulang.</p>
        <WhatsAppButton context={{ kind: 'umum', email: me?.email }} />
      </div>

      <div className="relative mt-5">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input className="input pl-9" placeholder="Cari pertanyaan…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari FAQ" />
      </div>
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {['Semua', ...FAQ_CATEGORIES].map((c) => (
          <button key={c} onClick={() => setCat(c)} className={cn('shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold', cat === c ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200')}>
            {c}
          </button>
        ))}
      </div>

      {error && !info ? (
        <div className="mt-4">
          <ErrorBox message="FAQ belum bisa dimuat. Periksa koneksi lalu coba lagi." />
        </div>
      ) : !info ? (
        <div className="mt-4">
          <PageLoader />
        </div>
      ) : (
        <div className="card mt-4 divide-y divide-slate-100">
          {list.map((f) => (
            <div key={f.id}>
              <button className="flex w-full items-center gap-3 px-4 py-3.5 text-left" onClick={() => setOpen(open === f.id ? null : f.id)} aria-expanded={open === f.id}>
                <span className="flex-1 text-sm font-semibold text-slate-800">{f.question}</span>
                <ChevronDown className={cn('h-4 w-4 shrink-0 text-slate-400 transition', open === f.id && 'rotate-180')} />
              </button>
              {open === f.id && (
                <div className="px-4 pb-4 text-sm">
                  <Markdown source={f.answer} />
                </div>
              )}
            </div>
          ))}
          {!list.length && <p className="px-4 py-8 text-center text-sm text-slate-500">Tidak ada FAQ yang cocok. Coba kata lain atau chat admin.</p>}
        </div>
      )}
    </PublicShell>
  )
}

export function LegalPage({ type }: { type: LegalType }) {
  const { data, loading, error, reload } = useApi<LegalDocDTO>(`/legal/${type}`)
  useEffect(() => {
    document.title = `${type === 'privacy' ? 'Kebijakan Privasi' : 'Syarat & Ketentuan'} · GoGoGlory`
  }, [type])
  return (
    <PublicShell>
      <div className="mb-4 flex gap-2 text-sm">
        <Link to="/privasi" className={cn('rounded-full px-3 py-1.5 font-semibold', type === 'privacy' ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200')}>
          Kebijakan Privasi
        </Link>
        <Link to="/syarat" className={cn('rounded-full px-3 py-1.5 font-semibold', type === 'terms' ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200')}>
          Syarat & Ketentuan
        </Link>
      </div>
      {loading ? (
        <PageLoader />
      ) : error || !data ? (
        <ErrorBox message={error?.message ?? 'Dokumen tidak ditemukan.'} onRetry={reload} />
      ) : (
        <article className="card p-5 sm:p-8">
          <p className="mb-2 text-xs text-slate-500">
            Versi {data.version} · berlaku sejak {fmtDate(data.effectiveAt)}
          </p>
          <Markdown source={data.content} />
        </article>
      )}
    </PublicShell>
  )
}
