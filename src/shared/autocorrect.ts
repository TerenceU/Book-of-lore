// Correzione automatica mentre si scrive, come in Word: maiuscola a inizio frase, virgolette e apostrofo
// tipografici, errori comuni (perchè → perché), puntini e trattini. Qui solo le regole; l'editor le applica.

export type QuoteStyle = 'caporali' | 'alte' | 'dritte'

export interface EditorPrefs {
  /** Maiuscola a inizio frase e a inizio paragrafo. */
  maiuscole: boolean
  /** Come diventano le virgolette doppie ": «caporali», “alte” o lasciate "dritte". */
  virgolette: QuoteStyle
  /** ' diventa ’ (e E' diventa È). */
  apostrofo: boolean
  /** Correggi gli errori comuni (perchè → perché, pò → po'…). */
  correzioni: boolean
  /** Correzioni personali: una per riga, «sbagliato → giusto». */
  personali: string
  /** ... → … e -- → — */
  punteggiatura: boolean
  /** Sottolinea in rosso le parole sbagliate e in blu le forme da correggere (in oltre → inoltre). */
  ortografia: boolean
  /** In blu gli accenti che dipendono dalla frase: da li a poco → lì, lui a fatto → ha. */
  accenti: boolean
  /** In blu la forma della frase: articoli (il studente → lo studente), maiuscola dopo il punto, spazi e punteggiatura. */
  frasi: boolean
  /** Segnala anche i casi dubbi con una sottolineatura tratteggiata (chi sa perché… → forse chissà). */
  dubbi: boolean
  /** Consigli di stile, come Hemingway (spenti di base). */
  stile: boolean
  /** Frasi difficili da leggere. */
  stileFrasi: boolean
  /** Avverbi e frasi con troppi avverbi. */
  stileAvverbi: boolean
  /** Parole con un'alternativa più semplice. */
  stileSemplici: boolean
  /** Forma passiva. */
  stilePassivo: boolean
  /** Corregge da solo gli errori di battitura evidenti col primo suggerimento del dizionario (Coem → Come). */
  battitura: boolean
  /** Colora nel manoscritto i nomi che esistono nel Mondo. */
  mondo: boolean
  /** I nomi del Mondo si riconoscono solo con le maiuscole giuste (Rosa sì, rosa no). */
  nomiEsatti: boolean
  /** Colore dei nomi del Mondo per tipo (id del tipo → colore CSS). */
  colori: Record<string, string>
}

/** Colori di partenza dei tipi: inchiostri diversi, leggibili sulla pagina avorio. */
export const DEFAULT_TYPE_COLORS: Record<string, string> = {
  personaggi: '#9b2335',
  luoghi: '#2e6b45',
  razze: '#8a5a12',
  lingue: '#5b4b9a',
  eventi: '#b04a1c',
  organizzazioni: '#1f5a8c',
  politica: '#6b5d2f',
  religioni: '#7a3b8f',
  magia: '#5d3fb0',
  tecnologie: '#3d6670',
  professioni: '#7a4f3a',
  culture: '#a03c6b',
  miti: '#4a6b1f',
  oggetti: '#8c3d0f',
  valute: '#9a7a10',
  risorse: '#1f7a72',
  abilita: '#2f4fa0',
  condizioni: '#6e7a1f',
  note: '#55504a'
}

export const DEFAULT_EDITOR_PREFS: EditorPrefs = {
  maiuscole: true,
  virgolette: 'caporali',
  apostrofo: true,
  correzioni: true,
  personali: '',
  punteggiatura: true,
  ortografia: true,
  accenti: true,
  frasi: true,
  dubbi: true,
  stile: false,
  stileFrasi: true,
  stileAvverbi: true,
  stileSemplici: true,
  stilePassivo: true,
  battitura: true,
  mondo: true,
  nomiEsatti: true,
  colori: DEFAULT_TYPE_COLORS
}

