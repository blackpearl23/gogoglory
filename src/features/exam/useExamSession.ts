import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ExamSessionDTO, QuestionTiming, RevealDTO } from '../../contracts/types'
import { ApiError, api, isOnline } from '../../shared/api/client'

/**
 * Mesin attempt:
 *   loading → in_progress ⇄ paused → submitting → submitted
 *                 │  ⇅ offline (jawaban tetap tersimpan lokal)
 *                 └─ waktu habis → auto-submit
 *
 * Autosave: setiap klik langsung ditulis ke penyimpanan lokal (produksi: IndexedDB),
 * lalu dikirim batch ke PUT /attempts/:id/answers (debounce 2 dtk, langsung saat pindah soal, flush saat online).
 */

type SaveState = 'saved' | 'saving' | 'local' | 'error'
type Phase = 'loading' | 'in_progress' | 'paused' | 'submitting' | 'submitted' | 'error'

interface LocalBackup {
  answers: Record<string, string>
  timings?: Record<string, QuestionTiming>
  cleared: string[]
  flagged: string[]
  dirty: boolean
  updatedAt: number
}

const backupKey = (id: string) => `ggg-exam-${id}`
const readBackup = (id: string): LocalBackup | null => {
  try {
    return JSON.parse(localStorage.getItem(backupKey(id)) ?? 'null')
  } catch {
    return null
  }
}

/** Sesi terakhir dari server + selisih jam, agar halaman ujian tetap bisa dibuka ulang saat offline. */
const sessionKey = (id: string) => `ggg-exam-session-${id}`
/** Indeks soal terakhir yang dibuka (kembali ke soal yang sama setelah reload/lanjut). */
export const positionKey = (id: string) => `ggg-exam-pos-${id}`
const readCachedSession = (id: string): { session: ExamSessionDTO; offset: number } | null => {
  try {
    return JSON.parse(localStorage.getItem(sessionKey(id)) ?? 'null')
  } catch {
    return null
  }
}
const clearLocal = (id: string) => [backupKey(id), sessionKey(id), positionKey(id)].forEach((k) => localStorage.removeItem(k))

