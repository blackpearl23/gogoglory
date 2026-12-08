import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookOpenCheck, ClipboardCheck, Play } from 'lucide-react'
import type { AttemptKind, AttemptMode, StartAttemptBody } from '../../contracts/types'
import { ApiError, api } from '../../shared/api/client'
import { Modal, Spinner, useToast } from '../../shared/ui'
import { cn } from '../../shared/lib/utils'

export const examPath = (id: string, kind: AttemptKind) => (kind === 'latihan' || kind === 'latihan-ulang' ? `/latihan/${id}/kerjakan` : `/tryout/${id}/kerjakan`)

export function useStartAttempt() {
  const nav = useNavigate()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const start = async (body: StartAttemptBody, kind: AttemptKind) => {
    setBusy(true)
    try {
      const r = await api.post<{ attemptId: string }>('/attempts', body)
      nav(examPath(r.attemptId, kind))
    } catch (e) {
      const err = e as ApiError
      if (err.code === 'ATTEMPT_IN_PROGRESS') {
        toast('Paket ini belum selesai. Melanjutkan pengerjaan sebelumnya.', 'info')
        nav(examPath(err.data.attemptId, kind))
      } else if (err.code === 'PREMIUM_REQUIRED') {
        nav('/premium')
      } else toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }
  return { start, busy }
}

/** Dialog pilih mode sebelum mulai. Timer tetap berjalan di kedua mode. */
export function StartDialog({ open, onClose, title, summary, onStart, busy, defaultMode = 'ujian' }: { open: boolean; onClose: () => void; title: string; summary: React.ReactNode; onStart: (mode: AttemptMode) => void; busy: boolean; defaultMode?: AttemptMode }) {
  const [mode, setMode] = useState<AttemptMode>(defaultMode)
  const opts: { v: AttemptMode; icon: typeof Play; t: string; d: string }[] = [
    { v: 'ujian', icon: ClipboardCheck, t: 'Mode ujian', d: 'Seperti CAT asli. Pembahasan muncul setelah selesai.' },
    { v: 'belajar', icon: BookOpenCheck, t: 'Mode belajar', d: 'Cek jawaban & pembahasan per soal. Jawaban yang sudah dicek terkunci.' },
  ]
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <button className="btn-outline" onClick={onClose}>
            Batal
          </button>
          <button className="btn-primary" onClick={() => onStart(mode)} disabled={busy}>
            {busy ? <Spinner className="h-4 w-4" /> : <Play className="h-4 w-4" />} Mulai sekarang
          </button>
        </>
      }
    >
      <div className="mb-4 rounded-2xl bg-slate-50 p-3 text-sm text-slate-600">{summary}</div>
      <p className="label">Pilih mode</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {opts.map((o) => (
          <button key={o.v} onClick={() => setMode(o.v)} className={cn('rounded-2xl border-2 p-3 text-left transition', mode === o.v ? 'border-navy-700 bg-navy-50' : 'border-slate-200 hover:border-slate-300')}>
            <o.icon className={cn('mb-1.5 h-5 w-5', mode === o.v ? 'text-navy-800' : 'text-slate-400')} />
            <p className="text-sm font-bold text-navy-900">{o.t}</p>
            <p className="mt-0.5 text-xs text-slate-500">{o.d}</p>
          </button>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">Timer berjalan di kedua mode. Kamu bisa menekan Jeda kapan saja; jika tidak dilanjutkan dalam 24 jam, hasil dinilai apa adanya.</p>
    </Modal>
  )
}
