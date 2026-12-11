// Controllo del testo, come in Word: parole sbagliate (rosso), forme da scrivere unite o ripetute (blu),
// nomi del Mondo riconosciuti nel testo (colorati per tipo). Qui solo le regole, senza dizionario:
// il dizionario (Hunspell) lo passa chi chiama, con `isWord`. Accenti e forma della frase: grammar.ts.

import { type GrammarOptions, contextHints } from './grammar'

/** Una parola nel testo di un paragrafo: posizione (in caratteri) e testo. */
export interface Token {
  from: number
  to: number
  text: string
}

/** Lettere con apostrofi interni (l'ora, c'è), e un apostrofo finale attaccato (po'). */
const WORD_RE = /\p{L}+(?:['’]\p{L}+)*['’]?/gu

export function tokenize(text: string): Token[] {
  const out: Token[] = []
  for (const m of text.matchAll(WORD_RE)) {
    const t = m[0]
    // attaccata a un numero (H2O, 3a): non è una parola da controllare
    const prev = text[m.index! - 1]
    const next = text[m.index! + t.length]
    if ((prev && /[\p{N}_]/u.test(prev)) || (next && /[\p{N}_]/u.test(next))) continue
    out.push({ from: m.index!, to: m.index! + t.length, text: t })
  }
  return out
}

/** ’ → ' per il dizionario. */
export const plainApos = (w: string): string => w.replace(/’/g, "'")

/**
 * La parola va bene? Prova com'è, senza apostrofo finale (era una virgoletta chiusa) e,
 * se è tutta maiuscola, in minuscolo.
 */
export function wordOk(word: string, isWord: (w: string) => boolean): boolean {
  const w = plainApos(word)
  if (isWord(w)) return true
  if (w.endsWith("'") && isWord(w.slice(0, -1))) return true
  if (w.length > 1 && w === w.toUpperCase() && isWord(w.toLowerCase())) return true
  return false
}

// ---------------------------------------------------------------------------
// Blu: parole da scrivere unite, forme sbagliate fatte di parole giuste, parole ripetute

/** Due parole che vanno scritte diversamente: «in oltre» → «inoltre». In minuscolo, apostrofo dritto. */
export const SPLIT_FIXES: Record<string, string> = {
  'in oltre': 'inoltre',
  'in vece': 'invece',
  'in fatti': 'infatti',
  'in somma': 'insomma',
  'in tanto che': 'intanto che',
  'ne anche': 'neanche',
  'ne meno': 'nemmeno',
  'ne pure': 'neppure',
  'pur troppo': 'purtroppo',
  'sopra tutto': 'soprattutto',
  'al meno': 'almeno',
  'per fino': 'perfino',
  'per sino': 'persino',
  'ogni uno': 'ognuno',
  'qual cosa': 'qualcosa',
  'qual cuno': 'qualcuno',
  'qualche duno': 'qualcheduno',
  'tutt ora': 'tuttora',
  "tutt'ora": 'tuttora',
  'da vvero': 'davvero',
  "d'avvero": 'davvero',
  'ap punto': 'appunto',
  'dap prima': 'dapprima',
  'da capo': 'daccapo',
  'pres sappoco': 'pressappoco',
  'per lo più': 'perlopiù',
  'non ché': 'nonché',
  'poi ché': 'poiché',
  'af finché': 'affinché',
  'bensì ché': 'bensì',
  "c'è l'ho": "ce l'ho",
  "c'è l'hai": "ce l'hai",
  "c'è l'ha": "ce l'ha",
  "c'è l'abbiamo": "ce l'abbiamo",
  "c'è l'avete": "ce l'avete",
  "c'è l'hanno": "ce l'hanno",
  "c'è la faccio": 'ce la faccio',
  "c'è la fai": 'ce la fai',
  "c'è la fa": 'ce la fa',
  "c'è la facciamo": 'ce la facciamo',
  "c'è la fanno": 'ce la fanno',
  "c'è ne": 'ce ne',
  'li per li': 'lì per lì',
  'più in la': 'più in là',
  'fra se e se': 'fra sé e sé',
  'tra se e se': 'tra sé e sé',
  'di per se': 'di per sé',
  'a se stante': 'a sé stante',
  'a me mi': 'a me'
}

const SPLIT_MAX = Math.max(...Object.keys(SPLIT_FIXES).map((k) => k.split(' ').length))

/** Parole brevi che ripetute di fila sono quasi sempre un errore («il il», «di di»). */
const NO_REPEAT = new Set(
  (
    'il lo la i gli le l un uno una un\' di a da in con su per tra fra del dello della dei degli delle al allo alla ai agli alle ' +
    'dal dallo dalla dai dagli dalle nel nello nella nei negli nelle sul sullo sulla sui sugli sulle col coi e ed o od ma che ' +
    'non si ci mi ti vi ne se è ha ho sono era come quando dove anche perché però quindi mentre'
  ).split(' ')
)

export interface Hint {
  from: number
  to: number
  /** Cosa scrivere al posto del testo da `from` a `to`; null se non c'è una correzione sola (parentesi non chiusa). */
  fix: string | null
  /** Caso dubbio: da controllare, non per forza sbagliato. */
  soft?: boolean
  why: string
  /** Il controllo che l'ha trovata (per spegnerlo): accenti o forma della frase; assente = forme fisse. */
  group?: 'accenti' | 'frasi'
}

/** Riporta la maiuscola iniziale del testo scritto sulla correzione. */
const keepCap = (typed: string, fix: string): string => (/^\p{Lu}/u.test(typed) ? fix[0].toUpperCase() + fix.slice(1) : fix)

/**
 * Le cose da sottolineare in blu in un paragrafo, dati il testo e le sue parole.
 * Tra due parole conta solo uno spazio semplice (niente punteggiatura in mezzo).
 */
export function grammarHints(text: string, tokens: Token[], opts?: GrammarOptions): Hint[] {
  const base = splitHints(text, tokens)
  if (!opts || (!opts.accents && !opts.sentences)) return base
  // la prima regola che tocca un punto vince: forme fisse, poi accenti, poi frase
  const kept: Hint[] = []
  for (const h of [...base, ...contextHints(text, tokens, opts)])
    if (!kept.some((k) => h.from < Math.max(k.to, k.from + 1) && Math.max(h.to, h.from + 1) > k.from)) kept.push(h)
  return kept.sort((a, b) => a.from - b.from)
}

function splitHints(text: string, tokens: Token[]): Hint[] {
  const out: Hint[] = []
  const lower = tokens.map((t) => plainApos(t.text).toLowerCase())
  const joined = (i: number, j: number): boolean => /^ +$/.test(text.slice(tokens[i].to, tokens[j].from))
  for (let i = 0; i < tokens.length; i++) {
    // forme di più parole
    let n = 1
    let phrase = lower[i]
    let found: Hint | null = null
    while (n < SPLIT_MAX && i + n < tokens.length && joined(i + n - 1, i + n)) {
      phrase += ' ' + lower[i + n]
      n++
      const fix = SPLIT_FIXES[phrase]
      if (fix && fix !== phrase) {
        const typed = text.slice(tokens[i].from, tokens[i + n - 1].to)
        found = { from: tokens[i].from, to: tokens[i + n - 1].to, fix: keepCap(typed, fix), why: `Si scrive «${fix}»` }
      }
    }
    if (found) {
      out.push(found)
      continue
    }
    // parola ripetuta
    // «si dà da fare»: il primo «da» è il verbo
    const verbDa = lower[i] === 'da' && i > 0 && /^(?:mi|ti|ci|vi|gli|si|ne|lo|la|li|le)$/.test(lower[i - 1])
    if (i + 1 < tokens.length && lower[i] === lower[i + 1] && NO_REPEAT.has(lower[i]) && joined(i, i + 1) && !verbDa) {
      out.push({ from: tokens[i].to, to: tokens[i + 1].to, fix: '', why: `«${tokens[i].text}» ripetuto` })
      i++
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Correzione automatica degli errori di battitura

/** Distanza di Damerau-Levenshtein, fermandosi appena supera `max`. */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  const d: number[][] = []
  for (let i = 0; i <= a.length; i++) d.push([i])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
      rowMin = Math.min(rowMin, d[i][j])
    }
    if (rowMin > max) return max + 1
  }
  return d[a.length][b.length]
}

/** Due lettere vicine scambiate (Coem → Come). */
function isSwap(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  const diff: number[] = []
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff.push(i)
  return diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]]
}

