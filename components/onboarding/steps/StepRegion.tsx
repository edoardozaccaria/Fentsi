'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useOnboardingStore } from '@/lib/store'
import { MapPin, Globe, Loader2, CheckCircle2 } from 'lucide-react'
import StepButton from '@/components/ui/StepButton'

declare global {
  interface Window { google: typeof google }
}

interface Prediction {
  place_id: string
  description: string
  structured_formatting: { main_text: string; secondary_text: string }
}

const POPULAR_DESTINATIONS = [
  { label: 'Florence, Italy',     emoji: '🌿', desc: 'Hills & vineyards',  lat: 43.7696,  lng: 11.2558  },
  { label: 'Amalfi Coast, Italy', emoji: '⛵', desc: 'Sea & cliffs',        lat: 40.6340,  lng: 14.6026  },
  { label: 'Santorini, Greece',   emoji: '🏛️', desc: 'Iconic white views', lat: 36.3932,  lng: 25.4615  },
  { label: 'Paris, France',       emoji: '🗼', desc: 'City of light',       lat: 48.8566,  lng: 2.3522   },
  { label: 'Lake Como, Italy',    emoji: '🏔️', desc: 'Alpine elegance',    lat: 45.9764,  lng: 9.2708   },
  { label: 'Barcelona, Spain',    emoji: '🎨', desc: 'Art & architecture',  lat: 41.3851,  lng: 2.1734   },
  { label: 'Tuscany, Italy',      emoji: '🍷', desc: 'Countryside romance', lat: 43.7711,  lng: 11.2486  },
  { label: 'Rome, Italy',         emoji: '🏟️', desc: 'Eternal city',       lat: 41.9028,  lng: 12.4964  },
  { label: 'Bali, Indonesia',     emoji: '🌺', desc: 'Tropical paradise',   lat: -8.4095,  lng: 115.1889 },
  { label: 'Dubai, UAE',          emoji: '✨', desc: 'Luxury & skyline',     lat: 25.2048,  lng: 55.2708  },
]

