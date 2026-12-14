/**
 * Local save layer. Every key is versioned; old saves are migrated, never deleted.
 *  genesis-collection-png-v1  (legacy, v0.1 demo)  -> read once, merged into the profile, kept intact
 *  genesis-profile-v2         profile, collection, decks, progression
 *  genesis-settings-v1        audio / display / gameplay preferences
 *  genesis-match-v1           match in progress (resumed after a refresh)
 */
export const KEYS = {
  legacyCollection: 'genesis-collection-png-v1',
  profile: 'genesis-profile-v2',
  settings: 'genesis-settings-v1',
  match: 'genesis-match-v1',
} as const

const hasStorage = () => typeof window !== 'undefined' && !!window.localStorage

export function load<T>(key: string): T | null {
  if (!hasStorage()) return null
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch { return null }
}

export function save(key: string, value: unknown) {
  if (!hasStorage()) return
  try { localStorage.setItem(key, JSON.stringify(value)) } catch (e) { console.warn('Sauvegarde impossible', e) }
}

export function remove(key: string) {
  if (hasStorage()) localStorage.removeItem(key)
}

export function downloadJson(filename: string, data: unknown) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
