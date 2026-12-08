import { useState } from 'react'
import { Bookmark, BookmarkCheck, Flag } from 'lucide-react'
import type { ReportCategory } from '../../contracts/types'
import { REPORT_CATEGORIES } from '../../contracts/types'
import { ApiError, api } from '../../shared/api/client'
import { Modal, Spinner, useToast } from '../../shared/ui'
import { cn } from '../../shared/lib/utils'

/**
 * Tombol "Laporkan soal" (PRD F1). Hanya dipasang di pembahasan dan mode belajar setelah soal dicek;
 * server menolak laporan untuk soal yang belum pernah diselesaikan/dicek.
 */
export function ReportButton({ questionId, attemptId, className }: { questionId: string; attemptId?: string; className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn('inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-rose-600', className)}>
        <Flag className="h-3.5 w-3.5" /> Laporkan soal
      </button>
      {open && <ReportDialog questionId={questionId} attemptId={attemptId} onClose={() => setOpen(false)} />}
    </>
  )
}

function ReportDialog({ questionId, attemptId, onClose }: { questionId: string; attemptId?: string; onClose: () => void }) {
  const toast = useToast()
  const [category, setCategory] = useState<ReportCategory | ''>('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const optional = category === 'typo'
  const tooShort = !optional && message.trim().length < 10

  const send = async () => {
    setBusy(true)
    setErr('')
    try {
      await api.post(`/questions/${questionId}/reports`, { category, message, attemptId })
      toast('Terima kasih! Laporanmu akan dicek admin.')
      onClose()
    } catch (e) {
      setErr((e as ApiError).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Laporkan soal"
      footer={
        <>
          <button className="btn-outline" onClick={onClose}>
            Batal
          </button>
          <button className="btn-navy" onClick={send} disabled={busy || !category || tooShort}>
            {busy ? <Spinner className="h-4 w-4 text-white" /> : 'Kirim laporan'}
          </button>
        </>
      }
    >
      <fieldset>
        <legend className="label">Apa masalahnya?</legend>
        <div className="space-y-1.5">
          {REPORT_CATEGORIES.map((c) => (
            <label key={c.id} className={cn('flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm', category === c.id ? 'border-navy-700 bg-navy-50' : 'border-slate-200 hover:bg-slate-50')}>
              <input type="radio" name="report-cat" className="accent-navy-800" checked={category === c.id} onChange={() => setCategory(c.id)} />
              {c.label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="label mt-4" htmlFor="report-msg">
        Keterangan {optional ? '(opsional)' : '(minimal 10 karakter)'}
      </label>
      <textarea id="report-msg" className="input min-h-24" maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="mis. Hasil hitungan saya 24, bukan 42 seperti kunci." />
      <p className="mt-1 text-right text-xs text-slate-400">{message.length}/1000</p>
      {err && <p className="mt-1 text-sm text-rose-600">{err}</p>}
      <p className="mt-2 text-xs text-slate-500">Status laporanmu bisa dilihat di Akun → Laporan saya. Mengirim lagi untuk soal yang sama akan memperbarui laporan sebelumnya.</p>
    </Modal>
  )
}

/** Ikon "Simpan" (bookmark) — idempoten di server. */
export function BookmarkButton({ questionId, saved, onChange, className }: { questionId: string; saved: boolean; onChange?: (saved: boolean) => void; className?: string }) {
  const toast = useToast()
  const [on, setOn] = useState(saved)
  const [busy, setBusy] = useState(false)
  const toggle = async () => {
    setBusy(true)
    try {
      if (on) await api.del(`/me/bookmarks/${questionId}`)
      else await api.put(`/me/bookmarks/${questionId}`)
      setOn(!on)
      onChange?.(!on)
      toast(on ? 'Dihapus dari soal tersimpan' : 'Soal disimpan. Lihat di menu Ulang Soal.', on ? 'info' : 'success')
    } catch (e) {
      toast((e as ApiError).message, 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <button type="button" onClick={toggle} disabled={busy} aria-pressed={on} className={cn('inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold hover:bg-slate-100', on ? 'text-amber-700' : 'text-slate-500', className)}>
      {on ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />} {on ? 'Tersimpan' : 'Simpan'}
    </button>
  )
}
