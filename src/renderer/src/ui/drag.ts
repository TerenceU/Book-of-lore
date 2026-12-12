// Trascinamento di schede e cartelle dagli elenchi (Mondo e Manoscritto): dentro l'elenco, verso la linea del tempo,
// sul testo (menu «Inserisci nel testo») e verso i riquadri (ai lati o sulle linguette, per aprirle).

export interface DragItem {
  path: string
  kind: 'note' | 'folder'
  /** La scheda da aprire o collegare: per le cartelle la loro nota cartella, se c'è. */
  note?: string
}

export const DRAG_TYPE = 'application/x-bookoflore'

/** Quello che si sta trascinando, letto al rilascio (null se non viene dall'elenco). */
export function droppedItem(dt: DataTransfer): DragItem | null {
  const raw = dt.getData(DRAG_TYPE)
  if (!raw) return null
  try {
    return JSON.parse(raw) as DragItem
  } catch {
    return null
  }
}

/** Arriva da un elenco? (durante il trascinamento si vedono solo i tipi, non i dati) */
export const isTreeDrag = (dt: DataTransfer | null): boolean => !!dt && [...dt.types].includes(DRAG_TYPE)

/** La scheda di quello che si trascina (null: una cartella senza nota). */
export const draggedNote = (item: DragItem): string | null => item.note ?? (item.kind === 'note' ? item.path : null)

/** Una linguetta in alto trascinata (per spostarla tra i riquadri o riordinarla): porta il percorso della scheda. */
export const TAB_DRAG = 'application/x-bookoflore-tab'
export const isTabDrag = (dt: DataTransfer | null): boolean => !!dt && [...dt.types].includes(TAB_DRAG)
