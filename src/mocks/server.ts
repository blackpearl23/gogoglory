/**
 * Mock API server GoGoGlory — berjalan di browser.
 * Setiap route di sini memetakan 1:1 ke endpoint REST di docs/api-contract.md.
 * Saat backend Laravel siap, frontend cukup mengganti transport di shared/api/client.ts.
 *
 * Aturan keamanan yang dijaga sejak kontrak:
 *  - Soal saat ujian TIDAK menyertakan kunci jawaban / bobot.
 *  - Penilaian 100% di server.
 *  - Waktu ujian ditentukan server (runStartedAt + activeSec).
 *  - Setiap request membawa X-Device-Id (batas 3 perangkat).
 */
import type {
  AdminQuestionDTO, AdminStatsDTO, AdminTxDTO, AdminUserDTO, AnalyticsEventName, Announcement, Attempt, AttemptKind, AuthDTO, AuthProvider, Category, DashboardDTO,
  DeviceDTO, ExamSessionDTO, HistoryItemDTO, LegalType, Material, MaterialDTO, MaterialSummaryDTO, MeDTO, Package, PracticeSubcategoryDTO,
  PackageSummaryDTO, PaymentDTO, Question, QuestionTiming, Recommendation, ResultDTO, RevealDTO, ReviewItemDTO, ScoringConfig,
  StartAttemptBody, TimingSummaryDTO, Transaction, User, PremiumPlan,
  AdminReportDTO, AdminReportGroupDTO, AnalyticsEventBody, BookmarkDTO, DeleteAccountBody, FaqDTO, FunnelDTO, ImportBatchDTO, ImportMode, ImportPreviewDTO,
  ImportRowDTO, LegalDocDTO, MediaDTO, MyReportDTO, Paginated, QuestionType, ReportCategory, ReportStatus, ReviewBankItemDTO, ReviewBankSummaryDTO, ReviewStatus, SupportInfoDTO,
} from '../contracts/types'
import { isPaidPlan, CATEGORIES, LEVELS, RENEWAL_WINDOW_DAYS, QUESTION_TYPES, MATERIAL_CATEGORIES, MATERIAL_TRACKS, isStructuredCategory, isPracticeKind, DELETION_GRACE_DAYS, OPEN_REPORT_STATUSES, URGENT_KEY_REPORTS,
  CLIENT_EVENTS, FAQ_CATEGORIES, MAX_BOOKMARKS, REPORT_CATEGORIES, REPORTS_PER_DAY } from '../contracts/types'
import { canonicalLevel, errorsCsv, IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, normalizeText, readImport, templateCsv, validateRows, type ImportContext } from '../shared/lib/csvImport'
import { goodEnough, recordAnswer } from './progress'
import { addDays, isPremiumActive, shuffle, uid } from '../shared/lib/utils'
import {
  getDB, MAX_DEVICES, PAUSE_SESSION_HOURS, PAYMENT_EXPIRY_MIN, PREMIUM_DAYS, qrisFor, resetDB, saveDB, txId,
  type DB, type ImportBatchRec, type ReportRec, type Session,
} from './db'
import { isBest, pointsFor, scoreAttempt } from './scoring'
import { scoringConfigErrors } from '../shared/lib/scoringRules'

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public data?: unknown) {
    super(message)
  }
}

interface Ctx {
  db: DB
  user: User
  session: Session
  deviceId: string
  body: any
  query: URLSearchParams
  params: Record<string, string>
  now: Date
}
/** optional = publik, tetapi user dikenali bila token valid (mis. analitik). */
type Auth = 'public' | 'optional' | 'user' | 'admin'
type Handler = (c: Ctx) => unknown

const routes: { method: string; re: RegExp; keys: string[]; auth: Auth; handler: Handler }[] = []
function route(method: string, path: string, auth: Auth, handler: Handler) {
  const keys: string[] = []
  const re = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '$')
  routes.push({ method, re, keys, auth, handler })
}

/** Titik masuk tunggal, dipanggil oleh shared/api/client.ts. */
export function handle(method: string, url: string, body: unknown, headers: Record<string, string>) {
  const db = getDB()
  const [path, qs] = url.split('?')
  const now = new Date()
  try {
    sweep(db, now)
    for (const r of routes) {
      if (r.method !== method) continue
      const m = path.match(r.re)
      if (!m) continue
      const params: Record<string, string> = {}
      r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])))
      const deviceId = headers['X-Device-Id'] ?? 'unknown'
      let user = null as unknown as User
      let session = null as unknown as Session
      const token = (headers['Authorization'] ?? '').replace('Bearer ', '')
      if (r.auth === 'optional') {
        const s = db.sessions.find((x) => x.token === token)
        const u = s && db.users.find((x) => x.id === s.userId && x.devices.some((d) => d.id === s.deviceId && d.active))
        if (u && s) {
          user = u
          session = s
        }
      } else if (r.auth !== 'public') {
        const s = db.sessions.find((x) => x.token === token)
        if (!s) throw new HttpError(401, 'UNAUTHENTICATED', 'Sesi berakhir. Silakan masuk kembali.')
        const u = db.users.find((x) => x.id === s.userId)
        const dev = u?.devices.find((d) => d.id === s.deviceId)
        if (!u || !dev?.active || s.deviceId !== deviceId) {
          db.sessions = db.sessions.filter((x) => x !== s)
          saveDB()
          throw new HttpError(401, 'SESSION_REVOKED', 'Perangkat ini telah dikeluarkan dari akun.')
        }
        if (u.suspended) throw new HttpError(403, 'SUSPENDED', 'Akun dinonaktifkan. Hubungi admin.')
        if (r.auth === 'admin' && u.role !== 'admin') throw new HttpError(403, 'FORBIDDEN', 'Khusus admin.')
        dev.lastActive = now.toISOString()
        user = u
        session = s
        accountGate(db, u, path)
      }
      const out = r.handler({ db, user, session, deviceId, body: body ?? {}, query: new URLSearchParams(qs ?? ''), params, now })
      saveDB()
      return { status: 200, body: out ?? { ok: true } }
    }
    throw new HttpError(404, 'NOT_FOUND', `Endpoint ${method} ${path} tidak ditemukan.`)
  } catch (e) {
    saveDB()
    if (e instanceof HttpError) return { status: e.status, body: { code: e.code, message: e.message, data: e.data } }
    console.error(e)
    return { status: 500, body: { code: 'SERVER_ERROR', message: 'Terjadi kesalahan server.' } }
  }
}

// ───────────────────────── helpers ─────────────────────────

const iso = (d: Date) => d.toISOString()
const isPremium = (u: User) => isPremiumActive(u.premiumUntil)
const cfgOf = (db: DB, id?: string) => db.configs.find((c) => c.id === (id ?? db.activeConfigId)) ?? db.configs[0]
const qById = (db: DB, id: string) => db.questions.find((q) => q.id === id)!
/** Soal versi saat attempt dimulai: mengedit bank soal tidak mengubah hasil/pembahasan attempt lama. */
const attQ = (db: DB, a: Attempt, id: string): Question => ({ ...qById(db, id), ...(a.questionSnapshot?.[id] ?? {}) })
/** Soal pernah dilihat user: ada di attempt miliknya yang selesai, atau sudah dicek di mode belajar. */
const hasSeen = (db: DB, userId: string, qid: string) =>
  db.attempts.some((a) => a.userId === userId && a.questionIds.includes(qid) && (a.status === 'submitted' || a.revealed.includes(qid)))
const snapshotOf = (db: DB, ids: string[]) => Object.fromEntries(ids.map((id) => { const q = qById(db, id); return [id, { text: q.text, options: structuredClone(q.options), answer: q.answer }] }))
const live = (q: Question) => q.active && q.reviewed
const FREE_EXPLANATIONS = 5
/** Persentil baru ditampilkan bila sudah ada cukup pembanding nyata. */
const PERCENTILE_MIN_SAMPLES = 20

const authProviders = (u: User): AuthProvider[] => [...(u.password ? ['password' as const] : []), ...(u.googleSub ? ['google' as const] : [])]
const legalVersion = (db: DB, t: LegalType) => Math.max(0, ...db.legal.filter((d) => d.type === t).map((d) => d.version))
/** Peserta wajib menyetujui versi Syarat/Privasi terbaru sebelum memakai aplikasi (admin dikecualikan). */
const needsConsent = (db: DB, u: User) => u.role !== 'admin' && ((u.termsVersion ?? 0) < legalVersion(db, 'terms') || (u.privacyVersion ?? 0) < legalVersion(db, 'privacy'))
const deletionDue = (u: User) => (u.deletionRequestedAt ? iso(addDays(new Date(u.deletionRequestedAt), DELETION_GRACE_DAYS)) : null)

/** Route yang tetap bisa dipakai saat persetujuan tertunda / akun dijadwalkan hapus. */
const GATE_FREE = [/^\/me$/, /^\/me\/consent$/, /^\/me\/delete-request\/cancel$/, /^\/auth\/logout$/]
function accountGate(db: DB, u: User, path: string) {
  if (u.role === 'admin' || GATE_FREE.some((re) => re.test(path))) return
  if (u.deletionRequestedAt) throw new HttpError(403, 'DELETION_PENDING', 'Akun ini dijadwalkan untuk dihapus. Batalkan penghapusan untuk melanjutkan.')
  if (needsConsent(db, u)) throw new HttpError(403, 'CONSENT_REQUIRED', 'Setujui Syarat & Ketentuan dan Kebijakan Privasi terbaru untuk melanjutkan.')
}

function toMe(u: User, db: DB = getDB()): MeDTO {
  return {
    id: u.id, name: u.name, email: u.email, role: u.role, dailyTarget: u.dailyTarget, createdAt: u.createdAt,
    premium: { active: isPremium(u), until: u.premiumUntil },
    authProviders: authProviders(u),
    needsConsent: needsConsent(db, u),
    deletionScheduledAt: deletionDue(u),
    unseenReports: db.reports.filter((r) => r.userId === u.id && r.closedAt && (!r.seenByUserAt || r.seenByUserAt < r.closedAt)).length,
  }
}

/** Analitik first-party: event server dicatat di sini agar tidak bisa dipalsukan atau terlewat. */
function track(db: DB, name: AnalyticsEventName, userId: string | null, props: Record<string, unknown> = {}, now = new Date()) {
  db.analytics.push({ name, userId, anonId: null, props, path: '', at: iso(now) })
}
const cfgThreshold = (cfg: ScoringConfig) => cfg.tkpReviewThreshold ?? 4

function usedSec(a: Attempt, now: Date) {
  const run = a.status === 'in_progress' && a.runStartedAt ? (now.getTime() - new Date(a.runStartedAt).getTime()) / 1000 : 0
  return a.activeSec + run
}
function remainingSec(a: Attempt, now: Date) {
  return a.durationSec == null ? null : Math.max(0, a.durationSec - usedSec(a, now))
}

function finalize(db: DB, a: Attempt, reason: Attempt['endReason'], now: Date) {
  if (a.status === 'submitted') return
  const used = Math.round(a.durationSec == null ? usedSec(a, now) : Math.min(a.durationSec, usedSec(a, now)))
  a.activeSec = used
  a.runStartedAt = null
  a.status = 'submitted'
  a.endReason = reason
  a.finishedAt = iso(now)
  const qs = a.questionIds.map((id) => attQ(db, a, id))
  const cfg = cfgOf(db, a.configId)
  a.result = scoreAttempt(qs, a.answers, cfg, used)
  capTimings(a)
  // Bank Kesalahan: soal yang sudah dicek (mode belajar) sudah dicatat saat dicek.
  for (const q of qs) if (!a.revealed.includes(q.id)) recordAnswer(db.progress, { userId: a.userId, attemptId: a.id, q, key: a.answers[q.id], tkpThreshold: cfgThreshold(cfg), at: iso(now) })
  track(db, 'attempt_submitted', a.userId, { kind: a.kind, mode: a.mode }, now)
  if (!db.attempts.some((x) => x.userId === a.userId && x.id !== a.id && x.status === 'submitted')) track(db, 'first_attempt_submitted', a.userId, { kind: a.kind }, now)
}

/** Total waktu per soal tidak boleh melebihi waktu pengerjaan (+5 dtk toleransi); bila lewat, diskalakan turun proporsional. */
function capTimings(a: Attempt, used = a.activeSec) {
  const t = a.timings
  if (!t) return
  const cap = a.durationSec ?? Number.MAX_SAFE_INTEGER
  for (const v of Object.values(t)) v.sec = Math.min(v.sec, cap)
  const total = Object.values(t).reduce((s, v) => s + v.sec, 0)
  if (total > used + 5) {
    const f = used / total
    for (const v of Object.values(t)) v.sec = Math.floor(v.sec * f)
  }
}

/** Menjalankan aturan waktu: timer habis, pause kedaluwarsa, pembayaran kedaluwarsa. */
function sweep(db: DB, now: Date) {
  for (const a of db.attempts) {
    if (a.status === 'in_progress' && a.durationSec != null && remainingSec(a, now)! <= 0) finalize(db, a, 'timeout', now)
    if (a.status === 'paused' && a.pausedAt && now.getTime() - new Date(a.pausedAt).getTime() > PAUSE_SESSION_HOURS * 3600_000)
      finalize(db, a, 'pause-expired', now)
  }
  for (const t of db.transactions)
    if (t.status === 'Menunggu pembayaran' && new Date(t.expiresAt) < now) t.status = 'Kedaluwarsa'
  // Job harian di backend (gogoglory:purge-deleted-accounts): anonimkan akun yang lewat masa tenggang.
  for (const u of db.users) if (u.deletionRequestedAt && !u.deletedAt && deletionDue(u)! <= iso(now)) anonymize(db, u, now)
  // Retensi analitik 13 bulan.
  const cutoff = iso(addDays(now, -396))
  if (db.analytics.length && db.analytics[0].at < cutoff) db.analytics = db.analytics.filter((e) => e.at >= cutoff)
}

/**
 * Hapus data pribadi; attempt & transaksi tetap ada dengan referensi ke akun anonim
 * sehingga statistik soal dan pembukuan tetap benar. Email boleh dipakai mendaftar lagi.
 */
function anonymize(db: DB, u: User, now: Date) {
  u.name = 'Akun terhapus'
  u.email = `deleted-${u.id}@deleted.invalid`
  u.password = ''
  u.googleSub = null
  u.devices = []
  u.premiumUntil = null
  u.deletedAt = iso(now)
  db.sessions = db.sessions.filter((s) => s.userId !== u.id)
  db.bookmarks = db.bookmarks.filter((b) => b.userId !== u.id)
  db.reports.filter((r) => r.userId === u.id).forEach((r) => (r.message = ''))
  db.transactions.filter((t) => t.userId === u.id).forEach((t) => delete t.proof)
}

function ownAttempt(c: Ctx) {
  const a = c.db.attempts.find((x) => x.id === c.params.id)
  if (!a || (a.userId !== c.user.id && c.user.role !== 'admin')) throw new HttpError(404, 'NOT_FOUND', 'Attempt tidak ditemukan.')
  return a
}

/**
 * Akun free: pembahasan untuk N soal berbeda per hari (WIB). Soal yang pernah dibuka tetap terbuka,
 * jadi kuota tidak bisa diakali dengan mengulang latihan acak. Sama dengan ExamPresenter::explanationGate.
 */
