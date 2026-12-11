// Dal manoscritto in memoria all'albero da esportare (libro → atti → capitoli → scene con il testo).
// Di ogni scena si esporta l'ultima versione, se nella finestra Esporta non se n'è scelta un'altra.

import type { ExportNode } from '@shared/exportCommon'
import type { MsNode } from '@shared/manuscript'
import { vault } from './store'

/** Le scelte della finestra Esporta: parti lasciate fuori e, per le scene con revisioni, la versione da usare. */
export interface ExportPick {
  /** Percorsi (gruppi o scene) da lasciare fuori, con tutto quello che contengono. */
  skip: ReadonlySet<string>
  /** Scena (percorso della versione viva) → versione da esportare. */
  version: ReadonlyMap<string, string>
}

export const NO_PICK: ExportPick = { skip: new Set(), version: new Map() }

/** La versione da esportare di una scena. */
export const pickedVersion = (n: MsNode, pick: ExportPick): string => pick.version.get(n.path) ?? n.path

export function toExport(n: MsNode, pick: ExportPick = NO_PICK): ExportNode {
  return {
    kind: n.kind,
    level: n.level,
    name: n.name,
    body: n.kind === 'scene' ? (vault.notes.get(pickedVersion(n, pick))?.body ?? '') : undefined,
    children: n.children.filter((c) => !pick.skip.has(c.path)).map((c) => toExport(c, pick))
  }
}

/** Parole che si esportano con queste scelte. */
export function pickedWords(n: MsNode, pick: ExportPick = NO_PICK): number {
  if (n.kind === 'scene') {
    const v = pickedVersion(n, pick)
    return n.versions?.find((x) => x.path === v)?.words ?? n.words
  }
  return n.children.filter((c) => !pick.skip.has(c.path)).reduce((s, c) => s + pickedWords(c, pick), 0)
}
