/**
 * Kontrak data GoGoGlory.
 * Bagian "Domain" adalah model yang dipegang server.
 * Bagian "DTO" adalah bentuk respons API yang dikonsumsi frontend.
 * Saat backend (Laravel) siap, tipe DTO ini menjadi acuan OpenAPI.
 */

// ───────────────────────── Domain ─────────────────────────

export type Category = 'TWK' | 'TIU' | 'TKP'
export const CATEGORIES: Category[] = ['TWK', 'TIU', 'TKP']

export type Level = 'Mudah' | 'Sedang' | 'Sulit'
export const LEVELS: Level[] = ['Mudah', 'Sedang', 'Sulit']

export interface Option {
  key: string
  text: string
  /** Bobot jawaban TKP (1–5). Tidak dipakai untuk TWK/TIU. */
  score?: number
}

/** Jenis soal: menentukan soal tampil di modul Latihan atau Tryout. */
export type QuestionType = 'latihan' | 'tryout'
export const QUESTION_TYPES: { id: QuestionType; label: string }[] = [
  { id: 'latihan', label: 'Latihan' },
  { id: 'tryout', label: 'Tryout' },
]

export interface QuestionSubcategory {
  id: string
  category: Category
  name: string
}

export interface Question {
  id: string
  category: Category
  /** Id dari QuestionSubcategory. */
  subcategoryId: string
  /** Nama subkategori (diisi server dari subcategoryId; dipakai untuk tampilan). */
  subcategory: string
  type: QuestionType
  level: Level
  text: string
  options: Option[]
  /** Kunci jawaban TWK/TIU. TKP memakai bobot per opsi. */
  answer?: string
  explanation: string
  reference: string
  premium: boolean
  active: boolean
  /** Soal baru tayang setelah diperiksa reviewer. */
  reviewed: boolean
  /** Kode buatan admin (unik), dipakai impor CSV mode update. */
  externalCode?: string | null
  /** Alasan per opsi, mis. { A: '…', B: '…' }. Sangat disarankan untuk TKP. */
  optionExplanations?: Record<string, string> | null
  /** URL https gambar soal (menu Media). */
  imageUrl?: string | null
  tags?: string[]
  /** Batch impor CSV asal soal (null = dibuat manual). */
  importBatchId?: string | null
  /** Kapan kunci/bobot terakhir diubah (label "Kunci diperbarui" di pembahasan). */
  keyUpdatedAt?: string | null
}

/** Premium dapat diperpanjang mulai N hari sebelum berakhir (masa baru ditambahkan setelah tanggal habis). */
export const RENEWAL_WINDOW_DAYS = 30

export type MaterialCategory = 'TWK' | 'TIU' | 'TKP' | 'SKB' | 'Strategi'
export const MATERIAL_CATEGORIES: MaterialCategory[] = ['TWK', 'TIU', 'TKP', 'SKB', 'Strategi']

/** Kategori yang subkategorinya dipilih dari daftar tetap (bukan teks bebas). */
export const STRUCTURED_MATERIAL_CATEGORIES: MaterialCategory[] = ['TWK', 'TIU', 'TKP']
export type MaterialTrack = 'materi' | 'quick_win'
export const MATERIAL_TRACKS: { id: MaterialTrack; label: string }[] = [
  { id: 'materi', label: 'Materi' },
  { id: 'quick_win', label: 'Quick Win' },
]
export const isStructuredCategory = (c: MaterialCategory) => STRUCTURED_MATERIAL_CATEGORIES.includes(c)
/** Label tampilan subkategori: id daftar tetap → label, teks bebas apa adanya. */
export const subcategoryLabel = (c: MaterialCategory, sub: string) =>
  isStructuredCategory(c) ? (MATERIAL_TRACKS.find((t) => t.id === sub)?.label ?? sub) : sub

export interface Material {
  id: string
  slug: string
  title: string
  category: MaterialCategory
  /** TWK/TIU/TKP: id dari MATERIAL_TRACKS. SKB/Strategi: teks bebas. */
  subcategory: string
  /** Tema bebas, mis. "Pancasila", "Deret angka". */
  theme: string
  level: Level
  premium: boolean
  source: string
  readMinutes: number
  /** Markdown sederhana: ##, ###, -, >, tabel |, **tebal** */
  content: string
}

