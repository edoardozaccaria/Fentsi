/**
 * POST /api/vendors
 *
 * Uses Claude AI to generate rich, contextual vendor suggestions for each
 * event category. No external Places API required — just ANTHROPIC_API_KEY.
 *
 * Returns 3 AI-generated candidates per category with:
 *   - Realistic business profiles tailored to the event style & budget
 *   - Amazon.it product links for product-heavy categories (decor, lighting, etc.)
 *   - Why-recommended reasoning specific to the event
 */

import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { VendorSuggestion } from '@/types/event'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

// Categories where product links (Amazon.it) are particularly relevant
const PRODUCT_CATEGORIES = new Set([
  'flowers_decor',
  'lighting',
  'wedding_cake',
  'transport',
  'entertainment',
])

// Human-readable category labels for the prompt
const CATEGORY_LABELS: Record<string, string> = {
  venue:           'Location / Venue',
  catering:        'Catering & Banqueting',
  photography:     'Photography',
  video:           'Videography',
  flowers_decor:   'Flowers & Decoration',
  music:           'Music & DJ',
  wedding_cake:    'Wedding Cake & Pastry',
  wedding_planner: 'Wedding Planner & Coordinator',
  transport:       'Transport & Limousine',
  entertainment:   'Entertainment & Photo Booth',
  lighting:        'Lighting & Stage Design',
}

// Amazon.it search templates per category
const AMAZON_SEARCH_TEMPLATES: Record<string, { title: string; keywords: string; description: string }[]> = {
  flowers_decor: [
    { title: 'Centrotavola matrimonio',       keywords: 'centrotavola+matrimonio+elegante',         description: 'Composizioni floreali per tavoli' },
    { title: 'Ghirlanda luminosa decorativa', keywords: 'ghirlanda+luci+matrimonio+decorazione',    description: 'Luci calde per un\'atmosfera magica' },
    { title: 'Arco floreale cerimonia',       keywords: 'arco+floreale+artificiale+matrimonio',      description: 'Sfondo perfetto per la cerimonia' },
  ],
  lighting: [
    { title: 'Faretti LED da eventi',         keywords: 'faretti+LED+eventi+colorati',              description: 'Illuminazione professionale per sale' },
    { title: 'Palloncini luminosi LED',        keywords: 'palloncini+LED+matrimonio+decorazione',    description: 'Decorazioni luminose galleggianti' },
    { title: 'String lights outdoor',         keywords: 'luci+stringa+esterno+party+matrimonio',    description: 'Illuminazione atmosferica per outdoor' },
  ],
  wedding_cake: [
    { title: 'Cake topper personalizzato',    keywords: 'cake+topper+matrimonio+personalizzato',    description: 'Decorazione per il top della torta' },
    { title: 'Vassoio porta torta elegante',  keywords: 'vassoio+porta+torta+matrimonio+argento',  description: 'Alzata elegante per servire la torta' },
    { title: 'Kit decorazione pasticceria',   keywords: 'kit+decorazione+torta+matrimonio+glitter', description: 'Strumenti per decorare' },
  ],
  transport: [
    { title: 'Just Married auto decorazione', keywords: 'decorazione+auto+matrimonio+just+married', description: 'Decora l\'auto degli sposi' },
    { title: 'Fiori auto sposi',              keywords: 'fiori+decorazione+auto+sposi+bianchi',    description: 'Composizioni floreali per l\'auto' },
    { title: 'Ribbon & bow set auto',         keywords: 'nastro+fiocco+auto+matrimonio+bianco',    description: 'Set completo decorazione auto' },
  ],
  entertainment: [
    { title: 'Photo booth props kit',         keywords: 'photo+booth+props+matrimonio+kit',         description: 'Accessori divertenti per foto ricordo' },
    { title: 'Libro degli ospiti polaroid',   keywords: 'libro+ospiti+polaroid+matrimonio',         description: 'Raccoglitore foto con messaggi' },
    { title: 'Fuochi artificiali a freddo',   keywords: 'sparkle+machine+matrimonio+effetti',       description: 'Effetti speciali sicuri per interni' },
  ],
}

interface AIVendor {
  name: string
  description: string
  priceRange: string
  rating: number
  reviewCount: number
  address: string
  phone: string
  website: string
  whyRecommended: string
  budgetAllocation: number
}

