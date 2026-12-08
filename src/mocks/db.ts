import type {
  AnalyticsEventName, Announcement, Attempt, Category, Device, FaqDTO, ImportBatchDTO, ImportRowDTO, LegalDocDTO, Material, MediaDTO, Package,
  PremiumPlan, Question, QuestionSubcategory, QuestionTiming, ReportCategory, ReportStatus, ScoringConfig, Transaction, User,
} from '../contracts/types'
import { SEED_PLANS } from './plans'
import { recordAnswer, type ProgressRec } from './progress'
import { SEED_FAQS, SEED_LEGAL, SEED_SUPPORT } from './support'
import { addDays, seeded, shuffle } from '../shared/lib/utils'
import { SEED_MATERIALS } from './materials'
import { SEED_QUESTIONS } from './questions'
import { SEED_SUBCATEGORIES } from './subcategories'
import { scoreAttempt } from './scoring'

export interface Session {
  token: string
  userId: string
  deviceId: string
  createdAt: string
}

export interface DB {
  version: number
  users: User[]
  sessions: Session[]
  questions: Question[]
  subcategories: QuestionSubcategory[]
  materials: Material[]
  packages: Package[]
  attempts: Attempt[]
  transactions: Transaction[]
  configs: ScoringConfig[]
  activeConfigId: string
  announcements: Announcement[]
  /** Pembahasan yang sudah dibuka akun free (kuota per hari WIB). */
  explanationUnlocks: { userId: string; questionId: string; day: string }[]
  /** Jejak audit tindakan admin atas akun. */
  auditLogs: { at: string; by: string; userId: string; action: string; note: string }[]
  /** Token reset password (mock; produksi: tabel password_reset_tokens). */
  resetTokens: { email: string; token: string; expiresAt: string }[]
  reports: ReportRec[]
  progress: ProgressRec[]
  bookmarks: { userId: string; questionId: string; createdAt: string }[]
  importBatches: ImportBatchRec[]
  media: MediaDTO[]
  faqs: FaqDTO[]
  settings: { whatsapp: string; hours: string }
  /** Semua versi dokumen legal (versi aktif = terbesar). */
  legal: LegalDocDTO[]
  /** Paket premium (diatur admin). */
  plans: PremiumPlan[]
  analytics: { name: AnalyticsEventName; userId: string | null; anonId: string | null; props: Record<string, unknown>; path: string; at: string }[]
}

export interface ReportRec {
  id: string
  questionId: string
  userId: string
  attemptId: string | null
  category: ReportCategory
  message: string
  status: ReportStatus
  adminNote: string | null
  handledBy: string | null
  createdAt: string
  updatedAt: string
  closedAt: string | null
  seenByUserAt: string | null
}

export interface ImportBatchRec extends ImportBatchDTO {
  adminId: string
  rows: ImportRowDTO[]
  /** Soal yang dibuat/diperbarui batch ini (untuk rollback). */
  createdIds: string[]
  updatedIds: string[]
}

const KEY = 'ggg-mockdb'
const VERSION = 11

/** Grant manual admin & transaksi lama tanpa paket. Paket berbayar memakai durasi paketnya. */
export const PREMIUM_DAYS = 365
export const MAX_DEVICES = 3
/** Attempt yang di-pause lebih dari ini diakhiri otomatis. */
export const PAUSE_SESSION_HOURS = 24
export const PAYMENT_EXPIRY_MIN = 15

const BASE_CONFIG: ScoringConfig = {
  id: 'cfg-2024-umum',
  year: 2024,
  label: 'SKD CPNS 2024 — Umum',
  group: 'Umum',
  durationMin: 100,
  composition: { TWK: 30, TIU: 35, TKP: 45 },
  passing: { TWK: 65, TIU: 80, TKP: 166, total: 311 },
  correctPoint: 5,
  wrongPoint: 0,
  tkpMin: 1,
  tkpMax: 5,
  tkpReviewThreshold: 4,
  paceSlowFactor: 1.5,
  paceFastFactor: 0.5,
  notes: 'Baseline dari KepmenPANRB No. 321/2024. Perbarui setelah aturan resmi seleksi 2026 terbit.',
}

function iso(d: Date) {
  return d.toISOString()
}

function device(name: string, daysAgo: number, id = 'dev-' + Math.random().toString(36).slice(2, 8)): Device {
  return { id, name, lastActive: iso(addDays(new Date(), -daysAgo)), active: true }
}

