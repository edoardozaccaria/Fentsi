/**
 * POST /api/generate-plan
 *
 * Pipeline:
 * 1. Validate & sanitize OnboardingData from wizard
 * 2. Rate limit by IP (5 plans per hour)
 * 3. If lat/lng available → fetch real vendors from Foursquare (/api/vendors)
 * 4. Pass real vendors to Claude → generate personalised event plan
 * 5. Save to Supabase (if configured), linking to authenticated user
 * 6. Return { plan, eventId }
 */

import { NextRequest, NextResponse } from 'next/server'
import { generateEventPlan, getMockPlan } from '@/lib/ai'
import { createServerSupabase } from '@/lib/supabase'
import { getServerUser } from '@/lib/supabase-server'
import { VendorSuggestion } from '@/types/event'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { OnboardingDataSchema } from '@/lib/validation'
import { ZodError } from 'zod'

export const dynamic = 'force-dynamic'

// Rate limit: 5 plan generations per IP per 10 minutes
const RATE_LIMIT = { limit: 5, windowSeconds: 600 }

// ── Categories to search based on selected services ───────────────────────────
const SERVICE_TO_CATEGORY: Record<string, string> = {
  catering:        'catering',
  photography:     'photography',
  video:           'video',
  dj_music:        'music',
  flowers_decor:   'flowers_decor',
  wedding_cake:    'wedding_cake',
  wedding_planner: 'wedding_planner',
  transport:       'transport',
  entertainment:   'entertainment',
  lighting:        'lighting',
}

