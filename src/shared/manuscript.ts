// Modalità manoscritto: il libro sta in "Manoscritto/<Atto>/<Capitolo>/<Scena>.md".
// Qui le regole senza interfaccia: conteggi, albero, giorni di scrittura, importazione da testo.

import { baseName, dirName, stripMd } from './links'
import { markdownToText } from './search'
import { baseSceneName, isConflictCopy, revLabel, revOf, sceneKeyOf, stepOf } from './revisions'

export const MANUSCRIPT_FOLDER = 'Manoscritto'

export type SceneStatus = 'bozza' | 'rivista' | 'finita'
export const STATUSES: { id: SceneStatus; label: string }[] = [
  { id: 'bozza', label: 'Bozza' },
  { id: 'rivista', label: 'Revisione' },
  { id: 'finita', label: 'Finita' }
]

export function sceneStatus(v: unknown): SceneStatus {
  return v === 'rivista' || v === 'finita' ? v : 'bozza'
}

/**
 * Livelli: Libro → Atto → Capitolo → Scena. Gli atti sono facoltativi (Libro → Capitolo va bene).
 * Il primo livello è sempre un libro; sotto, il livello sta in "livello" nella nota cartella,
 * altrimenti si deduce: un gruppo che contiene altri gruppi è un atto, uno che contiene scene un capitolo.
 */
export type Level = 'libro' | 'atto' | 'capitolo' | 'parte'
export const LEVEL_LABEL: Record<Level, string> = { libro: 'Libro', atto: 'Atto', capitolo: 'Capitolo', parte: 'Parte' }
/** Che cosa si può creare dentro un gruppo. */
export const CHILD_LEVELS: Record<Level, (Level | 'scena')[]> = {
  libro: ['atto', 'capitolo'],
  atto: ['capitolo'],
  capitolo: ['scena'],
  parte: ['scena']
}

export function inManuscript(path: string): boolean {
  return path.toLowerCase().startsWith(MANUSCRIPT_FOLDER.toLowerCase() + '/')
}

/** Nota cartella: stesso nome della cartella che la contiene (fa da sinossi e tiene l'ordine). */
function isFolderNotePath(path: string): boolean {
  const parts = stripMd(path).split('/')
  return parts.length >= 2 && parts[parts.length - 1] === parts[parts.length - 2]
}

/** Una scena è un file .md dentro Manoscritto, che non sia una nota cartella. */
export function isScene(path: string): boolean {
  return inManuscript(path) && /\.md$/i.test(path) && !isFolderNotePath(path)
}

// ---- Mondo ↔ Manoscritto ----
// In Mondo (cartella Libri) stanno sinossi e appunti, nel Manoscritto il testo: si associano per nome.

/** Nome confrontabile: maiuscole, spazi, trattini (– — -) e i due punti dei nomi di file non contano. */
export function normName(s: string): string {
  return s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[‐-―−]/g, '-')
    .replace(/[꞉：]/g, ':')
    .replace(/[’‘]/g, "'")
    .replace(/\s*-\s*/g, ' - ')
    .replace(/\s+/g, ' ')
    .replace(/[.\s]+$/, '')
    .trim()
}

export interface NamedEntry {
  path: string
  name: string
  /** Nomi dei figli diretti (capitoli di un libro…). */
  children: string[]
}

/**
 * La corrispondente di una parte: prima per nome; se nessuna ha lo stesso nome,
 * quella che ha più figli in comune (un libro che contiene gli stessi capitoli).
 */
export function findCounterpart<T extends NamedEntry>(name: string, children: string[], candidates: T[]): T | undefined {
  const n = normName(name)
  const exact = candidates.find((c) => normName(c.name) === n)
  if (exact || !children.length) return exact
  const mine = new Set(children.map(normName))
  let best: T | undefined
  let bestScore = 0
  for (const c of candidates) {
    const score = c.children.filter((ch) => mine.has(normName(ch))).length
    if (score > bestScore) {
      best = c
      bestScore = score
    }
  }
  return best
}