function explanationGate(db: DB, u: User, now: Date) {
  if (isPremium(u)) return (_qid: string) => true
  const today = dayKey(now)
  const mine = db.explanationUnlocks.filter((x) => x.userId === u.id)
  const unlocked = new Set(mine.map((x) => x.questionId))
  let usedToday = mine.filter((x) => x.day === today).length
  return (qid: string) => {
    if (unlocked.has(qid)) return true
    if (usedToday >= FREE_EXPLANATIONS) return false
    db.explanationUnlocks.push({ userId: u.id, questionId: qid, day: today })
    unlocked.add(qid)
    usedToday++
    return true
  }
}

function reveal(db: DB, a: Attempt, q: Question, user: User, gate = explanationGate(db, user, new Date())): RevealDTO {
  const cfg = cfgOf(db, a.configId)
  const allowed = gate(q.id)
  return {
    questionId: q.id,
    correctKey: q.category === 'TKP' ? q.options.reduce((b, o) => ((o.score ?? 0) > (b.score ?? 0) ? o : b)).key : q.answer!,
    scores: q.category === 'TKP' ? Object.fromEntries(q.options.map((o) => [o.key, o.score ?? 0])) : null,
    userKey: a.answers[q.id] ?? null,
    isCorrect: isBest(q, a.answers[q.id], cfg),
    explanation: allowed ? q.explanation : '',
    reference: allowed ? q.reference : '',
    optionExplanations: allowed ? (q.optionExplanations ?? null) : null,
  }
}

function sessionDTO(db: DB, a: Attempt, user: User, now: Date): ExamSessionDTO {
  const rem = remainingSec(a, now)
  return {
    id: a.id, title: a.title, kind: a.kind, mode: a.mode, status: a.status,
    // ⚠️ Tanpa answer & score — hanya id, teks, dan opsi.
    questions: a.questionIds.map((id) => {
      const q = attQ(db, a, id)
      return { id: q.id, category: q.category, subcategory: q.subcategory, imageUrl: q.imageUrl ?? null, text: q.text, options: q.options.map((o) => ({ key: o.key, text: o.text })) }
    }),
    answers: a.answers,
    flagged: a.flagged,
    reveals: Object.fromEntries(a.revealed.map((id) => [id, reveal(db, a, attQ(db, a, id), user)])),
    durationSec: a.durationSec,
    remainingSec: rem == null ? null : Math.round(rem),
    usedSec: Math.round(usedSec(a, now)),
    endsAt: a.status === 'in_progress' && rem != null ? iso(new Date(now.getTime() + rem * 1000)) : null,
    serverTime: iso(now),
    wasPaused: a.wasPaused,
    timings: a.timings ?? {},
    bookmarks: db.bookmarks.filter((b) => b.userId === user.id && a.questionIds.includes(b.questionId)).map((b) => b.questionId),
  }
}

function newAttempt(c: Ctx, p: { kind: AttemptKind; title: string; packageId?: string; questionIds: string[]; durationSec: number | null; mode: Attempt['mode'] }): Attempt {
  const a: Attempt = {
    id: uid('att-'), userId: c.user.id, kind: p.kind, mode: p.mode, title: p.title, packageId: p.packageId,
    configId: c.db.activeConfigId, questionIds: p.questionIds, questionSnapshot: snapshotOf(c.db, p.questionIds), answers: {}, flagged: [], revealed: [],
    status: 'in_progress', startedAt: iso(c.now), durationSec: p.durationSec, activeSec: 0, runStartedAt: iso(c.now),
    pausedAt: null, wasPaused: false, lastActivityAt: iso(c.now),
  }
  c.db.attempts.push(a)
  track(c.db, 'attempt_started', c.user.id, { kind: a.kind, mode: a.mode }, c.now)
  return a
}

/** Aktifkan/perpanjang premium. Bila masih aktif, masa baru ditambahkan setelah tanggal berakhir. */
function grantPremium(u: User, now: Date, days = PREMIUM_DAYS) {
  const base = isPremium(u) ? new Date(u.premiumUntil!) : now
  u.premiumUntil = iso(addDays(base, days))
}

function required(v: unknown, msg: string) {
  if (v == null || (typeof v === 'string' && !v.trim())) throw new HttpError(422, 'VALIDATION', msg)
}

const DAY = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
/** Tanggal & hari di zona WIB (UTC+7, tanpa DST), bukan UTC: aktivitas 00.00–06.59 WIB tidak tergeser ke hari sebelumnya. */
const WIB_OFFSET_MS = 7 * 3600_000
const dayKey = (d: Date) => new Date(d.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10)
const dayLabel = (d: Date) => DAY[new Date(d.getTime() + WIB_OFFSET_MS).getUTCDay()]
const answeredCount = (a: Attempt) => Object.keys(a.answers).length

// ───────────────────────── Auth ─────────────────────────

function deviceName() {
  const ua = navigator.userAgent
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'macOS' : 'Linux'
  const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  return `${os} · ${br}`
}

function openSession(c: Ctx, u: User): AuthDTO {
  const dev = u.devices.find((d) => d.id === c.deviceId)
  if (dev) {
    dev.active = true
    dev.lastActive = iso(c.now)
  } else {
    const active = u.devices.filter((d) => d.active)
    if (u.role !== 'admin' && active.length >= MAX_DEVICES)
      throw new HttpError(403, 'DEVICE_LIMIT', `Akun aktif di ${MAX_DEVICES} perangkat. Logout dari salah satunya, atau hubungi admin.`, {
        devices: active.map((d) => ({ name: d.name, lastActive: d.lastActive })),
      })
    u.devices.push({ id: c.deviceId, name: deviceName(), lastActive: iso(c.now), active: true })
  }
  const token = uid('tok-') + uid()
  c.db.sessions.push({ token, userId: u.id, deviceId: c.deviceId, createdAt: iso(c.now) })
  return { token, user: toMe(u, c.db) }
}

const consentFields = (db: DB, now: Date) => ({ termsVersion: legalVersion(db, 'terms'), privacyVersion: legalVersion(db, 'privacy'), consentedAt: iso(now) })

route('POST', '/auth/register', 'public', (c) => {
  const { name, email, password, consent } = c.body as { name: string; email: string; password: string; consent?: boolean }
  if (!name || name.trim().length < 3) throw new HttpError(422, 'VALIDATION', 'Nama akun minimal 3 karakter.')
  if (!/^\S+@\S+\.\S+$/.test(email ?? '')) throw new HttpError(422, 'VALIDATION', 'Format email tidak valid.')
  if (!password || password.length < 6) throw new HttpError(422, 'VALIDATION', 'Password minimal 6 karakter.')
  if (consent !== true) throw new HttpError(422, 'VALIDATION', 'Centang persetujuan Syarat & Ketentuan dan Kebijakan Privasi.')
  if (c.db.users.some((u) => u.email.toLowerCase() === email.toLowerCase()))
    throw new HttpError(409, 'EMAIL_TAKEN', 'Email sudah terdaftar. Silakan masuk.')
  // Produksi: password di-hash (bcrypt/argon2) di server.
  const u: User = {
    id: uid('u-'), email: email.trim(), name: name.trim(), password, role: 'user', premiumUntil: null,
    createdAt: iso(c.now), devices: [], dailyTarget: 20, ...consentFields(c.db, c.now),
  }
  c.db.users.push(u)
  track(c.db, 'signup_completed', u.id, { method: 'email' }, c.now)
  return openSession(c, u)
})

route('POST', '/auth/login', 'public', (c) => {
  const { email, password } = c.body as { email: string; password: string }
  const u = c.db.users.find((x) => x.email.toLowerCase() === (email ?? '').trim().toLowerCase())
  if (!u || !u.password || u.password !== password) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email atau password salah.')
  if (u.suspended) throw new HttpError(403, 'SUSPENDED', 'Akun dinonaktifkan. Hubungi admin.')
  return openSession(c, u)
})

route('POST', '/auth/logout', 'user', (c) => {
  c.db.sessions = c.db.sessions.filter((s) => s.token !== c.session.token)
  const d = c.user.devices.find((x) => x.id === c.deviceId)
  if (d) d.active = false
})

// Mock tidak mengirim email: tautan reset dicetak ke console (sama formatnya dengan email backend).
route('POST', '/auth/forgot-password', 'public', (c) => {
  const email = String(c.body?.email ?? '').trim().toLowerCase()
  const u = c.db.users.find((x) => x.email.toLowerCase() === email)
  if (u && !u.password) console.info(`[mock] Email ke ${u.email}: "Akun ini masuk dengan Google." (tidak ada tautan reset)`)
  else if (u) {
    const token = crypto.randomUUID().replace(/-/g, '')
    c.db.resetTokens = c.db.resetTokens.filter((t) => t.email !== email).concat({ email, token, expiresAt: iso(new Date(c.now.getTime() + 60 * 60_000)) })
    console.info(`[mock] Tautan reset password: ${location.origin}/reset-password?token=${token}&email=${encodeURIComponent(u.email)}`)
  }
  return { ok: true } // respons selalu sama agar tidak membocorkan email terdaftar
})
route('POST', '/auth/reset-password', 'public', (c) => {
  const { token, email, password } = c.body as { token: string; email: string; password: string }
  const rec = c.db.resetTokens.find((t) => t.email === String(email ?? '').toLowerCase() && t.token === token && t.expiresAt > iso(c.now))
  if (!rec) throw new HttpError(422, 'VALIDATION', 'Tautan reset tidak valid atau sudah kedaluwarsa. Minta tautan baru.')
  if (!password || password.length < 6) throw new HttpError(422, 'VALIDATION', 'Password minimal 6 karakter.')
  const u = c.db.users.find((x) => x.email.toLowerCase() === rec.email)!
  u.password = password
  u.devices.forEach((d) => (d.active = false))
  c.db.sessions = c.db.sessions.filter((s) => s.userId !== u.id)
  c.db.resetTokens = c.db.resetTokens.filter((t) => t !== rec) // sekali pakai
  return { ok: true }
})

route('GET', '/me', 'user', (c) => toMe(c.user, c.db))

route('PATCH', '/me', 'user', (c) => {
  const { name, dailyTarget } = c.body as { name?: string; dailyTarget?: number }
  if (name != null) {
    if (name.trim().length < 3) throw new HttpError(422, 'VALIDATION', 'Nama akun minimal 3 karakter.')
    c.user.name = name.trim()
  }
  if (dailyTarget != null) c.user.dailyTarget = Math.max(5, Math.min(200, Math.round(dailyTarget)))
  return toMe(c.user, c.db)
})

route('GET', '/me/devices', 'user', (c): DeviceDTO[] =>
  c.user.devices.filter((d) => d.active).map((d) => ({ ...d, current: d.id === c.deviceId })),
)

route('DELETE', '/me/devices/:id', 'user', (c) => {
  const d = c.user.devices.find((x) => x.id === c.params.id)
  if (!d) throw new HttpError(404, 'NOT_FOUND', 'Perangkat tidak ditemukan.')
  d.active = false
  c.db.sessions = c.db.sessions.filter((s) => !(s.userId === c.user.id && s.deviceId === d.id))
})

// ───────────────────────── Dashboard ─────────────────────────

route('GET', '/dashboard/summary', 'user', (c): DashboardDTO => {
  const mine = c.db.attempts.filter((a) => a.userId === c.user.id)
  const done = mine.filter((a) => a.status === 'submitted' && a.result).sort((a, b) => a.finishedAt!.localeCompare(b.finishedAt!))
  const perCat = Object.fromEntries(CATEGORIES.map((k) => [k, { score: 0, max: 0, correct: 0, count: 0 }])) as Record<Category, { score: number; max: number; correct: number; count: number }>
  let correct = 0
  let count = 0
  for (const a of done)
    for (const k of CATEGORIES) {
      const r = a.result!.perCat[k]
      if (!r) continue
      Object.assign(perCat[k], { score: perCat[k].score + r.score, max: perCat[k].max + r.max, correct: perCat[k].correct + r.correct, count: perCat[k].count + r.count })
      correct += r.correct
      count += r.count
    }
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
  const perCatAvgPct = Object.fromEntries(CATEGORIES.map((k) => [k, pct(perCat[k].score, perCat[k].max)])) as Record<Category, number>
  const withData = CATEGORIES.filter((k) => perCat[k].count > 0)
  const weakestCat = withData.sort((x, y) => perCat[x].correct / perCat[x].count - perCat[y].correct / perCat[y].count)[0]

  const weekly = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(c.now, i - 6)
    const key = dayKey(d)
    return { day: dayLabel(d), count: done.filter((a) => dayKey(new Date(a.finishedAt!)) === key).reduce((s, a) => s + answeredCount(a), 0) }
  })
  const todayCount = weekly[6].count
  const activeDays = new Set(done.map((a) => dayKey(new Date(a.finishedAt!))))
  let streak = 0
  for (let i = activeDays.has(dayKey(c.now)) ? 0 : 1; activeDays.has(dayKey(addDays(c.now, -i))); i++) streak++

  // Rekomendasi berbasis aturan (PRD 8.6)
  const recs: Recommendation[] = []
  const last = done[done.length - 1]
  const idleDays = last ? Math.floor((c.now.getTime() - new Date(last.finishedAt!).getTime()) / 86400000) : null
  if (!done.length) {
    recs.push({ id: 'start', tone: 'info', title: 'Mulai dari tryout mini', body: 'Kerjakan 15 soal campuran untuk memetakan kemampuan awalmu.', action: { label: 'Mulai tryout mini', to: '/tryout' } })
  } else {
    if (idleDays != null && idleDays >= 2)
      recs.push({ id: 'idle', tone: 'warn', title: `Sudah ${idleDays} hari tidak latihan`, body: `Kejar targetmu: ${c.user.dailyTarget} soal hari ini. Konsistensi lebih penting daripada maraton.`, action: { label: 'Latihan 10 soal cepat', to: '/latihan?cepat=1' } })
    const errRate = (k: Category) => (perCat[k].count ? 1 - perCat[k].correct / perCat[k].count : -1)
    const worst = [...withData].sort((x, y) => errRate(y) - errRate(x))[0]
    if (worst && worst !== 'TKP')
      recs.push({ id: 'worst', tone: 'warn', title: `Kesalahan ${worst} paling tinggi`, body: `${Math.round(errRate(worst) * 100)}% jawaban ${worst} masih salah atau kosong. Ulangi materi inti lalu latihan per kategori.`, action: { label: `Latihan ${worst}`, to: `/latihan?kategori=${worst}` } })
    const cfg = cfgOf(c.db)
    const tkpTarget = Math.round((cfg.passing.TKP / (cfg.composition.TKP * cfg.tkpMax)) * 100)
    if (perCat.TKP.count && perCatAvgPct.TKP < tkpTarget)
      recs.push({ id: 'tkp', tone: 'warn', title: 'Nilai TKP di bawah ambang batas', body: `Rata-rata TKP-mu ${perCatAvgPct.TKP}%, padahal ambang batas setara ${tkpTarget}%. Pelajari ciri jawaban bernilai 5.`, action: { label: 'Baca strategi TKP', to: '/materi/enam-aspek-tkp' } })
    const pcts = done.map((a) => a.result!.total / a.result!.maxTotal)
    if (pcts.length >= 4) {
      const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length
      const half = Math.floor(pcts.length / 2)
      const diff = Math.round((avg(pcts.slice(half)) - avg(pcts.slice(0, half))) * 100)
      if (diff > 3) recs.push({ id: 'up', tone: 'good', title: `Skormu naik ${diff} poin persen`, body: 'Pertahankan ritme. Coba simulasi CAT untuk menguji daya tahan.', action: { label: 'Simulasi CAT', to: '/tryout' } })
      else if (diff <= 3 && diff >= -3) recs.push({ id: 'flat', tone: 'info', title: 'Skormu cenderung stagnan', body: 'Ulangi materi bagian terlemah, lalu kerjakan ulang paket yang sudah selesai.', action: { label: 'Buka materi', to: '/materi' } })
    }
  }

  // Bank Kesalahan & tempo (PRD F2/F8)
  const cfgNow = cfgOf(c.db)
  const ideal = idealSecOf(cfgNow)
  const slowF = cfgNow.paceSlowFactor ?? 1.5
  const reviewBank = Object.fromEntries(CATEGORIES.map((k) => [k, c.db.progress.filter((p) => p.userId === c.user.id && p.reviewStatus === 'aktif' && p.category === k && live(qById(c.db, p.questionId))).length])) as Record<Category, number>
  const pacingTrend = done
    .filter((a) => !isPracticeKind(a.kind) && a.timings && Object.keys(a.timings).length)
    .slice(-10)
    .map((a) => {
      const perCat: Partial<Record<Category, number>> = {}
      for (const k of CATEGORIES) {
        const secs = a.questionIds.filter((id) => qById(c.db, id).category === k).map((id) => a.timings![id]?.sec ?? 0).filter((s) => s > 0)
        if (secs.length) perCat[k] = Math.round(secs.reduce((s, x) => s + x, 0) / secs.length)
      }
      return { attemptId: a.id, finishedAt: a.finishedAt!, perCat }
    })
  const lastTwo = pacingTrend.slice(-2)
  const slowCat = lastTwo.length === 2 ? CATEGORIES.find((k) => lastTwo.every((p) => (p.perCat[k] ?? 0) > slowF * ideal)) : undefined
  if (slowCat)
    recs.unshift({ id: 'pace', tone: 'warn', title: `Latih kecepatan ${slowCat}`, body: `Dua tryout terakhir, rata-rata ${slowCat}-mu di atas ${fmtMinSec(Math.round(slowF * ideal))}/soal. Coba latihan 10 soal dengan timer 9 menit.`, action: { label: `Latihan ${slowCat}`, to: `/latihan/kategori/${slowCat}` } })
  const bankCat = CATEGORIES.filter((k) => reviewBank[k] >= 10).sort((x, y) => reviewBank[y] - reviewBank[x])[0]
  if (bankCat)
    recs.unshift({ id: 'bank', tone: 'info', title: `Kamu punya ${reviewBank[bankCat]} soal ${bankCat} yang perlu diulang`, body: 'Ulangi soal yang pernah salah sampai dikuasai (2 kali benar berturut-turut).', action: { label: 'Ulang soal', to: '/ulang' } })

  const lastTry = [...done].reverse().find((a) => !isPracticeKind(a.kind))
  const active = mine.filter((a) => a.status !== 'submitted').sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt))[0]

  return {
    practiceCount: done.length,
    avgScorePct: done.length ? Math.round((done.reduce((s, a) => s + a.result!.total / a.result!.maxTotal, 0) / done.length) * 100) : 0,
    correctPct: pct(correct, count),
    weakest: weakestCat ? { category: weakestCat, correctPct: pct(perCat[weakestCat].correct, perCat[weakestCat].count) } : null,
    perCatAvgPct,
    weekly,
    todayCount,
    dailyTarget: c.user.dailyTarget,
    streakDays: streak,
    recommendations: recs.slice(0, 3),
    reviewBank,
    pacingTrend,
    idealSec: ideal,
    lastTryout: lastTry ? { attemptId: lastTry.id, title: lastTry.title, total: lastTry.result!.total, maxTotal: lastTry.result!.maxTotal, passed: lastTry.result!.passed, finishedAt: lastTry.finishedAt! } : null,
    activeAttempt: active ? { attemptId: active.id, title: active.title, kind: active.kind, status: active.status } : null,
    announcements: c.db.announcements.filter((a) => a.active).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  }
})

