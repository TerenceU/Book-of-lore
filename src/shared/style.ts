// Consigli di stile, sul modello di Hemingway: frasi difficili da leggere, avverbi, parole che hanno
// un'alternativa più semplice, forma passiva. Non sono errori: sono spenti finché non li si accende.

import { ABBR, isParticipleAny } from './grammar'
import type { Token } from './proofing'

export type StyleKind = 'difficile' | 'moltoDifficile' | 'avverbio' | 'rafforzativo' | 'troppiAvverbi' | 'semplice' | 'passivo' | 'ripetizione'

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
  /** La stessa parola più volte nello stesso paragrafo. */
  ripetizioni?: boolean
  /** Dove si contano le ripetizioni: nella frase (più blando) o nel paragrafo (di base). */
  ripetizioniAmbito?: 'frase' | 'paragrafo'
  /** Pezzi da non contare come ripetizioni (i nomi del Mondo: un personaggio si nomina quanto serve). */
  skip?: [number, number][]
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
/** Rafforzativi: parole che caricano la frase e di solito si possono togliere o sostituire con una più forte. */
const INTENSIFIERS = set(
  'davvero piuttosto abbastanza alquanto assai parecchio proprio troppo tanto molto estremamente veramente assolutamente ' +
    'decisamente incredibilmente terribilmente tremendamente particolarmente totalmente completamente estremamente ' +
    'infinitamente straordinariamente enormemente profondamente altamente sicuramente certamente persino perfino addirittura'
)
/** Dopo «molto», «tanto», «troppo» questi sono nomi: «molto tempo» non è un rafforzativo. */
const QUANTITY_NOUNS = set('tempo denaro lavoro spazio rumore sangue vino pane fumo vento sonno coraggio dolore freddo caldo fuoco')
/** Superlativi in -issimo («bellissimo»): rafforzano anche loro. Non: «prossimo», «massimo»… che non finiscono in -issimo. */
const SUPERLATIVE_RE = /^\p{L}{3,}issim[oaie]$/u

const isMenteAdverb = (w: string): boolean => w.length >= 7 && w.endsWith('mente') && !NOT_ADVERB.has(w) && !INTENSIFIERS.has(w)
/** Prima di «proprio» questi lo fanno aggettivo: «il proprio nome», «della propria casa» non rafforzano niente. */
const ARTICLES = set('il lo la i gli le un uno una del dello della dei degli delle al allo alla ai agli alle nel nella nei nelle sul sulla col dal dalla')
const isIntensifier = (w: string, next: string | undefined, prev: string | undefined): boolean => {
  if (w === 'proprio') return !(prev && ARTICLES.has(prev))
  if (INTENSIFIERS.has(w)) return !((w === 'molto' || w === 'tanto' || w === 'troppo') && next && QUANTITY_NOUNS.has(next))
  return SUPERLATIVE_RE.test(w)
}

/** Parole troppo comuni per contarle come ripetizioni: articoli, preposizioni, pronomi, ausiliari… */
const COMMON = set(
  'il lo la i gli le un uno una di a da in con su per tra fra del dello della dei degli delle dal dallo dalla dai dagli dalle ' +
    'al allo alla ai agli alle nel nello nella nei negli nelle sul sullo sulla sui sugli sulle col coi e ed o od ma però che chi cui non né ' +
    'come se anche più meno già poi ora qui qua lì là ci vi si ne mi ti me te lui lei noi voi loro egli ella esso essa essi esse ' +
    'suo sua suoi sue mio mia miei mie tuo tua tuoi tue nostro nostra vostro vostra ' +
    'questo questa questi queste quello quella quelli quelle quel quei quegli ' +
    'è era erano sono sei siamo siete fu furono sarà sarebbe sia fosse essere stato stata stati state ' +
    'ho hai ha abbiamo avete hanno aveva avevano avevo ebbe avere avuto ' +
    'tutto tutta tutti tutte ogni quando dove mentre perché poiché quindi allora così sempre mai ancora quasi solo cosa '
)
/** La radice per riconoscere la stessa parola al singolare e al plurale (corona / corone). */
const stem = (w: string): string => (w.length >= 6 ? w.replace(/[aeiouàèéìòù]$/, '') : w)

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
      const advs: Token[] = []
      words.forEach((t, i) => {
        const w = low(t)
        if (isIntensifier(w, words[i + 1] && low(words[i + 1]), words[i - 1] && low(words[i - 1]))) {
          advs.push(t)
          out.push({ from: t.from, to: t.to, kind: 'rafforzativo', why: 'Rafforzativo: prova a toglierlo, o a usare una parola più forte al posto di due' })
        } else if (isMenteAdverb(w)) {
          advs.push(t)
          out.push({ from: t.from, to: t.to, kind: 'avverbio', why: 'Avverbio: spesso un verbo più preciso lo rende inutile' })
        }
      })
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

  if (o.ripetizioni) {
    if (o.ripetizioniAmbito === 'frase')
      for (const s of sentences(text)) out.push(...repetitions(tokens.filter((t) => t.from >= s.from && t.to <= s.to), o.skip ?? [], 'nella frase'))
    else out.push(...repetitions(tokens, o.skip ?? [], 'nel paragrafo'))
  }

  return out.sort((a, b) => a.from - b.from)
}

/** La stessa parola (anche al plurale o al femminile) usata più volte nello stesso pezzo di testo. */
function repetitions(tokens: Token[], skip: [number, number][], where: string): StyleHint[] {
  const groups = new Map<string, Token[]>()
  for (const tok of tokens) {
    // «dell'oro», «l'acqua»: conta solo la parola dopo l'apostrofo
    const el = /^(\p{L}{1,6})['’](?=\p{L})/u.exec(tok.text)
    const t = el ? { from: tok.from + el[0].length, to: tok.to, text: tok.text.slice(el[0].length) } : tok
    const w = t.text.replace(/’/g, "'").replace(/'$/, '').toLowerCase()
    if (w.length < 3 || COMMON.has(w) || /\d/.test(w)) continue
    if (skip.some(([a, b]) => t.from < b && t.to > a)) continue
    const k = stem(w)
    let g = groups.get(k)
    if (!g) groups.set(k, (g = []))
    g.push(t)
  }
  const out: StyleHint[] = []
  for (const g of groups.values()) {
    if (g.length < 2) continue
    const word = g[0].text.toLowerCase()
    for (const t of g)
      out.push({ from: t.from, to: t.to, kind: 'ripetizione', why: `«${word}» ripetuto ${g.length} volte ${where}` })
  }
  return out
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
