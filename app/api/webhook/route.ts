/**
 * POST /api/webhook
 *
 * Stripe webhook receiver.
 * On checkout.session.completed → upgrades the user's plan in the Fastify backend
 * via the internal /upgrade-plan endpoint.
 *
 * Must be configured in the Stripe dashboard as:
 *   https://yourdomain.com/api/webhook
 * with event: checkout.session.completed
 */

import { NextRequest, NextResponse } from 'next/server'
import { getStripe } from '@/lib/stripe'
import type Stripe from 'stripe'

export const dynamic = 'force-dynamic'

// Maps Stripe planType metadata → Prisma plan value
const PLAN_MAP: Record<string, 'pro' | 'agency'> = {
  single: 'pro',
  pro: 'pro',
  agency: 'agency',
}

export async function POST(req: NextRequest) {
  const sig = req.headers.get('stripe-signature')
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET

  if (!sig || !webhookSecret) {
    return NextResponse.json(
      { error: 'Missing stripe-signature header or STRIPE_WEBHOOK_SECRET' },
      { status: 400 }
    )
  }

  // Stripe requires the raw body bytes for signature verification — use req.text()
  let event: Stripe.Event
  try {
    const rawBody = await req.text()
    event = getStripe().webhooks.constructEvent(rawBody, sig, webhookSecret)
  } catch (err) {
    console.error('[webhook] Stripe signature verification failed:', err)
    return NextResponse.json({ error: 'Invalid Stripe signature' }, { status: 400 })
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session

    const email = session.customer_email
    const planType = session.metadata?.planType
    const targetPlan = planType ? PLAN_MAP[planType] : undefined

    if (!email || !targetPlan) {
      // Not a plan-upgrade session (e.g. booking/coordination) — nothing to do
      return NextResponse.json({ received: true })
    }

    const internalSecret = process.env.INTERNAL_SECRET
    const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1'

    if (!internalSecret) {
      console.error('[webhook] INTERNAL_SECRET is not configured')
      // Return 500 so Stripe retries
      return NextResponse.json({ error: 'Internal configuration error' }, { status: 500 })
    }

    try {
      const res = await fetch(`${apiUrl}/internal/upgrade-plan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Secret': internalSecret,
        },
        body: JSON.stringify({ email, plan: targetPlan }),
      })

      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        console.error('[webhook] upgrade-plan failed:', body)
        // Application-level error (e.g. user not found) — return 200 to avoid Stripe retries
        return NextResponse.json({ received: true, warning: 'Plan upgrade failed' })
      }

      console.log(`[webhook] Plan upgraded: ${email} → ${targetPlan}`)
    } catch (err) {
      console.error('[webhook] Could not reach internal API:', err)
      // Network error — return 500 so Stripe retries
      return NextResponse.json({ error: 'Internal API unreachable' }, { status: 500 })
    }
  }

  return NextResponse.json({ received: true })
}
