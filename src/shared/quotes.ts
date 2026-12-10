// Rigeneratore di virgolette: riscrive le virgolette dei dialoghi di un testo Markdown in un solo stile
// («caporali», “alte” o "dritte"), con le virgolette dentro le virgolette al livello giusto
// («Mi disse “vieni”»). Gli apostrofi (l’altro, po’) non si toccano, e nemmeno frontmatter, codice,
// [[collegamenti]], indirizzi web e tag HTML. Le virgolette " dritte prendono il verso dal contesto;
// se in un paragrafo non tornano (dispari, chiuse prima di aprirle) il paragrafo resta com'è e si segnala.

import type { QuoteStyle } from './autocorrect'

/** Le coppie per livello: il primo è quello dei dialoghi, poi quelle dentro, a giro. */
export const QUOTE_LEVELS: Record<QuoteStyle, [string, string][]> = {
  caporali: [
    ['«', '»'],
    ['“', '”'],
    ['‘', '’']
  ],
  alte: [
    ['“', '”'],
    ['‘', '’']
  ],
  dritte: [
    ['"', '"'],
    ['‘', '’']
  ]
}

/** La coppia di virgolette al livello `depth` (0 = dialogo, 1 = citazione dentro il dialogo…). */
export function quotePair(style: QuoteStyle, depth: number): [string, string] {
  const levels = QUOTE_LEVELS[style]
  if (depth < levels.length) return levels[depth]
  // oltre l'ultimo livello si torna al secondo e al terzo, a giro (mai al primo)
  const inner = levels.length - 1 || 1
  return levels[1 + ((depth - 1) % inner)] ?? levels[0]
}

export interface QuoteIssue {
  /** Riga del testo (da 1) dove comincia il paragrafo. */
  line: number
  /** Il paragrafo (accorciato), per riconoscerlo. */
  text: string
  why: string
  /** true se il paragrafo è rimasto com'era (non si sapeva cosa fare). */
  skipped: boolean
}

export interface QuoteResult {
  text: string
  /** Virgolette cambiate. */
  changed: number
  issues: QuoteIssue[]
}

/** Parole che finiscono con l'apostrofo: po’, di’, fa’… (il ’ dopo di loro non chiude una citazione). */
const TRUNCATED = new Set('po mo di fa va sta da be to pie ca de co ne me fe vo'.split(' '))

const SPACE = /\s/
const LETTER = /[\p{L}\p{N}]/u
/** Segni di Markdown che stanno attaccati alle virgolette senza contare: *"Ciao"*. */
const MARKUP = /[*_~=]/
/** Prima di una virgoletta che apre: inizio, spazio, parentesi aperta, lineetta, altra virgoletta aperta. */
const BEFORE_OPEN = /[\s([{<«“„‘'\-–—/]/
/** Dopo una virgoletta che chiude: fine, spazio, punteggiatura, parentesi chiusa, altra virgoletta chiusa. */
const AFTER_CLOSE = /[\s.,;:!?)\]}>»”’'…\-–—/]/

// ---------------------------------------------------------------------------
// Parti del testo da non toccare

/** Intervalli [da, a) che restano come sono: frontmatter, codice, collegamenti, indirizzi, HTML, commenti. */
export function protectedRanges(md: string): [number, number][] {
  const out: [number, number][] = []
  const fm = /^﻿?---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(md)
  if (fm) out.push([0, fm[0].length])
  // blocchi di codice ``` o ~~~
  const fence = /^[ \t]{0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]{0,3}\1[^\n]*$|(?![\s\S]))/gm
  const patterns = [
    fence,
    /<!--[\s\S]*?-->/g,
    /%%[\s\S]*?%%/g,
    /(`+)[^`\n][^\n]*?\1/g,
    /!?\[\[[^\]\n]*\]\]/g,
    /\]\([^)\n]*\)/g,
    /^\s{0,3}\[[^\]\n]+\]:[^\n]*/gm,
    /<\/?[A-Za-z][^<>\n]*>/g,
    /<(?:https?|mailto):[^<>\s]*>/g,
    /\b(?:https?:\/\/|www\.)[^\s<>()[\]«»“”"]+/g,
    /\$\$[\s\S]*?\$\$/g
  ]
  for (const re of patterns) for (const m of md.matchAll(re)) out.push([m.index!, m.index! + m[0].length])
  return out
}

function maskOf(md: string): Uint8Array {
  const mask = new Uint8Array(md.length)
  for (const [a, b] of protectedRanges(md)) mask.fill(1, a, b)
  return mask
}

// ---------------------------------------------------------------------------
// Paragrafi

interface Para {
  start: number
  end: number
  line: number
}