/** Una doppia di troppo o mancante (sarrebbe → sarebbe, sopratutto → soprattutto). */
function isDouble(a: string, b: string): boolean {
  const [long, short] = a.length > b.length ? [a, b] : [b, a]
  if (long.length !== short.length + 1) return false
  for (let i = 0; i < long.length; i++) {
    if (long.slice(0, i) + long.slice(i + 1) === short) return i > 0 && long[i] === long[i - 1]
  }
  return false
}

/**
 * Il primo suggerimento del dizionario è così vicino alla parola sbagliata da poterla correggere da solo?
 * Parola minuscola: basta una lettera di differenza, ma non la prima.
 * Con la maiuscola (può essere un nome): solo lettere scambiate o doppie.
 */
export function autoFixFor(word: string, suggestion: string | undefined): string | null {
  if (!suggestion || word.length < 3 || /\s/.test(suggestion)) return null
  if (/\p{Lu}/u.test(word.slice(1))) return null
  const a = word.toLowerCase()
  const b = suggestion.toLowerCase()
  if (a === b) return null
  const capital = /^\p{Lu}/u.test(word)
  const ok = capital ? isSwap(a, b) || isDouble(a, b) : editDistance(a, b, 1) <= 1 && (a[0] === b[0] || isSwap(a, b))
  if (!ok) return null
  return capital ? b[0].toUpperCase() + b.slice(1) : b
}

// ---------------------------------------------------------------------------
// Nomi del Mondo

export interface WorldEntry {
  /** Titolo o altro nome della scheda. */
  name: string
  path: string
  typeId: string
}

export interface WorldMatch {
  from: number
  to: number
  entry: WorldEntry
}

