/**
 * POST /api/checkout/booking
 *
 * Creates a Stripe one-time payment session for the Fentsi Coordination Package.
 * The user pays €99 and Fentsi's team handles all vendor negotiation/booking.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getStripe } from '@/lib/stripe'
import { validateBookingRequest } from '@/lib/validations'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const COORDINATION_FEE_CENTS = 9900 // €99.00

export async function POST(req: NextRequest) {
  try {
    // Rate limit: 5 booking attempts per hour per IP
    const ip = getClientIp(req)
    const rateCheck = checkRateLimit(`booking:${ip}`, { maxRequests: 5, windowSeconds: 3600 })
    if (!rateCheck.allowed) {
      return NextResponse.json({ error: 'Too many attempts. Please wait.' }, { status: 429 })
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

    const validation = validateBookingRequest(rawBody)
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 })
    }

    const { vendors, eventTitle, email, name, message } = validation.data

    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL ??
      process.env.NEXTAUTH_URL ??
      `https://${req.headers.get('host')}`

    const vendorList = vendors
      .map((v) => `${v.category}: ${v.name}`)
      .join(', ')

    const session = await getStripe().checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      customer_email: email,
      line_items: [
        {
          price_data: {
            currency: 'eur',
            unit_amount: COORDINATION_FEE_CENTS,
            product_data: {
              name: 'Fentsi Coordination Package',
              description: `Gestione completa prenotazioni per: ${vendorList.slice(0, 200)}`,
              images: [],
            },
          },
          quantity: 1,
        },
      ],
      metadata: {
        eventTitle: eventTitle.slice(0, 500),
        customerName: name.slice(0, 200),
        customerEmail: email,
        vendorCount: String(vendors.length),
        vendorList: vendorList.slice(0, 500),
        message: message.slice(0, 500),
      },
      success_url: `${appUrl}/dashboard?booking=success`,
      cancel_url:  `${appUrl}/dashboard?booking=canceled`,
    })

    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('[checkout/booking] Stripe error:', error)
    return NextResponse.json({ error: 'Checkout failed. Please try again.' }, { status: 500 })
  }
}