// ---- conteggi ----

export function countText(md: string): { words: number; chars: number } {
  const text = markdownToText(md)
  const words = text.split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t)).length
  const chars = text.replace(/\n+/g, '').trim().length
  return { words, chars }
}

// ---- albero ----

export interface MsItem {
  path: string
  title: string
  fm: Record<string, unknown>
  body: string
  /** Parole del testo, se già contate (si evita di ricontare tutto il libro a ogni salvataggio). */
  words?: number
}

export interface SceneVersion {
  path: string
  /** «Bozza», «Revisione 2», «Finita». */
  label: string
  words: number
}

export interface MsNode {
  kind: 'group' | 'scene'
  /** Cartella (gruppo) o file (scena). */
  path: string
  name: string
  depth: number
  children: MsNode[]
  words: number
  /** Scene per stato, nel ramo. */
  counts: Record<SceneStatus, number>
  status?: SceneStatus
  /** Nota cartella del gruppo, se c'è. */
  note?: string
  /** Solo i gruppi. */
  level?: Level
  /** Solo le scene con più versioni (bozza, revisioni, finita): tutte, dalla prima; l'ultima è la scena stessa. */
  versions?: SceneVersion[]
  /** Solo le scene con revisioni: la versione viva («Revisione 2»). */
  rev?: string
  order?: number
}

const collator = new Intl.Collator('it', { numeric: true, sensitivity: 'base' })

function orderOf(fm?: Record<string, unknown>): number | undefined {
  const o = fm?.ordine
  return typeof o === 'number' ? o : typeof o === 'string' && o.trim() && !isNaN(+o) ? +o : undefined
}

export function sortMs(list: MsNode[]): MsNode[] {
  return list.sort((a, b) => {
    const oa = a.order ?? Infinity
    const ob = b.order ?? Infinity
    if (oa !== ob) return oa - ob
    return collator.compare(a.name, b.name)
  })
}

const zero = (): Record<SceneStatus, number> => ({ bozza: 0, rivista: 0, finita: 0 })

/** Albero del manoscritto (i figli di "Manoscritto"), con parole e stati sommati per ramo. */
export function buildManuscript(items: MsItem[], folders: Iterable<string>): MsNode[] {
  const groups = new Map<string, MsNode>()
  const rootKids: MsNode[] = []
  const prefix = MANUSCRIPT_FOLDER.toLowerCase() + '/'
  const group = (path: string): MsNode | null => {
    if (!path.toLowerCase().startsWith(prefix)) return null
    let g = groups.get(path)
    if (g) return g
    const depth = path.split('/').length - 2
    g = { kind: 'group', path, name: baseName(path), depth, children: [], words: 0, counts: zero() }
    groups.set(path, g)
    const parent = group(dirName(path))
    ;(parent ? parent.children : rootKids).push(g)
    return g
  }
  for (const f of folders) group(f)
  // le versioni di una scena (stessa cartella, stessa `scena`) diventano una scena sola: vale l'ultima
  const sceneSets = new Map<string, MsItem[]>()
  for (const it of items) {
    if (!inManuscript(it.path) || isConflictCopy(it.fm, it.title)) continue
    const dir = dirName(it.path)
    if (isFolderNotePath(it.path)) {
      const g = group(dir)
      if (g) {
        g.note = it.path
        g.name = it.title
        g.order = orderOf(it.fm)
        const lv = it.fm.livello
        if (lv === 'atto' || lv === 'capitolo' || lv === 'parte') g.level = lv
      }
      continue
    }
    const key = dir + '|' + sceneKeyOf(it.fm, it.path)
    const set = sceneSets.get(key)
    if (set) set.push(it)
    else sceneSets.set(key, [it])
  }
  const wordsOf = (it: MsItem): number => it.words ?? countText(it.body).words
  for (const set of sceneSets.values()) {
    set.sort((a, b) => stepOf(a.fm) - stepOf(b.fm))
    const it = set[set.length - 1]
    const parent = group(dirName(it.path))
    const status = sceneStatus(it.fm.stato)
    const node: MsNode = {
      kind: 'scene',
      path: it.path,
      name: typeof it.fm.scena === 'string' ? baseSceneName(it.title) : it.title,
      depth: parent ? parent.depth + 1 : 0,
      children: [],
      words: wordsOf(it),
      counts: { ...zero(), [status]: 1 },
      status,
      order: orderOf(it.fm)
    }
    if (typeof it.fm.scena === 'string') node.rev = revLabel(revOf(it.fm))
    if (set.length > 1) node.versions = set.map((v) => ({ path: v.path, label: revLabel(revOf(v.fm)), words: wordsOf(v) }))
    ;(parent ? parent.children : rootKids).push(node)
  }
  const total = (list: MsNode[]): void => {
    for (const n of list) {
      if (n.kind !== 'group') continue
      if (n.depth === 0) n.level = 'libro'
      else if (!n.level) n.level = n.children.some((c) => c.kind === 'group') ? (n.depth === 1 ? 'atto' : 'parte') : 'capitolo'
      total(n.children)
      sortMs(n.children)
      for (const c of n.children) {
        n.words += c.words
        for (const s of STATUSES) n.counts[s.id] += c.counts[s.id]
      }
    }
  }
  total(rootKids)
  return sortMs(rootKids)
}

