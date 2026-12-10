// Calendario del mondo e lettura delle date scritte a mano nelle schede.

export interface Era {
  numero: number
  nome: string
  /** Primo anno dell'era (di solito 0). */
  inizio?: number
  /** Ultimo anno dell'era; vuoto se è quella in corso o non si sa. */
  fine?: number
  /** Mesi propri dell'era; se mancano valgono quelli comuni del calendario. */
  mesi?: Month[]
  /** Id della scheda dell'era in Eventi/Ere (vedi ere.ts). */
  pagina?: string
}

export interface Month {
  nome: string
  giorni: number
}

export interface Calendar {
  ere: Era[]
  /** Mesi comuni, per le ere che non hanno i propri. */
  mesi: Month[]
  /** Era da usare per le date che non la indicano. */
  eraPredefinita?: number
}

export const EMPTY_CALENDAR: Calendar = { ere: [], mesi: [] }

export interface WorldDate {
  era?: number
  year?: number
  month?: number
  day?: number
  /** "in corso", "ancora vivo"… */
  ongoing?: boolean
}

const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

const ONGOING = /\b(in corso|ancora (vivo|viva|vivi|in piedi|esistente)|oggi|still (living|alive)|ongoing|present|vivente)\b/

/** Legge una data scritta a mano. Restituisce undefined se non c'è niente di riconoscibile. */
export function parseDate(text: unknown, cal: Calendar = EMPTY_CALENDAR): WorldDate | undefined {
  if (typeof text === 'number') return { year: text, era: cal.eraPredefinita }
  if (typeof text !== 'string') return undefined
  let s = ` ${fold(text)} `
  if (!s.trim()) return undefined
  if (ONGOING.test(s)) return { ongoing: true }
  const d: WorldDate = {}

  // era: "Era: 4", "era 4", "E4", oppure il nome di un'era del calendario
  const eraNum = /\b(?:era|e)\s*:?\s*(\d+)\b/.exec(s)
  if (eraNum) {
    d.era = Number(eraNum[1])
    s = s.replace(eraNum[0], ' ')
  } else {
    const byName = [...cal.ere].sort((a, b) => b.nome.length - a.nome.length).find((e) => e.nome && s.includes(fold(e.nome)))
    if (byName) {
      d.era = byName.numero
      s = s.replace(fold(byName.nome), ' ')
    }
  }

  // anno esplicito: "Anno: 1441", "anno 1441", "a. 1441"
  const yearWord = /\b(?:anno|anni|a\.)\s*:?\s*(-?\d+)\b/.exec(s)
  if (yearWord) {
    d.year = Number(yearWord[1])
    s = s.replace(yearWord[0], ' ')
  }

  // giorno/mese/anno numerici: 12/3/1441, 12-3-1441, 12.3.1441
  const dmy = /\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](-?\d+))?\b/.exec(s)
  if (dmy) {
    if (Number(dmy[1])) d.day = Number(dmy[1])
    if (Number(dmy[2])) d.month = Number(dmy[2])
    if (dmy[3] !== undefined && d.year === undefined && !(Number(dmy[3]) === 0 && !d.day && !d.month)) d.year = Number(dmy[3])
    s = s.replace(dmy[0], ' ')
  } else {
    // nome del mese, con giorno davanti: "12 Gero" (mesi dell'era indicata)
    const months = monthsFor(cal, d.era ?? cal.eraPredefinita).map((m, i) => ({ k: fold(m.nome), i })).filter((m) => m.k).sort((a, b) => b.k.length - a.k.length)
    for (const m of months) {
      const re = new RegExp(`(?:\\b(\\d{1,3})\\s+(?:di\\s+)?)?\\b${m.k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`)
      const mm = re.exec(s)
      if (mm) {
        d.month = m.i + 1
        if (mm[1]) d.day = Number(mm[1])
        s = s.replace(mm[0], ' ')
        break
      }
    }
  }

  // numero rimasto: è l'anno
  if (d.year === undefined) {
    const lone = /(?:^|\s)(-?\d+)(?=\s|,|$)/.exec(s)
    if (lone) d.year = Number(lone[1])
  }

  if (d.year === undefined && d.era === undefined && d.month === undefined) return undefined
  if (d.era === undefined && cal.eraPredefinita !== undefined) d.era = cal.eraPredefinita
  return d
}

/** Confronto cronologico; le date senza era vengono prima, quelle in corso alla fine. */
export function compareDates(a: WorldDate, b: WorldDate): number {
  if (a.ongoing || b.ongoing) return a.ongoing === b.ongoing ? 0 : a.ongoing ? 1 : -1
  const k = (d: WorldDate): number[] => [d.era ?? -Infinity, d.year ?? -Infinity, d.month ?? 0, d.day ?? 0]
  const ka = k(a)
  const kb = k(b)
  for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] < kb[i] ? -1 : 1
  return 0
}

