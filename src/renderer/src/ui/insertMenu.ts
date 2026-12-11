// «Inserisci nel testo»: la scheda (collegamento o nome) o uno dei suoi campi, dove sta il cursore dell'ultimo testo usato.
// Lo stesso menu col tasto destro sull'elenco e rilasciando una voce trascinata sul testo.

import { noteFieldValues } from '@shared/preview'
import { currentCalendar } from '../calendarStore'
import { insertAtCursor } from '../editor/activeEditor'
import { vault } from '../store'
import type { MenuItem } from './dialogs'

export function insertItems(path: string, toast: (msg: string) => void): MenuItem[] {
  const note = vault.notes.get(path)
  if (!note) return []
  const put = (content: Parameters<typeof insertAtCursor>[0]) => (): void => {
    if (!insertAtCursor(content)) toast('Apri prima un testo e metti il cursore dove vuoi inserire')
  }
  const target = vault.linkTextFor(path)
  const fields = noteFieldValues(note, currentCalendar())
  return [
    { label: `🔗 Collegamento a «${note.title}»`, action: put({ type: 'wikiLink', attrs: { target, alias: null, heading: null } }) },
    { label: `Il nome: ${note.title}`, action: put({ type: 'text', text: note.title }) },
    ...(fields.length ? [{ label: '', separator: true }] : []),
    ...fields.map((f) => ({ label: `${f.label}: ${f.value.length > 50 ? f.value.slice(0, 49) + '…' : f.value}`, action: put({ type: 'text', text: f.value }) }))
  ]
}