export interface Package {
  id: string
  name: string
  description: string
  kind: 'latihan' | 'tryout'
  questionIds: string[]
  durationMin: number | null
  premium: boolean
  active: boolean
}

export interface ScoringConfig {
  id: string
  year: number
  label: string
  group: string
  durationMin: number
  composition: Record<Category, number>
  passing: Record<Category, number> & { total: number }
  correctPoint: number
  wrongPoint: number
  tkpMin: number
  tkpMax: number
  notes: string
  /** TKP dengan bobot di bawah ini masuk Bank Kesalahan (default 4). */
  tkpReviewThreshold?: number
  /** Soal "lambat" bila waktunya > faktor × tempo ideal (default 1,5). */
  paceSlowFactor?: number
  /** Soal "cepat" bila waktunya < faktor × tempo ideal (default 0,5). */
  paceFastFactor?: number
  /** Admin: sudah dipakai attempt peserta → tidak bisa diedit (duplikat lalu aktifkan). */
  inUse?: boolean
}

export interface Device {
  id: string
  name: string
  lastActive: string
  active: boolean
}

export interface User {
  id: string
  email: string
  name: string
  password: string
  role: 'user' | 'admin'
  premiumUntil: string | null
  createdAt: string
  devices: Device[]
  dailyTarget: number
  suspended?: boolean
  /** ID akun Google (claim "sub"). */
  googleSub?: string | null
  /** Versi dokumen legal yang disetujui. */
  termsVersion?: number
  privacyVersion?: number
  consentedAt?: string | null
  /** Permintaan hapus akun (masa tenggang 7 hari). */
  deletionRequestedAt?: string | null
  /** Sudah dianonimkan. */
  deletedAt?: string | null
}

/**
 * latihan      = paket latihan / latihan bebas per kategori
 * tryout       = paket tryout yang disusun admin
 * tryout-cat   = simulasi CAT mengikuti konfigurasi resmi (satu-satunya yang layak ranking)
 * tryout-bebas = tryout dengan jumlah soal & durasi pilihan pengguna
 */
export type AttemptKind = 'latihan' | 'tryout' | 'tryout-cat' | 'tryout-bebas' | 'latihan-ulang'
/** Latihan biasa & latihan ulang (Bank Kesalahan/bookmark) dikelompokkan sebagai latihan. */
export const isPracticeKind = (k: AttemptKind) => k === 'latihan' || k === 'latihan-ulang'
/** ujian = pembahasan setelah selesai; belajar = bisa cek pembahasan per soal. */
export type AttemptMode = 'ujian' | 'belajar'
export type AttemptStatus = 'in_progress' | 'paused' | 'submitted'
export type EndReason = 'submit' | 'timeout' | 'pause-expired'

export interface CatResult {
  count: number
  score: number
  max: number
  correct: number
  wrong: number
  empty: number
  passing: number
}

export interface AttemptResult {
  perCat: Partial<Record<Category, CatResult>>
  total: number
  maxTotal: number
  passingTotal: number
  passed: boolean
  correct: number
  wrong: number
  empty: number
  usedSec: number
  /** true bila jumlah soal ≠ konfigurasi resmi sehingga ambang batas diskalakan. */
  scaled: boolean
}

export interface Attempt {
  id: string
  userId: string
  kind: AttemptKind
  mode: AttemptMode
  title: string
  packageId?: string
  configId: string
  questionIds: string[]
  /** Teks, opsi, dan kunci soal saat attempt dimulai (penilaian & pembahasan tidak ikut berubah bila soal diedit). */
  questionSnapshot?: Record<string, Pick<Question, 'text' | 'options' | 'answer'>>
  answers: Record<string, string>
  /** Waktu aktif per soal (kumulatif, dikirim bersama autosave). */
  timings?: Record<string, QuestionTiming>
  flagged: string[]
  /** Soal yang sudah dicek pembahasannya (mode belajar); jawabannya terkunci. */
  revealed: string[]
  status: AttemptStatus
  startedAt: string
  /** null = tanpa timer */
  durationSec: number | null
  /** Detik aktif yang sudah terpakai sebelum sesi berjalan terakhir. */
  activeSec: number
  /** Kapan timer terakhir dijalankan (null saat pause/selesai). Waktu = server. */
  runStartedAt: string | null
  pausedAt: string | null
  wasPaused: boolean
  lastActivityAt: string
  finishedAt?: string
  endReason?: EndReason
  result?: AttemptResult
}

