-- supabase/migrations/005_plans_schema.sql
-- Run in Supabase SQL Editor after 001_initial_schema.sql

-- ── Alter vendors table: add columns the plan page needs ─────────────────────
ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS type          TEXT GENERATED ALWAYS AS (category) STORED,
  ADD COLUMN IF NOT EXISTS price_band    TEXT GENERATED ALWAYS AS (price_range) STORED,
  ADD COLUMN IF NOT EXISTS direct_partner BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS aggregator    BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS aggregator_source TEXT;

-- Back-fill is_partner → direct_partner for existing rows
UPDATE public.vendors SET direct_partner = is_partner WHERE direct_partner IS DISTINCT FROM is_partner;

-- Unique index for vendor upsert by name+city
CREATE UNIQUE INDEX IF NOT EXISTS idx_vendors_name_city ON public.vendors(name, city)
  WHERE city IS NOT NULL;

-- ── Plans table ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.plans (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id        UUID REFERENCES public.events(id) ON DELETE CASCADE,
  user_id         UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type      TEXT NOT NULL DEFAULT 'other',
  total_budget_eur NUMERIC,
  guests_count    INTEGER,
  guests_tier     TEXT,
  status          TEXT DEFAULT 'generated'
                  CHECK (status IN ('draft', 'generated', 'booked')),
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_plans_event_id ON public.plans(event_id);
CREATE INDEX IF NOT EXISTS idx_plans_user_id  ON public.plans(user_id);

ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
-- Anyone can read a plan by ID (anonymous UUIDs are unguessable)
CREATE POLICY "Anyone can read plans"     ON public.plans FOR SELECT USING (true);
CREATE POLICY "Anyone can insert plans"   ON public.plans FOR INSERT WITH CHECK (true);
CREATE POLICY "Owners can update plans"   ON public.plans FOR UPDATE
  USING (auth.uid() = user_id OR user_id IS NULL);

-- ── Plan allocations ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.plan_allocations (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  plan_id     UUID NOT NULL REFERENCES public.plans(id) ON DELETE CASCADE,
  category    TEXT NOT NULL,
  percent     NUMERIC,
  amount_eur  NUMERIC
);

ALTER TABLE public.plan_allocations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read plan_allocations" ON public.plan_allocations FOR SELECT USING (true);
CREATE POLICY "Anyone can insert plan_allocations" ON public.plan_allocations FOR INSERT WITH CHECK (true);

-- ── Plan choices ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.plan_choices (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  plan_id         UUID NOT NULL REFERENCES public.plans(id) ON DELETE CASCADE,
  venue_style     TEXT,
  catering_styles TEXT[],
  decor_mood      TEXT,
  extras          TEXT[]
);

ALTER TABLE public.plan_choices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read plan_choices"  ON public.plan_choices FOR SELECT USING (true);
CREATE POLICY "Anyone can insert plan_choices" ON public.plan_choices FOR INSERT WITH CHECK (true);

-- ── Plan brief assets ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.plan_brief_assets (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  plan_id     UUID NOT NULL REFERENCES public.plans(id) ON DELETE CASCADE,
  asset_type  TEXT CHECK (asset_type IN ('image', 'link', 'doc')),
  title       TEXT,
  url         TEXT NOT NULL
);

ALTER TABLE public.plan_brief_assets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read plan_brief_assets"  ON public.plan_brief_assets FOR SELECT USING (true);
CREATE POLICY "Anyone can insert plan_brief_assets" ON public.plan_brief_assets FOR INSERT WITH CHECK (true);

-- ── Vendor matches ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.vendor_matches (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  plan_id         UUID NOT NULL REFERENCES public.plans(id) ON DELETE CASCADE,
  vendor_id       UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  rank            INTEGER,
  reason          TEXT,
  direct_partner  BOOLEAN DEFAULT FALSE,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vendor_matches_plan_id ON public.vendor_matches(plan_id);

ALTER TABLE public.vendor_matches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read vendor_matches"  ON public.vendor_matches FOR SELECT USING (true);
CREATE POLICY "Anyone can insert vendor_matches" ON public.vendor_matches FOR INSERT WITH CHECK (true);
