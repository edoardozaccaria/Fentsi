'use client'

import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react'
import { getSupabase } from '@/lib/supabase'
import type { User, Session } from '@supabase/supabase-js'

interface AuthContextType {
  user: User | null
  session: Session | null
  loading: boolean
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  loading: true,
  refreshUser: async () => {},
})

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  const refreshUser = useCallback(async () => {
    try {
      const supabase = getSupabase()
      const { data: { session: s } } = await supabase.auth.getSession()
      setSession(s)
      setUser(s?.user ?? null)
    } catch {
      setUser(null)
      setSession(null)
    }
  }, [])

  useEffect(() => {
    let mounted = true

    // Initial session check
    const init = async () => {
      try {
        const supabase = getSupabase()
        const { data: { session: s } } = await supabase.auth.getSession()
        if (mounted) {
          setSession(s)
          setUser(s?.user ?? null)
        }
      } catch {
        // Supabase not configured — proceed without auth
      } finally {
        if (mounted) setLoading(false)
      }
    }
    init()

    // Listen for auth state changes
    let subscription: { unsubscribe: () => void } | undefined
    try {
      const supabase = getSupabase()
      const { data } = supabase.auth.onAuthStateChange((_event, s) => {
        if (mounted) {
          setSession(s)
          setUser(s?.user ?? null)
          setLoading(false)
        }
      })
      subscription = data.subscription
    } catch {
      // Supabase not configured
      if (mounted) setLoading(false)
    }

    return () => {
      mounted = false
      subscription?.unsubscribe()
    }
  }, [])

  return (
    <AuthContext.Provider value={{ user, session, loading, refreshUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
