// Ricerca nel contenuto delle schede: titolo, altri nomi, campi e testo.

import MiniSearch from 'minisearch'
import { togliSegni } from './lingue/segno'
import { stripAlign } from './align'
import { Frontmatter } from './note'
import { WIKILINK_RE, parseWikiLink } from './links'

export interface SearchDoc {
  path: string
  title: string
  type?: string
  fm: Frontmatter
  body: string
}

export interface Segment {
  text: string
  mark?: boolean
}

export interface SearchHit {
  path: string
  title: string
  type?: string
  score: number
  /** Dove ha trovato: titolo, altri nomi, campi o testo. */
  where: 'titolo' | 'nomi' | 'campi' | 'testo'
  snippet: Segment[]
  /** Le parole e frasi cercate, già senza accenti: per ritrovarle nell'editor. */
  needles: string[]
  /** Ogni punto del testo dove compaiono (al massimo MAX_MATCHES), con il suo estratto; `nth` conta da 0. */
  matches: { nth: number; snippet: Segment[] }[]
  /** Quante volte compaiono nel testo, anche oltre quelle elencate. */
  count: number
}

/** Quanti punti del testo si elencano per ogni scheda. */
export const MAX_MATCHES = 50

/** Minuscole e senza accenti: "Città" e "citta" sono la stessa parola. */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/’/g, "'")
}

/** Il testo passato per fold(), con per ogni carattere la sua posizione nel testo di partenza. */
export function foldMap(text: string): { folded: string; map: number[] } {
  let folded = ''
  const map: number[] = []
  for (let i = 0; i < text.length; i++) {
    for (const ch of fold(text[i])) {
      folded += ch
      map.push(i)
    }
  }
  return { folded, map }
}

/**
 * Dove compaiono le parole o frasi cercate (già passate per fold), in posizioni del testo di partenza:
 * in ordine, e unite quando si sovrappongono. È lo stesso conto che fa l'editor per arrivare al punto giusto.
 */
export function findNeedles(text: string, needles: string[]): [number, number][] {
  const { folded, map } = foldMap(text)
  const ranges: [number, number][] = []
  for (const n of needles) {
    if (!n) continue
    let from = 0
    for (;;) {
      const i = folded.indexOf(n, from)
      if (i < 0) break
      ranges.push([map[i], map[i + n.length - 1] + 1])
      from = i + n.length
    }
  }
  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1])
  const out: [number, number][] = []
  for (const r of ranges) {
    const prev = out[out.length - 1]
    if (prev && r[0] < prev[1]) prev[1] = Math.max(prev[1], r[1])
    else out.push([r[0], r[1]])
  }
  return out
}

/** Testo leggibile da Markdown: niente simboli di formattazione, i collegamenti diventano il loro testo. */
export function markdownToText(md: string): string {
  return stripAlign(togliSegni(md))
    .replace(WIKILINK_RE, (raw) => {
      const l = parseWikiLink(raw)
      return l ? (l.alias ?? l.target.split('/').pop()!) : raw
    })
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '')
    .replace(/(\*\*|__|\*|_|~~|`)/g, '')
    .replace(/\\([\\`*_{}[\]()#+\-.!|~])/g, '$1')
    .replace(/[ \t]+/g, ' ')
}

function valueText(v: unknown): string {
  if (v == null || typeof v === 'boolean') return ''
  if (typeof v === 'string') return markdownToText(v)
  if (typeof v === 'number') return String(v)
  if (Array.isArray(v)) return v.map(valueText).join(' · ')
  if (typeof v === 'object') return Object.values(v).map(valueText).join(' · ')
  return ''
}

const SKIP_FIELDS = new Set(['id', 'tipo', 'titolo', 'aliases', 'colore', 'sfondo', 'ordine'])

interface Indexed {
  id: string
  title: string
  aliases: string
  fields: string
  body: string
  type?: string
  /** Testo originale per gli estratti. */
  raw: { title: string; aliases: string; fields: string; body: string }
}

/** Parole e frasi tra virgolette di una ricerca. */
export function parseQuery(q: string): { words: string[]; phrases: string[] } {
  const phrases: string[] = []
  const rest = q.replace(/"([^"]+)"?/g, (_, p: string) => {
    if (p.trim()) phrases.push(fold(p.trim()))
    return ' '
  })
  const words = fold(rest)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
  return { words, phrases }
}

export class SearchIndex {
  private ms = new MiniSearch<Indexed>({
    fields: ['title', 'aliases', 'fields', 'body'],
    storeFields: ['title', 'type', 'raw'],
    processTerm: (t) => fold(t),
    tokenize: (s) => s.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  })
  private texts = new Map<string, Indexed>()
  private versions = new Map<string, string>()

  /** Aggiunge o aggiorna una scheda; `version` (es. il testo del file) evita lavoro inutile. */
  set(doc: SearchDoc, version: string): void {
    if (this.versions.get(doc.path) === version) return
    this.remove(doc.path)
    const aliases = valueText(doc.fm.aliases)
    const fields = Object.entries(doc.fm)
      .filter(([k]) => !SKIP_FIELDS.has(k))
      .map(([, v]) => valueText(v))
      .filter(Boolean)
      .join(' · ')
    const body = markdownToText(doc.body)
    const d: Indexed = {
      id: doc.path,
      title: doc.title,
      aliases,
      fields,
      body,
      type: doc.type,
      raw: { title: doc.title, aliases, fields, body }
    }
    this.ms.add(d)
    this.texts.set(doc.path, d)
    this.versions.set(doc.path, version)
  }

