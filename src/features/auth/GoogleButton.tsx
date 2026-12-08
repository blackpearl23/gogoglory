import { useEffect, useRef, useState } from 'react'
import { MOCK_ENABLED } from '../../shared/api/client'
import { Modal } from '../../shared/ui'

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined

/** Login Google tersedia bila Client ID di-set, atau mode mock (simulasi tanpa Google). */
export const GOOGLE_ENABLED = !!CLIENT_ID || MOCK_ENABLED

interface GsiApi {
  accounts: {
    id: {
      initialize: (o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string; context?: string }) => void
      renderButton: (el: HTMLElement, o: Record<string, unknown>) => void
    }
  }
}
declare global {
  interface Window {
    google?: GsiApi
  }
}

let gsiPromise: Promise<GsiApi> | null = null
function loadGsi() {
  gsiPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => (window.google ? resolve(window.google) : reject(new Error('GSI tidak termuat')))
    s.onerror = () => {
      gsiPromise = null
      reject(new Error('GSI tidak termuat'))
    }
    document.head.appendChild(s)
  })
  return gsiPromise
}

/** Credential tiruan untuk mock server: "mock-google.<base64 JSON>". */
export function mockGoogleCredential(email: string, name: string) {
  const sub = 'g-' + Array.from(new TextEncoder().encode(email.toLowerCase())).reduce((h, b) => (h * 31 + b) >>> 0, 7).toString(36)
  const json = JSON.stringify({ sub, email, name })
  return 'mock-google.' + btoa(String.fromCharCode(...new TextEncoder().encode(json)))
}

/**
 * Tombol "Lanjutkan dengan Google" (Google Identity Services). Mengembalikan ID token ke `onCredential`;
 * token diverifikasi server dan tidak disimpan.
 */
export function GoogleButton({ onCredential, text = 'continue_with', disabled }: { onCredential: (credential: string) => void; text?: 'continue_with' | 'signin_with' | 'signup_with'; disabled?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const cb = useRef(onCredential)
  cb.current = onCredential
  const [failed, setFailed] = useState(false)
  const [mockOpen, setMockOpen] = useState(false)

  useEffect(() => {
    if (!CLIENT_ID || !ref.current) return
    let alive = true
    loadGsi()
      .then((g) => {
        if (!alive || !ref.current) return
        g.accounts.id.initialize({ client_id: CLIENT_ID, callback: (r) => cb.current(r.credential) })
        g.accounts.id.renderButton(ref.current, { theme: 'outline', size: 'large', shape: 'pill', text, locale: 'id', width: ref.current.offsetWidth || 320 })
      })
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [text])

  if (CLIENT_ID)
    return (
      <div className={disabled ? 'pointer-events-none opacity-60' : ''}>
        <div ref={ref} className="flex min-h-11 w-full justify-center" />
        {failed && <p className="mt-1 text-center text-xs text-rose-600">Tombol Google gagal dimuat. Periksa koneksi lalu muat ulang.</p>}
      </div>
    )
  if (!MOCK_ENABLED) return null
  return (
    <>
      <button type="button" className="btn-outline h-11 w-full rounded-full" disabled={disabled} onClick={() => setMockOpen(true)}>
        <GoogleG /> Lanjutkan dengan Google <span className="text-xs font-normal text-slate-400">(simulasi)</span>
      </button>
      {mockOpen && (
        <MockGoogleDialog
          onClose={() => setMockOpen(false)}
          onPick={(email, name) => {
            setMockOpen(false)
            onCredential(mockGoogleCredential(email, name))
          }}
        />
      )}
    </>
  )
}

function MockGoogleDialog({ onClose, onPick }: { onClose: () => void; onPick: (email: string, name: string) => void }) {
  const [email, setEmail] = useState('google.user@gmail.com')
  const [name, setName] = useState('Pengguna Google')
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Simulasi akun Google"
      footer={
        <>
          <button className="btn-outline" onClick={onClose}>
            Batal
          </button>
          <button className="btn-navy" disabled={!/^\S+@\S+\.\S+$/.test(email)} onClick={() => onPick(email.trim(), name.trim())}>
            Lanjutkan
          </button>
        </>
      }
    >
      <p className="mb-3 text-xs text-slate-500">Mode pengembangan: tidak terhubung ke Google. Isi email Google tiruan.</p>
      <label className="label">Email Google</label>
      <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
      <label className="label mt-3">Nama</label>
      <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
    </Modal>
  )
}

export function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.3-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.3-.4-3.5z" />
    </svg>
  )
}
