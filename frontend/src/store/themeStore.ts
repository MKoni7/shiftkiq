import { create } from 'zustand'

export type ThemePreference = 'system' | 'light' | 'dark'

/** Raw string in localStorage; the inline script in index.html reads the same key before first paint. */
const STORAGE_KEY = 'shiftkiq-theme'
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')

function readPreference(): ThemePreference {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    if (v === 'light' || v === 'dark' || v === 'system') return v
  } catch { /* storage blocked */ }
  // Light until every page is on semantic tokens; dark/system are opt-in from Profile > Settings.
  return 'light'
}

/** Sets data-theme on <html>; "system" resolves to light/dark from prefers-color-scheme. */
function applyTheme(pref: ThemePreference) {
  const dark = pref === 'dark' || (pref === 'system' && darkQuery.matches)
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
}

interface ThemeState {
  preference: ThemePreference
  setPreference: (pref: ThemePreference) => void
}

export const useThemeStore = create<ThemeState>((set) => ({
  preference: readPreference(),
  setPreference: (preference) => {
    try { localStorage.setItem(STORAGE_KEY, preference) } catch { /* storage blocked */ }
    applyTheme(preference)
    set({ preference })
  },
}))

// Apply once on load, then follow OS changes while the preference is "system".
applyTheme(useThemeStore.getState().preference)
darkQuery.addEventListener('change', () => {
  if (useThemeStore.getState().preference === 'system') applyTheme('system')
})
