// Sistema automatico: ogni parola nuova fonde due parole vere con lo stesso significato.
// Dalla «radice» si prende l'inizio, dalla «mescola» la fine; le lingue da usare dipendono dal gruppo di significato.
import { trascrivi, trascriviSpiegato } from './trascrivi'
import type { Sorgente } from './sorgenti'
import type { Ruolo as RuoloViaggio, Tappa } from './viaggio'

/** Un gruppo di significati (es. «persone, emozioni») e le lingue da usare, in ordine di preferenza. */
export interface GruppoCampi {
  nome: string
  /** Campi WordNet che finiscono in questo gruppo (noun.person, verb.motion…; «grammatica» per le parole grammaticali). */
  campi: string[]
  radice: string[]
  mescola: string[]
  /** Lingue di mezzo (facoltative): da loro una sillaba centrale, messa tra l'inizio e la fine. */
  mezzo?: string[]
  /**
   * Quanto spesso esce ogni lingua, per ruolo (codice → peso, di solito in %). Senza pesi vale l'ordine dell'elenco.
   * La scelta è a caso ma sempre uguale per la stessa parola (rifacendola esce la stessa lingua).
   */
  pesi?: Partial<Record<Ruolo, Record<string, number>>>
}

export type Ruolo = 'radice' | 'mezzo' | 'mescola'

