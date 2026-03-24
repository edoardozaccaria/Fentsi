/**
 * /api/vendors
 *
 * Searches Foursquare Places for real vendors near a given lat/lng.
 * Called server-side from /api/generate-plan so the API key stays private.
 *
 * POST body: { lat, lng, categories, eventType, radiusMeters }
 */

import { NextRequest, NextResponse } from 'next/server'
import { VendorSuggestion } from '@/types/event'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { VendorSearchSchema } from '@/lib/validation'

export const dynamic = 'force-dynamic'

// Rate limit: 20 vendor searches per IP per 10 minutes
const RATE_LIMIT = { limit: 20, windowSeconds: 600 }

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
    case 1: return '€'
    case 2: return '€€'
    case 3: return '€€€'
    case 4: return '€€€€'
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
  apiKey: string
): Promise<VendorSuggestion[]> {
  const params = new URLSearchParams({
    query,
    ll: `${lat},${lng}`,
    radius: String(Math.min(radiusMeters, 100000)),
    limit: '5',
    fields: 'fsq_id,name,location,rating,tel,website,categories,photos,description,price',
  })

  const res = await fetch(`https://api.foursquare.com/v3/places/search?${params}`, {
    headers: {
      Authorization: apiKey,
      Accept: 'application/json',
    },
  })

  if (!res.ok) {
    console.error(`Foursquare error for ${category}:`, await res.text())
    return []
  }

  const json = await res.json()
  const results = json.results ?? []

  return results.map((p: Record<string, unknown>) => {
    const location   = p.location as Record<string, unknown> | undefined
    const photos     = p.photos as { prefix: string; suffix: string }[] | undefined
    const cats       = p.categories as { name: string }[] | undefined
    const rating     = typeof p.rating === 'number' ? p.rating : undefined
    const vendorName = (p.name as string) ?? 'Unknown'
    const address    = (location?.formatted_address ?? location?.address) as string | undefined

    // Always provide a working website link: Foursquare website first, fallback to Google search
    const website =
      (p.website as string | undefined) ||
      `https://www.google.com/search?q=${encodeURIComponent(`${vendorName} ${address ?? query}`)}`

    return {
      name:          vendorName,
      category:      category.charAt(0).toUpperCase() + category.slice(1).replace('_', ' '),
      description:   (p.description as string) ?? `${cats?.[0]?.name ?? category} service`,
      priceRange:    mapPrice(p.price as number | undefined),
      // Foursquare rates out of 10 → convert to /5 scale
      rating:        rating ? Math.round((rating / 2) * 10) / 10 : 4.5,
      reviewCount:   0,
      tags:          [category, 'verified', 'local'],
      googlePlaceId: p.fsq_id as string,
      address,
      phone:         p.tel as string | undefined,
      website,
      googleMapsUri: `https://foursquare.com/v/${p.fsq_id}`,
      photoUrl:      photos?.[0] ? buildPhotoUrl(photos[0]) : undefined,
    } as VendorSuggestion
  })
}

// ── Route handler ─────────────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers)
  const rl = rateLimit(`vendors:${ip}`, RATE_LIMIT)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } }
    )
  }

  try {
    const parseResult = VendorSearchSchema.safeParse(await req.json())
    if (!parseResult.success) {
      return NextResponse.json({ error: 'Invalid input', details: parseResult.error.flatten().fieldErrors }, { status: 400 })
    }
    const { lat, lng, categories, radiusMeters } = parseResult.data

    const apiKey = process.env.FOURSQUARE_API_KEY
    if (!apiKey) {
      return NextResponse.json({ error: 'Foursquare API key not configured' }, { status: 503 })
    }

    // Run all category searches in parallel
    const results = await Promise.allSettled(
      categories.map((cat: string) => {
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
