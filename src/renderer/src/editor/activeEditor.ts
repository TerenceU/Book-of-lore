// L'ultimo editor di testo usato (con la vista affiancata ce ne possono essere due): serve per mettere
// qualcosa al punto del cursore da fuori, per esempio dal tasto destro sull'elenco del Mondo.

import type { Editor, JSONContent } from '@tiptap/core'

let last: Editor | null = null

/** Da chiamare quando un editor prende il fuoco (o nasce, se non ce n'è un altro). */
export function rememberEditor(editor: Editor, onlyIfNone = false): void {
  if (onlyIfNone && last && !last.isDestroyed) return
  last = editor
}

export function forgetEditor(editor: Editor): void {
  if (last === editor) last = null
}

/** Mette il contenuto dove sta il cursore dell'ultimo editor usato; false se non c'è un testo aperto. */
export function insertAtCursor(content: string | JSONContent | JSONContent[]): boolean {
  if (!last || last.isDestroyed) return false
  return last.chain().focus().insertContent(content).run()
}
