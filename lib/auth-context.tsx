'use client'

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { getAccessToken, setAccessToken } from './api-client'
import {
  AuthUser,
  login as apiLogin,
  register as apiRegister,
  logout as apiLogout,
  getMe,
  refreshToken,
} from './auth'

// ── Context types ────────────────────────────────────────────────────────────

interface AuthState {
  user: AuthUser | null
  isLoading: boolean
  isAuthenticated: boolean
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string, fullName: string) => Promise<void>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

// ── Provider ─────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  // On mount, try to restore session from stored token or refresh cookie
  useEffect(() => {
    async function init() {
      const token = getAccessToken()
      if (token) {
        try {
          const me = await getMe()
          setUser(me)
        } catch {
          // Token expired — try refresh
          const newToken = await refreshToken()
          if (newToken) {
            try {
              const me = await getMe()
              setUser(me)
            } catch {
              setAccessToken(null)
            }
          }
        }
      } else {
        // No stored token — try refresh cookie
        const newToken = await refreshToken()
        if (newToken) {
          try {
            const me = await getMe()
            setUser(me)
          } catch {
            setAccessToken(null)
          }
        }
      }
      setIsLoading(false)
    }
    init()
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const { user: u } = await apiLogin(email, password)
    setUser(u)
  }, [])

  const register = useCallback(
    async (email: string, password: string, fullName: string) => {
      await apiRegister(email, password, fullName)
      // Auto-login after registration
      const { user: u } = await apiLogin(email, password)
      setUser(u)
    },
    []
  )

  const logout = useCallback(async () => {
    await apiLogout()
    setUser(null)
  }, [])

  const refreshUser = useCallback(async () => {
    try {
      const me = await getMe()
      setUser(me)
    } catch {
      setUser(null)
      setAccessToken(null)
    }
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// ── Hook ─────────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>')
  return ctx
}