export function cleanEditorPrefs(raw: unknown): EditorPrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<EditorPrefs>
  const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d)
  return {
    maiuscole: bool(r.maiuscole, true),
    virgolette: r.virgolette === 'alte' || r.virgolette === 'dritte' ? r.virgolette : 'caporali',
    apostrofo: bool(r.apostrofo, true),
    correzioni: bool(r.correzioni, true),
    personali: typeof r.personali === 'string' ? r.personali : '',
    punteggiatura: bool(r.punteggiatura, true),
    ortografia: bool(r.ortografia, true),
    accenti: bool(r.accenti, true),
    frasi: bool(r.frasi, true),
    dubbi: bool(r.dubbi, true),
    stile: bool(r.stile, false),
    stileFrasi: bool(r.stileFrasi, true),
    stileAvverbi: bool(r.stileAvverbi, true),
    stileSemplici: bool(r.stileSemplici, true),
    stilePassivo: bool(r.stilePassivo, true),
    battitura: bool(r.battitura, true),
    mondo: bool(r.mondo, true),
    nomiEsatti: bool(r.nomiEsatti, true),
    colori: { ...DEFAULT_TYPE_COLORS, ...cleanColors(r.colori) }
  }
}

function cleanColors(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (raw && typeof raw === 'object')
    for (const [k, v] of Object.entries(raw)) if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) out[k] = v
  return out
}

// ---------------------------------------------------------------------------
// Maiuscola a inizio frase

/** Abbreviazioni dopo cui il punto non chiude la frase. */
const ABBREVIATIONS = new Set(
  'ecc etc es ess pag pagg p pp sig sigg sigra sig.ra dott dr prof prof.ssa avv ing arch geom on gen col cap ten mons fig figg vol voll cfr ca circa n nn nr tel art artt sez cit op ibid id v vs ss seg segg sec secc a.c d.c ad'.split(
    ' '
  )
)

/** Spazi, virgolette aperte, parentesi e lineette che possono stare tra la fine della frase e la parola nuova. */
const OPENERS = '\\s«“"‘\'(\\[—–-'

/**
 * Il testo del paragrafo prima della lettera appena scritta: la lettera va maiuscola?
 * Sì a inizio paragrafo (anche dopo «, —…) e dopo . ! ? seguiti da uno spazio; no dopo abbreviazioni,
 * iniziali puntate (J. R.), numeri (1.) e puntini di sospensione.
 */
