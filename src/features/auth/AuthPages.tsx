import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, Eye, EyeOff, MailCheck, MonitorSmartphone } from 'lucide-react'
import { ApiError, api, DEMO_ENABLED } from '../../shared/api/client'
import { Logo, Spinner } from '../../shared/ui'
import { cn, fmtDate } from '../../shared/lib/utils'
import { useAuth } from './AuthProvider'
import { GOOGLE_ENABLED, GoogleButton } from './GoogleButton'
import { track } from '../../shared/lib/monitoring'
import { WhatsAppButton } from '../support/support'

function OrDivider() {
  return (
    <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
      <span className="h-px flex-1 bg-slate-200" /> atau <span className="h-px flex-1 bg-slate-200" />
    </div>
  )
}

function LegalLinks() {
  return (
    <p className="mt-6 text-center text-xs text-slate-400">
      <Link to="/bantuan" className="hover:underline">Bantuan</Link> · <Link to="/privasi" className="hover:underline">Kebijakan Privasi</Link> · <Link to="/syarat" className="hover:underline">Syarat & Ketentuan</Link>
    </p>
  )
}

function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-navy-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Link to="/">
          <Logo light />
        </Link>
        <div className="relative z-10 max-w-md">
          <p className="text-3xl font-extrabold leading-tight">
            Latihan terarah,
            <br />
            <span className="text-amber-400">skor SKD terukur.</span>
          </p>
          <p className="mt-4 text-navy-200">Simulasi CAT, pembahasan lengkap, dan rekomendasi belajar harian. Mulai gratis, Premium mulai Rp9.900.</p>
          <div className="mt-8 grid grid-cols-3 gap-3 text-center">
            {[
              ['TWK', '30 soal'],
              ['TIU', '35 soal'],
              ['TKP', '45 soal'],
            ].map(([a, b]) => (
              <div key={a} className="rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
                <p className="text-lg font-bold text-amber-400">{a}</p>
                <p className="text-xs text-navy-200">{b}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="text-xs text-navy-300">© 2026 GoGoGlory · gogoglory.id</p>
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-amber-500/10 blur-3xl" />
      </div>
      <div className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <Link to="/" className="mb-8 inline-block lg:hidden">
            <Logo />
          </Link>
          <h1 className="text-2xl font-extrabold text-navy-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
          <div className="mt-6">{children}</div>
          <div className="mt-6 text-center text-sm text-slate-500">{footer}</div>
        </div>
      </div>
    </div>
  )
}

function PasswordInput({ value, onChange, placeholder = '••••••••', autoComplete }: { value: string; onChange: (v: string) => void; placeholder?: string; autoComplete?: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input className="input pr-10" type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete={autoComplete} required />
      <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-600" onClick={() => setShow((s) => !s)} aria-label="Tampilkan password">
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  )
}

const DEMO = [
  { label: 'Peserta free', email: 'peserta@gogoglory.id', pw: 'demo123' },
  { label: 'Peserta premium', email: 'premium@gogoglory.id', pw: 'demo123' },
  { label: 'Sudah 3 perangkat', email: 'penuh@gogoglory.id', pw: 'demo123' },
  { label: 'Admin', email: 'admin@gogoglory.id', pw: 'admin123' },
]

export function LoginPage() {
  const { login, loginWithGoogle } = useAuth()
  const nav = useNavigate()
  const loc = useLocation()
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<ApiError | null>(null)

  const submit = async (e?: FormEvent, creds?: { email: string; pw: string }) => {
    e?.preventDefault()
    setBusy(true)
    setErr(null)
    try {
      const me = await login(creds?.email ?? email, creds?.pw ?? pw)
      const from = (loc.state as { from?: string } | null)?.from
      nav(from ?? (me.role === 'admin' ? '/admin' : '/dashboard'), { replace: true })
    } catch (x) {
      setErr(x as ApiError)
    } finally {
      setBusy(false)
    }
  }

  const google = async (credential: string) => {
    setBusy(true)
    setErr(null)
    try {
      const { me } = await loginWithGoogle(credential)
      const from = (loc.state as { from?: string } | null)?.from
      nav(from ?? (me.role === 'admin' ? '/admin' : '/dashboard'), { replace: true })
    } catch (x) {
      setErr(x as ApiError)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Masuk ke GoGoGlory"
      subtitle="Lanjutkan latihanmu hari ini."
      footer={
        <>
          Belum punya akun?{' '}
          <Link to="/daftar" className="font-semibold text-navy-700 hover:underline">
            Daftar gratis
          </Link>
        </>
      }
    >
      {(loc.state as { notice?: string } | null)?.notice && !err && (
        <div className="mb-4 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800">{(loc.state as { notice: string }).notice}</div>
      )}
      {err?.code === 'DEVICE_LIMIT' ? (
        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="flex items-center gap-2 font-semibold">
            <MonitorSmartphone className="h-4 w-4" /> Login ditolak
          </p>
          <p className="mt-1">{err.message}</p>
          <ul className="mt-3 space-y-1.5">
            {(err.data?.devices as { name: string; lastActive: string }[] | undefined)?.map((d, i) => (
              <li key={i} className="flex justify-between rounded-lg bg-white/70 px-3 py-1.5 text-xs">
                <span className="font-medium">{d.name}</span>
                <span className="text-amber-700">aktif {fmtDate(d.lastActive)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-amber-800">
            Buka menu Akun → Perangkat di salah satu perangkat tersebut untuk logout, atau{' '}
            <WhatsAppButton variant="link" label="hubungi admin via WhatsApp" context={{ kind: 'perangkat', email: email || undefined }} /> untuk reset perangkat.
          </p>
        </div>
      ) : (
        err && (
          <div className="mb-4 flex items-start gap-2 rounded-2xl bg-rose-50 p-3 text-sm text-rose-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {err.message}
          </div>
        )
      )}
      {GOOGLE_ENABLED && (
        <>
          <GoogleButton text="signin_with" onCredential={google} disabled={busy} />
          <OrDivider />
        </>
      )}
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label">Email</label>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" autoComplete="email" required />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <label className="label">Password</label>
            <Link to="/lupa-password" className="mb-1.5 text-xs font-semibold text-navy-600 hover:underline">
              Lupa password?
            </Link>
          </div>
          <PasswordInput value={pw} onChange={setPw} autoComplete="current-password" />
        </div>
        <button className="btn-navy h-12 w-full" disabled={busy}>
          {busy ? <Spinner className="text-white" /> : 'Masuk'}
        </button>
      </form>
      <div className="mt-5 rounded-2xl bg-slate-50 p-3 text-center text-xs text-slate-500">
        Butuh bantuan? <WhatsAppButton variant="link" label="Chat admin via WhatsApp" context={{ kind: 'umum' }} />
      </div>

      {DEMO_ENABLED && (
      <div className="mt-6 rounded-2xl border border-dashed border-slate-300 p-3">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Akun demo prototipe</p>
        <div className="grid grid-cols-2 gap-2">
          {DEMO.map((d) => (
            <button
              key={d.email}
              type="button"
              disabled={busy}
              className="rounded-xl bg-slate-100 px-2.5 py-2 text-left text-xs hover:bg-slate-200"
              onClick={() => {
                setEmail(d.email)
                setPw(d.pw)
                submit(undefined, { email: d.email, pw: d.pw })
              }}
            >
              <span className="block font-semibold text-slate-800">{d.label}</span>
              <span className="text-slate-500">{d.email}</span>
            </button>
          ))}
        </div>
      </div>
      )}
      <LegalLinks />
    </AuthShell>
  )
}

export function RegisterPage() {
  const { register, loginWithGoogle } = useAuth()
  const nav = useNavigate()
  const [f, setF] = useState({ name: '', email: '', pw: '', pw2: '' })
  const [consent, setConsent] = useState(false)
  useEffect(() => {
    track('signup_started')
  }, [])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [fieldErr, setFieldErr] = useState<Partial<Record<keyof typeof f | 'consent', string>>>({})
  const edit = (k: keyof typeof f, v: string) => {
    setF((x) => ({ ...x, [k]: v }))
    setFieldErr((x) => ({ ...x, [k]: undefined }))
  }

  /** Semua kesalahan ditampilkan sekaligus per kolom (aturan sama dengan server). */
  const validate = () => {
    const e: typeof fieldErr = {}
    if (f.name.trim().length < 3) e.name = 'Nama akun minimal 3 karakter.'
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) e.email = 'Format email tidak valid.'
    if (f.pw.length < 6) e.pw = 'Password minimal 6 karakter.'
    if (f.pw !== f.pw2) e.pw2 = 'Konfirmasi password tidak sama.'
    if (!consent) e.consent = 'Centang persetujuan untuk melanjutkan.'
    setFieldErr(e)
    return Object.keys(e).length === 0
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setErr('')
    if (!validate()) return
    setBusy(true)
    setErr('')
    try {
      await register(f.name, f.email, f.pw, consent)
      nav('/dashboard', { replace: true })
    } catch (x) {
      setErr((x as ApiError).message)
    } finally {
      setBusy(false)
    }
  }

  const google = async (credential: string) => {
    if (!consent) {
      setFieldErr((x) => ({ ...x, consent: 'Centang persetujuan dulu sebelum daftar dengan Google.' }))
      return
    }
    setBusy(true)
    setErr('')
    try {
      await loginWithGoogle(credential, true)
      nav('/dashboard', { replace: true })
    } catch (x) {
      setErr((x as ApiError).message)
    } finally {
      setBusy(false)
    }
  }
  const consentBox = (
    <div>
      <label className="flex items-start gap-2 text-sm text-slate-600">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-navy-800" checked={consent} onChange={(e) => (setConsent(e.target.checked), setFieldErr((x) => ({ ...x, consent: undefined })))} aria-invalid={!!fieldErr.consent} />
        <span>
          Dengan mendaftar, kamu menyetujui{' '}
          <Link to="/syarat" target="_blank" className="font-semibold text-navy-700 hover:underline">Syarat & Ketentuan</Link> dan{' '}
          <Link to="/privasi" target="_blank" className="font-semibold text-navy-700 hover:underline">Kebijakan Privasi</Link> GoGoGlory.
        </span>
      </label>
      <FieldError msg={fieldErr.consent} />
    </div>
  )

  return (
    <AuthShell
      title="Buat akun gratis"
      subtitle="Tanpa verifikasi email. Langsung bisa latihan."
      footer={
        <>
          Sudah punya akun?{' '}
          <Link to="/login" className="font-semibold text-navy-700 hover:underline">
            Masuk
          </Link>
        </>
      }
    >
      {err && <div className="mb-4 rounded-2xl bg-rose-50 p-3 text-sm text-rose-700">{err}</div>}
      {GOOGLE_ENABLED && (
        <>
          <GoogleButton text="signup_with" onCredential={google} disabled={busy} />
          <OrDivider />
        </>
      )}
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div>
          <label className="label" htmlFor="reg-name">Nama akun</label>
          <input id="reg-name" className={cn('input', fieldErr.name && 'border-rose-400')} value={f.name} onChange={(e) => edit('name', e.target.value)} placeholder="Ditampilkan di ranking" aria-invalid={!!fieldErr.name} />
          <FieldError msg={fieldErr.name} />
        </div>
        <div>
          <label className="label" htmlFor="reg-email">Email</label>
          <input id="reg-email" className={cn('input', fieldErr.email && 'border-rose-400')} type="email" value={f.email} onChange={(e) => edit('email', e.target.value)} placeholder="nama@email.com" aria-invalid={!!fieldErr.email} />
          <FieldError msg={fieldErr.email} />
        </div>
        <div>
          <label className="label">Password</label>
          <PasswordInput value={f.pw} onChange={(v) => edit('pw', v)} placeholder="Minimal 6 karakter" autoComplete="new-password" />
          <FieldError msg={fieldErr.pw} />
        </div>
        <div>
          <label className="label">Ulangi password</label>
          <PasswordInput value={f.pw2} onChange={(v) => edit('pw2', v)} autoComplete="new-password" />
          <FieldError msg={fieldErr.pw2} />
        </div>
        {consentBox}
        <button className="btn-primary h-12 w-full" disabled={busy}>
          {busy ? <Spinner /> : 'Daftar & mulai latihan'}
        </button>
        <p className="text-center text-xs text-slate-400">Satu akun dapat aktif di maksimal 3 perangkat.</p>
      </form>
      <LegalLinks />
    </AuthShell>
  )
}

export function ForgotPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  return (
    <AuthShell
      title="Lupa password"
      subtitle="Kami kirim tautan reset ke emailmu."
      footer={
        <Link to="/login" className="inline-flex items-center gap-1 font-semibold text-navy-700 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Kembali ke halaman masuk
        </Link>
      }
    >
      {sent ? (
        <div className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-800">
          <MailCheck className="mb-2 h-6 w-6" />
          Jika <b>{email}</b> terdaftar, tautan reset password akan dikirim dalam beberapa menit.
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault()
            await api.post('/auth/forgot-password', { email })
            setSent(true)
          }}
        >
          <div>
            <label className="label">Email</label>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <button className="btn-navy h-12 w-full">Kirim tautan reset</button>
        </form>
      )}
    </AuthShell>
  )
}

function FieldError({ msg }: { msg?: string }) {
  return msg ? (
    <p className="mt-1 text-xs text-rose-600" role="alert">
      {msg}
    </p>
  ) : null
}

/** Tautan dari email: /reset-password?token=…&email=… (token sekali pakai, berlaku 60 menit). */
export function ResetPasswordPage() {
  const nav = useNavigate()
  const params = new URLSearchParams(useLocation().search)
  const token = params.get('token') ?? ''
  const email = params.get('email') ?? ''
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (pw.length < 6) return setErr('Password minimal 6 karakter.')
    if (pw !== pw2) return setErr('Konfirmasi password tidak sama.')
    setBusy(true)
    setErr('')
    try {
      await api.post('/auth/reset-password', { token, email, password: pw })
      nav('/login', { replace: true, state: { notice: 'Password diperbarui. Silakan masuk dengan password baru.' } })
    } catch (x) {
      setErr((x as ApiError).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Buat password baru"
      subtitle={email ? `Untuk akun ${email}.` : 'Tautan reset tidak lengkap.'}
      footer={
        <Link to="/lupa-password" className="inline-flex items-center gap-1 font-semibold text-navy-700 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Minta tautan baru
        </Link>
      }
    >
      {!token || !email ? (
        <div className="rounded-2xl bg-rose-50 p-3 text-sm text-rose-700">Tautan reset tidak valid. Minta tautan baru dari halaman lupa password.</div>
      ) : (
        <>
          {err && <div className="mb-4 rounded-2xl bg-rose-50 p-3 text-sm text-rose-700">{err}</div>}
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="label">Password baru</label>
              <PasswordInput value={pw} onChange={setPw} placeholder="Minimal 6 karakter" autoComplete="new-password" />
            </div>
            <div>
              <label className="label">Ulangi password baru</label>
              <PasswordInput value={pw2} onChange={setPw2} autoComplete="new-password" />
            </div>
            <button className="btn-navy h-12 w-full" disabled={busy}>
              {busy ? <Spinner className="text-white" /> : 'Simpan password baru'}
            </button>
            <p className="text-center text-xs text-slate-400">Setelah disimpan, semua perangkat yang masuk dengan password lama dikeluarkan.</p>
          </form>
        </>
      )}
    </AuthShell>
  )
}
