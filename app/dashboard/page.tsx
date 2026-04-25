'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useOnboardingStore } from '@/lib/store'
import { Sparkles } from 'lucide-react'

export default function DashboardPage() {
  const router = useRouter()
  const planId = useOnboardingStore((s) => s.planId)

  useEffect(() => {
    if (planId) {
      router.replace(`/plan/${planId}`)
    } else {
      router.replace('/')
    }
  }, [planId, router])

  return (
    <div className="min-h-screen bg-[#09090F] flex items-center justify-center">
      <div className="flex items-center gap-2 text-white/40 text-sm animate-pulse">
        <Sparkles size={14} />
        Loading your plan…
      </div>
    </div>
  )
}
