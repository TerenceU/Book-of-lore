// Livelli in Mondo › Libri: sotto Libri ci sono i libri, sotto un libro atti o capitoli, sotto un atto i capitoli.
// Più in basso ci sono solo appunti: non toccano il manoscritto (nel manoscritto non ci sono capitoli nei capitoli).

export type MondoLevel = 'libro' | 'atto' | 'capitolo' | 'appunti'

export const MONDO_LEVEL_LABEL: Record<MondoLevel, string> = {
  libro: 'Libro',
  atto: 'Atto',
  capitolo: 'Capitolo',
  appunti: 'Appunti'
}

export interface LevelStep {
  /** Il campo `livello` della scheda, se c'è. */
  livello?: unknown
  /** Ha schede o cartelle dentro (per le schede vecchie senza `livello`). */
  hasChildren: boolean
}

/**
 * Il livello di ogni parte della catena, dal libro in giù.
 * Senza `livello` scritto vale la regola di prima: sotto il libro, un atto se ha qualcosa dentro, altrimenti un capitolo.
 */
export function chainLevels(chain: LevelStep[]): MondoLevel[] {
  const out: MondoLevel[] = []
  for (let i = 0; i < chain.length; i++) {
    const prev = out[i - 1]
    if (i === 0) out.push('libro')
    else if (prev === 'libro') {
      const l = chain[i].livello
      out.push(l === 'atto' || l === 'capitolo' ? l : chain[i].hasChildren ? 'atto' : 'capitolo')
    } else if (prev === 'atto') out.push('capitolo')
    else out.push('appunti')
  }
  return out
}

/** Che cosa si può creare dentro: `null` è la cartella Libri stessa. */
export function childLevels(level: MondoLevel | null): MondoLevel[] {
  if (level === null) return ['libro']
  if (level === 'libro') return ['atto', 'capitolo']
  if (level === 'atto') return ['capitolo']
  return ['appunti']
}

/** La parte della catena che conta per il manoscritto (fino al capitolo; gli appunti no). */
export function manuscriptChainLength(levels: MondoLevel[]): number {
  const i = levels.indexOf('appunti')
  return i < 0 ? levels.length : i
}