/** Paragrafi: righe di seguito, separate da righe vuote (o da parti protette, come il codice). */
function paragraphs(md: string, mask: Uint8Array): Para[] {
  const out: Para[] = []
  let cur: Para | null = null
  let pos = 0
  let line = 1
  for (const raw of md.split('\n')) {
    const end = pos + raw.length
    let blank = !raw.trim()
    if (!blank) {
      // riga tutta protetta (frontmatter, codice): fa da separatore
      let all = true
      for (let i = pos; i < end && all; i++) if (!mask[i] && !SPACE.test(md[i])) all = false
      blank = all
    }
    if (blank) {
      if (cur) out.push(cur)
      cur = null
    } else if (cur) cur.end = end
    else cur = { start: pos, end, line }
    pos = end + 1
    line++
  }
  if (cur) out.push(cur)
  return out
}

// ---------------------------------------------------------------------------
// Virgolette di un paragrafo

type Dir = 'open' | 'close' | '?'

interface Mark {
  pos: number
  ch: string
  dir: Dir
  /** Virgoletta singola (‘ ’): conta solo se fa coppia. */
  single: boolean
}

/** Il carattere prima di `i`, saltando *, _ e simili; '' se è l'inizio. */
function prevChar(s: string, i: number, from: number): string {
  let j = i - 1
  while (j >= from && MARKUP.test(s[j])) j--
  return j >= from ? s[j] : ''
}

function nextChar(s: string, i: number, to: number): string {
  let j = i + 1
  while (j < to && MARKUP.test(s[j])) j++
  return j < to ? s[j] : ''
}

/** La parola subito prima di `i` (per riconoscere po’, di’…). */
function wordBefore(s: string, i: number, from: number): string {
  let j = i
  while (j > from && /\p{L}/u.test(s[j - 1])) j--
  return s.slice(j, i).toLowerCase()
}

/** Verso di una " dritta dal contesto: apre dopo uno spazio e prima di una parola, chiude al contrario. */
function straightDir(s: string, i: number, from: number, to: number): Dir {
  const p = prevChar(s, i, from)
  const n = nextChar(s, i, to)
  const open = (!p || BEFORE_OPEN.test(p)) && !!n && !SPACE.test(n)
  const close = !!p && !SPACE.test(p) && (!n || AFTER_CLOSE.test(n))
  return open === close ? '?' : open ? 'open' : 'close'
}

function collect(md: string, mask: Uint8Array, p: Para): Mark[] {
  const marks: Mark[] = []
  for (let i = p.start; i < p.end; i++) {
    if (mask[i]) continue
    const ch = md[i]
    if (ch === '«' || ch === '“' || ch === '„') marks.push({ pos: i, ch, dir: 'open', single: false })
    else if (ch === '»' || ch === '”') marks.push({ pos: i, ch, dir: 'close', single: false })
    else if (ch === '"') marks.push({ pos: i, ch, dir: straightDir(md, i, p.start, p.end), single: false })
    else if (ch === '‘') {
      // ‘70, ‘na: è un apostrofo; apre solo davanti a una parola
      const n = nextChar(md, i, p.end)
      if (n && !SPACE.test(n) && !/\d/.test(n)) marks.push({ pos: i, ch, dir: 'open', single: true })
    } else if (ch === '’') {
      // chiude solo dopo una parola e non davanti a una lettera (l’altro), e non dopo po’, di’…
      const prev = prevChar(md, i, p.start)
      const n = nextChar(md, i, p.end)
      if (prev && !SPACE.test(prev) && !(n && LETTER.test(n)) && !TRUNCATED.has(wordBefore(md, i, p.start)))
        marks.push({ pos: i, ch, dir: 'close', single: true })
    }
  }
  // le singole contano solo se fanno coppia (‘…’); le altre sono apostrofi
  const stack: Mark[] = []
  const paired = new Set<Mark>()
  for (const m of marks) {
    if (!m.single) continue
    if (m.dir === 'open') stack.push(m)
    else if (stack.length) {
      paired.add(stack.pop()!)
      paired.add(m)
    }
  }
  return marks.filter((m) => !m.single || paired.has(m))
}

/** Le " dritte senza verso chiaro: si alternano in modo che le coppie tornino. */
function resolveUnknown(marks: Mark[]): void {
  let open = 0
  for (const m of marks) {
    if (m.ch !== '"') continue
    if (m.dir === '?') m.dir = open > 0 ? 'close' : 'open'
    open += m.dir === 'open' ? 1 : -1
  }
}

const shorten = (s: string): string => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > 160 ? t.slice(0, 157) + '…' : t
}

interface ParaOut {
  /** Posizione → virgoletta nuova. */
  repl: Map<number, string>
  issue?: { why: string; skipped: boolean }
  /** Il paragrafo finisce con un dialogo aperto. */
  openAtEnd: boolean
  /** Il paragrafo comincia con una virgoletta che apre (continua il dialogo di prima). */
  opensAtStart: boolean
}

