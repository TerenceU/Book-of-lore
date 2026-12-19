// File di una lingua inventata: .bookoflore/lingue/<id della scheda>.json.
// Contiene come funziona la lingua e il suo dizionario. Le regole scritte a parole stanno invece nel testo della scheda.
import { fusionePredefinita, NASCITA_BASE, type Fusione, type GruppoCampi, type Lettere, type Nascita, type Pezzo, type Presa, type PreseLingua, type SceltaVoce } from './fusione'
import { TEMPI, type Coniugazione, type Tempo } from './coniugazioni'
import { SORGENTI_INIZIALI, type Sorgente } from './sorgenti'
import { semplifica, type Passo } from './trascrivi'
import { regoleDelDizionario, ritoccaParola, type DoveRitocco, type QuandoRitocco, type Ritocco } from './ritocchi'

/** automatica: le parole nascono fondendo parole vere. manuale: le scrivi tu, una per una. */
export type ModoLingua = 'automatica' | 'manuale'

export interface Voce {
  /** Forme italiane separate da |: «io|me|mi». */
  it: string
  /** La parola nella lingua inventata (già cambiata dalle regole sulla parola finale). */
  parola: string
  /** La parola com'era prima delle regole sulla parola finale; assente se le regole non la cambiano. */
  grezza?: string
  origine?: string
  /** Gruppo di significato mostrato nel dizionario (persone, corpo…). */
  campo?: string
  /** Altre fusioni possibili, per cambiare parola con un clic. */
  alt?: { parola: string; origine: string }[]
  /** Parole vere di partenza, per codice di lingua (he, fr…). */
  fonti?: Record<string, string>
  /** Campo WordNet (noun.person…) o «grammatica». */
  lex?: string
  note?: string
  /** Fatta a mano dal suo viaggio: lingue, lettere prese, unione, taglio (vedi SceltaVoce). */
  scelta?: SceltaVoce
}

/**
 * Parola speciale: una parola italiana che nella lingua non è una parola a sé.
 * - prefisso: si attacca alla parola dopo (e → ya-, di → de-)
 * - suffisso: si attacca alla parola prima (-ne)
 * - legame: unisce la parola prima e quella dopo (lui era lesto → luy-ek-alest)
 * - articolo: può restare a sé o attaccarsi al nome, e cambia le lettere del nome (e delle parole dopo, per l'accordo)
 */
export type TipoSpeciale = 'prefisso' | 'suffisso' | 'legame' | 'articolo'

export const TIPI_SPECIALI: { id: TipoSpeciale; nome: string; spiega: string }[] = [
  { id: 'prefisso', nome: 'Prefisso', spiega: "si attacca all'inizio di una parola (di base quella dopo)" },
  { id: 'suffisso', nome: 'Suffisso', spiega: 'si attacca alla fine di una parola (di base quella prima)' },
  { id: 'legame', nome: 'Legame', spiega: 'unisce la parola prima e quella dopo' },
  { id: 'articolo', nome: 'Articolo', spiega: 'resta a sé o si attacca al nome, e ne cambia le lettere' }
]

/** La parola a cui si attacca un prefisso o un suffisso: quella scelta, o di base dopo (prefisso) / prima (suffisso). */
export const latoDi = (p: ParolaSpeciale): 'prima' | 'dopo' => p.lato ?? (p.tipo === 'suffisso' ? 'prima' : 'dopo')

/** Un cambio di lettere: all'inizio o alla fine della parola, «da» diventa «a» (da vuoto = aggiungi). */
export interface CambioLettere {
  dove: 'inizio' | 'fine'
  da: string
  a: string
}

