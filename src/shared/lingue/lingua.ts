// File di una lingua inventata: .bookoflore/lingue/<id della scheda>.json.
// Contiene come funziona la lingua e il suo dizionario. Le regole scritte a parole stanno invece nel testo della scheda.
import { fusionePredefinita, type Fusione } from './fusione'
import { SORGENTI, type Sorgente } from './sorgenti'
import { semplifica, type Passo } from './trascrivi'

/** automatica: le parole nascono fondendo parole vere. manuale: le scrivi tu, una per una. */
export type ModoLingua = 'automatica' | 'manuale'

export interface Voce {
  /** Forme italiane separate da |: «io|me|mi». */
  it: string
  /** La parola nella lingua inventata. */
  parola: string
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
}

/** Un prefisso che sostituisce una parola italiana (e → ya-, di → de-). */
export interface Prefisso {
  prefisso: string
  /** Parole italiane che diventano questo prefisso. */
  parole: string[]
}

export interface Grammatica {
  /** Gli articoli italiani spariscono nella traduzione. */
  togliArticoli: boolean
  prefissi: Prefisso[]
  /** Davanti a vocale il prefisso si accorcia: de + amor → d'amor. */
  elisione: boolean
  /** I numeri si compongono dai numeri base del dizionario. */
  numeriComposti: boolean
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
  return { togliArticoli: false, prefissi: [], elisione: false, numeriComposti: false }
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
    sorgenti: l.sorgenti ?? structuredClone(SORGENTI)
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
  if (!Array.isArray(v)) return structuredClone(SORGENTI)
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
    if (isObj(s.parole)) {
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
          mescola: strs(g.mescola)
        }))
      : d.gruppiCampi
  }
}

function pulisciGrammatica(v: unknown): Grammatica {
  const d = grammaticaVuota()
  if (!isObj(v)) return d
  return {
    togliArticoli: bool(v.togliArticoli, d.togliArticoli),
    elisione: bool(v.elisione, d.elisione),
    numeriComposti: bool(v.numeriComposti, d.numeriComposti),
    prefissi: Array.isArray(v.prefissi)
      ? v.prefissi
          .filter(isObj)
          .map((p) => ({ prefisso: str(p.prefisso).trim(), parole: strs(p.parole) }))
          .filter((p) => p.prefisso)
      : []
  }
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