/** Tutte le scene in ordine di lettura. */
export function scenesInOrder(nodes: MsNode[]): MsNode[] {
  return nodes.flatMap((n) => (n.kind === 'scene' ? [n] : scenesInOrder(n.children)))
}

// ---- giorni di scrittura ----

/** Preferenze di scrittura (valgono per tutti i mondi, su questo dispositivo). */
export interface WritingPrefs {
  /** Parole al giorno da raggiungere: la barra in basso (0 = nessun obiettivo). */
  obiettivo: number
  /** Parole perché un giorno conti come «scritto» nella serie. */
  soglia: number
  /** Giorni che si possono saltare in una settimana (lun–dom) senza perdere la serie. */
  riposo: number
  /** Durata del timer in minuti. */
  timerMinuti: number
}

export const DEFAULT_PREFS: WritingPrefs = { obiettivo: 500, soglia: 100, riposo: 2, timerMinuti: 25 }

/** Dati di scrittura del mondo (.bookoflore/scrittura.json). */
export interface WritingStats {
  carattere: 'serif' | 'macchina'
  /** Ingrandimento della pagina, 1 = normale. */
  zoom: number
  /** Parole scritte per giorno ("2026-12-08": 512). */
  giorni: Record<string, number>
  /** Le stesse parole divise per libro: giorno → nome del libro → parole. */
  libri: Record<string, Record<string, number>>
}

export const DEFAULT_STATS: WritingStats = { carattere: 'serif', zoom: 1, giorni: {}, libri: {} }

const num = (v: unknown, d: number, min: number, max: number): number =>
  typeof v === 'number' && isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d
const DAY = /^\d{4}-\d{2}-\d{2}$/

export function cleanPrefs(raw: unknown): WritingPrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<WritingPrefs>
  return {
    obiettivo: num(r.obiettivo, DEFAULT_PREFS.obiettivo, 0, 100000),
    soglia: num(r.soglia, DEFAULT_PREFS.soglia, 1, 100000),
    riposo: num(r.riposo, DEFAULT_PREFS.riposo, 0, 6),
    timerMinuti: num(r.timerMinuti, DEFAULT_PREFS.timerMinuti, 1, 600)
  }
}

