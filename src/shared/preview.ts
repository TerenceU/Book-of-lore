// Anteprima breve di una scheda del Mondo (passando col mouse su un nome nel testo):
// tipo, nome, altri nomi, l'inizio del testo, qualche campo compilato ed etichette.

import { type Calendar, EMPTY_CALENDAR, formatDate, parseDate } from './calendar'
import type { Frontmatter } from './note'
import { type FieldDef, type TypeDef } from './schema'
import { markdownToText } from './search'

export interface NotePreview {
  title: string
  aliases: string[]
  /** L'inizio del testo, come testo semplice ('' se la scheda è vuota). */
  text: string
  fields: { label: string; value: string }[]
  tags: string[]
}

const TEXT_MAX = 240
const VALUE_MAX = 70
const FIELDS_MAX = 4

const cut = (s: string, max: number): string => (s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s)

/** Le stringhe di un valore del frontmatter (una o un elenco), come testo semplice. */
function strings(v: unknown): string[] {
  if (v == null || typeof v === 'boolean') return []
  if (Array.isArray(v)) return v.flatMap(strings)
  if (typeof v === 'number') return [String(v)]
  if (typeof v === 'string') return v.trim() ? [markdownToText(v).trim()] : []
  return []
}

function fieldValue(f: FieldDef, raw: unknown, cal: Calendar): string {
  if (f.kind === 'bool') return ''
  if (f.kind === 'date') {
    const d = parseDate(raw, cal)
    if (d) return formatDate(d, cal, { eraName: true })
  }
  return strings(raw).join(', ')
}

/** Tutti i campi compilati di una scheda, interi (per metterli nel testo). */
export function noteFieldValues(n: { fm: Frontmatter; type?: TypeDef }, cal: Calendar = EMPTY_CALENDAR): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = []
  for (const f of n.type?.fields ?? []) {
    const value = fieldValue(f, n.fm[f.key], cal)
    if (value) out.push({ label: f.label, value })
  }
  return out
}

/** Il primo paragrafo di testo vero (i titoli di sezione si saltano). */
export function firstParagraph(body: string): string {
  for (const block of body.split(/\n\s*\n/)) {
    const lines = block.split('\n').filter((l) => !/^\s*#{1,6}\s/.test(l) && !/^\s*(---|\*\*\*|___)\s*$/.test(l))
    const text = markdownToText(lines.join(' ')).replace(/\s+/g, ' ').trim()
    if (text) return text
  }
  return ''
}

export function notePreview(n: { title: string; fm: Frontmatter; body: string; type?: TypeDef }, cal: Calendar = EMPTY_CALENDAR): NotePreview {
  const fields: NotePreview['fields'] = []
  for (const f of n.type?.fields ?? []) {
    if (fields.length >= FIELDS_MAX) break
    const value = fieldValue(f, n.fm[f.key], cal)
    if (value) fields.push({ label: f.label, value: cut(value, VALUE_MAX) })
  }
  return {
    title: n.title,
    aliases: strings(n.fm.aliases),
    text: cut(firstParagraph(n.body), TEXT_MAX),
    fields,
    tags: strings(n.fm.tags).map((t) => t.replace(/^#/, ''))
  }
}