// ───────────────────────── Materi ─────────────────────────

function materialSummary(m: Material, u: User): MaterialSummaryDTO {
  return { id: m.id, slug: m.slug, title: m.title, category: m.category, subcategory: m.subcategory, theme: m.theme ?? '', level: m.level, premium: m.premium, locked: m.premium && !isPremium(u), readMinutes: m.readMinutes }
}

route('GET', '/materials', 'user', (c) => {
  const cat = c.query.get('category')
  return c.db.materials.filter((m) => !cat || m.category === cat).map((m) => materialSummary(m, c.user))
})

route('GET', '/materials/:slug', 'user', (c): MaterialDTO => {
  const m = c.db.materials.find((x) => x.slug === c.params.slug)
  if (!m) throw new HttpError(404, 'NOT_FOUND', 'Materi tidak ditemukan.')
  const s = materialSummary(m, c.user)
  return { ...s, source: m.source, content: s.locked ? m.content.split('\n\n').slice(0, 2).join('\n\n') : m.content }
})

// ───────────────────────── Paket & konfigurasi ─────────────────────────

function composition(db: DB, ids: string[]) {
  const r: Record<Category, number> = { TWK: 0, TIU: 0, TKP: 0 }
  ids.forEach((id) => r[qById(db, id).category]++)
  return r
}

route('GET', '/packages', 'user', (c): PackageSummaryDTO[] => {
  const type = c.query.get('type')
  return c.db.packages
    .filter((p) => p.active && (!type || p.kind === type))
    .map((p) => {
      const ids = p.questionIds.filter((id) => live(qById(c.db, id)))
      const mine = c.db.attempts.filter((a) => a.userId === c.user.id && a.packageId === p.id)
      const inProg = mine.find((a) => a.status !== 'submitted')
      const lastDone = mine.filter((a) => a.result).sort((a, b) => b.finishedAt!.localeCompare(a.finishedAt!))[0]
      return {
        id: p.id, name: p.name, description: p.description, kind: p.kind, questionCount: ids.length, composition: composition(c.db, ids),
        durationMin: p.durationMin, premium: p.premium, locked: p.premium && !isPremium(c.user),
        inProgressAttemptId: inProg?.id ?? null,
        lastScore: lastDone ? { total: lastDone.result!.total, maxTotal: lastDone.result!.maxTotal } : null,
      }
    })
})

route('GET', '/scoring-config/active', 'user', (c) => {
  const cfg = cfgOf(c.db)
  const pool = c.db.questions.filter((q) => live(q) && q.type === 'tryout' && (isPremium(c.user) || !q.premium))
  const available = Object.fromEntries(CATEGORIES.map((k) => [k, Math.min(cfg.composition[k], pool.filter((q) => q.category === k).length)]))
  return { config: cfg, available }
})

route('GET', '/practice/subcategories', 'user', (c): PracticeSubcategoryDTO[] => {
  const cat = c.query.get('category')
  const premium = isPremium(c.user)
  return c.db.subcategories
    .filter((s) => !cat || s.category === cat)
    .map((s) => {
      const qs = c.db.questions.filter((q) => live(q) && q.type === 'latihan' && q.subcategoryId === s.id)
      const open = qs.filter((q) => premium || !q.premium).length
      return { id: s.id, category: s.category, name: s.name, questionCount: open, lockedCount: qs.length - open }
    })
})

// ───────────────────────── Attempt / mesin ujian ─────────────────────────

/** Sama dengan validasi AttemptController@store di backend. */
function validateStart(b: StartAttemptBody) {
  const bad = (msg: string) => {
    throw new HttpError(422, 'VALIDATION', msg)
  }
  const isInt = (v: unknown, min: number, max: number) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max
  if (!['package', 'custom', 'cat', 'review-bank', 'bookmarks'].includes(b.source)) bad('Sumber attempt tidak valid.')
  if ((b.source === 'review-bank' || b.source === 'bookmarks') && b.count != null && !isInt(b.count, 1, 50)) bad('Jumlah soal harus 1–50.')
  if (!['ujian', 'belajar'].includes(b.mode)) bad('Mode tidak valid.')
  if (b.source === 'package' && !b.packageId) bad('Paket wajib dipilih.')
  if (b.category != null && b.category !== 'Campuran' && !CATEGORIES.includes(b.category)) bad('Kategori tidak valid.')
  if (b.level != null && b.level !== 'Semua' && !LEVELS.includes(b.level)) bad('Level tidak valid.')
  if (b.count != null && !isInt(b.count, 1, 200)) bad('Jumlah soal harus 1–200.')
  if (b.durationMin != null && !isInt(b.durationMin, 1, 300)) bad('Durasi harus 1–300 menit.')
}

route('POST', '/attempts', 'user', (c) => {
  const b = c.body as StartAttemptBody
  validateStart(b)
  const mode = b.mode
  const premium = isPremium(c.user)
  const pool = c.db.questions.filter((q) => live(q) && (premium || !q.premium))

  if (b.source === 'package') {
    const p = c.db.packages.find((x) => x.id === b.packageId && x.active)
    if (!p) throw new HttpError(404, 'NOT_FOUND', 'Paket tidak ditemukan.')
    if (p.premium && !premium) throw new HttpError(402, 'PREMIUM_REQUIRED', 'Paket ini khusus Premium.')
    // Aturan PRD: paket hanya bisa diulang setelah attempt sebelumnya selesai.
    const running = c.db.attempts.find((a) => a.userId === c.user.id && a.packageId === p.id && a.status !== 'submitted')
    if (running) throw new HttpError(409, 'ATTEMPT_IN_PROGRESS', 'Paket ini masih kamu kerjakan. Selesaikan dulu sebelum mengulang.', { attemptId: running.id })
    const ids = p.questionIds.filter((id) => live(qById(c.db, id)))
    const a = newAttempt(c, { kind: p.kind === 'tryout' ? 'tryout' : 'latihan', title: p.name, packageId: p.id, questionIds: ids, durationSec: p.durationMin ? p.durationMin * 60 : null, mode })
    return { attemptId: a.id }
  }

  if (b.source === 'review-bank' || b.source === 'bookmarks') return startReview(c, b, pool)

  if (b.source === 'cat') {
    const cfg = cfgOf(c.db)
    const ids: string[] = []
    const tryoutPool = pool.filter((q) => q.type === 'tryout')
    for (const k of CATEGORIES) ids.push(...shuffle(tryoutPool.filter((q) => q.category === k)).slice(0, cfg.composition[k]).map((q) => q.id))
    if (!ids.length) throw new HttpError(422, 'EMPTY_POOL', 'Bank soal belum tersedia.')
    const official = cfg.composition.TWK + cfg.composition.TIU + cfg.composition.TKP
    // Bila bank soal belum mencukupi komposisi resmi, durasi diskalakan proporsional.
    const dur = Math.round((cfg.durationMin * 60 * ids.length) / official)
    const a = newAttempt(c, { kind: 'tryout-cat', title: `Simulasi CAT · ${cfg.label}`, questionIds: ids, durationSec: dur, mode })
    return { attemptId: a.id }
  }

  // custom: latihan bebas / tryout bebas
  const isTryout = !!b.asTryout
  const sub = b.subcategoryId ? c.db.subcategories.find((s) => s.id === b.subcategoryId) : undefined
  if (b.subcategoryId && !sub) throw new HttpError(404, 'NOT_FOUND', 'Subkategori tidak ditemukan.')
  const cat = sub ? sub.category : (b.category ?? 'Campuran')
  const lvl = b.level ?? 'Semua'
  const filtered = pool.filter(
    (q) =>
      q.type === (isTryout ? 'tryout' : 'latihan') &&
      (cat === 'Campuran' || q.category === cat) &&
      (!sub || q.subcategoryId === sub.id) &&
      (lvl === 'Semua' || q.level === lvl),
  )
  if (!filtered.length) throw new HttpError(422, 'EMPTY_POOL', 'Tidak ada soal yang cocok dengan filter ini.')
  const n = sub ? filtered.length : Math.max(1, Math.min(b.count ?? 10, filtered.length))
  let ids = shuffle(filtered).slice(0, n).map((q) => q.id)
  // urutkan per komponen agar mirip CAT
  ids = CATEGORIES.flatMap((k) => ids.filter((id) => qById(c.db, id).category === k))
  const a = newAttempt(c, {
    kind: isTryout ? 'tryout-bebas' : 'latihan',
    title: isTryout ? `Tryout Bebas · ${n} soal` : sub ? `Latihan ${sub.category} · ${sub.name}` : `Latihan Bebas · ${cat}${lvl !== 'Semua' ? ' · ' + lvl : ''}`,
    questionIds: ids,
    durationSec: b.durationMin ? b.durationMin * 60 : null,
    mode,
  })
  return { attemptId: a.id }
})

route('GET', '/attempts', 'user', (c): HistoryItemDTO[] =>
  c.db.attempts
    .filter((a) => a.userId === c.user.id)
    .sort((a, b) => (b.finishedAt ?? b.lastActivityAt).localeCompare(a.finishedAt ?? a.lastActivityAt))
    .map((a) => ({
      attemptId: a.id, title: a.title, kind: a.kind, mode: a.mode, status: a.status, startedAt: a.startedAt, finishedAt: a.finishedAt,
      total: a.result?.total, maxTotal: a.result?.maxTotal, passed: a.result?.passed, wasPaused: a.wasPaused,
    })),
)

route('GET', '/attempts/:id', 'user', (c) => sessionDTO(c.db, ownAttempt(c), c.user, c.now))

function assertRunning(c: Ctx, a: Attempt) {
  if (a.status === 'submitted') throw new HttpError(409, 'ATTEMPT_ENDED', 'Waktu habis atau attempt sudah selesai.', { attemptId: a.id })
  if (a.status === 'paused') throw new HttpError(409, 'ATTEMPT_PAUSED', 'Attempt sedang dijeda. Lanjutkan terlebih dulu.')
  a.lastActivityAt = iso(c.now)
}

function mergeAnswers(a: Attempt, answers: Record<string, string | null> | undefined, flagged: string[] | undefined) {
  if (answers)
    for (const [qid, key] of Object.entries(answers)) {
      if (!a.questionIds.includes(qid) || a.revealed.includes(qid)) continue // jawaban yang sudah dicek terkunci
      if (key) a.answers[qid] = key
      else delete a.answers[qid]
    }
  if (flagged) a.flagged = flagged.filter((id) => a.questionIds.includes(id))
}

/**
 * Waktu per soal dikirim kumulatif: nilai yang lebih kecil dari yang tersimpan diabaikan (kirim ulang tidak menggandakan).
 * Nilai negatif ditolak; total dibatasi waktu pengerjaan.
 */
function mergeTimings(a: Attempt, incoming: Record<string, QuestionTiming> | undefined, now: Date) {
  if (!incoming || typeof incoming !== 'object') return
  const t: Record<string, QuestionTiming> = { ...(a.timings ?? {}) }
  for (const [qid, v] of Object.entries(incoming)) {
    if (!a.questionIds.includes(qid) || !v) continue
    const nums = [v.sec, v.visits, v.changes]
    if (nums.some((x) => typeof x !== 'number' || !Number.isFinite(x) || x < 0)) throw new HttpError(422, 'VALIDATION', 'Data waktu per soal tidak valid.')
    const cur = t[qid] ?? { sec: 0, visits: 0, changes: 0 }
    t[qid] = { sec: Math.max(cur.sec, Math.round(v.sec)), visits: Math.max(cur.visits, Math.round(v.visits)), changes: Math.max(cur.changes, Math.round(v.changes)) }
  }
  a.timings = t
  capTimings(a, usedSec(a, now))
}

