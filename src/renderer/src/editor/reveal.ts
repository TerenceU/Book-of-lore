// Un punto del testo da mostrare nell'editor di un file: un tic scelto nel rapporto, una parola trovata
// con «Cerca nel mondo». Il file si apre a parte; l'editor, appena c'è, seleziona il punto.

import type { Node as PmNode } from '@tiptap/pm/model'

export type Locate = (doc: PmNode) => { from: number; to: number }

let pending: { path: string; locate: Locate } | null = null
const listeners = new Set<() => void>()

/** Chiede all'editor di `path` di selezionare il punto che `locate` trova nel suo documento. */
export function revealIn(path: string, locate: Locate): void {
  pending = { path, locate }
  listeners.forEach((fn) => fn())
}

export function onReveal(fn: () => void): () => void {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}

/** Il punto da mostrare in questo file, se c'è (e lo si consuma). */
export function takeReveal(path: string): Locate | null {
  if (!pending || pending.path !== path) return null
  const { locate } = pending
  pending = null
  return locate
}
