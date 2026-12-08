import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Crown, Flag, History, LifeBuoy, LogOut, MonitorSmartphone, RotateCcw, Smartphone, Laptop, Trash2, Trophy, Lock, FileText } from 'lucide-react'
import type { DeviceDTO, HistoryItemDTO } from '../../contracts/types'
import { isPracticeKind } from '../../contracts/types'
import { LoginMethodsCard } from './AccountExtras'
import { ApiError, api } from '../../shared/api/client'
import { useApi } from '../../shared/api/hooks'
import { Badge, ComingSoon, EmptyState, ErrorBox, Modal, PageHeader, PageLoader, Spinner, useToast } from '../../shared/ui'
import { cn, fmtDate } from '../../shared/lib/utils'
import { useAuth } from '../auth/AuthProvider'
import { examPath } from '../practice/start'

export function AccountPage() {
  const { me, refresh, logout } = useAuth()
  const toast = useToast()
  const [name, setName] = useState(me?.name ?? '')
  const [target, setTarget] = useState(me?.dailyTarget ?? 20)
  const [busy, setBusy] = useState(false)
  if (!me) return null

  const save = async () => {
    setBusy(true)
    try {
      await api.patch('/me', { name, dailyTarget: target })
      await refresh()
      toast('Profil disimpan')
    } catch (e) {
      toast((e as ApiError).message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title="Akun" subtitle={me.email} />
      <div className={cn('card flex items-center gap-4 p-5', me.premium.active && 'border-amber-200 bg-amber-50')}>
        <div className={cn('rounded-2xl p-3', me.premium.active ? 'bg-amber-400 text-navy-950' : 'bg-slate-100 text-slate-500')}>
          <Crown className="h-6 w-6" />
        </div>
        <div className="flex-1">
          <p className="font-bold text-navy-900">{me.premium.active ? 'Premium' : 'Free'}</p>
          <p className="text-sm text-slate-500">{me.premium.active ? `Berlaku sampai ${fmtDate(me.premium.until)}` : 'Akses terbatas ke soal & pembahasan'}</p>
        </div>
        {!me.premium.active && (
          <Link to="/premium" className="btn-primary">
            Upgrade
          </Link>
        )}
      </div>

      <div className="card space-y-4 p-5">
        <div>
          <label className="label">Nama akun (tampil di ranking)</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="label">Target belajar harian: {target} soal</label>
          <input type="range" min={5} max={100} step={5} value={target} onChange={(e) => setTarget(+e.target.value)} className="w-full accent-navy-800" />
        </div>
        <button className="btn-navy" onClick={save} disabled={busy}>
          {busy ? <Spinner className="h-4 w-4 text-white" /> : 'Simpan'}
        </button>
      </div>

      <div className="card divide-y divide-slate-100">
        {[
          { to: '/akun/perangkat', icon: MonitorSmartphone, t: 'Perangkat saya', d: 'Maksimal 3 perangkat aktif' },
          { to: '/akun/laporan', icon: Flag, t: 'Laporan saya', d: 'Status laporan soal yang kamu kirim', badge: me.unseenReports },
          { to: '/ulang', icon: RotateCcw, t: 'Ulang soal', d: 'Bank Kesalahan & soal tersimpan' },
          { to: '/riwayat', icon: History, t: 'Riwayat latihan & tryout', d: 'Semua hasil dan pembahasan' },
          { to: '/ranking', icon: Trophy, t: 'Ranking', d: 'Segera hadir' },
          { to: '/premium', icon: Crown, t: 'Pembayaran', d: 'Status & riwayat transaksi' },
          { to: '/bantuan', icon: LifeBuoy, t: 'Bantuan', d: 'FAQ & chat admin via WhatsApp' },
          { to: '/privasi', icon: FileText, t: 'Kebijakan Privasi & Syarat', d: 'Data yang kami simpan dan aturan layanan' },
        ].map((x) => (
          <Link key={x.to} to={x.to} className="flex items-center gap-3 px-5 py-4 hover:bg-slate-50">
            <x.icon className="h-5 w-5 text-slate-400" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-slate-800">{x.t}</p>
              <p className="text-xs text-slate-500">{x.d}</p>
            </div>
            {!!x.badge && <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs font-bold text-white">{x.badge}</span>}
            <ChevronRight className="h-4 w-4 text-slate-300" />
          </Link>
        ))}
      </div>

      <LoginMethodsCard />

      <button className="btn-danger w-full" onClick={logout}>
        <LogOut className="h-4 w-4" /> Keluar dari perangkat ini
      </button>
      {me.role !== 'admin' && (
        <Link to="/akun/hapus" className="flex items-center justify-center gap-2 py-2 text-sm font-semibold text-rose-600 hover:underline">
          <Trash2 className="h-4 w-4" /> Hapus akun
        </Link>
      )}
    </div>
  )
}

export function DevicesPage() {
  const { data, loading, error, reload } = useApi<DeviceDTO[]>('/me/devices')
  const toast = useToast()
  const [target, setTarget] = useState<DeviceDTO | null>(null)
  const [busy, setBusy] = useState(false)

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Perangkat saya" subtitle="Satu akun dapat aktif di maksimal 3 perangkat. Login ke-4 akan ditolak." />
      {loading ? (
        <PageLoader />
      ) : error ? (
        <ErrorBox message={error.message} onRetry={reload} />
      ) : (
        <>
          <div className="mb-3 flex items-center justify-between text-sm">
            <span className="text-slate-600">Aktif</span>
            <span className={cn('font-bold', (data?.length ?? 0) >= 3 ? 'text-rose-600' : 'text-navy-900')}>{data?.length ?? 0} / 3</span>
          </div>
          <div className="card divide-y divide-slate-100">
            {data?.map((d) => {
              const Icon = /Android|iOS/.test(d.name) ? Smartphone : Laptop
              return (
                <div key={d.id} className="flex items-center gap-3 px-5 py-4">
                  <div className="rounded-xl bg-slate-100 p-2 text-slate-500">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-slate-800">
                      {d.name} {d.current && <Badge tone="green">Perangkat ini</Badge>}
                    </p>
                    <p className="text-xs text-slate-500">Aktif terakhir {fmtDate(d.lastActive, true)}</p>
                  </div>
                  {!d.current && (
                    <button className="btn-danger h-9 px-3 text-xs" onClick={() => setTarget(d)}>
                      Logout
                    </button>
                  )}
                </div>
              )
            })}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Lupa logout di perangkat lain dan tidak bisa masuk? <Link to="/bantuan" className="font-semibold text-navy-700 hover:underline">Hubungi admin</Link> untuk reset perangkat.
          </p>
        </>
      )}
      <Modal
        open={!!target}
        onClose={() => setTarget(null)}
        title="Logout perangkat?"
        size="sm"
        footer={
          <>
            <button className="btn-outline" onClick={() => setTarget(null)}>
              Batal
            </button>
            <button
              className="btn bg-rose-600 text-white hover:bg-rose-700"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  await api.del(`/me/devices/${target!.id}`)
                  toast('Perangkat dikeluarkan')
                  setTarget(null)
                  reload()
                } finally {
                  setBusy(false)
                }
              }}
            >
              Logout
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          <b>{target?.name}</b> akan keluar dari akunmu dan slotnya bisa dipakai perangkat lain.
        </p>
      </Modal>
    </div>
  )
}

