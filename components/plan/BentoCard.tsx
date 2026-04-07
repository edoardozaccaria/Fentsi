'use client'

import { motion } from 'framer-motion'
import Image from 'next/image'
import { Plus, Star, CheckCircle2, RefreshCw, X, MapPin } from 'lucide-react'
import { VendorSuggestion } from '@/types/event'
import { formatCurrency } from '@/lib/utils'
import { useEventPlanStore } from '@/lib/event-plan-store'

// ── Category metadata shared across plan components ──────────────────────────
export const CATEGORY_META: Record<
  string,
  { emoji: string; label: string; subtitle: string }
> = {
  venue:           { emoji: '🏛️', label: 'Venue',            subtitle: 'Dove si svolge il tuo evento' },
  catering:        { emoji: '🍽️', label: 'Catering',         subtitle: 'Il banchetto che ricorderanno' },
  photography:     { emoji: '📸', label: 'Fotografo',        subtitle: 'I momenti da conservare' },
  video:           { emoji: '🎬', label: 'Videomaker',       subtitle: 'Il film del tuo evento' },
  flowers_decor:   { emoji: '💐', label: 'Fiori & Décor',    subtitle: "L'atmosfera che hai immaginato" },
  music:           { emoji: '🎵', label: 'Musica',           subtitle: 'La colonna sonora perfetta' },
  wedding_cake:    { emoji: '🎂', label: 'Wedding Cake',     subtitle: 'La torta dei tuoi sogni' },
  transport:       { emoji: '🚗', label: 'Trasporti',        subtitle: 'Arriva in grande stile' },
  entertainment:   { emoji: '✨', label: 'Intrattenimento',  subtitle: 'Sorprendi i tuoi ospiti' },
  lighting:        { emoji: '💡', label: 'Illuminazione',    subtitle: 'La luce giusta per ogni momento' },
  wedding_planner: { emoji: '📋', label: 'Wedding Planner', subtitle: 'Il tuo supporto professionale' },
}

export function getCategoryMeta(category: string) {
  const key = category.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z_]/g, '')
  return (
    CATEGORY_META[key] ??
    CATEGORY_META[
      Object.keys(CATEGORY_META).find((k) => key.includes(k) || k.includes(key)) ?? ''
    ] ?? { emoji: '🏷️', label: category, subtitle: 'Scegli il fornitore ideale' }
  )
}

// ── Props ─────────────────────────────────────────────────────────────────────
interface BentoCardProps {
  category: string
  vendor?: VendorSuggestion
  index: number
}

// ── Empty state card ──────────────────────────────────────────────────────────
function EmptyCard({ category, index }: { category: string; index: number }) {
  const meta = getCategoryMeta(category)
  const { openDrawer } = useEventPlanStore()

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: index * 0.06, duration: 0.45, ease: [0.25, 0.46, 0.45, 0.94] }}
      whileTap={{ scale: 0.97, transition: { duration: 0.12 } }}
      onClick={() => openDrawer(category)}
      className="relative h-full min-h-[196px] rounded-3xl border-2 border-dashed border-white/10
                 bg-white/[0.015] hover:bg-white/[0.03] hover:border-white/20
                 cursor-pointer transition-colors duration-300 flex flex-col
                 items-center justify-center gap-3 p-6 group overflow-hidden"
    >
      {/* Subtle radial glow on hover */}
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500
                      bg-gradient-radial from-rose-500/6 via-transparent to-transparent" />

      <span className="text-3xl opacity-40 group-hover:opacity-70 transition-opacity duration-300">
        {meta.emoji}
      </span>

      <motion.div
        className="w-9 h-9 rounded-full border border-white/12 group-hover:border-rose-500/40
                   bg-white/5 group-hover:bg-rose-500/10 flex items-center justify-center
                   transition-all duration-300"
        whileHover={{ rotate: 90, transition: { duration: 0.25 } }}
      >
        <Plus size={16} className="text-white/30 group-hover:text-rose-400 transition-colors duration-300" />
      </motion.div>

      <div className="text-center">
        <p className="text-xs font-semibold text-white/35 group-hover:text-white/55 transition-colors duration-300">
          Aggiungi {meta.label}
        </p>
        <p className="text-[10px] text-white/18 mt-0.5 leading-relaxed">{meta.subtitle}</p>
      </div>
    </motion.div>
  )
}

