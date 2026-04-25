import Link from 'next/link'
import { Sparkles } from 'lucide-react'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50">
      {/* Minimal top nav */}
      <nav className="sticky top-0 z-40 border-b border-slate-200 bg-white/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-rose-500 to-orange-400 flex items-center justify-center">
              <Sparkles size={13} className="text-white" />
            </div>
            <span className="font-semibold text-sm text-slate-900">fentsi</span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <Link href="/login" className="text-slate-500 hover:text-slate-900 transition-colors">Login</Link>
            <Link
              href="/onboarding"
              className="px-3 py-1.5 rounded-full bg-slate-900 text-white text-xs font-medium hover:bg-slate-700 transition-colors"
            >
              New plan
            </Link>
          </div>
        </div>
      </nav>
      <main>{children}</main>
    </div>
  )
}
