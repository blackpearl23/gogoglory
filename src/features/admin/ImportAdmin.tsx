import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Copy, Download, FileUp, ImagePlus, RotateCcw, Trash2, Upload } from 'lucide-react'
import type { ImportBatchDTO, ImportMode, ImportPreviewDTO, ImportRowDTO, MediaDTO } from '../../contracts/types'
import { ApiError, api, download } from '../../shared/api/client'
import { useApi } from '../../shared/api/hooks'
import { Badge, catTone, EmptyState, ErrorBox, Modal, PageHeader, PageLoader, Spinner, useConfirm, useToast } from '../../shared/ui'
import { cn, fmtDate } from '../../shared/lib/utils'

type Step = 'upload' | 'check' | 'done'
const STATUS_TONE = { valid: 'green', peringatan: 'amber', error: 'red' } as const

/** Impor soal massal via CSV (PRD F3): Unggah → Periksa → Selesai. */
export function ImportAdmin() {
  const toast = useToast()
  const ask = useConfirm()
  const [step, setStep] = useState<Step>('upload')
  const [file, setFile] = useState<File | null>(null)
  const [mode, setMode] = useState<ImportMode>('add')
  const [autoSub, setAutoSub] = useState(false)
  const [preview, setPreview] = useState<ImportPreviewDTO | null>(null)
  const [result, setResult] = useState<ImportBatchDTO | null>(null)
  const [onlyErrors, setOnlyErrors] = useState(false)
  const [detail, setDetail] = useState<ImportRowDTO | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [drag, setDrag] = useState(false)
  const history = useApi<ImportBatchDTO[]>('/admin/questions/imports')
  const input = useRef<HTMLInputElement>(null)

  /** Pratinjau dihitung ulang saat opsi impor berubah (validasi bergantung pada mode & subkategori otomatis). */
  const runPreview = async (f: File, m = mode, auto = autoSub) => {
    setBusy(true)
    setErr('')
    try {
      const form = new FormData()
      form.append('file', f)
      form.append('mode', m)
      form.append('autoCreateSubcategory', String(auto))
      setPreview(await api.post<ImportPreviewDTO>('/admin/questions/import/preview', form))
      setStep('check')
    } catch (e) {
      setErr((e as ApiError).message)
    } finally {
      setBusy(false)
    }
  }
  const pick = (f: File | undefined) => {
    if (!f) return
    setFile(f)
    runPreview(f)
  }
  const changeOpt = (m: ImportMode, auto: boolean) => {
    setMode(m)
    setAutoSub(auto)
    if (file) runPreview(file, m, auto)
  }
  const commit = async () => {
    if (!preview) return
    setBusy(true)
    try {
      const r = await api.post<ImportBatchDTO>(`/admin/questions/import/${preview.batchId}/commit`, { mode, autoCreateSubcategory: autoSub })
      setResult(r)
      setStep('done')
      history.reload(true)
    } catch (e) {
      toast((e as ApiError).message, 'error')
    } finally {
      setBusy(false)
    }
  }
  const reset = () => {
    setStep('upload')
    setFile(null)
    setPreview(null)
    setResult(null)
    setErr('')
  }
  const importable = preview ? preview.counts.valid + preview.counts.peringatan : 0
  const rows = (preview?.rows ?? []).filter((r) => !onlyErrors || r.status === 'error')

  return (
    <>
      <Link to="/admin/soal" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-navy-800">
        <ArrowLeft className="h-4 w-4" /> Bank soal
      </Link>
      <PageHeader
        title="Impor soal via CSV"
        subtitle="Maks 2 MB / 1.000 baris. Semua soal hasil impor berstatus Perlu review dan belum tayang."
        actions={
          <button className="btn-outline" onClick={() => download('/admin/questions/import/template', 'template-impor-soal.csv').catch((e) => toast((e as ApiError).message, 'error'))}>
            <Download className="h-4 w-4" /> Unduh template
          </button>
        }
      />

      <ol className="mb-5 flex items-center gap-2 text-sm font-semibold">
        {(['upload', 'check', 'done'] as const).map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            {i > 0 && <span className="h-px w-6 bg-slate-300" />}
            <span className={cn('flex h-7 w-7 items-center justify-center rounded-full text-xs', step === s ? 'bg-navy-900 text-white' : 'bg-slate-200 text-slate-500')}>{i + 1}</span>
            <span className={step === s ? 'text-navy-900' : 'text-slate-400'}>{s === 'upload' ? 'Unggah' : s === 'check' ? 'Periksa' : 'Selesai'}</span>
          </li>
        ))}
      </ol>

      {step === 'upload' && (
        <div
          className={cn('card flex flex-col items-center border-2 border-dashed px-6 py-12 text-center', drag ? 'border-navy-500 bg-navy-50' : 'border-slate-300')}
          onDragOver={(e) => (e.preventDefault(), setDrag(true))}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDrag(false)
            pick(e.dataTransfer.files[0])
          }}
        >
          <FileUp className="h-10 w-10 text-slate-400" />
          <p className="mt-3 font-semibold text-slate-800">Tarik file .csv ke sini</p>
          <p className="mt-1 text-sm text-slate-500">Pemisah koma (,) atau titik koma (;) dari Excel Indonesia sama-sama terbaca. Wajib UTF-8.</p>
          <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
          <button className="btn-navy mt-4" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? <Spinner className="h-4 w-4 text-white" /> : <Upload className="h-4 w-4" />} Pilih file
          </button>
          {err && <p className="mt-3 max-w-lg text-sm text-rose-600">{err}</p>}
        </div>
      )}

      {step === 'check' && preview && (
        <>
          <div className="card mb-4 flex flex-col gap-4 p-4 lg:flex-row lg:items-center">
            <div className="flex-1">
              <p className="font-semibold text-navy-900">{preview.fileName}</p>
              <p className="text-sm text-slate-600">
                <b className="text-emerald-700">{preview.counts.valid} valid</b> · <b className="text-amber-700">{preview.counts.peringatan} peringatan</b> · <b className="text-rose-700">{preview.counts.error} error</b> · pemisah "{preview.delimiter}"
              </p>
              {preview.unknownColumns.length > 0 && <p className="mt-1 text-xs text-amber-700">Kolom tidak dikenal diabaikan: {preview.unknownColumns.join(', ')}</p>}
            </div>
            <div className="flex flex-col gap-2 text-sm">
              <select className="input h-9 py-0" value={mode} onChange={(e) => changeOpt(e.target.value as ImportMode, autoSub)} disabled={busy}>
                <option value="add">Tambah baru saja</option>
                <option value="upsert">Tambah & perbarui berdasarkan kode_soal</option>
              </select>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="h-4 w-4 accent-navy-800" checked={autoSub} onChange={(e) => changeOpt(mode, e.target.checked)} disabled={busy} />
                Buat subkategori baru otomatis bila belum ada
              </label>
            </div>
            <div className="flex gap-2">
              <button className="btn-outline" onClick={reset}>
                Ganti file
              </button>
              <button className="btn-primary" disabled={!importable || busy} onClick={commit}>
                {busy ? <Spinner className="h-4 w-4" /> : `Impor ${importable} soal`}
              </button>
            </div>
          </div>
          <label className="mb-2 flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" className="h-4 w-4 accent-navy-800" checked={onlyErrors} onChange={(e) => setOnlyErrors(e.target.checked)} /> Hanya error
          </label>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2">Baris</th>
                  <th className="px-3 py-2">Kategori</th>
                  <th className="px-3 py-2">Soal</th>
                  <th className="px-3 py-2">Kunci/bobot</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Pesan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.row} className="cursor-pointer hover:bg-slate-50" onClick={() => setDetail(r)}>
                    <td className="px-3 py-2 font-mono text-xs">{r.row}</td>
                    <td className="px-3 py-2">
                      {r.data.category && <Badge tone={catTone[r.data.category as 'TWK'] ?? 'slate'}>{r.data.category}</Badge>}
                      <p className="mt-0.5 text-xs text-slate-500">{r.data.subcategory}</p>
                    </td>
                    <td className="max-w-xs px-3 py-2">
                      <p className="line-clamp-2">{r.data.text}</p>
                    </td>
                    <td className="px-3 py-2 font-mono text-xs">{r.data.category === 'TKP' ? r.data.scores.join('/') : r.data.answer}</td>
                    <td className="px-3 py-2">
                      <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge>
                    </td>
                    <td className="max-w-sm px-3 py-2 text-xs text-slate-600">{r.messages.join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {step === 'done' && result && (
        <div className="card p-6 text-center">
          <p className="text-xl font-extrabold text-navy-900">Impor selesai</p>
          <p className="mt-2 text-sm text-slate-600">
            <b>{result.added}</b> ditambah · <b>{result.updated}</b> diperbarui · <b>{result.skipped}</b> dilewati
          </p>
          <p className="mt-1 text-xs text-slate-500">Semua soal berstatus Perlu review. Tandai direview secara massal di Bank soal (filter batch impor).</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {result.skipped > 0 && (
              <button className="btn-outline" onClick={() => download(`/admin/questions/import/${result.id}/errors.csv`, 'baris-gagal.csv')}>
                <Download className="h-4 w-4" /> Unduh baris yang gagal
              </button>
            )}
            <Link to="/admin/soal" className="btn-navy">
              Ke bank soal
            </Link>
            <button className="btn-outline" onClick={reset}>
              Impor file lain
            </button>
          </div>
        </div>
      )}

      <div className="mt-8">
        <p className="mb-2 font-bold text-navy-900">Riwayat impor</p>
        {history.loading ? (
          <PageLoader />
        ) : !history.data?.length ? (
          <p className="text-sm text-slate-500">Belum ada impor.</p>
        ) : (
          <div className="card divide-y divide-slate-100">
            {history.data.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-800">{b.fileName}</p>
                  <p className="text-xs text-slate-500">
                    {fmtDate(b.createdAt, true)} · {b.adminName} · +{b.added} / ~{b.updated} / dilewati {b.skipped}
                  </p>
                </div>
                {b.status === 'rolled_back' ? (
                  <Badge tone="slate">Dibatalkan</Badge>
                ) : (
                  <button
                    className="btn-ghost h-9 px-3 text-xs text-rose-600"
                    onClick={async () => {
                      if (!(await ask({ title: 'Batalkan impor ini?', body: 'Soal baru dari batch ini yang belum dipakai attempt akan dihapus; yang sudah dipakai dinonaktifkan. Soal yang diperbarui tidak dikembalikan.', confirmLabel: 'Rollback', danger: true }))) return
                      try {
                        const r = await api.post<{ deleted: number; deactivated: number }>(`/admin/questions/import/${b.id}/rollback`)
                        toast(`${r.deleted} soal dihapus, ${r.deactivated} dinonaktifkan`)
                        history.reload(true)
                      } catch (e) {
                        toast((e as ApiError).message, 'error')
                      }
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Rollback
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={!!detail} onClose={() => setDetail(null)} size="lg" title={`Baris ${detail?.row}`}>
        {detail && (
          <div className="text-sm">
            {detail.messages.length > 0 && (
              <ul className="mb-3 list-disc space-y-0.5 rounded-xl bg-amber-50 p-3 pl-7 text-amber-900">
                {detail.messages.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            )}
            {detail.data.imageUrl && <img src={detail.data.imageUrl} alt="" className="mb-3 max-h-60 rounded-xl" />}
            <p className="whitespace-pre-line text-base text-slate-900">{detail.data.text}</p>
            <div className="mt-3 space-y-1.5">
              {detail.data.options.map((o, i) => {
                const k = 'ABCDE'[i]
                const best = detail.data.category === 'TKP' ? detail.data.scores[i] === '5' : detail.data.answer === k
                return (
                  <div key={k} className={cn('flex gap-2 rounded-lg border px-3 py-2', best ? 'border-emerald-400 bg-emerald-50' : 'border-slate-200')}>
                    <b>{k}</b> <span className="flex-1">{o}</span>
                    {detail.data.category === 'TKP' && <span className="chip bg-slate-100">{detail.data.scores[i]}</span>}
                  </div>
                )
              })}
            </div>
            <p className="mt-3 rounded-xl bg-navy-50 p-3 text-slate-700">
              <b>Pembahasan:</b> {detail.data.explanation}
            </p>
          </div>
        )}
      </Modal>
    </>
  )
}

/** Perkecil gambar di browser (sisi terpanjang 1600 px, WebP/JPEG) agar ≤ 500 KB sebelum diunggah. */
async function compressImage(file: File): Promise<File> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  for (const q of [0.85, 0.7, 0.55, 0.4]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', q))
    if (blob && blob.size <= 500 * 1024) return new File([blob], file.name.replace(/\.\w+$/, '') + '.webp', { type: 'image/webp' })
  }
  throw new Error('Gambar terlalu besar walau sudah dikompres. Perkecil dulu (maks 500 KB).')
}

/** Menu Media: unggah gambar soal → dapat URL untuk kolom gambar_soal / editor soal. */
export function MediaAdmin() {
  const { data, loading, error, reload } = useApi<MediaDTO[]>('/admin/media')
  const toast = useToast()
  const ask = useConfirm()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const upload = async (f?: File) => {
    if (!f) return
    setBusy(true)
    try {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) throw new Error('Format harus jpg, png, atau webp.')
      const form = new FormData()
      form.append('file', await compressImage(f))
      await api.post('/admin/media', form)
      toast('Gambar diunggah')
      reload(true)
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }
  return (
    <>
      <PageHeader
        title="Media"
        subtitle="Unggah gambar soal (jpg/png/webp, dikompres otomatis ≤ 500 KB), lalu salin URL-nya ke CSV atau editor soal."
        actions={
          <>
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
            <button className="btn-primary" disabled={busy} onClick={() => input.current?.click()}>
              {busy ? <Spinner className="h-4 w-4" /> : <ImagePlus className="h-4 w-4" />} Unggah gambar
            </button>
          </>
        }
      />
      {loading ? (
        <PageLoader />
      ) : error ? (
        <ErrorBox message={error.message} onRetry={reload} />
      ) : !data?.length ? (
        <EmptyState title="Belum ada gambar" />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {data.map((m) => (
            <div key={m.id} className="card overflow-hidden">
              <img src={m.url} alt={m.fileName} className="h-36 w-full bg-slate-100 object-contain" />
              <div className="p-2 text-xs">
                <p className="truncate font-semibold text-slate-700">{m.fileName}</p>
                <p className="text-slate-400">{Math.round(m.size / 1024)} KB · {fmtDate(m.createdAt)}</p>
                <div className="mt-2 flex gap-1">
                  <button
                    className="btn-outline h-8 flex-1 px-2 text-xs"
                    onClick={() => {
                      navigator.clipboard?.writeText(m.url)
                      toast('URL disalin')
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" /> Salin URL
                  </button>
                  <button
                    className="btn-ghost h-8 px-2 text-rose-600"
                    aria-label="Hapus gambar"
                    onClick={async () => {
                      if (!(await ask({ title: 'Hapus gambar ini?', body: 'Soal yang memakai URL ini akan kehilangan gambarnya.', danger: true, confirmLabel: 'Hapus' }))) return
                      await api.del(`/admin/media/${m.id}`)
                      reload(true)
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