/** Autosave idempoten: upsert per soal. */
route('PUT', '/attempts/:id/answers', 'user', (c) => {
  const a = ownAttempt(c)
  assertRunning(c, a)
  mergeAnswers(a, c.body.answers, c.body.flagged)
  mergeTimings(a, c.body.timings, c.now)
  return { savedAt: iso(c.now), remainingSec: remainingSec(a, c.now) }
})

route('POST', '/attempts/:id/check', 'user', (c) => {
  const a = ownAttempt(c)
  assertRunning(c, a)
  if (a.mode !== 'belajar') throw new HttpError(403, 'FORBIDDEN', 'Cek pembahasan hanya tersedia di mode belajar.')
  const qid = c.body.questionId as string
  if (c.body.answer) mergeAnswers(a, { [qid]: c.body.answer }, undefined)
  if (!a.answers[qid]) throw new HttpError(422, 'VALIDATION', 'Pilih jawaban terlebih dahulu.')
  mergeTimings(a, c.body.timings, c.now)
  if (!a.revealed.includes(qid)) {
    a.revealed.push(qid)
    // Mode belajar: soal yang dicek langsung masuk perhitungan Bank Kesalahan.
    recordAnswer(c.db.progress, { userId: a.userId, attemptId: a.id, q: attQ(c.db, a, qid), key: a.answers[qid], tkpThreshold: cfgThreshold(cfgOf(c.db, a.configId)), at: iso(c.now) })
  }
  return reveal(c.db, a, attQ(c.db, a, qid), c.user)
})

route('POST', '/attempts/:id/pause', 'user', (c) => {
  const a = ownAttempt(c)
  assertRunning(c, a)
  mergeAnswers(a, c.body.answers, c.body.flagged)
  mergeTimings(a, c.body.timings, c.now)
  a.activeSec = usedSec(a, c.now)
  a.runStartedAt = null
  a.status = 'paused'
  a.pausedAt = iso(c.now)
  a.wasPaused = true
  return sessionDTO(c.db, a, c.user, c.now)
})

route('POST', '/attempts/:id/resume', 'user', (c) => {
  const a = ownAttempt(c)
  if (a.status === 'submitted') throw new HttpError(409, 'ATTEMPT_ENDED', 'Attempt sudah berakhir.', { attemptId: a.id })
  if (a.status === 'paused') {
    a.status = 'in_progress'
    a.runStartedAt = iso(c.now)
    a.pausedAt = null
    a.lastActivityAt = iso(c.now)
  }
  return sessionDTO(c.db, a, c.user, c.now)
})

route('POST', '/attempts/:id/submit', 'user', (c) => {
  const a = ownAttempt(c)
  if (a.status !== 'submitted') {
    mergeAnswers(a, c.body.answers, c.body.flagged)
    mergeTimings(a, c.body.timings, c.now)
    finalize(c.db, a, 'submit', c.now)
  }
  return { attemptId: a.id }
})

route('GET', '/attempts/:id/result', 'user', (c): ResultDTO => {
  const a = ownAttempt(c)
  if (a.status !== 'submitted' || !a.result) throw new HttpError(409, 'NOT_SUBMITTED', 'Hasil tersedia setelah attempt selesai.')
  const cfg = cfgOf(c.db, a.configId)
  const group = (k: AttemptKind) => (isPracticeKind(k) ? 'latihan' : 'tryout')
  const previous = c.db.attempts
    .filter((x) => x.userId === a.userId && x.result && x.id !== a.id && group(x.kind) === group(a.kind) && x.finishedAt! < a.finishedAt!)
    .sort((x, y) => y.finishedAt!.localeCompare(x.finishedAt!))
    .slice(0, 5)
    .map((x) => ({ attemptId: x.id, total: x.result!.total, maxTotal: x.result!.maxTotal, finishedAt: x.finishedAt! }))
  const subs = new Map<string, { category: Category; subcategory: string; wrong: number; total: number }>()
  for (const id of a.questionIds) {
    const q = attQ(c.db, a, id)
    const k = q.category + '|' + q.subcategory
    const s = subs.get(k) ?? { category: q.category, subcategory: q.subcategory, wrong: 0, total: 0 }
    s.total++
    if (!isBest(q, a.answers[id], cfg)) s.wrong++
    subs.set(k, s)
  }
  const multi = Object.keys(a.result.perCat).length > 1
  const peers = c.db.attempts
    .filter((x) => x.userId !== a.userId && x.result && x.result.maxTotal > 0 && x.kind === 'tryout-cat' && x.mode === 'ujian' && !x.wasPaused)
    .map((x) => x.result!.total / x.result!.maxTotal)
  const mine = a.result.total / Math.max(1, a.result.maxTotal)
  const enoughPeers = multi && peers.length >= PERCENTILE_MIN_SAMPLES
  return {
    attemptId: a.id, title: a.title, kind: a.kind, mode: a.mode, finishedAt: a.finishedAt!, endReason: a.endReason!, wasPaused: a.wasPaused,
    rankingEligible: a.kind === 'tryout-cat' && a.mode === 'ujian' && !a.wasPaused,
    result: a.result,
    config: { label: cfg.label, passing: cfg.passing, composition: cfg.composition },
    previous,
    weakSubcategories: [...subs.values()].filter((s) => s.wrong > 0).sort((x, y) => y.wrong / y.total - x.wrong / x.total || y.wrong - x.wrong).slice(0, 4),
    percentile: enoughPeers ? Math.round((peers.filter((s) => s < mine).length / peers.length) * 100) : null,
    percentileSample: enoughPeers ? peers.length : null,
    reviewBankAdded: c.db.progress.filter((p) => p.userId === a.userId && p.reviewStatus === 'aktif' && p.lastAttemptId === a.id).length,
    timing: timingSummary(c.db, a, cfg),
  }
})

route('GET', '/attempts/:id/review', 'user', (c): ReviewItemDTO[] => {
  const a = ownAttempt(c)
  if (a.status !== 'submitted') throw new HttpError(403, 'NOT_SUBMITTED', 'Pembahasan muncul setelah paket selesai.')
  const cfg = cfgOf(c.db, a.configId)
  const gate = explanationGate(c.db, c.user, c.now)
  const stats = questionStats(c.db)
  const marks = new Set(c.db.bookmarks.filter((b) => b.userId === c.user.id).map((b) => b.questionId))
  return a.questionIds.map((id, i) => {
    const q = attQ(c.db, a, id)
    const current = qById(c.db, id)
    const userKey = a.answers[id] ?? null
    const allowed = gate(q.id)
    const t = a.timings?.[id]
    const st = stats.get(id)
    return {
      no: i + 1, id: q.id, category: q.category, subcategory: q.subcategory, level: q.level, text: q.text, options: q.options,
      correctKey: q.category === 'TKP' ? q.options.reduce((b, o) => ((o.score ?? 0) > (b.score ?? 0) ? o : b)).key : q.answer!,
      userKey,
      status: !userKey ? 'kosong' : isBest(q, userKey, cfg) ? 'benar' : 'salah',
      points: pointsFor(q, userKey ?? undefined, cfg),
      explanation: allowed ? q.explanation : null,
      reference: allowed ? q.reference : null,
      imageUrl: q.imageUrl ?? null,
      optionExplanations: allowed ? (q.optionExplanations ?? null) : null,
      keyUpdatedAt: current.keyUpdatedAt && current.keyUpdatedAt > a.startedAt ? current.keyUpdatedAt : null,
      bookmarked: marks.has(id),
      timeSpentSec: t ? t.sec : null,
      visits: t ? t.visits : null,
      answerChanges: t ? t.changes : null,
      peerMedianSec: st && st.answered >= PEER_MIN ? st.medianSec : null,
      peerCorrectPct: st && st.answered >= PEER_MIN ? st.pctCorrect : null,
    }
  })
})

/** Statistik soal baru ditampilkan bila sudah dijawab minimal sekian peserta. */
const PEER_MIN = 30

/**
 * Statistik per soal (backend: tabel question_stats, dihitung job harian). Mock menghitung langsung.
 * Hanya jawaban terakhir per peserta yang dihitung, agar satu peserta tidak mendominasi.
 */
function questionStats(db: DB) {
  const last = new Map<string, Map<string, { sec: number | null; correct: boolean }>>()
  for (const a of db.attempts) {
    if (a.status !== 'submitted') continue
    const cfg = cfgOf(db, a.configId)
    for (const id of a.questionIds) {
      const key = a.answers[id]
      if (!key) continue
      const m = last.get(id) ?? new Map()
      m.set(a.userId, { sec: a.timings?.[id]?.sec ?? null, correct: isBest(attQ(db, a, id), key, cfg) })
      last.set(id, m)
    }
  }
  const out = new Map<string, { answered: number; pctCorrect: number; medianSec: number | null }>()
  for (const [id, m] of last) {
    const vals = [...m.values()]
    const secs = vals.map((v) => v.sec).filter((x): x is number => x != null && x > 0).sort((x, y) => x - y)
    out.set(id, {
      answered: vals.length,
      pctCorrect: Math.round((vals.filter((v) => v.correct).length / vals.length) * 100),
      medianSec: secs.length ? secs[Math.floor((secs.length - 1) / 2)] : null,
    })
  }
  return out
}

