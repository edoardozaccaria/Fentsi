import { create } from 'zustand'
import { VendorSuggestion, EventPlan, EventType } from '@/types/event'

interface EventPlanState {
  // Core event data
  plan: EventPlan | null
  budget: number
  eventType: EventType | null
  eventDate: string | null

  // Selected vendors — one per category, keyed by category string
  selectedVendors: Record<string, VendorSuggestion>

  // UI state
  isVendorDrawerOpen: boolean
  activeCategoryForDrawer: string | null

  // Actions
  setPlan: (
    plan: EventPlan,
    budget: number,
    eventType: EventType | null,
    eventDate: string | null
  ) => void
  selectVendor: (vendor: VendorSuggestion) => void
  removeVendor: (category: string) => void
  openDrawer: (category: string) => void
  closeDrawer: () => void
  reset: () => void
}

export const useEventPlanStore = create<EventPlanState>((set) => ({
  plan: null,
  budget: 0,
  eventType: null,
  eventDate: null,
  selectedVendors: {},
  isVendorDrawerOpen: false,
  activeCategoryForDrawer: null,

  setPlan: (plan, budget, eventType, eventDate) => {
    set({ plan, budget, eventType, eventDate, selectedVendors: {} })
  },

  selectVendor: (vendor) =>
    set((state) => ({
      selectedVendors: { ...state.selectedVendors, [vendor.category]: vendor },
      isVendorDrawerOpen: false,
    })),

  removeVendor: (category) =>
    set((state) => {
      const next = { ...state.selectedVendors }
      delete next[category]
      return { selectedVendors: next }
    }),

  openDrawer: (category) =>
    set({ activeCategoryForDrawer: category, isVendorDrawerOpen: true }),

  closeDrawer: () => set({ isVendorDrawerOpen: false }),

  reset: () =>
    set({
      plan: null,
      budget: 0,
      eventType: null,
      eventDate: null,
      selectedVendors: {},
      isVendorDrawerOpen: false,
      activeCategoryForDrawer: null,
    }),
}))

// ── Pure helpers ──────────────────────────────────────────────────────────────

export function computeTotalSpent(
  selectedVendors: Record<string, VendorSuggestion>
): number {
  return Object.values(selectedVendors).reduce(
    (sum, v) => sum + (v.budgetAllocation ?? 0),
    0
  )
}

export function computeBudgetPercent(spent: number, budget: number): number {
  if (budget <= 0) return 0
  return Math.min((spent / budget) * 100, 100)
}

/** Returns Tailwind color token based on budget consumption */
export function getBudgetColor(percent: number): {
  ring: string
  text: string
  label: string
} {
  if (percent < 65) return { ring: '#22c55e', text: 'text-green-400', label: 'Ottimo' }
  if (percent < 85) return { ring: '#f59e0b', text: 'text-amber-400', label: 'Attenzione' }
  return { ring: '#f43f5e', text: 'text-rose-400', label: 'Limite' }
}
