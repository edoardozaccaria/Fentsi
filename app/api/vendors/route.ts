/**
 * /api/vendors
 *
 * Searches Google Places (New API) for real vendors near a given lat/lng.
 * Called server-side from /api/generate-plan so the API key stays private.
 *
 * POST body: { lat, lng, categories, eventType, style, budget, radiusMeters }
 */

import { NextRequest, NextResponse } from 'next/server'
import { VendorSuggestion } from '@/types/event'

export const dynamic = 'force-dynamic'

// ── Category → Google Places text query template ─────────────────────────────
const CATEGORY_QUERIES: Record<string, string> = {
  venue:           'wedding venue event hall',
  catering:        'catering company banquet',
  photography:     'wedding photographer',
  video:           'wedding videographer cinematographer',
  flowers_decor:   'florist wedding flowers decor',
  music:           'wedding DJ live band music entertainment',
  wedding_cake:    'wedding cake bakery patisserie',
  wedding_planner: 'wedding planner event coordinator',
  transport:       'wedding car limousine transport luxury',
  entertainment:   'wedding entertainment photo booth',
  lighting:        'event lighting decoration',
}

// ── Map Google price level to readable string ─────────────────────────────────
function mapPriceLevel(level?: string): string {
  switch (level) {
    case 'PRICE_LEVEL_INEXPENSIVE':  return '€'
    case 'PRICE_LEVEL_MODERATE':     return '€€'
    case 'PRICE_LEVEL_EXPENSIVE':    return '€€€'
    case 'PRICE_LEVEL_VERY_EXPENSIVE': return '€€€€'
    default: return '€€'
  }
}

// ── Build Google Places photo URL from photo resource name ───────────────────
function buildPhotoUrl(photoName: string, apiKey: string): string {
  return `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=800&key=${apiKey}`
}

// ── Search one category via Google Places Text Search (New) ──────────────────
async function searchCategory(
  category: string,
  query: string,
  lat: number,
  lng: number,
  radiusMeters: number,
  apiKey: string
): Promise<VendorSuggestion[]> {
  const body = {
    textQuery: query,
    languageCode: 'en',
    maxResultCount: 5,
    locationBias: {
      circle: {
        center: { latitude: lat, longitude: lng },
        radius: radiusMeters,
      },
    },
  }

  const fields = [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.rating',
    'places.userRatingCount',
    'places.websiteUri',
    'places.internationalPhoneNumber',
    'places.priceLevel',
    'places.editorialSummary',
    'places.photos',
    'places.googleMapsUri',
  ].join(',')

  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': fields,
    },
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    console.error(`Google Places error for ${category}:`, await res.text())
    return []
  }

  const json = await res.json()
  const places = json.places ?? []

  return places.map((p: Record<string, unknown>) => {
    const photos = p.photos as { name: string }[] | undefined
    return {
      name:          (p.displayName as { text: string })?.text ?? 'Unknown',
      category:      category.charAt(0).toUpperCase() + category.slice(1).replace('_', ' '),
      description:   (p.editorialSummary as { text: string })?.text ?? `${category} service in ${(p.formattedAddress as string)?.split(',').slice(-2).join(',').trim()}`,
      priceRange:    mapPriceLevel(p.priceLevel as string),
      rating:        (p.rating as number) ?? 4.5,
      reviewCount:   (p.userRatingCount as number) ?? 0,
      tags:          [category, 'verified', 'local'],
      googlePlaceId: p.id as string,
      address:       p.formattedAddress as string,
      phone:         p.internationalPhoneNumber as string | undefined,
      website:       p.websiteUri as string | undefined,
      googleMapsUri: p.googleMapsUri as string | undefined,
      photoUrl:      photos?.[0] ? buildPhotoUrl(photos[0].name, apiKey) : undefined,
    } as VendorSuggestion
  })
}

// ── Route handler ─────────────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    const { lat, lng, categories, eventType, radiusMeters = 40000 } = await req.json()

    const apiKey = process.env.GOOGLE_PLACES_API_KEY
    if (!apiKey) {
      return NextResponse.json({ error: 'Google Places API key not configured' }, { status: 503 })
    }

    if (!lat || !lng || !categories?.length) {
      return NextResponse.json({ error: 'lat, lng, and categories are required' }, { status: 400 })
    }

    // Run all category searches in parallel
    const results = await Promise.allSettled(
      categories.map((cat: string) => {
        const baseQuery = CATEGORY_QUERIES[cat] ?? cat
        const query = `${baseQuery} near ${lat},${lng}`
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

    return NextResponse.json({ vendorsByCategory, totalFound: Object.values(vendorsByCategory).flat().length })
  } catch (err) {
    console.error('Vendors route error:', err)
    return NextResponse.json({ error: 'Failed to search vendors' }, { status: 500 })
  }
}