const FIRST = ['Rina', 'Agus', 'Siti', 'Dimas', 'Putri', 'Bayu', 'Nur', 'Fajar', 'Ayu', 'Rizky', 'Dewi', 'Andi', 'Lestari', 'Yoga', 'Intan', 'Hendra', 'Maya', 'Arif', 'Wulan', 'Teguh', 'Salsa', 'Ilham', 'Citra', 'Bagus']
const LAST = ['Pratama', 'Wijaya', 'Saputra', 'Lestari', 'Hidayat', 'Nugroho', 'Kurniawan', 'Rahmawati', 'Setiawan', 'Puspita', 'Siregar', 'Harahap']

/** ID pembayaran: tanggal + 6 karakter acak (tidak berurutan, sulit ditebak, tidak bentrok saat bersamaan). */
function txId(d: Date) {
  const ymd = d.toISOString().slice(0, 10).replace(/-/g, '')
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('')
  return `GGG-${ymd}-${rand}`
}

function qrisFor(id: string, amount: number) {
  // String QRIS tiruan (bukan EMVCo valid) — hanya untuk tampilan prototipe.
  return `00020101021226670016ID.GOGOGLORY.WWW0118${id}5204829953033605405${amount}5802ID5909GOGOGLORY6007JAKARTA6304DEMO`
}
export { qrisFor, txId }

function seedAttempts(user: User, questions: Question[], cfg: ScoringConfig, rnd: () => number, skill: number): Attempt[] {
  const res: Attempt[] = []
  const reviewed = questions.filter((q) => q.reviewed && q.active)
  const plans: { kind: Attempt['kind']; title: string; cats: Category[]; n: number; daysAgo: number }[] = [
    { kind: 'latihan', title: 'Latihan TWK Dasar', cats: ['TWK'], n: 8, daysAgo: 9 },
    { kind: 'latihan', title: 'Latihan TKP Pelayanan & Sosial Budaya', cats: ['TKP'], n: 7, daysAgo: 7 },
    { kind: 'tryout', title: 'Tryout Mini Gratis #1', cats: ['TWK', 'TIU', 'TKP'], n: 15, daysAgo: 5 },
    { kind: 'latihan', title: 'Latihan TIU Campuran Dasar', cats: ['TIU'], n: 7, daysAgo: 3 },
    { kind: 'latihan', title: 'Latihan Bebas · TIU', cats: ['TIU'], n: 6, daysAgo: 2 },
    { kind: 'tryout-cat', title: 'Simulasi CAT SKD', cats: ['TWK', 'TIU', 'TKP'], n: 45, daysAgo: 1 },
  ]
  plans.forEach((p, i) => {
    const pool = shuffle(reviewed.filter((q) => p.cats.includes(q.category)), rnd).slice(0, p.n)
    const answers: Record<string, string> = {}
    const lift = i * 0.04
    for (const q of pool) {
      const r = rnd()
      if (r < 0.06) continue
      const p2 = q.category === 'TIU' ? skill - 0.15 + lift : skill + lift
      if (q.category === 'TKP') {
        const sorted = [...q.options].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
        answers[q.id] = rnd() < p2 ? sorted[0].key : sorted[1 + Math.floor(rnd() * 3)].key
      } else {
        answers[q.id] = rnd() < p2 ? q.answer! : q.options.filter((o) => o.key !== q.answer)[Math.floor(rnd() * 4)].key
      }
    }
    const start = addDays(new Date(), -p.daysAgo)
    start.setHours(19 + (i % 3), 10 * i, 0, 0)
    const used = Math.round(pool.length * (40 + rnd() * 25))
    // Data seed tidak boleh bertanggal di masa depan (urutan "terbaru" di admin jadi kacau).
    if (start.getTime() + used * 1000 > Date.now()) start.setDate(start.getDate() - 1)
    const end = new Date(start.getTime() + used * 1000)
    // Waktu per soal tiruan (jumlahnya = waktu terpakai) agar analisis waktu punya data contoh.
    const weights = pool.map((q) => (q.category === 'TIU' ? 1.6 : q.category === 'TKP' ? 0.8 : 1) * (0.4 + rnd() * 1.4))
    const wsum = weights.reduce((a, b) => a + b, 0) || 1
    const timings: Record<string, QuestionTiming> = Object.fromEntries(
      pool.map((q, j) => [q.id, { sec: Math.floor((used * weights[j]) / wsum), visits: 1 + (rnd() < 0.2 ? 1 : 0), changes: rnd() < 0.12 ? 1 + Math.floor(rnd() * 3) : 0 }]),
    )
    res.push({
      id: `att-seed-${user.id}-${i}`,
      userId: user.id,
      kind: p.kind,
      mode: p.kind === 'latihan' ? 'belajar' : 'ujian',
      title: p.title,
      configId: cfg.id,
      questionIds: pool.map((q) => q.id),
      answers,
      timings,
      flagged: [],
      revealed: p.kind === 'latihan' ? pool.map((q) => q.id) : [],
      status: 'submitted',
      startedAt: iso(start),
      durationSec: pool.length * 60,
      activeSec: used,
      runStartedAt: null,
      pausedAt: null,
      wasPaused: i === 4,
      lastActivityAt: iso(end),
      finishedAt: iso(end),
      endReason: 'submit',
      result: scoreAttempt(pool, answers, cfg, used),
    })
  })
  return res
}

