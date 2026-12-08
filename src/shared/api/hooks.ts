import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, api } from './client'

/**
 * Hook data ringan (pengganti sementara TanStack Query di prototipe).
 * Mendukung reload manual dan polling interval.
 */
export function useApi<T>(path: string | null, opts: { pollMs?: number } = {}) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(!!path)
  const alive = useRef(true)

  const load = useCallback(
    async (silent = false): Promise<T | undefined> => {
      if (!path) return
      if (!silent) setLoading(true)
      try {
        const d = await api.get<T>(path)
        if (alive.current) {
          setData(d)
          setError(null)
        }
        return d
      } catch (e) {
        if (alive.current) setError(e as ApiError)
      } finally {
        if (alive.current) setLoading(false)
      }
    },
    [path],
  )

  useEffect(() => {
    alive.current = true
    load()
    return () => {
      alive.current = false
    }
  }, [load])

  useEffect(() => {
    if (!opts.pollMs || !path) return
    const t = setInterval(() => load(true), opts.pollMs)
    return () => clearInterval(t)
  }, [opts.pollMs, path, load])

  return { data, error, loading, reload: load, setData }
}
