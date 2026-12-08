import { useEffect, useState } from 'react'
import { track } from '../../shared/lib/monitoring'
import { WhatsAppButton } from '../support/support'
import { Link, useNavigate, useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { BadgeCheck, CheckCircle2, Clock, Copy, Download, FileUp, FlaskConical, ShieldCheck, Upload, XCircle } from 'lucide-react'
import type { PaymentDTO } from '../../contracts/types'
import { RENEWAL_WINDOW_DAYS, durationLabel } from '../../contracts/types'
import { PlanCard, usePlans } from './plans'
import { ApiError, api } from '../../shared/api/client'
import { useApi } from '../../shared/api/hooks'
import { Badge, ErrorBox, PageLoader, Spinner, useToast } from '../../shared/ui'
import { cn, fmtDate, fmtDuration, rupiah } from '../../shared/lib/utils'
import { useAuth } from '../auth/AuthProvider'


export function PremiumPage() {
  const { me } = useAuth()
  useEffect(() => {
    if (!me?.premium.active) track('paywall_view', { source: 'premium_page' })
  }, [me?.premium.active])
  const nav = useNavigate()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const hist = useApi<PaymentDTO[]>('/payments')
  const { paid, featured, error: plansError } = usePlans()
  const [planId, setPlanId] = useState<string | null>(null)
  const chosen = paid.find((p) => p.id === (planId ?? featured?.id)) ?? null
  // Premium aktif boleh diperpanjang bila sisa masa aktif ≤ RENEWAL_WINDOW_DAYS (sama dengan aturan server).
  const canRenew = !!me?.premium.active && !!me.premium.until && new Date(me.premium.until).getTime() - Date.now() <= RENEWAL_WINDOW_DAYS * 86_400_000
  const locked = !!me?.premium.active && !canRenew

  const pay = async () => {
    if (!chosen) return
    setBusy(true)
    try {
      const p = await api.post<PaymentDTO>('/payments', { planId: chosen.id })
      nav(`/premium/bayar/${p.id}`)
    } catch (e) {
      toast((e as ApiError).message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6">
        <h1 className="text-2xl font-extrabold tracking-tight text-navy-900">Pilih paket Premium</h1>
        <p className="mt-1 text-sm text-slate-500">{featured?.tagline ?? 'Buka seluruh bank soal, tryout, dan pembahasan lengkap.'}</p>
      </div>

      {locked ? (
        <div className="card mb-6 p-5 text-sm text-emerald-800">
          <BadgeCheck className="mb-1 h-5 w-5" /> Premium aktif sampai <b>{fmtDate(me!.premium.until)}</b>. Perpanjangan bisa dilakukan mulai {RENEWAL_WINDOW_DAYS} hari sebelum masa aktif berakhir.
        </div>
      ) : plansError && !paid.length ? (
        <ErrorBox message="Daftar paket belum bisa dimuat. Periksa koneksi lalu muat ulang." />
      ) : !paid.length ? (
        <PageLoader />
      ) : (
        <>
          {canRenew && me?.premium.until && (
            <div className="mb-5 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
              Premium berakhir <b>{fmtDate(me.premium.until)}</b>. Masa aktif paket yang kamu beli sekarang ditambahkan setelah tanggal tersebut.
            </div>
          )}
          <div role="radiogroup" aria-label="Paket Premium" className="grid gap-5 pt-3 md:grid-cols-3">
            {paid.map((plan) => (
              <PlanCard key={plan.id} plan={plan} selected={chosen?.id === plan.id} onSelect={() => setPlanId(plan.id)} />
            ))}
          </div>
          <div className="card mt-6 flex flex-col items-center gap-3 p-5 sm:flex-row">
            <div className="flex-1 text-center sm:text-left">
              <p className="text-sm text-slate-500">Paket dipilih</p>
              <p className="font-bold text-navy-900">
                {chosen ? `${chosen.name} · ${rupiah(chosen.price)} · ${durationLabel(chosen.durationDays)}` : 'Pilih salah satu paket'}
              </p>
            </div>
            <button className="btn-primary h-12 w-full px-8 text-base sm:w-auto" onClick={pay} disabled={busy || !chosen}>
              {busy ? <Spinner /> : canRenew ? 'Perpanjang dengan QRIS' : 'Bayar dengan QRIS'}
            </button>
          </div>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5" /> Semua e-wallet & mobile banking yang mendukung QRIS. Tidak ada perpanjangan otomatis.
          </p>
          <p className="mt-1 text-center text-xs text-slate-500">
            Pembayaran berhasil tidak dapat dikembalikan, kecuali pembayaran ganda atau kesalahan sistem.{' '}
            <Link to="/syarat" className="font-semibold text-navy-700 hover:underline">Syarat & Ketentuan</Link>
          </p>
        </>
      )}

      {!!hist.data?.length && (
        <div className="card mt-6 p-5">
          <p className="font-bold text-navy-900">Riwayat pembayaran</p>
          <div className="mt-3 divide-y divide-slate-100">
            {hist.data.map((p) => (
              <Link key={p.id} to={`/premium/bayar/${p.id}`} className="flex items-center justify-between gap-3 py-3 text-sm hover:bg-slate-50">
                <div>
                  <p className="font-mono text-xs font-semibold text-slate-700">{p.id}</p>
                  <p className="text-xs text-slate-500">
                    {p.planName} · {rupiah(p.amount)} · {fmtDate(p.createdAt, true)}
                  </p>
                </div>
                <TxBadge status={p.status} />
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export function TxBadge({ status }: { status: PaymentDTO['status'] }) {
  const tone = {
    'Menunggu pembayaran': 'amber',
    Berhasil: 'green',
    'Diverifikasi admin': 'green',
    Gagal: 'red',
    Kedaluwarsa: 'slate',
    Dibatalkan: 'slate',
    'Menunggu verifikasi manual': 'blue',
  } as const
  return <Badge tone={tone[status]}>{status}</Badge>
}

export function PaymentPage() {
  const { paymentId } = useParams()
  const { refresh, me } = useAuth()
  const toast = useToast()
  const { data: p, error, loading, reload, setData } = useApi<PaymentDTO>(`/payments/${paymentId}`, { pollMs: 4000 })
  const [qr, setQr] = useState('')
  const [now, setNow] = useState(Date.now())
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (p?.qrisString) QRCode.toDataURL(p.qrisString, { margin: 1, width: 560, color: { dark: '#0c1d45' } }).then(setQr)
  }, [p?.qrisString])
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  // Saat lunas, segarkan /me agar badge Premium langsung berubah.
  const paid = p?.status === 'Berhasil' || p?.status === 'Diverifikasi admin'
  useEffect(() => {
    if (paid && !me?.premium.active) refresh()
  }, [paid, me?.premium.active, refresh])

  if (loading) return <PageLoader />
  if (error || !p) return <ErrorBox message={error?.message ?? 'Pembayaran tidak ditemukan.'} onRetry={reload} notFound={!error || error.status === 404} back={{ to: '/premium', label: 'Kembali ke Premium' }} />

  const left = Math.max(0, (new Date(p.expiresAt).getTime() - now) / 1000)

  const act = async (fn: () => Promise<PaymentDTO>) => {
    setBusy(true)
    try {
      setData(await fn())
    } catch (e) {
      toast((e as ApiError).message, 'error')
    } finally {
      setBusy(false)
    }
  }

  if (paid)
    return (
      <div className="mx-auto max-w-md text-center">
        <div className="card p-8">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-navy-900">Premium aktif! 🎉</h1>
          <p className="mt-1 text-sm text-slate-600">
            Pembayaran <span className="font-mono">{p.id}</span> {p.status === 'Diverifikasi admin' ? 'diverifikasi admin' : 'berhasil'}. Akses penuh {p.planName} ({durationLabel(p.durationDays)}) aktif{me?.premium.until ? ` hingga ${fmtDate(me.premium.until)}` : ''}.
          </p>
          <Link to="/dashboard" className="btn-primary mt-6 h-12 w-full">
            Mulai belajar
          </Link>
        </div>
      </div>
    )

  return (
    <div className="mx-auto max-w-md">
      <div className="card overflow-hidden">
        <div className="bg-navy-900 px-6 py-4 text-white">
          <p className="text-xs text-navy-200">Total pembayaran</p>
          <p className="text-3xl font-extrabold">{rupiah(p.amount)}</p>
          <p className="mt-1 text-xs text-navy-200">{p.planName} · {durationLabel(p.durationDays)}</p>
        </div>
        <div className="p-6">
          {p.status === 'Menunggu pembayaran' && (
            <>
              <div className="mb-4 flex items-center justify-between text-sm">
                <TxBadge status={p.status} />
                <span className={cn('flex items-center gap-1 font-mono font-bold', left < 120 ? 'text-rose-600' : 'text-navy-900')}>
                  <Clock className="h-4 w-4" /> {fmtDuration(left)}
                </span>
              </div>
              <div className="relative mx-auto aspect-square w-full max-w-72 rounded-2xl border-4 border-navy-900 bg-white p-3">
                {qr ? <img src={qr} alt="QRIS" className="h-full w-full" /> : <Spinner className="m-auto" />}
                <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-md bg-white px-2 py-0.5 text-xs font-extrabold tracking-widest text-navy-900 ring-2 ring-navy-900">QRIS</span>
              </div>
              <p className="mt-3 text-center text-xs text-slate-500">Scan dengan e-wallet atau mobile banking. Status diperbarui otomatis.</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <a href={qr} download={`QRIS-${p.id}.png`} className="btn-outline">
                  <Download className="h-4 w-4" /> Unduh QR
                </a>
                <button
                  className="btn-outline"
                  onClick={() => {
                    navigator.clipboard?.writeText(p.id)
                    toast('ID pembayaran disalin')
                  }}
                >
                  <Copy className="h-4 w-4" /> Salin ID
                </button>
              </div>
              <p className="mt-3 text-center font-mono text-xs text-slate-500">ID: {p.id}</p>

              {/* Hanya prototipe: simulasi webhook gateway */}
              <div className="mt-5 rounded-2xl border border-dashed border-slate-300 p-3">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <FlaskConical className="h-3.5 w-3.5" /> Simulasi callback payment gateway (prototipe)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button className="btn h-9 bg-emerald-50 text-xs text-emerald-700 hover:bg-emerald-100" disabled={busy} onClick={() => act(() => api.post(`/payments/${p.id}/simulate-callback`, { result: 'success' }))}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Bayar berhasil
                  </button>
                  <button className="btn h-9 bg-rose-50 text-xs text-rose-700 hover:bg-rose-100" disabled={busy} onClick={() => act(() => api.post(`/payments/${p.id}/simulate-callback`, { result: 'failed' }))}>
                    <XCircle className="h-3.5 w-3.5" /> Bayar gagal
                  </button>
                </div>
              </div>
            </>
          )}

          {p.status === 'Menunggu verifikasi manual' && (
            <div className="text-center">
              <TxBadge status={p.status} />
              <p className="mt-3 text-sm text-slate-600">Bukti pembayaranmu sedang diperiksa admin. Biasanya kurang dari 1×24 jam. Halaman ini diperbarui otomatis.</p>
            </div>
          )}

          {((p.status === 'Menunggu pembayaran' && now - new Date(p.createdAt).getTime() > 5 * 60_000) || p.status === 'Menunggu verifikasi manual') && me && (
            <div className="mt-5 rounded-2xl bg-emerald-50 p-4 text-left">
              <p className="text-sm font-bold text-emerald-900">Pembayaran belum terkonfirmasi?</p>
              <p className="mb-3 mt-0.5 text-xs text-emerald-800">Chat admin. ID pembayaran dan statusnya otomatis ikut terkirim.</p>
              <WhatsAppButton context={{ kind: 'pembayaran', email: me.email, paymentId: p.id, status: p.status, createdAt: p.createdAt }} />
            </div>
          )}

          {(p.status === 'Kedaluwarsa' || p.status === 'Gagal' || p.status === 'Dibatalkan') && (
            <div className="text-center">
              <TxBadge status={p.status} />
              <p className="mt-3 text-sm text-slate-600">{p.status === 'Gagal' ? 'Pembayaran gagal diproses.' : p.status === 'Dibatalkan' ? 'Transaksi dibatalkan.' : 'Waktu pembayaran habis.'}</p>
              <Link to="/premium" className="btn-primary mt-4 w-full">
                Buat pembayaran baru
              </Link>
            </div>
          )}

          {/* Fallback manual */}
          {['Menunggu pembayaran', 'Kedaluwarsa', 'Gagal'].includes(p.status) && (
            <details className="mt-5 rounded-2xl bg-slate-50 p-4 text-sm">
              <summary className="cursor-pointer font-semibold text-slate-700">Sudah bayar tapi status belum berubah?</summary>
              <p className="mt-2 text-xs text-slate-500">Unggah bukti pembayaran (screenshot). Admin akan memverifikasi secara manual berdasarkan ID pembayaran.</p>
              <label className="mt-3 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-3 text-xs text-slate-600 hover:border-navy-300">
                <FileUp className="h-4 w-4" />
                <span className="truncate">{file ? file.name : 'Pilih gambar bukti bayar'}</span>
                <input type="file" accept="image/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              </label>
              <button className="btn-navy mt-3 w-full" disabled={!file || busy} onClick={() => {
                  const form = new FormData()
                  form.append('proof', file!)
                  act(() => api.post(`/payments/${p.id}/proof`, form))
                }}>
                <Upload className="h-4 w-4" /> Kirim untuk verifikasi manual
              </button>
            </details>
          )}
        </div>
      </div>
    </div>
  )
}
