// Importazione ed esportazione dei dizionari: CSV/TSV (anche da Excel), JSON, o file .js con un oggetto JSON dentro.
// Chi importa sceglie quale colonna è l'italiano e quale la parola della lingua.
import { normIt } from './italiano'
import type { Voce } from './lingua'

export interface Tabella {
  colonne: string[]
  righe: Record<string, unknown>[]
}

export type CampoVoce = 'it' | 'parola' | 'origine' | 'campo' | 'note'
export type Mappa = Record<CampoVoce, string>

export const CAMPI_VOCE: { id: CampoVoce; label: string }[] = [
  { id: 'it', label: 'Italiano' },
  { id: 'parola', label: 'Parola nella lingua' },
  { id: 'origine', label: 'Origine' },
  { id: 'campo', label: 'Gruppo' },
  { id: 'note', label: 'Note' }
]

// ---------- lettura ----------

/** Divide un testo CSV con le virgolette alla Excel («a;"b;c";"d ""e"""»). */
export function leggiCsv(testo: string, sep: string): string[][] {
  const righe: string[][] = []
  let riga: string[] = []
  let cella = ''
  let virgolette = false
  const t = testo.replace(/^﻿/, '')
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (virgolette) {
      if (c === '"' && t[i + 1] === '"') {
        cella += '"'
        i++
      } else if (c === '"') virgolette = false
      else cella += c
    } else if (c === '"' && cella === '') virgolette = true
    else if (c === sep) {
      riga.push(cella)
      cella = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++
      riga.push(cella)
      righe.push(riga)
      riga = []
      cella = ''
    } else cella += c
  }
  if (cella || riga.length) {
    riga.push(cella)
    righe.push(riga)
  }
  return righe.filter((r) => r.some((x) => x.trim()))
}

/** Il separatore più probabile, guardando le prime righe. */
export function indovinaSeparatore(testo: string): string {
  const prime = testo
    .split(/\r?\n/)
    .filter((r) => r.trim())
    .slice(0, 10)
  let migliore = ','
  let punti = -1
  for (const s of ['\t', ';', ',', '|']) {
    const conti = prime.map((r) => r.split(s).length - 1)
    if (!conti.length || conti[0] === 0) continue
    const uguali = conti.filter((c) => c === conti[0]).length
    const p = uguali * 100 + conti[0]
    if (p > punti) {
      punti = p
      migliore = s
    }
  }
  return migliore
}

const SINONIMI: Record<CampoVoce, string[]> = {
  it: ['it', 'ita', 'italiano', 'italian', 'forme', 'significato'],
  parola: ['parola', 'mg', 'word', 'traduzione', 'translation', 'termine', 'lemma', 'conlang', 'lingua', 'parole'],
  origine: ['origine', 'origin', 'etimologia', 'etymology', 'radice'],
  campo: ['campo', 'gruppo', 'categoria', 'category', 'tipo', 'field'],
  note: ['note', 'notes', 'nota', 'commento', 'descrizione', 'description']
}
const pulisciNome = (s: string): string =>
  s
    .trim()
    .toLowerCase()
    .replace(/[^a-zà-ú0-9]/g, '')
const eIntestazione = (riga: string[]): boolean => riga.some((c) => Object.values(SINONIMI).some((xs) => xs.includes(pulisciNome(c))))