const KIND_LABEL = { latihan: 'Latihan', tryout: 'Tryout', 'tryout-cat': 'Simulasi CAT', 'tryout-bebas': 'Tryout bebas', 'latihan-ulang': 'Latihan ulang' } as const

export function HistoryPage() {
  const { data, loading, error, reload } = useApi<HistoryItemDTO[]>('/attempts')
  const [kind, setKind] = useState<'semua' | 'latihan' | 'tryout'>('semua')
  const list = (data ?? []).filter((x) => kind === 'semua' || (kind === 'latihan' ? isPracticeKind(x.kind) : !isPracticeKind(x.kind)))
  return (
    <>
      <PageHeader title="Riwayat" subtitle="Semua latihan dan tryout yang pernah kamu kerjakan." />
      <div className="mb-4 flex gap-2">
        {(['semua', 'latihan', 'tryout'] as const).map((k) => (
          <button key={k} onClick={() => setKind(k)} className={cn('min-h-10 rounded-full px-4 text-sm font-semibold capitalize', kind === k ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200')}>
            {k}
          </button>
        ))}
      </div>
      {loading ? (
        <PageLoader />
      ) : error ? (
        <ErrorBox message={error.message} onRetry={reload} />
      ) : !list.length ? (
        <EmptyState title="Belum ada riwayat" body="Mulai latihan pertamamu sekarang." action={<Link to="/latihan" className="btn-navy">Mulai latihan</Link>} />
      ) : (
        <div className="card divide-y divide-slate-100">
          {list.map((x) => {
            const done = x.status === 'submitted'
            return (
              <Link key={x.attemptId} to={done ? `/hasil/${x.attemptId}` : examPath(x.attemptId, x.kind)} className="flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50 sm:px-5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-800">{x.title}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <Badge tone={x.kind === 'latihan-ulang' ? 'amber' : isPracticeKind(x.kind) ? 'slate' : 'navy'}>{KIND_LABEL[x.kind]}</Badge>
                    {x.mode === 'belajar' && <Badge tone="blue">Belajar</Badge>}
                    {x.wasPaused && <Badge tone="amber">Pernah dijeda</Badge>}
                    {fmtDate(x.finishedAt ?? x.startedAt, true)}
                  </p>
                </div>
                {done ? (
                  <div className="text-right">
                    <p className="font-bold text-navy-900">
                      {x.total}
                      <span className="text-xs font-medium text-slate-400">/{x.maxTotal}</span>
                    </p>
                    <p className={cn('text-[11px] font-semibold', x.passed ? 'text-emerald-600' : 'text-rose-500')}>{x.passed ? 'Lolos ambang' : 'Di bawah ambang'}</p>
                  </div>
                ) : (
                  <Badge tone="amber">{x.status === 'paused' ? 'Dijeda' : 'Berlangsung'}</Badge>
                )}
                <ChevronRight className="h-4 w-4 text-slate-300" />
              </Link>
            )
          })}
        </div>
      )}
    </>
  )
}

export function RankingPage() {
  const { me } = useAuth()
  return (
    <>
      <PageHeader title="Ranking" subtitle="Bandingkan posisimu dengan peserta lain." />
      <div className="grid gap-4 sm:grid-cols-2">
        <ComingSoon title="Ranking nasional" body="Peringkat real-time dari Simulasi CAT yang dikerjakan dalam mode ujian tanpa jeda. Identitas yang tampil hanya nama akun." />
        <ComingSoon title="Ranking berdasarkan formasi" body="Pilih instansi, jabatan, dan lokasi untuk melihat posisi relatif serta simulasi peluang berdasarkan nilai historis. Hasilnya simulasi, bukan jaminan kelulusan." />
      </div>
      <div className="card mt-5 p-5">
        <p className="font-bold text-navy-900">Sementara ini</p>
        <p className="mt-1 text-sm text-slate-600">Setiap hasil tryout campuran sudah menampilkan <b>persentil</b> estimasi terhadap peserta GoGoGlory.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/tryout" className="btn-primary">
            Kerjakan Simulasi CAT
          </Link>
          <Link to="/riwayat" className="btn-outline">
            Lihat hasil sebelumnya
          </Link>
        </div>
        {!me?.premium.active && (
          <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-500">
            <Lock className="h-3.5 w-3.5" /> Ranking formasi akan tersedia untuk akun Premium.
          </p>
        )}
      </div>
    </>
  )
}