export function cleanStats(raw: unknown): WritingStats {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<WritingStats>
  const giorni: Record<string, number> = {}
  if (r.giorni && typeof r.giorni === 'object')
    for (const [k, v] of Object.entries(r.giorni)) if (DAY.test(k) && typeof v === 'number') giorni[k] = Math.max(0, Math.round(v))
  const libri: Record<string, Record<string, number>> = {}
  if (r.libri && typeof r.libri === 'object')
    for (const [k, v] of Object.entries(r.libri)) {
      if (!DAY.test(k) || !v || typeof v !== 'object') continue
      const day: Record<string, number> = {}
      for (const [b, n] of Object.entries(v)) if (typeof n === 'number' && n > 0) day[b] = Math.round(n)
      libri[k] = day
    }
  return {
    carattere: r.carattere === 'macchina' ? 'macchina' : 'serif',
    zoom: typeof r.zoom === 'number' && isFinite(r.zoom) ? Math.min(2, Math.max(0.6, r.zoom)) : 1,
    giorni,
    libri
  }
}

/** Giorno locale come "AAAA-MM-GG". */
export function dayKey(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Lunedì della settimana del giorno. */
export function weekKey(d: Date): string {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  return dayKey(x)
}

/** Libro di una scena: "Manoscritto/<Libro>/…" → "<Libro>". */
export function bookOf(path: string): string | undefined {
  const parts = path.split('/')
  return inManuscript(path) && parts.length > 2 ? parts[1] : undefined
}

/** Aggiunge (o toglie, se si cancella) parole al giorno indicato; i totali non scendono sotto zero. */
export function addWords(stats: WritingStats, day: string, delta: number, book?: string): WritingStats {
  if (!delta) return stats
  const giorni = { ...stats.giorni, [day]: Math.max(0, (stats.giorni[day] ?? 0) + delta) }
  let libri = stats.libri
  if (book) {
    const d = { ...libri[day] }
    d[book] = Math.max(0, (d[book] ?? 0) + delta)
    if (!d[book]) delete d[book]
    libri = { ...libri, [day]: d }
  }
  return { ...stats, giorni, libri }
}

export interface StreakInfo {
  /** Giorni scritti di fila (i giorni di riposo non interrompono la serie ma non si contano). */
  current: number
  best: number
  /** Giorni di riposo ancora liberi in questa settimana. */
  restLeft: number
}

/**
 * Serie: si scorrono i giorni dal primo scritto a oggi. Un giorno con almeno `soglia` parole allunga la serie;
 * un giorno vuoto usa uno dei `riposo` giorni liberi della sua settimana, altrimenti la serie riparte da zero.
 * Oggi non ancora scritto non la interrompe.
 */
export function streakInfo(giorni: Record<string, number>, prefs: Pick<WritingPrefs, 'soglia' | 'riposo'>, today: Date): StreakInfo {
  const min = Math.max(1, prefs.soglia)
  const todayKey = dayKey(today)
  const first = Object.keys(giorni)
    .filter((k) => giorni[k] > 0 && k <= todayKey)
    .sort()[0]
  const rest = new Map<string, number>()
  let current = 0
  let best = 0
  if (first) {
    const d = parseDay(first)
    for (let i = 0; i < 20000; i++) {
      const k = dayKey(d)
      if (k > todayKey) break
      const wk = weekKey(d)
      if ((giorni[k] ?? 0) >= min) current++
      else if (k !== todayKey) {
        if (current > 0 && (rest.get(wk) ?? 0) < prefs.riposo) rest.set(wk, (rest.get(wk) ?? 0) + 1)
        else current = 0
      }
      best = Math.max(best, current)
      d.setDate(d.getDate() + 1)
    }
  }
  return { current, best, restLeft: Math.max(0, prefs.riposo - (rest.get(weekKey(today)) ?? 0)) }
}

/** Parole per libro negli ultimi `days` giorni (oggi compreso), dal più scritto. */
export function wordsByBook(stats: WritingStats, today: Date, days: number): [string, number][] {
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - days + 1)
  const fromKey = dayKey(from)
  const todayKey = dayKey(today)
  const tot = new Map<string, number>()
  for (const [day, books] of Object.entries(stats.libri))
    if (day >= fromKey && day <= todayKey) for (const [b, n] of Object.entries(books)) tot.set(b, (tot.get(b) ?? 0) + n)
  return [...tot.entries()].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
}

