import { useEffect, useState } from 'react'
import { FlaskConical, RotateCcw, Wifi, WifiOff, X } from 'lucide-react'
import { api, offlineSim, tokenStore } from '../shared/api/client'
import { cn } from '../shared/lib/utils'
import { useConfirm } from '../shared/ui'

/** Panel khusus prototipe: simulasi offline & reset data mock. Tidak ikut ke produksi. */
export default function DemoPanel() {
  const ask = useConfirm()
  const [open, setOpen] = useState(false)
  const [offline, setOffline] = useState(offlineSim.get())
  useEffect(() => {
    const h = () => setOffline(offlineSim.get())
    window.addEventListener('online', h)
    window.addEventListener('offline', h)
    return () => {
      window.removeEventListener('online', h)
      window.removeEventListener('offline', h)
    }
  }, [])
  if (import.meta.env.VITE_API_URL) return null

  return (
    <div className="fixed bottom-20 right-3 z-40 lg:bottom-4">
      {open ? (
        <div className="w-64 rounded-2xl border border-slate-200 bg-white p-3 text-sm shadow-xl">
          <div className="mb-2 flex items-center justify-between">
            <p className="flex items-center gap-1.5 font-bold text-navy-900">
              <FlaskConical className="h-4 w-4" /> Panel Demo
            </p>
            <button onClick={() => setOpen(false)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mb-3 text-xs text-slate-500">Data tersimpan di browser ini (mock API). Tidak ada backend sungguhan.</p>
          <button
            className={cn('btn mb-2 w-full justify-start', offline ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-700')}
            onClick={() => {
              offlineSim.set(!offline)
              setOffline(!offline)
            }}
          >
            {offline ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
            {offline ? 'Simulasi offline: AKTIF' : 'Simulasikan koneksi putus'}
          </button>
          <button
            className="btn w-full justify-start bg-slate-100 text-slate-700"
            onClick={async () => {
              if (!(await ask({ title: 'Reset data demo?', body: 'Semua akun, attempt, dan transaksi kembali ke kondisi awal.', confirmLabel: 'Reset', danger: true }))) return
              offlineSim.set(false)
              await api.post('/dev/reset')
              tokenStore.set(null)
              location.href = '/'
            }}
          >
            <RotateCcw className="h-4 w-4" /> Reset data demo
          </button>
        </div>
      ) : (
        <button onClick={() => setOpen(true)} className={cn('flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold shadow-lg', offline ? 'bg-rose-600 text-white' : 'bg-navy-900 text-white')}>
          {offline ? <WifiOff className="h-3.5 w-3.5" /> : <FlaskConical className="h-3.5 w-3.5" />}
          {offline ? 'Offline' : 'Demo'}
        </button>
      )}
    </div>
  )
}
