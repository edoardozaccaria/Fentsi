'use client'

import { useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Calendar, Users, MapPin, ArrowLeft, CheckCircle2, Sparkles,
} from 'lucide-react'
import { useOnboardingStore } from '@/lib/store'
import { useEventPlanStore, computeTotalSpent } from '@/lib/event-plan-store'
import { formatCurrency, formatDate } from '@/lib/utils'
import BudgetGamificationBar from '@/components/plan/BudgetGamificationBar'
import BentoGrid from '@/components/plan/BentoGrid'
import VendorSelectionDrawer from '@/components/plan/VendorSelectionDrawer'

// ── Event type labels ─────────────────────────────────────────────────────────
const EVENT_TYPE_LABELS: Record<string, string> = {
  wedding: 'Matrimonio',
  birthday: 'Compleanno',
  anniversary: 'Anniversario',
  corporate: 'Corporate',
  christening: 'Battesimo',
  graduation: 'Laurea',
  other: 'Evento',
}

// ── Header pill ───────────────────────────────────────────────────────────────
function HeaderPill({
  icon: Icon,
  label,
}: {
  icon: React.ElementType
  label: string
}) {
  return (
    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.04]
                    border border-white/8 text-white/45 text-xs">
      <Icon size={11} className="flex-shrink-0" />
      <span>{label}</span>
    </div>
  )
}