/** Somma delle parole negli ultimi `days` giorni, oggi compreso. */
export function wordsInLast(stats: WritingStats, today: Date, days: number): number {
  let n = 0
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  for (let i = 0; i < days; i++) {
    n += stats.giorni[dayKey(d)] ?? 0
    d.setDate(d.getDate() - 1)
  }
  return n
}

// ---- importazione ----

export interface ImportedScene {
  title: string
  body: string
}
export interface ImportedChapter {
  title: string
  scenes: ImportedScene[]
}

/** Separatori di scena. «---» e «___» no: sono la riga dentro la scena (in Word una linea, nell'editor ⁂). */
const SCENE_BREAK = /^\s*(?:(?:\*\s*){3,}|(?:~\s*){3,}|#|§|\*)\s*$/
const HR_LINE = /^\s*(?:(?:-\s*){3,}|(?:_\s*){3,})$/
const TXT_CHAPTER = /^\s*(?:capitolo|chapter|cap\.|parte|prologo|epilogo|interludio)\b.{0,80}$/i
const HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/

/** Testo semplice → Markdown: ogni riga è un paragrafo; i caratteri speciali a inizio riga non diventano formattazione. */
function txtToMd(lines: string[]): string {
  return lines
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => (HR_LINE.test(l) ? '---' : l.replace(/^([#>*+-]|\d+[.)])/, '\\$1')))
    .join('\n\n')
}

/**
 * Divide un manoscritto in capitoli e scene.
 * - Markdown: i capitoli sono i titoli del livello più alto che compare almeno due volte
 *   (un titolo unico sopra di loro è il titolo del libro); il livello sotto sono le scene.
 * - Testo: i capitoli sono le righe "Capitolo …", "Prologo", "Parte …".
 * - In entrambi le righe "***", "* * *", "#", "§" separano le scene; "---" resta nella scena come riga.
 */
export function splitManuscript(text: string, kind: 'md' | 'txt', fallbackTitle: string): ImportedChapter[] {
  let src = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n')
  // frontmatter solo se comincia con "chiave:" (un "---" iniziale può essere una riga)
  if (kind === 'md') src = src.replace(/^---\n(?=[^\n:]+:)[\s\S]*?\n---[ \t]*\n/, '')
  const lines = src.split('\n')

  let chapterLevel = 0
  if (kind === 'md') {
    const levels = new Map<number, number>()
    let fence = false
    for (const l of lines) {
      if (/^\s*(```|~~~)/.test(l)) fence = !fence
      const m = !fence && HEADING.exec(l)
      if (m) levels.set(m[1].length, (levels.get(m[1].length) ?? 0) + 1)
    }
    const used = [...levels.keys()].sort((a, b) => a - b)
    chapterLevel = used.find((l) => levels.get(l)! >= 2) ?? used[0] ?? 0
  }

  const chapters: ImportedChapter[] = []
  let chapter: ImportedChapter | null = null
  let scene: { title: string; lines: string[] } | null = null
  const finishScene = (): void => {
    if (!scene) return
    const body = kind === 'txt' ? txtToMd(scene.lines) : scene.lines.join('\n').trim()
    if (body) {
      if (!chapter) {
        chapter = { title: 'Inizio', scenes: [] }
        chapters.push(chapter)
      }
      chapter.scenes.push({ title: scene.title, body })
    }
    scene = null
  }
  const newScene = (title?: string): void => {
    finishScene()
    scene = { title: title ?? `Scena ${(chapter?.scenes.length ?? 0) + 1}`, lines: [] }
  }

  let fence = false
  for (const line of lines) {
    if (kind === 'md' && /^\s*(```|~~~)/.test(line)) fence = !fence
    const h = kind === 'md' && !fence ? HEADING.exec(line) : null
    if (h && chapterLevel && h[1].length < chapterLevel) continue // titolo del libro
    // senza titoli Markdown (es. da Word) valgono le righe «Capitolo…», anche in grassetto
    const plain = kind === 'md' ? line.replace(/\\?[*_]/g, '').trim() : line.trim()
    const isChapter = h ? h[1].length === chapterLevel : (kind === 'txt' || !chapterLevel) && !fence && TXT_CHAPTER.test(plain)
    if (isChapter) {
      finishScene()
      chapter = { title: h ? h[2].trim() : plain, scenes: [] }
      chapters.push(chapter)
      continue
    }
    if (h && h[1].length === chapterLevel + 1) {
      newScene(h[2].trim())
      continue
    }
    if (!fence && SCENE_BREAK.test(line.replace(/\\/g, ''))) {
      const cur = scene as { lines: string[] } | null
      if (cur && cur.lines.some((l) => l.trim())) newScene()
      continue
    }
    if (!scene) newScene()
    scene!.lines.push(line)
  }
  finishScene()
  // capitoli senza titoli: un capitolo solo, col nome del file
  if (chapters.length === 1 && chapters[0].title === 'Inizio') chapters[0].title = fallbackTitle
  return chapters.filter((c) => c.scenes.length)
}

// ---- righe di Word ----

/** Segnaposto per la riga: sopravvive alla conversione e poi diventa «---» (la riga dentro la scena). */
export const LINE_MARKER = 'BOLRIGADISEPARAZIONE'
/** Stile Word del separatore dentro la scena scritto dall'esportazione (un simbolo come ⁂ o una scritta). */
export const SEPARATOR_STYLE = 'BolSeparatore'
const BREAK_PARAGRAPH = `<w:p><w:r><w:t>${LINE_MARKER}</w:t></w:r></w:p>`

/** Il bordo di un paragrafo (dal suo w:pPr), se disegna una riga. */
function border(p: string, side: 'top' | 'bottom'): string | null {
  const pBdr = /<w:pPr\b[\s\S]*?<\/w:pPr>/.exec(p)?.[0].match(/<w:pBdr>[\s\S]*?<\/w:pBdr>/)?.[0]
  if (!pBdr) return null
  const m = new RegExp(`<w:${side}[\\s/>][^>]*w:val="([^"]+)"`).exec(pBdr)
  return m && m[1] !== 'none' && m[1] !== 'nil' ? pBdr : null
}

/**
 * Le righe di separazione di Word diventano un segnaposto (LINE_MARKER, poi «---») prima di leggere il documento.
 * - Scrivendo «---» e Invio Word mette un bordo sotto il paragrafo precedente: la riga va dopo quel paragrafo.
 * - Bordo sopra: la riga va prima. Paragrafi vicini con lo stesso bordo formano un riquadro: conta solo l'ultimo.
 * - «Linea orizzontale» inserita da menu (o:hr): diventa la riga stessa.
 * - Paragrafo con lo stile del separatore (esportato da qui, es. «⁂»): diventa la riga stessa.
 */
export function wordLinesToMarkers(documentXml: string): string {
  const paras: { start: number; end: number; xml: string }[] = []
  const re = /<w:p\b(?:[^>]*\/>|[\s\S]*?<\/w:p>)/g
  for (let m; (m = re.exec(documentXml)); ) {
    // "<w:pPr" o "<w:pBdr" non sono paragrafi
    if (!/^<w:p[\s>/]/.test(m[0])) continue
    paras.push({ start: m.index, end: m.index + m[0].length, xml: m[0] })
  }
  let out = ''
  let last = 0
  paras.forEach((p, i) => {
    out += documentXml.slice(last, p.start)
    last = p.end
    if (/o:hr="t"/.test(p.xml) || p.xml.includes(`<w:pStyle w:val="${SEPARATOR_STYLE}"`)) {
      out += BREAK_PARAGRAPH
      return
    }
    const top = border(p.xml, 'top')
    if (top && !(i > 0 && border(paras[i - 1].xml, 'top') === top)) out += BREAK_PARAGRAPH
    out += p.xml
    const bottom = border(p.xml, 'bottom')
    if (bottom && !(i < paras.length - 1 && border(paras[i + 1].xml, 'bottom') === bottom)) out += BREAK_PARAGRAPH
  })
  return out + documentXml.slice(last)
}
