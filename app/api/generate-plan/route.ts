/**
 * POST /api/generate-plan
 *
 * Pipeline:
 * 1. Receive OnboardingData from wizard
 * 2. If lat/lng available → fetch real vendors from Google Places (/api/vendors)
 * 3. Pass real vendors to Claude → generate personalised event plan
 * 4. Save to Supabase (if configured)
 * 5. Return { plan, eventId }
 */

import { NextRequest, NextResponse } from 'next/server'
import { generateEventPlan, getMockPlan } from '@/lib/ai'
import { createServerSupabase } from '@/lib/supabase'
import { OnboardingData, VendorSuggestion } from '@/types/event'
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

// ── Fetch real vendors from Google Places via our /api/vendors route ───────────
async function fetchRealVendors(
  data: OnboardingData,
  baseUrl: string
): Promise<Record<string, VendorSuggestion[]>> {
  if (!data.locationLat || !data.locationLng) return {}
  if (!process.env.FOURSQUARE_API_KEY) return {}

  // Build category list: always include venue + selected services
  const categories = Array.from(
    new Set(['venue', ...data.services.map((s: string) => SERVICE_TO_CATEGORY[s]).filter(Boolean)])
  )

  try {
    const res = await fetch(`${baseUrl}/api/vendors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lat: data.locationLat,
        lng: data.locationLng,
        categories,
        eventType: data.eventType,
        style: data.styles[0],
        budget: data.budget,
        radiusMeters: 40000, // 40km radius
      }),
    })

    if (!res.ok) return {}
    const json = await res.json()
    return json.vendorsByCategory ?? {}
  } catch (err) {
    console.error('Vendor fetch error:', err)
    return {}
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

    // Step 1: Fetch real local vendors (parallel with AI, but we need them first)
    let realVendors: Record<string, VendorSuggestion[]> = {}
    const hasLocation = !!(data.locationLat && data.locationLng)

    if (hasLocation && process.env.FOURSQUARE_API_KEY) {
      console.log(`[generate-plan] Fetching real vendors near ${data.region} (${data.locationLat}, ${data.locationLng})`)
      realVendors = await fetchRealVendors(data, baseUrl)
      console.log(`[generate-plan] Found real vendors in ${Object.keys(realVendors).length} categories`)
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
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      try {
        const supabase = createServerSupabase()
        const { data: event, error } = await supabase
          .from('events')
          .insert({
            data,
            plan,
            status: 'completed',
          })
          .select('id')
          .single()

        if (!error && event) {
          eventId = event.id
          console.log(`[generate-plan] Event saved to Supabase: ${eventId}`)
        } else if (error) {
          console.error('[generate-plan] Supabase insert error:', error.message)
        }
      } catch (err) {
        console.error('[generate-plan] Supabase connection error:', err)
        // Non-fatal — continue without persisting
      }
    }

    return NextResponse.json({
      plan,
      eventId,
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
    return NextResponse.json({ error: 'Failed to generate plan' }, { status: 500 })
  }
}