export interface ParolaSpeciale {
  tipo: TipoSpeciale
  /** Il pezzo nella lingua inventata (per un articolo può essere vuoto: sparisce). */
  pezzo: string
  /** Parole italiane che diventano questo pezzo. */
  parole: string[]
  /** Se la parola italiana è anche nel dizionario, vince il dizionario (com'era per i vecchi prefissi). Di base vince la parola speciale. */
  cedeAlDizionario?: boolean
  /** Prefissi e suffissi: solo vicino a queste parole (italiane, dal dizionario); vuoto = con tutte. */
  soloCon?: string[]
  /** Prefissi e suffissi: oppure con le parole di questi gruppi di significato (campi WordNet, es. noun.person). */
  soloConGruppi?: string[]
  /** Prefissi e suffissi: a quale parola si attaccano (di base: dopo per i prefissi, prima per i suffissi). «Solo con» guarda quella. */
  lato?: 'prima' | 'dopo'
  /** Legame: il carattere messo in mezzo (luy-ek-alest, luy·ek·alest); assente = tutto attaccato (luyekalest). */
  inMezzo?: string
  /** Articolo: a sé, attaccato davanti al nome o dietro. */
  posizione?: 'separato' | 'prima' | 'dopo'
  /** Articolo: come cambiano le parole dopo. */
  cambi?: CambioLettere[]
  /** Articolo: a quante parole dopo si applicano i cambi (1 = solo il nome; di più per accordare gli aggettivi). */
  portata?: number
}

export interface Grammatica {
  /** Gli articoli italiani spariscono nella traduzione (tranne quelli fra le parole speciali). */
  togliArticoli: boolean
  speciali: ParolaSpeciale[]
  /** Davanti a vocale il prefisso si accorcia: de + amor → d'amor. */
  elisione: boolean
  /** I numeri si compongono dai numeri base del dizionario. */
  numeriComposti: boolean
  /** Come si coniugano i verbi: per ogni tempo, inizio e fine della parola a ogni persona. */
  coniugazioni?: Coniugazione[]
  /** Regole sulla parola finale (ss → s dove si uniscono due pezzi…), nell'ordine in cui si applicano. */
  ritocchi?: Ritocco[]
}

export interface Lingua {
  versione: 1
  modo: ModoLingua
  grammatica: Grammatica
  /** Solo per le lingue automatiche. */
  fusione?: Fusione
  sorgenti?: Sorgente[]
  voci: Voce[]
}

export const cartellaLingue = '.bookoflore/lingue'
export const fileLingua = (id: string): string => `${cartellaLingue}/${id.replace(/[^A-Za-z0-9_-]/g, '_')}.json`

export function grammaticaVuota(): Grammatica {
  return { togliArticoli: false, speciali: [], elisione: false, numeriComposti: false }
}

/**
 * Tiene il dizionario allineato alle regole sulla parola finale (quelle che valgono anche per una parola sola).
 * Ogni parola parte dalla sua forma grezza, se nessuno l'ha cambiata dopo (con le regole di prima `prima`
 * darebbe ancora la parola scritta); altrimenti la parola scritta è la nuova forma grezza.
 */
export function allineaDizionario(l: Lingua, prima: Ritocco[] | undefined): Lingua {
  const ora = regoleDelDizionario(l.grammatica.ritocchi)
  const prec = regoleDelDizionario(prima)
  if (!ora.length && !prec.length && !l.voci.some((v) => v.grezza !== undefined)) return l
  let cambiate = false
  const voci = l.voci.map((v) => {
    const base = v.grezza !== undefined && v.parola === ritoccaParola(v.grezza, prec) ? v.grezza : v.parola
    const parola = ritoccaParola(base, ora)
    if (parola === v.parola && (parola === base ? v.grezza === undefined : v.grezza === base)) return v
    cambiate = true
    const { grezza: _, ...resto } = v
    return parola === base ? { ...resto, parola } : { ...resto, parola, grezza: base }
  })
  return cambiate ? { ...l, voci } : l
}

export function nuovaLingua(modo: ModoLingua): Lingua {
  const l: Lingua = { versione: 1, modo, grammatica: grammaticaVuota(), voci: [] }
  if (modo === 'automatica') return aggiungiAutomatica(l)
  return l
}

/** Passa al sistema automatico tenendo il dizionario. */
export function aggiungiAutomatica(l: Lingua): Lingua {
  return {
    ...l,
    modo: 'automatica',
    fusione: l.fusione ?? fusionePredefinita(),
    sorgenti: l.sorgenti ?? structuredClone(SORGENTI_INIZIALI)
  }
}

// ---------- lettura tollerante: un file scritto a mano o vecchio non deve rompere niente ----------

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '')
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean) : [])
const num = (v: unknown, d: number): number => (typeof v === 'number' && isFinite(v) ? v : d)
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d)

