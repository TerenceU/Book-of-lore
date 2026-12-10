// Le ere del calendario sono anche schede del Mondo, in Eventi/Ere, e sono i file a comandare:
// - `era: <numero>` nel frontmatter dice di quale era la scheda è la pagina (cambiarlo riordina le ere);
// - il titolo è il nome dell'era;
// - Inizio e Fine sono il primo e l'ultimo anno.
// Nel calendario restano i mesi, legati alla scheda col suo id (`pagina`), così seguono l'era anche se cambia numero.
// Se due schede dicono lo stesso numero non si cambia niente finché non si sistema.

import { type Calendar, type Era, parseDate } from './calendar'
import { DATE_PAIRS } from './schema'

/** Campi della scheda con il primo e l'ultimo anno dell'era (quelli degli eventi). */
export const ERA_START = DATE_PAIRS.eventi.start
export const ERA_END = DATE_PAIRS.eventi.end

/** Chiave del frontmatter che lega una scheda a un'era del calendario. */
export const ERA_KEY = 'era'
/** Sottocartella di Eventi con le schede delle ere. */
export const ERE_FOLDER = 'Ere'

/** Il numero dell'era di cui la scheda è la pagina, se lo è. */
export function eraNumberOf(fm: Record<string, unknown>): number | undefined {
  const v = fm[ERA_KEY]
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d+\s*$/.test(v) ? Number(v) : NaN
  return Number.isInteger(n) && n >= 0 ? n : undefined
}

/** Titolo della scheda di un'era: il suo nome, o «Era N» se non ne ha. */
export const eraTitle = (e: Pick<Era, 'numero' | 'nome'>): string => e.nome.trim() || `Era ${e.numero}`

/** Il nome dell'era dato il titolo della sua scheda («Era N» vuol dire senza nome). */
export const eraNameFromTitle = (title: string, numero: number): string => (title.trim() === `Era ${numero}` ? '' : title.trim())

export interface EraNote {
  path: string
  title: string
  numero: number
  /** L'id della scheda: lega i mesi del calendario alla scheda. */
  id?: string
  /** Inizio e Fine come sono scritti nella scheda. */
  inizio: string
  fine: string
}

type Source = { path: string; title: string; fm: Record<string, unknown> }

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')

/** Tutte le schede delle ere, in ordine di percorso. */
export function eraPages(notes: Iterable<Source>): EraNote[] {
  const out: EraNote[] = []
  for (const n of notes) {
    const numero = eraNumberOf(n.fm)
    if (numero === undefined) continue
    const id = typeof n.fm.id === 'string' && n.fm.id ? n.fm.id : undefined
    out.push({ path: n.path, title: n.title, numero, id, inizio: text(n.fm[ERA_START]), fine: text(n.fm[ERA_END]) })
  }
  return out.sort((a, b) => a.path.localeCompare(b.path))
}

/** Le schede delle ere, una per numero (se due dicono lo stesso numero, la prima in ordine di percorso). */
export function eraNotes(pages: EraNote[]): Map<number, EraNote> {
  const out = new Map<number, EraNote>()
  for (const p of pages) if (!out.has(p.numero)) out.set(p.numero, p)
  return out
}

/** I numeri detti da più di una scheda, con le schede che li dicono. */
export function eraClashes(pages: EraNote[]): Map<number, EraNote[]> {
  const by = new Map<number, EraNote[]>()
  for (const p of pages) by.set(p.numero, [...(by.get(p.numero) ?? []), p])
  return new Map([...by].filter(([, list]) => list.length > 1))
}

/**
 * L'anno scritto in Inizio o Fine della scheda: un numero; null se il campo è vuoto o dice «in corso»;
 * undefined se non si capisce (allora non cambia niente).
 */
export function noteYear(raw: string, cal: Calendar): number | null | undefined {
  if (!raw.trim()) return null
  const d = parseDate(raw, cal)
  if (d?.ongoing) return null
  return d?.year
}

