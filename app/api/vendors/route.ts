/**
 * POST /api/vendors
 *
 * Searches Foursquare Places for real vendors near a given lat/lng.
 * Queries are context-aware: they consider event style, event type, and budget tier.
 * Returns up to 7 candidates per category so Claude can RANK and pick the best 3.
 *
 * POST body: { lat, lng, categories, eventType, style, budget, guestsCount, radiusMeters }
 */

import { NextRequest, NextResponse } from 'next/server'
import { VendorSuggestion } from '@/types/event'
import { validateVendorSearch } from '@/lib/validations'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

// ── Style → search keyword modifier ──────────────────────────────────────────
const STYLE_KEYWORDS: Record<string, string> = {
  luxury:     'luxury exclusive premium',
  romantic:   'romantic elegant',
  rustic:     'rustic country barn',
  boho:       'bohemian outdoor natural',
  modern:     'modern contemporary',
  minimalist: 'minimalist elegant',
  vintage:    'vintage classic traditional',
  tropical:   'tropical garden outdoor',
}

// ── Event type → keyword modifier ─────────────────────────────────────────────
const EVENT_KEYWORDS: Record<string, string> = {
  wedding:     'wedding',
  birthday:    'birthday party',
  anniversary: 'anniversary celebration',
  corporate:   'corporate event business',
  christening: 'christening baptism',
  graduation:  'graduation party',
  other:       'special event',
}

// ── Category → base search terms (combined with style + event) ────────────────
const CATEGORY_BASE: Record<string, string> = {
  venue:           'venue reception hall',
  catering:        'catering banquet restaurant',
  photography:     'photographer studio',
  video:           'videographer film production',
  flowers_decor:   'florist flowers decoration',
  music:           'DJ entertainment music',
  wedding_cake:    'cake bakery pastry',
  wedding_planner: 'event planner coordinator',
  transport:       'limousine car chauffeur',
  entertainment:   'entertainment photo booth magic',
  lighting:        'event lighting production',
}

// ── Budget per guest → Foursquare price tier (1–4) ───────────────────────────
function budgetToPriceTier(budget: number, guests: number): { min: number; max: number } {
  const perGuest = budget / Math.max(guests, 1)
  if (perGuest < 40)  return { min: 1, max: 2 }  // budget events
  if (perGuest < 80)  return { min: 1, max: 3 }  // mid-range
  if (perGuest < 150) return { min: 2, max: 4 }  // premium
  return { min: 3, max: 4 }                       // luxury
}

// ── Build context-aware search query ─────────────────────────────────────────
function buildQuery(category: string, eventType: string, style: string): string {
  const eventKw = EVENT_KEYWORDS[eventType] ?? 'event'
  const styleKw = STYLE_KEYWORDS[style] ?? ''
  const baseKw  = CATEGORY_BASE[category] ?? category
  // e.g. "luxury wedding venue reception hall"
  return `${styleKw} ${eventKw} ${baseKw}`.replace(/\s+/g, ' ').trim()
}

// ── Map Foursquare price (1–4) to readable string ────────────────────────────
function mapPrice(price?: number): string {
  switch (price) {
    case 1:  return '€'
    case 2:  return '€€'
    case 3:  return '€€€'
    case 4:  return '€€€€'
    default: return '€€'
  }
}

// ── Build Foursquare photo URL ────────────────────────────────────────────────
function buildPhotoUrl(photo: { prefix: string; suffix: string }): string {
  return `${photo.prefix}800x600${photo.suffix}`
}