function pulisciVoce(v: unknown): Voce | null {
  if (!isObj(v)) return null
  const it = str(v.it).trim()
  const parola = str(v.parola).trim()
  if (!it && !parola) return null
  const out: Voce = { it, parola }
  if (str(v.grezza).trim() && str(v.grezza).trim() !== parola) out.grezza = str(v.grezza).trim()
  if (str(v.origine)) out.origine = str(v.origine)
  if (str(v.campo)) out.campo = str(v.campo)
  if (str(v.lex)) out.lex = str(v.lex)
  if (str(v.note)) out.note = str(v.note)
  if (Array.isArray(v.alt)) {
    const alt = v.alt
      .filter(isObj)
      .map((a) => ({ parola: str(a.parola), origine: str(a.origine) }))
      .filter((a) => a.parola)
    if (alt.length) out.alt = alt
  }
  if (isObj(v.fonti)) {
    const f: Record<string, string> = {}
    for (const [k, x] of Object.entries(v.fonti)) if (str(x)) f[k] = str(x)
    if (Object.keys(f).length) out.fonti = f
  }
  const s = pulisciScelta(v.scelta)
  if (s) out.scelta = s
  return out
}

function pulisciScelta(s: unknown): SceltaVoce | null {
  if (!isObj(s) || !Array.isArray(s.pezzi)) return null
  const n = (x: unknown): number => Math.max(1, Math.round(Number(x) || 1))
  const pezzi = s.pezzi
    .filter(isObj)
    .filter((p) => str(p.codice))
    .map((p) => ({ codice: str(p.codice), da: n(p.da), a: n(p.a) }))
    .slice(0, 3)
  if (!pezzi.length) return null
  const out: SceltaVoce = { pezzi }
  if (s.unione === 'semplice') out.unione = 'semplice'
  if (isObj(s.taglio)) out.taglio = { da: n(s.taglio.da), a: n(s.taglio.a) }
  return out
}

function pulisciPasso(p: unknown): Passo | null {
  if (!isObj(p)) return null
  switch (p.tipo) {
    case 'sostituisci':
      return {
        tipo: 'sostituisci',
        da: str(p.da),
        a: str(p.a),
        ...(p.testo === true ? { testo: true } : {}),
        ...(p.dove === 'inizio' || p.dove === 'fine' ? { dove: p.dove } : {})
      }
    case 'minuscole':
    case 'togliAccenti':
    case 'seVuotaOriginale':
      return { tipo: p.tipo }
    case 'mappa': {
      const t: Record<string, string> = {}
      if (isObj(p.tabella)) for (const [k, x] of Object.entries(p.tabella)) t[k] = str(x)
      return { tipo: 'mappa', tabella: t }
    }
    case 'vocaleTraConsonanti': {
      const vicino: Record<string, string> = {}
      if (isObj(p.vicino)) for (const [k, x] of Object.entries(p.vicino)) vicino[k] = str(x)
      return { tipo: 'vocaleTraConsonanti', vocale: str(p.vocale), gruppi: strs(p.gruppi), vicino }
    }
  }
  return null
}

function pulisciSorgenti(v: unknown): Sorgente[] {
  if (!Array.isArray(v)) return structuredClone(SORGENTI_INIZIALI)
  return v.filter(isObj).flatMap((s) => {
    const codice = str(s.codice).trim()
    if (!codice) return []
    const so: Sorgente = {
      codice,
      nome: str(s.nome) || codice,
      abbr: str(s.abbr) || codice + '.',
      passi: Array.isArray(s.passi) ? semplifica(s.passi.map(pulisciPasso).filter((p): p is Passo => !!p)) : []
    }
    if (Array.isArray(s.caratteri)) so.caratteri = strs(s.caratteri)
    if (str(s.lingua).trim()) so.lingua = str(s.lingua).trim()
    else if (isObj(s.parole)) {
      const pa: Record<string, string> = {}
      for (const [k, x] of Object.entries(s.parole)) if (str(x).trim() && k.trim()) pa[k.trim().toLowerCase()] = str(x).trim()
      so.parole = pa
    }
    return [so]
  })
}

