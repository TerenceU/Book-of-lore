// Voci della linea del tempo ricavate dalle date delle schede.

import { Calendar, WorldDate, compareDates, parseDate, yearsBetween } from './calendar'
import { Frontmatter } from './note'
import { TYPE_BY_ID } from './schema'

export interface TimelineSource {
  path: string
  title: string
  type?: string
  fm: Frontmatter
}

export interface TimelineItem {
  path: string
  title: string
  type?: string
  /** "Nascita", "Inizio", "Fondazione"… */
  label: string
  /** Campo del frontmatter da cui viene la data. */
  field: string
  date: WorldDate
  raw: string
  /** Per le voci d'inizio: la fine e quanti anni sono passati. */
  end?: WorldDate
  endRaw?: string
  endField?: string
  years?: number
  /** Voce che segna la fine di qualcosa iniziato prima. */
  isEnd?: boolean
}

export interface Timeline {
  items: TimelineItem[]
  /** Eventi senza una data leggibile. */
  undated: { path: string; title: string; type?: string; field: string; raw?: string }[]
  /** Date scritte ma non comprese: da correggere. */
  unreadable: { path: string; title: string; type?: string; field: string; raw: string }[]
}

/** Coppie inizio/fine per tipo di scheda. */
export const DATE_PAIRS: Record<string, { start: string; end: string; startLabel: string; endLabel: string; single: string }> = {
  eventi: { start: 'inizio', end: 'fine', startLabel: 'Inizio', endLabel: 'Fine', single: 'Evento' },
  personaggi: { start: 'nascita', end: 'morte', startLabel: 'Nascita', endLabel: 'Morte', single: 'Nascita' },
  luoghi: { start: 'fondazione', end: 'fine', startLabel: 'Fondazione', endLabel: 'Fine', single: 'Fondazione' }
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')

export function buildTimeline(notes: TimelineSource[], cal: Calendar, types?: Set<string>): Timeline {
  const items: TimelineItem[] = []
  const undated: Timeline['undated'] = []
  const unreadable: Timeline['unreadable'] = []
  const check = (n: TimelineSource, field: string, raw: string, d: WorldDate | undefined): void => {
    if (raw && !d) unreadable.push({ path: n.path, title: n.title, type: n.type, field, raw })
  }
  for (const n of notes) {
    if (types && !types.has(n.type ?? '')) continue
    const base = { path: n.path, title: n.title, type: n.type }
    const pair = n.type ? DATE_PAIRS[n.type] : undefined
    const used = new Set<string>()
    if (pair) {
      used.add(pair.start).add(pair.end)
      const sRaw = text(n.fm[pair.start])
      const eRaw = text(n.fm[pair.end])
      const s = parseDate(sRaw, cal)
      const e = parseDate(eRaw, cal)
      check(n, pair.start, sRaw, s)
      check(n, pair.end, eRaw, e)
      if (s && !s.ongoing) {
        items.push({
          ...base,
          label: e ? pair.startLabel : pair.single,
          field: pair.start,
          date: s,
          raw: sRaw,
          end: e,
          endRaw: e ? eRaw : undefined,
          endField: pair.end,
          years: e ? yearsBetween(s, e, cal) : undefined
        })
        if (e && !e.ongoing) items.push({ ...base, label: pair.endLabel, field: pair.end, date: e, raw: eRaw, isEnd: true })
      } else if (e && !e.ongoing) {
        items.push({ ...base, label: pair.endLabel, field: pair.end, date: e, raw: eRaw, isEnd: true })
      } else if (n.type === 'eventi') {
        undated.push({ ...base, field: pair.start, raw: sRaw || undefined })
      }
    }
    // altri campi data del tipo (es. aggiunti in futuro): un punto ciascuno
    const def = n.type ? TYPE_BY_ID.get(n.type) : undefined
    for (const f of def?.fields ?? []) {
      if (f.kind !== 'date' || used.has(f.key)) continue
      const raw = text(n.fm[f.key])
      const d = parseDate(raw, cal)
      check(n, f.key, raw, d)
      if (d && !d.ongoing) items.push({ ...base, label: f.label, field: f.key, date: d, raw })
    }
  }
  items.sort((a, b) => compareDates(a.date, b.date) || Number(!!a.isEnd) - Number(!!b.isEnd) || a.title.localeCompare(b.title, 'it'))
  undated.sort((a, b) => a.title.localeCompare(b.title, 'it'))
  return { items, undated, unreadable }
}

/** Raggruppa le voci per era, mantenendo l'ordine. */
export function groupByEra(items: TimelineItem[]): { era: number | undefined; items: TimelineItem[] }[] {
  const out: { era: number | undefined; items: TimelineItem[] }[] = []
  for (const it of items) {
    const last = out[out.length - 1]
    if (last && last.era === it.date.era) last.items.push(it)
    else out.push({ era: it.date.era, items: [it] })
  }
  return out
}