export function shouldCapitalize(before: string): boolean {
  if (new RegExp(`^[${OPENERS}]*$`).test(before)) return true
  const m = new RegExp(`([^\\s]*)([.!?])[»”’")\\]]*\\s+[${OPENERS}]*$`).exec(before)
  if (!m) return false
  const [, word, mark] = m
  if (mark !== '.') return true
  // puntini: «...» o «…» non chiudono la frase
  if (/\.$/.test(word) || /…$/.test(word)) return false
  const w = word.replace(/^[«“"‘'(\[]+/, '').toLowerCase()
  if (!w) return true
  if (/^\d+$/.test(w)) return false
  if (/^\p{L}$/u.test(w)) return false
  return !ABBREVIATIONS.has(w)
}

// ---------------------------------------------------------------------------
// Virgolette e apostrofo

const QUOTES: Record<Exclude<QuoteStyle, 'dritte'>, [string, string]> = { caporali: ['«', '»'], alte: ['“', '”'] }

/** Prima del carattere appena scritto c'è uno spazio, l'inizio del paragrafo o una parentesi aperta: si apre. */
const opens = (prev: string | undefined): boolean => !prev || /[\s([{«“‘—–\-/\uFFFC]/.test(prev)

/** La virgoletta doppia da mettere al posto di ", o null se restano dritte. */
export function doubleQuote(prev: string | undefined, style: QuoteStyle): string | null {
  if (style === 'dritte') return null
  const [o, c] = QUOTES[style]
  return opens(prev) ? o : c
}

/** L'apostrofo tipografico (’), o ‘ se apre una citazione singola. */
export function singleQuote(prev: string | undefined): string {
  return opens(prev) ? '‘' : '’'
}

// ---------------------------------------------------------------------------
// Errori comuni

/** Errori di battitura e di accento frequenti in italiano: sbagliato → giusto (in minuscolo). */
export const COMMON_FIXES: Record<string, string> = {
  perchè: 'perché',
  poichè: 'poiché',
  finchè: 'finché',
  affinchè: 'affinché',
  benchè: 'benché',
  sicchè: 'sicché',
  cosicchè: 'cosicché',
  giacchè: 'giacché',
  purchè: 'purché',
  anzichè: 'anziché',
  nè: 'né',
  sè: 'sé',
  pò: "po'",
  fà: 'fa',
  stà: 'sta',
  và: 'va',
  sò: 'so',
  sù: 'su',
  quì: 'qui',
  quà: 'qua',
  blù: 'blu',
  piu: 'più',
  gia: 'già',
  puo: 'può',
  perche: 'perché',
  poiche: 'poiché',
  cioe: 'cioè',
  dovè: "dov'è",
  cè: "c'è",
  cosè: "cos'è",
  comè: "com'è",
  quandè: "quand'è",
  "qual'è": 'qual è',
  "qual'era": 'qual era',
  'qual’è': 'qual è',
  'qual’era': 'qual era',
  "un'altro": 'un altro',
  'un’altro': 'un altro',
  "un'uomo": 'un uomo',
  'un’uomo': 'un uomo',
  daccordo: "d'accordo",
  propio: 'proprio',
  propia: 'propria',
  propi: 'propri',
  propie: 'proprie',
  aereoporto: 'aeroporto',
  areoporto: 'aeroporto',
  areoplano: 'aeroplano',
  metereologico: 'meteorologico',
  metereologia: 'meteorologia',
  pultroppo: 'purtroppo',
  sopratutto: 'soprattutto',
  avvolte: 'a volte',
  daltronde: "d'altronde",
  efficente: 'efficiente',
  sufficente: 'sufficiente',
  coscenza: 'coscienza',
  scenza: 'scienza',
  conoscienza: 'conoscenza',
  qualcunaltro: 'qualcun altro',
  ventitrè: 'ventitré',
  trentatrè: 'trentatré',
  quarantatrè: 'quarantatré',
  cinquantatrè: 'cinquantatré',
  sessantatrè: 'sessantatré',
  settantatrè: 'settantatré',
  ottantatrè: 'ottantatré',
  novantatrè: 'novantatré'
}

/** «sbagliato → giusto» (o «sbagliato = giusto», «sbagliato -> giusto»), una per riga. */
export function parseUserFixes(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(.+?)\s*(?:→|->|=>|=)\s*(.+?)\s*$/.exec(line)
    if (m && !/\s/.test(m[1])) out[m[1].toLowerCase()] = m[2]
  }
  return out
}

/** Riporta la forma maiuscola della parola scritta sulla correzione: Perchè → Perché, PERCHÈ → PERCHÉ. */
function matchCase(typed: string, fix: string): string {
  if (typed.length > 1 && typed === typed.toUpperCase() && typed !== typed.toLowerCase()) return fix.toUpperCase()
  if (typed[0] !== typed[0].toLowerCase()) return fix[0].toUpperCase() + fix.slice(1)
  return fix
}

/**
 * La correzione di una parola appena finita, o null se va bene così.
 * Corregge anche DUe maiuscole iniziali (DOmani → Domani).
 */
export function fixWord(word: string, fixes: Record<string, string>): string | null {
  const fix = fixes[word.toLowerCase()]
  if (fix && fix !== word) {
    const out = matchCase(word, fix)
    return out === word ? null : out
  }
  if (/^\p{Lu}{2}\p{Ll}{2,}$/u.test(word)) return word[0] + word.slice(1).toLowerCase()
  return null
}