function pulisciFusione(v: unknown): Fusione {
  const d = fusionePredefinita()
  if (!isObj(v)) return d
  const lim = (x: unknown, def: { ideale: number; max: number }): { ideale: number; max: number } =>
    isObj(x) ? { ideale: num(x.ideale, def.ideale), max: num(x.max, def.max) } : def
  return {
    vocali: str(v.vocali) || d.vocali,
    gruppi: Array.isArray(v.gruppi) ? strs(v.gruppi) : d.gruppi,
    separatore: typeof v.separatore === 'string' ? v.separatore : d.separatore,
    appoggio: typeof v.appoggio === 'string' ? v.appoggio : d.appoggio,
    finaleMorbido: bool(v.finaleMorbido, d.finaleMorbido),
    lunghezza: lim(v.lunghezza, d.lunghezza),
    corta: lim(v.corta, d.corta),
    vietate: Array.isArray(v.vietate) ? strs(v.vietate) : d.vietate,
    suffissi: Array.isArray(v.suffissi) ? strs(v.suffissi) : d.suffissi,
    gruppoPredefinito: str(v.gruppoPredefinito) || d.gruppoPredefinito,
    gruppiCampi: Array.isArray(v.gruppiCampi)
      ? v.gruppiCampi.filter(isObj).map((g) => ({
          nome: str(g.nome),
          campi: strs(g.campi),
          radice: strs(g.radice),
          mescola: strs(g.mescola),
          ...(Array.isArray(g.mezzo) && strs(g.mezzo).length ? { mezzo: strs(g.mezzo) } : {}),
          ...pulisciPesi(g.pesi)
        }))
      : d.gruppiCampi,
    ...(isObj(v.nascita) ? { nascita: pulisciNascita(v.nascita) } : {}),
    ...(v.taglio === 'fine' || v.taglio === 'centro' || v.taglio === 'scarta' ? { taglio: v.taglio } : {}),
    ...(isObj(v.pezzi) ? { pezzi: pulisciPezzi(v.pezzi) } : {}),
    ...(isObj(v.prese) ? { prese: pulisciPrese(v.prese) } : {}),
    ...(isObj(v.derivata) && str(v.derivata.codice)
      ? {
          derivata: {
            codice: str(v.derivata.codice),
            modo: v.derivata.modo === 'fusa' || v.derivata.modo === 'misto' ? v.derivata.modo : ('suono' as const)
          }
        }
      : {})
  }
}

/** I pesi delle lingue di un gruppo: solo numeri da 0 a 100, solo i ruoli con almeno un peso. */
function pulisciPesi(v: unknown): { pesi?: GruppoCampi['pesi'] } {
  if (!isObj(v)) return {}
  const pesi: NonNullable<GruppoCampi['pesi']> = {}
  for (const ruolo of ['radice', 'mezzo', 'mescola'] as const) {
    const r = v[ruolo]
    if (!isObj(r)) continue
    const m: Record<string, number> = {}
    for (const [k, x] of Object.entries(r)) if (typeof x === 'number' && isFinite(x) && k) m[k] = Math.max(0, Math.min(100, Math.round(x)))
    if (Object.values(m).some((x) => x > 0)) pesi[ruolo] = m
  }
  return Object.keys(pesi).length ? { pesi } : {}
}

/** Le posizioni per lingua: da 1 a 30, «da» non dopo «a». */
/** Le prese di ogni lingua: solo valori noti, numeri interi entro i limiti. */
function pulisciPrese(v: Record<string, unknown>): Record<string, PreseLingua> {
  const out: Record<string, PreseLingua> = {}
  const presa = (p: unknown): Presa | undefined => {
    if (!isObj(p)) return undefined
    const da = p.da === 'centro' || p.da === 'fine' ? p.da : 'inizio'
    const unita = p.unita === 'sillabe' ? 'sillabe' : 'lettere'
    const quante = Math.min(unita === 'sillabe' ? 5 : 20, Math.max(unita === 'sillabe' ? 0 : 1, Math.round(Number(p.quante)) || 0))
    const parti = Math.min(20, Math.max(1, Math.round(Number(p.parti)) || 1))
    return { da, unita, quante, ...(da !== 'centro' && parti > 1 ? { parti } : {}) }
  }
  for (const [c, x] of Object.entries(v)) {
    if (!isObj(x)) continue
    const n: PreseLingua = {}
    for (const r of ['inizio', 'mezzo', 'fine'] as const) {
      const p = presa(x[r])
      if (p) n[r] = p
    }
    if (x.mischia === true) n.mischia = true
    if (Object.keys(n).length) out[c] = n
  }
  return out
}

