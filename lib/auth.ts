/**
 * Authentication helpers for Fentsi.
 * Uses Supabase Auth with PKCE flow for security.
 */

'use client'

import { getSupabase } from '@/lib/supabase'
import type { User, AuthError } from '@supabase/supabase-js'

export interface AuthResult {
  success: boolean
  error?: string
  user?: User
}

// ── Sign up with email & password ───────────────────────────────────────────
export async function signUp(
  email: string,
  password: string,
  fullName: string
): Promise<AuthResult> {
  const supabase = getSupabase()

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${window.location.origin}/auth/callback`,
    },
  })

  if (error) return { success: false, error: formatAuthError(error) }
  if (!data.user) return { success: false, error: 'Registration failed. Please try again.' }

  return { success: true, user: data.user }
}

// ── Sign in with email & password ───────────────────────────────────────────
export async function signIn(
  email: string,
  password: string
): Promise<AuthResult> {
  const supabase = getSupabase()

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) return { success: false, error: formatAuthError(error) }
  if (!data.user) return { success: false, error: 'Sign in failed. Please try again.' }

  return { success: true, user: data.user }
}

// ── Sign in with OAuth (Google, GitHub, etc.) ───────────────────────────────
export async function signInWithOAuth(provider: 'google' | 'github') {
  const supabase = getSupabase()

  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
    },
  })

  if (error) return { success: false, error: formatAuthError(error) }
  return { success: true }
}

// ── Sign out ────────────────────────────────────────────────────────────────
export async function signOut(): Promise<void> {
  const supabase = getSupabase()
  await supabase.auth.signOut()
}

// ── Reset password ──────────────────────────────────────────────────────────
export async function resetPassword(email: string): Promise<AuthResult> {
  const supabase = getSupabase()

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/auth/reset-password`,
  })

  if (error) return { success: false, error: formatAuthError(error) }
  return { success: true }
}

// ── Update password ─────────────────────────────────────────────────────────
export async function updatePassword(newPassword: string): Promise<AuthResult> {
  const supabase = getSupabase()

  const { error } = await supabase.auth.updateUser({ password: newPassword })

  if (error) return { success: false, error: formatAuthError(error) }
  return { success: true }
}

// ── Get current session ─────────────────────────────────────────────────────
export async function getCurrentUser(): Promise<User | null> {
  const supabase = getSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  return user
}

// ── Format auth errors into user-friendly messages ──────────────────────────
function formatAuthError(error: AuthError): string {
  switch (error.message) {
    case 'Invalid login credentials':
      return 'Invalid email or password. Please try again.'
    case 'Email not confirmed':
      return 'Please check your email and confirm your account first.'
    case 'User already registered':
      return 'An account with this email already exists. Try signing in instead.'
    case 'Password should be at least 6 characters':
      return 'Password must be at least 6 characters long.'
    case 'Email rate limit exceeded':
      return 'Too many attempts. Please wait a few minutes before trying again.'
    default:
      return error.message || 'An error occurred. Please try again.'
  }
}
