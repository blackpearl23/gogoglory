import { useState } from 'react'
import { AlertTriangle, Pencil } from 'lucide-react'
import type { AdminReportDTO, AdminReportGroupDTO, ReportCategory, ReportStatus } from '../../contracts/types'
import { REPORT_CATEGORIES, REPORT_STATUS_LABEL, reportCategoryLabel } from '../../contracts/types'
import { ApiError, api } from '../../shared/api/client'
import { useApi } from '../../shared/api/hooks'
import { Badge, catTone, EmptyState, ErrorBox, Modal, PageHeader, PageLoader, Spinner, useToast } from '../../shared/ui'
import { cn, fmtDate } from '../../shared/lib/utils'
import { QuestionEditorModal } from './QuestionsAdmin'

const STATUS_TONE = { baru: 'red', ditinjau: 'blue', diperbaiki: 'green', ditolak: 'slate', duplikat: 'amber' } as const

/** Antrean laporan soal (PRD F1), dikelompokkan per soal; default: soal dengan laporan terbuka terbanyak. */
export function ReportsAdmin() {
  const [status, setStatus] = useState<'terbuka' | ReportStatus | ''>('terbuka')
  const [category, setCategory] = useState<ReportCategory | ''>('')
  const qs = new URLSearchParams()
  if (status) qs.set('status', status)
  if (category) qs.set('category', category)
  const { data, loading, error, reload } = useApi<AdminReportGroupDTO[]>(`/admin/reports?${qs}`)
  const [open, setOpen] = useState<string | null>(null)
  const group = data?.find((g) => g.question.id === open) ?? null

  return (
    <>
      <PageHeader title="Laporan soal" subtitle="Laporan peserta tentang kunci, pembahasan, atau soal yang keliru." />
      <div className="card mb-4 flex flex-col gap-3 p-3 sm:flex-row">
        <select className="input sm:w-48" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="terbuka">Terbuka (baru & ditinjau)</option>
          <option value="">Semua status</option>
          {(Object.keys(REPORT_STATUS_LABEL) as ReportStatus[]).map((s) => (
            <option key={s} value={s}>
              {REPORT_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <select className="input sm:w-72" value={category} onChange={(e) => setCategory(e.target.value as ReportCategory | '')}>
          <option value="">Semua kategori</option>
          {REPORT_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      {loading ? (
        <PageLoader />
      ) : error ? (
        <ErrorBox message={error.message} onRetry={reload} />
      ) : !data?.length ? (
        <EmptyState title="Tidak ada laporan" body="Antrean bersih. Laporan baru dari peserta akan muncul di sini." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Soal</th>
                <th className="px-4 py-3">Laporan</th>
                <th className="px-4 py-3">Kategori terbanyak</th>
                <th className="px-4 py-3">Terakhir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((g) => (
                <tr key={g.question.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpen(g.question.id)}>
                  <td className="max-w-md px-4 py-3">
                    <p className="line-clamp-2 text-slate-800">{g.question.text}</p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                      <Badge tone={catTone[g.question.category]}>{g.question.category}</Badge> {g.question.subcategory} · <span className="font-mono">{g.question.id}</span>
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <b>{g.openCount}</b> terbuka <span className="text-slate-400">/ {g.count}</span>
                    {g.urgent && (
                      <span className="chip mt-1 flex w-fit bg-rose-100 text-rose-700">
                        <AlertTriangle className="h-3 w-3" /> Perlu cek segera
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{reportCategoryLabel(g.topCategory)}</td>
                  <td className="px-4 py-3 text-slate-500">{fmtDate(g.lastAt, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {group && <ReportPanel group={group} onClose={() => setOpen(null)} onChanged={() => reload(true)} />}
    </>
  )
}

function ReportPanel({ group, onClose, onChanged }: { group: AdminReportGroupDTO; onClose: () => void; onChanged: () => void }) {
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [closeAll, setCloseAll] = useState<'diperbaiki' | 'ditolak' | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const q = group.question

  const doCloseAll = async () => {
    setBusy(true)
    try {
      const r = await api.post<{ closed: number }>(`/admin/questions/${q.id}/reports/close`, { status: closeAll, adminNote: note })
      toast(`${r.closed} laporan ditutup`)
      setCloseAll(null)
      setNote('')
      onChanged()
    } catch (e) {
      toast((e as ApiError).message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Modal open={!editing} onClose={onClose} size="xl" title={`Laporan · ${q.id}`}>
        <div className="grid gap-5 lg:grid-cols-2">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <Badge tone={catTone[q.category]}>{q.category}</Badge>
              <span className="text-xs text-slate-500">
                {q.subcategory} · {q.level}
              </span>
              <button className="btn-outline ml-auto h-8 px-3 text-xs" onClick={() => setEditing(true)}>
                <Pencil className="h-3.5 w-3.5" /> Edit soal
              </button>
            </div>
            <p className="whitespace-pre-line text-sm text-slate-900">{q.text}</p>
            <div className="mt-3 space-y-1.5">
              {q.options.map((o) => {
                const best = q.category === 'TKP' ? o.score === Math.max(...q.options.map((x) => x.score ?? 0)) : o.key === q.answer
                return (
                  <div key={o.key} className={cn('flex gap-2 rounded-lg border px-2.5 py-1.5 text-sm', best ? 'border-emerald-400 bg-emerald-50' : 'border-slate-200')}>
                    <b>{o.key}</b> <span className="flex-1">{o.text}</span>
                    {q.category === 'TKP' && <span className="chip bg-slate-100">{o.score}</span>}
                  </div>
                )
              })}
            </div>
            <p className="mt-3 rounded-xl bg-navy-50 p-3 text-xs text-slate-700">
              <b>Pembahasan:</b> {q.explanation}
            </p>
          </div>
          <div>
            {group.openCount > 0 && (
              <div className="mb-3 rounded-2xl bg-slate-50 p-3">
                <p className="text-xs font-semibold text-slate-600">Tutup semua laporan terbuka ({group.openCount}) sekaligus</p>
                <div className="mt-2 flex gap-2">
                  <button className={cn('btn h-9 flex-1 text-xs', closeAll === 'diperbaiki' ? 'bg-emerald-600 text-white' : 'bg-white ring-1 ring-slate-200')} onClick={() => setCloseAll('diperbaiki')}>
                    Diperbaiki
                  </button>
                  <button className={cn('btn h-9 flex-1 text-xs', closeAll === 'ditolak' ? 'bg-slate-700 text-white' : 'bg-white ring-1 ring-slate-200')} onClick={() => setCloseAll('ditolak')}>
                    Ditolak
                  </button>
                </div>
                {closeAll && (
                  <>
                    <textarea className="input mt-2 min-h-20 text-sm" placeholder="Catatan untuk peserta (wajib), mis. Kunci sudah dikoreksi menjadi C." value={note} onChange={(e) => setNote(e.target.value)} />
                    <button className="btn-navy mt-2 h-9 w-full text-xs" disabled={busy || !note.trim()} onClick={doCloseAll}>
                      {busy ? <Spinner className="h-4 w-4 text-white" /> : 'Tutup semua'}
                    </button>
                  </>
                )}
              </div>
            )}
            <div className="max-h-[55vh] space-y-2 overflow-y-auto">
              {group.reports.map((r) => (
                <ReportRow key={r.id} r={r} onChanged={onChanged} />
              ))}
            </div>
          </div>
        </div>
      </Modal>
      {editing && <QuestionEditorModal value={structuredClone(q)} onClose={() => setEditing(false)} onSaved={() => (setEditing(false), onChanged())} />}
    </>
  )
}

function ReportRow({ r, onChanged }: { r: AdminReportDTO; onChanged: () => void }) {
  const toast = useToast()
  const [status, setStatus] = useState<ReportStatus>(r.status)
  const [note, setNote] = useState(r.adminNote ?? '')
  const [busy, setBusy] = useState(false)
  const dirty = status !== r.status || note !== (r.adminNote ?? '')
  const save = async () => {
    setBusy(true)
    try {
      await api.patch(`/admin/reports/${r.id}`, { status, adminNote: note })
      toast('Laporan diperbarui')
      onChanged()
    } catch (e) {
      toast((e as ApiError).message, 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="rounded-2xl border border-slate-200 p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={STATUS_TONE[r.status]}>{REPORT_STATUS_LABEL[r.status]}</Badge>
        <span className="text-xs font-semibold text-slate-700">{reportCategoryLabel(r.category)}</span>
        <span className="ml-auto text-xs text-slate-400">{fmtDate(r.createdAt, true)}</span>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {r.userName} · {r.userEmail}
      </p>
      {r.message && <p className="mt-2 text-slate-800">{r.message}</p>}
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <select className="input h-9 py-0 text-xs sm:w-40" value={status} onChange={(e) => setStatus(e.target.value as ReportStatus)}>
          {(Object.keys(REPORT_STATUS_LABEL) as ReportStatus[]).map((s) => (
            <option key={s} value={s}>
              {REPORT_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <input className="input h-9 text-xs" placeholder="Catatan untuk peserta (wajib saat diperbaiki/ditolak)" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="btn-navy h-9 px-3 text-xs" disabled={!dirty || busy} onClick={save}>
          Simpan
        </button>
      </div>
      {r.handledBy && <p className="mt-1 text-[11px] text-slate-400">Ditangani {r.handledBy}{r.closedAt && ` · ditutup ${fmtDate(r.closedAt, true)}`}</p>}
    </div>
  )
}
