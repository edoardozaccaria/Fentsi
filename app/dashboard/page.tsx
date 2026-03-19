'use client'

import { motion } from 'framer-motion'
import Link from 'next/link'
import Image from 'next/image'
import { useOnboardingStore } from '@/lib/store'
import { formatCurrency } from '@/lib/utils'
import {
  Sparkles, ArrowLeft, Download, Share2, Users, MapPin,
  Star, CheckCircle2, TrendingUp, ExternalLink, Phone,
  Globe, Map, BadgeCheck, ArrowRight,
} from 'lucide-react'
import { BudgetBreakdown, VendorSuggestion } from '@/types/event'

const BUDGET_LABELS: Record<keyof BudgetBreakdown, string> = {
  catering:     '🍽️ Catering',
  photography:  '📸 Photography',
  video:        '🎬 Video',
  venue:        '🏛️ Venue',
  flowers_decor:'💐 Flowers & Décor',
  music:        '🎵 Music',
  wedding_cake: '🎂 Wedding Cake',
  attire:       '👗 Attire',
  transport:    '🚗 Transport',
  other:        '✨ Other',
}

const PRIORITY_COLORS: Record<string, string> = {
  high:   'text-red-400 bg-red-400/10',
  medium: 'text-amber-400 bg-amber-400/10',
  low:    'text-green-400 bg-green-400/10',
}

// ── Budget bar ────────────────────────────────────────────────────────────────
function BudgetBar({ label, amount, total }: { label: string; amount: number; total: number }) {
  const pct = Math.round((amount / total) * 100)
  return (
    <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="space-y-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="text-white/70">{label}</span>
        <div className="flex items-center gap-3">
          <span className="text-white/40 text-xs">{pct}%</span>
          <span className="font-semibold">{formatCurrency(amount)}</span>
        </div>
      </div>
      <div className="h-2 bg-white/5 rounded-full overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.8, ease: 'easeOut', delay: 0.1 }}
          className="h-full rounded-full bg-gradient-to-r from-rose-500 to-orange-400"
        />
      </div>
    </motion.div>
  )
}

