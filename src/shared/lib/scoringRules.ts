import type { Category, ScoringConfig } from '../../contracts/types'
import { CATEGORIES } from '../../contracts/types'

/** Nilai maksimum per komponen: TWK/TIU = jumlah × poin benar, TKP = jumlah × bobot maksimum. */
export function maxScore(c: Pick<ScoringConfig, 'composition' | 'correctPoint' | 'tkpMax'>, k: Category) {
  return c.composition[k] * (k === 'TKP' ? c.tkpMax : c.correctPoint)
}

/**
 * Aturan konsistensi konfigurasi skor (sama dengan validasi server).
 * Mengembalikan daftar pesan; kosong berarti valid.
 */
export function scoringConfigErrors(c: ScoringConfig): string[] {
  const e: string[] = []
  if (!c.label?.trim()) e.push('Label wajib diisi.')
  if (!(c.year >= 2000 && c.year <= 2100)) e.push('Tahun harus antara 2000 dan 2100.')
  if (!(c.durationMin >= 1 && c.durationMin <= 600)) e.push('Durasi harus 1–600 menit.')
  if (CATEGORIES.some((k) => !(c.composition[k] >= 1))) e.push('Jumlah soal tiap komponen harus > 0.')
  if (!(c.correctPoint >= 1)) e.push('Poin benar minimal 1.')
  if (c.wrongPoint > c.correctPoint) e.push('Poin salah tidak boleh melebihi poin benar.')
  if (!(c.tkpMin >= 0)) e.push('Bobot TKP minimum tidak boleh negatif.')
  if (!(c.tkpMin < c.tkpMax)) e.push('Bobot TKP minimum harus lebih kecil dari maksimum.')
  const thr = c.tkpReviewThreshold ?? 4
  if (!(Number.isInteger(thr) && thr >= c.tkpMin && thr <= c.tkpMax)) e.push('Ambang Bank Kesalahan TKP harus bilangan bulat di rentang bobot TKP.')
  const slow = c.paceSlowFactor ?? 1.5
  const fast = c.paceFastFactor ?? 0.5
  if (!(fast > 0 && fast < 1)) e.push('Faktor "cepat" harus di antara 0 dan 1.')
  if (!(slow > 1 && slow <= 5)) e.push('Faktor "lambat" harus di antara 1 dan 5.')
  let totalMax = 0
  for (const k of CATEGORIES) {
    const max = maxScore(c, k)
    totalMax += max
    if (!(c.passing[k] >= 0)) e.push(`Ambang batas ${k} tidak boleh negatif.`)
    else if (c.passing[k] > max) e.push(`Ambang batas ${k} (${c.passing[k]}) melebihi nilai maksimum (${max}).`)
  }
  if (!(c.passing.total >= 0)) e.push('Ambang batas total tidak boleh negatif.')
  else if (c.passing.total > totalMax) e.push(`Ambang batas total (${c.passing.total}) melebihi nilai maksimum (${totalMax}).`)
  return e
}
