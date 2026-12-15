// Regole sulla parola finale: dopo la traduzione certe lettere cambiano (ss → s nel punto dove si uniscono due parole,
// ss → sy in fondo a una parola sola, t't → t'e…). Le regole si applicano nell'ordine scritto, ognuna sul risultato
// della precedente.

/**
 * Dove guarda la regola:
 * - unione: solo a cavallo del punto dove il traduttore attacca due pezzi (prefisso, suffisso, legame, articolo, coniugazione)
 * - inizio / fine: all'inizio o alla fine della parola
 * - ovunque: in qualsiasi punto
 */
export type DoveRitocco = 'unione' | 'inizio' | 'fine' | 'ovunque'
/** A quali parole: tutte, solo a quelle unite da più pezzi, solo a quelle di un pezzo solo. */
export type QuandoRitocco = 'sempre' | 'unite' | 'sola'

export interface Ritocco {
  da: string
  a: string
  dove: DoveRitocco
  quando: QuandoRitocco
}

export const DOVE_RITOCCO: { id: DoveRitocco; nome: string }[] = [
  { id: 'unione', nome: 'dove si uniscono due pezzi' },
  { id: 'fine', nome: 'alla fine della parola' },
  { id: 'inizio', nome: "all'inizio della parola" },
  { id: 'ovunque', nome: 'in qualsiasi punto' }
]

export const QUANDO_RITOCCO: { id: QuandoRitocco; nome: string }[] = [
  { id: 'sempre', nome: 'in tutte le parole' },
  { id: 'unite', nome: 'solo nelle parole unite da più pezzi' },
  { id: 'sola', nome: 'solo nelle parole di un pezzo solo' }
]

/** Le regole che valgono anche per una parola sola: queste cambiano anche le parole del dizionario. */
export const regoleDelDizionario = (regole: Ritocco[] | undefined): Ritocco[] =>
  (regole ?? []).filter((r) => r.da && r.dove !== 'unione' && r.quando !== 'unite')

/** Segna, dentro il testo tradotto, il punto dove si sono attaccati due pezzi. Sparisce alla fine. */
export const GIUNTO = '\u0001'
const RE_GIUNTO = /\u0001/g
export const senzaGiunti = (s: string): string => s.replace(RE_GIUNTO, '')

/** Una parola con i punti di unione (posizioni nel testo senza segni). */
interface Segnata {
  w: string
  giunti: number[]
}

function segnata(s: string): Segnata {
  const giunti: number[] = []
  let w = ''
  for (const ch of s) {
    if (ch === GIUNTO) {
      if (w && giunti[giunti.length - 1] !== w.length) giunti.push(w.length)
    } else w += ch
  }
  // un giunto all'inizio o alla fine non unisce niente
  return { w, giunti: giunti.filter((g) => g > 0 && g < w.length) }
}

const maiuscIniziale = (s: string): boolean => !!s && s[0] !== s[0].toLowerCase()

/** Sostituisce i pezzi [da, a) scelti, spostando i giunti: quelli dentro un pezzo cambiato vanno alla sua fine. */
function sostituisci(p: Segnata, tratti: [number, number][], con: string): Segnata {
  let w = ''
  let ultimo = 0
  const mappa = (x: number): number => {
    // posizione vecchia → nuova
    let delta = 0
    for (const [s, e] of tratti) {
      if (x <= s) break
      if (x < e) return s + delta + con.length
      delta += con.length - (e - s)
    }
    return x + delta
  }
  for (const [s, e] of tratti) {
    w += p.w.slice(ultimo, s) + con
    ultimo = e
  }
  w += p.w.slice(ultimo)
  const giunti = [...new Set(p.giunti.map(mappa))].filter((g) => g > 0 && g < w.length)
  return { w, giunti }
}

function applicaUna(p: Segnata, r: Ritocco): Segnata {
  const da = r.da.toLowerCase()
  if (!da) return p
  if (r.quando === 'unite' && !p.giunti.length) return p
  if (r.quando === 'sola' && p.giunti.length) return p
  const low = p.w.toLowerCase()
  const tratti: [number, number][] = []
  if (r.dove === 'inizio') {
    if (low.startsWith(da)) tratti.push([0, da.length])
  } else if (r.dove === 'fine') {
    if (low.endsWith(da)) tratti.push([low.length - da.length, low.length])
  } else {
    for (let i = low.indexOf(da); i >= 0; i = low.indexOf(da, i + da.length)) {
      const e = i + da.length
      // a cavallo di un giunto: comincia prima e finisce dopo
      if (r.dove === 'unione' && !p.giunti.some((g) => i < g && e > g)) {
        i = i + 1 - da.length // riprova dalla lettera dopo
        continue
      }
      tratti.push([i, e])
    }
  }
  if (!tratti.length) return p
  const cap = maiuscIniziale(p.w)
  const out = sostituisci(p, tratti, r.a)
  if (cap && out.w && tratti[0][0] === 0) out.w = out.w[0].toUpperCase() + out.w.slice(1)
  return out
}

/** Una regola che ha cambiato la parola (indice = posizione nell'elenco delle regole). */
export interface RegolaFatta {
  indice: number
  prima: string
  dopo: string
}

/** Applica le regole a una parola e dice quali l'hanno cambiata. `giunti`: dove sono attaccati i pezzi (vuoto = una parola sola). */
export function ritoccaParolaSpiegata(w: string, regole: Ritocco[], giunti: number[] = []): { parola: string; fatte: RegolaFatta[] } {
  let p: Segnata = { w, giunti }
  const fatte: RegolaFatta[] = []
  regole.forEach((r, indice) => {
    const n = applicaUna(p, r)
    if (n.w !== p.w) fatte.push({ indice, prima: p.w, dopo: n.w })
    p = n
  })
  return { parola: p.w, fatte }
}

/** Applica le regole a una parola. `giunti`: dove sono attaccati i pezzi (vuoto = una parola sola). */
export const ritoccaParola = (w: string, regole: Ritocco[], giunti: number[] = []): string => ritoccaParolaSpiegata(w, regole, giunti).parola

/**
 * Applica le regole a un testo tradotto con i segni di unione (GIUNTO) e li toglie. Ogni parola (separata da spazi)
 * è trattata da sola: è «unita» se ha almeno un giunto.
 */
export const ritocca = (testo: string, regole: Ritocco[] | undefined): string => ritoccaSpiegato(testo, regole).testo

/** Come ritocca, ma dice quali regole hanno lavorato (prima e dopo: tutto il testo, senza segni di unione). */
export function ritoccaSpiegato(testo: string, regole: Ritocco[] | undefined): { testo: string; fatte: RegolaFatta[] } {
  if (!regole?.length) return { testo: senzaGiunti(testo), fatte: [] }
  const parti = testo.split(/(\s+)/)
  const fuori = parti.map((x) => senzaGiunti(x))
  const fatte: RegolaFatta[] = []
  parti.forEach((parte, k) => {
    if (!parte || /^\s+$/.test(parte)) return
    const p = segnata(parte)
    const r = ritoccaParolaSpiegata(p.w, regole, p.giunti)
    for (const x of r.fatte) {
      const prima = fuori.join('')
      fuori[k] = x.dopo
      fatte.push({ indice: x.indice, prima, dopo: fuori.join('') })
    }
    fuori[k] = r.parola
  })
  return { testo: fuori.join(''), fatte }
}
