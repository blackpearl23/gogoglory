import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import type { AuthDTO, MeDTO } from '../../contracts/types'
import { ApiError, api, meCache, tokenStore } from '../../shared/api/client'
import { PageLoader, useToast } from '../../shared/ui'
import { setMonitoringUser } from '../../shared/lib/monitoring'
import { AccountGate } from '../account/AccountGate'

interface AuthCtx {
  me: MeDTO | null
  ready: boolean
  login: (email: string, password: string) => Promise<MeDTO>
  register: (name: string, email: string, password: string, consent: boolean) => Promise<MeDTO>
  /** Login/daftar dengan ID token Google. */
  loginWithGoogle: (credential: string, consent?: boolean) => Promise<{ me: MeDTO; isNewUser: boolean }>
  setMe: (me: MeDTO | null) => void
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMeState] = useState<MeDTO | null>(null)
  const setMe = useCallback((v: MeDTO | null) => {
    meCache.set(v)
    setMonitoringUser(v?.id ?? null)
    setMeState(v)
  }, [])
  const [ready, setReady] = useState(false)
  const toast = useToast()

  const refresh = useCallback(async () => {
    if (!tokenStore.get()) {
      setMe(null)
      return
    }
    try {
      setMe(await api.get<MeDTO>('/me'))
    } catch (e) {
      // Offline / server tak terjangkau: sesi belum tentu habis. Pakai profil terakhir agar peserta
      // tetap di halaman ujian (jawaban tersimpan lokal) dan tersinkron saat online. 401 = sesi habis.
      const cached = meCache.get<MeDTO>()
      if (e instanceof ApiError && e.status === 0 && cached) setMeState(cached)
      else setMe(null)
    }
  }, [setMe])

  useEffect(() => {
    refresh().finally(() => setReady(true))
  }, [refresh])

  // Profil dari cache offline diperbarui begitu koneksi kembali.
  useEffect(() => {
    const h = () => void refresh()
    window.addEventListener('online', h)
    return () => window.removeEventListener('online', h)
  }, [refresh])

  useEffect(() => {
    const h = (e: Event) => {
      setMe(null)
      const msg = (e as CustomEvent).detail?.message
      if (msg) toast(msg, 'info')
    }
    window.addEventListener('ggg:unauthorized', h)
    return () => window.removeEventListener('ggg:unauthorized', h)
  }, [toast, setMe])

  const login = async (email: string, password: string) => {
    const r = await api.post<AuthDTO>('/auth/login', { email, password })
    tokenStore.set(r.token)
    setMe(r.user)
    return r.user
  }
  const register = async (name: string, email: string, password: string, consent: boolean) => {
    const r = await api.post<AuthDTO>('/auth/register', { name, email, password, consent })
    tokenStore.set(r.token)
    setMe(r.user)
    return r.user
  }
  const loginWithGoogle = async (credential: string, consent?: boolean) => {
    const r = await api.post<AuthDTO>('/auth/google', { credential, consent })
    tokenStore.set(r.token)
    setMe(r.user)
    return { me: r.user, isNewUser: !!r.isNewUser }
  }
  const logout = async () => {
    try {
      await api.post('/auth/logout')
    } catch {
      /* tetap keluar secara lokal */
    }
    tokenStore.set(null)
    // Cadangan ujian (jawaban, sesi, posisi) milik akun ini jangan tertinggal di perangkat bersama.
    Object.keys(localStorage)
      .filter((k) => k.startsWith('ggg-exam-'))
      .forEach((k) => localStorage.removeItem(k))
    setMe(null)
  }

  return <Ctx.Provider value={{ me, ready, login, register, loginWithGoogle, logout, refresh, setMe }}>{children}</Ctx.Provider>
}

export function RequireAuth({ children, role }: { children: ReactNode; role?: 'admin' }) {
  const { me, ready } = useAuth()
  const loc = useLocation()
  if (!ready)
    return (
      <div className="mx-auto max-w-5xl p-6">
        <PageLoader />
      </div>
    )
  if (!me) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />
  if (role === 'admin' && me.role !== 'admin') return <Navigate to="/dashboard" replace />
  // Persetujuan kebijakan terbaru & akun yang dijadwalkan hapus memblokir aplikasi (server juga menolak).
  return <AccountGate>{children}</AccountGate>
}

export function RedirectIfAuthed({ children }: { children: ReactNode }) {
  const { me, ready } = useAuth()
  if (ready && me) return <Navigate to={me.role === 'admin' ? '/admin' : '/dashboard'} replace />
  return <>{children}</>
}
