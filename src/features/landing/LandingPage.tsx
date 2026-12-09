import { Link } from 'react-router-dom'
import { useEffect } from 'react'
import { track } from '../../shared/lib/monitoring'
import { ArrowRight, BookOpenCheck, ChevronDown, LineChart, MonitorSmartphone, ShieldCheck, Sparkles, Timer, Wallet } from 'lucide-react'
import { Logo } from '../../shared/ui'
import { useAuth } from '../auth/AuthProvider'
import { isPaidPlan } from '../../contracts/types'
import { rupiah } from '../../shared/lib/utils'
import { PlanCard, usePlans } from '../payment/plans'

function Nav() {
  const { me } = useAuth()
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-navy-900/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
        <Link to="/">
          <Logo light />
        </Link>
        <nav className="hidden items-center gap-7 text-sm font-medium text-navy-100 md:flex">
          <a href={`${import.meta.env.BASE_URL}#fitur`} className="hover:text-white">Fitur</a>
          <a href={`${import.meta.env.BASE_URL}#cara`} className="hover:text-white">Cara kerja</a>
          <Link to="/harga" className="hover:text-white">Harga</Link>
          <a href={`${import.meta.env.BASE_URL}#faq`} className="hover:text-white">FAQ</a>
        </nav>
        <div className="flex items-center gap-2">
          {me ? (
            <Link to={me.role === 'admin' ? '/admin' : '/dashboard'} className="btn-primary h-10">
              Buka dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className="btn h-10 text-white hover:bg-white/10">
                Masuk
              </Link>
              <Link to="/daftar" className="btn-primary h-10">
                Daftar gratis
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

function Footer() {
  return (
    <footer className="bg-navy-950 py-10 text-sm text-navy-300">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Logo light />
          <p className="mt-2 max-w-sm text-xs">Bimbel online CPNS & PPPK. Konten disusun orisinal mengikuti kisi-kisi resmi. GoGoGlory tidak berafiliasi dengan BKN atau KemenPANRB.</p>
        </div>
        <div className="text-xs">
          <div className="mb-2 flex flex-wrap gap-4">
            <Link to="/bantuan" className="hover:text-white">Bantuan</Link>
            <Link to="/privasi" className="hover:text-white">Kebijakan Privasi</Link>
            <Link to="/syarat" className="hover:text-white">Syarat & Ketentuan</Link>
          </div>
          <p>© 2026 GoGoGlory · gogoglory.id</p>
        </div>
      </div>
    </footer>
  )
}

/** Kartu semua paket (Free + berbayar) dari data yang diatur admin. */
function PricingCards() {
  const { plans } = usePlans()
  const { me } = useAuth()
  if (!plans) return <p className="text-sm text-navy-200">Memuat paket…</p>
  return (
    <div className="mx-auto grid max-w-6xl gap-5 pt-3 text-left sm:grid-cols-2 lg:grid-cols-4">
      {plans.map((p) => (
        <PlanCard
          key={p.id}
          plan={p}
          footer={
            <Link to={me ? (isPaidPlan(p) ? '/premium' : '/dashboard') : '/daftar'} className={isPaidPlan(p) && p.highlight ? 'btn-primary h-11 w-full' : 'btn-outline h-11 w-full'}>
              {isPaidPlan(p) ? (me ? 'Pilih paket' : 'Daftar & pilih paket') : me ? 'Ke beranda' : 'Daftar gratis'}
            </Link>
          }
        />
      ))}
    </div>
  )
}

/** Judul hero: harga paket termurah. */
function CheapestLine() {
  const { cheapest } = usePlans()
  return <>{cheapest ? `Mulai ${rupiah(cheapest.price)} saja.` : 'Mulai gratis.'}</>
}

/** Kalimat iklan paket unggulan (diatur admin di menu Paket Premium). */
function FeaturedTagline({ fallback }: { fallback: string }) {
  const { featured } = usePlans()
  return <>{featured?.tagline ?? fallback}</>
}

const FAQ = [
  ['Berapa harga Premium?', 'Pilih paket sesuai waktu persiapanmu: Kilat 1 bulan, Fokus 3 bulan, atau Juara 1 tahun. Sekali bayar lewat QRIS, tanpa perpanjangan otomatis. Harga terbaru ada di bagian Harga.'],
  ['Apa bedanya akun free dan premium?', 'Akun free mendapat materi pengantar, paket soal terbatas, tryout mini, dan contoh pembahasan. Premium membuka seluruh bank soal, tryout, materi, dan pembahasan lengkap.'],
  ['Apakah skor tryout sama dengan CAT BKN?', 'Kami memakai komposisi soal, durasi, bobot, dan ambang batas SKD terbaru yang dapat diperbarui saat aturan resmi terbit. Skor tetap estimasi latihan, bukan jaminan kelulusan.'],
  ['Bagaimana kalau internet putus saat tryout?', 'Jawaban otomatis tersimpan di perangkat dan dikirim ulang saat koneksi kembali. Kamu juga bisa menjeda latihan dan melanjutkannya dalam 24 jam.'],
  ['Bisa dipakai di berapa perangkat?', 'Satu akun dapat aktif di maksimal 3 perangkat sekaligus, misalnya HP, laptop, dan tablet.'],
]

export function LandingPage() {
  const { me } = useAuth()
  useEffect(() => {
    track('landing_view')
  }, [])
  return (
    <div className="bg-white">
      <Nav />
      {/* Hero */}
      <section className="relative overflow-hidden bg-navy-900 text-white">
        <div className="absolute -right-40 -top-40 h-[32rem] w-[32rem] rounded-full bg-amber-500/15 blur-3xl" />
        <div className="absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-sky-500/10 blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 md:grid-cols-2 md:py-24">
          <div>
            <span className="chip bg-white/10 py-1 text-amber-300">
              <Sparkles className="h-3.5 w-3.5" /> Persiapan SKD CPNS & PPPK 2026
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl">
              Latihan CAT yang terarah.
              <br />
              <span className="text-amber-400">
                <CheapestLine />
              </span>
            </h1>
            <p className="mt-5 max-w-lg text-lg text-navy-200">Simulasi CAT dengan timer resmi, pembahasan lengkap, analisis kelemahan TWK, TIU, dan TKP, serta rekomendasi belajar harian. Ringan di HP.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              {me ? (
                <>
                  <Link to="/dashboard" className="btn-primary h-12 px-6 text-base">
                    Lanjut belajar, {me.name.split(' ')[0]} <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link to="/tryout" className="btn h-12 px-6 text-base text-white ring-1 ring-white/20 hover:bg-white/10">
                    Mulai simulasi CAT
                  </Link>
                </>
              ) : (
                <>
                  <Link to="/daftar" className="btn-primary h-12 px-6 text-base">
                    Mulai latihan gratis <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link to="/login" className="btn h-12 px-6 text-base text-white ring-1 ring-white/20 hover:bg-white/10">
                    Saya sudah punya akun
                  </Link>
                </>
              )}
            </div>
            <p className="mt-4 text-xs text-navy-300">Tanpa verifikasi email · Langsung bisa mengerjakan tryout mini</p>
          </div>
          {/* Mock layar CAT */}
          <div className="relative mx-auto w-full max-w-md">
            <div className="rounded-3xl bg-white p-5 text-slate-800 shadow-2xl">
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-navy-900 px-2.5 py-1 text-xs font-bold text-white">No. 47 · TIU</span>
                <span className="flex items-center gap-1 rounded-lg bg-navy-900 px-2.5 py-1 font-mono text-sm font-bold text-white">
                  <Timer className="h-3.5 w-3.5" /> 58:12
                </span>
              </div>
              <p className="mt-4 text-[15px]">Tentukan bilangan berikutnya: 2, 5, 11, 23, 47, …</p>
              <div className="mt-3 space-y-2">
                {['93', '94', '95', '96'].map((o, i) => (
                  <div key={o} className={i === 2 ? 'flex items-center gap-3 rounded-xl border-2 border-navy-700 bg-navy-50 px-3 py-2 text-sm' : 'flex items-center gap-3 rounded-xl border-2 border-slate-200 px-3 py-2 text-sm'}>
                    <span className={i === 2 ? 'flex h-6 w-6 items-center justify-center rounded-md bg-navy-900 text-xs font-bold text-white' : 'flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-xs font-bold'}>{'ABCD'[i]}</span>
                    {o}
                  </div>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-10 gap-1">
                {Array.from({ length: 30 }, (_, i) => (
                  <span key={i} className={i < 18 ? 'h-5 rounded bg-navy-800' : i === 21 || i === 24 ? 'h-5 rounded bg-amber-400' : 'h-5 rounded border border-slate-200'} />
                ))}
              </div>
            </div>
            <div className="absolute -bottom-6 -left-6 rounded-2xl bg-white px-4 py-3 text-slate-800 shadow-xl">
              <p className="text-xs text-slate-500">Skor SKD</p>
              <p className="text-2xl font-extrabold text-navy-900">
                412 <span className="text-sm font-semibold text-emerald-600">+38</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Fitur */}
      <section id="fitur" className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="text-center text-3xl font-extrabold tracking-tight text-navy-900">Semua yang kamu butuhkan untuk lolos SKD</h2>
        <p className="mx-auto mt-3 max-w-xl text-center text-slate-500">Dirancang ringan, fokus, dan mudah dipakai, bahkan di HP dengan kuota terbatas.</p>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { icon: Timer, t: 'Simulasi CAT asli', d: 'Komposisi 30/35/45 soal, 100 menit, bobot TKP 1–5, dan ambang batas yang dapat diperbarui.' },
            { icon: BookOpenCheck, t: 'Mode ujian & mode belajar', d: 'Kerjakan seperti ujian sungguhan, atau cek pembahasan langsung per soal.' },
            { icon: LineChart, t: 'Analisis kelemahan', d: 'Lihat subkategori yang paling sering salah, lalu dapat rekomendasi latihan berikutnya.' },
            { icon: ShieldCheck, t: 'Jawaban tidak hilang', d: 'Autosave ke perangkat & server. Koneksi putus? Jawaban tetap aman.' },
            { icon: MonitorSmartphone, t: 'Nyaman di HP', d: 'Navigasi soal dengan sekali sentuh, tombol besar, dan teks soal yang mudah dibaca.' },
            { icon: Wallet, t: 'Bayar pakai QRIS', d: 'Paket 1 bulan, 3 bulan, atau 1 tahun. Aktif otomatis setelah pembayaran terverifikasi.' },
          ].map((f) => (
            <div key={f.t} className="rounded-3xl border border-slate-200 p-6 transition hover:border-navy-200 hover:shadow-lg">
              <div className="inline-flex rounded-2xl bg-amber-100 p-3 text-amber-700">
                <f.icon className="h-6 w-6" />
              </div>
              <p className="mt-4 font-bold text-navy-900">{f.t}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{f.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Cara kerja */}
      <section id="cara" className="bg-slate-50 py-20">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-center text-3xl font-extrabold tracking-tight text-navy-900">Belajar dalam 3 langkah</h2>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              ['1', 'Daftar gratis', 'Cukup email dan password. Tanpa verifikasi.'],
              ['2', 'Kerjakan tryout mini', 'Petakan kemampuan awal di TWK, TIU, dan TKP.'],
              ['3', 'Ikuti rekomendasi', 'Latih bagian terlemah setiap hari sampai skormu naik.'],
            ].map(([n, t, d]) => (
              <div key={n} className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-lg font-extrabold text-amber-400">{n}</span>
                <p className="mt-4 font-bold text-navy-900">{t}</p>
                <p className="mt-1 text-sm text-slate-600">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Harga */}
      <section className="bg-navy-900 py-20 text-center text-white">
        <h2 className="text-3xl font-extrabold tracking-tight">Pilih sesuai waktu persiapanmu</h2>
        <p className="mx-auto mt-3 max-w-xl text-navy-200">
          <FeaturedTagline fallback="Mulai gratis, upgrade kapan pun kamu siap." />
        </p>
        <div className="mt-10 px-5">
          <PricingCards />
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl px-5 py-20">
        <h2 className="text-center text-3xl font-extrabold tracking-tight text-navy-900">Pertanyaan umum</h2>
        <div className="mt-10 space-y-3">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group rounded-2xl border border-slate-200 p-5 open:bg-slate-50">
              <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-navy-900">
                {q}
                <ChevronDown className="h-5 w-5 text-slate-400 transition group-open:rotate-180" />
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{a}</p>
            </details>
          ))}
        </div>
      </section>
      <Footer />
    </div>
  )
}

export function PricingPage() {
  return (
    <div className="min-h-screen bg-white">
      <Nav />
      <section className="bg-navy-900 px-5 py-16 text-center text-white">
        <h1 className="text-4xl font-extrabold tracking-tight">Harga</h1>
        <p className="mx-auto mt-3 max-w-xl text-navy-200">
          <FeaturedTagline fallback="Mulai gratis, upgrade kapan pun kamu siap." />
        </p>
        <div className="mt-10">
          <PricingCards />
        </div>
      </section>
      <section className="mx-auto max-w-3xl px-5 py-16">
        <div className="overflow-hidden rounded-2xl border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="px-4 py-3">Fitur</th>
                <th className="px-4 py-3 text-center">Free</th>
                <th className="px-4 py-3 text-center">Premium</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[
                ['Materi pengantar', '✓', '✓'],
                ['Materi lengkap, hafalan, strategi', '—', '✓'],
                ['Paket latihan', 'Terbatas', 'Semua'],
                ['Tryout & simulasi CAT', 'Bank soal gratis', 'Seluruh bank soal'],
                ['Pembahasan', 'Contoh 5 soal per hari', 'Semua soal'],
                ['Progress & rekomendasi', '✓', '✓'],
                ['Ranking formasi (segera)', '—', '✓'],
              ].map(([a, b, c]) => (
                <tr key={a}>
                  <td className="px-4 py-3 text-slate-700">{a}</td>
                  <td className="px-4 py-3 text-center text-slate-500">{b}</td>
                  <td className="px-4 py-3 text-center font-semibold text-navy-900">{c}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <Footer />
    </div>
  )
}
