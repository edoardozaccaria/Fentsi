import { createClient } from '@supabase/supabase-js'

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not configured`)
  return value
}

// Lazy — not instantiated at module level (would crash Next.js build without env vars)
export function getSupabase() {
  return createClient(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY')
  )
}

// Server-side client with service role (for API routes)
export function createServerSupabase() {
  return createClient(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

// ─── SQL schema (run once in Supabase SQL editor) ─────────────────────────────
//
// CREATE TABLE public.events (
//   id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
//   user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
//   data JSONB NOT NULL,
//   plan JSONB,
//   status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'planning', 'completed')),
//   created_at TIMESTAMPTZ DEFAULT NOW(),
//   updated_at TIMESTAMPTZ DEFAULT NOW()
// );
//
// ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
//
// CREATE POLICY "Users can view own events" ON public.events
//   FOR SELECT USING (auth.uid() = user_id OR user_id IS NULL);
//
// CREATE POLICY "Anyone can insert events" ON public.events
//   FOR INSERT WITH CHECK (true);
//
// CREATE POLICY "Users can update own events" ON public.events
//   FOR UPDATE USING (auth.uid() = user_id OR user_id IS NULL);
//
// ─── Profiles table for SaaS users ────────────────────────────────────────────
//
// CREATE TABLE public.profiles (
//   id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
//   email TEXT,
//   full_name TEXT,
//   company TEXT,
//   role TEXT DEFAULT 'user' CHECK (role IN ('user', 'planner', 'venue', 'admin')),
//   stripe_customer_id TEXT,
//   subscription_status TEXT DEFAULT 'free',
//   subscription_tier TEXT DEFAULT 'free',
//   events_count INTEGER DEFAULT 0,
//   created_at TIMESTAMPTZ DEFAULT NOW()
// );
