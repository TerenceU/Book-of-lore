// Trascinamento di schede e cartelle dall'elenco a sinistra (dentro l'elenco e verso la linea del tempo).

export interface DragItem {
  path: string
  kind: 'note' | 'folder'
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