export function eraOf(cal: Calendar, n: number | undefined): Era | undefined {
  return n === undefined ? undefined : cal.ere.find((e) => e.numero === n)
}

/** Mesi in uso in un'era: i suoi, o quelli comuni. */
export function monthsFor(cal: Calendar, era: number | undefined): Month[] {
  const own = eraOf(cal, era)?.mesi
  return own && own.length ? own : cal.mesi
}

/** Calendario con un'era cambiata (o aggiunta, se non c'era). */
export function withEra(cal: Calendar, numero: number, patch: Partial<Era>): Calendar {
  const exists = cal.ere.some((e) => e.numero === numero)
  const ere = exists
    ? cal.ere.map((e) => (e.numero === numero ? { ...e, ...patch, numero } : e))
    : [...cal.ere, { nome: '', ...patch, numero }]
  return { ...cal, ere: ere.sort((a, b) => a.numero - b.numero) }
}

/**
 * Anni trascorsi dall'inizio della prima era (serve per età e durate tra ere diverse).
 * Undefined se mancano le lunghezze delle ere intermedie.
 */
export function absoluteYear(d: WorldDate, cal: Calendar): number | undefined {
  if (d.year === undefined) return undefined
  if (d.era === undefined) return cal.ere.length ? undefined : d.year
  const sorted = [...cal.ere].sort((a, b) => a.numero - b.numero)
  if (!sorted.length) return undefined
  let total = 0
  for (const e of sorted) {
    if (e.numero === d.era) return total + d.year - (e.inizio ?? 0)
    if (e.fine === undefined) return undefined
    total += e.fine - (e.inizio ?? 0) + 1
  }
  return undefined
}

/** Anni tra due date (anche in ere diverse, se il calendario lo permette). */
export function yearsBetween(a: WorldDate, b: WorldDate, cal: Calendar): number | undefined {
  if (a.year === undefined || b.year === undefined || b.ongoing) return undefined
  if (a.era === b.era) {
    let y = b.year - a.year
    // non ancora compiuti: mese/giorno prima di quelli di partenza
    if (a.month && b.month && (b.month < a.month || (b.month === a.month && (b.day ?? 0) < (a.day ?? 0)))) y--
    return y
  }
  const x = absoluteYear(a, cal)
  const y = absoluteYear(b, cal)
  return x === undefined || y === undefined ? undefined : y - x
}

/** Data in forma leggibile: "12 Gero 1441, Era 4". */
export function formatDate(d: WorldDate, cal: Calendar = EMPTY_CALENDAR, opts: { eraName?: boolean } = {}): string {
  if (d.ongoing) return 'in corso'
  const parts: string[] = []
  const mesi = monthsFor(cal, d.era)
  if (d.month) {
    const m = mesi[d.month - 1]
    parts.push(m ? `${d.day ? d.day + ' ' : ''}${m.nome}` : `${d.day ? d.day + '/' : ''}${d.month}`)
  }
  if (d.year !== undefined) parts.push(d.month && !mesi[d.month - 1] ? `/${d.year}` : `${parts.length ? '' : 'Anno '}${d.year}`)
  let s = parts.join(' ').replace(' /', '/')
  if (d.era !== undefined) {
    const e = eraOf(cal, d.era)
    s += `${s ? ', ' : ''}Era ${d.era}${opts.eraName && e?.nome ? ` (${e.nome})` : ''}`
  }
  return s
}

export function eraLabel(cal: Calendar, n: number | undefined): string {
  if (n === undefined) return 'Era non indicata'
  const e = eraOf(cal, n)
  return e?.nome ? `Era ${n} — ${e.nome}` : `Era ${n}`
}

/** Normalizza un calendario letto da file (campi mancanti o di tipo sbagliato). */
export function cleanCalendar(raw: unknown): Calendar {
  const r = (raw ?? {}) as Partial<Calendar>
  const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
  const months = (v: unknown): Month[] =>
    Array.isArray(v) ? v.filter((m) => m && m.nome).map((m) => ({ nome: String(m.nome), giorni: num(m.giorni) ?? 30 })) : []
  return {
    ere: Array.isArray(r.ere)
      ? r.ere
          .filter((e) => e && num(e.numero) !== undefined)
          .map((e) => {
            const era: Era = { numero: e.numero, nome: String(e.nome ?? ''), inizio: num(e.inizio), fine: num(e.fine) }
            const mesi = months(e.mesi)
            if (mesi.length) era.mesi = mesi
            if (typeof e.pagina === 'string' && e.pagina) era.pagina = e.pagina
            return era
          })
          .sort((a, b) => a.numero - b.numero)
      : [],
    mesi: months(r.mesi),
    eraPredefinita: num(r.eraPredefinita)
  }
}