export function createSeed(): DB {
  const rnd = seeded(2026)
  const now = new Date()
  const questions = SEED_QUESTIONS.map((q) => ({ ...q }))
  const materials = SEED_MATERIALS.map((m) => ({ ...m }))

  const users: User[] = [
    {
      id: 'u-admin', email: 'admin@gogoglory.id', name: 'Admin GoGoGlory', password: 'admin123', role: 'admin',
      premiumUntil: null, createdAt: iso(addDays(now, -40)), devices: [], dailyTarget: 0,
    },
    {
      id: 'u-demo', email: 'peserta@gogoglory.id', name: 'Budi Santoso', password: 'demo123', role: 'user',
      premiumUntil: null, createdAt: iso(addDays(now, -12)), devices: [device('Android · Chrome', 2)], dailyTarget: 20,
    },
    {
      id: 'u-premium', email: 'premium@gogoglory.id', name: 'Nadia Premium', password: 'demo123', role: 'user',
      premiumUntil: iso(addDays(now, 300)), createdAt: iso(addDays(now, -65)), devices: [device('iPhone · Safari', 1)], dailyTarget: 30,
    },
    {
      id: 'u-full', email: 'penuh@gogoglory.id', name: 'Akun Tiga Perangkat', password: 'demo123', role: 'user',
      premiumUntil: null, createdAt: iso(addDays(now, -20)),
      devices: [device('Android · Chrome', 0), device('Windows · Edge', 1), device('iPad · Safari', 3)], dailyTarget: 20,
    },
  ]

  const transactions: Transaction[] = []
  for (let i = 0; i < 24; i++) {
    const name = `${FIRST[i]} ${LAST[Math.floor(rnd() * LAST.length)]}`
    // Minimal kemarin: transaksi dibuat +1 jam setelah akun, jadi akun "hari ini" bisa bertanggal di masa depan.
    const created = addDays(now, -1 - Math.floor(rnd() * 14))
    const premium = rnd() < 0.55
    // Paket contoh: kebanyakan Fokus 3 Bulan, sebagian Juara & Kilat.
    const r = rnd()
    const plan = SEED_PLANS.find((x) => x.id === (r < 0.6 ? 'fokus' : r < 0.85 ? 'juara' : 'kilat'))!
    const u: User = {
      id: `u-${i + 10}`,
      email: `${FIRST[i].toLowerCase()}${i + 10}@mail.id`,
      name,
      password: 'x',
      role: 'user',
      premiumUntil: premium ? iso(addDays(created, plan.durationDays)) : null,
      createdAt: iso(created),
      devices: [device(rnd() < 0.7 ? 'Android · Chrome' : 'Windows · Chrome', Math.floor(rnd() * 4))],
      dailyTarget: 20,
    }
    users.push(u)
    if (premium || rnd() < 0.5) {
      const t = new Date(created.getTime() + 3600_000)
      const id = txId(t)
      const status: Transaction['status'] = premium
        ? rnd() < 0.85 ? 'Berhasil' : 'Diverifikasi admin'
        : (['Kedaluwarsa', 'Gagal', 'Menunggu verifikasi manual', 'Dibatalkan'] as const)[Math.floor(rnd() * 4)]
      transactions.push({
        id, userId: u.id, planId: plan.id, planName: plan.name, durationDays: plan.durationDays, amount: plan.price, status,
        createdAt: iso(t), expiresAt: iso(new Date(t.getTime() + PAYMENT_EXPIRY_MIN * 60_000)),
        paidAt: premium ? iso(new Date(t.getTime() + 90_000)) : undefined,
        qrisString: qrisFor(id, plan.price),
        proof: status === 'Menunggu verifikasi manual' ? 'bukti-transfer.jpg' : undefined,
        notes: status === 'Diverifikasi admin' ? [{ at: iso(t), by: 'Admin GoGoGlory', text: 'Callback gagal, mutasi QRIS terverifikasi manual.' }] : [],
      })
    }
  }
  // Transaksi akun premium demo
  const pt = addDays(now, -65)
  const pid = txId(pt)
  transactions.push({
    id: pid, userId: 'u-premium', planId: 'juara', planName: 'Juara 1 Tahun', durationDays: 365, amount: 49_900, status: 'Berhasil', createdAt: iso(pt),
    expiresAt: iso(new Date(pt.getTime() + PAYMENT_EXPIRY_MIN * 60_000)), paidAt: iso(pt), qrisString: qrisFor(pid, 49_900), notes: [],
  })

  const packages: Package[] = [
    { id: 'pk-twk-dasar', name: 'Latihan TWK Dasar', description: 'Pancasila, UUD 1945, Bhinneka Tunggal Ika, dan nilai ASN.', kind: 'latihan',
      questionIds: ['twk-01', 'twk-02', 'twk-04', 'twk-05', 'twk-10', 'twk-14'], durationMin: 8, premium: false, active: true },
    { id: 'pk-tiu-dasar', name: 'Latihan TIU Campuran Dasar', description: 'Deret, analogi, silogisme, dan berhitung cepat.', kind: 'latihan',
      questionIds: ['tiu-01', 'tiu-02', 'tiu-04', 'tiu-05', 'tiu-10'], durationMin: 8, premium: false, active: true },
    { id: 'pk-tkp-dasar', name: 'Latihan TKP Pelayanan & Sosial Budaya', description: 'Situasi pelayanan publik, jejaring kerja, dan adaptasi budaya.', kind: 'latihan',
      questionIds: ['tkp-01', 'tkp-02', 'tkp-04', 'tkp-08', 'tkp-10'], durationMin: 8, premium: false, active: true },
    { id: 'pk-twk-lanjut', name: 'Latihan TWK Lanjutan', description: 'Sejarah pergerakan, wawasan nusantara, bela negara, dan integritas.', kind: 'latihan',
      questionIds: ['twk-07', 'twk-08', 'twk-11', 'twk-13'], durationMin: 6, premium: true, active: true },
    { id: 'pk-tiu-numerik', name: 'Latihan TIU Numerik Intensif', description: 'Perbandingan, aritmetika sosial, soal cerita, dan statistika.', kind: 'latihan',
      questionIds: ['tiu-07', 'tiu-08', 'tiu-11', 'tiu-13', 'tiu-14'], durationMin: 10, premium: true, active: true },
    { id: 'pk-tkp-lanjut', name: 'Latihan TKP Profesionalisme & Anti Radikalisme', description: 'Situasi sulit dengan opsi yang mirip.', kind: 'latihan',
      questionIds: ['tkp-05', 'tkp-07', 'tkp-11', 'tkp-13', 'tkp-14'], durationMin: 8, premium: true, active: true },
    { id: 'pk-to-mini-1', name: 'Tryout Mini Gratis #1', description: 'Soal campuran TWK, TIU, dan TKP dari bank Tryout untuk mencoba suasana CAT.', kind: 'tryout',
      questionIds: ['twk-03', 'twk-15', 'tiu-03', 'tiu-09', 'tiu-12', 'tkp-03', 'tkp-15'],
      durationMin: 7, premium: false, active: true },
    { id: 'pk-to-premium-1', name: 'Tryout Premium #1', description: 'Seluruh bank soal Tryout yang sudah direview. Komposisi seimbang.', kind: 'tryout',
      questionIds: questions.filter((q) => q.reviewed && q.type === 'tryout').map((q) => q.id), durationMin: 15, premium: true, active: true },
  ]

  const attempts = [
    ...seedAttempts(users[1], questions, BASE_CONFIG, rnd, 0.62),
    ...seedAttempts(users[2], questions, BASE_CONFIG, rnd, 0.74),
  ]
  // Semua akun contoh sudah menyetujui dokumen legal versi 1.
  for (const u of users) Object.assign(u, { termsVersion: Math.max(...SEED_LEGAL.filter((d) => d.type === 'terms').map((d) => d.version)), privacyVersion: 1, consentedAt: u.createdAt })

  // Bank Kesalahan dari riwayat contoh.
  const progress: ProgressRec[] = []
  const byId = new Map(questions.map((q) => [q.id, q]))
  for (const a of [...attempts].sort((x, y) => x.finishedAt!.localeCompare(y.finishedAt!)))
    for (const id of a.questionIds) recordAnswer(progress, { userId: a.userId, attemptId: a.id, q: byId.get(id)!, key: a.answers[id], tkpThreshold: 4, at: a.finishedAt! })

  // Contoh laporan soal agar antrean admin tidak kosong.
  const reportAt = (d: number) => iso(addDays(now, -d))
  const reports: ReportRec[] = [
    { id: 'rep-seed-1', questionId: 'tiu-04', userId: 'u-demo', attemptId: attempts.find((a) => a.userId === 'u-demo' && a.questionIds.includes('tiu-04'))?.id ?? null, category: 'kunci_salah', message: 'Menurut saya hasil hitungannya bukan opsi yang dijadikan kunci, mohon dicek ulang.', status: 'baru', adminNote: null, handledBy: null, createdAt: reportAt(2), updatedAt: reportAt(2), closedAt: null, seenByUserAt: null },
    { id: 'rep-seed-2', questionId: 'tiu-04', userId: 'u-premium', attemptId: null, category: 'kunci_salah', message: 'Kunci jawaban sepertinya tertukar dengan opsi lain.', status: 'baru', adminNote: null, handledBy: null, createdAt: reportAt(1), updatedAt: reportAt(1), closedAt: null, seenByUserAt: null },
    { id: 'rep-seed-3', questionId: 'twk-02', userId: 'u-premium', attemptId: null, category: 'typo', message: '', status: 'diperbaiki', adminNote: 'Terima kasih, salah ketik sudah kami perbaiki.', handledBy: 'Admin GoGoGlory', createdAt: reportAt(6), updatedAt: reportAt(4), closedAt: reportAt(4), seenByUserAt: null },
  ]


  return {
    version: VERSION,
    users,
    sessions: [],
    questions,
    subcategories: SEED_SUBCATEGORIES.map((x) => ({ ...x })),
    materials,
    packages,
    attempts,
    transactions,
    configs: [BASE_CONFIG],
    activeConfigId: BASE_CONFIG.id,
    announcements: [
      { id: 'an-1', kind: 'info', active: true, createdAt: iso(addDays(now, -1)), title: 'Pendaftaran CPNS 2026 sedang berlangsung',
        body: 'Pastikan berkasmu lengkap dan cek batas akhir resmi di portal SSCASN. Sambil menunggu, rutin latihan minimal 20 soal per hari.' },
      { id: 'an-2', kind: 'promo', active: true, createdAt: iso(addDays(now, -3)), title: 'Siap SKD 3 bulan cuma Rp19.900',
        body: 'Buka seluruh bank soal, tryout, dan pembahasan lengkap sampai hari ujian.' },
    ],
    explanationUnlocks: [],
    auditLogs: [],
    resetTokens: [],
    reports,
    progress,
    bookmarks: [],
    importBatches: [],
    media: [],
    faqs: SEED_FAQS.map((x) => ({ ...x })),
    settings: { ...SEED_SUPPORT },
    legal: SEED_LEGAL.map((x) => ({ ...x })),
    analytics: [],
    plans: SEED_PLANS.map((x) => ({ ...x, features: [...x.features] })),
  }
}

let cache: DB | null = null

export function getDB(): DB {
  if (cache) return cache
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as DB
      if (parsed.version === VERSION) return (cache = parsed)
    }
  } catch {
    /* data rusak → seed ulang */
  }
  cache = createSeed()
  saveDB()
  return cache
}

export function saveDB() {
  if (cache) localStorage.setItem(KEY, JSON.stringify(cache))
}

export function resetDB() {
  cache = createSeed()
  cache.sessions = []
  saveDB()
}