export interface QuestionTiming {
  /** Detik aktif di soal ini (jeda, tab tersembunyi, dan membaca pembahasan tidak dihitung). */
  sec: number
  visits: number
  /** Berapa kali jawaban diganti (pilihan pertama tidak dihitung). */
  changes: number
}

export type TxStatus =
  | 'Menunggu pembayaran'
  | 'Berhasil'
  | 'Gagal'
  | 'Kedaluwarsa'
  | 'Menunggu verifikasi manual'
  | 'Diverifikasi admin'
  | 'Dibatalkan'

export interface Transaction {
  id: string
  userId: string
  /** Paket yang dibeli (snapshot saat transaksi dibuat: nama & durasi tidak ikut berubah bila admin mengubah paket). */
  planId: string | null
  planName: string
  durationDays: number
  amount: number
  status: TxStatus
  createdAt: string
  expiresAt: string
  paidAt?: string
  qrisString: string
  proof?: string
  notes: { at: string; by: string; text: string }[]
}

export interface Announcement {
  id: string
  title: string
  body: string
  createdAt: string
  kind: 'info' | 'promo'
  active: boolean
}

// ───────────────────────── DTO ─────────────────────────

export interface MeDTO {
  id: string
  name: string
  email: string
  role: 'user' | 'admin'
  premium: { active: boolean; until: string | null }
  dailyTarget: number
  createdAt: string
  /** Metode masuk yang terhubung. */
  authProviders: AuthProvider[]
  /** Versi Syarat/Privasi terbaru belum disetujui → aplikasi menampilkan modal persetujuan. */
  needsConsent: boolean
  /** Akun dijadwalkan dihapus (masa tenggang); null bila tidak. */
  deletionScheduledAt: string | null
  /** Laporan soal yang sudah ditindaklanjuti dan belum dibaca. */
  unseenReports: number
}

export type AuthProvider = 'password' | 'google'

export interface AuthDTO {
  token: string
  user: MeDTO
  /** Login Google: akun baru dibuat. */
  isNewUser?: boolean
}

export interface DeviceDTO extends Device {
  current: boolean
}

export interface Recommendation {
  id: string
  tone: 'warn' | 'info' | 'good'
  title: string
  body: string
  action: { label: string; to: string }
}

export interface DashboardDTO {
  practiceCount: number
  avgScorePct: number
  correctPct: number
  weakest: { category: Category; correctPct: number } | null
  perCatAvgPct: Record<Category, number>
  weekly: { day: string; count: number }[]
  todayCount: number
  dailyTarget: number
  streakDays: number
  recommendations: Recommendation[]
  /** Soal aktif di Bank Kesalahan per komponen. */
  reviewBank: Record<Category, number>
  /** Rata-rata detik per soal per komponen pada 10 tryout terakhir (lama → baru). */
  pacingTrend: { attemptId: string; finishedAt: string; perCat: Partial<Record<Category, number>> }[]
  idealSec: number
  lastTryout: { attemptId: string; title: string; total: number; maxTotal: number; passed: boolean; finishedAt: string } | null
  activeAttempt: { attemptId: string; title: string; kind: AttemptKind; status: AttemptStatus } | null
  announcements: Announcement[]
}

export interface MaterialSummaryDTO {
  id: string
  slug: string
  title: string
  category: MaterialCategory
  subcategory: string
  theme: string
  level: Level
  premium: boolean
  locked: boolean
  readMinutes: number
}

export interface MaterialDTO extends MaterialSummaryDTO {
  source: string
  /** Bila locked, hanya berisi pratinjau. */
  content: string
}

