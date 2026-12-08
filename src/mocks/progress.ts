import type { Question, ReviewStatus } from '../contracts/types'
import { MASTERY_STREAK } from '../contracts/types'

/** Satu baris per pasangan user–soal (tabel user_question_progress di backend). */
export interface ProgressRec {
  userId: string
  questionId: string
  category: Question['category']
  subcategoryId: string
  reviewStatus: ReviewStatus | null
  lastReason: 'salah' | 'kosong' | null
  wrongCount: number
  correctStreak: number
  lastAnsweredAt: string
  lastAttemptId: string
}

/**
 * "Benar" untuk Bank Kesalahan: TWK/TIU = sesuai kunci; TKP = bobot opsi ≥ ambang (default 4).
 * Berbeda dari "optimal" di skor: TKP bobot 4 tidak masuk bank.
 */
export function goodEnough(q: Question, key: string | undefined, tkpThreshold: number) {
  if (!key) return false
  if (q.category === 'TKP') return (q.options.find((o) => o.key === key)?.score ?? 0) >= tkpThreshold
  return key === q.answer
}

/**
 * Siklus status (PRD F2): salah/kosong → aktif (streak 0); benar → streak+1; streak ≥ 2 → dikuasai.
 * Jawaban benar di latihan mana pun ikut menambah streak.
 */
export function recordAnswer(list: ProgressRec[], p: { userId: string; attemptId: string; q: Question; key: string | undefined; tkpThreshold: number; at: string }) {
  let rec = list.find((r) => r.userId === p.userId && r.questionId === p.q.id)
  const good = goodEnough(p.q, p.key, p.tkpThreshold)
  if (!rec) {
    if (good) return // soal yang belum pernah salah tidak perlu baris baru
    rec = { userId: p.userId, questionId: p.q.id, category: p.q.category, subcategoryId: p.q.subcategoryId, reviewStatus: null, lastReason: null, wrongCount: 0, correctStreak: 0, lastAnsweredAt: p.at, lastAttemptId: p.attemptId }
    list.push(rec)
  }
  rec.lastAnsweredAt = p.at
  rec.lastAttemptId = p.attemptId
  if (good) {
    rec.correctStreak++
    if (rec.reviewStatus === 'aktif' && rec.correctStreak >= MASTERY_STREAK) rec.reviewStatus = 'dikuasai'
  } else {
    rec.correctStreak = 0
    rec.wrongCount++
    rec.lastReason = p.key ? 'salah' : 'kosong'
    rec.reviewStatus = 'aktif'
  }
}
