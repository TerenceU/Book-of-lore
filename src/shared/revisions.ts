// Revisioni delle scene: ogni passaggio di stato lascia un file per versione, nella stessa cartella.
//   Scena-bozza.md  →  Scena-rev1.md  →  Scena-rev2.md …  →  Scena-fin.md
// Tutte le versioni hanno lo stesso `scena` (id della scena) e un `passo` crescente: l'ultima è quella viva
// (si scrive lì, conta nelle parole, si esporta). Le altre restano da rileggere.

import type { Frontmatter } from './note'
import { type SceneStatus, sceneStatus } from './manuscript'

/** La versione di un file: bozza, revisione n, finita. */
export type RevTag = { stato: 'bozza' } | { stato: 'rivista'; n: number } | { stato: 'finita' }

const SUFFIX = /-(bozza|rev(\d+)|fin)$/i

/** Il nome della scena senza il pezzo della versione: «Arrivo-rev2» → «Arrivo». */
export function baseSceneName(title: string): string {
  return title.replace(SUFFIX, '') || title
}

export function revSuffix(t: RevTag): string {
  return t.stato === 'bozza' ? 'bozza' : t.stato === 'finita' ? 'fin' : `rev${t.n}`
}

export function revLabel(t: RevTag): string {
  return t.stato === 'bozza' ? 'Bozza' : t.stato === 'finita' ? 'Finita' : `Revisione ${t.n}`
}

/** Il nome del file di una versione: «Arrivo» + rev1 → «Arrivo-rev1». */
export function versionName(base: string, t: RevTag): string {
  return `${base}-${revSuffix(t)}`
}

const revNumber = (v: unknown): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN
  return Number.isInteger(n) && n > 0 ? n : undefined
}

/** La versione scritta in una scheda (`stato`, `revisione`). */
export function revOf(fm: Frontmatter): RevTag {
  const s = sceneStatus(fm.stato)
  if (s === 'rivista') return { stato: 'rivista', n: revNumber(fm.revisione) ?? 1 }
  return { stato: s }
}

/** Il passo di una versione (0 se non c'è: le scene di prima). */
export function stepOf(fm: Frontmatter): number {
  const n = typeof fm.passo === 'number' ? fm.passo : Number(fm.passo)
  return Number.isFinite(n) && n >= 0 ? n : 0
}

/** Copia lasciata da un conflitto di sincronizzazione (telefono, OneDrive): non è una versione né una scena. */
export function isConflictCopy(fm: Frontmatter, title: string): boolean {
  return fm.conflitto !== undefined || /\(conflitto[^)]*\)( \d+)?$/i.test(title)
}

/** La chiave che tiene insieme le versioni di una scena: `scena`, altrimenti la scheda stessa. */
export function sceneKeyOf(fm: Frontmatter, path: string): string {
  return typeof fm.scena === 'string' && fm.scena ? 'scena:' + fm.scena : 'file:' + path
}

/** Le scelte di stato per la versione viva: il valore va a `nextRev`. */
export type StatusChoice = 'bozza' | 'rivista' | 'nuovaRevisione' | 'finita'

export function statusChoices(t: RevTag): { id: StatusChoice; label: string }[] {
  if (t.stato === 'bozza')
    return [
      { id: 'bozza', label: 'Bozza' },
      { id: 'rivista', label: 'Revisione 1' },
      { id: 'finita', label: 'Finita' }
    ]
  if (t.stato === 'rivista')
    return [
      { id: 'rivista', label: `Revisione ${t.n}` },
      { id: 'nuovaRevisione', label: `Revisione ${t.n + 1}` },
      { id: 'finita', label: 'Finita' }
    ]
  return [
    { id: 'finita', label: 'Finita' },
    { id: 'nuovaRevisione', label: 'Riapri come revisione' }
  ]
}

/** La scelta che corrisponde alla versione attuale (quella mostrata nel menu). */
export const currentChoice = (t: RevTag): StatusChoice => t.stato

/**
 * La versione nuova dopo una scelta; null se la scelta non cambia nulla.
 * `maxRev` è la revisione più alta già fatta per questa scena (per «Riapri» dopo Finita).
 */
export function nextRev(t: RevTag, choice: StatusChoice, maxRev = 0): RevTag | null {
  if (choice === t.stato) return null
  if (choice === 'finita') return { stato: 'finita' }
  if (choice === 'bozza') return null // indietro alla bozza non si torna: le versioni restano
  const last = Math.max(maxRev, t.stato === 'rivista' ? t.n : 0)
  return { stato: 'rivista', n: last + 1 }
}

/** I campi della nuova versione, partendo da quelli della versione viva. */
export function nextFrontmatter(fm: Frontmatter, sceneId: string, t: RevTag, id: string): Frontmatter {
  const out: Frontmatter = { ...fm, id, scena: sceneId, passo: stepOf(fm) + 1, stato: t.stato }
  delete out.titolo
  if (t.stato === 'rivista') out.revisione = t.n
  else delete out.revisione
  return out
}

export type { SceneStatus }
