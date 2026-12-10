// Rapporto dei tic (tasto destro su libro, capitolo o scena del manoscritto): quale pezzo è aperto nel
// pannello, e il tic da mostrare nell'editor quando si sceglie un punto del testo.

import { useSyncExternalStore } from 'react'
import type { Node as PmNode } from '@tiptap/pm/model'
import { tokenize } from '@shared/proofing'
import { type Tic, TicMatcher } from '@shared/tics'
import { blockText } from './editor/proofing'

// ---- pannello aperto ----

export interface ReportTarget {
  /** Nodo del manoscritto (libro, atto, capitolo o scena). */
  path: string
  name: string
}

let target: ReportTarget | null = null
const panelListeners = new Set<() => void>()

export function openTicReport(t: ReportTarget | null): void {
  target = t
  panelListeners.forEach((fn) => fn())
}

export function useTicReport(): ReportTarget | null {
  return useSyncExternalStore(
    (fn) => {
      panelListeners.add(fn)
      return () => panelListeners.delete(fn)
    },
    () => target
  )
}

// ---- un punto del testo da mostrare ----

interface Reveal {
  path: string
  tic: Tic
  /** Quale volta, nella scena (da 0). */
  nth: number
}

let reveal: Reveal | null = null
const revealListeners = new Set<() => void>()

/** Chiede all'editor della scena di selezionare la volta n del tic (la scena va aperta a parte). */
export function revealTic(path: string, tic: Tic, nth: number): void {
  reveal = { path, tic, nth }
  revealListeners.forEach((fn) => fn())
}

export function onTicReveal(fn: () => void): () => void {
  revealListeners.add(fn)
  return () => revealListeners.delete(fn)
}

/** Il punto da mostrare in questa scena, se c'è (e lo si consuma). */
export function takeTicReveal(path: string): { locate: (doc: PmNode) => { from: number; to: number } } | null {
  if (!reveal || reveal.path !== path) return null
  const r = reveal
  reveal = null
  return { locate: (doc) => locateTic(doc, r.tic, r.nth) }
}

/** Le posizioni della volta n di un tic nel documento dell'editor (-1 se non c'è più; se sono meno, l'ultima). */
export function locateTic(doc: PmNode, tic: Tic, nth: number): { from: number; to: number } {
  const m = new TicMatcher([tic])
  const found: { from: number; to: number }[] = []
  doc.descendants((node, pos) => {
    if (found.length > nth) return false
    if (!node.isTextblock) return true
    const text = blockText(node)
    for (const h of m.match(text, tokenize(text))) found.push({ from: pos + 1 + h.from, to: pos + 1 + h.to })
    return false
  })
  return found[Math.min(nth, found.length - 1)] ?? { from: -1, to: -1 }
}