// ── Rich vendor card ──────────────────────────────────────────────────────────
function VendorCard({ vendor }: { vendor: VendorSuggestion }) {
  const hasPhoto   = !!vendor.photoUrl
  const hasWebsite = !!vendor.website
  const hasMap     = !!vendor.googleMapsUri
  const hasPhone   = !!vendor.phone

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl overflow-hidden border border-white/8 hover:border-white/15 transition-all group bg-white/[0.02]"
    >
      {/* Photo */}
      {hasPhoto ? (
        <div className="relative h-40 w-full overflow-hidden">
          <Image
            src={vendor.photoUrl!}
            alt={vendor.name}
            fill
            className="object-cover group-hover:scale-105 transition-transform duration-500"
            unoptimized // Google Places photos need direct URL
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
          <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between">
            <span className="text-xs font-semibold text-white/90 bg-black/40 backdrop-blur px-2 py-1 rounded-full">
              {vendor.category}
            </span>
            {vendor.rating && (
              <span className="flex items-center gap-1 text-xs font-bold text-amber-400 bg-black/40 backdrop-blur px-2 py-1 rounded-full">
                <Star size={10} fill="currentColor" /> {vendor.rating}
                {vendor.reviewCount ? <span className="text-white/50 font-normal">({vendor.reviewCount})</span> : null}
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="h-16 w-full bg-gradient-to-br from-rose-500/10 to-orange-400/10 flex items-center justify-between px-4">
          <span className="text-xs font-semibold text-rose-400">{vendor.category}</span>
          {vendor.rating && (
            <span className="flex items-center gap-1 text-xs font-bold text-amber-400">
              <Star size={10} fill="currentColor" /> {vendor.rating}
              {vendor.reviewCount ? <span className="text-white/40 font-normal ml-0.5">({vendor.reviewCount})</span> : null}
            </span>
          )}
        </div>
      )}

      {/* Content */}
      <div className="p-4">
        <div className="flex items-start justify-between gap-2 mb-1">
          <h3 className="font-semibold text-white leading-snug">{vendor.name}</h3>
          <span className="text-xs text-white/40 flex-shrink-0 mt-0.5">{vendor.priceRange}</span>
        </div>

        {vendor.address && (
          <p className="flex items-center gap-1 text-xs text-white/35 mb-2">
            <MapPin size={10} className="flex-shrink-0" />
            {vendor.address}
          </p>
        )}

        <p className="text-sm text-white/55 leading-relaxed mb-2">{vendor.description}</p>

        {vendor.whyRecommended && (
          <div className="flex items-start gap-2 bg-rose-500/8 border border-rose-500/15 rounded-xl p-3 mb-3">
            <BadgeCheck size={13} className="text-rose-400 mt-0.5 flex-shrink-0" />
            <p className="text-xs text-rose-300/80 leading-relaxed">{vendor.whyRecommended}</p>
          </div>
        )}

        {vendor.budgetAllocation && (
          <div className="text-xs text-white/40 mb-3">
            Budget allocated: <span className="text-white/70 font-semibold">{formatCurrency(vendor.budgetAllocation)}</span>
          </div>
        )}

        {/* Tags */}
        <div className="flex gap-1.5 flex-wrap mb-3">
          {vendor.tags.map((t) => (
            <span key={t} className="text-xs px-2 py-0.5 rounded-full bg-white/5 text-white/40">{t}</span>
          ))}
        </div>

        {/* Action links */}
        {(hasWebsite || hasMap || hasPhone) && (
          <div className="flex gap-2 flex-wrap pt-2 border-t border-white/5">
            {hasWebsite && (
              <a href={vendor.website!} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1 text-xs text-white/50 hover:text-white transition-colors px-2.5 py-1.5 rounded-lg hover:bg-white/5">
                <Globe size={11} /> Website
              </a>
            )}
            {hasMap && (
              <a href={vendor.googleMapsUri!} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1 text-xs text-white/50 hover:text-white transition-colors px-2.5 py-1.5 rounded-lg hover:bg-white/5">
                <Map size={11} /> Maps
              </a>
            )}
            {hasPhone && (
              <a href={`tel:${vendor.phone}`}
                className="flex items-center gap-1 text-xs text-white/50 hover:text-white transition-colors px-2.5 py-1.5 rounded-lg hover:bg-white/5">
                <Phone size={11} /> {vendor.phone}
              </a>
            )}
          </div>
        )}
      </div>
    </motion.div>
  )
}

// ── Main dashboard ────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const { plan, data } = useOnboardingStore()

  if (!plan) {
    return (
      <div className="min-h-screen bg-[#09090F] flex items-center justify-center">
        <div className="text-center">
          <div className="text-4xl mb-4">🤔</div>
          <p className="text-white/50 mb-6">No plan found</p>
          <Link href="/onboarding"
            className="px-6 py-3 rounded-full bg-gradient-to-r from-rose-500 to-orange-400 text-white font-medium">
            Create your plan
          </Link>
        </div>
      </div>
    )
  }

  const totalBudget = Object.values(plan.budgetBreakdown).reduce((a, b) => a + b, 0)

  return (
    <div className="min-h-screen bg-[#09090F]">
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 px-6 py-4 flex items-center justify-between glass border-b border-white/5">
        <Link href="/onboarding" className="flex items-center gap-2 text-white/50 hover:text-white transition-colors">
          <ArrowLeft size={16} />
          <span className="text-sm">Start over</span>
        </Link>
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-rose-500 to-orange-400 flex items-center justify-center">
            <Sparkles size={13} className="text-white" />
          </div>
          <span className="font-semibold text-sm">fentsi</span>
        </div>
        <div className="flex gap-2">
          <button className="flex items-center gap-1.5 px-3 py-2 rounded-xl glass text-white/60 hover:text-white text-xs transition-colors">
            <Share2 size={13} /> Share
          </button>
          <button className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-rose-500 to-orange-400 text-white text-xs font-medium">
            <Download size={13} /> Export PDF
          </button>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-6 py-10">

        {/* ── Hero card ───────────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
          className="relative p-8 rounded-3xl overflow-hidden mb-8"
          style={{ background: 'linear-gradient(135deg, rgba(244,63,94,0.15) 0%, rgba(251,146,60,0.08) 100%)' }}
        >
          <div className="absolute inset-0 border border-rose-500/20 rounded-3xl" />
          <div className="relative z-10">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs uppercase tracking-widest text-rose-400/80 font-medium">
                Fentsi Event Plan
                {plan.vendorsFromGooglePlaces && (
                  <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 bg-green-500/15 text-green-400 rounded-full text-[10px] normal-case tracking-normal">
                    <BadgeCheck size={10} /> Real vendors
                  </span>
                )}
              </span>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10">
                <Star size={12} fill="currentColor" className="text-amber-400" />
                <span className="text-sm font-bold">{plan.score}/100</span>
              </div>
            </div>

            <h1 className="text-2xl md:text-3xl font-bold mb-3">{plan.title}</h1>
            <p className="text-white/60 leading-relaxed mb-6 max-w-2xl">{plan.summary}</p>

            <div className="grid grid-cols-3 gap-4">
              {[
                { icon: Users,      label: `${data.guestsCount} guests`,                          sub: 'invited' },
                { icon: TrendingUp, label: formatCurrency(totalBudget),                           sub: 'total budget' },
                { icon: MapPin,     label: plan.locationDisplay || data.region || '—',             sub: 'location' },
              ].map((s) => (
                <div key={s.label} className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-white/5 flex items-center justify-center">
                    <s.icon size={16} className="text-rose-400" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm capitalize">{s.label}</div>
                    <div className="text-xs text-white/40">{s.sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </motion.div>

        <div className="grid md:grid-cols-2 gap-8">
          {/* ── Budget breakdown ──────────────────────────────────────── */}
          <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            <h2 className="text-lg font-semibold mb-5 flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-rose-500/20 flex items-center justify-center text-xs">💰</span>
              Budget Breakdown
            </h2>
            <div className="space-y-4">
              {Object.entries(plan.budgetBreakdown)
                .sort(([, a], [, b]) => b - a)
                .map(([key, val]) => val > 0 ? (
                  <BudgetBar
                    key={key}
                    label={BUDGET_LABELS[key as keyof BudgetBreakdown]}
                    amount={val}
                    total={totalBudget}
                  />
                ) : null)}
            </div>
          </motion.section>

          {/* ── Timeline ─────────────────────────────────────────────── */}
          <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
            <h2 className="text-lg font-semibold mb-5 flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-blue-500/20 flex items-center justify-center text-xs">📅</span>
              Timeline
            </h2>
            <div className="space-y-3">
              {plan.timeline.map((item, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 * i }}
                  className="flex items-start gap-3 p-4 rounded-xl glass"
                >
                  <div className="w-2 h-2 rounded-full bg-rose-500 mt-1.5 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span className="text-xs text-white/40 font-mono">{item.date}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${PRIORITY_COLORS[item.priority]}`}>
                        {item.priority}
                      </span>
                    </div>
                    <p className="text-sm text-white/80">{item.task}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.section>
        </div>

        {/* ── Vendors ───────────────────────────────────────────────────── */}
        <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="mt-10">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-amber-500/20 flex items-center justify-center text-xs">⭐</span>
              Recommended Vendors
            </h2>
            {plan.vendorsFromGooglePlaces && (
              <span className="flex items-center gap-1 text-xs text-green-400/70">
                <BadgeCheck size={12} /> Sourced from Google Places
              </span>
            )}
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {plan.vendors.map((v, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }}>
                <VendorCard vendor={v} />
              </motion.div>
            ))}
          </div>
        </motion.section>

        {/* ── Tips ──────────────────────────────────────────────────────── */}
        <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="mt-10">
          <h2 className="text-lg font-semibold mb-5 flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-green-500/20 flex items-center justify-center text-xs">💡</span>
            Fentsi Tips
          </h2>
          <div className="space-y-3">
            {plan.tips.map((tip, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 * i }}
                className="flex items-start gap-3 p-4 rounded-xl glass"
              >
                <CheckCircle2 size={16} className="text-green-400 mt-0.5 flex-shrink-0" />
                <p className="text-sm text-white/70">{tip}</p>
              </motion.div>
            ))}
          </div>
        </motion.section>

        {/* ── Upgrade CTA ───────────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
          className="mt-12 p-8 rounded-3xl relative overflow-hidden text-center"
          style={{ background: 'linear-gradient(135deg, rgba(244,63,94,0.12) 0%, rgba(251,146,60,0.08) 100%)' }}
        >
          <div className="absolute inset-0 border border-rose-500/15 rounded-3xl" />
          <div className="relative z-10">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-500 to-orange-400 flex items-center justify-center mx-auto mb-4">
              <Sparkles size={22} className="text-white" />
            </div>
            <h3 className="text-2xl font-bold mb-2">Want to go further?</h3>
            <p className="text-white/50 mb-6 max-w-md mx-auto">
              Upgrade to Fentsi Pro to unlock unlimited plans, direct vendor messaging, contract management, and priority support.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button className="flex items-center justify-center gap-2 px-8 py-3 rounded-full bg-gradient-to-r from-rose-500 to-orange-400 text-white font-semibold hover:opacity-90 transition-opacity">
                Try Pro free for 14 days <ArrowRight size={16} />
              </button>
              <Link href="/onboarding" className="px-8 py-3 rounded-full glass text-white/70 hover:text-white font-medium transition-colors">
                Plan another event
              </Link>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  )
}
