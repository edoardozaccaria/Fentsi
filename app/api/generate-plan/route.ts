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
import { validateOnboardingData } from '@/lib/validations'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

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

// ── Fetch real vendors from /api/vendors route (Google Places or Foursquare) ──
async function fetchRealVendors(
  data: { locationLat: number | null; locationLng: number | null; services: string[]; eventType?: string | null; styles?: string[]; budget?: number; guestsCount?: number },
  baseUrl: string
): Promise<Record<string, VendorSuggestion[]>> {
  if (!data.locationLat || !data.locationLng) return {}
  const hasVendorApi = !!(process.env.GOOGLE_PLACES_API_KEY || process.env.FOURSQUARE_API_KEY)
  if (!hasVendorApi) return {}

  const categories = Array.from(
    new Set(['venue', ...data.services.map((s) => SERVICE_TO_CATEGORY[s]).filter(Boolean)])
  )

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15000) // 15s timeout

  try {
    const res = await fetch(`${baseUrl}/api/vendors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lat:         data.locationLat,
        lng:         data.locationLng,
        categories,
        eventType:   data.eventType,
        style:       data.styles?.[0] ?? '',      // primary style drives search keywords
        budget:      data.budget,
        guestsCount: data.guestsCount,
        radiusMeters: 40000,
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

// ── Route handler ─────────────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    // Rate limit: 5 plan generations per hour per IP
    const ip = getClientIp(req)
    const rateCheck = checkRateLimit(`generate-plan:${ip}`, { maxRequests: 5, windowSeconds: 3600 })
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait before generating another plan.' },
        {
          status: 429,
          headers: { 'Retry-After': String(Math.ceil((rateCheck.resetAt - Date.now()) / 1000)) },
        }
      )
    }

    // Parse and validate input
    let rawBody: unknown
    try {
      rawBody = await req.json()
    } catch {
      return NextResponse.json({ error: 'Invalid JSON in request body' }, { status: 400 })
    }

    const validation = validateOnboardingData(rawBody)
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 })
    }

    const data = validation.data

    // Determine base URL for internal API calls
    const baseUrl =
      process.env.NEXTAUTH_URL ??
      (req.headers.get('origin') || `https://${req.headers.get('host')}`)

    // Step 1: Fetch real local vendors
    let realVendors: Record<string, VendorSuggestion[]> = {}
    const hasLocation = !!(data.locationLat && data.locationLng)

    const hasVendorApi = !!(process.env.GOOGLE_PLACES_API_KEY || process.env.FOURSQUARE_API_KEY)
    if (hasLocation && hasVendorApi) {
      const source = process.env.GOOGLE_PLACES_API_KEY ? 'Google Places' : 'Foursquare'
      console.log(`[generate-plan] Fetching vendors via ${source} near ${data.region}`)
      realVendors = await fetchRealVendors(data, baseUrl)
      console.log(`[generate-plan] Found vendors in ${Object.keys(realVendors).length} categories`)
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

        // Try to get current user to link the event
        let userId: string | null = null
        try {
          const user = await getServerUser()
          userId = user?.id ?? null
        } catch {
          // No auth session — event will be anonymous
        }

        const { data: event, error } = await supabase
          .from('events')
          .insert({
            user_id: userId,
            data: data as unknown as Record<string, unknown>,
            plan: plan as unknown as Record<string, unknown>,
            status: 'completed' as const,
          } as never)
          .select('id')
          .single()

        if (!error && event) {
          eventId = (event as { id: string }).id
          console.log(`[generate-plan] Event saved: ${eventId} (user: ${userId ?? 'anonymous'})`)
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
      meta: {
        vendorsFromFoursquare: plan.vendorsFromGooglePlaces ?? false,
        vendorCategoriesSearched: Object.keys(realVendors).length,
        locationPinned: hasLocation,
      },
    })
  } catch (error) {
    console.error('[generate-plan] Fatal error:', error)
    return NextResponse.json({ error: 'Failed to generate plan. Please try again.' }, { status: 500 })
  }
}
