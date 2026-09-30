import api from '../lib/axios'
import type { LoginPayload, RegisterPayload, WorkerRegisterPayload, TokenResponse, User } from '../types'

export const authApi = {
  login: (payload: LoginPayload) =>
    api.post<TokenResponse>('/auth/login', payload).then((r) => r.data),

  register: (payload: RegisterPayload) =>
    api.post<TokenResponse>('/auth/register', payload).then((r) => r.data),

  registerWorker: (payload: WorkerRegisterPayload) =>
    api.post<TokenResponse>('/auth/register-worker', payload).then((r) => r.data),

  getMe: () => api.get<User>('/users/me').then((r) => r.data),

  forgotPassword: (email: string) =>
    api.post('/auth/forgot-password', { email }).then((r) => r.data),

  resetPassword: (token: string, new_password: string) =>
    api.post('/auth/reset-password', { token, new_password }).then((r) => r.data),
}
