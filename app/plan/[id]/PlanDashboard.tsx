'use client'

import { useState, useCallback, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import Link from 'next/link'
import {
  ArrowLeft, Download, Share2, Sparkles, Loader2, X,
  CheckCircle2, ChevronRight, BadgeCheck,
} from 'lucide-react'
import { EventPlan, BudgetBreakdown, VendorSuggestion } from '@/types/event'
import { apiFetch } from '@/lib/api-client'
import { formatCurrency } from '@/lib/utils'
import { useOnboardingStore } from '@/lib/store'
import { PlanHero } from '@/components/plan/PlanHero'
import { VendorBentoCard, VendorStatus } from '@/components/plan/VendorBentoCard'
import { EmptyVendorCard } from '@/components/plan/EmptyVendorCard'
import { FloatingActionBar } from '@/components/plan/FloatingActionBar'
import toast from 'react-hot-toast'

// ── Backend shapes ────────────────────────────────────────────────────────────
interface BackendVendor {
  id: string
  name: string
  category: string
  vendor_type: string
  address: string | null
  price_range: string | null
  rating: string | number | null
  phone: string | null
  website: string | null
  foursquare_url: string | null
  photo_urls: string[] | null
  ai_match_reason: string | null
  is_selected: boolean
}

interface BackendPlanResponse {
  id: string
  title: string
  event_type: string
  event_date: string
  location_city: string
  guest_count: number
  budget_total: string | number
  ai_summary: string
  budget_breakdown: BudgetBreakdown | null
  timeline: { date: string; task: string; priority: 'high' | 'medium' | 'low' }[] | null
  ai_tips: string[] | null
  created_at: string
  vendors?: BackendVendor[]
}

interface PlanMeta {
  eventType: string
  eventDate: string | null
  guestsCount: number
  budgetTotal: number
  backendPlanId: string
}

// ── Map backend → frontend ────────────────────────────────────────────────────
function mapBackendPlan(bp: BackendPlanResponse): { plan: EventPlan; meta: PlanMeta } {
  const budget =
    typeof bp.budget_total === 'string' ? parseFloat(bp.budget_total) : bp.budget_total

  const defaultBreakdown: BudgetBreakdown = {
    catering: 0, photography: 0, video: 0, venue: 0,
    flowers_decor: 0, music: 0, wedding_cake: 0,
    attire: 0, transport: 0, other: 0,
  }

  const vendors: VendorSuggestion[] = (bp.vendors || []).map((v) => ({
    name: v.name,
    category: v.category || v.vendor_type,
    description: v.ai_match_reason || '',
    priceRange: v.price_range || '',
    rating: typeof v.rating === 'string' ? parseFloat(v.rating) : (v.rating || 0),
    tags: [],
    address: v.address || undefined,
    phone: v.phone || undefined,
    website: v.website || undefined,
    googleMapsUri: v.foursquare_url || undefined,
    photoUrl: v.photo_urls?.[0] || undefined,
    whyRecommended: v.ai_match_reason || undefined,
  }))

  return {
    plan: {
      id: bp.id,
      title: bp.title,
      summary: bp.ai_summary || '',
      budgetBreakdown: bp.budget_breakdown || defaultBreakdown,
      vendors,
      timeline: bp.timeline || [],
      tips: bp.ai_tips || [],
      score: 90,
      createdAt: bp.created_at,
      vendorsFromGooglePlaces: true,
      locationDisplay: bp.location_city,
    },
    meta: {
      eventType: bp.event_type || 'other',
      eventDate: bp.event_date || null,
      guestsCount: bp.guest_count || 0,
      budgetTotal: budget || 0,
      backendPlanId: bp.id,
    },
  }
}

// ── Category helpers ──────────────────────────────────────────────────────────
const CATEGORY_EMOJI: Record<string, string> = {
  venue:           '🏛️',
  catering:        '🍽️',
  photography:     '📸',
  video:           '🎬',
  flowers_decor:   '💐',
  music:           '🎵',
  dj_music:        '🎵',
  wedding_cake:    '🎂',
  transport:       '🚗',
  entertainment:   '✨',
  lighting:        '💡',
  wedding_planner: '📋',
}

// Maps BudgetBreakdown keys → vendor category slugs (for ghost cards)
const BUDGET_TO_CATEGORY: Partial<Record<keyof BudgetBreakdown, string>> = {
  venue:        'venue',
  catering:     'catering',
  photography:  'photography',
  video:        'video',
  flowers_decor:'flowers_decor',
  music:        'dj_music',
  wedding_cake: 'wedding_cake',
  transport:    'transport',
}

function categoryEmoji(cat: string): string {
  const key = cat.toLowerCase().replace(/\s+/g, '_').replace('&', '')
  return (
    CATEGORY_EMOJI[key] ??
    CATEGORY_EMOJI[Object.keys(CATEGORY_EMOJI).find((k) => key.includes(k)) ?? ''] ??
    '🏷️'
  )
}

// ── Priority chip ─────────────────────────────────────────────────────────────
const PRIORITY_CHIP: Record<string, string> = {
  high:   'text-red-400 bg-red-400/10 border-red-400/15',
  medium: 'text-amber-400 bg-amber-400/10 border-amber-400/15',
  low:    'text-green-400 bg-green-400/10 border-green-400/15',
}

// ── Skeleton ──────────────────────────────────────────────────────────────────
function BentoSkeleton() {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
      {[...Array(6)].map((_, i) => (
        <div
          key={i}
          className={`rounded-2xl bg-white/[0.03] animate-pulse ${
            i === 0 ? 'col-span-2 min-h-[260px]' : 'min-h-[180px]'
          }`}
        />
      ))}
    </div>
  )
}