/** Numero fisso da un testo (FNV-1a): la stessa parola dà sempre lo stesso seme. */
function seme(t: string): number {
  let h = 2166136261
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Numeri a caso ripetibili (mulberry32). */
function casuale(s: number): () => number {
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Le lingue di un ruolo nell'ordine in cui provarle. Con i pesi: fra quelle che hanno la parola si estrae (pesato)
 * la prima, poi la seconda…; le lingue a peso zero o senza la parola vengono dopo, come riserva.
 */
export function ordinePesato(
  lista: string[],
  pesi: Record<string, number> | undefined,
  ha: (c: string) => boolean,
  chiave: string
): string[] {
  if (!pesi || !lista.some((c) => (pesi[c] ?? 0) > 0)) return lista
  const rnd = casuale(seme(chiave))
  let pool = lista.filter((c) => ha(c) && (pesi[c] ?? 0) > 0)
  const out: string[] = []
  while (pool.length) {
    const tot = pool.reduce((t, c) => t + pesi[c], 0)
    let r = rnd() * tot
    const scelta = pool.find((c) => (r -= pesi[c]) < 0) ?? pool[pool.length - 1]
    out.push(scelta)
    pool = pool.filter((c) => c !== scelta)
  }
  return [...out, ...lista.filter((c) => !out.includes(c))]
}

/** Come si spezzano e si uniscono le parole vere. Assente = come prima: pezzi scelti da soli, nessuna inversione. */
export interface Nascita {
  /** Sillabe prese dall'inizio della radice (0 = scelte da sole). */
  sillabeRadice: number
  /** Sillabe prese dal centro della parola di mezzo. */
  sillabeMezzo: number
  /** Sillabe prese dalla fine della mescola (0 = scelte da sole). */
  sillabeMescola: number
  /**
   * Inversione: l'inizio dalla mescola e la fine dalla radice.
   * mai · seSimile (solo se la parola viene troppo simile a una di partenza) · anche (come alternativa) · sempre
   */
  inversione: 'mai' | 'seSimile' | 'anche' | 'sempre'
  /** Oltre questa somiglianza (in %) a una parola di partenza, la parola è «troppo simile». */
  somiglianza: number
  /** Quante lettere può avere il pezzo preso da ogni parola (0 = nessun limite). Un suono scritto con più lettere (sh) conta uno. */
  lettereRadice?: Lettere
  lettereMezzo?: Lettere
  lettereMescola?: Lettere
}

/** Un intervallo di lettere: almeno min, al massimo max (0 = nessun limite). */
export interface Lettere {
  min: number
  max: number
}

export const NASCITA_BASE: Nascita = { sillabeRadice: 0, sillabeMezzo: 1, sillabeMescola: 0, inversione: 'mai', somiglianza: 75 }

/** Quanto si somigliano due parole, da 0 a 1 (1 = uguali), con la distanza di Levenshtein. */
export function somiglianza(a: string, b: string): number {
  if (a === b) return 1
  if (!a || !b) return 0
  let prima = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const riga = [i]
    for (let j = 1; j <= b.length; j++) riga[j] = Math.min(prima[j] + 1, riga[j - 1] + 1, prima[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prima = riga
  }
  return 1 - prima[b.length] / Math.max(a.length, b.length)
}

export interface Fusione {
  /** Vocali della lingua inventata. */
  vocali: string
  /** Lettere scritte con più segni, da non spezzare (kh, sh, ou…). */
  gruppi: string[]
  /** Segno che separa due vocali diverse quando si incontrano (colpo di glottide); vuoto = nessuno. */
  separatore: string
  /** Vocale messa tra troppe consonanti. */
  appoggio: string
  /** Finale morbido alla francese: -tr → -tre, -bl → -ble. */
  finaleMorbido: boolean
  lunghezza: { ideale: number; max: number }
  /** Parole corte: grammaticali e numeri. */
  corta: { ideale: number; max: number }
  vietate: string[]
  /** Aggiunte in fondo quando tutte le fusioni sono già prese. */
  suffissi: string[]
  gruppiCampi: GruppoCampi[]
  /** Gruppo per i campi che non stanno in nessun gruppo. */
  gruppoPredefinito: string
  /** Sillabe, lingua di mezzo, inversione (vedi Nascita). */
  nascita?: Nascita
  /**
   * La parola finita più lunga della massima: si taglia al centro (restano inizio e fine), si taglia in fondo,
   * oppure si scarta (com'era prima). Di base si taglia al centro.
   */
  taglio?: 'centro' | 'fine' | 'scarta'
  /**
   * Solo le lingue nei loro ruoli, come il metowir originale: se nessuna coppia inizio+fine funziona si prende
   * la parola di una lingua sola (senza questa opzione si mescolano prima due lingue qualsiasi del gruppo).
   */
  ruoliRigidi?: boolean
  /**
   * Quali lettere prendere dalla parola di ogni lingua (per codice): dalla posizione `da` alla `a` (contando da 1,
   * i suoni di più lettere contano uno). Con `mischia` le lettere prese si rimescolano (consonante-vocale);
   * se più lingue della stessa parola le hanno mischiate, si mescolano anche fra loro.
   */
  pezzi?: Record<string, Pezzo>
  /** Come prendere il pezzo da ogni lingua (per codice) in ogni ruolo: vince su `pezzi` e sulle sillabe di `nascita`. */
  prese?: Record<string, PreseLingua>
  /** Lingua figlia: le parole vengono dalla lingua madre (una lingua di partenza collegata) e da come la si usa. */
  derivata?: Derivata
}

/**
 * Come una lingua figlia usa la madre (`codice`: la sua lingua di partenza).
 * - suono: la parola della madre, cambiata dalle regole di trascrizione della madre (i cambi di suono)
 * - fusa: inizio dalla madre, fine da un'altra lingua (le fusioni di sempre, con la madre fra le lingue dell'inizio)
 * - misto: di solito come «suono», una parola su `fuse` (di base 3) fusa
 */
export interface Derivata {
  codice: string
  modo: 'suono' | 'fusa' | 'misto'
}

export const MODI_DERIVATA: { id: Derivata['modo']; nome: string; spiega: string }[] = [
  { id: 'suono', nome: 'Madre + cambi di suono', spiega: 'la parola della madre, cambiata da regole fisse: sembra un dialetto' },
  { id: 'fusa', nome: 'Madre fusa con un’altra', spiega: "l'inizio dalla parola della madre, la fine da un'altra lingua" },
  { id: 'misto', nome: 'Tutte e due', spiega: "di solito la madre con i cambi di suono, circa una parola su tre fusa con un'altra lingua" }
]

/**
 * Come si prende il pezzo dalla parola di una lingua, in un ruolo: dall'inizio, dal centro o dalla fine, quante lettere
 * o sillabe e da quale partire (contando dal lato scelto: 1 = la prima, o l'ultima; il centro non ha partenza).
 * Sillabe con `quante` 0: scelte da sole (solo dall'inizio per l'inizio, dalla fine per la fine).
 */
export interface Presa {
  da: 'inizio' | 'centro' | 'fine'
  unita: 'lettere' | 'sillabe'
  quante: number
  parti?: number
}

/** Le prese di una lingua per ogni suo ruolo, e se le lettere prese si mischiano. */
export interface PreseLingua {
  inizio?: Presa
  mezzo?: Presa
  fine?: Presa
  mischia?: boolean
}

/** La presa che vale quando una lingua non ne ha una sua (come faceva il motore da solo). */
export const presaDiBase = (ruolo: 'inizio' | 'mezzo' | 'fine', n?: Nascita): Presa =>
  ruolo === 'inizio'
    ? { da: 'inizio', unita: 'sillabe', quante: n?.sillabeRadice ?? 0 }
    : ruolo === 'fine'
      ? { da: 'fine', unita: 'sillabe', quante: n?.sillabeMescola ?? 0 }
      : { da: 'centro', unita: 'sillabe', quante: Math.max(1, n?.sillabeMezzo ?? 1) }

/** Dove sta il pezzo di una presa in una parola di `lunga` lettere (o sillabe): [da, a) contando da 0. */
export function indiciPresa(lunga: number, p: Presa): [number, number] {
  const n = Math.min(lunga, Math.max(1, p.quante))
  const salta = Math.max(0, (p.parti ?? 1) - 1)
  const i = p.da === 'centro' ? Math.floor((lunga - n) / 2) : p.da === 'inizio' ? Math.max(0, Math.min(salta, lunga - n)) : Math.max(0, lunga - salta - n)
  return [i, i + n]
}

/** Una presa a parole: «le ultime 3 lettere», «2 sillabe dal centro», «3 lettere dall'inizio, partendo dalla 2ª». */
export function descriviPresa(p: Presa): string {
  const u = p.unita === 'sillabe' ? (p.quante === 1 ? 'sillaba' : 'sillabe') : p.quante === 1 ? 'lettera' : 'lettere'
  if (p.unita === 'sillabe' && p.quante === 0) return p.da === 'inizio' ? "l'inizio, scelto da solo" : p.da === 'fine' ? 'la fine, scelta da sola' : '1 sillaba dal centro'
  if (p.da === 'centro') return `${p.quante} ${u} dal centro`
  const k = p.parti ?? 1
  if (k > 1) return p.da === 'inizio' ? `${p.quante} ${u} dalla ${k}ª` : `${p.quante} ${u} che finiscono alla ${k}ª dalla fine`
  return p.da === 'inizio' ? `le prime ${p.quante} ${u}` : `le ultime ${p.quante} ${u}`
}

/** Le lettere da prendere dalla parola di una lingua (il vecchio modo: dalla posizione `da` alla `a`). */
export interface Pezzo {
  da: number
  a: number
  mischia?: boolean
}

/**
 * Una parola fatta a mano dal suo viaggio: le lingue in ordine (inizio, [mezzo], fine; o una sola) con le lettere
 * prese da ognuna (dalla `da` alla `a`, contando da 1: i suoni di più lettere contano uno), come si uniscono,
 * le lettere tolte dalla parola unita. Vale solo per quella parola.
 */
export interface SceltaVoce {
  pezzi: { codice: string; da: number; a: number }[]
  /** 'semplice': i pezzi si attaccano così come sono (niente vocale d'appoggio, separatore, lettere doppie tolte). */
  unione?: 'semplice'
  taglio?: { da: number; a: number }
}

/** Parola di partenza: solo la parola, o con la glossa (il significato preciso). */
export type Fonte = string | { parola: string; glossa?: string }
export type Fonti = Record<string, Fonte | null | undefined>

export interface Candidato {
  w: string
  /** La lingua (e la parola) che dà l'inizio. */
  r: string
  /** La lingua (e la parola) che dà la fine. */
  m: string | null
  pr: string
  pm: string | null
  /** La lingua di mezzo, se c'è. */
  z?: string | null
  pz?: string | null
  /** Inizio e fine scambiati rispetto al gruppo (l'inizio viene da una lingua della mescola). */
  inv?: boolean
  /** Era più lunga della massima ed è stata tagliata. */
  tagliata?: boolean
  /** Parola della lingua madre con i cambi di suono. */
  der?: boolean
  /** Per il viaggio: i pezzi presi (inizio, mezzo o '', fine), gli stessi dopo il mischiare, la parola prima del taglio. */
  pezzi?: [string, string, string]
  mischiati?: [string, string, string]
  piena?: string
}

export interface Generata {
  parola: string
  origine: string
  alt: { parola: string; origine: string }[]
  radice: string
  mescola: string | null
  mezzo?: string | null
}

const escRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const parolaDi = (f: Fonte | null | undefined): string => (!f ? '' : typeof f === 'string' ? f : f.parola)
const glossaDi = (f: Fonte | null | undefined): string => (f && typeof f !== 'string' ? f.glossa || '' : '')

/** Il motore per una lingua: tutte le funzioni dipendono dalle sue impostazioni. */
export function creaMotore(fusione: Fusione, sorgenti: Sorgente[]) {
  const V = new Set([...fusione.vocali])
  const isV = (c: string): boolean => V.has(c[0])
  const sep = fusione.separatore
  const vocale = (l: string): boolean => isV(l) && l !== sep
  const gruppi = [...fusione.gruppi].sort((a, b) => b.length - a.length)
  const vc = `[${escRe(fusione.vocali)}]`
  const nonV = `[^${escRe(fusione.vocali)}${escRe(sep)}]`

  function lettere(w: string): string[] {
    const out: string[] = []
    for (let i = 0; i < w.length;) {
      const g = gruppi.find((x) => x && w.startsWith(x, i)) ?? w[i]
      out.push(g)
      i += g.length
    }
    return out
  }

  const perCodice = new Map(sorgenti.map((x) => [x.codice, x]))
  /** La parola di una lingua aggiunta a mano (es. latino), cercata nel suo elenco col significato italiano. */
  function parolaPropria(codice: string, italiano: string): string {
    const el = perCodice.get(codice)?.parole
    if (!el || !italiano) return ''
    for (const f of italiano.toLowerCase().split('|')) if (el[f.trim()]) return el[f.trim()]
    return ''
  }
  const fonteDi = (fonti: Fonti, c: string): string => parolaDi(fonti[c]) || parolaPropria(c, parolaDi(fonti.it))
  const trascriviIn = (codice: string, parola: string): string => {
    const so = perCodice.get(codice)
    return so ? trascrivi(parola, so.passi) : parola
  }

  /** Inizio della radice: consonanti iniziali + prima vocale + una o due consonanti. */
  function inizio(w: string, extra = 0): string {
    const L = lettere(w)
    if (L.length <= 3) return w
    let i = 0
    while (i < L.length && !vocale(L[i])) i++
    while (i < L.length && vocale(L[i])) i++
    let c = 0
    while (i < L.length && !vocale(L[i]) && c < 2) {
      i++
      c++
    }
    if (c === 2 && i < L.length && vocale(L[i])) i-- // la seconda consonante apre la sillaba dopo
    if (c === 0 && i < L.length) i++
    i = Math.min(L.length, i + extra)
    return L.slice(0, i).join('')
  }

  /** Fine della mescola: ultima sillaba con la sua consonante d'attacco. */
  function fine(w: string, extra = 0): string {
    const L = lettere(w)
    if (L.length <= 2) return w
    let i = L.length - 1
    while (i > 0 && !vocale(L[i])) i--
    while (i > 0 && vocale(L[i - 1])) i--
    if (i > 0) i--
    i = Math.max(0, i - extra)
    return L.slice(i).join('')
  }

  /** Forma corta (parole grammaticali e numeri): una sillaba sola. */
  function inizioCorto(w: string): string {
    const L = lettere(w)
    let i = 0
    while (i < L.length && !vocale(L[i])) i++
    while (i < L.length && vocale(L[i])) i++
    if (i < L.length && !vocale(L[i])) i++
    return L.slice(0, Math.max(i, 2)).join('')
  }

  function fineCorta(w: string): string {
    const L = lettere(w)
    let i = L.length - 1
    while (i > 0 && !vocale(L[i])) i--
    while (i > 0 && vocale(L[i - 1])) i--
    return L.slice(i).join('')
  }

  /** Le prime n sillabe (con la consonante che chiude la sillaba se dopo ce ne sono due). */
  function sillabeInizio(w: string, n: number): string {
    const L = lettere(w)
    let i = 0
    for (let k = 0; k < n; k++) {
      while (i < L.length && !vocale(L[i])) i++
      while (i < L.length && vocale(L[i])) i++
    }
    let j = i
    while (j < L.length && !vocale(L[j])) j++
    if (j === L.length) i = L.length
    else if (j - i >= 2) i++
    return L.slice(0, i).join('')
  }

  /** Le ultime n sillabe (ognuna con una consonante d'attacco). */
  function sillabeFine(w: string, n: number): string {
    const L = lettere(w)
    let i = L.length
    for (let k = 0; k < n; k++) {
      while (i > 0 && !vocale(L[i - 1])) i--
      while (i > 0 && vocale(L[i - 1])) i--
      if (i > 0 && !vocale(L[i - 1])) i--
    }
    return L.slice(i).join('')
  }

  /** Le sillabe di una parola: tra due vocali una consonante va con la sillaba dopo; di più, l'ultima va dopo. */
  function sillabe(w: string): string[] {
    const L = lettere(w)
    const nuclei: [number, number][] = []
    for (let i = 0; i < L.length;) {
      if (!vocale(L[i])) {
        i++
        continue
      }
      const a = i
      while (i < L.length && vocale(L[i])) i++
      nuclei.push([a, i])
    }
    if (nuclei.length <= 1) return [L.join('')]
    const tagli: number[] = []
    for (let k = 0; k < nuclei.length - 1; k++) {
      const fineN = nuclei[k][1]
      const inizioN = nuclei[k + 1][0]
      tagli.push(inizioN - fineN === 0 ? fineN : inizioN - 1)
    }
    const out: string[] = []
    let da = 0
    for (const t of tagli) {
      out.push(L.slice(da, t).join(''))
      da = t
    }
    out.push(L.slice(da).join(''))
    return out
  }

  /** n sillabe dal centro della parola. */
  function centro(w: string, n: number): string {
    const sl = sillabe(w)
    if (sl.length <= n) return sl.join('')
    const da = Math.floor((sl.length - n) / 2)
    return sl.slice(da, da + n).join('')
  }

  /**
   * Il pezzo dentro l'intervallo di lettere: troppo lungo si accorcia, troppo corto si allunga prendendo altre lettere
   * dalla stessa parola. dove: inizio (si tiene il principio), fine (si tiene la coda), centro (attorno al pezzo).
   */
  function limita(pezzo: string, parola: string, dove: 'inizio' | 'fine' | 'centro', lim?: Lettere): string {
    if (!lim || (!lim.min && !lim.max)) return pezzo
    const P = lettere(pezzo)
    const W = lettere(parola)
    // dove sta il pezzo nella parola (in lettere)
    const trova = (): number => {
      for (let k = 0; k + P.length <= W.length; k++) if (W.slice(k, k + P.length).join('') === pezzo) return k
      return 0
    }
    let da = dove === 'inizio' ? 0 : dove === 'fine' ? Math.max(0, W.length - P.length) : trova()
    let a = da + P.length
    const min = Math.min(lim.min || 0, W.length)
    // troppo corto: l'inizio cresce verso destra, la fine verso sinistra, il centro da tutte e due le parti
    while (a - da < min) {
      const destra = dove === 'inizio' || (dove === 'centro' && (a - da) % 2 === 0)
      if (destra && a < W.length) a++
      else if (da > 0) da--
      else if (a < W.length) a++
      else break
    }
    if (lim.max && a - da > lim.max) {
      if (dove === 'inizio') a = da + lim.max
      else if (dove === 'fine') da = a - lim.max
      else {
        const via = a - da - lim.max
        da += Math.floor(via / 2)
        a = da + lim.max
      }
    }
    return W.slice(da, a).join('')
  }

  const reSep = sep ? new RegExp(`${escRe(sep)}+`, 'g') : null
  const reSepInizio = sep ? new RegExp(`^${escRe(sep)}`) : null
  const reSepFine = sep ? new RegExp(`${escRe(sep)}$`) : null
  const reTreVocali = new RegExp(`(${vc})\\1\\1+`, 'g')
  const reTreConsonanti = new RegExp(`(${nonV})\\1\\1+`, 'g')
  const reMorbido = new RegExp(`(${nonV})([rl])$`)

  /** Unisce due pezzi evitando gruppi impronunciabili. In `cambi` (se c'è) scrive cosa è successo nel punto di unione. */
  function fondi(a: string, b: string, cambi?: string[]): string {
    const x = lettere(a)
    const y = lettere(b)
    if (!x.length) return b
    if (!y.length) return a
    const ultima = x[x.length - 1]
    const prima = y[0]
    if (ultima === prima) {
      y.shift()
      cambi?.push(`«${ultima}» alla fine di un pezzo e all'inizio dell'altro: ne resta una`)
    } else if (!vocale(ultima) && !vocale(prima)) {
      let fineCons = 0
      for (let i = x.length - 1; i >= 0 && !vocale(x[i]); i--) fineCons++
      let inizioCons = 0
      for (let i = 0; i < y.length && !vocale(y[i]); i++) inizioCons++
      if (fineCons + inizioCons > 2) {
        x.push(fusione.appoggio)
        cambi?.push(`troppe consonanti di fila: in mezzo la vocale d'appoggio «${fusione.appoggio}»`)
      }
    } else if (vocale(ultima) && vocale(prima)) {
      if (ultima.slice(-1) === prima[0]) {
        y[0] = y[0].slice(1) || ''
        cambi?.push(`due «${prima[0]}» vicine: ne resta una`)
      } else if (sep) {
        x.push(sep)
        cambi?.push(`due vocali diverse vicine: in mezzo il separatore «${sep}»`)
      }
    }
    return rifinisci(x.join('') + y.join(''), Infinity, cambi)
  }

  /** Le proprietà della lingua sulla parola unita: segni doppi o ai bordi, tre lettere uguali di fila, finale morbido. */
  function rifinisci(w: string, max = Infinity, cambi?: string[]): string {
    const nota = (nuova: string, testo: string): string => {
      if (nuova !== w) cambi?.push(testo)
      return nuova
    }
    if (reSep && reSepInizio && reSepFine)
      w = nota(w.replace(reSep, sep).replace(reSepInizio, '').replace(reSepFine, ''), `separatore «${sep}» doppio o ai bordi: tolto`)
    w = nota(w.replace(reTreVocali, '$1$1').replace(reTreConsonanti, '$1$1'), 'tre lettere uguali di fila: ne restano due')
    if (fusione.finaleMorbido) {
      const m = w.replace(reMorbido, `$1$2${fusione.appoggio}`)
      if (m.length <= max) w = nota(m, `finale morbido: «${fusione.appoggio}» in fondo`)
    }
    return w
  }

  /**
   * La parola finita più lunga di `max` si taglia (senza spezzare i suoni di più lettere):
   * al centro (si tolgono le lettere di mezzo, restano l'inizio e la fine) o in fondo. Poi si rifinisce.
   */
  function taglia(w: string, max: number): string {
    if (w.length <= max) return w
    const L = lettere(w)
    if (fusione.taglio === 'fine') while (L.join('').length > max && L.length > 1) L.pop()
    else while (L.join('').length > max && L.length > 2) L.splice(Math.floor((L.length - 1) / 2), 1)
    let out = rifinisci(L.join(''), max)
    while (out.length > max && out.length > 1) out = out.slice(0, -1)
    return out
  }

  /** Il pezzo di una parola secondo una presa (lettere o sillabe, dall'inizio, dal centro o dalla fine). */
  function prendi(t: string, p: Presa): string {
    const U = p.unita === 'sillabe' ? sillabe(t) : lettere(t)
    const [i, j] = indiciPresa(U.length, p)
    return U.slice(i, j).join('')
  }

  /** La presa scelta per una lingua in un ruolo; null se non ce n'è o se lascia scegliere al motore. */
  function presaFissa(codice: string | undefined, ruolo: 'inizio' | 'mezzo' | 'fine'): Presa | null {
    const p = codice ? fusione.prese?.[codice]?.[ruolo] : undefined
    if (!p) return null
    const libera = p.unita === 'sillabe' && p.quante === 0 && ruolo !== 'mezzo' && p.da === ruolo
    return libera ? null : p
  }
  /** La lingua ha una presa «sillabe scelte da sole» per questo ruolo (allora non valgono le sillabe generali). */
  const libera = (codice: string, ruolo: 'inizio' | 'fine'): boolean => {
    const p = fusione.prese?.[codice]?.[ruolo]
    return !!p && p.unita === 'sillabe' && p.quante === 0 && p.da === ruolo
  }

  /** Le lettere dalla posizione da alla a (se la parola è più corta, le ultime che ci stanno). */
  function pezzoDa(t: string, p: Pezzo): string {
    const L = lettere(t)
    const n = Math.max(1, p.a - p.da + 1)
    let i = Math.max(0, p.da - 1)
    if (i + n > L.length) i = Math.max(0, L.length - n)
    return L.slice(i, i + n).join('')
  }

  /**
   * Le lettere dei pezzi da mischiare si rimescolano insieme, alternando consonanti e vocali, e tornano
   * nei loro posti (ogni pezzo con lo stesso numero di lettere). Sempre uguale per la stessa parola.
   */
  function mischiaPezzi(pezzi: string[], quali: boolean[], chiave: string): string[] {
    if (!quali.some(Boolean)) return pezzi
    const rnd = casuale(seme(chiave + '|mischia'))
    const mescola = (a: string[]): string[] => {
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1))
        ;[a[i], a[j]] = [a[j], a[i]]
      }
      return a
    }
    const parti = pezzi.map((p, i) => (quali[i] ? lettere(p) : []))
    const tutte = parti.flat()
    const cons = mescola(tutte.filter((l) => !vocale(l)))
    const voc = mescola(tutte.filter((l) => vocale(l)))
    const seq: string[] = []
    let vTurno = voc.length > cons.length
    while (cons.length || voc.length) {
      const da = (vTurno && voc.length) || !cons.length ? voc : cons
      seq.push(da.shift()!)
      vTurno = da === cons
    }
    let k = 0
    return pezzi.map((p, i) => (quali[i] ? seq.slice(k, (k += parti[i].length)).join('') : p))
  }

  function gruppoDi(campo: string): GruppoCampi | undefined {
    return (
      fusione.gruppiCampi.find((g) => g.campi.includes(campo)) ??
      fusione.gruppiCampi.find((g) => g.nome === campo) ??
      fusione.gruppiCampi.find((g) => g.nome === fusione.gruppoPredefinito) ??
      fusione.gruppiCampi[0]
    )
  }

  const nascita = fusione.nascita ?? NASCITA_BASE

  function candidati(fonti: Fonti, campo: string, corto = false): Candidato[] {
    const g = gruppoDi(campo)
    const ha = (c: string): boolean => !!fonteDi(fonti, c)
    // la chiave della parola: l'italiano (o l'inglese), così rifacendola esce la stessa lingua
    const chiave = parolaDi(fonti.it) || parolaDi(fonti.en) || Object.values(fonti).map(parolaDi).join('|')
    const ordR = ordinePesato(g?.radice ?? [], g?.pesi?.radice, ha, chiave + '|radice')
    const ordM = ordinePesato(g?.mescola ?? [], g?.pesi?.mescola, ha, chiave + '|mescola')
    const ordZ = ordinePesato(g?.mezzo ?? [], g?.pesi?.mezzo, ha, chiave + '|mezzo')
    const out: Candidato[] = []
    const lim = corto ? fusione.corta : fusione.lunghezza
    // lingua figlia: prima la parola della madre con i cambi di suono (con «misto», due parole su tre)
    const der = fusione.derivata
    if (der && (der.modo === 'suono' || (der.modo === 'misto' && casuale(seme(chiave + '|figlia'))() < 2 / 3))) {
      const p = fonteDi(fonti, der.codice)
      const t = p ? trascriviIn(der.codice, p) : ''
      if (t) {
        const w = taglia(t, lim.max)
        out.push({ w, r: der.codice, m: null, pr: p, pm: null, der: true, ...(w !== t ? { tagliata: true } : {}) })
      }
    }
    const { sillabeRadice: sR, sillabeMescola: sM, inversione } = nascita
    // la lingua di mezzo: la prima che ha la parola
    let mezzo: { z: string; pz: string; pezzo: string } | null = null
    for (const z of ordZ) {
      const pz = fonteDi(fonti, z)
      const tz = pz ? trascriviIn(z, pz) : ''
      if (tz) {
        const presa = presaFissa(z, 'mezzo')
        const scelto = fusione.pezzi?.[z]
        mezzo = {
          z,
          pz,
          pezzo: presa
            ? prendi(tz, presa)
            : scelto
              ? pezzoDa(tz, scelto)
              : limita(centro(tz, Math.max(1, nascita.sillabeMezzo)), tz, 'centro', nascita.lettereMezzo)
        }
        break
      }
    }
    /** Le coppie [inizio, fine] da provare: come sempre, o con il numero di sillabe scelto. */
    const coppie = (a: string, ta: string, b: string, tb: string): [string, string][] => {
      const fa = presaFissa(a, 'inizio')
      const fb = presaFissa(b, 'fine')
      // con una presa sua la lingua non usa i vecchi limiti
      const pa = fusione.prese?.[a]?.inizio ? undefined : fusione.pezzi?.[a]
      const pb = fusione.prese?.[b]?.fine ? undefined : fusione.pezzi?.[b]
      const tutte = coppieGrezze(ta, tb, libera(a, 'inizio') ? 0 : sR, libera(b, 'fine') ? 0 : sM).map(([x, y]): [string, string] => [
        fa ? prendi(ta, fa) : pa ? pezzoDa(ta, pa) : fusione.prese?.[a]?.inizio ? x : limita(x, ta, 'inizio', nascita.lettereRadice),
        fb ? prendi(tb, fb) : pb ? pezzoDa(tb, pb) : fusione.prese?.[b]?.fine ? y : limita(y, tb, 'fine', nascita.lettereMescola)
      ])
      return tutte.filter(([x, y], i) => tutte.findIndex(([p, q]) => p === x && q === y) === i)
    }
    const coppieGrezze = (ta: string, tb: string, sR: number, sM: number): [string, string][] => {
      if (!sR && !sM)
        return corto
          ? [
              [inizioCorto(ta), fineCorta(tb)],
              [inizioCorto(ta), fine(tb)],
              [inizio(ta), fineCorta(tb)]
            ]
          : [
              [inizio(ta), fine(tb)],
              [inizioCorto(ta), fine(tb)],
              [inizio(ta), fineCorta(tb)],
              [inizio(ta, 1), fine(tb)],
              [inizio(ta), fine(tb, 1)],
              [inizioCorto(ta), fineCorta(tb)]
            ]
      const inizi = sR ? [sillabeInizio(ta, sR)] : corto ? [inizioCorto(ta), inizio(ta)] : [inizio(ta), inizioCorto(ta), inizio(ta, 1)]
      const fini = sM ? [sillabeFine(tb, sM)] : corto ? [fineCorta(tb), fine(tb)] : [fine(tb), fineCorta(tb), fine(tb, 1)]
      return inizi.flatMap((x) => fini.map((y): [string, string] => [x, y]))
    }
    /** Le parole da una lingua per l'inizio (a) e una per la fine (b). */
    const parole = (a: string, pa: string, ta: string, b: string, pb: string, tb: string, inv: boolean): Candidato[] => {
      const questa: Candidato[] = []
      const mz = mezzo
      for (const [x0, y0] of coppie(a, ta, b, tb)) {
        // le lettere delle lingue «mischiate» si rimescolano (insieme, se sono più d'una)
        const mis = (c: string | undefined): boolean => !!(c && (fusione.prese?.[c]?.mischia ?? fusione.pezzi?.[c]?.mischia))
        const [x, z, y] = mischiaPezzi([x0, mz?.pezzo ?? '', y0], [mis(a), mis(mz?.z), mis(b)], chiave)
        // prima si mescola (inizio + mezzo + fine, con le proprietà della lingua), poi se serve si taglia
        const piena = mz ? fondi(fondi(x, z), y) : fondi(x, y)
        if (fusione.taglio === 'scarta' && piena.length > lim.max) continue
        const w = taglia(piena, lim.max)
        if (w.length < 2) continue
        if (w === ta || w === tb) continue // deve essere una parola nuova, non quella di partenza
        if (!questa.some((q) => q.w === w))
          questa.push({
            w,
            r: a,
            m: b,
            pr: pa,
            pm: pb,
            ...(mz ? { z: mz.z, pz: mz.pz } : {}),
            ...(inv ? { inv } : {}),
            ...(w !== piena ? { tagliata: true } : {}),
            pezzi: [x0, mz?.pezzo ?? '', y0],
            mischiati: [x, z, y],
            piena
          })
      }
      // si taglia solo se serve: se con queste lingue qualche parola sta già nella lunghezza, le tagliate non servono
      const intere = questa.filter((c) => !c.tagliata)
      const scelte = intere.length ? intere : questa
      // a parità di lingue, prima le parole di lunghezza «giusta»
      return scelte.sort((p, q) => Math.abs(p.w.length - lim.ideale) - Math.abs(q.w.length - lim.ideale))
    }
    const troppoSimile = (c: Candidato, ta: string, tb: string): boolean => {
      const soglia = nascita.somiglianza / 100
      return somiglianza(c.w, ta) >= soglia || somiglianza(c.w, tb) >= soglia
    }
    // le coppie di lingue nell'ordine scelto; la stessa lingua per inizio e fine solo come ultima riserva
    const coppieLingue = ordR.flatMap((r) => ordM.map((m): [string, string] => [r, m]))
    const ordinate = [...coppieLingue.filter(([r, m]) => r !== m), ...coppieLingue.filter(([r, m]) => r === m)]
    for (const [r, m] of ordinate) {
      const pr = fonteDi(fonti, r)
      if (!pr) continue
      const tr = trascriviIn(r, pr)
      // anche una lettera sola va bene come inizio (inglese I → i); il metowir originale ne voleva almeno due
      if (!tr || (fusione.ruoliRigidi && tr.length < 2)) continue
      {
        const pm = fonteDi(fonti, m)
        if (!pm) continue
        const tm = trascriviIn(m, pm)
        if (!tm) continue
        const dritte = inversione === 'sempre' ? [] : parole(r, pr, tr, m, pm, tm, false)
        const rovesce = inversione === 'mai' || tm.length < 2 ? [] : parole(m, pm, tm, r, pr, tr, true)
        if (inversione === 'seSimile') {
          // prima quelle abbastanza diverse dalle parole di partenza (dritte, poi invertite), le troppo simili in fondo
          const ok = (c: Candidato): boolean => !troppoSimile(c, tr, tm)
          out.push(...dritte.filter(ok), ...rovesce.filter(ok), ...dritte.filter((c) => !ok(c)), ...rovesce.filter((c) => !ok(c)))
        } else out.push(...dritte, ...rovesce)
      }
    }
    if (!out.some((c) => !c.der) && !fusione.ruoliRigidi) {
      // con le lingue del gruppo nei loro ruoli non viene niente (es. nessuna lingua dell'inizio ha la parola):
      // si mescolano comunque due lingue diverse del gruppo, prima di arrendersi a una lingua sola
      const tutte = [...new Set([...ordR, ...ordM, ...ordZ])].filter(ha)
      for (const a of tutte)
        for (const b of tutte) {
          if (a === b) continue
          const pa = fonteDi(fonti, a)
          const pb = fonteDi(fonti, b)
          const ta = trascriviIn(a, pa)
          const tb = trascriviIn(b, pb)
          if (ta && tb) out.push(...parole(a, pa, ta, b, pb, tb, false))
        }
    }
    if (!out.some((c) => !c.der)) {
      // una sola lingua disponibile: la parola trascritta, accorciata
      for (const l of [...ordR, ...ordM]) {
        const p = fonteDi(fonti, l)
        if (!p) continue
        const t = trascriviIn(l, p)
        if (t && t.length >= 2) out.push({ w: lettere(t).slice(0, 7).join(''), r: l, m: null, pr: p, pm: null })
      }
    }
    return out
  }

  const abbr = (c: string): string => perCodice.get(c)?.abbr ?? c
  function descrivi(c: Candidato, fonti: Fonti, significato: string): string {
    if (c.der) return `da ${abbr(c.r)} ${c.pr} con i cambi di suono${c.tagliata ? ' (accorciata)' : ''}`
    let s = `radice ${abbr(c.r)} ${c.pr} «${glossaDi(fonti[c.r]) || significato}»`
    if (c.z) s += ` + mezzo ${abbr(c.z)} ${c.pz}`
    if (c.m) s += ` + ${abbr(c.m)} ${c.pm} «${glossaDi(fonti[c.m]) || significato}»`
    if (c.inv) s += ' (invertita)'
    if (c.tagliata) s += ' (accorciata)'
    return s
  }

  /** Dove sta un pezzo nella parola (in lettere, contando da 1): all'inizio, alla fine o dove si trova. */
  function posizione(pezzo: string, parola: string, dove: RuoloViaggio): { da: number; a: number } {
    const P = lettere(pezzo)
    const W = lettere(parola)
    const qui = (k: number): boolean => k >= 0 && k + P.length <= W.length && W.slice(k, k + P.length).join('') === pezzo
    let k = dove === 'fine' ? W.length - P.length : 0
    if (!qui(k)) k = W.findIndex((_, j) => qui(j))
    return k < 0 ? { da: 0, a: 0 } : { da: k + 1, a: k + P.length }
  }

  /** Come è stato scelto il pezzo di una lingua, a parole. */
  function comePezzo(codice: string, ruolo: RuoloViaggio, corto: boolean): string {
    const r = ruolo === 'tutta' ? null : ruolo
    const pr = r ? fusione.prese?.[codice]?.[r] : undefined
    if (pr && presaFissa(codice, r!)) return descriviPresa(pr) + (fusione.prese?.[codice]?.mischia ? ' (da mischiare)' : '')
    if (pr) return (r === 'inizio' ? "l'inizio, scelto da solo" : 'la fine, scelta da sola') + (fusione.prese?.[codice]?.mischia ? ' (da mischiare)' : '')
    const p = fusione.pezzi?.[codice]
    if (p) return `le lettere dalla ${p.da}ª alla ${p.a}ª, come scelto per questa lingua${p.mischia ? ' (da mischiare)' : ''}`
    const lim = ruolo === 'inizio' ? nascita.lettereRadice : ruolo === 'mezzo' ? nascita.lettereMezzo : nascita.lettereMescola
    const limiti =
      lim && (lim.min || lim.max) ? ` · ${lim.min ? `almeno ${lim.min}` : ''}${lim.min && lim.max ? ', ' : ''}${lim.max ? `al massimo ${lim.max}` : ''} lettere` : ''
    const sill = (n: number): string => `${n} sillab${n === 1 ? 'a' : 'e'}`
    if (ruolo === 'mezzo') return `${sill(Math.max(1, nascita.sillabeMezzo))} dal centro` + limiti
    if (ruolo === 'inizio')
      return (nascita.sillabeRadice ? `le prime ${sill(nascita.sillabeRadice)}` : corto ? "l'inizio, corto (una sillaba)" : "l'inizio, scelto da solo") + limiti
    return (nascita.sillabeMescola ? `le ultime ${sill(nascita.sillabeMescola)}` : corto ? 'la fine, corta' : "la fine (l'ultima sillaba), scelta da sola") + limiti
  }

  /** Le tappe della nascita di un candidato (`suffisso`: aggiunto perché le fusioni erano tutte prese). */
  function tappeDi(c: Candidato, fonti: Fonti, corto: boolean, suffisso = ''): Tappa[] {
    const T: Tappa[] = []
    const partenza = (codice: string, parola: string, ruolo: RuoloViaggio) => ({
      codice,
      lingua: abbr(codice),
      parola,
      ...(glossaDi(fonti[codice]) ? { glossa: glossaDi(fonti[codice]) } : {}),
      ruolo
    })
    const riscrivi = (codice: string, parola: string, cambiDiSuono = false): string => {
      const so = perCodice.get(codice)
      const r = so ? trascriviSpiegato(parola, so.passi) : { parola, passi: [] }
      T.push({ tipo: 'riscrittura', codice, lingua: abbr(codice), da: parola, a: r.parola, passi: r.passi, ...(cambiDiSuono ? { cambiDiSuono } : {}) })
      return r.parola
    }
    if (c.der || !c.pezzi) {
      // la madre con i cambi di suono, o una lingua sola
      T.push({ tipo: 'partenza', lingue: [partenza(c.r, c.pr, 'tutta')] })
      const t = riscrivi(c.r, c.pr, !!c.der)
      if (c.der) {
        if (c.tagliata) T.push({ tipo: 'taglio', prima: t, dopo: c.w, come: fusione.taglio === 'fine' ? 'fine' : 'centro' })
      } else if (t !== c.w)
        T.push({ tipo: 'pezzo', codice: c.r, lingua: abbr(c.r), ruolo: 'tutta', parola: t, pezzo: c.w, ...posizione(c.w, t, 'inizio'), come: 'le prime 7 lettere: nessuna altra lingua aveva la parola' })
    } else {
      const [x0, z0, y0] = c.pezzi
      const lingue = [partenza(c.r, c.pr, 'inizio'), ...(c.z && c.pz ? [partenza(c.z, c.pz, 'mezzo')] : []), ...(c.m && c.pm ? [partenza(c.m, c.pm, 'fine')] : [])]
      T.push({ tipo: 'partenza', lingue })
      const scritte = lingue.map((l) => riscrivi(l.codice, l.parola))
      const pezzi = [x0, ...(c.z ? [z0] : []), y0]
      lingue.forEach((l, i) =>
        T.push({ tipo: 'pezzo', codice: l.codice, lingua: l.lingua, ruolo: l.ruolo, parola: scritte[i], pezzo: pezzi[i], ...posizione(pezzi[i], scritte[i], l.ruolo), come: comePezzo(l.codice, l.ruolo, corto) })
      )
      const [x, z, y] = c.mischiati ?? c.pezzi
      const dopo = [x, ...(c.z ? [z] : []), y]
      if (dopo.some((p, i) => p !== pezzi[i])) T.push({ tipo: 'mischia', prima: pezzi, dopo })
      const cambi: string[] = []
      const piena = c.z ? fondi(fondi(x, z, cambi), y, cambi) : fondi(x, y, cambi)
      T.push({ tipo: 'unione', pezzi: dopo, parola: piena, cambi })
      if (c.tagliata) T.push({ tipo: 'taglio', prima: piena, dopo: c.w, come: fusione.taglio === 'fine' ? 'fine' : 'centro' })
    }
    if (suffisso) T.push({ tipo: 'allungata', prima: c.w, dopo: c.w + suffisso, suffisso })
    return T
  }

  /**
   * Il viaggio di una parola nata da queste fonti: le tappe dalla parola vera a `parola` (prima delle regole sulla
   * parola finale). null se con le impostazioni di ora da queste fonti non nasce `parola`.
   */
  /** Le lingue che hanno una parola per queste fonti: la parola vera e come si riscrive. */
  function lingueDi(fonti: Fonti): { codice: string; lingua: string; parola: string; scritta: string }[] {
    return sorgenti
      .map((s) => {
        const parola = fonteDi(fonti, s.codice)
        return { codice: s.codice, lingua: abbr(s.codice), parola, scritta: parola ? trascriviIn(s.codice, parola) : '' }
      })
      .filter((x) => x.scritta)
  }

  /** La parola fatta con le scelte a mano, con il suo viaggio. null se manca la parola di una lingua o non resta niente. */
  function componi(fonti: Fonti, s: SceltaVoce): { parola: string; tappe: Tappa[]; origine: string } | null {
    if (!s.pezzi.length || s.pezzi.length > 3) return null
    const ruoli: RuoloViaggio[] = s.pezzi.length === 1 ? ['tutta'] : s.pezzi.length === 2 ? ['inizio', 'fine'] : ['inizio', 'mezzo', 'fine']
    const vere = s.pezzi.map((p) => fonteDi(fonti, p.codice))
    if (vere.some((x) => !x)) return null
    const T: Tappa[] = []
    T.push({
      tipo: 'partenza',
      lingue: s.pezzi.map((p, i) => ({
        codice: p.codice,
        lingua: abbr(p.codice),
        parola: vere[i],
        ...(glossaDi(fonti[p.codice]) ? { glossa: glossaDi(fonti[p.codice]) } : {}),
        ruolo: ruoli[i]
      }))
    })
    const scritte = s.pezzi.map((p, i) => {
      const so = perCodice.get(p.codice)
      const r = so ? trascriviSpiegato(vere[i], so.passi) : { parola: vere[i], passi: [] }
      const cambiDiSuono = s.pezzi.length === 1 && fusione.derivata?.codice === p.codice
      T.push({ tipo: 'riscrittura', codice: p.codice, lingua: abbr(p.codice), da: vere[i], a: r.parola, passi: r.passi, ...(cambiDiSuono ? { cambiDiSuono } : {}) })
      return r.parola
    })
    const pezzi = s.pezzi.map((p, i) => pezzoDa(scritte[i], p))
    s.pezzi.forEach((p, i) => {
      const pos = posizione(pezzi[i], scritte[i], ruoli[i])
      T.push({
        tipo: 'pezzo',
        codice: p.codice,
        lingua: abbr(p.codice),
        ruolo: ruoli[i],
        parola: scritte[i],
        pezzo: pezzi[i],
        ...pos,
        come: pos.da === pos.a ? `scelta a mano: la ${pos.da}ª lettera` : `scelte a mano: le lettere dalla ${pos.da}ª alla ${pos.a}ª`
      })
    })
    let piena = pezzi[0]
    if (pezzi.length > 1) {
      const cambi: string[] = []
      piena = s.unione === 'semplice' ? pezzi.join('') : pezzi.slice(1).reduce((a, b) => fondi(a, b, cambi), pezzi[0])
      if (s.unione === 'semplice') cambi.push('attaccati così come sono')
      T.push({ tipo: 'unione', pezzi, parola: piena, cambi })
    }
    let w = piena
    if (s.taglio) {
      const L = lettere(piena)
      const da = Math.max(1, Math.min(s.taglio.da, s.taglio.a))
      const a = Math.min(L.length, Math.max(s.taglio.da, s.taglio.a))
      if (da <= a) L.splice(da - 1, a - da + 1)
      w = s.unione === 'semplice' ? L.join('') : rifinisci(L.join(''), L.join('').length)
      if (w !== piena) T.push({ tipo: 'taglio', prima: piena, dopo: w, come: 'mano' })
    }
    if (!w) return null
    const origine =
      s.pezzi.map((p, i) => `${abbr(p.codice)} ${vere[i]}${glossaDi(fonti[p.codice]) ? ` «${glossaDi(fonti[p.codice])}»` : ''}`).join(' + ') + ' (fatta a mano)'
    return { parola: w, tappe: T, origine }
  }

  function viaggio(fonti: Fonti, campo: string, parola: string, corto = false): Tappa[] | null {
    const w = parola.toLowerCase()
    for (const k of [corto, !corto]) {
      const cs = candidati(fonti, campo, k)
      const c = cs.find((x) => x.w === w)
      if (c) return tappeDi(c, fonti, k)
      for (const x of cs) {
        const suf = fusione.suffissi.find((s) => s && x.w + s === w)
        if (suf) return tappeDi(x, fonti, k, suf)
      }
    }
    return null
  }

  /**
   * La parola migliore che non sia già presa, con fino a 4 alternative.
   * `usate`: parole già nel dizionario (minuscole). `significato`: in mancanza di glossa, per descrivere l'origine.
   */
  function genera(fonti: Fonti, campo: string, usate: Set<string>, significato = '', corto = false): Generata | null {
    const cs = candidati(fonti, campo, corto)
    const vietate = new Set(fusione.vietate)
    let scelta: Candidato | null = null
    const alt: Generata['alt'] = []
    for (const c of cs) {
      if (usate.has(c.w) || vietate.has(c.w)) continue
      if (!scelta) scelta = c
      else if (alt.length < 4 && !alt.some((a) => a.parola === c.w) && c.w !== scelta.w && !(c.r === scelta.r && c.m === scelta.m))
        alt.push({ parola: c.w, origine: descrivi(c, fonti, significato) })
    }
    if (!scelta) {
      // tutte prese: allungo la migliore
      const c = cs[0]
      if (!c) return null
      for (const s of fusione.suffissi)
        if (!usate.has(c.w + s)) {
          scelta = { ...c, w: c.w + s }
          break
        }
      if (!scelta) return null
    }
    return {
      parola: scelta.w,
      origine: descrivi(scelta, fonti, significato),
      alt,
      radice: scelta.r,
      mescola: scelta.m,
      mezzo: scelta.z ?? null
    }
  }

  return {
    sorgenti,
    parolaPropria,
    lettere,
    trascrivi: trascriviIn,
    inizio,
    fine,
    inizioCorto,
    fineCorta,
    sillabeInizio,
    sillabeFine,
    sillabe,
    centro,
    limita,
    fondi,
    taglia,
    pezzoDa,
    prendi,
    mischiaPezzi,
    candidati,
    genera,
    gruppoDi,
    viaggio,
    lingueDi,
    componi
  }
}

