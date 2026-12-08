import { useEffect, useState } from 'react'
import { MessageCircle } from 'lucide-react'
import type { SupportInfoDTO } from '../../contracts/types'
import { api } from '../../shared/api/client'
import { track } from '../../shared/lib/monitoring'
import { cn } from '../../shared/lib/utils'

const CACHE_KEY = 'ggg-support-info'
const CACHE_MS = 60 * 60_000

/** Info bantuan (nomor WA, jam layanan, FAQ) di-cache 1 jam di perangkat. */
export function useSupportInfo() {
  const [info, setInfo] = useState<SupportInfoDTO | null>(() => {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as { at: number; data: SupportInfoDTO } | null
      return c && Date.now() - c.at < CACHE_MS ? c.data : null
    } catch {
      return null
    }
  })
  const [error, setError] = useState(false)
  useEffect(() => {
    if (info) return
    api
      .get<SupportInfoDTO>('/support/info')
      .then((d) => {
        localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data: d }))
        setInfo(d)
      })
      .catch(() => setError(true))
  }, [info])
  return { info, error }
}

export const waLink = (number: string, text: string) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`

/**
 * Di luar jam layanan? Jam dibaca dari teks admin (mis. "Setiap hari 08.00–21.00 WIB").
 * Bila format tidak dikenali, dianggap selalu dalam jam layanan.
 */
export function outsideHours(hours: string, now = new Date()) {
  const m = /(\d{1,2})[.:](\d{2})\s*[–-]\s*(\d{1,2})[.:](\d{2})/.exec(hours)
  if (!m) return false
  const wib = new Date(now.getTime() + 7 * 3600_000)
  const mins = wib.getUTCHours() * 60 + wib.getUTCMinutes()
  return mins < +m[1] * 60 + +m[2] || mins >= +m[3] * 60 + +m[4]
}

export const fmtWib = (iso: string) =>
  new Date(iso).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' WIB'

export type WaContext =
  | { kind: 'umum'; email?: string }
  | { kind: 'perangkat'; email?: string }
  | { kind: 'pembayaran'; email: string; paymentId: string; status: string; createdAt: string }

export function waMessage(c: WaContext) {
  if (c.kind === 'pembayaran')
    return `Halo Admin GoGoGlory, saya butuh bantuan pembayaran. Email: ${c.email} | ID Pembayaran: ${c.paymentId} | Status: ${c.status} | Waktu: ${fmtWib(c.createdAt)}`
  if (c.kind === 'perangkat') return `Halo Admin, saya tidak bisa login karena batas perangkat.${c.email ? ` Email: ${c.email}` : ''}`
  return `Halo Admin GoGoGlory, saya mau bertanya.${c.email ? ` Email: ${c.email}` : ''}`
}

/** Tombol "Chat Admin via WhatsApp" dengan pesan yang sudah terisi konteks. */
export function WhatsAppButton({ context, label = 'Chat Admin via WhatsApp', className, variant = 'button' }: { context: WaContext; label?: string; className?: string; variant?: 'button' | 'link' }) {
  const { info } = useSupportInfo()
  if (!info) return null
  const off = outsideHours(info.hours)
  const href = waLink(info.whatsapp, waMessage(context))
  const onClick = () => track('help_whatsapp_clicked', { context: context.kind })
  if (variant === 'link')
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick} className={cn('font-semibold text-emerald-700 hover:underline', className)}>
        {label}
      </a>
    )
  return (
    <div className={className}>
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick} className="btn h-11 w-full bg-emerald-600 text-white hover:bg-emerald-700 sm:w-auto">
        <MessageCircle className="h-4 w-4" /> {label}
      </a>
      <p className="mt-1.5 text-xs text-slate-500">
        {info.hours}
        {off && ' · Di luar jam layanan, balasan mungkin besok pagi.'}
      </p>
    </div>
  )
}
