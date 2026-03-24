import Stripe from 'stripe'

// Lazy — not instantiated at module level (would crash Next.js build without env vars)
let _stripe: Stripe | null = null

export function getStripe() {
  if (_stripe) return _stripe
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) throw new Error('STRIPE_SECRET_KEY is not configured')
  _stripe = new Stripe(key, { apiVersion: '2024-06-20' })
  return _stripe
}

export const PLANS = {
  single: {
    name: 'Single Event',
    price: 4.99,
    priceId: process.env.STRIPE_SINGLE_PRICE_ID || 'price_single',
    features: [
      '1 piano AI completo',
      'Fornitori reali Foursquare',
      '3 opzioni per categoria',
      'Filtro budget e stile',
      'Export PDF del piano',
    ],
    eventsLimit: 1,
    oneTime: true,
    // API cost per event: ~€0.07 → margin ~€4.92 (98%)
  },
  pro: {
    name: 'Pro',
    price: 29,
    priceId: process.env.STRIPE_PRO_PRICE_ID || 'price_pro',
    features: [
      'Fino a 30 piani/mese',
      'Fornitori premium filtrati per budget',
      'Richiesta preventivi illimitata',
      'Export PDF del piano',
      'Supporto prioritario via email',
    ],
    eventsLimit: 30,
    oneTime: false,
    // API cost: max 30 × €0.09 = €2.70/mese → margin ~€26.30 (91%)
  },
  agency: {
    name: 'Agency',
    price: 249,
    priceId: process.env.STRIPE_AGENCY_PRICE_ID || 'price_agency',
    features: [
      'Piani illimitati (fair use 200/mese)',
      'Multi-utente fino a 10 seats',
      'White-label (logo e dominio custom)',
      'API access per integrazioni',
      'Dashboard analytics avanzata',
      'Account manager dedicato',
      'SLA 99.9% uptime',
    ],
    eventsLimit: 200,
    oneTime: false,
    // API cost: max 200 × €0.09 = €18/mese → margin ~€231 (93%)
  },
} as const

// ── One-time add-on products ───────────────────────────────────────────────────
export const ONE_TIME_PRODUCTS = {
  coordination: {
    name: 'Pacchetto Coordinamento',
    price: 99,
    priceId: process.env.STRIPE_COORDINATION_PRICE_ID || 'price_coordination',
    // API cost: ~€0.07 (Claude) + ~€1.64 (Stripe 1.4%+€0.25 on €99) = ~€1.71 → margin ~€97.29 (98%)
    description: 'Il team Fentsi gestisce trattative, contratti e conferme con tutti i fornitori selezionati',
  },
} as const

export type PlanType = keyof typeof PLANS
