// Il viaggio di una parola: da dove parte e come diventa quella finale, a tappe.
// Due viaggi: la NASCITA (parole vere → pezzi → unione → parola del dizionario) e la TRADUZIONE
// (parola italiana → voce del dizionario → desinenze e parole speciali attaccate → testo tradotto).
// Sono dati: li disegnano Come funziona, Traduci e il Dizionario.
import type { PassoFatto } from './trascrivi'
import { ritoccaParolaSpiegata, type RegolaFatta, type Ritocco } from './ritocchi'
import type { Motore, SceltaVoce } from './fusione'
import type { Voce } from './lingua'

/** Una parola vera da cui parte la nascita. */
export interface Partenza {
  codice: string
  /** Il nome corto della lingua (ebr., ingl…). */
  lingua: string
  parola: string
  glossa?: string
  /** Cosa dà alla parola nuova: l'inizio, il mezzo, la fine, tutta (madre di una lingua figlia, o lingua sola). */
  ruolo: 'inizio' | 'mezzo' | 'fine' | 'tutta'
}

export type Ruolo = Partenza['ruolo']

export type Tappa =
  /** Le parole vere di partenza. */
  | { tipo: 'partenza'; lingue: Partenza[] }
  /** Come la parola vera si riscrive nell'alfabeto della lingua (o con i cambi di suono della madre). */
  | { tipo: 'riscrittura'; codice: string; lingua: string; da: string; a: string; passi: PassoFatto[]; cambiDiSuono?: boolean }
  /** Il pezzo preso da una parola riscritta: lettere dalla posizione `da` alla `a` (contando da 1, i suoni di più lettere contano uno). */
  | { tipo: 'pezzo'; codice: string; lingua: string; ruolo: Ruolo; parola: string; pezzo: string; da: number; a: number; come: string }
  /** Le lettere dei pezzi «mischiati» si rimescolano. */
  | { tipo: 'mischia'; prima: string[]; dopo: string[] }
  /** I pezzi si uniscono; `cambi` dice cosa è successo nei punti di unione. */
  | { tipo: 'unione'; pezzi: string[]; parola: string; cambi: string[] }
  /** Troppo lunga: tagliata al centro o in fondo; o lettere tolte a mano. */
  | { tipo: 'taglio'; prima: string; dopo: string; come: 'centro' | 'fine' | 'mano' }
  /** Tutte le fusioni erano già prese: si allunga con un suffisso. */
  | { tipo: 'allungata'; prima: string; dopo: string; suffisso: string }
  /** Le regole sulla parola finale (indice = posizione nell'elenco delle regole). */
  | { tipo: 'parolaFinale'; prima: string; dopo: string; regole: RegolaFatta[] }
  /** Nascita che non si può ricostruire (scritta a mano, o le impostazioni sono cambiate): resta l'origine scritta. */
  | { tipo: 'origine'; testo: string; perche: 'aMano' | 'cambiata' }
  /** La parola com'è nel dizionario. */
  | { tipo: 'dizionario'; parola: string }
  // ---------- traduzione ----------
  /**
   * La parola (o locuzione) italiana e come è stata riconosciuta:
   * parola, locuzione, forma (coniugata, plurale…), dedotta (da una radice simile: da controllare), numero (composto),
   * speciale (una parola speciale rimasta da sola), nome (proprio), mancante.
   */
  | {
      tipo: 'italiano'
      testo: string
      forma: 'parola' | 'locuzione' | 'forma' | 'dedotta' | 'numero' | 'speciale' | 'nome' | 'mancante'
      spiega?: string
    }
  /** La voce del dizionario usata (si parte dalla parola di prima delle regole: le regole tornano alla fine). */
  | { tipo: 'voce'; voce?: number; it: string; parola: string; grezza?: string }
  /** Le desinenze del verbo per il tempo e la persona. */
  | { tipo: 'coniugazione'; tempo: string; persona?: string; inizio: string; fine: string; prima: string; dopo: string }
  /** Un articolo della lingua cambia le lettere della parola (o le si attacca dietro). */
  | { tipo: 'articolo'; italiano: string; prima: string; dopo: string }
  /**
   * Una parola speciale si attacca: prefisso, suffisso, legame (con la parola `altra` unita, e il suo viaggio).
   * `elisione`: il prefisso si è accorciato davanti a vocale.
   */
  | {
      tipo: 'attacco'
      speciale: 'prefisso' | 'suffisso' | 'legame' | 'articolo'
      italiano: string
      pezzo: string
      prima: string
      dopo: string
      elisione?: boolean
      altra?: Tappa[]
    }

/** Il nome di ogni tipo di tappa, per i titoli. */
export const NOMI_TAPPE: Record<Tappa['tipo'], string> = {
  partenza: 'Parole di partenza',
  riscrittura: 'Riscrittura',
  pezzo: 'Pezzo preso',
  mischia: 'Lettere mischiate',
  unione: 'Unione',
  taglio: 'Taglio',
  allungata: 'Allungata',
  parolaFinale: 'Parola finale',
  origine: 'Origine',
  dizionario: 'Nel dizionario',
  italiano: 'Italiano',
  voce: 'Dal dizionario',
  coniugazione: 'Coniugazione',
  articolo: 'Articolo',
  attacco: 'Parola speciale'
}

/** La parola dopo la tappa (per seguire il filo), se la tappa ne ha una. */
export function parolaDopo(t: Tappa): string | null {
  switch (t.tipo) {
    case 'riscrittura':
      return t.a
    case 'pezzo':
      return t.pezzo
    case 'unione':
      return t.parola
    case 'taglio':
    case 'allungata':
    case 'parolaFinale':
    case 'coniugazione':
    case 'articolo':
    case 'attacco':
      return t.dopo
    case 'dizionario':
      return t.parola
    case 'voce':
      return t.grezza ?? t.parola
    default:
      return null
  }
}