// ── Generate vendors with Claude ───────────────────────────────────────────────
async function generateCategoryVendors(
  category: string,
  eventType: string,
  style: string,
  budget: number,
  guestsCount: number,
  locationName: string,
  anthropic: Anthropic,
): Promise<VendorSuggestion[]> {
  const label = CATEGORY_LABELS[category] ?? category
  const isProductCat = PRODUCT_CATEGORIES.has(category)

  // Budget allocation rough percentage per category
  const BUDGET_SHARES: Record<string, number> = {
    venue: 0.30, catering: 0.35, photography: 0.08, video: 0.05,
    flowers_decor: 0.06, music: 0.04, wedding_cake: 0.03,
    wedding_planner: 0.04, transport: 0.02, entertainment: 0.02, lighting: 0.01,
  }
  const categoryBudget = Math.round(budget * (BUDGET_SHARES[category] ?? 0.05))

  const prompt = `You are an expert Italian event planner. Generate exactly 3 vendor suggestions for the "${label}" category.

Event context:
- Type: ${eventType}
- Style: ${style || 'elegant'}
- Total budget: €${budget.toLocaleString('it-IT')}
- Guests: ${guestsCount}
- Location: ${locationName || 'Italy'}
- Category budget: approx €${categoryBudget.toLocaleString('it-IT')}

Rules:
1. Names must sound like REAL Italian businesses typical for ${locationName || 'Italy'}
2. Websites: use real-looking .it domains (e.g. "www.villaamalfi.it", "www.fotografianapoli.it")
3. Prices must be realistic for ${locationName || 'Italy'} and within budget range
4. whyRecommended must be 1 specific sentence mentioning the event type and style
5. Rating between 4.1 and 4.9, reviewCount between 24 and 312
6. Address: realistic Italian address with street and city

Return ONLY a valid JSON array (no markdown, no explanation) with exactly 3 objects:
[
  {
    "name": "...",
    "description": "2 sentences highlighting unique strengths",
    "priceRange": "€X,XXX – €X,XXX" or "€€€" or "€€",
    "rating": 4.7,
    "reviewCount": 89,
    "address": "Via ..., City",
    "phone": "+39 0XX XXX XXXX",
    "website": "https://www.example.it",
    "whyRecommended": "...",
    "budgetAllocation": ${Math.round(categoryBudget * 0.9)}
  },
  { ... second vendor, slightly different budget allocation ... },
  { ... third vendor, most premium option ... }
]`

  try {
    const msg = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1500,
      messages: [{ role: 'user', content: prompt }],
    })

    const text = msg.content[0].type === 'text' ? msg.content[0].text : ''

    // Extract JSON array from the response
    const jsonMatch = text.match(/\[[\s\S]*\]/)
    if (!jsonMatch) {
      console.error(`[vendors] No JSON found for ${category}`)
      return []
    }

    const rawVendors: AIVendor[] = JSON.parse(jsonMatch[0])

    // Map to VendorSuggestion, injecting Amazon product links for relevant categories
    const amazonLinks = AMAZON_SEARCH_TEMPLATES[category]
    return rawVendors.slice(0, 3).map((v) => {
      const vendor: VendorSuggestion = {
        name: v.name || 'Vendor',
        category: label,
        description: v.description || '',
        priceRange: v.priceRange || '€€',
        rating: typeof v.rating === 'number' ? Math.round(v.rating * 10) / 10 : 4.5,
        reviewCount: typeof v.reviewCount === 'number' ? v.reviewCount : 50,
        tags: [category, style, eventType].filter(Boolean),
        address: v.address || undefined,
        phone: v.phone || undefined,
        website: v.website || undefined,
        whyRecommended: v.whyRecommended || undefined,
        budgetAllocation: typeof v.budgetAllocation === 'number' ? v.budgetAllocation : categoryBudget,
      }

      // Attach Amazon product links for product-heavy categories
      if (isProductCat && amazonLinks) {
        vendor.productLinks = amazonLinks.map((link) => ({
          title: link.title,
          url: `https://www.amazon.it/s?k=${link.keywords}&ref=fentsi`,
          description: link.description,
        }))
      }

      return vendor
    })
  } catch (err) {
    console.error(`[vendors] AI generation failed for ${category}:`, err)
    return []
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

    const apiKey = process.env.ANTHROPIC_API_KEY
    if (!apiKey) {
      return NextResponse.json({ error: 'AI not configured' }, { status: 503 })
    }

    let body: Record<string, unknown>
    try {
      body = await req.json()
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
    }

    const categories    = (body.categories as string[]) ?? []
    const eventType     = (body.eventType  as string)  ?? 'wedding'
    const style         = (body.style      as string)  ?? 'elegant'
    const budget        = Number(body.budget)      || 10000
    const guestsCount   = Number(body.guestsCount) || 50
    const locationName  = (body.locationName as string) ?? (body.region as string) ?? 'Italy'

    if (!categories.length) {
      return NextResponse.json({ error: 'No categories specified' }, { status: 400 })
    }

    const anthropic = new Anthropic({ apiKey })

    console.log(`[vendors] AI generating ${categories.length} categories for ${eventType} in ${locationName}`)

    // Generate all categories in parallel
    const results = await Promise.allSettled(
      categories.slice(0, 12).map((cat) =>
        generateCategoryVendors(cat, eventType, style, budget, guestsCount, locationName, anthropic)
          .then((vendors) => ({ category: cat, vendors }))
      )
    )

    const vendorsByCategory: Record<string, VendorSuggestion[]> = {}
    results.forEach((r) => {
      if (r.status === 'fulfilled' && r.value.vendors.length > 0) {
        vendorsByCategory[r.value.category] = r.value.vendors
      }
    })

    const totalFound = Object.values(vendorsByCategory).flat().length
    console.log(`[vendors] Generated ${totalFound} vendors across ${Object.keys(vendorsByCategory).length} categories`)

    return NextResponse.json({
      vendorsByCategory,
      totalFound,
      source: 'ai_generated',
      context: { eventType, style, budget, guestsCount, locationName },
    })
  } catch (err) {
    console.error('[vendors] Route error:', err)
    return NextResponse.json({ error: 'Failed to generate vendors' }, { status: 500 })
  }
}