// ── Fetch AI-generated vendors from /api/vendors route ────────────────────────
async function fetchRealVendors(
  data: { locationLat: number | null; locationLng: number | null; region?: string | null; services: string[]; eventType?: string | null; styles?: string[]; budget?: number; guestsCount?: number },
  baseUrl: string
): Promise<Record<string, VendorSuggestion[]>> {
  if (!process.env.ANTHROPIC_API_KEY) return {}

  const categories = Array.from(
    new Set(['venue', ...data.services.map((s: string) => SERVICE_TO_CATEGORY[s]).filter(Boolean)])
  )

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 50000) // 50s for AI generation

  try {
    const res = await fetch(`${baseUrl}/api/vendors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categories,
        eventType:    data.eventType,
        style:        data.styles?.[0] ?? '',
        budget:       data.budget,
        guestsCount:  data.guestsCount,
        locationName: data.region ?? 'Italy',
      }),
      signal: controller.signal,
    })

    if (!res.ok) return {}
    const json = await res.json()
    return json.vendorsByCategory ?? {}
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      console.error('[generate-plan] Vendor fetch timed out')
    } else {
      console.error('[generate-plan] Vendor fetch error:', err)
    }
    return {}
  } finally {
    clearTimeout(timeout)
  }
}

// ── Save generated plan to relational tables ──────────────────────────────────
async function savePlanToSupabase(
  supabase: ReturnType<typeof createServerSupabase>,
  eventId: string,
  userId: string | null,
  data: import('@/types/event').OnboardingData,
  plan: import('@/types/event').EventPlan,
): Promise<string | null> {
  try {
    const count = data.guestsCount
    const guestsTier =
      count < 30  ? 'intimate' :
      count < 80  ? 'small' :
      count < 150 ? 'medium' :
      count < 300 ? 'large' : 'grand'

    // 1. Insert plan row
    const { data: planRow, error: planErr } = await supabase
      .from('plans')
      .insert({
        event_id:        eventId,
        user_id:         userId,
        event_type:      data.eventType ?? 'other',
        total_budget_eur: data.budget,
        guests_count:    data.guestsCount,
        guests_tier:     guestsTier,
        status:          'generated',
      } as never)
      .select('id')
      .single()

    if (planErr || !planRow) {
      console.error('[generate-plan] plans insert error:', planErr?.message)
      return null
    }
    const planId = (planRow as { id: string }).id

    // 2. Insert plan_allocations from budgetBreakdown
    const breakdown = plan.budgetBreakdown
    const allocationRows = Object.entries(breakdown)
      .filter(([, amount]) => amount > 0)
      .map(([category, amount]) => ({
        plan_id:    planId,
        category,
        percent:    Math.round((amount / data.budget) * 100),
        amount_eur: amount,
      }))

    if (allocationRows.length > 0) {
      const { error: allocErr } = await supabase
        .from('plan_allocations')
        .insert(allocationRows as never)
      if (allocErr) console.error('[generate-plan] plan_allocations error:', allocErr.message)
    }

    // 3. Insert plan_choices
    const { error: choicesErr } = await supabase
      .from('plan_choices')
      .insert({
        plan_id:         planId,
        venue_style:     data.styles[0] ?? null,
        catering_styles: data.services.filter(s => ['catering', 'wedding_cake'].includes(s)),
        decor_mood:      data.styles[0] ?? null,
        extras:          data.priorities,
      } as never)
    if (choicesErr) console.error('[generate-plan] plan_choices error:', choicesErr.message)

    // 4. Upsert vendors + insert vendor_matches
    for (const [index, vendor] of plan.vendors.slice(0, 15).entries()) {
      const { data: vendorRow, error: vendorErr } = await supabase
        .from('vendors')
        .upsert(
          {
            name:         vendor.name,
            category:     vendor.category,
            description:  vendor.description,
            city:         data.region ?? null,
            country:      'IT',
            address:      vendor.address ?? null,
            phone:        vendor.phone ?? null,
            website:      vendor.website ?? null,
            price_range:  vendor.priceRange?.includes('€') ? vendor.priceRange.trim() : '€€',
            rating:       vendor.rating ?? null,
            review_count: vendor.reviewCount ?? null,
            is_partner:   false,
            is_active:    true,
          } as never,
          { onConflict: 'name,city' as string, ignoreDuplicates: false }
        )
        .select('id')
        .single()

      if (vendorErr || !vendorRow) {
        console.error('[generate-plan] vendor upsert error:', vendorErr?.message)
        continue
      }

      const vendorId = (vendorRow as { id: string }).id

      const { error: matchErr } = await supabase
        .from('vendor_matches')
        .insert({
          plan_id:        planId,
          vendor_id:      vendorId,
          rank:           plan.vendors.length - index,
          reason:         vendor.whyRecommended ?? null,
          direct_partner: false,
        } as never)
      if (matchErr) console.error('[generate-plan] vendor_matches error:', matchErr.message)
    }

    return planId
  } catch (err) {
    console.error('[generate-plan] savePlanToSupabase unexpected error:', err)
    return null
  }
}

// ── Route handler ─────────────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  // ── Rate limiting ────────────────────────────────────────────────────────
  const ip = getClientIp(req.headers)
  const rl = rateLimit(`generate-plan:${ip}`, RATE_LIMIT)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please try again later.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
          'X-RateLimit-Limit': String(RATE_LIMIT.limit),
          'X-RateLimit-Remaining': '0',
        },
      }
    )
  }

  try {
    // ── Input validation (prevents prompt injection + malformed data) ───────
    const raw = await req.json()
    const parseResult = OnboardingDataSchema.safeParse(raw)
    if (!parseResult.success) {
      const errors = parseResult.error.flatten().fieldErrors
      return NextResponse.json({ error: 'Invalid input', details: errors }, { status: 400 })
    }
    const data = parseResult.data

    // Use env var only — never trust Host/Origin headers (SSRF protection)
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL
    if (!baseUrl) {
      console.error('[generate-plan] NEXT_PUBLIC_APP_URL not configured')
      return NextResponse.json({ error: 'Server misconfigured' }, { status: 500 })
    }

    // Step 1: Fetch real local vendors
    let realVendors: Record<string, VendorSuggestion[]> = {}
    const hasLocation = !!(data.locationLat && data.locationLng)

    if (process.env.ANTHROPIC_API_KEY) {
      console.log(`[generate-plan] Generating AI vendors for ${data.region ?? 'Italy'}`)
      realVendors = await fetchRealVendors(data, baseUrl)
      console.log(`[generate-plan] Generated vendors in ${Object.keys(realVendors).length} categories`)
    }

    // Step 2: Generate plan with Claude
    let plan
    if (process.env.ANTHROPIC_API_KEY) {
      plan = await generateEventPlan(data, realVendors)
    } else {
      console.warn('[generate-plan] No ANTHROPIC_API_KEY — using mock plan')
      plan = getMockPlan(data)
    }

    // Step 3: Save to Supabase
    let eventId = plan.id ?? crypto.randomUUID()
    let planId: string | null = null

    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      try {
        const supabase = createServerSupabase()

        let userId: string | null = null
        try {
          const user = await getServerUser()
          userId = user?.id ?? null
        } catch {
          // No auth session — anonymous event
        }

        const { data: event, error } = await supabase
          .from('events')
          .insert({
            user_id: userId,
            data:    data as unknown as Record<string, unknown>,
            plan:    plan as unknown as Record<string, unknown>,
            status:  'completed' as const,
          } as never)
          .select('id')
          .single()

        if (!error && event) {
          eventId = (event as { id: string }).id
          console.log(`[generate-plan] Event saved: ${eventId} (user: ${userId ?? 'anonymous'})`)

          // Save relational plan data and get planId
          planId = await savePlanToSupabase(supabase, eventId, userId, data, plan)
          if (planId) {
            console.log(`[generate-plan] Plan saved: ${planId}`)
          }
        } else if (error) {
          console.error('[generate-plan] Supabase insert error:', error.message)
        }
      } catch (err) {
        console.error('[generate-plan] Supabase connection error:', err)
      }
    }

    return NextResponse.json({
      plan,
      eventId,
      planId,
      meta: {
        vendorsFromFoursquare: plan.vendorsFromGooglePlaces ?? false,
        vendorCategoriesSearched: Object.keys(realVendors).length,
        locationPinned: hasLocation,
      },
    })
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: error.flatten().fieldErrors }, { status: 400 })
    }
    console.error('[generate-plan] Fatal error:', error)
    return NextResponse.json({ error: 'Failed to generate plan. Please try again.' }, { status: 500 })
  }
}
