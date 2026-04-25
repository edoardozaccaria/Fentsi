import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Calendar, Users, Sparkles } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { createServerSupabase } from '@/lib/supabase'
import { getGuestTierByCount } from '@/lib/data/guest-tiers'

// Support both Next.js 15 promise params and Next.js 16 direct params
type PageProps = {
  params: Promise<{ id: string }> | { id: string }
}

type PlanRecord = {
  id: string
  created_at: string
  status: 'draft' | 'generated' | 'booked'
  total_budget_eur: number | null
  guests_count: number | null
  guests_tier: string | null
  event_type: string | null
  plan_allocations: {
    category: string
    percent: number
    amount_eur: number | null
  }[]
  plan_choices: {
    venue_style: string | null
    catering_styles: string[] | null
    decor_mood: string | null
    extras: string[] | null
  }[]
  plan_brief_assets: {
    id: string
    asset_type: 'image' | 'link' | 'doc'
    title: string | null
    url: string
  }[]
}

type VendorMatchRecord = {
  rank: number | null
  reason: string | null
  direct_partner: boolean | null
  vendor: {
    id: string
    name: string
    category: string
    city: string | null
    country: string | null
    price_range: string | null
    is_partner: boolean
    aggregator: boolean | null
    aggregator_source: string | null
  } | null
}

const DATE_FORMAT = new Intl.DateTimeFormat('it-IT', {
  day: '2-digit', month: 'long', year: 'numeric',
})

