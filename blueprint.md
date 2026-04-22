# Fentsi — Blueprint Tecnico

> Documento di riferimento architetturale per la migrazione in nuova repository.
> Stato: aprile 2026. Non genera codice — descrive strutture e meccaniche.

---

## 1. Data Model Map

### 1.1 Entità Fondamentali (Supabase)

Le tabelle nel database rispecchiano fedelmente il dominio applicativo. Di seguito le entità core con le loro colonne e relazioni.

#### `profiles`
Estende `auth.users` di Supabase. Contiene nome, avatar, locale, subscription tier (`free | pro | agency`). Una riga per ogni utente autenticato.

#### `events`
Un evento è l'istanza specifica di un'occasione (es. "Matrimonio Edoardo & Chiara, giugno 2026"). Campi chiave:
- `event_type`: enumerabile — `wedding | birthday | anniversary | corporate | christening | graduation | other`
- `event_date`: timestamp
- `guests_count`: integer
- `total_budget`: numeric (EUR)
- `location_lat`, `location_lng`, `location_place_id`: coordinate + identificatore Google Places
- `location_display`: stringa formattata per la UI (es. "Milano, MI")
- `status`: enum `draft | active | completed`
- `user_id`: FK → `profiles`

#### `plans`
Un piano è la "risposta AI" generata per un evento. Può esistere solo in relazione a un `event`. Campi chiave:
- `event_id`: FK → `events`
- `title`, `summary`: testo generato dall'AI
- `score`: integer (0–100), indice di completezza del piano
- `locale`: `it | en`
- `auto_rebalance`: boolean
- `last_step_completed`: integer (0–10, step del wizard)
- `consent`: boolean (privacy accettata)

#### `plan_allocations`
Una riga per ogni categoria di spesa, collegata al piano. Campi:
- `plan_id`: FK → `plans`
- `category`: `venue | catering | decor | entertainment | av | photo_video | misc`
- `percent`: numeric (0–100)
- `amount_eur`: numeric (calcolato da `totalBudget × percent / 100`)

#### `vendors`
I fornitori nel sistema, sia partner diretti che aggregati. Campi chiave:
- `type`: `venue | catering | entertainment | av | photo | decor | planner`
- `name`, `description`, `address`, `phone`, `website`
- `direct_partner`: boolean — se `true`, il fornitore è un "Fentsi Partner" (badge oro)
- `aggregator`: boolean — se `true`, viene da marketplace esterno
- `price_band`: `€ | €€ | €€€`
- `google_place_id`: referenza Google Places per arricchimento dati
- `photo_url`: URL immagine (Supabase Storage o 4sqi.net)
- `rating`: decimal; `review_count`: integer
- `active`: boolean

#### `vendor_matches`
Join table tra `plans` e `vendors`. Definisce quali fornitori sono stati suggeriti per quale piano e con quale ranking:
- `plan_id`: FK → `plans`
- `vendor_id`: FK → `vendors`
- `rank`: numeric — ordine di rilevanza (più alto = migliore match)
- `reason`: testo — spiegazione generata dall'AI ("ottimo per stile boho con budget medio")
- `direct_partner`: boolean (ridondante per performance query)
- `status`: `pending | quote_requested | confirmed`

