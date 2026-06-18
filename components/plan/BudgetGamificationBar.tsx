'use client'

import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { Sparkles } from 'lucide-react'
import { formatCurrency } from '@/lib/utils'
import {
  useEventPlanStore,
  computeTotalSpent,
  computeBudgetPercent,
  getBudgetColor,
} from '@/lib/event-plan-store'

// ── SVG Ring ──────────────────────────────────────────────────────────────────
const RING_RADIUS = 42
const STROKE_WIDTH = 7
const CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

function BudgetRing({ percent, color }: { percent: number; color: string }) {
  const dashOffset = CIRCUMFERENCE * (1 - percent / 100)

  return (
    <svg width="108" height="108" viewBox="0 0 108 108" className="rotate-[-90deg]">
      {/* Track */}
      <circle
        cx="54"
        cy="54"
        r={RING_RADIUS}
        fill="none"
        stroke="rgba(255,255,255,0.06)"
        strokeWidth={STROKE_WIDTH}
      />
      {/* Progress */}
      <motion.circle
        cx="54"
        cy="54"
        r={RING_RADIUS}
        fill="none"
        stroke={color}
        strokeWidth={STROKE_WIDTH}
        strokeLinecap="round"
        strokeDasharray={CIRCUMFERENCE}
        initial={{ strokeDashoffset: CIRCUMFERENCE }}
        animate={{ strokeDashoffset: dashOffset }}
        transition={{ duration: 0.9, ease: [0.34, 1.56, 0.64, 1] }}
        style={{ filter: `drop-shadow(0 0 8px ${color}60)` }}
      />
    </svg>
  )
}

// ── Stat pill ─────────────────────────────────────────────────────────────────
function StatPill({
  label,
  value,
  highlight,
}: {
  label: string
  value: string
  highlight?: boolean
}) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className="text-[10px] uppercase tracking-widest text-white/30 font-medium">
        {label}
      </span>
      <span
        className={`text-sm font-bold tabular-nums ${
          highlight ? 'text-white' : 'text-white/60'
        }`}
      >
        {value}
      </span>
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────
export default function BudgetGamificationBar() {
  const { budget, selectedVendors } = useEventPlanStore()

  const spent = useMemo(
    () => computeTotalSpent(selectedVendors),
    [selectedVendors]
  )
  const percent = useMemo(
    () => computeBudgetPercent(spent, budget),
    [spent, budget]
  )
  const { ring, text, label } = useMemo(() => getBudgetColor(percent), [percent])
  const remaining = Math.max(budget - spent, 0)

  return (
    <motion.div
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] }}
      className="w-full rounded-3xl bg-white/[0.03] border border-white/8 backdrop-blur-sm p-5 flex items-center gap-6"
    >
      {/* Ring */}
      <div className="relative flex-shrink-0">
        <BudgetRing percent={percent} color={ring} />
        {/* Center text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-base font-extrabold text-white tabular-nums leading-none">
            {Math.round(percent)}%
          </span>
          <span className="text-[9px] text-white/30 uppercase tracking-wide mt-0.5">
            usato
          </span>
        </div>
      </div>

      {/* Stats */}
      <div className="flex-1 grid grid-cols-3 gap-4">
        <StatPill label="Budget totale" value={formatCurrency(budget)} highlight />
        <StatPill label="Speso" value={formatCurrency(spent)} />
        <StatPill label="Rimanente" value={formatCurrency(remaining)} />
      </div>

      {/* Status badge */}
      <motion.div
        key={label}
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.3 }}
        className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold"
        style={{
          background: `${ring}18`,
          border: `1px solid ${ring}35`,
          color: ring,
        }}
      >
        <Sparkles size={11} />
        {label}
      </motion.div>
    </motion.div>
  )
}