export type Motore = ReturnType<typeof creaMotore>

/** Impostazioni di partenza per una lingua nuova col sistema automatico (sono quelle del metowir). */
export function fusionePredefinita(): Fusione {
  return {
    vocali: 'aeiou',
    gruppi: ['kh', 'gh', 'sh', 'dj', 'tj', 'th', 'dh', 'ou', 'eu', 'ai', 'au', 'ie'],
    separatore: "'",
    appoggio: 'e',
    finaleMorbido: true,
    lunghezza: { ideale: 6, max: 9 },
    corta: { ideale: 3.5, max: 7 },
    vietate: ['la', 'le', 've', 'de', 'di', 'da'],
    suffissi: ['a', 'e', 'i', 'ou', 'en', 'el'],
    gruppoPredefinito: 'Oggetti, luoghi, azioni',
    gruppiCampi: [
      {
        nome: 'Persone, emozioni, mente, parola',
        campi: (
          'noun.person noun.feeling noun.cognition noun.communication noun.motive noun.relation noun.group noun.state noun.attribute ' +
          'verb.emotion verb.cognition verb.communication verb.social verb.stative verb.possession adv.all'
        ).split(' '),
        radice: ['he', 'fi', 'is'],
        mescola: ['fr', 'eg']
      },
      { nome: 'Parole grammaticali', campi: ['grammatica'], radice: ['fi', 'is', 'he'], mescola: ['eg', 'fr'] },
      {
        nome: 'Corpo, animali',
        campi: 'noun.body noun.animal verb.body verb.consumption'.split(' '),
        radice: ['fi', 'he', 'is'],
        mescola: ['eg', 'fr']
      },
      {
        nome: 'Natura, cibo, tempo, qualità',
        campi: (
          'noun.plant noun.food noun.object noun.phenomenon noun.substance noun.time noun.shape noun.quantity ' +
          'verb.weather verb.perception verb.change adj.all adj.pert adj.ppl'
        ).split(' '),
        radice: ['fi', 'is', 'he'],
        mescola: ['fr', 'eg']
      },
      {
        nome: 'Oggetti, luoghi, azioni',
        campi: (
          'noun.artifact noun.location noun.event noun.act noun.possession noun.process noun.Tops ' +
          'verb.contact verb.motion verb.creation verb.competition'
        ).split(' '),
        radice: ['is', 'fi', 'he'],
        mescola: ['eg', 'fr']
      }
    ]
  }
}
