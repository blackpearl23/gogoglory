import { NavLink, Navigate, Route, Routes, Link } from 'react-router-dom'
import { BarChart3, CreditCard, FileQuestion, FileText, Flag, Image, LifeBuoy, LogOut, Megaphone, Package, Scale, Settings2, Crown, Users, ExternalLink } from 'lucide-react'
import type { AdminStatsDTO } from '../../contracts/types'
import { useApi } from '../../shared/api/hooks'
import { ErrorBox, Logo, PageHeader, PageLoader, StatCard } from '../../shared/ui'
import { cn, rupiah } from '../../shared/lib/utils'
import { useAuth } from '../auth/AuthProvider'
import { QuestionsAdmin } from './QuestionsAdmin'
import { MaterialsAdmin, PackagesAdmin } from './ContentAdmin'
import { TransactionsAdmin, UsersAdmin } from './UsersTxAdmin'
import { AnnouncementsAdmin, ConfigAdmin } from './ConfigAdmin'
import { ReportsAdmin } from './ReportsAdmin'
import { PlansAdmin } from './PlansAdmin'
import { ImportAdmin, MediaAdmin } from './ImportAdmin'
import { FunnelPanel, LegalAdmin, SupportAdmin } from './SupportLegalAdmin'

const NAV = [
  { to: '/admin', end: true, label: 'Ringkasan', icon: BarChart3 },
  { to: '/admin/soal', label: 'Bank soal', icon: FileQuestion },
  { to: '/admin/laporan', label: 'Laporan', icon: Flag },
  { to: '/admin/media', label: 'Media', icon: Image },
  { to: '/admin/materi', label: 'Materi', icon: FileText },
  { to: '/admin/paket', label: 'Paket', icon: Package },
  { to: '/admin/pengguna', label: 'Pengguna', icon: Users },
  { to: '/admin/transaksi', label: 'Transaksi', icon: CreditCard },
  { to: '/admin/paket-premium', label: 'Paket Premium', icon: Crown },
  { to: '/admin/konfigurasi', label: 'Konfigurasi skor', icon: Settings2 },
  { to: '/admin/pengumuman', label: 'Pengumuman', icon: Megaphone },
  { to: '/admin/bantuan', label: 'Bantuan', icon: LifeBuoy },
  { to: '/admin/legal', label: 'Dokumen legal', icon: Scale },
]

export default function AdminApp() {
  const { me, logout } = useAuth()
  // Badge jumlah laporan baru di menu Laporan.
  const stats = useApi<AdminStatsDTO>('/admin/stats', { pollMs: 60_000 })
  const badge = (to: string) => (to === '/admin/laporan' && stats.data?.newReports ? stats.data.newReports : 0)
  return (
    <div className="min-h-screen bg-slate-50 lg:pl-60">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-navy-950 text-navy-100 lg:flex">
        <div className="px-5 py-5">
          <Logo light />
          <p className="mt-1 text-[11px] font-semibold uppercase tracking-widest text-amber-400">Admin</p>
        </div>
        <nav className="flex-1 space-y-0.5 px-3">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cn('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium', isActive ? 'bg-white/10 text-white' : 'hover:bg-white/5')}>
              <n.icon className="h-4 w-4" /> {n.label}
              {!!badge(n.to) && <span className="ml-auto rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">{badge(n.to)}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-1 border-t border-white/10 p-3 text-sm">
          <p className="px-3 py-1 text-xs text-navy-300">{me?.email}</p>
          <button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 hover:bg-white/5">
            <LogOut className="h-4 w-4" /> Keluar
          </button>
        </div>
      </aside>
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Logo />
          <button onClick={logout} className="btn-ghost h-9 px-3">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
        <div className="flex gap-1 overflow-x-auto px-3 pb-2">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cn('shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold', isActive ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-600')}>
              {n.label}
            </NavLink>
          ))}
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <Routes>
          <Route index element={<Overview />} />
          <Route path="soal" element={<QuestionsAdmin />} />
          <Route path="soal/impor" element={<ImportAdmin />} />
          <Route path="laporan" element={<ReportsAdmin />} />
          <Route path="media" element={<MediaAdmin />} />
          <Route path="bantuan" element={<SupportAdmin />} />
          <Route path="legal" element={<LegalAdmin />} />
          <Route path="materi" element={<MaterialsAdmin />} />
          <Route path="paket" element={<PackagesAdmin />} />
          <Route path="pengguna" element={<UsersAdmin />} />
          <Route path="transaksi" element={<TransactionsAdmin />} />
          <Route path="paket-premium" element={<PlansAdmin />} />
          <Route path="konfigurasi" element={<ConfigAdmin />} />
          <Route path="pengumuman" element={<AnnouncementsAdmin />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </main>
    </div>
  )
}

