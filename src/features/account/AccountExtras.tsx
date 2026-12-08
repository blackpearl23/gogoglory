import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, KeyRound, Mail } from 'lucide-react'
import type { DeleteAccountBody, MeDTO, MyReportDTO } from '../../contracts/types'
import { REPORT_STATUS_LABEL, reportCategoryLabel } from '../../contracts/types'
import { ApiError, api } from '../../shared/api/client'
import { useApi } from '../../shared/api/hooks'
import { Badge, BackLink, EmptyState, ErrorBox, Modal, PageHeader, PageLoader, Spinner, useToast } from '../../shared/ui'
import { fmtDate } from '../../shared/lib/utils'
import { useAuth } from '../auth/AuthProvider'
import { GOOGLE_ENABLED, GoogleButton, GoogleG } from '../auth/GoogleButton'

// ───────── F1 · Laporan saya ─────────

const STATUS_TONE = { baru: 'slate', ditinjau: 'blue', diperbaiki: 'green', ditolak: 'red', duplikat: 'amber' } as const

export function MyReportsPage() {
  const { data, loading, error, reload } = useApi<MyReportDTO[]>('/me/reports')
  const { refresh } = useAuth()
  // Membuka halaman ini = semua kabar laporan sudah dibaca (badge di menu Akun hilang).
  useEffect(() => {
    if (data?.some((r) => r.unseen)) api.post('/me/reports/seen').then(refresh).catch(() => {})
  }, [data, refresh])
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink to="/akun" label="Akun" />
      <PageHeader title="Laporan saya" subtitle="Soal yang kamu laporkan dan tindak lanjut dari admin." />
      {loading ? (
        <PageLoader />
      ) : error ? (
        <ErrorBox message={error.message} onRetry={reload} />
      ) : !data?.length ? (
        <EmptyState title="Belum ada laporan" body="Temukan soal yang keliru? Tekan Laporkan soal di halaman pembahasan." />
      ) : (
        <div className="space-y-3">
          {data.map((r) => (
            <div key={r.id} className="card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={STATUS_TONE[r.status]}>{REPORT_STATUS_LABEL[r.status]}</Badge>
                {r.unseen && <Badge tone="amber">Baru ditanggapi</Badge>}
                <span className="ml-auto text-xs text-slate-500">{fmtDate(r.createdAt, true)}</span>
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-slate-800">{r.questionText}</p>
              <p className="mt-1 text-xs text-slate-500">
                {reportCategoryLabel(r.category)}
                {r.message && ` · "${r.message}"`}
              </p>
              {r.adminNote && (
                <p className="mt-3 rounded-xl bg-navy-50 p-3 text-sm text-navy-900">
                  <b>Catatan admin:</b> {r.adminNote}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ───────── F7 · Metode masuk ─────────

export function LoginMethodsCard() {
  const { me, setMe } = useAuth()
  const toast = useToast()
  const [linkCred, setLinkCred] = useState<string | null>(null)
  const [pwOpen, setPwOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!me) return null
  const hasPw = me.authProviders.includes('password')
  const hasGoogle = me.authProviders.includes('google')

  const unlink = async () => {
    setBusy(true)
    try {
      setMe(await api.del<MeDTO>('/me/google/link'))
      toast('Google diputus dari akunmu')
    } catch (e) {
      toast((e as ApiError).message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card p-5">
      <p className="font-bold text-navy-900">Metode masuk</p>
      <div className="mt-3 divide-y divide-slate-100 text-sm">
        <div className="flex items-center gap-3 py-3">
          <Mail className="h-5 w-5 text-slate-400" />
          <div className="flex-1">
            <p className="font-semibold text-slate-800">Email & password</p>
            <p className="text-xs text-slate-500">{hasPw ? 'Aktif' : 'Belum ada password. Akun ini masuk dengan Google.'}</p>
          </div>
          {!hasPw && (
            <button className="btn-outline h-9 px-3 text-xs" onClick={() => setPwOpen(true)}>
              <KeyRound className="h-3.5 w-3.5" /> Buat password
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 py-3">
          <GoogleG />
          <div className="flex-1">
            <p className="font-semibold text-slate-800">Google</p>
            <p className="text-xs text-slate-500">{hasGoogle ? 'Terhubung' : 'Belum terhubung'}</p>
          </div>
          {hasGoogle ? (
            <button className="btn-outline h-9 px-3 text-xs" disabled={busy || !hasPw} title={hasPw ? undefined : 'Buat password dulu agar akun tidak terkunci'} onClick={unlink}>
              Putuskan
            </button>
          ) : (
            GOOGLE_ENABLED &&
            hasPw && (
              <div className="w-full sm:w-64">
                <GoogleButton text="continue_with" onCredential={setLinkCred} />
              </div>
            )
          )}
        </div>
      </div>
      {hasGoogle && !hasPw && <p className="mt-1 text-xs text-slate-500">Google baru bisa diputus setelah akun punya password.</p>}
      {linkCred && <LinkGoogleDialog credential={linkCred} onClose={() => setLinkCred(null)} />}
      {pwOpen && <CreatePasswordDialog onClose={() => setPwOpen(false)} />}
    </div>
  )
}

function LinkGoogleDialog({ credential, onClose }: { credential: string; onClose: () => void }) {
  const { setMe } = useAuth()
  const toast = useToast()
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Hubungkan Google"
      footer={
        <>
          <button className="btn-outline" onClick={onClose}>
            Batal
          </button>
          <button
            className="btn-navy"
            disabled={busy || !pw}
            onClick={async () => {
              setBusy(true)
              setErr('')
              try {
                setMe(await api.post<MeDTO>('/me/google/link', { credential, password: pw }))
                toast('Google terhubung. Berikutnya kamu bisa masuk dengan satu ketukan.')
                onClose()
              } catch (e) {
                setErr((e as ApiError).message)
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? <Spinner className="h-4 w-4 text-white" /> : 'Hubungkan'}
          </button>
        </>
      }
    >
      <label className="label">Password saat ini</label>
      <input className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
      {err && <p className="mt-2 text-sm text-rose-600">{err}</p>}
    </Modal>
  )
}

function CreatePasswordDialog({ onClose }: { onClose: () => void }) {
  const { setMe } = useAuth()
  const toast = useToast()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Buat password"
      footer={
        <>
          <button className="btn-outline" onClick={onClose}>
            Batal
          </button>
          <button
            className="btn-navy"
            disabled={busy}
            onClick={async () => {
              if (pw.length < 6) return setErr('Password minimal 6 karakter.')
              if (pw !== pw2) return setErr('Konfirmasi password tidak sama.')
              setBusy(true)
              setErr('')
              try {
                setMe(await api.post<MeDTO>('/me/password', { password: pw }))
                toast('Password dibuat. Kamu juga bisa masuk dengan email.')
                onClose()
              } catch (e) {
                setErr((e as ApiError).message)
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? <Spinner className="h-4 w-4 text-white" /> : 'Simpan'}
          </button>
        </>
      }
    >
      <label className="label">Password baru</label>
      <input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
      <label className="label mt-3">Ulangi password</label>
      <input className="input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
      {err && <p className="mt-2 text-sm text-rose-600">{err}</p>}
    </Modal>
  )
}

// ───────── F5 · Hapus akun ─────────

export function DeleteAccountPage() {
  const { me, setMe } = useAuth()
  const nav = useNavigate()
  const toast = useToast()
  const [pw, setPw] = useState('')
  const [googleCred, setGoogleCred] = useState<string | null>(null)
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  if (!me) return null
  const hasPw = me.authProviders.includes('password')
  const ready = confirm.trim() === 'HAPUS' && (hasPw ? !!pw : !!googleCred)

  const submit = async () => {
    setBusy(true)
    setErr('')
    try {
      const body: DeleteAccountBody = { confirm: confirm.trim(), ...(hasPw ? { password: pw } : { googleCredential: googleCred! }) }
      await api.post('/me/delete-request', body)
      // Semua sesi dicabut di server; keluarkan juga secara lokal.
      setMe(null)
      toast('Permintaan hapus akun diterima. Kamu bisa membatalkannya dengan masuk lagi dalam 7 hari.', 'info')
      nav('/', { replace: true })
    } catch (e) {
      setErr((e as ApiError).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink to="/akun" label="Akun" />
      <PageHeader title="Hapus akun" subtitle={me.email} />
      <div className="card space-y-4 p-5 text-sm text-slate-700">
        <div>
          <p className="font-bold text-navy-900">Yang dihapus</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li>Nama, email, password, dan tautan Google</li>
            <li>Perangkat, sesi login, dan soal tersimpan</li>
            <li>Isi laporan soal dan file bukti bayar</li>
          </ul>
        </div>
        <div>
          <p className="font-bold text-navy-900">Yang disimpan tanpa identitasmu</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li>Riwayat jawaban (anonim), agar statistik soal tetap benar</li>
            <li>Catatan transaksi (ID, nominal, waktu, status) untuk pembukuan</li>
          </ul>
        </div>
        <p className="flex items-start gap-2 rounded-xl bg-slate-50 p-3">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          Ada masa tenggang <b>7 hari</b>. Masuk lagi sebelum itu untuk membatalkan penghapusan.
        </p>
        {me.premium.active && (
          <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            Premium-mu masih aktif sampai {fmtDate(me.premium.until)}. Sisa masa aktif akan hilang dan tidak dapat dikembalikan.
          </p>
        )}
      </div>

      <div className="card mt-4 space-y-4 p-5">
        {hasPw ? (
          <div>
            <label className="label">Password</label>
            <input className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          </div>
        ) : (
          <div>
            <p className="label">Konfirmasi dengan Google</p>
            {googleCred ? <p className="text-sm text-emerald-700">Akun Google terkonfirmasi.</p> : <GoogleButton text="continue_with" onCredential={setGoogleCred} />}
          </div>
        )}
        <div>
          <label className="label" htmlFor="del-confirm">
            Ketik <b>HAPUS</b> untuk konfirmasi
          </label>
          <input id="del-confirm" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
        </div>
        {err && <p className="text-sm text-rose-600">{err}</p>}
        <button className="btn h-12 w-full bg-rose-600 text-white hover:bg-rose-700" disabled={!ready || busy} onClick={submit}>
          {busy ? <Spinner className="h-4 w-4 text-white" /> : 'Hapus akun saya'}
        </button>
      </div>
    </div>
  )
}