export interface PackageSummaryDTO {
  id: string
  name: string
  description: string
  kind: 'latihan' | 'tryout'
  questionCount: number
  composition: Record<Category, number>
  durationMin: number | null
  premium: boolean
  locked: boolean
  inProgressAttemptId: string | null
  lastScore: { total: number; maxTotal: number } | null
}

/** Soal saat ujian — TANPA kunci jawaban & bobot. */
export interface ExamQuestionDTO {
  id: string
  category: Category
  subcategory: string
  imageUrl?: string | null
  text: string
  options: { key: string; text: string }[]
}

export interface RevealDTO {
  questionId: string
  correctKey: string | null
  scores: Record<string, number> | null
  userKey: string | null
  isCorrect: boolean
  explanation: string
  reference: string
  optionExplanations?: Record<string, string> | null
}

export interface ExamSessionDTO {
  id: string
  title: string
  kind: AttemptKind
  mode: AttemptMode
  status: AttemptStatus
  questions: ExamQuestionDTO[]
  answers: Record<string, string>
  flagged: string[]
  reveals: Record<string, RevealDTO>
  durationSec: number | null
  endsAt: string | null
  remainingSec: number | null
  usedSec: number
  serverTime: string
  wasPaused: boolean
  /** Waktu per soal yang sudah tersimpan di server (lanjut dihitung setelah reload). */
  timings: Record<string, QuestionTiming>
  /** Soal yang sudah di-bookmark peserta (ikon Simpan setelah soal dicek). */
  bookmarks: string[]
}

export interface StartAttemptBody {
  /** review-bank = Bank Kesalahan, bookmarks = soal yang disimpan. */
  source: 'package' | 'custom' | 'cat' | 'review-bank' | 'bookmarks'
  mode: AttemptMode
  packageId?: string
  category?: Category | 'Campuran'
  level?: Level | 'Semua'
  count?: number
  /** null = tanpa timer */
  durationMin?: number | null
  /** custom: tandai sebagai tryout bebas (bukan latihan) */
  asTryout?: boolean
  /** custom: latihan per subkategori (semua soal subkategori tsb.) */
  subcategoryId?: string
  /** review-bank: ikut ambil soal yang dulu dibiarkan kosong. */
  includeEmpty?: boolean
}

/** Subkategori latihan untuk peserta beserta jumlah soal latihan yang tayang. */
export interface PracticeSubcategoryDTO {
  id: string
  category: Category
  name: string
  /** Soal yang bisa dikerjakan akun ini. */
  questionCount: number
  /** Soal premium yang terkunci untuk akun free. */
  lockedCount: number
}

export interface ResultDTO {
  attemptId: string
  title: string
  kind: AttemptKind
  mode: AttemptMode
  finishedAt: string
  endReason: EndReason
  wasPaused: boolean
  rankingEligible: boolean
  result: AttemptResult
  config: { label: string; passing: ScoringConfig['passing']; composition: Record<Category, number> }
  previous: { attemptId: string; total: number; maxTotal: number; finishedAt: string }[]
  weakSubcategories: { category: Category; subcategory: string; wrong: number; total: number }[]
  /** Persentil terhadap Simulasi CAT peserta lain yang layak ranking; null bila pembanding belum cukup. */
  percentile: number | null
  /** Jumlah pembanding yang dipakai untuk persentil. */
  percentileSample?: number | null
  /** Soal attempt ini yang (masih) masuk Bank Kesalahan. */
  reviewBankAdded: number
  /** null bila attempt tidak punya data waktu (attempt lama). */
  timing: TimingSummaryDTO | null
}