// ── Filled state card ─────────────────────────────────────────────────────────
function FilledCard({
  category,
  vendor,
  index,
}: {
  category: string
  vendor: VendorSuggestion
  index: number
}) {
  const meta = getCategoryMeta(category)
  const { openDrawer, removeVendor } = useEventPlanStore()

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.93 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: index * 0.06, duration: 0.5, ease: [0.34, 1.56, 0.64, 1] }}
      // ── Task 3: hover scale (desktop) + tap feedback ──
      whileHover={{ scale: 1.02, transition: { duration: 0.45, ease: [0.25, 0.46, 0.45, 0.94] } }}
      whileTap={{ scale: 0.98, transition: { duration: 0.12 } }}
      className="relative h-full min-h-[196px] rounded-3xl overflow-hidden
                 border border-white/10 cursor-pointer group
                 shadow-xl hover:shadow-2xl transition-shadow duration-500"
    >
      {/* Background image or gradient */}
      {vendor.photoUrl ? (
        <>
          <Image
            src={vendor.photoUrl}
            alt={vendor.name}
            fill
            className="object-cover transition-transform duration-700 group-hover:scale-105 blur-[2px]"
            unoptimized
          />
          <div className="absolute inset-0 bg-black/55 group-hover:bg-black/45 transition-colors duration-500" />
        </>
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-rose-500/20 via-orange-400/8 to-surface-2">
          <span className="absolute inset-0 flex items-center justify-center text-7xl opacity-10">
            {meta.emoji}
          </span>
        </div>
      )}

      {/* Bottom gradient scrim */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />

      {/* Top: category pill + action buttons */}
      <div className="absolute top-3.5 left-3.5 right-3.5 flex items-start justify-between">
        {/* ── Task 3: glassmorphism badge ── */}
        <span className="px-2.5 py-1 rounded-full backdrop-blur-md bg-black/40 border border-white/12
                         text-[10px] font-semibold text-white">
          {meta.emoji} {meta.label}
        </span>

        {/* Action buttons — revealed on hover */}
        <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <button
            onClick={(e) => { e.stopPropagation(); openDrawer(category) }}
            className="w-7 h-7 rounded-full backdrop-blur-md bg-black/40 border border-white/15
                       hover:bg-white/25 flex items-center justify-center transition-colors"
            title="Cambia fornitore"
          >
            <RefreshCw size={12} className="text-white" />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); removeVendor(category) }}
            className="w-7 h-7 rounded-full backdrop-blur-md bg-black/40 border border-white/15
                       hover:bg-rose-500/60 flex items-center justify-center transition-colors"
            title="Rimuovi"
          >
            <X size={12} className="text-white" />
          </button>
        </div>
      </div>

      {/* Selected badge — visible when NOT hovering */}
      <div className="absolute top-3.5 right-3.5 group-hover:opacity-0 transition-opacity duration-200">
        <div className="flex items-center gap-1 px-2 py-1 rounded-full
                        backdrop-blur-md bg-black/40 border border-rose-500/30">
          <CheckCircle2 size={10} className="text-rose-400" />
          <span className="text-[9px] text-rose-300 font-semibold">Selezionato</span>
        </div>
      </div>

      {/* Bottom content */}
      <div
        className="absolute bottom-0 left-0 right-0 p-4 cursor-pointer"
        onClick={() => openDrawer(category)}
      >
        <h3 className="font-bold text-white text-base leading-tight truncate mb-1">
          {vendor.name}
        </h3>

        <div className="flex items-center gap-2 flex-wrap">
          {vendor.rating > 0 && (
            <div className="flex items-center gap-1">
              <Star size={10} fill="#fbbf24" className="text-amber-400" />
              <span className="text-xs font-semibold text-white/70">{vendor.rating}</span>
            </div>
          )}
          {vendor.address && (
            <div className="flex items-center gap-1 min-w-0">
              <MapPin size={9} className="text-white/30 flex-shrink-0" />
              <span className="text-[10px] text-white/40 truncate">{vendor.address}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between mt-2">
          <span className="text-xs text-white/50 font-medium">{vendor.priceRange}</span>
          {vendor.budgetAllocation ? (
            <span className="text-xs font-bold text-rose-300">
              {formatCurrency(vendor.budgetAllocation)}
            </span>
          ) : null}
        </div>
      </div>

      {/* Hover ring glow */}
      <div className="absolute inset-0 rounded-3xl border-2 border-transparent
                      group-hover:border-rose-500/30 transition-all duration-300
                      shadow-[inset_0_0_30px_rgba(244,63,94,0)] group-hover:shadow-[inset_0_0_30px_rgba(244,63,94,0.08)]" />
    </motion.div>
  )
}

// ── Exported BentoCard ────────────────────────────────────────────────────────
export default function BentoCard({ category, vendor, index }: BentoCardProps) {
  if (vendor) {
    return <FilledCard category={category} vendor={vendor} index={index} />
  }
  return <EmptyCard category={category} index={index} />
}
