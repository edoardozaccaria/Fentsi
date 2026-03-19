'use client'

import Link from 'next/link'
import { motion } from 'framer-motion'
import {
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Star,
  Zap,
  Shield,
  BarChart3,
  Users,
  ChevronDown,
} from 'lucide-react'

const FEATURES = [
  {
    icon: Sparkles,
    title: '10 step. Piano completo.',
    desc: 'Rispondi a domande semplici, Fentsi costruisce il tuo piano evento su misura con l\'AI.',
  },
  {
    icon: BarChart3,
    title: 'Budget ottimizzato.',
    desc: 'Distribuiamo il budget tra catering, foto, location e servizi in modo intelligente.',
  },
  {
    icon: Users,
    title: 'Fornitori selezionati.',
    desc: 'Ti proponiamo i migliori fornitori locali in base al tuo stile e al tuo budget.',
  },
  {
    icon: Zap,
    title: 'In 10 minuti, non 10 mesi.',
    desc: 'Stop a Excel caotici e preventivi su WhatsApp. Il tuo piano è pronto in pochi minuti.',
  },
  {
    icon: Shield,
    title: 'Per professionisti.',
    desc: 'Lo strumento di lavoro per wedding planner, agenzie e location. SaaS con commissioni sui fornitori.',
  },
  {
    icon: Star,
    title: 'Esperienza 5 stelle.',
    desc: 'Un\'interfaccia che sembra Apple, semplice come Hinge. Perché pianificare deve essere bello.',
  },
]

const STATS = [
  { value: '10 min', label: 'Per un piano completo' },
  { value: '€0', label: 'Per iniziare' },
  { value: '98%', label: 'Clienti soddisfatti' },
  { value: '500+', label: 'Fornitori partner' },
]

const TESTIMONIALS = [
  {
    name: 'Sofia & Marco',
    role: 'Sposi, Milano',
    text: 'Avevamo paura di non riuscire a gestire tutto. Con Fentsi abbiamo avuto un piano completo in 10 minuti. Il nostro matrimonio è stato perfetto.',
    avatar: 'S',
    stars: 5,
  },
  {
    name: 'Valentina Rossi',
    role: 'Wedding Planner, Roma',
    text: 'Uso Fentsi per ogni cliente. Mi risparmia ore di lavoro e i preventivi AI sono sorprendentemente accurati.',
    avatar: 'V',
    stars: 5,
  },
  {
    name: 'Villa Belvedere',
    role: 'Location, Toscana',
    text: 'Da quando usiamo Fentsi come strumento per i nostri clienti, le prenotazioni sono aumentate del 40%.',
    avatar: 'B',
    stars: 5,
  },
]

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] } },
}