export interface TimingSummaryDTO {
  /** Tempo ideal per soal dari konfigurasi aktif (durasi ÷ jumlah soal). */
  idealSec: number
  slowFactor: number
  fastFactor: number
  perCat: Partial<Record<Category, { avgSec: number; count: number }>>
  slowest: { no: number; questionId: string; category: Category; subcategory: string; sec: number; status: 'benar' | 'salah' | 'kosong' }[]
  quadrants: { fastCorrect: number; slowCorrect: number; fastWrong: number; slowWrong: number }
  /** Untuk grafik sebar: satu titik per soal yang dijawab. */
  points: { no: number; category: Category; sec: number; correct: boolean }[]
  /** Hanya bila attempt berakhir karena waktu habis. */
  emptyByTimeout: Partial<Record<Category, number>> | null
  changedOften: { no: number; questionId: string; changes: number; finalCorrect: boolean }[]
  tips: { text: string; action?: { label: string; to: string } }[]
}

export interface ReviewItemDTO {
  no: number
  id: string
  category: Category
  subcategory: string
  level: Level
  text: string
  options: Option[]
  correctKey: string | null
  userKey: string | null
  status: 'benar' | 'salah' | 'kosong'
  points: number
  /** null bila pembahasan terkunci (akun free). */
  explanation: string | null
  reference: string | null
  imageUrl?: string | null
  optionExplanations?: Record<string, string> | null
  /** Kunci/bobot diubah admin setelah attempt ini dimulai (skor lama tidak dihitung ulang). */
  keyUpdatedAt?: string | null
  bookmarked: boolean
  timeSpentSec?: number | null
  visits?: number | null
  answerChanges?: number | null
  /** Statistik peserta (bila soal sudah dijawab ≥ 30 peserta). */
  peerMedianSec?: number | null
  peerCorrectPct?: number | null
}

export interface HistoryItemDTO {
  attemptId: string
  title: string
  kind: AttemptKind
  mode: AttemptMode
  status: AttemptStatus
  startedAt: string
  finishedAt?: string
  total?: number
  maxTotal?: number
  passed?: boolean
  wasPaused: boolean
}

export interface PaymentDTO {
  id: string
  planId: string | null
  planName: string
  durationDays: number
  amount: number
  status: TxStatus
  qrisString: string
  createdAt: string
  expiresAt: string
  paidAt?: string
}

export interface AdminStatsDTO {
  users: number
  newUsers7d: number
  premiumUsers: number
  revenue: number
  revenue7d: { day: string; amount: number }[]
  pendingManual: number
  avgTryoutScore: number
  attempts: number
  questions: { total: number; active: number; needReview: number }
  /** Pendapatan & jumlah transaksi lunas per paket (sepanjang waktu). */
  revenueByPlan: { planName: string; count: number; amount: number }[]
  /** Laporan soal berstatus baru. */
  newReports: number
  /** Akun yang menunggu penghapusan. */
  pendingDeletion: number
}

export interface AdminUserDTO {
  id: string
  name: string
  email: string
  role: 'user' | 'admin'
  premiumUntil: string | null
  createdAt: string
  devices: Device[]
  attempts: number
  suspended: boolean
  /** 10 tindakan admin terakhir atas akun ini (terbaru dulu). */
  audit?: { at: string; by: string; action: string; note: string }[]
  authProviders?: AuthProvider[]
  deletionRequestedAt?: string | null
}

export interface AdminTxDTO extends Transaction {
  userName: string
  userEmail: string
}

export interface ApiErrorBody {
  code: string
  message: string
  data?: unknown
}

export interface Paginated<T> {
  items: T[]
  page: number
  perPage: number
  total: number
}

// ───────────────────────── F1 · Laporan soal ─────────────────────────

export type ReportCategory = 'kunci_salah' | 'pembahasan_salah' | 'soal_ambigu' | 'typo' | 'bobot_tkp' | 'lainnya'
export const REPORT_CATEGORIES: { id: ReportCategory; label: string }[] = [
  { id: 'kunci_salah', label: 'Kunci jawaban salah' },
  { id: 'pembahasan_salah', label: 'Pembahasan keliru atau kurang jelas' },
  { id: 'soal_ambigu', label: 'Soal ambigu / ada lebih dari satu jawaban benar' },
  { id: 'typo', label: 'Salah ketik / format / gambar rusak' },
  { id: 'bobot_tkp', label: 'Bobot TKP tidak masuk akal' },
  { id: 'lainnya', label: 'Lainnya' },
]
export const reportCategoryLabel = (c: ReportCategory) => REPORT_CATEGORIES.find((x) => x.id === c)?.label ?? c

