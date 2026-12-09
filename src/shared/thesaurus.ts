// Dizionario dei sinonimi italiano (thesaurus di LibreOffice, formato MyThes «.dat»), senza internet.
// Formato: riga «parola|n», poi n righe «(categoria spiegazione)|sinonimo|sinonimo|…».
// Qui solo la logica (testabile): il file lo carica il renderer.

export interface Sense {
  /** «nome», «aggettivo», «verbo»… (vuoto se non indicato). */
  pos: string
  /** Breve spiegazione del significato, se c'è (es. «Avvilito»). */
  gloss: string
  words: string[]
}

export interface ThesEntry {
  /** La parola come sta nel dizionario (può essere la forma base di quella cercata). */
  word: string
  senses: Sense[]
}

const POS: [RegExp, string][] = [
  [/^s\./, 'nome'],
  [/^agg/, 'aggettivo'],
  [/^avv/, 'avverbio'],
  [/^v\b|^v\./, 'verbo'],
  [/^prep/, 'preposizione'],
  [/^cong/, 'congiunzione'],
  [/^inter/, 'esclamazione'],
  [/^pron/, 'pronome'],
  [/^loc/, 'modo di dire'],
  [/^art/, 'articolo']
]

/** «(s.m. Cibo a base di agnello)» → categoria e spiegazione. */
export function parseSenseLabel(label: string): { pos: string; gloss: string } {
  const inner = label.replace(/^\(|\)$/g, '').trim()
  // la categoria sono le prime parole abbreviate col punto: «s.m.», «agg.», «v.», «loc. avv.»
  const m = /^((?:[a-zà-ù]+\.\s*)+)(.*)$/i.exec(inner)
  const abbr = m ? m[1].trim() : ''
  const gloss = (m ? m[2] : inner).trim()
  const pos = POS.find(([re]) => re.test(abbr))?.[1] ?? ''
  return { pos, gloss }
}

/** Forme base da provare per una parola flessa (plurali, femminili, tempi dei verbi): prima le più probabili. */
export function baseForms(word: string): string[] {
  const w = word.toLowerCase()
  const out: string[] = [w]
  const add = (s: string): void => {
    if (s.length > 1 && !out.includes(s)) out.push(s)
  }
  const swap = (end: string, ...repl: string[]): void => {
    if (w.endsWith(end) && w.length > end.length + 1) for (const r of repl) add(w.slice(0, -end.length) + r)
  }
  // nomi e aggettivi (prima dei verbi: «stati» è più spesso «stato» che «stare»)
  swap('chi', 'co', 'ca')
  swap('ghi', 'go', 'ga')
  swap('che', 'ca', 'co')
  swap('ghe', 'ga', 'go')
  swap('ci', 'cio', 'cia', 'ce')
  swap('gi', 'gio', 'gia', 'ge')
  swap('ie', 'ia')
  swap('i', 'o', 'e', 'a', 'io')
  swap('e', 'a', 'o')
  swap('a', 'o')
  // verbi
  for (const e of ['avano', 'arono', 'eranno', 'ando', 'ava', 'avo', 'ato', 'ata', 'ati', 'ate', 'erà', 'ò']) swap(e, 'are', 'arsi')
  for (const e of ['evano', 'erono', 'endo', 'eva', 'evo', 'uto', 'uta', 'uti', 'ute', 'é']) swap(e, 'ere', 'ire', 'ersi')
  for (const e of ['ivano', 'irono', 'iva', 'ivo', 'ito', 'ita', 'iti', 'ite', 'ì', 'isce', 'iscono']) swap(e, 'ire', 'irsi')
  // verbi al presente: «fiorisce» → fiorire, «brilla» → brillare
  swap('a', 'are')
  swap('ano', 'are')
  swap('e', 'ere', 'ire')
  swap('ono', 'ere', 'ire')
  return out
}

export class Thesaurus {
  private heads = new Map<string, ThesEntry>()
  /** parola (minuscola) → voci nelle cui liste compare. */
  private reverse = new Map<string, Set<string>>()