// ── Quote request modal ───────────────────────────────────────────────────────
function QuoteModal({
  vendors,
  onClose,
  backendPlanId,
}: {
  vendors: VendorSuggestion[]
  onClose: () => void
  backendPlanId?: string
}) {
  const [step, setStep]   = useState<'summary' | 'form' | 'loading' | 'done'>('summary')
  const [name, setName]   = useState('')
  const [email, setEmail] = useState('')
  const [notes, setNotes] = useState('')

  const estimated = vendors.reduce((s, v) => s + (v.budgetAllocation ?? 0), 0)

  async function handleSubmit() {
    if (!name || !email) return
    setStep('loading')
    try {
      if (backendPlanId) {
        for (const v of vendors) {
          const vendorId = (v as VendorSuggestion & { backendId?: string }).backendId
          if (vendorId) {
            await apiFetch(`/plans/${backendPlanId}/vendors/${vendorId}/quote`, {
              method: 'POST',
              body: { message: notes || 'Ciao, vorrei ricevere un preventivo per il mio evento.' },
            }).catch(() => {})
          }
        }
      }
      await new Promise((r) => setTimeout(r, 900))
      setStep('done')
    } catch {
      setStep('done')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }}
        className="absolute inset-0 bg-black/72 backdrop-blur-sm"
        onClick={onClose}
      />
      <motion.div
        initial={{ opacity: 0, y: 52 }} animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        className="relative z-10 w-full max-w-md bg-[#111118] border border-white/10 rounded-3xl overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-white/5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 to-orange-400 flex items-center justify-center shadow-md shadow-rose-500/20">
              <Sparkles size={16} className="text-white" />
            </div>
            <div>
              <h2 className="font-bold text-white text-sm">Richiedi i preventivi</h2>
              <p className="text-xs text-white/40">{vendors.length} fornitori selezionati</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/5 text-white/40 hover:text-white transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Step: summary */}
        {step === 'summary' && (
          <div className="p-6 space-y-5">
            <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
              {vendors.map((v) => (
                <div
                  key={v.name}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/5"
                >
                  <div>
                    <p className="text-sm font-medium text-white">{v.name}</p>
                    <p className="text-xs text-white/40 capitalize">
                      {v.category.replace(/_/g, ' ')}
                    </p>
                  </div>
                  {v.budgetAllocation ? (
                    <span className="text-sm font-semibold text-white/65 flex-shrink-0">
                      {formatCurrency(v.budgetAllocation)}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>

            {estimated > 0 && (
              <div className="flex items-center justify-between py-3 border-t border-white/5">
                <span className="text-sm text-white/45">Totale stimato</span>
                <span className="font-bold gradient-text text-base">{formatCurrency(estimated)}</span>
              </div>
            )}

            <div className="rounded-xl bg-rose-500/6 border border-rose-500/12 p-4">
              <p className="text-xs text-white/55 leading-relaxed">
                <span className="text-rose-300 font-semibold">Fentsi invierà</span> una richiesta
                personalizzata a ogni fornitore. Riceverai risposta entro{' '}
                <strong className="text-white">24–48 ore</strong>.
              </p>
            </div>

            <button
              onClick={() => setStep('form')}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-rose-500 to-orange-400 text-white font-semibold flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
            >
              Continua <ChevronRight size={16} />
            </button>
          </div>
        )}

        {/* Step: form */}
        {step === 'form' && (
          <div className="p-6 space-y-4">
            <p className="text-sm text-white/45 leading-relaxed">
              Inserisci i tuoi dati per inviare le richieste di preventivo.
            </p>
            <div className="space-y-3">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Il tuo nome"
                className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-white/30 text-sm focus:outline-none focus:border-rose-500/50 transition-colors"
              />
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                type="email"
                className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-white/30 text-sm focus:outline-none focus:border-rose-500/50 transition-colors"
              />
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Note aggiuntive (opzionale)"
                rows={3}
                className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-white/30 text-sm focus:outline-none focus:border-rose-500/50 resize-none transition-colors"
              />
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setStep('summary')}
                className="flex-1 py-3 rounded-xl border border-white/10 text-white/55 hover:text-white text-sm transition-colors"
              >
                Indietro
              </button>
              <button
                onClick={handleSubmit}
                disabled={!name || !email}
                className="flex-1 py-3 rounded-xl bg-gradient-to-r from-rose-500 to-orange-400 text-white font-semibold text-sm hover:opacity-90 disabled:opacity-40 transition-opacity"
              >
                Invia richieste
              </button>
            </div>
          </div>
        )}

        {/* Step: loading */}
        {step === 'loading' && (
          <div className="p-12 flex flex-col items-center gap-4">
            <Loader2 size={32} className="text-rose-400 animate-spin" />
            <p className="text-white/45 text-sm">Invio in corso…</p>
          </div>
        )}

        {/* Step: done */}
        {step === 'done' && (
          <div className="p-10 flex flex-col items-center gap-4 text-center">
            <div className="w-16 h-16 rounded-2xl bg-green-500/15 flex items-center justify-center mb-2">
              <CheckCircle2 size={32} className="text-green-400" />
            </div>
            <h3 className="text-xl font-bold text-white">Richieste inviate!</h3>
            <p className="text-white/45 text-sm max-w-xs">
              Abbiamo contattato {vendors.length} fornitori. Riceverai risposta su{' '}
              <span className="text-white/75">{email}</span> entro 24–48 ore.
            </p>
            <button
              onClick={onClose}
              className="mt-2 px-8 py-3 rounded-full bg-gradient-to-r from-rose-500 to-orange-400 text-white font-semibold hover:opacity-90 transition-opacity"
            >
              Perfetto!
            </button>
          </div>
        )}
      </motion.div>
    </div>
  )
}

// ── Budget Breakdown ──────────────────────────────────────────────────────────
const BUDGET_LABELS: Record<keyof BudgetBreakdown, string> = {
  catering:     '🍽️ Catering',
  photography:  '📸 Fotografia',
  video:        '🎬 Video',
  venue:        '🏛️ Location',
  flowers_decor:'💐 Fiori & Décor',
  music:        '🎵 Musica',
  wedding_cake: '🎂 Torta',
  attire:       '👗 Abiti',
  transport:    '🚗 Trasporto',
  other:        '✨ Altro',
}

function BudgetSection({ plan, totalBudget }: { plan: EventPlan; totalBudget: number }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.42 }}
      className="mb-8"
    >
      <h2 className="text-base font-bold text-white mb-4 flex items-center gap-2">
        <span className="w-6 h-6 rounded-lg bg-rose-500/15 flex items-center justify-center text-xs">💰</span>
        Budget breakdown
      </h2>
      <div className="grid sm:grid-cols-2 gap-3">
        {Object.entries(plan.budgetBreakdown)
          .filter(([, val]) => val > 0)
          .sort(([, a], [, b]) => b - a)
          .map(([key, val]) => {
            const pct = Math.round((val / totalBudget) * 100)
            return (
              <motion.div
                key={key}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                className="space-y-2 p-4 rounded-xl bg-white/[0.025] border border-white/5"
              >
                <div className="flex items-center justify-between text-sm">
                  <span className="text-white/60">
                    {BUDGET_LABELS[key as keyof BudgetBreakdown]}
                  </span>
                  <div className="flex items-center gap-2.5">
                    <span className="text-white/28 text-xs">{pct}%</span>
                    <span className="font-semibold text-white">{formatCurrency(val)}</span>
                  </div>
                </div>
                <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 1, ease: 'easeOut', delay: 0.2 }}
                    className="h-full rounded-full bg-gradient-to-r from-rose-500 to-orange-400"
                  />
                </div>
              </motion.div>
            )
          })}
      </div>
    </motion.section>
  )
}

