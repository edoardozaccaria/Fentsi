/**
 * Auth API functions for the Fentsi backend.
 */

import { apiFetch, setAccessToken } from './api-client'

// ── Types ────────────────────────────────────────────────────────────────────

export interface AuthUser {
  id: string
  email: string
  full_name: string
  avatar_url: string | null
  plan: 'free' | 'pro' | 'agency'
  ai_credits: number
  is_verified: boolean
  created_at: string
  updated_at: string
  event_plans?: number
  coordination_orders?: number
}

interface LoginResponse {
  accessToken: string
  user: AuthUser
}

interface RegisterResponse {
  user: AuthUser
  verificationToken?: string
}

// ── Auth API calls ───────────────────────────────────────────────────────────

export async function login(email: string, password: string): Promise<LoginResponse> {
  const data = await apiFetch<LoginResponse>('/auth/login', {
    method: 'POST',
    body: { email, password },
    noAuth: true,
  })
  setAccessToken(data.accessToken)
  return data
}

export async function register(
  email: string,
  password: string,
  full_name: string
): Promise<RegisterResponse> {
  return apiFetch<RegisterResponse>('/auth/register', {
    method: 'POST',
    body: { email, password, full_name },
    noAuth: true,
  })
}

export async function logout(): Promise<void> {
  try {
    await apiFetch('/auth/logout', { method: 'POST' })
  } finally {
    setAccessToken(null)
  }
}

export async function refreshToken(): Promise<string | null> {
  try {
    const data = await apiFetch<{ accessToken: string }>('/auth/refresh', {
      method: 'POST',
      noAuth: true,
    })
    setAccessToken(data.accessToken)
    return data.accessToken
  } catch {
    setAccessToken(null)
    return null
  }
}

export async function getMe(): Promise<AuthUser> {
  return apiFetch<AuthUser>('/auth/me')
}

export async function forgotPassword(email: string): Promise<void> {
  await apiFetch('/auth/forgot-password', {
    method: 'POST',
    body: { email },
    noAuth: true,
  })
}

export async function resetPassword(token: string, password: string): Promise<void> {
  await apiFetch('/auth/reset-password', {
    method: 'POST',
    body: { token, password },
    noAuth: true,
  })
}

export async function verifyEmail(token: string): Promise<void> {
  await apiFetch('/auth/verify-email', {
    method: 'POST',
    body: { token },
    noAuth: true,
  })
}