function loadGoogleScript(apiKey: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && window.google?.maps?.places) { resolve(); return }
    const existing = document.getElementById('gplaces')
    if (existing) { existing.addEventListener('load', () => resolve()); return }
    const s = document.createElement('script')
    s.id = 'gplaces'
    s.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places&language=en`
    s.async = true; s.defer = true
    s.onload = () => resolve()
    document.head.appendChild(s)
  })
}

export default function StepRegion() {
  const { data, updateData, nextStep } = useOnboardingStore()
  const [inputValue, setInputValue]   = useState(data.region || '')
  const [predictions, setPredictions] = useState<Prediction[]>([])
  const [loading, setLoading]         = useState(false)
  const [confirmed, setConfirmed]     = useState(!!data.region)
  const [ready, setReady]             = useState(false)
  const acService = useRef<google.maps.places.AutocompleteService | null>(null)
  const geocoder  = useRef<google.maps.Geocoder | null>(null)
  const timer     = useRef<NodeJS.Timeout>()

  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_GOOGLE_PLACES_API_KEY
    if (!key) return
    loadGoogleScript(key).then(() => {
      acService.current = new window.google.maps.places.AutocompleteService()
      geocoder.current  = new window.google.maps.Geocoder()
      setReady(true)
    })
  }, [])

  const search = useCallback((query: string) => {
    if (!acService.current) return
    setLoading(true)
    acService.current.getPlacePredictions(
      { input: query, types: ['(cities)'], language: 'en' },
      (results, status) => {
        setLoading(false)
        setPredictions(status === 'OK' && results ? (results as Prediction[]) : [])
      }
    )
  }, [])

  const handleInput = (val: string) => {
    setInputValue(val)
    setConfirmed(false)
    updateData({ region: val.trim() || null, locationLat: null, locationLng: null, locationPlaceId: null })
    clearTimeout(timer.current)
    if (val.length > 2) timer.current = setTimeout(() => search(val), 350)
    else setPredictions([])
  }

  const geocodePlaceId = useCallback((placeId: string, label: string) => {
    const set = (lat: number | null, lng: number | null) => {
      updateData({ region: label, locationPlaceId: placeId, locationLat: lat, locationLng: lng })
      setInputValue(label); setPredictions([]); setConfirmed(true)
    }
    if (!geocoder.current) { set(null, null); return }
    geocoder.current.geocode({ placeId }, (results, status) => {
      if (status === 'OK' && results?.[0]) {
        const loc = results[0].geometry.location
        set(loc.lat(), loc.lng())
      } else { set(null, null) }
    })
  }, [updateData])

  const handlePopular = (d: typeof POPULAR_DESTINATIONS[number]) => {
    setInputValue(d.label); setPredictions([]); setConfirmed(true)
    updateData({ region: d.label, locationLat: d.lat, locationLng: d.lng, locationPlaceId: null })
    setTimeout(() => nextStep(), 320)
  }

  return (
    <div className="space-y-4">
      {/* Search input */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="relative">
        {loading
          ? <Loader2 size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-rose-400 animate-spin" />
          : confirmed
            ? <CheckCircle2 size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-green-400" />
            : <Globe size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30" />
        }
        <input
          type="text"
          value={inputValue}
          onChange={(e) => handleInput(e.target.value)}
          placeholder="Type any city, region, or country…"
          className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-4 pl-11 text-white placeholder-white/30 focus:outline-none focus:border-rose-500/50 transition-colors"
          autoComplete="off"
        />

        {/* Predictions dropdown */}
        <AnimatePresence>
          {predictions.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              className="absolute top-full left-0 right-0 mt-2 bg-[#1A1A2E] border border-white/10 rounded-2xl overflow-hidden z-50 shadow-2xl"
            >
              {predictions.map((pred) => (
                <button
                  key={pred.place_id}
                  onClick={() => geocodePlaceId(pred.place_id, pred.description)}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/5 transition-colors text-left"
                >
                  <MapPin size={14} className="text-rose-400 flex-shrink-0" />
                  <div>
                    <div className="text-sm font-medium text-white">{pred.structured_formatting.main_text}</div>
                    <div className="text-xs text-white/40">{pred.structured_formatting.secondary_text}</div>
                  </div>
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Coordinates badge */}
      <AnimatePresence>
        {data.locationLat && data.locationLng && (
          <motion.p
            initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="flex items-center gap-1.5 text-xs text-green-400/70 px-1"
          >
            <CheckCircle2 size={11} />
            Location confirmed · real vendors will be searched near this area
          </motion.p>
        )}
      </AnimatePresence>

      {/* Popular destinations */}
      <div className="flex items-center gap-2 text-xs text-white/30 mt-2 mb-1">
        <MapPin size={11} /><span>Popular destinations</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {POPULAR_DESTINATIONS.map((d, i) => {
          const sel = data.region === d.label
          return (
            <motion.button
              key={d.label}
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
              whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
              onClick={() => handlePopular(d)}
              className={`flex items-center gap-3 p-3 rounded-2xl text-left transition-all border-2 ${
                sel ? 'border-rose-500 bg-rose-500/10' : 'border-white/8 bg-white/[0.03] hover:border-white/20'
              }`}
            >
              <span className="text-lg">{d.emoji}</span>
              <div className="min-w-0">
                <div className={`font-semibold text-xs truncate ${sel ? 'text-white' : 'text-white/80'}`}>{d.label}</div>
                <div className="text-xs text-white/40">{d.desc}</div>
              </div>
              {sel && (
                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}
                  className="ml-auto w-5 h-5 rounded-full bg-rose-500 flex-shrink-0">
                  <svg viewBox="0 0 20 20" fill="none" className="w-full h-full p-1">
                    <path d="M4 10L8 14L16 6" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </motion.div>
              )}
            </motion.button>
          )
        })}
      </div>

      <StepButton onClick={nextStep} disabled={!data.region} />
    </div>
  )
}