function Overview() {
  const { data: s, loading, error, reload } = useApi<AdminStatsDTO>('/admin/stats')
  if (loading) return <PageLoader />
  if (error || !s) return <ErrorBox message={error?.message ?? 'Gagal memuat'} onRetry={reload} />
  const max = Math.max(1, ...s.revenue7d.map((r) => r.amount))
  return (
    <>
      <PageHeader title="Ringkasan" subtitle="Kondisi platform hari ini." />
      {s.pendingManual > 0 && (
        <Link to="/admin/transaksi?status=Menunggu verifikasi manual" className="mb-5 flex items-center justify-between rounded-2xl bg-amber-100 px-4 py-3 text-sm font-semibold text-amber-900 hover:bg-amber-200">
          {s.pendingManual} transaksi menunggu verifikasi manual <ExternalLink className="h-4 w-4" />
        </Link>
      )}
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <Link to="/admin/laporan" className={`card flex items-center justify-between p-4 hover:bg-slate-50 ${s.newReports ? 'border-rose-200 bg-rose-50' : ''}`}>
          <span className="text-sm font-semibold text-slate-700">Laporan soal baru</span>
          <b className={s.newReports ? 'text-2xl text-rose-600' : 'text-2xl text-navy-900'}>{s.newReports}</b>
        </Link>
        <Link to="/admin/pengguna?filter=hapus" className="card flex items-center justify-between p-4 hover:bg-slate-50">
          <span className="text-sm font-semibold text-slate-700">Akun menunggu penghapusan</span>
          <b className="text-2xl text-navy-900">{s.pendingDeletion}</b>
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Pengguna" value={s.users} hint={`+${s.newUsers7d} dalam 7 hari`} />
        <StatCard label="Premium aktif" value={s.premiumUsers} hint={`${Math.round((s.premiumUsers / Math.max(1, s.users)) * 100)}% konversi`} />
        <StatCard label="Pendapatan" value={rupiah(s.revenue)} hint="kotor, sebelum biaya gateway" />
        <StatCard label="Rata-rata tryout" value={s.avgTryoutScore} hint="skala 550" />
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <p className="font-bold text-navy-900">Pendapatan 7 hari</p>
          <div className="mt-4 flex h-44 items-end gap-3">
            {s.revenue7d.map((r, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[10px] text-slate-500">{r.amount ? rupiah(r.amount) : ''}</span>
                <div className="flex h-32 w-full items-end">
                  <div className="w-full rounded-t-md bg-navy-700" style={{ height: `${(r.amount / max) * 100}%`, minHeight: r.amount ? 4 : 0 }} />
                </div>
                <span className="text-xs text-slate-500">{r.day}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="card p-5">
          <p className="font-bold text-navy-900">Bank soal</p>
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">Total soal</span>
              <b>{s.questions.total}</b>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Tayang (aktif & direview)</span>
              <b className="text-emerald-600">{s.questions.active}</b>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Perlu review</span>
              <b className="text-amber-600">{s.questions.needReview}</b>
            </div>
            {s.revenueByPlan.map((r) => (
              <div key={r.planName} className="flex justify-between">
                <span className="text-slate-600">{r.planName}</span>
                <b>
                  {r.count}× · {rupiah(r.amount)}
                </b>
              </div>
            ))}
            <div className="flex justify-between">
              <span className="text-slate-600">Total attempt</span>
              <b>{s.attempts}</b>
            </div>
          </div>
          <Link to="/admin/soal" className="btn-outline mt-5 w-full">
            Kelola bank soal
          </Link>
        </div>
      </div>
      <div className="mt-5">
        <FunnelPanel />
      </div>
    </>
  )
}
