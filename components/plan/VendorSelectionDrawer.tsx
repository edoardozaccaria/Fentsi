'use client'

import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import Image from 'next/image'
import {
  X, Star, MapPin, BadgeCheck, CheckCircle2, Globe, Phone, ArrowRight,
} from 'lucide-react'
import { VendorSuggestion } from '@/types/event'
import { formatCurrency } from '@/lib/utils'
import { useEventPlanStore } from '@/lib/event-plan-store'
import { getCategoryMeta } from './BentoCard'

// ── Responsive breakpoint hook ────────────────────────────────────────────────
// Defaults to false (desktop) for SSR safety; updates after mount.
function useIsMobile(breakpoint = 768) {
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint - 1}px)`)
    setIsMobile(mq.matches)
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [breakpoint])

  return isMobile
}

// ── Single vendor card inside the drawer / sheet ──────────────────────────────
function DrawerVendorCard({
  vendor,
  isSelected,
  onSelect,
  index,
}: {
  vendor: VendorSuggestion
  isSelected: boolean
  onSelect: () => void
  index: number
}) {
  const meta = getCategoryMeta(vendor.category)

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        delay: 0.08 + index * 0.06,
        duration: 0.35,
        ease: [0.25, 0.46, 0.45, 0.94],
      }}
      whileTap={{ scale: 0.98, transition: { duration: 0.1 } }}
      className={`relative rounded-2xl overflow-hidden border cursor-pointer
                  transition-all duration-300 group ${
                    isSelected
                      ? 'border-rose-500/50 shadow-[0_0_28px_rgba(244,63,94,0.14)]'
                      : 'border-white/8 hover:border-white/20'
                  }`}
      onClick={onSelect}
    >
      <div className="flex gap-0">
        {/* Thumbnail strip */}
        <div className="relative w-28 flex-shrink-0 overflow-hidden min-h-[100px]">
          {vendor.photoUrl ? (
            <Image
              src={vendor.photoUrl}
              alt={vendor.name}
              fill
              className="object-cover transition-transform duration-500 group-hover:scale-105"
              unoptimized
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-rose-500/20 to-orange-400/10
                            flex items-center justify-center">
              <span className="text-4xl opacity-25">{meta.emoji}</span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-transparent to-black/40" />

          {/* Selected overlay */}
          <AnimatePresence>
            {isSelected && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-rose-500/20 flex items-center justify-center"
              >
                <div className="w-8 h-8 rounded-full bg-rose-500 flex items-center justify-center
                                shadow-lg shadow-rose-500/40">
                  <CheckCircle2 size={16} className="text-white" />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Content */}
        <div
          className={`flex-1 p-3.5 transition-colors ${
            isSelected ? 'bg-rose-500/6' : 'bg-white/[0.02] group-hover:bg-white/[0.04]'
          }`}
        >
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <h4 className="font-bold text-white text-sm leading-tight">{vendor.name}</h4>
            {vendor.rating > 0 && (
              <div className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full
                              bg-black/30 border border-white/10 flex-shrink-0">
                <Star size={9} fill="#fbbf24" className="text-amber-400" />
                <span className="text-[10px] font-bold text-white">{vendor.rating}</span>
              </div>
            )}
          </div>

          {vendor.address && (
            <p className="flex items-center gap-1 text-[10px] text-white/35 mb-2 leading-tight">
              <MapPin size={8} className="flex-shrink-0 text-rose-400/50" />
              <span className="truncate">{vendor.address}</span>
            </p>
          )}

          {vendor.whyRecommended && (
            <div className="flex items-start gap-1.5 p-2 rounded-xl
                            bg-rose-500/6 border border-rose-500/12 mb-2">
              <BadgeCheck size={10} className="text-rose-400 mt-px flex-shrink-0" />
              <p className="text-[10px] text-rose-300/70 leading-relaxed line-clamp-2">
                {vendor.whyRecommended}
              </p>
            </div>
          )}

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              {vendor.priceRange && (
                <span className="text-[10px] font-medium text-white/40 bg-white/6
                                 px-1.5 py-0.5 rounded-md">
                  {vendor.priceRange}
                </span>
              )}
              {vendor.budgetAllocation ? (
                <span className="text-[10px] font-bold text-rose-300">
                  {formatCurrency(vendor.budgetAllocation)}
                </span>
              ) : null}
            </div>
            <div className="flex gap-1.5">
              {vendor.website && !vendor.website.includes('google.com/search') && (
                <a
                  href={vendor.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="w-5 h-5 rounded-full bg-white/8 hover:bg-white/15
                             flex items-center justify-center transition-colors"
                >
                  <Globe size={9} className="text-white/40" />
                </a>
              )}
              {vendor.phone && (
                <a
                  href={`tel:${vendor.phone}`}
                  onClick={(e) => e.stopPropagation()}
                  className="w-5 h-5 rounded-full bg-white/8 hover:bg-white/15
                             flex items-center justify-center transition-colors"
                >
                  <Phone size={9} className="text-white/40" />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Selection accent bar at bottom */}
      <div
        className={`h-0.5 transition-all duration-300 ${
          isSelected ? 'bg-gradient-to-r from-rose-500 to-orange-400' : 'bg-transparent'
        }`}
      />
    </motion.div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────
export default function VendorSelectionDrawer() {
  const {
    plan,
    activeCategoryForDrawer,
    isVendorDrawerOpen,
    selectedVendors,
    selectVendor,
    closeDrawer,
  } = useEventPlanStore()

  const isMobile = useIsMobile()

  const meta = activeCategoryForDrawer
    ? getCategoryMeta(activeCategoryForDrawer)
    : null

  // Vendors for the active category, deduped
  const vendors = useMemo<VendorSuggestion[]>(() => {
    if (!plan || !activeCategoryForDrawer) return []
    const cat = activeCategoryForDrawer
    const seen = new Set<string>()
    const result: VendorSuggestion[] = []
    for (const v of plan.vendors) {
      if (
        v.category.toLowerCase().replace(/\s+/g, '_') ===
          cat.toLowerCase().replace(/\s+/g, '_') &&
        !seen.has(v.name)
      ) {
        seen.add(v.name)
        result.push(v)
      }
    }
    return result
  }, [plan, activeCategoryForDrawer])

  const currentSelection = activeCategoryForDrawer
    ? selectedVendors[activeCategoryForDrawer]
    : undefined

  // ── Animation variants switch between bottom-sheet (mobile) and side-drawer ──
  const panelVariants = isMobile
    ? {
        initial: { y: '100%', opacity: 0.9 },
        animate: { y: 0,      opacity: 1   },
        exit:    { y: '100%', opacity: 0   },
      }
    : {
        initial: { x: '100%', opacity: 0.6 },
        animate: { x: 0,      opacity: 1   },
        exit:    { x: '100%', opacity: 0   },
      }

  // ── Positioning classes ───────────────────────────────────────────────────────
  const panelClass = isMobile
    ? // Bottom sheet — 82 vh, rounded top corners
      'fixed left-0 right-0 bottom-0 z-50 h-[82vh] rounded-t-3xl ' +
      'bg-[#0D0D15] flex flex-col overflow-hidden shadow-2xl shadow-black/70'
    : // Side drawer — full height from right
      'fixed top-0 right-0 bottom-0 z-50 w-full max-w-md ' +
      'bg-[#0D0D15] border-l border-white/8 flex flex-col overflow-hidden shadow-2xl shadow-black/60'

  return (
    <AnimatePresence>
      {isVendorDrawerOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
            onClick={closeDrawer}
          />

          {/* Panel */}
          <motion.div
            key="panel"
            variants={panelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={{
              type: 'spring',
              stiffness: 340,
              damping: 34,
              mass: 0.85,
            }}
            className={panelClass}
          >
            {/* ── Mobile handle pill ───────────────────────────────────────── */}
            {isMobile && (
              <div className="flex justify-center pt-3 pb-1 flex-shrink-0">
                <div className="w-10 h-1 rounded-full bg-white/20" />
              </div>
            )}

            {/* ── Header ───────────────────────────────────────────────────── */}
            <div className={`flex items-center gap-3 px-6 border-b border-white/6 flex-shrink-0
                            ${isMobile ? 'py-4' : 'py-5'}`}>
              <span className="text-2xl">{meta?.emoji}</span>
              <div className="flex-1 min-w-0">
                <h2 className="text-base font-bold text-white leading-tight">
                  Scegli {meta?.label}
                </h2>
                <p className="text-xs text-white/35 truncate">{meta?.subtitle}</p>
              </div>
              <button
                onClick={closeDrawer}
                className="w-8 h-8 rounded-full bg-white/6 hover:bg-white/12
                           flex items-center justify-center transition-colors flex-shrink-0"
                aria-label="Chiudi"
              >
                <X size={15} className="text-white/50" />
              </button>
            </div>

            {/* ── Vendor list ───────────────────────────────────────────────── */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {vendors.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full gap-3 py-16 text-center">
                  <span className="text-4xl opacity-30">{meta?.emoji}</span>
                  <p className="text-sm text-white/30">
                    Nessun fornitore disponibile per questa categoria.
                  </p>
                </div>
              ) : (
                vendors.map((vendor, i) => (
                  <DrawerVendorCard
                    key={vendor.name}
                    vendor={vendor}
                    isSelected={currentSelection?.name === vendor.name}
                    index={i}
                    onSelect={() => selectVendor(vendor)}
                  />
                ))
              )}
            </div>

            {/* ── Confirm footer ─────────────────────────────────────────────── */}
            {currentSelection && (
              <motion.div
                initial={{ y: 16, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.25 }}
                className="flex-shrink-0 px-4 py-4 border-t border-white/6 bg-[#0D0D15]"
              >
                <button
                  onClick={closeDrawer}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-rose-500 to-orange-400
                             text-white font-bold text-sm flex items-center justify-center gap-2
                             hover:opacity-90 active:scale-[0.98] transition-all
                             shadow-lg shadow-rose-500/20"
                >
                  Conferma {currentSelection.name.split(' ').slice(0, 2).join(' ')}
                  <ArrowRight size={15} />
                </button>
              </motion.div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