  constructor(text: string) {
    const lines = text.split(/\r?\n/)
    let i = /^[A-Z0-9-]+$/i.test(lines[0]?.trim() ?? '') && !lines[0].includes('|') ? 1 : 0
    while (i < lines.length) {
      const head = /^([^|(][^|]*)\|(\d+)\s*$/.exec(lines[i])
      i++
      if (!head) continue
      const word = head[1].trim()
      const n = Number(head[2])
      const senses: Sense[] = []
      for (let k = 0; k < n && i < lines.length; k++, i++) {
        const parts = lines[i].split('|')
        if (!parts[0].startsWith('(')) {
          i-- // riga inattesa: la si legge come voce
          break
        }
        const { pos, gloss } = parseSenseLabel(parts[0])
        const words = parts
          .slice(1)
          .map((s) => s.trim())
          .filter((s) => s && s.toLowerCase() !== word.toLowerCase())
        if (words.length) senses.push({ pos, gloss, words })
      }
      if (!senses.length) continue
      const key = word.toLowerCase()
      const prev = this.heads.get(key)
      if (prev) prev.senses.push(...senses)
      else this.heads.set(key, { word, senses })
      for (const s of senses)
        for (const w of s.words) {
          const k = w.toLowerCase()
          let set = this.reverse.get(k)
          if (!set) this.reverse.set(k, (set = new Set()))
          set.add(word)
        }
    }
  }

  get size(): number {
    return this.heads.size
  }

  /** La voce della parola, anche partendo da una forma flessa («petali», «dorate», «brillava»). */
  lookup(word: string): ThesEntry | null {
    const w = word.trim()
    if (!w) return null
    const exact = this.heads.get(w.toLowerCase())
    if (exact) return exact
    for (const b of baseForms(w)) {
      const e = this.heads.get(b)
      if (e) return e
    }
    return null
  }

  /** Voci che hanno la parola tra i sinonimi: parole vicine anche quando la parola non ha una voce sua. */
  related(word: string, limit = 30): string[] {
    const forms = [word.trim().toLowerCase(), ...baseForms(word).slice(1)]
    const out: string[] = []
    for (const f of forms) {
      const set = this.reverse.get(f)
      if (!set) continue
      for (const h of set) if (!out.includes(h) && h.toLowerCase() !== f) out.push(h)
      if (out.length) break
    }
    return out.slice(0, limit)
  }
}

/** Parole vuote da saltare quando si cerca una frase («il fiore con i petali» → fiore, petali). */
const STOP = new Set(
  (
    'il lo la i gli le l un uno una un\' di a da in con su per tra fra del dello della dei degli delle dal dallo dalla dai dagli dalle ' +
    'al allo alla ai agli alle nel nello nella nei negli nelle sul sullo sulla sui sugli sulle col coi e ed o od ma che chi cui non ' +
    'come se anche più molto poco tanto suo sua suoi sue mio mia tuo tua è era sono erano essere avere aveva avevano ha hanno c ci si ne ' +
    'quel quella quello quei quelle questo questa questi queste così poi già ancora sempre mai'
  ).split(/\s+/)
)

/** Le parole importanti di una frase, nell'ordine, senza doppioni. */
export function contentWords(text: string): string[] {
  const out: string[] = []
  for (const raw of text.toLowerCase().match(/[a-zà-öø-ÿ]+(?:['’][a-zà-öø-ÿ]+)?/gi) ?? []) {
    const w = raw.replace(/^[a-z]+['’]/i, '') // «dell'oro» → oro
    if (w.length < 2 || STOP.has(w) || out.includes(w)) continue
    out.push(w)
  }
  return out
}

/** Mette la maiuscola iniziale come nel testo sostituito. */
export function matchCase(replacement: string, original: string): string {
  const first = original.trimStart()[0]
  if (first && first !== first.toLowerCase() && first === first.toUpperCase()) return replacement[0].toUpperCase() + replacement.slice(1)
  return replacement
}
