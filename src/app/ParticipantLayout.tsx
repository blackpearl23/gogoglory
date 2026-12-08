import { NavLink, Outlet, Link } from 'react-router-dom'
import { BookOpen, ClipboardList, Crown, History, Home, LogOut, RotateCcw, Timer, Trophy, User } from 'lucide-react'
import { useAuth } from '../features/auth/AuthProvider'
import { usePlans } from '../features/payment/plans'
import { Logo } from '../shared/ui'
import { cn, fmtDate } from '../shared/lib/utils'

const NAV = [
  { to: '/dashboard', label: 'Beranda', icon: Home, mobile: true },
  { to: '/materi', label: 'Materi', icon: BookOpen, mobile: true },
  { to: '/latihan', label: 'Latihan', icon: ClipboardList, mobile: true },
  { to: '/tryout', label: 'Tryout', icon: Timer, mobile: true },
  // Di HP, Ulang Soal tampil sebagai kartu teratas di halaman Latihan (bottom nav tetap 5 item).
  { to: '/ulang', label: 'Ulang Soal', icon: RotateCcw, mobile: false },
  { to: '/riwayat', label: 'Riwayat', icon: History, mobile: false },
  { to: '/ranking', label: 'Ranking', icon: Trophy, mobile: false },
  { to: '/akun', label: 'Akun', icon: User, mobile: true },
]

export default function ParticipantLayout() {
  const { me, logout } = useAuth()
  const { featured } = usePlans()
  if (!me) return null
  return (
    <div className="min-h-screen lg:pl-64">
      {/* Sidebar desktop */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="px-6 py-5">
          <Link to="/dashboard">
            <Logo />
          </Link>
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => cn('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition', isActive ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100')}>
              <n.icon className="h-[18px] w-[18px]" />
              {n.label}
              {n.to === '/akun' && me.unseenReports > 0 && <span className="ml-auto rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">{me.unseenReports}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="m-3 space-y-3">
          {!me.premium.active ? (
            <Link to="/premium" className="block rounded-2xl bg-gradient-to-br from-navy-900 to-navy-700 p-4 text-white">
              <Crown className="mb-2 h-5 w-5 text-amber-400" />
              <p className="text-sm font-bold">Buka semua fitur</p>
              <p className="mt-0.5 text-xs text-navy-200">{featured?.tagline ?? 'Pilih paket 1 bulan, 3 bulan, atau 1 tahun'}</p>
            </Link>
          ) : (
            <div className="rounded-2xl bg-amber-50 p-4 text-amber-900">
              <p className="flex items-center gap-1.5 text-sm font-bold">
                <Crown className="h-4 w-4" /> Premium aktif
              </p>
              <p className="mt-0.5 text-xs">s.d. {fmtDate(me.premium.until)}</p>
            </div>
          )}
          <button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-500 hover:bg-slate-100">
            <LogOut className="h-[18px] w-[18px]" /> Keluar
          </button>
        </div>
      </aside>

      {/* Top bar mobile */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <Link to="/dashboard">
          <Logo />
        </Link>
        {me.premium.active ? (
          <span className="chip bg-amber-100 text-amber-800">
            <Crown className="h-3 w-3" /> Premium
          </span>
        ) : (
          <Link to="/premium" className="chip bg-amber-500 py-1 text-navy-950">
            <Crown className="h-3 w-3" /> Upgrade
          </Link>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
        <Outlet />
      </main>

      {/* Bottom nav mobile */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {NAV.filter((n) => n.mobile).map((n) => (
          <NavLink key={n.to} to={n.to} className={({ isActive }) => cn('flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold', isActive ? 'text-navy-900' : 'text-slate-400')}>
            {({ isActive }) => (
              <>
                <span className={cn('relative rounded-full px-4 py-1', isActive && 'bg-amber-100')}>
                  <n.icon className="h-5 w-5" />
                  {n.to === '/akun' && me.unseenReports > 0 && <span className="absolute right-2 top-0.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white" aria-label="Ada kabar laporan" />}
                </span>
                {n.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