  remove(path: string): void {
    if (!this.texts.has(path)) return
    this.ms.discard(path)
    this.texts.delete(path)
    this.versions.delete(path)
  }

  paths(): string[] {
    return [...this.texts.keys()]
  }

  search(query: string, opts: { type?: string; limit?: number } = {}): SearchHit[] {
    const { words, phrases } = parseQuery(query)
    if (!words.length && !phrases.length) return []
    let candidates: { id: string; score: number }[]
    if (words.length) {
      candidates = this.ms.search(words.join(' '), {
        combineWith: 'AND',
        prefix: (t) => t.length >= 2,
        fuzzy: (t) => (t.length >= 5 ? 0.2 : false),
        boost: { title: 5, aliases: 3, fields: 1.5, body: 1 }
      })
    } else candidates = [...this.texts.keys()].map((id) => ({ id, score: 1 }))

    const hits: SearchHit[] = []
    for (const c of candidates) {
      const d = this.texts.get(c.id)
      if (!d) continue
      if (opts.type && d.type !== opts.type) continue
      const all = fold(`${d.title}\n${d.aliases}\n${d.fields}\n${d.body}`)
      if (!phrases.every((p) => all.includes(p))) continue
      const needles = [...phrases, ...words]
      const where = (['title', 'aliases', 'fields', 'body'] as const).find((k) => needles.some((n) => fold(d.raw[k]).includes(n)))
      const label = { title: 'titolo', aliases: 'nomi', fields: 'campi', body: 'testo' } as const
      // per l'estratto si preferisce il testo, se contiene qualcosa
      const src = needles.some((n) => fold(d.body).includes(n)) ? d.body : d.raw[where ?? 'body']
      // un titolo che corrisponde bene vale di più
      const tf = fold(d.title)
      const bonus = needles.every((n) => tf.includes(n)) ? 3 : 1
      const inBody = findNeedles(d.body, needles)
      hits.push({
        path: d.id,
        title: d.title,
        type: d.type,
        score: c.score * bonus,
        where: label[where ?? 'body'],
        snippet: snippet(src, needles),
        needles,
        matches: inBody.slice(0, MAX_MATCHES).map((_, nth) => ({ nth, snippet: snippetAt(d.body, inBody, nth, 120) })),
        count: inBody.length
      })
    }
    hits.sort((a, b) => b.score - a.score)
    return hits.slice(0, opts.limit ?? 50)
  }
}

/** Estratto di circa `size` caratteri intorno alla prima corrispondenza, con le parole evidenziate. */
export function snippet(text: string, needles: string[], size = 180): Segment[] {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (!flat) return []
  return snippetAt(flat, findNeedles(flat, needles), 0, size)
}

/** Estratto intorno alla corrispondenza numero `k` di `ranges` (posizioni in `text`), con tutte quelle vicine evidenziate. */
export function snippetAt(text: string, ranges: [number, number][], k: number, size = 180): Segment[] {
  const first = ranges[k]?.[0] ?? 0
  let start = Math.max(0, first - Math.floor(size / 3))
  let end = Math.min(text.length, start + size)
  if (start > 0) {
    const sp = text.slice(start, first).search(/\s/)
    if (sp >= 0) start += sp + 1
  }
  if (end < text.length) {
    const tail = text.slice(Math.max(start, ranges[k]?.[1] ?? start), end)
    const sp = Math.max(tail.lastIndexOf(' '), tail.lastIndexOf('\n'))
    if (sp > 0) end = end - tail.length + sp
  }
  const out: Segment[] = []
  const flat = (t: string): string => t.replace(/\s+/g, ' ')
  if (start > 0) out.push({ text: '… ' })
  let pos = start
  for (const [a, b] of ranges) {
    if (b <= pos || a >= end) continue
    const s = Math.max(a, pos)
    if (s > pos) out.push({ text: flat(text.slice(pos, s)) })
    out.push({ text: flat(text.slice(s, Math.min(b, end))), mark: true })
    pos = Math.min(b, end)
  }
  if (pos < end) out.push({ text: flat(text.slice(pos, end)) })
  if (end < text.length) out.push({ text: ' …' })
  return out
}

export interface NameCandidate {
  path: string
  title: string
  aliases: string[]
  type?: string
}

export interface NameMatch {
  candidate: NameCandidate
  /** Se ha trovato un altro nome invece del titolo. */
  alias?: string
  score: number
}

/**
 * Suggerimenti per completare un nome: prima chi inizia con il testo scritto,
 * poi chi ha una parola che inizia così, poi chi lo contiene. Gli altri nomi valgono un po' meno.
 */
export function suggestNames(query: string, list: NameCandidate[], limit = 12): NameMatch[] {
  const q = fold(query.trim())
  const rate = (name: string): number => {
    const n = fold(name)
    if (!q) return 1
    if (n === q) return 100
    if (n.startsWith(q)) return 80 - Math.min(n.length - q.length, 30) / 2
    const words = q.split(/\s+/)
    if (words.every((w) => n.split(/[^\p{L}\p{N}]+/u).some((x) => x.startsWith(w)))) return 50
    if (n.includes(q)) return 30
    return 0
  }
  const out: NameMatch[] = []
  for (const c of list) {
    let best: NameMatch | undefined
    const t = rate(c.title)
    if (t > 0) best = { candidate: c, score: t }
    for (const a of c.aliases) {
      const s = rate(a) * 0.9
      if (s > (best?.score ?? 0)) best = { candidate: c, alias: a, score: s }
    }
    if (best) out.push(best)
  }
  out.sort((a, b) => b.score - a.score || a.candidate.title.localeCompare(b.candidate.title, 'it'))
  return out.slice(0, limit)
}