export type ReportStatus = 'baru' | 'ditinjau' | 'diperbaiki' | 'ditolak' | 'duplikat'
export const OPEN_REPORT_STATUSES: ReportStatus[] = ['baru', 'ditinjau']
export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = {
  baru: 'Baru',
  ditinjau: 'Sedang ditinjau',
  diperbaiki: 'Diperbaiki',
  ditolak: 'Ditolak',
  duplikat: 'Duplikat',
}
/** Batas laporan per peserta per hari (WIB). */
export const REPORTS_PER_DAY = 20
/** Soal dengan laporan "kunci salah" terbuka sebanyak ini ditandai "Perlu cek segera". */
export const URGENT_KEY_REPORTS = 3

export interface ReportBody {
  category: ReportCategory
  message: string
  attemptId?: string
}

export interface MyReportDTO {
  id: string
  questionId: string
  questionText: string
  category: ReportCategory
  message: string
  status: ReportStatus
  adminNote: string | null
  createdAt: string
  closedAt: string | null
  /** Ditutup admin sejak terakhir daftar laporan dibuka. */
  unseen: boolean
}

export interface AdminReportDTO {
  id: string
  userName: string
  userEmail: string
  attemptId: string | null
  category: ReportCategory
  message: string
  status: ReportStatus
  adminNote: string | null
  handledBy: string | null
  createdAt: string
  closedAt: string | null
}

export interface AdminReportGroupDTO {
  question: Question
  count: number
  openCount: number
  topCategory: ReportCategory
  lastAt: string
  urgent: boolean
  reports: AdminReportDTO[]
}

/** Baris bank soal admin: soal + sinyal laporan & statistik peserta. */
export interface AdminQuestionDTO extends Question {
  openReports?: number
  urgent?: boolean
  stats?: { answered: number; pctCorrect: number; medianSec: number | null } | null
}

// ───────────────────────── F2 · Bank Kesalahan & bookmark ─────────────────────────

export type ReviewStatus = 'aktif' | 'dikuasai'
/** Soal "dikuasai" setelah benar sebanyak ini berturut-turut. */
export const MASTERY_STREAK = 2
export const MAX_BOOKMARKS = 500

export interface ReviewBankSummaryDTO {
  perCat: Record<Category, { active: number; mastered: number; locked: number }>
  subcategories: { id: string; category: Category; name: string; active: number; mastered: number }[]
  bookmarks: number
}

export interface ReviewBankItemDTO {
  questionId: string
  category: Category
  subcategoryId: string
  subcategory: string
  text: string
  status: ReviewStatus
  lastReason: 'salah' | 'kosong'
  wrongCount: number
  correctStreak: number
  lastAnsweredAt: string
  /** Soal premium untuk akun yang premiumnya sudah habis: tercatat, tapi tidak ikut latihan. */
  locked: boolean
}

export interface BookmarkDTO {
  questionId: string
  category: Category
  subcategory: string
  text: string
  createdAt: string
  locked: boolean
}

// ───────────────────────── F3 · Impor CSV & media ─────────────────────────

export type ImportMode = 'add' | 'upsert'
export type ImportRowStatus = 'valid' | 'peringatan' | 'error'

/** Satu baris CSV yang sudah dipetakan ke field soal. */
export interface ImportRowData {
  externalCode: string
  category: string
  subcategory: string
  type: string
  level: string
  access: string
  text: string
  options: string[]
  answer: string
  scores: string[]
  explanation: string
  optionExplanations: string[]
  reference: string
  imageUrl: string
  tags: string[]
}

export interface ImportRowDTO {
  row: number
  status: ImportRowStatus
  messages: string[]
  data: ImportRowData
}

export interface ImportPreviewDTO {
  batchId: string
  fileName: string
  delimiter: ',' | ';'
  totalRows: number
  counts: Record<ImportRowStatus, number>
  unknownColumns: string[]
  rows: ImportRowDTO[]
}

export interface ImportCommitBody {
  mode: ImportMode
  autoCreateSubcategory: boolean
}