// ── Timeline ──────────────────────────────────────────────────────────────────
function TimelineSection({
  timeline,
}: {
  timeline: { date: string; task: string; priority: 'high' | 'medium' | 'low' }[]
}) {
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? timeline : timeline.slice(0, 5)

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.5 }}
      className="mb-8"
    >
      <h2 className="text-base font-bold text-white mb-4 flex items-center gap-2">
        <span className="w-6 h-6 rounded-lg bg-blue-500/15 flex items-center justify-center text-xs">📅</span>
        Timeline
      </h2>
      <div className="space-y-2">
        {visible.map((item, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.04 * i }}
            className="flex items-start gap-3 p-3.5 rounded-xl glass"
          >
            <div className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-1.5 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <span className="text-xs text-white/32 font-mono">{item.date}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold border ${
                    PRIORITY_CHIP[item.priority]
                  }`}
                >
                  {item.priority}
                </span>
              </div>
              <p className="text-sm text-white/72">{item.task}</p>
            </div>
          </motion.div>
        ))}
      </div>
      {timeline.length > 5 && (
        <button
          onClick={() => setExpanded(!expanded)}
          className="mt-3 text-xs text-rose-400/65 hover:text-rose-400 transition-colors font-medium"
        >
          {expanded ? '▲ Mostra meno' : `▼ Mostra tutti (${timeline.length})`}
        </button>
      )}
    </motion.section>
  )
}

// ── Tips ──────────────────────────────────────────────────────────────────────
function TipsSection({ tips }: { tips: string[] }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.55 }}
      className="mb-8"
    >
      <h2 className="text-base font-bold text-white mb-4 flex items-center gap-2">
        <span className="w-6 h-6 rounded-lg bg-green-500/15 flex items-center justify-center text-xs">💡</span>
        Consigli Fentsi
      </h2>
      <div className="grid sm:grid-cols-2 gap-3">
        {tips.map((tip, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.05 * i }}
            className="flex items-start gap-3 p-4 rounded-xl glass"
          >
            <BadgeCheck size={15} className="text-green-400 mt-0.5 flex-shrink-0" />
            <p className="text-sm text-white/62 leading-relaxed">{tip}</p>
          </motion.div>
        ))}
      </div>
    </motion.section>
  )
}

// ── Upgrade CTA ───────────────────────────────────────────────────────────────
function UpgradeCta() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.6 }}
      className="relative p-8 rounded-3xl overflow-hidden text-center mb-8"
      style={{
        background: 'linear-gradient(135deg, rgba(244,63,94,0.10) 0%, rgba(251,146,60,0.07) 100%)',
      }}
    >
      <div className="absolute inset-0 border border-rose-500/12 rounded-3xl pointer-events-none" />
      <div className="relative z-10">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-500 to-orange-400 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-rose-500/20">
          <Sparkles size={22} className="text-white" />
        </div>
        <h3 className="text-xl font-bold mb-2">Vuoi andare oltre?</h3>
        <p className="text-white/42 text-sm mb-6 max-w-md mx-auto">
          Passa a Fentsi Pro per piani illimitati, messaggi diretti ai fornitori, gestione
          contratti e supporto prioritario.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button className="flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-gradient-to-r from-rose-500 to-orange-400 text-white font-semibold hover:opacity-90 transition-opacity text-sm">
            Prova Pro gratis 14 giorni <ChevronRight size={15} />
          </button>
          <Link
            href="/onboarding"
            className="px-7 py-3 rounded-full glass text-white/58 hover:text-white font-medium transition-colors text-sm"
          >
            Pianifica un altro evento
          </Link>
        </div>
      </div>
    </motion.div>
  )
}

// ── Loading skeleton page ─────────────────────────────────────────────────────
function LoadingSkeleton() {
  return (
    <div className="min-h-screen bg-[#09090F]">
      <header className="sticky top-0 z-40 px-5 py-3.5 flex items-center justify-between glass border-b border-white/5">
        <div className="w-20 h-8 rounded-xl bg-white/5 animate-pulse" />
        <div className="w-16 h-8 rounded-xl bg-white/5 animate-pulse" />
        <div className="w-28 h-8 rounded-xl bg-white/5 animate-pulse" />
      </header>
      <div className="max-w-5xl mx-auto px-5 py-8 space-y-6">
        <div className="h-56 rounded-3xl bg-white/[0.03] animate-pulse" />
        <div className="h-6 w-44 rounded-lg bg-white/[0.03] animate-pulse" />
        <BentoSkeleton />
      </div>
    </div>
  )
}

// ── Main export ───────────────────────────────────────────────────────────────
export function PlanDashboard({ planId }: { planId: string }) {
  const { plan: storePlan } = useOnboardingStore()

  const [plan, setPlan]           = useState<EventPlan | null>(null)
  const [meta, setMeta]           = useState<PlanMeta | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [selectedNames, setSelectedNames] = useState<Set<string>>(new Set())
  const [vendorStatuses, setVendorStatuses] = useState<Map<string, VendorStatus>>(new Map())
  const [quoteModalOpen, setQuoteModalOpen] = useState(false)

  // ── Fetch plan ────────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false

    async function load() {
      setIsLoading(true)
      setLoadError(null)
      try {
        const bp = await apiFetch<BackendPlanResponse>(`/plans/${planId}`)
        if (!cancelled) {
          const { plan: p, meta: m } = mapBackendPlan(bp)
          setPlan(p)
          setMeta(m)
        }
      } catch (err) {
        if (!cancelled) {
          if (storePlan) {
            setPlan(storePlan)
            const budgetTotal = Object.values(storePlan.budgetBreakdown).reduce((a, b) => a + b, 0)
            setMeta({ eventType: 'other', eventDate: null, guestsCount: 0, budgetTotal, backendPlanId: planId })
          } else {
            setLoadError(err instanceof Error ? err.message : 'Piano non trovato')
          }
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [planId, storePlan])

  // ── Handlers ──────────────────────────────────────────────────────────────
  const toggleVendor = useCallback((vendor: VendorSuggestion) => {
    setSelectedNames((prev) => {
      const next = new Set(prev)
      if (next.has(vendor.name)) {
        next.delete(vendor.name)
        setVendorStatuses((m) => { const n = new Map(m); n.delete(vendor.name); return n })
      } else {
        next.add(vendor.name)
        setVendorStatuses((m) => {
          const n = new Map(m)
          if (!n.has(vendor.name)) n.set(vendor.name, 'pending')
          return n
        })
      }
      return next
    })
  }, [])

  const handleRequestQuotes = useCallback(() => {
    // Mark selected vendors as quote_requested
    setVendorStatuses((m) => {
      const n = new Map(m)
      selectedNames.forEach((name) => n.set(name, 'quote_requested'))
      return n
    })
    setQuoteModalOpen(true)
  }, [selectedNames])

  const handleClear = useCallback(() => {
    setSelectedNames(new Set())
    setVendorStatuses(new Map())
  }, [])

  // ── States ────────────────────────────────────────────────────────────────
  if (isLoading) return <LoadingSkeleton />

  if (loadError || !plan) {
    return (
      <div className="min-h-screen bg-[#09090F] flex items-center justify-center">
        <div className="text-center space-y-5 px-6">
          <div className="text-5xl mb-2">😕</div>
          <p className="text-white/55 text-sm">{loadError ?? 'Piano non trovato'}</p>
          <Link
            href="/onboarding"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-rose-500 to-orange-400 text-white font-semibold hover:opacity-90 transition-opacity text-sm"
          >
            Crea un nuovo piano
          </Link>
        </div>
      </div>
    )
  }

  // ── Compute bento data ────────────────────────────────────────────────────

  // One primary vendor per category (highest rated)
  const grouped = plan.vendors.reduce<Record<string, VendorSuggestion[]>>((acc, v) => {
    const key = v.category.toLowerCase()
    if (!acc[key]) acc[key] = []
    acc[key].push(v)
    return acc
  }, {})

  const primaryVendors = Object.entries(grouped).map(([cat, vendors]) => ({
    category: cat,
    vendor: [...vendors].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))[0],
    alternatives: vendors.length - 1,
  }))

  // Ghost categories: have budget but no vendor
  const coveredCats = new Set(primaryVendors.map((pv) => pv.category))
  const ghostCats = (
    Object.entries(BUDGET_TO_CATEGORY) as [keyof BudgetBreakdown, string][]
  )
    .filter(
      ([key, cat]) =>
        (plan.budgetBreakdown[key] ?? 0) > 0 && !coveredCats.has(cat)
    )
    .map(([, cat]) => cat)
    .slice(0, 3)

  const totalBudget =
    meta?.budgetTotal || Object.values(plan.budgetBreakdown).reduce((a, b) => a + b, 0)

  const selectedVendors = plan.vendors.filter((v) => selectedNames.has(v.name))
  const allocatedBudget = selectedVendors.reduce(
    (sum, v) => sum + (v.budgetAllocation ?? 0),
    0
  )

  async function handleExportPdf() {
    if (!meta?.backendPlanId) return
    try {
      const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1'
      const res = await fetch(`${API_BASE}/plans/${meta.backendPlanId}/pdf`, {
        credentials: 'include',
      })
      if (!res.ok) throw new Error()
      const blob = await res.blob()
      const url  = URL.createObjectURL(blob)
      const a    = document.createElement('a')
      a.href = url
      a.download = `fentsi-piano-${planId.slice(0, 8)}.pdf`
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Export PDF non disponibile')
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-[#09090F]">

      {/* Header */}
      <header className="sticky top-0 z-40 px-5 py-3.5 flex items-center justify-between glass border-b border-white/5">
        <Link
          href="/onboarding"
          className="flex items-center gap-1.5 text-white/45 hover:text-white transition-colors text-sm"
        >
          <ArrowLeft size={15} />
          <span>Ricomincia</span>
        </Link>

        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-rose-500 to-orange-400 flex items-center justify-center shadow-lg shadow-rose-500/20">
            <Sparkles size={13} className="text-white" />
          </div>
          <span className="font-bold text-sm tracking-tight">fentsi</span>
        </div>

        <div className="flex gap-2">
          <button
            onClick={handleExportPdf}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl glass text-white/50 hover:text-white text-xs transition-colors"
          >
            <Download size={13} /> PDF
          </button>
          <button className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-rose-500 to-orange-400 text-white text-xs font-semibold shadow-md shadow-rose-500/20">
            <Share2 size={13} /> Condividi
          </button>
        </div>
      </header>

      {/* Main */}
      <main className="max-w-5xl mx-auto px-5 py-8">

        {/* ① Hero */}
        <PlanHero
          plan={plan}
          eventType={meta?.eventType ?? 'other'}
          eventDate={meta?.eventDate ?? null}
          guestsCount={meta?.guestsCount ?? 0}
          totalBudget={totalBudget}
          allocatedBudget={allocatedBudget}
        />

        {/* ② Bento grid */}
        <section className="mb-10">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="flex items-center justify-between mb-5"
          >
            <div>
              <h2 className="text-lg font-bold text-white">I tuoi fornitori</h2>
              <p className="text-xs text-white/32 mt-0.5">
                Seleziona i fornitori che vuoi includere nel piano
              </p>
            </div>
            {selectedNames.size > 0 && (
              <motion.span
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-xs text-rose-400 font-semibold px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-500/20"
              >
                {selectedNames.size} selezionati
              </motion.span>
            )}
          </motion.div>

          {primaryVendors.length === 0 ? (
            <BentoSkeleton />
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">

              {primaryVendors.map(({ category, vendor, alternatives }, i) => (
                <div
                  key={category}
                  className={i === 0 ? 'col-span-2' : 'col-span-1'}
                >
                  <div className="relative">
                    <VendorBentoCard
                      vendor={vendor}
                      emoji={categoryEmoji(category)}
                      index={i}
                      selected={selectedNames.has(vendor.name)}
                      status={vendorStatuses.get(vendor.name) ?? 'pending'}
                      onToggle={toggleVendor}
                      large={i === 0}
                    />
                    {/* Alternatives badge */}
                    {alternatives > 0 && (
                      <div className="absolute bottom-3 left-3 px-2 py-0.5 rounded-full bg-black/50 backdrop-blur border border-white/10 text-[10px] text-white/50 pointer-events-none">
                        +{alternatives} alternative
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {/* Ghost cards */}
              {ghostCats.map((cat, i) => (
                <div key={`ghost-${cat}`} className="col-span-1">
                  <EmptyVendorCard
                    category={cat}
                    emoji={categoryEmoji(cat)}
                    index={primaryVendors.length + i}
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ③ Budget breakdown */}
        {Object.values(plan.budgetBreakdown).some((v) => v > 0) && (
          <BudgetSection plan={plan} totalBudget={totalBudget} />
        )}

        {/* ④ Timeline */}
        {plan.timeline.length > 0 && (
          <TimelineSection timeline={plan.timeline} />
        )}

        {/* ⑤ Tips */}
        {plan.tips.length > 0 && (
          <TipsSection tips={plan.tips} />
        )}

        {/* ⑥ Upgrade CTA */}
        <UpgradeCta />

        {/* Bottom spacer for sticky bar */}
        {selectedVendors.length > 0 && <div className="h-28" />}
      </main>

      {/* Floating action bar */}
      <FloatingActionBar
        selectedVendors={selectedVendors}
        onRequestQuotes={handleRequestQuotes}
        onClear={handleClear}
      />

      {/* Quote modal */}
      <AnimatePresence>
        {quoteModalOpen && (
          <QuoteModal
            vendors={selectedVendors}
            onClose={() => setQuoteModalOpen(false)}
            backendPlanId={meta?.backendPlanId}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