/**
 * Il viaggio di una voce del dizionario: come è nata (ricostruita dalle sue parole di partenza con le impostazioni
 * di ora; se non si può, resta l'origine scritta), le regole sulla parola finale, la parola nel dizionario.
 */
export function viaggioVoce(v: Voce, motore: Motore | null, ritocchi: Ritocco[] | undefined): Tappa[] {
  const base = v.grezza ?? v.parola
  const haFonti = !!v.fonti && Object.keys(v.fonti).length > 0
  const corto = v.lex === 'grammatica' || v.lex === 'noun.quantity'
  const fatta = motore && haFonti && v.scelta ? motore.componi(v.fonti!, v.scelta) : null
  const nascita = fatta
    ? fatta.parola === base
      ? fatta.tappe
      : null
    : motore && haFonti
      ? motore.viaggio(v.fonti!, v.lex ?? '', base, corto)
      : null
  const T: Tappa[] = nascita ?? [{ tipo: 'origine', testo: v.origine ?? '', perche: motore && haFonti ? 'cambiata' : 'aMano' }]
  const r = ritoccaParolaSpiegata(base, ritocchi ?? [])
  if (r.fatte.length) T.push({ tipo: 'parolaFinale', prima: base, dopo: r.parola, regole: r.fatte })
  T.push({ tipo: 'dizionario', parola: v.parola })
  return T
}

/**
 * Il pezzo dentro la sua parola: le lettere prima, quelle prese, quelle dopo (per disegnare le prese e le scartate).
 * Per la fine si cerca dal fondo; se il pezzo non c'è (non dovrebbe), tutta la parola è «presa».
 */
export function spezzaPezzo(parola: string, pezzo: string, ruolo: Ruolo): { avanti: string; preso: string; dietro: string } {
  const k = ruolo === 'fine' ? parola.lastIndexOf(pezzo) : parola.indexOf(pezzo)
  if (!pezzo || k < 0) return { avanti: '', preso: parola, dietro: '' }
  return { avanti: parola.slice(0, k), preso: pezzo, dietro: parola.slice(k + pezzo.length) }
}

/** Cosa cambia tra due forme: la parte uguale all'inizio e alla fine, e in mezzo le lettere tolte e quelle nuove. */
export function differenza(prima: string, dopo: string): { inizio: string; via: string; nuovo: string; fine: string } {
  let i = 0
  while (i < prima.length && i < dopo.length && prima[i] === dopo[i]) i++
  let j = 0
  while (j < prima.length - i && j < dopo.length - i && prima[prima.length - 1 - j] === dopo[dopo.length - 1 - j]) j++
  return { inizio: prima.slice(0, i), via: prima.slice(i, prima.length - j), nuovo: dopo.slice(i, dopo.length - j), fine: prima.slice(prima.length - j) }
}

/** Le tappe divise: i rami (una lingua di partenza ciascuno: parola, riscrittura, pezzo) e il tronco (tutto il resto, in ordine). */
export function dividiViaggio(tappe: Tappa[]): {
  rami: { partenza: Partenza; riscrittura?: Extract<Tappa, { tipo: 'riscrittura' }>; pezzo?: Extract<Tappa, { tipo: 'pezzo' }> }[]
  tronco: Tappa[]
} {
  const p = tappe.find((t): t is Extract<Tappa, { tipo: 'partenza' }> => t.tipo === 'partenza')
  const rami = (p?.lingue ?? []).map((partenza) => ({
    partenza,
    riscrittura: tappe.find((t): t is Extract<Tappa, { tipo: 'riscrittura' }> => t.tipo === 'riscrittura' && t.codice === partenza.codice),
    pezzo: tappe.find((t): t is Extract<Tappa, { tipo: 'pezzo' }> => t.tipo === 'pezzo' && t.codice === partenza.codice)
  }))
  const tronco = tappe.filter((t) => t.tipo !== 'partenza' && !((t.tipo === 'riscrittura' || t.tipo === 'pezzo') && rami.some((r) => r.partenza.codice === t.codice)))
  return { rami, tronco }
}

/**
 * Le scelte a mano che rifanno la parola di questo viaggio: le lingue con le lettere prese, e le lettere tagliate.
 * `lettere`: come il motore divide una parola (i suoni di più lettere contano uno). null se il viaggio non ha lingue.
 */
export function sceltaDaViaggio(tappe: Tappa[], lettere: (w: string) => string[]): SceltaVoce | null {
  const { rami } = dividiViaggio(tappe)
  if (!rami.length) return null
  const pezzi = rami.map((r) => {
    if (r.pezzo && r.pezzo.da > 0) return { codice: r.partenza.codice, da: r.pezzo.da, a: r.pezzo.a }
    const scritta = r.riscrittura?.a ?? r.partenza.parola
    return { codice: r.partenza.codice, da: 1, a: Math.max(1, lettere(scritta).length) }
  })
  const s: SceltaVoce = { pezzi }
  const t = tappe.find((x): x is Extract<Tappa, { tipo: 'taglio' }> => x.tipo === 'taglio')
  if (t) {
    const P = lettere(t.prima)
    const D = lettere(t.dopo)
    let i = 0
    while (i < D.length && P[i] === D[i]) i++
    let j = 0
    while (j < D.length - i && P[P.length - 1 - j] === D[D.length - 1 - j]) j++
    if (P.length > D.length) s.taglio = { da: i + 1, a: P.length - j }
  }
  return s
}
