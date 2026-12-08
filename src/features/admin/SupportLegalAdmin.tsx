import { useEffect, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import type { FaqDTO, FunnelDTO, LegalDocDTO, LegalType } from '../../contracts/types'
import { FAQ_CATEGORIES } from '../../contracts/types'
import { ApiError, api } from '../../shared/api/client'
import { useApi } from '../../shared/api/hooks'
import { Badge, ErrorBox, Markdown, Modal, PageHeader, PageLoader, Spinner, useConfirm, useToast } from '../../shared/ui'
import { cn, fmtDate } from '../../shared/lib/utils'

// ───────── F4 · Bantuan ─────────

export function SupportAdmin() {
  const settings = useApi<{ whatsapp: string; hours: string }>('/admin/settings/support')
  const faqs = useApi<FaqDTO[]>('/admin/faqs')
  const toast = useToast()
  const ask = useConfirm()
  const [wa, setWa] = useState('')
  const [hours, setHours] = useState('')
  const [edit, setEdit] = useState<FaqDTO | null>(null)
  useEffect(() => {
    if (settings.data) {
      setWa(settings.data.whatsapp)
      setHours(settings.data.hours)
    }
  }, [settings.data])

  const saveSettings = async () => {
    try {
      await api.put('/admin/settings/support', { whatsapp: wa, hours })
      localStorage.removeItem('ggg-support-info')
      toast('Pengaturan bantuan disimpan')
      settings.reload(true)
    } catch (e) {
      toast((e as ApiError).message, 'error')
    }
  }

  return (
    <>
      <PageHeader title="Bantuan" subtitle="Nomor WhatsApp, jam layanan, dan FAQ yang tampil di halaman Bantuan peserta." />
      <div className="card mb-5 grid gap-3 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div>
          <label className="label">Nomor WhatsApp (format internasional)</label>
          <input className="input font-mono" value={wa} onChange={(e) => setWa(e.target.value)} placeholder="6281288312512" />
        </div>
        <div>
          <label className="label">Jam layanan</label>
          <input className="input" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="Setiap hari 08.00–21.00 WIB" />
        </div>
        <button className="btn-navy" onClick={saveSettings} disabled={settings.loading}>
          Simpan
        </button>
      </div>

      <div className="mb-3 flex items-center justify-between">
        <p className="font-bold text-navy-900">FAQ</p>
        <button className="btn-primary" onClick={() => setEdit({ id: '', category: 'Akun', question: '', answer: '', sortOrder: (faqs.data?.length ?? 0) + 1, active: true })}>
          <Plus className="h-4 w-4" /> FAQ baru
        </button>
      </div>
      {faqs.loading ? (
        <PageLoader />
      ) : faqs.error ? (
        <ErrorBox message={faqs.error.message} onRetry={faqs.reload} />
      ) : (
        <div className="card divide-y divide-slate-100">
          {faqs.data?.map((f) => (
            <div key={f.id} className={cn('flex items-start gap-3 px-4 py-3', !f.active && 'opacity-50')}>
              <span className="w-6 pt-0.5 text-xs text-slate-400">{f.sortOrder}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-800">{f.question}</p>
                <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{f.answer}</p>
              </div>
              <Badge>{f.category}</Badge>
              <button className="btn-ghost h-8 px-2" onClick={() => setEdit({ ...f })} aria-label="Edit FAQ">
                <Pencil className="h-4 w-4" />
              </button>
              <button
                className="btn-ghost h-8 px-2 text-rose-600"
                aria-label="Hapus FAQ"
                onClick={async () => {
                  if (!(await ask({ title: 'Hapus FAQ ini?', danger: true, confirmLabel: 'Hapus' }))) return
                  await api.del(`/admin/faqs/${f.id}`)
                  faqs.reload(true)
                }}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
      {edit && <FaqEditor value={edit} onClose={() => setEdit(null)} onSaved={() => (setEdit(null), faqs.reload(true), localStorage.removeItem('ggg-support-info'))} />}
    </>
  )
}

function FaqEditor({ value, onClose, onSaved }: { value: FaqDTO; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState(value)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (p: Partial<FaqDTO>) => (setErr(''), setF((x) => ({ ...x, ...p })))
  const save = async () => {
    setBusy(true)
    try {
      if (f.id) await api.put(`/admin/faqs/${f.id}`, f)
      else await api.post('/admin/faqs', f)
      onSaved()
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
      size="lg"
      title={f.id ? 'Edit FAQ' : 'FAQ baru'}
      footer={
        <>
          {err && <span className="mr-auto self-center text-sm text-rose-600">{err}</span>}
          <button className="btn-outline" onClick={onClose}>
            Batal
          </button>
          <button className="btn-navy" onClick={save} disabled={busy}>
            {busy ? <Spinner className="h-4 w-4 text-white" /> : 'Simpan'}
          </button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_100px]">
        <div>
          <label className="label">Kategori</label>
          <select className="input" value={f.category} onChange={(e) => set({ category: e.target.value as FaqDTO['category'] })}>
            {FAQ_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Urutan</label>
          <input className="input" type="number" value={f.sortOrder} onChange={(e) => set({ sortOrder: +e.target.value })} />
        </div>
      </div>
      <label className="label mt-3">Pertanyaan</label>
      <input className="input" value={f.question} onChange={(e) => set({ question: e.target.value })} />
      <label className="label mt-3">Jawaban (markdown: **tebal**, - daftar)</label>
      <textarea className="input min-h-32" value={f.answer} onChange={(e) => set({ answer: e.target.value })} />
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input type="checkbox" className="h-4 w-4 accent-navy-800" checked={f.active} onChange={(e) => set({ active: e.target.checked })} /> Aktif
      </label>
    </Modal>
  )
}

// ───────── F5 · Dokumen legal ─────────

export function LegalAdmin() {
  const [type, setType] = useState<LegalType>('privacy')
  const { data, loading, error, reload } = useApi<LegalDocDTO[]>(`/admin/legal/${type}`)
  const toast = useToast()
  const [content, setContent] = useState('')
  const [summary, setSummary] = useState('')
  const [newVersion, setNewVersion] = useState(false)
  const [tab, setTab] = useState<'edit' | 'preview'>('edit')
  const [busy, setBusy] = useState(false)
  const cur = data?.[0]
  useEffect(() => {
    setContent(cur?.content ?? '')
    setSummary('')
    setNewVersion(false)
  }, [cur])

  const save = async () => {
    setBusy(true)
    try {
      await api.put(`/admin/legal/${type}`, { content, changeSummary: summary, newVersion })
      toast(newVersion ? 'Versi baru terbit. Peserta akan diminta menyetujui ulang.' : 'Dokumen diperbarui')
      reload(true)
    } catch (e) {
      toast((e as ApiError).message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader title="Dokumen legal" subtitle="Kebijakan Privasi & Syarat Ketentuan. Naikkan versi untuk perubahan berarti: peserta wajib menyetujui ulang." />
      <div className="mb-4 flex gap-2">
        {(['privacy', 'terms'] as const).map((t) => (
          <button key={t} onClick={() => setType(t)} className={cn('rounded-full px-4 py-1.5 text-sm font-semibold', type === t ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200')}>
            {t === 'privacy' ? 'Kebijakan Privasi' : 'Syarat & Ketentuan'}
          </button>
        ))}
      </div>
      {loading ? (
        <PageLoader />
      ) : error ? (
        <ErrorBox message={error.message} onRetry={reload} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
          <div className="card p-4">
            <div className="mb-3 flex gap-1 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
              {(['edit', 'preview'] as const).map((t) => (
                <button key={t} onClick={() => setTab(t)} className={cn('flex-1 rounded-lg py-1.5', tab === t ? 'bg-white shadow-sm' : 'text-slate-500')}>
                  {t === 'edit' ? 'Editor (markdown)' : 'Pratinjau'}
                </button>
              ))}
            </div>
            {tab === 'edit' ? <textarea className="input min-h-[420px] font-mono text-xs" value={content} onChange={(e) => setContent(e.target.value)} /> : <Markdown source={content} />}
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-navy-800" checked={newVersion} onChange={(e) => setNewVersion(e.target.checked)} />
              Terbitkan sebagai versi baru (v{(cur?.version ?? 0) + 1}) — peserta diminta menyetujui ulang
            </label>
            {newVersion && <textarea className="input mt-2 min-h-20 text-sm" placeholder="Ringkasan perubahan untuk modal persetujuan (wajib)" value={summary} onChange={(e) => setSummary(e.target.value)} />}
            <button className="btn-navy mt-3" disabled={busy || !content.trim() || (newVersion && !summary.trim())} onClick={save}>
              {busy ? <Spinner className="h-4 w-4 text-white" /> : newVersion ? 'Terbitkan versi baru' : 'Simpan koreksi'}
            </button>
          </div>
          <div className="card p-4 text-sm">
            <p className="font-bold text-navy-900">Riwayat versi</p>
            <ul className="mt-2 space-y-2">
              {data?.map((d) => (
                <li key={d.version} className="rounded-xl bg-slate-50 p-2.5">
                  <p className="font-semibold">
                    v{d.version} · {fmtDate(d.effectiveAt)}
                  </p>
                  <p className="text-xs text-slate-500">{d.changeSummary}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate-400">Isi akhir sebaiknya ditinjau orang yang paham hukum (UU PDP No. 27/2022) sebelum rilis.</p>
          </div>
        </div>
      )}
    </>
  )
}

// ───────── F6 · Funnel & Web Vitals ─────────

export function FunnelPanel() {
  const [days, setDays] = useState<7 | 30>(7)
  const { data, loading } = useApi<FunnelDTO>(`/admin/analytics?days=${days}`)
  const max = Math.max(1, ...(data?.steps.map((s) => s.count) ?? [1]))
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <p className="font-bold text-navy-900">Funnel {days} hari</p>
        <div className="flex gap-1 rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
          {([7, 30] as const).map((d) => (
            <button key={d} onClick={() => setDays(d)} className={cn('rounded-md px-2.5 py-1', days === d ? 'bg-white shadow-sm' : 'text-slate-500')}>
              {d} hari
            </button>
          ))}
        </div>
      </div>
      {loading || !data ? (
        <Spinner className="mt-4" />
      ) : (
        <>
          <div className="mt-4 space-y-2">
            {data.steps.map((s) => (
              <div key={s.key} className="flex items-center gap-3 text-sm">
                <span className="w-32 shrink-0 text-slate-600">{s.label}</span>
                <div className="h-6 flex-1 rounded-md bg-slate-100">
                  <div className="flex h-6 items-center rounded-md bg-navy-700 px-2 text-xs font-bold text-white" style={{ width: `${Math.max(6, (s.count / max) * 100)}%` }}>
                    {s.count}
                  </div>
                </div>
                <span className="w-12 text-right text-xs text-slate-500">{s.pctOfPrev != null ? `${s.pctOfPrev}%` : ''}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-400">Persentase = konversi dari tahap sebelumnya. Landing & paywall dihitung per pengunjung unik.</p>
          {data.vitals.length > 0 && (
            <div className="mt-4">
              <p className="text-sm font-semibold text-slate-700">Web Vitals (p75)</p>
              <table className="mt-2 w-full text-xs">
                <tbody className="divide-y divide-slate-100">
                  {data.vitals.map((v) => (
                    <tr key={v.page + v.metric}>
                      <td className="py-1.5 font-mono text-slate-600">{v.page}</td>
                      <td className="py-1.5 font-semibold">{v.metric}</td>
                      <td className={cn('py-1.5 text-right font-bold', v.good ? 'text-emerald-600' : 'text-rose-600')}>{v.metric === 'CLS' ? v.p75 : `${v.p75} ms`}</td>
                      <td className="py-1.5 text-right text-slate-400">{v.samples} sampel</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  )
}