#### `referrals`
Traccia i click su link affiliati verso fornitori esterni:
- `vendor_id`, `plan_id`, `user_id` (nullable per utenti non autenticati)
- `click_ts`: timestamp del click
- `conversion_ts`: timestamp della conversione (nullable fino all'acquisto)
- `utm_source`, `utm_medium`, `utm_campaign`: parametri tracking

#### `bookings`
Prenotazioni/preventivi richiesti a un fornitore:
- `vendor_id`, `plan_id`, `user_id`
- `deposit_amount`: numeric — calcolato come `max(500, round(totalBudget * 0.2 / 100) * 100)`
- `status`: `pending | confirmed | cancelled`

#### `pro_subscriptions`
- `user_id`, `stripe_subscription_id`, `plan_type`: `single | pro | agency`
- `current_period_end`, `cancel_at_period_end`

---

### 1.2 Tipi TypeScript Chiave

#### `types/event.ts`

```
OnboardingData — il DTO del wizard di onboarding (10 step → 1 struttura piatta):
  eventType: EventType | null
  eventDate: string | null
  guestsCount: number
  budget: number
  locationType: "chosen" | "ideas" | "help" | null
  locationDetails: string
  locationLat, locationLng, locationPlaceId: per geocoding
  styles: EventStyle[]          // es. ["romantic", "boho"]
  priorities: EventPriority[]   // es. ["photography", "venue"]
  services: EventService[]      // es. ["catering", "dj_music"]
  region: string | null
  contactName, contactEmail, contactPhone

EventPlan — il DTO restituito dall'AI:
  id, title, summary
  budgetBreakdown: BudgetBreakdown   // importi in EUR per categoria
  vendors: VendorSuggestion[]
  timeline: { date, task, priority: "high"|"medium"|"low" }[]
  tips: string[]
  score: number
  createdAt: string
  vendorsFromGooglePlaces?: boolean
  locationDisplay?: string

VendorSuggestion — fornitore suggerito dall'AI (può o meno esistere in DB):
  name, category, description, priceRange
  rating: number, reviewCount?: number
  tags: string[]
  googlePlaceId?, address?, phone?, website?
  googleMapsUri?, photoUrl?
  whyRecommended?: string
  budgetAllocation?: number          // importo suggerito in EUR
  productLinks?: { title, url, description }[]

BudgetBreakdown — mappa categoria → importo EUR:
  catering, photography, video, venue,
  flowers_decor, music, wedding_cake,
  attire, transport, other
```

#### `types/plans.ts`

```
AllocationCategory — enum dei settori di spesa del wizard avanzato:
  "venue" | "catering" | "decor" | "entertainment" | "av" | "photo_video" | "misc"

PlanDraft — stato del wizard in memoria/sessionStorage:
  id?, eventTypeId?, guestTierId?
  totalBudget?: number
  autoRebalance: boolean
  allocations: Record<AllocationCategory, number>   // percentuali 0–100
  choices: {
    venueStyle?: string
    cateringStyles?: string[]
    decorMood?: string
    extras?: string[]
  }
  brief: { description: string; assets: PlanBriefAsset[] }
  consent: boolean
  locale: "it" | "en"
  lastStepCompleted: number   // 0–10

PlanBriefAsset — allegato caricato dall'utente:
  id, type: "image"|"link"|"doc", url, title?, meta?

EventTypePreset — configurazione per tipo di evento (caricata da Supabase):
  id, name, minBudget
  guestTiers: string[]
  budgetPresets: { value: number; label: string }[]
```

---

### 1.3 Schemi Zod (`lib/validations.ts`)

#### `OnboardingDataSchema`
Valida l'intero DTO del wizard prima che venga inviato all'API `/api/generate-plan`.
Regole critiche:
- `budget`: `z.number().min(500).max(500000)` — budget minimo €500
- `guestsCount`: `z.number().min(1).max(5000)`
- `contactEmail`: `z.string().email()`
- `contactPhone`: regex `^\+?[0-9\s\-()]{7,20}$`
- `locationLat`, `locationLng`: optional, ma se presenti devono formare una coppia valida
- Tutte le stringhe libere passano per un sanitizer: `.transform(s => s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ''))` — rimuove caratteri di controllo, prevenendo injection

#### `VendorSearchSchema`
- `lat`, `lng`: required floats
- `categories`: array di categorie valide
- `radius`: integer (metri), default 5000, max 30000

#### `CheckoutSchema`
- `planType`: `"single" | "pro" | "agency"`
- `email`: `z.string().email()`

#### `BookingCheckoutSchema`
- `vendorId`, `planId`: UUID strings
- `depositAmount`: `z.number().min(100)`

---

### 1.4 Strutture Dati di Stato (Zustand)

#### `OnboardingStore` (localStorage, key: `fentsi-onboarding`)
Usato dal flusso di onboarding semplice (10 step → genera piano). Persiste `data`, `plan`, `eventId`, `step`. Il campo `plan: EventPlan | null` si popola dopo la chiamata AI.

#### `PlanWizardStore` (sessionStorage, key: `fentsi-plan-wizard`)
Usato dal wizard avanzato. Persiste solo `draft: PlanDraft`. Alla reidratazione, valida che `sum(allocations) ≤ 100` — se non valido, resetta a default.

**Default allocations** del wizard avanzato:
```
venue: 30%
catering: 30%
decor: 15%
entertainment: 10%
av: 5%
photo_video: 5%
misc: 5%
```

#### `VendorOnboardingStore` (localStorage, key: `fentsi-vendor-onboarding`)
Usato dal flusso di registrazione fornitore. Persiste `step` e `data` (ragione sociale, categoria, indirizzo, portfolio).

---

## 2. Core Mechanics & UI Logic

### 2.1 Calcolo Budget e Allocazioni

Il sistema di budget ha due livelli: il **wizard avanzato** (basato su percentuali per categoria) e il **piano AI** (importi assoluti in EUR per voce di spesa).

#### Wizard avanzato — logica delle percentuali
L'utente agisce su slider per categoria. Le regole sono:

1. **Somma vincolata a 100%** — la somma di tutte le allocazioni non può superare 100. Il `remainingBudget = 100 - sum(allocations)` viene mostrato come "disponibile".

2. **Auto-rebalance** — quando `autoRebalance: true` e l'utente aumenta una categoria di un delta positivo, il sistema riduce proporzionalmente le altre categorie non-zero:
   ```
   per ogni categoria != quella modificata:
     if allocations[cat] > 0:
       riduzione = delta × (allocations[cat] / sumAltreCategorie)
       allocations[cat] = max(0, allocations[cat] - riduzione)
   ```
   Se `autoRebalance: false`, l'utente agisce liberamente e vede il delta "non allocato".

3. **Clamp** — ogni valore è bloccato tra 0 e 100. Nessun valore negativo o >100 è possibile.

4. **Conversione in EUR** — `amount = totalBudget × percent / 100`. Questa conversione avviene sia nella UI (per mostrare l'importo stimato per categoria) che al salvataggio in `plan_allocations.amount_eur`.

#### Piano AI — budget per categoria
L'AI riceve `totalBudget`, `guestsCount`, `styles`, `priorities` e genera il `budgetBreakdown` con importi assoluti. La percentuale implicita è calcolata a posteriori per la visualizzazione.

**Default percentuali AI** (usate anche come mock plan se l'AI non è disponibile):
```
catering: 32%, venue: 22%, photography: 12%,
flowers_decor: 8%, music: 7%, video: 7%,
attire: 4%, wedding_cake: 3%, transport: 2%, other: 3%
```

**Budget tier** (usato dall'AI per calibrare le raccomandazioni):
```
budgetPerGuest < 40 → "budget"
budgetPerGuest < 80 → "mid-range"
budgetPerGuest < 150 → "premium"
budgetPerGuest ≥ 150 → "luxury"
```

#### Deposito suggerito (pagina piano)
```
depositSuggested = max(500, round(totalBudget × 0.20 / 100) × 100)
```
Minimo €500, 20% del budget arrotondato alla centinaia di euro più vicina.

---

### 2.2 BudgetRing — Logica SVG

`BudgetRing` è un cerchio SVG animato che mostra visivamente la percentuale di budget allocato.

**Geometria**:
- Raggio `r = 46`, centro `(50, 50)`, viewport 100×100
- `circumference = 2 × π × 46 ≈ 289.03`

**Calcolo**:
```
pct = min(allocated / total, 1.0)
strokeDashoffset = circumference × (1 - pct)
```
Un offset pari a `circumference` = cerchio completamente vuoto. Offset `0` = cerchio pieno.

**Animazione**: al mount, `strokeDashoffset` transita da `circumference` al valore calcolato con `transition: stroke-dashoffset 1.2s ease-out`. L'effetto è un cerchio che si "riempie" progressivamente.

**Colore**: il cerchio usa il colore del tipo di evento:
```
wedding → rose-500 (#f43f5e)
birthday → purple-500
anniversary → amber-500
corporate → blue-500
christening → sky-400
graduation → emerald-500
other → slate-400
```

Il testo centrale mostra la percentuale allocata o, se non calcolabile, "–".

---

### 2.3 Countdown dell'Evento

Il componente countdown nella `PlanHero` calcola i giorni rimanenti in modo deterministico lato client:
```
daysLeft = ceil((eventDate.getTime() - Date.now()) / 86_400_000)
```

**Casi UI**:
- `daysLeft > 0` → mostra `"mancano X giorni"`
- `daysLeft === 0` → mostra `"Oggi è il grande giorno!"`
- `daysLeft < 0` → mostra `"concluso"` (evento passato)

Questo calcolo avviene nel browser (non SSR) per evitare hydration mismatch tra il timestamp del server e quello del client.

---

### 2.4 Bento Grid dei Vendor — Empty States e Logica di Display

La pagina `plan/[id]` organizza i fornitori in tre sezioni gerarchiche:

**Gerarchia display**:
1. **Fentsi Partners** (`direct_partner: true`) — mostrati per primi, badge dorato "Partner"
2. **Aggregatori** (`aggregator: true`) — seconda fascia, badge "Via partner"
3. **Altri** — fornitori suggeriti dall'AI senza affiliazione diretta

**Logica empty state**:
- Se una categoria non ha nessun fornitore in nessuna delle tre fasce → viene renderizzato il componente `EmptyVendorCard` per quella categoria
- `EmptyVendorCard` mostra: icona categoria + label "Nessun fornitore disponibile per questa categoria" + CTA "Cerca manualmente"
- Se l'intero array `vendors` è vuoto (piano appena generato, nessun match dal DB) → appare un blocco `EmptyVendors` a livello pagina, prima della bento grid, con CTA per avviare la ricerca

**`VendorBentoCard` — stati visuali**:
```
status "pending"          → bordo grigio, nessun badge
status "quote_requested"  → bordo amber, badge "Preventivo richiesto" + icona MailOpen
status "confirmed"        → bordo emerald, badge "Confermato" + icona CheckCircle
```

**Interazioni card**:
- Hover → appare pill "Aggiungi al piano" con animazione slide-up
- Click selezione → animazione checkmark con `scale(1.2)` → `scale(1)`
- Click logo/nome → apre link con `buildReferralUrl()` che inietta UTM params e crea record in `referrals`

**Layout bento**: griglia CSS con `grid-template-columns: repeat(auto-fill, minmax(280px, 1fr))`. Le card possono avere altezze diverse — la prima card di ogni categoria è "featured" (aspect-ratio 4/3), le successive sono "compact" (aspect-ratio 16/9).

---

### 2.5 Referral Tracking — Flusso Completo

Quando l'utente clicca su un fornitore esterno:

1. Il click intercettato da `onClick` nella `VendorCard`
2. Chiama `POST /api/referral/click` con `{ vendorId, planId, userId? }`
3. Il server crea un record in `referrals` con `click_ts = now()`, `conversion_ts = null`
4. Restituisce un `referralId`
5. L'URL aperto nel browser è `buildReferralUrl(vendor.website, referralId)`:
   ```
   https://vendor.website?utm_source=fentsi&utm_medium=referral&utm_campaign=plan&fentsi_ref=<referralId>
   ```
6. Se il fornitore implementa il webhook di conferma, chiama `POST /api/referral/confirm` → aggiorna `conversion_ts`

---

### 2.6 Generazione del Piano AI — Pipeline Completa

**Endpoint**: `POST /api/generate-plan`

**Step-by-step**:

1. **Validazione input** — `OnboardingDataSchema.parse(body)`. Se fallisce, 400.

2. **Rate limiting** — 5 richieste per IP in 10 minuti (in-memory con sliding window). Se superato, 429 con `Retry-After`.

3. **Ricerca vendor reali** — se `lat` e `lng` sono presenti, chiama `/api/vendors` con le categorie richieste. Foursquare API restituisce fino a 7 fornitori per categoria (nome, coordinate, orari, rating, foto).

4. **Prompt AI** — costruisce il prompt Claude con:
   - Tipo evento, data, ospiti, budget
   - Stile, priorità, servizi richiesti
   - Fornitori reali candidati (iniettati come JSON nel prompt: "scegli i 3 migliori tra questi")
   - Lingua target (`it` o `en`)

5. **Risposta Claude** — JSON strutturato con `budgetBreakdown`, `vendors[]` (3 per categoria), `timeline[]`, `tips[]`, `score`

6. **Arricchimento vendor** — per ogni fornitore restituito dall'AI, cerca corrispondenza nei candidati Foursquare per nome (containment match case-insensitive). Se trovato: copia `phone`, `website`, `photoUrl`, `googleMapsUri`, `reviewCount`.

7. **Persistenza** — se utente autenticato: crea record `events` + `plans` + `plan_allocations` + `vendor_matches` su Supabase.

8. **Risposta** — `{ plan: EventPlan, eventId?: string }`

**Fallback**: se `ANTHROPIC_API_KEY` mancante → `getMockPlan()` con dati statici ma struttura identica. Se parse JSON fallisce → throw "AI returned invalid response" → 500.

**Timeout**: 50 secondi di abort timeout sulla chiamata Foursquare per evitare che blocchi la generazione.

---

### 2.7 Auto-Rebalance del Budget Wizard — Algoritmo Dettagliato

Il wizard avanzato (`stores/plan-wizard.ts`, azione `setAllocation`) implementa questo algoritmo:

```
Input: allocations (mappa categoria→%), categoria modificata, nuova percentuale

1. delta = nuovaPercent - allocations[categoria]
2. Se autoRebalance = false OR delta <= 0:
   → imposta semplicemente allocations[categoria] = clamp(nuovaPercent, 0, 100)
   → termina

3. Se autoRebalance = true AND delta > 0:
   a. altreCategorie = tutte le categorie con allocations[cat] > 0 tranne quella modificata
   b. sumAltri = sum(allocations[cat] for cat in altreCategorie)
   c. Se sumAltri = 0: impossibile ribilanciare → imposta direttamente, termina
   d. Per ogni cat in altreCategorie:
      riduzione = delta × (allocations[cat] / sumAltri)
      allocations[cat] = max(0, allocations[cat] - riduzione)
   e. allocations[categoria] = nuovaPercent
   f. clamp tutti tra 0 e 100

4. Se sum(allocations) > 100: aggiusta proporzionalmente verso il basso
```

---

### 2.8 Dark Mode — Implementazione

L'app è **dark-only** — non esiste una modalità chiara. Non usa `next-themes` o classi condizionali `dark:`. Il tema scuro è il tema base.

**Palette fondamentale**:
```
Background pagina:  #09090F   (quasi-nero con tonalità blu)
Surface card:       #111118   (bg-[#111118])
Surface elevata:    #1A1A24   (bg-[#1A1A24])
Bordi:              rgba(255,255,255,0.08)  (border-white/8)
Testo primario:     #FFFFFF
Testo secondario:   rgba(255,255,255,0.6)  (text-white/60)
Testo terziario:    rgba(255,255,255,0.4)  (text-white/40)
Accent primario:    #f43f5e  (rose-500)
Accent secondario:  #fbbf24  (amber-400)
```

**Font**: Geist Sans (variable font) per display e body. Caricato via `next/font/google`.

**Gradienti custom** (definiti in `tailwind.config.ts`):
```
gradient-rose: linear-gradient(135deg, #f43f5e, #fb923c)
gradient-hero: linear-gradient(180deg, #09090F 0%, #111118 100%)
```

**Animazioni custom** (Tailwind `extend.animation`):
```
fade-up: translateY(20px)→0 + opacity 0→1, 0.5s ease-out
fade-in: opacity 0→1, 0.3s ease
pulse-slow: opacity 1→0.5→1, 3s ease infinite
float: translateY(0→-8px→0), 3s ease-in-out infinite
```

**Componenti Shadcn** — tutti sovrascritti con varianti dark. I CSS custom properties (`--background`, `--foreground`, `--card`) sono impostati su valori scuri in `globals.css` senza `@media (prefers-color-scheme)`.

---

### 2.9 Wizard — Step Flow e Validazione

Il wizard di onboarding ha 10 step. Il progresso è gestito da `step: number` nello store.

**Ordine step**:
```
0: EventType    → selezione tipo evento (wedding, birthday, ...)
1: Date         → data dell'evento (DatePicker, min: domani)
2: Guests       → guest tier slider (intimate 1–20, small 21–50, medium 51–150, large 151–300, grand 300+)
3: Budget       → slider budget EUR (min 500, max 500.000)
4: Location     → tipo location (già scelta / ho idee / aiutami)
5: Style        → multi-select stili (romantic, modern, rustic, boho, luxury, minimalist, vintage, tropical)
6: Priorities   → multi-select priorità (max 3 scelte)
7: Services     → multi-select servizi richiesti
8: Region       → autocomplete Google Places per area geografica
9: Contact      → nome, email, telefono (validati con Zod)
```

**Navigazione**: `nextStep()` / `prevStep()` aggiornano `step` nello store. Ogni step valida localmente prima di procedere (validation helper per campo obbligatorio). L'ultimo step (`Contact`) scatena la chiamata `POST /api/generate-plan`.

**Animazioni step**: `AnimatePresence` di Framer Motion con `initial={{ opacity: 0, x: 20 }}` → `animate={{ opacity: 1, x: 0 }}` → `exit={{ opacity: 0, x: -20 }}`. Direzione invertita su `prevStep`.

---

### 2.10 SSR della Pagina Piano (`app/(app)/plan/[id]/page.tsx`)

La pagina del piano è Server Component (nessun `"use client"`). Al render:

1. `params.id` → `supabase.from("plans").select("*, events(*), plan_allocations(*), vendor_matches(*, vendors(*))").eq("id", params.id).single()`
2. Se `data === null` → `notFound()` (Next.js 404)
3. I dati vengono passati come props ai Client Components figli (`VendorBentoCard`, `PlanHero`, etc.)
4. **RLS attiva**: l'utente vede solo i propri piani. La query server usa il client con il cookie di sessione, non la service key.
5. Asset del brief (immagini/doc caricate dall'utente) recuperati da `plan_brief_assets` con URL firmati Supabase Storage.

---

### 2.11 Protezione Rotte e Middleware

`middleware.ts` intercetta ogni request prima del render:

**Rotte protette** (redirect a `/login` se sessione assente):
```
/account/*, /events/*, /dashboard/*, /plan/*, /checkout/*, /pro/*
```

**Rotte auth** (redirect a `/dashboard` se sessione presente):
```
/login, /signup
```

**Refresh sessione**: ad ogni request, chiama `supabase.auth.getUser()` che rinnova automaticamente il token se scaduto (PKCE flow). Il cookie aggiornato viene scritto nella response.

**Rate limiting API**: in-memory sliding window. **Limite per la nuova repo**: usare Upstash Redis per il rate limiter in produzione — l'in-memory non funziona su istanze serverless multi-replica.

---

### 2.12 Configurazione Sicurezza

HTTP headers impostati in `next.config.mjs` per tutte le rotte:
```
X-Frame-Options: DENY
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

**Input sanitization**: tutte le stringhe libere dall'utente passano per il transformer Zod che strip-pa i caratteri di controllo (U+0000–U+001F, eccetto tab e newline).

**Service key Supabase**: usata solo in API routes server-side (`lib/supabase-server.ts`). Il client browser usa la `anon key` con RLS.

---

## Note per la Nuova Repository

### Punti critici da affrontare prima del deploy

1. **Rate limiter**: sostituire l'in-memory con Upstash Redis (`@upstash/ratelimit`) — obbligatorio per ambienti serverless.

2. **TypeScript strict**: il progetto ha `ignoreBuildErrors: true` in `next.config.mjs`. Nella nuova repo: abilitare strict e correggere prima del go-live.

3. **Supabase types**: il file `types/supabase.ts` è generato automaticamente. Aggiungere script `supabase gen types typescript` alla CI per mantenerlo sincronizzato.

4. **Variabili d'ambiente necessarie**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ANTHROPIC_API_KEY`
   - `STRIPE_SECRET_KEY`
   - `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`
   - `STRIPE_WEBHOOK_SECRET`
   - `FOURSQUARE_API_KEY` (per ricerca vendor reali)

5. **Immagini remote**: configurare `next.config.mjs` con i pattern:
   - `*.supabase.co` (Storage)
   - `4sqi.net` (Foursquare photos)
   - `maps.googleapis.com` (Google Places photos)

6. **Locale**: l'app è italiana per default. Le label UI, i messaggi di errore e le date usano `it-IT`. L'infrastruttura i18n non è implementata — `locale` nel piano è un campo DB ma non collega a un sistema di traduzione.

---

*Blueprint generato il 2026-04-10 — da usare come riferimento per la nuova repository con ambienti staging/test/production.*