/** Tempo ideal per soal dari konfigurasi: durasi ÷ jumlah soal resmi (100 menit ÷ 110 ≈ 55 dtk). */
const idealSecOf = (cfg: ScoringConfig) => Math.round((cfg.durationMin * 60) / Math.max(1, cfg.composition.TWK + cfg.composition.TIU + cfg.composition.TKP))
const fmtMinSec = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`

function timingSummary(db: DB, a: Attempt, cfg: ScoringConfig): TimingSummaryDTO | null {
  const t = a.timings
  if (!t || !Object.values(t).some((v) => v.sec > 0)) return null
  const ideal = idealSecOf(cfgOf(db))
  const slowF = cfg.paceSlowFactor ?? 1.5
  const fastF = cfg.paceFastFactor ?? 0.5
  const thr = cfgThreshold(cfg)
  const items = a.questionIds.map((id, i) => {
    const q = attQ(db, a, id)
    const key = a.answers[id]
    return { no: i + 1, q, key, sec: t[id]?.sec ?? 0, changes: t[id]?.changes ?? 0, good: goodEnough(q, key, thr), best: isBest(q, key, cfg) }
  })
  const perCat: TimingSummaryDTO['perCat'] = {}
  for (const k of CATEGORIES) {
    const xs = items.filter((x) => x.q.category === k && x.sec > 0)
    if (xs.length) perCat[k] = { avgSec: Math.round(xs.reduce((s, x) => s + x.sec, 0) / xs.length), count: xs.length }
  }
  const answered = items.filter((x) => x.key && x.sec > 0)
  const isFast = (x: { sec: number }) => x.sec < fastF * ideal
  const isSlow = (x: { sec: number }) => x.sec > slowF * ideal
  const quadrants = {
    fastCorrect: answered.filter((x) => isFast(x) && x.good).length,
    slowCorrect: answered.filter((x) => isSlow(x) && x.good).length,
    fastWrong: answered.filter((x) => isFast(x) && !x.good).length,
    slowWrong: answered.filter((x) => isSlow(x) && !x.good).length,
  }
  const emptyByTimeout = a.endReason === 'timeout'
    ? Object.fromEntries(CATEGORIES.map((k) => [k, items.filter((x) => x.q.category === k && !x.key).length] as const).filter(([, n]) => n > 0))
    : null
  const tips: TimingSummaryDTO['tips'] = []
  for (const k of CATEGORIES) {
    const pc = perCat[k]
    if (pc && pc.avgSec > slowF * ideal)
      tips.push({ text: `Latih kecepatan ${k}: rata-ratamu ${fmtMinSec(pc.avgSec)}/soal, ideal ${fmtMinSec(ideal)}. Coba latihan 10 soal dengan timer 9 menit.`, action: { label: `Latihan ${k}`, to: `/latihan/kategori/${k}` } })
  }
  const rushed = answered.filter((x) => isFast(x) && !x.good)
  if (rushed.length >= 3) {
    const counts = new Map<string, number>()
    rushed.forEach((x) => counts.set(x.q.subcategory, (counts.get(x.q.subcategory) ?? 0) + 1))
    const top = [...counts.entries()].sort((x, y) => y[1] - x[1])[0][0]
    tips.push({ text: `Kamu terburu-buru di ${top}. Baca ulang soal sebelum memilih.` })
  }
  const emptyTotal = emptyByTimeout ? Object.values(emptyByTimeout).reduce((s, n) => s + (n ?? 0), 0) : 0
  if (emptyTotal >= 5)
    tips.push({ text: 'Strategi: lewati soal yang lebih dari 1,5 menit, lalu kembali di akhir.', action: { label: 'Baca Manajemen Waktu', to: '/materi/manajemen-waktu-cat' } })
  return {
    idealSec: ideal,
    slowFactor: slowF,
    fastFactor: fastF,
    perCat,
    slowest: [...items].filter((x) => x.sec > 0).sort((x, y) => y.sec - x.sec).slice(0, 5)
      .map((x) => ({ no: x.no, questionId: x.q.id, category: x.q.category, subcategory: x.q.subcategory, sec: x.sec, status: !x.key ? 'kosong' as const : x.best ? 'benar' as const : 'salah' as const })),
    quadrants,
    points: answered.map((x) => ({ no: x.no, category: x.q.category, sec: x.sec, correct: x.good })),
    emptyByTimeout: emptyByTimeout && Object.keys(emptyByTimeout).length ? emptyByTimeout : null,
    changedOften: items.filter((x) => x.changes >= 3).map((x) => ({ no: x.no, questionId: x.q.id, changes: x.changes, finalCorrect: x.good })),
    tips,
  }
}

// ───────────────────────── Pembayaran ─────────────────────────

const toPayment = (t: Transaction): PaymentDTO => ({ id: t.id, planId: t.planId ?? null, planName: t.planName ?? 'Premium', durationDays: t.durationDays ?? PREMIUM_DAYS, amount: t.amount, status: t.status, qrisString: t.qrisString, createdAt: t.createdAt, expiresAt: t.expiresAt, paidAt: t.paidAt })

function ownTx(c: Ctx) {
  const t = c.db.transactions.find((x) => x.id === c.params.id)
  if (!t || t.userId !== c.user.id) throw new HttpError(404, 'NOT_FOUND', 'Pembayaran tidak ditemukan.')
  return t
}

route('POST', '/payments', 'user', (c) => {
  if (isPremium(c.user) && new Date(c.user.premiumUntil!).getTime() - c.now.getTime() > RENEWAL_WINDOW_DAYS * 86_400_000)
    throw new HttpError(409, 'ALREADY_PREMIUM', `Akunmu sudah Premium. Perpanjangan bisa dilakukan mulai ${RENEWAL_WINDOW_DAYS} hari sebelum masa aktif berakhir.`)
  const plan = c.db.plans.find((x) => x.id === c.body?.planId && x.active && isPaidPlan(x))
  if (!plan) throw new HttpError(422, 'VALIDATION', 'Pilih paket Premium.')
  // Tagihan yang masih berjalan dipakai ulang bila paketnya sama; bila beda paket, tagihan lama dibatalkan.
  const pending = c.db.transactions.find((t) => t.userId === c.user.id && t.status === 'Menunggu pembayaran')
  if (pending && pending.planId === plan.id) return toPayment(pending)
  if (pending) {
    pending.status = 'Dibatalkan'
    pending.notes.push({ at: iso(c.now), by: 'Sistem', text: `Diganti tagihan paket ${plan.name}.` })
  }
  const id = txId(c.now)
  // Nama, durasi & harga disalin: perubahan paket oleh admin tidak mengubah tagihan yang sudah dibuat.
  const t: Transaction = {
    id, userId: c.user.id, planId: plan.id, planName: plan.name, durationDays: plan.durationDays, amount: plan.price,
    status: 'Menunggu pembayaran', createdAt: iso(c.now),
    expiresAt: iso(new Date(c.now.getTime() + PAYMENT_EXPIRY_MIN * 60_000)), qrisString: qrisFor(id, plan.price), notes: [],
  }
  c.db.transactions.push(t)
  track(c.db, 'payment_created', c.user.id, {}, c.now)
  return toPayment(t)
})

route('GET', '/payments', 'user', (c) =>
  c.db.transactions.filter((t) => t.userId === c.user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(toPayment),
)

route('GET', '/payments/:id', 'user', (c) => toPayment(ownTx(c)))

route('POST', '/payments/:id/proof', 'user', (c) => {
  const t = ownTx(c)
  if (!['Menunggu pembayaran', 'Kedaluwarsa', 'Gagal'].includes(t.status)) throw new HttpError(409, 'INVALID_STATE', 'Status transaksi tidak dapat diubah.')
  required(c.body.fileName, 'Unggah bukti pembayaran.')
  t.proof = c.body.fileName
  t.status = 'Menunggu verifikasi manual'
  t.notes.push({ at: iso(c.now), by: c.user.name, text: 'Pengguna mengunggah bukti pembayaran.' })
  return toPayment(t)
})

/**
 * HANYA MOCK: mensimulasikan webhook dari payment gateway.
 * Di produksi ini adalah POST /webhooks/qris dengan verifikasi signature, tanpa auth pengguna.
 */
route('POST', '/payments/:id/simulate-callback', 'user', (c) => {
  const t = ownTx(c)
  if (t.status !== 'Menunggu pembayaran') throw new HttpError(409, 'INVALID_STATE', 'Transaksi tidak menunggu pembayaran.')
  if (c.body.result === 'failed') t.status = 'Gagal'
  else {
    t.status = 'Berhasil'
    t.paidAt = iso(c.now)
    grantPremium(c.user, c.now, t.durationDays ?? PREMIUM_DAYS)
    track(c.db, 'payment_paid', c.user.id, { via: 'callback' }, c.now)
  }
  return toPayment(t)
})

// ───────────────────────── Admin ─────────────────────────

route('GET', '/admin/stats', 'admin', (c): AdminStatsDTO => {
  const users = c.db.users.filter((u) => u.role === 'user')
  const paid = c.db.transactions.filter((t) => t.status === 'Berhasil' || t.status === 'Diverifikasi admin')
  const tryouts = c.db.attempts.filter((a) => a.result && a.kind !== 'latihan')
  return {
    users: users.length,
    newUsers7d: users.filter((u) => new Date(u.createdAt) > addDays(c.now, -7)).length,
    premiumUsers: users.filter(isPremium).length,
    revenue: paid.reduce((s, t) => s + t.amount, 0),
    revenue7d: Array.from({ length: 7 }, (_, i) => {
      const d = addDays(c.now, i - 6)
      return { day: dayLabel(d), amount: paid.filter((t) => dayKey(new Date(t.paidAt ?? t.createdAt)) === dayKey(d)).reduce((s, t) => s + t.amount, 0) }
    }),
    pendingManual: c.db.transactions.filter((t) => t.status === 'Menunggu verifikasi manual').length,
    avgTryoutScore: tryouts.length ? Math.round((tryouts.reduce((s, a) => s + a.result!.total / a.result!.maxTotal, 0) / tryouts.length) * 550) : 0,
    attempts: c.db.attempts.length,
    questions: { total: c.db.questions.length, active: c.db.questions.filter(live).length, needReview: c.db.questions.filter((q) => !q.reviewed).length },
    revenueByPlan: [...paid.reduce((m, t) => {
      const k = t.planName ?? 'Premium'
      const cur = m.get(k) ?? { planName: k, count: 0, amount: 0 }
      m.set(k, { ...cur, count: cur.count + 1, amount: cur.amount + t.amount })
      return m
    }, new Map<string, { planName: string; count: number; amount: number }>()).values()].sort((a, b) => b.amount - a.amount),
    newReports: c.db.reports.filter((r) => r.status === 'baru').length,
    pendingDeletion: c.db.users.filter((u) => u.deletionRequestedAt && !u.deletedAt).length,
  }
})

// Soal
function validateQuestion(db: DB, q: Question) {
  required(q.text, 'Teks soal wajib diisi.')
  const sub = db.subcategories.find((s) => s.id === q.subcategoryId && s.category === q.category)
  if (!sub) throw new HttpError(422, 'VALIDATION', 'Pilih subkategori yang sesuai kategori.')
  if (!QUESTION_TYPES.some((t) => t.id === q.type)) throw new HttpError(422, 'VALIDATION', 'Pilih jenis soal.')
  q.subcategory = sub.name
  required(q.explanation, 'Pembahasan wajib diisi.')
  if (!q.options || q.options.length < 2 || q.options.some((o) => !o.text?.trim())) throw new HttpError(422, 'VALIDATION', 'Semua opsi jawaban wajib diisi.')
  if (q.category === 'TKP') {
    if (q.options.some((o) => !o.score || o.score < 1 || o.score > 5)) throw new HttpError(422, 'VALIDATION', 'Setiap opsi TKP wajib memiliki bobot 1–5.')
  } else if (!q.answer || !q.options.some((o) => o.key === q.answer)) throw new HttpError(422, 'VALIDATION', 'Pilih kunci jawaban.')
  if (q.imageUrl && !/^https:\/\/\S+$/i.test(q.imageUrl)) throw new HttpError(422, 'VALIDATION', 'URL gambar harus diawali https://.')
  q.imageUrl = q.imageUrl?.trim() || null
  q.externalCode = q.externalCode?.trim() || null
  if (q.externalCode && !/^[A-Za-z0-9_-]{1,40}$/.test(q.externalCode)) throw new HttpError(422, 'VALIDATION', 'Kode soal hanya boleh huruf, angka, - dan _ (maks 40).')
  if (q.externalCode && db.questions.some((x) => x.id !== q.id && x.externalCode?.toUpperCase() === q.externalCode!.toUpperCase()))
    throw new HttpError(422, 'VALIDATION', 'Kode soal sudah dipakai soal lain.')
  q.tags = (q.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 20)
  q.optionExplanations = q.optionExplanations && Object.values(q.optionExplanations).some((v) => v?.trim()) ? q.optionExplanations : null
}
/** Kunci (TWK/TIU) atau bobot (TKP) berubah → label "Kunci diperbarui" di pembahasan attempt lama. */
const keyChanged = (a: Question, b: Question) =>
  a.answer !== b.answer || a.options.some((o, i) => (o.score ?? null) !== (b.options[i]?.score ?? null))

route('GET', '/admin/questions', 'admin', (c): AdminQuestionDTO[] => {
  const stats = questionStats(c.db)
  return c.db.questions.map((q) => {
    const open = c.db.reports.filter((r) => r.questionId === q.id && OPEN_REPORT_STATUSES.includes(r.status))
    return { ...q, openReports: open.length, urgent: open.filter((r) => r.category === 'kunci_salah').length >= URGENT_KEY_REPORTS, stats: stats.get(q.id) ?? null }
  })
})
route('GET', '/admin/question-subcategories', 'admin', (c) => c.db.subcategories)
route('POST', '/admin/question-subcategories', 'admin', (c) => {
  const category = c.body.category as Category
  const name = String(c.body.name ?? '').trim()
  if (!CATEGORIES.includes(category)) throw new HttpError(422, 'VALIDATION', 'Kategori tidak valid.')
  required(name, 'Nama subkategori wajib diisi.')
  if (c.db.subcategories.some((s) => s.category === category && s.name.toLowerCase() === name.toLowerCase()))
    throw new HttpError(422, 'VALIDATION', 'Subkategori dengan nama ini sudah ada.')
  const s = { id: 'sub-' + uid(), category, name }
  c.db.subcategories.push(s)
  return s
})
route('POST', '/admin/questions', 'admin', (c) => {
  const q = c.body as Question
  validateQuestion(c.db, q)
  const { openReports: _o, urgent: _u, stats: _s, ...rest } = q as AdminQuestionDTO
  const n: Question = { ...rest, id: q.category.toLowerCase() + '-' + uid(), keyUpdatedAt: null }
  if (n.category === 'TKP') delete n.answer
  c.db.questions.unshift(n)
  return n
})
route('PUT', '/admin/questions/:id', 'admin', (c) => {
  const i = c.db.questions.findIndex((q) => q.id === c.params.id)
  if (i < 0) throw new HttpError(404, 'NOT_FOUND', 'Soal tidak ditemukan.')
  validateQuestion(c.db, c.body)
  if (c.body.type !== c.db.questions[i].type) {
    const used = c.db.packages.filter((p) => p.kind !== c.body.type && p.questionIds.includes(c.params.id)).map((p) => p.name)
    if (used.length) throw new HttpError(422, 'VALIDATION', `Soal ini masih dipakai paket ${used.join(', ')}. Keluarkan dari paket tersebut sebelum mengubah jenisnya.`)
  }
  const { openReports: _o, urgent: _u, stats: _s, ...body } = c.body as AdminQuestionDTO
  const prev = c.db.questions[i]
  c.db.questions[i] = { ...body, id: c.params.id, importBatchId: prev.importBatchId ?? null, keyUpdatedAt: keyChanged(prev, body) ? iso(c.now) : (prev.keyUpdatedAt ?? null) }
  return c.db.questions[i]
})
route('DELETE', '/admin/questions/:id', 'admin', (c) => {
  if (c.db.attempts.some((a) => a.questionIds.includes(c.params.id)))
    throw new HttpError(409, 'IN_USE', 'Soal sudah dipakai di riwayat peserta. Nonaktifkan saja agar riwayat tetap utuh.')
  c.db.questions = c.db.questions.filter((q) => q.id !== c.params.id)
  c.db.packages.forEach((p) => (p.questionIds = p.questionIds.filter((id) => id !== c.params.id)))
})

// Materi
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 60)
function checkMaterial(b: Material) {
  required(b.title, 'Judul wajib diisi.')
  required(b.content, 'Isi materi wajib diisi.')
  if (!MATERIAL_CATEGORIES.includes(b.category)) throw new HttpError(422, 'VALIDATION', 'Kategori tidak valid.')
  if (isStructuredCategory(b.category) && !MATERIAL_TRACKS.some((t) => t.id === b.subcategory))
    throw new HttpError(422, 'VALIDATION', 'Pilih subkategori Materi atau Quick Win.')
  b.subcategory = (b.subcategory ?? '').trim()
  b.theme = (b.theme ?? '').trim()
}
route('GET', '/admin/materials', 'admin', (c) => c.db.materials)
route('POST', '/admin/materials', 'admin', (c) => {
  checkMaterial(c.body)
  const m: Material = { ...c.body, id: uid('m-'), slug: slugify(c.body.title) + '-' + uid().slice(0, 4) }
  c.db.materials.unshift(m)
  return m
})
route('PUT', '/admin/materials/:id', 'admin', (c) => {
  const i = c.db.materials.findIndex((m) => m.id === c.params.id)
  if (i < 0) throw new HttpError(404, 'NOT_FOUND', 'Materi tidak ditemukan.')
  checkMaterial(c.body)
  c.db.materials[i] = { ...c.db.materials[i], ...c.body, id: c.params.id }
  return c.db.materials[i]
})
route('DELETE', '/admin/materials/:id', 'admin', (c) => {
  c.db.materials = c.db.materials.filter((m) => m.id !== c.params.id)
})

// Paket
/** Sama dengan AdminPackageController: jenis soal harus cocok dengan jenis paket. */
function validatePackage(db: DB, b: Package) {
  required(b.name, 'Nama paket wajib diisi.')
  if (!b.questionIds?.length) throw new HttpError(422, 'VALIDATION', 'Pilih minimal 1 soal.')
  if (!(b.durationMin == null || (Number.isInteger(b.durationMin) && b.durationMin >= 0 && b.durationMin <= 300)))
    throw new HttpError(422, 'VALIDATION', 'Durasi harus 0–300 menit.')
  const bad = b.questionIds.filter((id) => db.questions.find((q) => q.id === id)?.type !== b.kind)
  if (bad.length)
    throw new HttpError(422, 'VALIDATION', `Paket ${b.kind} hanya boleh berisi soal jenis ${b.kind === 'tryout' ? 'Tryout' : 'Latihan'}. Tidak cocok: ${bad.slice(0, 5).join(', ')}${bad.length > 5 ? ', …' : ''}.`)
}
route('GET', '/admin/packages', 'admin', (c) => c.db.packages)
route('POST', '/admin/packages', 'admin', (c) => {
  validatePackage(c.db, c.body)
  const p: Package = { ...c.body, id: uid('pk-') }
  c.db.packages.push(p)
  return p
})
route('PUT', '/admin/packages/:id', 'admin', (c) => {
  const i = c.db.packages.findIndex((p) => p.id === c.params.id)
  if (i < 0) throw new HttpError(404, 'NOT_FOUND', 'Paket tidak ditemukan.')
  validatePackage(c.db, c.body)
  c.db.packages[i] = { ...c.body, id: c.params.id }
  return c.db.packages[i]
})
route('DELETE', '/admin/packages/:id', 'admin', (c) => {
  c.db.packages = c.db.packages.filter((p) => p.id !== c.params.id)
})

// Pengguna
route('GET', '/admin/users', 'admin', (c): AdminUserDTO[] =>
  c.db.users
    .map((u) => ({
      id: u.id, name: u.name, email: u.email, role: u.role, premiumUntil: u.premiumUntil, createdAt: u.createdAt, devices: u.devices,
      attempts: c.db.attempts.filter((a) => a.userId === u.id).length, suspended: !!u.suspended,
      authProviders: authProviders(u), deletionRequestedAt: u.deletedAt ? null : (u.deletionRequestedAt ?? null),
      audit: c.db.auditLogs.filter((l) => l.userId === u.id).slice(-10).reverse().map(({ at, by, action, note }) => ({ at, by, action, note })),
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
)
route('PATCH', '/admin/users/:id', 'admin', (c) => {
  const u = c.db.users.find((x) => x.id === c.params.id)
  if (!u) throw new HttpError(404, 'NOT_FOUND', 'Pengguna tidak ditemukan.')
  const act = c.body.action as string
  if (!['grant-premium', 'revoke-premium', 'suspend', 'unsuspend'].includes(act)) throw new HttpError(422, 'VALIDATION', 'Tindakan tidak valid.')
  required(c.body.note, 'Alasan wajib diisi untuk jejak audit.')
  if (act === 'grant-premium') grantPremium(u, c.now)
  else if (act === 'revoke-premium') u.premiumUntil = null
  else if (act === 'suspend') {
    if (u.role === 'admin') throw new HttpError(422, 'VALIDATION', 'Akun admin tidak dapat dinonaktifkan.')
    u.suspended = true
    c.db.sessions = c.db.sessions.filter((s) => s.userId !== u.id)
  } else if (act === 'unsuspend') u.suspended = false
  audit(c, u, act, String(c.body.note).trim())
  return { ok: true }
})
route('POST', '/admin/users/:id/reset-devices', 'admin', (c) => {
  const u = c.db.users.find((x) => x.id === c.params.id)
  if (!u) throw new HttpError(404, 'NOT_FOUND', 'Pengguna tidak ditemukan.')
  u.devices.forEach((d) => {
    if (!(u.id === c.user.id && d.id === c.deviceId)) d.active = false
  })
  c.db.sessions = c.db.sessions.filter((s) => s.userId !== u.id || (u.id === c.user.id && s.deviceId === c.deviceId))
  audit(c, u, 'reset-devices', 'Semua perangkat dikeluarkan.')
})
route('DELETE', '/admin/users/:id/devices/:deviceId', 'admin', (c) => {
  const u = c.db.users.find((x) => x.id === c.params.id)
  const d = u?.devices.find((x) => x.id === c.params.deviceId)
  if (!u || !d) throw new HttpError(404, 'NOT_FOUND', 'Perangkat tidak ditemukan.')
  d.active = false
  c.db.sessions = c.db.sessions.filter((s) => !(s.userId === u.id && s.deviceId === d.id))
  audit(c, u, 'revoke-device', `Perangkat "${d.name}" dikeluarkan.`)
})
function audit(c: Ctx, u: User, action: string, note: string) {
  c.db.auditLogs.push({ at: iso(c.now), by: c.user.name, userId: u.id, action, note })
}

// Transaksi
route('GET', '/admin/transactions', 'admin', (c): AdminTxDTO[] =>
  c.db.transactions
    .map((t) => {
      const u = c.db.users.find((x) => x.id === t.userId)
      return { ...t, userName: u?.name ?? '-', userEmail: u?.email ?? '-' }
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
)
function adminTx(c: Ctx) {
  const t = c.db.transactions.find((x) => x.id === c.params.id)
  if (!t) throw new HttpError(404, 'NOT_FOUND', 'Transaksi tidak ditemukan.')
  return t
}
route('POST', '/admin/transactions/:id/verify', 'admin', (c) => {
  const t = adminTx(c)
  required(c.body.note, 'Catatan koreksi wajib diisi untuk jejak audit.')
  if (t.status === 'Berhasil' || t.status === 'Diverifikasi admin') throw new HttpError(409, 'INVALID_STATE', 'Transaksi sudah lunas.')
  t.status = 'Diverifikasi admin'
  t.paidAt = iso(c.now)
  t.notes.push({ at: iso(c.now), by: c.user.name, text: c.body.note })
  const u = c.db.users.find((x) => x.id === t.userId)
  if (u) grantPremium(u, c.now, t.durationDays ?? PREMIUM_DAYS)
  track(c.db, 'payment_paid', t.userId, { via: 'manual' }, c.now)
  return t
})
route('POST', '/admin/transactions/:id/cancel', 'admin', (c) => {
  const t = adminTx(c)
  required(c.body.note, 'Catatan wajib diisi untuk jejak audit.')
  // Sama dengan backend: transaksi lunas tidak bisa dibatalkan (premium sudah aktif & tercatat di pendapatan).
  if (t.status === 'Berhasil' || t.status === 'Diverifikasi admin') throw new HttpError(409, 'INVALID_STATE', 'Transaksi lunas tidak dapat dibatalkan.')
  t.status = 'Dibatalkan'
  t.notes.push({ at: iso(c.now), by: c.user.name, text: c.body.note })
  return t
})
route('POST', '/admin/transactions/:id/note', 'admin', (c) => {
  const t = adminTx(c)
  required(c.body.note, 'Catatan tidak boleh kosong.')
  t.notes.push({ at: iso(c.now), by: c.user.name, text: c.body.note })
  return t
})

// Konfigurasi scoring
route('GET', '/admin/configs', 'admin', (c) => ({ configs: c.db.configs.map((x) => ({ ...x, inUse: cfgInUse(c.db, x.id) })), activeId: c.db.activeConfigId }))
function validateCfg(b: ScoringConfig) {
  const errors = scoringConfigErrors(b)
  if (errors.length) throw new HttpError(422, 'VALIDATION', errors[0], { errors })
}
const cfgInUse = (db: DB, id: string) => db.attempts.some((a) => a.configId === id)
route('POST', '/admin/configs', 'admin', (c) => {
  validateCfg(c.body)
  const { inUse: _inUse, ...body } = c.body as ScoringConfig & { inUse?: boolean }
  const cfg = { ...body, id: uid('cfg-') }
  c.db.configs.push(cfg)
  return cfg
})
route('PUT', '/admin/configs/:id', 'admin', (c) => {
  const i = c.db.configs.findIndex((x) => x.id === c.params.id)
  if (i < 0) throw new HttpError(404, 'NOT_FOUND', 'Konfigurasi tidak ditemukan.')
  // Konfigurasi yang sudah dipakai attempt tidak diubah agar hasil & pembahasan lama tetap konsisten.
  if (cfgInUse(c.db, c.params.id))
    throw new HttpError(409, 'CONFIG_IN_USE', 'Konfigurasi ini sudah dipakai attempt peserta. Duplikat, ubah salinannya, lalu aktifkan.')
  validateCfg(c.body)
  const { inUse: _inUse, ...body } = c.body as ScoringConfig & { inUse?: boolean }
  c.db.configs[i] = { ...body, id: c.params.id }
  return c.db.configs[i]
})
route('POST', '/admin/configs/:id/activate', 'admin', (c) => {
  if (!c.db.configs.some((x) => x.id === c.params.id)) throw new HttpError(404, 'NOT_FOUND', 'Konfigurasi tidak ditemukan.')
  c.db.activeConfigId = c.params.id
})

// Pengumuman
route('GET', '/admin/announcements', 'admin', (c) => [...c.db.announcements].sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
route('POST', '/admin/announcements', 'admin', (c) => {
  required(c.body.title, 'Judul wajib diisi.')
  const a: Announcement = { kind: 'info', active: true, body: '', ...c.body, id: uid('an-'), createdAt: iso(c.now) }
  c.db.announcements.push(a)
  return a
})
route('PUT', '/admin/announcements/:id', 'admin', (c) => {
  const a = c.db.announcements.find((x) => x.id === c.params.id)
  if (!a) throw new HttpError(404, 'NOT_FOUND', 'Pengumuman tidak ditemukan.')
  Object.assign(a, c.body, { id: a.id })
  return a
})
route('DELETE', '/admin/announcements/:id', 'admin', (c) => {
  c.db.announcements = c.db.announcements.filter((a) => a.id !== c.params.id)
})

// Dev only
route('POST', '/dev/reset', 'public', () => {
  resetDB()
})

// ═════════════════════════ Tahap 2 ═════════════════════════

const NOW_OPEN = (r: ReportRec) => OPEN_REPORT_STATUSES.includes(r.status)
const snippet = (s: string, n = 140) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
const userAccessible = (u: User, q: Question) => live(q) && (isPremium(u) || !q.premium)

// ───────── F2 · Latihan ulang (Bank Kesalahan / bookmark) ─────────

function startReview(c: Ctx, b: StartAttemptBody, pool: Question[]) {
  const cat = b.category ?? 'Campuran'
  const byCat = (q: Question) => cat === 'Campuran' || q.category === cat
  const openIds = new Set(pool.map((q) => q.id))
  let picked: Question[]
  if (b.source === 'review-bank') {
    const recs = c.db.progress
      .filter((p) => p.userId === c.user.id && p.reviewStatus === 'aktif' && openIds.has(p.questionId) && (b.includeEmpty !== false || p.lastReason !== 'kosong'))
      .filter((p) => (!b.subcategoryId || p.subcategoryId === b.subcategoryId) && byCat(qById(c.db, p.questionId)))
    // Diprioritaskan yang paling sering salah, lalu acak.
    picked = shuffle(recs).sort((x, y) => y.wrongCount - x.wrongCount).map((p) => qById(c.db, p.questionId))
    if (!picked.length) throw new HttpError(422, 'EMPTY_POOL', 'Bank Kesalahan untuk pilihan ini kosong. Mantap!')
  } else {
    const marks = c.db.bookmarks.filter((x) => x.userId === c.user.id && openIds.has(x.questionId)).map((x) => qById(c.db, x.questionId))
    picked = shuffle(marks.filter((q) => byCat(q) && (!b.subcategoryId || q.subcategoryId === b.subcategoryId)))
    if (!picked.length) throw new HttpError(422, 'EMPTY_POOL', 'Belum ada soal tersimpan untuk pilihan ini.')
  }
  const n = Math.min(b.count ?? 10, picked.length)
  const ids = CATEGORIES.flatMap((k) => picked.slice(0, n).filter((q) => q.category === k).map((q) => q.id))
  const a = newAttempt(c, {
    kind: 'latihan-ulang',
    title: `${b.source === 'review-bank' ? 'Ulang Bank Kesalahan' : 'Ulang soal tersimpan'} · ${cat} · ${n} soal`,
    questionIds: ids,
    durationSec: b.durationMin ? b.durationMin * 60 : null,
    mode: b.mode,
  })
  if (b.source === 'review-bank') track(c.db, 'review_bank_started', c.user.id, { category: cat, count: n }, c.now)
  return { attemptId: a.id }
}

route('GET', '/me/review-bank/summary', 'user', (c): ReviewBankSummaryDTO => {
  const mine = c.db.progress.filter((p) => p.userId === c.user.id && p.reviewStatus && live(qById(c.db, p.questionId)))
  const perCat = Object.fromEntries(CATEGORIES.map((k) => {
    const xs = mine.filter((p) => p.category === k)
    return [k, {
      active: xs.filter((p) => p.reviewStatus === 'aktif' && userAccessible(c.user, qById(c.db, p.questionId))).length,
      mastered: xs.filter((p) => p.reviewStatus === 'dikuasai').length,
      locked: xs.filter((p) => p.reviewStatus === 'aktif' && !userAccessible(c.user, qById(c.db, p.questionId))).length,
    }]
  })) as ReviewBankSummaryDTO['perCat']
  const subcategories = c.db.subcategories
    .map((s) => ({
      id: s.id, category: s.category, name: s.name,
      active: mine.filter((p) => p.subcategoryId === s.id && p.reviewStatus === 'aktif' && userAccessible(c.user, qById(c.db, p.questionId))).length,
      mastered: mine.filter((p) => p.subcategoryId === s.id && p.reviewStatus === 'dikuasai').length,
    }))
    .filter((s) => s.active + s.mastered > 0)
  const bookmarks = c.db.bookmarks.filter((b) => b.userId === c.user.id && live(qById(c.db, b.questionId))).length
  return { perCat, subcategories, bookmarks }
})

route('GET', '/me/review-bank', 'user', (c): Paginated<ReviewBankItemDTO> => {
  const cat = c.query.get('category')
  const sub = c.query.get('subcategoryId')
  const status = (c.query.get('status') ?? 'aktif') as ReviewStatus
  const includeEmpty = c.query.get('includeEmpty') !== 'false'
  const page = Math.max(1, Number(c.query.get('page') ?? 1) || 1)
  const perPage = 20
  const rows = c.db.progress
    .filter((p) => p.userId === c.user.id && p.reviewStatus === status && live(qById(c.db, p.questionId)))
    .filter((p) => (!cat || p.category === cat) && (!sub || p.subcategoryId === sub) && (includeEmpty || p.lastReason !== 'kosong'))
    .sort((x, y) => y.wrongCount - x.wrongCount || y.lastAnsweredAt.localeCompare(x.lastAnsweredAt))
  return {
    page, perPage, total: rows.length,
    items: rows.slice((page - 1) * perPage, page * perPage).map((p) => {
      const q = qById(c.db, p.questionId)
      return {
        questionId: q.id, category: q.category, subcategoryId: q.subcategoryId, subcategory: q.subcategory, text: snippet(q.text),
        status: p.reviewStatus!, lastReason: p.lastReason ?? 'salah', wrongCount: p.wrongCount, correctStreak: p.correctStreak,
        lastAnsweredAt: p.lastAnsweredAt, locked: !userAccessible(c.user, q),
      }
    }),
  }
})

route('GET', '/me/bookmarks', 'user', (c): BookmarkDTO[] => {
  const cat = c.query.get('category')
  return c.db.bookmarks
    .filter((b) => b.userId === c.user.id)
    .map((b) => ({ b, q: qById(c.db, b.questionId) }))
    .filter(({ q }) => live(q) && (!cat || q.category === cat))
    .sort((x, y) => y.b.createdAt.localeCompare(x.b.createdAt))
    .map(({ b, q }) => ({ questionId: q.id, category: q.category, subcategory: q.subcategory, text: snippet(q.text), createdAt: b.createdAt, locked: !userAccessible(c.user, q) }))
})

route('PUT', '/me/bookmarks/:questionId', 'user', (c) => {
  const qid = c.params.questionId
  if (!c.db.questions.some((q) => q.id === qid)) throw new HttpError(404, 'NOT_FOUND', 'Soal tidak ditemukan.')
  if (!hasSeen(c.db, c.user.id, qid)) throw new HttpError(403, 'NOT_SEEN', 'Soal bisa disimpan setelah selesai dikerjakan atau dicek.')
  const mine = c.db.bookmarks.filter((b) => b.userId === c.user.id)
  if (mine.some((b) => b.questionId === qid)) return { ok: true }
  if (mine.length >= MAX_BOOKMARKS) throw new HttpError(422, 'VALIDATION', `Maksimal ${MAX_BOOKMARKS} soal tersimpan. Hapus beberapa dulu.`)
  c.db.bookmarks.push({ userId: c.user.id, questionId: qid, createdAt: iso(c.now) })
  return { ok: true }
})
route('DELETE', '/me/bookmarks/:questionId', 'user', (c) => {
  c.db.bookmarks = c.db.bookmarks.filter((b) => !(b.userId === c.user.id && b.questionId === c.params.questionId))
  return { ok: true }
})

// ───────── F1 · Laporan soal ─────────

route('POST', '/questions/:id/reports', 'user', (c) => {
  const q = c.db.questions.find((x) => x.id === c.params.id)
  if (!q) throw new HttpError(404, 'NOT_FOUND', 'Soal tidak ditemukan.')
  const category = c.body.category as ReportCategory
  if (!REPORT_CATEGORIES.some((x) => x.id === category)) throw new HttpError(422, 'VALIDATION', 'Pilih jenis masalah.')
  const message = String(c.body.message ?? '').replace(/<[^>]*>/g, '').trim()
  if (category !== 'typo' && message.length < 10) throw new HttpError(422, 'VALIDATION', 'Jelaskan masalahnya minimal 10 karakter.')
  if (message.length > 1000) throw new HttpError(422, 'VALIDATION', 'Keterangan maksimal 1.000 karakter.')
  if (!hasSeen(c.db, c.user.id, q.id)) throw new HttpError(403, 'NOT_SEEN', 'Soal bisa dilaporkan setelah selesai dikerjakan atau dicek.')
  const attemptId = c.body.attemptId && c.db.attempts.some((a) => a.id === c.body.attemptId && a.userId === c.user.id) ? String(c.body.attemptId) : null
  const open = c.db.reports.find((r) => r.userId === c.user.id && r.questionId === q.id && NOW_OPEN(r))
  if (open) {
    // Satu laporan terbuka per soal: kirim ulang memperbarui laporan lama.
    Object.assign(open, { category, message, attemptId: attemptId ?? open.attemptId, updatedAt: iso(c.now) })
    return { id: open.id, updated: true }
  }
  const today = dayKey(c.now)
  if (c.db.reports.filter((r) => r.userId === c.user.id && dayKey(new Date(r.createdAt)) === today).length >= REPORTS_PER_DAY)
    throw new HttpError(429, 'TOO_MANY_REPORTS', `Batas ${REPORTS_PER_DAY} laporan per hari tercapai. Coba lagi besok, ya.`)
  const r: ReportRec = { id: uid('rep-'), questionId: q.id, userId: c.user.id, attemptId, category, message, status: 'baru', adminNote: null, handledBy: null, createdAt: iso(c.now), updatedAt: iso(c.now), closedAt: null, seenByUserAt: null }
  c.db.reports.push(r)
  track(c.db, 'question_reported', c.user.id, { category }, c.now)
  return { id: r.id, updated: false }
})

route('GET', '/me/reports', 'user', (c): MyReportDTO[] =>
  c.db.reports
    .filter((r) => r.userId === c.user.id)
    .sort((x, y) => y.updatedAt.localeCompare(x.updatedAt))
    .map((r) => ({
      id: r.id, questionId: r.questionId, questionText: snippet(qById(c.db, r.questionId).text, 120), category: r.category, message: r.message,
      status: r.status, adminNote: r.adminNote, createdAt: r.createdAt, closedAt: r.closedAt,
      unseen: !!r.closedAt && (!r.seenByUserAt || r.seenByUserAt < r.closedAt),
    })),
)
route('POST', '/me/reports/seen', 'user', (c) => {
  c.db.reports.filter((r) => r.userId === c.user.id).forEach((r) => (r.seenByUserAt = iso(c.now)))
  return { ok: true }
})

function adminReport(db: DB, r: ReportRec): AdminReportDTO {
  const u = db.users.find((x) => x.id === r.userId)
  return { id: r.id, userName: u?.name ?? '-', userEmail: u?.email ?? '-', attemptId: r.attemptId, category: r.category, message: r.message, status: r.status, adminNote: r.adminNote, handledBy: r.handledBy, createdAt: r.createdAt, closedAt: r.closedAt }
}

route('GET', '/admin/reports', 'admin', (c): AdminReportGroupDTO[] => {
  const status = c.query.get('status')
  const category = c.query.get('category')
  const qid = c.query.get('questionId')
  const rows = c.db.reports.filter((r) => (!status || (status === 'terbuka' ? NOW_OPEN(r) : r.status === status)) && (!category || r.category === category) && (!qid || r.questionId === qid))
  const groups = new Map<string, ReportRec[]>()
  rows.forEach((r) => groups.set(r.questionId, [...(groups.get(r.questionId) ?? []), r]))
  return [...groups.entries()]
    .map(([id, rs]) => {
      const counts = new Map<ReportCategory, number>()
      rs.forEach((r) => counts.set(r.category, (counts.get(r.category) ?? 0) + 1))
      const open = rs.filter(NOW_OPEN)
      return {
        question: qById(c.db, id),
        count: rs.length,
        openCount: open.length,
        topCategory: [...counts.entries()].sort((x, y) => y[1] - x[1])[0][0],
        lastAt: rs.map((r) => r.updatedAt).sort().at(-1)!,
        urgent: open.filter((r) => r.category === 'kunci_salah').length >= URGENT_KEY_REPORTS,
        reports: [...rs].sort((x, y) => y.createdAt.localeCompare(x.createdAt)).map((r) => adminReport(c.db, r)),
      }
    })
    .sort((x, y) => y.openCount - x.openCount || y.count - x.count || y.lastAt.localeCompare(x.lastAt))
})

const CLOSING: ReportStatus[] = ['diperbaiki', 'ditolak', 'duplikat']
function closeReport(r: ReportRec, status: ReportStatus, note: string | null, by: string, now: Date) {
  r.status = status
  r.adminNote = note || r.adminNote
  r.handledBy = by
  r.updatedAt = iso(now)
  r.closedAt = CLOSING.includes(status) ? iso(now) : null
}
const needsNote = (status: ReportStatus) => status === 'diperbaiki' || status === 'ditolak'

route('PATCH', '/admin/reports/:id', 'admin', (c) => {
  const r = c.db.reports.find((x) => x.id === c.params.id)
  if (!r) throw new HttpError(404, 'NOT_FOUND', 'Laporan tidak ditemukan.')
  const status = c.body.status as ReportStatus
  if (!['baru', 'ditinjau', ...CLOSING].includes(status)) throw new HttpError(422, 'VALIDATION', 'Status tidak valid.')
  const note = String(c.body.adminNote ?? '').trim()
  if (needsNote(status) && !note) throw new HttpError(422, 'VALIDATION', 'Isi catatan untuk peserta saat menutup laporan.')
  closeReport(r, status, note || null, c.user.name, c.now)
  return adminReport(c.db, r)
})

route('POST', '/admin/questions/:id/reports/close', 'admin', (c) => {
  const status = (c.body.status ?? 'diperbaiki') as ReportStatus
  if (!CLOSING.includes(status)) throw new HttpError(422, 'VALIDATION', 'Status tidak valid.')
  const note = String(c.body.adminNote ?? '').trim()
  if (needsNote(status) && !note) throw new HttpError(422, 'VALIDATION', 'Isi catatan untuk peserta saat menutup laporan.')
  const open = c.db.reports.filter((r) => r.questionId === c.params.id && NOW_OPEN(r))
  open.forEach((r) => closeReport(r, status, note || null, c.user.name, c.now))
  return { closed: open.length }
})

// ───────── F3 · Impor CSV, media, aksi massal ─────────

function importContext(db: DB): ImportContext {
  return {
    subcategories: db.subcategories.map((s) => ({ category: s.category, name: s.name })),
    existingCodes: new Set(db.questions.map((q) => q.externalCode?.toUpperCase()).filter((x): x is string => !!x)),
    existingTexts: new Set(db.questions.map((q) => normalizeText(q.text))),
  }
}
const batchDTO = (db: DB, b: ImportBatchRec): ImportBatchDTO => {
  const { adminId: _a, rows: _r, createdIds: _c, updatedIds: _u, ...dto } = b
  return { ...dto, adminName: db.users.find((u) => u.id === b.adminId)?.name ?? '-' }
}
const countRows = (rows: ImportRowDTO[]) => ({
  valid: rows.filter((r) => r.status === 'valid').length,
  peringatan: rows.filter((r) => r.status === 'peringatan').length,
  error: rows.filter((r) => r.status === 'error').length,
})

route('GET', '/admin/questions/import/template', 'admin', () => ({ __file: { name: 'template-impor-soal.csv', type: 'text/csv', content: templateCsv() } }))

route('POST', '/admin/questions/import/preview', 'admin', (c): ImportPreviewDTO => {
  const file = c.body.file as { name: string; size: number; content: string } | undefined
  if (!file?.content) throw new HttpError(422, 'VALIDATION', 'Pilih file CSV.')
  if (file.size > IMPORT_MAX_BYTES) throw new HttpError(413, 'FILE_TOO_LARGE', 'Ukuran file maksimal 2 MB.')
  if (!/\.csv$/i.test(file.name)) throw new HttpError(422, 'VALIDATION', 'File harus berformat .csv.')
  const parsed = readImport(file.content)
  if (parsed.missingColumns.length) throw new HttpError(422, 'MISSING_COLUMNS', `Kolom wajib tidak ada: ${parsed.missingColumns.join(', ')}.`, { missing: parsed.missingColumns })
  if (!parsed.rows.length) throw new HttpError(422, 'VALIDATION', 'File tidak berisi baris soal.')
  if (parsed.rows.length > IMPORT_MAX_ROWS) throw new HttpError(422, 'VALIDATION', `Maksimal ${IMPORT_MAX_ROWS} baris soal per file.`)
  const mode = c.body.mode === 'upsert' ? 'upsert' : 'add'
  const rows = validateRows(parsed, importContext(c.db), { mode, autoCreateSubcategory: c.body.autoCreateSubcategory === true || c.body.autoCreateSubcategory === 'true' })
  const b: ImportBatchRec = {
    id: uid('imp-'), adminId: c.user.id, adminName: c.user.name, fileName: file.name, mode: null, totalRows: rows.length, added: 0, updated: 0, skipped: 0,
    status: 'preview', createdAt: iso(c.now), rows, createdIds: [], updatedIds: [],
  }
  c.db.importBatches.push(b)
  // Hanya pratinjau terakhir per admin yang disimpan (backend: import_rows dihapus setelah 24 jam).
  c.db.importBatches = c.db.importBatches.filter((x) => x.status !== 'preview' || x.id === b.id || x.adminId !== c.user.id)
  return { batchId: b.id, fileName: b.fileName, delimiter: parsed.delimiter, totalRows: rows.length, counts: countRows(rows), unknownColumns: parsed.unknownColumns, rows }
})

route('POST', '/admin/questions/import/:batchId/commit', 'admin', (c) => {
  const b = c.db.importBatches.find((x) => x.id === c.params.batchId)
  if (!b) throw new HttpError(404, 'NOT_FOUND', 'Batch impor tidak ditemukan. Unggah ulang file.')
  if (b.status !== 'preview') throw new HttpError(409, 'ALREADY_COMMITTED', 'Batch ini sudah diimpor.')
  const mode = (c.body.mode === 'upsert' ? 'upsert' : 'add') as ImportMode
  const auto = !!c.body.autoCreateSubcategory
  // Validasi ulang dengan opsi final & isi database terbaru.
  const rows = validateRows({ delimiter: ',', headers: [], unknownColumns: [], missingColumns: [], rows: b.rows.map((r) => ({ row: r.row, data: r.data })) }, importContext(c.db), { mode, autoCreateSubcategory: auto })
  let added = 0
  let updated = 0
  for (const r of rows) {
    if (r.status === 'error') continue
    const d = r.data
    const category = d.category as Category
    let sub = c.db.subcategories.find((s) => s.category === category && s.name.toLowerCase() === d.subcategory.toLowerCase())
    if (!sub) c.db.subcategories.push((sub = { id: 'sub-' + uid(), category, name: d.subcategory }))
    const isTkp = category === 'TKP'
    const fields: Omit<Question, 'id'> = {
      category, subcategoryId: sub.id, subcategory: sub.name, type: d.type as QuestionType, level: canonicalLevel(d.level) as Question['level'],
      text: d.text, options: ['A', 'B', 'C', 'D', 'E'].map((k, i) => ({ key: k, text: d.options[i], ...(isTkp ? { score: Number(d.scores[i]) } : {}) })),
      answer: isTkp ? undefined : d.answer, explanation: d.explanation, reference: d.reference,
      premium: d.access === 'premium', active: true, reviewed: false, // hasil impor selalu "Perlu review"
      externalCode: d.externalCode || null, imageUrl: d.imageUrl || null, tags: d.tags, importBatchId: b.id,
      optionExplanations: d.optionExplanations.some(Boolean) ? Object.fromEntries(d.optionExplanations.map((x, i) => [['A', 'B', 'C', 'D', 'E'][i], x]).filter(([, x]) => x)) : null,
    }
    const existing = d.externalCode ? c.db.questions.find((q) => q.externalCode?.toUpperCase() === d.externalCode.toUpperCase()) : undefined
    if (existing) {
      const conflict = existing.type !== fields.type && c.db.packages.some((p) => p.kind !== fields.type && p.questionIds.includes(existing.id))
      if (conflict) {
        r.status = 'error'
        r.messages.unshift('Jenis soal tidak bisa diubah: soal masih dipakai paket berjenis lain.')
        continue
      }
      // ID internal tetap; kunci/bobot berubah → label di pembahasan lama.
      Object.assign(existing, fields, { keyUpdatedAt: keyChanged(existing, { ...existing, ...fields }) ? iso(c.now) : (existing.keyUpdatedAt ?? null) })
      b.updatedIds.push(existing.id)
      updated++
    } else {
      const id = category.toLowerCase() + '-' + uid()
      c.db.questions.unshift({ ...fields, id, keyUpdatedAt: null })
      b.createdIds.push(id)
      added++
    }
  }
  Object.assign(b, { rows, mode, status: 'done', added, updated, skipped: rows.length - added - updated })
  return batchDTO(c.db, b)
})

route('GET', '/admin/questions/import/:batchId/errors.csv', 'admin', (c) => {
  const b = c.db.importBatches.find((x) => x.id === c.params.batchId)
  if (!b) throw new HttpError(404, 'NOT_FOUND', 'Batch impor tidak ditemukan.')
  return { __file: { name: `baris-gagal-${b.fileName.replace(/\.csv$/i, '')}.csv`, type: 'text/csv', content: errorsCsv(b.rows) } }
})

route('GET', '/admin/questions/imports', 'admin', (c): ImportBatchDTO[] =>
  c.db.importBatches.filter((b) => b.status !== 'preview').sort((x, y) => y.createdAt.localeCompare(x.createdAt)).map((b) => batchDTO(c.db, b)),
)

route('POST', '/admin/questions/import/:batchId/rollback', 'admin', (c) => {
  const b = c.db.importBatches.find((x) => x.id === c.params.batchId)
  if (!b || b.status !== 'done') throw new HttpError(404, 'NOT_FOUND', 'Batch impor tidak ditemukan atau belum diimpor.')
  let deleted = 0
  let deactivated = 0
  for (const id of b.createdIds) {
    const q = c.db.questions.find((x) => x.id === id)
    if (!q) continue
    if (c.db.attempts.some((a) => a.questionIds.includes(id))) {
      q.active = false // sudah dipakai attempt: riwayat tetap utuh
      deactivated++
    } else {
      c.db.questions = c.db.questions.filter((x) => x.id !== id)
      c.db.packages.forEach((p) => (p.questionIds = p.questionIds.filter((x) => x !== id)))
      deleted++
    }
  }
  b.status = 'rolled_back'
  return { deleted, deactivated, untouchedUpdated: b.updatedIds.length }
})

route('POST', '/admin/questions/bulk-review', 'admin', (c) => {
  const ids = new Set((c.body.ids ?? []) as string[])
  if (!ids.size) throw new HttpError(422, 'VALIDATION', 'Pilih minimal satu soal.')
  let n = 0
  c.db.questions.forEach((q) => {
    if (ids.has(q.id) && !q.reviewed) {
      q.reviewed = true
      n++
    }
  })
  return { updated: n }
})

route('GET', '/admin/media', 'admin', (c) => [...c.db.media].sort((x, y) => y.createdAt.localeCompare(x.createdAt)))
route('POST', '/admin/media', 'admin', (c): MediaDTO => {
  const file = c.body.file as { name: string; type: string; size: number; content: string } | undefined
  if (!file?.content) throw new HttpError(422, 'VALIDATION', 'Pilih file gambar.')
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new HttpError(422, 'VALIDATION', 'Format gambar harus jpg, png, atau webp.')
  if (file.size > 500 * 1024) throw new HttpError(413, 'FILE_TOO_LARGE', 'Ukuran gambar maksimal 500 KB (setelah dikompres).')
  // Mock: data URL. Produksi: file di storage publik, URL https.
  const m: MediaDTO = { id: uid('med-'), url: file.content, fileName: file.name, size: file.size, createdAt: iso(c.now) }
  c.db.media.push(m)
  return m
})
route('DELETE', '/admin/media/:id', 'admin', (c) => {
  c.db.media = c.db.media.filter((m) => m.id !== c.params.id)
})

// ───────── F4 · Bantuan ─────────

route('GET', '/support/info', 'public', (c): SupportInfoDTO => ({
  whatsapp: c.db.settings.whatsapp,
  hours: c.db.settings.hours,
  faqs: c.db.faqs.filter((f) => f.active).sort((x, y) => x.sortOrder - y.sortOrder),
}))
route('GET', '/admin/faqs', 'admin', (c) => [...c.db.faqs].sort((x, y) => x.sortOrder - y.sortOrder))
function checkFaq(b: FaqDTO) {
  required(b.question, 'Pertanyaan wajib diisi.')
  required(b.answer, 'Jawaban wajib diisi.')
  if (!FAQ_CATEGORIES.includes(b.category)) throw new HttpError(422, 'VALIDATION', 'Kategori FAQ tidak valid.')
}
route('POST', '/admin/faqs', 'admin', (c) => {
  checkFaq(c.body)
  const f: FaqDTO = { id: uid('faq-'), category: c.body.category, question: c.body.question.trim(), answer: c.body.answer.trim(), sortOrder: Number(c.body.sortOrder) || c.db.faqs.length + 1, active: c.body.active !== false }
  c.db.faqs.push(f)
  return f
})
route('PUT', '/admin/faqs/:id', 'admin', (c) => {
  const f = c.db.faqs.find((x) => x.id === c.params.id)
  if (!f) throw new HttpError(404, 'NOT_FOUND', 'FAQ tidak ditemukan.')
  checkFaq(c.body)
  Object.assign(f, { category: c.body.category, question: c.body.question.trim(), answer: c.body.answer.trim(), sortOrder: Number(c.body.sortOrder) || f.sortOrder, active: c.body.active !== false })
  return f
})
route('DELETE', '/admin/faqs/:id', 'admin', (c) => {
  c.db.faqs = c.db.faqs.filter((f) => f.id !== c.params.id)
})
route('GET', '/admin/settings/support', 'admin', (c) => c.db.settings)
route('PUT', '/admin/settings/support', 'admin', (c) => {
  const whatsapp = String(c.body.whatsapp ?? '').replace(/\D/g, '').replace(/^0/, '62')
  if (!/^62\d{8,13}$/.test(whatsapp)) throw new HttpError(422, 'VALIDATION', 'Nomor WhatsApp tidak valid. Contoh: 6281288312512.')
  required(c.body.hours, 'Jam layanan wajib diisi.')
  c.db.settings = { whatsapp, hours: String(c.body.hours).trim() }
  return c.db.settings
})

// ───────── F5 · Legal, persetujuan, hapus akun ─────────

const currentLegal = (db: DB, t: LegalType) => db.legal.filter((d) => d.type === t).sort((x, y) => y.version - x.version)[0]

route('GET', '/legal/:type', 'public', (c): LegalDocDTO => {
  const d = currentLegal(c.db, c.params.type as LegalType)
  if (!d) throw new HttpError(404, 'NOT_FOUND', 'Dokumen tidak ditemukan.')
  return d
})
route('POST', '/me/consent', 'user', (c) => {
  Object.assign(c.user, consentFields(c.db, c.now))
  return toMe(c.user, c.db)
})
route('POST', '/me/delete-request', 'user', (c) => {
  const b = c.body as DeleteAccountBody
  if (String(b.confirm ?? '').trim() !== 'HAPUS') throw new HttpError(422, 'VALIDATION', 'Ketik HAPUS untuk konfirmasi.')
  if (c.user.role === 'admin') throw new HttpError(422, 'VALIDATION', 'Akun admin tidak dapat dihapus dari sini.')
  if (c.user.password) {
    if (b.password !== c.user.password) throw new HttpError(422, 'VALIDATION', 'Password salah.')
  } else if (mockGoogleClaims(b.googleCredential)?.sub !== c.user.googleSub) throw new HttpError(422, 'VALIDATION', 'Konfirmasi ulang dengan akun Google yang sama.')
  c.user.deletionRequestedAt = iso(c.now)
  c.user.devices.forEach((d) => (d.active = false))
  c.db.sessions = c.db.sessions.filter((s) => s.userId !== c.user.id)
  return { ok: true, deletionScheduledAt: deletionDue(c.user) }
})
route('POST', '/me/delete-request/cancel', 'user', (c) => {
  c.user.deletionRequestedAt = null
  return toMe(c.user, c.db)
})
route('GET', '/admin/legal/:type', 'admin', (c) => c.db.legal.filter((d) => d.type === c.params.type).sort((x, y) => y.version - x.version))
route('PUT', '/admin/legal/:type', 'admin', (c) => {
  const type = c.params.type as LegalType
  if (!['privacy', 'terms'].includes(type)) throw new HttpError(404, 'NOT_FOUND', 'Dokumen tidak ditemukan.')
  required(c.body.content, 'Isi dokumen wajib diisi.')
  const cur = currentLegal(c.db, type)
  if (c.body.newVersion || !cur) {
    required(c.body.changeSummary, 'Ringkasan perubahan wajib diisi saat menaikkan versi.')
    const d: LegalDocDTO = { type, version: (cur?.version ?? 0) + 1, content: c.body.content, changeSummary: String(c.body.changeSummary).trim(), effectiveAt: iso(c.now) }
    c.db.legal.push(d)
    return d
  }
  // Tanpa naik versi: koreksi kecil (salah ketik), peserta tidak diminta menyetujui ulang.
  cur.content = c.body.content
  if (c.body.changeSummary) cur.changeSummary = String(c.body.changeSummary).trim()
  return cur
})
route('POST', '/admin/users/:id/purge', 'admin', (c) => {
  const u = c.db.users.find((x) => x.id === c.params.id)
  if (!u || !u.deletionRequestedAt || u.deletedAt) throw new HttpError(422, 'VALIDATION', 'Hanya akun yang meminta penghapusan yang bisa dihapus permanen.')
  required(c.body.note, 'Catat dasar permintaan tertulis pengguna untuk jejak audit.')
  audit(c, u, 'purge', String(c.body.note).trim())
  anonymize(c.db, u, c.now)
  return { ok: true }
})

// ───────── F6 · Analitik & kesehatan ─────────

route('POST', '/analytics/events', 'optional', (c) => {
  const events = (Array.isArray(c.body.events) ? c.body.events : []) as AnalyticsEventBody[]
  if (events.length > 20) throw new HttpError(422, 'VALIDATION', 'Maksimal 20 event per kiriman.')
  for (const e of events) {
    if (!CLIENT_EVENTS.includes(e.name)) continue
    const props = Object.fromEntries(Object.entries(e.props ?? {}).filter(([k, v]) => !/email|name|nama|password|token/i.test(k) && ['string', 'number', 'boolean'].includes(typeof v)).slice(0, 10))
    c.db.analytics.push({ name: e.name, userId: c.user?.id ?? null, anonId: String(e.anonId ?? '').slice(0, 64) || null, props, path: String(e.path ?? '').slice(0, 200), at: iso(c.now) })
  }
  return { ok: true }
})

route('GET', '/admin/analytics', 'admin', (c): FunnelDTO => {
  const days = c.query.get('days') === '30' ? 30 : 7
  const since = iso(addDays(c.now, -days))
  const ev = c.db.analytics.filter((e) => e.at >= since)
  const distinct = (name: AnalyticsEventName) => new Set(ev.filter((e) => e.name === name).map((e) => e.userId ?? e.anonId ?? Math.random())).size
  const raw = [
    { key: 'landing_view', label: 'Buka landing', count: distinct('landing_view') },
    { key: 'signup_completed', label: 'Daftar', count: distinct('signup_completed') },
    { key: 'first_attempt_submitted', label: 'Attempt pertama', count: distinct('first_attempt_submitted') },
    { key: 'paywall_view', label: 'Lihat paywall', count: distinct('paywall_view') },
    { key: 'payment_paid', label: 'Bayar', count: distinct('payment_paid') },
  ]
  const steps = raw.map((s, i) => ({ ...s, pctOfPrev: i === 0 || !raw[i - 1].count ? null : Math.round((s.count / raw[i - 1].count) * 100) }))
  const vit = new Map<string, number[]>()
  ev.filter((e) => e.name === 'web_vital').forEach((e) => {
    const k = `${e.props.metric}|${e.props.page}`
    vit.set(k, [...(vit.get(k) ?? []), Number(e.props.value)])
  })
  const GOOD = { LCP: 2500, INP: 200, CLS: 0.1 } as const
  const vitals = [...vit.entries()].map(([k, xs]) => {
    const [metric, page] = k.split('|') as [keyof typeof GOOD, string]
    const sorted = [...xs].sort((a, b) => a - b)
    const p75 = sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.75) - 1)]
    return { metric, page, p75: metric === 'CLS' ? Math.round(p75 * 1000) / 1000 : Math.round(p75), samples: xs.length, good: p75 < GOOD[metric] }
  })
  return { days, steps, vitals: vitals.sort((x, y) => x.page.localeCompare(y.page) || x.metric.localeCompare(y.metric)) }
})

route('GET', '/health', 'public', () => ({ status: 'ok', database: 'ok' }))

// ───────── F7 · Login Google ─────────

/**
 * Mock: credential "mock-google.<base64 JSON {sub,email,name}>". Backend memverifikasi ID token sungguhan
 * (tanda tangan JWKS Google, aud, iss, exp, email_verified).
 */
function mockGoogleClaims(credential: unknown): { sub: string; email: string; name: string } | null {
  if (typeof credential !== 'string' || !credential.startsWith('mock-google.')) return null
  try {
    const c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(credential.slice('mock-google.'.length)), (ch) => ch.charCodeAt(0))))
    return c.sub && c.email ? c : null
  } catch {
    return null
  }
}
function googleClaims(credential: unknown) {
  const g = mockGoogleClaims(credential)
  if (!g) throw new HttpError(401, 'INVALID_GOOGLE_TOKEN', 'Login Google gagal. Coba lagi.')
  return g
}

route('POST', '/auth/google', 'public', (c): AuthDTO => {
  const g = googleClaims(c.body.credential)
  let u = c.db.users.find((x) => x.googleSub === g.sub && !x.deletedAt)
  let isNewUser = false
  if (!u) {
    const byEmail = c.db.users.find((x) => x.email.toLowerCase() === g.email.toLowerCase())
    // Tidak digabung otomatis: email bisa saja didaftarkan orang lain tanpa verifikasi.
    if (byEmail) throw new HttpError(409, 'EMAIL_EXISTS_PASSWORD', 'Email ini sudah terdaftar. Masuk dengan password dulu, lalu hubungkan Google di menu Akun.')
    u = {
      id: uid('u-'), email: g.email, name: (g.name || g.email.split('@')[0]).slice(0, 60), password: '', role: 'user', premiumUntil: null,
      createdAt: iso(c.now), devices: [], dailyTarget: 20, googleSub: g.sub,
      ...(c.body.consent === true ? consentFields(c.db, c.now) : { termsVersion: 0, privacyVersion: 0, consentedAt: null }),
    }
    c.db.users.push(u)
    isNewUser = true
    track(c.db, 'signup_completed', u.id, { method: 'google' }, c.now)
  }
  if (u.suspended) throw new HttpError(403, 'SUSPENDED', 'Akun dinonaktifkan. Hubungi admin.')
  return { ...openSession(c, u), isNewUser }
})
route('POST', '/me/google/link', 'user', (c) => {
  const g = googleClaims(c.body.credential)
  if (!c.user.password || c.body.password !== c.user.password) throw new HttpError(422, 'VALIDATION', 'Password saat ini salah.')
  if (c.db.users.some((x) => x.googleSub === g.sub && x.id !== c.user.id)) throw new HttpError(409, 'GOOGLE_IN_USE', 'Akun Google ini sudah terhubung ke akun GoGoGlory lain.')
  c.user.googleSub = g.sub
  return toMe(c.user, c.db)
})
route('DELETE', '/me/google/link', 'user', (c) => {
  if (!c.user.password) throw new HttpError(409, 'PASSWORD_REQUIRED', 'Buat password dulu sebelum memutus Google, agar akunmu tidak terkunci.')
  c.user.googleSub = null
  return toMe(c.user, c.db)
})
route('POST', '/me/password', 'user', (c) => {
  if (c.user.password) throw new HttpError(409, 'HAS_PASSWORD', 'Akun ini sudah punya password. Gunakan Lupa password untuk menggantinya.')
  const pw = String(c.body.password ?? '')
  if (pw.length < 6) throw new HttpError(422, 'VALIDATION', 'Password minimal 6 karakter.')
  c.user.password = pw
  return toMe(c.user, c.db)
})

// ───────── Paket Premium ─────────

const sortedPlans = (db: DB) => [...db.plans].sort((a, b) => a.sortOrder - b.sortOrder)

/** Publik: paket aktif untuk halaman utama, harga, dan Premium. */
route('GET', '/plans', 'public', (c) => sortedPlans(c.db).filter((p) => p.active))
route('GET', '/admin/plans', 'admin', (c) => sortedPlans(c.db))
route('PUT', '/admin/plans/:id', 'admin', (c) => {
  const plan = c.db.plans.find((x) => x.id === c.params.id)
  if (!plan) throw new HttpError(404, 'NOT_FOUND', 'Paket tidak ditemukan.')
  const next = validatePlan(plan, c.body as PremiumPlan)
  if (!next.active && isPaidPlan(plan) && !c.db.plans.some((x) => x.id !== plan.id && x.active && isPaidPlan(x)))
    throw new HttpError(422, 'VALIDATION', 'Minimal satu paket berbayar harus aktif.')
  Object.assign(plan, next)
  return plan
})

/** Sama dengan Admin/PlanController di backend. Paket Free tetap gratis tanpa masa aktif. */
function validatePlan(cur: PremiumPlan, b: PremiumPlan): PremiumPlan {
  const bad = (m: string) => {
    throw new HttpError(422, 'VALIDATION', m)
  }
  const name = String(b.name ?? '').trim()
  if (!name || name.length > 40) bad('Nama paket wajib diisi (maks 40 karakter).')
  const isFree = !isPaidPlan(cur)
  const price = Number(b.price)
  const days = Number(b.durationDays)
  if (isFree) {
    if (price !== 0 || days !== 0) bad('Paket Free harus tetap gratis tanpa masa aktif.')
  } else {
    if (!Number.isInteger(price) || price < 1000 || price > 1_000_000) bad('Harga harus Rp1.000–Rp1.000.000.')
    if (!Number.isInteger(days) || days < 1 || days > 730) bad('Jangka waktu akses harus 1–730 hari.')
  }
  const description = String(b.description ?? '').trim()
  const tagline = String(b.tagline ?? '').trim()
  if (description.length > 300) bad('Deskripsi maksimal 300 karakter.')
  if (!tagline || tagline.length > 140) bad('Kalimat iklan wajib diisi (maks 140 karakter).')
  const features = (Array.isArray(b.features) ? b.features : []).map((f) => String(f).trim()).filter(Boolean)
  if (features.length > 8 || features.some((f) => f.length > 80)) bad('Maksimal 8 keunggulan, masing-masing 80 karakter.')
  const badge = String(b.badge ?? '').trim()
  if (badge.length > 30) bad('Label maksimal 30 karakter.')
  return { ...cur, name, price, durationDays: days, description, tagline, features, badge, highlight: !!b.highlight, sortOrder: Number.isInteger(b.sortOrder) ? b.sortOrder : cur.sortOrder, active: isFree ? true : b.active !== false }
}