/** Il JSON dentro un file: tutto il file, oppure (in un .js) l'oggetto dopo «=». */
function estraiJson(testo: string): unknown {
  const t = testo.replace(/^﻿/, '').trim()
  try {
    return JSON.parse(t)
  } catch {
    // file .js: window.X = {...};  oppure  export default [...]
    const i = t.search(/[[{]/)
    const j = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'))
    if (i < 0 || j < i) throw new Error('Non trovo i dati nel file')
    return JSON.parse(t.slice(i, j + 1))
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

function righeDaJson(v: unknown): Record<string, unknown>[] {
  if (Array.isArray(v)) {
    if (v.every(isObj)) return v
    if (v.every(Array.isArray))
      return righeDaMatrice(
        v.map((r) => (r as unknown[]).map((x) => String(x ?? ''))),
        'auto'
      )
    throw new Error('Il file non contiene un elenco di parole')
  }
  if (isObj(v)) {
    // il primo elenco di oggetti dentro (voci, words, entries…)
    for (const x of Object.values(v)) if (Array.isArray(x) && x.length && x.every(isObj)) return x
    // oppure un oggetto semplice italiano → parola
    if (Object.values(v).every((x) => typeof x === 'string')) return Object.entries(v).map(([it, parola]) => ({ it, parola }))
  }
  throw new Error('Il file non contiene un elenco di parole')
}

function righeDaMatrice(m: string[][], intestazione: boolean | 'auto'): Record<string, unknown>[] {
  if (!m.length) return []
  const conTitoli = intestazione === 'auto' ? eIntestazione(m[0]) : intestazione
  const n = Math.max(...m.map((r) => r.length))
  const titoli = conTitoli
    ? Array.from({ length: n }, (_, i) => m[0][i]?.trim() || `Colonna ${i + 1}`)
    : Array.from({ length: n }, (_, i) => `Colonna ${i + 1}`)
  return (conTitoli ? m.slice(1) : m).map((r) => Object.fromEntries(titoli.map((t, i) => [t, r[i] ?? ''])))
}

/**
 * Legge un file di dizionario. `intestazione` (solo CSV): la prima riga ha i nomi delle colonne;
 * 'auto' = lo indovina.
 */
export function leggiTabella(nome: string, testo: string, intestazione: boolean | 'auto' = 'auto'): Tabella {
  const ext = nome.toLowerCase().split('.').pop() ?? ''
  const t = testo.replace(/^﻿/, '')
  let righe: Record<string, unknown>[]
  if (ext === 'json' || ext === 'js' || /^\s*[[{]/.test(t) || /^\s*(window|var|const|let|export)\b/.test(t))
    righe = righeDaJson(estraiJson(t))
  else righe = righeDaMatrice(leggiCsv(t, indovinaSeparatore(t)), intestazione)
  const colonne: string[] = []
  for (const r of righe) for (const k of Object.keys(r)) if (!colonne.includes(k)) colonne.push(k)
  return { colonne, righe }
}

/** Quale colonna va in quale campo, dai nomi delle colonne (o dalla posizione: prima l'italiano, poi la parola). */
export function indovinaMappa(colonne: string[]): Mappa {
  const m: Mappa = { it: '', parola: '', origine: '', campo: '', note: '' }
  const libere = new Set(colonne)
  for (const campo of Object.keys(SINONIMI) as CampoVoce[])
    for (const s of SINONIMI[campo]) {
      const c = colonne.find((x) => libere.has(x) && pulisciNome(x) === s)
      if (c) {
        m[campo] = c
        libere.delete(c)
        break
      }
    }
  if (!m.it && !m.parola && colonne.length >= 2) {
    m.it = colonne[0]
    m.parola = colonne[1]
  }
  return m
}

const testo = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')

/** Le righe come voci del dizionario. Riconosce da sole le alternative e le parole di partenza (file di Book Of Lore e simili). */
export function righeInVoci(righe: Record<string, unknown>[], m: Mappa): Voce[] {
  const out: Voce[] = []
  for (const r of righe) {
    const v: Voce = { it: m.it ? testo(r[m.it]) : '', parola: m.parola ? testo(r[m.parola]) : '' }
    if (!v.it || !v.parola) continue
    for (const k of ['origine', 'campo', 'note'] as const) if (m[k] && testo(r[m[k]])) v[k] = testo(r[m[k]])
    if (Array.isArray(r.alt)) {
      const alt = r.alt
        .filter(isObj)
        .map((a) => ({ parola: testo(a.parola ?? a.mg), origine: testo(a.origine) }))
        .filter((a) => a.parola)
      if (alt.length) v.alt = alt
    }
    if (isObj(r.fonti)) {
      const f: Record<string, string> = {}
      for (const [k, x] of Object.entries(r.fonti)) if (testo(x)) f[k] = testo(x)
      if (Object.keys(f).length) v.fonti = f
    }
    if (testo(r.lex)) v.lex = testo(r.lex)
    out.push(v)
  }
  return out
}

/** Aggiunge le voci importate: quelle con la stessa parola italiana si aggiornano, le altre si aggiungono in fondo. */
export function unisciVoci(esistenti: Voce[], nuove: Voce[], sostituisci = false): { voci: Voce[]; aggiunte: number; aggiornate: number } {
  if (sostituisci) return { voci: nuove, aggiunte: nuove.length, aggiornate: 0 }
  const voci = esistenti.map((v) => ({ ...v }))
  const chiave = (v: Voce): string => normIt(v.it.split('|')[0].trim())
  const indice = new Map(voci.map((v, i) => [chiave(v), i]))
  let aggiunte = 0
  let aggiornate = 0
  for (const n of nuove) {
    const i = indice.get(chiave(n))
    if (i === undefined) {
      indice.set(chiave(n), voci.length)
      voci.push(n)
      aggiunte++
    } else {
      voci[i] = { ...voci[i], ...n }
      aggiornate++
    }
  }
  return { voci, aggiunte, aggiornate }
}

// ---------- esportazione ----------

const cellaCsv = (s: string, sep: string): string => (/["\r\n]/.test(s) || s.includes(sep) ? `"${s.replace(/"/g, '""')}"` : s)

/** CSV per Excel (separatore «;» e BOM, così si apre bene anche in italiano). */
export function vociInCsv(voci: Voce[]): string {
  const sep = ';'
  const righe = [['italiano', 'parola', 'origine', 'gruppo', 'note']]
  for (const v of voci) righe.push([v.it, v.parola, v.origine ?? '', v.campo ?? '', v.note ?? ''])
  return '﻿' + righe.map((r) => r.map((c) => cellaCsv(c, sep)).join(sep)).join('\r\n') + '\r\n'
}
