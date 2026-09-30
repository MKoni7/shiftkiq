import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User, TokenResponse } from '../types'
import api from '../lib/axios'

interface AuthStore {
  user: User | null
  token: string | null
  // Impersonation: stores admin session while acting as another user
  adminToken: string | null
  adminUser: User | null
  isImpersonating: boolean
  setAuth: (token: string, user: User) => void
  logout: () => void
  fetchMe: () => Promise<void>
  startImpersonation: (token: string, targetUser: User) => void
  exitImpersonation: () => void
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      adminToken: null,
      adminUser: null,
      isImpersonating: false,

      setAuth: (token, user) => {
        set({ token, user })
      },

      logout: () => {
        set({ user: null, token: null, adminToken: null, adminUser: null, isImpersonating: false })
      },

      fetchMe: async () => {
        try {
          const { data } = await api.get<User>('/users/me')
          set({ user: data })
        } catch {
          set({ user: null, token: null })
        }
      },

      startImpersonation: (token, targetUser) => {
        const { token: currentToken, user: currentUser } = get()
        set({
          adminToken: currentToken,
          adminUser: currentUser,
          token,
          user: targetUser,
          isImpersonating: true,
        })
      },

      exitImpersonation: () => {
        const { adminToken, adminUser } = get()
        set({
          token: adminToken,
          user: adminUser,
          adminToken: null,
          adminUser: null,
          isImpersonating: false,
        })
      },
    }),
    {
      name: 'worksync-auth',
      partialize: (state) => ({
        token: state.token,
        user: state.user,
        adminToken: state.adminToken,
        adminUser: state.adminUser,
        isImpersonating: state.isImpersonating,
      }),
    },
  ),
)
