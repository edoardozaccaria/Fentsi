'use client'

import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { Plus } from 'lucide-react'
import { EventPlan } from '@/types/event'
import { useEventPlanStore } from '@/lib/event-plan-store'
import BentoCard, { getCategoryMeta } from './BentoCard'

// ── Category order + grid span config ────────────────────────────────────────
const CATEGORY_LAYOUT: Record<string, { order: number; colClass: string }> = {
  venue:           { order: 0,  colClass: 'md:col-span-2' },
  photography:     { order: 1,  colClass: 'md:col-span-1' },
  catering:        { order: 2,  colClass: 'md:col-span-1' },
  flowers_decor:   { order: 3,  colClass: 'md:col-span-2' },
  video:           { order: 4,  colClass: 'md:col-span-1' },
  music:           { order: 5,  colClass: 'md:col-span-1' },
  wedding_cake:    { order: 6,  colClass: 'md:col-span-1' },
  transport:       { order: 7,  colClass: 'md:col-span-1' },
  entertainment:   { order: 8,  colClass: 'md:col-span-1' },
  lighting:        { order: 9,  colClass: 'md:col-span-1' },
  wedding_planner: { order: 10, colClass: 'md:col-span-3' },
}

function getCategoryLayout(category: string) {
  const key = category.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z_]/g, '')
  return (
    CATEGORY_LAYOUT[key] ??
    CATEGORY_LAYOUT[
      Object.keys(CATEGORY_LAYOUT).find((k) => key.includes(k) || k.includes(key)) ?? ''
    ] ?? { order: 99, colClass: 'md:col-span-1' }
  )
}

// ── Compact empty card — used only in the mobile upsell carousel ─────────────
function EmptyCardCompact({
  category,
  index,
}: {
  category: string
  index: number
}) {
  const meta = getCategoryMeta(category)
  const { openDrawer } = useEventPlanStore()

  return (
    <motion.div
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{
        delay: index * 0.05,
        duration: 0.35,
        ease: [0.25, 0.46, 0.45, 0.94],
      }}
      whileTap={{ scale: 0.95, transition: { duration: 0.1 } }}
      onClick={() => openDrawer(category)}
      className="flex-shrink-0 snap-start w-[136px] h-[136px] rounded-2xl
                 border-2 border-dashed border-white/10 bg-white/[0.015]
                 active:bg-white/[0.04] cursor-pointer
                 flex flex-col items-center justify-center gap-2 p-3
                 transition-colors duration-200"
    >
      <span className="text-2xl opacity-45">{meta.emoji}</span>
      <div className="w-7 h-7 rounded-full border border-white/15 bg-white/5
                      flex items-center justify-center">
        <Plus size={13} className="text-white/35" />
      </div>
      <p className="text-[10px] font-semibold text-white/30 text-center leading-tight">
        {meta.label}
      </p>
    </motion.div>
  )
}

// ── Props ─────────────────────────────────────────────────────────────────────
interface BentoGridProps {
  plan: EventPlan
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function BentoGrid({ plan }: BentoGridProps) {
  const selectedVendors = useEventPlanStore((s) => s.selectedVendors)

  // Sorted unique categories from the plan
  const categories = useMemo(() => {
    const seen = new Set<string>()
    const cats: string[] = []
    for (const v of plan.vendors) {
      if (!seen.has(v.category)) {
        seen.add(v.category)
        cats.push(v.category)
      }
    }
    return cats.sort(
      (a, b) => getCategoryLayout(a).order - getCategoryLayout(b).order
    )
  }, [plan.vendors])

  // Split for mobile: filled (vendor chosen) vs empty (upsell)
  const filledCategories = categories.filter((c) => !!selectedVendors[c])
  const emptyCategories  = categories.filter((c) => !selectedVendors[c])

  return (
    <>
      {/* ── Desktop: asymmetric bento grid (md+) ──────────────────────────── */}
      <div className="hidden md:grid md:grid-cols-3 md:gap-4 md:auto-rows-[220px]">
        {categories.map((category, i) => {
          const { colClass } = getCategoryLayout(category)
          return (
            <div key={category} className={`col-span-1 ${colClass}`}>
              <BentoCard
                category={category}
                vendor={selectedVendors[category]}
                index={i}
              />
            </div>
          )
        })}
      </div>

      {/* ── Mobile: vertical stack + upsell carousel (< md) ──────────────── */}
      <div className="md:hidden space-y-5">

        {/* Filled cards — vertical stack, full width */}
        {filledCategories.length > 0 && (
          <div className="flex flex-col gap-3">
            {filledCategories.map((category, i) => (
              <div key={category} className="h-[200px]">
                <BentoCard
                  category={category}
                  vendor={selectedVendors[category]}
                  index={i}
                />
              </div>
            ))}
          </div>
        )}

        {/* Empty cards — horizontal upsell carousel */}
        {emptyCategories.length > 0 && (
          <div>
            <p className="text-[11px] font-bold text-white/35 uppercase tracking-widest mb-3 px-0.5">
              Completa il tuo piano
            </p>
            {/* Negative margin trick: extend to screen edge, inner padding restores left gap */}
            <div
              className="flex gap-3 overflow-x-auto pb-3
                         snap-x snap-mandatory
                         [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {emptyCategories.map((category, i) => (
                <EmptyCardCompact key={category} category={category} index={i} />
              ))}
              {/* Trailing spacer so last card isn't flush against the edge */}
              <div className="flex-shrink-0 w-1" />
            </div>
          </div>
        )}

        {/* Edge case: no categories at all */}
        {categories.length === 0 && (
          <p className="text-sm text-white/30 text-center py-8">
            Nessun fornitore disponibile nel piano.
          </p>
        )}
      </div>
    </>
  )
}
