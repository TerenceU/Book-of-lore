// Ricerca dei tic in un thread a parte: sul libro intero ci vuole quasi un secondo, e intanto si deve poter scrivere.

import { FreqList } from '@shared/tics'
import { type TicsJob, analyzeTics } from './ticsAnalyze'

export interface TicsRequest extends TicsJob {
  id: number
  /** Confrontare con l'italiano comune. */
  useFreq: boolean
  /** Il testo della lista delle frequenze: arriva solo la prima volta che serve. */
  freq?: string
}

let freq: FreqList | null = null

self.onmessage = (e: MessageEvent<TicsRequest>): void => {
  const { id, useFreq, freq: freqText, ...job } = e.data
  try {
    if (freqText && !freq) freq = new FreqList(freqText)
    self.postMessage({ id, tics: analyzeTics(job, useFreq ? freq : null) })
  } catch (err) {
    self.postMessage({ id, error: (err as Error).message })
  }
}
