import { NextRequest, NextResponse } from 'next/server'
import { getStripe, PLANS, PlanType } from '@/lib/stripe'
import { validateCheckoutRequest } from '@/lib/validations'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    // Rate limit: 10 checkout attempts per hour per IP
    const ip = getClientIp(req)
    const rateCheck = checkRateLimit(`checkout:${ip}`, { maxRequests: 10, windowSeconds: 3600 })
    if (!rateCheck.allowed) {
      return NextResponse.json({ error: 'Too many checkout attempts. Please wait.' }, { status: 429 })
    }

    if (!process.env.STRIPE_SECRET_KEY) {
      return NextResponse.json({ error: 'Payment system not configured' }, { status: 503 })
    }

    // Parse and validate input
    let rawBody: unknown
    try {
      rawBody = await req.json()
    } catch {
      return NextResponse.json({ error: 'Invalid JSON in request body' }, { status: 400 })
    }

    const validation = validateCheckoutRequest(rawBody)
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 })
    }

    const { planType, email } = validation.data
    const plan = PLANS[planType as PlanType]

    if (!plan || !plan.priceId) {
      return NextResponse.json({ error: 'Invalid plan selected' }, { status: 400 })
    }

    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL ??
      process.env.NEXTAUTH_URL ??
      `https://${req.headers.get('host')}`

    // Use 'payment' mode for one-time purchases, 'subscription' for recurring
    const mode = plan.oneTime ? 'payment' : 'subscription'

    const session = await getStripe().checkout.sessions.create({
      mode,
      payment_method_types: ['card'],
      customer_email: email,
      line_items: [{ price: plan.priceId, quantity: 1 }],
      success_url: `${appUrl}/dashboard?success=true`,
      cancel_url: `${appUrl}/dashboard?canceled=true`,
      metadata: { planType },
    })

    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('Stripe checkout error:', error)
    return NextResponse.json({ error: 'Checkout failed. Please try again.' }, { status: 500 })
  }
}