export default async function PlanDetailPage({ params }: PageProps) {
  // Handle both promise-based (Next 15) and direct (Next 16) params
  const { id } = params instanceof Promise ? await params : params

  const supabase = createServerSupabase()

  // Get current user (optional — anonymous users can view too)
  const { data: { user } } = await supabase.auth.getUser()

  const { data: planData, error: planError } = await supabase
    .from('plans')
    .select(`
      id, created_at, status, total_budget_eur, guests_count, guests_tier, event_type,
      plan_allocations(category, percent, amount_eur),
      plan_choices(venue_style, catering_styles, decor_mood, extras),
      plan_brief_assets(id, asset_type, title, url)
    `)
    .eq('id', id)
    .maybeSingle()

  if (planError) {
    console.error('Error fetching plan:', planError.message)
  }

  if (!planData) {
    notFound()
  }

  const plan = planData as unknown as PlanRecord
  const totalBudget = plan.total_budget_eur ? Number(plan.total_budget_eur) : null
  const depositSuggested = totalBudget
    ? Math.max(500, Math.round((totalBudget * 0.2) / 100) * 100)
    : 500
  const allocations = [...(plan.plan_allocations ?? [])].sort((a, b) => b.percent - a.percent)
  const choices = plan.plan_choices?.[0]

  const { data: matchesData } = await supabase
    .from('vendor_matches')
    .select(`
      rank, reason, direct_partner,
      vendor:vendor_id(id, name, category, city, country, price_range, is_partner, aggregator, aggregator_source)
    `)
    .eq('plan_id', id)
    .order('rank', { ascending: false })

  const vendorMatches = (matchesData ?? []) as unknown as VendorMatchRecord[]
  const directPartners = vendorMatches.filter((m) => m.vendor?.is_partner)
  const aggregators = vendorMatches.filter((m) => m.vendor?.aggregator && !m.vendor.is_partner)
  const otherVendors = vendorMatches.filter((m) => m.vendor && !m.vendor.is_partner && !m.vendor.aggregator)
  const defaultVendorId = vendorMatches[0]?.vendor?.id ?? null

  const title = plan.event_type
    ? plan.event_type.charAt(0).toUpperCase() + plan.event_type.slice(1)
    : 'Piano evento'
  const guestTierLabel = plan.guests_count
    ? getGuestTierByCount(plan.guests_count).label
    : plan.guests_tier

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px] p-6 max-w-7xl mx-auto">
      <div className="space-y-8">
        {/* Anonymous save prompt */}
        {!user && (
          <div className="rounded-2xl bg-rose-500/10 border border-rose-500/20 p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Sparkles size={16} className="text-rose-400 flex-shrink-0" />
              <p className="text-sm text-white/70">
                <span className="font-semibold text-white">Save your plan</span> — create a free account to access it from any device
              </p>
            </div>
            <Link href={`/signup?redirect=/plan/${plan.id}`}>
              <Button size="sm" variant="outline" className="shrink-0 text-xs border-rose-500/40 text-rose-400 hover:bg-rose-500/10">
                Save plan
              </Button>
            </Link>
          </div>
        )}

        <header className="space-y-3">
          <p className="text-sm uppercase tracking-[0.3em] text-slate-400">Event plan</p>
          <h1 className="font-bold text-3xl text-slate-900">{title}</h1>
          <div className="flex flex-wrap items-center gap-4 text-sm text-slate-500">
            <span className="inline-flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              {DATE_FORMAT.format(new Date(plan.created_at))}
            </span>
            {guestTierLabel && (
              <span className="inline-flex items-center gap-2">
                <Users className="h-4 w-4" />
                {guestTierLabel}
              </span>
            )}
            {plan.total_budget_eur && (
              <Badge variant="outline">Budget {formatCurrency(plan.total_budget_eur)}</Badge>
            )}
          </div>
        </header>

        <Card className="border-slate-100">
          <CardContent className="grid gap-6 p-6 md:grid-cols-2">
            <div className="space-y-3">
              <h2 className="font-semibold text-xl text-slate-900">Budget allocation</h2>
              <ul className="space-y-2 text-sm text-slate-500">
                {allocations.length === 0 && <li>No allocations saved.</li>}
                {allocations.map((a) => (
                  <li key={a.category} className="flex items-center justify-between">
                    <span className="capitalize text-slate-600">{formatCategory(a.category)}</span>
                    <span className="font-semibold text-slate-900">
                      {a.percent}%{a.amount_eur ? ` · ${formatCurrency(a.amount_eur)}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">
              <p className="font-semibold text-slate-900">Creative brief</p>
              {choices?.decor_mood
                ? <p className="mt-2 capitalize">{choices.decor_mood}</p>
                : <p className="mt-2 text-slate-400">No mood specified.</p>}
              {choices?.catering_styles?.length ? (
                <p className="mt-2 text-xs text-slate-500">
                  Catering: {choices.catering_styles.map((s) => s.replace(/_/g, ' ')).join(', ')}
                </p>
              ) : null}
              {choices?.extras?.length ? (
                <p className="mt-1 text-xs text-slate-500">
                  Priorities: {choices.extras.map((s) => s.replace(/_/g, ' ')).join(', ')}
                </p>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <VendorSection title="✨ Fentsi Partners" badge="Partner">
          {directPartners.length === 0
            ? <EmptyVendors message="No direct partners assigned to this plan." />
            : directPartners.map((m) => (
                <VendorCard key={m.vendor?.id} match={m} planId={plan.id} deposit={depositSuggested} />
              ))}
        </VendorSection>

        <VendorSection title="Recommended aggregators">
          {aggregators.length === 0
            ? <EmptyVendors message="No aggregators for this plan." />
            : aggregators.map((m) => (
                <VendorCard key={m.vendor?.id} match={m} planId={plan.id} deposit={depositSuggested} />
              ))}
        </VendorSection>

        <VendorSection title="Other suggestions">
          {otherVendors.length === 0
            ? <EmptyVendors message="Regenerate the plan to see more personalised suggestions." />
            : otherVendors.map((m) => (
                <VendorCard key={m.vendor?.id} match={m} planId={plan.id} deposit={depositSuggested} />
              ))}
        </VendorSection>

        {plan.plan_brief_assets.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-semibold text-xl text-slate-900">Uploaded assets</h2>
            <Card className="border-slate-100">
              <CardContent className="space-y-3 p-6">
                <ul className="space-y-2 text-sm text-slate-600">
                  {plan.plan_brief_assets.map((asset) => (
                    <li key={asset.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
                      <div>
                        <p className="font-medium text-slate-900">{asset.title ?? asset.asset_type}</p>
                        <p className="text-xs text-slate-400">{asset.asset_type.toUpperCase()}</p>
                      </div>
                      <Button variant="ghost" asChild size="sm">
                        <Link href={asset.url} target="_blank" rel="noopener noreferrer">Open</Link>
                      </Button>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </section>
        )}
      </div>

      {/* Sidebar */}
      <aside className="hidden space-y-4 lg:block">
        <Card className="border-slate-100">
          <CardContent className="space-y-4 p-6">
            <h3 className="font-semibold text-lg text-slate-900">Book with Fentsi</h3>
            <p className="text-sm text-slate-500">
              Lock in your preferred vendors with concierge support and exclusive Fentsi rates.
            </p>
            {defaultVendorId ? (
              <Button className="w-full" asChild>
                <Link href={`/checkout?plan=${plan.id}&vendor=${defaultVendorId}&amount=${depositSuggested}`}>
                  Start checkout
                </Link>
              </Button>
            ) : (
              <Button className="w-full" disabled>Select a vendor</Button>
            )}
            <Button variant="ghost" className="w-full" asChild>
              <Link href="mailto:concierge@fentsi.com">Talk to a concierge</Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="border-slate-100">
          <CardContent className="space-y-3 p-6 text-sm text-slate-500">
            <h4 className="font-semibold text-base text-slate-900">Plan status</h4>
            <p>Status: <span className="font-medium text-slate-900">{formatStatus(plan.status)}</span></p>
            <Separator />
            <p className="text-xs text-slate-400">
              Last updated {DATE_FORMAT.format(new Date(plan.created_at))}.
            </p>
          </CardContent>
        </Card>
      </aside>
    </div>
  )
}

function VendorSection({ title, badge, children }: {
  title: string
  badge?: string
  children: React.ReactNode
}) {
  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2">
        <h2 className="font-semibold text-xl text-slate-900">{title}</h2>
        {badge && <Badge variant="outline">{badge}</Badge>}
      </div>
      <div className="grid gap-4">{children}</div>
    </section>
  )
}

function VendorCard({ match, planId, deposit }: {
  match: VendorMatchRecord
  planId: string
  deposit: number
}) {
  if (!match.vendor) return null
  const { vendor } = match
  const price = vendor.price_range ?? '€€'
  const location = [vendor.city, vendor.country].filter(Boolean).join(', ')
  const isAggregator = vendor.aggregator && !vendor.is_partner

  return (
    <Card className="border-slate-100">
      <CardContent className="space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-lg text-slate-900">{vendor.name}</h3>
            <p className="text-sm text-slate-500">
              {vendor.category}{location ? ` · ${location}` : ''} · {price}
            </p>
          </div>
          {vendor.is_partner
            ? <Badge>Fentsi Partner</Badge>
            : vendor.aggregator
            ? <Badge variant="outline">Aggregator</Badge>
            : null}
        </div>
        {match.reason && <p className="text-sm text-slate-600">{match.reason}</p>}
        <div className="flex flex-wrap items-center gap-3">
          {!isAggregator && (
            <Button asChild>
              <Link href={`/checkout?plan=${planId}&vendor=${vendor.id}&amount=${Math.max(1, deposit)}`}>
                Book
              </Link>
            </Button>
          )}
          {isAggregator && vendor.aggregator_source && (
            <Button variant="ghost" asChild>
              <Link href={vendor.aggregator_source} target="_blank" rel="noopener noreferrer">
                Visit
              </Link>
            </Button>
          )}
          <Button variant="ghost" asChild>
            <Link href={`mailto:concierge@fentsi.com?subject=${encodeURIComponent(`Request: ${vendor.name}`)}`}>
              Contact
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function EmptyVendors({ message }: { message: string }) {
  return (
    <Card className="border-dashed border-slate-200 bg-slate-50/60">
      <CardContent className="p-6 text-sm text-slate-500">{message}</CardContent>
    </Card>
  )
}

function formatCurrency(value: number) {
  return `€ ${Number(value).toLocaleString('it-IT')}`
}

function formatCategory(category: string) {
  return category.split('_').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')
}

function formatStatus(status: string) {
  const map: Record<string, string> = { draft: 'Draft', generated: 'Generated', booked: 'Booked' }
  return map[status] ?? status
}
