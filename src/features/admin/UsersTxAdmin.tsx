import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Crown, FileImage, LogOut, MonitorSmartphone, Search } from 'lucide-react'
import type { AdminTxDTO, AdminUserDTO, TxStatus } from '../../contracts/types'
import { ApiError, api } from '../../shared/api/client'
import { useApi } from '../../shared/api/hooks'
import { Badge, ErrorBox, Modal, PageHeader, PageLoader, Spinner, useConfirm, useToast } from '../../shared/ui'
import { cn, fmtDate, isPremiumActive, rupiah } from '../../shared/lib/utils'
import { TxBadge } from '../payment/PaymentPages'

// ───────── Pengguna ─────────
const AUDIT_LABEL: Record<string, string> = {
  'grant-premium': 'Premium +365 hari',
  'revoke-premium': 'Premium dicabut',
  suspend: 'Akun dinonaktifkan',
  unsuspend: 'Akun diaktifkan',
  'reset-devices': 'Reset perangkat',
  'revoke-device': 'Perangkat dikeluarkan',
}
export function UsersAdmin() {
  const { data, loading, error, reload } = useApi<AdminUserDTO[]>('/admin/users')
  const toast = useToast()
  const [q, setQ] = useState('')
  const ask = useConfirm()
  const [sel, setSelState] = useState<AdminUserDTO | null>(null)
  const [note, setNote] = useState('')
  const setSel = (u: AdminUserDTO | null) => {
    setNote('')
    setSelState(u)
  }
  const [pendingOnly, setPendingOnly] = useState(() => new URLSearchParams(location.search).get('filter') === 'hapus')
  const list = (data ?? []).filter((u) => (u.name + u.email).toLowerCase().includes(q.toLowerCase()) && (!pendingOnly || !!u.deletionRequestedAt))

  /** Hapus permanen lebih cepat atas permintaan tertulis pengguna (PRD F5). */
  const purge = async (u: AdminUserDTO) => {
    if (!note.trim()) return toast('Isi alasan (dasar permintaan tertulis pengguna) terlebih dahulu.', 'error')
    if (!(await ask({ title: `Hapus permanen ${u.email}?`, body: 'Data pribadi dianonimkan sekarang dan tidak dapat dikembalikan. Transaksi & statistik tetap tersimpan anonim.', confirmLabel: 'Hapus permanen', danger: true }))) return
    try {
      await api.post(`/admin/users/${u.id}/purge`, { note })
      toast('Akun dihapus permanen')
      await reload(true)
      setSel(null)
    } catch (e) {
      toast((e as ApiError).message, 'error')
    }
  }

  /** Tindakan atas akun wajib beralasan; alasan tersimpan di jejak audit (B-22). */
  const act = async (u: AdminUserDTO, action: string, msg: string) => {
    if (!note.trim()) return toast('Isi alasan terlebih dahulu (wajib untuk jejak audit).', 'error')
    try {
      await api.patch(`/admin/users/${u.id}`, { action, note })
      toast(msg)
      await reload(true)
      setSel(null)
    } catch (e) {
      toast((e as ApiError).message, 'error')
    }
  }

  const revokeDevice = async (u: AdminUserDTO, d: AdminUserDTO['devices'][number]) => {
    if (!(await ask({ title: `Keluarkan ${d.name}?`, body: 'Pengguna harus login ulang di perangkat tersebut.', confirmLabel: 'Keluarkan', danger: true }))) return
    try {
      await api.del(`/admin/users/${u.id}/devices/${encodeURIComponent(d.id)}`)
      toast('Perangkat dikeluarkan')
      const fresh = await reload(true)
      setSelState(fresh?.find((x) => x.id === u.id) ?? null)
    } catch (e) {
      toast((e as ApiError).message, 'error')
    }
  }

  return (
    <>
      <PageHeader title="Pengguna" subtitle={`${data?.length ?? 0} akun terdaftar`} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Cari nama atau email…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" className="h-4 w-4 accent-navy-800" checked={pendingOnly} onChange={(e) => setPendingOnly(e.target.checked)} /> Menunggu penghapusan
        </label>
      </div>
      {loading ? (
        <PageLoader />
      ) : error ? (
        <ErrorBox message={error.message} onRetry={reload} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Pengguna</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Perangkat</th>
                <th className="px-4 py-3">Attempt</th>
                <th className="px-4 py-3">Daftar</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((u) => {
                const prem = isPremiumActive(u.premiumUntil)
                return (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-800">
                        {u.name} {u.role === 'admin' && <Badge tone="navy">admin</Badge>}
                      </p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      {u.suspended ? <Badge tone="red">Nonaktif</Badge> : prem ? <Badge tone="amber">Premium s.d. {fmtDate(u.premiumUntil)}</Badge> : <Badge>Free</Badge>}
                      {u.deletionRequestedAt && <Badge tone="red" className="ml-1">Hapus diminta {fmtDate(u.deletionRequestedAt)}</Badge>}
                      {u.authProviders?.includes('google') && <Badge tone="blue" className="ml-1">Google</Badge>}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{u.devices.filter((d) => d.active).length}/3</td>
                    <td className="px-4 py-3 text-slate-600">{u.attempts}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{fmtDate(u.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <button className="btn-outline h-8 px-3 text-xs" onClick={() => setSel(u)}>
                        Kelola
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <Modal open={!!sel} onClose={() => setSel(null)} title={sel?.name ?? ''}>
        {sel && (
          <div className="space-y-5">
            <div>
              <label className="label" htmlFor="audit-note">
                Alasan tindakan (wajib)
              </label>
              <textarea id="audit-note" className="input min-h-16" value={note} onChange={(e) => setNote(e.target.value)} placeholder="mis. Kompensasi gangguan server 2 Des; tiket #123" />
              <p className="mt-1 text-xs text-slate-400">Dipakai untuk aktivasi/pencabutan premium dan status akun; tersimpan di jejak audit.</p>
            </div>
            <div>
              <p className="label">Akses premium</p>
              <p className="mb-2 text-sm text-slate-600">{isPremiumActive(sel.premiumUntil) ? `Aktif sampai ${fmtDate(sel.premiumUntil)}` : 'Tidak aktif'}</p>
              <div className="flex flex-wrap gap-2">
                <button className="btn-primary h-9 text-xs" onClick={() => act(sel, 'grant-premium', 'Premium diaktifkan / diperpanjang 365 hari')}>
                  <Crown className="h-3.5 w-3.5" /> Aktifkan +365 hari
                </button>
                {isPremiumActive(sel.premiumUntil) && (
                  <button className="btn-danger h-9 text-xs" onClick={() => act(sel, 'revoke-premium', 'Premium dicabut')}>
                    Cabut premium
                  </button>
                )}
              </div>
            </div>
            <div>
              <p className="label">Perangkat aktif</p>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {sel.devices.filter((d) => d.active).map((d) => (
                  <div key={d.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                    <MonitorSmartphone className="h-4 w-4 text-slate-400" />
                    <span className="flex-1">{d.name}</span>
                    <span className="text-xs text-slate-500">{fmtDate(d.lastActive, true)}</span>
                    <button className="btn-ghost h-8 px-2 text-xs text-rose-600" onClick={() => revokeDevice(sel, d)} aria-label={`Keluarkan perangkat ${d.name}`}>
                      <LogOut className="h-3.5 w-3.5" /> Keluarkan
                    </button>
                  </div>
                ))}
                {!sel.devices.some((d) => d.active) && <p className="px-3 py-2 text-sm text-slate-500">Tidak ada.</p>}
              </div>
              <button
                className="btn-outline mt-2 h-9 text-xs"
                onClick={async () => {
                  if (!(await ask({ title: 'Reset semua perangkat?', body: 'Pengguna dikeluarkan dari semua perangkat dan harus login ulang.', confirmLabel: 'Reset', danger: true }))) return
                  await api.post(`/admin/users/${sel.id}/reset-devices`)
                  toast('Semua perangkat direset (paksa logout)')
                  await reload(true)
                  setSel(null)
                }}
              >
                Reset semua perangkat
              </button>
            </div>
            {sel.role !== 'admin' && (
              <div>
                <p className="label">Status akun</p>
                {sel.suspended ? (
                  <button className="btn-outline h-9 text-xs" onClick={() => act(sel, 'unsuspend', 'Akun diaktifkan')}>
                    Aktifkan akun
                  </button>
                ) : (
                  <button className="btn-danger h-9 text-xs" onClick={() => act(sel, 'suspend', 'Akun dinonaktifkan')}>
                    Nonaktifkan akun
                  </button>
                )}
              </div>
            )}
            {sel.deletionRequestedAt && (
              <div className="rounded-2xl bg-rose-50 p-3">
                <p className="text-sm font-semibold text-rose-800">Pengguna meminta penghapusan akun pada {fmtDate(sel.deletionRequestedAt, true)}.</p>
                <p className="mt-0.5 text-xs text-rose-700">Dianonimkan otomatis 7 hari setelahnya. Hapus lebih cepat hanya atas permintaan tertulis pengguna.</p>
                <button className="btn mt-2 h-9 bg-rose-600 text-xs text-white hover:bg-rose-700" onClick={() => purge(sel)}>
                  Hapus permanen sekarang
                </button>
              </div>
            )}
            <div>
              <p className="label">Jejak audit</p>
              <div className="space-y-1.5">
                {(sel.audit ?? []).map((l, i) => (
                  <div key={i} className="rounded-xl bg-slate-50 px-3 py-2 text-xs">
                    <p className="text-slate-700">
                      <b>{AUDIT_LABEL[l.action] ?? l.action}</b> · {l.note}
                    </p>
                    <p className="mt-0.5 text-slate-400">
                      {l.by} · {fmtDate(l.at, true)}
                    </p>
                  </div>
                ))}
                {!sel.audit?.length && <p className="text-xs text-slate-400">Belum ada tindakan admin.</p>}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </>
  )
}

// ───────── Transaksi ─────────
const STATUSES: TxStatus[] = ['Menunggu pembayaran', 'Berhasil', 'Gagal', 'Kedaluwarsa', 'Menunggu verifikasi manual', 'Diverifikasi admin', 'Dibatalkan']

export function TransactionsAdmin() {
  const [sp, setSp] = useSearchParams()
  const status = sp.get('status') ?? 'Semua'
  const { data, loading, error, reload } = useApi<AdminTxDTO[]>('/admin/transactions')
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<AdminTxDTO | null>(null)
  const list = useMemo(() => (data ?? []).filter((t) => (status === 'Semua' || t.status === status) && (t.id + t.userEmail + t.userName).toLowerCase().includes(q.toLowerCase())), [data, status, q])
  const revenue = (data ?? []).filter((t) => t.status === 'Berhasil' || t.status === 'Diverifikasi admin').reduce((s, t) => s + t.amount, 0)

  return (
    <>
      <PageHeader title="Transaksi" subtitle={`Total lunas ${rupiah(revenue)}`} />
      <div className="card mb-4 flex flex-col gap-3 p-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Cari ID pembayaran, nama, atau email…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input sm:w-64" value={status} onChange={(e) => setSp(e.target.value === 'Semua' ? {} : { status: e.target.value })}>
          {['Semua', ...STATUSES].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      {loading ? (
        <PageLoader />
      ) : error ? (
        <ErrorBox message={error.message} onRetry={reload} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">ID pembayaran</th>
                <th className="px-4 py-3">Pengguna</th>
                <th className="px-4 py-3">Nominal</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Dibuat</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((t) => (
                <tr key={t.id} className={cn('hover:bg-slate-50', t.status === 'Menunggu verifikasi manual' && 'bg-sky-50/50')}>
                  <td className="px-4 py-3 font-mono text-xs">{t.id}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-800">{t.userName}</p>
                    <p className="text-xs text-slate-500">{t.userEmail}</p>
                  </td>
                  <td className="px-4 py-3">
                    {rupiah(t.amount)}
                    <p className="text-xs text-slate-500">{t.planName}</p>
                  </td>
                  <td className="px-4 py-3">
                    <TxBadge status={t.status} />
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{fmtDate(t.createdAt, true)}</td>
                  <td className="px-4 py-3 text-right">
                    <button className="btn-outline h-8 px-3 text-xs" onClick={() => setSel(t)}>
                      Detail
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.length && <p className="py-10 text-center text-sm text-slate-500">Tidak ada transaksi.</p>}
        </div>
      )}
      {sel && (
        <TxDetail
          t={sel}
          onClose={() => setSel(null)}
          onChanged={async (nt) => {
            await reload(true)
            setSel({ ...sel, ...nt })
          }}
        />
      )}
    </>
  )
}

function TxDetail({ t, onClose, onChanged }: { t: AdminTxDTO; onClose: () => void; onChanged: (t: AdminTxDTO) => void }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const paid = t.status === 'Berhasil' || t.status === 'Diverifikasi admin'

  const run = async (path: string, msg: string) => {
    if (!note.trim()) return toast('Catatan wajib diisi untuk jejak audit.', 'error')
    setBusy(true)
    try {
      const r = await api.post<AdminTxDTO>(`/admin/transactions/${t.id}/${path}`, { note })
      toast(msg)
      setNote('')
      onChanged(r)
    } catch (e) {
      toast((e as ApiError).message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={<span className="font-mono text-base">{t.id}</span>} size="lg">
      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <p className="label">Pengguna</p>
          <p className="font-semibold">{t.userName}</p>
          <p className="text-xs text-slate-500">{t.userEmail}</p>
        </div>
        <div>
          <p className="label">Status</p>
          <TxBadge status={t.status} />
        </div>
        <div>
          <p className="label">Nominal</p>
          <p className="font-semibold">{rupiah(t.amount)}</p>
          <p className="text-xs text-slate-500">{t.planName} · {t.durationDays} hari</p>
        </div>
        <div>
          <p className="label">Waktu</p>
          <p className="text-xs">Dibuat {fmtDate(t.createdAt, true)}</p>
          <p className="text-xs">Kedaluwarsa {fmtDate(t.expiresAt, true)}</p>
          {t.paidAt && <p className="text-xs text-emerald-700">Lunas {fmtDate(t.paidAt, true)}</p>}
        </div>
      </div>
      {t.proof && (
        <div className="mt-4 flex items-center gap-3 rounded-xl bg-sky-50 p-3 text-sm text-sky-900">
          <FileImage className="h-5 w-5" /> Bukti bayar: <b>{t.proof}</b>
          <span className="ml-auto text-xs">(pratinjau gambar di produksi)</span>
        </div>
      )}
      <div className="mt-4">
        <p className="label">Catatan & jejak audit</p>
        <div className="space-y-2">
          {t.notes.map((n, i) => (
            <div key={i} className="rounded-xl bg-slate-50 px-3 py-2 text-xs">
              <p className="text-slate-700">{n.text}</p>
              <p className="mt-0.5 text-slate-400">
                {n.by} · {fmtDate(n.at, true)}
              </p>
            </div>
          ))}
          {!t.notes.length && <p className="text-xs text-slate-400">Belum ada catatan.</p>}
        </div>
        <textarea className="input mt-3" placeholder="Catatan koreksi (wajib), mis. 'Mutasi QRIS 14:02 cocok, callback gagal'" value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="mt-3 flex flex-wrap gap-2">
          {!paid && (
            <button className="btn-primary" disabled={busy} onClick={() => run('verify', 'Diverifikasi. Premium pengguna aktif sesuai paket.')}>
              {busy ? <Spinner className="h-4 w-4" /> : <Crown className="h-4 w-4" />} Verifikasi & aktifkan premium
            </button>
          )}
          {!paid && t.status !== 'Dibatalkan' && (
            <button className="btn-danger" disabled={busy} onClick={() => run('cancel', 'Transaksi dibatalkan')}>
              Batalkan
            </button>
          )}
          <button className="btn-outline" disabled={busy} onClick={() => run('note', 'Catatan ditambahkan')}>
            Tambah catatan
          </button>
        </div>
      </div>
    </Modal>
  )
}
