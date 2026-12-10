// La ricerca dei tic vera e propria: la usa il thread a parte (tics.worker.ts) e, se quello non parte, ticsStore.ts.

import { tokenize } from '@shared/proofing'
import { type FreqList, type Tic, type TicSettings, countTics, findTics, parseTicList } from '@shared/tics'

export interface TicsJob {
  /** Paragrafi del libro intero: i tic si cercano sempre lì. */
  book: string[]
  /** Paragrafi del pezzo da contare (capitolo, scena…); null = il libro intero. */
  part: string[] | null
  settings: TicSettings
  /** Parole dei nomi del Mondo: non sono tic. */
  names: string[]
}

export function analyzeTics(job: TicsJob, freq: FreqList | null): Tic[] {
  const { book, part, settings } = job
  if (settings.modo === 'lista') return countTics(parseTicList(settings.lista), part ?? book, tokenize)
  const names = new Set(job.names)
  const tics = findTics(book, tokenize, { settings, freq, isName: (w) => names.has(w) })
  return part ? countTics(tics, part, tokenize) : tics
}
