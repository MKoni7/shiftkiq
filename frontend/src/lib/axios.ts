import axios from 'axios'
import { useAuthStore } from '../store/authStore'

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error.response?.status === 401) {
      const { token } = useAuthStore.getState()
      if (token) {
        // Only redirect if user was actually logged in (stale token)
        useAuthStore.getState().logout()
        const publicPaths = ['/', '/about', '/team', '/pricing', '/contact', '/privacy', '/login', '/register', '/forgot-password', '/reset-password']
        if (!publicPaths.includes(window.location.pathname)) {
          window.location.href = '/login'
        }
      }
    }
    return Promise.reject(error)
  },
)

export default api