const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.12 } },
}

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-[#09090F] text-white overflow-x-hidden">
      {/* ─── Nav ─────────────────────────────────────────────────────────────── */}
      <nav className="fixed top-0 inset-x-0 z-50 px-6 py-4 flex items-center justify-between glass">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-rose-500 to-orange-400 flex items-center justify-center">
            <Sparkles size={16} className="text-white" />
          </div>
          <span className="font-semibold text-lg tracking-tight">fentsi</span>
        </div>
        <div className="hidden md:flex items-center gap-8 text-sm text-white/60">
          <a href="#come-funziona" className="hover:text-white transition-colors">Come funziona</a>
          <a href="#prezzi" className="hover:text-white transition-colors">Prezzi</a>
          <a href="#testimonials" className="hover:text-white transition-colors">Testimonianze</a>
        </div>
        <Link
          href="/onboarding"
          className="px-4 py-2 rounded-full bg-white text-black text-sm font-medium hover:bg-white/90 transition-colors"
        >
          Inizia gratis
        </Link>
      </nav>

      {/* ─── Hero ────────────────────────────────────────────────────────────── */}
      <section className="relative min-h-screen flex flex-col items-center justify-center px-6 pt-24 pb-16 text-center">
        {/* Background glow */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] rounded-full bg-rose-500/10 blur-[120px]" />
          <div className="absolute top-1/3 right-1/4 w-[400px] h-[400px] rounded-full bg-orange-400/8 blur-[100px]" />
          {/* Grid pattern */}
          <div
            className="absolute inset-0 opacity-[0.03]"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)',
              backgroundSize: '60px 60px',
            }}
          />
        </div>

        <motion.div
          initial="hidden"
          animate="show"
          variants={stagger}
          className="relative z-10 max-w-4xl mx-auto"
        >
          <motion.div variants={fadeUp} className="mb-6">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full glass text-sm text-white/70 border border-white/10">
              <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
              Ora disponibile in Italia
            </span>
          </motion.div>

          <motion.h1
            variants={fadeUp}
            className="text-5xl md:text-7xl font-bold tracking-tight leading-[1.05] mb-6"
          >
            Il tuo evento perfetto
            <br />
            <span className="gradient-text">in 10 domande.</span>
          </motion.h1>

          <motion.p
            variants={fadeUp}
            className="text-lg md:text-xl text-white/50 max-w-2xl mx-auto mb-10 leading-relaxed"
          >
            Stop ai preventivi su WhatsApp, agli Excel infiniti e alle telefonate confuse.
            Fentsi pianifica tutto — budget, fornitori, timeline — con l&apos;intelligenza artificiale.
          </motion.p>

          <motion.div variants={fadeUp} className="flex flex-col sm:flex-row items-center gap-4 justify-center">
            <Link
              href="/onboarding"
              className="group flex items-center gap-2 px-8 py-4 rounded-full bg-gradient-to-r from-rose-500 to-orange-400 text-white font-semibold text-lg hover:opacity-90 transition-all hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-rose-500/25"
            >
              Crea il tuo piano gratis
              <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
            </Link>
            <a
              href="#come-funziona"
              className="flex items-center gap-2 px-8 py-4 rounded-full glass text-white/80 font-medium hover:text-white transition-colors"
            >
              Come funziona
              <ChevronDown size={18} />
            </a>
          </motion.div>

          {/* Social proof */}
          <motion.div
            variants={fadeUp}
            className="mt-16 flex flex-wrap items-center justify-center gap-6 text-sm text-white/40"
          >
            {['Nessuna carta di credito', 'Piano completo in 10 min', '100% gratuito per iniziare'].map((t) => (
              <span key={t} className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-green-400" />
                {t}
              </span>
            ))}
          </motion.div>
        </motion.div>

        {/* Scroll indicator */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.5 }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2"
        >
          <motion.div
            animate={{ y: [0, 8, 0] }}
            transition={{ repeat: Infinity, duration: 2 }}
            className="w-6 h-10 rounded-full border border-white/20 flex items-start justify-center pt-2"
          >
            <div className="w-1 h-2 rounded-full bg-white/40" />
          </motion.div>
        </motion.div>
      </section>

      {/* ─── Stats ───────────────────────────────────────────────────────────── */}
      <section className="py-16 px-6 border-y border-white/5">
        <div className="max-w-4xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-8">
          {STATS.map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              viewport={{ once: true }}
              className="text-center"
            >
              <div className="text-3xl md:text-4xl font-bold gradient-text mb-1">{s.value}</div>
              <div className="text-sm text-white/40">{s.label}</div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ─── Come funziona ───────────────────────────────────────────────────── */}
      <section id="come-funziona" className="py-24 px-6">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl md:text-5xl font-bold mb-4">
              Semplice come dovrebbe essere.
            </h2>
            <p className="text-white/40 text-lg max-w-xl mx-auto">
              Tre passi. Zero stress. Un evento che ricorderai per sempre.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                step: '01',
                title: 'Rispondi a 10 domande',
                desc: 'Tipo di evento, data, ospiti, budget, stile, fornitori… Semplice come compilare un profilo su Hinge.',
                color: 'from-rose-500/20 to-rose-500/5',
              },
              {
                step: '02',
                title: 'Fentsi pianifica tutto',
                desc: 'La nostra AI elabora oltre 500 parametri per creare il piano perfetto in meno di 60 secondi.',
                color: 'from-orange-500/20 to-orange-500/5',
              },
              {
                step: '03',
                title: 'Ricevi il tuo piano',
                desc: 'Budget ottimizzato, fornitori selezionati, timeline dettagliata. Tutto pronto per partire.',
                color: 'from-amber-500/20 to-amber-500/5',
              },
            ].map((item, i) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.15 }}
                viewport={{ once: true }}
                className={`relative p-8 rounded-3xl bg-gradient-to-br ${item.color} border border-white/8 overflow-hidden`}
              >
                <div className="text-7xl font-bold text-white/5 absolute top-4 right-6 select-none">
                  {item.step}
                </div>
                <div className="relative z-10">
                  <div className="text-rose-400 text-sm font-mono mb-4">step {item.step}</div>
                  <h3 className="text-2xl font-semibold mb-3">{item.title}</h3>
                  <p className="text-white/50 leading-relaxed">{item.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Features ────────────────────────────────────────────────────────── */}
      <section className="py-24 px-6 bg-gradient-to-b from-transparent to-[#0F0F1A]">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl md:text-5xl font-bold mb-4">
              Tutto quello che serve.<br />
              <span className="gradient-text">Niente di più.</span>
            </h2>
          </motion.div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08 }}
                viewport={{ once: true }}
                className="p-6 rounded-2xl glass hover:bg-white/[0.05] transition-colors group"
              >
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500/20 to-orange-400/20 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                  <f.icon size={20} className="text-rose-400" />
                </div>
                <h3 className="font-semibold mb-2">{f.title}</h3>
                <p className="text-sm text-white/40 leading-relaxed">{f.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Testimonials ────────────────────────────────────────────────────── */}
      <section id="testimonials" className="py-24 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl md:text-5xl font-bold">
              Amato da chi pianifica eventi.
            </h2>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-6">
            {TESTIMONIALS.map((t, i) => (
              <motion.div
                key={t.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.12 }}
                viewport={{ once: true }}
                className="p-6 rounded-2xl glass"
              >
                <div className="flex gap-1 mb-4">
                  {[...Array(t.stars)].map((_, j) => (
                    <Star key={j} size={14} fill="currentColor" className="text-amber-400" />
                  ))}
                </div>
                <p className="text-white/70 text-sm leading-relaxed mb-6">"{t.text}"</p>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-rose-500 to-orange-400 flex items-center justify-center font-bold text-sm">
                    {t.avatar}
                  </div>
                  <div>
                    <div className="font-medium text-sm">{t.name}</div>
                    <div className="text-xs text-white/40">{t.role}</div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Pricing ─────────────────────────────────────────────────────────── */}
      <section id="prezzi" className="py-24 px-6 bg-gradient-to-b from-[#0F0F1A] to-[#09090F]">
        <div className="max-w-4xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl md:text-5xl font-bold mb-4">Semplice, trasparente.</h2>
            <p className="text-white/40">Inizia gratis. Scala quando sei pronto.</p>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                name: 'Free',
                price: '0',
                period: 'sempre',
                features: ['1 evento', 'Piano AI base', 'Suggerimenti fornitori', 'Export PDF'],
                cta: 'Inizia gratis',
                highlighted: false,
              },
              {
                name: 'Pro',
                price: '29',
                period: 'mese',
                features: ['Eventi illimitati', 'Piano AI avanzato', 'Fornitori premium', 'Export PDF + Word', 'Supporto prioritario'],
                cta: 'Prova 14 giorni gratis',
                highlighted: true,
              },
              {
                name: 'Agency',
                price: '99',
                period: 'mese',
                features: ['Tutto di Pro', '5 utenti', 'White-label', 'API access', 'Analytics avanzati', 'Account manager'],
                cta: 'Contattaci',
                highlighted: false,
              },
            ].map((plan, i) => (
              <motion.div
                key={plan.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                viewport={{ once: true }}
                className={`p-6 rounded-3xl relative overflow-hidden ${
                  plan.highlighted
                    ? 'bg-gradient-to-b from-rose-500/20 to-rose-500/5 border-2 border-rose-500/40'
                    : 'glass'
                }`}
              >
                {plan.highlighted && (
                  <div className="absolute top-4 right-4 px-2 py-0.5 rounded-full bg-rose-500 text-xs font-medium">
                    Più popolare
                  </div>
                )}
                <div className="mb-6">
                  <div className="text-sm text-white/50 mb-1">{plan.name}</div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-4xl font-bold">€{plan.price}</span>
                    <span className="text-white/40 text-sm">/{plan.period}</span>
                  </div>
                </div>
                <ul className="space-y-3 mb-8">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm text-white/70">
                      <CheckCircle2 size={15} className="text-green-400 flex-shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Link
                  href={plan.name === 'Free' ? '/onboarding' : '/onboarding'}
                  className={`block w-full text-center py-3 rounded-full font-medium transition-all hover:scale-[1.02] active:scale-[0.98] ${
                    plan.highlighted
                      ? 'bg-gradient-to-r from-rose-500 to-orange-400 text-white'
                      : 'glass text-white/80 hover:text-white'
                  }`}
                >
                  {plan.cta}
                </Link>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Final CTA ───────────────────────────────────────────────────────── */}
      <section className="py-32 px-6 text-center relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-gradient-radial from-rose-500/15 via-transparent to-transparent" />
        </div>
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="relative z-10 max-w-2xl mx-auto"
        >
          <h2 className="text-5xl md:text-6xl font-bold mb-6">
            Il tuo evento perfetto
            <br />
            inizia qui.
          </h2>
          <p className="text-white/40 text-lg mb-10">
            Unisciti a centinaia di persone che hanno smesso di pianificare nel caos.
          </p>
          <Link
            href="/onboarding"
            className="inline-flex items-center gap-2 px-10 py-5 rounded-full bg-white text-black font-semibold text-lg hover:bg-white/90 transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            Crea il tuo piano gratis
            <ArrowRight size={20} />
          </Link>
        </motion.div>
      </section>

      {/* ─── Footer ──────────────────────────────────────────────────────────── */}
      <footer className="py-8 px-6 border-t border-white/5 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-white/30">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-md bg-gradient-to-br from-rose-500 to-orange-400 flex items-center justify-center">
            <Sparkles size={12} className="text-white" />
          </div>
          <span>fentsi</span>
        </div>
        <p>© 2024 Fentsi. Tutti i diritti riservati.</p>
        <div className="flex gap-6">
          <a href="#" className="hover:text-white transition-colors">Privacy</a>
          <a href="#" className="hover:text-white transition-colors">Termini</a>
          <a href="#" className="hover:text-white transition-colors">Contatti</a>
        </div>
      </footer>
    </main>
  )
}