// ── Summary footer ────────────────────────────────────────────────────────────
function SelectionSummary() {
  const { selectedVendors, budget } = useEventPlanStore()
  const router = useRouter()
  const count = Object.keys(selectedVendors).length
  const spent = useMemo(() => computeTotalSpent(selectedVendors), [selectedVendors])

  if (count === 0) return null

  return (
    <motion.div
      initial={{ y: 80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 80, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 380, damping: 35 }}
      className="fixed bottom-0 left-0 right-0 z-30 px-4 pb-6 pt-3
                 bg-gradient-to-t from-[#09090F] via-[#09090F]/95 to-transparent"
    >
      <div className="max-w-3xl mx-auto flex items-center gap-4
                      bg-white/[0.04] border border-white/10 backdrop-blur-xl
                      rounded-2xl px-5 py-3.5 shadow-xl">
        {/* Count badge */}
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-rose-500 to-orange-400
                          flex items-center justify-center flex-shrink-0 shadow-md shadow-rose-500/30">
            <CheckCircle2 size={16} className="text-white" />
          </div>
          <div>
            <p className="text-xs font-bold text-white leading-tight">
              {count} fornitore{count !== 1 ? 'i' : ''} selezionati
            </p>
            <p className="text-[10px] text-white/35">
              {formatCurrency(spent)} su {formatCurrency(budget)}
            </p>
          </div>
        </div>

        <div className="flex-1" />

        {/* CTA */}
        <button
          onClick={() => router.push('/dashboard')}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl
                     bg-gradient-to-r from-rose-500 to-orange-400 text-white
                     font-bold text-sm hover:opacity-90 active:scale-[0.98]
                     transition-all shadow-lg shadow-rose-500/25"
        >
          <Sparkles size={13} />
          Salva selezione
        </button>
      </div>
    </motion.div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function PlanDashboardPage() {
  const router = useRouter()

  // Source of truth: onboarding store
  const { plan: onboardingPlan, data } = useOnboardingStore()

  // Event plan store actions
  const { setPlan, selectedVendors } = useEventPlanStore()

  // Initialise event-plan-store from onboarding data on mount / when plan changes
  useEffect(() => {
    if (onboardingPlan) {
      setPlan(onboardingPlan, data.budget, data.eventType, data.eventDate)
    }
  }, [onboardingPlan, data.budget, data.eventType, data.eventDate, setPlan])

  // Redirect if no plan available
  if (!onboardingPlan) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 px-4">
        <div className="text-4xl">📋</div>
        <h1 className="text-xl font-bold text-white">Nessun piano trovato</h1>
        <p className="text-sm text-white/40 text-center max-w-xs">
          Completa il wizard di onboarding per generare il tuo piano evento.
        </p>
        <button
          onClick={() => router.push('/onboarding')}
          className="mt-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-rose-500 to-orange-400
                     text-white font-bold text-sm hover:opacity-90 transition-opacity"
        >
          Inizia ora
        </button>
      </div>
    )
  }

  const eventTypeLbl = data.eventType
    ? EVENT_TYPE_LABELS[data.eventType] ?? data.eventType
    : 'Evento'
  const selectedCount = Object.keys(selectedVendors).length

  return (
    <div className="min-h-screen bg-background pb-36 overflow-x-hidden">
      {/* ── Ambient background ──────────────────────────────── */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[700px] h-[400px]
                        bg-rose-500/5 blur-[120px] rounded-full" />
        <div className="absolute top-1/3 -right-40 w-[400px] h-[400px]
                        bg-orange-400/4 blur-[100px] rounded-full" />
      </div>

      <div className="relative max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">

        {/* ── Top nav ──────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="flex items-center justify-between"
        >
          <button
            onClick={() => router.push('/dashboard')}
            className="flex items-center gap-1.5 text-white/30 hover:text-white/60
                       transition-colors text-sm"
          >
            <ArrowLeft size={15} /> Piano
          </button>

          {/* Logo */}
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-rose-500 to-orange-400
                            flex items-center justify-center shadow-sm shadow-rose-500/30">
              <span className="text-white text-xs font-extrabold">f</span>
            </div>
            <span className="text-white/50 text-sm font-medium">fentsi</span>
          </div>

          <span className="text-xs text-white/25">
            {selectedCount > 0 ? `${selectedCount} selezionati` : 'Dashboard'}
          </span>
        </motion.div>

        {/* ── Page header ─────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] }}
        >
          <div className="flex items-center gap-2 mb-2">
            <span className="px-2.5 py-0.5 rounded-full bg-rose-500/12 border border-rose-500/20
                             text-rose-400 text-xs font-semibold">
              {eventTypeLbl}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white leading-tight mb-3">
            {onboardingPlan.title}
          </h1>

          {/* Meta pills */}
          <div className="flex flex-wrap gap-2">
            {data.eventDate && (
              <HeaderPill icon={Calendar} label={formatDate(data.eventDate)} />
            )}
            {data.guestsCount > 0 && (
              <HeaderPill icon={Users} label={`${data.guestsCount} ospiti`} />
            )}
            {data.region && (
              <HeaderPill icon={MapPin} label={data.region} />
            )}
          </div>
        </motion.div>

        {/* ── Budget gamification bar ─────────────────────── */}
        <BudgetGamificationBar />

        {/* ── Section title ───────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="flex items-center justify-between"
        >
          <div>
            <h2 className="text-sm font-bold text-white/80">I tuoi fornitori</h2>
            <p className="text-xs text-white/30 mt-0.5">
              Tocca una card per scegliere o modificare il fornitore
            </p>
          </div>
          {selectedCount > 0 && (
            <motion.span
              key={selectedCount}
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="text-xs font-bold text-rose-400 tabular-nums"
            >
              {selectedCount}/{onboardingPlan.vendors.filter((v, i, arr) =>
                arr.findIndex((x) => x.category === v.category) === i
              ).length}
            </motion.span>
          )}
        </motion.div>

        {/* ── Bento grid ──────────────────────────────────── */}
        <BentoGrid plan={onboardingPlan} />

        {/* ── Tips section ────────────────────────────────── */}
        {onboardingPlan.tips && onboardingPlan.tips.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="rounded-3xl bg-white/[0.02] border border-white/6 p-5"
          >
            <h3 className="text-xs font-bold text-white/40 uppercase tracking-widest mb-3">
              Consigli personalizzati
            </h3>
            <ul className="space-y-2">
              {onboardingPlan.tips.slice(0, 4).map((tip, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm text-white/55 leading-relaxed">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500/60 mt-1.5 flex-shrink-0" />
                  {tip}
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </div>

      {/* ── Vendor selection drawer (overlay) ───────────── */}
      <VendorSelectionDrawer />

      {/* ── Floating summary bar ────────────────────────── */}
      <AnimatePresence>
        {selectedCount > 0 && <SelectionSummary />}
      </AnimatePresence>
    </div>
  )
}
