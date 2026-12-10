// Azioni su una parola del testo, comuni al menu del tasto destro e alla scheda che compare col mouse.

import type { Editor } from '@tiptap/core'

/** Testo del pulsante che applica una correzione blu. */
export function fixLabel(fix: string): string {
  return fix.trim() ? `✓ ${fix}` : fix ? '✓ Uno spazio solo' : '✓ Togli la ripetizione'
}

/** Mette un testo al posto di un pezzo del documento. */
export function replaceRange(editor: Editor, from: number, to: number, text: string): void {
  editor.chain().focus().insertContentAt({ from, to }, text).run()
}

/** Trasforma un nome scritto nel testo in un [[collegamento]] alla sua scheda (il testo resta com'è). */
export function linkName(editor: Editor, from: number, to: number, target: string): void {
  const text = editor.state.doc.textBetween(from, to)
  editor
    .chain()
    .focus()
    .insertContentAt({ from, to }, { type: 'wikiLink', attrs: { target, alias: target === text ? null : text, heading: null } })
    .run()
}

/** Toglie un [[collegamento]] lasciando il suo testo. */
export function unlink(editor: Editor, pos: number): void {
  const node = editor.state.doc.nodeAt(pos)
  if (node?.type.name !== 'wikiLink') return
  const a = node.attrs as { target: string; alias: string | null }
  replaceRange(editor, pos, pos + node.nodeSize, a.alias || a.target)
}
