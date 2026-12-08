import { useMemo, useState } from 'react'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import type { Category, Level, Material, MaterialCategory, Package, Question } from '../../contracts/types'
import { CATEGORIES, LEVELS, MATERIAL_CATEGORIES, MATERIAL_TRACKS, isStructuredCategory, subcategoryLabel } from '../../contracts/types'
import { ApiError, api } from '../../shared/api/client'
import { useApi } from '../../shared/api/hooks'
import { AccessBadge, Badge, catTone, ErrorBox, Markdown, Modal, PageHeader, PageLoader, Spinner, useToast, useConfirm } from '../../shared/ui'
import { cn } from '../../shared/lib/utils'

function useSaver(onDone: () => void) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true)
    setErr('')
    try {
      await fn()
      toast(msg)
      onDone()
    } catch (e) {
      setErr((e as ApiError).message)
    } finally {
      setBusy(false)
    }
  }
  // Error lama dihapus begitu admin mengubah isian (B-11).
  return { busy, err, run, clear: () => setErr('') }
}

// ───────── Materi ─────────
const blankMaterial = (): Material => ({ id: '', slug: '', title: '', category: 'TWK', subcategory: 'materi', theme: '', level: 'Mudah', premium: false, source: '', readMinutes: 5, content: '' })

export function MaterialsAdmin() {
  const ask = useConfirm()
  const { data, loading, error, reload } = useApi<Material[]>('/admin/materials')
  const toast = useToast()
  const [edit, setEdit] = useState<Material | null>(null)
  return (
    <>
      <PageHeader
        title="Materi"
        actions={
          <button className="btn-primary" onClick={() => setEdit(blankMaterial())}>
            <Plus className="h-4 w-4" /> Materi baru
          </button>
        }
      />
      {loading ? (
        <PageLoader />
      ) : error ? (
        <ErrorBox message={error.message} onRetry={reload} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Judul</th>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3">Akses</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data?.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-800">{m.title}</p>
                    <p className="text-xs text-slate-400">/{m.slug}</p>
                  </td>
                  <td className="px-4 py-3">
                    <Badge>{m.category}</Badge> <span className="text-xs text-slate-500">{[subcategoryLabel(m.category, m.subcategory), m.theme].filter(Boolean).join(' · ')}</span>
                  </td>
                  <td className="px-4 py-3">
                    <AccessBadge premium={m.premium} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button className="btn-ghost h-9 px-2" onClick={() => setEdit({ ...m })}>
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      className="btn-ghost h-9 px-2 text-rose-600"
                      onClick={async () => {
                        if (!(await ask({ title: 'Hapus materi ini?', confirmLabel: 'Hapus', danger: true }))) return
                        await api.del(`/admin/materials/${m.id}`)
                        toast('Materi dihapus')
                        reload(true)
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && <MaterialEditor value={edit} onClose={() => setEdit(null)} onSaved={() => (setEdit(null), reload(true))} />}
    </>
  )
}

function MaterialEditor({ value, onClose, onSaved }: { value: Material; onClose: () => void; onSaved: () => void }) {
  const [m, setM] = useState(value)
  const set = (p: Partial<Material>) => {
    s.clear()
    setM((x) => ({ ...x, ...p }))
  }
  // Pindah antara kategori berdaftar-tetap dan teks bebas: subkategori lama tidak lagi berlaku.
  const changeCategory = (category: MaterialCategory) =>
    setM((x) => {
      if (isStructuredCategory(category) === isStructuredCategory(x.category)) return { ...x, category }
      return { ...x, category, subcategory: isStructuredCategory(category) ? MATERIAL_TRACKS[0].id : '' }
    })
  const s = useSaver(onSaved)
  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={m.id ? 'Edit materi' : 'Materi baru'}
      footer={
        <>
          {s.err && <span className="mr-auto self-center text-sm text-rose-600">{s.err}</span>}
          <button className="btn-outline" onClick={onClose}>
            Batal
          </button>
          <button className="btn-navy" disabled={s.busy} onClick={() => s.run(() => (m.id ? api.put(`/admin/materials/${m.id}`, m) : api.post('/admin/materials', m)), 'Materi disimpan')}>
            {s.busy ? <Spinner className="h-4 w-4 text-white" /> : 'Simpan'}
          </button>
        </>
      }
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <div>
            <label className="label">Judul</label>
            <input className="input" value={m.title} onChange={(e) => set({ title: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Kategori</label>
              <select className="input" value={m.category} onChange={(e) => changeCategory(e.target.value as MaterialCategory)}>
                {MATERIAL_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Subkategori</label>
              {isStructuredCategory(m.category) ? (
                <select className="input" value={m.subcategory} onChange={(e) => set({ subcategory: e.target.value })}>
                  {MATERIAL_TRACKS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input className="input" value={m.subcategory} onChange={(e) => set({ subcategory: e.target.value })} placeholder="mis. Pengantar" />
              )}
            </div>
            <div className="col-span-2">
              <label className="label">Tema</label>
              <input className="input" value={m.theme} onChange={(e) => set({ theme: e.target.value })} placeholder="mis. Pancasila, Deret angka, Silogisme" />
            </div>
            <div>
              <label className="label">Level</label>
              <select className="input" value={m.level} onChange={(e) => set({ level: e.target.value as Level })}>
                {LEVELS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Menit baca</label>
              <input className="input" type="number" min={1} value={m.readMinutes} onChange={(e) => set({ readMinutes: +e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">Sumber / referensi</label>
            <input className="input" value={m.source} onChange={(e) => set({ source: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-navy-800" checked={m.premium} onChange={(e) => set({ premium: e.target.checked })} /> Khusus Premium
          </label>
          <div>
            <label className="label">Isi (Markdown sederhana)</label>
            <textarea className="input min-h-64 font-mono text-xs" value={m.content} onChange={(e) => set({ content: e.target.value })} placeholder={'## Judul bagian\n\nParagraf…\n\n- poin\n- poin\n\n> catatan penting'} />
            <p className="mt-1 text-xs text-slate-400">Produksi: dukungan PDF & gambar via object storage (signed URL).</p>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 p-4">
          <p className="label">Pratinjau</p>
          <h2 className="text-xl font-extrabold text-navy-900">{m.title || 'Judul materi'}</h2>
          <Markdown source={m.content || '_Belum ada isi._'} />
        </div>
      </div>
    </Modal>
  )
}

// ───────── Paket ─────────
const blankPackage = (): Package => ({ id: '', name: '', description: '', kind: 'latihan', questionIds: [], durationMin: 10, premium: false, active: true })

export function PackagesAdmin() {
  const ask = useConfirm()
  const pk = useApi<Package[]>('/admin/packages')
  const qs = useApi<Question[]>('/admin/questions')
  const toast = useToast()
  const [edit, setEdit] = useState<Package | null>(null)
  const qMap = useMemo(() => new Map((qs.data ?? []).map((q) => [q.id, q])), [qs.data])

  return (
    <>
      <PageHeader
        title="Paket latihan & tryout"
        subtitle="Komposisi, durasi, dan akses setiap paket."
        actions={
          <button className="btn-primary" onClick={() => setEdit(blankPackage())}>
            <Plus className="h-4 w-4" /> Paket baru
          </button>
        }
      />
      {pk.loading || qs.loading ? (
        <PageLoader />
      ) : pk.error ? (
        <ErrorBox message={pk.error.message} onRetry={pk.reload} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {pk.data?.map((p) => {
            const comp: Record<Category, number> = { TWK: 0, TIU: 0, TKP: 0 }
            p.questionIds.forEach((id) => {
              const q = qMap.get(id)
              if (q) comp[q.category]++
            })
            return (
              <div key={p.id} className={cn('card p-4', !p.active && 'opacity-60')}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-navy-900">{p.name}</p>
                    <p className="text-xs text-slate-500">{p.description}</p>
                  </div>
                  <div className="flex gap-1">
                    <button className="btn-ghost h-8 px-2" onClick={() => setEdit({ ...p, questionIds: [...p.questionIds] })}>
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      className="btn-ghost h-8 px-2 text-rose-600"
                      onClick={async () => {
                        if (!(await ask({ title: 'Hapus paket ini?', body: 'Riwayat pengerjaan peserta tetap tersimpan.', confirmLabel: 'Hapus', danger: true }))) return
                        await api.del(`/admin/packages/${p.id}`)
                        toast('Paket dihapus')
                        pk.reload(true)
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Badge tone={p.kind === 'tryout' ? 'navy' : 'slate'}>{p.kind}</Badge>
                  <AccessBadge premium={p.premium} />
                  {CATEGORIES.filter((k) => comp[k]).map((k) => (
                    <Badge key={k} tone={catTone[k]}>
                      {k} {comp[k]}
                    </Badge>
                  ))}
                  <Badge>{p.durationMin ? `${p.durationMin} mnt` : 'tanpa timer'}</Badge>
                  {!p.active && <Badge tone="red">Nonaktif</Badge>}
                </div>
              </div>
            )
          })}
        </div>
      )}
      {edit && qs.data && <PackageEditor value={edit} questions={qs.data} onClose={() => setEdit(null)} onSaved={() => (setEdit(null), pk.reload(true))} />}
    </>
  )
}

function PackageEditor({ value, questions, onClose, onSaved }: { value: Package; questions: Question[]; onClose: () => void; onSaved: () => void }) {
  const [p, setP] = useState(value)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<Category | 'Semua'>('Semua')
  const set = (x: Partial<Package>) => {
    s.clear()
    setP((v) => ({ ...v, ...x }))
  }
  const s = useSaver(onSaved)
  const sel = new Set(p.questionIds)
  // Paket hanya boleh berisi soal dengan jenis yang sama (bank Latihan dan Tryout dipisah).
  const list = questions.filter((x) => x.type === p.kind && (cat === 'Semua' || x.category === cat) && (x.text + x.subcategory).toLowerCase().includes(q.toLowerCase()))
  const changeKind = (kind: Package['kind']) => set({ kind, questionIds: p.questionIds.filter((id) => questions.find((x) => x.id === id)?.type === kind) })
  const toggle = (id: string) => set({ questionIds: sel.has(id) ? p.questionIds.filter((x) => x !== id) : [...p.questionIds, id] })

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={p.id ? 'Edit paket' : 'Paket baru'}
      footer={
        <>
          {s.err && <span className="mr-auto self-center text-sm text-rose-600">{s.err}</span>}
          <span className="mr-auto self-center text-sm text-slate-500">{p.questionIds.length} soal dipilih</span>
          <button className="btn-outline" onClick={onClose}>
            Batal
          </button>
          <button className="btn-navy" disabled={s.busy} onClick={() => s.run(() => (p.id ? api.put(`/admin/packages/${p.id}`, p) : api.post('/admin/packages', p)), 'Paket disimpan')}>
            {s.busy ? <Spinner className="h-4 w-4 text-white" /> : 'Simpan'}
          </button>
        </>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <div className="space-y-3">
          <div>
            <label className="label">Nama paket</label>
            <input className="input" value={p.name} onChange={(e) => set({ name: e.target.value })} />
          </div>
          <div>
            <label className="label">Deskripsi</label>
            <textarea className="input" value={p.description} onChange={(e) => set({ description: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Jenis</label>
              <select className="input" value={p.kind} onChange={(e) => changeKind(e.target.value as Package['kind'])}>
                <option value="latihan">Latihan</option>
                <option value="tryout">Tryout</option>
              </select>
              <p className="mt-1 text-xs text-slate-400">Hanya soal jenis {p.kind === 'tryout' ? 'Tryout' : 'Latihan'} yang bisa dipilih.</p>
            </div>
            <div>
              <label className="label">Durasi (mnt)</label>
              <input className="input" type="number" min={0} value={p.durationMin ?? 0} onChange={(e) => set({ durationMin: +e.target.value || null })} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-navy-800" checked={p.premium} onChange={(e) => set({ premium: e.target.checked })} /> Khusus Premium
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-navy-800" checked={p.active} onChange={(e) => set({ active: e.target.checked })} /> Aktif
          </label>
          <p className="text-xs text-slate-400">Durasi 0 = tanpa timer. Soal yang belum direview tidak akan tampil walau dipilih.</p>
        </div>
        <div>
          <div className="mb-2 flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input className="input pl-9" placeholder="Cari soal…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <select className="input w-28" value={cat} onChange={(e) => setCat(e.target.value as Category)}>
              {['Semua', ...CATEGORIES].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
            {list.map((x) => (
              <label key={x.id} className={cn('flex cursor-pointer items-start gap-3 px-3 py-2 text-sm hover:bg-slate-50', sel.has(x.id) && 'bg-navy-50/60')}>
                <input type="checkbox" className="mt-1 h-4 w-4 accent-navy-800" checked={sel.has(x.id)} onChange={() => toggle(x.id)} />
                <span className="flex-1">
                  <span className="line-clamp-1 text-slate-800">{x.text}</span>
                  <span className="mt-0.5 flex gap-1.5 text-xs text-slate-500">
                    <Badge tone={catTone[x.category]}>{x.category}</Badge> {x.subcategory} · {x.level}
                    {!x.reviewed && <Badge tone="amber">perlu review</Badge>}
                    {x.premium && <Badge tone="amber">premium</Badge>}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  )
}
