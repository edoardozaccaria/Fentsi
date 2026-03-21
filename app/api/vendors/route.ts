/**
 * POST /api/vendors
 *
 * Searches Foursquare Places for real vendors near a given lat/lng.
 * Called server-side from /api/generate-plan so the API key stays private.
 *
 * POST body: { lat, lng, categories, radiusMeters }
 */

import { NextRequest, NextResponse } from 'next/server'
import { VendorSuggestion } from '@/types/event'
import { validateVendorSearch } from '@/lib/validations'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

// ── Category → Foursquare search query ───────────────────────────────────────
const CATEGORY_QUERIES: Record<string, string> = {
  venue:           'wedding venue event hall',
  catering:        'catering banquet service',
  photography:     'wedding photographer',
  video:           'wedding videographer',
  flowers_decor:   'florist wedding flowers',
  music:           'wedding DJ music entertainment',
  wedding_cake:    'wedding cake bakery',
  wedding_planner: 'wedding planner event coordinator',
  transport:       'wedding car limousine',
  entertainment:   'entertainment photo booth',
  lighting:        'event lighting',
}

// ── Map Foursquare price (1–4) to readable string ────────────────────────────
function mapPrice(price?: number): string {
  switch (price) {
    case 1: return '\u20AC'
    case 2: return '\u20AC\u20AC'
    case 3: return '\u20AC\u20AC\u20AC'
    case 4: return '\u20AC\u20AC\u20AC\u20AC'
    default: return '\u20AC\u20AC'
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
  apiKey: string
): Promise<VendorSuggestion[]> {
  const params = new URLSearchParams({
    query,
    ll: `${lat},${lng}`,
    radius: String(Math.min(radiusMeters, 100000)),
    limit: '5',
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

    // Run all category searches in parallel (max 15 concurrent)
    const results = await Promise.allSettled(
      categories.slice(0, 15).map((cat: string) => {
        const query = CATEGORY_QUERIES[cat] ?? cat
        return searchCategory(cat, query, lat, lng, radiusMeters, apiKey)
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
    })
  } catch (err) {
    console.error('Vendors route error:', err)
    return NextResponse.json({ error: 'Failed to search vendors' }, { status: 500 })
  }
}