function convertPara(md: string, mask: Uint8Array, p: Para, style: QuoteStyle): ParaOut {
  const marks = collect(md, mask, p)
  const repl = new Map<number, string>()
  const straight = marks.filter((m) => m.ch === '"')
  const first = marks[0]
  const lead = first ? md.slice(p.start, first.pos) : ''
  const opensAtStart = !!first && first.dir !== 'close' && /^[\s>*_#\-–—]*$/.test(lead)
  if (straight.length % 2)
    return {
      repl,
      issue: {
        why: `${straight.length === 1 ? 'Una virgoletta " da sola' : `${straight.length} virgolette " (dispari)`}: non si sa quale apre e quale chiude`,
        skipped: true
      },
      openAtEnd: false,
      opensAtStart
    }
  resolveUnknown(marks)

  // livelli: ogni virgoletta che apre va un livello più dentro
  const stack: { depth: number; single: boolean; top: boolean }[] = []
  let closedEarly = false
  let straightBad = false
  for (const m of marks) {
    if (m.dir === 'open') {
      // ‘così’ fuori dai dialoghi (parola messa in evidenza) resta com'è
      const top = m.single && stack.length === 0
      const depth = stack.filter((s) => !s.top).length
      stack.push({ depth, single: m.single, top })
      if (!top) repl.set(m.pos, quotePair(style, depth)[0])
    } else {
      // una ’ singola chiude solo una ‘ singola
      let k = stack.length - 1
      if (m.single) while (k >= 0 && !stack[k].single) k--
      if (k < 0) {
        if (m.ch === '"') straightBad = true
        closedEarly = true
        repl.set(m.pos, quotePair(style, 0)[1])
        continue
      }
      const s = stack.splice(k, 1)[0]
      if (!s.top) repl.set(m.pos, quotePair(style, s.depth)[1])
    }
  }
  const openAtEnd = stack.some((s) => !s.top)
  if (straightBad || (openAtEnd && straight.length))
    return {
      repl: new Map(),
      issue: { why: 'Le virgolette " non fanno coppia: non si sa quale apre e quale chiude', skipped: true },
      openAtEnd: false,
      opensAtStart
    }
  const issue = closedEarly ? { why: 'Una virgoletta chiude senza essere stata aperta', skipped: false } : undefined
  return { repl, issue, openAtEnd, opensAtStart }
}

/**
 * Riscrive tutte le virgolette di un testo Markdown nello stile scelto.
 * Restituisce il testo nuovo, quante virgolette sono cambiate e i paragrafi da controllare.
 */
export function convertQuotes(md: string, style: QuoteStyle): QuoteResult {
  const mask = maskOf(md)
  const paras = paragraphs(md, mask)
  const all = new Map<number, string>()
  const issues: QuoteIssue[] = []
  const outs = paras.map((p) => convertPara(md, mask, p, style))
  outs.forEach((o, k) => {
    const p = paras[k]
    for (const [pos, ch] of o.repl) all.set(pos, ch)
    if (o.issue) issues.push({ line: p.line, text: shorten(md.slice(p.start, p.end)), ...o.issue })
    // dialogo su più paragrafi: si riapre all'inizio del paragrafo dopo e si chiude alla fine (si usa così)
    else if (o.openAtEnd && !outs[k + 1]?.opensAtStart)
      issues.push({ line: p.line, text: shorten(md.slice(p.start, p.end)), why: 'Una virgoletta si apre e non si chiude', skipped: false })
  })
  let changed = 0
  let text = ''
  let last = 0
  for (const pos of [...all.keys()].sort((a, b) => a - b)) {
    const ch = all.get(pos)!
    if (md[pos] === ch) continue
    changed++
    text += md.slice(last, pos) + ch
    last = pos + 1
  }
  text += md.slice(last)
  return { text, changed, issues }
}

/**
 * La virgoletta doppia da scrivere mentre si scrive, guardando il paragrafo fin qui (`before`):
 * apre o chiude dal carattere prima, e dentro un dialogo già aperto usa quelle del livello dopo
 * («Mi disse “vieni”»). null se lo stile è "dritte".
 */
export function typedQuote(before: string, style: QuoteStyle): string | null {
  if (style === 'dritte') return null
  const prev = before.slice(-1)
  const opens = !prev || /[\s([{«“‘—–\-/￼]/.test(prev)
  // livelli aperti nel paragrafo fin qui: le stesse regole del rigeneratore
  const md = before + 'x'
  const marks = collect(md, new Uint8Array(md.length), { start: 0, end: before.length, line: 1 })
  // una ‘ ancora aperta (senza la sua ’) qui conta: il dialogo dentro è aperto
  for (let i = 0; i < before.length; i++)
    if (before[i] === '‘' && !marks.some((m) => m.pos === i) && /\p{L}/u.test(before[i + 1] ?? ''))
      marks.push({ pos: i, ch: '‘', dir: 'open', single: true })
  marks.sort((a, b) => a.pos - b.pos)
  let depth = 0
  for (const m of marks) {
    if (m.ch === '"') continue
    if (m.dir === 'open') depth++
    else if (depth) depth--
  }
  if (opens) return quotePair(style, depth)[0]
  return quotePair(style, Math.max(0, depth - 1))[1]
}
