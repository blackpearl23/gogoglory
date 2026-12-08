import type { ApiErrorBody } from '../../contracts/types'

const TOKEN_KEY = 'ggg-token'
const DEVICE_KEY = 'ggg-device-id'
const OFFLINE_KEY = 'ggg-sim-offline'

/** Jika VITE_API_URL di-set, request dikirim ke backend sungguhan. Jika tidak, ke mock server di browser. */
const API_URL = import.meta.env.VITE_API_URL as string | undefined
/**
 * Mock API (data di localStorage) hanya untuk pengembangan/demo. Build produksi tanpa VITE_API_URL
 * tidak memuat mock kecuali VITE_ENABLE_MOCK=true di-set secara sadar (mis. situs demo).
 */
/** Fitur khusus demo (Panel Demo, daftar akun demo di halaman login). */
export const DEMO_ENABLED = import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO === 'true'
export const MOCK_ENABLED = !API_URL && (import.meta.env.DEV || import.meta.env.VITE_ENABLE_MOCK === 'true')

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public data?: any) {
    super(message)
  }
}

export function getDeviceId() {
  let id = localStorage.getItem(DEVICE_KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(DEVICE_KEY, id)
  }
  return id
}

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string | null) => {
    if (t) localStorage.setItem(TOKEN_KEY, t)
    else {
      localStorage.removeItem(TOKEN_KEY)
      localStorage.removeItem(ME_CACHE_KEY)
    }
  },
}

const ME_CACHE_KEY = 'ggg-me'
/** Profil terakhir, dipakai bila halaman dimuat ulang saat offline (agar sesi tidak dianggap habis). */
export const meCache = {
  get: <T>(): T | null => {
    try {
      return JSON.parse(localStorage.getItem(ME_CACHE_KEY) ?? 'null') as T | null
    } catch {
      return null
    }
  },
  set: (v: unknown) => (v ? localStorage.setItem(ME_CACHE_KEY, JSON.stringify(v)) : localStorage.removeItem(ME_CACHE_KEY)),
}

/** Simulasi putus koneksi untuk menguji autosave (Panel Demo). */
export const offlineSim = {
  get: () => localStorage.getItem(OFFLINE_KEY) === '1',
  set: (v: boolean) => {
    localStorage.setItem(OFFLINE_KEY, v ? '1' : '0')
    window.dispatchEvent(new Event(v ? 'offline' : 'online'))
  },
}
export const isOnline = () => navigator.onLine && !offlineSim.get()

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export const API_BASE = API_URL

let mockHandle: typeof import('../../mocks/server').handle | null = null

export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (!isOnline()) throw new ApiError(0, 'NETWORK', 'Koneksi terputus.')
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'X-Device-Id': getDeviceId() }
  const token = tokenStore.get()
  if (token) headers['Authorization'] = `Bearer ${token}`

  let status: number
  let data: any
  const isForm = body instanceof FormData
  if (API_URL) {
    headers['Accept'] = 'application/json'
    if (isForm) delete headers['Content-Type'] // browser mengisi boundary multipart sendiri
    let res: Response
    try {
      res = await fetch(API_URL + path, { method, headers, body: isForm ? body : body ? JSON.stringify(body) : undefined })
    } catch {
      throw new ApiError(0, 'NETWORK', 'Koneksi terputus.')
    }
    status = res.status
    data = await res.json().catch(() => ({ code: 'SERVER_ERROR', message: 'Respons server tidak valid.' }))
  } else {
    if (!MOCK_ENABLED) throw new ApiError(0, 'CONFIG', 'Aplikasi belum dikonfigurasi: VITE_API_URL kosong.')
    mockHandle ??= (await import('../../mocks/server')).handle
    await sleep(120 + Math.random() * 230) // latensi jaringan tiruan
    const mockBody = isForm ? await formToMock(body) : body
    const res = mockHandle(method, path, mockBody ? JSON.parse(JSON.stringify(mockBody)) : undefined, headers)
    status = res.status
    data = JSON.parse(JSON.stringify(res.body ?? null))
  }

  if (status >= 400) {
    const e = data as ApiErrorBody
    if (status === 401 && token) {
      tokenStore.set(null)
      window.dispatchEvent(new CustomEvent('ggg:unauthorized', { detail: e }))
    }
    throw new ApiError(status, e.code, e.message, e.data)
  }
  return data as T
}

/**
 * Mock tidak punya penyimpanan file: bukti bayar cukup namanya, CSV dikirim sebagai teks,
 * gambar sebagai data URL. Backend menerima multipart biasa.
 */
async function formToMock(form: FormData) {
  const out: Record<string, unknown> = {}
  for (const [k, v] of form.entries()) {
    if (!(v instanceof File)) out[k] = v
    else if (k === 'proof') out.fileName = v.name
    else {
      const content = v.type.startsWith('image/')
        ? await new Promise<string>((res) => {
            const r = new FileReader()
            r.onload = () => res(String(r.result))
            r.readAsDataURL(v)
          })
        : await v.text()
      out[k] = { name: v.name, type: v.type, size: v.size, content }
    }
  }
  return out
}

/** Unduh file dari API (mis. template CSV) dengan header auth, lalu simpan lewat browser. */
export async function download(path: string, fallbackName: string) {
  let blob: Blob
  let name = fallbackName
  if (API_URL) {
    const res = await fetch(API_URL + path, { headers: { Authorization: `Bearer ${tokenStore.get() ?? ''}`, 'X-Device-Id': getDeviceId(), Accept: 'text/csv,application/json' } })
    if (!res.ok) {
      const e = (await res.json().catch(() => ({}))) as ApiErrorBody
      throw new ApiError(res.status, e.code ?? 'HTTP_ERROR', e.message ?? 'Gagal mengunduh file.')
    }
    name = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? fallbackName
    blob = await res.blob()
  } else {
    const f = await request<{ __file: { name: string; type: string; content: string } }>('GET', path)
    name = f.__file.name
    blob = new Blob([f.__file.content], { type: f.__file.type })
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const api = {
  get: <T>(p: string) => request<T>('GET', p),
  post: <T>(p: string, b?: unknown) => request<T>('POST', p, b),
  put: <T>(p: string, b?: unknown) => request<T>('PUT', p, b),
  patch: <T>(p: string, b?: unknown) => request<T>('PATCH', p, b),
  del: <T>(p: string) => request<T>('DELETE', p),
}
