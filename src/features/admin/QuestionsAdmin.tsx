import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCheck, Eye, Flag, Image, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react'
import type { AdminQuestionDTO, Category, ImportBatchDTO, Level, Question, QuestionSubcategory, QuestionType } from '../../contracts/types'
import { CATEGORIES, LEVELS, QUESTION_TYPES } from '../../contracts/types'
import { ApiError, api } from '../../shared/api/client'
import { useApi } from '../../shared/api/hooks'
import { AccessBadge, Badge, catTone, ErrorBox, Modal, PageHeader, PageLoader, Spinner, useToast, useConfirm } from '../../shared/ui'
import { cn } from '../../shared/lib/utils'

const KEYS = ['A', 'B', 'C', 'D', 'E']

const blank = (category: Category = 'TWK'): Question => ({
  id: '',
  category,
  subcategoryId: '',
  subcategory: '',
  type: 'latihan',
  level: 'Sedang',
  text: '',
  options: KEYS.map((k, i) => ({ key: k, text: '', score: category === 'TKP' ? i + 1 : undefined })),
  answer: category === 'TKP' ? undefined : 'A',
  explanation: '',
  reference: '',
  premium: false,
  active: true,
  reviewed: false,
})

export function QuestionsAdmin() {
  const ask = useConfirm()
  const { data, loading, error, reload } = useApi<AdminQuestionDTO[]>('/admin/questions')
  const batches = useApi<ImportBatchDTO[]>('/admin/questions/imports')
  const toast = useToast()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<Category | 'Semua'>('Semua')
  const [st, setSt] = useState<'semua' | 'tayang' | 'review' | 'nonaktif' | 'segera'>('semua')
  const [batch, setBatch] = useState('')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [jenis, setJenis] = useState<QuestionType | 'semua'>('semua')
  const [edit, setEdit] = useState<Question | null>(null)
  const [preview, setPreview] = useState<Question | null>(null)

  const list = useMemo(
    () =>
      (data ?? []).filter(
        (x) =>
          (cat === 'Semua' || x.category === cat) &&
          (jenis === 'semua' || x.type === jenis) &&
          (st === 'semua' || (st === 'tayang' ? x.active && x.reviewed : st === 'review' ? !x.reviewed : st === 'segera' ? !!x.urgent : !x.active)) &&
          (!batch || x.importBatchId === batch) &&
          (x.text + x.subcategory + x.id + (x.externalCode ?? '') + (x.tags ?? []).join(' ')).toLowerCase().includes(q.toLowerCase()),
      ),
    [data, q, cat, st, jenis, batch],
  )
  const togglePick = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const bulkReview = async () => {
    try {
      const r = await api.post<{ updated: number }>('/admin/questions/bulk-review', { ids: [...picked] })
      toast(`${r.updated} soal ditandai direview`)
      setPicked(new Set())
      reload(true)
    } catch (e) {
      toast((e as ApiError).message, 'error')
    }
  }

  const quickToggle = async (x: Question, patch: Partial<Question>) => {
    try {
      await api.put(`/admin/questions/${x.id}`, { ...x, ...patch })
      reload(true)
    } catch (e) {
      toast((e as ApiError).message, 'error')
    }
  }

  return (
    <>
      <PageHeader
        title="Bank soal"
        subtitle="Soal tayang ke peserta hanya bila aktif DAN sudah direview."
        actions={
          <>
            <Link to="/admin/media" className="btn-outline">
              <Image className="h-4 w-4" /> Media
            </Link>
            <Link to="/admin/soal/impor" className="btn-outline">
              <Upload className="h-4 w-4" /> Impor CSV
            </Link>
            <button className="btn-primary" onClick={() => setEdit(blank())}>
              <Plus className="h-4 w-4" /> Soal baru
            </button>
          </>
        }
      />
      <div className="card mb-4 flex flex-col gap-3 p-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Cari teks, subkategori, atau ID…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input lg:w-36" value={cat} onChange={(e) => setCat(e.target.value as Category)}>
          {['Semua', ...CATEGORIES].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select className="input lg:w-36" value={jenis} onChange={(e) => setJenis(e.target.value as typeof jenis)}>
          <option value="semua">Semua jenis</option>
          {QUESTION_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
        <select className="input lg:w-44" value={st} onChange={(e) => setSt(e.target.value as typeof st)}>
          <option value="semua">Semua status</option>
          <option value="tayang">Tayang</option>
          <option value="review">Perlu review</option>
          <option value="nonaktif">Nonaktif</option>
          <option value="segera">Perlu cek segera (laporan)</option>
        </select>
        <select className="input lg:w-48" value={batch} onChange={(e) => setBatch(e.target.value)} aria-label="Batch impor">
          <option value="">Semua batch impor</option>
          {(batches.data ?? []).map((b) => (
            <option key={b.id} value={b.id}>
              {b.fileName} · {new Date(b.createdAt).toLocaleDateString('id-ID')}
            </option>
          ))}
        </select>
      </div>
      {picked.size > 0 && (
        <div className="card mb-3 flex items-center gap-3 border-navy-200 bg-navy-50 p-3 text-sm">
          <span className="font-semibold text-navy-900">{picked.size} soal dipilih</span>
          <button className="btn-navy h-9 px-3 text-xs" onClick={bulkReview}>
            <CheckCheck className="h-4 w-4" /> Tandai direview
          </button>
          <button className="btn-ghost h-9 px-3 text-xs" onClick={() => setPicked(new Set())}>
            Batal pilih
          </button>
        </div>
      )}
      {loading ? (
        <PageLoader />
      ) : error ? (
        <ErrorBox message={error.message} onRetry={reload} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="w-10 px-3 py-3">
                  <input type="checkbox" className="h-4 w-4 accent-navy-800" aria-label="Pilih semua" checked={list.length > 0 && list.every((x) => picked.has(x.id))} onChange={(e) => setPicked(e.target.checked ? new Set(list.map((x) => x.id)) : new Set())} />
                </th>
                <th className="px-4 py-3">Soal</th>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3">Level</th>
                <th className="px-4 py-3">Akses</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((x) => (
                <tr key={x.id} className={cn(!x.active && 'opacity-50')}>
                  <td className="px-3 py-3">
                    <input type="checkbox" className="h-4 w-4 accent-navy-800" aria-label={`Pilih soal ${x.id}`} checked={picked.has(x.id)} onChange={() => togglePick(x.id)} />
                  </td>
                  <td className="max-w-md px-4 py-3">
                    <p className="line-clamp-2 text-slate-800">{x.text}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                      {x.id}
                      {x.externalCode && ` · ${x.externalCode}`}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {x.urgent && (
                        <Link to="/admin/laporan" className="chip bg-rose-100 text-rose-700">
                          <AlertTriangle className="h-3 w-3" /> Perlu cek segera
                        </Link>
                      )}
                      {!x.urgent && !!x.openReports && (
                        <Link to="/admin/laporan" className="chip bg-amber-50 text-amber-800">
                          <Flag className="h-3 w-3" /> {x.openReports} laporan
                        </Link>
                      )}
                      {x.stats && x.stats.answered >= 30 && (
                        <span className="chip bg-slate-100 text-slate-600" title="Statistik jawaban peserta">
                          {x.stats.pctCorrect}% benar{x.stats.medianSec != null && ` · median ${x.stats.medianSec} dtk`}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={catTone[x.category]}>{x.category}</Badge>
                    <p className="mt-1 text-xs text-slate-500">{x.subcategory}</p>
                    <span className={cn('chip mt-1', x.type === 'tryout' ? 'bg-violet-100 text-violet-700' : 'bg-sky-100 text-sky-700')}>{x.type === 'tryout' ? 'Tryout' : 'Latihan'}</span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{x.level}</td>
                  <td className="px-4 py-3">
                    <AccessBadge premium={x.premium} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-start gap-1">
                      <button onClick={() => quickToggle(x, { reviewed: !x.reviewed })} className={cn('chip', x.reviewed ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-100 text-amber-800')}>
                        {x.reviewed ? 'Direview' : 'Perlu review'}
                      </button>
                      <button onClick={() => quickToggle(x, { active: !x.active })} className={cn('chip', x.active ? 'bg-navy-50 text-navy-700' : 'bg-slate-200 text-slate-600')}>
                        {x.active ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button className="btn-ghost h-9 px-2" onClick={() => setPreview(x)} title="Pratinjau">
                        <Eye className="h-4 w-4" />
                      </button>
                      <button className="btn-ghost h-9 px-2" onClick={() => setEdit(structuredClone(x))} title="Edit">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        className="btn-ghost h-9 px-2 text-rose-600"
                        title="Hapus"
                        onClick={async () => {
                          if (!(await ask({ title: 'Hapus soal ini?', body: 'Soal yang sudah dipakai peserta tidak bisa dihapus; nonaktifkan saja.', confirmLabel: 'Hapus', danger: true }))) return
                          try {
                            await api.del(`/admin/questions/${x.id}`)
                            toast('Soal dihapus')
                            reload(true)
                          } catch (e) {
                            toast((e as ApiError).message, 'error')
                          }
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.length && <p className="py-10 text-center text-sm text-slate-500">Tidak ada soal.</p>}
        </div>
      )}
      {edit && <QuestionEditor value={edit} onClose={() => setEdit(null)} onSaved={() => (setEdit(null), reload(true))} />}
      <Modal open={!!preview} onClose={() => setPreview(null)} title="Pratinjau tampilan peserta" size="lg">
        {preview && <QuestionPreview q={preview} />}
      </Modal>
    </>
  )
}

/** Editor soal untuk halaman lain (mis. panel laporan). */
export const QuestionEditorModal = (p: { value: Question; onClose: () => void; onSaved: () => void }) => <QuestionEditor {...p} />

function QuestionPreview({ q }: { q: Question }) {
  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <span className="rounded-lg bg-navy-900 px-2.5 py-1 text-sm font-bold text-white">No. 1</span>
        <Badge tone={catTone[q.category]}>{q.category}</Badge>
        <span className="text-xs text-slate-500">{q.subcategory}</span>
      </div>
      {q.imageUrl && <img src={q.imageUrl} alt="Gambar soal" className="mb-3 max-h-72 rounded-xl border border-slate-200" />}
      <p className="whitespace-pre-line text-base text-slate-900">{q.text || <i className="text-slate-400">(teks soal kosong)</i>}</p>
      <div className="mt-4 space-y-2">
        {q.options.map((o) => {
          const best = q.category === 'TKP' ? o.score === 5 : o.key === q.answer
          return (
            <div key={o.key} className={cn('flex items-start gap-3 rounded-xl border-2 px-3 py-2.5 text-sm', best ? 'border-emerald-400 bg-emerald-50' : 'border-slate-200')}>
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-bold">{o.key}</span>
              <span className="flex-1">{o.text}</span>
              {q.category === 'TKP' && <span className="chip bg-slate-100">{o.score}</span>}
            </div>
          )
        })}
      </div>
      <div className="mt-4 rounded-xl bg-navy-50 p-3 text-sm text-slate-700">
        <b>Pembahasan:</b> {q.explanation}
        <p className="mt-1 text-xs text-slate-500">Referensi: {q.reference}</p>
      </div>
    </div>
  )
}

function QuestionEditor({ value, onClose, onSaved }: { value: Question; onClose: () => void; onSaved: () => void }) {
  const [q, setQ] = useState<Question>(value)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [tab, setTab] = useState<'edit' | 'preview'>('edit')
  const toast = useToast()
  const isTkp = q.category === 'TKP'
  const set = (p: Partial<Question>) => {
    setErr('')
    setQ((x) => ({ ...x, ...p }))
  }

  const subs = useApi<QuestionSubcategory[]>('/admin/question-subcategories')
  const [addSubOpen, setAddSubOpen] = useState(false)
  const subOptions = (subs.data ?? []).filter((s) => s.category === q.category)
  const pickSub = (s?: QuestionSubcategory) => set({ subcategoryId: s?.id ?? '', subcategory: s?.name ?? '' })

  const changeCategory = (c: Category) => {
    // Subkategori milik kategori lama tidak berlaku lagi.
    const reset = { subcategoryId: '', subcategory: '' }
    if (c === 'TKP') set({ ...reset, category: c, answer: undefined, options: q.options.map((o, i) => ({ ...o, score: o.score ?? i + 1 })) })
    else set({ ...reset, category: c, answer: q.answer ?? 'A', options: q.options.map((o) => ({ key: o.key, text: o.text })) })
  }

  const save = async () => {
    setBusy(true)
    setErr('')
    try {
      if (q.id) await api.put(`/admin/questions/${q.id}`, q)
      else await api.post('/admin/questions', q)
      toast('Soal disimpan')
      onSaved()
    } catch (e) {
      setErr((e as ApiError).message)
    } finally {
      setBusy(false)
    }
  }

  const tkpScores = isTkp ? q.options.map((o) => o.score) : []
  const dupScores = isTkp && new Set(tkpScores).size !== tkpScores.length

  return (
    <>
    <Modal
      open
      onClose={addSubOpen ? () => {} : onClose}
      size="xl"
      title={q.id ? `Edit soal ${q.id}` : 'Soal baru'}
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
      <div className="mb-4 flex gap-1 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
        {(['edit', 'preview'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={cn('flex-1 rounded-lg py-1.5', tab === t ? 'bg-white shadow-sm' : 'text-slate-500')}>
            {t === 'edit' ? 'Editor' : 'Pratinjau'}
          </button>
        ))}
      </div>
      {tab === 'preview' ? (
        <QuestionPreview q={q} />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="label">Kategori</label>
              <select className="input" value={q.category} onChange={(e) => changeCategory(e.target.value as Category)}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Subkategori</label>
              <select
                className="input"
                value={q.subcategoryId}
                disabled={subs.loading}
                onChange={(e) => {
                  if (e.target.value === NEW_SUB) setAddSubOpen(true)
                  else pickSub(subOptions.find((s) => s.id === e.target.value))
                }}
              >
                <option value="" disabled>
                  {subs.loading ? 'Memuat…' : 'Pilih subkategori'}
                </option>
                {subOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
                <option value={NEW_SUB}>+ Tambah subkategori</option>
              </select>
            </div>
            <div>
              <label className="label">Jenis</label>
              <select className="input" value={q.type} onChange={(e) => set({ type: e.target.value as QuestionType })}>
                {QUESTION_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Level</label>
              <select className="input" value={q.level} onChange={(e) => set({ level: e.target.value as Level })}>
                {LEVELS.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Akses</label>
              <select className="input" value={q.premium ? 'premium' : 'free'} onChange={(e) => set({ premium: e.target.value === 'premium' })}>
                <option value="free">Free</option>
                <option value="premium">Premium</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label">Teks soal</label>
            <textarea className="input min-h-28" value={q.text} onChange={(e) => set({ text: e.target.value })} />
            <p className="mt-1 text-xs text-slate-400">Teks polos. Gambar: isi URL gambar di bawah (menu Media). Rumus KaTeX belum didukung.</p>
          </div>
          <div>
            <label className="label">{isTkp ? 'Opsi & bobot (1–5)' : 'Opsi & kunci jawaban'}</label>
            <div className="space-y-2">
              {q.options.map((o, i) => (
                <div key={o.key} className="flex items-center gap-2">
                  {isTkp ? (
                    <select
                      className={cn('input w-20', dupScores && 'border-amber-400')}
                      value={o.score}
                      onChange={(e) => set({ options: q.options.map((x, j) => (j === i ? { ...x, score: +e.target.value } : x)) })}
                    >
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  ) : (
                    <button
                      type="button"
                      onClick={() => set({ answer: o.key })}
                      className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold', q.answer === o.key ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}
                      title="Jadikan kunci"
                    >
                      {o.key}
                    </button>
                  )}
                  <input className="input" value={o.text} onChange={(e) => set({ options: q.options.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} placeholder={`Opsi ${o.key}`} />
                </div>
              ))}
            </div>
            {dupScores && <p className="mt-1 text-xs text-amber-700">Peringatan: ada bobot TKP yang sama. Umumnya setiap opsi memiliki bobot berbeda (1–5).</p>}
            {!isTkp && <p className="mt-1 text-xs text-slate-400">Klik huruf untuk menandai kunci jawaban.</p>}
          </div>
          <div>
            <label className="label">Pembahasan</label>
            <textarea className="input min-h-24" value={q.explanation} onChange={(e) => set({ explanation: e.target.value })} />
          </div>
          <details className="rounded-xl border border-slate-200 p-3" open={!!q.optionExplanations}>
            <summary className="cursor-pointer text-sm font-semibold text-slate-700">Pembahasan per opsi (opsional, disarankan untuk TKP)</summary>
            <div className="mt-3 space-y-2">
              {q.options.map((o) => (
                <div key={o.key} className="flex items-center gap-2">
                  <span className="w-6 text-sm font-bold text-slate-500">{o.key}</span>
                  <input className="input" value={q.optionExplanations?.[o.key] ?? ''} onChange={(e) => set({ optionExplanations: { ...(q.optionExplanations ?? {}), [o.key]: e.target.value } })} placeholder={`Alasan opsi ${o.key}`} />
                </div>
              ))}
            </div>
          </details>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="label">Kode soal (opsional)</label>
              <input className="input font-mono" value={q.externalCode ?? ''} onChange={(e) => set({ externalCode: e.target.value })} placeholder="TWK-PANC-001" />
            </div>
            <div className="sm:col-span-2">
              <label className="label">URL gambar soal (opsional)</label>
              <input className="input" value={q.imageUrl ?? ''} onChange={(e) => set({ imageUrl: e.target.value })} placeholder="https://… (unggah di menu Media lalu salin URL)" />
            </div>
          </div>
          <div>
            <label className="label">Tag (pisahkan dengan koma)</label>
            <input className="input" value={(q.tags ?? []).join(', ')} onChange={(e) => set({ tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })} placeholder="sila-4, musyawarah" />
          </div>
          <div>
            <label className="label">Referensi</label>
            <input className="input" value={q.reference} onChange={(e) => set({ reference: e.target.value })} placeholder="mis. UUD NRI 1945 Pasal 1" />
          </div>
          <div className="flex flex-wrap gap-5 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" className="h-4 w-4 accent-navy-800" checked={q.active} onChange={(e) => set({ active: e.target.checked })} /> Aktif
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" className="h-4 w-4 accent-navy-800" checked={q.reviewed} onChange={(e) => set({ reviewed: e.target.checked })} /> Sudah direview (siap tayang)
            </label>
          </div>
        </div>
      )}
    </Modal>
    {addSubOpen && (
      <AddSubcategoryDialog
        category={q.category}
        onClose={() => setAddSubOpen(false)}
        onCreated={(s) => {
          setAddSubOpen(false)
          pickSub(s)
          subs.reload(true)
        }}
      />
    )}
    </>
  )
}

const NEW_SUB = '__new__'

/** Modal kecil: tambah subkategori baru (server memberi id baru). */
function AddSubcategoryDialog({ category, onClose, onCreated }: { category: Category; onClose: () => void; onCreated: (s: QuestionSubcategory) => void }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const toast = useToast()

  const save = async () => {
    setBusy(true)
    setErr('')
    try {
      const s = await api.post<QuestionSubcategory>('/admin/question-subcategories', { category, name })
      toast(`Subkategori "${s.name}" ditambahkan`)
      onCreated(s)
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
      size="sm"
      title={`Tambah subkategori ${category}`}
      footer={
        <>
          <button className="btn-outline" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-navy" onClick={save} disabled={busy || !name.trim()}>
            {busy ? <Spinner className="h-4 w-4 text-white" /> : 'Simpan'}
          </button>
        </>
      }
    >
      <label className="label">Nama Subkategori</label>
      <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && name.trim() && save()} placeholder="mis. Silogisme" />
      {err && <p className="mt-2 text-sm text-rose-600">{err}</p>}
    </Modal>
  )
}
