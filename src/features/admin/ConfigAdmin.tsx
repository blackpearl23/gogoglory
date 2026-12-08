import { useState } from 'react'
import { CheckCircle2, Copy, Lock, Pencil, Plus, Trash2 } from 'lucide-react'
import type { Announcement, Category, ScoringConfig } from '../../contracts/types'
import { CATEGORIES } from '../../contracts/types'
import { ApiError, api } from '../../shared/api/client'
import { useApi } from '../../shared/api/hooks'
import { Badge, ErrorBox, Modal, PageHeader, PageLoader, Spinner, useToast, useConfirm } from '../../shared/ui'
import { cn, fmtDate } from '../../shared/lib/utils'
import { maxScore, scoringConfigErrors } from '../../shared/lib/scoringRules'

// ───────── Konfigurasi scoring ─────────
export function ConfigAdmin() {
  const { data, loading, error, reload } = useApi<{ configs: ScoringConfig[]; activeId: string }>('/admin/configs')
  const toast = useToast()
  const [edit, setEdit] = useState<ScoringConfig | null>(null)

  return (
    <>
      <PageHeader title="Konfigurasi skor & tes" subtitle="Rule engine: ubah parameter saat aturan seleksi resmi berubah, tanpa mengubah kode." />
      {loading ? (
        <PageLoader />
      ) : error || !data ? (
        <ErrorBox message={error?.message ?? ''} onRetry={reload} />
      ) : (
        <div className="space-y-4">
          {data.configs.map((c) => {
            const active = c.id === data.activeId
            const total = c.composition.TWK + c.composition.TIU + c.composition.TKP
            return (
              <div key={c.id} className={cn('card p-5', active && 'ring-2 ring-amber-400')}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="flex items-center gap-2 font-bold text-navy-900">
                      {c.label} {active && <Badge tone="amber">Aktif</Badge>}
                      {c.inUse && (
                        <span title="Sudah dipakai attempt peserta; tidak bisa diedit. Gunakan Duplikat.">
                          <Badge>
                            <Lock className="h-3 w-3" /> Terkunci
                          </Badge>
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500">
                      Tahun {c.year} · kelompok {c.group} · {total} soal · {c.durationMin} menit
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {!active && (
                      <button
                        className="btn-primary h-9 text-xs"
                        onClick={async () => {
                          await api.post(`/admin/configs/${c.id}/activate`)
                          toast('Konfigurasi diaktifkan untuk attempt baru')
                          reload(true)
                        }}
                      >
                        <CheckCircle2 className="h-4 w-4" /> Aktifkan
                      </button>
                    )}
                    <button className="btn-outline h-9 text-xs" onClick={() => setEdit({ ...c, id: '', inUse: false, label: c.label + ' (salinan)' })}>
                      <Copy className="h-4 w-4" /> Duplikat
                    </button>
                    {!c.inUse && (
                      <button className="btn-outline h-9 text-xs" onClick={() => setEdit(structuredClone(c))}>
                        <Pencil className="h-4 w-4" /> Edit
                      </button>
                    )}
                  </div>
                </div>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[480px] text-sm">
                    <thead className="text-left text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-2">Komponen</th>
                        <th>Jumlah soal</th>
                        <th>Nilai maks</th>
                        <th>Ambang batas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {CATEGORIES.map((k) => (
                        <tr key={k}>
                          <td className="py-2 font-semibold">{k}</td>
                          <td>{c.composition[k]}</td>
                          <td>{maxScore(c, k)}</td>
                          <td>{c.passing[k]}</td>
                        </tr>
                      ))}
                      <tr className="font-bold">
                        <td className="py-2">Total</td>
                        <td>{total}</td>
                        <td>{c.composition.TWK * c.correctPoint + c.composition.TIU * c.correctPoint + c.composition.TKP * c.tkpMax}</td>
                        <td>{c.passing.total}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  Bobot: benar {c.correctPoint}, salah {c.wrongPoint}, TKP {c.tkpMin}–{c.tkpMax}. {c.notes}
                </p>
              </div>
            )
          })}
        </div>
      )}
      {edit && <ConfigEditor value={edit} onClose={() => setEdit(null)} onSaved={() => (setEdit(null), reload(true))} />}
    </>
  )
}

function ConfigEditor({ value, onClose, onSaved }: { value: ScoringConfig; onClose: () => void; onSaved: () => void }) {
  const [c, setC] = useState(value)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const problems = scoringConfigErrors(c)
  const num = (v: string) => (v === '' ? 0 : +v)
  const setComp = (k: Category, v: number) => setC((x) => ({ ...x, composition: { ...x.composition, [k]: v } }))
  const setPass = (k: Category | 'total', v: number) => setC((x) => ({ ...x, passing: { ...x.passing, [k]: v } }))

  const save = async () => {
    setBusy(true)
    try {
      if (c.id) await api.put(`/admin/configs/${c.id}`, c)
      else await api.post('/admin/configs', c)
      toast('Konfigurasi disimpan')
      onSaved()
    } catch (e) {
      toast((e as ApiError).message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={c.id ? 'Edit konfigurasi' : 'Konfigurasi baru'}
      footer={
        <>
          <button className="btn-outline" onClick={onClose}>
            Batal
          </button>
          <button className="btn-navy" onClick={save} disabled={busy || problems.length > 0}>
            {busy ? <Spinner className="h-4 w-4 text-white" /> : 'Simpan'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="label">Label</label>
            <input className="input" value={c.label} onChange={(e) => setC({ ...c, label: e.target.value })} />
          </div>
          <div>
            <label className="label">Tahun seleksi</label>
            <input className="input" type="number" value={c.year} onChange={(e) => setC({ ...c, year: num(e.target.value) })} />
          </div>
          <div>
            <label className="label">Kelompok pelamar</label>
            <input className="input" value={c.group} onChange={(e) => setC({ ...c, group: e.target.value })} />
          </div>
          <div>
            <label className="label">Durasi (menit)</label>
            <input className="input" type="number" value={c.durationMin} onChange={(e) => setC({ ...c, durationMin: num(e.target.value) })} />
          </div>
        </div>
        <div className="grid grid-cols-4 gap-3">
          <span />
          {['Jumlah soal', 'Ambang batas', ''].map((h, i) => (
            <span key={i} className="label">
              {h}
            </span>
          ))}
          {CATEGORIES.map((k) => (
            <div key={k} className="contents">
              <span className="self-center font-semibold">{k}</span>
              <input className="input" type="number" value={c.composition[k]} onChange={(e) => setComp(k, num(e.target.value))} />
              <input className="input" type="number" value={c.passing[k]} onChange={(e) => setPass(k, num(e.target.value))} />
              <span />
            </div>
          ))}
          <span className="self-center font-semibold">Kumulatif</span>
          <span />
          <input className="input" type="number" value={c.passing.total} onChange={(e) => setPass('total', num(e.target.value))} />
          <span />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label className="label">Poin benar</label>
            <input className="input" type="number" value={c.correctPoint} onChange={(e) => setC({ ...c, correctPoint: num(e.target.value) })} />
          </div>
          <div>
            <label className="label">Poin salah</label>
            <input className="input" type="number" value={c.wrongPoint} onChange={(e) => setC({ ...c, wrongPoint: num(e.target.value) })} />
          </div>
          <div>
            <label className="label">TKP min</label>
            <input className="input" type="number" value={c.tkpMin} onChange={(e) => setC({ ...c, tkpMin: num(e.target.value) })} />
          </div>
          <div>
            <label className="label">TKP maks</label>
            <input className="input" type="number" value={c.tkpMax} onChange={(e) => setC({ ...c, tkpMax: num(e.target.value) })} />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="label">TKP masuk Bank Kesalahan bila bobot &lt;</label>
            <input className="input" type="number" value={c.tkpReviewThreshold ?? 4} onChange={(e) => setC({ ...c, tkpReviewThreshold: num(e.target.value) })} />
          </div>
          <div>
            <label className="label">Faktor "lambat" (× tempo ideal)</label>
            <input className="input" type="number" step="0.1" value={c.paceSlowFactor ?? 1.5} onChange={(e) => setC({ ...c, paceSlowFactor: parseFloat(e.target.value) })} />
          </div>
          <div>
            <label className="label">Faktor "cepat" (× tempo ideal)</label>
            <input className="input" type="number" step="0.1" value={c.paceFastFactor ?? 0.5} onChange={(e) => setC({ ...c, paceFastFactor: parseFloat(e.target.value) })} />
          </div>
        </div>
        <div>
          <label className="label">Catatan / aturan khusus</label>
          <textarea className="input" value={c.notes} onChange={(e) => setC({ ...c, notes: e.target.value })} />
        </div>
        {problems.length > 0 && (
          <ul className="space-y-1 rounded-2xl bg-rose-50 p-3 text-sm text-rose-700" role="alert">
            {problems.map((m) => (
              <li key={m}>• {m}</li>
            ))}
          </ul>
        )}
        <p className="text-xs text-slate-500">Konfigurasi yang sudah dipakai attempt peserta terkunci. Untuk aturan baru: duplikat, ubah salinannya, lalu aktifkan.</p>
      </div>
    </Modal>
  )
}

// ───────── Pengumuman ─────────
export function AnnouncementsAdmin() {
  const ask = useConfirm()
  const { data, loading, error, reload } = useApi<Announcement[]>('/admin/announcements')
  const toast = useToast()
  const [edit, setEdit] = useState<Partial<Announcement> | null>(null)

  const save = async () => {
    try {
      if (edit?.id) await api.put(`/admin/announcements/${edit.id}`, edit)
      else await api.post('/admin/announcements', edit)
      toast('Pengumuman disimpan')
      setEdit(null)
      reload(true)
    } catch (e) {
      toast((e as ApiError).message, 'error')
    }
  }

  return (
    <>
      <PageHeader
        title="Pengumuman & iklan internal"
        subtitle="Tampil sebagai banner di dashboard peserta. Jenis promo tidak tampil ke akun premium."
        actions={
          <button className="btn-primary" onClick={() => setEdit({ kind: 'info', active: true, title: '', body: '' })}>
            <Plus className="h-4 w-4" /> Baru
          </button>
        }
      />
      {loading ? (
        <PageLoader />
      ) : error ? (
        <ErrorBox message={error.message} onRetry={reload} />
      ) : (
        <div className="space-y-3">
          {data?.map((a) => (
            <div key={a.id} className={cn('card flex items-start gap-4 p-4', !a.active && 'opacity-50')}>
              <div className="flex-1">
                <p className="flex items-center gap-2 font-bold text-navy-900">
                  {a.title} <Badge tone={a.kind === 'promo' ? 'amber' : 'blue'}>{a.kind}</Badge>
                  {!a.active && <Badge>nonaktif</Badge>}
                </p>
                <p className="mt-1 text-sm text-slate-600">{a.body}</p>
                <p className="mt-1 text-xs text-slate-400">{fmtDate(a.createdAt, true)}</p>
              </div>
              <button className="btn-ghost h-9 px-2" onClick={() => setEdit({ ...a })}>
                <Pencil className="h-4 w-4" />
              </button>
              <button
                className="btn-ghost h-9 px-2 text-rose-600"
                onClick={async () => {
                  if (!(await ask({ title: 'Hapus pengumuman?', confirmLabel: 'Hapus', danger: true }))) return
                  await api.del(`/admin/announcements/${a.id}`)
                  reload(true)
                }}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.id ? 'Edit pengumuman' : 'Pengumuman baru'}
        footer={
          <>
            <button className="btn-outline" onClick={() => setEdit(null)}>
              Batal
            </button>
            <button className="btn-navy" onClick={save}>
              Simpan
            </button>
          </>
        }
      >
        {edit && (
          <div className="space-y-3">
            <div>
              <label className="label">Judul</label>
              <input className="input" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
            </div>
            <div>
              <label className="label">Isi</label>
              <textarea className="input" value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />
            </div>
            <div className="flex gap-4 text-sm">
              <select className="input w-40" value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value as Announcement['kind'] })}>
                <option value="info">Info</option>
                <option value="promo">Promo / iklan</option>
              </select>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="h-4 w-4 accent-navy-800" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Tampilkan
              </label>
            </div>
          </div>
        )}
      </Modal>
    </>
  )
}
