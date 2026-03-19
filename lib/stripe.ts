import Stripe from 'stripe'

// Lazy — not instantiated at module level (would crash Next.js build without env vars)
export function getStripe() {
  return new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2024-06-20',
  })
}

export const PLANS = {
  free: {
    name: 'Free',
    price: 0,
    priceId: null,
    features: ['1 evento', 'Piano base AI', 'Suggerimenti fornitori'],
    eventsLimit: 1,
  },
  pro: {
    name: 'Pro',
    price: 29,
    priceId: process.env.STRIPE_PRO_PRICE_ID || 'price_pro',
    features: ['Eventi illimitati', 'Piano AI avanzato', 'Fornitori premium', 'Export PDF', 'Supporto prioritario'],
    eventsLimit: -1,
  },
  agency: {
    name: 'Agency',
    price: 99,
    priceId: process.env.STRIPE_AGENCY_PRICE_ID || 'price_agency',
    features: [
      'Tutto di Pro',
      'Multi-utente (5 seats)',
      'White-label',
      'API access',
      'Dashboard analytics',
      'Account manager dedicato',
    ],
    eventsLimit: -1,
  },
} as const

export type PlanType = keyof typeof PLANS