export function useExamSession(attemptId: string) {
  const [session, setSession] = useState<ExamSessionDTO | null>(null)
  const [phase, setPhase] = useState<Phase>('loading')
  const [error, setError] = useState<string>('')
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [flagged, setFlagged] = useState<string[]>([])
  const [reveals, setReveals] = useState<Record<string, RevealDTO>>({})
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [online, setOnline] = useState(isOnline())
  const [remaining, setRemaining] = useState<number | null>(null)
  const [elapsed, setElapsed] = useState(0)

  const clearedRef = useRef<Set<string>>(new Set())
  const dirtyRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const offsetRef = useRef(0) // serverTime - clientTime
  const endsAtRef = useRef<number | null>(null)
  const stateRef = useRef({ answers, flagged })
  stateRef.current = { answers, flagged }

  // ── Waktu aktif per soal (F8) ──
  // Berhenti saat pindah soal, jeda, tab tersembunyi, dan setelah soal dicek (membaca pembahasan tidak dihitung).
  const timingsRef = useRef<Record<string, QuestionTiming>>({})
  const clockRef = useRef<{ qid: string | null; since: number | null }>({ qid: null, since: null })
  const phaseRef = useRef<Phase>('loading')
  phaseRef.current = phase
  const revealsRef = useRef(reveals)
  revealsRef.current = reveals
  const accrue = useCallback(() => {
    const c = clockRef.current
    if (c.qid && c.since != null) {
      const t = (timingsRef.current[c.qid] ??= { sec: 0, visits: 0, changes: 0 })
      t.sec += (Date.now() - c.since) / 1000
      c.since = Date.now()
    }
  }, [])
  const syncClock = useCallback(() => {
    accrue()
    const c = clockRef.current
    const run = phaseRef.current === 'in_progress' && document.visibilityState === 'visible' && !!c.qid && !revealsRef.current[c.qid]
    c.since = run ? (c.since ?? Date.now()) : null
  }, [accrue])
  /** Nilai kumulatif dibulatkan (server menyimpan maksimum, jadi kirim ulang tidak menggandakan). */
  const timingSnapshot = useCallback(() => {
    accrue()
    return Object.fromEntries(Object.entries(timingsRef.current).map(([k, v]) => [k, { sec: Math.round(v.sec), visits: v.visits, changes: v.changes }]))
  }, [accrue])
  const mergeTimings = (src?: Record<string, QuestionTiming>) => {
    for (const [k, v] of Object.entries(src ?? {})) {
      const cur = (timingsRef.current[k] ??= { sec: 0, visits: 0, changes: 0 })
      cur.sec = Math.max(cur.sec, v.sec)
      cur.visits = Math.max(cur.visits, v.visits)
      cur.changes = Math.max(cur.changes, v.changes)
    }
  }

  const persistLocal = useCallback(
    (a: Record<string, string>, f: string[], dirty: boolean) => {
      const b: LocalBackup = { answers: a, timings: timingSnapshot(), flagged: f, cleared: [...clearedRef.current], dirty, updatedAt: Date.now() }
      localStorage.setItem(backupKey(attemptId), JSON.stringify(b))
    },
    [attemptId, timingSnapshot],
  )

  const fromCacheRef = useRef(false)

  const applySession = useCallback((s: ExamSessionDTO, cachedOffset?: number) => {
    setSession(s)
    setReveals(s.reveals)
    offsetRef.current = cachedOffset ?? new Date(s.serverTime).getTime() - Date.now()
    if (cachedOffset === undefined && s.status !== 'submitted') localStorage.setItem(sessionKey(attemptId), JSON.stringify({ session: s, offset: offsetRef.current }))
    endsAtRef.current = s.endsAt ? new Date(s.endsAt).getTime() : null
    setRemaining(s.remainingSec)
    setElapsed(s.usedSec)
    setPhase(s.status === 'submitted' ? 'submitted' : s.status === 'paused' ? 'paused' : 'in_progress')
  }, [attemptId])

  // ── Sinkronisasi ──
  const flush = useCallback(async (): Promise<boolean> => {
    if (timerRef.current) clearTimeout(timerRef.current)
    if (!dirtyRef.current) return true
    if (!isOnline()) {
      setSaveState('local')
      return false
    }
    setSaveState('saving')
    const { answers: a, flagged: f } = stateRef.current
    const payload: Record<string, string | null> = { ...a }
    clearedRef.current.forEach((id) => (payload[id] = null))
    try {
      dirtyRef.current = false
      await api.put(`/attempts/${attemptId}/answers`, { answers: payload, flagged: f, timings: timingSnapshot() })
      clearedRef.current.clear()
      persistLocal(a, f, false)
      setSaveState('saved')
      return true
    } catch (e) {
      dirtyRef.current = true
      const err = e as ApiError
      if (err.code === 'ATTEMPT_ENDED') setPhase('submitted')
      setSaveState(err.code === 'NETWORK' ? 'local' : 'error')
      return false
    }
  }, [attemptId, persistLocal, timingSnapshot])

  const scheduleSync = useCallback(() => {
    dirtyRef.current = true
    setSaveState(isOnline() ? 'saving' : 'local')
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => flush(), 2000)
  }, [flush])

  // ── Load awal: gabungkan data server + cadangan lokal ──
  const load = useCallback(async () => {
    setPhase('loading')
    try {
      const s = await api.get<ExamSessionDTO>(`/attempts/${attemptId}`)
      const local = readBackup(attemptId)
      mergeTimings(s.timings)
      mergeTimings(local?.timings)
      let a = s.answers
      let f = s.flagged
      if (local?.dirty && s.status !== 'submitted') {
        a = { ...s.answers, ...local.answers }
        local.cleared.forEach((id) => {
          if (!s.reveals[id]) delete a[id]
          clearedRef.current.add(id)
        })
        f = local.flagged
        dirtyRef.current = true
      }
      setAnswers(a)
      setFlagged(f)
      fromCacheRef.current = false
      applySession(s)
      if (dirtyRef.current) setTimeout(() => flush(), 50)
    } catch (e) {
      // Offline saat halaman dimuat ulang: lanjutkan dari sesi & jawaban lokal, sinkron saat online.
      const cached = (e as ApiError).status === 0 ? readCachedSession(attemptId) : null
      if (cached) {
        const local = readBackup(attemptId)
        mergeTimings(cached.session.timings)
        mergeTimings(local?.timings)
        setAnswers(local ? local.answers : cached.session.answers)
        setFlagged(local ? local.flagged : cached.session.flagged)
        local?.cleared.forEach((id) => clearedRef.current.add(id))
        dirtyRef.current = !!local?.dirty
        fromCacheRef.current = true
        setSaveState('local')
        applySession(cached.session, cached.offset)
        return
      }
      setError((e as ApiError).message)
      setPhase('error')
    }
  }, [attemptId, applySession, flush])

  useEffect(() => {
    load()
  }, [load])

  // ── Online / offline ──
  useEffect(() => {
    const on = () => {
      setOnline(isOnline())
      if (!isOnline()) return
      // Sesi dari cache offline: ambil ulang dari server (load juga mengirim jawaban lokal yang tertunda).
      if (fromCacheRef.current) load()
      else flush()
    }
    window.addEventListener('online', on)
    window.addEventListener('offline', on)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', on)
    }
  }, [flush, load])

  // Jam per soal mengikuti fase, visibilitas tab, dan status cek.
  useEffect(() => {
    syncClock()
  }, [phase, reveals, syncClock])
  useEffect(() => {
    const h = () => {
      syncClock()
      if (document.visibilityState === 'hidden') persistLocal(stateRef.current.answers, stateRef.current.flagged, dirtyRef.current)
    }
    document.addEventListener('visibilitychange', h)
    return () => document.removeEventListener('visibilitychange', h)
  }, [syncClock, persistLocal])

  // ── Timer tampilan (otoritas tetap di server) ──
  useEffect(() => {
    if (phase !== 'in_progress') return
    const t = setInterval(() => {
      setElapsed((x) => x + 1)
      if (endsAtRef.current != null) {
        const now = Date.now() + offsetRef.current
        setRemaining(Math.max(0, Math.round((endsAtRef.current - now) / 1000)))
      }
    }, 1000)
    return () => clearInterval(t)
  }, [phase])

  // ── Peringatan sebelum menutup tab ──
  useEffect(() => {
    if (phase !== 'in_progress' && phase !== 'paused') return
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [phase])

  // ── Aksi ──
  const choose = useCallback(
    (qid: string, key: string | null) => {
      if (phase !== 'in_progress' || reveals[qid]) return
      setAnswers((prev) => {
        const next = { ...prev }
        if (key && prev[qid] && prev[qid] !== key) (timingsRef.current[qid] ??= { sec: 0, visits: 0, changes: 0 }).changes++
        if (key && prev[qid] !== key) {
          next[qid] = key
          clearedRef.current.delete(qid)
        } else {
          delete next[qid]
          clearedRef.current.add(qid)
        }
        persistLocal(next, stateRef.current.flagged, true)
        return next
      })
      scheduleSync()
    },
    [phase, reveals, persistLocal, scheduleSync],
  )

  const toggleFlag = useCallback(
    (qid: string) => {
      if (phase !== 'in_progress') return
      setFlagged((prev) => {
        const next = prev.includes(qid) ? prev.filter((x) => x !== qid) : [...prev, qid]
        persistLocal(stateRef.current.answers, next, true)
        return next
      })
      scheduleSync()
    },
    [phase, persistLocal, scheduleSync],
  )

  const check = useCallback(
    async (qid: string) => {
      const r = await api.post<RevealDTO>(`/attempts/${attemptId}/check`, { questionId: qid, answer: stateRef.current.answers[qid], timings: timingSnapshot() })
      setReveals((x) => ({ ...x, [qid]: r }))
      return r
    },
    [attemptId, timingSnapshot],
  )

  /** Soal yang sedang tampil (dipanggil halaman ujian saat nomor berganti). */
  const setCurrent = useCallback(
    (qid: string) => {
      if (clockRef.current.qid === qid) return
      accrue()
      clockRef.current = { qid, since: null }
      ;(timingsRef.current[qid] ??= { sec: 0, visits: 0, changes: 0 }).visits++
      syncClock()
      if (phaseRef.current === 'in_progress') {
        dirtyRef.current = true
        persistLocal(stateRef.current.answers, stateRef.current.flagged, true)
      }
    },
    [accrue, syncClock, persistLocal],
  )

  const pause = useCallback(async () => {
    const s = await api.post<ExamSessionDTO>(`/attempts/${attemptId}/pause`, { answers: stateRef.current.answers, flagged: stateRef.current.flagged, timings: timingSnapshot() })
    dirtyRef.current = false
    clearedRef.current.clear()
    persistLocal(stateRef.current.answers, stateRef.current.flagged, false)
    setSaveState('saved')
    applySession(s)
  }, [attemptId, applySession, persistLocal, timingSnapshot])

  const resume = useCallback(async () => {
    try {
      applySession(await api.post<ExamSessionDTO>(`/attempts/${attemptId}/resume`))
    } catch (e) {
      if ((e as ApiError).code === 'ATTEMPT_ENDED') setPhase('submitted')
      else throw e
    }
  }, [attemptId, applySession])

  const submit = useCallback(async () => {
    setPhase('submitting')
    const payload: Record<string, string | null> = { ...stateRef.current.answers }
    clearedRef.current.forEach((id) => (payload[id] = null))
    try {
      await api.post(`/attempts/${attemptId}/submit`, { answers: payload, flagged: stateRef.current.flagged, timings: timingSnapshot() })
      clearLocal(attemptId)
      setPhase('submitted')
      return true
    } catch (e) {
      setPhase('in_progress')
      setSaveState((e as ApiError).code === 'NETWORK' ? 'local' : 'error')
      throw e
    }
  }, [attemptId, timingSnapshot])

  const stats = useMemo(() => {
    const ids = session?.questions.map((q) => q.id) ?? []
    return {
      total: ids.length,
      answered: ids.filter((id) => answers[id]).length,
      empty: ids.filter((id) => !answers[id]).length,
      flagged: ids.filter((id) => flagged.includes(id)).length,
    }
  }, [session, answers, flagged])

  return { session, phase, error, answers, flagged, reveals, saveState, online, remaining, elapsed, stats, choose, toggleFlag, check, pause, resume, submit, flush, reload: load, setCurrent }
}