/** Radice di una parola per riconoscere singolare e plurale: passotto, passotti → passott; monaca, monache → monac. */
export function stemKey(w: string): string {
  const l = plainApos(w).toLowerCase()
  return l.replace(/([cg])h([ie])$/, '$1$2').replace(/[aeiouàèéìòù]$/, '')
}

/** Parti dei nomi che da sole non indicano nessuno. */
const PARTICLES = new Set('del della dello dei degli delle dal dalla van von der den des the and ibn bin'.split(' '))

interface Name {
  words: string[]
  entry: WorldEntry
  /** Una parola sola di un nome più lungo (Finn per «Finn Morrow»): vale scritta uguale, con la maiuscola. */
  partial?: boolean
}

/**
 * Indice dei nomi del Mondo: riconosce i nomi nel testo e dice se una parola è un nome del Mondo
 * (così il controllo ortografico non la segna).
 */
export class WorldIndex {
  private byFirst = new Map<string, Name[]>()
  private exact = new Set<string>()
  private stems = new Set<string>()

  constructor(entries: WorldEntry[]) {
    for (const entry of entries) {
      const words = tokenize(entry.name).map((t) => plainApos(t.text))
      if (!words.length) continue
      for (const w of words) {
        this.exact.add(w.toLowerCase())
        if (stemKey(w).length >= 4) this.stems.add(stemKey(w))
      }
      this.add({ words, entry })
      // nome e cognome si riconoscono anche da soli
      if (words.length > 1)
        for (const w of words)
          if (/^\p{Lu}/u.test(w) && w.replace(/'/g, '').length >= 3 && !PARTICLES.has(w.toLowerCase())) this.add({ words: [w], entry, partial: true })
    }
    // prima i nomi interi più lunghi, poi i nomi interi, poi le parti
    for (const list of this.byFirst.values())
      list.sort((a, b) => Number(!!a.partial) - Number(!!b.partial) || b.words.length - a.words.length)
  }

  private add(n: Name): void {
    const key = stemKey(n.words[0])
    const list = this.byFirst.get(key) ?? []
    if (n.partial && list.some((o) => o.words.length === 1 && o.words[0] === n.words[0])) return
    list.push(n)
    this.byFirst.set(key, list)
  }

  get size(): number {
    return this.byFirst.size
  }

  /** La parola fa parte di un nome del Mondo (anche al plurale: passotti per Passotto). */
  knows(word: string): boolean {
    const w = plainApos(word).toLowerCase().replace(/'$/, '')
    return this.exact.has(w) || (stemKey(w).length >= 4 && this.stems.has(stemKey(w)))
  }

  /**
   * I nomi del Mondo nelle parole di un paragrafo. Una parola che è anche una parola italiana
   * (Rosa, Fiume) vale come nome solo se scritta con la maiuscola e uguale; le altre anche al plurale.
   */
  find(text: string, tokens: Token[], isWord: (w: string) => boolean, caseSensitive = true): WorldMatch[] {
    const out: WorldMatch[] = []
    // senza distinguere maiuscole: anche le parole italiane valgono come nomi (manipolatrici per Manipolatrici)
    const dict = caseSensitive ? isWord : (): boolean => false
    const same = (a: string, b: string): boolean => (caseSensitive ? a === b : a.toLowerCase() === b.toLowerCase())
    for (let i = 0; i < tokens.length; i++) {
      const cands = this.byFirst.get(stemKey(tokens[i].text))
      if (!cands) continue
      let hit: WorldMatch | null = null
      for (const c of cands) {
        if (i + c.words.length > tokens.length) continue
        if (c.partial) {
          // una parte del nome: uguale, con la maiuscola (come i nomi di una parola sola)
          if (!same(plainApos(tokens[i].text), c.words[0])) continue
          hit = { from: tokens[i].from, to: tokens[i].to, entry: c.entry }
          break
        }
        let ok = true
        for (let k = 0; k < c.words.length && ok; k++) {
          const t = tokens[i + k]
          if (k > 0 && !/^ +$/.test(text.slice(tokens[i + k - 1].to, t.from))) ok = false
          else ok = sameWord(plainApos(t.text), c.words[k], k === 0, k === c.words.length - 1, dict)
        }
        if (ok) {
          hit = { from: tokens[i].from, to: tokens[i + c.words.length - 1].to, entry: c.entry }
          break
        }
      }
      if (hit) {
        out.push(hit)
        while (i + 1 < tokens.length && tokens[i + 1].from < hit.to) i++
      }
    }
    return out
  }
}

function sameWord(typed: string, name: string, first: boolean, last: boolean, isWord: (w: string) => boolean): boolean {
  if (typed === name) return true
  const t = typed.toLowerCase()
  const n = name.toLowerCase()
  if (!first) return t === n || (last && stemKey(t).length >= 4 && stemKey(t) === stemKey(n))
  // prima parola: se è anche una parola italiana, solo con la maiuscola e uguale
  if (isWord(t)) return false
  return t === n || (stemKey(t).length >= 4 && stemKey(t) === stemKey(n))
}
