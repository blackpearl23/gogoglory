import type { AttemptResult, Category, CatResult, Question, ScoringConfig } from '../contracts/types'

/** Poin satu soal berdasarkan konfigurasi aktif. */
export function pointsFor(q: Question, userKey: string | undefined, cfg: ScoringConfig): number {
  if (!userKey) return 0
  if (q.category === 'TKP') return q.options.find((o) => o.key === userKey)?.score ?? 0
  return userKey === q.answer ? cfg.correctPoint : cfg.wrongPoint
}

export function isBest(q: Question, userKey: string | undefined, cfg: ScoringConfig) {
  if (!userKey) return false
  if (q.category === 'TKP') return pointsFor(q, userKey, cfg) === cfg.tkpMax
  return userKey === q.answer
}

export function maxFor(q: Question, cfg: ScoringConfig) {
  return q.category === 'TKP' ? cfg.tkpMax : cfg.correctPoint
}

/**
 * Mesin scoring berbasis konfigurasi.
 * Jika jumlah soal per komponen berbeda dari konfigurasi resmi (misalnya latihan atau tryout mini),
 * ambang batas diskalakan proporsional agar status lulus tetap bermakna.
 */
export function scoreAttempt(
  questions: Question[],
  answers: Record<string, string>,
  cfg: ScoringConfig,
  usedSec: number,
): AttemptResult {
  const perCat: Partial<Record<Category, CatResult>> = {}
  let scaled = false

  for (const q of questions) {
    const c = (perCat[q.category] ??= { count: 0, score: 0, max: 0, correct: 0, wrong: 0, empty: 0, passing: 0 })
    const a = answers[q.id]
    c.count++
    c.max += maxFor(q, cfg)
    c.score += pointsFor(q, a, cfg)
    if (!a) c.empty++
    else if (isBest(q, a, cfg)) c.correct++
    else c.wrong++
  }

  let total = 0
  let maxTotal = 0
  let correct = 0
  let wrong = 0
  let empty = 0
  let allCatPass = true

  for (const cat of Object.keys(perCat) as Category[]) {
    const c = perCat[cat]!
    const official = cfg.composition[cat]
    if (c.count !== official) scaled = true
    c.passing = Math.ceil((cfg.passing[cat] * c.count) / Math.max(1, official) - 1e-9)
    if (c.score < c.passing) allCatPass = false
    total += c.score
    maxTotal += c.max
    correct += c.correct
    wrong += c.wrong
    empty += c.empty
  }

  const officialTotal = cfg.composition.TWK + cfg.composition.TIU + cfg.composition.TKP
  const count = questions.length
  // Ambang kumulatif hanya relevan bila memuat lebih dari satu komponen.
  const multi = Object.keys(perCat).length > 1
  const passingTotal = multi ? Math.ceil((cfg.passing.total * count) / officialTotal - 1e-9) : 0

  return {
    perCat,
    total,
    maxTotal,
    passingTotal,
    passed: allCatPass && total >= passingTotal,
    correct,
    wrong,
    empty,
    usedSec,
    scaled,
  }
}
