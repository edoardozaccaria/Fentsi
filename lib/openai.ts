import OpenAI from 'openai'
import { OnboardingData, EventPlan, BudgetBreakdown } from '@/types/event'

// Lazy — not instantiated at module level (would crash Next.js build without env vars)
function getOpenAI() {
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
}

const EVENT_TYPE_LABELS: Record<string, string> = {
  matrimonio: 'Matrimonio',
  compleanno: 'Festa di Compleanno',
  anniversario: 'Anniversario',
  corporate: 'Evento Corporate',
  battesimo: 'Battesimo',
  laurea: 'Festa di Laurea',
  altro: 'Evento',
}

function buildPrompt(data: OnboardingData): string {
  return `Sei Fentsi, un AI wedding & event planner italiano. Crea un piano evento dettagliato basandoti su questi dati:

TIPO EVENTO: ${EVENT_TYPE_LABELS[data.eventType || 'altro']}
DATA: ${data.eventDate || 'da definire'}
OSPITI: ${data.guestsCount} persone
BUDGET TOTALE: €${data.budget.toLocaleString('it-IT')}
LOCATION: ${data.locationType === 'scelta' ? `Già scelta: ${data.locationDetails}` : data.locationType === 'idee' ? `Ho alcune idee: ${data.locationDetails}` : 'Aiutami a trovare la location'}
STILE/MOOD: ${data.styles.join(', ')}
PRIORITÀ: ${data.priorities.join(', ')}
SERVIZI NECESSARI: ${data.services.join(', ')}
REGIONE: ${data.region}

Rispondi SOLO con un JSON valido con questa struttura (no markdown, no testo fuori dal JSON):
{
  "title": "titolo personalizzato dell'evento",
  "summary": "descrizione coinvolgente dell'evento in 2-3 frasi",
  "budgetBreakdown": {
    "catering": numero in euro,
    "fotografia": numero in euro,
    "video": numero in euro,
    "location": numero in euro,
    "fiori_decori": numero in euro,
    "musica": numero in euro,
    "wedding_cake": numero in euro,
    "abbigliamento": numero in euro,
    "trasporti": numero in euro,
    "varie": numero in euro
  },
  "vendors": [
    {
      "name": "nome fornitore",
      "category": "categoria",
      "description": "descrizione breve",
      "priceRange": "€ - €€€",
      "rating": 4.8,
      "tags": ["tag1", "tag2"]
    }
  ],
  "timeline": [
    {
      "date": "12 mesi prima",
      "task": "descrizione compito",
      "priority": "alta"
    }
  ],
  "tips": ["consiglio1", "consiglio2", "consiglio3"],
  "score": 95
}

Includi 5-6 vendor consigliati, 8-10 voci nella timeline, 5 tips personalizzati. Il budget breakdown deve sommare esattamente €${data.budget}.`
}

export async function generateEventPlan(data: OnboardingData): Promise<EventPlan> {
  const completion = await getOpenAI().chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      {
        role: 'system',
        content:
          'Sei Fentsi, il migliore AI event planner italiano. Rispondi sempre e solo con JSON valido, senza testo extra.',
      },
      { role: 'user', content: buildPrompt(data) },
    ],
    temperature: 0.7,
    response_format: { type: 'json_object' },
  })

  const raw = completion.choices[0].message.content || '{}'
  const parsed = JSON.parse(raw)

  return {
    id: crypto.randomUUID(),
    ...parsed,
    createdAt: new Date().toISOString(),
  } as EventPlan
}

