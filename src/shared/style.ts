// Consigli di stile, sul modello di Hemingway: frasi difficili da leggere, avverbi, parole che hanno
// un'alternativa più semplice, forma passiva. Non sono errori: sono spenti finché non li si accende.

import { ABBR, isParticipleAny } from './grammar'
import type { Token } from './proofing'

export type StyleKind = 'difficile' | 'moltoDifficile' | 'avverbio' | 'troppiAvverbi' | 'semplice' | 'passivo'

export interface StyleHint {
  from: number
  to: number
  kind: StyleKind
  why: string
  /** Al posto del testo, se la sostituzione vale così com'è (pertanto → quindi). */
  fix?: string
}

export interface StyleOptions {
  frasi?: boolean
  avverbi?: boolean
  semplici?: boolean
  passivo?: boolean
  /** Il dizionario: un participio regolare vale solo se il verbo esiste (spietata non viene da «spietare»). */
  isWord?: (w: string) => boolean
}

const set = (s: string): Set<string> => new Set(s.trim().split(/\s+/))

// ---------------------------------------------------------------------------
// Frasi

export interface Sentence {
  from: number
  to: number
}

/** Le frasi di un paragrafo: finiscono con . ! ? … (anche seguiti da » ” ) ), non dopo «dott.» o un'iniziale. */
export function sentences(text: string): Sentence[] {
  const out: Sentence[] = []
  let start = 0
  const push = (to: number): void => {
    let from = start
    while (from < to && /\s/.test(text[from])) from++
    if (/\p{L}/u.test(text.slice(from, to))) out.push({ from, to })
    start = to
  }
  for (const m of text.matchAll(/[.!?…]+[»”"')\]]*(?=\s|$)/g)) {
    if (m[0] === '.') {
      const before = /(\p{L}+)$/u.exec(text.slice(0, m.index!))?.[1] ?? ''
      if (before.length === 1 || ABBR.has(before.toLowerCase())) continue
    }
    // «Chi sei?» chiese. / Poi… niente: dopo, la minuscola dice che la frase continua
    if (/^\s+\p{Ll}/u.test(text.slice(m.index! + m[0].length))) continue
    push(m.index! + m[0].length)
  }
  if (start < text.length) push(text.length)
  return out
}

/** Indice Gulpease (leggibilità dell'italiano, da 0 a 100): 89 + (300·frasi − 10·lettere) / parole. */
export function gulpease(letters: number, words: number, sents: number): number {
  if (!words) return 100
  return Math.max(0, Math.min(100, Math.round(89 + (300 * sents - 10 * letters) / words)))
}

export function gulpeaseLabel(g: number): string {
  if (g >= 80) return 'molto facile'
  if (g >= 60) return 'facile'
  if (g >= 40) return 'di media difficoltà'
  return 'difficile'
}

const letterCount = (s: string): number => (s.match(/\p{L}/gu) ?? []).length

// ---------------------------------------------------------------------------
// Parole

/** Parole in -mente che non sono avverbi. */
const NOT_ADVERB = set('clemente demente veemente semente fremente gemente')
/** Rafforzativi che di solito si possono togliere. */
const INTENSIFIERS = set('davvero piuttosto abbastanza alquanto assai')

const isAdverb = (w: string): boolean => (w.length >= 7 && w.endsWith('mente') && !NOT_ADVERB.has(w)) || INTENSIFIERS.has(w)

/** Forme complicate o burocratiche e l'alternativa semplice. Con `true` la sostituzione vale com'è. */
const SIMPLER: [string, string, boolean?][] = [
  ['effettu(?:are|o|i|a|iamo|ate|ano|ò|ava|avano|ato|ata|ati|ate|erà|eranno|ando)', 'fare'],
  ['utilizz(?:are|o|i|a|iamo|ate|ano|ò|ava|avano|ato|ata|ati|ate|erà|ando)', 'usare'],
  ['pertanto', 'quindi', true],
  ['qualora', 'se', true],
  ['al fine di', 'per', true],
  ['allo scopo di', 'per', true],
  ['onde evitare', 'per evitare', true],
  ['mediante', 'con', true],
  ['ovvero', 'cioè, oppure'],
  ['rec(?:arsi|atosi|ò|ai|arono|andosi)', 'andare'],
  ['successivamente', 'poi', true],
  ['precedentemente', 'prima', true],
  ['conseguentemente', 'quindi', true],
  ['attualmente', 'ora', true],
  ['allorché|allorquando', 'quando', true],
  ['laddove', 'dove, se'],
  ['giacché', 'perché', true],
  ['pressoché', 'quasi', true],
  ['sovente', 'spesso', true],
  ['talvolta', 'a volte', true],
  ['eventualmente', 'se serve'],
  ['codest[oaie]', 'questo, quello'],
  ['medesim[oaie]', 'stesso'],
  ['svariat[ie]', 'molti'],
  ['ingent[ei]', 'grande'],
  ['coadiuv\\p{L}*', 'aiutare'],
  ['esplet\\p{L}*', 'fare, svolgere'],
  ['ottemper\\p{L}*', 'rispettare'],
  ['inerent[ei]', 'che riguarda'],
  ['perven(?:ire|ne|nero|uto|uta|uti|ute|go|ga)', 'arrivare'],
  ['deambul\\p{L}*', 'camminare'],
  ['necessit(?:are|a|ano|ava|avano|ò|erà)', 'avere bisogno'],
  ['posizion(?:are|ò|ato|ata|ati|ate|ava|ando)', 'mettere'],
  ['vision(?:are|ò|ato|ata|ati|ate|ava|ando)', 'vedere, guardare'],
  ['ubicat[oaie]', 'che si trova'],
  ['sussist(?:ere|e|ono|eva|evano|ette)', 'esserci'],
  ['nel caso in cui', 'se', true],
  ['a seguito di|in seguito a', 'dopo', true],
  ['in merito a|relativamente a|in riferimento a', 'su', true],
  ['nonostante il fatto che|malgrado il fatto che', 'benché', true],
  ['per via del fatto che|per il fatto che|a causa del fatto che|dal momento che', 'perché', true],
  ['in modo tale da', 'per', true],
  ['al momento attuale', 'ora', true]
]
const SIMPLER_RE = SIMPLER.map(([p, alt, fixed]) => ({ re: new RegExp(`(?<![\\p{L}'’])(?:${p})(?!\\p{L})`, 'giu'), alt, fixed: !!fixed }))

/** Ausiliari della forma passiva: «venne ucciso», «fu preso», «è stato visto». */
const PASSIVE_RE =
  /(?<![\p{L}'’])(?:(?:viene|vengono|veniva|venivano|venne|vennero|verrà|verranno|verrebbe|venga|vengano|venisse|venissero|fu|furono)|(?:è|sono|era|erano|sarà|saranno|sia|siano|fosse|fossero|sarebbe|fu|furono) stat[oaie]) (\p{Ll}+)(?!\p{L})/giu

const keepCap = (typed: string, fix: string): string => (/^\p{Lu}/u.test(typed) ? fix[0].toUpperCase() + fix.slice(1) : fix)

/** I consigli di stile per un paragrafo. */
export function styleHints(text: string, tokens: Token[], o: StyleOptions = {}): StyleHint[] {
  const out: StyleHint[] = []
  const low = (t: Token): string => t.text.replace(/’/g, "'").toLowerCase()

  for (const s of sentences(text)) {
    const words = tokens.filter((t) => t.from >= s.from && t.to <= s.to)
    const n = words.length
    if (o.frasi && n >= 15) {
      const g = gulpease(letterCount(text.slice(s.from, s.to)), n, 1)
      if (n > 40 || (n >= 20 && g < 30))
        out.push({ from: s.from, to: s.to, kind: 'moltoDifficile', why: `Frase molto difficile da leggere (${n} parole): prova a dividerla` })
      else if (n > 25 || g < 40) out.push({ from: s.from, to: s.to, kind: 'difficile', why: `Frase difficile da leggere (${n} parole): si può accorciare?` })
    }
    if (o.avverbi) {
      const advs = words.filter((t) => isAdverb(low(t)))
      for (const t of advs) out.push({ from: t.from, to: t.to, kind: 'avverbio', why: 'Avverbio: spesso un verbo più preciso lo rende inutile' })
      if (advs.length >= 2)
        out.push({ from: s.from, to: s.to, kind: 'troppiAvverbi', why: `Troppi avverbi nella stessa frase (${advs.length})` })
    }
  }

  if (o.semplici) {
    for (const { re, alt, fixed } of SIMPLER_RE)
      for (const m of text.matchAll(re)) {
        const typed = m[0]
        out.push({
          from: m.index!,
          to: m.index! + typed.length,
          kind: 'semplice',
          why: `Più semplice: «${alt}»`,
          fix: fixed ? keepCap(typed, alt) : undefined
        })
      }
  }

  if (o.passivo) {
    for (const m of text.matchAll(PASSIVE_RE)) {
      const part = m[1].toLowerCase()
      if (!isParticipleAny(part)) continue
      const reg = /^(\p{Ll}+)([aui])t[oaie]$/u.exec(part)
      if (o.isWord && reg && !o.isWord(reg[1] + { a: 'are', u: 'ere', i: 'ire' }[reg[2]]!)) continue
      out.push({ from: m.index!, to: m.index! + m[0].length, kind: 'passivo', why: 'Forma passiva: chi fa l’azione? Con la forma attiva la frase è più diretta' })
    }
  }

  return out.sort((a, b) => a.from - b.from)
}

/** Leggibilità di un testo intero (più paragrafi). */
export function readability(paragraphs: { text: string; tokens: Token[] }[]): { gulpease: number; words: number; sentences: number } {
  let letters = 0
  let words = 0
  let sents = 0
  for (const p of paragraphs) {
    letters += letterCount(p.text)
    words += p.tokens.length
    sents += sentences(p.text).length
  }
  return { gulpease: gulpease(letters, words, Math.max(1, sents)), words, sentences: sents }
}