function pulisciPezzi(v: Record<string, unknown>): Record<string, Pezzo> {
  const out: Record<string, Pezzo> = {}
  for (const [c, p] of Object.entries(v)) {
    if (!isObj(p)) continue
    const n = (x: unknown): number => Math.min(30, Math.max(1, Math.round(Number(x)) || 1))
    let da = n(p.da)
    let a = n(p.a)
    if (da > a) [da, a] = [a, da]
    out[c] = { da, a, ...(p.mischia === true ? { mischia: true } : {}) }
  }
  return out
}

function pulisciNascita(v: Record<string, unknown>): Nascita {
  const d = NASCITA_BASE
  const sill = (x: unknown, def: number, min = 0): number => Math.max(min, Math.min(4, Math.round(num(x, def))))
  const inv = ['mai', 'seSimile', 'anche', 'sempre'].includes(str(v.inversione))
    ? (str(v.inversione) as Nascita['inversione'])
    : d.inversione
  const lett = (x: unknown): Lettere | undefined => {
    if (!isObj(x)) return undefined
    const n = (y: unknown): number => Math.max(0, Math.min(20, Math.round(num(y, 0))))
    let min = n(x.min)
    let max = n(x.max)
    if (max && min > max) [min, max] = [max, min]
    return min || max ? { min, max } : undefined
  }
  const out: Nascita = {
    sillabeRadice: sill(v.sillabeRadice, d.sillabeRadice),
    sillabeMezzo: sill(v.sillabeMezzo, d.sillabeMezzo, 1),
    sillabeMescola: sill(v.sillabeMescola, d.sillabeMescola),
    inversione: inv,
    somiglianza: Math.max(30, Math.min(100, Math.round(num(v.somiglianza, d.somiglianza))))
  }
  for (const k of ['lettereRadice', 'lettereMezzo', 'lettereMescola'] as const) {
    const l = lett(v[k])
    if (l) out[k] = l
  }
  return out
}

function pulisciGrammatica(v: unknown): Grammatica {
  const d = grammaticaVuota()
  if (!isObj(v)) return d
  return {
    togliArticoli: bool(v.togliArticoli, d.togliArticoli),
    elisione: bool(v.elisione, d.elisione),
    numeriComposti: bool(v.numeriComposti, d.numeriComposti),
    speciali: [
      ...(Array.isArray(v.speciali) ? v.speciali.filter(isObj).map(pulisciSpeciale) : []),
      // i file di prima avevano solo i prefissi
      ...(Array.isArray(v.prefissi) && !Array.isArray(v.speciali)
        ? v.prefissi
            .filter(isObj)
            .map((p) => pulisciSpeciale({ tipo: 'prefisso', pezzo: p.prefisso, parole: p.parole, cedeAlDizionario: true }))
        : [])
    ].filter((p) => p.pezzo || p.tipo === 'articolo'),
    ...(Array.isArray(v.coniugazioni) && v.coniugazioni.length ? { coniugazioni: pulisciConiugazioni(v.coniugazioni) } : {}),
    ...(Array.isArray(v.ritocchi) && v.ritocchi.length ? { ritocchi: pulisciRitocchi(v.ritocchi) } : {})
  }
}

const DOVE = new Set<string>(['unione', 'inizio', 'fine', 'ovunque'])
const QUANDO = new Set<string>(['sempre', 'unite', 'sola'])

function pulisciRitocchi(v: unknown[]): Ritocco[] {
  return v.filter(isObj).map((r) => ({
    da: str(r.da),
    a: str(r.a),
    dove: (DOVE.has(str(r.dove)) ? str(r.dove) : 'ovunque') as DoveRitocco,
    quando: (QUANDO.has(str(r.quando)) ? str(r.quando) : 'sempre') as QuandoRitocco
  }))
}