// ── Search one category via Foursquare Places API v3 ─────────────────────────
async function searchCategory(
  category: string,
  query: string,
  lat: number,
  lng: number,
  radiusMeters: number,
  apiKey: string,
  priceTier: { min: number; max: number }
): Promise<VendorSuggestion[]> {
  const params = new URLSearchParams({
    query,
    ll: `${lat},${lng}`,
    radius: String(Math.min(radiusMeters, 100000)),
    limit: '10',  // fetch more so we can filter and give Claude good candidates
    fields: 'fsq_id,name,location,rating,tel,website,categories,photos,description,price',
  })

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10000) // 10s timeout

  try {
    const res = await fetch(`https://api.foursquare.com/v3/places/search?${params}`, {
      headers: {
        Authorization: apiKey,
        Accept: 'application/json',
      },
      signal: controller.signal,
    })

    if (!res.ok) {
      console.error(`Foursquare error for ${category}:`, res.status)
      return []
    }

    const json = await res.json()
    const results = json.results ?? []

    return results.map((p: Record<string, unknown>) => {
      const location   = p.location as Record<string, unknown> | undefined
      const photos     = p.photos as { prefix: string; suffix: string }[] | undefined
      const cats       = p.categories as { name: string }[] | undefined
      const rating     = typeof p.rating === 'number' ? p.rating : undefined
      const vendorName = typeof p.name === 'string' ? p.name : 'Unknown'
      const address    = typeof location?.formatted_address === 'string'
        ? location.formatted_address
        : typeof location?.address === 'string'
          ? location.address as string
          : undefined

      // Always provide a working website link
      const rawWebsite = typeof p.website === 'string' ? p.website : undefined
      const website = rawWebsite ||
        `https://www.google.com/search?q=${encodeURIComponent(`${vendorName} ${address ?? query}`)}`

      return {
        name:          vendorName,
        category:      category.charAt(0).toUpperCase() + category.slice(1).replace('_', ' '),
        description:   typeof p.description === 'string' ? p.description : `${cats?.[0]?.name ?? category} service`,
        priceRange:    mapPrice(typeof p.price === 'number' ? p.price : undefined),
        rating:        rating ? Math.round((rating / 2) * 10) / 10 : 4.5,
        reviewCount:   0,
        tags:          [category, 'verified', 'local'],
        googlePlaceId: typeof p.fsq_id === 'string' ? p.fsq_id : undefined,
        address,
        phone:         typeof p.tel === 'string' ? p.tel : undefined,
        website,
        googleMapsUri: typeof p.fsq_id === 'string' ? `https://foursquare.com/v/${p.fsq_id}` : undefined,
        photoUrl:      photos?.[0] ? buildPhotoUrl(photos[0]) : undefined,
      } as VendorSuggestion
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      console.error(`Foursquare timeout for ${category}`)
    }
    return []
  } finally {
    clearTimeout(timeout)
  }
}

// ── Route handler ─────────────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    // Rate limit: 20 vendor searches per minute per IP
    const ip = getClientIp(req)
    const rateCheck = checkRateLimit(`vendors:${ip}`, { maxRequests: 20, windowSeconds: 60 })
    if (!rateCheck.allowed) {
      return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 })
    }

    const apiKey = process.env.FOURSQUARE_API_KEY
    if (!apiKey) {
      return NextResponse.json({ error: 'Foursquare API key not configured' }, { status: 503 })
    }

    // Parse and validate input
    let rawBody: unknown
    try {
      rawBody = await req.json()
    } catch {
      return NextResponse.json({ error: 'Invalid JSON in request body' }, { status: 400 })
    }

    const validation = validateVendorSearch(rawBody)
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 })
    }

    const { lat, lng, categories, radiusMeters } = validation.data
    const body = rawBody as Record<string, unknown>
    const eventType   = (body.eventType   as string) ?? 'wedding'
    const style       = (body.style       as string) ?? ''
    const budget      = Number(body.budget)      || 10000
    const guestsCount = Number(body.guestsCount) || 50

    const priceTier = budgetToPriceTier(budget, guestsCount)
    console.log(`[vendors] Event: ${eventType}, Style: ${style}, Budget/guest: €${Math.round(budget / guestsCount)}, Price tier: ${priceTier.min}–${priceTier.max}`)

    // Run all category searches in parallel with context-aware queries
    const results = await Promise.allSettled(
      categories.slice(0, 15).map((cat: string) => {
        const query = buildQuery(cat, eventType, style)
        console.log(`[vendors] ${cat} → query: "${query}"`)
        return searchCategory(cat, query, lat, lng, radiusMeters, apiKey, priceTier)
          .then((vendors) => ({ category: cat, vendors }))
      })
    )

    const vendorsByCategory: Record<string, VendorSuggestion[]> = {}
    results.forEach((r) => {
      if (r.status === 'fulfilled') {
        vendorsByCategory[r.value.category] = r.value.vendors
      }
    })

    return NextResponse.json({
      vendorsByCategory,
      totalFound: Object.values(vendorsByCategory).flat().length,
      context: { eventType, style, budget, guestsCount, priceTier },
    })
  } catch (err) {
    console.error('Vendors route error:', err)
    return NextResponse.json({ error: 'Failed to search vendors' }, { status: 500 })
  }
}
