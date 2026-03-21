'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { useRouter } from 'next/navigation'
import { useOnboardingStore } from '@/lib/store'
import { getMockPlan } from '@/lib/ai'
import toast from 'react-hot-toast'
import StepButton from '@/components/ui/StepButton'
import { User, Mail, Phone, Lock, Sparkles } from 'lucide-react'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function StepContact() {
  const { data, updateData, setPlan, setGenerating, isGenerating, setEventId } = useOnboardingStore()
  const router = useRouter()
  const [errors, setErrors] = useState<Record<string, string>>({})

  const validate = () => {
    const errs: Record<string, string> = {}
    if (!data.contactName.trim()) errs.name = 'Name is required'
    if (!data.contactEmail.trim() || !EMAIL_REGEX.test(data.contactEmail))
      errs.email = 'Please enter a valid email'
    return errs
  }

  const handleSubmit = async () => {
    const errs = validate()
    if (Object.keys(errs).length) {
      setErrors(errs)
      return
    }
    setErrors({})
    setGenerating(true)

    try {
      const response = await fetch('/api/generate-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })

      if (response.status === 429) {
        toast.error('Too many requests. Please wait a few minutes.')
        return
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error || 'Failed to generate plan')
      }

      const result = await response.json()
      setPlan(result.plan)
      setEventId(result.eventId)
      router.push(`/dashboard?id=${result.eventId}`)
    } catch (err) {
      console.error('Plan generation error:', err)
      // Fallback to mock plan for development
      const mockPlan = getMockPlan(data)
      setPlan(mockPlan)
      toast('Plan created in demo mode', { icon: '\u2139\uFE0F' })
      router.push('/dashboard')
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Teaser card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="p-4 rounded-2xl bg-gradient-to-br from-rose-500/15 to-orange-400/10 border border-rose-500/20 flex items-start gap-3"
      >
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-rose-500 to-orange-400 flex items-center justify-center flex-shrink-0">
          <Sparkles size={15} className="text-white" />
        </div>
        <div className="text-sm">
          <div className="font-semibold mb-0.5 text-white">Your plan is almost ready</div>
          <div className="text-white/50 text-xs">
            Optimised budget, selected vendors, complete timeline. I&apos;ll send it all via email.
          </div>
        </div>
      </motion.div>

      {/* Form fields */}
      <div className="space-y-3">
        {/* Name */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <div className="relative">
            <User size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30" />
            <input
              type="text"
              value={data.contactName}
              onChange={(e) => updateData({ contactName: e.target.value })}
              placeholder="Your name"
              className={`w-full bg-white/5 border rounded-2xl px-4 py-4 pl-11 text-white placeholder-white/30 focus:outline-none transition-colors ${
                errors.name ? 'border-red-500/50' : 'border-white/10 focus:border-rose-500/50'
              }`}
            />
          </div>
          {errors.name && <p className="text-red-400 text-xs mt-1 ml-2">{errors.name}</p>}
        </motion.div>

        {/* Email */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
          <div className="relative">
            <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30" />
            <input
              type="email"
              value={data.contactEmail}
              onChange={(e) => updateData({ contactEmail: e.target.value })}
              placeholder="Your email"
              className={`w-full bg-white/5 border rounded-2xl px-4 py-4 pl-11 text-white placeholder-white/30 focus:outline-none transition-colors ${
                errors.email ? 'border-red-500/50' : 'border-white/10 focus:border-rose-500/50'
              }`}
            />
          </div>
          {errors.email && <p className="text-red-400 text-xs mt-1 ml-2">{errors.email}</p>}
        </motion.div>

        {/* Phone (optional) */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <div className="relative">
            <Phone size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30" />
            <input
              type="tel"
              value={data.contactPhone}
              onChange={(e) => updateData({ contactPhone: e.target.value })}
              placeholder="Phone (optional)"
              className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-4 pl-11 text-white placeholder-white/30 focus:outline-none focus:border-rose-500/50 transition-colors"
            />
          </div>
        </motion.div>
      </div>

      {/* Privacy note */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
        className="flex items-start gap-2 text-xs text-white/25"
      >
        <Lock size={11} className="mt-0.5 flex-shrink-0" />
        <span>Your data is protected. We never share it with third parties.</span>
      </motion.div>

      <StepButton
        onClick={handleSubmit}
        disabled={!data.contactName || !data.contactEmail}
        loading={isGenerating}
      >
        Create my event plan
      </StepButton>
    </div>
  )
}
