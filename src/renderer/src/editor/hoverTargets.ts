// Cosa c'è sotto il mouse in un punto del testo: un nome del Mondo, un [[collegamento]], un pezzo in una
// lingua inventata, una parola sbagliata, una correzione, un consiglio di stile o un tic. Serve alla scheda
// che compare passando col mouse (HoverCard.tsx).

import type { EditorState } from '@tiptap/pm/state'
import { proofAt, type ProofSpec } from './proofing'
import { segnoA, type SegnoLingua } from './linguaAzioni'

export type HoverTarget =
  | {
      kind: 'note'
      from: number
      to: number
      /** Testo del collegamento (come in [[…]]). */
      target: string
      /** È già un [[collegamento]] (altrimenti è un nome riconosciuto nel testo). */
      link: boolean
      /** Il file della scheda (assente se il collegamento porta a una scheda che non c'è). */
      path?: string
    }
  | { kind: 'lingua'; from: number; to: number; segno: SegnoLingua }
  | { kind: 'proof'; from: number; to: number; spec: Exclude<ProofSpec, { kind: 'world' }> }

/** Classe CSS di una segnalazione (anche per il campione di colore nella scheda). */
export function proofClass(spec: ProofSpec): string {
  switch (spec.kind) {
    case 'spell':
      return 'sp-err'
    case 'gram':
      return spec.soft ? 'sp-maybe' : 'sp-gram'
    case 'style':
      return 'st-' + spec.style
    case 'tic':
      return 'tc-' + spec.tic
    case 'world':
      return 'lore-name'
  }
}

/** Consigli che valgono per una frase intera: passando su ogni parola sarebbero d'intralcio (restano nel ☰ e nel tasto destro). */
const SENTENCE_STYLES = new Set(['difficile', 'moltoDifficile', 'troppiAvverbi'])

const ORDER: Record<string, number> = { spell: 0, gram: 1, style: 2, tic: 3 }

/**
 * Le cose sotto il mouse. `classes` sono le classi degli elementi sotto il puntatore: una segnalazione conta solo
 * se il mouse è proprio sopra di lei (non sulla parola accanto). `linkPos` è la posizione del [[collegamento]] sotto il mouse.
 */
export function hoverTargets(
  state: EditorState,
  pos: number,
  classes: ReadonlySet<string>,
  linkPos: number | null,
  resolve: { linkText: (path: string) => string; pathOf: (target: string) => string | undefined }
): HoverTarget[] {
  const out: HoverTarget[] = []
  if (linkPos !== null) {
    const node = state.doc.nodeAt(linkPos)
    if (node?.type.name === 'wikiLink') {
      const target = node.attrs.target as string
      out.push({ kind: 'note', from: linkPos, to: linkPos + node.nodeSize, target, link: true, path: resolve.pathOf(target) })
    }
  }
  const proofs: HoverTarget[] = []
  for (const p of proofAt(state, pos)) {
    if (!classes.has(proofClass(p.spec))) continue
    if (p.spec.kind === 'world') {
      if (!out.length) out.push({ kind: 'note', from: p.from, to: p.to, target: resolve.linkText(p.spec.path), link: false, path: p.spec.path })
      continue
    }
    if (p.spec.kind === 'style' && SENTENCE_STYLES.has(p.spec.style)) continue
    proofs.push({ kind: 'proof', from: p.from, to: p.to, spec: p.spec })
  }
  if (classes.has('lingua-testo')) {
    const segno = segnoA(state, pos)
    if (segno) out.push({ kind: 'lingua', from: segno.from, to: segno.to, segno })
  }
  proofs.sort((a, b) => (a.kind === 'proof' && b.kind === 'proof' ? ORDER[a.spec.kind] - ORDER[b.spec.kind] : 0))
  return [...out, ...proofs]
}

/** Chiave che cambia quando cambia quello che c'è sotto il mouse. */
export const targetsKey = (t: HoverTarget[]): string => t.map((x) => `${x.kind}:${x.from}-${x.to}`).join('|')