// Mock plan for development (when no API key is set)
export function getMockPlan(data: OnboardingData): EventPlan {
  const budget = data.budget
  const breakdown: BudgetBreakdown = {
    catering: Math.round(budget * 0.35),
    fotografia: Math.round(budget * 0.12),
    video: Math.round(budget * 0.08),
    location: Math.round(budget * 0.2),
    fiori_decori: Math.round(budget * 0.08),
    musica: Math.round(budget * 0.06),
    wedding_cake: Math.round(budget * 0.03),
    abbigliamento: Math.round(budget * 0.04),
    trasporti: Math.round(budget * 0.02),
    varie: Math.round(budget * 0.02),
  }

  return {
    id: crypto.randomUUID(),
    title: `Il ${EVENT_TYPE_LABELS[data.eventType || 'altro']} di ${data.contactName}`,
    summary: `Un evento ${data.styles[0] || 'elegante'} per ${data.guestsCount} ospiti nel cuore della ${data.region}. Abbiamo ottimizzato il tuo budget di €${budget.toLocaleString('it-IT')} per creare un'esperienza indimenticabile, con focus su ${data.priorities[0] || 'qualità'}.`,
    budgetBreakdown: breakdown,
    vendors: [
      {
        name: 'Villa delle Rose',
        category: 'Location',
        description: 'Villa storica con giardino panoramico, capienza 200 persone',
        priceRange: '€€€',
        rating: 4.9,
        tags: ['panoramica', 'storica', 'giardino'],
      },
      {
        name: 'Chef Marco Bianchi Catering',
        category: 'Catering',
        description: 'Alta cucina italiana con ingredienti a km0, menù personalizzato',
        priceRange: '€€€',
        rating: 4.8,
        tags: ['km0', 'personalizzabile', 'alta cucina'],
      },
      {
        name: 'Luce & Vita Photography',
        category: 'Fotografia',
        description: 'Reportage naturale e ritratti d\'autore, stile editorial',
        priceRange: '€€',
        rating: 4.9,
        tags: ['editorial', 'naturale', 'storytelling'],
      },
      {
        name: 'Fiori di Campo',
        category: 'Fiori & Decori',
        description: 'Allestimenti floreali con fiori di stagione, stile botanico',
        priceRange: '€€',
        rating: 4.7,
        tags: ['botanico', 'stagionale', 'sostenibile'],
      },
      {
        name: 'DJ Saverio',
        category: 'Musica',
        description: 'Wedding DJ con 15 anni di esperienza, set personalizzato',
        priceRange: '€€',
        rating: 4.8,
        tags: ['wedding specialist', 'live mixing'],
      },
    ],
    timeline: [
      { date: '12 mesi prima', task: 'Prenota location e catering (si esauriscono in fretta!)', priority: 'alta' },
      { date: '10 mesi prima', task: 'Scegli fotografo e videomaker', priority: 'alta' },
      { date: '8 mesi prima', task: 'Invia i save-the-date', priority: 'media' },
      { date: '6 mesi prima', task: 'Scegli il menù con il catering', priority: 'media' },
      { date: '4 mesi prima', task: 'Organizza fiorista e decorazioni', priority: 'media' },
      { date: '3 mesi prima', task: 'Conferma tutti i fornitori', priority: 'alta' },
      { date: '2 mesi prima', task: 'Invia gli inviti ufficiali', priority: 'alta' },
      { date: '1 mese prima', task: 'Prova menù e sopralluogo finale', priority: 'media' },
      { date: '2 settimane prima', task: 'Conferma numero ospiti definitivo', priority: 'alta' },
      { date: '1 settimana prima', task: 'Briefing finale con tutti i fornitori', priority: 'alta' },
    ],
    tips: [
      `Con ${data.guestsCount} ospiti, considera un piano B per il meteo se l'evento è all'aperto`,
      'Prenota i fornitori almeno 12 mesi prima per le date più richieste',
      `Il ${Math.round(budget * 0.35 / data.guestsCount)}€ per ospite per il catering è nella media alta — ottima scelta`,
      'Un wedding planner locale ti farà risparmiare tempo e spesso anche budget',
      'Crea una playlist Spotify di backup per le pause del DJ',
    ],
    score: 92,
    createdAt: new Date().toISOString(),
  }
}
