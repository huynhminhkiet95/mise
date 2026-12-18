import { useEffect, useState } from 'react'

// Same-origin demo data only; storage events keep other preview tabs in sync.
export function useDemoState<T>(key: string, seed: () => T) {
  function read(fallback: () => T): T {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) as T : fallback() }
    catch { return fallback() }
  }
  const [value, setValue] = useState(() => read(seed))
  useEffect(() => {
    const receive = (event: StorageEvent) => {
      if (event.key === key) setValue(read(seed))
    }
    window.addEventListener('storage', receive)
    return () => window.removeEventListener('storage', receive)
  }, [key, seed])
  function update(next: T | ((current: T) => T)) {
    const result = typeof next === 'function' ? (next as (v: T) => T)(read(() => value)) : next
    try { localStorage.setItem(key, JSON.stringify(result)) } catch { /* in-memory fallback */ }
    setValue(result)
  }
  return [value, update] as const
}
