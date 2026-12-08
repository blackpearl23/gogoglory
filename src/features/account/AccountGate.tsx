import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ShieldCheck, Trash2 } from 'lucide-react'
import type { LegalDocDTO, MeDTO } from '../../contracts/types'
import { ApiError, api } from '../../shared/api/client'
import { useApi } from '../../shared/api/hooks'
import { Logo, Markdown, Spinner, useToast } from '../../shared/ui'
import { fmtDate } from '../../shared/lib/utils'
import { useAuth } from '../auth/AuthProvider'

/**
 * Penjaga akun (PRD F5): akun yang dijadwalkan hapus ditawari pembatalan; versi Syarat/Privasi baru
 * wajib disetujui sebelum aplikasi bisa dipakai.
 */
export function AccountGate({ children }: { children: ReactNode }) {
  const { me } = useAuth()
  if (me?.deletionScheduledAt) return <DeletionPending me={me} />
  if (me?.needsConsent) return <ConsentScreen />
  return <>{children}</>
}

function GateShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-lg">
        <div className="mb-5 text-center">
          <Logo />
        </div>
        <div className="card p-6">{children}</div>
      </div>
    </div>
  )
}

function DeletionPending({ me }: { me: MeDTO }) {
  const { setMe, logout } = useAuth()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  return (
    <GateShell>
      <Trash2 className="mb-3 h-8 w-8 text-rose-500" />
      <h1 className="text-xl font-extrabold text-navy-900">Akun dijadwalkan untuk dihapus</h1>
      <p className="mt-2 text-sm text-slate-600">
        Data pribadimu akan dihapus permanen pada <b>{fmtDate(me.deletionScheduledAt, true)}</b>. Sampai saat itu kamu masih bisa membatalkan penghapusan.
      </p>
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <button className="btn-outline h-11" onClick={logout}>
          Keluar
        </button>
        <button
          className="btn-navy h-11"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              setMe(await api.post<MeDTO>('/me/delete-request/cancel'))
              toast('Penghapusan dibatalkan. Selamat datang kembali!')
            } catch (e) {
              toast((e as ApiError).message, 'error')
            } finally {
              setBusy(false)
            }
          }}
        >
          {busy ? <Spinner className="h-4 w-4 text-white" /> : 'Batalkan penghapusan'}
        </button>
      </div>
    </GateShell>
  )
}

function ConsentScreen() {
  const { setMe, logout } = useAuth()
  const toast = useToast()
  const terms = useApi<LegalDocDTO>('/legal/terms')
  const privacy = useApi<LegalDocDTO>('/legal/privacy')
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <GateShell>
      <ShieldCheck className="mb-3 h-8 w-8 text-navy-700" />
      <h1 className="text-xl font-extrabold text-navy-900">Kami memperbarui kebijakan</h1>
      <p className="mt-1 text-sm text-slate-600">Baca ringkasan perubahan di bawah, lalu setujui untuk melanjutkan.</p>
      <div className="mt-4 space-y-3">
        {[terms.data, privacy.data].filter(Boolean).map((d) => (
          <div key={d!.type} className="rounded-2xl bg-slate-50 p-3 text-sm">
            <p className="font-semibold text-navy-900">
              {d!.type === 'terms' ? 'Syarat & Ketentuan' : 'Kebijakan Privasi'} · versi {d!.version}
            </p>
            <div className="mt-1 text-slate-600">
              <Markdown source={d!.changeSummary || 'Pembaruan isi dokumen.'} />
            </div>
            <Link to={d!.type === 'terms' ? '/syarat' : '/privasi'} target="_blank" className="mt-1 inline-block text-xs font-semibold text-navy-700 hover:underline">
              Baca dokumen lengkap
            </Link>
          </div>
        ))}
        {(terms.loading || privacy.loading) && <Spinner />}
      </div>
      <label className="mt-4 flex items-start gap-2 text-sm text-slate-700">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-navy-800" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        Saya sudah membaca dan menyetujui Syarat & Ketentuan serta Kebijakan Privasi terbaru.
      </label>
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <button className="btn-outline h-11" onClick={logout}>
          Keluar
        </button>
        <button
          className="btn-navy h-11"
          disabled={!agree || busy}
          onClick={async () => {
            setBusy(true)
            try {
              setMe(await api.post<MeDTO>('/me/consent'))
            } catch (e) {
              toast((e as ApiError).message, 'error')
            } finally {
              setBusy(false)
            }
          }}
        >
          {busy ? <Spinner className="h-4 w-4 text-white" /> : 'Saya setuju'}
        </button>
      </div>
    </GateShell>
  )
}