/** Come si scrive nella scheda un anno dell'era. */
export const eraDateText = (numero: number, year: number): string => `Anno ${year}, Era ${numero}`

const sameEra = (a: Era, b: Era): boolean =>
  a.numero === b.numero &&
  a.nome === b.nome &&
  a.inizio === b.inizio &&
  a.fine === b.fine &&
  a.pagina === b.pagina &&
  JSON.stringify(a.mesi ?? []) === JSON.stringify(b.mesi ?? [])

/**
 * Il calendario rifatto dalle schede: numero, nome, primo e ultimo anno vengono da lì; i mesi restano quelli
 * dell'era legata alla scheda (per id, o per numero se non è ancora legata). Le ere senza scheda restano.
 * Con `keepEmpty` un campo vuoto nella scheda non toglie l'anno al calendario (all'apertura: schede appena create).
 * Null se non cambia niente, o se due schede dicono lo stesso numero.
 */
export function calendarFromEraNotes(cal: Calendar, pages: EraNote[], keepEmpty = false): Calendar | null {
  if (eraClashes(pages).size) return null
  const ids = new Set(pages.map((p) => p.id).filter(Boolean))
  const used = new Set<Era>()
  const pick = (raw: string, cur: number | undefined): number | undefined => {
    const y = noteYear(raw, cal)
    return y === undefined || (y === null && keepEmpty) ? cur : (y ?? undefined)
  }
  const fromPages = pages.map((p) => {
    const old =
      cal.ere.find((e) => p.id !== undefined && e.pagina === p.id) ??
      cal.ere.find((e) => e.numero === p.numero && !used.has(e) && !(e.pagina && ids.has(e.pagina)))
    if (old) used.add(old)
    const era: Era = { numero: p.numero, nome: eraNameFromTitle(p.title, p.numero) }
    const inizio = pick(p.inizio, old?.inizio)
    const fine = pick(p.fine, old?.fine)
    if (inizio !== undefined) era.inizio = inizio
    if (fine !== undefined) era.fine = fine
    if (old?.mesi?.length) era.mesi = old.mesi
    if (p.id) era.pagina = p.id
    return era
  })
  const numbers = new Set(fromPages.map((e) => e.numero))
  // un'era senza scheda resta, se nessuna scheda ha preso il suo numero
  const rest = cal.ere.filter((e) => !used.has(e) && !numbers.has(e.numero))
  const ere = [...fromPages, ...rest].sort((a, b) => a.numero - b.numero)
  const same = ere.length === cal.ere.length && ere.every((e, i) => sameEra(e, cal.ere[i]))
  return same ? null : { ...cal, ere }
}

/**
 * Inizio e Fine da scrivere nella scheda perché dica gli stessi anni del calendario (null: campo da togliere).
 * Null se la scheda è già a posto.
 */
export function eraNoteDates(era: Era, note: Pick<EraNote, 'inizio' | 'fine'>, cal: Calendar): Record<string, string | null> | null {
  const out: Record<string, string | null> = {}
  const check = (key: string, raw: string, year: number | undefined): void => {
    const y = noteYear(raw, cal)
    // stesso anno, e se il testo dice un'era è questa (dopo un cambio di numero si riscrive)
    const said = raw.trim() ? parseDate(raw, { ...cal, eraPredefinita: undefined })?.era : undefined
    if (y === (year ?? null) && (said === undefined || said === era.numero)) return
    out[key] = year === undefined ? null : eraDateText(era.numero, year)
  }
  check(ERA_START, note.inizio, era.inizio)
  check(ERA_END, note.fine, era.fine)
  return Object.keys(out).length ? out : null
}

/** Le ere del calendario che non hanno ancora la loro scheda. */
export const erasWithoutNote = (cal: Calendar, notes: Map<number, EraNote>): Era[] => cal.ere.filter((e) => !notes.has(e.numero))
