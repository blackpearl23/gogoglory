import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import type { PremiumPlan } from '../../contracts/types'
import { durationLabel, isPaidPlan } from '../../contracts/types'
import { ApiError, api } from '../../shared/api/client'
import { useApi } from '../../shared/api/hooks'
import { Badge, ErrorBox, Modal, PageHeader, PageLoader, Spinner, useToast } from '../../shared/ui'
import { cn, rupiah } from '../../shared/lib/utils'
import { clearPlansCache, PlanCard } from '../payment/plans'

/**
 * Konfigurasi paket Premium: harga, jangka waktu akses, deskripsi, kalimat iklan, keunggulan, label.
 * Perubahan tidak memengaruhi tagihan yang sudah dibuat (nama, durasi & harga disalin ke transaksi).
 */
export function PlansAdmin() {
  const { data, loading, error, reload } = useApi<PremiumPlan[]>('/admin/plans')
  const [edit, setEdit] = useState<PremiumPlan | null>(null)

  return (
    <>
      <PageHeader title="Paket Premium" subtitle="Atur harga, jangka waktu akses, deskripsi, dan kalimat iklan yang tampil di halaman utama, Harga, dan Premium." />
      {loading ? (
        <PageLoader />
      ) : error || !data ? (
        <ErrorBox message={error?.message ?? 'Gagal memuat paket'} onRetry={reload} />
      ) : (
        <>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Paket</th>
                  <th className="px-4 py-3">Harga</th>
                  <th className="px-4 py-3">Akses</th>
                  <th className="px-4 py-3">Kalimat iklan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.map((p) => (
                  <tr key={p.id} className={cn(!p.active && 'opacity-50')}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy-900">{p.name}</p>
                      <p className="font-mono text-[11px] text-slate-400">{p.id}</p>
                      {p.badge && <Badge tone="amber" className="mt-1">{p.badge}</Badge>}
                    </td>
                    <td className="px-4 py-3 font-semibold">{isPaidPlan(p) ? rupiah(p.price) : 'Gratis'}</td>
                    <td className="px-4 py-3 text-slate-600">{isPaidPlan(p) ? `${durationLabel(p.durationDays)} (${p.durationDays} hari)` : '—'}</td>
                    <td className="max-w-xs px-4 py-3 text-slate-600">{p.tagline}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <Badge tone={p.active ? 'green' : 'slate'}>{p.active ? 'Aktif' : 'Disembunyikan'}</Badge>
                        {p.highlight && <Badge tone="navy">Ditonjolkan</Badge>}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button className="btn-outline h-8 px-3 text-xs" onClick={() => setEdit(structuredClone(p))}>
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Tagihan yang sudah dibuat tetap memakai harga & durasi saat dibuat. Mengubah harga juga perlu memperbarui Syarat & Ketentuan bila isinya menyebut harga (menu Dokumen legal).
          </p>
        </>
      )}
      {edit && (
        <PlanEditor
          value={edit}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null)
            clearPlansCache()
            reload(true)
          }}
        />
      )}
    </>
  )
}

function PlanEditor({ value, onClose, onSaved }: { value: PremiumPlan; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [p, setP] = useState(value)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const paid = isPaidPlan(value)
  const set = (patch: Partial<PremiumPlan>) => {
    setErr('')
    setP((x) => ({ ...x, ...patch }))
  }
  const save = async () => {
    setBusy(true)
    try {
      await api.put(`/admin/plans/${p.id}`, p)
      toast('Paket disimpan')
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
      size="xl"
      title={`Edit paket ${value.name}`}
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
      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-3">
              <label className="label" htmlFor="plan-name">Nama paket</label>
              <input id="plan-name" className="input" maxLength={40} value={p.name} onChange={(e) => set({ name: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="plan-price">Harga (Rp)</label>
              <input id="plan-price" className="input" type="number" min={1000} step={100} disabled={!paid} value={p.price} onChange={(e) => set({ price: Math.round(Number(e.target.value)) })} />
            </div>
            <div>
              <label className="label" htmlFor="plan-days">Jangka waktu akses (hari)</label>
              <input id="plan-days" className="input" type="number" min={1} max={730} disabled={!paid} value={p.durationDays} onChange={(e) => set({ durationDays: Math.round(Number(e.target.value)) })} />
              {paid && <p className="mt-1 text-xs text-slate-400">= {durationLabel(p.durationDays || 0)}</p>}
            </div>
            <div>
              <label className="label" htmlFor="plan-order">Urutan tampil</label>
              <input id="plan-order" className="input" type="number" value={p.sortOrder} onChange={(e) => set({ sortOrder: Math.round(Number(e.target.value)) })} />
            </div>
          </div>
          {!paid && <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">Paket Free selalu gratis dan aktif. Yang bisa diubah: nama, deskripsi, kalimat iklan, dan daftar keunggulan untuk perbandingan.</p>}
          <div>
            <label className="label" htmlFor="plan-tagline">Kalimat iklan (tampil di halaman utama & Premium)</label>
            <input id="plan-tagline" className="input" maxLength={140} value={p.tagline} onChange={(e) => set({ tagline: e.target.value })} placeholder="mis. Siap SKD dalam 3 bulan cuma Rp19.900." />
            <p className="mt-1 text-right text-xs text-slate-400">{p.tagline.length}/140</p>
          </div>
          <div>
            <label className="label" htmlFor="plan-desc">Deskripsi paket</label>
            <textarea id="plan-desc" className="input min-h-20" maxLength={300} value={p.description} onChange={(e) => set({ description: e.target.value })} />
          </div>
          <div>
            <p className="label">Keunggulan (maks 8)</p>
            <div className="space-y-2">
              {p.features.map((f, i) => (
                <div key={i} className="flex gap-2">
                  <input className="input" maxLength={80} value={f} onChange={(e) => set({ features: p.features.map((x, j) => (j === i ? e.target.value : x)) })} />
                  <button className="btn-ghost h-10 px-2 text-rose-600" aria-label="Hapus keunggulan" onClick={() => set({ features: p.features.filter((_, j) => j !== i) })}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {p.features.length < 8 && (
                <button className="btn-outline h-9 text-xs" onClick={() => set({ features: [...p.features, ''] })}>
                  <Plus className="h-3.5 w-3.5" /> Tambah keunggulan
                </button>
              )}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="plan-badge">Label (opsional)</label>
              <input id="plan-badge" className="input" maxLength={30} value={p.badge} onChange={(e) => set({ badge: e.target.value })} placeholder="mis. Paling banyak dipilih" />
            </div>
            <div className="flex flex-col justify-end gap-2 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" className="h-4 w-4 accent-navy-800" checked={p.highlight} onChange={(e) => set({ highlight: e.target.checked })} /> Tonjolkan (rekomendasi)
              </label>
              {paid && (
                <label className="flex items-center gap-2">
                  <input type="checkbox" className="h-4 w-4 accent-navy-800" checked={p.active} onChange={(e) => set({ active: e.target.checked })} /> Aktif (bisa dibeli)
                </label>
              )}
            </div>
          </div>
        </div>
        <div>
          <p className="label">Pratinjau</p>
          <div className="pt-3">
            <PlanCard plan={{ ...p, features: p.features.filter((f) => f.trim()) }} />
          </div>
        </div>
      </div>
    </Modal>
  )
}
