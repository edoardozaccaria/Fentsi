/**
 * POST /api/checkout/booking
 *
 * Creates a Stripe one-time payment session for the Fentsi Coordination Package.
 * The user pays €99 and Fentsi's team handles all vendor negotiation/booking.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getStripe } from '@/lib/stripe'

export const dynamic = 'force-dynamic'

const COORDINATION_FEE_CENTS = 9900 // €99.00

export async function POST(req: NextRequest) {
  try {
    const { vendors, eventTitle, email, name, message } = await req.json()

    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 })
    }

    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL ??
      process.env.NEXTAUTH_URL ??
      `https://${req.headers.get('host')}`

    // Build a readable description of the selected vendors
    const vendorList = (vendors as { name: string; category: string }[])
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
        eventTitle: (eventTitle as string)?.slice(0, 500) ?? '',
        customerName: (name as string)?.slice(0, 200) ?? '',
        customerEmail: email,
        vendorCount: String(vendors?.length ?? 0),
        vendorList: vendorList.slice(0, 500),
        message: (message as string)?.slice(0, 500) ?? '',
      },
      success_url: `${appUrl}/dashboard?booking=success`,
      cancel_url:  `${appUrl}/dashboard?booking=canceled`,
    })

    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('[checkout/booking] Stripe error:', error)
    return NextResponse.json({ error: 'Checkout failed' }, { status: 500 })
  }
}
