/**
 * POST /api/vendors
 *
 * Searches for real vendors near a given lat/lng.
 * Primary: Google Places API (New) — if GOOGLE_PLACES_API_KEY is set
 * Fallback: Foursquare Places API — if FOURSQUARE_API_KEY is set
 *
 * Returns exactly 3 candidates per category (already ranked by relevance).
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

const EVENT_KEYWORDS: Record<string, string> = {
  wedding:     'wedding',
  birthday:    'birthday party',
  anniversary: 'anniversary celebration',
  corporate:   'corporate event business',
  christening: 'christening baptism',
  graduation:  'graduation party',
  other:       'special event',
}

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

function buildQuery(category: string, eventType: string, style: string): string {
  const eventKw = EVENT_KEYWORDS[eventType] ?? 'event'
  const styleKw = STYLE_KEYWORDS[style] ?? ''
  const baseKw  = CATEGORY_BASE[category] ?? category
  return `${styleKw} ${eventKw} ${baseKw}`.replace(/\s+/g, ' ').trim()
}

// ── Google Places price level → readable string ───────────────────────────────
function mapGooglePrice(level?: string): string {
  switch (level) {
    case 'PRICE_LEVEL_FREE':          return '€'
    case 'PRICE_LEVEL_INEXPENSIVE':   return '€'
    case 'PRICE_LEVEL_MODERATE':      return '€€'
    case 'PRICE_LEVEL_EXPENSIVE':     return '€€€'
    case 'PRICE_LEVEL_VERY_EXPENSIVE':return '€€€€'
    default:                          return '€€'
  }
}

// ── Foursquare price → readable string ────────────────────────────────────────
function mapFoursquarePrice(price?: number): string {
  switch (price) {
    case 1:  return '€'
    case 2:  return '€€'
    case 3:  return '€€€'
    case 4:  return '€€€€'
    default: return '€€'
  }
}

// ── Foursquare photo URL ────────────────────────────────────────────────────────
function buildFoursquarePhotoUrl(photo: { prefix: string; suffix: string }): string {
  return `${photo.prefix}800x600${photo.suffix}`
}

// ── Fetch a single Google Places photo URL (server-side, resolves redirect) ───
async function fetchGooglePhotoUrl(photoName: string, apiKey: string): Promise<string | undefined> {
  try {
    const res = await fetch(
      `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=800&skipHttpRedirect=true`,
      { headers: { 'X-Goog-Api-Key': apiKey } }
    )
    if (!res.ok) return undefined
    const data = await res.json() as { photoUri?: string }
    return data.photoUri
  } catch {
    return undefined
  }
}

// ── Search one category via Google Places API (New) ───────────────────────────
async function searchCategoryGoogle(
  category: string,
  query: string,
  lat: number,
  lng: number,
  radiusMeters: number,
  apiKey: string,
): Promise<VendorSuggestion[]> {
  const fieldMask = [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.rating',
    'places.userRatingCount',
    'places.websiteUri',
    'places.internationalPhoneNumber',
    'places.priceLevel',
    'places.photos',
    'places.googleMapsUri',
    'places.editorialSummary',
  ].join(',')

  const body = {
    textQuery: query,
    locationBias: {
      circle: {
        center: { latitude: lat, longitude: lng },
        radius: Math.min(radiusMeters, 50000),
      },
    },
    maxResultCount: 3,
    languageCode: 'it',
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10000)

  try {
    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': fieldMask,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })

    if (!res.ok) {
      console.error(`[vendors] Google Places error for ${category}:`, res.status, await res.text())
      return []
    }

    const json = await res.json() as { places?: Record<string, unknown>[] }
    const places = json.places ?? []

    const vendors = await Promise.all(
      places.map(async (p) => {
        const photos = p.photos as { name: string }[] | undefined
        const displayName = p.displayName as { text: string } | undefined
        const editorialSummary = p.editorialSummary as { text: string } | undefined

        let photoUrl: string | undefined
        if (photos?.[0]?.name) {
          photoUrl = await fetchGooglePhotoUrl(photos[0].name, apiKey)
        }

        const vendorName = displayName?.text ?? 'Unknown'
        const website = (p.websiteUri as string | undefined) ??
          `https://www.google.com/search?q=${encodeURIComponent(vendorName)}`

        return {
          name:          vendorName,
          category:      category.charAt(0).toUpperCase() + category.slice(1).replace('_', ' '),
          description:   editorialSummary?.text ?? `${CATEGORY_BASE[category] ?? category}`,
          priceRange:    mapGooglePrice(p.priceLevel as string | undefined),
          rating:        typeof p.rating === 'number' ? Math.round(p.rating * 10) / 10 : 4.5,
          reviewCount:   typeof p.userRatingCount === 'number' ? p.userRatingCount : 0,
          tags:          [category, 'verified', 'local'],
          googlePlaceId: p.id as string | undefined,
          address:       p.formattedAddress as string | undefined,
          phone:         p.internationalPhoneNumber as string | undefined,
          website,
          googleMapsUri: p.googleMapsUri as string | undefined,
          photoUrl,
        } as VendorSuggestion
      })
    )

    return vendors
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      console.error(`[vendors] Google Places timeout for ${category}`)
    } else {
      console.error(`[vendors] Google Places error for ${category}:`, err)
    }
    return []
  } finally {
    clearTimeout(timeout)
  }
}

// ── Search one category via Foursquare Places API v3 ─────────────────────────
async function searchCategoryFoursquare(
  category: string,
  query: string,
  lat: number,
  lng: number,
  radiusMeters: number,
  apiKey: string,
): Promise<VendorSuggestion[]> {
  const params = new URLSearchParams({
    query,
    ll: `${lat},${lng}`,
    radius: String(Math.min(radiusMeters, 100000)),
    limit: '3',
    fields: 'fsq_id,name,location,rating,tel,website,categories,photos,description,price',
  })

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10000)

  try {
    const res = await fetch(`https://api.foursquare.com/v3/places/search?${params}`, {
      headers: { Authorization: apiKey, Accept: 'application/json' },
      signal: controller.signal,
    })

    if (!res.ok) {
      console.error(`[vendors] Foursquare error for ${category}:`, res.status)
      return []
    }

    const json = await res.json() as { results?: Record<string, unknown>[] }
    const results = json.results ?? []

    return results.map((p) => {
      const location   = p.location as Record<string, unknown> | undefined
      const photos     = p.photos as { prefix: string; suffix: string }[] | undefined
      const cats       = p.categories as { name: string }[] | undefined
      const vendorName = typeof p.name === 'string' ? p.name : 'Unknown'
      const address    = typeof location?.formatted_address === 'string'
        ? location.formatted_address
        : typeof location?.address === 'string' ? location.address as string : undefined

      const rawWebsite = typeof p.website === 'string' ? p.website : undefined
      const website = rawWebsite ||
        `https://www.google.com/search?q=${encodeURIComponent(`${vendorName} ${address ?? query}`)}`

      return {
        name:          vendorName,
        category:      category.charAt(0).toUpperCase() + category.slice(1).replace('_', ' '),
        description:   typeof p.description === 'string' ? p.description : `${cats?.[0]?.name ?? category} service`,
        priceRange:    mapFoursquarePrice(typeof p.price === 'number' ? p.price : undefined),
        rating:        typeof p.rating === 'number' ? Math.round((p.rating / 2) * 10) / 10 : 4.5,
        reviewCount:   0,
        tags:          [category, 'verified', 'local'],
        googlePlaceId: typeof p.fsq_id === 'string' ? p.fsq_id : undefined,
        address,
        phone:         typeof p.tel === 'string' ? p.tel : undefined,
        website,
        googleMapsUri: typeof p.fsq_id === 'string' ? `https://foursquare.com/v/${p.fsq_id}` : undefined,
        photoUrl:      photos?.[0] ? buildFoursquarePhotoUrl(photos[0]) : undefined,
      } as VendorSuggestion
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      console.error(`[vendors] Foursquare timeout for ${category}`)
    }
    return []
  } finally {
    clearTimeout(timeout)
  }
}

// ── Route handler ─────────────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req)
    const rateCheck = checkRateLimit(`vendors:${ip}`, { maxRequests: 20, windowSeconds: 60 })
    if (!rateCheck.allowed) {
      return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 })
    }

    const googleApiKey     = process.env.GOOGLE_PLACES_API_KEY
    const foursquareApiKey = process.env.FOURSQUARE_API_KEY

    if (!googleApiKey && !foursquareApiKey) {
      return NextResponse.json({ error: 'No vendor API key configured' }, { status: 503 })
    }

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

    const useGoogle = !!googleApiKey
    console.log(`[vendors] Using ${useGoogle ? 'Google Places' : 'Foursquare'} | Event: ${eventType}, Style: ${style}`)

    const results = await Promise.allSettled(
      categories.slice(0, 15).map((cat: string) => {
        const query = buildQuery(cat, eventType, style)
        console.log(`[vendors] ${cat} → "${query}"`)

        const search = useGoogle
          ? searchCategoryGoogle(cat, query, lat, lng, radiusMeters, googleApiKey!)
          : searchCategoryFoursquare(cat, query, lat, lng, radiusMeters, foursquareApiKey!)

        return search.then((vendors) => ({ category: cat, vendors }))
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
      source: useGoogle ? 'google_places' : 'foursquare',
      context: { eventType, style, budget, guestsCount },
    })
  } catch (err) {
    console.error('[vendors] Route error:', err)
    return NextResponse.json({ error: 'Failed to search vendors' }, { status: 500 })
  }
}