const ID_TEMPI = new Set<string>(TEMPI.map((t) => t.id))

function pulisciConiugazioni(v: unknown[]): Coniugazione[] {
  const visti = new Set<string>()
  return v.filter(isObj).flatMap((c) => {
    const tempo = str(c.tempo)
    if (!ID_TEMPI.has(tempo) || visti.has(tempo)) return []
    visti.add(tempo)
    const n = TEMPI.find((t) => t.id === tempo)!.persone ? 6 : 1
    const righe = Array.isArray(c.persone) ? c.persone : []
    const persone = Array.from({ length: n }, (_, i) => {
      const r = isObj(righe[i]) ? righe[i] : {}
      const inizio = str(r.inizio)
      const fine = str(r.fine)
      return { ...(inizio ? { inizio } : {}), ...(fine ? { fine } : {}) }
    })
    return [{ tempo: tempo as Tempo, persone }]
  })
}

const TIPI = new Set<TipoSpeciale>(['prefisso', 'suffisso', 'legame', 'articolo'])

function pulisciSpeciale(p: Obj): ParolaSpeciale {
  const tipo = TIPI.has(p.tipo as TipoSpeciale) ? (p.tipo as TipoSpeciale) : 'prefisso'
  const out: ParolaSpeciale = { tipo, pezzo: str(p.pezzo).trim(), parole: strs(p.parole) }
  if (p.cedeAlDizionario === true) out.cedeAlDizionario = true
  if ((tipo === 'prefisso' || tipo === 'suffisso') && strs(p.soloCon).length) out.soloCon = strs(p.soloCon)
  if ((tipo === 'prefisso' || tipo === 'suffisso') && strs(p.soloConGruppi).length) out.soloConGruppi = strs(p.soloConGruppi)
  if ((tipo === 'prefisso' || tipo === 'suffisso') && (p.lato === 'prima' || p.lato === 'dopo')) out.lato = p.lato
  if (tipo === 'legame') {
    // i file di prima avevano solo trattino sì/no
    const m = typeof p.inMezzo === 'string' ? p.inMezzo : p.trattino === true ? '-' : undefined
    if (m !== undefined) out.inMezzo = m
  }
  if (tipo === 'articolo') {
    out.posizione = p.posizione === 'prima' || p.posizione === 'dopo' ? p.posizione : 'separato'
    out.cambi = Array.isArray(p.cambi)
      ? p.cambi
          .filter(isObj)
          .map((c) => ({ dove: c.dove === 'inizio' ? ('inizio' as const) : ('fine' as const), da: str(c.da), a: str(c.a) }))
          .filter((c) => c.da || c.a)
      : []
    const n = Number(p.portata)
    out.portata = Number.isInteger(n) && n >= 1 && n <= 5 ? n : 1
  }
  return out
}

/** Legge il testo del file; null se non è il file di una lingua. */
export function leggiLingua(testo: string): Lingua | null {
  let v: unknown
  try {
    v = JSON.parse(testo)
  } catch {
    return null
  }
  if (!isObj(v)) return null
  const modo: ModoLingua = v.modo === 'automatica' ? 'automatica' : 'manuale'
  const l: Lingua = {
    versione: 1,
    modo,
    grammatica: pulisciGrammatica(v.grammatica),
    voci: Array.isArray(v.voci) ? v.voci.map(pulisciVoce).filter((x): x is Voce => !!x) : []
  }
  if (modo === 'automatica' || v.fusione || v.sorgenti) {
    l.fusione = pulisciFusione(v.fusione)
    l.sorgenti = pulisciSorgenti(v.sorgenti)
  }
  return l
}

/** Testo del file: una voce per riga, così si legge e si confronta anche a mano. */
export function scriviLingua(l: Lingua): string {
  const { voci, ...resto } = l
  const testa = JSON.stringify(resto, null, 2).replace(/\n}$/, '')
  const righe = voci.map((v) => '    ' + JSON.stringify(v)).join(',\n')
  return `${testa},\n  "voci": [${voci.length ? '\n' + righe + '\n  ' : ''}]\n}\n`
}