export interface ImportBatchDTO {
  id: string
  fileName: string
  adminName: string
  mode: ImportMode | null
  totalRows: number
  added: number
  updated: number
  skipped: number
  status: 'preview' | 'done' | 'rolled_back'
  createdAt: string
}

export interface MediaDTO {
  id: string
  url: string
  fileName: string
  size: number
  createdAt: string
}

// ───────────────────────── F4 · Bantuan ─────────────────────────

export type FaqCategory = 'Akun' | 'Pembayaran' | 'Latihan & Tryout' | 'Skor' | 'Lainnya'
export const FAQ_CATEGORIES: FaqCategory[] = ['Akun', 'Pembayaran', 'Latihan & Tryout', 'Skor', 'Lainnya']

export interface FaqDTO {
  id: string
  category: FaqCategory
  question: string
  answer: string
  sortOrder: number
  active: boolean
}

export interface SupportInfoDTO {
  /** Format internasional tanpa "+", mis. 6281288312512. */
  whatsapp: string
  hours: string
  faqs: FaqDTO[]
}

// ───────────────────────── F5 · Legal & hapus akun ─────────────────────────

export type LegalType = 'privacy' | 'terms'
/** Masa tenggang sebelum data akun dianonimkan. */
export const DELETION_GRACE_DAYS = 7

export interface LegalDocDTO {
  type: LegalType
  version: number
  content: string
  /** Ringkasan perubahan dari versi sebelumnya (modal persetujuan ulang). */
  changeSummary: string
  effectiveAt: string
}

export interface DeleteAccountBody {
  confirm: string
  password?: string
  /** Akun tanpa password: re-auth Google. */
  googleCredential?: string
}

// ───────────────────────── F6 · Analitik ─────────────────────────

export type AnalyticsEventName =
  | 'landing_view' | 'signup_started' | 'signup_completed' | 'attempt_started' | 'attempt_submitted' | 'first_attempt_submitted'
  | 'paywall_view' | 'payment_created' | 'payment_paid' | 'review_bank_started' | 'question_reported' | 'help_whatsapp_clicked' | 'web_vital'
/** Event yang boleh dikirim klien; sisanya dicatat server agar tidak bisa dipalsukan/terlewat. */
export const CLIENT_EVENTS: AnalyticsEventName[] = ['landing_view', 'signup_started', 'paywall_view', 'help_whatsapp_clicked', 'web_vital']

export interface AnalyticsEventBody {
  name: AnalyticsEventName
  props?: Record<string, string | number | boolean>
  path: string
  anonId: string
  at: string
}

export interface FunnelDTO {
  days: number
  steps: { key: string; label: string; count: number; pctOfPrev: number | null }[]
  vitals: { metric: 'LCP' | 'INP' | 'CLS'; page: string; p75: number; samples: number; good: boolean }[]
}

// ───────────────────────── Paket Premium ─────────────────────────

/**
 * Paket akses yang bisa diatur admin (harga, durasi, deskripsi, kalimat iklan).
 * "free" hanya untuk tampilan perbandingan; paket berbayar = price > 0.
 */
export interface PremiumPlan {
  id: string
  name: string
  /** Rupiah. 0 untuk paket Free. */
  price: number
  /** Lama akses dalam hari. 0 untuk paket Free. */
  durationDays: number
  description: string
  /** Kalimat iklan singkat yang tampil di halaman utama & halaman Premium. */
  tagline: string
  features: string[]
  /** Label kecil, mis. "Paling banyak dipilih". Kosong = tanpa label. */
  badge: string
  /** Paket yang ditonjolkan (rekomendasi). */
  highlight: boolean
  sortOrder: number
  active: boolean
}
export const isPaidPlan = (p: Pick<PremiumPlan, 'price'>) => p.price > 0
/** "30 hari" → "1 bulan", "90" → "3 bulan", "365" → "1 tahun". */
export function durationLabel(days: number) {
  if (days >= 365 && days % 365 === 0) return `${days / 365} tahun`
  if (days >= 30 && days % 30 === 0) return `${days / 30} bulan`
  return `${days} hari`
}
